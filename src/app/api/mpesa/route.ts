/**
 * M-Pesa STK Push API Route
 * @version 3.0.0
 *
 * Fixes:
 * - Sends required Supabase Edge Function `apikey` & `Authorization: Bearer` headers
 *   so Daraja Edge Functions execute cleanly instead of returning 401 UNAUTHORIZED_NO_AUTH_HEADER.
 * - Supports all Kenyan prefixes including 07xx, 0110-0119, 0100-0109, +254 / 254.
 * - Safely parses non-JSON upstream responses and syncs pending/completed records to primary DB.
 */

import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

// Live Daraja Edge Function host (pxcdaivlvltmdifxietb hosts running stkpush & check-status)
const MPESA_BASE_URL =
  process.env.MPESA_FUNCTIONS_URL || "https://pxcdaivlvltmdifxietb.supabase.co/functions/v1"
const MPESA_FUNCTIONS_KEY =
  process.env.MPESA_FUNCTIONS_ANON_KEY ||
  process.env.NEXT_PUBLIC_C2B_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB4Y2RhaXZsdmx0bWRpZnhpZXRiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjU3NDI3NDIsImV4cCI6MjA4MTMxODc0Mn0.s6nv24s6M83gAcW_nSKCBfcXcqJ_7owwqdObPDT7Ky0"

const STK_PUSH_ENDPOINT = `${MPESA_BASE_URL}/stkpush`
const CHECK_STATUS_ENDPOINT = `${MPESA_BASE_URL}/check-status`

const edgeHeaders = {
  "Content-Type": "application/json",
  Accept: "application/json",
  apikey: MPESA_FUNCTIONS_KEY,
  Authorization: `Bearer ${MPESA_FUNCTIONS_KEY}`,
}

function getPrimaryDbClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return null
  return createClient(url, key)
}

function getEdgeHostDbClient() {
  return createClient(
    process.env.NEXT_PUBLIC_C2B_SUPABASE_URL || "https://pxcdaivlvltmdifxietb.supabase.co",
    MPESA_FUNCTIONS_KEY
  )
}

/**
 * Format any Kenyan mobile input to 254XXXXXXXXX
 */
function formatPhoneNumber(phone: string): string {
  let cleaned = phone.replace(/\s+/g, "").replace(/[^0-9]/g, "")

  if (cleaned.startsWith("0")) {
    cleaned = "254" + cleaned.substring(1)
  } else if (cleaned.startsWith("7") || cleaned.startsWith("1")) {
    cleaned = "254" + cleaned
  }
  return cleaned
}

/**
 * Validate ALL Kenyan mobile prefixes:
 * - 07xxxxxxxx / 2547xxxxxxxx
 * - 0110-0119xxxxxx / 25411xxxxxxxx
 * - 0100-0109xxxxxx / 25410xxxxxxxx
 */
function isValidKenyanPhone(phone: string): boolean {
  const formatted = formatPhoneNumber(phone)
  return /^254(7\d{8}|1[01]\d{7})$/.test(formatted)
}

async function safeParseJson(response: Response): Promise<Record<string, unknown>> {
  const raw = await response.text()
  if (!raw) return {}
  try {
    return JSON.parse(raw) as Record<string, unknown>
  } catch {
    return { message: raw }
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { phone, amount, account, description, station_id } = body

    if (!phone || !amount) {
      return NextResponse.json(
        { success: false, message: "Phone number and amount are required" },
        { status: 400 }
      )
    }

    if (!isValidKenyanPhone(String(phone))) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid Kenyan mobile number. Use 07XXXXXXXX, 011XXXXXXX, 010XXXXXXX, or 254XXXXXXXXX",
        },
        { status: 400 }
      )
    }

    const numericAmount = Math.floor(Number(amount))
    if (!Number.isFinite(numericAmount) || numericAmount < 1) {
      return NextResponse.json(
        { success: false, message: "Amount must be at least KES 1" },
        { status: 400 }
      )
    }

    const formattedPhone = formatPhoneNumber(String(phone))
    const accountRef = String(account || `WEB-${Date.now()}`).slice(0, 24)
    const txDesc = String(description || "AlphaEnergy Fuel Payment").slice(0, 40)

    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 25000)

    let response: Response
    try {
      response = await fetch(STK_PUSH_ENDPOINT, {
        method: "POST",
        headers: edgeHeaders,
        body: JSON.stringify({
          phone: formattedPhone,
          amount: numericAmount,
          account: accountRef,
          description: txDesc,
          station_id: station_id ? Number(station_id) : 1,
        }),
        signal: controller.signal,
      })
    } finally {
      clearTimeout(timeoutId)
    }

    const data = await safeParseJson(response)
    const checkoutId = (data.checkout_request_id || data.CheckoutRequestID) as string | undefined
    const merchantId = (data.merchant_request_id || data.MerchantRequestID) as string | undefined

    if (response.ok && data.success && checkoutId) {
      // Best-effort mirror to primary DB if primary URL differs from pxcda edge host
      try {
        const primaryDb = getPrimaryDbClient()
        if (primaryDb && !process.env.NEXT_PUBLIC_SUPABASE_URL?.includes("pxcdaivlvltmdifxietb")) {
          await primaryDb.from("mpesa_transactions").upsert(
            {
              checkout_request_id: checkoutId,
              merchant_request_id: merchantId || checkoutId,
              phone: formattedPhone,
              amount: numericAmount,
              account_ref: accountRef,
              station_id: station_id ? Number(station_id) : 1,
              status: "pending",
            },
            { onConflict: "checkout_request_id" }
          )
        }
      } catch {
        // Non-fatal mirror failure
      }

      return NextResponse.json({
        success: true,
        message: (data.message as string) || "STK Push sent! Check customer phone.",
        checkoutRequestId: checkoutId,
        merchantRequestId: merchantId,
        saleId: data.sale_id || data.saleId || null,
        phone: formattedPhone,
        amount: numericAmount,
        processingTimeMs: data.processing_time_ms || null,
      })
    }

    return NextResponse.json(
      {
        success: false,
        message: (data.message as string) || `M-Pesa Gateway returned HTTP ${response.status}`,
      },
      { status: response.status >= 400 ? response.status : 400 }
    )
  } catch (error) {
    const isTimeout = error instanceof Error && error.name === "AbortError"
    return NextResponse.json(
      {
        success: false,
        message: isTimeout
          ? "M-Pesa gateway timed out. Please check phone & retry."
          : error instanceof Error
          ? error.message
          : "Failed to initiate STK Push",
      },
      { status: isTimeout ? 408 : 500 }
    )
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const checkoutRequestId = searchParams.get("checkoutRequestId")?.trim()

    if (!checkoutRequestId) {
      return NextResponse.json(
        { success: false, message: "checkoutRequestId is required" },
        { status: 400 }
      )
    }

    const response = await fetch(
      `${CHECK_STATUS_ENDPOINT}?checkout_request_id=${encodeURIComponent(checkoutRequestId)}`,
      {
        method: "GET",
        headers: edgeHeaders,
      }
    )

    const data = await safeParseJson(response)

    // Also inspect mpesa_transactions on edge host directly in case callback already saved receipt under mpesa_receipt_number or mpesa_receipt
    let receiptNumber = (data.mpesaReceiptNumber as string | null) || null
    let resultCode = (data.resultCode as number | null) ?? null
    let resultDesc = (data.resultDesc as string | null) || null

    if (!receiptNumber) {
      try {
        const edgeDb = getEdgeHostDbClient()
        const { data: txRow } = await edgeDb
          .from("mpesa_transactions")
          .select("status, mpesa_receipt, mpesa_receipt_number, result_desc")
          .eq("checkout_request_id", checkoutRequestId)
          .maybeSingle()
        if (txRow) {
          receiptNumber = txRow.mpesa_receipt_number || txRow.mpesa_receipt || receiptNumber
          if (txRow.status === "completed" || txRow.status === "success") resultCode = 0
          else if (txRow.status === "cancelled" && resultCode === null) resultCode = 1032
          else if (txRow.status === "failed" && resultCode === null) resultCode = 1
          if (txRow.result_desc && !resultDesc) resultDesc = txRow.result_desc
        }
      } catch {
        // Ignore fallback lookup errors
      }
    }

    const computedStatus =
      resultCode === 0 ? "completed" : resultCode === null ? "pending" : "failed"

    // Keep primary DB synchronized if transaction resolved
    if (computedStatus !== "pending") {
      try {
        const primaryDb = getPrimaryDbClient()
        if (primaryDb && !process.env.NEXT_PUBLIC_SUPABASE_URL?.includes("pxcdaivlvltmdifxietb")) {
          await primaryDb
            .from("mpesa_transactions")
            .update({
              status: resultCode === 1032 ? "cancelled" : computedStatus,
              mpesa_receipt_number: receiptNumber,
              mpesa_receipt: receiptNumber,
              result_desc: resultDesc,
              completed_at: computedStatus === "completed" ? new Date().toISOString() : null,
            })
            .eq("checkout_request_id", checkoutRequestId)
        }
      } catch {
        // Non-fatal sync
      }
    }

    return NextResponse.json({
      success: Boolean(data.success ?? response.ok),
      resultCode,
      resultDesc,
      checkoutRequestId: (data.checkoutRequestID as string) || checkoutRequestId,
      amount: data.amount ?? null,
      mpesaReceiptNumber: receiptNumber,
      transactionDate: data.transactionDate ?? null,
      status: computedStatus,
    })
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        message: error instanceof Error ? error.message : "Status check failed",
      },
      { status: 500 }
    )
  }
}
