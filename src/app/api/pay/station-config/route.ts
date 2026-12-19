import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { sanitizeDbSchema } from "@/lib/supabase"
import { requireAuthenticatedApi } from "@/lib/server-auth"
import {
  clampApkVisibilitySeconds,
  encodeApkVisibilitySyncTimestamp,
} from "@/lib/creditor-c2b-settings"
import {
  DEFAULT_APP_ORIGIN,
  buildDefaultConfirmationUrl,
  buildDefaultStkCallbackUrl,
  buildDefaultValidationUrl,
  getSecondaryC2BClient,
  type StationC2BConfig,
} from "@/lib/mpesa-station-config"
import {
  applyWebhookTokenProtection,
  resolveDarajaWebhookSecurity,
} from "@/lib/daraja-webhook-security"
import { getClientIp } from "@/lib/server-audit"

function getServerDb(schema = "public") {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return null
  return createClient(url, key, { db: { schema } })
}

function isMissingRelationOrCol(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false
  const msg = (err.message || "").toLowerCase()
  return (
    err.code === "PGRST204" ||
    err.code === "PGRST205" ||
    err.code === "42703" ||
    err.code === "42P01" ||
    msg.includes("could not find") ||
    msg.includes("does not exist") ||
    msg.includes("column") ||
    msg.includes("schema cache")
  )
}

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuthenticatedApi(request, { requireSuperAdmin: true })
    if (!auth.ok) {
      return NextResponse.json({ success: false, message: auth.message }, { status: auth.status })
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
      {
        success: false,
        message: err instanceof Error ? err.message : "Failed checking webhook key status",
      },
      { status: 500 }
    )
  }
}

/**
 * POST /api/pay/station-config
 * Reliably persists separated M-Pesa C2B + STK Push credentials into Supabase:
 * 1) Also supports `action: "protect_webhooks"` to apply custom/auto DARAJA_WEBHOOK_SECRET across all existing station URLs
 * 2) Always updates `stations` base columns (guaranteed on existing DBs)
 * 3) Updates separated `stk_*` columns on `stations` if present
 * 4) Upserts `c2b_station_settings` with full separated C2B + STK columns, falling back to base profile columns if migration is pending
 * 5) Mirrors C2B Till/ShortCode & APK timer to pxcda ONLY on `public` schema
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      action?: "save_station" | "protect_webhooks"
      config?: StationC2BConfig
      schema?: string
      stationId?: number
      origin?: string
      customToken?: string
      rotate?: boolean
      enforceC2b?: boolean
      confirmationUrl?: string
      validationUrl?: string
      stkCallbackUrl?: string
    }

    const activeSchema = sanitizeDbSchema(
      body.schema || request.headers.get("x-db-schema") || process.env.NEXT_PUBLIC_SUPABASE_SCHEMA
    )

    const auth = await requireAuthenticatedApi(request, {
      requireSuperAdmin: true,
      schemaOverride: activeSchema,
    })
    if (!auth.ok) {
      return NextResponse.json({ success: false, message: auth.message }, { status: auth.status })
    }

    if (body.action === "protect_webhooks") {
      const origin =
        body.origin ||
        request.headers.get("origin") ||
        (request.headers.get("host") ? `https://${request.headers.get("host")}` : DEFAULT_APP_ORIGIN)
      const result = await applyWebhookTokenProtection({
        schema: activeSchema,
        stationId: body.stationId,
        origin,
        customToken: body.customToken,
        rotate: body.rotate,
        enforceC2b: body.enforceC2b,
        confirmationUrl: body.confirmationUrl,
        validationUrl: body.validationUrl,
        stkCallbackUrl: body.stkCallbackUrl,
        actor: {
          uid: auth.session.uid,
          usr: auth.session.usr,
          rname: auth.session.rname,
          ip: getClientIp(request),
        },
        defaultsBuilder: {
          buildDefaultConfirmationUrl,
          buildDefaultValidationUrl,
          buildDefaultStkCallbackUrl,
          defaultOrigin: DEFAULT_APP_ORIGIN,
        },
      })
      return NextResponse.json(result)
    }

    const config = body.config
    if (!config || !config.station_id) {
      return NextResponse.json(
        { success: false, message: "Missing station configuration payload" },
        { status: 400 }
      )
    }

    const db = getServerDb(activeSchema)
    if (!db) {
      return NextResponse.json(
        { success: false, message: "Supabase server configuration missing" },
        { status: 500 }
      )
    }

    const clampedSeconds = clampApkVisibilitySeconds(config.apk_visibility_seconds)
    const syncMarker = encodeApkVisibilitySyncTimestamp(clampedSeconds)

    const c2bShortcode = (config.mpesa_shortcode || "").trim() || null
    const c2bTill = (config.mpesa_till_number || "").trim() || null
    const c2bKey = (config.mpesa_consumer_key || "").trim() || null
    const c2bSecret = (config.mpesa_consumer_secret || "").trim() || null

    const stkShortcode = (config.stk_shortcode || "").trim() || c2bShortcode
    const stkPartyB = (config.stk_party_b || "").trim() || c2bTill || stkShortcode
    const stkKey = (config.stk_consumer_key || "").trim() || null
    const stkSecret = (config.stk_consumer_secret || "").trim() || null
    const stkPasskey = (config.stk_passkey || config.mpesa_passkey || "").trim() || null

    // 1. Update core `stations` columns (exist on every schema)
    const coreStationPatch = {
      mpesa_till_number: c2bTill,
      mpesa_shortcode: c2bShortcode,
      mpesa_passkey: stkPasskey,
      mpesa_consumer_key: c2bKey,
      mpesa_consumer_secret: c2bSecret,
      last_sync_at: syncMarker,
    }

    const { error: stationErr } = await db
      .from("stations")
      .update(coreStationPatch)
      .eq("station_id", config.station_id)

    if (stationErr) {
      return NextResponse.json(
        {
          success: false,
          message: `Database error updating stations row: ${stationErr.message}`,
          code: stationErr.code,
        },
        { status: 500 }
      )
    }

    // 2. Best-effort update of dedicated separated `stk_*` columns on `stations`
    let stationsStkColsSaved = false
    const { error: stkColErr } = await db
      .from("stations")
      .update({
        stk_environment: config.stk_environment || config.daraja_environment || "production",
        stk_transaction_type:
          config.stk_transaction_type ||
          (config.c2b_channel === "paybill"
            ? "CustomerPayBillOnline"
            : "CustomerBuyGoodsOnline"),
        stk_shortcode: stkShortcode,
        stk_party_b: stkPartyB,
        stk_consumer_key: stkKey,
        stk_consumer_secret: stkSecret,
        stk_passkey: stkPasskey,
      })
      .eq("station_id", config.station_id)

    if (!stkColErr) {
      stationsStkColsSaved = true
    }

    // 3. Upsert `c2b_station_settings` (try full separated C2B+STK payload, fallback gracefully to base profile payload)
    const baseProfilePayload = {
      station_id: config.station_id,
      daraja_environment: config.daraja_environment || "production",
      register_version: config.register_version || "v2",
      c2b_channel: config.c2b_channel || "buy_goods",
      transaction_type:
        config.c2b_channel === "paybill"
          ? "CustomerPayBillOnline"
          : "CustomerBuyGoodsOnline",
      response_type: config.response_type || "Completed",
      confirmation_url: (config.confirmation_url || "").trim(),
      validation_url: (config.validation_url || "").trim(),
      stk_callback_url: (config.stk_callback_url || "").trim(),
      hide_creditor_c2b: Boolean(config.hide_creditor_c2b),
      auto_link_creditor_c2b: Boolean(config.auto_link_creditor_c2b),
      auto_lock_on_shift_close: Boolean(config.auto_lock_on_shift_close),
      apk_visibility_seconds: clampedSeconds,
      last_registered_at: config.last_registered_at || null,
      last_register_status: config.last_register_status || null,
      updated_at: new Date().toISOString(),
    }

    const separatedProfilePayload = {
      ...baseProfilePayload,
      c2b_environment: config.daraja_environment || "production",
      c2b_shortcode: c2bShortcode,
      c2b_till_number: c2bTill,
      c2b_consumer_key: c2bKey,
      c2b_consumer_secret: c2bSecret,
      stk_environment: config.stk_environment || config.daraja_environment || "production",
      stk_transaction_type:
        config.stk_transaction_type ||
        (config.c2b_channel === "paybill"
          ? "CustomerPayBillOnline"
          : "CustomerBuyGoodsOnline"),
      stk_shortcode: stkShortcode,
      stk_party_b: stkPartyB,
      stk_consumer_key: stkKey,
      stk_consumer_secret: stkSecret,
      stk_passkey: stkPasskey,
    }

    let profileTableSaved = false
    let separatedColumnsSaved = false
    let profileWarning: string | undefined

    const { error: fullProfErr } = await db
      .from("c2b_station_settings")
      .upsert(separatedProfilePayload, { onConflict: "station_id" })

    if (!fullProfErr) {
      profileTableSaved = true
      separatedColumnsSaved = true
    } else if (isMissingRelationOrCol(fullProfErr)) {
      profileWarning = fullProfErr.message
      const { error: baseProfErr } = await db
        .from("c2b_station_settings")
        .upsert(baseProfilePayload, { onConflict: "station_id" })
      if (!baseProfErr) {
        profileTableSaved = true
      } else {
        profileWarning = baseProfErr.message
      }
    } else {
      profileWarning = fullProfErr.message
    }

    // 4. Mirror base M-Pesa Till/ShortCode & APK timer to pxcda ONLY when active schema is "public"
    let syncedSecondary = false
    if (activeSchema === "public") {
      try {
        const secondary = getSecondaryC2BClient()
        const { data: existingSec } = await secondary
          .from("stations")
          .select("station_id")
          .eq("station_id", config.station_id)
          .maybeSingle()

        if (existingSec) {
          const { error: secErr } = await secondary
            .from("stations")
            .update(coreStationPatch)
            .eq("station_id", config.station_id)
          if (!secErr) syncedSecondary = true
        } else {
          const { error: secInsErr } = await secondary.from("stations").insert({
            station_id: config.station_id,
            station_code: config.station_code,
            station_name: config.station_name,
            is_active: config.is_active,
            ...coreStationPatch,
          })
          if (!secInsErr) syncedSecondary = true
        }
      } catch {
        syncedSecondary = false
      }
    }

    return NextResponse.json({
      success: true,
      stationsSaved: true,
      stationsStkColsSaved,
      profileTableSaved,
      separatedColumnsSaved,
      syncedSecondary,
      needsMigrationSql: !profileTableSaved || !separatedColumnsSaved,
      schema: activeSchema,
      warning: profileWarning || null,
    })
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        message: err instanceof Error ? err.message : "Failed to save station settings",
      },
      { status: 500 }
    )
  }
}
