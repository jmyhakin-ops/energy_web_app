import { NextRequest, NextResponse } from "next/server"
import { sanitizeDbSchema } from "@/lib/supabase"
import { isUsingExplicitAuthSecret, requireAuthenticatedApi } from "@/lib/server-auth"
import {
  getClientIp,
  getServerSupabase,
  isMissingRelationError,
  writeServerAuditLog,
} from "@/lib/server-audit"

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuthenticatedApi(request)
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.message }, { status: auth.status })
    }

    const { searchParams } = new URL(request.url)
    const stationId = Number(searchParams.get("station_id") || 0)
    const schema = sanitizeDbSchema(
      searchParams.get("schema") ||
        request.headers.get("x-db-schema") ||
        auth.session.schema
    )

    const conn = getServerSupabase(schema)
    if (!conn) {
      return NextResponse.json({ success: false, error: "Database not configured" }, { status: 500 })
    }

    const { data, error } = await conn.client
      .from("app_settings")
      .select("*")
      .in("station_id", stationId > 0 ? [stationId, 0] : [0])
      .order("station_id", { ascending: false })
      .limit(1)

    if (error) {
      if (isMissingRelationError(error)) {
        return NextResponse.json({
          success: true,
          tableReady: false,
          settings: null,
          securityStatus: {
            explicitAuthSecretConfigured: isUsingExplicitAuthSecret(),
            usingServiceRoleKey: conn.usingServiceRole,
            webhookSecretConfigured: Boolean(process.env.DARAJA_WEBHOOK_SECRET?.trim()),
          },
        })
      }
      return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      tableReady: true,
      settings: data?.[0] || null,
      securityStatus: {
        explicitAuthSecretConfigured: isUsingExplicitAuthSecret(),
        usingServiceRoleKey: conn.usingServiceRole,
        webhookSecretConfigured: Boolean(process.env.DARAJA_WEBHOOK_SECRET?.trim()),
      },
    })
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Failed loading app settings" },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      schema?: string
      station_id?: number
      company_name?: string
      enable_fuel_pos?: boolean
      enable_lubes_pos?: boolean
      enable_gases_pos?: boolean
      enable_credit_sales?: boolean
      enable_cash_drops?: boolean
      enable_rtt?: boolean
      require_mpesa_link_for_mobile_sale?: boolean
      epra_pms_loss_threshold_pct?: number
      epra_ago_loss_threshold_pct?: number
      water_ingress_alert_mm?: number
      receipt_footer?: string
      settings_json?: Record<string, unknown>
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

    const conn = getServerSupabase(schema)
    if (!conn) {
      return NextResponse.json({ success: false, error: "Database not configured" }, { status: 500 })
    }

    const stationId = Number(body.station_id || 0)
    const { data: beforeRow } = await conn.client
      .from("app_settings")
      .select("*")
      .eq("station_id", stationId)
      .maybeSingle()

    const payload = {
      station_id: stationId,
      company_name:
        String(body.company_name || beforeRow?.company_name || "ALPHA ENERGY PETROLEUM GROUP").trim(),
      enable_fuel_pos: body.enable_fuel_pos ?? beforeRow?.enable_fuel_pos ?? true,
      enable_lubes_pos: body.enable_lubes_pos ?? beforeRow?.enable_lubes_pos ?? true,
      enable_gases_pos: body.enable_gases_pos ?? beforeRow?.enable_gases_pos ?? true,
      enable_credit_sales: body.enable_credit_sales ?? beforeRow?.enable_credit_sales ?? true,
      enable_cash_drops: body.enable_cash_drops ?? beforeRow?.enable_cash_drops ?? true,
      enable_rtt: body.enable_rtt ?? beforeRow?.enable_rtt ?? true,
      require_mpesa_link_for_mobile_sale:
        body.require_mpesa_link_for_mobile_sale ??
        beforeRow?.require_mpesa_link_for_mobile_sale ??
        true,
      epra_pms_loss_threshold_pct: Number(
        body.epra_pms_loss_threshold_pct ?? beforeRow?.epra_pms_loss_threshold_pct ?? 0.5
      ),
      epra_ago_loss_threshold_pct: Number(
        body.epra_ago_loss_threshold_pct ?? beforeRow?.epra_ago_loss_threshold_pct ?? 0.3
      ),
      water_ingress_alert_mm: Number(
        body.water_ingress_alert_mm ?? beforeRow?.water_ingress_alert_mm ?? 20
      ),
      receipt_footer:
        body.receipt_footer ??
        beforeRow?.receipt_footer ??
        "Thank you for fueling with Alpha Energy",
      settings_json: body.settings_json ?? beforeRow?.settings_json ?? {},
      updated_at: new Date().toISOString(),
    }

    const { data, error } = await conn.client
      .from("app_settings")
      .upsert(payload, { onConflict: "station_id" })
      .select()
      .single()

    if (error) {
      if (isMissingRelationError(error)) {
        return NextResponse.json({
          success: true,
          tableReady: false,
          syncedToDb: false,
          message: "Run migrations/enterprise_ultra_sync_and_security.sql to enable DB-synced app settings.",
        })
      }
      return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }

    await writeServerAuditLog(schema, {
      station_id: stationId,
      actor_user_id: auth.session.uid,
      actor_username: auth.session.usr,
      actor_role: auth.session.rname,
      action: "APP_SETTINGS_UPDATE",
      entity_type: "app_settings",
      entity_id: stationId,
      summary: `Updated centralized app & EPRA settings for station ${stationId}`,
      before_data: (beforeRow as Record<string, unknown>) || null,
      after_data: (data as Record<string, unknown>) || payload,
      ip_address: getClientIp(request),
      source: "web",
    })

    return NextResponse.json({
      success: true,
      tableReady: true,
      syncedToDb: true,
      settings: data,
    })
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Failed saving app settings" },
      { status: 500 }
    )
  }
}
