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

  if (envSecret) {
    return {
      token: envSecret,
      source: "env",
      enforceStk: true,
      enforceC2b: true,
      requireEnvSecret,
      envSecretConfigured: true,
    }
  }

  const conn = getServerSupabase(cleanSchema)
  if (!conn) {
    return {
      token: null,
      source: "none",
      enforceStk: requireEnvSecret,
      enforceC2b: requireEnvSecret,
      requireEnvSecret,
      envSecretConfigured: false,
    }
  }

  try {
    const { data: appData, error: appErr } = await conn.client
      .from("app_settings")
      .select("station_id, settings_json")
      .in("station_id", stationId && stationId > 0 ? [stationId, 0] : [0])
      .order("station_id", { ascending: false })
      .limit(1)

    if (!appErr && appData?.[0]?.settings_json && typeof appData[0].settings_json === "object") {
      const json = appData[0].settings_json as Record<string, unknown>
      const dbToken = typeof json.daraja_webhook_token === "string" ? json.daraja_webhook_token.trim() : ""
      if (dbToken) {
        const enforceC2b = Boolean(json.enforce_c2b_webhook_token) || requireEnvSecret
        const enforceStk = json.enforce_stk_webhook_token !== false
        return {
          token: dbToken,
          source: "db",
          enforceStk,
          enforceC2b,
          requireEnvSecret,
          envSecretConfigured: false,
        }
      }
    }
  } catch {
    // Fallback below if app_settings doesn't exist yet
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
          enforceC2b: Boolean(confTok) && requireEnvSecret,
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
    enforceC2b: requireEnvSecret,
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
