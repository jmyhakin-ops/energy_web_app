import crypto from "node:crypto"
import { NextRequest } from "next/server"
import { sanitizeDbSchema } from "@/lib/supabase"
import { getClientIp, getServerSupabase, isMissingRelationError, writeServerAuditLog } from "@/lib/server-audit"

export type IpAllowlistMode = "off" | "audit_only" | "quarantine_unknown" | "strict_block"

export interface SecurityFortressPolicy {
  requireKnownShortCode: boolean
  strictShortCodeStationMatch: boolean
  strictReceiptForensics: boolean
  maxCallbackAgeMinutes: number
  maxFutureDriftMinutes: number
  highValueQuarantineKes: number // 0 disables amount quarantine
  quarantineOnAnomaly: boolean
  ipAllowlistMode: IpAllowlistMode
  customAllowedCidrs: string[]
  stkLiveCrossVerify: boolean
  blockDuplicateReceiptAcrossTables: boolean
  rejectSandboxInProduction: boolean
  updatedAt?: string
  updatedBy?: string
}

export const DEFAULT_SECURITY_POLICY: SecurityFortressPolicy = {
  requireKnownShortCode: true,
  strictShortCodeStationMatch: true,
  strictReceiptForensics: true,
  maxCallbackAgeMinutes: 2880, // 48 hours replay protection
  maxFutureDriftMinutes: 20,
  highValueQuarantineKes: 0, // Set e.g. 50000 to hold huge unverified receipts in Quarantine for manager review
  quarantineOnAnomaly: true,
  ipAllowlistMode: "audit_only",
  customAllowedCidrs: [],
  stkLiveCrossVerify: true,
  blockDuplicateReceiptAcrossTables: true,
  rejectSandboxInProduction: true,
}

// Exact official Safaricom Daraja Gateway Egress IPs + CIDR ranges in Kenya
export const SAFARICOM_OFFICIAL_GATEWAY_IPS: string[] = [
  "196.201.214.200",
  "196.201.214.206",
  "196.201.214.207",
  "196.201.214.208",
  "196.201.213.114",
  "196.201.213.44",
  "196.201.212.127",
  "196.201.212.138",
  "196.201.212.129",
  "196.201.212.136",
  "196.201.212.74",
  "196.201.212.69",
]

export const SAFARICOM_KNOWN_CIDRS: string[] = [
  "196.201.212.0/22", // 196.201.212.0 - 196.201.215.255 (Safaricom primary G2/Daraja egress block)
  "196.201.216.0/24", // 196.201.216.x Safaricom secondary egress block
]

export interface SecurityIncidentRecord {
  id: string
  created_at: string
  station_id: number | null
  severity: "critical" | "high" | "medium" | "low"
  event_type: string
  source_ip: string | null
  receipt_no: string | null
  amount: number | null
  summary: string
  payload_preview?: Record<string, unknown> | null
}

export interface QuarantinedC2BRecord {
  quarantine_id: string
  created_at: string
  station_id: number
  mpesa_receipt: string
  amount: number
  phone: string
  account_reference: string
  customer_name: string
  business_short_code: string
  transaction_time: string
  source_ip: string | null
  risk_score: number
  reasons: string[]
  status: "pending" | "approved" | "rejected"
  reviewed_by?: string | null
  reviewed_at?: string | null
  raw_payload?: Record<string, unknown> | null
}

function ipv4ToUint32(ip: string): number | null {
  const clean = ip.replace(/^::ffff:/i, "").trim()
  const parts = clean.split(".")
  if (parts.length !== 4) return null
  let num = 0
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return null
    const octet = Number(p)
    if (octet < 0 || octet > 255) return null
    num = ((num << 8) | octet) >>> 0
  }
  return num
}

export function isIpInCidr(ip: string, cidr: string): boolean {
  const cleanIp = ipv4ToUint32(ip)
  if (cleanIp === null) return false
  const [netStr, prefixStr] = cidr.trim().split("/")
  const netIp = ipv4ToUint32(netStr)
  if (netIp === null) return false
  const prefix = prefixStr !== undefined ? Number(prefixStr) : 32
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) return false
  const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0
  return (cleanIp & mask) === (netIp & mask)
}

export function isTrustedDarajaIp(ip: string | null | undefined, customCidrs: string[] = []): {
  trusted: boolean
  isLocalOrInternal: boolean
  matchedRule: string | null
} {
  if (!ip || ip === "unknown") {
    return { trusted: false, isLocalOrInternal: false, matchedRule: null }
  }
  const clean = ip.replace(/^::ffff:/i, "").trim()
  if (clean === "127.0.0.1" || clean === "::1" || clean.startsWith("10.") || clean.startsWith("192.168.")) {
    return { trusted: false, isLocalOrInternal: true, matchedRule: "local-loopback" }
  }
  if (SAFARICOM_OFFICIAL_GATEWAY_IPS.includes(clean)) {
    return { trusted: true, isLocalOrInternal: false, matchedRule: `exact:${clean}` }
  }
  for (const cidr of [...SAFARICOM_KNOWN_CIDRS, ...customCidrs]) {
    if (isIpInCidr(clean, cidr)) {
      return { trusted: true, isLocalOrInternal: false, matchedRule: cidr }
    }
  }
  return { trusted: false, isLocalOrInternal: false, matchedRule: null }
}

export function extractTrustedClientIp(request: NextRequest): string {
  const vercelIp = request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim()
  if (vercelIp) return vercelIp
  return getClientIp(request) || "unknown"
}

export async function loadSecurityFortressState(schema = "public"): Promise<{
  policy: SecurityFortressPolicy
  quarantine: QuarantinedC2BRecord[]
  incidents: SecurityIncidentRecord[]
  nativeTablesReady: boolean
}> {
  const cleanSchema = sanitizeDbSchema(schema)
  const conn = getServerSupabase(cleanSchema)
  if (!conn) {
    return {
      policy: DEFAULT_SECURITY_POLICY,
      quarantine: [],
      incidents: [],
      nativeTablesReady: false,
    }
  }

  let policy: SecurityFortressPolicy = { ...DEFAULT_SECURITY_POLICY }
  let fallbackQuarantine: QuarantinedC2BRecord[] = []
  let fallbackIncidents: SecurityIncidentRecord[] = []

  try {
    const { data: appData, error: appErr } = await conn.client
      .from("app_settings")
      .select("station_id, settings_json")
      .eq("station_id", 0)
      .maybeSingle()

    if (!appErr && appData?.settings_json && typeof appData.settings_json === "object") {
      const sj = appData.settings_json as Record<string, unknown>
      if (sj.security_fortress_v1 && typeof sj.security_fortress_v1 === "object") {
        policy = { ...DEFAULT_SECURITY_POLICY, ...(sj.security_fortress_v1 as Partial<SecurityFortressPolicy>) }
      }
      if (Array.isArray(sj.security_quarantine_v1)) {
        fallbackQuarantine = sj.security_quarantine_v1 as QuarantinedC2BRecord[]
      }
      if (Array.isArray(sj.security_incidents_v1)) {
        fallbackIncidents = sj.security_incidents_v1 as SecurityIncidentRecord[]
      }
    }
  } catch {
    // ignore optional lookup errors
  }

  let nativeTablesReady = false
  let nativeQuarantine: QuarantinedC2BRecord[] = []
  let nativeIncidents: SecurityIncidentRecord[] = []

  try {
    const [qRes, iRes] = await Promise.all([
      conn.client.from("c2b_quarantine").select("*").order("created_at", { ascending: false }).limit(100),
      conn.client.from("security_incidents").select("*").order("created_at", { ascending: false }).limit(150),
    ])
    if (!qRes.error && !iRes.error) {
      nativeTablesReady = true
      nativeQuarantine = (qRes.data || []) as QuarantinedC2BRecord[]
      nativeIncidents = (iRes.data || []) as SecurityIncidentRecord[]
    } else if (!isMissingRelationError(qRes.error) && !qRes.error) {
      nativeQuarantine = (qRes.data || []) as QuarantinedC2BRecord[]
    }
  } catch {
    // tables not yet created by migration
  }

  return {
    policy,
    quarantine: nativeTablesReady ? nativeQuarantine : fallbackQuarantine,
    incidents: nativeTablesReady ? nativeIncidents : fallbackIncidents,
    nativeTablesReady,
  }
}

async function patchAppSettingsSecurity(
  schema: string,
  updater: (sj: Record<string, unknown>) => Record<string, unknown>
): Promise<void> {
  const conn = getServerSupabase(sanitizeDbSchema(schema))
  if (!conn) return
  try {
    const { data: existing, error: selErr } = await conn.client
      .from("app_settings")
      .select("station_id, settings_json")
      .eq("station_id", 0)
      .maybeSingle()
    if (selErr && isMissingRelationError(selErr)) return

    const prevJson = ((existing?.settings_json || {}) as Record<string, unknown>) || {}
    const nextJson = updater(prevJson)

    if (existing) {
      await conn.client
        .from("app_settings")
        .update({ settings_json: nextJson, updated_at: new Date().toISOString() })
        .eq("station_id", 0)
    } else {
      await conn.client
        .from("app_settings")
        .insert([{ station_id: 0, settings_json: nextJson, updated_at: new Date().toISOString() }])
    }
  } catch {
    // non-blocking
  }
}

export async function saveSecurityFortressPolicy(
  schema: string,
  policy: SecurityFortressPolicy
): Promise<void> {
  await patchAppSettingsSecurity(schema, (prev) => ({
    ...prev,
    security_fortress_v1: {
      ...policy,
      updatedAt: new Date().toISOString(),
    },
  }))
}

export async function recordSecurityIncident(
  schema: string,
  incident: Omit<SecurityIncidentRecord, "id" | "created_at">
): Promise<void> {
  const cleanSchema = sanitizeDbSchema(schema)
  const record: SecurityIncidentRecord = {
    id: `SEC-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
    created_at: new Date().toISOString(),
    ...incident,
  }

  const conn = getServerSupabase(cleanSchema)
  let savedNative = false
  if (conn) {
    try {
      const { error } = await conn.client.from("security_incidents").insert([
        {
          station_id: record.station_id,
          severity: record.severity,
          event_type: record.event_type,
          source_ip: record.source_ip,
          receipt_no: record.receipt_no,
          amount: record.amount,
          summary: record.summary,
          payload_preview: record.payload_preview || null,
        },
      ])
      if (!error) savedNative = true
    } catch {
      // fallback below
    }
  }

  if (!savedNative) {
    await patchAppSettingsSecurity(cleanSchema, (prev) => {
      const existing = Array.isArray(prev.security_incidents_v1)
        ? (prev.security_incidents_v1 as SecurityIncidentRecord[])
        : []
      return {
        ...prev,
        security_incidents_v1: [record, ...existing].slice(0, 100),
      }
    })
  }

  await writeServerAuditLog(cleanSchema, {
    station_id: record.station_id,
    action: record.event_type,
    entity_type: "security_firewall",
    entity_id: record.receipt_no || record.id,
    summary: `[${record.severity.toUpperCase()}] ${record.summary}`,
    ip_address: record.source_ip,
    source: "webhook",
  })
}

export async function saveQuarantinedC2BTransaction(
  schema: string,
  entry: Omit<QuarantinedC2BRecord, "quarantine_id" | "created_at" | "status">
): Promise<QuarantinedC2BRecord> {
  const cleanSchema = sanitizeDbSchema(schema)
  const record: QuarantinedC2BRecord = {
    quarantine_id: `QRN-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
    created_at: new Date().toISOString(),
    status: "pending",
    ...entry,
  }

  const conn = getServerSupabase(cleanSchema)
  let savedNative = false
  if (conn) {
    try {
      const { error } = await conn.client.from("c2b_quarantine").insert([
        {
          quarantine_id: record.quarantine_id,
          station_id: record.station_id,
          mpesa_receipt: record.mpesa_receipt,
          amount: record.amount,
          phone: record.phone,
          account_reference: record.account_reference,
          customer_name: record.customer_name,
          business_short_code: record.business_short_code,
          transaction_time: record.transaction_time,
          source_ip: record.source_ip,
          risk_score: record.risk_score,
          reasons: record.reasons,
          status: "pending",
          raw_payload: record.raw_payload || null,
        },
      ])
      if (!error) savedNative = true
    } catch {
      // fallback below
    }
  }

  if (!savedNative) {
    await patchAppSettingsSecurity(cleanSchema, (prev) => {
      const existing = Array.isArray(prev.security_quarantine_v1)
        ? (prev.security_quarantine_v1 as QuarantinedC2BRecord[])
        : []
      const deduped = existing.filter(
        (x) => x.mpesa_receipt.toUpperCase() !== record.mpesa_receipt.toUpperCase()
      )
      return {
        ...prev,
        security_quarantine_v1: [record, ...deduped].slice(0, 120),
      }
    })
  }

  return record
}

export async function reviewQuarantinedC2B(params: {
  schema: string
  quarantineId: string
  decision: "approved" | "rejected"
  reviewer: string
}): Promise<{ ok: boolean; error?: string; item?: QuarantinedC2BRecord }> {
  const cleanSchema = sanitizeDbSchema(params.schema)
  const state = await loadSecurityFortressState(cleanSchema)
  const target = state.quarantine.find((q) => q.quarantine_id === params.quarantineId)
  if (!target) return { ok: false, error: "Quarantined item not found." }
  if (target.status !== "pending") return { ok: false, error: `Item already ${target.status}.` }

  const conn = getServerSupabase(cleanSchema)
  if (!conn) return { ok: false, error: "Supabase not configured" }

  const nowIso = new Date().toISOString()

  if (params.decision === "approved") {
    const { error: insErr } = await conn.client.from("c2b_transactions").insert({
      mpesa_receipt: target.mpesa_receipt,
      phone: target.phone,
      amount: target.amount,
      transaction_time: target.transaction_time,
      account_reference: target.account_reference,
      customer_name: target.customer_name || "Walk-In M-Pesa",
      is_linked: false,
      station_id: target.station_id,
    })
    if (insErr && insErr.code !== "23505") {
      return { ok: false, error: insErr.message }
    }
  }

  if (state.nativeTablesReady) {
    await conn.client
      .from("c2b_quarantine")
      .update({
        status: params.decision,
        reviewed_by: params.reviewer,
        reviewed_at: nowIso,
      })
      .eq("quarantine_id", params.quarantineId)
  }

  await patchAppSettingsSecurity(cleanSchema, (prev) => {
    const list = Array.isArray(prev.security_quarantine_v1)
      ? (prev.security_quarantine_v1 as QuarantinedC2BRecord[])
      : []
    return {
      ...prev,
      security_quarantine_v1: list.map((x) =>
        x.quarantine_id === params.quarantineId
          ? { ...x, status: params.decision, reviewed_by: params.reviewer, reviewed_at: nowIso }
          : x
      ),
    }
  })

  await writeServerAuditLog(cleanSchema, {
    station_id: target.station_id,
    actor_username: params.reviewer,
    action: params.decision === "approved" ? "QUARANTINE_APPROVED" : "QUARANTINE_REJECTED",
    entity_type: "c2b_quarantine",
    entity_id: target.mpesa_receipt,
    summary: `${params.decision.toUpperCase()} quarantined receipt ${target.mpesa_receipt} (KES ${target.amount.toLocaleString()})`,
    source: "web",
  })

  return {
    ok: true,
    item: { ...target, status: params.decision, reviewed_by: params.reviewer, reviewed_at: nowIso },
  }
}

export interface C2BForensicEvaluation {
  verdict: "accept" | "quarantine" | "reject"
  httpStatus: number
  riskScore: number
  reasons: string[]
  sourceIp: string
  ipTrusted: boolean
}

export function evaluateC2BIncomingForensics(params: {
  policy: SecurityFortressPolicy
  sourceIp: string
  transId: string
  amount: number
  rawTransTime: string
  parsedTransTimeIso: string
  phone: string
  businessShortCode: string
  transactionType: string
  orgAccountBalance: string
  hasConfiguredShortCodes: boolean
  stationShortCodesMatch: boolean
  isSandboxStation: boolean
}): C2BForensicEvaluation {
  const reasons: string[] = []
  let riskScore = 0
  let hardRejectReason: string | null = null

  // 1. ShortCode & Station Ownership Check (Blocks empty or unknown shortcode spoofs)
  if (params.policy.requireKnownShortCode && params.hasConfiguredShortCodes) {
    if (!params.businessShortCode) {
      riskScore += 60
      hardRejectReason = "Missing BusinessShortCode on callback"
      reasons.push(hardRejectReason)
    } else if (!params.stationShortCodesMatch) {
      riskScore += 75
      hardRejectReason = `Unknown BusinessShortCode "${params.businessShortCode}"`
      reasons.push(hardRejectReason)
    }
  }

  // 2. IP Allowlist Verification
  const ipEval = isTrustedDarajaIp(params.sourceIp, params.policy.customAllowedCidrs)
  if (!ipEval.trusted && params.policy.ipAllowlistMode !== "off") {
    reasons.push(`Unrecognized callback IP (${params.sourceIp})`)
    riskScore += 45
    if (params.policy.ipAllowlistMode === "strict_block") {
      hardRejectReason = `Source IP ${params.sourceIp} not in Safaricom Daraja IP allowlist`
    }
  }

  // 3. Receipt Syntax & Obvious Test Pattern Detection (Production)
  const upperReceipt = params.transId.toUpperCase()
  const isOfficialReceiptSyntax = /^[A-Z][A-Z0-9]{7,13}$/.test(upperReceipt)
  const looksLikeDummy = /^(TEST|FAKE|DEMO|MOCK|SIM|DUMMY|123456)/i.test(upperReceipt)
  if (!isOfficialReceiptSyntax || (looksLikeDummy && !params.isSandboxStation && params.policy.rejectSandboxInProduction)) {
    riskScore += 55
    reasons.push(`Suspicious or non-standard M-Pesa receipt format (${upperReceipt})`)
    if (params.policy.strictReceiptForensics && looksLikeDummy && !params.isSandboxStation) {
      hardRejectReason = `Blocked simulated/dummy receipt code "${upperReceipt}" in production mode`
    }
  }

  // 4. TransTime Format & Anti-Replay Age Check
  if (params.policy.strictReceiptForensics) {
    if (!/^\d{14}$/.test(params.rawTransTime.trim())) {
      riskScore += 35
      reasons.push("Missing or malformed 14-digit Daraja TransTime")
    } else {
      const txMs = new Date(params.parsedTransTimeIso).getTime()
      const diffMins = (Date.now() - txMs) / 60000
      if (diffMins < -Math.max(5, params.policy.maxFutureDriftMinutes)) {
        riskScore += 50
        reasons.push(`Future-dated TransTime drift (${Math.round(-diffMins)}m ahead)`)
        hardRejectReason = "Callback timestamp invalid (future replay drift)"
      } else if (diffMins > Math.max(30, params.policy.maxCallbackAgeMinutes)) {
        riskScore += 45
        reasons.push(`Stale replay callback (${Math.round(diffMins / 60)}h old)`)
      }
    }
  }

  // 5. MSISDN & Official Daraja Metadata Completeness
  const cleanPhone = params.phone.trim()
  const validPhone =
    /^(254\d{9}|0\d{9}|[0-9a-fA-F]{64})$/.test(cleanPhone) || cleanPhone.includes("*")
  if (!cleanPhone || !validPhone) {
    riskScore += 20
    reasons.push("Unusual or missing MSISDN / SHA-256 sender hash")
  }
  if (!params.transactionType && params.policy.strictReceiptForensics) {
    riskScore += 15
    reasons.push("Missing Daraja TransactionType header field")
  }

  // 6. High-Value Unverified Hold Threshold
  if (
    params.policy.highValueQuarantineKes > 0 &&
    params.amount >= params.policy.highValueQuarantineKes
  ) {
    riskScore += 35
    reasons.push(`High-value threshold triggered (KES ${params.amount.toLocaleString()} >= ${params.policy.highValueQuarantineKes.toLocaleString()})`)
  }

  if (hardRejectReason) {
    return {
      verdict: "reject",
      httpStatus: 403,
      riskScore: Math.min(100, riskScore),
      reasons,
      sourceIp: params.sourceIp,
      ipTrusted: ipEval.trusted,
    }
  }

  const shouldQuarantine =
    params.policy.quarantineOnAnomaly &&
    ((!ipEval.trusted && params.policy.ipAllowlistMode === "quarantine_unknown") ||
      riskScore >= 50 ||
      (params.policy.highValueQuarantineKes > 0 && params.amount >= params.policy.highValueQuarantineKes))

  if (shouldQuarantine) {
    return {
      verdict: "quarantine",
      httpStatus: 202,
      riskScore: Math.min(100, riskScore),
      reasons,
      sourceIp: params.sourceIp,
      ipTrusted: ipEval.trusted,
    }
  }

  return {
    verdict: "accept",
    httpStatus: 200,
    riskScore: Math.min(100, riskScore),
    reasons,
    sourceIp: params.sourceIp,
    ipTrusted: ipEval.trusted,
  }
}

/**
 * Zero-Trust Live Safaricom STK Push Query Verification:
 * Queries Safaricom's own /mpesa/stkpushquery/v1/query server BEFORE accepting any STK success callback.
 */
export async function verifyStkCallbackWithSafaricom(params: {
  schema: string
  stationId: number | null
  checkoutRequestId: string
}): Promise<{
  verified: boolean
  skipped?: boolean
  reason?: string
  safaricomResultCode?: string
  safaricomResultDesc?: string
}> {
  const conn = getServerSupabase(sanitizeDbSchema(params.schema))
  if (!conn) return { verified: false, skipped: true, reason: "DB unavailable" }

  try {
    let stationId = params.stationId
    if (!stationId) {
      const { data: tx } = await conn.client
        .from("mpesa_transactions")
        .select("station_id")
        .eq("checkout_request_id", params.checkoutRequestId)
        .maybeSingle()
      if (tx?.station_id) stationId = Number(tx.station_id)
    }
    if (!stationId) stationId = 1

    const [{ data: st }, { data: ext }] = await Promise.all([
      conn.client
        .from("stations")
        .select("mpesa_shortcode, mpesa_passkey, mpesa_consumer_key, mpesa_consumer_secret")
        .eq("station_id", stationId)
        .maybeSingle(),
      conn.client
        .from("c2b_station_settings")
        .select("*")
        .eq("station_id", stationId)
        .maybeSingle(),
    ])

    const cKey = String(ext?.stk_consumer_key || st?.mpesa_consumer_key || "").trim()
    const cSec = String(ext?.stk_consumer_secret || st?.mpesa_consumer_secret || "").trim()
    const shortCode = String(ext?.stk_shortcode || st?.mpesa_shortcode || "").trim()
    const passkey = String(ext?.stk_passkey || st?.mpesa_passkey || "").trim()
    const isSandbox =
      ext?.stk_environment === "sandbox" || ext?.daraja_environment === "sandbox"

    if (!cKey || !cSec || !shortCode || !passkey) {
      return {
        verified: false,
        skipped: true,
        reason: "Station STK credentials incomplete for live Daraja query cross-check",
      }
    }

    const baseUrl = isSandbox
      ? "https://sandbox.safaricom.co.ke"
      : "https://api.safaricom.co.ke"

    const basicAuth = Buffer.from(`${cKey}:${cSec}`).toString("base64")
    const oauthRes = await fetch(
      `${baseUrl}/oauth/v1/generate?grant_type=client_credentials`,
      {
        method: "GET",
        headers: { Authorization: `Basic ${basicAuth}` },
        cache: "no-store",
      }
    )
    const oauthJson = (await oauthRes.json().catch(() => null)) as { access_token?: string } | null
    if (!oauthRes.ok || !oauthJson?.access_token) {
      return {
        verified: false,
        skipped: true,
        reason: "Could not obtain Daraja OAuth token during STK verification",
      }
    }

    const now = new Date()
    const eatDate = new Date(now.getTime() + 3 * 3600 * 1000)
    const pad = (n: number) => String(n).padStart(2, "0")
    const timestamp = `${eatDate.getUTCFullYear()}${pad(eatDate.getUTCMonth() + 1)}${pad(
      eatDate.getUTCDate()
    )}${pad(eatDate.getUTCHours())}${pad(eatDate.getUTCMinutes())}${pad(eatDate.getUTCSeconds())}`
    const password = Buffer.from(`${shortCode}${passkey}${timestamp}`).toString("base64")

    const qRes = await fetch(`${baseUrl}/mpesa/stkpushquery/v1/query`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${oauthJson.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        BusinessShortCode: shortCode,
        Password: password,
        Timestamp: timestamp,
        CheckoutRequestID: params.checkoutRequestId,
      }),
      cache: "no-store",
    })

    const qData = (await qRes.json().catch(() => ({}))) as {
      ResponseCode?: string
      ResultCode?: string
      ResultDesc?: string
      errorCode?: string
      errorMessage?: string
    }

    // If Safaricom explicitly reports non-zero ResultCode (cancelled/failed/not paid), reject forged success!
    if (qData.ResultCode !== undefined && String(qData.ResultCode) !== "0") {
      return {
        verified: false,
        skipped: false,
        reason: `Safaricom live query returned ResultCode=${qData.ResultCode}: ${qData.ResultDesc || "Not paid"}`,
        safaricomResultCode: String(qData.ResultCode),
        safaricomResultDesc: String(qData.ResultDesc || ""),
      }
    }

    if (String(qData.ResultCode) === "0") {
      return {
        verified: true,
        skipped: false,
        safaricomResultCode: "0",
        safaricomResultDesc: String(qData.ResultDesc || "Confirmed via Safaricom stkpushquery"),
      }
    }

    // Safaricom API temporarily rate-limited or still processing -> don't falsely reject legitimate payment
    return {
      verified: false,
      skipped: true,
      reason: qData.errorMessage || "Daraja STK query inconclusive",
    }
  } catch (err) {
    return {
      verified: false,
      skipped: true,
      reason: err instanceof Error ? err.message : "STK verification network exception",
    }
  }
}
