import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { sanitizeDbSchema } from "@/lib/supabase"
import { verifyIncomingDarajaWebhook } from "@/lib/daraja-webhook-security"
import {
  evaluateC2BIncomingForensics,
  extractTrustedClientIp,
  loadSecurityFortressState,
  recordSecurityIncident,
  saveQuarantinedC2BTransaction,
} from "@/lib/security-fortress"

const C2B_HOST_URL =
  process.env.NEXT_PUBLIC_C2B_SUPABASE_URL || "https://pxcdaivlvltmdifxietb.supabase.co"
const C2B_HOST_KEY =
  process.env.C2B_SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_C2B_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB4Y2RhaXZsdmx0bWRpZnhpZXRiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjU3NDI3NDIsImV4cCI6MjA4MTMxODc0Mn0.s6nv24s6M83gAcW_nSKCBfcXcqJ_7owwqdObPDT7Ky0"

export function getPrimaryDb(schema = "public") {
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
 * Extract search parameter cleanly even if Safaricom XML proxy HTML-escaped `&` into `&amp;`.
 */
function readParamClean(searchParams: URLSearchParams, name: string): string {
  const direct = searchParams.get(name)
  if (direct) return direct
  const ampKey = searchParams.get(`amp;${name}`)
  if (ampKey) return ampKey
  return ""
}

async function parseIncomingBody(request: NextRequest): Promise<Record<string, unknown>> {
  const raw = await request.text()
  if (!raw || !raw.trim()) return {}
  try {
    return JSON.parse(raw) as Record<string, unknown>
  } catch {
    try {
      const params = new URLSearchParams(raw)
      const obj: Record<string, unknown> = {}
      params.forEach((v, k) => {
        obj[k] = v
      })
      return obj
    } catch {
      return {}
    }
  }
}

/**
 * If a Daraja gateway stripped `?schema=...`, check `public.tenant_directory` active schemas
 * for a matching `BusinessShortCode` / Till so isolated customer payments never get lost.
 */
async function resolveSchemaByShortCode(
  businessShortCode: string
): Promise<{ schema: string; stationId: number } | null> {
  if (!businessShortCode) return null
  const publicDb = getPrimaryDb("public")
  if (!publicDb) return null

  try {
    const { data: pubStations } = await publicDb
      .from("stations")
      .select("station_id, mpesa_shortcode, mpesa_till_number")
      .eq("is_active", true)
    const pubMatch = (pubStations || []).find(
      (s) =>
        String(s.mpesa_shortcode || "").trim() === businessShortCode ||
        String(s.mpesa_till_number || "").trim() === businessShortCode
    )
    if (pubMatch) {
      return { schema: "public", stationId: Number(pubMatch.station_id) }
    }

    const { data: tenants } = await publicDb
      .from("tenant_directory")
      .select("schema_name")
      .eq("is_active", true)

    const uniqueSchemas = Array.from(
      new Set(
        (tenants || [])
          .map((t) => sanitizeDbSchema(t.schema_name))
          .filter((s) => s && s !== "public")
      )
    )

    for (const candidateSchema of uniqueSchemas) {
      const tDb = getPrimaryDb(candidateSchema)
      if (!tDb) continue
      const { data: cfgRows } = await tDb
        .from("c2b_station_settings")
        .select("station_id, c2b_shortcode, c2b_till_number")
      const cfgMatch = (cfgRows || []).find(
        (c) =>
          String(c.c2b_shortcode || "").trim() === businessShortCode ||
          String(c.c2b_till_number || "").trim() === businessShortCode
      )
      if (cfgMatch) {
        return { schema: candidateSchema, stationId: Number(cfgMatch.station_id) }
      }

      const { data: stRows } = await tDb
        .from("stations")
        .select("station_id, mpesa_shortcode, mpesa_till_number")
        .eq("is_active", true)
      const stMatch = (stRows || []).find(
        (s) =>
          String(s.mpesa_shortcode || "").trim() === businessShortCode ||
          String(s.mpesa_till_number || "").trim() === businessShortCode
      )
      if (stMatch) {
        return { schema: candidateSchema, stationId: Number(stMatch.station_id) }
      }
    }
  } catch (e) {
    console.warn("[c2b-confirm] Cross-tenant shortcode lookup skipped:", e)
  }
  return null
}

/**
 * Shared Safaricom Daraja C2B v2/v1 Confirmation handler.
 * Supports query-based (`?station_id=1&schema=stn_riva`), XML-escaped (`&amp;schema=`),
 * path-based (`/api/pay/confirm/stn_riva/1`), and BusinessShortCode cross-tenant fallback.
 */
export async function handleC2BConfirmation(
  request: NextRequest,
  overrides?: { schema?: string; stationId?: number | null }
) {
  try {
    const { searchParams } = new URL(request.url)

    const queryStationRaw = readParamClean(searchParams, "station_id")
    const parsedQueryStation = queryStationRaw ? parseInt(queryStationRaw, 10) : null
    const overrideStation =
      overrides?.stationId && Number.isFinite(overrides.stationId) && overrides.stationId > 0
        ? overrides.stationId
        : null
    const explicitSchema =
      overrides?.schema ||
      readParamClean(searchParams, "schema") ||
      request.headers.get("x-db-schema") ||
      ""
    let schema = sanitizeDbSchema(
      explicitSchema || process.env.NEXT_PUBLIC_SUPABASE_SCHEMA
    )

    const preVerify = await verifyIncomingDarajaWebhook(request, {
      schema,
      stationId: overrideStation || parsedQueryStation,
      channel: "c2b",
    })
    if (!preVerify.allowed) {
      await recordSecurityIncident(schema, {
        station_id: overrideStation || parsedQueryStation || null,
        severity: "high",
        event_type: "WEBHOOK_UNAUTHORIZED",
        source_ip: extractTrustedClientIp(request),
        receipt_no: null,
        amount: null,
        summary: preVerify.reason || "Rejected C2B confirmation callback with invalid webhook token",
      })
      return NextResponse.json(
        { ResultCode: 1, ResultDesc: preVerify.reason || "Unauthorized" },
        { status: preVerify.statusCode || 401 }
      )
    }

    const sourceIp = extractTrustedClientIp(request)
    const body = await parseIncomingBody(request)
    const transId = String(body.TransID || body.transId || "").trim().slice(0, 48)
    const amount = parseFloat(String(body.TransAmount || body.amount || "0"))
    // Preserve full 64-char SHA-256 MSISDN sent by Safaricom C2B v2 so creditor hash matching works
    const phone = String(body.MSISDN || body.phone || "").trim().slice(0, 96)
    const accountRef = String(body.BillRefNumber || body.account_reference || "").trim().slice(0, 80)
    const firstName = String(body.FirstName || "").trim()
    const middleName = String(body.MiddleName || "").trim()
    const lastName = String(body.LastName || "").trim()
    const customerName = (
      [firstName, middleName, lastName].filter(Boolean).join(" ").trim() ||
      String(body.customer_name || "").trim()
    ).slice(0, 120)
    const rawTransTime = String(body.TransTime || "")
    const transTimeIso = parseDarajaTime(rawTransTime)
    const businessShortCode = String(body.BusinessShortCode || "").trim().slice(0, 24)
    const transactionType = String(body.TransactionType || "").trim().slice(0, 40)
    const orgAccountBalance = String(body.OrgAccountBalance || "").trim().slice(0, 32)

    if (
      !transId ||
      !/^[A-Za-z0-9_-]{6,48}$/.test(transId) ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > 5_000_000
    ) {
      await recordSecurityIncident(schema, {
        station_id: overrideStation || parsedQueryStation || null,
        severity: "medium",
        event_type: "C2B_INVALID_PAYLOAD",
        source_ip: sourceIp,
        receipt_no: transId || null,
        amount: Number.isFinite(amount) ? amount : null,
        summary: "Rejected C2B callback with invalid TransID or TransAmount bounds",
        payload_preview: body,
      })
      return NextResponse.json(
        { ResultCode: 1, ResultDesc: "Invalid transaction payload" },
        { status: 400 }
      )
    }

    let resolvedStationId: number | null =
      overrideStation ||
      (parsedQueryStation && Number.isFinite(parsedQueryStation) && parsedQueryStation > 0
        ? parsedQueryStation
        : null)

    if (!explicitSchema && businessShortCode) {
      const routed = await resolveSchemaByShortCode(businessShortCode)
      if (routed) {
        schema = routed.schema
        if (!resolvedStationId) resolvedStationId = routed.stationId
      }
    }

    const primaryDb = getPrimaryDb(schema)
    const secondaryDb = getSecondaryC2BDb()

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

    // Gather configured shortcodes + environment to close missing/spoofed BusinessShortCode attacks
    const allowedCodes = new Set<string>()
    const stationCodes = new Set<string>()
    let isSandboxStation = false
    if (primaryDb) {
      const { data: activeStRows } = await primaryDb
        .from("stations")
        .select("station_id, mpesa_shortcode, mpesa_till_number")
        .eq("is_active", true)
      const { data: activeExtRows } = await primaryDb
        .from("c2b_station_settings")
        .select("station_id, daraja_environment, c2b_shortcode, c2b_till_number, stk_shortcode, stk_party_b")

      for (const s of (activeStRows || []) as Array<Record<string, unknown>>) {
        const sid = Number(s.station_id)
        if (s.mpesa_shortcode) {
          const v = String(s.mpesa_shortcode).trim()
          allowedCodes.add(v)
          if (!resolvedStationId || sid === resolvedStationId) stationCodes.add(v)
        }
        if (s.mpesa_till_number) {
          const v = String(s.mpesa_till_number).trim()
          allowedCodes.add(v)
          if (!resolvedStationId || sid === resolvedStationId) stationCodes.add(v)
        }
      }
      for (const c of (activeExtRows || []) as Array<Record<string, unknown>>) {
        const sid = Number(c.station_id)
        if ((!resolvedStationId || sid === resolvedStationId) && c.daraja_environment === "sandbox") {
          isSandboxStation = true
        }
        for (const k of ["c2b_shortcode", "c2b_till_number", "stk_shortcode", "stk_party_b"]) {
          if (c[k]) {
            const v = String(c[k]).trim()
            allowedCodes.add(v)
            if (!resolvedStationId || sid === resolvedStationId) stationCodes.add(v)
          }
        }
      }
    }

    const fortressState = await loadSecurityFortressState(schema)
    const targetCodePool =
      fortressState.policy.strictShortCodeStationMatch && stationCodes.size > 0
        ? stationCodes
        : allowedCodes

    const forensic = evaluateC2BIncomingForensics({
      policy: fortressState.policy,
      sourceIp,
      transId,
      amount,
      rawTransTime,
      parsedTransTimeIso: transTimeIso,
      phone,
      businessShortCode,
      transactionType,
      orgAccountBalance,
      hasConfiguredShortCodes: targetCodePool.size > 0,
      stationShortCodesMatch: Boolean(businessShortCode && targetCodePool.has(businessShortCode)),
      isSandboxStation,
    })

    if (forensic.verdict === "reject") {
      await recordSecurityIncident(schema, {
        station_id: resolvedStationId ?? null,
        severity: "critical",
        event_type: "C2B_FORENSIC_BLOCKED",
        source_ip: sourceIp,
        receipt_no: transId,
        amount,
        summary: `Blocked spoofed C2B callback (${transId}): ${forensic.reasons.join("; ")}`,
        payload_preview: body,
      })
      return NextResponse.json(
        { ResultCode: 1, ResultDesc: forensic.reasons[0] || "Rejected by Security Fortress" },
        { status: forensic.httpStatus }
      )
    }

    // Cross-table duplicate receipt protection (prevents replay even across quarantine vs main ledger)
    if (fortressState.policy.blockDuplicateReceiptAcrossTables && primaryDb) {
      const upperTrans = transId.toUpperCase()
      const dupInQuarantine = fortressState.quarantine.some(
        (q) => q.mpesa_receipt.toUpperCase() === upperTrans
      )
      const { data: existingC2b } = await primaryDb
        .from("c2b_transactions")
        .select("id")
        .ilike("mpesa_receipt", transId)
        .limit(1)

      if (dupInQuarantine || (existingC2b && existingC2b.length > 0)) {
        await recordSecurityIncident(schema, {
          station_id: resolvedStationId ?? null,
          severity: "medium",
          event_type: "C2B_REPLAY_DUPLICATE",
          source_ip: sourceIp,
          receipt_no: transId,
          amount,
          summary: `Ignored duplicate replay of M-Pesa receipt ${transId}`,
        })
        return NextResponse.json({ ResultCode: 0, ResultDesc: "Already recorded" })
      }
    }

    if (!resolvedStationId && accountRef) {
      const m = accountRef.match(/^(?:STN|TP|S)(\d+)/i)
      if (m) resolvedStationId = parseInt(m[1], 10)
    }

    if (!resolvedStationId) {
      resolvedStationId = 1
    }

    if (forensic.verdict === "quarantine") {
      const qRec = await saveQuarantinedC2BTransaction(schema, {
        station_id: resolvedStationId,
        mpesa_receipt: transId,
        amount,
        phone,
        account_reference: accountRef,
        customer_name: customerName || "Walk-In M-Pesa",
        business_short_code: businessShortCode,
        transaction_time: transTimeIso,
        source_ip: sourceIp,
        risk_score: forensic.riskScore,
        reasons: forensic.reasons,
        raw_payload: body,
      })
      await recordSecurityIncident(schema, {
        station_id: resolvedStationId,
        severity: "high",
        event_type: "C2B_QUARANTINED",
        source_ip: sourceIp,
        receipt_no: transId,
        amount,
        summary: `Quarantined (${qRec.quarantine_id}, Risk ${forensic.riskScore}%): ${forensic.reasons.join("; ")}`,
        payload_preview: body,
      })
      return NextResponse.json({
        ResultCode: 0,
        ResultDesc: "Accepted for security review",
      })
    }

    if (!forensic.ipTrusted && fortressState.policy.ipAllowlistMode === "audit_only") {
      await recordSecurityIncident(schema, {
        station_id: resolvedStationId,
        severity: "low",
        event_type: "C2B_UNLISTED_IP_OBSERVED",
        source_ip: sourceIp,
        receipt_no: transId,
        amount,
        summary: `Receipt ${transId} arrived from IP ${sourceIp} outside default Safaricom CIDR range (audit mode)`,
      })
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

    if (primaryDb) {
      const { error: pErr } = await primaryDb.from("c2b_transactions").insert(rowPayload)
      if (pErr && pErr.code !== "23505") {
        console.error("[c2b-confirm] primary DB insert note:", schema, pErr.message)
      }
    }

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
    })
  } catch (err) {
    console.error("[c2b-confirm] callback error:", err)
    return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" })
  }
}

export async function handleC2BConfirmHealth(
  request: NextRequest,
  overrides?: { schema?: string; stationId?: number | null }
) {
  const { searchParams } = new URL(request.url)
  const schema = sanitizeDbSchema(
    overrides?.schema ||
      readParamClean(searchParams, "schema") ||
      process.env.NEXT_PUBLIC_SUPABASE_SCHEMA
  )
  const stationIdRaw =
    overrides?.stationId || readParamClean(searchParams, "station_id") || "auto-match-shortcode"

  let dbConnected = false
  let stationName: string | null = null
  const primaryDb = getPrimaryDb(schema)
  if (primaryDb) {
    const q = primaryDb.from("stations").select("station_id, station_name").eq("is_active", true)
    const { data, error } =
      Number(stationIdRaw) > 0
        ? await q.eq("station_id", Number(stationIdRaw)).maybeSingle()
        : await q.limit(1).maybeSingle()
    if (!error) {
      dbConnected = true
      stationName = data?.station_name || null
    }
  }

  return NextResponse.json({
    ok: true,
    endpoint: "c2b-confirm",
    schema,
    station_id: String(stationIdRaw),
    station_name: stationName,
    db_connected: dbConnected,
    message: "Ready to receive Safaricom Daraja C2B confirmations.",
  })
}

export async function handleC2BValidation(
  request: NextRequest,
  overrides?: { schema?: string; stationId?: number | null }
) {
  try {
    const { searchParams } = new URL(request.url)
    const schema = sanitizeDbSchema(
      overrides?.schema ||
        readParamClean(searchParams, "schema") ||
        process.env.NEXT_PUBLIC_SUPABASE_SCHEMA
    )
    const stationIdNum =
      overrides?.stationId && Number.isFinite(overrides.stationId) && overrides.stationId > 0
        ? overrides.stationId
        : Number(readParamClean(searchParams, "station_id") || 0) || null

    const verify = await verifyIncomingDarajaWebhook(request, {
      schema,
      stationId: stationIdNum,
      channel: "c2b",
    })
    if (!verify.allowed) {
      return NextResponse.json({
        ResultCode: "C2B00016",
        ResultDesc: "Unauthorized",
      })
    }

    const body = await parseIncomingBody(request)
    const amount = parseFloat(String(body.TransAmount ?? "1"))
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({
        ResultCode: "C2B00013",
        ResultDesc: "Invalid Amount",
      })
    }
    return NextResponse.json({
      ResultCode: "0",
      ResultDesc: "Accepted",
    })
  } catch {
    return NextResponse.json({
      ResultCode: "0",
      ResultDesc: "Accepted",
    })
  }
}

export async function handleC2BValidationHealth(
  request: NextRequest,
  overrides?: { schema?: string; stationId?: number | null }
) {
  const { searchParams } = new URL(request.url)
  return NextResponse.json({
    ok: true,
    endpoint: "c2b-validate",
    schema: sanitizeDbSchema(
      overrides?.schema || readParamClean(searchParams, "schema") || process.env.NEXT_PUBLIC_SUPABASE_SCHEMA
    ),
    station_id: String(overrides?.stationId || readParamClean(searchParams, "station_id") || "default"),
  })
}
