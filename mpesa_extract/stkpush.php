<?php
/**
 * M-PESA STK PUSH API
 * 
 * This script initiates M-Pesa STK Push (Lipa Na M-Pesa Online) requests.
 * Sends a payment prompt to the customer's phone.
 * 
 * @version 1.0.0
 * 
 * REQUIRED: Include config.php with database connection ($conn) and M-Pesa credentials
 */

ob_start();
error_reporting(0);
ini_set('display_errors', 0);
ini_set('log_errors', 1);

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

// Handle preflight requests
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit(0);
}

// =====================================================
// CONFIGURATION - Update these values
// =====================================================
$MPESA_CONFIG = [
    'consumer_key'    => getenv('MPESA_CONSUMER_KEY') ?: 'YOUR_CONSUMER_KEY',
    'consumer_secret' => getenv('MPESA_CONSUMER_SECRET') ?: 'YOUR_CONSUMER_SECRET',
    'shortcode'       => getenv('MPESA_SHORTCODE') ?: '174379',           // Business shortcode
    'passkey'         => getenv('MPESA_PASSKEY') ?: 'YOUR_PASSKEY',
    'till_number'     => getenv('MPESA_TILL_NUMBER') ?: '174379',         // Till number for Buy Goods
    'callback_url'    => getenv('MPESA_CALLBACK_URL') ?: 'https://yourdomain.com/callback.php',
    'environment'     => getenv('MPESA_ENV') ?: 'production'              // 'sandbox' or 'production'
];

// =====================================================
// HELPER FUNCTIONS
// =====================================================

function logMessage($message) {
    error_log("[MPESA-STK " . date('Y-m-d H:i:s') . "] " . $message);
}

function respond($success, $message, $data = []) {
    ob_end_clean();
    header('Content-Type: application/json');
    
    $response = array_merge([
        'success' => $success,
        'message' => $message,
        'timestamp' => date('Y-m-d H:i:s')
    ], $data);
    
    echo json_encode($response, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function getApiBaseUrl($environment) {
    return $environment === 'sandbox' 
        ? 'https://sandbox.safaricom.co.ke' 
        : 'https://api.safaricom.co.ke';
}

// =====================================================
// ACCESS TOKEN (WITH CACHING)
// =====================================================

function getAccessToken($config) {
    $cacheFile = sys_get_temp_dir() . '/mpesa_token_' . md5($config['consumer_key']) . '.json';
    
    // Check cache first
    if (file_exists($cacheFile)) {
        $cache = json_decode(file_get_contents($cacheFile), true);
        if ($cache && isset($cache['token']) && isset($cache['expires'])) {
            if (time() < $cache['expires']) {
                logMessage("Using cached access token");
                return $cache['token'];
            }
        }
    }
    
    // Fetch new token from Safaricom
    logMessage("Fetching new access token...");
    
    $baseUrl = getApiBaseUrl($config['environment']);
    $url = $baseUrl . '/oauth/v1/generate?grant_type=client_credentials';
    $credentials = base64_encode($config['consumer_key'] . ':' . $config['consumer_secret']);
    
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_HTTPHEADER => ["Authorization: Basic $credentials"],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_TIMEOUT => 15,
        CURLOPT_CONNECTTIMEOUT => 5
    ]);
    
    $result = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $curlError = curl_error($ch);
    curl_close($ch);
    
    if ($curlError) {
        logMessage("cURL Error: $curlError");
        return null;
    }
    
    if ($httpCode != 200) {
        logMessage("Token request failed with HTTP $httpCode");
        return null;
    }
    
    $json = json_decode($result, true);
    $accessToken = $json['access_token'] ?? null;
    $expiresIn = $json['expires_in'] ?? 3600;
    
    if ($accessToken) {
        // Cache token for 50 minutes (tokens expire in 60 minutes)
        $cache = [
            'token' => $accessToken,
            'expires' => time() + min($expiresIn - 600, 3000)
        ];
        file_put_contents($cacheFile, json_encode($cache));
        logMessage("Token cached successfully");
    }
    
    return $accessToken;
}

// =====================================================
// STK PUSH REQUEST
// =====================================================

function sendStkPush($accessToken, $config, $phone, $amount, $accountRef, $description) {
    $baseUrl = getApiBaseUrl($config['environment']);
    $url = $baseUrl . '/mpesa/stkpush/v1/processrequest';
    
    $timestamp = date('YmdHis');
    $password = base64_encode($config['shortcode'] . $config['passkey'] . $timestamp);
    
    $requestBody = [
        'BusinessShortCode' => $config['shortcode'],
        'Password' => $password,
        'Timestamp' => $timestamp,
        'TransactionType' => 'CustomerBuyGoodsOnline',  // Use 'CustomerPayBillOnline' for Paybill
        'Amount' => (int)$amount,
        'PartyA' => $phone,
        'PartyB' => $config['till_number'],
        'PhoneNumber' => $phone,
        'CallBackURL' => $config['callback_url'],
        'AccountReference' => $accountRef,
        'TransactionDesc' => $description
    ];
    
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_HTTPHEADER => [
            'Content-Type: application/json',
            'Authorization: Bearer ' . $accessToken
        ],
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => json_encode($requestBody),
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_TIMEOUT => 30,
        CURLOPT_CONNECTTIMEOUT => 10
    ]);
    
    $result = curl_exec($ch);
    $curlError = curl_error($ch);
    curl_close($ch);
    
    if ($curlError) {
        logMessage("STK cURL error: $curlError");
        return null;
    }
    
    return json_decode($result, true);
}

// =====================================================
// PHONE NUMBER VALIDATION & FORMATTING
// =====================================================

function formatPhoneNumber($phone) {
    // Remove all non-numeric characters
    $phone = preg_replace('/[^0-9]/', '', $phone);
    
    // Kenyan phone number patterns:
    // - 07XX XXX XXX (Safaricom, Airtel, Telkom)
    // - 011X XXX XXX (new Safaricom: 0110-0115)
    // - 010X XXX XXX (new Airtel: 0100-0109)
    // - 254XXXXXXXXX (international format)
    
    // Convert 0XX to 254XX format
    if (preg_match('/^0(7\d{8}|1[01]\d{7})$/', $phone)) {
        $phone = '254' . substr($phone, 1);
    } elseif (preg_match('/^(7\d{8}|1[01]\d{7})$/', $phone)) {
        $phone = '254' . $phone;
    }
    
    return $phone;
}

function validatePhoneNumber($phone) {
    // Valid: 254 + (7xxxxxxxx OR 10xxxxxxx OR 11xxxxxxx)
    return preg_match('/^254(7\d{8}|1[01]\d{7})$/', $phone);
}

// =====================================================
// MAIN PROCESSING
// =====================================================

logMessage("=== NEW STK PUSH REQUEST ===");

// Load database config (optional - remove if not using database)
try {
    if (file_exists('config.php')) {
        require_once 'config.php';
    }
} catch (Exception $e) {
    logMessage("Config load warning: " . $e->getMessage());
}

// Get input
$rawInput = file_get_contents('php://input');
$input = json_decode($rawInput, true);

if (json_last_error() !== JSON_ERROR_NONE) {
    respond(false, "Invalid JSON input");
}

// Extract and validate parameters
$amount = isset($input['amount']) ? (float)$input['amount'] : 0;
$phone = isset($input['phone']) ? trim($input['phone']) : '';
$accountRef = isset($input['account']) ? $input['account'] : 'REF-' . time();
$description = isset($input['description']) ? $input['description'] : 'Payment';

// Optional fields (for database storage)
$userId = $input['user_id'] ?? null;
$orderId = $input['order_id'] ?? null;

logMessage("Request - Phone: $phone, Amount: $amount, Account: $accountRef");

// Validate phone
if (empty($phone)) {
    respond(false, "Phone number is required");
}

$phone = formatPhoneNumber($phone);

if (!validatePhoneNumber($phone)) {
    respond(false, "Invalid phone number format. Use: 07XXXXXXXX, 0110XXXXXX, or 254XXXXXXXXX");
}

// Validate amount
if ($amount < 1) {
    respond(false, "Amount must be at least 1 KES");
}

// Get access token
$accessToken = getAccessToken($MPESA_CONFIG);

if (!$accessToken) {
    respond(false, "Failed to authenticate with M-Pesa. Please try again.");
}

// Send STK Push
$stkResponse = sendStkPush($accessToken, $MPESA_CONFIG, $phone, $amount, $accountRef, $description);

if (!$stkResponse || !is_array($stkResponse)) {
    respond(false, "Invalid response from M-Pesa API. Please try again.");
}

// Check for M-Pesa errors
if (isset($stkResponse['errorCode'])) {
    $errorMessage = $stkResponse['errorMessage'] ?? 'Unknown error';
    respond(false, "M-Pesa Error: $errorMessage");
}

// Check response code
if (($stkResponse['ResponseCode'] ?? '1') == '0') {
    $checkoutRequestID = $stkResponse['CheckoutRequestID'] ?? '';
    $merchantRequestID = $stkResponse['MerchantRequestID'] ?? '';
    $customerMessage = $stkResponse['CustomerMessage'] ?? 'Enter M-Pesa PIN on your phone';
    
    if (empty($checkoutRequestID)) {
        respond(false, "M-Pesa accepted but CheckoutRequestID missing.");
    }
    
    logMessage("SUCCESS - CheckoutRequestID: $checkoutRequestID");
    
    // =====================================================
    // SAVE TO DATABASE (Optional - customize as needed)
    // =====================================================
    $transactionId = null;
    
    if (isset($conn) && $conn !== null) {
        try {
            $stmt = $conn->prepare("
                INSERT INTO mpesa_transactions 
                (checkout_request_id, merchant_request_id, phone, amount, 
                 account_ref, user_id, status, created_at)
                VALUES 
                (:checkout, :merchant, :phone, :amount, 
                 :account, :user_id, 'pending', NOW())
                RETURNING id
            ");
            
            $stmt->execute([
                ':checkout' => $checkoutRequestID,
                ':merchant' => $merchantRequestID,
                ':phone' => $phone,
                ':amount' => $amount,
                ':account' => $accountRef,
                ':user_id' => $userId
            ]);
            
            $result = $stmt->fetch(PDO::FETCH_ASSOC);
            $transactionId = $result['id'] ?? null;
            logMessage("Transaction saved with ID: $transactionId");
            
        } catch (Exception $e) {
            logMessage("DB save error: " . $e->getMessage());
            // Don't fail - STK was already sent
        }
    }
    
    // Return success response
    respond(true, $customerMessage, [
        'checkout_request_id' => $checkoutRequestID,
        'merchant_request_id' => $merchantRequestID,
        'transaction_id' => $transactionId,
        'CheckoutRequestID' => $checkoutRequestID,
        'MerchantRequestID' => $merchantRequestID
    ]);
    
} else {
    // M-Pesa rejected the request
    $errorCode = $stkResponse['ResponseCode'] ?? 'Unknown';
    $errorDesc = $stkResponse['ResponseDescription'] ?? 'Request failed';
    
    respond(false, $errorDesc, [
        'ErrorCode' => $errorCode,
        'ErrorDescription' => $errorDesc
    ]);
}
