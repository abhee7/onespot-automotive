import type { Breadcrumb, ErrorEvent, Event, EventHint, Exception, Stacktrace, getClient, withStaticSpan } from "@sentry/nextjs";

// The last stop before anything leaves for Sentry. The SDK is already told to collect as little as possible
// (options.ts); this removes what can still slip in through an error message, an address or a span.
// No imports from the app and no server code: the browser runs the same rules.

type Client = NonNullable<ReturnType<typeof getClient>>;
type SpanJSON = Parameters<Parameters<typeof withStaticSpan>[0]>[0];

const MAX_TEXT = 1000;

/** Order matters: whole connection strings go before the emails and hosts inside them. */
const RULES: [RegExp, string][] = [
  [/\b(?:postgres(?:ql)?|prisma(?:\+postgres)?|mysql|mongodb(?:\+srv)?|rediss?|cloudinary):\/\/[^\s"'`)]+/gi, "[connection string]"],
  [/\b([a-z][a-z0-9+.-]*:\/\/)[^\s/@"'`]+@/gi, "$1"], // user:password@ in any other address
  [/\beyJ[\w-]{8,}(?:\.[\w-]+){1,2}/g, "[token]"],
  [/\b(?:sk|pk|rk|rzp|whsec|shpat|shpss|shpca|shppa|shpua|sb_secret|sb_publishable|sbp|sntrys|sntryu|ghp|gho|github_pat|npg|re)_[\w=+/-]{8,}/gi, "[token]"],
  [/\b(?:bearer|basic)\s+[\w.~+/=-]{8,}/gi, "[token]"],
  // password=..., "token": "...", apiKey: ...
  [/(["']?)\b([\w.-]*(?:passw(?:or)?d|passcode|secret|token|api[-_ ]?key|authorization|cookie|otp|cvv|signature|pincode)[\w-]*)\1\s*[:=]\s*(?:"[^"]*"|'[^']*'|[^\s,;&}]+)/gi, "$2=[hidden]"],
  [/[^\s@<>"'`()=:,;/?&]+(?:@|%40)[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi, "[email]"],
  [/\b[\w.-]+\.(?:neon\.tech|supabase\.(?:co|com))(?::\d+)?/gi, "[service host]"],
  // the query and the fragment of an address hold searches, emails, order details and one-time codes
  [/(\/[^\s?#"'`<>]*)[?#][^\s"'`<>)]*/g, "$1"],
  [/(\/account\/orders\/)[^\s/"'`]+/g, "$1[number]"],
  [/(?<![\w.])\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?(?![\w.])/g, "[ip]"],
  [/(?<![\w:])(?:[0-9a-f]{1,4}:){3,7}[0-9a-f]{1,4}(?![\w:])/gi, "[ip]"],
  [/(?<![\w.])\+?\(?\d(?:[\s()-]{0,2}\d){9,}(?!\w)/g, "[number]"], // phone, card and account numbers
  [/(?<![\w-])(?=[\w-]*\d)(?=[\w-]*[a-z])[\w-]{40,}(?![\w-])/gi, "[token]"],
];

/** The patterns get slow on very long text. The last word goes too: it may be half a secret that no pattern knows. */
const readable = (text: string) => (text.length > 5000 ? `${text.slice(0, 5000).replace(/\S*$/, "")}…` : text);

/** Text without secrets, contact details, query strings or long numbers. */
export function scrubText(text: string): string {
  return RULES.reduce((t, [pattern, replacement]) => t.replace(pattern, replacement), readable(text));
}

const short = (text: string) => (text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : text);

/** Never sent, whatever the value: secrets, people, request contents, and the hosts behind the site. */
const PRIVATE_KEY =
  /pass(?:word|wd|code)|secret|token|api.?key|authorization|cookie|session|otp|cvv|card|signature|e-?mail|phone|mobile|customer|pincode|postal|user[._-]?agent|^user(?:$|\.)|(?:client|server|peer|local)[._]address|net\.(?:peer|host|sock)|network\.(?:peer|local)|host\.name|server_name|\.headers?(?:\.|$)|^headers?$|body|payload|form_?data|argument|params?(?:$|\.)|\.parameter|(?:url|http)\.(?:query|fragment)|query_string/i;
const SQL_KEY = /^db\.(?:query\.text|statement)$/;

/** A query without the values written into it. Prisma sends values separately, raw queries may not. */
const scrubSql = (sql: string) => short(scrubText(sql.replace(/'(?:[^']|'')*'/g, "?")));

function cleanValue(value: unknown, depth: number): unknown {
  if (typeof value === "string") return scrubText(value);
  if (value === null || typeof value === "number" || typeof value === "boolean") return value;
  if (depth > 3 || typeof value !== "object") return undefined;
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => cleanValue(v, depth + 1));
  return cleanRecord(value as Record<string, unknown>, depth + 1);
}

/** Sentry's own random ids. One made of digits only would pass for a card number, and Sentry refuses a changed id. */
const isTraceId = (key: string, value: unknown) => /^(?:trace|span|parent_span)_id$/.test(key) && typeof value === "string" && /^(?:[0-9a-f]{16}|[0-9a-f]{32})$/.test(value);

/** Keeps harmless keys only, with their text scrubbed. */
export function cleanRecord<T extends object>(record: T, depth = 0): T {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (isTraceId(key, value)) {
      out[key] = value;
      continue;
    }
    if (PRIVATE_KEY.test(key)) continue;
    const clean = typeof value === "string" && SQL_KEY.test(key) ? scrubSql(value) : cleanValue(value, depth);
    if (clean !== undefined) out[key] = clean;
  }
  return out as T;
}

const DATABASE_ERROR = /^(?:Prisma|DriverAdapter|DatabaseError|PostgresError|error$)/;
const DATABASE_TEXT = /Invalid `[^`]*` invocation|\bprisma\.\w+\.\w+\(/;

/** Codes of the thrown error and the errors behind it, by error name. */
function errorCodes(thrown: unknown): Map<string, string> {
  const codes = new Map<string, string>();
  for (let e = thrown, i = 0; e instanceof Error && i < 5; e = e.cause, i++) {
    const code = (e as { code?: unknown }).code;
    if (typeof code === "string" && /^[A-Z0-9_]{3,40}$/.test(code)) codes.set(e.name, code);
  }
  return codes;
}

const withoutQuery = (file: string) => (/^(?:https?|app):/.test(file) ? file.replace(/[?#].*$/, "") : file);

function cleanStack(stack: Stacktrace | undefined) {
  for (const frame of stack?.frames ?? []) {
    delete frame.vars;
    // code written into a page itself has the page's address as its file name
    if (frame.filename) frame.filename = withoutQuery(frame.filename);
    if (frame.abs_path) frame.abs_path = withoutQuery(frame.abs_path);
  }
}

function cleanException(exception: Exception, codes: Map<string, string>) {
  const { type = "", value = "" } = exception;
  // database messages quote the values of the query (names, phones, addresses) and the database's own address
  if (DATABASE_ERROR.test(type) || DATABASE_TEXT.test(value)) exception.value = `Database request failed (${codes.get(type) ?? "no code"})`;
  else exception.value = short(scrubText(value));
  if (exception.mechanism?.data) exception.mechanism.data = cleanRecord(exception.mechanism.data);
  cleanStack(exception.stacktrace);
}

/** `div > button#save[aria-label="Remove Asha's order"]` becomes `div > button#save`: attributes can name a person, classes only fill the page. */
const elementOnly = (selector: string) =>
  selector
    .replace(/"[^"]*"/g, "")
    .split(" > ")
    .map((part) => /^[\w-]+(?:#[\w-]+)?/.exec(part)?.[0] ?? "?")
    .join(" > ");

/** What the visitor did before the error, without what they typed. Null: leave the step out. */
export function cleanBreadcrumb(crumb: Breadcrumb): Breadcrumb | null {
  // log lines can hold anything, database messages included
  if (crumb.category === "console") return null;
  const clean: Breadcrumb = { ...crumb };
  if (clean.message) clean.message = short(scrubText(clean.category?.startsWith("ui.") ? elementOnly(clean.message) : clean.message));
  if (clean.data) clean.data = cleanRecord(clean.data);
  return clean;
}

export function cleanSpan(span: SpanJSON): SpanJSON {
  if (span.description) {
    const sql = span.op?.startsWith("db") || span.data["db.system"] || span.data["db.system.name"];
    const text = span.op?.startsWith("ui.") ? elementOnly(span.description) : span.description;
    span.description = sql ? scrubSql(text) : short(scrubText(text));
  }
  span.data = cleanRecord(span.data);
  return span;
}

/** Facts about the machine and the page. Everything else an integration attaches is dropped. */
const DEVICE_CONTEXTS = ["app", "browser", "cloud_resource", "device", "os", "runtime"];
const CONTEXTS = [...DEVICE_CONTEXTS, "nextjs", "react", "trace"];

function cleanEvent<T extends Event>(event: T, thrown?: unknown): T {
  event.user = { geo: {} }; // nobody; without a place of its own Sentry would look up the city of the connection
  delete event.extra;
  delete event.server_name;
  if (event.request) event.request = { method: event.request.method, url: event.request.url && scrubText(event.request.url) };
  if (event.message) event.message = DATABASE_TEXT.test(event.message) ? "Database request failed" : short(scrubText(event.message));
  if (event.logentry) event.logentry = { message: event.logentry.message && short(scrubText(event.logentry.message)) };
  if (event.transaction) event.transaction = scrubText(event.transaction);
  if (event.tags) event.tags = cleanRecord(event.tags);

  const codes = errorCodes(thrown);
  for (const exception of event.exception?.values ?? []) cleanException(exception, codes);
  for (const thread of event.threads?.values ?? []) cleanStack(thread.stacktrace);
  // must stay equal to the file names above: Sentry finds the source map by comparing them
  for (const image of event.debug_meta?.images ?? []) if ("code_file" in image && image.code_file) image.code_file = withoutQuery(image.code_file);

  if (event.breadcrumbs) event.breadcrumbs = event.breadcrumbs.map(cleanBreadcrumb).filter((b) => b !== null);
  if (event.contexts) {
    event.contexts = Object.fromEntries(
      Object.entries(event.contexts)
        .filter(([name, context]) => CONTEXTS.includes(name) && context)
        .map(([name, context]) => [name, DEVICE_CONTEXTS.includes(name) ? context : cleanRecord(context!)]),
    );
  }
  if (event.spans) event.spans = event.spans.map(cleanSpan);
  return event;
}

/** The name of a trace also travels in the header of every report, which the callbacks below never see. */
export function cleanTraceName(client: Client | undefined): void {
  client?.on("createDsc", (header) => {
    if (header.transaction) header.transaction = scrubText(header.transaction);
  });
}

/** If cleaning fails, nothing is sent. */
export function beforeSend(event: ErrorEvent, hint: EventHint): ErrorEvent | null {
  try {
    hint.attachments = [];
    return cleanEvent(event, hint.originalException);
  } catch {
    return null;
  }
}

/** The same for a performance trace. */
export function beforeSendTransaction<T extends Event>(event: T): T | null {
  try {
    return cleanEvent(event);
  } catch {
    return null;
  }
}
