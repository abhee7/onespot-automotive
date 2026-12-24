/**
 * Pauses everything that writes to the database, for example while it moves to another server. Pages stay readable.
 *   MAINTENANCE_MODE=on     no orders, no forms, no customer accounts, no admin
 *   MAINTENANCE_MODE=shop   the same, but the admin works: to check a new database before customers use it
 * Anything else, or nothing: normal. The proxy enforces it; the bar above the shop explains it.
 */
export type Maintenance = "on" | "shop" | null;

export function maintenanceMode(value = process.env.MAINTENANCE_MODE): Maintenance {
  const v = value?.trim().toLowerCase();
  return v === "on" || v === "shop" ? v : null;
}

export const MAINTENANCE_BAR = "Short maintenance: orders and forms are paused and will be back soon. Your cart is kept. You can still reach us on WhatsApp.";
/** Plain characters only: sent as text/plain, which the browser may read in any encoding. */
export const MAINTENANCE_REFUSAL = "Short maintenance: this is paused and will be back soon. Please try again in a few minutes.";

/** What may still run: reading shop pages, and in "shop" mode the admin. */
export function pausedForMaintenance(mode: Maintenance, method: string, path: string): boolean {
  if (!mode) return false;
  const reading = method === "GET" || method === "HEAD";
  const admin = path === "/admin" || path.startsWith("/admin/") || path.startsWith("/api/admin");
  if (admin) return mode === "on"; // opening an admin page already writes: it keeps the session alive
  return !reading || path === "/account" || path.startsWith("/account/");
}
