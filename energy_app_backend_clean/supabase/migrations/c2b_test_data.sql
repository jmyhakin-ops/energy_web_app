-- ============================================================
-- C2B TEST DATA - Insert sample M-Pesa payments for testing
-- Run this AFTER running c2b_transactions.sql
-- ============================================================

-- First, make sure the c2b_transactions table exists
-- (Run c2b_transactions.sql first if you haven't)

-- Insert test C2B transactions (simulating payments to your Till)
INSERT INTO public.c2b_transactions (
    mpesa_receipt,
    phone,
    amount,
    transaction_time,
    account_reference,
    customer_name,
    is_linked,
    station_id,
    created_at
) VALUES 
-- Test Payment 1: KES 500
(
    'SFJ7TEST001',
    '254712345678',
    500.00,
    NOW() - INTERVAL '5 minutes',
    'FUEL',
    'John Doe',
    false,
    NULL,
    NOW() - INTERVAL '5 minutes'
),
-- Test Payment 2: KES 1,000
(
    'SFJ7TEST002',
    '254711223344',
    1000.00,
    NOW() - INTERVAL '3 minutes',
    'PETROL',
    'Jane Smith',
    false,
    NULL,
    NOW() - INTERVAL '3 minutes'
),
-- Test Payment 3: KES 2,500
(
    'SFJ7TEST003',
    '254700112233',
    2500.00,
    NOW() - INTERVAL '1 minute',
    'DIESEL',
    'Peter Kamau',
    false,
    NULL,
    NOW() - INTERVAL '1 minute'
),
-- Test Payment 4: KES 750
(
    'SFJ7TEST004',
    '254799887766',
    750.00,
    NOW(),
    'FUEL',
    'Mary Wanjiku',
    false,
    NULL,
    NOW()
),
-- Test Payment 5: KES 3,000
(
    'SFJ7TEST005',
    '254755443322',
    3000.00,
    NOW(),
    'SUPER',
    'James Ochieng',
    false,
    NULL,
    NOW()
);

-- Verify the data was inserted
SELECT 
    id,
    mpesa_receipt,
    phone,
    amount,
    customer_name,
    is_linked,
    created_at
FROM c2b_transactions 
WHERE is_linked = false
ORDER BY created_at DESC;

-- ============================================================
-- CLEANUP: To remove test data, run:
-- DELETE FROM c2b_transactions WHERE mpesa_receipt LIKE 'SFJ7TEST%';
-- ============================================================
