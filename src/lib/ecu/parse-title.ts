// Pure parsing of official powertronicecu.com product titles. Unit-tested; no I/O.
// Nothing is guessed: anything the title does not state stays null and is flagged by the caller.

export type EcuFamilyKey = "POWERTRONIC_ECU" | "FUELX_LITE" | "FUELX_PRO" | "FUELX_PRO_PLUS" | "QUICKSHIFTER" | "MAP_SWITCH" | "OTHER";

export type ParsedTitle = {
  family: EcuFamilyKey;
  /** the title after the product-family prefix, exactly as published */
  bikeText: string;
  manufacturer: string | null;
  manufacturerSlug: string | null;
  /** model text as published, without manufacturer, years and configuration words */
  model: string | null;
  /** sensor count / emission standard / market, as published, e.g. "Two O2 Sensor · India Spec Only" */
  configuration: string | null;
  yearLabel: string | null;
  yearFrom: number | null;
  yearTo: number | null;
  years: number[];
};

const MAKERS: [RegExp, string, string][] = [
  [/^royal\s+enfield\b/i, "Royal Enfield", "royal-enfield"],
  [/^harley[\s-]+davidson\b/i, "Harley-Davidson", "harley-davidson"],
  [/^moto\s+morini\b/i, "Moto Morini", "moto-morini"],
  [/^cf\s*moto\b/i, "CFMoto", "cfmoto"],
  [/^husqvarna\b/i, "Husqvarna", "husqvarna"],
  [/^changjiang\b/i, "Changjiang", "changjiang"],
  [/^kawasaki\b/i, "Kawasaki", "kawasaki"],
  [/^mahindra\b/i, "Mahindra", "mahindra"],
  [/^aprilia\b/i, "Aprilia", "aprilia"],
  [/^benelli\b/i, "Benelli", "benelli"],
  [/^triumph\b/i, "Triumph", "triumph"],
  [/^yamaha\b/i, "Yamaha", "yamaha"],
  [/^yzf\s+yamaha\b/i, "Yamaha", "yamaha"], // published as "YZF Yamaha R3"
  [/^suzuki\b/i, "Suzuki", "suzuki"],
  [/^ducati\b/i, "Ducati", "ducati"],
  [/^fantic\b/i, "Fantic", "fantic"],
  [/^keeway\b/i, "Keeway", "keeway"],
  [/^bajaj\b/i, "Bajaj", "bajaj"],
  [/^honda\b/i, "Honda", "honda"],
  [/^yezdi\b/i, "Yezdi", "yezdi"],
  [/^hero\b/i, "Hero", "hero"],
  [/^jawa\b/i, "Jawa", "jawa"],
  [/^beta\b/i, "Beta", "beta"],
  [/^ural\b/i, "Ural", "ural"],
  [/^voge\b/i, "Voge", "voge"],
  [/^ktm\b/i, "KTM", "ktm"],
  [/^tvs\b/i, "TVS", "tvs"],
  [/^bmw\b/i, "BMW", "bmw"],
  [/^bsa\b/i, "BSA", "bsa"],
  [/^swm\b/i, "SWM", "swm"],
];

const tidy = (s: string) => s.replace(/\s+/g, " ").trim();

export function detectFamily(title: string): { family: EcuFamilyKey; rest: string } {
  const t = tidy(title);
  // apparel carries the brand names but is not a performance part
  if (/t-?shirt|fan\s*wear/i.test(t)) return { family: "OTHER", rest: t };
  const cut = (re: RegExp) => tidy(t.replace(re, "").replace(/^[\s–—-]+/, ""));
  if (/^powertronic\s+quickshifter\b/i.test(t)) return { family: "QUICKSHIFTER", rest: "" };
  if (/^powertronic\b.*\bmap\s*switch\b/i.test(t)) return { family: "MAP_SWITCH", rest: "" };
  if (/^fuelx\s*lite\b/i.test(t)) return { family: "FUELX_LITE", rest: cut(/^fuelx\s*lite/i) };
  if (/^fuelx\s*pro\s*(\+|plus\b)/i.test(t)) return { family: "FUELX_PRO_PLUS", rest: cut(/^fuelx\s*pro\s*(\+|plus)/i) };
  if (/^fuelx\s*pro\b/i.test(t)) return { family: "FUELX_PRO", rest: cut(/^fuelx\s*pro/i) };
  if (/^powertronic\b/i.test(t)) return { family: "POWERTRONIC_ECU", rest: cut(/^powertronic/i) };
  return { family: "OTHER", rest: t };
}

/** Words that tell apart two kits for the same model: sensor count, emission standard, market, displacement. */
const CONFIG: RegExp[] = [
  /\(?\b(?:single|one|two|dual|three|four)\s+o2(?:\s+sensors?)?\b\)?/gi,
  /\(?\b(?:india|international|global)\s+spec(?:\s+only)?\b\)?/gi,
  /\(?\beuro[\s-]*\d(?:\s*\/\s*\d)?\+?\)?/gi,
  /\(CKD\)/g,
  /\(?\bBS\s?[46]\b\)?/gi,
  /[–—-]\s*\d{3}\s?cc\b/gi,
];

const YEARS = /\(\s*((?:19|20)\d{2})\s*(?:[-–—]\s*((?:19|20)\d{2})\s*)?\)/;

export function parseOfficialTitle(title: string): ParsedTitle {
  const { family, rest } = detectFamily(title);
  const out: ParsedTitle = { family, bikeText: rest, manufacturer: null, manufacturerSlug: null, model: null, configuration: null, yearLabel: null, yearFrom: null, yearTo: null, years: [] };
  if (!rest || family === "OTHER") return out;

  let text = rest;
  const y = YEARS.exec(text);
  if (y) {
    const from = Number(y[1]);
    const to = y[2] ? Number(y[2]) : from;
    if (to >= from) {
      out.yearFrom = from;
      out.yearTo = to;
      out.yearLabel = to === from ? String(from) : `${from}–${to}`;
      for (let n = from; n <= to; n++) out.years.push(n);
      text = text.replace(y[0], " ");
    }
  }

  const config: { at: number; text: string }[] = [];
  for (const re of CONFIG) {
    text = text.replace(re, (m: string, offset: number) => {
      config.push({ at: offset, text: tidy(m.replace(/^[\s(–—-]+|[\s)]+$/g, "")) });
      return " ".repeat(m.length);
    });
  }
  config.sort((a, b) => a.at - b.at);
  if (config.length) out.configuration = config.map((c) => c.text).join(" · ");

  const trimDashes = (s: string) => tidy(s).replace(/^[\s–—-]+|[\s–—-]+$/g, "");
  text = trimDashes(text.replace(/\(\s*\)/g, " "));
  const maker = MAKERS.find(([re]) => re.test(text));
  if (maker) {
    out.manufacturer = maker[1];
    out.manufacturerSlug = maker[2];
    text = trimDashes(text.replace(maker[0], ""));
  }
  out.model = text || null;
  return out;
}
