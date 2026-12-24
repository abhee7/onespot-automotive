// How every program here connects to PostgreSQL: the website (lib/db.ts), the scripts and, through prisma.config.ts, the
// Prisma command line. No `server-only` import, because the command line uses it too; nothing here may be imported by a
// client component (it reads the connection settings).
import { X509Certificate, createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rootCertificates } from "node:tls";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
const warnings = globalThis as unknown as { sslWarned?: boolean };

function parse(connectionString: string): { url: URL; host: string; local: boolean } | null {
  try {
    const url = new URL(connectionString);
    const host = url.searchParams.get("host") ?? url.hostname; // the driver prefers the parameter too
    return { url, host, local: LOCAL_HOSTS.has(host) || host.startsWith("/") };
  } catch {
    return null; // socket paths and other forms are left to the driver (its error hides the value)
  }
}

/**
 * Refuses a connection to another machine that would not be encrypted, or not checked against the server's certificate.
 * A missing sslmode only warns: such a value already works today if the server allows it. Never prints the URL.
 */
export function checkDatabaseUrl(connectionString: string): void {
  const p = parse(connectionString);
  if (!p || p.local) return;
  const modes = p.url.searchParams.getAll("sslmode").map((m) => m.toLowerCase());
  const ssl = p.url.searchParams.getAll("ssl").map((m) => m.toLowerCase());
  if (modes.some((m) => m === "disable" || m === "no-verify") || ssl.some((s) => s === "false" || s === "0")) {
    throw new Error("DATABASE_URL turns encryption or certificate checks off for a remote database. Use sslmode=verify-full.");
  }
  if (!modes.length && !ssl.some((s) => s === "true" || s === "1") && !warnings.sslWarned) {
    warnings.sslWarned = true;
    console.warn("[db] DATABASE_URL for a remote database has no sslmode. Add sslmode=verify-full so the connection is always encrypted.");
  }
}

/**
 * The certificate authority of a database provider that uses its own, as Supabase does. DATABASE_CA_CERT holds the
 * downloaded file's text, or the same text in base64 (one line, easier to paste). It is public, not a secret.
 */
export function databaseCa(value = process.env.DATABASE_CA_CERT): string | null {
  const text = value?.trim();
  if (!text) return null;
  const pem = text.includes("-----BEGIN") ? text.replace(/\\n/g, "\n") : Buffer.from(text, "base64").toString("utf8");
  try {
    if (!new X509Certificate(pem).ca) throw new Error("not an authority");
  } catch {
    throw new Error("DATABASE_CA_CERT is not a certificate authority. Paste the whole downloaded .crt file, or its base64 text.");
  }
  return pem;
}

/**
 * Connections one server instance may hold. Vercel runs many instances and all of them share the pooler's limit; one
 * is too few because pages run several queries at once.
 */
export function poolMax(value = process.env.DATABASE_POOL_MAX): number {
  const n = Number(value?.trim() || 5);
  if (!Number.isInteger(n) || n < 1 || n > 20) throw new Error("DATABASE_POOL_MAX must be a whole number from 1 to 20.");
  return n;
}

export type DatabaseOptions = {
  connectionString: string;
  max: number;
  connectionTimeoutMillis: number;
  ssl?: { ca: string[]; rejectUnauthorized: true };
};

/** Options for `new PrismaPg(...)` and `new pg.Client(...)`. */
export function databaseOptions(connectionString: string): DatabaseOptions {
  checkDatabaseUrl(connectionString);
  // without a time limit a request would wait for ever when the pooler has no connection to give
  const base = { max: poolMax(), connectionTimeoutMillis: 10_000 };
  const ca = databaseCa();
  const p = parse(connectionString);
  if (!ca || !p || (p.local && !p.url.searchParams.has("sslmode"))) return { ...base, connectionString };
  // the driver lets sslmode in the address win over the options, and would then not know this authority
  for (const k of ["sslmode", "ssl", "sslrootcert", "uselibpqcompat"]) p.url.searchParams.delete(k);
  // added to the usual authorities, not instead of them: the same setting also works with a database that needs neither
  return { ...base, connectionString: p.url.toString(), ssl: { ca: [...rootCertificates, ca], rejectUnauthorized: true } };
}

/**
 * The address for the Prisma command line, whose own engine knows other parameters: `sslcert` is the authority (a file),
 * and only `sslaccept=strict` makes it check the certificate.
 */
export function prismaCliUrl(connectionString: string | undefined): string | undefined {
  const ca = connectionString ? databaseCa() : null;
  const p = ca && connectionString ? parse(connectionString) : null;
  if (!ca || !p || (p.local && !p.url.searchParams.has("sslmode"))) return connectionString;
  const dir = join(tmpdir(), "onespot-database-ca");
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${createHash("sha256").update(ca).digest("hex").slice(0, 16)}.pem`);
  writeFileSync(file, ca);
  for (const k of ["ssl", "sslrootcert", "uselibpqcompat"]) p.url.searchParams.delete(k);
  p.url.searchParams.set("sslmode", "require");
  p.url.searchParams.set("sslcert", file);
  p.url.searchParams.set("sslaccept", "strict");
  return p.url.toString();
}
