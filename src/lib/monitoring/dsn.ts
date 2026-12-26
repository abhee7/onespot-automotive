/**
 * The address errors are sent to, or null when monitoring is not set up (or the value is not a Sentry address).
 * Only sentry.io is accepted, because the origin is added to the content security policy of every page.
 */
export function parseDsn(raw: string | undefined): { dsn: string; origin: string } | null {
  const dsn = (raw ?? "").trim().replace(/^["']|["']$/g, "");
  try {
    const url = new URL(dsn);
    const valid = url.protocol === "https:" && url.hostname.endsWith(".sentry.io") && !!url.username && !url.password && /^\/\d+$/.test(url.pathname);
    return valid ? { dsn, origin: url.origin } : null;
  } catch {
    return null;
  }
}
