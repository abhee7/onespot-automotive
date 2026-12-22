// Regression net for URL, image-host and CSV safety. `it.fails` marks a CONFIRMED BUG: the assertion states the correct
// behaviour and must become a plain `it` once fixed.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { csvEscape } from "@/services/admin/catalogue/csv";
import { assertSafeRemoteUrl } from "@/services/admin/catalogue/url-safety";
import { brandSchema, isAllowedImageUrl, productImageSchema, settingsSchema } from "@/validations/admin";
import { EMPTY_FITMENT, fitmentSchema } from "@/validations/powertronic";

const SCRIPT_URLS = ["javascript:alert(1)", " JavaScript:alert(1)", "data:text/html,<script>1</script>", "vbscript:x"];

describe("links rendered from admin input", () => {
  it.each(SCRIPT_URLS)("rejects %s as a fitment source URL", (sourceUrl) => {
    const r = fitmentSchema.safeParse({ ...EMPTY_FITMENT, manufacturerId: "m1", modelName: "Duke 390", yearLabel: "2020", sourceUrl });
    expect(r.success).toBe(false);
    expect(r.error?.issues.some((i) => i.path[0] === "sourceUrl")).toBe(true);
  });

  it.each(SCRIPT_URLS)("rejects %s as a brand website or social link", (url) => {
    const brand = brandSchema.safeParse({ name: "B", slug: "b", description: "", logoUrl: "", website: url, country: "", sortOrder: 0, isSample: false, isActive: true });
    expect(brand.error?.issues.map((i) => i.path[0])).toEqual(["website"]);
    const settings = settingsSchema.safeParse({ instagramUrl: url, facebookUrl: url, youtubeUrl: url });
    for (const k of ["instagramUrl", "facebookUrl", "youtubeUrl"]) expect(settings.error?.issues.some((i) => i.path[0] === k)).toBe(true);
  });
});

describe("image host allow-list", () => {
  it("accepts uploads, bundled assets and the two allowed hosts over https", () => {
    for (const u of ["/uploads/a.jpg", "/images/brand/x.png", "https://res.cloudinary.com/pcacozen/image/upload/v1/a.jpg", "https://images.unsplash.com/photo-1"]) expect(isAllowedImageUrl(u)).toBe(true);
  });

  it("rejects other hosts, look-alikes, http, traversal and script URLs", () => {
    const bad = ["https://racedynamics.com/x.jpg", "https://res.cloudinary.com.evil.example/x.jpg", "http://res.cloudinary.com/a/x.jpg", "/uploads/../secret", "/uploads//evil.example/x", "//evil.example/x.jpg", ...SCRIPT_URLS];
    for (const u of bad) expect(isAllowedImageUrl(u), u).toBe(false);
  });

  it("lets an existing image row keep its URL but not a new one", () => {
    const url = "https://racedynamics.com/x.jpg";
    expect(productImageSchema.safeParse({ id: "img1", url, alt: "" }).success).toBe(true);
    expect(productImageSchema.safeParse({ url, alt: "" }).success).toBe(false);
  });

  // only the store's own cloud, and only its stored uploads
  it("a third-party photo cannot be published through Cloudinary's fetch proxy or another cloud", () => {
    expect(isAllowedImageUrl("https://res.cloudinary.com/demo/image/fetch/https://racedynamics.com/x.jpg")).toBe(false);
    expect(isAllowedImageUrl("https://res.cloudinary.com/pcacozen/image/fetch/https://racedynamics.com/x.jpg")).toBe(false);
    expect(isAllowedImageUrl("https://res.cloudinary.com/demo/image/upload/v1/a.jpg")).toBe(false);
    expect(isAllowedImageUrl("https://res.cloudinary.com/pcacozen/image/upload/%2e%2e/%2e%2e/demo/image/fetch/x.jpg")).toBe(false);
    // fetch transformations inside the store's own upload path (pentest F7)
    expect(isAllowedImageUrl("https://res.cloudinary.com/pcacozen/image/upload/l_fetch:aHR0cHM6Ly9ldmlsLmV4YW1wbGUveC5qcGc=/x.jpg")).toBe(false);
    expect(isAllowedImageUrl("https://res.cloudinary.com/pcacozen/image/upload/u_FETCH:aHR0cHM6Ly9ldmlsLmV4YW1wbGU=/x.jpg")).toBe(false);
  });

  it("a local image path cannot point at another page through encoded characters (pentest F7)", () => {
    for (const u of ["/uploads/%2e%2e/admin/settings", "/uploads/..%2fadmin", "/images/a b.png", "/uploads/x.png?y=1", "/uploads/x#y"]) expect(isAllowedImageUrl(u), u).toBe(false);
    expect(isAllowedImageUrl("/uploads/2026/12/a-b_c.webp")).toBe(true);
  });
});

describe("CSV formula guard", () => {
  it("neutralises formulas in text cells", () => {
    for (const f of ["=HYPERLINK(1)", "+1+1", "@SUM(A1)", "-2+3", "\t=1"]) expect(csvEscape(f).replace(/^"/, "").startsWith("'"), f).toBe(true);
  });

  // was a latent bug: the guard looked only at string cells, and arrays were joined and written as they were
  it("neutralises formulas in list cells", () => {
    expect(csvEscape(["=HYPERLINK(1)", "x"])).toMatch(/^"?'/);
    expect(csvEscape(["helmet", "=1"])).toBe("helmet; =1");
    expect(csvEscape(-5)).toBe("-5");
  });
});

describe("remote image download guard", () => {
  const blocked = (u: string) => {
    try {
      assertSafeRemoteUrl(new URL(u));
      return false;
    } catch {
      return true;
    }
  };

  it("allows a public https host", () => expect(blocked("https://powertronicecu.com/a.jpg")).toBe(false));

  it("blocks http, loopback, private and metadata addresses", () => {
    for (const u of ["http://example.com/a.jpg", "https://localhost/a", "https://127.0.0.1/a", "https://10.0.0.1/a", "https://192.168.1.1/a", "https://169.254.169.254/latest", "https://[::1]/a"]) expect(blocked(u), u).toBe(true);
  });

  // BUG, low (url-safety.ts): equivalent spellings of loopback are not recognised.
  it.each(["https://localhost./a", "https://[::]/a", "https://[::ffff:127.0.0.1]/a"])("blocks %s", (u) => {
    expect(blocked(u)).toBe(true);
  });
});
