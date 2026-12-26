import * as Sentry from "@sentry/nextjs";
import { MONITORING, sharedOptions } from "./src/lib/monitoring/options";
import { cleanTraceName } from "./src/lib/monitoring/sanitize";

// Loaded once per server by src/instrumentation.ts. There is no sentry.edge.config.ts: nothing here runs on the Edge
// runtime (src/proxy.ts runs on Node.js in this version of Next.js). Setup guide: docs/SENTRY-SETUP.md
if (MONITORING) {
  const client = Sentry.init({
    ...sharedOptions,
    dsn: MONITORING.dsn,
    // never add tracing headers to requests to Cloudinary, Supabase, Resend or Redis
    tracePropagationTargets: [],
  });
  cleanTraceName(client);
}
