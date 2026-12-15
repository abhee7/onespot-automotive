import { z } from "zod";

// ───────────────────────── shared helpers
export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const ALLOWED_IMAGE_HOSTS = ["images.unsplash.com", "res.cloudinary.com"];

export function isAllowedImageUrl(value: string): boolean {
  const v = value.trim();
  // local files: admin uploads and bundled brand/site assets under /public/images
  if (v.startsWith("/uploads/") || v.startsWith("/images/")) return !v.includes("..") && !v.includes("\\") && !v.includes("//");
  try {
    const u = new URL(v);
    return u.protocol === "https:" && ALLOWED_IMAGE_HOSTS.includes(u.hostname);
  } catch {
    return false;
  }
}

const IMG_MSG = "Use an uploaded image (/uploads/…), or an images.unsplash.com / res.cloudinary.com URL";
const num = (label = "a number") => z.number({ error: `Enter ${label}` });
const intMin0 = (label?: string) => num(label).int("Whole numbers only").min(0, "Cannot be negative");
const nullableInt = z.number({ error: "Enter a number" }).int("Whole numbers only").min(0, "Cannot be negative").nullable();
const text = (max: number) => z.string().trim().max(max, `Max ${max} characters`);
const reqText = (max: number, label = "This field") =>
  z.string().trim().min(1, `${label} is required`).max(max, `Max ${max} characters`);
const slug = z.string().trim().min(1, "Slug is required").max(80).regex(SLUG_RE, "Lowercase letters, numbers and hyphens only");
const imageUrl = z.string().trim().min(1, "Image is required").refine(isAllowedImageUrl, IMG_MSG);
const optionalImage = z.string().trim().refine((v) => v === "" || isAllowedImageUrl(v), IMG_MSG);
const optionalHttps = z
  .string()
  .trim()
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
  .refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email address");

export const imageItemSchema = z.object({ url: imageUrl, alt: text(160) });

// ───────────────────────── auth
export const loginSchema = z.object({
  email: z.string().trim().min(1, "Email is required").max(200),
  password: z.string().min(1, "Password is required").max(200),
  next: z.string().max(500).optional(),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const passwordChangeSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password").max(200),
    newPassword: z.string().min(10, "At least 10 characters").max(200),
    confirmPassword: z.string().max(200),
  })
  .refine((v) => v.newPassword === v.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match" })
  .refine((v) => v.newPassword !== v.currentPassword, { path: ["newPassword"], message: "Choose a different password" });
export type PasswordChangeInput = z.infer<typeof passwordChangeSchema>;

// ───────────────────────── catalogue
export const specRowSchema = z.object({ label: reqText(80, "Label"), value: reqText(200, "Value") });
/** Product image row. Existing rows carry their id (only alt text and order are editable); new rows need an allowed URL. */
export const productImageSchema = z
  .object({ id: z.string().optional(), url: z.string().trim().min(1, "Image is required"), alt: text(160), permission: z.string().optional() })
  .refine((v) => !!v.id || isAllowedImageUrl(v.url), { path: ["url"], message: IMG_MSG });

export const compatRowSchema = z.object({
  id: z.string().optional(),
  source: z.enum(["MANUAL", "IMPORTED"]).optional(),
  evidence: z.string().nullable().optional(),
  motorcycleId: z.string().min(1, "Choose a motorcycle"),
  yearFrom: nullableInt,
  yearTo: nullableInt,
  notes: text(300),
  verified: z.boolean(),
});

export const productSchema = z
  .object({
    name: reqText(160, "Name"),
    slug,
    sku: z.string().trim().min(1, "SKU is required").max(60).regex(/^[A-Za-z0-9._-]+$/, "Letters, numbers, . _ - only"),
    categoryId: z.string().min(1, "Choose a category"),
    brandId: z.string(), // "" = none
    price: intMin0("a price"),
    compareAtPrice: nullableInt,
    stock: intMin0("stock quantity"),
    lowStockThreshold: intMin0("a threshold"),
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
  id: z.string().optional(), // absent = new variant
  title: reqText(160, "Variant title"),
  sku: z.string().trim().max(60).regex(/^[A-Za-z0-9._-]*$/, "Letters, numbers, . _ - only"),
  options: z.record(z.string().trim().min(1).max(60), z.string().trim().min(1).max(120)),
  stock: intMin0("stock quantity"),
  /** Existing variants: the stock the editor was loaded with. It tells an edited stock field from one that is merely old. */
  openedStock: z.number().int().optional(),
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
  sortOrder: z.number({ error: "Enter a number" }).int(),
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
  sortOrder: z.number({ error: "Enter a number" }).int(),
  isActive: z.boolean(),
});
export type MotorcycleBrandInput = z.infer<typeof motorcycleBrandSchema>;

export const motorcycleSchema = z
  .object({
    brandId: z.string().min(1, "Choose a brand"),
    model: reqText(80, "Model"),
    modelSlug: slug,
    yearFrom: z.number({ error: "Enter a year" }).int().min(1950, "Not before 1950").max(CURRENT_YEAR + 1, `Not after ${CURRENT_YEAR + 1}`),
    yearTo: z.number({ error: "Enter a year" }).int().min(1950).max(CURRENT_YEAR + 1, `Not after ${CURRENT_YEAR + 1}`).nullable(),
    segment: text(60),
    engineCc: z.number({ error: "Enter a number" }).int().min(1).max(5000).nullable(),
    imageUrl: optionalImage,
    isActive: z.boolean(),
  })
  .refine((v) => v.yearTo == null || v.yearTo >= v.yearFrom, { path: ["yearTo"], message: "Must be the same or after the start year" });export type MotorcycleInput = z.infer<typeof motorcycleSchema>;

// ───────────────────────── inventory
export const stockAdjustSchema = z
  .object({
    productId: z.string().min(1),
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
export const ORDER_STATUSES = ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"] as const;
/** Payment is arranged outside the site; staff record the outcome. Demo orders have no payment. */
export const PAYMENT_STATUSES = ["UNPAID", "PAID", "REFUNDED"] as const;
export const paymentStatusSchema = z.object({ orderId: z.string().min(1), paymentStatus: z.enum(PAYMENT_STATUSES) });
export const orderStatusSchema = z.object({ orderId: z.string().min(1), status: z.enum(ORDER_STATUSES) });

export const customerSchema = z.object({
  name: reqText(120, "Name"),
  phone: z.string().trim().max(20).regex(/^[0-9+\-\s()]*$/, "Digits, spaces, + - ( ) only"),
  notes: text(2000),
});
export type CustomerInput = z.infer<typeof customerSchema>;

export const ENQUIRY_STATUSES = ["NEW", "IN_PROGRESS", "RESOLVED", "CLOSED"] as const;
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
  durationDays: nullableInt,
  isFeatured: z.boolean(),
  isPublished: z.boolean(),
  sortOrder: z.number({ error: "Enter a number" }).int(),
  images: z.array(imageItemSchema).max(20),
});
export type ModificationInput = z.infer<typeof modificationSchema>;

export const reviewSchema = z.object({
  productId: z.string(), // "" = general review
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
  whatsappNumber: z.string().trim().regex(/^(\d{10,15})?$/, "Digits only with country code, e.g. 919876543210"),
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
  shippingFlatFee: intMin0("a fee"),
  freeShippingThreshold: intMin0("a threshold"),
  demoMode: z.boolean(),
});
export type SettingsInput = z.infer<typeof settingsSchema>;

