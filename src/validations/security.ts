import { z } from "zod";
import { ADMIN_ROLES } from "@/lib/auth/permissions";
import { passwordProblem } from "@/lib/auth/password-policy";

export const loginSchema = z.object({
  email: z.string().trim().min(1, "Email is required").max(200),
  password: z.string().min(1, "Password is required").max(200),
  next: z.string().max(500).optional(),
});
export type LoginInput = z.infer<typeof loginSchema>;

const newPassword = z
  .string()
  .max(200)
  .superRefine((v, ctx) => {
    const problem = passwordProblem(v);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

export const passwordChangeSchema = z
  .object({ currentPassword: z.string().min(1, "Enter your current password").max(200), newPassword, confirmPassword: z.string().max(200) })
  .refine((v) => v.newPassword === v.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match" })
  .refine((v) => v.newPassword !== v.currentPassword, { path: ["newPassword"], message: "Choose a different password" });
export type PasswordChangeInput = z.infer<typeof passwordChangeSchema>;

export const resetRequestSchema = z.object({ email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email").max(200)) });
export const resetPasswordSchema = z
  .object({ token: z.string().min(20).max(100), newPassword, confirmPassword: z.string().max(200) })
  .refine((v) => v.newPassword === v.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match" });
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

/** An authenticator code or a recovery code. */
export const mfaCodeSchema = z.string().trim().min(6, "Enter the 6-digit code").max(20);
/** Either of them, or a password for people without a second factor. */
export const confirmIdentitySchema = z.string().min(1, "Enter your code or password").max(200);

const adminRole = z.enum(ADMIN_ROLES, "Choose a role");
export const newAdminUserSchema = z.object({
  name: z.string().trim().min(2, "Enter a name").max(80),
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email").max(200)),
  role: adminRole,
});
export type NewAdminUserInput = z.input<typeof newAdminUserSchema>;
export const changeRoleSchema = z.object({ userId: z.string().min(1).max(64), role: adminRole });
export const userActiveSchema = z.object({ userId: z.string().min(1).max(64), active: z.boolean() });

export const auditFilterSchema = z.object({
  q: z.string().trim().max(80).catch(""),
  action: z.string().trim().max(60).catch(""),
  severity: z.enum(["", "INFO", "WARNING", "ALERT"]).catch(""),
  result: z.enum(["", "SUCCESS", "FAILURE", "DENIED"]).catch(""),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});
export type AuditFilter = z.infer<typeof auditFilterSchema>;
