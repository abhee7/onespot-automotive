// Compares row counts and every value of the new database with an export, or with the live source. Reads only.
//   npx tsx scripts/supabase/compare-data.ts --from backups/supabase-export-...
//   npx tsx scripts/supabase/compare-data.ts --live      reads SOURCE_DATABASE_URL instead
// Writes a report without customer data next to the export (or in backups/).
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Client } from "pg";
import type { Manifest } from "./export-data";
import { readManifest } from "./import-data";
import { CHANGED, NOT_COPIED, Stop, comparedColumns, connect, database, fingerprint, flag, option, readOnly, readSequences, readTables, run, stamp } from "./lib";

export type Expected = Pick<Manifest, "sourceHost" | "exportedAt" | "sequences" | "leftOut"> & { tables: { name: string; key: string[]; columns: { name: string }[]; rows: number; fingerprint: string }[] };
export type Comparison = { tables: { name: string; source: number; target: number | null; same: boolean }[]; problems: string[] };

export function readSource(client: Client, host: string): Promise<Expected> {
  return readOnly(client, async () => {
    const out: Expected = { sourceHost: host, exportedAt: new Date().toISOString(), sequences: await readSequences(client), leftOut: [], tables: [] };
    for (const t of await readTables(client)) {
      const p = await fingerprint(client, t, comparedColumns(t.name, t.columns.map((c) => c.name)));
      if (NOT_COPIED[t.name]) out.leftOut.push({ name: t.name, rows: p.rows, reason: NOT_COPIED[t.name] });
      else out.tables.push({ ...t, ...p });
    }
    return out;
  });
}

export function compareData(client: Client, expected: Expected): Promise<Comparison> {
  return readOnly(client, async () => {
    const here = await readTables(client);
    const out: Comparison = { tables: [], problems: [] };
    for (const t of expected.tables) {
      const target = here.find((x) => x.name === t.name);
      const columns = comparedColumns(t.name, t.columns.map((c) => c.name));
      const p = target && columns.every((c) => target.columns.some((x) => x.name === c)) ? await fingerprint(client, t, columns) : null;
      const same = !!p && p.rows === t.rows && p.fingerprint === t.fingerprint;
      out.tables.push({ name: t.name, source: t.rows, target: p?.rows ?? null, same });
      if (!same) out.problems.push(!p ? `${t.name}: table or columns missing` : p.rows !== t.rows ? `${t.name}: ${t.rows} rows before, ${p.rows} now` : `${t.name}: same number of rows, different values`);
    }
    const sequences = await readSequences(client);
    for (const s of expected.sequences) {
      const last = BigInt(sequences.find((x) => x.name === s.name)?.last ?? 0);
      if (last < BigInt(s.last ?? 0)) out.problems.push(`Sequence ${s.name} is behind: ${last} instead of ${s.last}`);
    }
    return out;
  });
}

export function report(expected: Expected, targetHost: string, c: Comparison): string {
  return [
    "# Data copy report",
    "",
    `Source: ${expected.sourceHost} as of ${expected.exportedAt}. New database: ${targetHost}. Checked ${new Date().toISOString()}.`,
    "",
    `**Result: ${c.problems.length ? `${c.problems.length} problem(s)` : "identical"}**`,
    ...c.problems.map((p) => `- ${p}`),
    "",
    "| Table | Source rows | New rows | Every value identical |",
    "|---|---:|---:|---|",
    ...c.tables.map((t) => `| ${t.name} | ${t.source} | ${t.target ?? "missing"} | ${t.same ? (CHANGED[t.name] ? `yes, except ${CHANGED[t.name].columns.join(", ")}` : "yes") : "**no**"} |`),
    `| Total | ${c.tables.reduce((n, t) => n + t.source, 0)} | ${c.tables.reduce((n, t) => n + (t.target ?? 0), 0)} | |`,
    "",
    "Changed on purpose:",
    ...Object.entries(CHANGED).map(([t, x]) => `- ${t} (${x.columns.join(", ")}): ${x.why}`),
    "",
    "Not copied:",
    ...expected.leftOut.map((t) => `- ${t.name} (${t.rows ?? "unknown number of"} rows): ${t.reason}`),
    "- _prisma_migrations: written by Prisma itself when it creates the tables",
    "",
  ].join("\n");
}

/** What the new database should hold: an export folder, or the live source with --live. */
export async function expectedFromArguments(): Promise<{ expected: Expected; dir: string }> {
  const dir = option("from");
  if (dir) return { expected: readManifest(dir), dir };
  if (!flag("live")) throw new Stop("Say what to compare with: --from backups/supabase-export-... or --live");
  const source = database("SOURCE");
  const client = await connect(source);
  const expected = await readSource(client, source.host);
  await client.end();
  mkdirSync("backups", { recursive: true });
  return { expected, dir: "backups" };
}

export function saveReport(dir: string, text: string): string {
  const file = join(dir, `copy-report-${stamp()}.md`);
  writeFileSync(file, text);
  return file;
}

run("compare-data.ts", async () => {
  const target = database("TARGET");
  const { expected, dir } = await expectedFromArguments();
  const client = await connect(target);
  const c = await compareData(client, expected);
  await client.end();
  const text = report(expected, target.host, c);
  console.log(text);
  console.log(`Saved as ${saveReport(dir, text)}`);
  return c.problems.length ? 1 : 0;
});
