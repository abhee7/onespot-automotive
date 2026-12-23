export type BuildItem = {
  id: string;
  slug: string;
  name: string;
  sku: string;
  brand: string | null;
  price: number;
  compareAtPrice: number | null;
  stock: number;
  image: string | null;
  variantId: string | null;
  variantTitle: string | null;
  toOrder: boolean;
  /** the price is the lowest of several options */
  from: boolean;
  /**
   * cart: can be added from the build. options: an option must be chosen first. confirm: the motorcycle is confirmed on
   * the product page. out: no stock. page: only the product page can sell it.
   */
  state: "cart" | "options" | "confirm" | "out" | "page";
  /** true only when this fitment is verified for the selected motorcycle and year */
  verified: boolean;
  /** ECU and FuelX listings are made for one exact motorcycle (variant included), which may not be the rider's */
  madeFor: string | null;
  electrical: boolean;
};

export type BuildGroup = { slug: string; name: string; items: BuildItem[] };
