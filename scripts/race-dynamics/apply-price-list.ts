// Enters the MRPs of the owner's 2026 price lists as Onespot prices on the PowerTRONIC and FuelX listings.
//   npx tsx --conditions=react-server scripts/race-dynamics/apply-price-list.ts --dry-run [--allow-remote]
// Prices stay unapproved unless --approve is given (owner's approval of these lists: 2026-12-15); only a price equal to the
// list is approved. Nothing is ever published. A listing that already has a different
// price is left alone and reported. Safe to run again. Writes docs/ECU-PRICE-REPORT.md on a local run.
// --official-store-for-missing: a listing whose motorcycle or year is in neither list gets the official Race Dynamics
// store price instead of no price (owner's choice, 2026-12-23). Listings in the lists still get the list price.
import "dotenv/config";
import { readFileSync, writeFileSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { matchPrice, type PriceListRow } from "../../src/lib/ecu/price-list";
import { setFuelxPrice } from "../../src/services/admin/fuelx";
import { setListingPrice } from "../../src/services/admin/powertronic";
import { applySourcePriceAsStart, approveSourcePrices } from "../../src/services/admin/pricing";

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const local = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(new URL(url).hostname);
if (!local && !process.argv.includes("--allow-remote")) throw new Error("Refusing to run against a remote database without --allow-remote");
const dryRun = process.argv.includes("--dry-run");
const approve = process.argv.includes("--approve");
const storeForMissing = process.argv.includes("--official-store-for-missing");
const STORE_NOTE = "Official Race Dynamics store price: this motorcycle or year is not in the 2026 price lists (owner's choice, 2026-12-23)";
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
const ACCESSORIES: [sku: string, price: number][] = [["RD-PT-MAP-SWITCH", 1999], ["RD-PT-QUICKSHIFTER", 13000]];
const inr = (n: number | null) => (n === null ? "none" : `₹${n.toLocaleString("en-IN")}`);

async function main() {
  const list = JSON.parse(readFileSync("data/fuelx-2026-price-list.json", "utf8")) as { rows: PriceListRow[] };
  const admin = await db.user.findFirst({ where: { role: { in: ["SUPER_ADMIN", "ADMIN"] }, isActive: true }, orderBy: { createdAt: "asc" }, select: { id: true, role: true } }); // the oldest active (Super) Admin
  if (!admin) throw new Error("No admin user to record the price changes under");
  const rows = await db.performanceFitment.findMany({
    where: { productLine: { in: ["POWERTRONIC", "FUELX_LITE", "FUELX_PRO_PLUS"] }, listingProductId: { not: null } },
    select: { id: true, ref: true, productLine: true, modelName: true, variant: true, yearLabel: true, years: true, referenceMrp: true, officialMrp: true, manufacturer: { select: { name: true } }, listingProduct: { select: { price: true, priceApproved: true } } },
    orderBy: [{ manufacturer: { name: "asc" } }, { modelName: "asc" }, { yearFrom: "asc" }, { productLine: "asc" }],
  });
  const NAME = { POWERTRONIC: "PowerTRONIC", FUELX_LITE: "FuelX Lite", FUELX_PRO: "FuelX Pro", FUELX_PRO_PLUS: "FuelX Pro+" } as const;
  const label = (r: (typeof rows)[number]) => `${r.ref} | ${NAME[r.productLine]} | ${r.manufacturer.name} ${r.modelName}${r.variant ? `, ${r.variant}` : ""} (${r.yearLabel})`;
  const count = { changed: 0, unchanged: 0, kept: 0, failed: 0 };
  const missing: string[] = [], unclear: string[] = [], differs: string[] = [], byStore: string[] = [], fromStore: string[] = [], perLine: Record<string, number> = {};
  const usedRows = new Set<PriceListRow>();

  for (const r of rows) {
    let price = 0;
    let note = "";
    let inList = true;
    if (r.productLine === "POWERTRONIC") {
      if (r.referenceMrp === null) inList = false;
      else {
        price = r.referenceMrp;
        note = "POWERTRONIC Pricelist 2026 (PDF)";
        if (r.officialMrp !== null && r.officialMrp !== price) differs.push(`| ${label(r)} | ${inr(price)} | ${inr(r.officialMrp)} |`);
      }
    } else {
      const m = matchPrice({ line: r.productLine as "FUELX_LITE", make: r.manufacturer.name, model: r.modelName, variant: r.variant, years: r.years, storePrice: r.officialMrp }, list.rows);
      if (m.kind === "unclear") { unclear.push(`| ${label(r)} | ${m.prices.map(inr).join(" or ")} | ${inr(r.officialMrp)} |`); continue; }
      if (m.kind === "none") inList = false;
      else {
        price = m.price;
        note = `FuelX Price List 2026 (PDF), page ${m.row.page}: ${m.row.make} ${m.row.model} ${m.row.yearsPrinted}`;
        usedRows.add(m.row);
        if (r.officialMrp !== price) differs.push(`| ${label(r)} | ${inr(price)} | ${inr(r.officialMrp)} |`);
        if (m.byStorePrice) byStore.push(`| ${label(r)} | ${m.row.model} ${m.row.yearsPrinted} | ${inr(price)} |`);
      }
    }
    if (!inList) {
      if (!storeForMissing || r.officialMrp === null || r.officialMrp <= 0) { missing.push(`| ${label(r)} | ${inr(r.officialMrp)} |`); continue; }
      price = r.officialMrp;
      note = STORE_NOTE;
      fromStore.push(`| ${label(r)} | ${inr(price)} |`);
    }
    perLine[NAME[r.productLine]] = (perLine[NAME[r.productLine]] ?? 0) + 1;
    const { price: current, priceApproved } = r.listingProduct!;
    if (current === price && (priceApproved || !approve)) { count.unchanged++; continue; }
    if (current > 0 && current !== price) { count.kept++; console.log(`KEPT ${label(r)}: already ${inr(current)}, list says ${inr(price)}`); continue; }
    if (!dryRun) {
      const set = r.productLine === "POWERTRONIC" ? setListingPrice : setFuelxPrice;
      const res = await set(db, r.id, { price, approve, note }, admin);
      if (!res.ok) { count.failed++; console.log(`FAILED ${label(r)}: ${res.error}`); continue; }
    }
    count.changed++;
  }
  for (const [sku, price] of ACCESSORIES) {
    const p = await db.product.findUnique({ where: { sku }, select: { id: true, price: true, sourcePrice: true, priceApproved: true } });
    if (!p || p.sourcePrice !== price) { count.failed++; console.log(`FAILED ${sku}: not found, or its stored list price is not ${inr(price)}`); continue; }
    if (p.price === price && (p.priceApproved || !approve)) { count.unchanged++; continue; }
    if (p.price > 0 && p.price !== price) { count.kept++; console.log(`KEPT ${sku}: already ${inr(p.price)}`); continue; }
    if (!dryRun && approve) {
      const res = await approveSourcePrices([p.id], admin.id, db);
      if (res.skipped.length) { count.failed++; console.log(`FAILED ${sku}: ${res.skipped[0].reason}`); continue; }
    } else if (!dryRun) await applySourcePriceAsStart(p.id, admin.id, db);
    count.changed++;
  }

  const unused = list.rows.filter((r) => !usedRows.has(r)).map((r) => `| ${r.page} | ${r.make} ${r.model} | ${r.yearsPrinted} | ${inr(r.mrpLite)} | ${inr(r.mrpProPlus)} |`);
  console.log(`${dryRun ? "DRY RUN, nothing written" : "Done"} (${local ? "local" : "REMOTE"} database)`, count, "\nListings with a list price:", perLine, `\nNot in the lists: ${missing.length + fromStore.length} (official store price used: ${fromStore.length}, left without a price: ${missing.length}), unclear: ${unclear.length}, different from the official store: ${differs.length}, chosen by store price: ${byStore.length}, list rows not used directly: ${unused.length}`);
  const section = (title: string, text: string, head: string, body: string[]) => `\n## ${title} (${body.length})\n\n${text}\n\n| ${head} |\n|${head.split("|").map(() => "---").join("|")}|\n${body.join("\n")}\n`;
  const md = `# PowerTRONIC and FuelX prices from the 2026 price lists

Generated ${new Date().toISOString().slice(0, 10)} by \`scripts/race-dynamics/apply-price-list.ts\`. Prices are the printed MRPs. ${approve ? "The owner approved them on 2026-12-15." : "They are entered but **not approved**."} This step publishes nothing.

| Product | Listings with a price from the lists |
|---|---|
${Object.entries(perLine).map(([k, v]) => `| ${k} | ${v} |`).join("\n")}
| Accessories (map switch, quickshifter) | ${ACCESSORIES.length} |
${fromStore.length ? section("Official store price: not in the price lists", "These motorcycles or years are not printed in either list. On the owner's instruction (2026-12-23) they use the official Race Dynamics store price.", "Ref | Product | Motorcycle | Price (official store)", fromStore) : ""}${section("No price: not in the price lists", "These motorcycles or years are not printed in either list, so they have no Onespot price. The last column is the official store price, for reference only.", "Ref | Product | Motorcycle | Official store", missing)}${unclear.length ? section("No price: the list is unclear", "More than one printed row could apply.", "Ref | Product | Motorcycle | List prices | Official store", unclear) : ""}${section("List price differs from the official store", "The price list was used.", "Ref | Product | Motorcycle | Price list (used) | Official store", differs)}${section("Two printed rows fitted", "The listing does not state its number of O2 sensors or is sold in several years, and the rows have different prices. The row with the same price as the official store was used.", "Ref | Product | Motorcycle | Printed row used | Price", byStore)}${section("FuelX list rows without a listing of their own", "Either there is no such product on the official store, or another row already gave the same listing its price.", "Page | Printed model | Years | Lite | Pro+", unused)}`;
  if (dryRun || !local) console.log(md.split("\n").slice(12).join("\n"));
  else writeFileSync("docs/ECU-PRICE-REPORT.md", md);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());