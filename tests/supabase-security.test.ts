// Moving the database to Supabase: how we connect, that no table is left open to its public API, and the pause switch.
import { readFileSync, readdirSync } from "node:fs";
import { rootCertificates } from "node:tls";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { databaseCa, databaseOptions, poolMax, prismaCliUrl } from "@/lib/db-connection";
import { MAINTENANCE_REFUSAL, maintenanceMode, pausedForMaintenance } from "@/lib/maintenance";
import { proxy } from "@/proxy";
import { NOT_COPIED, writableTarget } from "../scripts/supabase/lib";
import { modelNames, tryTable } from "../scripts/supabase/check-data-api";

const CA = rootCertificates[0]; // any real authority will do
const REMOTE = "postgresql://postgres.ref:p%40ss@aws-0-eu-west-2.pooler.supabase.com:6543/postgres?sslmode=verify-full&pgbouncer=true";
const LOCAL = "postgresql://u:p@localhost:5432/onespot?schema=public";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("database connection", () => {
  it("adds the provider's authority to the usual ones and always checks the certificate", () => {
    vi.stubEnv("DATABASE_CA_CERT", CA);
    const o = databaseOptions(REMOTE);
    expect(o.ssl).toEqual({ ca: [...rootCertificates, CA], rejectUnauthorized: true });
    expect(new URL(o.connectionString).searchParams.has("sslmode")).toBe(false); // it would win over the option above
    expect(new URL(o.connectionString).password).toBe("p%40ss");
  });

  it("changes nothing without that setting, and nothing for this computer", () => {
    vi.stubEnv("DATABASE_CA_CERT", "");
    expect(databaseOptions(REMOTE)).toEqual({ connectionString: REMOTE, max: 5, connectionTimeoutMillis: 10_000 });
    expect(prismaCliUrl(REMOTE)).toBe(REMOTE);
    vi.stubEnv("DATABASE_CA_CERT", CA);
    expect(databaseOptions(LOCAL)).toEqual({ connectionString: LOCAL, max: 5, connectionTimeoutMillis: 10_000 });
    expect(prismaCliUrl(LOCAL)).toBe(LOCAL);
  });

  it("still refuses a remote database without encryption or checks", () => {
    vi.stubEnv("DATABASE_CA_CERT", CA);
    for (const mode of ["disable", "no-verify"]) expect(() => databaseOptions(REMOTE.replace("verify-full", mode))).toThrow("verify-full");
  });

  it("reads the authority as text or base64, and refuses anything else without repeating it", () => {
    expect(databaseCa(CA)).toBe(CA.trim());
    expect(databaseCa(CA.replace(/\n/g, "\\n"))).toBe(CA.trim());
    expect(databaseCa(Buffer.from(CA).toString("base64"))).toBe(CA);
    expect(databaseCa(" ")).toBeNull();
    let message = "";
    try {
      databaseCa("sb_secret_pasted_by_mistake");
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toContain("DATABASE_CA_CERT");
    expect(message).not.toContain("pasted");
  });

  it("makes Prisma's command line check the certificate too", () => {
    vi.stubEnv("DATABASE_CA_CERT", CA);
    const q = new URL(prismaCliUrl(REMOTE)!).searchParams;
    expect([q.get("sslmode"), q.get("sslaccept"), q.get("pgbouncer")]).toEqual(["require", "strict", "true"]);
    expect(readFileSync(q.get("sslcert")!, "utf8")).toBe(CA.trim());
  });

  it("limits the connections of one server", () => {
    expect(poolMax("")).toBe(5);
    expect(poolMax("8")).toBe(8);
    for (const bad of ["0", "21", "2.5", "many"]) expect(() => poolMax(bad), bad).toThrow("DATABASE_POOL_MAX");
  });

  it("is used by everything that connects", () => {
    const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.name === "generated" || d.name === "migrations" ? [] : d.isDirectory() ? files(`${dir}/${d.name}`) : [`${dir}/${d.name}`]));
    for (const f of [...files("src"), ...files("scripts"), ...files("prisma")].filter((f) => f.endsWith(".ts") && !f.endsWith("/db-connection.ts"))) {
      for (const call of readFileSync(f, "utf8").match(/new (PrismaPg|Client|Pool)\([^)]*/g) ?? []) expect(call, f).toContain("databaseOptions(");
    }
  });
});

describe("tables are closed to the public API", () => {
  const all = readdirSync("prisma/migrations", { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
  const sql = (m: string) => readFileSync(`prisma/migrations/${m}/migration.sql`, "utf8");
  const CLOSED = "20261224100000_row_level_security";

  it("switches row level security on for every table there was", () => {
    expect(sql(CLOSED)).toContain("ENABLE ROW LEVEL SECURITY");
    expect(sql(CLOSED)).toContain("FROM pg_tables WHERE schemaname = 'public'");
    for (const role of ["anon", "authenticated", "service_role"]) expect(sql(CLOSED)).toContain(`'${role}'`);
  });

  it("and for every table a later migration adds; none switches it off or opens a table", () => {
    for (const m of all.filter((x) => x > CLOSED)) {
      const text = sql(m);
      for (const [, table] of text.matchAll(/CREATE TABLE (?:IF NOT EXISTS )?(?:"public"\.)?"(\w+)"/g)) {
        expect(text, `${m}: ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY;`).toMatch(new RegExp(`ALTER TABLE (?:"?public"?\\.)?"${table}" ENABLE ROW LEVEL SECURITY`));
      }
      expect(text, m).not.toMatch(/DISABLE ROW LEVEL SECURITY|CREATE POLICY|GRANT .* TO "?(anon|authenticated|service_role)/i);
    }
  });

  it("can tell an open table from a closed one", async () => {
    const answers: Record<string, Response> = { Order: Response.json([{ id: "1" }]), Brand: Response.json([]), User: Response.json({ code: "42501" }, { status: 401 }) };
    const asked: RequestInit[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => (asked.push(init), answers[/v1\/(\w+)/.exec(url)![1]]));
    expect(await tryTable("https://x.supabase.co", "sb_publishable_x", "Order")).toBe("open");
    expect(await tryTable("https://x.supabase.co", "sb_publishable_x", "Brand")).toBe("empty");
    expect(await tryTable("https://x.supabase.co", "sb_publishable_x", "User")).toBe("refused");
    expect(asked.every((i) => !i.method)).toBe(true); // reads only
    expect(modelNames()).toEqual(expect.arrayContaining(["User", "Order", "AuditLog", ...Object.keys(NOT_COPIED)]));
  });
});

describe("where the copy may write", () => {
  const target = (url: string, source = "") => {
    vi.stubEnv("TARGET_DATABASE_URL", url);
    vi.stubEnv("SOURCE_DATABASE_URL", source);
    return writableTarget;
  };
  const NEON = "postgresql://u:hunter2@ep-x.eu-west-2.aws.neon.tech/neondb?sslmode=require";

  it("never the live Neon database, the source, the transaction pooler, or a remote one by accident", () => {
    expect(target(NEON)).toThrow("Neon");
    expect(target(NEON.replace("ep-x", "EP-X"))).toThrow("Neon");
    expect(target(`postgresql://u:p@localhost/x?host=ep-x.neon.tech`)).toThrow("Neon"); // the driver follows host=
    expect(target(LOCAL, LOCAL.replace("u:p@", "other:x@").replace("?schema=public", ""))).toThrow("same database");
    expect(target(REMOTE)).toThrow("6543");
    expect(target(REMOTE.replace("6543", "5432"))).toThrow("--allow-remote");
    expect(target("")).toThrow("not set");
  });

  it("this computer without questions, and Neon only for the way back, when empty", () => {
    expect(target(LOCAL)()).toMatchObject({ host: "localhost", mustBeEmpty: false });
    const argv = process.argv;
    process.argv = [...argv, "--allow-remote", "--rollback-to-neon"];
    try {
      expect(target(NEON)()).toMatchObject({ mustBeEmpty: true });
    } finally {
      process.argv = argv;
    }
  });
});

describe("maintenance switch", () => {
  const ask = (path: string, method = "GET", headers: Record<string, string> = {}) =>
    proxy(new NextRequest(`https://shop.example.com${path}`, { method, headers: { host: "shop.example.com", origin: "https://shop.example.com", ...headers } }));

  it("is off unless it says on or shop", () => {
    for (const v of [undefined, "", "off", "false", "0"]) expect(maintenanceMode(v)).toBeNull();
    expect([maintenanceMode(" ON "), maintenanceMode("shop")]).toEqual(["on", "shop"]);
    for (const [m, p] of [["POST", "/checkout"], ["GET", "/admin"], ["GET", "/account"]]) expect(pausedForMaintenance(null, m, p)).toBe(false);
  });

  it("keeps the shop readable and stops everything that writes", async () => {
    vi.stubEnv("MAINTENANCE_MODE", "on");
    for (const p of ["/", "/shop", "/products/x", "/checkout", "/api/search"]) expect((await ask(p)).status, p).toBe(200);
    for (const [method, p] of [["POST", "/checkout"], ["POST", "/contact"], ["POST", "/api/order-support/photo"], ["GET", "/account"], ["GET", "/account/sign-in"], ["GET", "/admin"], ["POST", "/admin/login"], ["GET", "/%61dmin/orders"], ["GET", "/api/admin/catalogue/export"]]) {
      expect((await ask(p, method, { "next-action": "x" })).status, `${method} ${p}`).toBe(503);
    }
  });

  it("answers in a form the browser shows as a message, with the security headers", async () => {
    vi.stubEnv("MAINTENANCE_MODE", "on");
    const res = await ask("/checkout", "POST", { "next-action": "x" });
    expect(res.headers.get("content-type")).toBe("text/plain"); // exactly this, or Next.js shows its own text
    expect(await res.text()).toBe(MAINTENANCE_REFUSAL);
    expect(MAINTENANCE_REFUSAL).toMatch(/^[\x20-\x7e]+$/);
    expect(res.headers.get("content-security-policy")).toContain("default-src 'self'");
    expect(res.headers.get("retry-after")).toBe("600");
  });

  it("can leave the admin open, behind its usual gate, while the shop stays paused", async () => {
    vi.stubEnv("MAINTENANCE_MODE", "shop");
    expect((await ask("/admin/login")).status).toBe(200);
    expect((await ask("/admin/orders")).headers.get("location")).toContain("/admin/login");
    expect((await ask("/api/admin/catalogue/export")).status).toBe(401);
    expect((await ask("/checkout", "POST", { "next-action": "x" })).status).toBe(503);
  });
});
