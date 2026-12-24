import { z } from "zod";
import { passwordProblem } from "@/lib/auth/password-policy";
import { emailField } from "./storefront";

const honeypot = z.string().max(200).optional().or(z.literal(""));

export const signInSchema = z.object({
  email: emailField,
  password: z.string().min(1, "Enter your password").max(200),
});

export const createAccountSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name").max(80),
  email: emailField,
  website: honeypot,
});

export const forgotSchema = z.object({ email: emailField, website: honeypot });

export const setPasswordSchema = z
  .object({
    /** which email the link came from: a new account or sign-in link, or a password reset */
    type: z.enum(["email", "recovery"]),
    token: z.string().regex(/^[A-Za-z0-9_-]{20,200}$/),
    password: z.string().max(200),
    confirm: z.string().max(200),
  })
  .superRefine((v, ctx) => {
    const problem = passwordProblem(v.password);
    if (problem) ctx.addIssue({ code: "custom", path: ["password"], message: problem });
    else if (v.password !== v.confirm) ctx.addIssue({ code: "custom", path: ["confirm"], message: "The passwords do not match" });
  });

/** The part after the # in an emailed link: "email.<token>" or "recovery.<token>". */
export function readLinkHash(hash: string): { type: "email" | "recovery"; token: string } | null {
  const m = /^#?(email|recovery)\.([A-Za-z0-9_-]{20,200})$/.exec(hash);
  return m ? { type: m[1] as "email" | "recovery", token: m[2] } : null;
}

/** Where to go after signing in. A fixed list, so a link can never send a customer to another site. */
export function accountNext(next: unknown): "/checkout" | "/account" {
  return next === "/checkout" ? "/checkout" : "/account";
}
