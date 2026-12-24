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
    $sql$, s, s);

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = s AND table_name = 'c2b_transactions') THEN
      EXECUTE format($sql$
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
      $sql$, s);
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
    EXECUTE format('REVOKE UPDATE, DELETE, TRUNCATE ON %1$I.security_incidents FROM anon;', s);
  END LOOP;
END $fortress$;

NOTIFY pgrst, 'reload schema';`
}

export function buildZeroTrustRevokeSql(): string {
  return `-- RUN AFTER ADDING SUPABASE_SERVICE_ROLE_KEY IN VERCEL ENVIRONMENT VARIABLES
-- Permanently blocks direct client/hacker INSERT & DELETE on M-Pesa tables even with ANON_KEY:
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
      EXECUTE format('REVOKE UPDATE, DELETE, TRUNCATE ON %I.audit_logs FROM anon;', s);
    END IF;
  END LOOP;
END $lock$;
NOTIFY pgrst, 'reload schema';`
}
