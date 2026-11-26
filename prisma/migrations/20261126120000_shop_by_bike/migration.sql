-- Shop by Bike: introduce MotorcycleBrand and URL slugs on Motorcycle.
-- Data-preserving: existing `make` values become MotorcycleBrand rows.

-- 1. Brand table
CREATE TABLE "MotorcycleBrand" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "country" TEXT,
    "logoUrl" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MotorcycleBrand_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "MotorcycleBrand_name_key" ON "MotorcycleBrand"("name");
CREATE UNIQUE INDEX "MotorcycleBrand_slug_key" ON "MotorcycleBrand"("slug");
CREATE INDEX "MotorcycleBrand_isActive_sortOrder_idx" ON "MotorcycleBrand"("isActive", "sortOrder");

-- 2. New nullable columns first
ALTER TABLE "Motorcycle"
  ADD COLUMN "brandId" TEXT,
  ADD COLUMN "engineCc" INTEGER,
  ADD COLUMN "imageUrl" TEXT,
  ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "modelSlug" TEXT;

-- 3. Backfill brands from distinct makes
INSERT INTO "MotorcycleBrand" ("id", "name", "slug", "updatedAt")
SELECT
  'mb_' || md5("make"),
  "make",
  trim(both '-' from regexp_replace(lower("make"), '[^a-z0-9]+', '-', 'g')),
  CURRENT_TIMESTAMP
FROM (SELECT DISTINCT "make" FROM "Motorcycle") m;

UPDATE "Motorcycle" mo
SET "brandId"   = 'mb_' || md5(mo."make"),
    "modelSlug" = trim(both '-' from regexp_replace(lower(mo."model"), '[^a-z0-9]+', '-', 'g'));

-- 4. Tighten constraints, drop the old column
ALTER TABLE "Motorcycle" ALTER COLUMN "brandId" SET NOT NULL;
ALTER TABLE "Motorcycle" ALTER COLUMN "modelSlug" SET NOT NULL;

DROP INDEX "Motorcycle_make_idx";
DROP INDEX "Motorcycle_make_model_key";
ALTER TABLE "Motorcycle" DROP COLUMN "make";

CREATE INDEX "Motorcycle_brandId_isActive_idx" ON "Motorcycle"("brandId", "isActive");
CREATE UNIQUE INDEX "Motorcycle_brandId_model_key" ON "Motorcycle"("brandId", "model");
CREATE UNIQUE INDEX "Motorcycle_brandId_modelSlug_key" ON "Motorcycle"("brandId", "modelSlug");

ALTER TABLE "Motorcycle" ADD CONSTRAINT "Motorcycle_brandId_fkey"
  FOREIGN KEY ("brandId") REFERENCES "MotorcycleBrand"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
