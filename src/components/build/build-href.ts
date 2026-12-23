import type { GarageBike } from "@/lib/stores/garage";

export const BUILD_PATH = "/build-your-bike";

/** Build Your Bike for one motorcycle and model year. */
export const buildHref = (b: Pick<GarageBike, "brandSlug" | "modelSlug" | "year">) =>
  `${BUILD_PATH}?${new URLSearchParams({ make: b.brandSlug, model: b.modelSlug, year: String(b.year) })}`;
