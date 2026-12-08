import { describe, expect, it } from "vitest";
import {
  isOfficialPowertronicHost,
  parsePowertronicImageManifest,
  powertronicImageManifestSchema,
  ptImageMetaSchema,
  ptImagePermissionSchema,
} from "@/validations/powertronic-images";

const entry = (over: Record<string, unknown> = {}) => ({
  id: "ecu-1",
  productSku: "RD-POWERTRONIC-ECU",
  imageType: "PRODUCT",
  imageUrl: "https://racedynamics.com/wp-content/uploads/powertronic-ecu.jpg",
  sourcePageUrl: "https://racedynamics.com/powertronic-ecu/",
  alt: "Race Dynamics PowerTRONIC piggyback ECU",
  galleryPosition: 0,
  matchesPdfReference: true,
  permission: "AWAITING_PERMISSION",
  ...over,
});
const manifest = (images: unknown[]) => ({ generatedAt: "2026-12-08T10:00:00Z", images });
const ok = (images: unknown[]) => powertronicImageManifestSchema.safeParse(manifest(images)).success;

describe("isOfficialPowertronicHost", () => {
  it("accepts https on the official hosts and their subdomains", () => {
    expect(isOfficialPowertronicHost("https://racedynamics.com/a.jpg")).toBe(true);
    expect(isOfficialPowertronicHost("https://www.racedynamics.com/a.jpg")).toBe(true);
    expect(isOfficialPowertronicHost("https://cdn.shop.powertronicecu.com/a.png")).toBe(true);
    expect(isOfficialPowertronicHost("https://POWERTRONICECU.COM/a.png")).toBe(true);
  });
  it("rejects http and other schemes", () => {
    expect(isOfficialPowertronicHost("http://racedynamics.com/a.jpg")).toBe(false);
    expect(isOfficialPowertronicHost("ftp://racedynamics.com/a.jpg")).toBe(false);
    expect(isOfficialPowertronicHost("//racedynamics.com/a.jpg")).toBe(false);
  });
  it("rejects look-alike and unrelated hosts", () => {
    expect(isOfficialPowertronicHost("https://evilracedynamics.com/a.jpg")).toBe(false);
    expect(isOfficialPowertronicHost("https://racedynamics.com.evil.io/a.jpg")).toBe(false);
    expect(isOfficialPowertronicHost("https://example.com/racedynamics.com/a.jpg")).toBe(false);
    expect(isOfficialPowertronicHost("https://res.cloudinary.com/x/racedynamics.jpg")).toBe(false);
  });
  it("rejects credentials, custom ports and garbage", () => {
    expect(isOfficialPowertronicHost("https://user:pw@racedynamics.com/a.jpg")).toBe(false);
    expect(isOfficialPowertronicHost("https://racedynamics.com:8443/a.jpg")).toBe(false);
    expect(isOfficialPowertronicHost("not a url")).toBe(false);
    expect(isOfficialPowertronicHost("")).toBe(false);
    expect(isOfficialPowertronicHost(null)).toBe(false);
  });
});

describe("powertronicImageManifestSchema", () => {
  it("accepts a valid manifest with all three SKUs", () => {
    const r = parsePowertronicImageManifest(
      manifest([
        entry(),
        entry({ id: "ms-1", productSku: "RD-PT-MAP-SWITCH", imageType: "CONNECTOR_HARNESS", imageUrl: "https://powertronicecu.com/img/map-switch.png", width: 1200, height: 800 }),
        entry({ id: "qs-1", productSku: "RD-PT-QUICKSHIFTER", imageType: "KIT", imageUrl: "https://www.racedynamics.com/qs.webp", notes: "from gallery" }),
      ]),
    );
    expect(r.ok).toBe(true);
  });

  it("rejects image or page URLs off the allow-list", () => {
    expect(ok([entry({ imageUrl: "https://example.com/ecu.jpg" })])).toBe(false);
    expect(ok([entry({ sourcePageUrl: "https://amazon.in/powertronic" })])).toBe(false);
    expect(ok([entry({ imageUrl: "https://racedynamics.com.evil.io/ecu.jpg" })])).toBe(false);
  });

  it("requires https for both URLs", () => {
    expect(ok([entry({ imageUrl: "http://racedynamics.com/ecu.jpg" })])).toBe(false);
    expect(ok([entry({ sourcePageUrl: "http://racedynamics.com/powertronic-ecu/" })])).toBe(false);
  });

  it("rejects duplicate imageUrls, also across products and after normalisation", () => {
    const dup = parsePowertronicImageManifest(manifest([entry(), entry({ id: "ecu-2", galleryPosition: 1 })]));
    expect(dup.ok).toBe(false);
    if (!dup.ok) expect(dup.error).toMatch(/Duplicate imageUrl/);
    expect(ok([entry(), entry({ id: "ms-1", productSku: "RD-PT-MAP-SWITCH" })])).toBe(false);
    expect(ok([entry(), entry({ id: "ecu-2", imageUrl: "https://RACEDYNAMICS.com:443/wp-content/uploads/powertronic-ecu.jpg" })])).toBe(false);
  });

  it("rejects duplicate ids", () => {
    expect(ok([entry(), entry({ imageUrl: "https://racedynamics.com/other.jpg" })])).toBe(false);
  });

  it("only allows the three Race Dynamics SKUs", () => {
    expect(ok([entry({ productSku: "RD-PT-UNKNOWN" })])).toBe(false);
    expect(ok([entry({ productSku: "rd-powertronic-ecu" })])).toBe(false);
    expect(ok([entry({ productSku: "RD-PT-MAP-SWITCH" })])).toBe(true);
    expect(ok([entry({ productSku: "RD-PT-QUICKSHIFTER" })])).toBe(true);
  });

  it("enforces image type, alt length, position, permission and generatedAt", () => {
    expect(ok([entry({ imageType: "LOGO" })])).toBe(false);
    expect(ok([entry({ alt: "x".repeat(161) })])).toBe(false);
    expect(ok([entry({ alt: "x".repeat(160) })])).toBe(true);
    expect(ok([entry({ alt: "  " })])).toBe(false);
    expect(ok([entry({ galleryPosition: -1 })])).toBe(false);
    expect(ok([entry({ galleryPosition: 1.5 })])).toBe(false);
    expect(ok([entry({ permission: "AUTHORIZED" })])).toBe(false);
    expect(ok([entry({ permission: "UPLOADED" })])).toBe(false);
    expect(ok([entry({ matchesPdfReference: "yes" })])).toBe(false);
    expect(ok([entry({ width: 0 })])).toBe(false);
    expect(powertronicImageManifestSchema.safeParse({ generatedAt: "yesterday", images: [entry()] }).success).toBe(false);
    expect(ok([])).toBe(false);
  });
});

describe("admin action schemas", () => {
  it("AUTHORIZED needs at least 10 characters of evidence", () => {
    expect(ptImagePermissionSchema.safeParse({ permission: "AUTHORIZED", note: "ok" }).success).toBe(false);
    expect(ptImagePermissionSchema.safeParse({ permission: "AUTHORIZED", note: "         short    " }).success).toBe(false);
    expect(ptImagePermissionSchema.safeParse({ permission: "AUTHORIZED", note: "Email from Race Dynamics 2026-12-10" }).success).toBe(true);
    expect(ptImagePermissionSchema.safeParse({ permission: "AWAITING_PERMISSION", note: "" }).success).toBe(true);
    expect(ptImagePermissionSchema.safeParse({ permission: "UPLOADED", note: "Email from Race Dynamics" }).success).toBe(false);
  });
  it("validates image metadata edits", () => {
    expect(ptImageMetaSchema.safeParse({ alt: "x".repeat(161) }).success).toBe(false);
    expect(ptImageMetaSchema.safeParse({ sortOrder: -1 }).success).toBe(false);
    expect(ptImageMetaSchema.safeParse({ imageType: "LOGO" }).success).toBe(false);
    expect(ptImageMetaSchema.safeParse({ imageType: null, sortOrder: 2, alt: "PowerTRONIC harness" }).success).toBe(true);
  });
});
