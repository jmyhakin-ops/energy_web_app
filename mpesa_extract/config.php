<?php
/**
 * DATABASE & M-PESA CONFIGURATION
 * 
 * Update these values for your environment
 */

// =====================================================
// DATABASE CONFIGURATION (PostgreSQL Example)
// =====================================================

$DB_CONFIG = [
    'host'     => getenv('DB_HOST') ?: 'localhost',
    'port'     => getenv('DB_PORT') ?: '5432',
    'database' => getenv('DB_NAME') ?: 'your_database',
    'username' => getenv('DB_USER') ?: 'your_username',
    'password' => getenv('DB_PASS') ?: 'your_password'
];

// Create PDO connection
try {
    $dsn = sprintf(
        "pgsql:host=%s;port=%s;dbname=%s",
        $DB_CONFIG['host'],
        $DB_CONFIG['port'],
        $DB_CONFIG['database']
    );
    
    $conn = new PDO($dsn, $DB_CONFIG['username'], $DB_CONFIG['password'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false
    ]);
    
} catch (PDOException $e) {
    error_log("Database connection failed: " . $e->getMessage());
    $conn = null;
}

// =====================================================
// ALTERNATIVE: MySQL Configuration
// =====================================================

/*
$DB_CONFIG = [
    'host'     => getenv('DB_HOST') ?: 'localhost',
    'port'     => getenv('DB_PORT') ?: '3306',
    'database' => getenv('DB_NAME') ?: 'your_database',
    'username' => getenv('DB_USER') ?: 'your_username',
    'password' => getenv('DB_PASS') ?: 'your_password'
];

try {
    $dsn = sprintf(
        "mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4",
        $DB_CONFIG['host'],
        $DB_CONFIG['port'],
        $DB_CONFIG['database']
    );
    
    $conn = new PDO($dsn, $DB_CONFIG['username'], $DB_CONFIG['password'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false
    ]);
    
} catch (PDOException $e) {
    error_log("Database connection failed: " . $e->getMessage());
    $conn = null;
}
*/

// =====================================================
// M-PESA CONFIGURATION
// =====================================================

// These can also be set in stkpush.php directly
// or loaded from environment variables

/*
Environment variables you should set:

MPESA_CONSUMER_KEY=your_consumer_key
MPESA_CONSUMER_SECRET=your_consumer_secret  
MPESA_SHORTCODE=174379
MPESA_PASSKEY=your_passkey
MPESA_TILL_NUMBER=174379
MPESA_CALLBACK_URL=https://yourdomain.com/callback.php
MPESA_ENV=production  # or 'sandbox' for testing
*/
