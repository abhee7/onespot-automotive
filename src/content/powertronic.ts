/**
 * PowerTRONIC product page content — the one place to edit its words.
 *
 * RULES
 * - `features` and `specifications` may contain ONLY what an official Race Dynamics / PowerTRONIC page states,
 *   paraphrased, each with the official `sourceUrl` it came from. Empty arrays are fine: the page then shows a
 *   short note and the official links instead of inventing anything.
 * - `images` stays empty until the owner has written authorisation to use Race Dynamics product photos.
 * - Nothing here may claim Onespot is an official/authorised dealer unless that is confirmed in writing.
 * - Warranty / return wording from powertronicecu.com is Race Dynamics' own policy — never present it as Onespot's.
 *
 * Facts below were checked against the official pages listed in `officialReference.links`
 * (see data/powertronic-official-verification.json and docs/POWERTRONIC-VERIFICATION-REPORT.md).
 */

import { POWERTRONIC } from "@/lib/powertronic/constants";

export type PowertronicFeature = { title: string; body: string; sourceUrl: string };
export type PowertronicSpec = { label: string; value: string; sourceUrl: string };
export type PowertronicFaq = { q: string; a: string };
export type PowertronicImage = { src: string; alt: string; credit: string };

export type PowertronicContent = {
  seo: { title: string; description: string };
  hero: { eyebrow: string; title: string; subtitle: string };
  overview: string[];
  features: PowertronicFeature[];
  specifications: PowertronicSpec[];
  installation: { heading: string; paragraphs: string[] };
  faqs: PowertronicFaq[];
  officialReference: { note: string; links: { label: string; url: string }[]; checkedAt: string | null };
  images: PowertronicImage[];
};

/** Official pages the content below is sourced from. */
const SRC = {
  product: "https://racedynamics.com/powertronic-ecu/",
  shopByBike: "https://powertronicecu.com/powertronic-v4-shop-by-bike/",
  faq: "https://powertronicecu.com/faqs-frequently-asked-questions/",
  warranty: "https://powertronicecu.com/warranty-policy/",
  helpMeChoose: "https://powertronicecu.com/help-me-choose/",
  mapSwitch: "https://powertronicecu.com/product/powertronic-handlebar-map-switch/",
  quickshifter: "https://powertronicecu.com/product/powertronic-quickshifter/",
  store: "https://powertronicecu.com/",
} as const;

export const POWERTRONIC_CONTENT: PowertronicContent = {
  seo: {
    title: "Race Dynamics PowerTRONIC ECU — check compatibility for your motorcycle",
    description:
      "Race Dynamics PowerTRONIC piggyback ECU at Onespot Automotive, Pune. Check compatibility for your motorcycle and enquire about fitting at our workshop.",
  },
  hero: {
    eyebrow: "Race Dynamics · Performance electronics",
    title: "PowerTRONIC ECU",
    subtitle:
      "A plug-in piggyback ECU from Race Dynamics for adjustable fuelling and ignition. Check whether your motorcycle is on the list, then talk to us about fitting.",
  },
  overview: [
    "PowerTRONIC V4 is a piggyback ECU from Race Dynamics. It works alongside your motorcycle's original ECU rather than replacing it, and adds adjustable control over fuelling and ignition timing.",
    "It comes with two pre-loaded maps and Race Dynamics' R-Tune software, connects through a wiring harness made for your specific motorcycle, and can be paired with an optional handlebar map switch and quickshifter.",
    "Fitment depends on the exact model, generation and year of your motorcycle, so use the selector below and our team will confirm the right unit for your bike before installation.",
  ],
  features: [
    {
      title: "Fuel and ignition control",
      body: "Adjusts injection duration and ignition timing across the rev range, working on top of the stock ECU rather than replacing it.",
      sourceUrl: SRC.product,
    },
    {
      title: "Two maps on board",
      body: "Ships with two pre-loaded maps: Race, aimed at the mid-range, and Race+, aimed at the mid-range and top end. With the optional handlebar switch you can change between them while riding.",
      sourceUrl: SRC.faq,
    },
    {
      title: "Part-throttle response",
      body: "Race Dynamics states the maps are calibrated for quicker response at part throttle and in closed-loop regions, to reduce sluggishness at low speeds.",
      sourceUrl: SRC.product,
    },
    {
      title: "Smoother delivery",
      body: "Race Dynamics says built-in ignition algorithms are designed to smooth out engine vibration while keeping throttle response sharp.",
      sourceUrl: SRC.product,
    },
    {
      title: "Higher rev limit — select bikes",
      body: "On compatible motorcycles only, Race Dynamics states the rev limit can be raised, quoting up to 15,000 rpm on compatible setups. It is not available on every bike; we confirm what applies to yours.",
      sourceUrl: SRC.product,
    },
    {
      title: "R-Tune software",
      body: "R-Tune is included with the unit. Race Dynamics says tuning, calibration and set-up can be done from a PC or a smartphone through its R-Tune and Tune Easy apps.",
      sourceUrl: SRC.product,
    },
    {
      title: "Plug-and-play harness",
      body: "A harness made for your motorcycle connects with OEM-grade sealed connectors, so the original wiring is not cut or spliced.",
      sourceUrl: SRC.product,
    },
    {
      title: "Built for the weather",
      body: "Race Dynamics describes an automotive-grade enclosure and a harness that resists water and heat.",
      sourceUrl: SRC.product,
    },
    {
      title: "Quickshifter-ready",
      body: "The optional PowerTRONIC Quickshifter, sold separately, plugs into the system for clutchless upshifts. Race Dynamics lists it for PowerTRONIC V3 and V4 units.",
      sourceUrl: SRC.shopByBike,
    },
  ],
  specifications: [
    { label: "Product", value: "PowerTRONIC V4", sourceUrl: SRC.shopByBike },
    { label: "Type", value: "Piggyback ECU — works alongside the stock ECU", sourceUrl: SRC.product },
    { label: "Fuel tuning", value: "Full fuel-map control", sourceUrl: SRC.shopByBike },
    { label: "Ignition tuning", value: "Advance and retard", sourceUrl: SRC.shopByBike },
    { label: "Rev limit", value: "Higher redline on select bikes only", sourceUrl: SRC.shopByBike },
    { label: "Rev extend on four-cylinder ECUs", value: "Not supported", sourceUrl: SRC.faq },
    { label: "Pre-loaded maps", value: "Two — Race and Race+", sourceUrl: SRC.faq },
    { label: "Map memory", value: "Maps stay saved if the battery is disconnected or the unit is removed", sourceUrl: SRC.faq },
    { label: "Tuning software", value: "R-Tune, included (described in the FAQ as Windows-based)", sourceUrl: SRC.faq },
    {
      label: "Connects to",
      value: "Injector, ignition coil, crank-position sensor, throttle-position sensor and battery negative (ground)",
      sourceUrl: SRC.faq,
    },
    {
      label: "Lambda sensor",
      value:
        "Stock sensor stays in place; PowerTRONIC handles ignition throughout and fuel in the open-loop range (on Royal Enfield models it handles fuel in all conditions)",
      sourceUrl: SRC.faq,
    },
    { label: "In the box", value: "ECU, tuning cable, bike-specific wiring harness, stock coupler and decals", sourceUrl: SRC.faq },
    { label: "Harness", value: "OEM-grade plug-and-play, no cutting or splicing", sourceUrl: SRC.product },
    { label: "Water resistance", value: "Safe to ride in the rain; not to be submerged", sourceUrl: SRC.faq },
    { label: "Installation time", value: "About 30 minutes for a mechanic, varying by motorcycle (Race Dynamics FAQ)", sourceUrl: SRC.faq },
    {
      label: "Manufacturer warranty",
      value: "Race Dynamics' warranty on the unit: 12-month replacement for manufacturing defects. Race Dynamics states that street use voids it.",
      sourceUrl: SRC.warranty,
    },
  ],
  installation: {
    heading: "Installation at Onespot",
    paragraphs: [
      "Race Dynamics describes PowerTRONIC as plug-and-play: a harness made for your motorcycle connects with OEM-style connectors and nothing is cut or spliced. Its FAQ puts the job at about 30 minutes for a mechanic, depending on the bike, and its warranty policy asks for professional installation.",
      "At our Pune workshop we fit the unit and check the connections and how the motorcycle runs before handover. Tell us your motorcycle, its year and how you ride — we confirm compatibility for your exact bike and give you a quote before any work starts.",
      "Race Dynamics recommends a custom dyno tune for track use and for heavily modified engines, such as full exhaust systems, big-bore kits or cams. Mention any modifications when you enquire.",
      "Send an installation enquiry below or message us on WhatsApp.",
    ],
  },
  faqs: [
    {
      q: "What is a piggyback ECU? Does it replace my ECU?",
      a: "No. A piggyback ECU sits alongside your motorcycle's original ECU, which stays in place. PowerTRONIC connects to the injector, ignition coil and engine sensors to adjust fuelling and ignition timing. Race Dynamics' FAQ also explains that it can be unplugged before a dealer service.",
    },
    {
      q: "Is PowerTRONIC available for my motorcycle?",
      a: "Use the compatibility selector on this page. \"Compatible\" means Race Dynamics lists PowerTRONIC for that motorcycle; we still confirm your exact bike before installation. \"To be confirmed\" means the motorcycle is on our reference list and we confirm it with you before you order. \"Discontinued\" and \"Not currently supported\" mean a unit is not offered for that model — contact us and we will check alternatives.",
    },
    {
      q: "Why does my motorcycle say \"To be confirmed\"?",
      a: "Our list comes from a Race Dynamics reference document. Until we have checked a model against the official Race Dynamics information, we do not call it compatible. We confirm the exact fitment for your bike before you order.",
    },
    {
      q: "What does it cost, and what is the MRP shown?",
      a: "The Onespot price appears with your result only once we have approved it for that motorcycle; otherwise you will see \"Price on request\" and we will quote for the unit and installation. Where a manufacturer MRP is shown, it is Race Dynamics' reference price, given for comparison — it is not the Onespot price.",
    },
    {
      q: "Can Onespot install it for me?",
      a: "Yes. Send an installation enquiry or message us on WhatsApp. We confirm compatibility for your exact motorcycle, give you a quote before any work starts, and fit and check the unit at our Pune workshop. If your engine is modified, tell us when you enquire.",
    },
    {
      q: "Will the map switch and quickshifter work with my bike?",
      a: "Both are optional Race Dynamics accessories that plug into the PowerTRONIC harness. Race Dynamics lists the handlebar map switch for all PowerTRONIC versions and the quickshifter for V3 and V4 units. Our team confirms compatibility with your motorcycle and unit before you order.",
    },
    {
      q: "Is PowerTRONIC road legal? What about the warranty?",
      a: "The official PowerTRONIC store states that the product is intended for closed-course use and asks buyers to check local laws before using it. Its warranty policy states that street use voids the warranty. Race Dynamics' warranty on the unit is a 12-month replacement for manufacturing defects, subject to the conditions in its policy, including a valid invoice and warranty card. We do not make any road-legality or emissions claim for this product, so please check the rules that apply to you.",
    },
    {
      q: "My motorcycle is not listed. What now?",
      a: POWERTRONIC.notFoundMessage,
    },
  ],
  officialReference: {
    note: "Product details, the official compatibility list and Race Dynamics' own warranty and return policies are published on the official pages below. The official PowerTRONIC store states that the product is intended for closed-course use and that street use voids its warranty. Onespot Automotive is an independent motorcycle accessories and modification workshop in Pune. Official product photos will be added once Race Dynamics authorises their use.",
    links: [
      { label: "PowerTRONIC product information", url: SRC.product },
      { label: "Official shop by bike", url: SRC.shopByBike },
      { label: "PowerTRONIC FAQ", url: SRC.faq },
      { label: "Warranty policy", url: SRC.warranty },
      { label: "Help me choose", url: SRC.helpMeChoose },
      { label: "Handlebar map switch", url: SRC.mapSwitch },
      { label: "Quickshifter", url: SRC.quickshifter },
      { label: "PowerTRONIC store", url: SRC.store },
    ],
    checkedAt: "2026-12-07T20:30:59.399Z",
  },
  images: [],
};
