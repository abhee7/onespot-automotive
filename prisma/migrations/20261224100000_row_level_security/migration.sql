-- Nobody but our own server may read or change these tables. Changes no data and no structure.
--
-- Supabase publishes the tables of the "public" schema on the internet through its Data API, for the roles below. The
-- website never uses that API. Row level security without any policy refuses every row to every role except the owner of
-- the table and roles that may bypass it. Prisma connects as the owner, so the website, the scripts and later migrations
-- work as before. The same holds on Neon, on a local database and in CI, where these roles do not exist.
--
-- A later migration that creates a table must enable it for that table too (tests/supabase-security.test.ts checks this).

DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;

-- The second lock: the public roles also lose the rights Supabase gives them automatically, now and for later tables.
DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM %I', r);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM %I', r);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %I', r);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM %I', r);
    END IF;
  END LOOP;
END $$;
