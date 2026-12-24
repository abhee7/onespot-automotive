// Copies every row of the source into files. Reads only: one READ ONLY transaction, so all tables show the same moment.
//   npx tsx scripts/supabase/export-data.ts
// Writes backups/supabase-export-<host>-<time>/ (git-ignored). THE FILES HOLD CUSTOMER DATA AND ARE NOT ENCRYPTED:
// delete the folder when the copy has been checked. The encrypted backup is scripts/security/backup-encrypt.ps1.
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Client } from "pg";
import { NOT_COPIED, comparedColumns, connect, database, fingerprint, quote, readOnly, readSequences, readTables, run, stamp, type Print, type Sequence, type Table } from "./lib";

export type ExportedTable = Table & Print & { file: string; sha256: string };
export type Manifest = {
  format: 1;
  exportedAt: string;
  sourceHost: string;
  serverVersion: string;
  migrations: string[];
  tables: ExportedTable[];
  sequences: Sequence[];
  /** Found in the source and left there, with the reason. Nothing is dropped without being listed here. */
  leftOut: { name: string; rows: number | null; reason: string }[];
};

export async function exportData(client: Client, host: string, dir: string): Promise<Manifest> {
  mkdirSync(dir); // fails when it exists: an export is never added to or overwritten
  return readOnly(client, async () => {
    const { rows: [server] } = await client.query<{ v: string }>("SELECT current_setting('server_version') AS v");
    const manifest: Manifest = { format: 1, exportedAt: new Date().toISOString(), sourceHost: host, serverVersion: server.v, migrations: [], tables: [], sequences: await readSequences(client), leftOut: [] };
    const applied = await client.query<{ m: string }>(`SELECT migration_name::text AS m FROM public."_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY 1`);
    manifest.migrations = applied.rows.map((r) => r.m);

    for (const table of await readTables(client)) {
      const names = table.columns.map((c) => c.name);
      const print = await fingerprint(client, table, comparedColumns(table.name, names));
      if (NOT_COPIED[table.name]) {
        manifest.leftOut.push({ name: table.name, rows: print.rows, reason: NOT_COPIED[table.name] });
        continue;
      }
      const lines: string[] = [];
      await client.query(`DECLARE c NO SCROLL CURSOR FOR SELECT json_build_array(${names.map((n) => `${quote(n)}::text`).join(", ")})::text AS line FROM public.${quote(table.name)} ORDER BY ${table.key.map(quote).join(", ")}`);
      for (;;) {
        const { rows } = await client.query<{ line: string }>("FETCH 2000 FROM c");
        if (!rows.length) break;
        for (const r of rows) lines.push(r.line);
      }
      await client.query("CLOSE c");
      if (lines.length !== print.rows) throw new Error(`${table.name}: read ${lines.length} of ${print.rows} rows`);
      const body = lines.length ? `${lines.join("\n")}\n` : "";
      const file = `${table.name}.jsonl`;
      writeFileSync(join(dir, file), body, { flag: "wx" });
      manifest.tables.push({ ...table, ...print, file, sha256: createHash("sha256").update(body).digest("hex") });
    }

    const others = await client.query<{ s: string; t: string; readable: boolean }>(`
      SELECT n.nspname::text AS s, c.relname::text AS t, has_schema_privilege(n.oid, 'USAGE') AND has_table_privilege(c.oid, 'SELECT') AS readable
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE c.relkind IN ('r', 'p') AND n.nspname NOT IN ('public', 'information_schema') AND left(n.nspname, 3) <> 'pg_' ORDER BY 1, 2`);
    for (const o of others.rows) {
      const n = o.readable ? (await client.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${quote(o.s)}.${quote(o.t)}`)).rows[0].n : null;
      manifest.leftOut.push({ name: `${o.s}.${o.t}`, rows: n, reason: "Belongs to the hosting service, not to the shop" });
    }
    // written last: without it an export counts as incomplete
    writeFileSync(join(dir, "manifest.json"), `${JSON.stringify(manifest, null, 1)}\n`, { flag: "wx" });
    return manifest;
  });
}

run("export-data.ts", async () => {
  const source = database("SOURCE");
  const dir = join("backups", `supabase-export-${source.host.replace(/[^A-Za-z0-9.-]/g, "_")}-${stamp()}`);
  mkdirSync("backups", { recursive: true });
  console.log(`Reading the database on ${source.host} (read only)`);
  const client = await connect(source);
  const m = await exportData(client, source.host, dir);
  await client.end();
  for (const t of m.tables) console.log(`  ${t.name.padEnd(26)} ${String(t.rows).padStart(7)}`);
  for (const t of m.leftOut) console.log(`  not copied: ${t.name} (${t.rows ?? "unknown"} rows): ${t.reason}`);
  console.log(`\n${m.tables.reduce((n, t) => n + t.rows, 0)} rows in ${dir}\nThese files hold customer data and are not encrypted. Delete them after the copy has been checked.`);
  return 0;
});
