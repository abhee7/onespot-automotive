"use server";

import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth/guards";
import { motorcycleBrandSchema, motorcycleSchema, type MotorcycleBrandInput, type MotorcycleInput } from "@/validations/admin";
import { fail, invalidId, validId, isUniqueError, nn, zodFail, type AdminResult } from "./result";
import { revalidateAdmin, revalidateStore } from "./revalidate";

const ROLES = ["ADMIN", "STAFF"] as const;
const PATHS = ["/admin/motorcycles", "/admin/products"];

export async function saveMotorcycleBrandAction(id: string | null, input: MotorcycleBrandInput): Promise<AdminResult> {
  await requireRole([...ROLES]);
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
  } catch (e) {
    if (isUniqueError(e)) return fail("A brand with this name or slug already exists.", { name: ["Name or slug already in use"], slug: ["Name or slug already in use"] });
    return fail("Could not save the brand.");
  }
  revalidateAdmin(...PATHS);
  revalidateStore();
  return { ok: true };
}

export async function deleteMotorcycleBrandAction(id: string): Promise<AdminResult> {
  await requireRole([...ROLES]);
  if (!validId(id)) return invalidId();
  const count = await db.motorcycle.count({ where: { brandId: id } });
  if (count > 0) return fail(`This brand has ${count} model${count === 1 ? "" : "s"}. Delete or move them first.`);
  try {
    await db.motorcycleBrand.delete({ where: { id } });
  } catch {
    return fail("Could not delete this brand.");
  }
  revalidateAdmin(...PATHS);
  revalidateStore();
  return { ok: true };
}

export async function saveMotorcycleModelAction(id: string | null, input: MotorcycleInput): Promise<AdminResult> {
  await requireRole([...ROLES]);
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
    if (id) await db.motorcycle.update({ where: { id }, data });
    else await db.motorcycle.create({ data });
  } catch (e) {
    if (isUniqueError(e)) return fail("This brand already has a model with that name or URL slug.", { model: ["Already exists for this brand"], modelSlug: ["Already exists for this brand"] });
    return fail("Could not save the model.");
  }
  revalidateAdmin(...PATHS);
  revalidateStore();
  return { ok: true };
}

export async function deleteMotorcycleModelAction(id: string): Promise<AdminResult> {
  await requireRole([...ROLES]);
  if (!validId(id)) return invalidId();
  try {
    await db.motorcycle.delete({ where: { id } }); // product fitments cascade
  } catch {
    return fail("Could not delete this model.");
  }
  revalidateAdmin(...PATHS);
  revalidateStore();
  return { ok: true };
}
