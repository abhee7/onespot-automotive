// Writes docs/ECU-IMAGE-UPLOAD-REPORT.md from the database: what is stored in Cloudinary, what waits for permission,
// what failed. Read-only.   npx tsx scripts/race-dynamics/image-report.ts [--allow-remote]
import "dotenv/config";
import { writeFileSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { databaseOptions } from "../../src/lib/db-connection";
import { ECU_CATEGORY, LINES, type ProductLine } from "../../src/lib/ecu/families";

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const host = new URL(url).hostname;
const local = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(host);
if (!local && !process.argv.includes("--allow-remote")) throw new Error("Refusing to read a remote database without --allow-remote");
const db = new PrismaClient({ adapter: new PrismaPg(databaseOptions(url)) });

async function main() {
  const images = await db.productImage.findMany({
    where: { product: { category: { slug: ECU_CATEGORY.slug } } },
    select: { permission: true, sourceUrl: true, publicId: true, product: { select: { sku: true, name: true, powertronicListing: { select: { productLine: true } } } } },
  });
  const groupOf = (i: (typeof images)[number]) => {
    const line = i.product.powertronicListing?.productLine as ProductLine | undefined;
    return line && line !== "POWERTRONIC" ? LINES[line].name : i.product.name.replace(/^Race Dynamics /, "");
  };
  const groups = new Map<string, typeof images>();
  for (const i of images) groups.set(groupOf(i), [...(groups.get(groupOf(i)) ?? []), i]);
  const count = (rows: typeof images, p: string) => rows.filter((r) => r.permission === p);
  const distinct = (rows: typeof images) => new Set(rows.map((r) => r.sourceUrl)).size;
  const rows = [...groups].sort(([a], [b]) => a.localeCompare(b)).map(([name, r]) => {
    const up = count(r, "UPLOADED");
    const wait = count(r, "AWAITING_PERMISSION");
    return `| ${name} | ${new Set(up.map((x) => x.publicId)).size} | ${up.length} | ${distinct(wait)} | ${wait.length} | ${count(r, "AUTHORIZED").length} | ${count(r, "SOURCE_REFERENCE").length} |`;
  });
  const noImage = await db.performanceFitment.count({ where: { listingProductId: { not: null }, productLine: "POWERTRONIC", listingProduct: { images: { none: {} } } } });
  const productIds = (await db.product.findMany({ where: { category: { slug: ECU_CATEGORY.slug } }, select: { id: true } })).map((p) => p.id);
  const failed = await db.importLog.findMany({ where: { action: "IMAGE_UPLOAD", level: "ERROR", productId: { in: productIds } }, orderBy: { createdAt: "desc" }, take: 50, select: { message: true, createdAt: true } });

  const md = `# PowerTRONIC and FuelX image upload report

Database: ${local ? "local" : "production"}. Generated ${new Date().toISOString().slice(0, 10)} by \`scripts/race-dynamics/image-report.ts\`.

| Product | Photos in Cloudinary | Image entries using them | Photos waiting for permission | Entries waiting | Approved, not uploaded yet | Held back |
|---|---|---|---|---|---|---|
${rows.join("\n")}

- **Photo** means one distinct picture. **Entry** means a product showing it. The same picture is uploaded once and shared.
- **Waiting for permission:** nothing is uploaded or shown to customers until an admin records the permission.
- **Held back:** dyno charts that name a different motorcycle from the listing. They are never shown.
- **PowerTRONIC motorcycle listings without photos of their own:** ${noImage}. A listing with a verified V3 or V4 unit shows the official photos of that generation; the others show no photo.
- **Failed uploads on record:** ${failed.length}${failed.length ? `\n${failed.map((f) => `  - ${f.createdAt.toISOString().slice(0, 10)}: ${f.message}`).join("\n")}` : ""}

## Uploading after permission is confirmed

1. Admin > FuelX > image permission: record who gave the permission and when, and approve.
2. On the same page, press Upload for each FuelX product.
3. Run this report again.
`;
  writeFileSync("docs/ECU-IMAGE-UPLOAD-REPORT.md", md);
  console.log(md);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());