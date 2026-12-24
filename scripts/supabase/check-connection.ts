// Can the scripts and the website reach the new database, safely encrypted? Reads only.
//   npx tsx scripts/supabase/check-connection.ts
// With TARGET_POOLED_URL (the transaction pooler, port 6543) it also uses the website's own driver the way pages do:
// several queries at once, and transactions.
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { databaseOptions } from "../../src/lib/db-connection";
import { describeDb } from "../security/db-target";
import { connect, database, readOnly, run } from "./lib";

run("check-connection.ts", async () => {
  let problems = 0;
  const target = database("TARGET");
  const client = await connect(target);
  const started = Date.now();
  const s = await readOnly(client, async () => {
    const { rows } = await client.query<{ version: string; ssl: boolean; tls: string | null; user: string; super: boolean; bypass: boolean; statement: string; max: string }>(`
      SELECT current_setting('server_version') AS version, s.ssl, s.version AS tls, current_user::text AS user, r.rolsuper AS super, r.rolbypassrls AS bypass,
             current_setting('statement_timeout') AS statement, current_setting('max_connections') AS max
      FROM pg_roles r LEFT JOIN pg_stat_ssl s ON s.pid = pg_backend_pid() WHERE r.rolname = current_user`);
    return rows[0];
  });
  await client.end();
  console.log(`Session connection to ${target.host}\n  PostgreSQL ${s.version}, signed in as ${s.user}, two round trips ${Date.now() - started} ms`);
  console.log(`  statement timeout ${s.statement === "0" ? "none" : s.statement}, at most ${s.max} connections`);
  // through a pooler this shows the pooler's own connection; ours to the pooler was checked by the driver before it signed in
  console.log(`  encrypted at the database: ${s.ssl ? s.tls : "not reported"}`);
  if (s.super) console.log("  NOTE  this user is a superuser");
  if (Number(s.version.split(".")[0]) < 15) {
    problems++;
    console.log("  PROBLEM  PostgreSQL 15 or newer is needed");
  }

  const pooled = process.env.TARGET_POOLED_URL;
  if (!pooled) {
    console.log("\nTARGET_POOLED_URL is not set: the website's own connection was not tested.");
    return problems ? 1 : 0;
  }
  const db = new PrismaClient({ adapter: new PrismaPg(databaseOptions(pooled)) });
  console.log(`\nWebsite connection to ${describeDb(pooled).host}`);
  try {
    const many = await Promise.all(Array.from({ length: 40 }, (_, i) => db.$queryRaw<{ n: number }[]>`SELECT ${i}::int AS n`));
    const right = many.every((r, i) => r[0].n === i);
    const inTransactions = await Promise.all(Array.from({ length: 5 }, () => db.$transaction(async (tx) => (await tx.product.count()) === (await tx.product.count({ where: { id: { not: "" } } })))));
    if (!right || inTransactions.some((x) => !x)) throw new Error("answers were mixed up");
    console.log("  OK  40 queries at once and 5 transactions");
  } catch (e) {
    problems++;
    console.log(`  PROBLEM  ${(e as { code?: string }).code ?? (e as Error).name}`);
  } finally {
    await db.$disconnect();
  }
  return problems ? 1 : 0;
});
