// Shared types for the catalogue import pipeline. No "server-only": used by Next AND the CLI.
import type { Prisma, PrismaClient } from "../../../generated/prisma/client";

/** Either the root client or an interactive-transaction client. */
export type Db = PrismaClient | Prisma.TransactionClient;

export const SOURCE_KEY = "red-rooster-performance";

export type SourceVariant = {
  sourceVariantId: number | string;
  title: string;
  sku: string | null;
  price: string | number | null;
  compareAtPrice: string | number | null;
  currency?: string | null;
  sourceAvailable?: boolean | null;
  option1?: string | null;
  option2?: string | null;
  option3?: string | null;
  weightGrams?: number | null;
};

export type SourceImage = {
  position: number;
  url: string;
  width?: number | null;
  height?: number | null;
  alt?: string | null;
};

export type SourceCompat = {
  make: string;
  model: string;
  yearFrom: number | null;
  yearTo: number | null;
  evidence: string | null;
  confidence?: string | null;
};

export type SourceRecord = {
  sourceProductId: number | string;
  handle: string;
  title: string;
  vendor: string | null;
  productType: string | null;
  tags: string[];
  collections: { handle: string; title: string }[];
  sourceUrl: string;
  sourceDescriptionHtml: string | null;
  sourceDescriptionText?: string | null;
  options: { name: string; values: string[] }[];
  variants: SourceVariant[];
  images: SourceImage[];
  specs: Record<string, string>;
  compatibility: SourceCompat[];
  reviewFlags: string[];
  extractedAt: string;
  [k: string]: unknown;
};

export type SourceFile = { products: SourceRecord[]; extractedAt?: string; [k: string]: unknown };

export type Counts = Record<string, number>;
