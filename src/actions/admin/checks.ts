import "server-only";
import { audit, reportError } from "@/lib/audit";
import { can } from "@/lib/auth/permissions";
import { recentlyAuthenticated, type AdminUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { FUELX } from "@/lib/ecu/families";
import { hitLimit, limitKey } from "@/lib/rate-limit";
import { fail, needsReauth } from "./result";

// Checks shared by the admin actions and export routes. Not a "use server" file: nothing here can be called from a browser.

const TEN_MIN = 10 * 60_000;
const LIMITS = { import: 10, bulk: 30, export: 20 } as const;
const UNUSUAL_EXPORTS = 10;

/** Counts one heavy operation of this person. Returns the refusal when there were too many. */
export async function limited(user: { id: string }, kind: keyof typeof LIMITS) {
  const r = await hitLimit(limitKey(`admin-${kind}`, user.id), LIMITS[kind], TEN_MIN);
  return r.limited ? fail("Too many of these in a short time. Wait a few minutes, then try again.") : null;
}

/** Refusal for a high-risk action: the person has to confirm who they are first. Null when they just did. */
export async function unconfirmed() {
  return (await recentlyAuthenticated()) ? null : needsReauth();
}

/** For the export routes. Every export is logged; the 11th within an hour also raises one warning. */
export async function exportLimited(user: AdminUser): Promise<boolean> {
  if (await limited(user, "export")) return true;
  const hour = await hitLimit(limitKey("admin-export-hour", user.id), UNUSUAL_EXPORTS, 60 * 60_000);
  if (hour.count === UNUSUAL_EXPORTS + 1) {
    await audit({ action: "EXPORT_UNUSUAL", actor: user, severity: "WARNING", summary: `More than ${UNUSUAL_EXPORTS} exports within an hour` });
  }
  return false;
}

/**
 * An importer's own validation message (a plain Error) is shown; anything else, such as a database error that may carry
 * row values, is logged and replaced by a reference.
 */
export async function problemMessage(where: string, e: unknown): Promise<string> {
  if (e instanceof Error && e.constructor === Error && !("code" in e) && e.message.length <= 300) return e.message;
  return reportError(where, e);
}

/** A row is still referred to by another table (Prisma P2003, ON DELETE RESTRICT). */
export function isForeignKeyError(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: string }).code === "P2003";
}

/**
 * PowerTRONIC and FuelX listings have their own screens with stricter rules. Whatever those screens keep for an approver is
 * refused here too, on the ordinary product and catalogue screens. Returns the refusal, or null when the person may go on.
 */
export async function listingRefusal(user: { role: string }, product: { in: string[] } | string, what: string, scope: "ecu" | "fuelx" = "ecu") {
  if (can(user.role, "catalogue.approve")) return null;
  const hit = await db.performanceFitment.findFirst({ where: { listingProductId: product, ...(scope === "fuelx" ? { productLine: { in: [...FUELX.lines] } } : {}) }, select: { id: true } });
  return hit ? fail(`Only an admin can ${what} a ${scope === "fuelx" ? "FuelX" : "PowerTRONIC or FuelX"} listing. Nothing was changed.`) : null;
}
