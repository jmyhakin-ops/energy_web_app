-- ============================================================================
-- ALPHA ENERGY POS — CLOSE SHIFT MANUAL NOZZLE READINGS, DRAFTS & VARIANCE
-- Stores separate Automatic (POS+RTT) vs Manual Physical Nozzle readings,
-- supports saving Draft readings BEFORE closing the shift (is_draft = true),
-- and keeps full variance intelligence columns per nozzle and per shift.
-- Apply to `public` or any tenant schema (replace `public` with e.g. `stn_riva`).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.shift_nozzle_readings (
  reading_id BIGSERIAL PRIMARY KEY,
  pump_shift_id INTEGER NOT NULL REFERENCES public.pump_shifts(pump_shift_id) ON DELETE CASCADE,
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
  CONSTRAINT uq_shift_nozzle_readings_line UNIQUE (pump_shift_id, line_key)
);

CREATE INDEX IF NOT EXISTS idx_shift_nozzle_readings_shift
  ON public.shift_nozzle_readings (pump_shift_id, is_draft);
CREATE INDEX IF NOT EXISTS idx_shift_nozzle_readings_pump
  ON public.shift_nozzle_readings (pump_id, recorded_at DESC);

-- Optional extended shift-level audit columns on pump_shifts
ALTER TABLE public.pump_shifts
  ADD COLUMN IF NOT EXISTS total_auto_liters NUMERIC(14,3) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS meter_variance_liters NUMERIC(14,3) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS meter_variance_kes NUMERIC(14,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rtt_liters NUMERIC(14,3) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rtt_amount NUMERIC(14,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS lubes_total NUMERIC(14,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS gases_total NUMERIC(14,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS visa_total NUMERIC(14,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cash_coins NUMERIC(14,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cash_notes NUMERIC(14,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS time_out_label VARCHAR(40),
  ADD COLUMN IF NOT EXISTS checked_by VARCHAR(120),
  ADD COLUMN IF NOT EXISTS draft_saved_at TIMESTAMPTZ;

GRANT ALL ON public.shift_nozzle_readings TO anon, authenticated, service_role;
GRANT USAGE, SELECT ON SEQUENCE public.shift_nozzle_readings_reading_id_seq TO anon, authenticated, service_role;

ALTER TABLE public.shift_nozzle_readings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "allow_all_shift_nozzle_readings" ON public.shift_nozzle_readings;
CREATE POLICY "allow_all_shift_nozzle_readings"
  ON public.shift_nozzle_readings
  FOR ALL USING (true) WITH CHECK (true);

-- ============================================================================
-- TENANT SCHEMA EXAMPLE (if using `stn_riva`, run the block below replacing schema name):
-- ============================================================================
-- CREATE TABLE IF NOT EXISTS stn_riva.shift_nozzle_readings (LIKE public.shift_nozzle_readings INCLUDING ALL);
-- ALTER TABLE stn_riva.shift_nozzle_readings
--   DROP CONSTRAINT IF EXISTS shift_nozzle_readings_pump_shift_id_fkey;
-- ALTER TABLE stn_riva.shift_nozzle_readings
--   ADD CONSTRAINT shift_nozzle_readings_pump_shift_id_fkey
--   FOREIGN KEY (pump_shift_id) REFERENCES stn_riva.pump_shifts(pump_shift_id) ON DELETE CASCADE;
-- ALTER TABLE stn_riva.pump_shifts
--   ADD COLUMN IF NOT EXISTS total_auto_liters NUMERIC(14,3) DEFAULT 0,
--   ADD COLUMN IF NOT EXISTS meter_variance_liters NUMERIC(14,3) DEFAULT 0,
--   ADD COLUMN IF NOT EXISTS meter_variance_kes NUMERIC(14,2) DEFAULT 0,
--   ADD COLUMN IF NOT EXISTS rtt_liters NUMERIC(14,3) DEFAULT 0,
--   ADD COLUMN IF NOT EXISTS rtt_amount NUMERIC(14,2) DEFAULT 0,
--   ADD COLUMN IF NOT EXISTS lubes_total NUMERIC(14,2) DEFAULT 0,
--   ADD COLUMN IF NOT EXISTS gases_total NUMERIC(14,2) DEFAULT 0,
--   ADD COLUMN IF NOT EXISTS visa_total NUMERIC(14,2) DEFAULT 0,
--   ADD COLUMN IF NOT EXISTS cash_coins NUMERIC(14,2) DEFAULT 0,
--   ADD COLUMN IF NOT EXISTS cash_notes NUMERIC(14,2) DEFAULT 0,
--   ADD COLUMN IF NOT EXISTS time_out_label VARCHAR(40),
--   ADD COLUMN IF NOT EXISTS checked_by VARCHAR(120),
--   ADD COLUMN IF NOT EXISTS draft_saved_at TIMESTAMPTZ;
-- GRANT USAGE ON SCHEMA stn_riva TO anon, authenticated, service_role;
-- GRANT ALL ON stn_riva.shift_nozzle_readings TO anon, authenticated, service_role;
-- GRANT ALL ON SEQUENCE stn_riva.shift_nozzle_readings_reading_id_seq TO anon, authenticated, service_role;
-- ALTER TABLE stn_riva.shift_nozzle_readings ENABLE ROW LEVEL SECURITY;
-- DROP POLICY IF EXISTS "allow_all_shift_nozzle_readings_stn_riva" ON stn_riva.shift_nozzle_readings;
-- CREATE POLICY "allow_all_shift_nozzle_readings_stn_riva"
--   ON stn_riva.shift_nozzle_readings FOR ALL USING (true) WITH CHECK (true);
