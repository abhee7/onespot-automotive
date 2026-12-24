/**
 * Remove seeded DEMO data safely (flag-based only).
 *
 *   npx tsx scripts/cleanup-demo.ts            # dry run — prints what would be removed
 *   npx tsx scripts/cleanup-demo.ts --apply    # deletes, in one transaction
 *   (a database that is not on this computer also needs --allow-remote)
 *
 * Selection rules (never by name/guess):
 *   - Customer.isSample, Enquiry.isSample, Review.isSample, Product.isSample, Brand.isSample, Modification.isSample
 *   - Orders belonging to sample customers
 *   - MediaAsset rows with provider = "external" in the demo folders (products / modifications / gallery)
 * Preserved: users, store settings, categories, motorcycle brands/models, real ("brands we deal in") brands,
 * any non-sample customer/order/enquiry. Order lines of real orders keep their name/SKU/price snapshot
 * (OrderItem.productId is SET NULL by the schema).
 * Always take a pg_dump backup first (see docs/DEMO_DATA_CLEANUP.md).
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { databaseOptions } from "../src/lib/db-connection";
import { cliDatabase } from "./security/db-target";

const APPLY = process.argv.includes("--apply");
const target = cliDatabase();
if (APPLY && !target.isLocal && !process.argv.includes("--allow-remote")) {
  console.error(`Refusing to delete on ${target.host}, which is not this computer. Take a backup, then add --allow-remote.`);
  process.exit(2);
}
const db = new PrismaClient({ adapter: new PrismaPg(databaseOptions(target.url)) });

const DEMO_MEDIA_FOLDERS = ["products", "modifications", "gallery"];

async function plan() {
  const sampleCustomers = await db.customer.findMany({ where: { isSample: true }, select: { id: true } });
  const sampleCustomerIds = sampleCustomers.map((c) => c.id);
  const [orders, enquiries, reviews, products, brands, modifications, media, realOrderLinesToDemo] = await Promise.all([
    db.order.count({ where: { customerId: { in: sampleCustomerIds } } }),
    db.enquiry.count({ where: { isSample: true } }),
    db.review.count({ where: { isSample: true } }),
    db.product.count({ where: { isSample: true } }),
    db.brand.count({ where: { isSample: true } }),
    db.modification.count({ where: { isSample: true } }),
    db.mediaAsset.count({ where: { provider: "external", folder: { in: DEMO_MEDIA_FOLDERS } } }),
    db.orderItem.count({ where: { product: { isSample: true }, order: { customer: { isSample: false } } } }),
  ]);
  return { sampleCustomerIds, counts: { customers: sampleCustomerIds.length, orders, enquiries, reviews, products, brands, modifications, media, realOrderLinesToDemo } };
}

async function main() {
  const host = target.host;
  const { sampleCustomerIds, counts } = await plan();
  console.log(`Target database host: ${host}`);
  console.log(`Mode: ${APPLY ? "APPLY" : "DRY RUN"}`);
  console.table(counts);
  if (counts.realOrderLinesToDemo > 0) {
    console.log(`Note: ${counts.realOrderLinesToDemo} line(s) on NON-sample orders reference demo products; they keep their snapshot and lose the product link.`);
  }
  if (!APPLY) {
    console.log("Dry run only. Re-run with --apply to delete.");
    return;
  }

  const result = await db.$transaction(
    async (tx) => {
      // problem reports on sample orders first: they block deleting the order (their evidence rows cascade; any files
      // stored for them stay in private storage under onespot-private/complaints and can be removed there)
      await tx.complaint.deleteMany({ where: { order: { customerId: { in: sampleCustomerIds } } } });
      const orders = await tx.order.deleteMany({ where: { customerId: { in: sampleCustomerIds } } }); // items cascade
      const enquiries = await tx.enquiry.deleteMany({ where: { isSample: true } });
      const customers = await tx.customer.deleteMany({ where: { isSample: true } }); // addresses cascade
      const reviews = await tx.review.deleteMany({ where: { isSample: true } });
      const products = await tx.product.deleteMany({ where: { isSample: true } }); // images, fitment, logs, cart items cascade
      const brands = await tx.brand.deleteMany({ where: { isSample: true, products: { none: {} } } });
      const modifications = await tx.modification.deleteMany({ where: { isSample: true } }); // images cascade
      const media = await tx.mediaAsset.deleteMany({ where: { provider: "external", folder: { in: DEMO_MEDIA_FOLDERS } } });
      return {
        orders: orders.count,
        enquiries: enquiries.count,
        customers: customers.count,
        reviews: reviews.count,
        products: products.count,
        brands: brands.count,
        modifications: modifications.count,
        media: media.count,
      };
    },
    { timeout: 60_000 },
  );
  console.log("Deleted:");
  console.table(result);
  const remaining = {
    products: await db.product.count(),
    brands: await db.brand.count(),
    customers: await db.customer.count(),
    orders: await db.order.count(),
    enquiries: await db.enquiry.count(),
    reviews: await db.review.count(),
    modifications: await db.modification.count(),
    media: await db.mediaAsset.count(),
    categories: await db.category.count(),
    motorcycles: await db.motorcycle.count(),
    users: await db.user.count(),
  };
  console.log("Remaining:");
  console.table(remaining);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
