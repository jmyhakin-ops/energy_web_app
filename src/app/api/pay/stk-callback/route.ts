import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import crypto from "crypto"
import { sanitizeDbSchema } from "@/lib/supabase"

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
    const webhookSecret = process.env.DARAJA_WEBHOOK_SECRET?.trim()
    if (process.env.REQUIRE_WEBHOOK_SECRET === "true" && !webhookSecret) {
      return NextResponse.json(
        { ResultCode: 1, ResultDesc: "Webhook secret required by server policy" },
        { status: 500 }
      )
    }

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
        const { writeServerAuditLog, getClientIp } = await import("@/lib/server-audit")
        const targetSchema = searchParams.get("schema") || "public"
        await writeServerAuditLog(targetSchema, {
          action: "WEBHOOK_UNAUTHORIZED",
          entity_type: "mpesa_stk_callback",
          summary: "Rejected Daraja STK callback with invalid webhook secret",
          ip_address: getClientIp(request),
          source: "webhook",
        })
        return NextResponse.json({ ResultCode: 1, ResultDesc: "Unauthorized" }, { status: 401 })
      }
    }
    const schema = sanitizeDbSchema(
      searchParams.get("schema") ||
        request.headers.get("x-db-schema") ||
        process.env.NEXT_PUBLIC_SUPABASE_SCHEMA
    )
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

    if (resultCode === 0 && Array.isArray(cb.CallbackMetadata?.Item)) {
      for (const item of cb.CallbackMetadata.Item) {
        if (item.Name === "MpesaReceiptNumber" && item.Value) {
          receipt = String(item.Value)
        }
      }
    }

    const status =
      resultCode === 0 ? "completed" : resultCode === 1032 ? "cancelled" : "failed"
    const saleStatus =
      resultCode === 0 ? "M-PESA" : resultCode === 1032 ? "CANCELLED" : "FAILED"

    const db = getPrimaryDb(schema)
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
