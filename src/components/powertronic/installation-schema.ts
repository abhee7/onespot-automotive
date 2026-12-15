import { z } from "zod";

// Shared by the installation enquiry form (client) and src/actions/powertronic.ts (server).
// Same phone/email rules as src/validations/storefront.ts.

export const installationEnquirySchema = z.object({
  name: z.string().trim().min(2, "Enter your name").max(80),
  phone: z
    .string()
    .trim()
    .regex(/^(\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}$/, "Enter a valid 10-digit Indian mobile number"),
  email: z.string().trim().toLowerCase().max(120).pipe(z.email("Enter a valid email address")).optional().or(z.literal("")),
  bike: z.string().trim().min(2, "Tell us your motorcycle and year").max(160),
  message: z.string().trim().max(2000).optional().or(z.literal("")),
  /** honeypot — must stay empty */
  website: z.string().max(200).optional().or(z.literal("")),
});

export type InstallationEnquiryIn = z.input<typeof installationEnquirySchema>;
export type InstallationEnquiryOut = z.output<typeof installationEnquirySchema>;
