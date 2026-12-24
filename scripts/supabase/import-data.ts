// Puts an export into the new database: everything or nothing.
//   npx tsx scripts/supabase/import-data.ts --from backups/supabase-export-...            rehearsal, undone at the end
//   npx tsx scripts/supabase/import-data.ts --from backups/supabase-export-... --apply    keeps it
// A database that is not on this computer also needs --allow-remote.
//
// All rows go in as ONE transaction and are compared with the export before it is kept. Any difference undoes all of it,
// so a failed run leaves nothing behind (not even in the audit log, which can never be cleaned up) and can be repeated.
// Rows that are already there are left alone, never overwritten or deleted.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Client } from "pg";
import type { Manifest } from "./export-data";
import { CHANGED, NOT_COPIED, Stop, TEXT_SETTINGS, comparedColumns, connect, fingerprint, flag, option, quote, readSequences, readTables, requireEmpty, run, writableTarget } from "./lib";
import { schemaProblems } from "./verify-schema";

const BATCH = 500;
export type ImportResult = { table: string; rows: number; added: number }[];

export function readManifest(dir: string): Manifest {
  let m: Manifest;
  try {
    m = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")) as Manifest;
  } catch {
    throw new Stop(`No complete export in ${dir} (manifest.json is missing or unreadable).`);
  }
  if (m.format !== 1) throw new Stop("This export was made by another version of these scripts.");
  return m;
}

/** The value of each column while copying: as it was, except for the changes listed in CHANGED. */
function expression(table: string, columns: { name: string; type: string }[], i: number): string {
  const { name, type } = columns[i];
  const value = `(r->>${i})::${type}`;
  const now = "date_trunc('milliseconds', now() AT TIME ZONE 'UTC')";
  if (table === "AdminSession" && name === "revokedAt") return `coalesce(${value}, ${now})`;
  if (table === "AdminSession" && name === "revokedReason") return `CASE WHEN r->>${columns.findIndex((c) => c.name === "revokedAt")} IS NULL THEN 'MIGRATION' ELSE ${value} END`;
  if (table === "PasswordResetToken" && name === "usedAt") return `coalesce(${value}, ${now})`;
  return value;
}

export async function importData(client: Client, dir: string, apply: boolean): Promise<ImportResult> {
  const manifest = readManifest(dir);
  const files = new Map<string, string[]>();
  for (const t of manifest.tables) {
    const body = readFileSync(join(dir, t.file), "utf8");
    if (createHash("sha256").update(body).digest("hex") !== t.sha256) throw new Stop(`${t.file} is not the file that was exported.`);
    files.set(t.name, body ? body.trimEnd().split("\n") : []);
  }

  const result: ImportResult = [];
  await client.query("BEGIN");
  try {
    await client.query(TEXT_SETTINGS);
    await client.query("SELECT pg_advisory_xact_lock(hashtext('onespot-import'))"); // one import at a time
    const problems = await schemaProblems(client);
    if (problems.length) throw new Stop(`The new database is not ready, nothing was copied. ${problems.join(". ")}`);

    const here = await readTables(client);
    const lost = manifest.tables.flatMap((t) => {
      const target = here.find((x) => x.name === t.name);
      if (!target) return [`table ${t.name}`];
      return [
        ...t.columns.filter((c) => !target.columns.some((x) => x.name === c.name)).map((c) => `${t.name}.${c.name} has no place in the new database`),
        ...target.columns.filter((c) => c.required && !t.columns.some((x) => x.name === c.name)).map((c) => `${t.name}.${c.name} is required but not in the export`),
      ];
    });
    if (lost.length) throw new Stop(`The structures do not match, nothing was copied: ${lost.join("; ")}`);

    // parents before children, as the new database sees it
    for (const target of here) {
      const t = manifest.tables.find((x) => x.name === target.name);
      if (!t) continue;
      const rows = files.get(t.name)!;
      const columns = t.columns.map((c) => target.columns.find((x) => x.name === c.name)!);
      const sql = `INSERT INTO public.${quote(t.name)} (${columns.map((c) => quote(c.name)).join(", ")})
        SELECT ${columns.map((_, i) => expression(t.name, columns, i)).join(", ")} FROM jsonb_array_elements($1::jsonb) AS r
        ON CONFLICT (${target.key.map(quote).join(", ")}) DO NOTHING`;
      let added = 0;
      // rows that point at rows of the same table must arrive in one statement
      const size = target.selfReference ? Math.max(rows.length, 1) : BATCH;
      for (let i = 0; i < rows.length; i += size) added += (await client.query(sql, [`[${rows.slice(i, i + size).join(",")}]`])).rowCount ?? 0;
      result.push({ table: t.name, rows: t.rows, added });
    }

    const different: string[] = [];
    for (const t of manifest.tables) {
      const p = await fingerprint(client, t, comparedColumns(t.name, t.columns.map((c) => c.name)));
      if (p.rows !== t.rows) different.push(`${t.name}: ${p.rows} rows instead of ${t.rows}`);
      else if (p.fingerprint !== t.fingerprint) different.push(`${t.name}: same number of rows, different values`);
    }
    for (const t of here.filter((x) => !NOT_COPIED[x.name] && !manifest.tables.some((m) => m.name === x.name))) {
      const { rows } = await client.query<{ n: number }>(`SELECT count(*)::int AS n FROM public.${quote(t.name)}`);
      if (rows[0].n) different.push(`${t.name}: ${rows[0].n} rows that the source does not have`);
    }
    if (different.length) throw new Stop(`The copy is not identical, so all of it was undone. ${different.join("; ")}`);
    await client.query(apply ? "COMMIT" : "ROLLBACK");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  }

  if (apply) {
    // a sequence is not part of a transaction; it is only ever moved forward
    const now = await readSequences(client);
    for (const s of manifest.sequences) {
      const target = now.find((x) => x.name === s.name);
      if (!target) throw new Stop(`Sequence ${s.name} is missing. The rows were copied; run the migrations and repeat this step.`);
      if (s.last !== null && BigInt(s.last) > BigInt(target.last ?? 0)) await client.query("SELECT setval(format('public.%I', $1::text)::regclass, $2::bigint, true)", [s.name, s.last]);
    }
  }
  return result;
}

run("import-data.ts", async () => {
  const dir = option("from");
  if (!dir) throw new Stop("Say which export: --from backups/supabase-export-...");
  const apply = flag("apply");
  const target = writableTarget();
  console.log(`${apply ? "Copying into" : "Rehearsal, nothing is kept:"} the database on ${target.host}`);
  const client = await connect(target);
  if (target.mustBeEmpty) await requireEmpty(client);
  const result = await importData(client, dir, apply);
  await client.end();
  for (const r of result) console.log(`  ${r.table.padEnd(26)} ${String(r.rows).padStart(7)} rows, ${r.added} added`);
  for (const [t, c] of Object.entries(CHANGED)) console.log(`  changed on purpose: ${t} (${c.columns.join(", ")}). ${c.why}`);
  console.log(apply ? "\nKept. Every table matches the export. Next: scripts/supabase/validate.ts" : "\nEvery table matched, and everything was undone. Run it again with --apply to keep it.");
  return 0;
});
