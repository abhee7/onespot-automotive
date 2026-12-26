import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import type { StoreSettings } from "@/types";
import { captureServerFailure } from "@/lib/monitoring/server";

const DEFAULTS: StoreSettings = {
  businessName: "Onespot Automotive",
  tagline: "Built for riders. Made for the road.",
  description: "Motorcycle accessories and modifications in Pune, Maharashtra.",
  logoUrl: null,
  phone: null,
  whatsappNumber: null,
  email: null,
  addressLine: null,
  city: "Pune",
  state: "Maharashtra",
  businessHours: null,
  instagramUrl: null,
  facebookUrl: null,
  youtubeUrl: null,
  announcement: "Catalogue being updated — message us on WhatsApp for availability and fitment.",
  announcementEnabled: true,
  shippingFlatFee: 149,
  freeShippingThreshold: 4999,
  demoMode: true,
};

/** Store settings (singleton row). Falls back to defaults if the DB row is missing. Cached per request. */
export const getStoreSettings = cache(async (): Promise<StoreSettings> => {
  try {
    const row = await db.storeSetting.findUnique({ where: { id: "default" } });
    if (!row) return DEFAULTS;
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { id, updatedAt, ...rest } = row;
    return rest;
  } catch (e) {
    captureServerFailure("settings", e);
    return DEFAULTS;
  }
});

export { shippingFor } from "./shipping";
