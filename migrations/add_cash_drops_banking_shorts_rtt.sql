-- ============================================================================
-- ALPHA ENERGY POS — Cash Drops, Office Banking, Employee Shorts & Return Fuel (RTT)
-- Run in Supabase SQL Editor against BOTH `public` and active tenant schemas (e.g. `stn_riva`)
-- Safe & idempotent (can be re-run without affecting existing rows)
-- ============================================================================

DO $$
DECLARE
  s TEXT;
BEGIN
  FOREACH s IN ARRAY ARRAY['public', 'stn_riva']
  LOOP
    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = s) THEN
      -- 1. Attendant Cash Drops
      EXECUTE format('
        CREATE TABLE IF NOT EXISTS %I.cash_drops (
          drop_id SERIAL PRIMARY KEY,
          drop_code VARCHAR(50) UNIQUE,
          station_id INTEGER REFERENCES %I.stations(station_id),
          pump_shift_id INTEGER REFERENCES %I.pump_shifts(pump_shift_id),
          attendant_id INTEGER NOT NULL REFERENCES %I.users_new(user_id),
          received_by_id INTEGER REFERENCES %I.users_new(user_id),
          received_by_name VARCHAR(120),
          drop_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
          cash_sales_at_drop NUMERIC(12,2) DEFAULT 0,
          remaining_cash_in_hand NUMERIC(12,2) DEFAULT 0,
          notes_breakdown TEXT,
          status VARCHAR(30) NOT NULL DEFAULT ''confirmed'',
          bank_deposit_id INTEGER,
          drop_time TIMESTAMPTZ DEFAULT NOW(),
          created_at TIMESTAMPTZ DEFAULT NOW()
        );', s, s, s, s, s);
      EXECUTE format('CREATE INDEX IF NOT EXISTS idx_%s_cash_drops_attendant ON %I.cash_drops (attendant_id, drop_time DESC);', s, s);

      -- 2. Manager Office Bank Deposits
      EXECUTE format('
        CREATE TABLE IF NOT EXISTS %I.bank_deposits (
          deposit_id SERIAL PRIMARY KEY,
          deposit_code VARCHAR(50) UNIQUE,
          station_id INTEGER REFERENCES %I.stations(station_id),
          deposit_date DATE NOT NULL DEFAULT CURRENT_DATE,
          bank_name VARCHAR(120) NOT NULL,
          account_number VARCHAR(80),
          bank_slip_ref VARCHAR(100),
          source_type VARCHAR(40) NOT NULL DEFAULT ''office_cash_sales'',
          expected_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
          deposited_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
          bank_statement_amount NUMERIC(12,2),
          variance_amount NUMERIC(12,2) DEFAULT 0,
          reconciliation_status VARCHAR(30) NOT NULL DEFAULT ''deposited'',
          reconciled_at TIMESTAMPTZ,
          reconciled_by VARCHAR(120),
          deposited_by_id INTEGER REFERENCES %I.users_new(user_id),
          deposited_by_name VARCHAR(120),
          includes_cash_drops NUMERIC(12,2) DEFAULT 0,
          includes_debtor_payments NUMERIC(12,2) DEFAULT 0,
          notes TEXT,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );', s, s, s);

      -- 3. Return Fuel to Tank (RTT / Pump Testing / Excess Fueling)
      EXECUTE format('
        CREATE TABLE IF NOT EXISTS %I.fuel_returns (
          return_id SERIAL PRIMARY KEY,
          return_code VARCHAR(50) UNIQUE,
          station_id INTEGER REFERENCES %I.stations(station_id),
          pump_id INTEGER REFERENCES %I.pumps(pump_id),
          nozzle_code VARCHAR(10) DEFAULT ''A'',
          fuel_type_id INTEGER REFERENCES %I.fuel_types(fuel_type_id),
          pump_shift_id INTEGER REFERENCES %I.pump_shifts(pump_shift_id) ON DELETE SET NULL,
          attendant_id INTEGER NOT NULL REFERENCES %I.users_new(user_id),
          liters_returned NUMERIC(12,3) NOT NULL DEFAULT 0,
          price_per_liter NUMERIC(10,2) NOT NULL DEFAULT 0,
          amount_value NUMERIC(12,2) NOT NULL DEFAULT 0,
          reason VARCHAR(60) NOT NULL DEFAULT ''pump_testing'',
          returned_to_tank BOOLEAN NOT NULL DEFAULT true,
          deduct_from_pos_cash BOOLEAN NOT NULL DEFAULT false,
          notes TEXT,
          return_time TIMESTAMPTZ DEFAULT NOW(),
          created_at TIMESTAMPTZ DEFAULT NOW()
        );', s, s, s, s, s, s);
      EXECUTE format('CREATE INDEX IF NOT EXISTS idx_%s_fuel_returns_shift ON %I.fuel_returns (pump_shift_id, return_time DESC);', s, s);

      -- 4. Employee Shorts (2nd-of-Month Payroll Rule)
      EXECUTE format('
        CREATE TABLE IF NOT EXISTS %I.employee_shorts (
          short_id SERIAL PRIMARY KEY,
          short_code VARCHAR(50) UNIQUE,
          user_id INTEGER NOT NULL REFERENCES %I.users_new(user_id),
          station_id INTEGER REFERENCES %I.stations(station_id),
          pump_shift_id INTEGER REFERENCES %I.pump_shifts(pump_shift_id) ON DELETE SET NULL,
          short_date DATE NOT NULL DEFAULT CURRENT_DATE,
          grace_deadline_date DATE NOT NULL,
          category VARCHAR(60) NOT NULL DEFAULT ''shift_cash_short'',
          description TEXT,
          amount NUMERIC(12,2) NOT NULL DEFAULT 0,
          amount_paid NUMERIC(12,2) NOT NULL DEFAULT 0,
          remaining_balance NUMERIC(12,2) NOT NULL DEFAULT 0,
          status VARCHAR(30) NOT NULL DEFAULT ''open'',
          payroll_id INTEGER REFERENCES %I.payroll(payroll_id) ON DELETE SET NULL,
          deducted_pay_period VARCHAR(20),
          deducted_at TIMESTAMPTZ,
          cleared_at TIMESTAMPTZ,
          payment_method VARCHAR(30),
          payment_reference VARCHAR(100),
          recorded_by_name VARCHAR(120),
          notes TEXT,
          created_at TIMESTAMPTZ DEFAULT NOW(),
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );', s, s, s, s, s);

      -- Grants & Open RLS Policies
      EXECUTE format('GRANT USAGE ON SCHEMA %I TO anon, authenticated, service_role;', s);
      EXECUTE format('GRANT ALL ON ALL TABLES IN SCHEMA %I TO anon, authenticated, service_role;', s);
      EXECUTE format('GRANT ALL ON ALL SEQUENCES IN SCHEMA %I TO anon, authenticated, service_role;', s);

      EXECUTE format('ALTER TABLE %I.cash_drops ENABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS "allow_all_cash_drops_%s_policy" ON %I.cash_drops; CREATE POLICY "allow_all_cash_drops_%s_policy" ON %I.cash_drops FOR ALL USING (true) WITH CHECK (true);', s, s, s, s, s);
      EXECUTE format('ALTER TABLE %I.bank_deposits ENABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS "allow_all_bank_deposits_%s_policy" ON %I.bank_deposits; CREATE POLICY "allow_all_bank_deposits_%s_policy" ON %I.bank_deposits FOR ALL USING (true) WITH CHECK (true);', s, s, s, s, s);
      EXECUTE format('ALTER TABLE %I.fuel_returns ENABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS "allow_all_fuel_returns_%s_policy" ON %I.fuel_returns; CREATE POLICY "allow_all_fuel_returns_%s_policy" ON %I.fuel_returns FOR ALL USING (true) WITH CHECK (true);', s, s, s, s, s);
      EXECUTE format('ALTER TABLE %I.employee_shorts ENABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS "allow_all_employee_shorts_%s_policy" ON %I.employee_shorts; CREATE POLICY "allow_all_employee_shorts_%s_policy" ON %I.employee_shorts FOR ALL USING (true) WITH CHECK (true);', s, s, s, s, s);
    END IF;
  END LOOP;
END $$;
