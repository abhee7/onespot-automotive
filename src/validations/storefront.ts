import { z } from "zod";

const indianPhone = z
  .string()
  .trim()
  .regex(/^(\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}$/, "Enter a valid 10-digit Indian mobile number");

// trim + lowercase BEFORE format validation so pasted/autofilled addresses with stray spaces are accepted
export const emailField = z.string().trim().toLowerCase().max(120).pipe(z.email("Enter a valid email address"));

export const checkoutSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name").max(80),
  email: emailField,
  phone: indianPhone,
  line1: z.string().trim().min(4, "Enter your street address").max(160),
  line2: z.string().trim().max(160).optional().or(z.literal("")),
  city: z.string().trim().min(2, "Enter your city").max(60),
  state: z
    .string()
    .trim()
    .refine((s) => (INDIAN_STATES as readonly string[]).includes(s), "Select your state"),
  postalCode: z.string().trim().regex(/^[1-9]\d{5}$/, "Enter a valid 6-digit PIN code"),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
  /** The No Returns or Exchanges acknowledgement. Required for every order. */
  policyAccepted: z.literal(true, { message: "Please confirm you have read the No Returns or Exchanges policy" }),
  /** Required (checked on the server) only when the cart holds fitment-specific or electrical parts. */
  fitmentConfirmed: z.boolean().default(false),
});
export type CheckoutInput = z.infer<typeof checkoutSchema>;

export const cartItemsSchema = z
  .array(
    z.object({
      productId: z.string().min(1).max(50),
      variantId: z.string().min(1).max(50).nullish(),
      quantity: z.number().int().min(1).max(10),
    }),
  )
  .min(1, "Your cart is empty")
  .max(50);

export const enquirySchema = z.object({
  type: z.enum(["PRODUCT", "CONTACT", "MODIFICATION", "WHATSAPP"]).default("CONTACT"),
  name: z.string().trim().min(2, "Enter your name").max(80),
  email: emailField.optional().or(z.literal("")),
  phone: indianPhone.optional().or(z.literal("")),
  subject: z.string().trim().max(120).optional().or(z.literal("")),
  message: z.string().trim().min(10, "Tell us a little more (at least 10 characters)").max(2000),
  bikeModel: z.string().trim().max(80).optional().or(z.literal("")),
  productId: z.string().max(50).optional().or(z.literal("")),
  /** honeypot: hidden from people, so only bots fill it */
  website: z.string().max(200).optional().or(z.literal("")),
});
export type EnquiryInput = z.input<typeof enquirySchema>;

export const INDIAN_STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana",
  "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur",
  "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana",
  "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal", "Andaman and Nicobar Islands", "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry",
] as const;
