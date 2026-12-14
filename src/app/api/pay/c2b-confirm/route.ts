import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import crypto from "crypto"
import { sanitizeDbSchema } from "@/lib/supabase"

const C2B_HOST_URL =
  process.env.NEXT_PUBLIC_C2B_SUPABASE_URL || "https://pxcdaivlvltmdifxietb.supabase.co"
const C2B_HOST_KEY =
  process.env.C2B_SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_C2B_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB4Y2RhaXZsdmx0bWRpZnhpZXRiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjU3NDI3NDIsImV4cCI6MjA4MTMxODc0Mn0.s6nv24s6M83gAcW_nSKCBfcXcqJ_7owwqdObPDT7Ky0"

function getPrimaryDb(schema = "public") {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return null
  return createClient(url, key, { db: { schema } })
}

function getSecondaryC2BDb() {
  return createClient(C2B_HOST_URL, C2B_HOST_KEY)
}

function parseDarajaTime(transTime?: string): string {
  if (transTime && transTime.length >= 14) {
    const y = transTime.substring(0, 4)
    const m = transTime.substring(4, 6)
    const d = transTime.substring(6, 8)
    const hh = transTime.substring(8, 10)
    const mm = transTime.substring(10, 12)
    const ss = transTime.substring(12, 14)
    const parsed = new Date(`${y}-${m}-${d}T${hh}:${mm}:${ss}+03:00`)
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString()
  }
  return new Date().toISOString()
}

/**
 * POST /api/pay/c2b-confirm?station_id=12
 * Safaricom Daraja C2B Confirmation URL (clean path: zero reserved words).
 * Isolates every station strictly by ?station_id=, BusinessShortCode lookup, or BillRef prefix.
 */
export async function POST(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const webhookSecret = process.env.DARAJA_WEBHOOK_SECRET
    if (webhookSecret) {
      const provided = (
        searchParams.get("token") ||
        request.headers.get("x-webhook-secret") ||
        ""
      ).trim()
      if (
        provided.length !== webhookSecret.length ||
        !crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(webhookSecret))
      ) {
        return NextResponse.json({ ResultCode: 1, ResultDesc: "Unauthorized" }, { status: 401 })
      }
    }

    const queryStationRaw = searchParams.get("station_id")
    const queryStationId = queryStationRaw ? parseInt(queryStationRaw, 10) : null
    const schema = sanitizeDbSchema(
      searchParams.get("schema") ||
        request.headers.get("x-db-schema") ||
        process.env.NEXT_PUBLIC_SUPABASE_SCHEMA
    )

    const body = (await request.json()) as Record<string, unknown>

    const transId = String(body.TransID || body.transId || "").trim().slice(0, 48)
    const amount = parseFloat(String(body.TransAmount || body.amount || "0"))
    const phone = String(body.MSISDN || body.phone || "").trim().slice(0, 40)
    const accountRef = String(body.BillRefNumber || body.account_reference || "").trim().slice(0, 80)
    const firstName = String(body.FirstName || "").trim()
    const middleName = String(body.MiddleName || "").trim()
    const lastName = String(body.LastName || "").trim()
    const customerName = (
      [firstName, middleName, lastName].filter(Boolean).join(" ").trim() ||
      String(body.customer_name || "").trim()
    ).slice(0, 120)
    const transTimeIso = parseDarajaTime(String(body.TransTime || ""))
    const businessShortCode = String(body.BusinessShortCode || "").trim().slice(0, 24)

    if (!transId || !Number.isFinite(amount) || amount <= 0 || amount > 5_000_000) {
      return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" })
    }

    const primaryDb = getPrimaryDb(schema)
    const secondaryDb = getSecondaryC2BDb()

    // 1. Resolve target station_id cleanly (100% isolated across stations)
    let resolvedStationId: number | null =
      queryStationId && Number.isFinite(queryStationId) && queryStationId > 0
        ? queryStationId
        : null

    if (!resolvedStationId && businessShortCode && primaryDb) {
      const { data: matchedStations } = await primaryDb
        .from("stations")
        .select("station_id, station_code, mpesa_shortcode, mpesa_till_number")
        .eq("is_active", true)

      const exact = (matchedStations || []).find(
        (s) =>
          String(s.mpesa_shortcode || "").trim() === businessShortCode ||
          String(s.mpesa_till_number || "").trim() === businessShortCode
      )
      if (exact) resolvedStationId = Number(exact.station_id)
    }

    if (!resolvedStationId && accountRef) {
      const m = accountRef.match(/^(?:STN|TP|S)(\d+)/i)
      if (m) resolvedStationId = parseInt(m[1], 10)
    }

    const rowPayload: Record<string, unknown> = {
      mpesa_receipt: transId,
      phone,
      amount,
      transaction_time: transTimeIso,
      account_reference: accountRef,
      customer_name: customerName || "Walk-In M-Pesa",
      is_linked: false,
      station_id: resolvedStationId,
    }

    // 2. Write to primary DB (modp)
    if (primaryDb) {
      const { error: pErr } = await primaryDb.from("c2b_transactions").insert(rowPayload)
      if (pErr && pErr.code !== "23505") {
        console.error("[c2b-confirm] primary DB insert note:", pErr.message)
      }
    }

    // 3. Mirror to secondary live C2B DB (pxcda) ONLY on default "public" schema
    if (
      schema === "public" &&
      !C2B_HOST_URL.includes(process.env.NEXT_PUBLIC_SUPABASE_URL || "__none__")
    ) {
      try {
        const { error: sErr } = await secondaryDb.from("c2b_transactions").insert(rowPayload)
        if (sErr && sErr.code !== "23505") {
          console.error("[c2b-confirm] secondary DB insert note:", sErr.message)
        }
      } catch {
        // non-fatal mirror
      }
    }

    return NextResponse.json({
      ResultCode: 0,
      ResultDesc: "Accepted",
      station_id: resolvedStationId,
      schema,
      mpesa_receipt: transId,
    })
  } catch (err) {
    console.error("[c2b-confirm] callback error:", err)
    // Always return ResultCode 0 so Safaricom doesn't flood retries
    return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" })
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  return NextResponse.json({
    ok: true,
    endpoint: "c2b-confirm",
    station_id: searchParams.get("station_id") || "auto-match-shortcode",
    message: "Ready to receive Safaricom Daraja C2B v2 confirmations.",
  })
}
