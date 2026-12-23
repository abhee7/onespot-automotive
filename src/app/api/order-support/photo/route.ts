import { NextResponse } from "next/server";
import { audit, reportError } from "@/lib/audit";
import { MAX_PHOTO_BYTES, MAX_PHOTOS, PHOTO_MIME } from "@/lib/complaints/rules";
import { db } from "@/lib/db";
import { readCapped } from "@/lib/http/read-capped";
import { MAX_UPLOAD_PIXELS, extensionFor, fileNameProblem, hasEmbeddedCode, imageSize, sniffMatches, stripJpegMetadata } from "@/services/admin/storage";
import { destroyEvidence, photoStorageAvailable, storeEvidencePhoto } from "@/services/complaints/evidence-storage";
import { answer, uploadContext } from "@/services/complaints/upload-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MB = MAX_PHOTO_BYTES / 1024 / 1024;
const MAX_BODY = MAX_PHOTO_BYTES + 64 * 1024;

/** One photo for a customer's problem report. Stored privately; never reachable from the website. */
export async function POST(request: Request) {
  const ctx = await uploadContext(request);
  if (ctx instanceof NextResponse) return ctx;
  if (ctx.photos >= MAX_PHOTOS) return answer(`A report can have up to ${MAX_PHOTOS} photos. Please contact us to send more.`, 409);
  if (!photoStorageAvailable()) return answer("Photo uploads are not available right now. Please send your photos on WhatsApp.", 503);

  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) return answer(`The photo is larger than ${MB} MB.`, 413);
  if (!/^multipart\/form-data;/i.test(request.headers.get("content-type") ?? "")) return answer("Invalid upload request.", 400);
  let form: FormData;
  try {
    const body = await readCapped(request, MAX_BODY);
    if (!body) return answer(`The photo is larger than ${MB} MB.`, 413);
    form = await new Response(new Uint8Array(body), { headers: { "content-type": request.headers.get("content-type")! } }).formData();
  } catch {
    return answer("Invalid upload request.", 400);
  }
  const entries = [...form.entries()];
  const file = form.get("file");
  if (entries.length !== 1 || !(file instanceof File)) return answer("Upload one photo at a time.", 400);

  const refuse = async (reason: string, status: number) => {
    await audit({ action: "COMPLAINT_EVIDENCE", result: "DENIED", severity: "WARNING", entity: "Complaint", entityId: ctx.complaintId, summary: `Photo refused: ${reason}`, data: { mime: file.type.slice(0, 60), bytes: file.size } });
    return answer(reason, status);
  };
  if (!(PHOTO_MIME as readonly string[]).includes(file.type)) return refuse("Only JPEG, PNG or WebP photos are accepted.", 415);
  if (file.size === 0) return answer("The photo is empty.", 400);
  if (file.size > MAX_PHOTO_BYTES) return refuse(`The photo is larger than ${MB} MB.`, 413);
  const nameProblem = fileNameProblem(file.name, file.type);
  if (nameProblem) return refuse(nameProblem, 415);

  let buf: Buffer = Buffer.from(await file.arrayBuffer());
  if (!sniffMatches(buf, file.type)) return refuse("The file is not the photo type it claims to be.", 415);
  if (hasEmbeddedCode(buf)) return refuse("The file contains page or script code.", 415);
  const size = imageSize(buf, file.type);
  if (!size || !size.width || !size.height) return refuse("The photo's size cannot be read. Save it again and retry.", 415);
  if (size.width * size.height > MAX_UPLOAD_PIXELS) return refuse("The photo has too many pixels. Make it smaller first.", 413);
  if (file.type === "image/jpeg") {
    // camera details and GPS position are removed before the photo is stored
    const clean = stripJpegMetadata(buf);
    if (!clean) return refuse("The photo is incomplete. Save it again and retry.", 415);
    buf = clean;
  }

  let stored: Awaited<ReturnType<typeof storeEvidencePhoto>> | null = null;
  try {
    stored = await storeEvidencePhoto(buf, extensionFor(file.type) as "jpg" | "png" | "webp", ctx.complaintId);
    const ev = await db.complaintEvidence.create({
      data: { complaintId: ctx.complaintId, kind: "PHOTO", provider: stored.provider, storageKey: stored.storageKey, format: stored.format, bytes: stored.bytes, width: stored.width ?? size.width, height: stored.height ?? size.height },
      select: { id: true },
    });
    await audit({ action: "COMPLAINT_EVIDENCE", entity: "Complaint", entityId: ctx.complaintId, summary: "Customer added a photo to a problem report", data: { mime: file.type, bytes: stored.bytes } });
    return NextResponse.json({ id: ev.id });
  } catch (e) {
    // a stored file without its record would be an orphan nobody can see or delete
    if (stored) await destroyEvidence({ provider: stored.provider, storageKey: stored.storageKey, kind: "PHOTO" });
    return answer(await reportError("support-photo", e), 500);
  }
}
