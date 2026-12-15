"use server";

import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth/guards";
import { settingsSchema, type SettingsInput } from "@/validations/admin";
import { nn, zodFail, type AdminResult } from "./result";
import { revalidateAdmin, revalidateStore } from "./revalidate";

export async function saveSettingsAction(input: SettingsInput): Promise<AdminResult> {
  await requireRole(["ADMIN"]); // STAFF are rejected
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
  await db.storeSetting.upsert({ where: { id: "default" }, update: data, create: { id: "default", ...data } });
  revalidateAdmin("/admin/settings");
  revalidateStore();
  return { ok: true };
}
