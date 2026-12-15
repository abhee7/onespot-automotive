import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { v2 as cloudinary } from "cloudinary";
import { assertSafeRemoteUrl } from "./catalogue/url-safety";

export const MEDIA_FOLDERS = ["products", "modifications", "gallery", "brand", "general"] as const;
export const ALLOWED_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads");

function env(name: string): string {
  return (process.env[name] ?? "").trim().replace(/^["']|["']$/g, "");
}

export function cloudinaryConfigured(): boolean {
  return !!(env("CLOUDINARY_CLOUD_NAME") && env("CLOUDINARY_API_KEY") && env("CLOUDINARY_API_SECRET"));
}

function configure() {
  cloudinary.config({
    cloud_name: env("CLOUDINARY_CLOUD_NAME"),
    api_key: env("CLOUDINARY_API_KEY"),
    api_secret: env("CLOUDINARY_API_SECRET"),
    secure: true,
  });
}

/** Verify the bytes really look like the declared image type. */
export function sniffMatches(buf: Buffer, mime: string): boolean {
  if (mime === "image/jpeg") return buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (mime === "image/png") return buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (mime === "image/webp") return buf.length > 12 && buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP";
  if (mime === "image/avif") return buf.length > 12 && buf.subarray(4, 8).toString("ascii") === "ftyp" && /avif|avis/.test(buf.subarray(8, 16).toString("ascii"));
  return false;
}

export type StoredFile = {
  url: string;
  publicId: string | null;
  provider: "cloudinary" | "local";
  width: number | null;
  height: number | null;
  bytes: number;
  /** file format, e.g. "jpg" */
  format: string;
  /** sha256 of the original file, used to upload the same photo only once */
  contentHash: string;
};

export async function storeImage(buf: Buffer, mime: string, folder: string): Promise<StoredFile> {
  const ext = ALLOWED_MIME[mime];
  const contentHash = createHash("sha256").update(buf).digest("hex");
  if (cloudinaryConfigured()) {
    configure();
    const res = await new Promise<{ secure_url: string; public_id: string; width: number; height: number; bytes: number }>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { folder: `onespot/${folder}`, resource_type: "image" },
        (err, result) => (err || !result ? reject(err ?? new Error("Upload failed")) : resolve(result)),
      );
      stream.end(buf);
    });
    return { url: res.secure_url, publicId: res.public_id, provider: "cloudinary", width: res.width, height: res.height, bytes: res.bytes, format: ext, contentHash };
  }
  await mkdir(UPLOAD_DIR, { recursive: true });
  const name = `${randomBytes(12).toString("hex")}.${ext}`;
  await writeFile(path.join(UPLOAD_DIR, name), buf);
  return { url: `/uploads/${name}`, publicId: null, provider: "local", width: null, height: null, bytes: buf.length, format: ext, contentHash };
}

export const MAX_REMOTE_IMAGE_BYTES = 10 * 1024 * 1024;

/** Detects the real image type from magic bytes (never trusts the Content-Type header). */
export function detectImageMime(buf: Buffer): string | null {
  for (const mime of Object.keys(ALLOWED_MIME)) if (sniffMatches(buf, mime)) return mime;
  return null;
}

const MAX_REDIRECTS = 3;

/**
 * Downloads a remote image (https only, max 3 redirects, each hop re-validated), enforces the 10 MB limit while
 * streaming, validates type by magic bytes and uploads it to Cloudinary under `onespot/<folder>`.
 * Cloudinary ONLY: throws when it is not configured (no local fallback).
 */
export async function uploadFromUrl(url: string, folder: string): Promise<StoredFile> {
  const { buf, mime } = await downloadRemoteImage(url);
  return storeRemoteImage(buf, mime, folder);
}

/** Cloudinary only: throws when it is not configured. */
export async function storeRemoteImage(buf: Buffer, mime: string, folder: string): Promise<StoredFile> {
  if (!cloudinaryConfigured()) throw new Error("Cloudinary is not configured (CLOUDINARY_CLOUD_NAME / API_KEY / API_SECRET).");
  const stored = await storeImage(buf, mime, folder);
  if (stored.provider !== "cloudinary") throw new Error("Image was not stored in Cloudinary.");
  return stored;
}

/** The download half of `uploadFromUrl`: validated bytes plus their hash, so a caller can skip a photo it already has. */
export async function downloadRemoteImage(url: string): Promise<{ buf: Buffer; mime: string; contentHash: string }> {
  let u = new URL(url);
  let res: Response | null = null;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    assertSafeRemoteUrl(u);
    res = await fetch(u, { headers: { "User-Agent": "OnespotCatalogueImport/1.0 (+authorised catalogue import)" }, signal: AbortSignal.timeout(30_000), redirect: "manual" });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      if (hop === MAX_REDIRECTS) throw new Error("Too many redirects.");
      u = new URL(res.headers.get("location")!, u);
      continue;
    }
    break;
  }
  if (!res || !res.ok) throw new Error(`Image download failed: HTTP ${res?.status ?? "?"}`);
  const declared = Number(res.headers.get("content-length") ?? 0);
  if (declared > MAX_REMOTE_IMAGE_BYTES) throw new Error("Image is larger than 10 MB.");
  const chunks: Uint8Array[] = [];
  let total = 0;
  const reader = res.body?.getReader();
  if (!reader) throw new Error("Empty response.");
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > MAX_REMOTE_IMAGE_BYTES) {
      await reader.cancel();
      throw new Error("Image is larger than 10 MB.");
    }
    chunks.push(value);
  }
  const buf = Buffer.concat(chunks);
  const mime = detectImageMime(buf);
  if (!mime) throw new Error("File is not a supported image (jpeg/png/webp/avif).");
  return { buf, mime, contentHash: createHash("sha256").update(buf).digest("hex") };
}

/** Removes the stored file for an asset. Never throws for missing files. */
export async function destroyStoredFile(asset: { provider: string; url: string; publicId: string | null }): Promise<void> {
  try {
    if (asset.provider === "cloudinary" && asset.publicId && cloudinaryConfigured()) {
      configure();
      await cloudinary.uploader.destroy(asset.publicId, { resource_type: "image" });
    } else if (asset.provider === "local" && asset.url.startsWith("/uploads/")) {
      const file = path.basename(asset.url);
      const full = path.resolve(UPLOAD_DIR, file);
      if (full.startsWith(UPLOAD_DIR + path.sep) && /^[a-f0-9]+\.(jpg|png|webp|avif)$/.test(file)) await unlink(full);
    }
  } catch {
    // file already gone or provider error — the DB row removal still proceeds
  }
}
