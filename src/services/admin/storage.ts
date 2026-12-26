import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import https from "node:https";
import type { IncomingMessage } from "node:http";
import path from "node:path";
import { v2 as cloudinary } from "cloudinary";
import { assertSafeRemoteUrl, safeLookup } from "./catalogue/url-safety";
import { captureServerFailure } from "@/lib/monitoring/server";

export const MEDIA_FOLDERS = ["products", "modifications", "gallery", "brand", "general"] as const;
export const ALLOWED_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
export const MAX_UPLOAD_PIXELS = 40_000_000;

/** The stored file extension for an allowed type, or null. Never reads inherited keys such as "__proto__". */
export const extensionFor = (mime: string): string | null => (Object.hasOwn(ALLOWED_MIME, mime) ? ALLOWED_MIME[mime] : null);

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

// ───────── checks for uploaded files

const EXTENSIONS: Record<string, string[]> = {
  "image/jpeg": ["jpg", "jpeg", "jpe", "jfif"],
  "image/png": ["png"],
  "image/webp": ["webp"],
  "image/avif": ["avif"],
};
// a name like photo.php.jpg is how files get run as code on badly configured servers
const RISKY = new Set(
  "php php3 php4 php5 php7 php8 phtml phar inc asp aspx ashx jsp jspx cgi pl py rb sh bash bat cmd com exe dll msi scr ps1 vbs hta js mjs cjs html htm xhtml shtml svg svgz xml swf jar htaccess".split(" "),
);

/** Why the browser's file name is refused, or null. The name is never used for storage; this only catches disguised files. */
export function fileNameProblem(name: string, mime: string): string | null {
  if (!name || name.length > 200 || /[/\\\u0000-\u001f]/.test(name) || name.includes("..")) return "The file name is not allowed.";
  const parts = name.toLowerCase().split(".");
  const ext = parts.length > 1 ? parts[parts.length - 1] : "";
  if (!(Object.hasOwn(EXTENSIONS, mime) && EXTENSIONS[mime].includes(ext))) return "The file name does not end in the image's real type.";
  if (parts.slice(1, -1).some((p) => RISKY.has(p))) return "The file name has a second, unsafe extension.";
  return null;
}

/** Width and height read from the file header, without decoding it. Null when the header cannot be read. */
export function imageSize(buf: Buffer, mime: string): { width: number; height: number } | null {
  try {
    if (mime === "image/png") return buf.subarray(12, 16).toString("ascii") === "IHDR" ? { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) } : null;
    if (mime === "image/jpeg") return jpegSize(buf);
    if (mime === "image/webp") return webpSize(buf);
    if (mime === "image/avif") return avifSize(buf);
  } catch {
    return null; // read past the end: a cut-off or forged header
  }
  return null;
}

function jpegSize(buf: Buffer) {
  for (const s of jpegSegments(buf)) {
    // SOF0–SOF15 except DHT (C4), JPG (C8) and DAC (CC)
    if (s.marker >= 0xc0 && s.marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(s.marker)) return { height: buf.readUInt16BE(s.start + 5), width: buf.readUInt16BE(s.start + 7) };
  }
  return null;
}

function webpSize(buf: Buffer) {
  const chunk = buf.subarray(12, 16).toString("ascii");
  if (chunk === "VP8X") return { width: buf.readUIntLE(24, 3) + 1, height: buf.readUIntLE(27, 3) + 1 };
  if (chunk === "VP8L" && buf[20] === 0x2f) {
    const bits = buf.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  if (chunk === "VP8 " && buf[23] === 0x9d && buf[24] === 0x01 && buf[25] === 0x2a) return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
  return null;
}

/** AVIF keeps sizes in "ispe" boxes (one per image item, tiles included): the largest is the picture. */
function avifSize(buf: Buffer) {
  let best: { width: number; height: number } | null = null;
  for (let i = buf.indexOf("ispe"); i >= 4; i = buf.indexOf("ispe", i + 4)) {
    if (buf.readUInt32BE(i - 4) !== 20) continue;
    const size = { width: buf.readUInt32BE(i + 8), height: buf.readUInt32BE(i + 12) };
    if (!best || size.width * size.height > best.width * best.height) best = size;
  }
  return best;
}

/** Header segments of a JPEG up to the image data. Throws on a broken structure. */
function* jpegSegments(buf: Buffer): Generator<{ marker: number; start: number; end: number }> {
  let i = 2;
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff) throw new Error("Broken JPEG");
    const marker = buf[i + 1];
    if (marker === 0xff) {
      i++; // fill byte
      continue;
    }
    const end = i + 2 + buf.readUInt16BE(i + 2);
    if (end > buf.length) throw new Error("Broken JPEG");
    yield { marker, start: i, end };
    if (marker === 0xda) return; // start of scan: image data follows
    i = end;
  }
  throw new Error("Broken JPEG");
}

/** Page or script code hidden at the start or end of an "image" (a polyglot file). Cheap, not a full scan. */
export function hasEmbeddedCode(buf: Buffer): boolean {
  const edges = (buf.subarray(0, 4096).toString("latin1") + "\n" + buf.subarray(Math.max(0, buf.length - 4096)).toString("latin1")).toLowerCase();
  return ["<script", "<?php", "<html", "<svg", "<iframe", "<object", "<embed", "<body", "javascript:"].some((s) => edges.includes(s));
}

/**
 * A JPEG without its EXIF, XMP, IPTC and comments (camera details and GPS position) and without anything after the
 * end of the picture. The picture data is copied as it is, so it looks the same; only the rotation flag is kept.
 * Returns null when the file is not a complete JPEG.
 */
export function stripJpegMetadata(buf: Buffer): Buffer | null {
  try {
    const keep: Buffer[] = [buf.subarray(0, 2)];
    let orientation = 1;
    let scan: { start: number; end: number } | null = null;
    for (const s of jpegSegments(buf)) {
      const body = buf.subarray(s.start + 4, s.end);
      if (s.marker === 0xe1) {
        if (body.subarray(0, 6).toString("latin1") === "Exif\0\0") orientation = exifOrientation(body.subarray(6)) ?? orientation;
        continue; // EXIF and XMP
      }
      if (s.marker === 0xed || s.marker === 0xfe) continue; // IPTC, comments
      if (s.marker === 0xe2 && body.subarray(0, 4).toString("latin1") === "MPF\0") continue; // index of extra pictures, removed below
      if (s.marker === 0xda) scan = s;
      else keep.push(buf.subarray(s.start, s.end));
    }
    if (!scan) return null;
    const eoi = endOfImage(buf, scan.end);
    if (eoi === null) return null;
    const exif = orientation > 1 && orientation <= 8 ? [orientationSegment(orientation)] : [];
    return Buffer.concat([keep[0], ...exif, ...keep.slice(1), buf.subarray(scan.start, eoi)]);
  } catch {
    return null;
  }
}

/** Position just after the end-of-image marker, walking image data and the segments between progressive scans. */
function endOfImage(buf: Buffer, from: number): number | null {
  let j = from;
  while (j + 1 < buf.length) {
    if (buf[j] !== 0xff) {
      j++;
      continue;
    }
    const m = buf[j + 1];
    if (m === 0xd9) return j + 2;
    if (m === 0x00 || m === 0xff || (m >= 0xd0 && m <= 0xd7)) j++; // stuffed byte, fill, restart marker
    else j += 2 + buf.readUInt16BE(j + 2); // DHT, SOS and so on between scans
  }
  return null;
}

function exifOrientation(tiff: Buffer): number | null {
  const le = tiff.subarray(0, 2).toString("latin1") === "II";
  const u16 = (o: number) => (le ? tiff.readUInt16LE(o) : tiff.readUInt16BE(o));
  const u32 = (o: number) => (le ? tiff.readUInt32LE(o) : tiff.readUInt32BE(o));
  const ifd = u32(4);
  for (let n = 0, count = u16(ifd); n < count; n++) {
    const entry = ifd + 2 + n * 12;
    if (u16(entry) === 0x0112) return u16(entry + 8);
  }
  return null;
}

/** The smallest EXIF block: only the orientation, so phone photos keep their rotation. */
function orientationSegment(orientation: number): Buffer {
  const tiff = Buffer.from([0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, 0, 0, 0, 0]);
  const body = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), tiff]);
  const head = Buffer.from([0xff, 0xe1, 0, 0]);
  head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([head, body]);
}

// ───────── storing

export type StoredFile = {
  url: string;
  publicId: string | null;
  provider: "cloudinary" | "local";
  width: number | null;
  height: number | null;
  bytes: number;
  /** file format, e.g. "jpg" */
  format: string;
  /** sha256 of the file as stored, used to upload the same photo only once */
  contentHash: string;
};

export async function storeImage(buf: Buffer, mime: string, folder: string): Promise<StoredFile> {
  const ext = extensionFor(mime);
  if (!ext) throw new Error("Unsupported image type.");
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
 * Downloads a remote image from an allowed supplier site (every redirect checked again), enforces the 10 MB limit
 * while streaming, validates type by magic bytes and uploads it to Cloudinary under `onespot/<folder>`.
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

/** One request. The connection only goes to addresses that `safeLookup` checked. */
function request(u: URL, signal: AbortSignal): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const req = https.get(u, { lookup: safeLookup, signal, headers: { "User-Agent": "OnespotCatalogueImport/1.0 (+authorised catalogue import)", "Accept-Encoding": "identity" } }, resolve);
    req.on("error", reject);
  });
}

/** The download half of `uploadFromUrl`: validated bytes plus their hash, so a caller can skip a photo it already has. */
export async function downloadRemoteImage(url: string): Promise<{ buf: Buffer; mime: string; contentHash: string }> {
  const signal = AbortSignal.timeout(30_000);
  let u = new URL(url);
  let res: IncomingMessage | null = null;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    assertSafeRemoteUrl(u);
    res = await request(u, signal);
    const status = res.statusCode ?? 0;
    if (status >= 300 && status < 400 && res.headers.location) {
      res.resume();
      if (hop === MAX_REDIRECTS) throw new Error("Too many redirects.");
      u = new URL(res.headers.location, u);
      continue;
    }
    break;
  }
  const status = res?.statusCode ?? 0;
  if (!res || status < 200 || status >= 300) {
    res?.resume();
    throw new Error(`Image download failed: HTTP ${status || "?"}`);
  }
  if (Number(res.headers["content-length"] ?? 0) > MAX_REMOTE_IMAGE_BYTES) {
    res.destroy();
    throw new Error("Image is larger than 10 MB.");
  }
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of res as AsyncIterable<Buffer>) {
    total += chunk.length;
    if (total > MAX_REMOTE_IMAGE_BYTES) {
      res.destroy();
      throw new Error("Image is larger than 10 MB.");
    }
    chunks.push(chunk);
  }
  const buf = Buffer.concat(chunks);
  if (!buf.length) throw new Error("Empty response.");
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
  } catch (e) {
    // file already gone or provider error — the DB row removal still proceeds
    if ((e as { code?: unknown } | null)?.code !== "ENOENT") captureServerFailure("storage.delete", e);
  }
}
