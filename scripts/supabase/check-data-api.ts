// Tries to read every table from the internet with the publishable key, as a stranger could. All of it must fail.
//   npx tsx scripts/supabase/check-data-api.ts
// Uses SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY. Sends only that key, writes nothing and prints no rows.
import { readFileSync } from "node:fs";
import { supabaseConfig } from "../../src/lib/account/config";
import { Stop, run } from "./lib";

export const modelNames = () => [...readFileSync("prisma/schema.prisma", "utf8").matchAll(/^model (\w+)/gm)].map((m) => m[1]);

/** What a stranger gets for one table: refused, empty (reachable, but no rows) or open. */
export async function tryTable(url: string, key: string, table: string): Promise<"refused" | "empty" | "open"> {
  const res = await fetch(`${url}/rest/v1/${table}?select=*&limit=1`, { headers: { apikey: key }, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) return "refused";
  const body = (await res.json().catch(() => null)) as unknown;
  return Array.isArray(body) && body.length === 0 ? "empty" : "open";
}

run("check-data-api.ts", async () => {
  const config = supabaseConfig();
  if (!config) throw new Stop("SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are not set.");
  const tables = [...modelNames(), "_prisma_migrations"];
  console.log(`Trying ${tables.length} tables on ${new URL(config.url).host} with the public key`);
  const results = await Promise.all(tables.map(async (t) => ({ t, r: await tryTable(config.url, config.key, t) })));
  const open = results.filter((x) => x.r === "open").map((x) => x.t);
  const empty = results.filter((x) => x.r === "empty").map((x) => x.t);
  if (open.length) console.log(`  PROBLEM  readable by anyone: ${open.join(", ")}`);
  if (empty.length) console.log(`  PROBLEM  reachable, though no rows came back: ${empty.join(", ")}`);
  if (!open.length && !empty.length) console.log("  OK  every table was refused");
  return open.length || empty.length ? 1 : 0;
});
