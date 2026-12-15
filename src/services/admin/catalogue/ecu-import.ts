// READY_TO_IMPORT PowerTRONIC / FuelX records -> fitments + DRAFT listings. Called by importSelected (import.ts), so
// batches, resume, skips and the audit log work exactly as for Red Rooster. Nothing is published and no Onespot price is set.
//  FuelX:      one hidden family product per line; one fitment and one DRAFT listing per official product.
//  PowerTRONIC: one new fitment (ref PT-1001+) per kit that Onespot does not list yet; its listing is created by the
//               existing listing sync, so old and new PowerTRONIC listings are built by the same code.
import { Prisma, type PrismaClient, type SourceProduct } from "../../../generated/prisma/client";
import { FUELX_FACTS, isFuelxLine, LINES, lineFromFamily, RACE_DYNAMICS, type FuelxLine } from "../../../lib/ecu/families";
import { fitmentKey, normalizeModel } from "../../../lib/powertronic/years";
import { ensureEcuCategory } from "../ecu-category";
import { matchManufacturer, slugifyManufacturer } from "../powertronic-import";
import { isEcuRecord, mapEcuRecord, showsAnotherMotorcycle, type EcuRecord } from "./ecu-map";
import type { LogInput } from "./logs";
import { uniqueSlug } from "./normalise";
import type { SourceRecord } from "./types";

export const NEW_PT_REF_FROM = 1001;
/** refs from here up are reserved for records an admin adds by hand */
export const NEW_PT_REF_BEFORE = 9001;
const CHUNK = 25;

export type EcuImportCtx = { source: { id: string; name: string; imagesAuthorized: boolean }; userId: string | null; batchId: string };
export type EcuImportOutcome = {
  imported: { stagedId: string; productId: string; images: number; fitment: number }[];
  failed: { stagedId: string; title: string; error: string }[];
  manufacturersCreatedInactive: string[];
  logs: LogInput[];
};

type Maker = { id: string; name: string; slug: string };
type Work = { staged: SourceProduct; rec: EcuRecord };

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** The hidden products that own all fitments of one FuelX line. Created once; never renamed or re-described. */
export async function ensureFuelxFamilies(db: PrismaClient, categoryId: string): Promise<Record<FuelxLine, string>> {
  const brand = await db.brand.findUnique({ where: { slug: RACE_DYNAMICS.brandSlug }, select: { id: true } });
  if (!brand) throw new Error("The Race Dynamics brand does not exist yet. Run the PowerTRONIC import first.");
  const out = {} as Record<FuelxLine, string>;
  for (const line of ["FUELX_LITE", "FUELX_PRO", "FUELX_PRO_PLUS"] as const) {
    const cfg = LINES[line];
    const hit = await db.product.findFirst({ where: { OR: [{ sku: cfg.familySku }, { slug: cfg.familySlug }] }, select: { id: true } });
    out[line] = (
      hit ??
      (await db.product.create({
        data: {
          name: `Race Dynamics ${cfg.name}`,
          slug: cfg.familySlug,
          sku: cfg.familySku,
          shortDescription: `Race Dynamics ${cfg.name}. Compatibility and price depend on your motorcycle.`,
          description: FUELX_FACTS[line]?.summary ?? `Race Dynamics ${cfg.name}. Contact Onespot Automotive and our team will confirm what is available for your motorcycle.`,
          price: 0,
          priceApproved: false,
          stock: 0,
          isSample: false,
          status: "DRAFT",
          specs: (FUELX_FACTS[line]?.specs ?? []) as unknown as Prisma.InputJsonValue,
          tags: ["fuelx"],
          categoryId,
          brandId: brand.id,
          sourceName: "Race Dynamics (powertronicecu.com)",
        },
        select: { id: true },
      }))
    ).id;
  }
  return out;
}

/** Existing manufacturer, or a new one created INACTIVE (it appears in Shop by Bike only after an admin activates it). */
export async function makerResolver(db: PrismaClient) {
  const rows: Maker[] = await db.motorcycleBrand.findMany({ select: { id: true, name: true, slug: true } });
  const created: string[] = [];
  return {
    created,
    async resolve(name: string): Promise<Maker> {
      const hit = matchManufacturer(rows, name);
      if (hit) return hit;
      const row = await db.motorcycleBrand.create({ data: { name, slug: slugifyManufacturer(name), isActive: false, sortOrder: 100 }, select: { id: true, name: true, slug: true } });
      rows.push(row);
      created.push(name);
      return row;
    },
  };
}

export async function importEcuRecords(db: PrismaClient, rows: SourceProduct[], ctx: EcuImportCtx): Promise<EcuImportOutcome> {
  const out: EcuImportOutcome = { imported: [], failed: [], manufacturersCreatedInactive: [], logs: [] };
  if (!rows.length) return out;
  const category = await ensureEcuCategory(db);
  if (!category) throw new Error("The ECU & Fuel Management category could not be prepared.");
  const makers = await makerResolver(db);
  const fail = (w: { staged: SourceProduct }, e: unknown) => out.failed.push({ stagedId: w.staged.id, title: w.staged.title, error: errMsg(e) });

  const fuelx: (Work & { line: FuelxLine })[] = [];
  const pt: Work[] = [];
  for (const staged of rows) {
    const rec = staged.data as unknown as SourceRecord;
    const line = isEcuRecord(rec) ? lineFromFamily(rec.fitment.family) : null;
    if (!line || !isEcuRecord(rec)) fail({ staged }, "Not a motorcycle-specific PowerTRONIC or FuelX product");
    else if (!rec.fitment.manufacturer || !rec.fitment.model || !rec.fitment.yearLabel) fail({ staged }, "Manufacturer, model or years missing");
    else if (isFuelxLine(line)) fuelx.push({ staged, rec, line });
    else pt.push({ staged, rec });
  }
  if (fuelx.length) await importFuelx(db, fuelx, category.id, makers, ctx, out, fail);
  if (pt.length) await importPowertronic(db, pt, makers, ctx, out, fail);
  out.manufacturersCreatedInactive = makers.created;
  for (const name of makers.created) out.logs.push({ action: "FITMENT", message: `Motorcycle brand "${name}" created inactive`, userId: ctx.userId, batchId: ctx.batchId });
  return out;
}

async function importFuelx(
  db: PrismaClient,
  work: (Work & { line: FuelxLine })[],
  categoryId: string,
  makers: Awaited<ReturnType<typeof makerResolver>>,
  ctx: EcuImportCtx,
  out: EcuImportOutcome,
  fail: (w: Work, e: unknown) => void,
) {
  const families = await ensureFuelxFamilies(db, categoryId);
  const brand = await db.brand.findUniqueOrThrow({ where: { slug: RACE_DYNAMICS.brandSlug }, select: { id: true } });
  const [takenSlugs, motos, existing] = await Promise.all([
    db.product.findMany({ where: { slug: { startsWith: "fuelx-" } }, select: { slug: true } }),
    db.motorcycle.findMany({ select: { id: true, brandId: true, model: true } }),
    db.performanceFitment.findMany({ where: { productId: { in: Object.values(families) } }, select: { productId: true, dedupeKey: true, ref: true } }),
  ]);
  const slugs = new Set(takenSlugs.map((s) => s.slug));
  const keys = new Map(existing.map((f) => [`${f.productId}|${f.dedupeKey}`, f.ref ?? "an existing record"]));

  type Prepared = (typeof work)[number] & { m: ReturnType<typeof mapEcuRecord>; maker: Maker; productId: string; dedupeKey: string; ref: string; slug: string; moto: { id: string } | null; sku: string };
  const prepared: Prepared[] = [];
  for (const w of work) {
    try {
      const f = w.rec.fitment;
      const m = mapEcuRecord(w.rec);
      const maker = await makers.resolve(f.manufacturer as string);
      const productId = families[w.line];
      const dedupeKey = fitmentKey(maker.slug, f.model as string, f.configuration, f.yearLabel as string);
      const clash = keys.get(`${productId}|${dedupeKey}`);
      if (clash) throw new Error(`Same line, motorcycle, configuration and years as ${clash}. Compare the two before importing.`);
      const ref = `${LINES[w.line].refPrefix}${w.staged.sourceProductId}`;
      keys.set(`${productId}|${dedupeKey}`, ref);
      const slug = uniqueSlug(m.handle, slugs);
      slugs.add(slug);
      // Shop by Bike link only for the exact same model name; "Himalayan" is never taken to mean "Himalayan 450"
      const moto = motos.find((x) => x.brandId === maker.id && normalizeModel(x.model) === normalizeModel(f.model as string)) ?? null;
      prepared.push({ ...w, m, maker, productId, dedupeKey, ref, slug, moto, sku: m.sku as string });
    } catch (e) {
      fail(w, e);
    }
  }

  const write = async (chunk: Prepared[]) =>
    db.$transaction(
      async (tx) => {
        const products = await tx.product.createManyAndReturn({
          data: chunk.map((p) => ({
            name: p.m.name,
            slug: p.slug,
            sku: p.sku,
            shortDescription: p.m.shortDescription,
            description: p.m.description,
            price: 0,
            priceApproved: false,
            stock: 0,
            specs: p.m.specs as unknown as Prisma.InputJsonValue,
            tags: p.m.tags,
            isSample: false,
            status: "DRAFT" as const,
            categoryId,
            brandId: brand.id,
            sourceName: ctx.source.name,
            sourceUrl: p.rec.sourceUrl,
            sourceProductId: String(p.rec.sourceProductId),
            sourceDescriptionHtml: p.m.sourceDescriptionHtml,
            sourcePrice: p.m.sourcePrice,
            sourceCurrency: "INR",
            sourceExtractedAt: new Date(p.rec.extractedAt),
          })),
          select: { id: true, sku: true },
        });
        const idBySku = new Map(products.map((p) => [p.sku, p.id]));
        const listing = (p: Prepared) => idBySku.get(p.sku) as string;
        const fitments = await tx.performanceFitment.createManyAndReturn({
          data: chunk.map((p) => ({
            ref: p.ref,
            productLine: p.line,
            modelName: p.rec.fitment.model as string,
            variant: p.rec.fitment.configuration,
            yearLabel: p.rec.fitment.yearLabel as string,
            yearFrom: p.rec.fitment.yearFrom,
            yearTo: p.rec.fitment.yearTo,
            years: p.rec.fitment.years,
            officialMrp: p.m.sourcePrice,
            officialProductUrl: p.rec.sourceUrl,
            status: "OFFICIALLY_VERIFIED" as const,
            sourceType: "OFFICIAL_WEBSITE" as const,
            sourceRef: `Official product page: ${p.rec.title}`,
            sourceUrl: p.rec.sourceUrl,
            lastVerifiedAt: new Date(p.rec.extractedAt),
            dedupeKey: p.dedupeKey,
            productId: p.productId,
            sourceRecordId: p.staged.id,
            listingProductId: listing(p),
            manufacturerId: p.maker.id,
            motorcycleId: p.moto?.id ?? null,
          })),
          select: { id: true, ref: true },
        });
        const fitmentByRef = new Map(fitments.map((f) => [f.ref, f.id]));
        const fid = (p: Prepared) => fitmentByRef.get(p.ref) as string;
        await tx.fitmentEvidence.createMany({
          data: chunk.map((p) => ({ fitmentId: fid(p), kind: "PRODUCT_PAGE" as const, url: p.rec.sourceUrl, title: p.rec.title, quote: p.rec.title, yearsText: p.rec.fitment.yearLabel, checkedAt: new Date(p.rec.extractedAt), checkedById: ctx.userId })),
        });
        await tx.performanceFitmentChange.createMany({
          data: chunk.map((p) => ({ fitmentId: fid(p), field: "created", newValue: `${p.ref}: ${p.rec.title}`, note: "Imported from the official product page", batchId: ctx.batchId, userId: ctx.userId })),
        });
        await tx.productImage.createMany({
          data: chunk.flatMap((p) =>
            p.m.images.map((im) => ({
              productId: listing(p),
              url: im.url,
              sourceUrl: im.sourceUrl,
              sourcePageUrl: p.rec.sourceUrl,
              alt: im.alt,
              sortOrder: im.sortOrder,
              permission: showsAnotherMotorcycle(im.sourceUrl, p.rec.fitment.model) ? ("SOURCE_REFERENCE" as const) : ctx.source.imagesAuthorized ? ("AUTHORIZED" as const) : ("AWAITING_PERMISSION" as const),
            })),
          ),
        });
        await tx.compatibility.createMany({
          data: chunk
            .filter((p) => p.moto)
            .map((p) => ({
              productId: listing(p),
              motorcycleId: (p.moto as { id: string }).id,
              yearFrom: p.rec.fitment.yearFrom,
              yearTo: p.rec.fitment.yearTo,
              years: p.rec.fitment.years,
              notes: p.rec.fitment.configuration,
              verified: false,
              source: "IMPORTED" as const,
              evidence: p.rec.title,
              sourceUrl: p.rec.sourceUrl,
            })),
        });
        for (const p of chunk) {
          await tx.sourceProduct.update({ where: { id: p.staged.id }, data: { productId: listing(p), status: "IMPORTED", importedAt: new Date(), error: null, reviewFlags: p.m.flags, duplicateOfId: null } });
        }
        return chunk.map((p) => ({ stagedId: p.staged.id, productId: listing(p), images: p.m.images.length, fitment: 1 }));
      },
      { timeout: 60_000, maxWait: 10_000 },
    );

  for (let i = 0; i < prepared.length; i += CHUNK) {
    const chunk = prepared.slice(i, i + CHUNK);
    try {
      out.imported.push(...(await write(chunk)));
    } catch {
      // one bad record must not block the other 24: retry one at a time so the error is recorded on the right row
      for (const p of chunk) {
        try {
          out.imported.push(...(await write([p])));
        } catch (e) {
          fail(p, e);
        }
      }
    }
  }
}

async function importPowertronic(db: PrismaClient, work: Work[], makers: Awaited<ReturnType<typeof makerResolver>>, ctx: EcuImportCtx, out: EcuImportOutcome, fail: (w: Work, e: unknown) => void) {
  const family = await db.product.findFirst({ where: { sku: LINES.POWERTRONIC.familySku }, select: { id: true } });
  if (!family) throw new Error("The PowerTRONIC product does not exist yet. Run the PowerTRONIC import first.");
  const existing = await db.performanceFitment.findMany({ where: { productId: family.id }, select: { id: true, ref: true, dedupeKey: true, sourceRecordId: true, sourceType: true } });
  const keys = new Map(existing.map((f) => [f.dedupeKey, f.ref ?? "an existing record"]));
  let next = Math.max(NEW_PT_REF_FROM - 1, ...existing.map((f) => Number(/^PT-(\d+)$/.exec(f.ref ?? "")?.[1] ?? 0)).filter((n) => n < NEW_PT_REF_BEFORE)) + 1;

  const done: (Work & { fitmentId: string })[] = [];
  for (const w of work) {
    try {
      const f = w.rec.fitment;
      const retry = existing.find((e) => e.sourceRecordId === w.staged.id && e.sourceType === "OFFICIAL_WEBSITE");
      if (retry) {
        done.push({ ...w, fitmentId: retry.id }); // fitment written by an earlier run whose listing step failed
        continue;
      }
      const maker = await makers.resolve(f.manufacturer as string);
      const dedupeKey = fitmentKey(maker.slug, f.model as string, f.configuration, f.yearLabel as string);
      const clash = keys.get(dedupeKey);
      if (clash) throw new Error(`Same motorcycle, configuration and years as ${clash}. Link it to that record instead.`);
      if (next >= NEW_PT_REF_BEFORE) throw new Error("No free PowerTRONIC reference number left");
      const ref = `PT-${next}`;
      const checkedAt = new Date(w.rec.extractedAt);
      // V4 is recorded only when this bike's own product page names the PowerTRONIC V4
      const v4 = /PowerTRONIC\s*V4\b/i.test(w.rec.sourceDescriptionHtml ?? "");
      const price = mapEcuRecord(w.rec).sourcePrice;
      const fitmentId = await db.$transaction(async (tx) => {
        const row = await tx.performanceFitment.create({
          data: {
            ref,
            productLine: "POWERTRONIC",
            modelName: f.model as string,
            variant: f.configuration,
            yearLabel: f.yearLabel as string,
            yearFrom: f.yearFrom,
            yearTo: f.yearTo,
            years: f.years,
            referenceMrp: null, // not in the owner's 2026 price list
            officialMrp: price,
            officialProductUrl: w.rec.sourceUrl,
            generationStatus: v4 ? "V4_VERIFIED" : "NEEDS_MANUFACTURER_CONFIRMATION",
            generationSourceUrls: v4 ? [w.rec.sourceUrl] : [],
            generationCheckedAt: checkedAt,
            generationNotes: v4 ? "The official product page for this motorcycle names the PowerTRONIC V4. No V3 kit is implied." : null,
            status: "OFFICIALLY_VERIFIED",
            sourceType: "OFFICIAL_WEBSITE",
            sourceRef: `Official product page: ${w.rec.title}`,
            sourceUrl: w.rec.sourceUrl,
            lastVerifiedAt: checkedAt,
            dedupeKey,
            productId: family.id,
            sourceRecordId: w.staged.id,
            manufacturerId: maker.id,
            evidence: { create: { kind: "PRODUCT_PAGE", url: w.rec.sourceUrl, title: w.rec.title, quote: w.rec.title, generation: v4 ? "V4" : null, yearsText: f.yearLabel, checkedAt, checkedById: ctx.userId } },
          },
          select: { id: true },
        });
        await tx.performanceFitmentChange.create({ data: { fitmentId: row.id, field: "created", newValue: `${ref}: ${w.rec.title}`, note: "Imported from the official product page", batchId: ctx.batchId, userId: ctx.userId } });
        return row.id;
      });
      keys.set(dedupeKey, ref);
      next++;
      done.push({ ...w, fitmentId });
    } catch (e) {
      fail(w, e);
    }
  }
  if (!done.length) return;

  // same engine, names and wording as every other PowerTRONIC listing ("server-only": the CLI runs with --conditions=react-server)
  const { syncPowertronicListings } = await import("../powertronic-listings");
  await syncPowertronicListings(db, { userId: ctx.userId });
  const listed = new Map((await db.performanceFitment.findMany({ where: { id: { in: done.map((d) => d.fitmentId) } }, select: { id: true, listingProductId: true } })).map((f) => [f.id, f.listingProductId]));
  for (const w of done) {
    const productId = listed.get(w.fitmentId);
    if (!productId) {
      fail(w, "The fitment was saved, but its listing could not be created. Import it again to retry.");
      continue;
    }
    await db.sourceProduct.update({ where: { id: w.staged.id }, data: { productId, status: "IMPORTED", importedAt: new Date(), error: null, duplicateOfId: null } });
    out.imported.push({ stagedId: w.staged.id, productId, images: 0, fitment: 1 });
  }
}