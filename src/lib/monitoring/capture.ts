import * as Sentry from "@sentry/nextjs";

/** Libraries such as Cloudinary's throw plain objects. */
function asError(e: unknown): Error {
  if (e instanceof Error) return e;
  const message = typeof e === "object" && e !== null && "message" in e ? String(e.message) : "Something that is not an error was thrown";
  const error = new Error(message);
  error.name = "NonErrorThrown";
  return error;
}

/**
 * Sends a failure that the code handled itself, so nobody else would report it.
 * `where` is the name of the operation, `reference` the code the visitor or admin was shown.
 */
export function captureFailure(where: string, e: unknown, reference?: string): void {
  Sentry.captureException(asError(e), { tags: { where, ...(reference ? { reference } : {}) } });
}

/** For error screens and forms in the browser. An error with a digest comes from the server, which has reported it already. */
export function captureClientFailure(where: string, e: unknown): void {
  if (typeof e === "object" && e !== null && "digest" in e && e.digest) return;
  captureFailure(where, e);
}
