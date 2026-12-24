-- Administrators may sign in with a Supabase password. Additive only: existing administrators keep their present password.
ALTER TABLE "User" ADD COLUMN "authUserId" TEXT, ADD COLUMN "authInvitedAt" TIMESTAMP(3);
CREATE UNIQUE INDEX "User_authUserId_key" ON "User"("authUserId");
