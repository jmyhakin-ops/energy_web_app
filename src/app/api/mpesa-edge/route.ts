import { NextRequest, NextResponse } from "next/server"
import { getSessionFromRequest } from "@/lib/server-auth"

// Enable Edge Runtime for ultra-fast cold starts
export const runtime = "edge"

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

function formatPhoneNumber(phone: string): string {
  let cleaned = phone.replace(/\s+/g, "").replace(/[^0-9]/g, "")
  if (cleaned.startsWith("0")) {
    cleaned = "254" + cleaned.substring(1)
  } else if (cleaned.startsWith("7") || cleaned.startsWith("1")) {
    cleaned = "254" + cleaned
  }
  return cleaned
}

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
  const startTime = Date.now()
  try {
    const session = await getSessionFromRequest(request)
    if (!session) {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 })
    }
    const body = await request.json()
    const { phone, amount, account, description, station_id, user_id, pump_id, shift_id, fcm_token } = body

    if (!phone || !amount) {
      return NextResponse.json({ success: false, message: "Phone and amount are required" }, { status: 400 })
    }
    if (!isValidKenyanPhone(String(phone))) {
      return NextResponse.json(
        { success: false, message: "Invalid Kenyan mobile number. Use 07XXXXXXXX, 011XXXXXXX, or 254XXXXXXXXX" },
        { status: 400 }
      )
    }
    if (Number(amount) < 1) {
      return NextResponse.json({ success: false, message: "Amount must be at least KES 1" }, { status: 400 })
    }

    const formattedPhone = formatPhoneNumber(String(phone))
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 25000)

    try {
      const response = await fetch(STK_PUSH_ENDPOINT, {
        method: "POST",
        headers: edgeHeaders,
        body: JSON.stringify({
          phone: formattedPhone,
          amount: Math.floor(Number(amount)),
          account: account || `EDGE-${Date.now()}`,
          description: description || "Fuel Purchase",
          station_id: station_id || 1,
          user_id,
          pump_id,
          shift_id,
          fcm_token,
        }),
        signal: controller.signal,
      })
      clearTimeout(timeoutId)

      const data = await safeParseJson(response)
      const duration = Date.now() - startTime

      if (response.ok && data.success) {
        return NextResponse.json({
          success: true,
          message: (data.message as string) || "STK Push sent! Check customer phone.",
          checkoutRequestId: data.checkout_request_id || data.CheckoutRequestID,
          merchantRequestId: data.merchant_request_id || data.MerchantRequestID,
          saleId: data.sale_id || data.transaction_id,
          processingTimeMs: duration,
          serverProcessingMs: data.processing_time_ms,
        })
      }

      return NextResponse.json(
        {
          success: false,
          message: (data.message as string) || `M-Pesa Gateway returned HTTP ${response.status}`,
          processingTimeMs: duration,
        },
        { status: response.status >= 400 ? response.status : 400 }
      )
    } catch (fetchError) {
      clearTimeout(timeoutId)
      if (fetchError instanceof Error && fetchError.name === "AbortError") {
        return NextResponse.json({ success: false, message: "Request timed out. Please try again." }, { status: 408 })
      }
      throw fetchError
    }
  } catch (error) {
    return NextResponse.json(
      { success: false, message: error instanceof Error ? error.message : "Server error" },
      { status: 500 }
    )
  }
}

export async function GET(request: NextRequest) {
  const startTime = Date.now()
  try {
    const session = await getSessionFromRequest(request)
    if (!session) {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 })
    }
    const { searchParams } = new URL(request.url)
    const checkoutRequestId = searchParams.get("checkoutRequestId")?.trim()

    if (!checkoutRequestId) {
      return NextResponse.json({ success: false, message: "checkoutRequestId is required" }, { status: 400 })
    }

    const response = await fetch(
      `${CHECK_STATUS_ENDPOINT}?checkout_request_id=${encodeURIComponent(checkoutRequestId)}`,
      {
        method: "GET",
        headers: edgeHeaders,
      }
    )

    const data = await safeParseJson(response)
    const duration = Date.now() - startTime
    const resultCode = (data.resultCode as number | null) ?? null

    return NextResponse.json({
      success: Boolean(data.success ?? response.ok),
      resultCode,
      resultDesc: data.resultDesc,
      checkoutRequestId: data.checkoutRequestID || checkoutRequestId,
      amount: data.amount,
      mpesaReceiptNumber: data.mpesaReceiptNumber,
      transactionDate: data.transactionDate,
      status: resultCode === 0 ? "completed" : resultCode === null ? "pending" : "failed",
      processingTimeMs: duration,
    })
  } catch (error) {
    return NextResponse.json(
      { success: false, message: error instanceof Error ? error.message : "Server error" },
      { status: 500 }
    )
  }
}
