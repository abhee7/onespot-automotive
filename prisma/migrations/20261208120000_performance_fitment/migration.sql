-- CreateEnum
CREATE TYPE "FitmentStatus" AS ENUM ('SOURCE_DOCUMENT', 'NEEDS_VERIFICATION', 'OFFICIALLY_VERIFIED', 'DISCONTINUED', 'NOT_CURRENTLY_SUPPORTED');

-- CreateEnum
CREATE TYPE "FitmentSourceType" AS ENUM ('SOURCE_DOCUMENT', 'OFFICIAL_WEBSITE', 'MANUFACTURER_CONFIRMATION', 'MANUAL');

-- AlterEnum
ALTER TYPE "EnquiryType" ADD VALUE 'INSTALLATION';

-- CreateTable
CREATE TABLE "PerformanceFitment" (
    "id" TEXT NOT NULL,
    "ref" TEXT,
    "modelName" TEXT NOT NULL,
    "variant" TEXT,
    "yearLabel" TEXT NOT NULL,
    "yearFrom" INTEGER,
    "yearTo" INTEGER,
    "years" INTEGER[],
    "ecuVersion" TEXT,
    "referenceMrp" INTEGER,
    "mrpConfirmedAt" TIMESTAMP(3),
    "onespotPrice" INTEGER,
    "priceApproved" BOOLEAN NOT NULL DEFAULT false,
    "status" "FitmentStatus" NOT NULL DEFAULT 'NEEDS_VERIFICATION',
    "sourceType" "FitmentSourceType" NOT NULL DEFAULT 'SOURCE_DOCUMENT',
    "sourceRef" TEXT,
    "sourceUrl" TEXT,
    "lastVerifiedAt" TIMESTAMP(3),
    "adminNotes" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "dedupeKey" TEXT NOT NULL,
    "onespotEditedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "productId" TEXT NOT NULL,
    "manufacturerId" TEXT NOT NULL,
    "motorcycleId" TEXT,
    "verifiedById" TEXT,

    CONSTRAINT "PerformanceFitment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PerformanceFitmentChange" (
    "id" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "oldValue" TEXT,
    "newValue" TEXT,
    "note" TEXT,
    "batchId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fitmentId" TEXT NOT NULL,
    "userId" TEXT,

    CONSTRAINT "PerformanceFitmentChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PerformanceFitment_productId_manufacturerId_idx" ON "PerformanceFitment"("productId", "manufacturerId");

-- CreateIndex
CREATE INDEX "PerformanceFitment_motorcycleId_idx" ON "PerformanceFitment"("motorcycleId");

-- CreateIndex
CREATE INDEX "PerformanceFitment_status_idx" ON "PerformanceFitment"("status");

-- CreateIndex
CREATE UNIQUE INDEX "PerformanceFitment_productId_dedupeKey_key" ON "PerformanceFitment"("productId", "dedupeKey");

-- CreateIndex
CREATE INDEX "PerformanceFitmentChange_fitmentId_createdAt_idx" ON "PerformanceFitmentChange"("fitmentId", "createdAt");

-- AddForeignKey
ALTER TABLE "PerformanceFitment" ADD CONSTRAINT "PerformanceFitment_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PerformanceFitment" ADD CONSTRAINT "PerformanceFitment_manufacturerId_fkey" FOREIGN KEY ("manufacturerId") REFERENCES "MotorcycleBrand"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PerformanceFitment" ADD CONSTRAINT "PerformanceFitment_motorcycleId_fkey" FOREIGN KEY ("motorcycleId") REFERENCES "Motorcycle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PerformanceFitment" ADD CONSTRAINT "PerformanceFitment_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PerformanceFitmentChange" ADD CONSTRAINT "PerformanceFitmentChange_fitmentId_fkey" FOREIGN KEY ("fitmentId") REFERENCES "PerformanceFitment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PerformanceFitmentChange" ADD CONSTRAINT "PerformanceFitmentChange_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

