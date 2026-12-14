-- Multi-Station Safaricom Daraja C2B Settings & Non-Clashing Isolation Schema
-- Safe & idempotent: preserves all existing stations, C2B transactions, and APK logic.

-- 1. Ensure stations table has all M-Pesa Daraja credential columns
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='stations' AND column_name='mpesa_till_number') THEN
    ALTER TABLE public.stations ADD COLUMN mpesa_till_number VARCHAR(30);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='stations' AND column_name='mpesa_shortcode') THEN
    ALTER TABLE public.stations ADD COLUMN mpesa_shortcode VARCHAR(30);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='stations' AND column_name='mpesa_passkey') THEN
    ALTER TABLE public.stations ADD COLUMN mpesa_passkey VARCHAR(255);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='stations' AND column_name='mpesa_consumer_key') THEN
    ALTER TABLE public.stations ADD COLUMN mpesa_consumer_key VARCHAR(255);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='stations' AND column_name='mpesa_consumer_secret') THEN
    ALTER TABLE public.stations ADD COLUMN mpesa_consumer_secret VARCHAR(255);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='stations' AND column_name='stk_environment') THEN
    ALTER TABLE public.stations ADD COLUMN stk_environment VARCHAR(20) DEFAULT 'production';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='stations' AND column_name='stk_transaction_type') THEN
    ALTER TABLE public.stations ADD COLUMN stk_transaction_type VARCHAR(40) DEFAULT 'CustomerBuyGoodsOnline';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='stations' AND column_name='stk_shortcode') THEN
    ALTER TABLE public.stations ADD COLUMN stk_shortcode VARCHAR(30);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='stations' AND column_name='stk_party_b') THEN
    ALTER TABLE public.stations ADD COLUMN stk_party_b VARCHAR(30);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='stations' AND column_name='stk_consumer_key') THEN
    ALTER TABLE public.stations ADD COLUMN stk_consumer_key VARCHAR(255);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='stations' AND column_name='stk_consumer_secret') THEN
    ALTER TABLE public.stations ADD COLUMN stk_consumer_secret VARCHAR(255);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='stations' AND column_name='stk_passkey') THEN
    ALTER TABLE public.stations ADD COLUMN stk_passkey VARCHAR(255);
  END IF;
END $$;

-- 2. Extended Per-Station C2B & STK Separated Settings (shared by Web App & Android APK)
CREATE TABLE IF NOT EXISTS public.c2b_station_settings (
  id SERIAL PRIMARY KEY,
  station_id INTEGER NOT NULL UNIQUE REFERENCES public.stations(station_id) ON DELETE CASCADE,
  daraja_environment VARCHAR(20) NOT NULL DEFAULT 'production', -- C2B environment
  register_version VARCHAR(10) NOT NULL DEFAULT 'v2',           -- 'v2' (new Daraja) | 'v1' (legacy)
  c2b_channel VARCHAR(30) NOT NULL DEFAULT 'buy_goods',         -- 'buy_goods' | 'paybill'
  c2b_environment VARCHAR(20) NOT NULL DEFAULT 'production',
  c2b_shortcode VARCHAR(30),
  c2b_till_number VARCHAR(30),
  c2b_consumer_key VARCHAR(255),
  c2b_consumer_secret VARCHAR(255),
  transaction_type VARCHAR(40) NOT NULL DEFAULT 'CustomerBuyGoodsOnline',
  response_type VARCHAR(20) NOT NULL DEFAULT 'Completed',       -- 'Completed' | 'Cancelled'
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
  last_registered_at TIMESTAMP WITH TIME ZONE,
  last_register_status TEXT,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Upgrade existing c2b_station_settings tables safely if already created previously
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='c2b_station_settings' AND column_name='c2b_shortcode') THEN
    ALTER TABLE public.c2b_station_settings
      ADD COLUMN IF NOT EXISTS c2b_environment VARCHAR(20) NOT NULL DEFAULT 'production',
      ADD COLUMN IF NOT EXISTS c2b_shortcode VARCHAR(30),
      ADD COLUMN IF NOT EXISTS c2b_till_number VARCHAR(30),
      ADD COLUMN IF NOT EXISTS c2b_consumer_key VARCHAR(255),
      ADD COLUMN IF NOT EXISTS c2b_consumer_secret VARCHAR(255),
      ADD COLUMN IF NOT EXISTS stk_environment VARCHAR(20) NOT NULL DEFAULT 'production',
      ADD COLUMN IF NOT EXISTS stk_transaction_type VARCHAR(40) NOT NULL DEFAULT 'CustomerBuyGoodsOnline',
      ADD COLUMN IF NOT EXISTS stk_shortcode VARCHAR(30),
      ADD COLUMN IF NOT EXISTS stk_party_b VARCHAR(30),
      ADD COLUMN IF NOT EXISTS stk_consumer_key VARCHAR(255),
      ADD COLUMN IF NOT EXISTS stk_consumer_secret VARCHAR(255),
      ADD COLUMN IF NOT EXISTS stk_passkey VARCHAR(255);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_c2b_station_settings_station_id
  ON public.c2b_station_settings(station_id);

-- 3. Ensure anon/authenticated/service access works smoothly for Settings sync & callbacks
ALTER TABLE public.c2b_station_settings ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='c2b_station_settings' AND policyname='Allow public read/write c2b_station_settings'
  ) THEN
    CREATE POLICY "Allow public read/write c2b_station_settings"
      ON public.c2b_station_settings
      FOR ALL
      USING (true)
      WITH CHECK (true);
  END IF;
END $$;

GRANT ALL ON public.c2b_station_settings TO anon, authenticated, service_role;
GRANT USAGE, SELECT ON SEQUENCE c2b_station_settings_id_seq TO anon, authenticated, service_role;

-- 4. Track receiving ShortCode & station matching on c2b_transactions cleanly
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='c2b_transactions') THEN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='c2b_transactions' AND column_name='business_shortcode') THEN
      ALTER TABLE public.c2b_transactions ADD COLUMN business_shortcode VARCHAR(30);
    END IF;
    CREATE INDEX IF NOT EXISTS idx_c2b_tx_station_linked ON public.c2b_transactions(station_id, is_linked, created_at DESC);
  END IF;
END $$;
