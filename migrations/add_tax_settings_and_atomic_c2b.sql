-- Migration: Station Tax Settings Table & Atomic C2B Receipt Safeguards
-- Run in Supabase SQL Editor for `public` and each active tenant schema (e.g. `stn_riva`).

CREATE TABLE IF NOT EXISTS tax_settings (
  setting_id SERIAL PRIMARY KEY,
  station_id INTEGER NOT NULL DEFAULT 0 UNIQUE,
  vat_rate_pct NUMERIC(5,2) NOT NULL DEFAULT 8.00,
  fuel_vat_rate_pct NUMERIC(5,2),
  lubes_vat_rate_pct NUMERIC(5,2),
  gases_vat_rate_pct NUMERIC(5,2),
  vat_enabled_fuel BOOLEAN NOT NULL DEFAULT TRUE,
  vat_enabled_lubes BOOLEAN NOT NULL DEFAULT TRUE,
  vat_enabled_gases BOOLEAN NOT NULL DEFAULT TRUE,
  kra_pin TEXT NOT NULL DEFAULT '',
  company_display_name TEXT NOT NULL DEFAULT 'ALPHA ENERGY PETROLEUM GROUP',
  show_vat_breakdown_on_receipts BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE tax_settings TO anon, authenticated, service_role;
GRANT USAGE, SELECT ON SEQUENCE tax_settings_setting_id_seq TO anon, authenticated, service_role;

-- Unique guard on c2b_transactions receipt code (prevents duplicate Daraja webhook inserts)
CREATE INDEX IF NOT EXISTS idx_c2b_unlinked_created
  ON c2b_transactions (is_linked, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sales_sale_id_no
  ON sales (sale_id_no);

NOTIFY pgrst, 'reload schema';
