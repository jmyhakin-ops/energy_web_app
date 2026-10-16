# M-Pesa STK Push Integration

Ready-to-use PHP scripts for M-Pesa Lipa Na M-Pesa Online (STK Push) integration.

## 📁 Files Included

| File | Description |
|------|-------------|
| `stkpush.php` | Initiates STK Push payment request |
| `callback.php` | Handles M-Pesa payment confirmation webhook |
| `config.php` | Database and configuration template |
| `database_schema.sql` | SQL schema for transactions table |

## 🚀 Quick Setup

### 1. Get M-Pesa API Credentials

1. Go to [Safaricom Developer Portal](https://developer.safaricom.co.ke/)
2. Create an account and register your app
3. Get your credentials:
   - Consumer Key
   - Consumer Secret
   - Shortcode (Business Number)
   - Passkey
   - Till Number (for Buy Goods)

### 2. Configure Environment

Edit `config.php` or set environment variables:

```bash
export MPESA_CONSUMER_KEY=your_consumer_key
export MPESA_CONSUMER_SECRET=your_consumer_secret
export MPESA_SHORTCODE=174379
export MPESA_PASSKEY=your_passkey
export MPESA_TILL_NUMBER=174379
export MPESA_CALLBACK_URL=https://yourdomain.com/callback.php
export MPESA_ENV=production  # or 'sandbox'
```

### 3. Create Database Table

Run `database_schema.sql` in your database to create the transactions table.

### 4. Deploy Files

Upload to your web server:
```
/public_html/
├── stkpush.php
├── callback.php
└── config.php
```

### 5. Set Callback URL

Make sure `callback.php` is accessible from the internet.
M-Pesa will POST payment results to this URL.

## 📤 STK Push Usage

### Request

```bash
POST /stkpush.php
Content-Type: application/json

{
    "phone": "0712345678",
    "amount": 100,
    "account": "ORDER-123",
    "description": "Payment for Order #123"
}
```

### Response (Success)

```json
{
    "success": true,
    "message": "Success. Request accepted for processing",
    "checkout_request_id": "ws_CO_01012024123456789",
    "merchant_request_id": "12345-67890-1",
    "transaction_id": "uuid-here"
}
```

### Response (Error)

```json
{
    "success": false,
    "message": "Invalid phone number format"
}
```

## 📥 Callback Data

M-Pesa sends payment confirmation to your `callback.php`:

### Success Callback
```json
{
    "Body": {
        "stkCallback": {
            "MerchantRequestID": "12345-67890-1",
            "CheckoutRequestID": "ws_CO_01012024123456789",
            "ResultCode": 0,
            "ResultDesc": "The service request is processed successfully.",
            "CallbackMetadata": {
                "Item": [
                    { "Name": "Amount", "Value": 100 },
                    { "Name": "MpesaReceiptNumber", "Value": "ABC123XYZ" },
                    { "Name": "TransactionDate", "Value": 20240101123456 },
                    { "Name": "PhoneNumber", "Value": 254712345678 }
                ]
            }
        }
    }
}
```

### Failed/Cancelled Callback
```json
{
    "Body": {
        "stkCallback": {
            "MerchantRequestID": "12345-67890-1",
            "CheckoutRequestID": "ws_CO_01012024123456789",
            "ResultCode": 1032,
            "ResultDesc": "Request cancelled by user."
        }
    }
}
```

## 📊 Result Codes

| Code | Status | Description |
|------|--------|-------------|
| 0 | Success | Payment completed |
| 1 | Failed | Insufficient funds |
| 17 | Failed | Transaction limit exceeded |
| 1019 | Failed | Transaction expired |
| 1032 | Cancelled | User cancelled |
| 1037 | Failed | Timeout |
| 2001 | Failed | Wrong PIN |

## 🔒 Security Tips

1. **Use HTTPS** for callback URL
2. **Validate** callback IP (optional)
3. **Never expose** credentials in code
4. **Log** all transactions for auditing
5. **Implement** idempotency checks

## 📞 Supported Phone Formats

- `0712345678` (local)
- `254712345678` (international)
- `0110123456` (new Safaricom)
- `0100123456` (new Airtel)

## 🧪 Testing

Use Safaricom's sandbox environment:
- Set `MPESA_ENV=sandbox`
- Use test credentials from developer portal
- Test phone: `254708374149`

## 📝 License

MIT - Use freely in your projects.
