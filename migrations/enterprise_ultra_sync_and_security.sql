-- ============================================================================
-- ALPHA ENERGY POS — ENTERPRISE ULTRA SYNC, SECURITY, BANKING & TANK ENGINEERING
-- Run ONCE in Supabase SQL Editor. Idempotent & multi-schema safe (`public`, `stn_riva`,
-- and every existing `stn_*` tenant schema).
--
-- Covers:
--  1. Centralized `tax_settings` & `app_settings` (synced Web <-> Mobile APKs)
--  2. Immutable `audit_logs` trail (prices, shifts, voids, tanks, banking, security)
--  3. Underground Tank Engineering: `underground_tanks`, `tank_calibration_charts`,
--     plus `tank_id`, `dip_mm`, `water_mm`, `water_liters`, `net_fuel_liters`,
--     `temperature_c`, `epra_variance_pct`, `epra_alert`, `water_alert` columns
--  4. Banking & Statement Auto-Reconciliation: `bank_reconciliations`, `bank_statement_lines`
--  5. Operational Companion Tables: `shift_nozzle_readings`, `shift_close_manual_readings`,
--     `c2b_split_allocations`, `attendant_expenses`, `shift_cash_drops`, `vouchers`, `credit_sales`
--  6. Atomic PostgreSQL RPCs: `claim_c2b_transaction_atomic`, `claim_c2b_and_create_sale`,
--     `next_sale_receipt_no`
-- ============================================================================

DO $migration$
DECLARE
  s TEXT;
  rec RECORD;
BEGIN
  FOR rec IN
    SELECT schema_name
    FROM information_schema.schemata
    WHERE schema_name IN ('public', 'stn_riva')
       OR (schema_name LIKE 'stn\_%' ESCAPE '\' AND schema_name <> 'stn_template')
  LOOP
    s := rec.schema_name;

    -- ------------------------------------------------------------------------
    -- 1. CENTRALIZED TAX SETTINGS (8% / 16% Inclusive VAT + KRA PIN)
    -- ------------------------------------------------------------------------
    EXECUTE format($sql$
      CREATE TABLE IF NOT EXISTS %1$I.tax_settings (
        station_id INTEGER PRIMARY KEY DEFAULT 0,
        vat_rate_pct NUMERIC(6,2) NOT NULL DEFAULT 8.00,
        fuel_vat_rate_pct NUMERIC(6,2),
        lubes_vat_rate_pct NUMERIC(6,2),
        gases_vat_rate_pct NUMERIC(6,2),
        vat_enabled_fuel BOOLEAN NOT NULL DEFAULT true,
        vat_enabled_lubes BOOLEAN NOT NULL DEFAULT true,
        vat_enabled_gases BOOLEAN NOT NULL DEFAULT true,
        kra_pin VARCHAR(40) NOT NULL DEFAULT '',
        company_display_name VARCHAR(160) NOT NULL DEFAULT 'ALPHA ENERGY PETROLEUM GROUP',
        show_vat_breakdown_on_receipts BOOLEAN NOT NULL DEFAULT true,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    $sql$, s);

    EXECUTE format($sql$
      INSERT INTO %1$I.tax_settings (station_id, vat_rate_pct, company_display_name)
      VALUES (0, 8.00, 'ALPHA ENERGY PETROLEUM GROUP')
      ON CONFLICT (station_id) DO NOTHING;
    $sql$, s);

    -- ------------------------------------------------------------------------
    -- 2. CENTRALIZED APP SETTINGS (Synced Toggles + EPRA Loss Thresholds)
    -- ------------------------------------------------------------------------
    EXECUTE format($sql$
      CREATE TABLE IF NOT EXISTS %1$I.app_settings (
        station_id INTEGER PRIMARY KEY DEFAULT 0,
        company_name VARCHAR(160) NOT NULL DEFAULT 'ALPHA ENERGY PETROLEUM GROUP',
        enable_fuel_pos BOOLEAN NOT NULL DEFAULT true,
        enable_lubes_pos BOOLEAN NOT NULL DEFAULT true,
        enable_gases_pos BOOLEAN NOT NULL DEFAULT true,
        enable_credit_sales BOOLEAN NOT NULL DEFAULT true,
        enable_cash_drops BOOLEAN NOT NULL DEFAULT true,
        enable_rtt BOOLEAN NOT NULL DEFAULT true,
        require_mpesa_link_for_mobile_sale BOOLEAN NOT NULL DEFAULT true,
        epra_pms_loss_threshold_pct NUMERIC(6,3) NOT NULL DEFAULT 0.500,
        epra_ago_loss_threshold_pct NUMERIC(6,3) NOT NULL DEFAULT 0.300,
        water_ingress_alert_mm NUMERIC(8,2) NOT NULL DEFAULT 20.00,
        receipt_footer TEXT DEFAULT 'Thank you for fueling with Alpha Energy',
        settings_json JSONB NOT NULL DEFAULT '{}'::jsonb,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    $sql$, s);

    EXECUTE format($sql$
      INSERT INTO %1$I.app_settings (station_id, company_name)
      VALUES (0, 'ALPHA ENERGY PETROLEUM GROUP')
      ON CONFLICT (station_id) DO NOTHING;
    $sql$, s);

    -- ------------------------------------------------------------------------
    -- 3. IMMUTABLE AUDIT LOGS
    -- ------------------------------------------------------------------------
    EXECUTE format($sql$
      CREATE TABLE IF NOT EXISTS %1$I.audit_logs (
        audit_log_id BIGSERIAL PRIMARY KEY,
        station_id INTEGER,
        actor_user_id INTEGER,
        actor_username VARCHAR(120),
        actor_role VARCHAR(80),
        action VARCHAR(80) NOT NULL,
        entity_type VARCHAR(80) NOT NULL,
        entity_id VARCHAR(120),
        summary TEXT,
        before_data JSONB,
        after_data JSONB,
        ip_address VARCHAR(80),
        source VARCHAR(30) NOT NULL DEFAULT 'web',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_%2$s_audit_logs_created ON %1$I.audit_logs (created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_%2$s_audit_logs_entity ON %1$I.audit_logs (entity_type, entity_id);
      CREATE INDEX IF NOT EXISTS idx_%2$s_audit_logs_actor ON %1$I.audit_logs (actor_user_id, created_at DESC);
    $sql$, s, s);

    -- ------------------------------------------------------------------------
    -- 4. UNDERGROUND TANKS & MILLIMETER CALIBRATION CHARTS
    -- ------------------------------------------------------------------------
    EXECUTE format($sql$
      CREATE TABLE IF NOT EXISTS %1$I.underground_tanks (
        tank_id SERIAL PRIMARY KEY,
        station_id INTEGER NOT NULL,
        tank_code VARCHAR(40) NOT NULL,
        tank_name VARCHAR(120) NOT NULL,
        fuel_type_id INTEGER,
        capacity_liters NUMERIC(14,3) NOT NULL DEFAULT 20000,
        dead_stock_liters NUMERIC(14,3) NOT NULL DEFAULT 0,
        diameter_mm NUMERIC(10,2) DEFAULT 2200,
        length_mm NUMERIC(10,2) DEFAULT 5300,
        tilt_mm NUMERIC(8,2) DEFAULT 0,
        linked_pump_ids INTEGER[] NOT NULL DEFAULT '{}',
        calibration_chart JSONB NOT NULL DEFAULT '[]'::jsonb,
        is_active BOOLEAN NOT NULL DEFAULT true,
        notes TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(station_id, tank_code)
      );

      ALTER TABLE %1$I.underground_tanks
        ADD COLUMN IF NOT EXISTS dead_stock_liters NUMERIC(14,3) DEFAULT 0,
        ADD COLUMN IF NOT EXISTS diameter_mm NUMERIC(10,2) DEFAULT 2200,
        ADD COLUMN IF NOT EXISTS length_mm NUMERIC(10,2) DEFAULT 5300,
        ADD COLUMN IF NOT EXISTS tilt_mm NUMERIC(8,2) DEFAULT 0,
        ADD COLUMN IF NOT EXISTS calibration_chart JSONB DEFAULT '[]'::jsonb;

      CREATE TABLE IF NOT EXISTS %1$I.tank_calibration_charts (
        chart_point_id BIGSERIAL PRIMARY KEY,
        tank_id INTEGER NOT NULL,
        dip_mm NUMERIC(10,2) NOT NULL,
        liters NUMERIC(14,3) NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_%2$s_tank_dip_mm UNIQUE (tank_id, dip_mm)
      );
      CREATE INDEX IF NOT EXISTS idx_%2$s_tank_calib_tank ON %1$I.tank_calibration_charts (tank_id, dip_mm ASC);
    $sql$, s, s);

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = s AND table_name = 'pumps') THEN
      EXECUTE format('ALTER TABLE %1$I.pumps ADD COLUMN IF NOT EXISTS tank_id INTEGER;', s);
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = s AND table_name = 'fuel_refills') THEN
      EXECUTE format('ALTER TABLE %1$I.fuel_refills ADD COLUMN IF NOT EXISTS tank_id INTEGER;', s);
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = s AND table_name = 'dip_readings') THEN
      EXECUTE format($sql$
        ALTER TABLE %1$I.dip_readings
          ADD COLUMN IF NOT EXISTS tank_id INTEGER,
          ADD COLUMN IF NOT EXISTS dip_mm NUMERIC(10,2),
          ADD COLUMN IF NOT EXISTS water_mm NUMERIC(10,2),
          ADD COLUMN IF NOT EXISTS water_liters NUMERIC(12,3),
          ADD COLUMN IF NOT EXISTS net_fuel_liters NUMERIC(14,3),
          ADD COLUMN IF NOT EXISTS temperature_c NUMERIC(6,2),
          ADD COLUMN IF NOT EXISTS epra_variance_pct NUMERIC(8,4),
          ADD COLUMN IF NOT EXISTS epra_alert BOOLEAN DEFAULT false,
          ADD COLUMN IF NOT EXISTS water_alert BOOLEAN DEFAULT false;
      $sql$, s);
    END IF;

    -- ------------------------------------------------------------------------
    -- 5. BANK RECONCILIATIONS & STATEMENT LINES (KCB / Equity / Co-op / NCBA / M-Pesa CSV)
    -- ------------------------------------------------------------------------
    EXECUTE format($sql$
      CREATE TABLE IF NOT EXISTS %1$I.bank_reconciliations (
        reconciliation_id BIGSERIAL PRIMARY KEY,
        station_id INTEGER,
        bank_name VARCHAR(80) NOT NULL,
        account_number VARCHAR(80),
        period_from DATE,
        period_to DATE,
        source_channel VARCHAR(40) NOT NULL DEFAULT 'csv_upload',
        file_name VARCHAR(200),
        total_statement_lines INTEGER NOT NULL DEFAULT 0,
        matched_count INTEGER NOT NULL DEFAULT 0,
        unmatched_statement_count INTEGER NOT NULL DEFAULT 0,
        total_cleared_kes NUMERIC(14,2) NOT NULL DEFAULT 0,
        unmatched_credits_kes NUMERIC(14,2) NOT NULL DEFAULT 0,
        reconciled_by VARCHAR(120),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_%2$s_bank_recon_created ON %1$I.bank_reconciliations (created_at DESC);

      CREATE TABLE IF NOT EXISTS %1$I.bank_statement_lines (
        line_id BIGSERIAL PRIMARY KEY,
        reconciliation_id BIGINT,
        station_id INTEGER,
        bank_name VARCHAR(80),
        value_date DATE,
        reference_code VARCHAR(120),
        description TEXT,
        credit_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
        debit_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
        matched_deposit_id INTEGER,
        match_status VARCHAR(30) NOT NULL DEFAULT 'unmatched',
        raw_payload JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_%2$s_bank_stmt_ref ON %1$I.bank_statement_lines (reference_code, value_date DESC);
    $sql$, s, s);

    -- ------------------------------------------------------------------------
    -- 6. COMPANION OPERATIONAL TABLES (Remove 404 gaps across Web & APK)
    -- ------------------------------------------------------------------------
    EXECUTE format($sql$
      CREATE TABLE IF NOT EXISTS %1$I.shift_nozzle_readings (
        reading_id BIGSERIAL PRIMARY KEY,
        pump_shift_id INTEGER NOT NULL,
        station_id INTEGER,
        pump_id INTEGER NOT NULL,
        nozzle_number SMALLINT NOT NULL DEFAULT 1,
        nozzle_label VARCHAR(80),
        line_key VARCHAR(120) NOT NULL,
        fuel_type_id INTEGER,
        fuel_name VARCHAR(80),
        start_meter NUMERIC(14,3) NOT NULL DEFAULT 0,
        auto_stop_meter NUMERIC(14,3) NOT NULL DEFAULT 0,
        manual_stop_meter NUMERIC(14,3) NOT NULL DEFAULT 0,
        dispensed_liters NUMERIC(14,3) NOT NULL DEFAULT 0,
        auto_liters NUMERIC(14,3) NOT NULL DEFAULT 0,
        meter_variance_liters NUMERIC(14,3) NOT NULL DEFAULT 0,
        meter_variance_kes NUMERIC(14,2) NOT NULL DEFAULT 0,
        price_per_liter NUMERIC(12,4) NOT NULL DEFAULT 0,
        line_total NUMERIC(14,2) NOT NULL DEFAULT 0,
        status VARCHAR(16) NOT NULL DEFAULT 'N/A',
        is_split BOOLEAN NOT NULL DEFAULT false,
        is_draft BOOLEAN NOT NULL DEFAULT true,
        recorded_by VARCHAR(120),
        recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_%2$s_shift_nozzle_line UNIQUE (pump_shift_id, line_key)
      );

      CREATE TABLE IF NOT EXISTS %1$I.shift_close_manual_readings (
        manual_reading_id BIGSERIAL PRIMARY KEY,
        pump_shift_id INTEGER NOT NULL,
        station_id INTEGER,
        pump_id INTEGER NOT NULL,
        nozzle_code VARCHAR(10) NOT NULL DEFAULT 'A',
        start_reading NUMERIC(14,3) NOT NULL DEFAULT 0,
        auto_closing_reading NUMERIC(14,3) NOT NULL DEFAULT 0,
        manual_closing_reading NUMERIC(14,3) NOT NULL DEFAULT 0,
        variance_liters NUMERIC(14,3) NOT NULL DEFAULT 0,
        recorded_by VARCHAR(120),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS %1$I.c2b_split_allocations (
        allocation_id BIGSERIAL PRIMARY KEY,
        c2b_transaction_id INTEGER,
        mpesa_receipt VARCHAR(64),
        sale_id INTEGER,
        attendant_id INTEGER,
        category VARCHAR(40) NOT NULL DEFAULT 'fuel',
        allocated_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS %1$I.attendant_expenses (
        expense_id BIGSERIAL PRIMARY KEY,
        station_id INTEGER,
        pump_shift_id INTEGER,
        attendant_id INTEGER,
        category VARCHAR(60) DEFAULT 'station_petty_cash',
        description TEXT,
        amount NUMERIC(12,2) NOT NULL DEFAULT 0,
        receipt_ref VARCHAR(80),
        status VARCHAR(30) DEFAULT 'recorded',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS %1$I.shift_cash_drops (
        drop_id BIGSERIAL PRIMARY KEY,
        pump_shift_id INTEGER,
        station_id INTEGER,
        attendant_id INTEGER,
        amount NUMERIC(12,2) NOT NULL DEFAULT 0,
        received_by VARCHAR(120),
        drop_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS %1$I.vouchers (
        voucher_id BIGSERIAL PRIMARY KEY,
        voucher_code VARCHAR(60) UNIQUE,
        station_id INTEGER,
        customer_id INTEGER,
        amount NUMERIC(12,2) NOT NULL DEFAULT 0,
        balance NUMERIC(12,2) NOT NULL DEFAULT 0,
        status VARCHAR(30) NOT NULL DEFAULT 'active',
        expires_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS %1$I.credit_sales (
        credit_sale_id BIGSERIAL PRIMARY KEY,
        sale_id INTEGER,
        station_id INTEGER,
        customer_id INTEGER,
        vehicle_reg VARCHAR(40),
        lpo_number VARCHAR(80),
        driver_name VARCHAR(120),
        total_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
        upfront_paid NUMERIC(12,2) NOT NULL DEFAULT 0,
        balance_due NUMERIC(12,2) NOT NULL DEFAULT 0,
        payment_status VARCHAR(30) NOT NULL DEFAULT 'unpaid',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    $sql$, s, s);

    -- ------------------------------------------------------------------------
    -- 7. RECEIPT SEQUENCE & ATOMIC C2B RPC FUNCTIONS
    -- ------------------------------------------------------------------------
    EXECUTE format('CREATE SEQUENCE IF NOT EXISTS %1$I.sale_receipt_seq START 1000;', s);
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = s AND table_name = 'sales') THEN
      EXECUTE format(
        'SELECT setval(''%1$s.sale_receipt_seq'', GREATEST((SELECT COALESCE(MAX(sale_id), 1000) FROM %1$I.sales), 1000), true);',
        s
      );
    END IF;

    EXECUTE format($sql$
      CREATE OR REPLACE FUNCTION %1$I.next_sale_receipt_no(p_prefix TEXT DEFAULT 'RCP')
      RETURNS TEXT
      LANGUAGE plpgsql
      SECURITY DEFINER
      AS $rpc$
      DECLARE
        seq_val BIGINT;
      BEGIN
        seq_val := nextval('%1$s.sale_receipt_seq');
        RETURN COALESCE(NULLIF(trim(p_prefix), ''), 'RCP') || '-' || LPAD(seq_val::TEXT, 5, '0');
      END;
      $rpc$;
    $sql$, s);

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = s AND table_name = 'c2b_transactions') THEN
      EXECUTE format($sql$
        CREATE OR REPLACE FUNCTION %1$I.claim_c2b_transaction_atomic(
          p_transaction_id INTEGER,
          p_linked_by INTEGER,
          p_sale_id INTEGER DEFAULT NULL
        )
        RETURNS SETOF %1$I.c2b_transactions
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $rpc$
        BEGIN
          RETURN QUERY
          UPDATE %1$I.c2b_transactions
          SET
            is_linked = TRUE,
            linked_by = COALESCE(p_linked_by, linked_by),
            linked_at = NOW(),
            linked_sale_id = COALESCE(p_sale_id, linked_sale_id)
          WHERE id = p_transaction_id
            AND COALESCE(is_linked, FALSE) = FALSE
          RETURNING *;
        END;
        $rpc$;
      $sql$, s);

      IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = s AND table_name = 'sales') THEN
        EXECUTE format($sql$
          CREATE OR REPLACE FUNCTION %1$I.claim_c2b_and_create_sale(
            p_transaction_id INTEGER,
            p_station_id INTEGER,
            p_pump_id INTEGER,
            p_attendant_id INTEGER,
            p_fuel_type_id INTEGER,
            p_liters NUMERIC,
            p_price_per_liter NUMERIC,
            p_total_amount NUMERIC,
            p_pump_shift_id INTEGER DEFAULT NULL
          )
          RETURNS JSONB
          LANGUAGE plpgsql
          SECURITY DEFINER
          AS $rpc$
          DECLARE
            v_c2b %1$I.c2b_transactions%%ROWTYPE;
            v_receipt TEXT;
            v_sale_id INTEGER;
            v_shift_id INTEGER;
          BEGIN
            UPDATE %1$I.c2b_transactions
            SET
              is_linked = TRUE,
              linked_by = p_attendant_id,
              linked_at = NOW()
            WHERE id = p_transaction_id
              AND COALESCE(is_linked, FALSE) = FALSE
            RETURNING * INTO v_c2b;

            IF NOT FOUND THEN
              RETURN jsonb_build_object(
                'success', FALSE,
                'error', 'M-Pesa payment was already claimed by another attendant'
              );
            END IF;

            v_shift_id := p_pump_shift_id;
            IF v_shift_id IS NULL AND EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = '%1$s' AND table_name = 'pump_shifts') THEN
              SELECT pump_shift_id INTO v_shift_id
              FROM %1$I.pump_shifts
              WHERE pump_id = p_pump_id AND attendant_id = p_attendant_id AND COALESCE(is_closed, FALSE) = FALSE
              ORDER BY opening_time DESC NULLS LAST, pump_shift_id DESC
              LIMIT 1;
            END IF;

            v_receipt := %1$I.next_sale_receipt_no('RCP');

            INSERT INTO %1$I.sales (
              sale_id_no,
              pump_shift_id,
              station_id,
              pump_id,
              attendant_id,
              fuel_type_id,
              liters_sold,
              price_per_liter,
              amount,
              total_amount,
              payment_method,
              transaction_status,
              customer_mobile_no,
              mpesa_receipt_number,
              sale_time,
              created_at
            ) VALUES (
              v_receipt,
              v_shift_id,
              p_station_id,
              p_pump_id,
              p_attendant_id,
              p_fuel_type_id,
              p_liters,
              p_price_per_liter,
              p_total_amount,
              p_total_amount,
              'mpesa',
              'M-PESA',
              NULLIF(trim(COALESCE(v_c2b.phone, '')), ''),
              LEFT(COALESCE(v_c2b.mpesa_receipt, ''), 20),
              NOW(),
              NOW()
            )
            RETURNING sale_id INTO v_sale_id;

            UPDATE %1$I.c2b_transactions
            SET linked_sale_id = v_sale_id
            WHERE id = p_transaction_id;

            RETURN jsonb_build_object(
              'success', TRUE,
              'c2b_id', v_c2b.id,
              'sale_id', v_sale_id,
              'sale_id_no', v_receipt,
              'mpesa_receipt', v_c2b.mpesa_receipt,
              'amount', p_total_amount
            );
          END;
          $rpc$;
        $sql$, s);
      END IF;
    END IF;

    -- ------------------------------------------------------------------------
    -- 8. GRANTS & RLS POLICIES
    -- ------------------------------------------------------------------------
    EXECUTE format('GRANT USAGE ON SCHEMA %1$I TO anon, authenticated, service_role;', s);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA %1$I TO authenticated, service_role;', s);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA %1$I TO anon;', s);
    EXECUTE format('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA %1$I TO anon, authenticated, service_role;', s);
    EXECUTE format('GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA %1$I TO anon, authenticated, service_role;', s);

    -- Enforce append-only audit_logs for anon client key (server routes use service_role / API guard)
    EXECUTE format('REVOKE UPDATE, DELETE, TRUNCATE ON %1$I.audit_logs FROM anon;', s);

    EXECUTE format($sql$
      ALTER TABLE %1$I.audit_logs ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS allow_audit_read_%2$s ON %1$I.audit_logs;
      CREATE POLICY allow_audit_read_%2$s ON %1$I.audit_logs FOR SELECT USING (true);
      DROP POLICY IF EXISTS allow_audit_insert_%2$s ON %1$I.audit_logs;
      CREATE POLICY allow_audit_insert_%2$s ON %1$I.audit_logs FOR INSERT WITH CHECK (true);

      ALTER TABLE %1$I.tax_settings ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS allow_all_tax_settings_%2$s ON %1$I.tax_settings;
      CREATE POLICY allow_all_tax_settings_%2$s ON %1$I.tax_settings FOR ALL USING (true) WITH CHECK (true);

      ALTER TABLE %1$I.app_settings ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS allow_all_app_settings_%2$s ON %1$I.app_settings;
      CREATE POLICY allow_all_app_settings_%2$s ON %1$I.app_settings FOR ALL USING (true) WITH CHECK (true);

      ALTER TABLE %1$I.underground_tanks ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS allow_all_underground_tanks_%2$s ON %1$I.underground_tanks;
      CREATE POLICY allow_all_underground_tanks_%2$s ON %1$I.underground_tanks FOR ALL USING (true) WITH CHECK (true);

      ALTER TABLE %1$I.tank_calibration_charts ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS allow_all_tank_calib_%2$s ON %1$I.tank_calibration_charts;
      CREATE POLICY allow_all_tank_calib_%2$s ON %1$I.tank_calibration_charts FOR ALL USING (true) WITH CHECK (true);

      ALTER TABLE %1$I.bank_reconciliations ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS allow_all_bank_recon_%2$s ON %1$I.bank_reconciliations;
      CREATE POLICY allow_all_bank_recon_%2$s ON %1$I.bank_reconciliations FOR ALL USING (true) WITH CHECK (true);

      ALTER TABLE %1$I.bank_statement_lines ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS allow_all_bank_stmt_%2$s ON %1$I.bank_statement_lines;
      CREATE POLICY allow_all_bank_stmt_%2$s ON %1$I.bank_statement_lines FOR ALL USING (true) WITH CHECK (true);
    $sql$, s, s);
  END LOOP;
END $migration$;

NOTIFY pgrst, 'reload schema';
