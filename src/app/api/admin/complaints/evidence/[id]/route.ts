import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { getUserForApi } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { expiringLink, readEvidencePhoto } from "@/services/complaints/evidence-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MIME: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

/**
 * A customer's photo or video, for signed-in admins with complaints.view only. Photos are streamed from here and never
 * cached; videos redirect to a Cloudinary link that stops working after ten minutes. Every opening is logged.
 */
export async function GET(_request: Request, ctx: RouteContext<"/api/admin/complaints/evidence/[id]">) {
  const { user, status } = await getUserForApi("complaints.view");
  if (!user) return NextResponse.json({ error: status === 401 ? "Unauthorized" : "Forbidden" }, { status });
  const { id } = await ctx.params;
  if (typeof id !== "string" || id.length > 50) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const e = await db.complaintEvidence.findUnique({ where: { id }, select: { id: true, kind: true, provider: true, storageKey: true, format: true, complaintId: true } });
  if (!e) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await audit({ action: "COMPLAINT_EVIDENCE_VIEW", actor: user, entity: "Complaint", entityId: e.complaintId, summary: `Opened ${e.kind.toLowerCase()} evidence`, data: { evidenceId: e.id } });

  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox" };
  if (e.kind === "VIDEO") {
    if (e.provider !== "cloudinary") return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.redirect(expiringLink(e), { status: 302, headers });
  }
  const buf = await readEvidencePhoto(e);
  if (!buf || !MIME[e.format]) return NextResponse.json({ error: "The file could not be read." }, { status: 502 });
  return new NextResponse(new Uint8Array(buf), { headers: { ...headers, "Content-Type": MIME[e.format], "Content-Disposition": "inline" } });
}
