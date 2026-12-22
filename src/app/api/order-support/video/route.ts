import { NextResponse } from "next/server";
import { z } from "zod";
import { audit, reportError } from "@/lib/audit";
import { MAX_VIDEOS } from "@/lib/complaints/rules";
import { db } from "@/lib/db";
import { hitLimit, limitKey } from "@/lib/rate-limit";
import { isTicketFor, verifyUploadedVideo, videoStorageAvailable, videoUploadTicket } from "@/services/complaints/evidence-storage";
import { answer, uploadContext } from "@/services/complaints/upload-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const body = z.discriminatedUnion("step", [z.object({ step: z.literal("ticket") }), z.object({ step: z.literal("confirm"), publicId: z.string().min(10).max(200) })]);

/**
 * Optional unboxing video. Videos are too large to pass through this server, so the browser sends the file straight to
 * Cloudinary with a one-file signature ("ticket"), then asks this route to check what arrived ("confirm").
 */
export async function POST(request: Request) {
  const ctx = await uploadContext(request);
  if (ctx instanceof NextResponse) return ctx;
  if (!videoStorageAvailable()) return answer("Video uploads are not available right now. Please send the video on WhatsApp.", 503);
  let parsed: z.infer<typeof body>;
  try {
    const json = await request.json();
    const r = body.safeParse(json);
    if (!r.success) return answer("Invalid upload request.", 400);
    parsed = r.data;
  } catch {
    return answer("Invalid upload request.", 400);
  }
  if (ctx.videos >= MAX_VIDEOS) return answer(`A report can have up to ${MAX_VIDEOS} videos. Please contact us to send more.`, 409);

  try {
    if (parsed.step === "ticket") {
      // Each ticket allows one direct upload to Cloudinary. A few retries per report are plenty; this stops a pass being
      // used to fill the storage with videos that are never confirmed.
      const t = await hitLimit(limitKey("support-video-ticket", ctx.complaintId), MAX_VIDEOS * 3, 24 * 60 * 60_000);
      if (t.limited) return answer("Too many video upload attempts for this report. Please send the video on WhatsApp.", 429, { "Retry-After": String(t.retryAfterSec) });
      return NextResponse.json(videoUploadTicket(ctx.complaintId));
    }

    if (!isTicketFor(parsed.publicId, ctx.complaintId)) return answer("Invalid upload request.", 400);
    if (await db.complaintEvidence.findUnique({ where: { storageKey: parsed.publicId }, select: { id: true } })) return answer("This video was already added.", 409);
    const checked = await verifyUploadedVideo(parsed.publicId);
    if (!checked.ok) {
      await audit({ action: "COMPLAINT_EVIDENCE", result: "DENIED", severity: "WARNING", entity: "Complaint", entityId: ctx.complaintId, summary: `Video refused: ${checked.reason}` });
      return answer(checked.reason, 415);
    }
    const s = checked.stored;
    const ev = await db.complaintEvidence.create({
      data: { complaintId: ctx.complaintId, kind: "VIDEO", provider: s.provider, storageKey: s.storageKey, format: s.format, bytes: s.bytes, width: s.width, height: s.height, durationSec: checked.durationSec },
      select: { id: true },
    });
    await audit({ action: "COMPLAINT_EVIDENCE", entity: "Complaint", entityId: ctx.complaintId, summary: "Customer added a video to a problem report", data: { format: s.format, bytes: s.bytes } });
    return NextResponse.json({ id: ev.id });
  } catch (e) {
    return answer(await reportError("support-video", e), 500);
  }
}
