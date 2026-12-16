/**
 * Reusable idempotent PostgreSQL DDL for LPG / Cooking Gas Cylinders (`gases` & `gas_sales`).
 * Used by both `tenant-schema-sql.ts` (for new isolated schemas) and `/dashboard/gases` setup banner.
 */
export function buildGasesTablesSql(schema = "stn_riva", includeGrants = true): string {
  const cleanSchema = (schema || "public").replace(/[^a-zA-Z0-9_]/g, "") || "public"
  const policyName = `allow_all_gases_${cleanSchema}_policy`

  const grantBlock = includeGrants
    ? `
GRANT USAGE ON SCHEMA "${cleanSchema}" TO anon, authenticated, service_role;
GRANT ALL ON "${cleanSchema}".gases TO anon, authenticated, service_role;
GRANT ALL ON "${cleanSchema}".gas_sales TO anon, authenticated, service_role;
GRANT ALL ON SEQUENCE "${cleanSchema}".gases_gas_id_seq TO anon, authenticated, service_role;
GRANT ALL ON SEQUENCE "${cleanSchema}".gas_sales_sale_id_seq TO anon, authenticated, service_role;

ALTER TABLE "${cleanSchema}".gases ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "${policyName}_items" ON "${cleanSchema}".gases;
CREATE POLICY "${policyName}_items" ON "${cleanSchema}".gases FOR ALL USING (true) WITH CHECK (true);

ALTER TABLE "${cleanSchema}".gas_sales ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "${policyName}_sales" ON "${cleanSchema}".gas_sales;
CREATE POLICY "${policyName}_sales" ON "${cleanSchema}".gas_sales FOR ALL USING (true) WITH CHECK (true);`
    : ""

  return `CREATE TABLE IF NOT EXISTS "${cleanSchema}".gases (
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

CREATE TABLE IF NOT EXISTS "${cleanSchema}".gas_sales (
  sale_id SERIAL PRIMARY KEY,
  station_id INTEGER REFERENCES "${cleanSchema}".stations(station_id),
  gas_id INTEGER REFERENCES "${cleanSchema}".gases(gas_id),
  attendant_id INTEGER REFERENCES "${cleanSchema}".users_new(user_id),
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  payment_method VARCHAR(30) DEFAULT 'mpesa',
  mpesa_receipt VARCHAR(60),
  sale_time TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO "${cleanSchema}".gases (
  gas_code, gas_name, brand, category, weight_kg, sale_type, buying_price, selling_price, stock_quantity, empty_cylinders, reorder_level, color_code
) VALUES
  ('GAS01', 'ProGas 6kg Refill', 'ProGas', 'refill_6kg', 6, 'refill', 950, 1200, 18, 4, 5, '#0EA5E9'),
  ('GAS02', 'ProGas 13kg Refill', 'ProGas', 'refill_13kg', 13, 'refill', 2350, 2850, 15, 3, 5, '#0284C7'),
  ('GAS03', 'K-Gas 6kg Refill', 'K-Gas', 'refill_6kg', 6, 'refill', 950, 1250, 14, 2, 5, '#10B981'),
  ('GAS04', 'K-Gas 13kg Refill', 'K-Gas', 'refill_13kg', 13, 'refill', 2400, 2900, 12, 2, 5, '#059669'),
  ('GAS05', 'TotalEnergies 6kg Full Cylinder', 'TotalEnergies', 'full_6kg', 6, 'full_cylinder', 3600, 4400, 8, 0, 3, '#6366F1'),
  ('GAS06', 'TotalEnergies 13kg Full Cylinder', 'TotalEnergies', 'full_13kg', 13, 'full_cylinder', 5800, 7200, 6, 0, 3, '#4F46E5')
ON CONFLICT (gas_code) DO NOTHING;${grantBlock}`
}
