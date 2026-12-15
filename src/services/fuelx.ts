import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import { entryState, type FuelxEntry } from "@/lib/ecu/compat";
import { isOfficialPage } from "@/lib/ecu/evidence";
import { FUELX, isFuelxLine, LINES } from "@/lib/ecu/families";
import { slugify } from "@/lib/format";
import { customerPrice, isListingPublic } from "@/lib/powertronic/constants";
import { isAllowedImageUrl } from "@/validations/admin";
import type { ImageDTO } from "@/types";
import { publicImageWhere } from "./visibility";

// Storefront queries for Race Dynamics FuelX. Admin notes, official store prices and unpublished Onespot prices
// never leave this file. Only fitments with a FuelX product line are read; PowerTRONIC data is never used here.

export type FuelxCard = FuelxEntry & { image: ImageDTO | null };
export type FuelxManual = { title: string; url: string; yearsText: string | null };

const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

const load = cache(async () => {
  const rows = await db.performanceFitment.findMany({
    where: { productLine: { in: [...FUELX.lines] }, isActive: true },
    select: {
      id: true,
      productLine: true,
      modelName: true,
      variant: true,
      yearLabel: true,
      years: true,
      yearFrom: true,
      status: true,
      lastVerifiedAt: true,
      manufacturer: { select: { name: true, slug: true } },
      listingProduct: {
        select: {
          id: true,
          name: true,
          slug: true,
          status: true,
          isActive: true,
          priceApproved: true,
          price: true,
          images: { where: publicImageWhere, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], take: 1, select: { url: true, alt: true } },
        },
      },
    },
  });
  return rows
    .flatMap((r) => {
      if (!isFuelxLine(r.productLine)) return [];
      const lp = r.listingProduct;
      const name = lp?.name ?? `${LINES[r.productLine].name} for ${r.manufacturer.name} ${r.modelName}${r.variant ? `, ${r.variant}` : ""} (${r.yearLabel})`;
      const photo = lp?.images.find((i) => isAllowedImageUrl(i.url));
      const card: FuelxCard = {
        id: r.id,
        line: r.productLine,
        maker: r.manufacturer,
        model: r.modelName,
        modelKey: slugify(r.modelName) || "model",
        configuration: r.variant?.trim() || null,
        yearLabel: r.yearLabel,
        years: [...r.years].sort((a, b) => a - b),
        state: entryState(r.status),
        listing: { name, href: lp && isListingPublic(lp) ? `/products/${lp.slug}` : null, price: customerPrice(lp) },
        image: photo ? { url: photo.url, alt: photo.alt || name } : null,
      };
      return [{ card, productId: lp?.id ?? null, yearFrom: r.yearFrom ?? 0, lastVerifiedAt: r.lastVerifiedAt }];
    })
    .sort(
      (a, b) =>
        collator.compare(a.card.maker.name, b.card.maker.name) ||
        collator.compare(a.card.model, b.card.model) ||
        a.yearFrom - b.yearFrom ||
        FUELX.lines.indexOf(a.card.line) - FUELX.lines.indexOf(b.card.line) ||
        collator.compare(a.card.configuration ?? "", b.card.configuration ?? ""),
    );
});

/** Every customer-visible FuelX record, A to Z by manufacturer and model. */
export const getFuelxCatalog = cache(async (): Promise<FuelxCard[]> => (await load()).map((r) => r.card));

export type FuelxListingDetail = { entry: FuelxCard; manuals: FuelxManual[]; lastVerifiedAt: string | null; siblings: FuelxCard[] };

/**
 * Context for /products/[slug] when the product is a FuelX listing; null for every other product. The caller must
 * already have checked that the product is public. `siblings` are the other FuelX records for the same model.
 */
export const getFuelxListingDetail = cache(async (productId: string): Promise<FuelxListingDetail | null> => {
  const linked = await db.performanceFitment.findUnique({ where: { listingProductId: productId }, select: { productLine: true } });
  if (!linked || !isFuelxLine(linked.productLine)) return null;
  const rows = await load();
  const at = rows.find((r) => r.productId === productId);
  if (!at) return null;
  const manuals = await db.fitmentEvidence.findMany({
    where: { fitmentId: at.card.id, kind: "INSTALLATION_MANUAL", url: { not: null } },
    orderBy: { title: "asc" },
    select: { title: true, url: true, yearsText: true },
  });
  return {
    entry: at.card,
    manuals: manuals.flatMap((m) => (m.url && isOfficialPage(m.url) ? [{ title: m.title ?? "Installation manual", url: m.url, yearsText: m.yearsText }] : [])),
    lastVerifiedAt: at.card.state === "verified" && at.lastVerifiedAt ? at.lastVerifiedAt.toISOString() : null,
    siblings: rows.filter((r) => r !== at && r.card.maker.slug === at.card.maker.slug && r.card.modelKey === at.card.modelKey).map((r) => r.card),
  };
});