// "ECU & Fuel Management": the subcategory of Performance Accessories that holds PowerTRONIC and FuelX products.
// Used by the importers (admin and CLI scripts), so no "server-only" import here.
import { ECU_CATEGORY } from "../../lib/ecu/families";
import type { Db } from "./catalogue/types";

/** Name the importer gave the legacy row; an admin-chosen name is kept when the row is converted. */
const LEGACY_NAME = "Performance Electronics";

const select = { id: true, name: true, tagline: true, description: true, parentId: true, isActive: true, _count: { select: { children: true } } } as const;

/**
 * Finds or prepares the subcategory. Safe to run repeatedly.
 *  1. already there by slug: only a missing parent is filled in;
 *  2. otherwise the legacy "Performance Electronics" row is converted in place, so its products stay where they are;
 *  3. otherwise it is created, inactive.
 * `isActive` changes only with `activate: true` (do that once the code that understands subcategories is live:
 * older code would show the row as an eleventh main category). Returns null only for a dry run that would create it.
 */
export async function ensureEcuCategory(db: Db, opts: { dryRun?: boolean; activate?: boolean } = {}): Promise<{ id: string } | null> {
  const parent = await db.category.findUnique({ where: { slug: ECU_CATEGORY.parentSlug }, select: { id: true, name: true, parentId: true } });
  if (!parent) throw new Error(`Main category "${ECU_CATEGORY.parentSlug}" not found: it must exist before "${ECU_CATEGORY.name}" can be placed under it.`);
  if (parent.parentId) throw new Error(`"${parent.name}" is itself a subcategory, so "${ECU_CATEGORY.name}" cannot be placed under it.`);

  const current = await db.category.findUnique({ where: { slug: ECU_CATEGORY.slug }, select });
  const legacy = current ? null : await db.category.findUnique({ where: { slug: ECU_CATEGORY.legacySlug }, select });
  const row = current ?? legacy;

  if (row && !row.parentId && row._count.children > 0) {
    throw new Error(`"${row.name}" has subcategories of its own, so it cannot become a subcategory of "${parent.name}".`);
  }
  if (!current) {
    const clash = await db.category.findFirst({
      where: { name: { equals: ECU_CATEGORY.name, mode: "insensitive" }, ...(legacy ? { id: { not: legacy.id } } : {}) },
      select: { slug: true },
    });
    if (clash) throw new Error(`A category named "${ECU_CATEGORY.name}" already exists with the address "${clash.slug}". Change its address to "${ECU_CATEGORY.slug}" first.`);
  }
  if (opts.dryRun) return row ? { id: row.id } : null;

  if (!row) {
    const last = await db.category.aggregate({ where: { parentId: parent.id }, _max: { sortOrder: true } });
    return db.category.create({
      data: {
        name: ECU_CATEGORY.name,
        slug: ECU_CATEGORY.slug,
        tagline: ECU_CATEGORY.tagline,
        description: ECU_CATEGORY.description,
        parentId: parent.id,
        sortOrder: (last._max.sortOrder ?? 0) + 1,
        isActive: opts.activate === true,
      },
      select: { id: true },
    });
  }

  const data = {
    ...(row.parentId ? {} : { parentId: parent.id }),
    ...(opts.activate && !row.isActive ? { isActive: true } : {}),
    ...(legacy
      ? {
          slug: ECU_CATEGORY.slug,
          ...(legacy.name === LEGACY_NAME ? { name: ECU_CATEGORY.name } : {}),
          ...(legacy.tagline?.trim() ? {} : { tagline: ECU_CATEGORY.tagline }),
          ...(legacy.description?.trim() ? {} : { description: ECU_CATEGORY.description }),
        }
      : {}),
  };
  if (Object.keys(data).length > 0) await db.category.update({ where: { id: row.id }, data });
  return { id: row.id };
}
