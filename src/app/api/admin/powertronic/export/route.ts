import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getUserForApi } from "@/lib/auth/guards";
import { rowToCsvRecord, serializeFitmentsCsv } from "@/lib/powertronic/csv";
import { listFitmentsForExport, toDateInput } from "@/services/admin/powertronic";
import { parseFitmentFilters } from "@/validations/powertronic";

export const dynamic = "force-dynamic";

/** GET /api/admin/powertronic/export?q=&mfr=&status=&source=&price=&dup=&active=&sort=&dir= — same filters as the admin list. */
export async function GET(req: NextRequest) {
  const { user, status } = await getUserForApi(["ADMIN", "STAFF"]);
  if (!user) return NextResponse.json({ error: status === 401 ? "Not signed in" : "Forbidden" }, { status });

  const sp = req.nextUrl.searchParams;
  const filters = parseFitmentFilters((k) => sp.get(k)?.trim() || undefined);
  const rows = await listFitmentsForExport(db, filters);
  const body = serializeFitmentsCsv(rows.map(rowToCsvRecord));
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
