// Used by the proxy too, so without "server-only". Next refuses `after` in browser code anyway.
import * as Sentry from "@sentry/nextjs";
import { after } from "next/server";
import { captureFailure } from "./capture";

/** Like `captureFailure`, and keeps a serverless function awake until the report has left. The visitor does not wait. */
export function captureServerFailure(where: string, e: unknown, reference?: string): void {
  if (!Sentry.isInitialized()) return;
  captureFailure(where, e, reference);
  try {
    after(() => Sentry.flush(2000));
  } catch {
    // outside a request (scripts, tests): nothing to keep awake
  }
}
