// One entry point that evaluates / maps a staged record of any source. Red Rooster records go through normalise.ts
// unchanged; PowerTRONIC and FuelX records go through ecu-map.ts.
import { evaluateEcuRecord, isEcuRecord, LINK_CHECKED, mapEcuRecord } from "./ecu-map";
import { evaluateStaged, mapSourceToProduct, type Evaluation, type MappedProduct } from "./normalise";
import type { SourceRecord } from "./types";

type Auth = { imagesAuthorized: boolean; descriptionsAuthorized: boolean };

export function evaluateRecord(rec: SourceRecord, source: Auth, flags: readonly string[] = []): Evaluation {
  if (!isEcuRecord(rec)) return evaluateStaged(rec, source);
  return evaluateEcuRecord(rec, { linkChecked: flags.includes(LINK_CHECKED) || flags.includes("duplicate_resolved") });
}

export function mapRecord(rec: SourceRecord, source: Auth): MappedProduct {
  return isEcuRecord(rec) ? mapEcuRecord(rec) : mapSourceToProduct(rec, source);
}