// Shared by the scripts in this folder, which copy the shop's data from one PostgreSQL server to another and check it.
//
// The two databases are named on purpose, so nothing here can follow the website's own DATABASE_URL by accident:
//   SOURCE_DATABASE_URL   read only, always inside a READ ONLY transaction
//   TARGET_DATABASE_URL   the new database (Supabase: the session pooler, port 5432)
//   DATABASE_CA_CERT      the certificate authority downloaded from Supabase
// They are read from the window or from .env.migration (git-ignored). Only host names are ever printed.
import { config } from "dotenv";
import { Client } from "pg";
import { databaseOptions } from "../../src/lib/db-connection";
import { describeDb, type DbTarget } from "../security/db-target";

config({ path: [".env.migration", ".env"], quiet: true });

export type Side = "SOURCE" | "TARGET";
export const flag = (name: string) => process.argv.includes(`--${name}`);
export function option(name: string): string | null {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? (process.argv[i + 1] ?? null) : null;
}

/** Stops the script with a plain message instead of a stack trace. */
export class Stop extends Error {}

export function database(side: Side): DbTarget {
  const url = process.env[`${side}_DATABASE_URL`];
  if (!url) throw new Stop(`${side}_DATABASE_URL is not set. See docs/SUPABASE_DATA_MIGRATION.md.`);
  if (/:6543\b/.test(url)) throw new Stop(`${side}_DATABASE_URL is the transaction pooler (port 6543). These scripts need the session pooler, port 5432.`);
  return describeDb(url);
}

const place = (url: string) => {
  const u = new URL(url);
  return `${u.searchParams.get("host") ?? u.hostname}:${u.port || 5432}${u.pathname}`.toLowerCase();
};

/**
 * The database that will be written to. It is never the source, and not Neon, where the live shop still runs. The one
 * exception is the way back (docs/SUPABASE_ROLLBACK.md): --rollback-to-neon allows a Neon database without any row.
 * A database on another machine needs --allow-remote.
 */
export function writableTarget(): DbTarget & { mustBeEmpty: boolean } {
  const target = database("TARGET");
  const neon = /(^|\.)neon\.tech$/i.test(target.host);
  if (neon && !flag("rollback-to-neon")) throw new Stop("Refusing: TARGET_DATABASE_URL is a Neon database. See docs/SUPABASE_ROLLBACK.md for the way back.");
  const source = process.env.SOURCE_DATABASE_URL;
  if (source && place(source) === place(target.url)) throw new Stop("Refusing: SOURCE_DATABASE_URL and TARGET_DATABASE_URL are the same database.");
  if (!target.isLocal && !flag("allow-remote")) throw new Stop(`${target.host} is not on this computer. Add --allow-remote if that is the right database.`);
  return { ...target, mustBeEmpty: neon || flag("rollback-to-neon") };
}

/** Stops when any table of the database holds a row. A database without tables is fine. */
export async function requireEmpty(client: Client): Promise<void> {
  const { rows } = await client.query<{ t: string }>("SELECT tablename::text AS t FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations' ORDER BY 1");
  for (const { t } of rows) {
    if ((await client.query(`SELECT 1 FROM public.${quote(t)} LIMIT 1`)).rowCount) throw new Stop(`Refusing: the way back needs a new, empty database, and ${t} already has rows.`);
  }
}

export async function connect(db: DbTarget): Promise<Client> {
  const client = new Client({ ...databaseOptions(db.url), application_name: "onespot-migration" });
  client.on("error", () => {}); // a dropped connection also fails the running query, which is reported
  await client.connect();
  return client;
}

export const quote = (name: string) => `"${name.replace(/"/g, '""')}"`;

/** One text form for every value on every server, so files and fingerprints can be compared. */
export const TEXT_SETTINGS = "SET LOCAL datestyle = 'ISO, YMD'; SET LOCAL extra_float_digits = 1; SET LOCAL timezone = 'UTC'; SET LOCAL search_path = public";

export type Column = { name: string; type: string; required: boolean };
export type Table = { name: string; columns: Column[]; key: string[]; parents: string[]; selfReference: boolean };

/** Every table of the shop with its columns, parents first. The list comes from the database, never from memory. */
export async function readTables(client: Client): Promise<Table[]> {
  const { rows } = await client.query<Table>(`
    SELECT c.relname::text AS name,
      (SELECT json_agg(json_build_object('name', a.attname, 'type', format_type(a.atttypid, a.atttypmod), 'required', a.attnotnull AND NOT a.atthasdef) ORDER BY a.attnum)
         FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped) AS columns,
      (SELECT json_agg(a.attname ORDER BY k.n) FROM pg_constraint p, unnest(p.conkey) WITH ORDINALITY k(attnum, n), pg_attribute a
        WHERE p.conrelid = c.oid AND p.contype = 'p' AND a.attrelid = c.oid AND a.attnum = k.attnum) AS key,
      (SELECT coalesce(json_agg(DISTINCT q.relname), '[]') FROM pg_constraint f JOIN pg_class q ON q.oid = f.confrelid
        WHERE f.conrelid = c.oid AND f.contype = 'f' AND f.confrelid <> c.oid) AS parents,
      EXISTS (SELECT 1 FROM pg_constraint f WHERE f.conrelid = c.oid AND f.contype = 'f' AND f.confrelid = c.oid) AS "selfReference"
    FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p') AND c.relname <> '_prisma_migrations'
    ORDER BY 1`);
  const noKey = rows.filter((t) => !t.key?.length);
  if (noKey.length) throw new Stop(`Tables without a primary key cannot be copied safely: ${noKey.map((t) => t.name).join(", ")}`);
  const left = [...rows];
  const sorted: Table[] = [];
  while (left.length) {
    const i = left.findIndex((t) => t.parents.every((p) => sorted.some((s) => s.name === p)));
    if (i < 0) throw new Stop(`These tables point at each other, so no copy order exists: ${left.map((t) => t.name).join(", ")}`);
    sorted.push(...left.splice(i, 1));
  }
  return sorted;
}

/** Tables that are not copied, with the reason that goes into every report. */
export const NOT_COPIED: Record<string, string> = {
  RateLimit: "Counters that expire within hours. The new database starts its own.",
};

/** Columns that are changed on purpose while copying, so they are left out of the comparison. */
export const CHANGED: Record<string, { columns: string[]; why: string }> = {
  AdminSession: { columns: ["revokedAt", "revokedReason"], why: "Open admin sessions are ended: everyone signs in again." },
  PasswordResetToken: { columns: ["usedAt"], why: "Unused password links stop working." },
};

export type Print = { rows: number; fingerprint: string };

/** Row count and one fingerprint over every value of the given columns. Needs TEXT_SETTINGS in the same transaction. */
export async function fingerprint(client: Client, table: { name: string; key: string[] }, columns: string[]): Promise<Print> {
  const values = columns.map((c) => `${quote(c)}::text`).join(", ");
  const key = table.key.map((c) => `${quote(c)}::text`).join(", ");
  const { rows } = await client.query<Print>(`
    SELECT count(*)::int AS rows, coalesce(md5(string_agg(h, '' ORDER BY k COLLATE "C")), 'empty') AS fingerprint
    FROM (SELECT md5(json_build_array(${values})::text) AS h, concat_ws('|', ${key}) AS k FROM public.${quote(table.name)}) s`);
  return rows[0];
}

export const comparedColumns = (table: string, columns: string[]) => columns.filter((c) => !CHANGED[table]?.columns.includes(c));

export type Sequence = { name: string; last: string | null };
/** `last` is the last number given out; null when none was. */
export async function readSequences(client: Client): Promise<Sequence[]> {
  const { rows } = await client.query<Sequence>("SELECT sequencename::text AS name, last_value::text AS last FROM pg_sequences WHERE schemaname = 'public' ORDER BY 1");
  return rows;
}

/** Runs `work` on one unchanging view of the database, which it cannot write to. */
export async function readOnly<T>(client: Client, work: () => Promise<T>): Promise<T> {
  await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  try {
    await client.query(TEXT_SETTINGS);
    return await work();
  } finally {
    await client.query("ROLLBACK").catch(() => {});
  }
}

export const stamp = () => new Date().toISOString().replace(/[-:]/g, "").slice(0, 15);

/** Runs a script's main function: plain messages, never an address or a row, and a failing exit code. */
export function run(file: string, main: () => Promise<number>): void {
  if (!process.argv[1]?.replace(/\\/g, "/").endsWith(`/scripts/supabase/${file}`)) return; // imported by another script or a test
  main()
    .then((code) => process.exit(code))
    .catch((e: unknown) => {
      const { code, table, constraint } = e as { code?: string; table?: string; constraint?: string };
      // database messages can quote a customer's row, so only their code, table and constraint are shown
      if (e instanceof Stop) console.error(`STOPPED: ${e.message}`);
      else if (code) console.error(`FAILED: ${code}${table ? `, table ${table}` : ""}${constraint ? `, constraint ${constraint}` : ""}`);
      else console.error(`FAILED: ${e instanceof Error ? `${e.name}: ${e.message.replace(/\w+:\/\/\S+/g, "[address]")}` : "unknown error"}`);
      process.exit(1);
    });
}
