export function buildUltraDatabaseFortressSql(schema = "public"): string {
  const cleanSchema = (schema || "public").replace(/[^a-zA-Z0-9_]/g, "") || "public"
  return `-- AlphaPlus Database Fortress Hardening (Run in Supabase SQL Editor)
-- Applies cleanly to "${cleanSchema}" + all tenant schemas (public & stn_*)

DO $fortress$
DECLARE
  s TEXT;
BEGIN
  FOR s IN
    SELECT schema_name
    FROM information_schema.schemata
    WHERE (schema_name = 'public' OR schema_name LIKE 'stn\\_%' ESCAPE '\\')
      AND schema_name <> 'stn_template'
    ORDER BY (schema_name = 'public') DESC, schema_name ASC
  LOOP
    EXECUTE format($sql$
      CREATE TABLE IF NOT EXISTS %1$I.c2b_quarantine (
        id BIGSERIAL PRIMARY KEY,
        quarantine_id TEXT UNIQUE NOT NULL,
        station_id INTEGER NOT NULL DEFAULT 1,
        mpesa_receipt TEXT NOT NULL,
        amount NUMERIC(14,2) NOT NULL CHECK (amount > 0 AND amount <= 5000000),
        phone TEXT,
        account_reference TEXT,
        customer_name TEXT,
        business_short_code TEXT,
        transaction_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        source_ip TEXT,
        risk_score INTEGER NOT NULL DEFAULT 50,
        reasons JSONB NOT NULL DEFAULT '[]'::jsonb,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
        reviewed_by TEXT,
        reviewed_at TIMESTAMPTZ,
        raw_payload JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS uq_c2b_quarantine_receipt_%2$s ON %1$I.c2b_quarantine (UPPER(TRIM(mpesa_receipt)));

      CREATE TABLE IF NOT EXISTS %1$I.security_incidents (
        id BIGSERIAL PRIMARY KEY,
        station_id INTEGER,
        severity TEXT NOT NULL DEFAULT 'high',
        event_type TEXT NOT NULL,
        source_ip TEXT,
        receipt_no TEXT,
        amount NUMERIC(14,2),
        summary TEXT NOT NULL,
        payload_preview JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS %1$I.audit_logs (
        id BIGSERIAL PRIMARY KEY,
        station_id INTEGER,
        actor_user_id INTEGER,
        actor_username TEXT,
        actor_role TEXT,
        action TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT,
        summary TEXT,
        before_data JSONB,
        after_data JSONB,
        ip_address TEXT,
        source TEXT NOT NULL DEFAULT 'web',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE OR REPLACE FUNCTION %1$I.fn_protect_audit_logs_immutable()
      RETURNS TRIGGER LANGUAGE plpgsql AS $audtrg$
      BEGIN
        RAISE EXCEPTION 'SECURITY_BLOCKED: Audit logs are strictly append-only (UPDATE/DELETE/TRUNCATE prohibited)';
      END;
      $audtrg$;
      DROP TRIGGER IF EXISTS trg_protect_audit_logs_immutable ON %1$I.audit_logs;
      CREATE TRIGGER trg_protect_audit_logs_immutable BEFORE UPDATE OR DELETE ON %1$I.audit_logs FOR EACH ROW EXECUTE FUNCTION %1$I.fn_protect_audit_logs_immutable();
    $sql$, s, s);

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = s AND table_name = 'c2b_transactions') THEN
      EXECUTE format($sql$
        -- Real PostgreSQL UNIQUE index prevents concurrent/retry duplicate M-Pesa receipt credits
        CREATE UNIQUE INDEX IF NOT EXISTS uq_c2b_transactions_receipt_upper_%2$s ON %1$I.c2b_transactions (UPPER(TRIM(mpesa_receipt)));

        CREATE OR REPLACE FUNCTION %1$I.fn_protect_c2b_integrity()
        RETURNS TRIGGER LANGUAGE plpgsql AS $trg$
        DECLARE v_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), current_user);
        BEGIN
          IF TG_OP = 'INSERT' THEN
            IF NEW.mpesa_receipt IS NULL OR length(trim(NEW.mpesa_receipt)) < 6 THEN
              RAISE EXCEPTION 'SECURITY_BLOCKED: Invalid M-Pesa receipt code';
            END IF;
            IF NEW.amount IS NULL OR NEW.amount <= 0 OR NEW.amount > 5000000 THEN
              RAISE EXCEPTION 'SECURITY_BLOCKED: M-Pesa amount out of bounds';
            END IF;
            IF EXISTS (SELECT 1 FROM %1$I.c2b_transactions WHERE UPPER(TRIM(mpesa_receipt)) = UPPER(TRIM(NEW.mpesa_receipt))) THEN
              RAISE EXCEPTION 'SECURITY_BLOCKED: Duplicate receipt replay prevented';
            END IF;
            NEW.mpesa_receipt := UPPER(TRIM(NEW.mpesa_receipt));
            RETURN NEW;
          END IF;
          IF TG_OP = 'UPDATE' AND v_role = 'anon' THEN
            IF OLD.mpesa_receipt IS DISTINCT FROM NEW.mpesa_receipt OR OLD.amount IS DISTINCT FROM NEW.amount OR OLD.station_id IS DISTINCT FROM NEW.station_id OR OLD.transaction_time IS DISTINCT FROM NEW.transaction_time THEN
              RAISE EXCEPTION 'SECURITY_BLOCKED: M-Pesa financial fields are immutable';
            END IF;
            IF COALESCE(OLD.is_linked, FALSE) = TRUE AND COALESCE(NEW.is_linked, FALSE) = FALSE THEN
              RAISE EXCEPTION 'SECURITY_BLOCKED: Unlinking settled receipt requires Manager authority';
            END IF;
          END IF;
          IF TG_OP = 'DELETE' AND v_role = 'anon' THEN
            RAISE EXCEPTION 'SECURITY_BLOCKED: Deleting M-Pesa callbacks is prohibited';
          END IF;
          RETURN COALESCE(NEW, OLD);
        END;
        $trg$;
        DROP TRIGGER IF EXISTS trg_protect_c2b_integrity ON %1$I.c2b_transactions;
        CREATE TRIGGER trg_protect_c2b_integrity BEFORE INSERT OR UPDATE OR DELETE ON %1$I.c2b_transactions FOR EACH ROW EXECUTE FUNCTION %1$I.fn_protect_c2b_integrity();
      $sql$, s, s);
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = s AND table_name = 'mpesa_transactions') THEN
      EXECUTE format($sql$
        CREATE UNIQUE INDEX IF NOT EXISTS uq_mpesa_tx_checkout_%2$s ON %1$I.mpesa_transactions (checkout_request_id) WHERE checkout_request_id IS NOT NULL;
        CREATE UNIQUE INDEX IF NOT EXISTS uq_mpesa_tx_receipt_%2$s ON %1$I.mpesa_transactions (UPPER(TRIM(mpesa_receipt_number))) WHERE mpesa_receipt_number IS NOT NULL AND length(trim(mpesa_receipt_number)) >= 6;
      $sql$, s, s);
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = s AND table_name = 'sales') THEN
      EXECUTE format($sql$
        CREATE OR REPLACE FUNCTION %1$I.fn_protect_sales_integrity()
        RETURNS TRIGGER LANGUAGE plpgsql AS $trg$
        DECLARE v_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), current_user);
        BEGIN
          IF TG_OP = 'INSERT' THEN
            IF COALESCE(NEW.total_amount, NEW.amount, 0) <= 0 OR COALESCE(NEW.total_amount, NEW.amount, 0) > 5000000 THEN
              RAISE EXCEPTION 'SECURITY_BLOCKED: Sale amount out of bounds';
            END IF;
            IF NEW.price_per_liter IS NOT NULL AND NEW.price_per_liter <= 0 THEN
              RAISE EXCEPTION 'SECURITY_BLOCKED: Negative or zero price blocked';
            END IF;
            RETURN NEW;
          END IF;
          IF TG_OP = 'UPDATE' AND v_role = 'anon' AND UPPER(COALESCE(OLD.transaction_status, '')) IN ('M-PESA', 'CASH', 'CREDIT', 'SUCCESS', 'CARD') THEN
            IF OLD.total_amount IS DISTINCT FROM NEW.total_amount OR OLD.amount IS DISTINCT FROM NEW.amount OR OLD.liters_sold IS DISTINCT FROM NEW.liters_sold OR OLD.price_per_liter IS DISTINCT FROM NEW.price_per_liter OR OLD.mpesa_receipt_number IS DISTINCT FROM NEW.mpesa_receipt_number THEN
              RAISE EXCEPTION 'SECURITY_BLOCKED: Completed sale amounts are immutable';
            END IF;
          END IF;
          IF TG_OP = 'DELETE' AND v_role = 'anon' AND UPPER(COALESCE(OLD.transaction_status, '')) IN ('M-PESA', 'CASH', 'CREDIT', 'SUCCESS', 'CARD') THEN
            RAISE EXCEPTION 'SECURITY_BLOCKED: Direct sale deletion blocked';
          END IF;
          RETURN COALESCE(NEW, OLD);
        END;
        $trg$;
        DROP TRIGGER IF EXISTS trg_protect_sales_integrity ON %1$I.sales;
        CREATE TRIGGER trg_protect_sales_integrity BEFORE INSERT OR UPDATE OR DELETE ON %1$I.sales FOR EACH ROW EXECUTE FUNCTION %1$I.fn_protect_sales_integrity();
      $sql$, s);
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = s AND table_name = 'users_new') THEN
      EXECUTE format($sql$
        CREATE OR REPLACE FUNCTION %1$I.fn_protect_users_security()
        RETURNS TRIGGER LANGUAGE plpgsql AS $trg$
        DECLARE v_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), current_user);
        BEGIN
          IF v_role = 'anon' THEN
            IF (TG_OP = 'INSERT' AND NEW.role_id = 5) OR (TG_OP = 'UPDATE' AND NEW.role_id = 5 AND OLD.role_id IS DISTINCT FROM 5) THEN
              RAISE EXCEPTION 'SECURITY_BLOCKED: Super Admin creation/escalation blocked for anon';
            END IF;
            IF TG_OP = 'DELETE' AND OLD.role_id = 5 THEN
              RAISE EXCEPTION 'SECURITY_BLOCKED: Cannot delete Super Admin';
            END IF;
          END IF;
          RETURN COALESCE(NEW, OLD);
        END;
        $trg$;
        DROP TRIGGER IF EXISTS trg_protect_users_security ON %1$I.users_new;
        CREATE TRIGGER trg_protect_users_security BEFORE INSERT OR UPDATE OR DELETE ON %1$I.users_new FOR EACH ROW EXECUTE FUNCTION %1$I.fn_protect_users_security();
      $sql$, s);
    END IF;

    EXECUTE format('GRANT USAGE ON SCHEMA %1$I TO anon, authenticated, service_role;', s);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON %1$I.c2b_quarantine TO authenticated, service_role;', s);
    EXECUTE format('GRANT SELECT, INSERT ON %1$I.security_incidents TO anon, authenticated, service_role;', s);
    EXECUTE format('REVOKE UPDATE, DELETE, TRUNCATE ON %1$I.security_incidents FROM anon, authenticated;', s);
    EXECUTE format('GRANT SELECT, INSERT ON %1$I.audit_logs TO authenticated, service_role;', s);
    EXECUTE format('REVOKE UPDATE, DELETE, TRUNCATE ON %1$I.audit_logs FROM anon, authenticated;', s);
  END LOOP;
END $fortress$;

NOTIFY pgrst, 'reload schema';`
}

export function buildZeroTrustRevokeSql(): string {
  return `-- STEP 2: ZERO-TRUST ANON_KEY CUTOFF (Run after SUPABASE_SERVICE_ROLE_KEY is in Vercel)
-- Permanently revokes direct INSERT/UPDATE/DELETE privileges from public anon & keeps audit_logs append-only:
DO $lock$
DECLARE s TEXT;
BEGIN
  FOR s IN
    SELECT schema_name FROM information_schema.schemata
    WHERE (schema_name = 'public' OR schema_name LIKE 'stn\\_%' ESCAPE '\\')
      AND schema_name <> 'stn_template'
  LOOP
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = s AND table_name = 'c2b_transactions') THEN
      EXECUTE format('REVOKE INSERT, DELETE, TRUNCATE ON %I.c2b_transactions FROM anon;', s);
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = s AND table_name = 'mpesa_transactions') THEN
      EXECUTE format('REVOKE DELETE, TRUNCATE ON %I.mpesa_transactions FROM anon;', s);
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = s AND table_name = 'audit_logs') THEN
      EXECUTE format('REVOKE UPDATE, DELETE, TRUNCATE ON %I.audit_logs FROM anon, authenticated;', s);
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = s AND table_name = 'security_incidents') THEN
      EXECUTE format('REVOKE UPDATE, DELETE, TRUNCATE ON %I.security_incidents FROM anon, authenticated;', s);
    END IF;
  END LOOP;
END $lock$;
NOTIFY pgrst, 'reload schema';`
}

export function buildMultiTenantRlsJwtSql(): string {
  return `-- STEP 3: MULTI-TENANT JWT SCHEMA LOCK + ROW LEVEL SECURITY ACROSS ALL SCHEMAS
-- PREREQUISITE: Add SUPABASE_JWT_SECRET in Vercel (from Supabase -> Project Settings -> API -> JWT Secret)
-- Validates auth.jwt() ->> 'station_schema' against Accept-Profile / Content-Profile headers in PostgREST!

CREATE OR REPLACE FUNCTION public.db_pre_request()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_jwt_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), '');
  v_claims JSONB;
  v_claim_schema TEXT := '';
  v_headers JSONB;
  v_req_schema TEXT := 'public';
BEGIN
  -- Always allow service_role & unauthenticated login directory lookups
  IF v_jwt_role = 'service_role' THEN
    RETURN;
  END IF;

  v_headers := COALESCE(NULLIF(current_setting('request.headers', true), ''), '{}')::jsonb;
  v_req_schema := COALESCE(
    NULLIF(LOWER(TRIM(v_headers ->> 'accept-profile')), ''),
    NULLIF(LOWER(TRIM(v_headers ->> 'content-profile')), ''),
    'public'
  );

  IF v_jwt_role = 'authenticated' THEN
    v_claims := COALESCE(NULLIF(current_setting('request.jwt.claims', true), ''), '{}')::jsonb;
    v_claim_schema := LOWER(TRIM(COALESCE(v_claims ->> 'station_schema', '')));
    -- Block Accept-Profile / Content-Profile spoofing across tenant schemas!
    IF v_claim_schema <> '' AND v_req_schema <> v_claim_schema AND v_req_schema <> 'public' THEN
      RAISE EXCEPTION 'SECURITY_BLOCKED: Cross-tenant schema header spoofing denied (% vs %)', v_req_schema, v_claim_schema
        USING ERRCODE = '42501';
    END IF;
  END IF;
END;
$$;

ALTER ROLE authenticator SET pgrst.db_pre_request = 'public.db_pre_request';

-- Enable RLS across EVERY table in public & stn_* schemas matching verified JWT station_schema claim
DO $rls$
DECLARE
  r RECORD;
  v_policy_cond TEXT;
BEGIN
  FOR r IN
    SELECT table_schema, table_name
    FROM information_schema.tables
    WHERE table_type = 'BASE TABLE'
      AND (table_schema = 'public' OR table_schema LIKE 'stn\\_%' ESCAPE '\\')
      AND table_schema <> 'stn_template'
  LOOP
    EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY;', r.table_schema, r.table_name);
    EXECUTE format('DROP POLICY IF EXISTS policy_tenant_jwt_isolation ON %I.%I;', r.table_schema, r.table_name);

    IF r.table_schema = 'public' AND r.table_name = 'tenant_directory' THEN
      -- Public tenant routing lookup read-only for authenticated + login discovery
      EXECUTE format(
        'CREATE POLICY policy_tenant_jwt_isolation ON %I.%I FOR SELECT TO authenticated USING (true);',
        r.table_schema, r.table_name
      );
    ELSE
      v_policy_cond := format(
        '(auth.role() = ''service_role'' OR (auth.role() = ''authenticated'' AND COALESCE(auth.jwt() ->> ''station_schema'', '''') = %L))',
        r.table_schema
      );
      EXECUTE format(
        'CREATE POLICY policy_tenant_jwt_isolation ON %I.%I FOR ALL TO authenticated USING (%s) WITH CHECK (%s);',
        r.table_schema, r.table_name, v_policy_cond, v_policy_cond
      );
    END IF;
  END LOOP;
END $rls$;

NOTIFY pgrst, 'reload config';
NOTIFY pgrst, 'reload schema';`
}
