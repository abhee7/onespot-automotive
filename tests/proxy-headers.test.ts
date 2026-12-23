// src/proxy.ts and the headers in next.config.ts: content security policy, request ids, the admin gate and the
// same-origin rule for admin API changes.
import { NextRequest } from "next/server";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { SignJWT } from "jose";
import { describe, expect, it } from "vitest";
import nextConfig from "../next.config";
import { config, proxy } from "@/proxy";
import { SESSION_COOKIE, authSecret, signToken } from "@/lib/auth/token";

type Opts = { method?: string; headers?: Record<string, string>; cookie?: string };
function call(path: string, { method = "GET", headers = {}, cookie }: Opts = {}) {
  const url = new URL(path, "https://shop.example.com");
  const req = new NextRequest(url, { method, headers: { host: url.host, ...headers, ...(cookie ? { cookie: `${SESSION_COOKIE}=${cookie}` } : {}) } });
  return proxy(req);
}
const csp = (res: Response) => res.headers.get("content-security-policy") ?? "";
const directive = (policy: string, name: string) => policy.split("; ").find((d) => d.startsWith(`${name} `) || d === name);
/** The request headers the page will see, as NextResponse.next passes them on. */
const forwarded = (res: Response, name: string) => res.headers.get(`x-middleware-request-${name}`);
const validCookie = () => signToken({ sub: "u1", sid: "s1" });

describe("content security policy", () => {
  it("has a fresh nonce for scripts only, on the response and on the request the page renders", async () => {
    const [a, b] = [await call("/"), await call("/")];
    const nonce = /'nonce-([A-Za-z0-9+/=]+)'/.exec(csp(a))?.[1];
    expect(nonce).toBeTruthy();
    expect(csp(b)).not.toContain(nonce!);
    expect(directive(csp(a), "script-src")).toBe(`script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`);
    expect(directive(csp(a), "style-src")).toBe("style-src 'self' 'unsafe-inline'");
    expect(forwarded(a, "content-security-policy")).toBe(csp(a));
    expect(forwarded(a, "x-nonce")).toBe(nonce);
  });

  it("closes everything else", async () => {
    const policy = csp(await call("/shop"));
    for (const d of ["default-src 'self'", "object-src 'none'", "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'", "connect-src 'self'", "font-src 'self'", "upgrade-insecure-requests"]) {
      expect(policy.split("; ")).toContain(d);
    }
    expect(policy).not.toContain("unsafe-eval");
  });

  it("frames only Google Maps on store pages, and nothing in the admin", async () => {
    expect(directive(csp(await call("/contact")), "frame-src")).toBe("frame-src https://www.google.com");
    expect(directive(csp(await call("/admin/login")), "frame-src")).toBe("frame-src 'none'");
    expect(directive(csp(await call("/admin/products")), "frame-src")).toBe("frame-src 'none'");
  });

  it("allows supplier image hosts in the admin only", async () => {
    expect(directive(csp(await call("/products/x")), "img-src")).toBe("img-src 'self' data: https://res.cloudinary.com https://images.unsplash.com");
    expect(directive(csp(await call("/admin/login")), "img-src")).toContain("https://cdn.shopify.com https://powertronicecu.com https://racedynamics.com");
  });

  it("does not ask for https on this computer, so `next start` keeps working", async () => {
    for (const host of ["localhost:3000", "127.0.0.1:3000"]) {
      const res = await proxy(new NextRequest(`http://${host}/`, { headers: { host } }));
      expect(csp(res)).not.toContain("upgrade-insecure-requests");
    }
  });

  it("is on every answer, redirects and refusals included", async () => {
    for (const res of [await call("/admin/products"), await call("/api/admin/upload"), await call("/api/admin/upload", { method: "POST", headers: { origin: "https://evil.example" } })]) {
      expect(csp(res)).toContain("script-src");
      expect(res.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/);
    }
  });
});

describe("request id", () => {
  it("is new for every request and replaces the visitor's own value", async () => {
    const res = await call("/", { headers: { "x-request-id": "attacker-chosen" } });
    const id = res.headers.get("x-request-id");
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(forwarded(res, "x-request-id")).toBe(id);
    expect((await call("/")).headers.get("x-request-id")).not.toBe(id);
  });
});

describe("admin gate", () => {
  const location = (res: Response) => res.headers.get("location") ?? "";

  it("sends visitors without a session to the sign-in page, keeping where they were going", async () => {
    expect(location(await call("/admin"))).toBe("https://shop.example.com/admin/login");
    const to = new URL(location(await call("/admin/orders?status=NEW")));
    expect(to.pathname).toBe("/admin/login");
    expect(to.searchParams.get("next")).toBe("/admin/orders?status=NEW");
  });

  it("cannot be skipped by encoding the address or adding a suffix", async () => {
    for (const p of ["/%61dmin/products", "/admin.rsc", "/admin/products.rsc"]) expect(location(await call(p)), p).toContain("/admin/login");
  });

  it("lets the sign-in, forgotten-password and reset pages through, but not the second-factor pages", async () => {
    for (const p of ["/admin/login", "/admin/forgot", "/admin/reset"]) expect((await call(p)).headers.get("location"), p).toBeNull();
    for (const p of ["/admin/verify", "/admin/mfa-setup", "/admin/login/x"]) expect(location(await call(p)), p).toContain("/admin/login");
  });

  it("accepts a correctly signed cookie and nothing else", async () => {
    expect((await call("/admin/verify", { cookie: await validCookie() })).headers.get("location")).toBeNull();
    const key = new TextEncoder().encode(authSecret());
    const forged = [
      "not-a-token",
      (await validCookie()).slice(0, -2) + "xx",
      await new SignJWT({ sid: "s1" }).setProtectedHeader({ alg: "HS256" }).setSubject("u1").setAudience("someone-else").setExpirationTime("1h").sign(key),
      await new SignJWT({ sid: "s1" }).setProtectedHeader({ alg: "HS256" }).setSubject("u1").setAudience("onespot-admin").setExpirationTime(Math.floor(Date.now() / 1000) - 60).sign(key),
      await new SignJWT({ sid: "s1" }).setProtectedHeader({ alg: "HS256" }).setSubject("u1").setAudience("onespot-admin").setExpirationTime("1h").sign(new TextEncoder().encode("x".repeat(48))),
    ];
    for (const cookie of forged) expect(location(await call("/admin", { cookie }))).toContain("/admin/login");
  });

  it("answers admin API calls without a session with 401 JSON", async () => {
    const res = await call("/api/admin/catalogue/export");
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Unauthorized" });
  });

  it("never lets admin pages or answers be cached", async () => {
    expect((await call("/admin/login")).headers.get("cache-control")).toBe("no-store");
    expect((await call("/api/admin/upload")).headers.get("cache-control")).toBe("no-store");
    expect((await call("/shop")).headers.get("cache-control")).toBeNull();
  });
});

describe("order support uploads", () => {
  it("lets only the order support page send videos to Cloudinary", async () => {
    expect(directive(csp(await call("/order-support")), "connect-src")).toBe("connect-src 'self' https://api.cloudinary.com");
    expect(directive(csp(await call("/checkout")), "connect-src")).toBe("connect-src 'self'");
    expect(directive(csp(await call("/admin/complaints")), "connect-src")).toBe("connect-src 'self'");
  });

  it("refuses uploads from other sites and never caches the answers", async () => {
    for (const path of ["/api/order-support/photo", "/api/order-support/video"]) {
      const bad = await call(path, { method: "POST", headers: { origin: "https://evil.example" } });
      expect(bad.status, path).toBe(403);
      const good = await call(path, { method: "POST", headers: { origin: "https://shop.example.com" } });
      expect(good.headers.get("x-middleware-next"), path).toBe("1");
      expect(good.headers.get("cache-control"), path).toBe("no-store");
    }
    expect((await call("/api/order-support/photo", { method: "POST", headers: {} })).status).toBe(403);
  });
});

describe("admin API changes come from our own pages only", () => {
  const post = async (headers: Record<string, string>, method = "POST") => call("/api/admin/upload", { method, headers, cookie: await validCookie() });

  it.each([
    ["another site", { origin: "https://evil.example" }],
    ["a look-alike", { origin: "https://shop.example.com.evil.example" }],
    ["an opaque origin", { origin: "null" }],
    ["no origin and no fetch metadata", {}],
    ["no origin, cross-site fetch", { "sec-fetch-site": "cross-site" }],
  ])("refuses %s with 403", async (_label, headers) => {
    const res = await post(headers);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "Forbidden" });
  });

  it("checks every method that changes something", async () => {
    for (const m of ["PUT", "PATCH", "DELETE", "OPTIONS"]) expect((await post({ origin: "https://evil.example" }, m)).status, m).toBe(403);
  });

  it("lets same-origin requests through to the session check", async () => {
    expect((await post({ origin: "https://shop.example.com" })).headers.get("x-middleware-next")).toBe("1");
    expect((await post({ "sec-fetch-site": "same-origin" })).headers.get("x-middleware-next")).toBe("1");
    expect((await call("/api/admin/upload", { method: "POST", headers: { origin: "https://shop.example.com" } })).status).toBe(401);
  });

  it("leaves reads alone", async () => {
    expect((await call("/api/admin/catalogue/export", { headers: { origin: "https://evil.example" }, cookie: await validCookie() })).status).toBe(200);
  });
});

describe("matcher", () => {
  const matches = (url: string) => unstable_doesMiddlewareMatch({ config, url });
  it.each(["/", "/shop", "/products/helmet.png", "/admin", "/admin/products", "/admin/logo.png", "/api/search", "/api/admin/upload"])("runs on %s", (url) => {
    expect(matches(url)).toBe(true);
  });
  it.each(["/_next/static/chunks/a.js", "/_next/image", "/images/brand/logo.png", "/uploads/a.jpg", "/favicon.ico", "/robots.txt"])("skips the file %s", (url) => {
    expect(matches(url)).toBe(false);
  });
  it("does not exempt prefetches (that would let anyone skip the gate)", () => {
    expect(JSON.stringify(config.matcher)).not.toContain("missing");
  });
});

describe("next.config.ts headers", () => {
  const rules = async () => (await nextConfig.headers!()) as { source: string; headers: { key: string; value: string }[] }[];
  const value = (list: { key: string; value: string }[], key: string) => list.find((h) => h.key === key)?.value;

  it("sets the browser protections on every path", async () => {
    const all = (await rules()).find((r) => r.source === "/:path*")!.headers;
    expect(value(all, "X-Content-Type-Options")).toBe("nosniff");
    expect(value(all, "X-Frame-Options")).toBe("DENY");
    expect(value(all, "Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(value(all, "Cross-Origin-Opener-Policy")).toBe("same-origin");
    expect(value(all, "Permissions-Policy")).toBe("camera=(), microphone=(), geolocation=(), payment=(self), usb=(), browsing-topics=()");
    // HSTS only in production builds (tests run as "test")
    expect(value(all, "Strict-Transport-Security")).toBeUndefined();
  });

  it("sends no referrer from the reset page, after the general rule so it wins", async () => {
    const list = await rules();
    const reset = list.findIndex((r) => r.source === "/admin/reset");
    expect(value(list[reset].headers, "Referrer-Policy")).toBe("no-referrer");
    expect(reset).toBeGreaterThan(list.findIndex((r) => r.source === "/:path*"));
  });

  it("sandboxes uploaded files", async () => {
    const uploads = (await rules()).find((r) => r.source === "/uploads/:path*")!.headers;
    expect(value(uploads, "Content-Security-Policy")).toBe("default-src 'none'; sandbox");
  });
});
