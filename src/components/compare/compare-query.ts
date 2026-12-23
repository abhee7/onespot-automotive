// Pure helpers for the comparison URL, shared by the server page and the client controls.

export const COMPARE_PATH = "/compare";
export const MAX_COMPARE = 3;

// what slugify() produces, with room for suffixes
const SLUG = /^[a-z0-9][a-z0-9-]{0,119}$/;

/** Product slugs from `?p=a,b,c`: well-formed, unique, in order, at most MAX_COMPARE. Anything else is ignored. */
export function parseCompareSlugs(raw: string | string[] | undefined): string[] {
  const text = (Array.isArray(raw) ? raw.join(",") : (raw ?? "")).slice(0, 1000);
  const slugs = text.split(",").map((s) => s.trim());
  return [...new Set(slugs.filter((s) => SLUG.test(s)))].slice(0, MAX_COMPARE);
}

export function compareHref(slugs: string[]): string {
  return slugs.length ? `${COMPARE_PATH}?p=${slugs.join(",")}` : COMPARE_PATH;
}
