-- Customer accounts (Supabase Auth). Additive only: existing customers and orders keep every value.
ALTER TABLE "Customer" ADD COLUMN "authUserId" TEXT;
ALTER TABLE "Order" ADD COLUMN "placedByAccount" BOOLEAN NOT NULL DEFAULT false;
CREATE UNIQUE INDEX "Customer_authUserId_key" ON "Customer"("authUserId");
