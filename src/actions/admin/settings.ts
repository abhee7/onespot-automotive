"use server";

import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { recentlyAuthenticated, requirePermission } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { settingsSchema, type SettingsInput } from "@/validations/admin";
import { fail, needsReauth, nn, zodFail, type AdminResult } from "./result";
import { revalidateAdmin, revalidateStore } from "./revalidate";

/** Fields that decide whether orders are real and what customers pay. */
const PAYMENT_FIELDS = ["demoMode", "shippingFlatFee", "freeShippingThreshold"] as const;

/** Changing demo mode or shipping needs settings.payments and a fresh confirmation (`reauth: true`). */
export async function saveSettingsAction(input: SettingsInput): Promise<AdminResult> {
  const me = await requirePermission("settings.edit");
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const d = parsed.data;
  const data = {
    businessName: d.businessName,
    tagline: d.tagline,
    description: d.description,
    logoUrl: nn(d.logoUrl),
    phone: nn(d.phone),
    whatsappNumber: nn(d.whatsappNumber),
    email: nn(d.email),
    addressLine: nn(d.addressLine),
    city: d.city,
    state: d.state,
    businessHours: nn(d.businessHours),
    instagramUrl: nn(d.instagramUrl),
    facebookUrl: nn(d.facebookUrl),
    youtubeUrl: nn(d.youtubeUrl),
    announcement: d.announcement,
    announcementEnabled: d.announcementEnabled,
    shippingFlatFee: d.shippingFlatFee,
    freeShippingThreshold: d.freeShippingThreshold,
    demoMode: d.demoMode,
  };
  const stored = await db.storeSetting.findUnique({ where: { id: "default" } });
  const changed = (Object.keys(data) as (keyof typeof data)[]).filter((k) => !stored || stored[k] !== data[k]);
  const payment = PAYMENT_FIELDS.filter((k) => changed.includes(k));
  if (payment.length) {
    if (!can(me.role, "settings.payments")) return fail("Your account cannot change demo mode or shipping charges. Nothing was saved.");
    if (!(await recentlyAuthenticated())) return needsReauth();
  }
  if (!changed.length) return { ok: true };
  await db.$transaction(async (tx) => {
    await tx.storeSetting.upsert({ where: { id: "default" }, update: data, create: { id: "default", ...data } });
    await audit(
      {
        action: payment.length ? "SETTINGS_PAYMENTS" : "SETTINGS_UPDATE",
        actor: me,
        severity: payment.length ? "WARNING" : "INFO",
        entity: "StoreSetting",
        entityId: "default",
        summary: `Store settings changed: ${changed.join(", ")}`,
        data: { fields: changed, ...Object.fromEntries(payment.map((k) => [k, { from: stored?.[k] ?? null, to: data[k] }])) },
      },
      tx,
    );
  });
  revalidateAdmin("/admin/settings");
  revalidateStore();
  return { ok: true };
}
