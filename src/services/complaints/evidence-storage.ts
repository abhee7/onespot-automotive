import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { v2 as cloudinary } from "cloudinary";
import { MAX_VIDEO_BYTES, MAX_VIDEO_SECONDS, VIDEO_FORMATS } from "@/lib/complaints/rules";
import { cloudinaryConfigured } from "@/services/admin/storage";
import { captureServerFailure } from "@/lib/monitoring/server";

// Customer evidence is private. On Cloudinary it is stored with "authenticated" delivery, so the public image URL pattern
// the shop uses for product photos does not work for it; admins get it through /api/admin/complaints/evidence only.
// Without Cloudinary (local development) photos go to ./storage, which is outside public/ and never served directly.

const FOLDER = "onespot-private/complaints";
const LOCAL_DIR = path.join(process.cwd(), "storage", "complaint-evidence");
const LOCAL_NAME = /^[a-f0-9]{32}\.(jpg|png|webp)$/;

function env(name: string): string {
  return (process.env[name] ?? "").trim().replace(/^["']|["']$/g, "");
}

function configure() {
  cloudinary.config({ cloud_name: env("CLOUDINARY_CLOUD_NAME"), api_key: env("CLOUDINARY_API_KEY"), api_secret: env("CLOUDINARY_API_SECRET"), secure: true });
}

export type StoredEvidence = { provider: "cloudinary" | "local-private"; storageKey: string; format: string; bytes: number; width: number | null; height: number | null };

/** Whether photos can be stored on this host: Cloudinary, or a writable disk outside a serverless host. */
export function photoStorageAvailable(): boolean {
  return cloudinaryConfigured() || !process.env.VERCEL;
}

export function videoStorageAvailable(): boolean {
  return cloudinaryConfigured();
}

/** Stores an already validated photo privately. */
export async function storeEvidencePhoto(buf: Buffer, format: "jpg" | "png" | "webp", complaintId: string): Promise<StoredEvidence> {
  if (cloudinaryConfigured()) {
    configure();
    const res = await new Promise<{ public_id: string; bytes: number; width: number; height: number; format: string }>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { folder: `${FOLDER}/${complaintId}`, resource_type: "image", type: "authenticated", overwrite: false, unique_filename: true, use_filename: false },
        (err, result) => (err || !result ? reject(err ?? new Error("Upload failed")) : resolve(result)),
      );
      stream.end(buf);
    });
    return { provider: "cloudinary", storageKey: res.public_id, format, bytes: res.bytes, width: res.width, height: res.height };
  }
  if (process.env.VERCEL) throw new Error("Photo storage is not configured on this host.");
  await mkdir(LOCAL_DIR, { recursive: true });
  const name = `${randomBytes(16).toString("hex")}.${format}`;
  await writeFile(path.join(LOCAL_DIR, name), buf, { flag: "wx" });
  return { provider: "local-private", storageKey: name, format, bytes: buf.length, width: null, height: null };
}

// ───────── videos: the browser uploads straight to Cloudinary with a signature for one exact file name

export type VideoUploadTicket = { url: string; fields: Record<string, string>; publicId: string };

/** A one-file upload permission: the file name, folder and private delivery are fixed by the signature. */
export function videoUploadTicket(complaintId: string): VideoUploadTicket {
  configure();
  const publicId = `${FOLDER}/${complaintId}/v_${randomBytes(12).toString("hex")}`;
  // overwrite=false: the same ticket cannot replace a video after it has been checked
  const params = { allowed_formats: VIDEO_FORMATS.join(","), overwrite: "false", public_id: publicId, timestamp: String(Math.floor(Date.now() / 1000)), type: "authenticated" };
  const signature = cloudinary.utils.api_sign_request(params, env("CLOUDINARY_API_SECRET"));
  return {
    url: `https://api.cloudinary.com/v1_1/${encodeURIComponent(env("CLOUDINARY_CLOUD_NAME"))}/video/upload`,
    fields: { ...params, api_key: env("CLOUDINARY_API_KEY"), signature },
    publicId,
  };
}

export function isTicketFor(publicId: string, complaintId: string): boolean {
  return new RegExp(`^${FOLDER}/${complaintId.replace(/[^a-z0-9]/gi, "")}/v_[a-f0-9]{24}$`).test(publicId);
}

/**
 * Checks what really arrived at Cloudinary. A file that is too big, too long or not a video is deleted again.
 * Returns null when nothing usable is there.
 */
export async function verifyUploadedVideo(publicId: string): Promise<{ ok: true; stored: StoredEvidence; durationSec: number | null } | { ok: false; reason: string }> {
  configure();
  let r: { bytes: number; format: string; duration?: number; width?: number; height?: number };
  try {
    r = await cloudinary.api.resource(publicId, { resource_type: "video", type: "authenticated" });
  } catch (e) {
    const status = (e as { error?: { http_code?: unknown } } | null)?.error?.http_code;
    if (status !== 404) captureServerFailure("evidence.verify-video", (e as { error?: unknown } | null)?.error ?? e); // 404: it never arrived
    return { ok: false, reason: "The video did not finish uploading. Please try again." };
  }
  const format = String(r.format ?? "").toLowerCase();
  const problem = !(VIDEO_FORMATS as readonly string[]).includes(format)
    ? "Only MP4, MOV or WebM videos are accepted."
    : r.bytes > MAX_VIDEO_BYTES
      ? `The video is larger than ${MAX_VIDEO_BYTES / 1024 / 1024} MB.`
      : typeof r.duration !== "number"
        ? "The video's length cannot be read. Please save it as MP4 and try again."
        : r.duration > MAX_VIDEO_SECONDS
          ? `The video is longer than ${MAX_VIDEO_SECONDS / 60} minutes.`
          : null;
  if (problem) {
    await destroyEvidence({ provider: "cloudinary", storageKey: publicId, kind: "VIDEO" });
    return { ok: false, reason: problem };
  }
  return {
    ok: true,
    stored: { provider: "cloudinary", storageKey: publicId, format, bytes: r.bytes, width: r.width ?? null, height: r.height ?? null },
    durationSec: typeof r.duration === "number" ? r.duration : null,
  };
}

// ───────── reading (admins only; callers check the permission)

type EvidenceRef = { provider: string; storageKey: string; format: string; kind: "PHOTO" | "VIDEO" };

/** A Cloudinary link that works for a few minutes only. */
export function expiringLink(e: EvidenceRef, minutes = 10): string {
  configure();
  return cloudinary.utils.private_download_url(e.storageKey, e.format, {
    resource_type: e.kind === "VIDEO" ? "video" : "image",
    type: "authenticated",
    expires_at: Math.floor(Date.now() / 1000) + minutes * 60,
    attachment: false,
  });
}

/** The bytes of a photo, for streaming to a signed-in admin. */
export async function readEvidencePhoto(e: EvidenceRef): Promise<Buffer | null> {
  if (e.provider === "local-private") {
    if (!LOCAL_NAME.test(e.storageKey)) return null;
    try {
      return await readFile(path.join(LOCAL_DIR, e.storageKey));
    } catch {
      return null;
    }
  }
  if (e.provider !== "cloudinary" || !cloudinaryConfigured()) return null;
  const res = await fetch(expiringLink(e, 2), { cache: "no-store", signal: AbortSignal.timeout(20_000) });
  if (!res.ok) return null;
  return Buffer.from(await res.arrayBuffer());
}

export async function destroyEvidence(e: { provider: string; storageKey: string; kind: "PHOTO" | "VIDEO" }): Promise<void> {
  try {
    if (e.provider === "cloudinary" && cloudinaryConfigured()) {
      configure();
      await cloudinary.uploader.destroy(e.storageKey, { resource_type: e.kind === "VIDEO" ? "video" : "image", type: "authenticated", invalidate: true });
    } else if (e.provider === "local-private" && LOCAL_NAME.test(e.storageKey)) {
      await unlink(path.join(LOCAL_DIR, e.storageKey));
    }
  } catch {
    // already gone
  }
}
