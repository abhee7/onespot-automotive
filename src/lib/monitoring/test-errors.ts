/**
 * The page that throws on purpose (/monitoring-test). Never on the live site, whatever the settings say;
 * on a Vercel preview or a local production build only with SENTRY_TEST_PAGE="true".
 */
export function testErrorsAllowed(env: Partial<Record<string, string>> = process.env): boolean {
  if (env.VERCEL_ENV === "production") return false;
  return env.NODE_ENV === "development" || env.SENTRY_TEST_PAGE === "true";
}
