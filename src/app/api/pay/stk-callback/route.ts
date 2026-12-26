import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { sanitizeDbSchema } from "@/lib/supabase"
import { verifyIncomingDarajaWebhook } from "@/lib/daraja-webhook-security"
import {
  extractTrustedClientIp,
  loadSecurityFortressState,
  recordSecurityIncident,
  verifyStkCallbackWithSafaricom,
} from "@/lib/security-fortress"

function getPrimaryDb(schema = "public") {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return null
  return createClient(url, key, { db: { schema } })
}

/**
 * POST /api/pay/stk-callback?station_id=...&schema=...
 * Updates mpesa_transactions & sales in primary Supabase when station uses saved Settings credentials.
 */
export async function POST(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const schema = sanitizeDbSchema(
      searchParams.get("schema") ||
        request.headers.get("x-db-schema") ||
        process.env.NEXT_PUBLIC_SUPABASE_SCHEMA
    )
    const stationIdNum = Number(searchParams.get("station_id") || 0) || null

    const verify = await verifyIncomingDarajaWebhook(request, {
      schema,
      stationId: stationIdNum,
      channel: "stk",
    })
    if (!verify.allowed) {
      await recordSecurityIncident(schema, {
        station_id: stationIdNum,
        severity: "high",
        event_type: "WEBHOOK_UNAUTHORIZED",
        source_ip: extractTrustedClientIp(request),
        receipt_no: null,
        amount: null,
        summary: verify.reason || "Rejected Daraja STK callback with invalid webhook token",
      })
      return NextResponse.json(
        { ResultCode: 1, ResultDesc: verify.reason || "Unauthorized" },
        { status: verify.statusCode || 401 }
      )
    }
    const sourceIp = extractTrustedClientIp(request)
    const body = (await request.json()) as {
      Body?: {
        stkCallback?: {
          CheckoutRequestID?: string
          MerchantRequestID?: string
          ResultCode?: number
          ResultDesc?: string
          CallbackMetadata?: {
            Item?: Array<{ Name?: string; Value?: unknown }>
          }
        }
      }
    }

    const cb = body?.Body?.stkCallback
    const checkoutId = cb?.CheckoutRequestID
    if (!cb || !checkoutId) {
      return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" })
    }

    const resultCode = Number(cb.ResultCode ?? 1)
    const resultDesc = String(cb.ResultDesc || "")
    let receipt: string | null = null
    let callbackAmount: number | null = null

    if (resultCode === 0 && Array.isArray(cb.CallbackMetadata?.Item)) {
      for (const item of cb.CallbackMetadata.Item) {
        if (item.Name === "MpesaReceiptNumber" && item.Value) {
          receipt = String(item.Value)
        }
        if (item.Name === "Amount" && item.Value !== undefined) {
          const parsedAmt = Number(item.Value)
          if (Number.isFinite(parsedAmt)) callbackAmount = parsedAmt
        }
      }
    }

    const db = getPrimaryDb(schema)
    const fortress = await loadSecurityFortressState(schema)

    // Cross-Verify STK CheckoutRequestID exists & belongs to an active/pending request created by our stkpush!
    if (db) {
      const { data: existingStk } = await db
        .from("mpesa_transactions")
        .select("id, station_id, amount, status, mpesa_receipt_number")
        .eq("checkout_request_id", checkoutId)
        .maybeSingle()

      if (!existingStk) {
        await recordSecurityIncident(schema, {
          station_id: stationIdNum || null,
          severity: "critical",
          event_type: "STK_UNKNOWN_CHECKOUT_BLOCKED",
          source_ip: sourceIp,
          receipt_no: receipt,
          amount: callbackAmount,
          summary: `Blocked forged STK callback for unknown CheckoutRequestID: ${checkoutId}`,
        })
        return NextResponse.json(
          { ResultCode: 1, ResultDesc: "Unknown CheckoutRequestID rejected" },
          { status: 403 }
        )
      }

      if (String(existingStk.status || "").toLowerCase() === "completed") {
        // Idempotent replay protection on already-settled STK transactions
        return NextResponse.json({ ResultCode: 0, ResultDesc: "Already settled" })
      }

      if (resultCode === 0 && receipt) {
        const cleanReceipt = receipt.trim().toUpperCase()
        const { data: dupReceipt } = await db
          .from("mpesa_transactions")
          .select("id, checkout_request_id")
          .ilike("mpesa_receipt_number", cleanReceipt)
          .neq("checkout_request_id", checkoutId)
          .limit(1)
        if (dupReceipt && dupReceipt.length > 0) {
          await recordSecurityIncident(schema, {
            station_id: stationIdNum || existingStk.station_id || null,
            severity: "critical",
            event_type: "STK_RECEIPT_REPLAY_BLOCKED",
            source_ip: sourceIp,
            receipt_no: cleanReceipt,
            amount: callbackAmount,
            summary: `Blocked duplicate STK receipt ${cleanReceipt} on ${checkoutId}`,
          })
          return NextResponse.json(
            { ResultCode: 1, ResultDesc: "Duplicate receipt rejected" },
            { status: 409 }
          )
        }
      }

      if (resultCode === 0 && callbackAmount !== null) {
        const expectedAmt = Number(existingStk.amount || 0)
        if (expectedAmt > 0 && Math.abs(callbackAmount - expectedAmt) > 1) {
          await recordSecurityIncident(schema, {
            station_id: stationIdNum || existingStk.station_id || null,
            severity: "critical",
            event_type: "STK_AMOUNT_MISMATCH_BLOCKED",
            source_ip: sourceIp,
            receipt_no: receipt,
            amount: callbackAmount,
            summary: `Blocked STK completion: callback reported KES ${callbackAmount} vs expected KES ${expectedAmt} for ${checkoutId}`,
          })
          return NextResponse.json(
            { ResultCode: 1, ResultDesc: "Amount mismatch rejected" },
            { status: 403 }
          )
        }
      }

      // Live Zero-Trust Verification directly against Safaricom /mpesa/stkpushquery/v1/query
      if (resultCode === 0 && fortress.policy.stkLiveCrossVerify) {
        const liveCheck = await verifyStkCallbackWithSafaricom({
          schema,
          stationId: stationIdNum || (existingStk.station_id ? Number(existingStk.station_id) : null),
          checkoutRequestId: checkoutId,
        })
        if (!liveCheck.skipped && !liveCheck.verified) {
          await recordSecurityIncident(schema, {
            station_id: stationIdNum || (existingStk.station_id ? Number(existingStk.station_id) : null),
            severity: "critical",
            event_type: "STK_FORGERY_BLOCKED",
            source_ip: sourceIp,
            receipt_no: receipt,
            amount: callbackAmount,
            summary: `Blocked forged STK callback (${checkoutId}): ${liveCheck.reason}`,
          })
          return NextResponse.json(
            { ResultCode: 1, ResultDesc: "STK transaction rejected by live Safaricom verification" },
            { status: 403 }
          )
        }
      }
    }

    const status =
      resultCode === 0 ? "completed" : resultCode === 1032 ? "cancelled" : "failed"
    const saleStatus =
      resultCode === 0 ? "M-PESA" : resultCode === 1032 ? "CANCELLED" : "FAILED"

    if (db) {
      await db
        .from("mpesa_transactions")
        .update({
          status,
          mpesa_receipt_number: receipt,
          mpesa_receipt: receipt,
          result_desc: resultDesc,
          completed_at: resultCode === 0 ? new Date().toISOString() : null,
          updated_at: new Date().toISOString(),
        })
        .eq("checkout_request_id", checkoutId)

      await db
        .from("sales")
        .update({
          transaction_status: saleStatus,
          mpesa_receipt_number: receipt,
        })
        .eq("checkout_request_id", checkoutId)
    }

    return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" })
  } catch (err) {
    console.error("[stk-callback] error:", err)
    return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" })
  }
}
