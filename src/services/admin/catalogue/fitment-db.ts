// Fitment <-> database: match extracted entries to MotorcycleBrand/Motorcycle rows, creating missing ones INACTIVE.
// Never invents model years: new motorcycles get yearFrom = current year, yearTo = null as an explicit placeholder.
import { slugify, squash, type FitmentEntry } from "./fitment";
import type { LogInput } from "./logs";
import type { Db } from "./types";

export type ResolvedFitment = {
  entry: FitmentEntry;
  motorcycleId: string;
  created: boolean; // motorcycle (or brand) created inactive by this call
  brandCreated: boolean;
};

/** Read-only preview: which entries match an existing motorcycle and which would be created inactive. */
export async function previewFitment(db: Db, entries: FitmentEntry[]) {
  const out: { entry: FitmentEntry; matched: { id: string; label: string; isActive: boolean } | null; brandExists: boolean }[] = [];
  for (const entry of entries) {
    const brand = await findBrand(db, entry.make);
    const moto = brand ? await findMotorcycle(db, brand.id, entry.model) : null;
    out.push({
      entry,
      brandExists: !!brand,
      matched: moto ? { id: moto.id, label: `${brand!.name} ${moto.model}`, isActive: moto.isActive } : null,
    });
  }
  return out;
}

async function findBrand(db: Db, make: string) {
  const slug = slugify(make);
  const brands = await db.motorcycleBrand.findMany({ select: { id: true, name: true, slug: true } });
  return brands.find((b) => b.slug === slug || squash(b.name) === squash(make)) ?? null;
}

async function findMotorcycle(db: Db, brandId: string, model: string) {
  const modelSlug = slugify(model);
  const motos = await db.motorcycle.findMany({ where: { brandId }, select: { id: true, model: true, modelSlug: true, isActive: true } });
  return motos.find((m) => m.modelSlug === modelSlug || squash(m.model) === squash(model)) ?? null;
}

/** Finds or creates (inactive) the motorcycle for each entry. Log entries are returned for the caller to persist. */
export async function resolveMotorcycles(db: Db, entries: FitmentEntry[], ctx: { userId?: string | null; batchId?: string | null; productId?: string | null; sourceProductId?: string | null }) {
  const resolved: ResolvedFitment[] = [];
  const logs: LogInput[] = [];
  const year = new Date().getFullYear();

  for (const entry of entries) {
    let brand = await findBrand(db, entry.make);
    let brandCreated = false;
    if (!brand) {
      const slug = slugify(entry.make);
      const b = await db.motorcycleBrand.create({ data: { name: entry.make, slug, isActive: false, sortOrder: 100 }, select: { id: true, name: true, slug: true } });
      brand = b;
      brandCreated = true;
      logs.push({ action: "FITMENT", message: `Motorcycle brand "${entry.make}" created inactive — confirm before showing in Shop by Bike`, userId: ctx.userId, batchId: ctx.batchId, sourceProductId: ctx.sourceProductId });
    }
    let moto = await findMotorcycle(db, brand.id, entry.model);
    let created = false;
    if (!moto) {
      const modelSlug = slugify(entry.model);
      const m = await db.motorcycle.create({
        data: { brandId: brand.id, model: entry.model, modelSlug, slug: `${brand.slug}-${modelSlug}`, yearFrom: year, yearTo: null, isActive: false },
        select: { id: true, model: true, modelSlug: true, isActive: true },
      });
      moto = m;
      created = true;
      logs.push({
        level: "WARN",
        action: "FITMENT",
        message: `Motorcycle created inactive — confirm production years: ${entry.make} ${entry.model} (placeholder yearFrom=${year}, yearTo=null)`,
        data: { make: entry.make, model: entry.model, motorcycleId: m.id },
        productId: ctx.productId,
        userId: ctx.userId,
        batchId: ctx.batchId,
        sourceProductId: ctx.sourceProductId,
      });
    }
    resolved.push({ entry, motorcycleId: moto.id, created, brandCreated });
  }
  return { resolved, logs };
}

/** Creates IMPORTED, unverified Compatibility rows. */
export async function createCompatibility(db: Db, productId: string, resolved: ResolvedFitment[], sourceUrl: string) {
  let n = 0;
  for (const r of resolved) {
    await db.compatibility.upsert({
      where: { productId_motorcycleId: { productId, motorcycleId: r.motorcycleId } },
      update: {},
      create: {
        productId,
        motorcycleId: r.motorcycleId,
        yearFrom: r.entry.yearFrom,
        yearTo: r.entry.yearTo,
        notes: r.entry.notes,
        verified: false,
        source: "IMPORTED",
        evidence: r.entry.evidence || null,
        sourceUrl,
      },
    });
    n++;
  }
  return n;
}
