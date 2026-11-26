"use server";

import bcrypt from "bcryptjs";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { createSession, deleteSession } from "@/lib/auth/session";
import { requireRole } from "@/lib/auth/guards";
import { clearFailures, isRateLimited, recordFailure } from "@/lib/auth/rate-limit";
import { loginSchema, passwordChangeSchema, type LoginInput, type PasswordChangeInput } from "@/validations/admin";
import { fail, zodFail, type AdminResult } from "./result";

// Compared when the user doesn't exist, to keep response timing similar.
let dummyHash: string | null = null;
function getDummyHash() {
  return (dummyHash ??= bcrypt.hashSync("onespot-dummy-password", 10));
}
const GENERIC_ERROR = "Invalid email or password.";

export async function loginAction(input: LoginInput): Promise<AdminResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return fail(GENERIC_ERROR);
  const email = parsed.data.email.toLowerCase();

  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  const key = `${email}|${ip}`;

  const limit = isRateLimited(key);
  if (limit.limited) {
    return fail(`Too many attempts. Try again in about ${limit.retryAfterMin} minute(s).`);
  }

  const user = await db.user.findUnique({ where: { email } });
  const valid = await bcrypt.compare(parsed.data.password, user?.passwordHash ?? getDummyHash());
  const allowed = !!user && valid && user.isActive && (user.role === "ADMIN" || user.role === "STAFF");
  if (!allowed || !user) {
    recordFailure(key);
    return fail(GENERIC_ERROR);
  }

  clearFailures(key);
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await createSession({ sub: user.id, role: user.role, name: user.name, email: user.email });

  const next = parsed.data.next;
  const safeNext = next && next.startsWith("/admin") && !next.startsWith("//") && !next.includes("\\") ? next : "/admin";
  redirect(safeNext);
}

export async function logoutAction(): Promise<void> {
  await deleteSession();
  redirect("/admin/login");
}

export async function changePasswordAction(input: PasswordChangeInput): Promise<AdminResult> {
  const me = await requireRole(["ADMIN", "STAFF"]);
  const parsed = passwordChangeSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);

  const user = await db.user.findUnique({ where: { id: me.id } });
  if (!user) return fail("Account not found.");
  const ok = await bcrypt.compare(parsed.data.currentPassword, user.passwordHash);
  if (!ok) return fail("Current password is incorrect.", { currentPassword: ["Current password is incorrect"] });

  const passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
  await db.user.update({ where: { id: me.id }, data: { passwordHash } });
  return { ok: true };
}
