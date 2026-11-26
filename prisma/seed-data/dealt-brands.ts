// "Brands we deal in": real brands supplied by the user (from the Onespot reference material).
// Names are kept exactly as supplied. The seed only attaches a logo when the file exists in
// public/images/brands/<logo>, so a missing asset never renders as a broken image.
// These brands have no demo products: the sample catalogue uses fictional brands (brands.ts).

export type DealtBrand = {
  name: string;
  slug: string;
  logo: string; // filename inside public/images/brands/
  website: string | null; // official site, confirmed during logo research
  sortOrder: number;
};

const list: Omit<DealtBrand, "sortOrder">[] = [
  { name: "Tarmac", slug: "tarmac", logo: "tarmac.png", website: null },
  { name: "Raida", slug: "raida", logo: "raida.png", website: "https://raidagears.com" },
  { name: "Solace", slug: "solace", logo: "solace.png", website: "https://solacegears.com" },
  { name: "Viaterra", slug: "viaterra", logo: "viaterra.png", website: "https://viaterragear.com" },
  { name: "Rynox", slug: "rynox", logo: "rynox.png", website: "https://rynoxgear.com" },
  { name: "HJG", slug: "hjg", logo: "hjg.png", website: null },
  { name: "Axor", slug: "axor", logo: "axor.png", website: "https://axorhelmets.com" },
  { name: "MT Helmets", slug: "mt-helmets", logo: "mt-helmets.png", website: "https://mthelmets.com" },
  { name: "SMK", slug: "smk", logo: "smk.png", website: null },
  { name: "LS2", slug: "ls2", logo: "ls2.png", website: "https://ls2helmets.com" },
  { name: "Sena", slug: "sena", logo: "sena.png", website: "https://www.sena.com" },
  { name: "Carbonado", slug: "carbonado", logo: "carbonado.png", website: "https://mycarbonado.com" },
  { name: "Flash X", slug: "flash-x", logo: "flash-x.png", website: null },
  { name: "Mad Dog", slug: "mad-dog", logo: "mad-dog.png", website: "https://www.maddog.co.in" },
  { name: "Mad Over Bikes", slug: "mad-over-bikes", logo: "mad-over-bikes.png", website: "https://www.madoverbikes.com" },
  { name: "Motul", slug: "motul", logo: "motul.png", website: "https://www.motul.com/en-IN" },
  { name: "Moto Torque", slug: "moto-torque", logo: "moto-torque.png", website: "https://mototorque.in" },
  { name: "BluArmor", slug: "bluarmor", logo: "bluarmor.png", website: "https://thebluarmor.com" },
  { name: "Guardian Gears", slug: "guardian-gears", logo: "guardian-gears.png", website: "https://guardiangears.in" },
  { name: "Korda", slug: "korda", logo: "korda.png", website: "https://www.kordamoto.com" },
  { name: "Red Rooster Performance", slug: "red-rooster-performance", logo: "red-rooster-performance.png", website: "https://redroosterperformance.com" },
  { name: "Zana", slug: "zana", logo: "zana.png", website: "https://www.zanamotorcycles.com" },
  { name: "Moto Arch", slug: "moto-arch", logo: "moto-arch.png", website: null },
];

export const dealtBrands: DealtBrand[] = list.map((b, i) => ({ ...b, sortOrder: (i + 1) * 10 }));
