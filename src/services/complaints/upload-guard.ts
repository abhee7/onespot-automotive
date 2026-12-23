import "server-only";
import { NextResponse } from "next/server";
import { OPEN_STATUSES, type ComplaintStatusKey } from "@/lib/complaints/rules";
import { readUploadPass } from "@/lib/complaints/token";
import { db } from "@/lib/db";
import { clientIp, hitLimit, limitKey } from "@/lib/rate-limit";
import { getStoreSettings } from "@/lib/settings";

export const answer = (error: string, status: number, headers?: HeadersInit) => NextResponse.json({ error }, { status, headers });

/**
 * Who may upload evidence: the bearer of a valid upload pass for an open report. The pass is sent in the Authorization
 * header, never in a cookie, so another site cannot make a visitor's browser upload anything.
 */
export async function uploadContext(request: Request): Promise<{ complaintId: string; orderId: string; photos: number; videos: number } | NextResponse> {
  const limit = await hitLimit(limitKey("support-upload", await clientIp()), 40, 10 * 60_000);
  if (limit.limited) return answer("Too many uploads. Please wait a few minutes.", 429, { "Retry-After": String(limit.retryAfterSec) });
  const auth = request.headers.get("authorization") ?? "";
  const pass = await readUploadPass(auth.startsWith("Bearer ") ? auth.slice(7) : null);
  if (!pass) return answer("This upload link has expired. Please look up your order again.", 401);
  const c = await db.complaint.findFirst({
    where: { id: pass.complaintId, orderId: pass.orderId },
    select: { id: true, status: true, evidence: { select: { kind: true } }, order: { select: { isDemo: true } } },
  });
  if (!c || (c.order.isDemo && !(await getStoreSettings()).demoMode)) return answer("This upload link has expired. Please look up your order again.", 401);
  if (!OPEN_STATUSES.includes(c.status as ComplaintStatusKey)) return answer("This report is closed. Please contact us if you need to send more.", 409);
  return {
    complaintId: c.id,
    orderId: pass.orderId,
    photos: c.evidence.filter((e) => e.kind === "PHOTO").length,
    videos: c.evidence.filter((e) => e.kind === "VIDEO").length,
  };
}
