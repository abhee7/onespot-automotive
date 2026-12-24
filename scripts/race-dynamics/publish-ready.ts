// Publishes the PowerTRONIC and FuelX listings that pass every publish check (approved price, uploaded photo, verified
// fitment, no open duplicate). Run it only after the owner has said to publish; nothing else calls it.
//   npx tsx --conditions=react-server scripts/race-dynamics/publish-ready.ts --expected 345 [--dry-run] [--allow-remote]
// Listings can be ordered without stock, so the generated sentence "confirms ... before you order" is also changed to
// "before we supply it" on every listing whose content no admin has edited.
// --expected is the number of ready listings that was agreed: if the count differs, nothing is published.
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { databaseOptions } from "../../src/lib/db-connection";
import { setFuelxPublished } from "../../src/services/admin/fuelx";
import { setListingPublished } from "../../src/services/admin/powertronic";
import { getPublishCheck } from "../../src/services/admin/powertronic-gate";

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const local = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(new URL(url).hostname);
if (!local && !process.argv.includes("--allow-remote")) throw new Error("Refusing to run against a remote database without --allow-remote");
const expected = Number(process.argv[process.argv.indexOf("--expected") + 1]);
if (!process.argv.includes("--expected") || !Number.isInteger(expected)) throw new Error("--expected needs the agreed number of listings");
const db = new PrismaClient({ adapter: new PrismaPg(databaseOptions(url)) });

const WORDING = [
  "confirms the exact fitment for your bike before you order.",
  "confirms the right unit for your motorcycle before you order.",
  "confirms the right unit for your bike before you order.",
];
const reword = (text: string) => WORDING.reduce((s, w) => s.replaceAll(w, w.replace("before you order", "before we supply it")), text);

async function refreshWording(write: boolean) {
  const products = await db.product.findMany({ where: { powertronicListing: { isNot: null }, onespotEditedAt: null }, select: { id: true, shortDescription: true, description: true } });
  let changed = 0;
  for (const p of products) {
    const data = { shortDescription: reword(p.shortDescription), description: reword(p.description) };
    if (data.shortDescription === p.shortDescription && data.description === p.description) continue;
    if (write) await db.product.updateMany({ where: { id: p.id, onespotEditedAt: null, shortDescription: p.shortDescription, description: p.description }, data });
    changed++;
  }
  console.log(`wording ${write ? "updated" : "to update"}: ${changed} of ${products.length} listings`);
}

async function main() {
  const admin = await db.user.findFirst({ where: { role: { in: ["SUPER_ADMIN", "ADMIN"] }, isActive: true }, orderBy: { createdAt: "asc" }, select: { id: true, role: true } }); // the oldest active (Super) Admin
  if (!admin) throw new Error("No admin user to record the publishing under");
  const rows = await db.performanceFitment.findMany({ where: { listingProductId: { not: null } }, select: { id: true, ref: true, productLine: true, listingProduct: { select: { status: true } } } });
  const ready: typeof rows = [];
  for (const r of rows) if ((await getPublishCheck(db, r.id)).ok) ready.push(r);
  const perLine = ready.reduce<Record<string, number>>((a, r) => ({ ...a, [r.productLine]: (a[r.productLine] ?? 0) + 1 }), {});
  console.log(`${local ? "local" : "REMOTE"} database: ${ready.length} listings pass every check`, perLine, `already published: ${ready.filter((r) => r.listingProduct?.status === "PUBLISHED").length}`);
  if (ready.length !== expected) throw new Error(`Expected ${expected}; nothing was published`);
  const dryRun = process.argv.includes("--dry-run");
  await refreshWording(!dryRun);
  if (dryRun) return;
  let published = 0;
  for (const r of ready) {
    const set = r.productLine === "POWERTRONIC" ? setListingPublished : setFuelxPublished;
    const res = await set(db, r.id, { publish: true, note: "Published on the owner's instruction" }, admin);
    if (!res.ok) console.log(`FAILED ${r.ref}: ${res.error}`);
    else if ("changed" in res ? res.changed : res.changes) published++;
  }
  console.log(`published now: ${published}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());