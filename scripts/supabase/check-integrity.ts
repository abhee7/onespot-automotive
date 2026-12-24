// Do the rows of the new database still belong together? Reads only, prints counts and never a row.
//   npx tsx scripts/supabase/check-integrity.ts             checks TARGET_DATABASE_URL
//   npx tsx scripts/supabase/check-integrity.ts --source    the same checks on the source, to compare
import type { Client } from "pg";
import { connect, database, flag, quote, readOnly, run } from "./lib";

export type Integrity = { problems: string[]; facts: [string, number][] };

export function checkIntegrity(client: Client): Promise<Integrity> {
  return readOnly(client, async () => {
    const problems: string[] = [];
    const facts: [string, number][] = [];
    const count = async (sql: string) => Number((await client.query<{ n: string }>(`SELECT count(*)::text AS n FROM ${sql}`)).rows[0].n);
    const none = async (what: string, sql: string) => {
      const n = await count(sql);
      if (n) problems.push(`${what}: ${n}`);
    };

    // every foreign key, counted again instead of trusting that the database enforced it
    const { rows: links } = await client.query<{ child: string; col: string; parent: string; key: string }>(`
      SELECT c.relname::text AS child, a.attname::text AS col, p.relname::text AS parent, b.attname::text AS key
      FROM pg_constraint k JOIN pg_class c ON c.oid = k.conrelid JOIN pg_class p ON p.oid = k.confrelid
      JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = k.conkey[1] JOIN pg_attribute b ON b.attrelid = k.confrelid AND b.attnum = k.confkey[1]
      WHERE k.contype = 'f' AND k.connamespace = 'public'::regnamespace ORDER BY 1, 2`);
    for (const l of links) {
      await none(`${l.child}.${l.col} points at a missing ${l.parent}`, `${quote(l.child)} x WHERE x.${quote(l.col)} IS NOT NULL AND NOT EXISTS (SELECT 1 FROM ${quote(l.parent)} y WHERE y.${quote(l.key)} = x.${quote(l.col)})`);
    }
    facts.push(["Links between tables checked", links.length]);
    const { rows: invalid } = await client.query<{ n: string }>("SELECT conrelid::regclass || '.' || conname AS n FROM pg_constraint WHERE connamespace = 'public'::regnamespace AND NOT convalidated");
    if (invalid.length) problems.push(`Rules that were never checked against the rows: ${invalid.map((r) => r.n).join(", ")}`);

    // orders and customers
    await none("Orders without any item", `"Order" o WHERE NOT EXISTS (SELECT 1 FROM "OrderItem" i WHERE i."orderId" = o.id)`);
    await none("Orders whose total does not add up", `"Order" WHERE "total" <> "subtotal" + "shippingFee" - "discount"`);
    await none("Customer email addresses that differ only in capitals", `(SELECT lower("email") FROM "Customer" GROUP BY 1 HAVING count(*) > 1) s`);
    const { rows: [seq] } = await client.query<{ last: string; highest: string }>(`
      SELECT coalesce((SELECT last_value FROM pg_sequences WHERE schemaname = 'public' AND sequencename = 'order_number_seq'), 0)::text AS last,
             coalesce((SELECT max(substring("orderNumber" FROM '^OSA-\\d{4}-(\\d+)$')::bigint) FROM "Order"), 0)::text AS highest`);
    if (BigInt(seq.last) < BigInt(seq.highest)) problems.push(`The next order number would repeat an old one: the counter is at ${seq.last}, the highest order is ${seq.highest}`);

    // administrators
    await none("Administrator email addresses that differ only in capitals", `(SELECT lower("email") FROM "User" GROUP BY 1 HAVING count(*) > 1) s`);
    if (!(await count(`"User" WHERE "role" = 'SUPER_ADMIN' AND "isActive"`))) problems.push("There is no active Super Admin");
    await none("Two-factor switched on without a stored secret", `"User" WHERE "mfaEnabledAt" IS NOT NULL AND "mfaSecret" IS NULL`);

    // catalogue: nothing may appear in the shop that was not published and approved
    await none("Published products without an approved price", `"Product" WHERE "status" = 'PUBLISHED' AND "isActive" AND NOT "priceApproved"`);
    await none("Pictures marked as ours that are not in our storage", `"ProductImage" WHERE "permission" = 'UPLOADED' AND "url" NOT LIKE 'https://res.cloudinary.com/%' AND "url" NOT LIKE '/%' AND "url" NOT LIKE 'https://images.unsplash.com/%'`);

    for (const [label, sql] of [
      ["Published products", `"Product" WHERE "status" = 'PUBLISHED'`],
      ["Draft products", `"Product" WHERE "status" = 'DRAFT'`],
      ["Products with an approved price", `"Product" WHERE "priceApproved"`],
      ["Pictures on Cloudinary", `"ProductImage" WHERE "url" LIKE 'https://res.cloudinary.com/%'`],
      ["Pictures with a Cloudinary id", `"ProductImage" WHERE "publicId" IS NOT NULL`],
      ["Orders", `"Order"`],
      ["Customers", `"Customer"`],
      ["Administrators and staff", `"User" WHERE "role" <> 'CUSTOMER'`],
      ["Administrators with two-factor on", `"User" WHERE "mfaEnabledAt" IS NOT NULL`],
      ["Audit log entries", `"AuditLog"`],
    ]) facts.push([label, await count(sql)]);
    return { problems, facts };
  });
}

run("check-integrity.ts", async () => {
  const db = database(flag("source") ? "SOURCE" : "TARGET");
  console.log(`Rows of the database on ${db.host}`);
  const client = await connect(db);
  const { problems, facts } = await checkIntegrity(client);
  await client.end();
  for (const [label, n] of facts) console.log(`  ${label.padEnd(36)} ${String(n).padStart(6)}`);
  for (const p of problems) console.log(`  PROBLEM  ${p}`);
  console.log(problems.length ? `${problems.length} problem(s)` : "  OK");
  return problems.length ? 1 : 0;
});
