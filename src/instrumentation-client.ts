import * as Sentry from "@sentry/nextjs";
import { MONITORING, sharedOptions } from "@/lib/monitoring/options";
import { cleanTraceName } from "@/lib/monitoring/sanitize";

/** BrowserSession reports every visit, ContextLines reads the page's HTML: neither is needed to find an error. */
const UNWANTED = ["BrowserSession", "ContextLines"];

if (MONITORING) {
  const client = Sentry.init({
    ...sharedOptions,
    dsn: MONITORING.dsn,
    integrations: (defaults) => defaults.filter((i) => !UNWANTED.includes(i.name)),
    // errors inside the visitor's browser extensions are not ours
    denyUrls: [/^(?:chrome|moz|safari-web|safari)-extension:/],
  });
  cleanTraceName(client);
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
