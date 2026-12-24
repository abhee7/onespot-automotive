// Is the structure of the new database complete and closed to the public? Reads only.
//   npx tsx scripts/supabase/verify-schema.ts
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import type { Client } from "pg";
import { connect, database, readOnly, run } from "./lib";

const PUBLIC_ROLES = ["anon", "authenticated", "service_role"];

/** Everything `prisma migrate diff` cannot see. An empty list means fine. */
export async function schemaProblems(client: Client): Promise<string[]> {
  const problems: string[] = [];
  const list = async (sql: string, args: unknown[] = []) => (await client.query<{ v: string }>(sql, args)).rows.map((r) => r.v);

  if (!(await list("SELECT 1::text AS v FROM pg_tables WHERE schemaname = 'public' AND tablename = '_prisma_migrations'")).length) {
    return ["No migrations have been applied yet. Run scripts/supabase/migrate.ts first"];
  }
  const done = await list(`SELECT migration_name::text AS v FROM public."_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`);
  const wanted = readdirSync("prisma/migrations", { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  const missing = wanted.filter((m) => !done.includes(m));
  const unknown = done.filter((m) => !wanted.includes(m));
  if (missing.length) problems.push(`Migrations not applied: ${missing.join(", ")}`);
  if (unknown.length) problems.push(`Migrations this version of the code does not know: ${unknown.join(", ")}`);

  const triggers = await list(`SELECT tgname::text AS v FROM pg_trigger WHERE tgrelid = to_regclass('public."AuditLog"') AND NOT tgisinternal AND tgenabled = 'A'`);
  for (const t of ["AuditLog_no_change", "AuditLog_no_truncate"]) if (!triggers.includes(t)) problems.push(`The audit log is not protected: trigger ${t} is missing or switched off`);
  if (!(await list("SELECT 1::text AS v FROM pg_sequences WHERE schemaname = 'public' AND sequencename = 'order_number_seq'")).length) problems.push("The sequence for order numbers is missing");

  const open = await list("SELECT relname::text AS v FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p') AND NOT relrowsecurity ORDER BY 1");
  if (open.length) problems.push(`Row level security is off for: ${open.join(", ")}`);
  const policies = await list("SELECT tablename || '.' || policyname AS v FROM pg_policies WHERE schemaname = 'public'");
  if (policies.length) problems.push(`Unexpected row level security policies (this project uses none): ${policies.join(", ")}`);
  const granted = await list(
    `SELECT r.rolname || ' on ' || c.relname AS v FROM pg_class c, pg_roles r
     WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p', 'v', 'm') AND r.rolname = ANY($1)
       AND has_table_privilege(r.oid, c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE') ORDER BY 1`,
    [PUBLIC_ROLES],
  );
  if (granted.length) problems.push(`Public API roles have rights on ${granted.length} tables, for example ${granted.slice(0, 3).join("; ")}`);
  const automatic = await list(
    `SELECT DISTINCT r.rolname::text AS v FROM pg_default_acl d, aclexplode(d.defaclacl) g JOIN pg_roles r ON r.oid = g.grantee
     WHERE d.defaclnamespace = 'public'::regnamespace AND d.defaclrole = current_user::regrole AND d.defaclobjtype IN ('r', 'S') AND r.rolname = ANY($1)`,
    [PUBLIC_ROLES],
  );
  if (automatic.length) problems.push(`New tables would be opened automatically for: ${automatic.join(", ")}`);
  return problems;
}

/** True when the tables differ from prisma/schema.prisma, or could not be compared. */
export function schemaDrift(url: string): boolean {
  const r = spawnSync("npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code", {
    shell: true,
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL_UNPOOLED: url },
  });
  return r.status !== 0;
}

export async function verifySchema(): Promise<string[]> {
  const target = database("TARGET");
  const client = await connect(target);
  const problems = await readOnly(client, () => schemaProblems(client));
  await client.end();
  if (schemaDrift(target.url)) problems.push("The tables differ from prisma/schema.prisma (or could not be compared)");
  return problems;
}

run("verify-schema.ts", async () => {
  console.log(`Structure of the database on ${database("TARGET").host}`);
  const problems = await verifySchema();
  for (const p of problems) console.log(`  PROBLEM  ${p}`);
  if (!problems.length) console.log("  OK  migrations, tables, audit log protection, order numbers, no public access");
  return problems.length ? 1 : 0;
});
