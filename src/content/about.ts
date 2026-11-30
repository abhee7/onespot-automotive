/**
 * About Us page content — the one place to edit the page's words, photos and buttons.
 *
 * HOW TO UPDATE
 * - Text: edit the strings below. Keep headings short; they are set in large display type.
 * - Founder: set `founder.name`, `founder.photo` and `founder.story` when ready. Anything left empty/null is
 *   simply not shown — nothing on the page invents a name, history or achievement.
 * - Photos: `src` may be a file in /public (e.g. "/images/about/workshop.jpg"), a Cloudinary URL
 *   (res.cloudinary.com) or an Unsplash URL. Always write a short, factual `alt` text.
 * - Buttons: `href` can be any site path ("/shop", "/contact") or an on-page anchor ("#story").
 * - "What we offer" cards with a `categorySlug` link to that category and use its photo from Admin → Categories;
 *   they hide themselves if the category is removed or switched off.
 *
 * PHOTOGRAPHY
 * The photos below are illustrative, free-licence Unsplash photography (see docs/image-pool.md). They are NOT
 * Onespot's workshop or builds, so the founder gallery carries an "Illustrative photography" note. Replace them
 * with Onespot's own photos when available and set `founder.galleryIsIllustrative` to false.
 */

export type AboutImage = { src: string; alt: string };
export type AboutLink = { label: string; href: string };

const unsplash = (id: string) => `https://images.unsplash.com/${id}`;

export const ABOUT_CONTENT = {
  seo: {
    title: "About Us — Built for riders. Made for the road.",
    description:
      "Onespot Automotive was born from a passion for motorcycles and modifications — premium accessories, performance upgrades and riding gear for riders who want a machine that is truly theirs.",
  },

  hero: {
    eyebrow: "About Onespot Automotive",
    headingLines: ["More than machines.", "It's a passion."],
    text: "Born from a love for motorcycles, modifications and the freedom of the open road.",
    image: {
      src: unsplash("photo-1589635076932-d3e65ddbb7f6"),
      alt: "A rider on an adventure motorcycle under a starry night sky, headlight beam cutting through the dark",
    } satisfies AboutImage,
    primaryCta: { label: "Explore our collection", href: "/shop" } satisfies AboutLink,
    secondaryCta: { label: "Discover our story", href: "#story" } satisfies AboutLink,
  },

  story: {
    eyebrow: "Our story",
    heading: "It started with a passion.",
    paragraphs: [
      "Onespot Automotive was born from a genuine passion for motorcycles, modifications and everything that makes a machine unique.",
      "For our founder, motorcycles have never been just a way to travel. They are an expression of personality, engineering, creativity and individuality.",
      "What started as a passion for modifying bikes and making every ride unique gradually grew into a vision: to create a place where riders could find the right products, inspiration and expertise to bring their dream machines to life.",
    ],
    image: {
      src: unsplash("photo-1636761358757-0a616eb9e17e"),
      alt: "A mechanic working on a motorcycle inside a garage",
    } satisfies AboutImage,
  },

  founder: {
    eyebrow: "The founder's passion",
    heading: "A rider at heart. A builder by passion.",
    /** The founder's real name, e.g. "Firstname Lastname". Not shown while null. */
    name: null as string | null,
    role: "Founder, Onespot Automotive",
    /** The founder's real photograph. Not shown while null. */
    photo: null as AboutImage | null,
    /** Optional personal story paragraphs, in the founder's own words. Not shown while empty. */
    story: [] as string[],
    message:
      "Every modification starts with an idea. The real excitement is turning that idea into a machine that feels uniquely yours.",
    galleryIsIllustrative: true,
    gallery: [
      {
        src: unsplash("photo-1771402629441-95e637743f93"),
        alt: "A custom motorcycle being assembled in a workshop",
        caption: "The workshop",
      },
      {
        src: unsplash("photo-1786011625634-872c2772b79b"),
        alt: "Close-up of motorcycle exhaust pipes beside the foot peg",
        caption: "Exhaust upgrades",
      },
      {
        src: unsplash("photo-1623220988124-bcd1bad9a408"),
        alt: "Hands working on a motorcycle engine",
        caption: "Hands-on work",
      },
      {
        src: unsplash("photo-1780853740000-441ba8208ed5"),
        alt: "A black custom motorcycle with chrome exhaust pipes",
        caption: "Custom details",
      },
      {
        src: unsplash("photo-1762604462368-aa69fdbb482e"),
        alt: "A motorcycle frame being worked on in a garage",
        caption: "Built up, piece by piece",
      },
    ] as (AboutImage & { caption: string })[],
  },

  philosophy: {
    eyebrow: "Our philosophy",
    heading: "Every bike has a story. Make yours different.",
    paragraphs: [
      "We believe every motorcycle has its own character, and every rider has a vision.",
      "Whether it's enhancing performance, upgrading aesthetics, improving comfort or creating a motorcycle that stands out, we want to help riders bring their vision to life.",
    ],
    pillars: [
      {
        title: "Performance",
        body: "Built around the riding experience.",
        image: { src: unsplash("photo-1763142185959-be6f3dbdd31a"), alt: "A red motorcycle wheel in motion" },
      },
      {
        title: "Personality",
        body: "Every motorcycle should reflect its rider.",
        image: { src: unsplash("photo-1758675704138-272b11236364"), alt: "A custom red motorcycle with a helmet resting on it" },
      },
      {
        title: "Quality",
        body: "Choose products with attention to quality and purpose.",
        image: { src: unsplash("photo-1762012507780-060fe0bcc783"), alt: "Close-up of a motorcycle front brake and disc" },
      },
      {
        title: "Passion",
        body: "Driven by the love of motorcycles and modifications.",
        image: { src: unsplash("photo-1624535478774-c7269849fec4"), alt: "A rider on an orange and black motorcycle" },
      },
    ] as { title: string; body: string; image: AboutImage }[],
  },

  offer: {
    eyebrow: "What we offer",
    heading: "Everything for your next build.",
    items: [
      {
        title: "Performance Exhausts",
        categorySlug: "exhaust-systems",
        href: "/categories/exhaust-systems",
        image: { src: unsplash("photo-1795189680389-c8cb90155fe2"), alt: "" },
      },
      {
        title: "Motorcycle Accessories",
        categorySlug: null,
        href: "/categories",
        image: { src: unsplash("photo-1739065147418-0e8a93db2b7b"), alt: "" },
      },
      {
        title: "Riding Gear",
        categorySlug: "riding-gear",
        href: "/categories/riding-gear",
        image: { src: unsplash("photo-1628035514544-ebd32b766089"), alt: "" },
      },
      {
        title: "Protection Accessories",
        categorySlug: "crash-guards-protection",
        href: "/categories/crash-guards-protection",
        image: { src: unsplash("photo-1582340172340-21b7e0a17b24"), alt: "" },
      },
      {
        title: "Styling Upgrades",
        categorySlug: "bike-styling",
        href: "/categories/bike-styling",
        image: { src: unsplash("photo-1558139392-60db7e62e7ed"), alt: "" },
      },
      {
        title: "Custom Modification Inspiration",
        categorySlug: null,
        href: "/modifications",
        image: { src: unsplash("photo-1758385857922-1c388fbf6c09"), alt: "" },
      },
    ] as { title: string; categorySlug: string | null; href: string; image: AboutImage }[],
  },

  vision: {
    eyebrow: "Our vision",
    headingLines: ["We don't just believe in modifications.", "We believe in creating machines that tell a story."],
    paragraphs: [
      "Our vision is to build a destination for motorcycle enthusiasts — a place where riders can discover products, explore possibilities and create motorcycles that reflect their individuality.",
      "Whether you are planning a small upgrade or imagining a complete transformation, Onespot Automotive is here to be part of your journey.",
    ],
    image: {
      src: unsplash("photo-1636989098361-c5dfcf3acdde"),
      alt: "A rider on a motorcycle at sunset",
    } satisfies AboutImage,
  },

  cta: {
    heading: "Your bike. Your style. Your story.",
    text: "The road is yours. Make your motorcycle truly yours.",
    image: {
      src: unsplash("photo-1604482311771-f9148b32a8c2"),
      alt: "Silhouette of a rider and motorcycle on a beach at sunset",
    } satisfies AboutImage,
    primaryCta: { label: "Explore products", href: "/shop" } satisfies AboutLink,
    secondaryCta: { label: "Get in touch", href: "/contact" } satisfies AboutLink,
  },
};
