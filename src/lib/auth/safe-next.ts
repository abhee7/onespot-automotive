/** Where to go after signing in: only a normalised address inside this admin, never another site. */
export function safeNext(next: unknown): string {
  if (typeof next !== "string" || !next.startsWith("/admin") || next.includes("\\")) return "/admin";
  try {
    const url = new URL(next, "http://local.invalid");
    const inside = url.pathname === "/admin" || url.pathname.startsWith("/admin/");
    if (url.origin !== "http://local.invalid" || !inside || url.pathname.includes("//") || /^\/admin\/(login|verify|mfa-setup|reset)/.test(url.pathname)) return "/admin";
    return url.pathname + url.search;
  } catch {
    return "/admin";
  }
}
