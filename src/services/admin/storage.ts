import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { v2 as cloudinary } from "cloudinary";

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
};

export async function storeImage(buf: Buffer, mime: string, folder: string): Promise<StoredFile> {
  const ext = ALLOWED_MIME[mime];
  if (cloudinaryConfigured()) {
    configure();
    const res = await new Promise<{ secure_url: string; public_id: string; width: number; height: number; bytes: number }>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { folder: `onespot/${folder}`, resource_type: "image" },
        (err, result) => (err || !result ? reject(err ?? new Error("Upload failed")) : resolve(result)),
      );
      stream.end(buf);
    });
    return { url: res.secure_url, publicId: res.public_id, provider: "cloudinary", width: res.width, height: res.height, bytes: res.bytes };
  }
  await mkdir(UPLOAD_DIR, { recursive: true });
  const name = `${randomBytes(12).toString("hex")}.${ext}`;
  await writeFile(path.join(UPLOAD_DIR, name), buf);
  return { url: `/uploads/${name}`, publicId: null, provider: "local", width: null, height: null, bytes: buf.length };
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
