import { withStaticSpan, type ExhaustiveDataCollection } from "@sentry/nextjs";
import { parseDsn } from "./dsn";
import { beforeSend, beforeSendTransaction, cleanBreadcrumb, cleanSpan } from "./sanitize";

/** "production", "preview" or "development". Set by next.config.ts from VERCEL_ENV; a build on a computer is never "production". */
export const MONITORING_ENVIRONMENT = process.env.NEXT_PUBLIC_MONITORING_ENV || "development";

/** Null when NEXT_PUBLIC_SENTRY_DSN is missing or unusable: Sentry is then never started and every capture call does nothing. */
export const MONITORING = parseDsn(process.env.NEXT_PUBLIC_SENTRY_DSN);

export const tracesSampleRate = (environment: string) => (environment === "production" ? 0.1 : 1);

/** The SDK collects all of this unless told otherwise. `satisfies` makes an SDK update that adds a category fail the type check. */
export const NOTHING_PERSONAL = {
  userInfo: false, // includes the visitor's IP address
  cookies: false,
  httpHeaders: { request: false, response: false },
  httpBodies: [],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  stackFrameVariables: false,
  frameContextLines: 5, // our own source code, so a stack trace can be read
} satisfies ExhaustiveDataCollection;

/** The same for the browser and the server. Session Replay, profiling, logs and metrics are deliberately not switched on. */
export const sharedOptions = {
  environment: MONITORING_ENVIRONMENT,
  tracesSampleRate: tracesSampleRate(MONITORING_ENVIRONMENT),
  // `beforeSendTransaction` sees a whole trace before it leaves; the SDK calls it only in this mode
  traceLifecycle: "static" as const,
  dataCollection: NOTHING_PERSONAL,
  includeServerName: false,
  maxBreadcrumbs: 30,
  beforeSend,
  beforeSendTransaction,
  beforeSendSpan: withStaticSpan(cleanSpan), // web vitals travel on their own, outside a transaction
  beforeBreadcrumb: cleanBreadcrumb,
  // logs and metrics would not pass the filters above
  beforeSendLog: () => null,
  beforeSendMetric: () => null,
};
