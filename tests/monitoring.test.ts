import fs from "node:fs";
import path from "node:path";
import * as Sentry from "@sentry/nextjs";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { captureClientFailure, captureFailure } from "@/lib/monitoring/capture";
import { parseDsn } from "@/lib/monitoring/dsn";
import { MONITORING, NOTHING_PERSONAL, sharedOptions, tracesSampleRate } from "@/lib/monitoring/options";
import { beforeSend, cleanBreadcrumb, cleanRecord, cleanSpan, cleanTraceName, scrubText } from "@/lib/monitoring/sanitize";
import { testErrorsAllowed } from "@/lib/monitoring/test-errors";

vi.mock("server-only", () => ({}));

const DSN = "https://0123456789abcdef0123456789abcdef@o1.ingest.de.sentry.io/42";
const read = (file: string) => fs.readFileSync(path.resolve(__dirname, "..", file), "utf8");

describe("the address errors are sent to", () => {
  it("accepts a Sentry address, also in quotes", () => {
    expect(parseDsn(DSN)?.origin).toBe("https://o1.ingest.de.sentry.io");
    expect(parseDsn(` "${DSN}" `)?.dsn).toBe(DSN);
  });
  it.each([undefined, "", "   ", "not a url", "http://key@o1.ingest.sentry.io/1", "https://key@evil.example/1", "https://key@sentry.io.evil.example/1", "https://o1.ingest.sentry.io/1", "https://key@o1.ingest.sentry.io/abc", "https://key:secret@o1.ingest.sentry.io/1"])(
    "turns monitoring off for %j",
    (value) => expect(parseDsn(value)).toBeNull(),
  );
});

describe("text", () => {
  it.each([
    ["mail asha.test+1@example.co.in now", "asha"],
    ["address asha%40example.com", "asha"],
    ["call +91 98765 43210", "98765"],
    ["call 098765-43210", "43210"],
    ["card 4111 1111 1111 1111", "4111"],
    ["card 4111111111111111", "4111"],
    ["postgresql://owner:hunter2@ep-x.eu-west-2.aws.neon.tech/db?sslmode=require", "hunter2"],
    ["postgresql://owner:hunter2@ep-x.eu-west-2.aws.neon.tech/db", "neon.tech"],
    ["cloudinary://123456:abcdefgh@cloud", "abcdefgh"],
    ["https://user:hunter2@example.com/a", "hunter2"],
    ["Can't reach ep-x-pooler.eu-west-2.aws.neon.tech:5432", "ep-x"],
    ["db.abcdefgh.supabase.co", "abcdefgh"],
    ["eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abcDEF123", "eyJ"],
    ["Bearer abcdefghijklmnop", "abcdefghijklmnop"],
    ["key rzp_live_AbCdEf123456", "AbCdEf"],
    ["shpat_0123456789abcdef", "0123456789abcdef"],
    ["sb_secret_0123456789abcdef", "0123456789abcdef"],
    ["sntrys_eyJpYXQiOjE3", "eyJpYXQ"],
    ["password=hunter2 next", "hunter2"],
    [`{"password": "hunter two", "a": 1}`, "hunter"],
    ["access_token: abc123xyz", "abc123xyz"],
    ["session_cookie='abc123xyz'", "abc123xyz"],
    ["GET /order-support?phone=98765&order=OS-1", "phone"],
    ["https://shop.example/admin/reset#one-time-code", "one-time-code"],
    ["/account/orders/OS-2026-0001", "OS-2026"],
    ["connect ECONNREFUSED 10.1.2.3:5432", "10.1.2.3"],
    ["from 2401:4900:1c5a:1234:5678:9abc:def0:1234", "2401"],
    ["hash 0123456789abcdef0123456789abcdef0123456789abcdef", "0123456789abcdef"],
  ])("removes the private part of %j", (text, secret) => {
    expect(scrubText(text)).not.toContain(secret);
  });

  it("keeps what explains an error", () => {
    for (const text of [
      "Cannot read properties of undefined (reading 'price')",
      "HTTP 503 from /products/fuelx-pro-plus-tvs-apache-rtr-180-2021",
      "Image download failed: HTTP 404",
      "Unexpected token '<', \"<!DOCTYPE \"... is not valid JSON",
      "GET /admin/products/cmb1x2y3z000008l4a1b2c3d4",
    ])
      expect(scrubText(text)).toBe(text);
  });

  it("stays fast on long text", () => {
    const start = performance.now();
    for (const text of ["a".repeat(50_000), "1 ".repeat(25_000), "a.".repeat(25_000), "a-".repeat(25_000), "/a?".repeat(16_000)]) scrubText(text);
    expect(performance.now() - start).toBeLessThan(2000);
  });
});

describe("steps before an error, and traces", () => {
  it("leaves log lines out", () => expect(cleanBreadcrumb({ category: "console", message: "Asha" })).toBeNull());

  it("does not name the person an element belongs to", () => {
    expect(cleanBreadcrumb({ category: "ui.click", message: `div#cart > button.icon[aria-label="Remove > Asha's order"]` })?.message).toBe("div#cart > button");
  });

  it("keeps the request, without its query", () => {
    expect(cleanBreadcrumb({ category: "fetch", data: { method: "GET", url: "/api/search?q=asha", status_code: 503, request_body: "x" } })?.data).toEqual({ method: "GET", url: "/api/search", status_code: 503 });
  });

  it("drops private keys at any depth", () => {
    expect(cleanRecord({ ok: 1, email: "a", nested: { authToken: "b", fine: "c", list: [{ phone: "d", id: "e" }] }, "http.request.header.cookie": "f", "server.address": "g", "http.request.method": "GET" })).toEqual({
      ok: 1,
      nested: { fine: "c", list: [{ id: "e" }] },
      "http.request.method": "GET",
    });
  });

  it("keeps the ids of a trace, also one made of digits only", () => {
    const ids = { trace_id: "1234567890".repeat(3) + "12", span_id: "4111111111111111", parent_span_id: "9a92b8505f3b3ef1" };
    expect(cleanRecord(ids)).toEqual(ids);
    expect(cleanRecord({ note: "4111111111111111", span_id: "+91 98765 43210" })).toEqual({ note: "[number]", span_id: "[number]" });
  });

  it("keeps a query without the values in it", () => {
    const sql = `SELECT "id" FROM "Customer" WHERE "name" = 'Asha O''Neil' AND "id" = $1`;
    const span = cleanSpan({ span_id: "1", trace_id: "2", start_timestamp: 0, status: "ok", op: "db", description: sql, data: { "db.query.text": sql, "db.system.name": "postgresql", "server.address": "ep-x.neon.tech" } });
    expect(span.description).toBe(`SELECT "id" FROM "Customer" WHERE "name" = ? AND "id" = $1`);
    expect(span.data).toEqual({ "db.query.text": span.description, "db.system.name": "postgresql" });
  });
});

describe("a filter that breaks", () => {
  it("sends nothing", () => {
    const event = { type: undefined, get exception(): never { throw new Error("broken"); } };
    expect(beforeSend(event as never, {})).toBeNull();
  });
});

describe("options", () => {
  it("samples a tenth of the live site and everything elsewhere", () => {
    expect([tracesSampleRate("production"), tracesSampleRate("preview"), tracesSampleRate("development")]).toEqual([0.1, 1, 1]);
  });

  it("collects nothing personal, no replay and no profiles", () => {
    expect(NOTHING_PERSONAL).toMatchObject({ userInfo: false, cookies: false, httpBodies: [], urlQueryParams: false, stackFrameVariables: false, databaseQueryData: false });
    expect(Object.keys(sharedOptions).filter((k) => /replay|profil/i.test(k))).toEqual([]);
    for (const file of ["src/instrumentation-client.ts", "sentry.server.config.ts"]) expect(read(file)).not.toMatch(/replayIntegration|profil\w*SampleRate|replays\w*Rate/i);
  });

  it("never reads the upload token outside the build configuration", () => {
    const uses = (fs.readdirSync(path.resolve(__dirname, "../src"), { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && read(path.join("src", f)).includes("SENTRY_AUTH_TOKEN"));
    expect(uses).toEqual([]);
    expect(read("next.config.ts")).toContain("SENTRY_AUTH_TOKEN");
    expect(read(".env.example")).toMatch(/^SENTRY_AUTH_TOKEN=""$/m);
    expect(read(".env.example")).toMatch(/^NEXT_PUBLIC_SENTRY_DSN=""$/m);
  });
});

describe("the page that throws on purpose", () => {
  it("is never on the live site", () => {
    expect(testErrorsAllowed({ VERCEL_ENV: "production", NODE_ENV: "production", SENTRY_TEST_PAGE: "true" })).toBe(false);
    expect(testErrorsAllowed({ VERCEL_ENV: "production", NODE_ENV: "development", SENTRY_TEST_PAGE: "true" })).toBe(false);
  });
  it("opens while developing, and elsewhere only when asked for", () => {
    expect(testErrorsAllowed({ NODE_ENV: "development" })).toBe(true);
    expect(testErrorsAllowed({ VERCEL_ENV: "preview", NODE_ENV: "production" })).toBe(false);
    expect(testErrorsAllowed({ VERCEL_ENV: "preview", NODE_ENV: "production", SENTRY_TEST_PAGE: "true" })).toBe(true);
  });
  it("is guarded in the page, the route and the action", () => {
    for (const file of ["src/app/monitoring-test/page.tsx", "src/app/monitoring-test/actions.ts", "src/app/api/monitoring-test/route.ts"]) expect(read(file)).toContain("if (!testErrorsAllowed())");
  });
});

describe("without a Sentry address", () => {
  it("is off, and reporting a failure does nothing", () => {
    expect(MONITORING).toBeNull();
    expect(Sentry.isInitialized()).toBe(false);
    expect(() => captureFailure("test", new Error("x"))).not.toThrow();
  });
});

// The real SDK with the real options; only the last step, the network, is replaced.
describe("what really leaves", () => {
  const sent: string[] = [];
  beforeAll(() => {
    const client = Sentry.init({
      ...sharedOptions,
      dataCollection: { ...NOTHING_PERSONAL, frameContextLines: 0 }, // the source lines would be this file, made-up names included
      dsn: DSN,
      transport: (options: Parameters<typeof Sentry.createTransport>[0]) =>
        Sentry.createTransport(options, async (request) => {
          sent.push(typeof request.body === "string" ? request.body : new TextDecoder().decode(request.body));
          return { statusCode: 200 };
        }),
    });
    cleanTraceName(client);
  });
  beforeEach(() => void (sent.length = 0));
  afterAll(() => Sentry.close(1000));

  const PRIVATE = ["asha", "98765", "4111", "hunter2", "neon.tech", "one-time-code", "127.9.9.9", "sid=abc"];

  it("is an error without anything private", async () => {
    Sentry.withScope((scope) => {
      scope.setUser({ id: "7", email: "asha@example.com", ip_address: "127.9.9.9" });
      scope.setExtra("form", { name: "asha" });
      scope.setContext("order", { name: "asha" });
      scope.addBreadcrumb({ category: "navigation", data: { from: "/checkout?name=asha", to: "/admin/reset#one-time-code" } });
      scope.setSDKProcessingMetadata({ normalizedRequest: { method: "POST", url: "https://shop.example/checkout?email=asha@example.com", headers: { cookie: "sid=abc", "x-forwarded-for": "127.9.9.9" }, cookies: { sid: "abc" }, data: "name=asha" } });
      captureFailure("placeOrderAction", new Error("Could not save asha@example.com, 98765 43210, 4111 1111 1111 1111, postgresql://o:hunter2@ep-x.neon.tech/db"), "ref-1");
    });
    await Sentry.flush(2000);
    const body = sent.join("\n");
    expect(body).toContain("Could not save [email]");
    expect(body).toContain('"where":"placeOrderAction"');
    expect(body).toContain('"reference":"ref-1"');
    for (const secret of PRIVATE) expect(body).not.toContain(secret);
  });

  it("is a database error without its message, also when it is the cause of another error", async () => {
    const db = Object.assign(new Error('Invalid `prisma.customer.create()` invocation: { name: "asha" } Unique constraint failed'), { name: "PrismaClientKnownRequestError", code: "P2002" });
    captureFailure("test", new Error("Saving failed", { cause: db }));
    await Sentry.flush(2000);
    const body = sent.join("\n");
    expect(body).toContain("Database request failed (P2002)");
    expect(body).toContain("Saving failed");
    expect(body).not.toContain("asha");
    expect(body).not.toContain("invocation");
  });

  it("is a trace without anything private", async () => {
    Sentry.startSpan({ name: "GET /order-support?phone=9876543210", op: "http.server", attributes: { "http.request.header.cookie": "sid=abc", "url.full": "https://shop.example/x?name=asha", "client.address": "127.9.9.9" } }, () =>
      Sentry.startSpan({ name: "SELECT * FROM \"Customer\" WHERE name = 'asha'", op: "db", attributes: { "db.system.name": "postgresql", "server.address": "ep-x.neon.tech" } }, () => undefined),
    );
    await Sentry.flush(2000);
    const body = sent.join("\n");
    expect(body).toContain('"type":"transaction"');
    expect(body).toContain("GET /order-support");
    for (const secret of PRIVATE) expect(body).not.toContain(secret);
  });

  it("has a readable report for a plain object thrown by a library", async () => {
    captureFailure("upload", { message: "Invalid Signature", http_code: 401 });
    await Sentry.flush(2000);
    expect(sent.join("\n")).toContain("Invalid Signature");
  });

  it("does not report an error of the server a second time", async () => {
    captureClientFailure("error-screen", Object.assign(new Error("hidden in production"), { digest: "123" }));
    await Sentry.flush(2000);
    expect(sent).toEqual([]);
  });
});
