// WhatsApp link building: a number without a country code must not reach another country, and no number means the
// contact page rather than WhatsApp's empty share screen.
import { describe, expect, it } from "vitest";
import { WHATSAPP_FALLBACK_HREF, buildWhatsAppUrl, normalizeWhatsAppNumber, whatsAppLinkProps } from "@/lib/whatsapp";
import { settingsSchema } from "@/validations/admin";

describe("normalizeWhatsAppNumber", () => {
  it("adds 91 to a 10-digit Indian mobile number, however it was typed", () => {
    expect(normalizeWhatsAppNumber("9876543210")).toBe("919876543210");
    expect(normalizeWhatsAppNumber("09876543210")).toBe("919876543210");
    expect(normalizeWhatsAppNumber("98765 43210")).toBe("919876543210");
    expect(normalizeWhatsAppNumber("+91 98765-43210")).toBe("919876543210");
  });

  it("keeps a number that already has its country code", () => {
    expect(normalizeWhatsAppNumber("919876543210")).toBe("919876543210");
    expect(normalizeWhatsAppNumber("447911123456")).toBe("447911123456");
  });

  it("refuses what cannot be a WhatsApp number", () => {
    for (const bad of [null, undefined, "", "12345", "1234567890", "0000000000000", "1234567890123456"]) expect(normalizeWhatsAppNumber(bad)).toBeNull();
  });
});

describe("buildWhatsAppUrl and whatsAppLinkProps", () => {
  it("builds a chat link with the message, opened in a new tab", () => {
    expect(buildWhatsAppUrl("Hi & hello", "9876543210")).toBe("https://wa.me/919876543210?text=Hi%20%26%20hello");
    expect(whatsAppLinkProps("Hi", "919876543210")).toEqual({ href: "https://wa.me/919876543210?text=Hi", target: "_blank", rel: "noopener noreferrer" });
  });

  it("sends people to the contact page, in the same tab, when there is no number", () => {
    expect(buildWhatsAppUrl("Hi", null)).toBe(WHATSAPP_FALLBACK_HREF);
    expect(buildWhatsAppUrl("Hi", "123")).toBe(WHATSAPP_FALLBACK_HREF);
    expect(whatsAppLinkProps("Hi", "")).toEqual({ href: "/contact" });
  });
});

describe("store settings: WhatsApp number", () => {
  const check = (whatsappNumber: string) => settingsSchema.shape.whatsappNumber.safeParse(whatsappNumber).success;
  it("accepts empty, a full number, or an Indian mobile without 91", () => {
    expect(check("")).toBe(true);
    expect(check("919876543210")).toBe(true);
    expect(check("9876543210")).toBe(true);
  });
  it("refuses a 10-digit number that is not an Indian mobile, and anything with symbols", () => {
    expect(check("1234567890")).toBe(false);
    expect(check("+919876543210")).toBe(false);
  });
});
