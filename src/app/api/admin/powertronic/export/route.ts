import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { audit, reportError } from "@/lib/audit";
import { getUserForApi } from "@/lib/auth/guards";
import { exportLimited } from "@/actions/admin/checks";
import { rowToCsvRecord, serializeFitmentsCsv } from "@/lib/powertronic/csv";
import { listFitmentsForExport, toDateInput } from "@/services/admin/powertronic";
import { parseFitmentFilters } from "@/validations/powertronic";

export const dynamic = "force-dynamic";

/** GET /api/admin/powertronic/export?q=&mfr=&status=&source=&price=&gen=&listing=&mrp=&dup=&active=&sort=&dir= — same filters as the admin list. */
export async function GET(req: NextRequest) {
  const { user, status } = await getUserForApi("catalogue.export");
  if (!user) return NextResponse.json({ error: status === 401 ? "Not signed in" : "Forbidden" }, { status });
  if (await exportLimited(user)) return NextResponse.json({ error: "Too many exports in a short time. Wait a few minutes." }, { status: 429 });

  const sp = req.nextUrl.searchParams;
  const filters = parseFitmentFilters((k) => sp.get(k)?.trim() || undefined);
  let rows: Awaited<ReturnType<typeof listFitmentsForExport>>;
  try {
    rows = await listFitmentsForExport(db, filters);
  } catch (e) {
    return NextResponse.json({ error: await reportError("powertronic-export", e) }, { status: 500 });
  }
  // listing SKU / status / Onespot price / approval come from the listing product (export-only columns, see csv.ts)
  const body = serializeFitmentsCsv(rows.map((r) => rowToCsvRecord({ ...r, listingProduct: r.listingProduct ? { ...r.listingProduct, sku: r.listingProduct.sku ?? "" } : null })));
  await audit({ action: "POWERTRONIC_EXPORT", actor: user, summary: `Exported ${rows.length} PowerTRONIC records`, data: { rows: rows.length, filters: Object.keys(filters) } });
  const stamp = toDateInput(new Date()); // India date
  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="powertronic-compatibility-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
