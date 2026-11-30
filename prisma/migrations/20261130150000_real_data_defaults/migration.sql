-- New records are real by default (demo data removed); neutral default announcement
-- AlterTable
ALTER TABLE "Brand" ALTER COLUMN "isSample" SET DEFAULT false;

-- AlterTable
ALTER TABLE "Modification" ALTER COLUMN "isSample" SET DEFAULT false;

-- AlterTable
ALTER TABLE "Review" ALTER COLUMN "isSample" SET DEFAULT false;

-- AlterTable
ALTER TABLE "StoreSetting" ALTER COLUMN "announcement" SET DEFAULT 'Catalogue being updated — message us on WhatsApp for availability and fitment.';


-- Replace the old demo announcement only where it was never customised
UPDATE "StoreSetting" SET "announcement" = 'Catalogue being updated — message us on WhatsApp for availability and fitment.' WHERE "announcement" = 'Demo store — sample products and prices for presentation only.';
