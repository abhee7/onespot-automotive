/**
 * Per-category focal point for cover images (object-position). Only categories whose photo has its
 * subject off-centre need an entry; everything else stays centred. Keep the full class names literal
 * so Tailwind generates them.
 */
const POSITIONS: Record<string, string> = {
  // Helmet sits in the right half of the photo; keep it in frame on narrow/portrait cards.
  helmets: "object-[72%_50%]",
};

export function categoryImagePosition(slug: string): string {
  return POSITIONS[slug] ?? "object-center";
}
