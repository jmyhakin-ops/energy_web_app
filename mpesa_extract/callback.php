<?php
/**
 * M-PESA CALLBACK HANDLER (Confirmation)
 * 
 * This script receives webhook callbacks from Safaricom after STK Push completion.
 * It updates the transaction status in the database based on payment result.
 * 
 * @version 1.0.0
 * 
 * IMPORTANT: Set this URL as CallBackURL in your STK Push request
 */

ob_start();
error_reporting(E_ALL);
ini_set('display_errors', 0);
ini_set('log_errors', 1);

header('Content-Type: application/json');

// =====================================================
// HELPER FUNCTIONS
// =====================================================

function logCallback($message) {
    error_log("[MPESA-CALLBACK " . date('Y-m-d H:i:s') . "] " . $message);
}

/**
 * Always respond with success to M-Pesa to prevent retries
 */
function respondToMpesa() {
    ob_end_clean();
    header('Content-Type: application/json');
    echo json_encode(['ResultCode' => 0, 'ResultDesc' => 'Callback processed']);
    exit;
}

/**
 * Get human-readable status message from result code
 */
function getStatusMessage($resultCode) {
    $messages = [
        0    => 'Payment completed successfully',
        1    => 'Insufficient funds',
        17   => 'Transaction limit exceeded',
        26   => 'System busy',
        1001 => 'Phone number not registered for M-Pesa',
        1019 => 'Transaction expired',
        1032 => 'Cancelled by user',
        1037 => 'Timeout waiting for response',
        2001 => 'Wrong PIN entered'
    ];
    
    return $messages[$resultCode] ?? "Unknown status (Code: $resultCode)";
}

// =====================================================
// MAIN PROCESSING
// =====================================================

logCallback("=== CALLBACK RECEIVED ===");

// Get callback data from M-Pesa
$rawInput = file_get_contents('php://input');
logCallback("Raw payload: " . $rawInput);

$data = json_decode($rawInput, true);

if (json_last_error() !== JSON_ERROR_NONE) {
    logCallback("ERROR: Invalid JSON - " . json_last_error_msg());
    respondToMpesa();
}

// Extract STK callback data
$stk = $data['Body']['stkCallback'] ?? null;

if (!$stk) {
    logCallback("ERROR: Invalid callback structure - missing stkCallback");
    respondToMpesa();
}

// Extract transaction identifiers
$checkoutRequestID = $stk['CheckoutRequestID'] ?? '';
$merchantRequestID = $stk['MerchantRequestID'] ?? '';
$resultCode = isset($stk['ResultCode']) ? (int)$stk['ResultCode'] : 1;
$resultDesc = $stk['ResultDesc'] ?? 'Unknown error';

logCallback("CheckoutRequestID: $checkoutRequestID, ResultCode: $resultCode");
logCallback("Result Description: $resultDesc");

if (empty($checkoutRequestID)) {
    logCallback("ERROR: Missing CheckoutRequestID");
    respondToMpesa();
}

// =====================================================
// PARSE CALLBACK DATA
// =====================================================

$amount = null;
$phone = null;
$mpesaReceipt = null;
$transactionDate = null;
$status = 'failed';

switch ($resultCode) {
    case 0:
        // SUCCESS - Extract callback metadata
        $status = 'completed';
        $items = $stk['CallbackMetadata']['Item'] ?? [];
        
        foreach ($items as $item) {
            $name = $item['Name'] ?? '';
            $value = $item['Value'] ?? null;
            
            switch ($name) {
                case 'Amount':
                    $amount = (float)$value;
                    break;
                case 'MpesaReceiptNumber':
                    $mpesaReceipt = $value;
                    break;
                case 'PhoneNumber':
                    $phone = (string)$value;
                    break;
                case 'TransactionDate':
                    // Convert M-Pesa format (YYYYMMDDHHMMSS) to standard datetime
                    $dateStr = (string)$value;
                    if (strlen($dateStr) === 14) {
                        $transactionDate = sprintf(
                            '%s-%s-%s %s:%s:%s',
                            substr($dateStr, 0, 4),  // Year
                            substr($dateStr, 4, 2),  // Month
                            substr($dateStr, 6, 2),  // Day
                            substr($dateStr, 8, 2),  // Hour
                            substr($dateStr, 10, 2), // Minute
                            substr($dateStr, 12, 2)  // Second
                        );
                    }
                    break;
            }
        }
        
        logCallback("✅ SUCCESS - Amount: $amount, Receipt: $mpesaReceipt, Phone: $phone");
        break;
        
    case 1032:
        // User cancelled
        $status = 'cancelled';
        $resultDesc = 'Transaction cancelled by user';
        logCallback("❌ CANCELLED by user");
        break;
        
    case 1:
        // Insufficient funds
        $status = 'failed';
        $resultDesc = 'Insufficient funds';
        logCallback("❌ FAILED - Insufficient funds");
        break;
        
    case 1037:
    case 1019:
        // Timeout
        $status = 'failed';
        $resultDesc = 'Transaction timeout';
        logCallback("❌ FAILED - Timeout");
        break;
        
    default:
        // Other failures
        $status = 'failed';
        logCallback("❌ FAILED - Code: $resultCode, Desc: $resultDesc");
        break;
}

// =====================================================
// UPDATE DATABASE
// =====================================================

try {
    // Load database configuration
    if (file_exists('config.php')) {
        require_once 'config.php';
    }
    
    if (!isset($conn) || $conn === null) {
        logCallback("WARNING: Database not connected");
        respondToMpesa();
    }
    
    $conn->beginTransaction();
    
    // Update mpesa_transactions table
    $updateSql = "
        UPDATE mpesa_transactions
        SET 
            status = :status,
            result_code = :result_code,
            result_desc = :result_desc,
            mpesa_receipt_number = :receipt,
            transaction_date = :trans_date,
            completed_at = NOW(),
            updated_at = NOW()
        WHERE checkout_request_id = :checkout";
    
    $stmt = $conn->prepare($updateSql);
    $stmt->execute([
        ':status' => $status,
        ':result_code' => $resultCode,
        ':result_desc' => $resultDesc,
        ':receipt' => $mpesaReceipt,
        ':trans_date' => $transactionDate,
        ':checkout' => $checkoutRequestID
    ]);
    
    $rowCount = $stmt->rowCount();
    logCallback("Updated $rowCount row(s) in mpesa_transactions");
    
    // If transaction not found, create a minimal record
    if ($rowCount == 0) {
        logCallback("Transaction not found - creating minimal record");
        
        $insertSql = "
            INSERT INTO mpesa_transactions
            (checkout_request_id, merchant_request_id, status, result_code, 
             result_desc, phone, amount, mpesa_receipt_number, 
             transaction_date, completed_at, created_at)
            VALUES 
            (:checkout, :merchant, :status, :result_code, 
             :result_desc, :phone, :amount, :receipt, 
             :trans_date, NOW(), NOW())";
        
        $insertStmt = $conn->prepare($insertSql);
        $insertStmt->execute([
            ':checkout' => $checkoutRequestID,
            ':merchant' => $merchantRequestID,
            ':status' => $status,
            ':result_code' => $resultCode,
            ':result_desc' => $resultDesc,
            ':phone' => $phone,
            ':amount' => $amount ?? 0,
            ':receipt' => $mpesaReceipt,
            ':trans_date' => $transactionDate
        ]);
        
        logCallback("Minimal record created");
    }
    
    $conn->commit();
    logCallback("✅ Database transaction committed");
    
    // =====================================================
    // OPTIONAL: Trigger your business logic here
    // =====================================================
    
    if ($status === 'completed') {
        // Payment was successful - you can:
        // 1. Update order status
        // 2. Send SMS/Email confirmation
        // 3. Trigger fulfillment
        // 4. Send push notification
        
        // Example:
        // updateOrderStatus($checkoutRequestID, 'PAID');
        // sendConfirmationSMS($phone, $amount, $mpesaReceipt);
        
        logCallback("Payment successful - trigger your business logic here");
    }
    
} catch (PDOException $e) {
    if (isset($conn) && $conn->inTransaction()) {
        $conn->rollBack();
    }
    logCallback("❌ DATABASE ERROR: " . $e->getMessage());
}

logCallback("=== CALLBACK PROCESSING COMPLETE ===");

// Always return success to M-Pesa
respondToMpesa();
