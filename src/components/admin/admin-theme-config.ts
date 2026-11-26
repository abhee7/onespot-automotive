// Shared (server + client) admin theme constants. Kept out of the "use client" module so the
// server layout receives the real string values rather than client references.
export type AdminMode = "light" | "dark";
export const ADMIN_THEME_COOKIE = "admin-theme";
