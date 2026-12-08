-- CreateEnum
CREATE TYPE "ProductImageType" AS ENUM ('PRODUCT', 'CONNECTOR_HARNESS', 'INSTALLATION', 'KIT', 'PACKAGING', 'GALLERY');

-- AlterTable
ALTER TABLE "ProductImage" ADD COLUMN     "imageType" "ProductImageType",
ADD COLUMN     "permissionNote" TEXT,
ADD COLUMN     "permissionUpdatedAt" TIMESTAMP(3),
ADD COLUMN     "sourcePageUrl" TEXT;
