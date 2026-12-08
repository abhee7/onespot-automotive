-- CreateEnum
CREATE TYPE "EcuGenerationStatus" AS ENUM ('V3_VERIFIED', 'V4_VERIFIED', 'MULTIPLE_VERSIONS', 'NEEDS_MANUFACTURER_CONFIRMATION', 'NOT_FOUND_ON_OFFICIAL_SITE');

-- CreateEnum
CREATE TYPE "MrpVerification" AS ENUM ('PDF_ONLY', 'MATCHES_OFFICIAL', 'DIFFERS_FROM_OFFICIAL');

-- CreateEnum
CREATE TYPE "ImageMatchStatus" AS ENUM ('EXACT_BIKE_PHOTO', 'GALLERY_PHOTO', 'GENERIC_GENERATION_PHOTO', 'IMAGE_NOT_FOUND');

-- AlterTable
ALTER TABLE "PerformanceFitment" DROP COLUMN "ecuVersion",
DROP COLUMN "onespotPrice",
DROP COLUMN "priceApproved",
ADD COLUMN     "currency" TEXT NOT NULL DEFAULT 'INR',
ADD COLUMN     "discrepancyNotes" TEXT,
ADD COLUMN     "generationCheckedAt" TIMESTAMP(3),
ADD COLUMN     "generationNotes" TEXT,
ADD COLUMN     "generationSourceUrls" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "generationStatus" "EcuGenerationStatus" NOT NULL DEFAULT 'NEEDS_MANUFACTURER_CONFIRMATION',
ADD COLUMN     "imageMatchStatus" "ImageMatchStatus",
ADD COLUMN     "listingProductId" TEXT,
ADD COLUMN     "mrpVerification" "MrpVerification" NOT NULL DEFAULT 'PDF_ONLY',
ADD COLUMN     "officialMrp" INTEGER,
ADD COLUMN     "officialProductUrl" TEXT,
ADD COLUMN     "pdfFile" TEXT,
ADD COLUMN     "pdfPage" INTEGER,
ADD COLUMN     "priceExtractedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "ProductImage" ADD COLUMN     "ecuGeneration" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "PerformanceFitment_listingProductId_key" ON "PerformanceFitment"("listingProductId");

-- AddForeignKey
ALTER TABLE "PerformanceFitment" ADD CONSTRAINT "PerformanceFitment_listingProductId_fkey" FOREIGN KEY ("listingProductId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;
