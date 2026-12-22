-- CreateEnum
CREATE TYPE "PerformanceProductLine" AS ENUM ('POWERTRONIC', 'FUELX_LITE', 'FUELX_PRO', 'FUELX_PRO_PLUS');

-- CreateEnum
CREATE TYPE "FitmentEvidenceKind" AS ENUM ('INSTALLATION_MANUAL', 'PRODUCT_PAGE', 'CALIBRATION_MAP', 'MANUFACTURER_CONFIRMATION', 'OWNER_PDF', 'UNVERIFIED');

-- DropForeignKey
ALTER TABLE "PerformanceFitment" DROP CONSTRAINT "PerformanceFitment_productId_fkey";

-- AlterTable
ALTER TABLE "Category" ADD COLUMN     "parentId" TEXT;

-- AlterTable
ALTER TABLE "Compatibility" ADD COLUMN     "years" INTEGER[] DEFAULT ARRAY[]::INTEGER[];

-- AlterTable
ALTER TABLE "PerformanceFitment" ADD COLUMN     "productLine" "PerformanceProductLine" NOT NULL DEFAULT 'POWERTRONIC',
ADD COLUMN     "sourceRecordId" TEXT;

-- AlterTable
ALTER TABLE "ProductImage" ADD COLUMN     "bytes" INTEGER,
ADD COLUMN     "contentHash" TEXT,
ADD COLUMN     "format" TEXT;

-- CreateTable
CREATE TABLE "FitmentEvidence" (
    "id" TEXT NOT NULL,
    "kind" "FitmentEvidenceKind" NOT NULL,
    "url" TEXT,
    "title" TEXT,
    "quote" TEXT,
    "generation" TEXT,
    "yearsText" TEXT,
    "checkedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fitmentId" TEXT NOT NULL,
    "checkedById" TEXT,

    CONSTRAINT "FitmentEvidence_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FitmentEvidence_fitmentId_kind_idx" ON "FitmentEvidence"("fitmentId", "kind");

-- CreateIndex
CREATE INDEX "Category_parentId_sortOrder_idx" ON "Category"("parentId", "sortOrder");

-- CreateIndex
CREATE INDEX "PerformanceFitment_productLine_isActive_idx" ON "PerformanceFitment"("productLine", "isActive");

-- CreateIndex
CREATE INDEX "PerformanceFitment_sourceRecordId_idx" ON "PerformanceFitment"("sourceRecordId");

-- CreateIndex
CREATE INDEX "ProductImage_contentHash_idx" ON "ProductImage"("contentHash");

-- CreateIndex
CREATE INDEX "ProductImage_sourceUrl_idx" ON "ProductImage"("sourceUrl");

-- AddForeignKey
ALTER TABLE "Category" ADD CONSTRAINT "Category_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PerformanceFitment" ADD CONSTRAINT "PerformanceFitment_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PerformanceFitment" ADD CONSTRAINT "PerformanceFitment_sourceRecordId_fkey" FOREIGN KEY ("sourceRecordId") REFERENCES "SourceProduct"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FitmentEvidence" ADD CONSTRAINT "FitmentEvidence_fitmentId_fkey" FOREIGN KEY ("fitmentId") REFERENCES "PerformanceFitment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FitmentEvidence" ADD CONSTRAINT "FitmentEvidence_checkedById_fkey" FOREIGN KEY ("checkedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
