-- =====================================================
-- M-PESA TRANSACTIONS TABLE
-- Create this table in your database to store STK Push transactions
-- =====================================================

-- PostgreSQL Version
CREATE TABLE IF NOT EXISTS mpesa_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- M-Pesa identifiers
    checkout_request_id VARCHAR(100) UNIQUE NOT NULL,
    merchant_request_id VARCHAR(100),
    
    -- Transaction details
    phone VARCHAR(20) NOT NULL,
    amount DECIMAL(12, 2) NOT NULL,
    account_ref VARCHAR(100),
    
    -- Payment status
    status VARCHAR(20) DEFAULT 'pending', -- pending, completed, failed, cancelled
    result_code INTEGER,
    result_desc TEXT,
    
    -- M-Pesa confirmation details (populated by callback)
    mpesa_receipt_number VARCHAR(50),
    transaction_date TIMESTAMP,
    
    -- Your business references (optional)
    user_id VARCHAR(100),
    order_id VARCHAR(100),
    
    -- Timestamps
    created_at TIMESTAMP DEFAULT NOW(),
    completed_at TIMESTAMP,
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Create indexes for faster queries
CREATE INDEX IF NOT EXISTS idx_mpesa_checkout ON mpesa_transactions(checkout_request_id);
CREATE INDEX IF NOT EXISTS idx_mpesa_status ON mpesa_transactions(status);
CREATE INDEX IF NOT EXISTS idx_mpesa_phone ON mpesa_transactions(phone);
CREATE INDEX IF NOT EXISTS idx_mpesa_receipt ON mpesa_transactions(mpesa_receipt_number);
CREATE INDEX IF NOT EXISTS idx_mpesa_created ON mpesa_transactions(created_at);

-- =====================================================
-- MySQL Version (Alternative)
-- =====================================================

/*
CREATE TABLE IF NOT EXISTS mpesa_transactions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    
    -- M-Pesa identifiers
    checkout_request_id VARCHAR(100) UNIQUE NOT NULL,
    merchant_request_id VARCHAR(100),
    
    -- Transaction details
    phone VARCHAR(20) NOT NULL,
    amount DECIMAL(12, 2) NOT NULL,
    account_ref VARCHAR(100),
    
    -- Payment status
    status VARCHAR(20) DEFAULT 'pending',
    result_code INT,
    result_desc TEXT,
    
    -- M-Pesa confirmation details
    mpesa_receipt_number VARCHAR(50),
    transaction_date DATETIME,
    
    -- Your business references
    user_id VARCHAR(100),
    order_id VARCHAR(100),
    
    -- Timestamps
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    completed_at DATETIME,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    INDEX idx_checkout (checkout_request_id),
    INDEX idx_status (status),
    INDEX idx_phone (phone),
    INDEX idx_receipt (mpesa_receipt_number),
    INDEX idx_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
*/

-- =====================================================
-- SAMPLE QUERIES
-- =====================================================

-- Get transaction by checkout_request_id
-- SELECT * FROM mpesa_transactions WHERE checkout_request_id = 'ws_CO_xxxxx';

-- Get all successful transactions today
-- SELECT * FROM mpesa_transactions 
-- WHERE status = 'completed' 
-- AND DATE(created_at) = CURRENT_DATE
-- ORDER BY created_at DESC;

-- Get pending transactions older than 5 minutes (may need status check)
-- SELECT * FROM mpesa_transactions 
-- WHERE status = 'pending' 
-- AND created_at < NOW() - INTERVAL '5 minutes'
-- ORDER BY created_at ASC;

-- Get total revenue today
-- SELECT SUM(amount) as total_revenue, COUNT(*) as transaction_count
-- FROM mpesa_transactions 
-- WHERE status = 'completed' 
-- AND DATE(created_at) = CURRENT_DATE;
