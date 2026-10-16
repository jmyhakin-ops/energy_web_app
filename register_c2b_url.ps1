# ============================================================
# Safaricom C2B URL Registration Script
# This script registers your C2B Confirmation URL with M-Pesa
# ============================================================

# Your Daraja Sandbox Credentials
$consumerKey = "GnXFBI392g7gYAtCzPpaTHvYoCJyLFwhygo7V2bpccwhAa9G"
$consumerSecret = "sUZPZNrqILASVrMydPJ0jkD6VrapE4SOxPVyc51ckQndv9nckfGFqbWkWxSJM97F"

# Your Till Number / ShortCode
$shortCode = "9830453"  # Using Till number for C2B

# Your Supabase C2B Callback URL
$confirmationUrl = "https://pxcdaivlvltmdifxietb.supabase.co/functions/v1/c2b-callback"

Write-Host "============================================" -ForegroundColor Cyan
Write-Host "Safaricom C2B URL Registration" -ForegroundColor Cyan
Write-Host "============================================" -ForegroundColor Cyan
Write-Host ""

# Step 1: Get OAuth Token
Write-Host "Step 1: Getting OAuth Access Token..." -ForegroundColor Yellow

$authUrl = "https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials"
$authHeader = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes("${consumerKey}:${consumerSecret}"))

try {
    $tokenResponse = Invoke-RestMethod -Uri $authUrl -Method GET -Headers @{
        "Authorization" = "Basic $authHeader"
    }
    $accessToken = $tokenResponse.access_token
    Write-Host "  Access Token: $($accessToken.Substring(0,20))..." -ForegroundColor Green
} catch {
    Write-Host "  ERROR getting token: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

# Step 2: Register C2B URL
Write-Host ""
Write-Host "Step 2: Registering C2B URLs..." -ForegroundColor Yellow
Write-Host "  ShortCode: $shortCode" -ForegroundColor Gray
Write-Host "  Confirmation URL: $confirmationUrl" -ForegroundColor Gray

$registerUrl = "https://sandbox.safaricom.co.ke/mpesa/c2b/v1/registerurl"
$registerBody = @{
    ShortCode = $shortCode
    ResponseType = "Completed"
    ConfirmationURL = $confirmationUrl
    ValidationURL = $confirmationUrl
} | ConvertTo-Json

try {
    $registerResponse = Invoke-RestMethod -Uri $registerUrl -Method POST -Headers @{
        "Authorization" = "Bearer $accessToken"
        "Content-Type" = "application/json"
    } -Body $registerBody
    
    Write-Host ""
    Write-Host "============================================" -ForegroundColor Green
    Write-Host "SUCCESS! C2B URL Registered!" -ForegroundColor Green
    Write-Host "============================================" -ForegroundColor Green
    Write-Host ($registerResponse | ConvertTo-Json) -ForegroundColor White
    Write-Host ""
    Write-Host "Your Till ($shortCode) is now configured to send" -ForegroundColor Cyan
    Write-Host "payment confirmations to your Supabase function!" -ForegroundColor Cyan
} catch {
    Write-Host ""
    Write-Host "============================================" -ForegroundColor Red
    Write-Host "ERROR Registering URL!" -ForegroundColor Red
    Write-Host "============================================" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    
    # Try to get more details
    if ($_.Exception.Response) {
        $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
        $responseBody = $reader.ReadToEnd()
        Write-Host "Response: $responseBody" -ForegroundColor Yellow
    }
}

# Step 3: Test with Simulate
Write-Host ""
Write-Host "============================================" -ForegroundColor Cyan
Write-Host "Step 3: Testing with Simulated Payment..." -ForegroundColor Cyan
Write-Host "============================================" -ForegroundColor Cyan

$simulateUrl = "https://sandbox.safaricom.co.ke/mpesa/c2b/v1/simulate"
$simulateBody = @{
    ShortCode = $shortCode
    CommandID = "CustomerPayBillOnline"
    Amount = "100"
    Msisdn = "254708374149"  # Sandbox test number
    BillRefNumber = "FUEL"
} | ConvertTo-Json

Write-Host "Simulating KES 100 payment to Till $shortCode..." -ForegroundColor Yellow

try {
    $simulateResponse = Invoke-RestMethod -Uri $simulateUrl -Method POST -Headers @{
        "Authorization" = "Bearer $accessToken"
        "Content-Type" = "application/json"
    } -Body $simulateBody
    
    Write-Host ""
    Write-Host "Simulation Response:" -ForegroundColor Green
    Write-Host ($simulateResponse | ConvertTo-Json) -ForegroundColor White
    Write-Host ""
    Write-Host "Check your database in a few seconds for the new transaction!" -ForegroundColor Cyan
} catch {
    Write-Host "Simulation failed: $($_.Exception.Message)" -ForegroundColor Red
    if ($_.Exception.Response) {
        $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
        $responseBody = $reader.ReadToEnd()
        Write-Host "Response: $responseBody" -ForegroundColor Yellow
    }
}
