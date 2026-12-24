// scripts/supabase on real databases: a copy is exact or does not happen at all.
// Runs only with SECURITY_TEST_DATABASE_URL (local, allowed to create databases). It makes two databases of its own and
// drops only those.
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { databaseOptions } from "@/lib/db-connection";
import { checkIntegrity } from "../scripts/supabase/check-integrity";
import { compareData, readSource, report } from "../scripts/supabase/compare-data";
import { exportData, type Manifest } from "../scripts/supabase/export-data";
import { importData } from "../scripts/supabase/import-data";
import { connect, readTables, requireEmpty } from "../scripts/supabase/lib";
import { schemaProblems } from "../scripts/supabase/verify-schema";
import { describeDb } from "../scripts/security/db-target";

const url = process.env.SECURITY_TEST_DATABASE_URL ?? "";
if (url && !describeDb(url).isLocal) throw new Error("SECURITY_TEST_DATABASE_URL must be local");
const id = randomUUID().slice(0, 8);
const names = { source: `onespot_copy_${id}_a`, target: `onespot_copy_${id}_b` };
const at = (name: string) => {
  const u = new URL(url);
  u.pathname = `/${name}`;
  return u.toString();
};

describe.skipIf(!url)("copying the database", () => {
  let admin: Client;
  let source: Client;
  let target: Client;
  const dir = mkdtempSync(join(tmpdir(), "onespot-copy-"));
  const exported = join(dir, "export");
  let manifest: Manifest;
  const rows = async (c: Client, table: string) => (await c.query(`SELECT count(*)::int AS n FROM "${table}"`)).rows[0].n as number;

  beforeAll(async () => {
    admin = await connect(describeDb(url));
    await admin.query(`CREATE DATABASE "${names.source}"`);
    const r = spawnSync("npx prisma migrate deploy", { shell: true, encoding: "utf8", env: { ...process.env, DATABASE_URL_UNPOOLED: at(names.source) } });
    if (r.status !== 0) throw new Error("migrations failed");
    await admin.query(`CREATE DATABASE "${names.target}" TEMPLATE "${names.source}"`);

    const db = new PrismaClient({ adapter: new PrismaPg(databaseOptions(at(names.source))) });
    // values that are easy to lose: quotes, line breaks, emoji, backslashes, empty against missing, arrays, JSON
    await db.category.create({ data: { id: "z-parent", name: "Parts \"&\" 'more' \\ बाइक 🏍️", slug: "parts", description: "line one\nline two\t\r\n", tagline: "" } });
    await db.category.create({ data: { id: "a-child", name: "Child", slug: "child", parentId: "z-parent" } }); // sorts before its parent
    await db.product.create({
      data: {
        id: "p1", name: "Guard", slug: "guard", sku: "G-1", shortDescription: "s", description: "d", price: 1499, priceApproved: true, status: "PUBLISHED", categoryId: "a-child",
        specs: [{ label: "Größe", value: 1.10 }, null], features: ["a,b", "{c}", "\"d\"", ""], publishedAt: new Date("2026-02-28T23:59:59.999Z"),
        images: { create: { id: "i1", url: "https://res.cloudinary.com/x/image/upload/v1/a.jpg", publicId: "onespot/a", alt: "Guard" } },
      },
    });
    await db.product.create({ data: { id: "p2", name: "Draft", slug: "draft", sku: "G-2", shortDescription: "s", description: "d", price: 0, categoryId: "z-parent" } });
    await db.user.create({
      data: {
        id: "u1", email: "owner@example.test", name: "Owner", role: "SUPER_ADMIN", passwordHash: "$2b$12$abc", mfaSecret: "enc", mfaEnabledAt: new Date(),
        sessions: { create: [{ id: "open", expiresAt: new Date(Date.now() + 3.6e6) }, { id: "ended", expiresAt: new Date(), revokedAt: new Date("2026-01-01T00:00:00Z"), revokedReason: "LOGOUT" }] },
        resetTokens: { create: [{ id: "unused", tokenHash: "h1", expiresAt: new Date(Date.now() + 3.6e6) }] },
      },
    });
    await db.auditLog.create({ data: { id: "log1", action: "LOGIN", actorId: "u1", data: { a: [1, "2"] } } });
    await db.rateLimit.create({ data: { key: "k", count: 3, resetAt: new Date() } });
    await db.$queryRaw`SELECT nextval('order_number_seq'), nextval('order_number_seq'), nextval('order_number_seq')`;
    await db.customer.create({
      data: {
        id: "c1", name: "Test Person", email: "buyer@example.test",
        orders: { create: { orderNumber: "OSA-2026-000003", subtotal: 1499, shippingFee: 149, total: 1648, shipName: "T", shipPhone: "1", shipEmail: "buyer@example.test", shipLine1: "l", shipCity: "Pune", shipState: "MH", shipPostalCode: "411001", items: { create: { productName: "Guard", productSku: "G-1", unitPrice: 1499, quantity: 1, lineTotal: 1499, productId: "p1" } } } },
      },
    });
    await db.$disconnect();
    [source, target] = await Promise.all([connect(describeDb(at(names.source))), connect(describeDb(at(names.target)))]);
    manifest = await exportData(source, "localhost", exported);
  }, 90_000);

  afterAll(async () => {
    await Promise.all([source?.end(), target?.end()]);
    if (admin) {
      for (const n of Object.values(names)) await admin.query(`DROP DATABASE IF EXISTS "${n}" WITH (FORCE)`);
      await admin.end();
    }
    rmSync(dir, { recursive: true, force: true });
  });

  it("reads every table and says what it leaves out", () => {
    expect(manifest.leftOut).toEqual([expect.objectContaining({ name: "RateLimit", rows: 1 })]);
    expect(manifest.tables.find((t) => t.name === "Category")).toMatchObject({ rows: 2 });
    expect(manifest.sequences).toEqual([{ name: "order_number_seq", last: "3" }]);
    const order = manifest.tables.map((t) => t.name);
    for (const t of manifest.tables) for (const p of t.parents) expect(order.indexOf(p), `${p} before ${t.name}`).toBeLessThan(order.indexOf(t.name));
  });

  it("rehearses without leaving anything behind", async () => {
    const result = await importData(target, exported, false);
    expect(result.find((r) => r.table === "Product")).toEqual({ table: "Product", rows: 2, added: 2 });
    await expect(requireEmpty(target)).resolves.toBeUndefined();
    expect((await target.query("SELECT last_value FROM pg_sequences WHERE sequencename = 'order_number_seq'")).rows[0].last_value).toBeNull();
  });

  it("undoes everything when one value differs, also in the audit log that nobody can clean", async () => {
    await target.query(`INSERT INTO "Category" (id, name, slug, "updatedAt") VALUES ('z-parent', 'Something else', 'other', now())`);
    await expect(importData(target, exported, true)).rejects.toThrow("Category: same number of rows, different values");
    expect([await rows(target, "AuditLog"), await rows(target, "Product"), await rows(target, "Category")]).toEqual([0, 0, 1]);
    await target.query(`DELETE FROM "Category"`);
  });

  it("stops when the new database already has a row of its own", async () => {
    await target.query(`INSERT INTO "Brand" (id, name, slug, "updatedAt") VALUES ('own', 'Own', 'own', now())`);
    await expect(importData(target, exported, true)).rejects.toThrow("Brand: 1 rows instead of 0");
    await expect(requireEmpty(target)).rejects.toThrow("Brand already has rows");
    expect(await rows(target, "AuditLog")).toBe(0);
    await target.query(`DELETE FROM "Brand"`);
  });

  it("stops when a file was changed or a migration is missing", async () => {
    const file = join(exported, "Product.jsonl");
    const before = readFileSync(file, "utf8");
    writeFileSync(file, before.replace("1499", "1"));
    await expect(importData(target, exported, true)).rejects.toThrow("Product.jsonl is not the file that was exported");
    writeFileSync(file, before);
    await target.query(`UPDATE "_prisma_migrations" SET finished_at = NULL WHERE migration_name LIKE '%row_level_security'`);
    await expect(importData(target, exported, true)).rejects.toThrow("Migrations not applied");
    await target.query(`UPDATE "_prisma_migrations" SET finished_at = now() WHERE finished_at IS NULL`);
    await target.query(`ALTER TABLE "Order" DISABLE ROW LEVEL SECURITY`);
    await expect(importData(target, exported, true)).rejects.toThrow("Row level security is off for: Order");
    await target.query(`ALTER TABLE "Order" ENABLE ROW LEVEL SECURITY`);
  });

  it("copies every value, ends sessions and links, and continues the order numbers", async () => {
    await importData(target, exported, true);
    const c = await compareData(target, manifest);
    expect(c.problems).toEqual([]);
    expect(await compareData(target, await readSource(source, "localhost"))).toEqual(c);
    const product = (x: Client) => x.query(`SELECT name, specs, features, "publishedAt"::text FROM "Product" WHERE id = 'p1'`).then((r) => r.rows);
    expect(await product(target)).toEqual(await product(source));
    const sessions = await target.query(`SELECT id, "revokedAt" IS NOT NULL AS ended, "revokedReason" AS why FROM "AdminSession" ORDER BY id`);
    expect(sessions.rows).toEqual([{ id: "ended", ended: true, why: "LOGOUT" }, { id: "open", ended: true, why: "MIGRATION" }]);
    expect((await target.query(`SELECT "usedAt" IS NOT NULL AS used FROM "PasswordResetToken"`)).rows).toEqual([{ used: true }]);
    expect((await target.query("SELECT nextval('order_number_seq')::int AS n")).rows[0].n).toBe(4);
    expect(await schemaProblems(target)).toEqual([]);
    expect((await checkIntegrity(target)).problems).toEqual([]);
  });

  it("can be repeated: adds nothing and never sets the order numbers back", async () => {
    await target.query("SELECT nextval('order_number_seq')");
    expect((await importData(target, exported, true)).every((r) => r.added === 0)).toBe(true);
    expect((await target.query("SELECT nextval('order_number_seq')::int AS n")).rows[0].n).toBe(6);
  });

  it("notices later differences, and reports them without a customer's data", async () => {
    await source.query(`UPDATE "Product" SET price = 1599 WHERE id = 'p1'`);
    await target.query(`DELETE FROM "OrderItem"`);
    await target.query(`SELECT setval('order_number_seq', 1)`);
    const live = await readSource(source, "localhost");
    const c = await compareData(target, live);
    expect(c.problems).toEqual(expect.arrayContaining(["Product: same number of rows, different values", "OrderItem: 1 rows before, 0 now", "Sequence order_number_seq is behind: 1 instead of 3"]));
    expect(c.problems).toHaveLength(3);
    const integrity = await checkIntegrity(target);
    expect(integrity.problems).toEqual(["Orders without any item: 1", "The next order number would repeat an old one: the counter is at 1, the highest order is 3"]);
    const text = report(live, "localhost", c) + JSON.stringify(integrity);
    expect(text).not.toMatch(/buyer@|Test Person|owner@/);
  });

  it("covers every table of the schema", async () => {
    const models = [...readFileSync("prisma/schema.prisma", "utf8").matchAll(/^model (\w+)/gm)].map((m) => m[1]).sort();
    expect((await readTables(source)).map((t) => t.name).sort()).toEqual(models);
  });
});
