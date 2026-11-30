import { describe, expect, it } from "vitest";
import { assertSafeRemoteUrl } from "@/services/admin/catalogue/url-safety";
import { csvEscape, toCsv } from "@/services/admin/catalogue/csv";

describe("assertSafeRemoteUrl (SSRF guard for image downloads)", () => {
  it("accepts public https image hosts", () => {
    expect(() => assertSafeRemoteUrl(new URL("https://cdn.shopify.com/s/files/1/a.jpg"))).not.toThrow();
    expect(() => assertSafeRemoteUrl(new URL("https://images.unsplash.com/photo-1"))).not.toThrow();
  });
  it.each([
    "http://cdn.shopify.com/a.jpg",
    "ftp://example.com/a.jpg",
    "file:///etc/passwd",
    "https://localhost/a.jpg",
    "https://127.0.0.1/a.jpg",
    "https://10.0.0.5/a.jpg",
    "https://172.16.4.4/a.jpg",
    "https://192.168.1.1/a.jpg",
    "https://169.254.169.254/latest/meta-data",
    "https://[::1]/a.jpg",
    "https://[fd00::1]/a.jpg",
    "https://metadata.internal/a.jpg",
    "https://user:pass@example.com/a.jpg",
  ])("rejects %s", (u) => {
    expect(() => assertSafeRemoteUrl(new URL(u))).toThrow();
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