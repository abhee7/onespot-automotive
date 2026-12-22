// CatalogueSource registration. The authorisation flags are only seeded on CREATE: later syncs never
// re-grant permission an admin has revoked.
import type { Db } from "./types";
import { SOURCE_KEY } from "./types";
import { getSourceDef } from "./sources";
import { writeLog } from "./logs";

export async function ensureSource(db: Db, userId?: string | null, key: string = SOURCE_KEY) {
  const def = getSourceDef(key);
  const existing = await db.catalogueSource.findUnique({ where: { key: def.key } });
  if (existing) {
    // keep identity fields in sync, never touch authorisation
    return db.catalogueSource.update({
      where: { id: existing.id },
      data: { name: def.name, baseUrl: def.baseUrl, brandSlug: def.brandSlug },
    });
  }
  const { images, descriptions, note } = def.initialAuthorization;
  const created = await db.catalogueSource.create({
    data: {
      key: def.key,
      name: def.name,
      baseUrl: def.baseUrl,
      brandSlug: def.brandSlug,
      imagesAuthorized: images,
      descriptionsAuthorized: descriptions,
      authorizationNote: note,
      authorizedAt: images || descriptions ? new Date() : null,
      authorizedById: images || descriptions ? (userId ?? null) : null,
    },
  });
  await writeLog(db, {
    level: images && descriptions ? "INFO" : "WARN",
    action: "AUTHORIZATION",
    message:
      images && descriptions
        ? "Source registered with images and descriptions authorised (owner-confirmed written permission)."
        : `Source "${def.name}" registered. Permission recorded: images ${images ? "yes" : "no"}, descriptions ${descriptions ? "yes" : "no"}.`,
    data: { source: def.key, imagesAuthorized: images, descriptionsAuthorized: descriptions },
    userId: userId ?? null,
  });
  return created;
}