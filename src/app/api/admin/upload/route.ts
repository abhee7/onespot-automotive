import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { audit, reportError } from "@/lib/audit";
import { getUserForApi, type AdminUser } from "@/lib/auth/guards";
import { hitLimit, limitKey } from "@/lib/rate-limit";
import {
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_PIXELS,
  MEDIA_FOLDERS,
  cloudinaryConfigured,
  extensionFor,
  fileNameProblem,
  hasEmbeddedCode,
  imageSize,
  sniffMatches,
  storeImage,
  stripJpegMetadata,
} from "@/services/admin/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MB = MAX_UPLOAD_BYTES / 1024 / 1024;
/** One file plus a folder and alt text, with room for the multipart framing. */
const MAX_BODY = MAX_UPLOAD_BYTES + 64 * 1024;
const MAX_FIELDS = 5;

const answer = (error: string, status: number, headers?: HeadersInit) => NextResponse.json({ error }, { status, headers });

/** Refused uploads are logged with type and size only: never the file name or contents. */
async function refuse(user: AdminUser, reason: string, status: number, file?: { mime: string; bytes: number }) {
  await audit({ action: "MEDIA_UPLOAD", actor: user, result: "DENIED", severity: "WARNING", entity: "MediaAsset", summary: `Upload refused: ${reason}`, data: file });
  return answer(reason, status);
}

/** Reads at most `limit` bytes, whatever the request claims about its length. */
async function readCapped(request: Request, limit: number): Promise<Buffer | null> {
  if (!request.body) return Buffer.alloc(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(chunks);
    total += value.length;
    if (total > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
}

export async function POST(request: Request) {
  const { user, status } = await getUserForApi("media.upload");
  if (!user) return answer(status === 401 ? "Unauthorized" : "Forbidden", status);

  const limit = await hitLimit(limitKey("upload", user.id), 60, 10 * 60_000);
  if (limit.limited) return answer("Too many uploads. Wait a few minutes.", 429, { "Retry-After": String(limit.retryAfterSec) });

  // Serverless hosts (Vercel) have a read-only filesystem: local uploads can't persist there.
  if (process.env.VERCEL && !cloudinaryConfigured()) {
    return answer("Image uploads need Cloudinary on this host. Add the CLOUDINARY_* settings, or paste an image URL instead.", 503);
  }

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY) return refuse(user, `File is larger than ${MB} MB.`, 413, { mime: "unknown", bytes: declared });
  if (!/^multipart\/form-data;/i.test(request.headers.get("content-type") ?? "")) return answer("Invalid upload request.", 400);

  let form: FormData;
  try {
    const body = await readCapped(request, MAX_BODY);
    if (!body) return refuse(user, `File is larger than ${MB} MB.`, 413, { mime: "unknown", bytes: MAX_BODY });
    form = await new Response(new Uint8Array(body), { headers: { "content-type": request.headers.get("content-type")! } }).formData();
  } catch {
    return answer("Invalid upload request.", 400);
  }

  const entries = [...form.entries()];
  const files = entries.map(([, v]) => v).filter((v): v is File => v instanceof File);
  if (entries.length > MAX_FIELDS || files.length > 1) return refuse(user, "Upload one file at a time.", 400);
  const file = form.get("file");
  if (!(file instanceof File)) return answer("No file provided.", 400);

  const meta = { mime: file.type.slice(0, 60), bytes: file.size };
  const ext = extensionFor(file.type);
  if (!ext) return refuse(user, "Only JPEG, PNG, WebP or AVIF images are allowed.", 415, meta);
  if (file.size === 0) return answer("The file is empty.", 400);
  if (file.size > MAX_UPLOAD_BYTES) return refuse(user, `File is larger than ${MB} MB.`, 413, meta);
  const nameProblem = fileNameProblem(file.name, file.type);
  if (nameProblem) return refuse(user, nameProblem, 415, meta);

  let buf: Buffer = Buffer.from(await file.arrayBuffer());
  if (!sniffMatches(buf, file.type)) return refuse(user, "File contents do not match the image type.", 415, meta);
  if (hasEmbeddedCode(buf)) return refuse(user, "The file contains page or script code.", 415, meta);
  const size = imageSize(buf, file.type);
  if (!size || !size.width || !size.height) return refuse(user, "The image size cannot be read. Save it again and retry.", 415, meta);
  if (size.width * size.height > MAX_UPLOAD_PIXELS) return refuse(user, "The image has too many pixels (more than 40 megapixels). Make it smaller first.", 413, meta);
  if (file.type === "image/jpeg") {
    // camera details and GPS position are removed before the photo is stored anywhere
    const clean = stripJpegMetadata(buf);
    if (!clean) return refuse(user, "The JPEG file is incomplete. Save it again and retry.", 415, meta);
    buf = clean;
  }

  const folderRaw = String(form.get("folder") ?? "general");
  const folder = (MEDIA_FOLDERS as readonly string[]).includes(folderRaw) ? folderRaw : "general";
  const alt = String(form.get("alt") ?? "").trim().slice(0, 200) || null;

  try {
    const stored = await storeImage(buf, file.type, folder);
    const asset = await db.mediaAsset.create({
      data: {
        url: stored.url,
        publicId: stored.publicId,
        provider: stored.provider,
        alt,
        folder,
        width: stored.width ?? size.width,
        height: stored.height ?? size.height,
        bytes: stored.bytes,
      },
    });
    await audit({ action: "MEDIA_UPLOAD", actor: user, entity: "MediaAsset", entityId: asset.id, summary: `Image uploaded to ${folder}`, data: { mime: file.type, bytes: stored.bytes } });
    return NextResponse.json({ id: asset.id, url: asset.url });
  } catch (e) {
    return answer(await reportError("upload", e), 500);
  }
}
