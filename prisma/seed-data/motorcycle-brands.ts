import type { SeedMotorcycleBrand } from "./types";

// Motorcycle manufacturers used for "Shop by Bike" fitment. Descriptive only, never partners.
export const motorcycleBrands: SeedMotorcycleBrand[] = [
  { name: "Royal Enfield", slug: "royal-enfield", country: "India", sortOrder: 1 },
  { name: "KTM", slug: "ktm", country: "Austria", sortOrder: 2 },
  { name: "Yamaha", slug: "yamaha", country: "Japan", sortOrder: 3 },
  { name: "BMW Motorrad", slug: "bmw-motorrad", country: "Germany", sortOrder: 4 },
  { name: "Kawasaki", slug: "kawasaki", country: "Japan", sortOrder: 5 },
  { name: "Triumph", slug: "triumph", country: "United Kingdom", sortOrder: 6 },
  { name: "Honda", slug: "honda", country: "Japan", sortOrder: 7 },
  { name: "TVS", slug: "tvs", country: "India", sortOrder: 8 },
  { name: "Bajaj", slug: "bajaj", country: "India", sortOrder: 9 },
  { name: "Suzuki", slug: "suzuki", country: "Japan", sortOrder: 10 },
];
