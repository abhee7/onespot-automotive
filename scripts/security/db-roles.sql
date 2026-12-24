-- ============================================================================================================
-- PROPOSAL, NOT RUN BY ANYTHING. Review it, then run it by hand as the database owner, once.
-- A least-privilege login for the running website ("onespot_app"), separate from the owner role that runs migrations.
-- ============================================================================================================
--
-- Why: today the website connects as the owner of every table, so a bug that lets someone run SQL could also drop
-- tables, rewrite logs or switch off the audit-log trigger. With this role the website can only do what its code does.
--
-- How the grants were derived (2026-12-22, checked again 2026-12-24): every Prisma call in src/ (db.<model>.<operation>, nested writes such as
-- order.items.create, and the raw SQL in rate-limit.ts, inventory.ts, pricing.ts, stock.ts and services/admin/security.ts).
-- Re-check when new code writes to a table this file does not allow: the website then fails with "permission denied".
-- Deletes that happen through ON DELETE CASCADE / SET NULL need no grant: Postgres runs them as the table owner.
-- Ids are text, so the only sequence is the one for order numbers.
--
-- BYPASSRLS: since the migration 20261224100000_row_level_security every table refuses each row to anyone but its owner.
-- There are no policies, because the website itself decides who sees what. This role therefore needs BYPASSRLS, and its
-- limits come from the grants below. Without it every page would be empty.
--
-- Supabase notes:
--  * Run it as the "postgres" user, through the session pooler (port 5432) or the SQL editor. The database is "postgres".
--  * The login name through the poolers is onespot_app.<project ref>.
--
-- Neon notes:
--  * Create the role here, not in the Neon console: roles made in the console join neon_superuser and get far more.
--  * Run it on the direct (unpooled) connection as the owner role (the one in DATABASE_URL_UNPOOLED today).
--  * After it works, put the onespot_app login in Vercel's DATABASE_URL (pooled host, sslmode=require or verify-full)
--    and keep DATABASE_URL_UNPOOLED on the owner role, because `prisma migrate deploy` must create and alter tables.
--  * Each new migration that adds a table needs a matching GRANT; the DEFAULT PRIVILEGES line below only covers SELECT.
--  * Neon branches copy roles and grants, so a preview branch behaves the same.
--
-- Replace the password with a long random value (never commit it). Wrap in a transaction so a typo changes nothing.

BEGIN;

CREATE ROLE onespot_app LOGIN PASSWORD 'CHANGE-ME-long-random-value' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION BYPASSRLS;
GRANT CONNECT ON DATABASE neondb TO onespot_app;                 -- database name: as in your connection string
GRANT USAGE ON SCHEMA public TO onespot_app;
REVOKE CREATE ON SCHEMA public FROM onespot_app;

-- ── Logs: added to and read, never changed or removed ────────────────────────────────────────────────────────
GRANT SELECT, INSERT ON "AuditLog", "PriceChangeLog", "InventoryLog", "ImportLog", "PerformanceFitmentChange" TO onespot_app;

-- ── Accounts and sign-in ─────────────────────────────────────────────────────────────────────────────────────
-- Accounts are created and read; only these columns are ever changed (name, email and id never are).
-- UPDATE on a column also allows the SELECT ... FOR UPDATE that protects the last Super Admin.
GRANT SELECT, INSERT ON "User" TO onespot_app;
GRANT UPDATE ("passwordHash", "passwordChangedAt", "role", "isActive", "lastLoginAt", "updatedAt",
              "mfaSecret", "mfaPendingSecret", "mfaEnabledAt", "mfaLastStep", "authUserId", "authInvitedAt") ON "User" TO onespot_app;
GRANT SELECT, INSERT, UPDATE ON "AdminSession" TO onespot_app;                 -- sessions are revoked, never deleted
GRANT SELECT, INSERT, UPDATE, DELETE ON "MfaRecoveryCode", "PasswordResetToken" TO onespot_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON "RateLimit" TO onespot_app;            -- INSERT ... ON CONFLICT DO UPDATE, cleanup

-- ── Catalogue, edited in the admin ───────────────────────────────────────────────────────────────────────────
GRANT SELECT, INSERT, UPDATE, DELETE ON
  "Category", "Brand", "Product", "ProductVariant", "ProductImage", "MotorcycleBrand", "Motorcycle", "Compatibility",
  "MediaAsset", "Modification", "Review", "Enquiry"
TO onespot_app;
GRANT SELECT, INSERT, DELETE ON "ModificationImage" TO onespot_app;             -- replaced, never edited

-- ── Supplier catalogue import and ECU fitments ───────────────────────────────────────────────────────────────
GRANT SELECT, INSERT, UPDATE ON "CatalogueSource", "SourceProduct", "ImportBatch", "PerformanceFitment" TO onespot_app;
GRANT SELECT, INSERT ON "FitmentEvidence" TO onespot_app;

-- ── Shop: orders and customers are never deleted by the website ──────────────────────────────────────────────
GRANT SELECT, INSERT, UPDATE ON "Customer", "Order", "StoreSetting" TO onespot_app;
GRANT SELECT, INSERT ON "OrderItem", "Address" TO onespot_app;
GRANT SELECT, INSERT, UPDATE ON "Complaint" TO onespot_app;                    -- problem reports are never deleted
GRANT SELECT, INSERT ON "ComplaintEvidence", "ComplaintNote" TO onespot_app;
GRANT USAGE ON SEQUENCE "order_number_seq" TO onespot_app;                     -- nextval() for order numbers
-- "Cart" and "CartItem" are not used by the code: no grant.

-- New tables made by the owner later are readable at once; anything more must be granted on purpose.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO onespot_app;

COMMIT;

-- Check afterwards, connected as onespot_app (each should fail with "permission denied"):
--   DELETE FROM "AuditLog";      UPDATE "User" SET "email" = 'x' WHERE false;      DROP TABLE "Order";
-- Undo: GRANT onespot_app TO CURRENT_USER; REASSIGN OWNED BY onespot_app TO <owner>; DROP OWNED BY onespot_app; DROP ROLE onespot_app;
