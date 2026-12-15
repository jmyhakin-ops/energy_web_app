-- Global Tenant Login Directory (Auto-Routes Users to Their Isolated Customer Schema)
-- Customers simply open /login, type username + password, and land in their own isolated DB tables!
-- ZERO passwords or sensitive data are stored here.

CREATE TABLE IF NOT EXISTS public.tenant_directory (
  id SERIAL PRIMARY KEY,
  username VARCHAR(80) NOT NULL,
  schema_name VARCHAR(64) NOT NULL,
  station_name VARCHAR(120),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(username, schema_name)
);

CREATE INDEX IF NOT EXISTS idx_tenant_directory_username
  ON public.tenant_directory (lower(username));

ALTER TABLE public.tenant_directory ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='public' AND tablename='tenant_directory' AND policyname='Allow read/write tenant_directory'
  ) THEN
    CREATE POLICY "Allow read/write tenant_directory"
      ON public.tenant_directory
      FOR ALL
      USING (true)
      WITH CHECK (true);
  END IF;
END $$;

GRANT ALL ON public.tenant_directory TO anon, authenticated, service_role;
GRANT USAGE, SELECT ON SEQUENCE public.tenant_directory_id_seq TO anon, authenticated, service_role;

-- Register BOMET RIVAH SERVICE STATION (stn_riva) users automatically
INSERT INTO public.tenant_directory (username, schema_name, station_name, is_active)
SELECT lower(u.username), 'stn_riva', 'BOMET RIVAH SERVICE STATION', u.is_active
FROM "stn_riva".users_new u
ON CONFLICT (username, schema_name) DO UPDATE
SET is_active = EXCLUDED.is_active,
    station_name = EXCLUDED.station_name;
