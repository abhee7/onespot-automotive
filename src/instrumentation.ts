import * as Sentry from "@sentry/nextjs";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") await import("../sentry.server.config");
}

/** Errors nobody caught in pages, layouts, route handlers, server actions and the proxy. */
export const onRequestError = Sentry.captureRequestError;
