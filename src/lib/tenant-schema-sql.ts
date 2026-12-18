import { buildUndergroundTanksSql } from "@/lib/underground-tanks"
import { buildCashDropsAndBankingSql } from "@/lib/cash-drops-banking"
import { buildEmployeeShortsSql } from "@/lib/employee-shorts"
import { buildFuelReturnsSql } from "@/lib/fuel-returns"

// Generates a complete, isolated PostgreSQL Schema inside the SAME Supabase project
// so a new customer/station gets 100% its own independent tables & sequences
// with ZERO clashes against the existing `public` schema.

export interface TenantSchemaProvisionInput {
  schemaName: string
  stationName: string
  stationCode: string
  city?: string
  adminFullName?: string
  adminUsername?: string
  adminPassword?: string
  mpesaShortcode?: string
  mpesaTillNumber?: string
}

export function normalizeSchemaSlug(raw: string): string {
  const src = (raw || "").trim().toLowerCase()
  let clean = ""
  let prevUnderscore = false
  for (let i = 0; i < src.length; i++) {
    const ch = src.charCodeAt(i)
    const isLower = ch >= 97 && ch <= 122
    const isDigit = ch >= 48 && ch <= 57
    if (isLower || isDigit) {
      clean += src[i]
      prevUnderscore = false
    } else if (!prevUnderscore && clean.length > 0) {
      clean += "_"
      prevUnderscore = true
    }
  }
  while (clean.endsWith("_")) clean = clean.slice(0, -1)
  if (!clean) return "stn_customer2"
  const firstCode = clean.charCodeAt(0)
  if (firstCode >= 48 && firstCode <= 57) clean = `stn_${clean}`
  if (clean === "public" || clean === "auth" || clean === "storage" || clean === "pg_catalog") {
    clean = `stn_${clean}`
  }
  return clean.slice(0, 48)
}

function sqlEscape(val: string): string {
  return val.replace(/'/g, "''")
}

export function generateIsolatedTenantSchemaSQL(input: TenantSchemaProvisionInput): string {
  const s = normalizeSchemaSlug(input.schemaName)
  const stName = sqlEscape((input.stationName || "NEW CUSTOMER STATION").trim().toUpperCase())
  const stCode = sqlEscape((input.stationCode || "TP01").trim().toUpperCase())
  const city = sqlEscape((input.city || "ELDORET").trim())
  const adminName = sqlEscape((input.adminFullName || "Station Admin").trim())
  const adminUser = sqlEscape((input.adminUsername || "admin").trim())
  const tillVal = input.mpesaTillNumber?.trim() ? `'${sqlEscape(input.mpesaTillNumber.trim())}'` : "NULL"
  const scVal = input.mpesaShortcode?.trim() ? `'${sqlEscape(input.mpesaShortcode.trim())}'` : "NULL"

  return `-- ============================================================================
-- ALPHA ENERGY POS — ISOLATED CUSTOMER SCHEMA (${s}) INSIDE SAME SUPABASE
-- Run in Supabase Dashboard -> SQL Editor
-- Then go to: Project Settings -> Data API -> Exposed schemas -> add "${s}"
-- Zero clashes with existing "public" schema stations, fuel prices, sales & C2B!
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS "${s}";

-- 1. User Roles & Users
CREATE TABLE IF NOT EXISTS "${s}".user_roles (
  role_id SERIAL PRIMARY KEY,
  role_name VARCHAR(50) NOT NULL UNIQUE
);

INSERT INTO "${s}".user_roles (role_id, role_name) VALUES
  (1, 'Admin'),
  (2, 'Pump Attendant'),
  (3, 'Manager'),
  (4, 'Supervisor'),
  (5, 'Super Admin'),
  (6, 'Director')
ON CONFLICT (role_id) DO NOTHING;

SELECT setval(pg_get_serial_sequence('"${s}".user_roles', 'role_id'), 6, true);

CREATE TABLE IF NOT EXISTS "${s}".users_new (
  user_id SERIAL PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  username VARCHAR(80) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  mobile_no VARCHAR(30),
  role_id INTEGER NOT NULL DEFAULT 2 REFERENCES "${s}".user_roles(role_id),
  is_active BOOLEAN NOT NULL DEFAULT true,
  national_id VARCHAR(30),
  monthly_salary NUMERIC(12,2) DEFAULT 0,
  bank_name VARCHAR(100),
  bank_account VARCHAR(100),
  kra_pin VARCHAR(40),
  nhif_number VARCHAR(40),
  nssf_number VARCHAR(40),
  employment_date DATE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Stations & M-Pesa Credentials (Isolated per Customer)
CREATE TABLE IF NOT EXISTS "${s}".stations (
  station_id SERIAL PRIMARY KEY,
  station_code VARCHAR(30) NOT NULL UNIQUE,
  station_name VARCHAR(120) NOT NULL,
  station_type VARCHAR(50) DEFAULT 'petrol_station',
  physical_address VARCHAR(255),
  city VARCHAR(80),
  county VARCHAR(80),
  region VARCHAR(80),
  gps_latitude DECIMAL(10,8),
  gps_longitude DECIMAL(11,8),
  mpesa_till_number VARCHAR(30),
  mpesa_shortcode VARCHAR(30),
  mpesa_passkey VARCHAR(255),
  mpesa_consumer_key VARCHAR(255),
  mpesa_consumer_secret VARCHAR(255),
  stk_environment VARCHAR(20) DEFAULT 'production',
  stk_transaction_type VARCHAR(40) DEFAULT 'CustomerBuyGoodsOnline',
  stk_shortcode VARCHAR(30),
  stk_party_b VARCHAR(30),
  stk_passkey VARCHAR(255),
  stk_consumer_key VARCHAR(255),
  stk_consumer_secret VARCHAR(255),
  station_phone VARCHAR(30),
  station_email VARCHAR(120),
  manager_name VARCHAR(120),
  manager_phone VARCHAR(30),
  operating_hours_start TIME DEFAULT '06:00:00',
  operating_hours_end TIME DEFAULT '22:00:00',
  is_24_hours BOOLEAN DEFAULT true,
  is_active BOOLEAN DEFAULT true,
  is_online BOOLEAN DEFAULT true,
  last_sync_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  created_by UUID
);

INSERT INTO "${s}".stations (
  station_code, station_name, city, mpesa_till_number, mpesa_shortcode, is_active, is_online, is_24_hours
) VALUES (
  '${stCode}', '${stName}', '${city}', ${tillVal}, ${scVal}, true, true, true
) ON CONFLICT (station_code) DO NOTHING;

-- 3. Attendant <-> Station Bindings
CREATE TABLE IF NOT EXISTS "${s}".attendant_stations (
  id SERIAL PRIMARY KEY,
  attendant_id INTEGER NOT NULL REFERENCES "${s}".users_new(user_id) ON DELETE CASCADE,
  station_id INTEGER NOT NULL REFERENCES "${s}".stations(station_id) ON DELETE CASCADE,
  station_role VARCHAR(40) DEFAULT 'attendant',
  can_view_own_sales BOOLEAN DEFAULT true,
  can_process_sales BOOLEAN DEFAULT true,
  can_manage_shift BOOLEAN DEFAULT false,
  is_primary_station BOOLEAN DEFAULT true,
  assigned_at TIMESTAMPTZ DEFAULT NOW(),
  is_active BOOLEAN DEFAULT true,
  UNIQUE(attendant_id, station_id)
);

-- 4. Fuel Types, Pumps, Shifts & Pump Shifts
CREATE TABLE IF NOT EXISTS "${s}".fuel_types (
  fuel_type_id SERIAL PRIMARY KEY,
  fuel_name VARCHAR(80) NOT NULL,
  fuel_code VARCHAR(20),
  description TEXT,
  price_per_liter NUMERIC(10,2) NOT NULL DEFAULT 0,
  color_code VARCHAR(20) DEFAULT '#3B82F6',
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO "${s}".fuel_types (fuel_name, fuel_code, description, price_per_liter, color_code) VALUES
  ('Super Petrol', 'PMS', 'Unleaded Premium Petrol', 175.00, '#16A34A'),
  ('Diesel', 'AGO', 'Automotive Gas Oil', 165.00, '#D97706'),
  ('Kerosene', 'DPK', 'Dual Purpose Kerosene', 150.00, '#2563EB')
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS "${s}".pumps (
  pump_id SERIAL PRIMARY KEY,
  pump_name VARCHAR(60) NOT NULL,
  is_active BOOLEAN DEFAULT true,
  station_id INTEGER REFERENCES "${s}".stations(station_id),
  fuel_type_id INTEGER REFERENCES "${s}".fuel_types(fuel_type_id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "${s}".shifts (
  shift_id SERIAL PRIMARY KEY,
  shift_name VARCHAR(50) NOT NULL UNIQUE,
  start_time VARCHAR(20),
  end_time VARCHAR(20),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO "${s}".shifts (shift_id, shift_name, start_time, end_time) VALUES
  (4, 'Day Shift', '06:00:00', '18:00:00'),
  (5, 'Night Shift', '18:00:00', '06:00:00')
ON CONFLICT (shift_id) DO NOTHING;

SELECT setval(pg_get_serial_sequence('"${s}".shifts', 'shift_id'), 5, true);

CREATE TABLE IF NOT EXISTS "${s}".pump_shifts (
  pump_shift_id SERIAL PRIMARY KEY,
  pump_id INTEGER NOT NULL REFERENCES "${s}".pumps(pump_id),
  shift_id INTEGER NOT NULL REFERENCES "${s}".shifts(shift_id),
  attendant_id INTEGER NOT NULL REFERENCES "${s}".users_new(user_id),
  opening_reading NUMERIC(12,2) DEFAULT 0,
  closing_reading NUMERIC(12,2),
  opening_time TIMESTAMPTZ DEFAULT NOW(),
  closing_time TIMESTAMPTZ,
  amount_received NUMERIC(12,2) DEFAULT 0,
  is_closed BOOLEAN DEFAULT false,
  station_id INTEGER REFERENCES "${s}".stations(station_id),
  total_liters NUMERIC(12,2) DEFAULT 0,
  total_sales NUMERIC(12,2) DEFAULT 0,
  cash_sales NUMERIC(12,2) DEFAULT 0,
  mpesa_sales NUMERIC(12,2) DEFAULT 0,
  credit_sales NUMERIC(12,2) DEFAULT 0,
  shift_expenses NUMERIC(12,2) DEFAULT 0,
  opening_cash_float NUMERIC(12,2) DEFAULT 0,
  opening_dipstick_reading NUMERIC(12,2),
  fuel_price_per_liter NUMERIC(10,2),
  opening_sales_amount NUMERIC(12,2) DEFAULT 0,
  closing_dipstick_reading NUMERIC(12,2),
  closing_cash_float NUMERIC(12,2) DEFAULT 0,
  actual_cash_collected NUMERIC(12,2) DEFAULT 0,
  cash_variance NUMERIC(12,2) DEFAULT 0,
  handover_notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Sales, Lubricants & Credit Customers
CREATE TABLE IF NOT EXISTS "${s}".sales (
  sale_id SERIAL PRIMARY KEY,
  sale_id_no VARCHAR(60) NOT NULL UNIQUE,
  pump_shift_id INTEGER REFERENCES "${s}".pump_shifts(pump_shift_id),
  pump_id INTEGER REFERENCES "${s}".pumps(pump_id),
  attendant_id INTEGER REFERENCES "${s}".users_new(user_id),
  amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  liters_sold NUMERIC(12,3) DEFAULT 0,
  price_per_liter NUMERIC(10,2) DEFAULT 0,
  payment_method VARCHAR(30) DEFAULT 'cash',
  customer_mobile_no VARCHAR(30),
  transaction_status VARCHAR(30) DEFAULT 'PENDING',
  checkout_request_id VARCHAR(100),
  mpesa_receipt_number VARCHAR(60),
  mpesa_transaction_id INTEGER,
  station_id INTEGER REFERENCES "${s}".stations(station_id),
  fuel_type_id INTEGER REFERENCES "${s}".fuel_types(fuel_type_id),
  sale_time TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "${s}".lubricants (
  lubricant_id SERIAL PRIMARY KEY,
  lubricant_code VARCHAR(30) UNIQUE,
  lubricant_name VARCHAR(120) NOT NULL,
  brand VARCHAR(60),
  category VARCHAR(60),
  size_ml INTEGER DEFAULT 1000,
  unit VARCHAR(30) DEFAULT 'liters',
  buying_price NUMERIC(12,2) DEFAULT 0,
  selling_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  stock_quantity INTEGER DEFAULT 0,
  reorder_level INTEGER DEFAULT 5,
  color_code VARCHAR(20) DEFAULT '#F59E0B',
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "${s}".lubricant_sales (
  sale_id SERIAL PRIMARY KEY,
  station_id INTEGER REFERENCES "${s}".stations(station_id),
  lubricant_id INTEGER REFERENCES "${s}".lubricants(lubricant_id),
  attendant_id INTEGER REFERENCES "${s}".users_new(user_id),
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  payment_method VARCHAR(30) DEFAULT 'cash',
  mpesa_receipt VARCHAR(60),
  sale_time TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "${s}".gases (
  gas_id SERIAL PRIMARY KEY,
  gas_code VARCHAR(30) UNIQUE,
  gas_name VARCHAR(120) NOT NULL,
  brand VARCHAR(60),
  category VARCHAR(60) DEFAULT 'refill_13kg',
  weight_kg NUMERIC(8,2) NOT NULL DEFAULT 13,
  sale_type VARCHAR(30) NOT NULL DEFAULT 'refill',
  buying_price NUMERIC(12,2) DEFAULT 0,
  selling_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  stock_quantity INTEGER NOT NULL DEFAULT 0,
  empty_cylinders INTEGER NOT NULL DEFAULT 0,
  reorder_level INTEGER DEFAULT 5,
  color_code VARCHAR(20) DEFAULT '#0EA5E9',
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "${s}".gas_sales (
  sale_id SERIAL PRIMARY KEY,
  station_id INTEGER REFERENCES "${s}".stations(station_id),
  gas_id INTEGER REFERENCES "${s}".gases(gas_id),
  attendant_id INTEGER REFERENCES "${s}".users_new(user_id),
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  payment_method VARCHAR(30) DEFAULT 'mpesa',
  mpesa_receipt VARCHAR(60),
  sale_time TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "${s}".credit_customers (
  credit_customer_id SERIAL PRIMARY KEY,
  customer_name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  address TEXT,
  credit_limit NUMERIC(12,2) DEFAULT 0,
  outstanding_balance NUMERIC(12,2) DEFAULT 0,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "${s}".credit_payments (
  credit_payment_id SERIAL PRIMARY KEY,
  credit_customer_id INTEGER NOT NULL REFERENCES "${s}".credit_customers(credit_customer_id),
  amount NUMERIC(12,2) NOT NULL,
  payment_method TEXT DEFAULT 'cash',
  reference_number TEXT,
  notes TEXT,
  received_by TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. M-Pesa STK & C2B Transactions (Isolated Ledger)
CREATE TABLE IF NOT EXISTS "${s}".mpesa_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  checkout_request_id VARCHAR(120) UNIQUE NOT NULL,
  merchant_request_id VARCHAR(120),
  phone VARCHAR(30),
  amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  account_ref VARCHAR(80),
  user_id INTEGER,
  status VARCHAR(30) DEFAULT 'pending',
  mpesa_receipt VARCHAR(60),
  mpesa_receipt_number VARCHAR(60),
  result_desc TEXT,
  station_id INTEGER REFERENCES "${s}".stations(station_id),
  fcm_token TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "${s}".c2b_transactions (
  id SERIAL PRIMARY KEY,
  mpesa_receipt VARCHAR(60) NOT NULL UNIQUE,
  phone VARCHAR(100),
  amount NUMERIC(12,2) NOT NULL,
  transaction_time TIMESTAMPTZ DEFAULT NOW(),
  account_reference VARCHAR(120),
  customer_name VARCHAR(150),
  is_linked BOOLEAN DEFAULT false,
  linked_sale_id INTEGER REFERENCES "${s}".sales(sale_id),
  linked_at TIMESTAMPTZ,
  linked_by INTEGER,
  station_id INTEGER REFERENCES "${s}".stations(station_id),
  business_shortcode VARCHAR(30),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "${s}".c2b_station_settings (
  id SERIAL PRIMARY KEY,
  station_id INTEGER NOT NULL UNIQUE REFERENCES "${s}".stations(station_id) ON DELETE CASCADE,
  daraja_environment VARCHAR(20) NOT NULL DEFAULT 'production',
  register_version VARCHAR(10) NOT NULL DEFAULT 'v2',
  c2b_channel VARCHAR(30) NOT NULL DEFAULT 'buy_goods',
  c2b_environment VARCHAR(20) NOT NULL DEFAULT 'production',
  c2b_shortcode VARCHAR(30),
  c2b_till_number VARCHAR(30),
  c2b_consumer_key VARCHAR(255),
  c2b_consumer_secret VARCHAR(255),
  transaction_type VARCHAR(40) NOT NULL DEFAULT 'CustomerBuyGoodsOnline',
  response_type VARCHAR(20) NOT NULL DEFAULT 'Completed',
  confirmation_url TEXT,
  validation_url TEXT,
  stk_environment VARCHAR(20) NOT NULL DEFAULT 'production',
  stk_transaction_type VARCHAR(40) NOT NULL DEFAULT 'CustomerBuyGoodsOnline',
  stk_shortcode VARCHAR(30),
  stk_party_b VARCHAR(30),
  stk_consumer_key VARCHAR(255),
  stk_consumer_secret VARCHAR(255),
  stk_passkey VARCHAR(255),
  stk_callback_url TEXT,
  hide_creditor_c2b BOOLEAN NOT NULL DEFAULT true,
  auto_link_creditor_c2b BOOLEAN NOT NULL DEFAULT false,
  auto_lock_on_shift_close BOOLEAN NOT NULL DEFAULT true,
  apk_visibility_seconds INTEGER NOT NULL DEFAULT 180,
  last_registered_at TIMESTAMPTZ,
  last_register_status TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. Operations: Expenses, Refills, Dip Readings, Advances, Payroll & Licenses
CREATE TABLE IF NOT EXISTS "${s}".expenses (
  expense_id SERIAL PRIMARY KEY,
  expense_code VARCHAR(50),
  category VARCHAR(60),
  description TEXT,
  amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  station_id INTEGER REFERENCES "${s}".stations(station_id),
  vendor_name VARCHAR(120),
  invoice_number VARCHAR(60),
  expense_date DATE DEFAULT CURRENT_DATE,
  due_date DATE,
  status VARCHAR(30) DEFAULT 'approved',
  approved_by INTEGER,
  approved_date TIMESTAMPTZ,
  created_by INTEGER,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "${s}".dip_readings (
  dip_reading_id SERIAL PRIMARY KEY,
  station_id INTEGER REFERENCES "${s}".stations(station_id),
  fuel_type_id INTEGER REFERENCES "${s}".fuel_types(fuel_type_id),
  reading_liters NUMERIC(12,2) NOT NULL DEFAULT 0,
  reading_type VARCHAR(40) DEFAULT 'manual',
  recorded_by INTEGER,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "${s}".fuel_refills (
  refill_id SERIAL PRIMARY KEY,
  refill_code VARCHAR(50),
  station_id INTEGER REFERENCES "${s}".stations(station_id),
  fuel_type_id INTEGER REFERENCES "${s}".fuel_types(fuel_type_id),
  pump_id INTEGER REFERENCES "${s}".pumps(pump_id),
  supplier_name VARCHAR(120),
  delivery_note_no VARCHAR(80),
  quantity_liters NUMERIC(12,2) NOT NULL DEFAULT 0,
  cost_per_liter NUMERIC(10,2) DEFAULT 0,
  total_cost NUMERIC(14,2) DEFAULT 0,
  meter_reading_before NUMERIC(12,2),
  meter_reading_after NUMERIC(12,2),
  received_by INTEGER,
  delivery_date TIMESTAMPTZ DEFAULT NOW(),
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "${s}".salary_advances (
  advance_id SERIAL PRIMARY KEY,
  advance_code VARCHAR(50),
  user_id INTEGER REFERENCES "${s}".users_new(user_id),
  amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  request_date TIMESTAMPTZ DEFAULT NOW(),
  approved_date TIMESTAMPTZ,
  approved_by INTEGER,
  repayment_month VARCHAR(20),
  status VARCHAR(30) DEFAULT 'pending',
  reason TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "${s}".payroll (
  payroll_id SERIAL PRIMARY KEY,
  payroll_code VARCHAR(50),
  user_id INTEGER REFERENCES "${s}".users_new(user_id),
  pay_period VARCHAR(20),
  basic_salary NUMERIC(12,2) DEFAULT 0,
  overtime_hours NUMERIC(8,2) DEFAULT 0,
  overtime_pay NUMERIC(12,2) DEFAULT 0,
  allowances NUMERIC(12,2) DEFAULT 0,
  bonuses NUMERIC(12,2) DEFAULT 0,
  gross_salary NUMERIC(12,2) DEFAULT 0,
  paye NUMERIC(12,2) DEFAULT 0,
  nhif NUMERIC(12,2) DEFAULT 0,
  nssf NUMERIC(12,2) DEFAULT 0,
  housing_levy NUMERIC(12,2) DEFAULT 0,
  salary_advance_deduction NUMERIC(12,2) DEFAULT 0,
  other_deductions NUMERIC(12,2) DEFAULT 0,
  total_deductions NUMERIC(12,2) DEFAULT 0,
  net_salary NUMERIC(12,2) DEFAULT 0,
  payment_method VARCHAR(30) DEFAULT 'bank',
  payment_status VARCHAR(30) DEFAULT 'pending',
  payment_date TIMESTAMPTZ,
  payment_reference VARCHAR(100),
  mpesa_receipt VARCHAR(60),
  created_by INTEGER,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "${s}".app_licenses (
  license_id SERIAL PRIMARY KEY,
  license_key VARCHAR(120) UNIQUE NOT NULL,
  license_type VARCHAR(30),
  client_name VARCHAR(120),
  client_phone VARCHAR(40),
  duration_days INTEGER DEFAULT 365,
  max_devices INTEGER DEFAULT 3,
  is_activated BOOLEAN DEFAULT false,
  activation_device_id VARCHAR(120),
  activation_date TIMESTAMPTZ,
  expiration_date TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  created_by VARCHAR(60),
  activation_count INTEGER DEFAULT 0,
  last_check_date TIMESTAMPTZ,
  is_revoked BOOLEAN DEFAULT false,
  revoked_at TIMESTAMPTZ,
  revoked_reason TEXT,
  device_manufacturer VARCHAR(80),
  device_model VARCHAR(80)
);

-- 7b. Underground Tanks & Pump/Refill/Dip Linkage
${buildUndergroundTanksSql(s, false)}

-- 7c. Attendant Individual Cash Drops & Daily Banking Reconciliation
${buildCashDropsAndBankingSql(s, false)}

-- 7d. Employee Shorts & 2nd-of-Month Auto-Payroll Deductions
${buildEmployeeShortsSql(s, false)}

-- 7e. Return Fuel to Tank (RTT / Pump Testing / Excess Fueling)
${buildFuelReturnsSql(s, false)}

-- 8. Default Admin Account for New Customer (change password after first sign-in!)
-- Uses pgcrypto from either public or Supabase extensions schema
CREATE EXTENSION IF NOT EXISTS pgcrypto;
SET search_path TO "${s}", public, extensions;
INSERT INTO "${s}".users_new (full_name, username, password_hash, role_id, is_active)
VALUES (
  '${adminName}',
  '${adminUser}',
  crypt('${sqlEscape(input.adminPassword || "123456")}', gen_salt('bf', 10)),
  1,
  true
)
ON CONFLICT (username) DO NOTHING;
RESET search_path;

-- Bind initial admin cleanly to Station #1 inside "${s}".attendant_stations
INSERT INTO "${s}".attendant_stations (
  attendant_id, station_id, station_role, can_view_own_sales, can_process_sales, can_manage_shift, is_primary_station, is_active
)
SELECT u.user_id, st.station_id, 'station_admin', true, true, true, true, true
FROM "${s}".users_new u
CROSS JOIN "${s}".stations st
WHERE u.username = '${adminUser}'
ON CONFLICT (attendant_id, station_id) DO NOTHING;

-- Register in global public.tenant_directory so users log in with ZERO schema switching
CREATE TABLE IF NOT EXISTS public.tenant_directory (
  id SERIAL PRIMARY KEY,
  username VARCHAR(80) NOT NULL,
  schema_name VARCHAR(64) NOT NULL,
  station_name VARCHAR(120),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(username, schema_name)
);
CREATE INDEX IF NOT EXISTS idx_tenant_directory_username ON public.tenant_directory (lower(username));
ALTER TABLE public.tenant_directory ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='tenant_directory' AND policyname='Allow read/write tenant_directory') THEN
    CREATE POLICY "Allow read/write tenant_directory" ON public.tenant_directory FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;
GRANT ALL ON public.tenant_directory TO anon, authenticated, service_role;
INSERT INTO public.tenant_directory (username, schema_name, station_name, is_active)
VALUES (lower('${adminUser}'), '${s}', '${stName}', true)
ON CONFLICT (username, schema_name) DO UPDATE SET is_active = true, station_name = EXCLUDED.station_name;

-- 9. Permissions & Row-Level Policies for Supabase API (anon + authenticated + service_role)
GRANT USAGE ON SCHEMA "${s}" TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA "${s}" TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA "${s}" TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA "${s}" GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA "${s}" GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOR tbl IN
    SELECT tablename FROM pg_tables WHERE schemaname = '${s}'
  LOOP
    EXECUTE format('ALTER TABLE "${s}".%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "allow_all_${s}_policy" ON "${s}".%I;', tbl);
    EXECUTE format('CREATE POLICY "allow_all_${s}_policy" ON "${s}".%I FOR ALL USING (true) WITH CHECK (true);', tbl);
  END LOOP;
END $$;
`
}
