import type { SeedMotorcycle } from "./types";

const img = (id: string) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1600&q=80`;

// Models sold in India. Years are approximate, sample data. Images are representative, not the exact model.
// Global slugs are kept stable because existing products reference them.
export const motorcycles: SeedMotorcycle[] = [
  // ---------- Royal Enfield ----------
  { brandSlug: "royal-enfield", model: "Continental GT 650", slug: "royal-enfield-continental-gt-650", modelSlug: "continental-gt-650", yearFrom: 2018, yearTo: null, segment: "Cafe Racer", engineCc: 648, imageUrl: img("photo-1558139392-60db7e62e7ed") },
  { brandSlug: "royal-enfield", model: "Interceptor 650", slug: "royal-enfield-interceptor-650", modelSlug: "interceptor-650", yearFrom: 2018, yearTo: null, segment: "Roadster", engineCc: 648, imageUrl: img("photo-1787783926407-3df2736819ef") },
  { brandSlug: "royal-enfield", model: "Hunter 350", slug: "royal-enfield-hunter-350", modelSlug: "hunter-350", yearFrom: 2022, yearTo: null, segment: "Roadster", engineCc: 349, imageUrl: img("photo-1568708167253-8a8dca6b2970") },
  { brandSlug: "royal-enfield", model: "Classic 350", slug: "royal-enfield-classic-350", modelSlug: "classic-350", yearFrom: 2021, yearTo: null, segment: "Cruiser", engineCc: 349, imageUrl: img("photo-1532895215727-c006c8fdf560") },
  { brandSlug: "royal-enfield", model: "Himalayan 450", slug: "royal-enfield-himalayan-450", modelSlug: "himalayan-450", yearFrom: 2024, yearTo: null, segment: "Adventure", engineCc: 452, imageUrl: img("photo-1764747995485-e4ce322e8aa9") },
  { brandSlug: "royal-enfield", model: "Scram 440", slug: "royal-enfield-scram-440", modelSlug: "scram-440", yearFrom: 2025, yearTo: null, segment: "Scrambler", engineCc: 452, imageUrl: img("photo-1582092722992-b2f960bafbfb") },
  { brandSlug: "royal-enfield", model: "Meteor 350", slug: "royal-enfield-meteor-350", modelSlug: "meteor-350", yearFrom: 2020, yearTo: null, segment: "Cruiser", engineCc: 349, imageUrl: img("photo-1561811565-6ed172b54cbe") },
  { brandSlug: "royal-enfield", model: "Bullet 350", slug: "royal-enfield-bullet-350", modelSlug: "bullet-350", yearFrom: 2023, yearTo: null, segment: "Commuter", engineCc: 349, imageUrl: img("photo-1570306296747-f7bb428e4fe0") },

  // ---------- KTM ----------
  { brandSlug: "ktm", model: "390 Duke", slug: "ktm-390-duke", modelSlug: "390-duke", yearFrom: 2024, yearTo: null, segment: "Naked", engineCc: 399, imageUrl: img("photo-1591378603223-e15b45a81640") },
  { brandSlug: "ktm", model: "250 Duke", slug: "ktm-250-duke", modelSlug: "250-duke", yearFrom: 2017, yearTo: null, segment: "Naked", engineCc: 248, imageUrl: img("photo-1632677070330-bd593f6d28f3") },
  { brandSlug: "ktm", model: "200 Duke", slug: "ktm-200-duke", modelSlug: "200-duke", yearFrom: 2021, yearTo: null, segment: "Naked", engineCc: 199, imageUrl: img("photo-1624535478774-c7269849fec4") },
  { brandSlug: "ktm", model: "390 Adventure", slug: "ktm-390-adventure", modelSlug: "390-adventure", yearFrom: 2020, yearTo: null, segment: "Adventure", engineCc: 373, imageUrl: img("photo-1761162840858-95ae070773d4") },
  { brandSlug: "ktm", model: "RC 390", slug: "ktm-rc-390", modelSlug: "rc-390", yearFrom: 2022, yearTo: null, segment: "Sport", engineCc: 373, imageUrl: img("photo-1611004060820-da1e6c067e89") },

  // ---------- Yamaha ----------
  { brandSlug: "yamaha", model: "R15 V4", slug: "yamaha-r15-v4", modelSlug: "r15-v4", yearFrom: 2021, yearTo: null, segment: "Sport", engineCc: 155, imageUrl: img("photo-1763244737839-220b4cd0259e") },
  { brandSlug: "yamaha", model: "MT-15", slug: "yamaha-mt-15", modelSlug: "mt-15", yearFrom: 2019, yearTo: null, segment: "Naked", engineCc: 155, imageUrl: img("photo-1591637333184-19aa84b3e01f") },
  { brandSlug: "yamaha", model: "FZ-S FI", slug: "yamaha-fz-s-fi", modelSlug: "fz-s-fi", yearFrom: 2016, yearTo: null, segment: "Naked", engineCc: 149, imageUrl: img("photo-1598808503491-a8ebebc0b55d") },

  // ---------- BMW Motorrad ----------
  { brandSlug: "bmw-motorrad", model: "G 310 GS", slug: "bmw-g-310-gs", modelSlug: "g-310-gs", yearFrom: 2018, yearTo: null, segment: "Adventure", engineCc: 313, imageUrl: img("photo-1764747995665-fa8d0f15cf09") },
  { brandSlug: "bmw-motorrad", model: "G 310 R", slug: "bmw-g-310-r", modelSlug: "g-310-r", yearFrom: 2018, yearTo: null, segment: "Naked", engineCc: 313, imageUrl: img("photo-1617719445910-effa370eea18") },
  { brandSlug: "bmw-motorrad", model: "G 310 RR", slug: "bmw-motorrad-g-310-rr", modelSlug: "g-310-rr", yearFrom: 2022, yearTo: null, segment: "Sport", engineCc: 313, imageUrl: img("photo-1766820758907-3ce28e4e9625") },

  // ---------- Kawasaki ----------
  { brandSlug: "kawasaki", model: "Ninja 300", slug: "kawasaki-ninja-300", modelSlug: "ninja-300", yearFrom: 2013, yearTo: null, segment: "Sport", engineCc: 296, imageUrl: img("photo-1598209279122-8541213a0387") },
  { brandSlug: "kawasaki", model: "Z900", slug: "kawasaki-z900", modelSlug: "z900", yearFrom: 2017, yearTo: null, segment: "Naked", engineCc: 948, imageUrl: img("photo-1608975213589-14e7f23aeab7") },
  { brandSlug: "kawasaki", model: "Versys 650", slug: "kawasaki-versys-650", modelSlug: "versys-650", yearFrom: 2016, yearTo: null, segment: "Adventure", engineCc: 649, imageUrl: img("photo-1540881515465-a77ee081ac31") },

  // ---------- Triumph ----------
  { brandSlug: "triumph", model: "Speed 400", slug: "triumph-speed-400", modelSlug: "speed-400", yearFrom: 2023, yearTo: null, segment: "Roadster", engineCc: 398, imageUrl: img("photo-1793209906069-1d16f84c6abf") },
  { brandSlug: "triumph", model: "Scrambler 400 X", slug: "triumph-scrambler-400-x", modelSlug: "scrambler-400-x", yearFrom: 2023, yearTo: null, segment: "Scrambler", engineCc: 398, imageUrl: img("photo-1582092722992-b2f960bafbfb") },

  // ---------- Honda ----------
  { brandSlug: "honda", model: "CB350", slug: "honda-cb350", modelSlug: "cb350", yearFrom: 2020, yearTo: null, segment: "Roadster", engineCc: 348, imageUrl: img("photo-1522850003946-16cb11d41a86") },
  { brandSlug: "honda", model: "CB350RS", slug: "honda-cb350rs", modelSlug: "cb350rs", yearFrom: 2021, yearTo: null, segment: "Roadster", engineCc: 348, imageUrl: img("photo-1578552135865-25123ccd1fd4") },
  { brandSlug: "honda", model: "CB300R", slug: "honda-cb300r", modelSlug: "cb300r", yearFrom: 2019, yearTo: null, segment: "Naked", engineCc: 286, imageUrl: img("photo-1591637333184-19aa84b3e01f") },

  // ---------- TVS ----------
  { brandSlug: "tvs", model: "Apache RTR 310", slug: "tvs-apache-rtr-310", modelSlug: "apache-rtr-310", yearFrom: 2023, yearTo: null, segment: "Naked", engineCc: 312, imageUrl: img("photo-1763244737839-220b4cd0259e") },
  { brandSlug: "tvs", model: "Ronin", slug: "tvs-ronin", modelSlug: "ronin", yearFrom: 2022, yearTo: null, segment: "Scrambler", engineCc: 225, imageUrl: img("photo-1625063661592-5bf386c72a80") },

  // ---------- Bajaj ----------
  { brandSlug: "bajaj", model: "Dominar 400", slug: "bajaj-dominar-400", modelSlug: "dominar-400", yearFrom: 2019, yearTo: null, segment: "Sport", engineCc: 373, imageUrl: img("photo-1611004060820-da1e6c067e89") },
  { brandSlug: "bajaj", model: "Pulsar NS200", slug: "bajaj-pulsar-ns200", modelSlug: "pulsar-ns200", yearFrom: 2012, yearTo: null, segment: "Naked", engineCc: 199, imageUrl: img("photo-1609202748711-feef2cdc7da3") },

  // ---------- Suzuki ----------
  { brandSlug: "suzuki", model: "Gixxer SF 250", slug: "suzuki-gixxer-sf-250", modelSlug: "gixxer-sf-250", yearFrom: 2019, yearTo: null, segment: "Sport", engineCc: 249, imageUrl: img("photo-1632677017141-7ea71b0a1a24") },
  { brandSlug: "suzuki", model: "V-Strom SX", slug: "suzuki-v-strom-sx", modelSlug: "v-strom-sx", yearFrom: 2022, yearTo: null, segment: "Adventure", engineCc: 249, imageUrl: img("photo-1758550470738-e45122a0b5b0") },
];
