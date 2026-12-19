import { NextRequest, NextResponse } from "next/server"
import { sanitizeDbSchema } from "@/lib/supabase"
import { requireAuthenticatedApi } from "@/lib/server-auth"
import { getClientIp, getServerSupabase, writeServerAuditLog } from "@/lib/server-audit"
import {
  appendWebhookTokenToUrl,
  generateDarajaWebhookToken,
  resolveDarajaWebhookSecurity,
  saveDarajaWebhookSettingsJson,
} from "@/lib/daraja-webhook-security"
import {
  DEFAULT_APP_ORIGIN,
  buildDefaultConfirmationUrl,
  buildDefaultStkCallbackUrl,
  buildDefaultValidationUrl,
} from "@/lib/mpesa-station-config"

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuthenticatedApi(request, { requireSuperAdmin: true })
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.message }, { status: auth.status })
    }

    const { searchParams } = new URL(request.url)
    const schema = sanitizeDbSchema(
      searchParams.get("schema") ||
        request.headers.get("x-db-schema") ||
        auth.session.schema
    )
    const stationId = Number(searchParams.get("station_id") || 0)
    const security = await resolveDarajaWebhookSecurity(schema, stationId || null)

    return NextResponse.json({
      success: true,
      configured: Boolean(security.token),
      source: security.source,
      enforceStk: security.enforceStk,
      enforceC2b: security.enforceC2b,
      envSecretConfigured: security.envSecretConfigured,
      tokenPreview: security.token
        ? `${security.token.slice(0, 6)}...${security.token.slice(-4)}`
        : null,
    })
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Failed checking webhook security" },
      { status: 500 }
    )
  }
}

/**
 * POST /api/pay/webhook-key
 * Generates or reuses `DARAJA_WEBHOOK_SECRET` / DB webhook token and automatically appends
 * `?token=...` to `confirmation_url`, `validation_url`, and `stk_callback_url` across station configs.
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      schema?: string
      stationId?: number
      origin?: string
      rotate?: boolean
      enforceC2b?: boolean
      confirmationUrl?: string
      validationUrl?: string
      stkCallbackUrl?: string
    }

    const schema = sanitizeDbSchema(
      body.schema || request.headers.get("x-db-schema") || process.env.NEXT_PUBLIC_SUPABASE_SCHEMA
    )
    const auth = await requireAuthenticatedApi(request, {
      requireSuperAdmin: true,
      schemaOverride: schema,
    })
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.message }, { status: auth.status })
    }

    const existing = await resolveDarajaWebhookSecurity(schema, body.stationId)
    const envSecret = process.env.DARAJA_WEBHOOK_SECRET?.trim() || ""

    const activeToken =
      envSecret ||
      (!body.rotate && existing.token ? existing.token : generateDarajaWebhookToken())

    const savedSettings = await saveDarajaWebhookSettingsJson(schema, {
      ...(envSecret ? {} : { daraja_webhook_token: activeToken }),
      enforce_stk_webhook_token: true,
      ...(typeof body.enforceC2b === "boolean"
        ? { enforce_c2b_webhook_token: body.enforceC2b }
        : {}),
    })

    const origin = (
      body.origin ||
      request.headers.get("origin") ||
      DEFAULT_APP_ORIGIN
    ).replace(/\/$/, "")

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

      const targetIds =
        body.stationId && body.stationId > 0
          ? [body.stationId]
          : (stations || []).map((s: Record<string, unknown>) => Number(s.station_id))

      for (const sid of targetIds) {
        if (!sid || sid <= 0) continue
        const cur = extMap.get(sid)
        const baseConf =
          (sid === body.stationId && body.confirmationUrl) ||
          cur?.confirmation_url ||
          buildDefaultConfirmationUrl(sid, origin, schema)
        const baseVal =
          (sid === body.stationId && body.validationUrl) ||
          cur?.validation_url ||
          buildDefaultValidationUrl(sid, origin, schema)
        const baseStk =
          (sid === body.stationId && body.stkCallbackUrl) ||
          cur?.stk_callback_url ||
          buildDefaultStkCallbackUrl(sid, origin, schema)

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

    await writeServerAuditLog(schema, {
      station_id: body.stationId ?? null,
      actor_user_id: auth.session.uid,
      actor_username: auth.session.usr,
      actor_role: auth.session.rname,
      action: body.rotate ? "WEBHOOK_KEY_ROTATED" : "WEBHOOK_KEY_PROTECTED",
      entity_type: "daraja_webhook_security",
      entity_id: body.stationId ?? 0,
      summary: `Applied Daraja webhook token across ${stationUpdates.length || 1} station(s) (${envSecret ? "Vercel env" : "DB key"})`,
      ip_address: getClientIp(request),
      source: "web",
    })

    const nextSecurity = await resolveDarajaWebhookSecurity(schema, body.stationId)

    return NextResponse.json({
      success: true,
      token: activeToken,
      source: envSecret ? "env" : savedSettings.tableReady ? "db" : "station_url",
      tableReady: savedSettings.tableReady,
      enforceStk: nextSecurity.enforceStk,
      enforceC2b: nextSecurity.enforceC2b,
      stationUpdates,
    })
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Failed protecting Daraja webhooks" },
      { status: 500 }
    )
  }
}
