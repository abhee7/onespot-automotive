import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import type { Role } from "@/generated/prisma/enums";
import { getSession } from "./session";

export type AdminUser = { id: string; email: string; name: string; role: Role };

/**
 * Loads the signed-in admin/staff user FRESH from the database (isActive + current role),
 * never trusting the role stored in the JWT. Returns null when not authorised for the admin area.
 */
export const getCurrentUser = cache(async (): Promise<AdminUser | null> => {
  const session = await getSession();
  if (!session) return null;
  const user = await db.user.findUnique({
    where: { id: session.sub },
    select: { id: true, email: true, name: true, role: true, isActive: true },
  });
  if (!user || !user.isActive) return null;
  if (user.role !== "ADMIN" && user.role !== "STAFF") return null; // CUSTOMER can never enter admin
  return { id: user.id, email: user.email, name: user.name, role: user.role };
});

/** Pages / layouts / actions: redirects to the login page when not signed in. */
export async function requireUser(): Promise<AdminUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/admin/login");
  return user;
}

/** Like requireUser but also enforces the (DB-fresh) role. Wrong role -> back to the dashboard. */
export async function requireRole(roles: Role[]): Promise<AdminUser> {
  const user = await requireUser();
  if (!roles.includes(user.role)) redirect("/admin?denied=1");
  return user;
}

/** For route handlers: returns the user or null (caller answers 401/403 JSON). */
export async function getUserForApi(roles: Role[]): Promise<{ user: AdminUser | null; status: 200 | 401 | 403 }> {
  const user = await getCurrentUser();
  if (!user) return { user: null, status: 401 };
  if (!roles.includes(user.role)) return { user: null, status: 403 };
  return { user, status: 200 };
}
