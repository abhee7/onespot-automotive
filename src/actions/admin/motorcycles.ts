"use server";

import { db } from "@/lib/db";
import { audit, reportUnexpected } from "@/lib/audit";
import { requirePermission } from "@/lib/auth/guards";
import { motorcycleBrandSchema, motorcycleSchema, type MotorcycleBrandInput, type MotorcycleInput } from "@/validations/admin";
import { isForeignKeyError } from "./checks";
import { fail, invalidId, validId, isUniqueError, nn, zodFail, type AdminResult } from "./result";
import { revalidateAdmin, revalidateStore } from "./revalidate";

const PATHS = ["/admin/motorcycles", "/admin/products"];

export async function saveMotorcycleBrandAction(id: string | null, input: MotorcycleBrandInput): Promise<AdminResult> {
  const me = await requirePermission("taxonomy.edit");
  if (id !== null && !validId(id)) return invalidId();
  const parsed = motorcycleBrandSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const d = parsed.data;
  const data = { name: d.name, slug: d.slug, country: nn(d.country), sortOrder: d.sortOrder, isActive: d.isActive };
  try {
    if (!id) {
      await db.motorcycleBrand.create({ data });
    } else {
      await db.$transaction(async (tx) => {
        await tx.motorcycleBrand.update({ where: { id }, data });
        // model slugs are "<brandSlug>-<modelSlug>": keep them in sync if the brand slug changed
        const models = await tx.motorcycle.findMany({ where: { brandId: id }, select: { id: true, modelSlug: true } });
        for (const m of models) await tx.motorcycle.update({ where: { id: m.id }, data: { slug: `${d.slug}-${m.modelSlug}` } });
      });
    }
    await audit({ action: id ? "MOTORCYCLE_BRAND_UPDATE" : "MOTORCYCLE_BRAND_CREATE", actor: me, entity: "MotorcycleBrand", entityId: id, summary: `${id ? "Edited" : "Created"} motorcycle brand ${d.slug}` });
  } catch (e) {
    if (isUniqueError(e)) return fail("A brand with this name or slug already exists.", { name: ["Name or slug already in use"], slug: ["Name or slug already in use"] });
    await reportUnexpected("saveMotorcycleBrandAction", e);
    return fail("Could not save the brand.");
  }
  revalidateAdmin(...PATHS);
  revalidateStore();
  return { ok: true };
}

export async function deleteMotorcycleBrandAction(id: string): Promise<AdminResult> {
  const me = await requirePermission("products.delete");
  if (!validId(id)) return invalidId();
  const count = await db.motorcycle.count({ where: { brandId: id } });
  if (count > 0) return fail(`This brand has ${count} model${count === 1 ? "" : "s"}. Delete or move them first.`);
  try {
    await db.$transaction(async (tx) => {
      const b = await tx.motorcycleBrand.delete({ where: { id }, select: { slug: true } });
      await audit({ action: "MOTORCYCLE_BRAND_DELETE", actor: me, severity: "WARNING", entity: "MotorcycleBrand", entityId: id, summary: `Deleted motorcycle brand ${b.slug}` }, tx);
    });
  } catch (e) {
    // PowerTRONIC / FuelX records name it as their manufacturer
    await reportUnexpected("deleteMotorcycleBrandAction", e);
    return fail(isForeignKeyError(e) ? "ECU records still name this brand as their manufacturer, so it cannot be deleted. Switch it off instead." : "Could not delete this brand.");
  }
  revalidateAdmin(...PATHS);
  revalidateStore();
  return { ok: true };
}

export async function saveMotorcycleModelAction(id: string | null, input: MotorcycleInput): Promise<AdminResult> {
  const me = await requirePermission("taxonomy.edit");
  if (id !== null && !validId(id)) return invalidId();
  const parsed = motorcycleSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const d = parsed.data;
  const brand = await db.motorcycleBrand.findUnique({ where: { id: d.brandId }, select: { slug: true } });
  if (!brand) return fail("Choose a valid brand.", { brandId: ["Brand not found"] });
  const data = {
    brandId: d.brandId,
    model: d.model,
    modelSlug: d.modelSlug,
    slug: `${brand.slug}-${d.modelSlug}`,
    yearFrom: d.yearFrom,
    yearTo: d.yearTo,
    segment: nn(d.segment),
    engineCc: d.engineCc,
    imageUrl: nn(d.imageUrl),
    isActive: d.isActive,
  };
  try {
    const saved = id ? await db.motorcycle.update({ where: { id }, data, select: { id: true } }) : await db.motorcycle.create({ data, select: { id: true } });
    await audit({ action: id ? "MOTORCYCLE_UPDATE" : "MOTORCYCLE_CREATE", actor: me, entity: "Motorcycle", entityId: saved.id, summary: `${id ? "Edited" : "Created"} motorcycle ${data.slug}` });
  } catch (e) {
    if (isUniqueError(e)) return fail("This brand already has a model with that name or URL slug.", { model: ["Already exists for this brand"], modelSlug: ["Already exists for this brand"] });
    await reportUnexpected("saveMotorcycleModelAction", e);
    return fail("Could not save the model.");
  }
  revalidateAdmin(...PATHS);
  revalidateStore();
  return { ok: true };
}

/** Refused while products or ECU records fit it: deleting would silently drop those fitments. */
export async function deleteMotorcycleModelAction(id: string): Promise<AdminResult> {
  const me = await requirePermission("products.delete");
  if (!validId(id)) return invalidId();
  try {
    const used = await db.$transaction(async (tx) => {
      const [fitments, ecu] = await Promise.all([tx.compatibility.count({ where: { motorcycleId: id } }), tx.performanceFitment.count({ where: { motorcycleId: id } })]);
      if (fitments + ecu > 0) return { fitments, ecu };
      const m = await tx.motorcycle.delete({ where: { id }, select: { slug: true } });
      await audit({ action: "MOTORCYCLE_DELETE", actor: me, severity: "WARNING", entity: "Motorcycle", entityId: id, summary: `Deleted motorcycle ${m.slug}` }, tx);
      return null;
    });
    if (used) {
      const parts = [used.fitments ? `${used.fitments} product fitment${used.fitments === 1 ? "" : "s"}` : "", used.ecu ? `${used.ecu} ECU record${used.ecu === 1 ? "" : "s"}` : ""].filter(Boolean);
      return fail(`This model is used by ${parts.join(" and ")}. Remove those first, or switch the model off.`);
    }
  } catch (e) {
    await reportUnexpected("deleteMotorcycleModelAction", e);
    return fail("Could not delete this model.");
  }
  revalidateAdmin(...PATHS);
  revalidateStore();
  return { ok: true };
}
