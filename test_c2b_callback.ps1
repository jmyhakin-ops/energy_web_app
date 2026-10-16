# ============================================================
# C2B Callback Test Script - Simulates Safaricom C2B Payment
# Run this in PowerShell after deploying c2b-callback function
# ============================================================

# Your Supabase Edge Function URL
$callbackUrl = "https://pxcdaivlvltmdifxietb.supabase.co/functions/v1/c2b-callback"

# Simulate a C2B payment from Safaricom
# This is the exact format Safaricom sends
$c2bPayload = @{
    TransactionType = "Pay Bill"
    TransID = "SFJ7LIVE001"
    TransTime = (Get-Date -Format "yyyyMMddHHmmss")
    TransAmount = "1500.00"
    BusinessShortCode = "123456"
    BillRefNumber = "FUEL"
    InvoiceNumber = ""
    OrgAccountBalance = "50000.00"
    ThirdPartyTransID = ""
    MSISDN = "254712345678"
    FirstName = "Test"
    MiddleName = ""
    LastName = "Customer"
} | ConvertTo-Json

Write-Host "============================================" -ForegroundColor Cyan
Write-Host "Testing C2B Callback Function" -ForegroundColor Cyan
Write-Host "============================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Sending test C2B payment to:" -ForegroundColor Yellow
Write-Host $callbackUrl -ForegroundColor Green
Write-Host ""
Write-Host "Payload:" -ForegroundColor Yellow
Write-Host $c2bPayload -ForegroundColor Gray
Write-Host ""

try {
    Write-Host "Sending request..." -ForegroundColor Yellow
    
    $response = Invoke-RestMethod -Uri $callbackUrl `
        -Method POST `
        -ContentType "application/json" `
        -Body $c2bPayload
    
    Write-Host ""
    Write-Host "============================================" -ForegroundColor Green
    Write-Host "SUCCESS! Response from callback:" -ForegroundColor Green
    Write-Host "============================================" -ForegroundColor Green
    Write-Host ($response | ConvertTo-Json) -ForegroundColor White
    Write-Host ""
    Write-Host "Check your database - a new C2B transaction should appear!" -ForegroundColor Cyan
    Write-Host "Open the app and go to Sales screen to see it in the grid." -ForegroundColor Cyan
}
catch {
    Write-Host ""
    Write-Host "============================================" -ForegroundColor Red
    Write-Host "ERROR!" -ForegroundColor Red
    Write-Host "============================================" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    Write-Host ""
    Write-Host "Possible issues:" -ForegroundColor Yellow
    Write-Host "1. Edge function not deployed - run: supabase functions deploy c2b-callback" -ForegroundColor Gray
    Write-Host "2. Database table not created - run c2b_transactions.sql in Supabase SQL Editor" -ForegroundColor Gray
}
