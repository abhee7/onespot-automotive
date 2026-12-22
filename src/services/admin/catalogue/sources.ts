// Registry of manufacturer catalogues the import pipeline can read. Red Rooster is the default everywhere, so
// existing calls behave exactly as before. A new source starts with NO image or description permission.
import { SOURCE_KEY } from "./types";

export const RACE_DYNAMICS_SOURCE_KEY = "race-dynamics";

export type SourceKind = "RETAIL" | "ECU";
export type SourceDef = {
  key: string;
  kind: SourceKind;
  name: string;
  baseUrl: string;
  brandSlug: string;
  /** extract file, relative to the project root. Never taken from user input. */
  file: string;
  skuPrefix: string;
  /** applied only when the source row is first created; later changes belong to the admin */
  initialAuthorization: { images: boolean; descriptions: boolean; note: string };
};

export const CATALOGUE_SOURCES = {
  [SOURCE_KEY]: {
    key: SOURCE_KEY,
    kind: "RETAIL",
    name: "Red Rooster Performance",
    baseUrl: "https://redroosterperformance.com",
    brandSlug: "red-rooster-performance",
    file: "data/red-rooster-products.json",
    skuPrefix: "RRP-",
    initialAuthorization: {
      images: true,
      descriptions: true,
      note: "Owner confirmed on 2026-11-30 that Onespot has written permission/licence from Red Rooster Performance to use product photos and descriptions. Keep a copy of the written permission on file.",
    },
  },
  [RACE_DYNAMICS_SOURCE_KEY]: {
    key: RACE_DYNAMICS_SOURCE_KEY,
    kind: "ECU",
    name: "Race Dynamics (powertronicecu.com)",
    baseUrl: "https://powertronicecu.com",
    brandSlug: "race-dynamics",
    file: "data/race-dynamics-products.json",
    skuPrefix: "RD-",
    initialAuthorization: {
      images: false,
      descriptions: false,
      note: "The owner confirmed permission for the official PowerTRONIC images on 2026-12-08. Permission for FuelX photos and for the manufacturer's descriptions has not been confirmed.",
    },
  },
} as const satisfies Record<string, SourceDef>;

export type SourceKey = keyof typeof CATALOGUE_SOURCES;
export const SOURCE_KEYS = Object.keys(CATALOGUE_SOURCES) as [SourceKey, ...SourceKey[]];
export const isSourceKey = (k: unknown): k is SourceKey => typeof k === "string" && (SOURCE_KEYS as string[]).includes(k);

export function getSourceDef(key: string = SOURCE_KEY): SourceDef {
  if (!isSourceKey(key)) throw new Error(`Unknown catalogue source "${key}"`);
  return CATALOGUE_SOURCES[key];
}