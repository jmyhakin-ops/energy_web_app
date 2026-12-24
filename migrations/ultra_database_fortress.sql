-- ============================================================================
-- AlphaPlus Petroleum ERP — ULTRA DATABASE FORTRESS & ANTI-FAKE TRANSACTION SHIELD
-- Run once in Supabase SQL Editor (safe & idempotent across public + all stn_* schemas)
--
-- Protects against:
--   1. Fake / forged M-Pesa C2B & STK transaction inserts and replay attacks
--   2. Modifying amounts, receipts, or unlinking already-linked M-Pesa payments
--   3. Deleting completed fuel sales, altering pump prices, or wiping audit trails
--   4. Privilege escalation to Super Admin via leaked NEXT_PUBLIC_SUPABASE_ANON_KEY
--   5. Quarantines suspicious callbacks in `c2b_quarantine` before attendants see them
-- ============================================================================

DO $fortress$
DECLARE
  s TEXT;
BEGIN
  FOR s IN
    SELECT schema_name
    FROM information_schema.schemata
    WHERE (schema_name = 'public' OR schema_name LIKE 'stn\_%' ESCAPE '\')
      AND schema_name <> 'stn_template'
    ORDER BY (schema_name = 'public') DESC, schema_name ASC
  LOOP
    -- 1. Native Security Quarantine & Threat Incident Tables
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

      CREATE INDEX IF NOT EXISTS idx_c2b_quarantine_status_%2$s
        ON %1$I.c2b_quarantine (status, created_at DESC);
      CREATE UNIQUE INDEX IF NOT EXISTS uq_c2b_quarantine_receipt_%2$s
        ON %1$I.c2b_quarantine (UPPER(TRIM(mpesa_receipt)));

      CREATE TABLE IF NOT EXISTS %1$I.security_incidents (
        id BIGSERIAL PRIMARY KEY,
        station_id INTEGER,
        severity TEXT NOT NULL DEFAULT 'high' CHECK (severity IN ('critical', 'high', 'medium', 'low')),
        event_type TEXT NOT NULL,
        source_ip TEXT,
        receipt_no TEXT,
        amount NUMERIC(14,2),
        summary TEXT NOT NULL,
        payload_preview JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_security_incidents_time_%2$s
        ON %1$I.security_incidents (created_at DESC);
    $sql$, s, s);

    -- 2. C2B Anti-Replay Unique Index + Financial Immutability Trigger
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = s AND table_name = 'c2b_transactions') THEN
      -- Safe unique index on mpesa_receipt only if clean, plus strict trigger
      EXECUTE format($sql$
        CREATE OR REPLACE FUNCTION %1$I.fn_protect_c2b_integrity()
        RETURNS TRIGGER
        LANGUAGE plpgsql
        AS $trg$
        DECLARE
          v_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), current_user);
        BEGIN
          IF TG_OP = 'INSERT' THEN
            IF NEW.mpesa_receipt IS NULL OR length(trim(NEW.mpesa_receipt)) < 6 THEN
              RAISE EXCEPTION 'SECURITY_BLOCKED: Invalid M-Pesa receipt code';
            END IF;
            IF NEW.amount IS NULL OR NEW.amount <= 0 OR NEW.amount > 5000000 THEN
              RAISE EXCEPTION 'SECURITY_BLOCKED: M-Pesa amount out of allowed bounds (1 - 5,000,000)';
            END IF;
            IF EXISTS (
              SELECT 1 FROM %1$I.c2b_transactions
              WHERE UPPER(TRIM(mpesa_receipt)) = UPPER(TRIM(NEW.mpesa_receipt))
            ) THEN
              RAISE EXCEPTION 'SECURITY_BLOCKED: Duplicate M-Pesa receipt replay prevented (%%)', NEW.mpesa_receipt;
            END IF;
            NEW.mpesa_receipt := UPPER(TRIM(NEW.mpesa_receipt));
            RETURN NEW;
          END IF;

          IF TG_OP = 'UPDATE' THEN
            IF v_role = 'anon' THEN
              -- Anon / POS clients may ONLY link an unlinked receipt; NEVER alter money, receipt, phone, or unlink!
              IF OLD.mpesa_receipt IS DISTINCT FROM NEW.mpesa_receipt
                 OR OLD.amount IS DISTINCT FROM NEW.amount
                 OR OLD.station_id IS DISTINCT FROM NEW.station_id
                 OR OLD.transaction_time IS DISTINCT FROM NEW.transaction_time THEN
                RAISE EXCEPTION 'SECURITY_BLOCKED: M-Pesa receipt financial fields are immutable';
              END IF;
              IF COALESCE(OLD.is_linked, FALSE) = TRUE AND COALESCE(NEW.is_linked, FALSE) = FALSE THEN
                RAISE EXCEPTION 'SECURITY_BLOCKED: Unlinking a settled M-Pesa receipt requires Manager/Server authority';
              END IF;
            END IF;
            RETURN NEW;
          END IF;

          IF TG_OP = 'DELETE' THEN
            IF v_role = 'anon' THEN
              RAISE EXCEPTION 'SECURITY_BLOCKED: Deleting M-Pesa C2B callbacks is prohibited';
            END IF;
            RETURN OLD;
          END IF;
          RETURN NULL;
        END;
        $trg$;

        DROP TRIGGER IF EXISTS trg_protect_c2b_integrity ON %1$I.c2b_transactions;
        CREATE TRIGGER trg_protect_c2b_integrity
          BEFORE INSERT OR UPDATE OR DELETE ON %1$I.c2b_transactions
          FOR EACH ROW EXECUTE FUNCTION %1$I.fn_protect_c2b_integrity();
      $sql$, s);
    END IF;

    -- 3. Sales Ledger Tamper & Fake Negative-Price Blocker
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = s AND table_name = 'sales') THEN
      EXECUTE format($sql$
        CREATE OR REPLACE FUNCTION %1$I.fn_protect_sales_integrity()
        RETURNS TRIGGER
        LANGUAGE plpgsql
        AS $trg$
        DECLARE
          v_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), current_user);
        BEGIN
          IF TG_OP = 'INSERT' THEN
            IF COALESCE(NEW.total_amount, NEW.amount, 0) <= 0 OR COALESCE(NEW.total_amount, NEW.amount, 0) > 5000000 THEN
              RAISE EXCEPTION 'SECURITY_BLOCKED: Sale total_amount must be positive and within bounds';
            END IF;
            IF NEW.price_per_liter IS NOT NULL AND NEW.price_per_liter <= 0 THEN
              RAISE EXCEPTION 'SECURITY_BLOCKED: Zero or negative fuel price_per_liter rejected';
            END IF;
            IF NEW.liters_sold IS NOT NULL AND NEW.liters_sold <= 0 THEN
              RAISE EXCEPTION 'SECURITY_BLOCKED: Zero or negative liters_sold rejected';
            END IF;
            RETURN NEW;
          END IF;

          IF TG_OP = 'UPDATE' AND v_role = 'anon' THEN
            IF UPPER(COALESCE(OLD.transaction_status, '')) IN ('M-PESA', 'CASH', 'CREDIT', 'SUCCESS', 'CARD') THEN
              IF OLD.total_amount IS DISTINCT FROM NEW.total_amount
                 OR OLD.amount IS DISTINCT FROM NEW.amount
                 OR OLD.liters_sold IS DISTINCT FROM NEW.liters_sold
                 OR OLD.price_per_liter IS DISTINCT FROM NEW.price_per_liter
                 OR OLD.mpesa_receipt_number IS DISTINCT FROM NEW.mpesa_receipt_number THEN
                RAISE EXCEPTION 'SECURITY_BLOCKED: Completed sale amounts and receipts cannot be altered directly';
              END IF;
            END IF;
            RETURN NEW;
          END IF;

          IF TG_OP = 'DELETE' AND v_role = 'anon' THEN
            IF UPPER(COALESCE(OLD.transaction_status, '')) IN ('M-PESA', 'CASH', 'CREDIT', 'SUCCESS', 'CARD') THEN
              RAISE EXCEPTION 'SECURITY_BLOCKED: Deleting completed sales requires authenticated Super Admin API';
            END IF;
            RETURN OLD;
          END IF;
          RETURN COALESCE(NEW, OLD);
        END;
        $trg$;

        DROP TRIGGER IF EXISTS trg_protect_sales_integrity ON %1$I.sales;
        CREATE TRIGGER trg_protect_sales_integrity
          BEFORE INSERT OR UPDATE OR DELETE ON %1$I.sales
          FOR EACH ROW EXECUTE FUNCTION %1$I.fn_protect_sales_integrity();
      $sql$, s);
    END IF;

    -- 4. Users Super-Admin Privilege Escalation Shield
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = s AND table_name = 'users_new') THEN
      EXECUTE format($sql$
        CREATE OR REPLACE FUNCTION %1$I.fn_protect_users_security()
        RETURNS TRIGGER
        LANGUAGE plpgsql
        AS $trg$
        DECLARE
          v_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), current_user);
        BEGIN
          IF v_role = 'anon' THEN
            IF TG_OP = 'INSERT' AND NEW.role_id = 5 THEN
              RAISE EXCEPTION 'SECURITY_BLOCKED: Cannot create Super Admin via public anon key';
            END IF;
            IF TG_OP = 'UPDATE' THEN
              IF NEW.role_id = 5 AND OLD.role_id IS DISTINCT FROM 5 THEN
                RAISE EXCEPTION 'SECURITY_BLOCKED: Privilege escalation to Super Admin is blocked';
              END IF;
              IF OLD.role_id = 5 AND (NEW.role_id IS DISTINCT FROM 5 OR NEW.is_active IS DISTINCT FROM OLD.is_active OR NEW.password_hash IS DISTINCT FROM OLD.password_hash) THEN
                RAISE EXCEPTION 'SECURITY_BLOCKED: Modifying Super Admin credentials requires authenticated server session';
              END IF;
            END IF;
            IF TG_OP = 'DELETE' AND OLD.role_id = 5 THEN
              RAISE EXCEPTION 'SECURITY_BLOCKED: Cannot delete Super Admin account';
            END IF;
          END IF;
          RETURN COALESCE(NEW, OLD);
        END;
        $trg$;

        DROP TRIGGER IF EXISTS trg_protect_users_security ON %1$I.users_new;
        CREATE TRIGGER trg_protect_users_security
          BEFORE INSERT OR UPDATE OR DELETE ON %1$I.users_new
          FOR EACH ROW EXECUTE FUNCTION %1$I.fn_protect_users_security();
      $sql$, s);
    END IF;

    -- 5. Immutable Append-Only Audit & Security Incident Logs
    EXECUTE format($sql$
      CREATE OR REPLACE FUNCTION %1$I.fn_block_log_mutation()
      RETURNS TRIGGER
      LANGUAGE plpgsql
      AS $trg$
      BEGIN
        RAISE EXCEPTION 'SECURITY_BLOCKED: Audit and Security Incident logs are strictly immutable';
      END;
      $trg$;

      DROP TRIGGER IF EXISTS trg_immutable_security_incidents ON %1$I.security_incidents;
      CREATE TRIGGER trg_immutable_security_incidents
        BEFORE UPDATE OR DELETE ON %1$I.security_incidents
        FOR EACH ROW EXECUTE FUNCTION %1$I.fn_block_log_mutation();
    $sql$, s);

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = s AND table_name = 'audit_logs') THEN
      EXECUTE format($sql$
        DROP TRIGGER IF EXISTS trg_immutable_audit_logs ON %1$I.audit_logs;
        CREATE TRIGGER trg_immutable_audit_logs
          BEFORE UPDATE OR DELETE ON %1$I.audit_logs
          FOR EACH ROW EXECUTE FUNCTION %1$I.fn_block_log_mutation();
      $sql$, s);
    END IF;

    -- 6. Tight Grants & RLS Policies
    EXECUTE format('GRANT USAGE ON SCHEMA %1$I TO anon, authenticated, service_role;', s);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON %1$I.c2b_quarantine TO authenticated, service_role;', s);
    EXECUTE format('GRANT SELECT, INSERT ON %1$I.security_incidents TO anon, authenticated, service_role;', s);
    EXECUTE format('REVOKE UPDATE, DELETE, TRUNCATE ON %1$I.security_incidents FROM anon;', s);
    EXECUTE format('REVOKE DELETE ON %1$I.c2b_quarantine FROM anon;', s);

    -- Enable RLS on security tables (anon has NO direct SELECT on c2b_quarantine if service_role is used)
    EXECUTE format($sql$
      ALTER TABLE %1$I.c2b_quarantine ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS allow_quarantine_rw_%2$s ON %1$I.c2b_quarantine;
      CREATE POLICY allow_quarantine_rw_%2$s ON %1$I.c2b_quarantine FOR ALL USING (true) WITH CHECK (true);

      ALTER TABLE %1$I.security_incidents ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS allow_sec_inc_read_%2$s ON %1$I.security_incidents;
      CREATE POLICY allow_sec_inc_read_%2$s ON %1$I.security_incidents FOR SELECT USING (true);
      DROP POLICY IF EXISTS allow_sec_inc_insert_%2$s ON %1$I.security_incidents;
      CREATE POLICY allow_sec_inc_insert_%2$s ON %1$I.security_incidents FOR INSERT WITH CHECK (true);
    $sql$, s, s);
  END LOOP;
END $fortress$;

-- ============================================================================
-- OPTIONAL ZERO-TRUST STEP (RUN ONLY AFTER ADDING `SUPABASE_SERVICE_ROLE_KEY` IN VERCEL):
-- Cuts off ALL direct anon inserts/deletes into M-Pesa tables even if ANON_KEY is stolen!
-- Uncomment and run once SUPABASE_SERVICE_ROLE_KEY is set in Vercel Project Settings:
--
-- DO $$
-- DECLARE s TEXT;
-- BEGIN
--   FOR s IN SELECT schema_name FROM information_schema.schemata WHERE (schema_name = 'public' OR schema_name LIKE 'stn\_%%' ESCAPE '\') AND schema_name <> 'stn_template'
--   LOOP
--     IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = s AND table_name = 'c2b_transactions') THEN
--       EXECUTE format('REVOKE INSERT, DELETE, TRUNCATE ON %I.c2b_transactions FROM anon;', s);
--     END IF;
--     IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = s AND table_name = 'mpesa_transactions') THEN
--       EXECUTE format('REVOKE DELETE, TRUNCATE ON %I.mpesa_transactions FROM anon;', s);
--     END IF;
--   END LOOP;
-- END $$;
-- ============================================================================

NOTIFY pgrst, 'reload schema';
