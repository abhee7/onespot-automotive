import type { SeedCategory } from "./types";

const img = (id: string) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1600&q=80`;

// "ECU & Fuel Management" is not listed here: prisma/seed.ts adds it through ensureEcuCategory(), which converts the
// older "Performance Electronics" row (and keeps its products) instead of creating a second category.
export const categories: SeedCategory[] = [
  {
    name: "Helmets",
    slug: "helmets",
    tagline: "Head protection for every kind of ride",
    description: "Full-face, modular and open-face helmets from our sample brand range, chosen for comfort, ventilation and shell construction.",
    imageUrl: img("photo-1590506995460-d0d9892b54da"),
    sortOrder: 1,
  },
  {
    name: "Riding Gear",
    slug: "riding-gear",
    tagline: "Armoured jackets, gloves and boots",
    description: "Protective apparel and footwear for city commutes, highway runs and weekend trails.",
    imageUrl: img("photo-1628035514544-ebd32b766089"),
    sortOrder: 2,
  },
  {
    name: "Crash Guards & Protection",
    slug: "crash-guards-protection",
    tagline: "Engine guards, sliders and handguards",
    description: "Frame and engine protection that helps your bike survive a low-speed drop with less damage to the body panels.",
    imageUrl: img("photo-1582340172340-21b7e0a17b24"),
    sortOrder: 3,
  },
  {
    name: "Exhaust Systems",
    slug: "exhaust-systems",
    tagline: "Slip-ons, mufflers and full systems",
    description: "Stainless and titanium-finish exhausts for a sharper note and a cleaner look, sold as sample listings for this demo.",
    imageUrl: img("photo-1795189680389-c8cb90155fe2"),
    sortOrder: 4,
  },
  {
    name: "Touring Accessories",
    slug: "touring-accessories",
    tagline: "Comfort and wind protection for long miles",
    description: "Windscreens, pillion backrests and seat upgrades that make long-distance riding more comfortable.",
    imageUrl: img("photo-1575312363468-c8455fb38a76"),
    sortOrder: 5,
  },
  {
    name: "Bike Electronics",
    slug: "bike-electronics",
    tagline: "Phone mounts, chargers and dash cameras",
    description: "Practical rider electronics that keep navigation, power and recording within easy reach.",
    imageUrl: img("photo-1572506633882-543c29ef1ae5"),
    sortOrder: 6,
  },
  {
    name: "Lighting",
    slug: "lighting",
    tagline: "LED fog lights, projectors and tail lamps",
    description: "Auxiliary and replacement lighting for better visibility on dark roads and busy junctions.",
    imageUrl: img("photo-1774133431278-32ee67540eed"),
    sortOrder: 7,
  },
  {
    name: "Bike Styling",
    slug: "bike-styling",
    tagline: "Tank pads, mirrors and finishing touches",
    description: "Small details that change the look of your bike, from carbon-look tank pads to bar-end mirrors.",
    imageUrl: img("photo-1558139392-60db7e62e7ed"),
    sortOrder: 8,
  },
  {
    name: "Luggage & Storage",
    slug: "luggage-storage",
    tagline: "Saddle bags and quick-release tail bags",
    description: "Secure, weather-resistant storage for weekend getaways and everyday errands.",
    imageUrl: img("photo-1723121248439-88ffcb5d94c5"),
    sortOrder: 9,
  },
  {
    name: "Performance Accessories",
    slug: "performance-accessories",
    tagline: "Quick-shifters and intake upgrades",
    description: "Performance-focused parts for riders who want quicker gear changes and a more responsive engine.",
    imageUrl: img("photo-1698856712618-448b660a8d1f"),
    sortOrder: 10,
  },
];
