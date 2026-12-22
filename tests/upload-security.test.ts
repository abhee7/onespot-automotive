// The admin image upload route against disguised, oversized and booby-trapped files.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  auth: { status: 200 as 200 | 401 | 403 },
  limited: false,
  audits: [] as Record<string, unknown>[],
  stored: [] as Buffer[],
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/guards", () => ({
  getUserForApi: vi.fn(async (permission: string) => {
    expect(permission).toBe("media.upload");
    return h.auth.status === 200 ? { user: { id: "u1", role: "CONTENT_MANAGER", email: "e", name: "n", sessionId: "s" }, status: 200 } : { user: null, status: h.auth.status };
  }),
}));
vi.mock("@/lib/rate-limit", () => ({
  limitKey: (scope: string, id: string) => `${scope}:${id}`,
  hitLimit: vi.fn(async () => ({ limited: h.limited, count: 1, retryAfterSec: 60 })),
}));
vi.mock("@/lib/audit", () => ({
  audit: vi.fn(async (e: Record<string, unknown>) => void h.audits.push(e)),
  reportError: vi.fn(async () => "Something went wrong. (Reference x)"),
}));
vi.mock("@/lib/db", () => ({ db: { mediaAsset: { create: vi.fn(async ({ data }: { data: { url: string } }) => ({ id: "m1", url: data.url })) } } }));
vi.mock("@/services/admin/storage", async (original) => ({
  ...(await original<typeof import("@/services/admin/storage")>()),
  storeImage: vi.fn(async (buf: Buffer, _mime: string, folder: string) => {
    h.stored.push(buf);
    return { url: `/uploads/${folder}.jpg`, publicId: null, provider: "local", width: null, height: null, bytes: buf.length, format: "jpg", contentHash: "x" };
  }),
}));

import { POST } from "@/app/api/admin/upload/route";
import { MAX_UPLOAD_BYTES, imageSize, stripJpegMetadata } from "@/services/admin/storage";

// ───────── tiny but well-formed test images
const seg = (marker: number, body: Buffer) => {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([head, body]);
};
function jpeg({ width = 800, height = 600, orientation = 6, tail = Buffer.alloc(0) } = {}) {
  const tiff = Buffer.from([0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, 0, 0, 0, 0]);
  const sof = Buffer.from([8, 0, 0, 0, 0, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
  sof.writeUInt16BE(height, 1);
  sof.writeUInt16BE(width, 3);
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    seg(0xe1, Buffer.concat([Buffer.from("Exif\0\0", "latin1"), tiff, Buffer.from("GPS 18.5204N 73.8567E Pixel 9", "latin1")])),
    seg(0xe1, Buffer.from("http://ns.adobe.com/xap/1.0/\0<x:xmpmeta>Author Secret</x:xmpmeta>", "latin1")),
    seg(0xfe, Buffer.from("Shot by camera owner", "latin1")),
    seg(0xe2, Buffer.from("ICC_PROFILE\0colour", "latin1")),
    seg(0xc0, sof),
    seg(0xda, Buffer.from([3, 1, 0, 2, 0x11, 3, 0x11, 0, 0x3f, 0])),
    Buffer.from([0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd0, 0x78]),
    Buffer.from([0xff, 0xd9]),
    tail,
  ]);
}
function png(width = 64, height = 64) {
  const ihdr = Buffer.alloc(25);
  ihdr.writeUInt32BE(13, 0);
  ihdr.write("IHDR", 4, "ascii");
  ihdr.writeUInt32BE(width, 8);
  ihdr.writeUInt32BE(height, 12);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), ihdr, Buffer.from([0, 0, 0, 0]), Buffer.from("IEND", "ascii"), Buffer.alloc(4)]);
}

function upload(files: { data: Buffer | string; name: string; type: string }[], extra: Record<string, string> = {}, headers: Record<string, string> = {}) {
  const fd = new FormData();
  for (const f of files) fd.append("file", new File([typeof f.data === "string" ? f.data : new Uint8Array(f.data)], f.name, { type: f.type }));
  for (const [k, v] of Object.entries(extra)) fd.set(k, v);
  return POST(new Request("http://localhost/api/admin/upload", { method: "POST", body: fd, headers }));
}
const one = (data: Buffer | string, name = "photo.jpg", type = "image/jpeg") => upload([{ data, name, type }]);
const lastAudit = () => h.audits.at(-1)!;

beforeEach(() => {
  h.auth.status = 200;
  h.limited = false;
  h.audits = [];
  h.stored = [];
});

describe("who may upload", () => {
  it("refuses signed-out and unpermitted users before reading the body", async () => {
    h.auth.status = 401;
    expect((await one(jpeg())).status).toBe(401);
    h.auth.status = 403;
    expect((await one(jpeg())).status).toBe(403);
    expect(h.stored).toHaveLength(0);
  });

  it("limits uploads per person", async () => {
    h.limited = true;
    const res = await one(jpeg());
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("60");
  });
});

describe("a normal photo", () => {
  it("is stored without camera details or location, keeps its rotation and looks the same", async () => {
    const original = jpeg({ tail: Buffer.from("extra data after the picture") });
    const res = await one(original, "IMG_2024.01.05.JPG");
    expect(res.status).toBe(200);
    const stored = h.stored[0].toString("latin1");
    for (const secret of ["GPS", "Author Secret", "camera owner", "extra data"]) expect(stored).not.toContain(secret);
    expect(stored).toContain("ICC_PROFILE"); // colours unchanged
    expect(imageSize(h.stored[0], "image/jpeg")).toEqual({ width: 800, height: 600 });
    expect(h.stored[0].subarray(-2)).toEqual(Buffer.from([0xff, 0xd9]));
    // picture data copied byte for byte
    expect(h.stored[0].includes(Buffer.from([0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd0, 0x78, 0xff, 0xd9]))).toBe(true);
    // only the orientation survives in the EXIF block
    expect(h.stored[0].includes(Buffer.from([0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6]))).toBe(true);
    expect(lastAudit()).toMatchObject({ action: "MEDIA_UPLOAD", entityId: "m1", data: { mime: "image/jpeg", bytes: h.stored[0].length } });
  });

  it("accepts PNG and a .jpeg / .jfif name", async () => {
    expect((await one(png(), "logo.png", "image/png")).status).toBe(200);
    expect((await one(jpeg(), "a.jpeg")).status).toBe(200);
    expect((await one(jpeg(), "a.jfif")).status).toBe(200);
  });
});

describe("attacks", () => {
  const refused = async (res: Response, status: number) => {
    expect(res.status).toBe(status);
    expect(h.stored).toHaveLength(0);
    expect(lastAudit()).toMatchObject({ action: "MEDIA_UPLOAD", result: "DENIED", severity: "WARNING" });
    expect(Object.keys((lastAudit().data as object) ?? {}).every((k) => k === "mime" || k === "bytes")).toBe(true);
  };

  it("SVG (can carry scripts)", async () => {
    await refused(await one('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', "logo.svg", "image/svg+xml"), 415);
  });

  it("an HTML page renamed to .jpg", async () => {
    await refused(await one("<html><script>alert(document.cookie)</script></html>", "photo.jpg", "image/jpeg"), 415);
  });

  it("a real JPEG named photo.php.jpg", async () => {
    await refused(await one(jpeg(), "photo.php.jpg"), 415);
    await refused(await one(jpeg(), "shell.phtml.jpeg"), 415);
  });

  it("a name that does not end in the real type", async () => {
    await refused(await one(jpeg(), "photo.png"), 415);
    await refused(await one(jpeg(), "photo.jpg.php"), 415);
    await refused(await one(jpeg(), "photo"), 415);
  });

  it("an image with PHP or a script hidden at the end (polyglot)", async () => {
    await refused(await one(jpeg({ tail: Buffer.from("<?php system($_GET['c']); ?>") })), 415);
    await refused(await one(Buffer.concat([png(), Buffer.from("<script>alert(1)</script>")]), "a.png", "image/png"), 415);
  });

  it("a file over the size limit", async () => {
    await refused(await one(Buffer.concat([jpeg(), Buffer.alloc(MAX_UPLOAD_BYTES)])), 413);
  });

  it("a body that says it is huge, before reading it", async () => {
    const res = await upload([{ data: jpeg(), name: "a.jpg", type: "image/jpeg" }], {}, { "content-length": String(50 * 1024 * 1024) });
    await refused(res, 413);
  });

  it("an image with huge dimensions (decompression bomb)", async () => {
    await refused(await one(jpeg({ width: 10_000, height: 10_000 })), 413);
    await refused(await one(png(65_535, 65_535), "a.png", "image/png"), 413);
  });

  it("an image whose size cannot be read", async () => {
    const broken = png();
    broken.write("XXXX", 12, "ascii");
    await refused(await one(broken, "a.png", "image/png"), 415);
    await refused(await one(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]), "a.jpg"), 415);
  });

  it("a JPEG cut off before its end", async () => {
    await refused(await one(jpeg().subarray(0, -2)), 415);
  });

  it.each(["../../etc/passwd.jpg", "..\\..\\x.jpg", "a/b.jpg", "a\u0000.jpg"])("a path in the file name: %j", async (name) => {
    // the form parser passes the name on unchanged; it is refused (and would never be used for storage anyway)
    await refused(await one(jpeg(), name), 415);
  });

  it("type names that are not own keys of the allow-list", async () => {
    for (const type of ["__proto__", "constructor", "toString"]) await refused(await one(jpeg(), "a.jpg", type), 415);
  });

  it("several files at once", async () => {
    const res = await upload([{ data: jpeg(), name: "a.jpg", type: "image/jpeg" }, { data: jpeg(), name: "b.jpg", type: "image/jpeg" }]);
    await refused(res, 400);
  });

  it("an unknown folder is stored as general", async () => {
    await upload([{ data: jpeg(), name: "a.jpg", type: "image/jpeg" }], { folder: "../../etc" });
    expect(lastAudit().summary).toBe("Image uploaded to general");
  });
});

describe("header readers", () => {
  it("read WebP and AVIF sizes without decoding", () => {
    const vp8x = Buffer.alloc(30);
    vp8x.write("RIFF", 0, "ascii");
    vp8x.write("WEBPVP8X", 8, "ascii");
    vp8x.writeUIntLE(1919, 24, 3);
    vp8x.writeUIntLE(1079, 27, 3);
    expect(imageSize(vp8x, "image/webp")).toEqual({ width: 1920, height: 1080 });

    const ispe = (w: number, hgt: number) => {
      const b = Buffer.alloc(20);
      b.writeUInt32BE(20, 0);
      b.write("ispe", 4, "ascii");
      b.writeUInt32BE(w, 12);
      b.writeUInt32BE(hgt, 16);
      return b;
    };
    const avif = Buffer.concat([Buffer.from([0, 0, 0, 0x1c]), Buffer.from("ftypavif", "ascii"), Buffer.alloc(16), ispe(512, 512), ispe(4000, 3000)]);
    expect(imageSize(avif, "image/avif")).toEqual({ width: 4000, height: 3000 });
    expect(imageSize(Buffer.from("RIFFxxxxWEBPVP8 "), "image/webp")).toBeNull();
  });

  it("strip nothing it does not understand", () => {
    expect(stripJpegMetadata(Buffer.from([0xff, 0xd8, 0xff, 0xd9]))).toBeNull();
  });
});
