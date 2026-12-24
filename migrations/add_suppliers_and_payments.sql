-- ============================================================================
-- ALPHA ENERGY POS — SUPPLIERS, SPLIT REFILL INVOICES, CHEQUES & WHT PAYMENTS
-- Run ONCE in Supabase SQL Editor. Idempotent & multi-schema safe (`public`, `stn_riva`,
-- and every active `stn_*` tenant schema).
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
    -- 1. SUPPLIERS MASTER DIRECTORY
    -- ------------------------------------------------------------------------
    EXECUTE format($sql$
      CREATE TABLE IF NOT EXISTS %1$I.suppliers (
        supplier_id SERIAL PRIMARY KEY,
        supplier_code VARCHAR(40) NOT NULL,
        supplier_name VARCHAR(180) NOT NULL,
        category VARCHAR(60) NOT NULL DEFAULT 'fuel_omc',
        kra_pin VARCHAR(40),
        epra_license VARCHAR(80),
        contact_person VARCHAR(120),
        phone VARCHAR(40),
        email VARCHAR(140),
        physical_address TEXT,
        bank_name VARCHAR(120),
        bank_branch VARCHAR(120),
        bank_account_no VARCHAR(80),
        mpesa_paybill_till VARCHAR(80),
        payment_terms_days INTEGER NOT NULL DEFAULT 14,
        default_wht_rate NUMERIC(6,2) NOT NULL DEFAULT 0.00,
        wht_exempt BOOLEAN NOT NULL DEFAULT false,
        opening_balance NUMERIC(14,2) NOT NULL DEFAULT 0.00,
        credit_limit NUMERIC(14,2) NOT NULL DEFAULT 0.00,
        is_active BOOLEAN NOT NULL DEFAULT true,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(supplier_code)
      );
      CREATE INDEX IF NOT EXISTS idx_%2$s_suppliers_name ON %1$I.suppliers (supplier_name);
    $sql$, s, s);

    -- ------------------------------------------------------------------------
    -- 2. SUPPLIER INVOICES (Allows breaking large refills e.g. 5,269,933.30 into tranches)
    -- ------------------------------------------------------------------------
    EXECUTE format($sql$
      CREATE TABLE IF NOT EXISTS %1$I.supplier_invoices (
        invoice_id SERIAL PRIMARY KEY,
        invoice_code VARCHAR(50) NOT NULL,
        supplier_id INTEGER,
        supplier_name VARCHAR(180) NOT NULL,
        refill_id INTEGER,
        refill_code VARCHAR(60),
        station_id INTEGER,
        invoice_no VARCHAR(100) NOT NULL,
        delivery_note_no VARCHAR(100),
        invoice_type VARCHAR(40) NOT NULL DEFAULT 'fuel_split',
        invoice_date DATE NOT NULL DEFAULT CURRENT_DATE,
        due_date DATE,
        gross_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
        vat_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
        default_wht_rate NUMERIC(6,2) NOT NULL DEFAULT 0.00,
        description TEXT,
        status VARCHAR(30) NOT NULL DEFAULT 'unpaid',
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(invoice_code)
      );
      CREATE INDEX IF NOT EXISTS idx_%2$s_sup_inv_refill ON %1$I.supplier_invoices (refill_id);
      CREATE INDEX IF NOT EXISTS idx_%2$s_sup_inv_supplier ON %1$I.supplier_invoices (supplier_id, invoice_date DESC);
    $sql$, s, s);

    -- ------------------------------------------------------------------------
    -- 3. SUPPLIER PAYMENTS, CHEQUE REGISTER & WITHHOLDING TAX (WHT / WH-VAT)
    -- ------------------------------------------------------------------------
    EXECUTE format($sql$
      CREATE TABLE IF NOT EXISTS %1$I.supplier_payments (
        payment_id SERIAL PRIMARY KEY,
        payment_code VARCHAR(50) NOT NULL,
        supplier_id INTEGER,
        supplier_name VARCHAR(180) NOT NULL,
        invoice_id INTEGER,
        invoice_no VARCHAR(100),
        refill_id INTEGER,
        refill_code VARCHAR(60),
        station_id INTEGER,
        payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
        payment_method VARCHAR(30) NOT NULL DEFAULT 'cheque',
        cheque_number VARCHAR(80),
        cheque_date DATE,
        cheque_bank VARCHAR(120),
        cheque_branch VARCHAR(120),
        cheque_status VARCHAR(30) NOT NULL DEFAULT 'issued',
        cheque_cleared_date DATE,
        reference_no VARCHAR(120),
        gross_settled NUMERIC(14,2) NOT NULL DEFAULT 0.00,
        wht_rate NUMERIC(6,2) NOT NULL DEFAULT 0.00,
        wht_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
        wht_basis VARCHAR(40) NOT NULL DEFAULT 'none',
        wht_status VARCHAR(30) NOT NULL DEFAULT 'none',
        wht_cert_no VARCHAR(100),
        wht_prn VARCHAR(100),
        wht_remitted_date DATE,
        net_paid NUMERIC(14,2) NOT NULL DEFAULT 0.00,
        allocations_json JSONB NOT NULL DEFAULT '[]'::jsonb,
        paid_by VARCHAR(120),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(payment_code)
      );
      CREATE INDEX IF NOT EXISTS idx_%2$s_sup_pay_supplier ON %1$I.supplier_payments (supplier_id, payment_date DESC);
      CREATE INDEX IF NOT EXISTS idx_%2$s_sup_pay_cheque ON %1$I.supplier_payments (cheque_number, cheque_status);
      CREATE INDEX IF NOT EXISTS idx_%2$s_sup_pay_wht ON %1$I.supplier_payments (wht_status);
    $sql$, s, s);

    -- Link supplier_id cleanly onto fuel_refills
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = s AND table_name = 'fuel_refills') THEN
      EXECUTE format('ALTER TABLE %1$I.fuel_refills ADD COLUMN IF NOT EXISTS supplier_id INTEGER;', s);
    END IF;

    -- Grants & open RLS policies matching enterprise tables
    EXECUTE format('GRANT USAGE ON SCHEMA %1$I TO anon, authenticated, service_role;', s);
    EXECUTE format('GRANT ALL ON %1$I.suppliers TO anon, authenticated, service_role;', s);
    EXECUTE format('GRANT ALL ON %1$I.supplier_invoices TO anon, authenticated, service_role;', s);
    EXECUTE format('GRANT ALL ON %1$I.supplier_payments TO anon, authenticated, service_role;', s);
    EXECUTE format('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA %1$I TO anon, authenticated, service_role;', s);

    EXECUTE format($sql$
      ALTER TABLE %1$I.suppliers ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS allow_all_suppliers_%2$s ON %1$I.suppliers;
      CREATE POLICY allow_all_suppliers_%2$s ON %1$I.suppliers FOR ALL USING (true) WITH CHECK (true);

      ALTER TABLE %1$I.supplier_invoices ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS allow_all_supplier_invoices_%2$s ON %1$I.supplier_invoices;
      CREATE POLICY allow_all_supplier_invoices_%2$s ON %1$I.supplier_invoices FOR ALL USING (true) WITH CHECK (true);

      ALTER TABLE %1$I.supplier_payments ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS allow_all_supplier_payments_%2$s ON %1$I.supplier_payments;
      CREATE POLICY allow_all_supplier_payments_%2$s ON %1$I.supplier_payments FOR ALL USING (true) WITH CHECK (true);
    $sql$, s, s);
  END LOOP;
END $migration$;

NOTIFY pgrst, 'reload schema';
