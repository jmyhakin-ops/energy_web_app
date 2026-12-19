import crypto from "crypto"
import type { NextRequest } from "next/server"
import { getServerSupabase, isMissingRelationError } from "@/lib/server-audit"
import { sanitizeDbSchema } from "@/lib/supabase"

export interface DarajaWebhookSecurityState {
  token: string | null
  source: "env" | "db" | "station_url" | "none"
  enforceStk: boolean
  enforceC2b: boolean
  requireEnvSecret: boolean
  envSecretConfigured: boolean
}

export function generateDarajaWebhookToken(): string {
  // Alphanumeric-only token so Safaricom XML proxies never corrupt characters or trigger URL filters
  return crypto
    .randomBytes(24)
    .toString("base64")
    .replace(/[^a-zA-Z0-9]/g, "A")
    .slice(0, 28)
}

export function appendWebhookTokenToUrl(rawUrl: string, token?: string | null): string {
  const cleanUrl = (rawUrl || "").trim()
  const cleanToken = (token || "").trim()
  if (!cleanUrl || !cleanToken) return cleanUrl
  try {
    const parsed = new URL(cleanUrl)
    parsed.searchParams.set("token", cleanToken)
    return parsed.toString()
  } catch {
    const sep = cleanUrl.includes("?") ? "&" : "?"
    return `${cleanUrl.replace(/[?&]token=[^&]*/gi, "")}${sep}token=${encodeURIComponent(cleanToken)}`
  }
}

export async function applyWebhookTokenProtection(params: {
  schema: string
  stationId?: number
  origin?: string
  customToken?: string
  rotate?: boolean
  enforceC2b?: boolean
  confirmationUrl?: string
  validationUrl?: string
  stkCallbackUrl?: string
  actor?: { uid?: number | null; usr?: string | null; rname?: string | null; ip?: string | null }
  defaultsBuilder: {
    buildDefaultConfirmationUrl: (stationId: number, origin: string, schema: string) => string
    buildDefaultValidationUrl: (stationId: number, origin: string, schema: string) => string
    buildDefaultStkCallbackUrl: (stationId: number, origin: string, schema: string) => string
    defaultOrigin: string
  }
}) {
  const schema = sanitizeDbSchema(params.schema)
  const existing = await resolveDarajaWebhookSecurity(schema, params.stationId)
  const envSecret = process.env.DARAJA_WEBHOOK_SECRET?.trim() || ""
  const pastedToken = (params.customToken || "").trim()

  if (pastedToken && pastedToken.length < 8) {
    throw new Error("Webhook key must be at least 8 characters long.")
  }

  const activeToken =
    pastedToken ||
    (!params.rotate && (envSecret || existing.token)) ||
    generateDarajaWebhookToken()

  const savedSettings = await saveDarajaWebhookSettingsJson(schema, {
    daraja_webhook_token: activeToken,
    enforce_stk_webhook_token: true,
    ...(typeof params.enforceC2b === "boolean"
      ? { enforce_c2b_webhook_token: params.enforceC2b }
      : {}),
  })

  const origin = (params.origin || params.defaultsBuilder.defaultOrigin).replace(/\/$/, "")
  const conn = getServerSupabase(schema)

  const stationUpdates: Array<{
    station_id: number
    confirmation_url: string
    validation_url: string
    stk_callback_url: string
  }> = []

  if (conn) {
    const { data: stations } = await conn.client
      .from("stations")
      .select("station_id")
      .eq("is_active", true)

    const { data: extRows } = await conn.client
      .from("c2b_station_settings")
      .select("station_id, confirmation_url, validation_url, stk_callback_url")

    const extMap = new Map<
      number,
      { confirmation_url?: string | null; validation_url?: string | null; stk_callback_url?: string | null }
    >()
    for (const r of (extRows || []) as Array<Record<string, unknown>>) {
      extMap.set(Number(r.station_id), {
        confirmation_url: r.confirmation_url ? String(r.confirmation_url) : null,
        validation_url: r.validation_url ? String(r.validation_url) : null,
        stk_callback_url: r.stk_callback_url ? String(r.stk_callback_url) : null,
      })
    }

    const rawIds = (stations || []).map((s: Record<string, unknown>) => Number(s.station_id))
    const targetIds = Array.from(
      new Set([
        ...(params.stationId && params.stationId > 0 ? [params.stationId] : []),
        ...rawIds,
      ])
    ).filter((n) => Number.isFinite(n) && n > 0)

    for (const sid of targetIds) {
      const cur = extMap.get(sid)
      const baseConf =
        (sid === params.stationId && params.confirmationUrl) ||
        cur?.confirmation_url ||
        params.defaultsBuilder.buildDefaultConfirmationUrl(sid, origin, schema)
      const baseVal =
        (sid === params.stationId && params.validationUrl) ||
        cur?.validation_url ||
        params.defaultsBuilder.buildDefaultValidationUrl(sid, origin, schema)
      const baseStk =
        (sid === params.stationId && params.stkCallbackUrl) ||
        cur?.stk_callback_url ||
        params.defaultsBuilder.buildDefaultStkCallbackUrl(sid, origin, schema)

      const nextConf = appendWebhookTokenToUrl(baseConf, activeToken)
      const nextVal = appendWebhookTokenToUrl(baseVal, activeToken)
      const nextStk = appendWebhookTokenToUrl(baseStk, activeToken)

      await conn.client.from("c2b_station_settings").upsert(
        {
          station_id: sid,
          confirmation_url: nextConf,
          validation_url: nextVal,
          stk_callback_url: nextStk,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "station_id" }
      )

      stationUpdates.push({
        station_id: sid,
        confirmation_url: nextConf,
        validation_url: nextVal,
        stk_callback_url: nextStk,
      })
    }
  }

  const { writeServerAuditLog } = await import("@/lib/server-audit")
  await writeServerAuditLog(schema, {
    station_id: params.stationId ?? null,
    actor_user_id: params.actor?.uid ?? null,
    actor_username: params.actor?.usr ?? null,
    actor_role: params.actor?.rname ?? null,
    action: pastedToken
      ? "WEBHOOK_KEY_SET_CUSTOM"
      : params.rotate
      ? "WEBHOOK_KEY_ROTATED"
      : "WEBHOOK_KEY_PROTECTED",
    entity_type: "daraja_webhook_security",
    entity_id: params.stationId ?? 0,
    summary: `Updated existing URLs across ${stationUpdates.length || 1} station(s) with webhook key (${pastedToken ? "Custom key" : envSecret ? "Vercel env" : "Auto key"})`,
    ip_address: params.actor?.ip ?? null,
    source: "web",
  })

  const nextSecurity = await resolveDarajaWebhookSecurity(schema, params.stationId)

  return {
    success: true,
    token: activeToken,
    source: envSecret && !pastedToken ? "env" : savedSettings.tableReady ? "db" : "station_url",
    envSecretConfigured: Boolean(envSecret),
    envMismatchWarning:
      Boolean(envSecret && pastedToken && pastedToken !== envSecret),
    tableReady: savedSettings.tableReady,
    enforceStk: nextSecurity.enforceStk,
    enforceC2b: nextSecurity.enforceC2b,
    stationUpdates,
  }
}

function readTokenFromSearchParams(urlStr: string): string {
  try {
    const u = new URL(urlStr)
    return (
      u.searchParams.get("token") ||
      u.searchParams.get("amp;token") ||
      ""
    ).trim()
  } catch {
    return ""
  }
}

export function timingSafeTokenEqual(provided: string, expected: string): boolean {
  const a = (provided || "").trim()
  const b = (expected || "").trim()
  if (!a || !b || a.length !== b.length) return false
  return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b))
}

/**
 * Resolves the active Daraja webhook secret for a tenant schema:
 * 1. Vercel `DARAJA_WEBHOOK_SECRET` (highest priority)
 * 2. `app_settings.settings_json.daraja_webhook_token`
 * 3. Any `?token=` already saved on `c2b_station_settings` URLs
 */
export async function resolveDarajaWebhookSecurity(
  schema = "public",
  stationId?: number | null
): Promise<DarajaWebhookSecurityState> {
  const cleanSchema = sanitizeDbSchema(schema)
  const envSecret = process.env.DARAJA_WEBHOOK_SECRET?.trim() || ""
  const requireEnvSecret = process.env.REQUIRE_WEBHOOK_SECRET === "true"
  const requireEnvC2bToken = process.env.REQUIRE_C2B_WEBHOOK_TOKEN === "true"

  const conn = getServerSupabase(cleanSchema)
  let dbToken = ""
  let dbEnforceC2b = false
  let dbEnforceStk = true

  if (conn) {
    try {
      const { data: appData, error: appErr } = await conn.client
        .from("app_settings")
        .select("station_id, settings_json")
        .in("station_id", stationId && stationId > 0 ? [stationId, 0] : [0])
        .order("station_id", { ascending: false })
        .limit(1)

      if (!appErr && appData?.[0]?.settings_json && typeof appData[0].settings_json === "object") {
        const json = appData[0].settings_json as Record<string, unknown>
        if (typeof json.daraja_webhook_token === "string") {
          dbToken = json.daraja_webhook_token.trim()
        }
        dbEnforceC2b = Boolean(json.enforce_c2b_webhook_token)
        dbEnforceStk = json.enforce_stk_webhook_token !== false
      }
    } catch {
      // Fallback below if app_settings doesn't exist yet
    }
  }

  if (envSecret) {
    // STK Push sends CallBackURL dynamically per request so envSecret enforces STK immediately.
    // C2B URLs require one-time Safaricom registration, so C2B token check is only enforced once enabled
    // (either via DB `enforce_c2b_webhook_token` after successful registration OR `REQUIRE_C2B_WEBHOOK_TOKEN=true`).
    return {
      token: envSecret,
      source: "env",
      enforceStk: true,
      enforceC2b: dbEnforceC2b || requireEnvC2bToken,
      requireEnvSecret,
      envSecretConfigured: true,
    }
  }

  if (dbToken) {
    return {
      token: dbToken,
      source: "db",
      enforceStk: dbEnforceStk,
      enforceC2b: dbEnforceC2b || requireEnvC2bToken,
      requireEnvSecret,
      envSecretConfigured: false,
    }
  }

  if (!conn) {
    return {
      token: null,
      source: "none",
      enforceStk: requireEnvSecret,
      enforceC2b: requireEnvC2bToken,
      requireEnvSecret,
      envSecretConfigured: false,
    }
  }

  // Fallback when app_settings migration isn't run yet: read token from c2b_station_settings URLs
  try {
    const q = conn.client
      .from("c2b_station_settings")
      .select("confirmation_url, stk_callback_url")
    const { data: stRows, error: stErr } =
      stationId && stationId > 0 ? await q.eq("station_id", stationId).limit(1) : await q.limit(1)

    if (!stErr && stRows?.[0]) {
      const row = stRows[0] as { confirmation_url?: string | null; stk_callback_url?: string | null }
      const stkTok = row.stk_callback_url ? readTokenFromSearchParams(row.stk_callback_url) : ""
      const confTok = row.confirmation_url ? readTokenFromSearchParams(row.confirmation_url) : ""
      const tok = stkTok || confTok
      if (tok) {
        return {
          token: tok,
          source: "station_url",
          enforceStk: Boolean(stkTok),
          enforceC2b: requireEnvC2bToken,
          requireEnvSecret,
          envSecretConfigured: false,
        }
      }
    }
  } catch {
    // Ignore optional table lookup
  }

  return {
    token: null,
    source: "none",
    enforceStk: requireEnvSecret,
    enforceC2b: requireEnvC2bToken,
    requireEnvSecret,
    envSecretConfigured: false,
  }
}

export async function saveDarajaWebhookSettingsJson(
  schema: string,
  patch: {
    daraja_webhook_token?: string
    enforce_c2b_webhook_token?: boolean
    enforce_stk_webhook_token?: boolean
  }
): Promise<{ saved: boolean; tableReady: boolean }> {
  const cleanSchema = sanitizeDbSchema(schema)
  const conn = getServerSupabase(cleanSchema)
  if (!conn) return { saved: false, tableReady: false }

  try {
    const { data: existing, error: selErr } = await conn.client
      .from("app_settings")
      .select("station_id, settings_json")
      .eq("station_id", 0)
      .maybeSingle()

    if (selErr && isMissingRelationError(selErr)) {
      return { saved: false, tableReady: false }
    }

    const curJson =
      existing?.settings_json && typeof existing.settings_json === "object"
        ? (existing.settings_json as Record<string, unknown>)
        : {}

    const nextJson = {
      ...curJson,
      ...patch,
      daraja_webhook_updated_at: new Date().toISOString(),
    }

    const { error: upErr } = await conn.client.from("app_settings").upsert(
      {
        station_id: 0,
        settings_json: nextJson,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "station_id" }
    )

    if (upErr) {
      if (isMissingRelationError(upErr)) return { saved: false, tableReady: false }
      return { saved: false, tableReady: true }
    }
    return { saved: true, tableReady: true }
  } catch {
    return { saved: false, tableReady: false }
  }
}

export async function verifyIncomingDarajaWebhook(
  request: NextRequest,
  opts: { schema?: string; stationId?: number | null; channel: "stk" | "c2b" }
): Promise<{
  allowed: boolean
  reason?: string
  statusCode?: number
  security: DarajaWebhookSecurityState
}> {
  const security = await resolveDarajaWebhookSecurity(opts.schema || "public", opts.stationId)
  const mustEnforce = opts.channel === "stk" ? security.enforceStk : security.enforceC2b

  if (security.requireEnvSecret && !security.token) {
    return {
      allowed: false,
      reason: "Webhook secret required by server policy",
      statusCode: 500,
      security,
    }
  }

  if (!mustEnforce || !security.token) {
    return { allowed: true, security }
  }

  const { searchParams } = new URL(request.url)
  const provided = (
    searchParams.get("token") ||
    searchParams.get("amp;token") ||
    request.headers.get("x-webhook-secret") ||
    ""
  ).trim()

  if (!timingSafeTokenEqual(provided, security.token)) {
    return {
      allowed: false,
      reason: "Unauthorized webhook token",
      statusCode: 401,
      security,
    }
  }

  return { allowed: true, security }
}
