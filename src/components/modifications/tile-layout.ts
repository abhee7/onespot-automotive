export type TileSize = "lead" | "wide" | "narrow" | "third";

/** Columns each tile takes: two columns on phones (`sm` for build tiles), twelve from `lg`. */
export const TILE_SPAN: Record<TileSize, string> = {
  lead: "col-span-full",
  wide: "lg:col-span-7",
  narrow: "lg:col-span-5",
  third: "lg:col-span-4",
};

/** `sizes` for next/image in a full-width grid. */
export const TILE_SIZES: Record<TileSize, string> = {
  lead: "(min-width: 1440px) 1344px, 100vw",
  wide: "(min-width: 1440px) 780px, (min-width: 1024px) 57vw, (min-width: 640px) 50vw, 100vw",
  narrow: "(min-width: 1440px) 550px, (min-width: 1024px) 41vw, (min-width: 640px) 50vw, 100vw",
  third: "(min-width: 1440px) 440px, (min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw",
};

const ROWS: TileSize[][] = [
  ["wide", "narrow"],
  ["third", "third", "third"],
  ["narrow", "wide"],
  ["third", "third", "third"],
];

/** Rows of uneven tiles for any number of photos, always ending on a full row. */
export function tileLayout(count: number): TileSize[] {
  const out: TileSize[] = [];
  let left = count;
  // two tiles read better as a pair than as one lead with a leftover
  if (left !== 2 && left > 0) {
    out.push("lead");
    left -= 1;
  }
  for (let i = 0; left > 0; i++) {
    let row = ROWS[i % ROWS.length];
    // rows alternate between two and three tiles, so the next one fits whenever this one would leave a single tile over
    if (left - row.length === 1 || left < row.length) row = ROWS[(i + 1) % ROWS.length];
    out.push(...row);
    left -= row.length;
  }
  return out;
}

/** On a two-column grid, the last tile spans both columns when it would otherwise sit alone. */
export function tileStraggler(count: number, index: number): boolean {
  const afterLead = count === 2 ? 2 : count - 1;
  return index === count - 1 && afterLead % 2 === 1;
}
