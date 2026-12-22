import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { getUserForApi } from "@/lib/auth/guards";
import { exportLimited } from "@/actions/admin/checks";
import { exportProducts, exportStaged } from "@/services/admin/catalogue/export";
import { exportQuerySchema } from "@/validations/catalogue";

export const dynamic = "force-dynamic";

/** GET /api/admin/catalogue/export?source=race-dynamics&format=csv|json&status=READY_TO_IMPORT  |  ?scope=products */
export async function GET(req: NextRequest) {
  const { user, status } = await getUserForApi("catalogue.export");
  if (!user) return NextResponse.json({ error: status === 401 ? "Not signed in" : "Forbidden" }, { status });

  const sp = req.nextUrl.searchParams;
  const parsed = exportQuerySchema.safeParse({
    format: sp.get("format") ?? undefined,
    scope: sp.get("scope") ?? undefined,
    source: sp.get("source") ?? undefined,
    status: sp.get("status") ?? undefined,
  });
  if (!parsed.success) return NextResponse.json({ error: "Invalid export parameters" }, { status: 400 });

  if (await exportLimited(user)) return NextResponse.json({ error: "Too many exports in a short time. Wait a few minutes." }, { status: 429 });
  const q = parsed.data;
  const file = q.scope === "products" ? await exportProducts(db, { format: q.format, sourceKey: q.source }) : await exportStaged(db, { format: q.format, status: q.status, sourceKey: q.source });
  await audit({ action: "CATALOGUE_EXPORT", actor: user, summary: `Exported ${q.scope} of ${q.source} as ${q.format}`, data: { scope: q.scope, source: q.source, format: q.format, status: q.status ?? null } });
  return new NextResponse(file.body, {
    status: 200,
    headers: {
      "Content-Type": file.contentType,
      "Content-Disposition": `attachment; filename="${file.filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
