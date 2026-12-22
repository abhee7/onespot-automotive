import { z } from "zod";

// ───────────────────────── shared helpers
export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const ALLOWED_IMAGE_HOSTS = ["images.unsplash.com", "res.cloudinary.com"];

export const MAX_MONEY = 10_000_000;
export const MAX_STOCK = 1_000_000;
const MAX_URL = 2000;
/** Only the store's own Cloudinary cloud, and only stored uploads: other clouds and the fetch proxy can show any site's photo. */
const CLOUDINARY_PREFIX = "/pcacozen/image/upload/";

export function isAllowedImageUrl(value: string): boolean {
  const v = value.trim();
  if (v.length > MAX_URL) return false;
  // local files: admin uploads and bundled brand/site assets under /public/images
  // plain characters only: an encoded dot or slash (/uploads/%2e%2e/admin) would be resolved by the browser to another page
  if (v.startsWith("/uploads/") || v.startsWith("/images/")) return /^\/(uploads|images)\/[A-Za-z0-9._/-]+$/.test(v) && !v.includes("..") && !v.includes("//");
  try {
    const u = new URL(v);
    if (u.protocol !== "https:" || !ALLOWED_IMAGE_HOSTS.includes(u.hostname) || u.username || u.password || u.port) return false;
    // no encoded characters, and no fetch transformations (l_fetch:, u_fetch:), which pull a photo from any other site
    return u.hostname !== "res.cloudinary.com" || (u.pathname.startsWith(CLOUDINARY_PREFIX) && !u.pathname.includes("%") && !/fetch:/i.test(u.pathname));
  } catch {
    return false;
  }
}

const IMG_MSG = "Use an uploaded image (/uploads/…), or an images.unsplash.com / res.cloudinary.com URL";
const num = (label = "a number") => z.number({ error: `Enter ${label}` });
const intMin0 = (label: string, max: number) => num(label).int("Whole numbers only").min(0, "Cannot be negative").max(max, `At most ${max.toLocaleString("en-IN")}`);
const nullableInt = (max: number) => intMin0("a number", max).nullable();
const sortOrder = z.number({ error: "Enter a number" }).int("Whole numbers only").min(-9999, "Too small").max(9999, "At most 9999");
const id = z.string().trim().max(64);
const text = (max: number) => z.string().trim().max(max, `Max ${max} characters`);
const reqText = (max: number, label = "This field") =>
  z.string().trim().min(1, `${label} is required`).max(max, `Max ${max} characters`);
const slug = z.string().trim().min(1, "Slug is required").max(80).regex(SLUG_RE, "Lowercase letters, numbers and hyphens only");
const imageUrl = z.string().trim().min(1, "Image is required").refine(isAllowedImageUrl, IMG_MSG);
const optionalImage = z.string().trim().refine((v) => v === "" || isAllowedImageUrl(v), IMG_MSG);
const optionalHttps = z
  .string()
  .trim()
  .max(500, "Max 500 characters")
  .refine((v) => {
    if (v === "") return true;
    try {
      return new URL(v).protocol === "https:";
    } catch {
      return false;
    }
  }, "Enter a full https:// URL");
const optionalEmail = z
  .string()
  .trim()
  .max(254, "Max 254 characters")
  .refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email address");

export const imageItemSchema = z.object({ url: imageUrl, alt: text(160) });

// ───────────────────────── catalogue
export const specRowSchema = z.object({ label: reqText(80, "Label"), value: reqText(200, "Value") });
/** Product image row. Existing rows carry their id (only alt text and order are editable); new rows need an allowed URL. */
export const productImageSchema = z
  .object({ id: id.optional(), url: z.string().trim().min(1, "Image is required").max(MAX_URL), alt: text(160), permission: z.string().max(40).optional() })
  .refine((v) => !!v.id || isAllowedImageUrl(v.url), { path: ["url"], message: IMG_MSG });

export const compatRowSchema = z.object({
  id: id.optional(),
  source: z.enum(["MANUAL", "IMPORTED"]).optional(),
  evidence: z.string().max(5000).nullable().optional(),
  motorcycleId: id.min(1, "Choose a motorcycle"),
  yearFrom: nullableInt(2100),
  yearTo: nullableInt(2100),
  notes: text(300),
  verified: z.boolean(),
});

export const productSchema = z
  .object({
    name: reqText(160, "Name"),
    slug,
    sku: z.string().trim().min(1, "SKU is required").max(60).regex(/^[A-Za-z0-9._-]+$/, "Letters, numbers, . _ - only"),
    categoryId: id.min(1, "Choose a category"),
    brandId: id, // "" = none
    price: intMin0("a price", MAX_MONEY),
    compareAtPrice: nullableInt(MAX_MONEY),
    stock: intMin0("stock quantity", MAX_STOCK),
    lowStockThreshold: intMin0("a threshold", MAX_STOCK),
    shortDescription: reqText(300, "Short description"),
    description: reqText(8000, "Description"),
    specs: z.array(specRowSchema).max(40),
    features: z.array(z.string().trim().min(1).max(200)).max(30),
    tags: z.array(z.string().trim().min(1).max(40)).max(20),
    isFeatured: z.boolean(),
    isActive: z.boolean(),
    images: z.array(productImageSchema).max(40),
    compatibility: z.array(compatRowSchema).max(100),
  })
  .refine((v) => v.compareAtPrice == null || v.compareAtPrice > v.price, {
    path: ["compareAtPrice"],
    message: "Compare-at price must be higher than the price",
  })
  .refine((v) => new Set(v.compatibility.map((c) => c.motorcycleId)).size === v.compatibility.length, {
    path: ["compatibility"],
    message: "Each motorcycle can only be added once",
  });
export type ProductInput = z.infer<typeof productSchema>;

/** Variant fields that are NOT prices (prices go through setPriceAction so they are logged). */
export const variantRowSchema = z.object({
  id: id.optional(), // absent = new variant
  title: reqText(160, "Variant title"),
  sku: z.string().trim().max(60).regex(/^[A-Za-z0-9._-]*$/, "Letters, numbers, . _ - only"),
  options: z.record(z.string().trim().min(1).max(60), z.string().trim().min(1).max(120)),
  stock: intMin0("stock quantity", MAX_STOCK),
  /** Existing variants: the stock the editor was loaded with. It tells an edited stock field from one that is merely old. */
  openedStock: z.number().int().min(-2_000_000_000).max(2_000_000_000).optional(),
  isActive: z.boolean(),
});
export const saveVariantsSchema = z.object({
  productId: z.string().trim().min(1).max(64),
  variants: z.array(variantRowSchema).max(200),
});
export type VariantRowInput = z.infer<typeof variantRowSchema>;

export const categorySchema = z.object({
  name: reqText(80, "Name"),
  slug,
  tagline: text(160),
  description: text(1000),
  imageUrl: optionalImage,
  sortOrder,
  isActive: z.boolean(),
  /** "" = main category */
  parentId: z.string().trim().max(64),
});
export type CategoryInput = z.infer<typeof categorySchema>;

export const brandSchema = z.object({
  name: reqText(80, "Name"),
  slug,
  description: text(1000),
  logoUrl: optionalImage,
  website: optionalHttps,
  country: text(80),
  sortOrder: z.number({ error: "Enter a number" }).int().min(0, "0 or more").max(9999),
  isSample: z.boolean(),
  isActive: z.boolean(),
});
export type BrandInput = z.infer<typeof brandSchema>;

const CURRENT_YEAR = new Date().getFullYear();
export const motorcycleBrandSchema = z.object({
  name: reqText(80, "Name"),
  slug,
  country: text(80),
  sortOrder,
  isActive: z.boolean(),
});
export type MotorcycleBrandInput = z.infer<typeof motorcycleBrandSchema>;

export const motorcycleSchema = z
  .object({
    brandId: id.min(1, "Choose a brand"),
    model: reqText(80, "Model"),
    modelSlug: slug,
    yearFrom: z.number({ error: "Enter a year" }).int().min(1950, "Not before 1950").max(CURRENT_YEAR + 1, `Not after ${CURRENT_YEAR + 1}`),
    yearTo: z.number({ error: "Enter a year" }).int().min(1950).max(CURRENT_YEAR + 1, `Not after ${CURRENT_YEAR + 1}`).nullable(),
    segment: text(60),
    engineCc: z.number({ error: "Enter a number" }).int().min(1).max(5000).nullable(),
    imageUrl: optionalImage,
    isActive: z.boolean(),
  })
  .refine((v) => v.yearTo == null || v.yearTo >= v.yearFrom, { path: ["yearTo"], message: "Must be the same or after the start year" });
export type MotorcycleInput = z.infer<typeof motorcycleSchema>;

// ───────────────────────── inventory
export const stockAdjustSchema = z
  .object({
    productId: id.min(1),
    /** Required when the product has more than one variant; a single variant is used automatically. */
    variantId: z.string().min(1).max(64).optional(),
    mode: z.enum(["delta", "set"]),
    quantity: z.number({ error: "Enter a quantity" }).int("Whole numbers only").min(-100000).max(1000000),
    reason: z.enum(["RESTOCK", "ADJUSTMENT", "RETURN"]),
    note: text(300),
  })
  .refine((v) => v.mode === "delta" || v.quantity >= 0, { path: ["quantity"], message: "Stock cannot be negative" })
  .refine((v) => v.mode === "set" || v.quantity !== 0, { path: ["quantity"], message: "Enter a non-zero change" });
export type StockAdjustInput = z.infer<typeof stockAdjustSchema>;

// ───────────────────────── orders / customers / enquiries
export const ORDER_STATUSES = ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED", "RETURNED"] as const;
/** Orders that did not end in a sale: left out of revenue, best-sellers and open-order counts. */
export const UNSOLD_ORDER_STATUSES = ["CANCELLED", "RETURNED"] as const;
/** Payment is arranged outside the site; staff record the outcome. Demo orders have no payment. */
export const PAYMENT_STATUSES = ["UNPAID", "PAID", "REFUNDED"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

/**
 * Where an order may go next. Forward steps may be skipped and a step back is allowed until the goods leave the shop.
 * Once shipped, the goods are with the courier or the customer, so the order can no longer be cancelled (which would put
 * stock back that is not on the shelf): it is delivered, or marked returned when the goods come back, and only then is
 * the stock returned. A delivered order can step back to shipped (a mis-click). Cancelled and returned orders are closed:
 * their stock was already returned.
 */
export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  PENDING: ["CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"],
  CONFIRMED: ["PENDING", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"],
  PROCESSING: ["CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED"],
  SHIPPED: ["DELIVERED", "RETURNED"],
  DELIVERED: ["SHIPPED", "RETURNED"],
  CANCELLED: [],
  RETURNED: [],
};
/** Statuses that hand stock back: cancelled before dispatch, or returned once the goods are received back. */
export const RESTOCKING_STATUSES: readonly OrderStatus[] = ["CANCELLED", "RETURNED"];

/** Payment changes staff may record. A refund is only for a paid order; undoing a refund puts it back to paid. */
export const PAYMENT_TRANSITIONS: Record<string, readonly PaymentStatus[] | undefined> = {
  UNPAID: ["PAID"],
  PAID: ["UNPAID", "REFUNDED"],
  REFUNDED: ["PAID"],
};
export const isRefundChange = (from: string, to: string) => from === "REFUNDED" || to === "REFUNDED";
/** Paid back to unpaid: takes a recorded payment off the books, so it is confirmed and logged like a refund. */
export const isPaymentReversal = (from: string, to: string) => from === "PAID" && to === "UNPAID";

export const paymentStatusSchema = z.object({ orderId: id.min(1), paymentStatus: z.enum(PAYMENT_STATUSES) });
export const orderStatusSchema = z.object({ orderId: id.min(1), status: z.enum(ORDER_STATUSES) });

export const customerSchema = z.object({
  name: reqText(120, "Name"),
  phone: z.string().trim().max(20).regex(/^[0-9+\-\s()]*$/, "Digits, spaces, + - ( ) only"),
  notes: text(2000),
});
export type CustomerInput = z.infer<typeof customerSchema>;

export const ENQUIRY_STATUSES = ["NEW", "IN_PROGRESS", "RESOLVED", "CLOSED"] as const;
/**
 * "New enquiries" on the dashboard: messages waiting for a reply. A WhatsApp tap is only a record that someone opened
 * WhatsApp (the conversation is there), so it is never counted, including taps logged as NEW before this rule.
 */
export const NEW_ENQUIRY_WHERE = { status: "NEW", type: { not: "WHATSAPP" } } as const;
export const enquiryUpdateSchema = z.object({
  status: z.enum(ENQUIRY_STATUSES),
  adminNote: text(2000),
});
export type EnquiryUpdateInput = z.infer<typeof enquiryUpdateSchema>;

// ───────────────────────── modifications / reviews
export const modificationSchema = z.object({
  title: reqText(160, "Title"),
  slug,
  bikeMake: reqText(60, "Bike make"),
  bikeModel: reqText(80, "Bike model"),
  buildType: reqText(80, "Build type"),
  summary: reqText(300, "Summary"),
  description: reqText(8000, "Description"),
  coverImage: imageUrl,
  partsUsed: z.array(z.string().trim().min(1).max(160)).max(40),
  durationDays: nullableInt(3650),
  isFeatured: z.boolean(),
  isPublished: z.boolean(),
  sortOrder,
  images: z.array(imageItemSchema).max(20),
});
export type ModificationInput = z.infer<typeof modificationSchema>;

export const reviewSchema = z.object({
  productId: id, // "" = general review
  authorName: reqText(80, "Author name"),
  authorCity: text(80),
  rating: z.number({ error: "Choose a rating" }).int().min(1, "Rating is 1–5").max(5, "Rating is 1–5"),
  title: text(120),
  body: reqText(2000, "Review text"),
  isSample: z.boolean(),
  isApproved: z.boolean(),
});
export type ReviewInput = z.infer<typeof reviewSchema>;

// ───────────────────────── media / settings
export const mediaAltSchema = z.object({ alt: text(200) });

export const settingsSchema = z.object({
  businessName: reqText(100, "Business name"),
  tagline: text(160),
  description: text(600),
  logoUrl: optionalImage,
  phone: z.string().trim().max(25).regex(/^[0-9+\-\s()]*$/, "Digits, spaces, + - ( ) only"),
  whatsappNumber: z
    .string()
    .trim()
    .regex(/^(\d{10,15})?$/, "Digits only with country code, e.g. 919876543210")
    // a 10-digit number is only accepted as an Indian mobile (91 is added when the link is built)
    .refine((v) => v.length !== 10 || /^[6-9]/.test(v), "A 10-digit number must be an Indian mobile starting 6-9; otherwise include the country code"),
  email: optionalEmail,
  addressLine: text(300),
  city: reqText(80, "City"),
  state: reqText(80, "State"),
  businessHours: text(300),
  instagramUrl: optionalHttps,
  facebookUrl: optionalHttps,
  youtubeUrl: optionalHttps,
  announcement: text(200),
  announcementEnabled: z.boolean(),
  shippingFlatFee: intMin0("a fee", 100_000),
  freeShippingThreshold: intMin0("a threshold", MAX_MONEY),
  demoMode: z.boolean(),
});
export type SettingsInput = z.infer<typeof settingsSchema>;

