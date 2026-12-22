import { EventEmitter } from "node:events";
import { Readable } from "node:stream";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  process.env.DATABASE_URL = "postgresql://u:p@localhost:5432/test";
  return {
    dns: {} as Record<string, { address: string; family: number }[]>,
    responses: [] as { status: number; headers: Record<string, string>; body?: Buffer }[],
    requested: [] as { url: string; lookup: unknown }[],
  };
});
vi.mock("server-only", () => ({}));
vi.mock("node:dns", () => ({
  lookup: (host: string, _opts: object, cb: (e: Error | null, a?: unknown) => void) => (h.dns[host] ? cb(null, h.dns[host]) : cb(Object.assign(new Error("ENOTFOUND"), { code: "ENOTFOUND" }))),
}));
vi.mock("node:https", () => ({
  default: {
    get: (u: URL, opts: { lookup: unknown }, cb: (res: unknown) => void) => {
      h.requested.push({ url: u.href, lookup: opts.lookup });
      const req = new EventEmitter();
      const next = h.responses.shift();
      queueMicrotask(() => {
        if (!next) return req.emit("error", new Error("no response"));
        cb(Object.assign(Readable.from(next.body ? [next.body] : []), { statusCode: next.status, headers: next.headers }));
      });
      return req;
    },
  },
}));
vi.mock("@prisma/adapter-pg", () => ({ PrismaPg: class {} }));
vi.mock("@/generated/prisma/client", () => ({ PrismaClient: class {} }));

import { assertSafeRemoteUrl, isPublicAddress, safeLookup } from "@/services/admin/catalogue/url-safety";
import { downloadRemoteImage } from "@/services/admin/storage";
import { checkDatabaseUrl } from "@/lib/db";
import { csvEscape, toCsv } from "@/services/admin/catalogue/csv";

beforeEach(() => {
  h.dns = {};
  h.responses = [];
  h.requested = [];
});

describe("assertSafeRemoteUrl (image download allow-list)", () => {
  it.each(["https://cdn.shopify.com/s/files/1/a.jpg", "https://powertronicecu.com/wp-content/a.png", "https://www.powertronicecu.com/a.jpg", "https://racedynamics.com/a.jpg", "https://www.racedynamics.com/a.jpg", "https://cdn.shopify.com:443/a.jpg"])(
    "accepts %s",
    (u) => expect(() => assertSafeRemoteUrl(new URL(u))).not.toThrow(),
  );
  it.each([
    "http://cdn.shopify.com/a.jpg",
    "ftp://cdn.shopify.com/a.jpg",
    "file:///etc/passwd",
    "https://cdn.shopify.com:8443/a.jpg",
    "https://user:pass@cdn.shopify.com/a.jpg",
    "https://images.unsplash.com/photo-1",
    "https://example.com/a.jpg",
    "https://cdn.shopify.com.evil.example/a.jpg",
    "https://evilracedynamics.com/a.jpg",
    "https://shop.powertronicecu.com/a.jpg",
    "https://cdn.shopify.com./a.jpg",
    "https://localhost/a.jpg",
    "https://localhost./a.jpg",
    "https://127.0.0.1/a.jpg",
    "https://2130706433/a.jpg",
    "https://0x7f.1/a.jpg",
    "https://10.0.0.5/a.jpg",
    "https://169.254.169.254/latest/meta-data",
    "https://[::1]/a.jpg",
    "https://[::]/a.jpg",
    "https://[::ffff:127.0.0.1]/a.jpg",
    "https://[fd00::1]/a.jpg",
    "https://metadata.internal/a.jpg",
    "https://metadata.google.internal/a.jpg",
  ])("refuses %s", (u) => {
    expect(() => assertSafeRemoteUrl(new URL(u))).toThrow();
  });
});

describe("isPublicAddress", () => {
  it.each(["151.101.1.69", "104.16.0.1", "2606:4700::6810:1", "2a04:4e42::645"])("public: %s", (a) => expect(isPublicAddress(a)).toBe(true));
  it.each([
    "0.0.0.0", "10.1.2.3", "100.64.0.1", "100.127.255.254", "127.0.0.1", "169.254.169.254", "172.16.0.1", "172.31.255.255", "192.168.1.1", "192.0.0.8",
    "198.18.0.1", "224.0.0.1", "255.255.255.255", "::", "::1", "fe80::1", "fc00::1", "fd12:3456::1", "ff02::1", "::ffff:127.0.0.1", "::ffff:10.0.0.1",
    "64:ff9b::a00:1", "2001:db8::1", "2002:7f00:1::", "2001:0:4136:e378::1", "not an ip",
  ])("refused: %s", (a) => expect(isPublicAddress(a)).toBe(false));
});

describe("safeLookup (the addresses the download connects to)", () => {
  const resolve = (host: string, all: boolean) =>
    new Promise<unknown>((ok, fail) => safeLookup(host, { all } as never, ((e: Error | null, a: unknown, f?: number) => (e ? fail(e) : ok(all ? a : { a, f }))) as never));

  it("passes public addresses on, in the form the caller asked for", async () => {
    h.dns["cdn.shopify.com"] = [{ address: "151.101.1.69", family: 4 }, { address: "2a04:4e42::645", family: 6 }];
    await expect(resolve("cdn.shopify.com", true)).resolves.toHaveLength(2);
    await expect(resolve("cdn.shopify.com", false)).resolves.toEqual({ a: "151.101.1.69", f: 4 });
  });

  it("refuses the whole name when any address is internal (DNS rebinding)", async () => {
    h.dns["racedynamics.com"] = [{ address: "104.16.0.1", family: 4 }, { address: "169.254.169.254", family: 4 }];
    await expect(resolve("racedynamics.com", true)).rejects.toThrow("private or local");
    h.dns["powertronicecu.com"] = [{ address: "::ffff:127.0.0.1", family: 6 }];
    await expect(resolve("powertronicecu.com", false)).rejects.toThrow("private or local");
  });

  it("fails when the name does not resolve", async () => {
    await expect(resolve("cdn.shopify.com", true)).rejects.toThrow("ENOTFOUND");
  });
});

describe("downloadRemoteImage", () => {
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

  it("connects through the checked lookup and follows an allowed redirect", async () => {
    h.responses = [{ status: 301, headers: { location: "https://www.racedynamics.com/a.png" } }, { status: 200, headers: {}, body: PNG }];
    await expect(downloadRemoteImage("https://racedynamics.com/a.png")).resolves.toMatchObject({ mime: "image/png" });
    expect(h.requested.map((r) => r.url)).toEqual(["https://racedynamics.com/a.png", "https://www.racedynamics.com/a.png"]);
    expect(h.requested.every((r) => r.lookup === safeLookup)).toBe(true);
  });

  it.each(["https://169.254.169.254/latest/meta-data/", "http://cdn.shopify.com/a.png", "https://evil.example/a.png", "/relative-but-same-host/../../a.png?x=1#y"])(
    "checks every redirect hop again: %s",
    async (location) => {
      h.responses = [{ status: 302, headers: { location: location.startsWith("/") ? "https://localhost/a.png" : location } }, { status: 200, headers: {}, body: PNG }];
      await expect(downloadRemoteImage("https://cdn.shopify.com/a.png")).rejects.toThrow();
      expect(h.requested).toHaveLength(1);
    },
  );

  it("refuses a start address off the allow-list without connecting", async () => {
    await expect(downloadRemoteImage("https://127.0.0.1/a.png")).rejects.toThrow("allowed supplier");
    expect(h.requested).toHaveLength(0);
  });

  it("refuses too many redirects, non-images and oversized files", async () => {
    h.responses = Array.from({ length: 5 }, () => ({ status: 302, headers: { location: "https://cdn.shopify.com/b.png" } }));
    await expect(downloadRemoteImage("https://cdn.shopify.com/a.png")).rejects.toThrow("Too many redirects");
    h.responses = [{ status: 200, headers: {}, body: Buffer.from("<html>not an image</html>") }];
    await expect(downloadRemoteImage("https://cdn.shopify.com/a.png")).rejects.toThrow("not a supported image");
    h.responses = [{ status: 200, headers: { "content-length": String(50 * 1024 * 1024) }, body: PNG }];
    await expect(downloadRemoteImage("https://cdn.shopify.com/a.png")).rejects.toThrow("larger than 10 MB");
    h.responses = [{ status: 404, headers: {} }];
    await expect(downloadRemoteImage("https://cdn.shopify.com/a.png")).rejects.toThrow("HTTP 404");
  });
});

describe("checkDatabaseUrl", () => {
  it("refuses an unencrypted or unchecked connection to another machine", () => {
    for (const q of ["sslmode=disable", "sslmode=no-verify", "ssl=false", "ssl=0", "sslmode=require&sslmode=disable"]) {
      expect(() => checkDatabaseUrl(`postgresql://u:secret@db.example.com/x?${q}`), q).toThrow("verify-full");
    }
  });

  it("never puts the address or password in the message", () => {
    try {
      checkDatabaseUrl("postgresql://u:hunter2-secret@db.example.com/x?sslmode=disable");
    } catch (e) {
      expect(String(e)).not.toMatch(/hunter2|db\.example\.com/);
    }
  });

  it("accepts encrypted remote connections and anything local", () => {
    for (const u of [
      "postgresql://u:p@ep-x.eu-west-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require",
      "postgresql://u:p@db.example.com/x?sslmode=verify-full",
      "postgresql://u:p@localhost:5432/x",
      "postgresql://u:p@127.0.0.1/x?sslmode=disable",
    ]) expect(() => checkDatabaseUrl(u), u).not.toThrow();
  });

  it("only warns, once and without the address, when sslmode is missing", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    checkDatabaseUrl("postgresql://u:p@db.example.com/x");
    checkDatabaseUrl("postgresql://u:p@db.example.com/y");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0])).not.toContain("db.example.com");
    warn.mockRestore();
  });
});

describe("CSV formula injection", () => {
  it.each(["=SUM(1+1)", "+1+1", "-1+1", "@cmd", "\tcmd", "\rcmd"])("neutralises %j", (v) => {
    expect(csvEscape(v).replace(/^"/, "").startsWith("'")).toBe(true);
  });
  it("keeps plain negative numbers and quotes separators", () => {
    expect(csvEscape("-5")).toBe("-5");
    expect(csvEscape('a,"b"')).toBe('"a,""b"""');
  });
  it("starts with a UTF-8 BOM and uses CRLF", () => {
    const out = toCsv(["a"], [{ a: "=1" }]);
    expect(out.charCodeAt(0)).toBe(0xfeff);
    expect(out).toContain("\r\n");
  });
});
