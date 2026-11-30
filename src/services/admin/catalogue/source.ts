// CatalogueSource registration. The authorisation flags are only seeded on CREATE: later syncs never
// re-grant permission an admin has revoked.
import type { Db } from "./types";
import { SOURCE_KEY } from "./types";
import { writeLog } from "./logs";

export const RRP_SOURCE = {
  key: SOURCE_KEY,
  name: "Red Rooster Performance",
  baseUrl: "https://redroosterperformance.com",
  brandSlug: "red-rooster-performance",
  authorizationNote:
    "Owner confirmed on 2026-11-30 that Onespot has written permission/licence from Red Rooster Performance to use product photos and descriptions. Keep a copy of the written permission on file.",
} as const;

export async function ensureSource(db: Db, userId?: string | null) {
  const existing = await db.catalogueSource.findUnique({ where: { key: RRP_SOURCE.key } });
  if (existing) {
    // keep identity fields in sync, never touch authorisation
    return db.catalogueSource.update({
      where: { id: existing.id },
      data: { name: RRP_SOURCE.name, baseUrl: RRP_SOURCE.baseUrl, brandSlug: RRP_SOURCE.brandSlug },
    });
  }
  const created = await db.catalogueSource.create({
    data: {
      key: RRP_SOURCE.key,
      name: RRP_SOURCE.name,
      baseUrl: RRP_SOURCE.baseUrl,
      brandSlug: RRP_SOURCE.brandSlug,
      imagesAuthorized: true,
      descriptionsAuthorized: true,
      authorizationNote: RRP_SOURCE.authorizationNote,
      authorizedAt: new Date(),
      authorizedById: userId ?? null,
    },
  });
  await writeLog(db, {
    action: "AUTHORIZATION",
    message: "Source registered with images and descriptions authorised (owner-confirmed written permission).",
    data: { imagesAuthorized: true, descriptionsAuthorized: true },
    userId: userId ?? null,
  });
  return created;
}
