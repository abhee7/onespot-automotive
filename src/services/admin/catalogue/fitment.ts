// Pure fitment normaliser: raw extracted make/model pairs -> canonical { make, model } entries.
// No database access here (see fitment-db.ts). Never invents years: only source-provided years are carried.
import type { SourceCompat, SourceRecord } from "./types";

/** Lowercase, drop BS-emission suffixes and every non-alphanumeric character. */
export function squash(s: string): string {
  return s
    .toLowerCase()
    .replace(/\bbs\s?-?[1-6]\b/g, " ")
    .replace(/[^a-z0-9]/g, "");
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const MAKE_ALIASES: Record<string, string> = {
  royalenfield: "Royal Enfield",
  re: "Royal Enfield",
  honda: "Honda",
  ktm: "KTM",
  triumph: "Triumph",
  bajaj: "Bajaj",
  jawa: "Jawa",
  yezdi: "Yezdi",
  hero: "Hero",
  heromotocorp: "Hero",
  yamaha: "Yamaha",
  tvs: "TVS",
  harleydavidson: "Harley-Davidson",
  harley: "Harley-Davidson",
};

export function canonicalMake(make: string): string {
  const key = squash(make);
  return MAKE_ALIASES[key] ?? make.trim().replace(/\s+/g, " ");
}

/** Canonical models we know about, with their make and alternative spellings. */
type KnownModel = { make: string; model: string; aliases?: string[] };
export const KNOWN_MODELS: KnownModel[] = [
  // Royal Enfield
  { make: "Royal Enfield", model: "Bullet 350" },
  { make: "Royal Enfield", model: "Bullet 500" },
  { make: "Royal Enfield", model: "Classic 350", aliases: ["Classic 350 Reborn"] },
  { make: "Royal Enfield", model: "Classic 500" },
  { make: "Royal Enfield", model: "Classic 650" },
  { make: "Royal Enfield", model: "Continental GT 650" },
  { make: "Royal Enfield", model: "GT 535" },
  { make: "Royal Enfield", model: "Interceptor 650" },
  { make: "Royal Enfield", model: "Meteor 350" },
  { make: "Royal Enfield", model: "Super Meteor 650" },
  { make: "Royal Enfield", model: "Hunter 350" },
  { make: "Royal Enfield", model: "Guerrilla 450" },
  { make: "Royal Enfield", model: "Himalayan 450" },
  { make: "Royal Enfield", model: "Himalayan 411" },
  { make: "Royal Enfield", model: "Scram 411" },
  { make: "Royal Enfield", model: "Scram 440" },
  { make: "Royal Enfield", model: "Shotgun 650" },
  { make: "Royal Enfield", model: "Bear 650" },
  { make: "Royal Enfield", model: "Thunderbird 350" },
  { make: "Royal Enfield", model: "Thunderbird 500" },
  { make: "Royal Enfield", model: "Thunderbird X 350" },
  { make: "Royal Enfield", model: "Standard 350" },
  { make: "Royal Enfield", model: "Standard 500" },
  { make: "Royal Enfield", model: "Electra 350" },
  { make: "Royal Enfield", model: "UCE 350" },
  // Honda: H'ness is the CB350
  { make: "Honda", model: "CB350", aliases: ["CB 350", "CB 350 H", "CB350 H", "CB350H", "H'ness CB 350", "Hness CB350", "CB 350 H'ness"] },
  { make: "Honda", model: "CB350RS", aliases: ["CB 350 RS", "CB350 RS"] },
  // Triumph
  { make: "Triumph", model: "Scrambler 400 X", aliases: ["Scrambler 400X", "Scrambler 400 X"] },
  { make: "Triumph", model: "Speed 400" },
  { make: "Triumph", model: "Speed T4" },
  // KTM (existing DB uses "<cc> Duke" / "<cc> Adventure" naming)
  { make: "KTM", model: "250 Duke", aliases: ["Duke 250"] },
  { make: "KTM", model: "390 Duke", aliases: ["Duke 390"] },
  { make: "KTM", model: "200 Duke", aliases: ["Duke 200"] },
  { make: "KTM", model: "390 Adventure", aliases: ["Adventure 390"] },
  { make: "KTM", model: "250 Adventure", aliases: ["Adventure 250"] },
  { make: "KTM", model: "RC 390" },
  // Others
  { make: "Bajaj", model: "Dominar 400" },
  { make: "Bajaj", model: "Dominar 250" },
  { make: "Jawa", model: "42", aliases: ["Jawa 42"] },
  { make: "Jawa", model: "42 FJ", aliases: ["Jawa 42 FJ"] },
  { make: "Yezdi", model: "Roadster", aliases: ["Yezdi Roadster"] },
  { make: "Hero", model: "Xpulse 200", aliases: ["Xpulse 200 4V"] },
  { make: "Hero", model: "Xpulse 210" },
  { make: "TVS", model: "Ronin" },
];

const BY_KEY = new Map<string, KnownModel>();
for (const k of KNOWN_MODELS) {
  for (const name of [k.model, ...(k.aliases ?? [])]) BY_KEY.set(`${squash(k.make)}|${squash(name)}`, k);
}
const BY_MODEL_ONLY = new Map<string, KnownModel[]>();
for (const k of KNOWN_MODELS) {
  for (const name of [k.model, ...(k.aliases ?? [])]) {
    const key = squash(name);
    const arr = BY_MODEL_ONLY.get(key) ?? [];
    if (!arr.includes(k)) arr.push(k);
    BY_MODEL_ONLY.set(key, arr);
  }
}

export type NormalisedModel = { make: string; model: string; note?: string };
export type NormaliseResult = ({ ok: true } & NormalisedModel) | { ok: false; reason: string };

function cleanModel(make: string, model: string): string {
  let m = model.replace(/\(?\bbs\s?-?[1-6]\b\)?/gi, " ").replace(/\s+/g, " ").trim();
  const mk = make.trim();
  if (mk && m.toLowerCase().startsWith(mk.toLowerCase() + " ")) m = m.slice(mk.length).trim();
  return m;
}

/**
 * Normalise one extracted make/model pair.
 * - merges spellings (CB 350 / CB 350 H / H'ness => CB350, CB 350 RS => CB350RS, Scrambler 400X => Scrambler 400 X)
 * - strips BS6
 * - a trailing lone letter ("Classic 650 I") is a truncated fragment of the NEXT word in the evidence text
 *   ("Classic 650 Introducing ..."); it is only accepted when the evidence shows that, otherwise it is unclear.
 */
export function normaliseMakeModel(rawMake: string, rawModel: string, evidence?: string | null): NormaliseResult {
  const make = canonicalMake(rawMake);
  const model = cleanModel(make, rawModel);
  if (!make || !model) return { ok: false, reason: "empty make or model" };

  const hit = BY_KEY.get(`${squash(make)}|${squash(model)}`);
  if (hit) return { ok: true, make: hit.make, model: hit.model };

  const frag = /^(.*\d)\s+([A-Za-z])$/.exec(model);
  if (frag) {
    const base = frag[1];
    const letter = frag[2];
    const baseHit = BY_KEY.get(`${squash(make)}|${squash(base)}`);
    const ev = evidence ?? "";
    const fragmentOfNextWord =
      !!baseHit && new RegExp(`${base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+")}\\s+${letter}[A-Za-z]+`, "i").test(ev);
    if (baseHit && fragmentOfNextWord) {
      return { ok: true, make: baseHit.make, model: baseHit.model, note: `"${rawModel}" is a truncated fragment; evidence supports ${baseHit.model}` };
    }
    return { ok: false, reason: `"${rawModel}" looks like a truncated fragment and the evidence does not support a model` };
  }
  return { ok: true, make, model };
}

/** Resolve a variant option value ("Royal Enfield Classic 350", "42 FJ") to a KNOWN model only. */
export function resolveVariantModel(value: string, makeHints: string[] = []): NormalisedModel | null {
  const v = value.trim();
  if (!v) return null;
  const stripped = v.replace(/^(royal enfield|honda|ktm|triumph|bajaj|jawa|yezdi|hero|yamaha|tvs)\s+/i, "").trim();
  const candidates = BY_MODEL_ONLY.get(squash(stripped)) ?? BY_MODEL_ONLY.get(squash(v)) ?? [];
  if (candidates.length === 0) return null;
  if (candidates.length === 1) return { make: candidates[0].make, model: candidates[0].model };
  const hinted = candidates.filter((c) => makeHints.some((h) => squash(h) === squash(c.make)));
  return hinted.length === 1 ? { make: hinted[0].make, model: hinted[0].model } : null;
}

export type FitmentEntry = {
  make: string;
  model: string;
  yearFrom: number | null;
  yearTo: number | null;
  evidence: string;
  notes: string | null;
};

export type FitmentResult = { entries: FitmentEntry[]; unclear: string[] };

const VARIANT_FITMENT_OPTIONS = new Set(["compatibility", "model"]);

/** Builds the de-duplicated fitment for one source record. Pure. */
export function buildFitment(rec: Pick<SourceRecord, "compatibility" | "options" | "variants">): FitmentResult {
  const map = new Map<string, FitmentEntry & { notesSet: Set<string>; evSet: Set<string> }>();
  const unclear: string[] = [];

  const add = (n: NormalisedModel, c: Partial<SourceCompat>, extraNote?: string) => {
    const key = `${squash(n.make)}|${squash(n.model)}`;
    let e = map.get(key);
    if (!e) {
      e = { make: n.make, model: n.model, yearFrom: null, yearTo: null, evidence: "", notes: null, notesSet: new Set(), evSet: new Set() };
      map.set(key, e);
    }
    if (typeof c.yearFrom === "number") e.yearFrom = e.yearFrom === null ? c.yearFrom : Math.min(e.yearFrom, c.yearFrom);
    if (typeof c.yearTo === "number") e.yearTo = e.yearTo === null ? c.yearTo : Math.max(e.yearTo, c.yearTo);
    if (c.evidence) e.evSet.add(c.evidence.trim());
    if (c.confidence === "inferred") e.notesSet.add("Inferred from source tags/collections (unconfirmed)");
    if (n.note) e.notesSet.add(n.note);
    if (extraNote) e.notesSet.add(extraNote);
  };

  for (const c of rec.compatibility ?? []) {
    const r = normaliseMakeModel(c.make, c.model, c.evidence);
    if (!r.ok) {
      unclear.push(`${c.make} ${c.model}`.trim());
      continue;
    }
    add(r, c);
  }

  const makeHints = [...map.values()].map((e) => e.make);
  for (const opt of rec.options ?? []) {
    if (!VARIANT_FITMENT_OPTIONS.has(opt.name.trim().toLowerCase())) continue;
    for (const val of opt.values ?? []) {
      const r = resolveVariantModel(val, makeHints);
      if (!r) {
        unclear.push(`variant option "${opt.name}: ${val}"`);
        continue;
      }
      add(r, { evidence: `Variant option ${opt.name}: ${val}` }, `Variant option ${opt.name}: ${val}`);
    }
  }

  const entries: FitmentEntry[] = [...map.values()].map((e) => ({
    make: e.make,
    model: e.model,
    yearFrom: e.yearFrom,
    yearTo: e.yearTo,
    evidence: [...e.evSet].join(" | ").slice(0, 600),
    notes: e.notesSet.size ? [...e.notesSet].join("; ").slice(0, 500) : null,
  }));
  return { entries, unclear: [...new Set(unclear)] };
}
