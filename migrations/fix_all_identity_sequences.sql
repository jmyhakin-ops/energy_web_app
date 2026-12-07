-- =====================================================================
-- FIX ALL IDENTITY / SERIAL SEQUENCES IN SUPABASE POSTGRESQL
-- Run this once in Supabase Dashboard -> SQL Editor -> New Query
--
-- Why: Rows were restored with explicit primary keys (GENERATED ALWAYS),
-- leaving PostgreSQL identity sequences at 1..3 and causing HTTP 409 /
-- PostgreSQL 23505 ("duplicate key value violates unique constraint *_pkey")
-- when creating new records from the web or mobile app.
-- =====================================================================

DO $$
DECLARE
    tbl_name TEXT;
    pk_col TEXT;
    seq_name TEXT;
    max_val BIGINT;
    tables_pks TEXT[][] := ARRAY[
        ['stations', 'station_id'],
        ['pumps', 'pump_id'],
        ['fuel_types', 'fuel_type_id'],
        ['users_new', 'user_id'],
        ['user_roles', 'role_id'],
        ['attendant_stations', 'id'],
        ['shifts', 'shift_id'],
        ['pump_shifts', 'pump_shift_id'],
        ['sales', 'sale_id'],
        ['fuel_refills', 'refill_id'],
        ['expenses', 'expense_id'],
        ['dip_readings', 'dip_reading_id'],
        ['lubricants', 'lubricant_id'],
        ['lubricant_sales', 'sale_id'],
        ['salary_advances', 'advance_id'],
        ['payroll', 'payroll_id'],
        ['credit_customers', 'credit_customer_id'],
        ['credit_payments', 'credit_payment_id'],
        ['vouchers', 'voucher_id'],
        ['c2b_transactions', 'id'],
        ['mpesa_transactions', 'id'],
        ['station_daily_summaries', 'id'],
        ['user_stations', 'id']
    ];
    pair_idx INT;
BEGIN
    FOR pair_idx IN 1 .. array_length(tables_pks, 1) LOOP
        tbl_name := tables_pks[pair_idx][1];
        pk_col := tables_pks[pair_idx][2];

        IF to_regclass('public.' || tbl_name) IS NOT NULL THEN
            seq_name := pg_get_serial_sequence('public.' || tbl_name, pk_col);
            IF seq_name IS NOT NULL THEN
                EXECUTE format('SELECT COALESCE(MAX(%I), 0) FROM public.%I', pk_col, tbl_name) INTO max_val;
                IF max_val > 0 THEN
                    EXECUTE format('SELECT setval(%L, %s, true)', seq_name, max_val);
                ELSE
                    EXECUTE format('SELECT setval(%L, 1, false)', seq_name);
                END IF;
                RAISE NOTICE 'Synced %.% (%) -> max=%', tbl_name, pk_col, seq_name, max_val;
            END IF;
        END IF;
    END LOOP;
END $$;
