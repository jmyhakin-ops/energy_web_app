import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { sanitizeDbSchema } from "@/lib/supabase"
import { requireAuthenticatedApi } from "@/lib/server-auth"

function getServerDb(schema = "public") {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return null
  return createClient(url, key, { db: { schema } })
}

function isMissingRelation(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false
  const msg = (err.message || "").toLowerCase()
  return (
    err.code === "PGRST205" ||
    err.code === "42P01" ||
    msg.includes("does not exist") ||
    msg.includes("schema cache")
  )
}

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

    const db = getServerDb(schema)
    if (!db) {
      return NextResponse.json({ success: false, error: "Database not configured" }, { status: 500 })
    }

    const { data, error } = await db
      .from("tax_settings")
      .select("*")
      .in("station_id", stationId > 0 ? [stationId, 0] : [0])
      .order("station_id", { ascending: false })
      .limit(1)

    if (error) {
      if (isMissingRelation(error)) {
        return NextResponse.json({ success: true, tableReady: false, config: null })
      }
      return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      tableReady: true,
      config: data?.[0] || null,
    })
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Failed to load tax settings" },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      schema?: string
      station_id?: number
      vat_rate_pct?: number
      fuel_vat_rate_pct?: number | null
      lubes_vat_rate_pct?: number | null
      gases_vat_rate_pct?: number | null
      vat_enabled_fuel?: boolean
      vat_enabled_lubes?: boolean
      vat_enabled_gases?: boolean
      kra_pin?: string
      company_display_name?: string
      show_vat_breakdown_on_receipts?: boolean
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

    const db = getServerDb(schema)
    if (!db) {
      return NextResponse.json({ success: false, error: "Database not configured" }, { status: 500 })
    }

    const clampRate = (v: unknown, fallback: number) => {
      const n = Number(v)
      return Number.isFinite(n) && n >= 0 && n <= 50 ? n : fallback
    }
    const baseRate = clampRate(body.vat_rate_pct, 8)
    const nullableRate = (v: unknown) => {
      if (v === null || v === undefined || v === "") return null
      const n = Number(v)
      return Number.isFinite(n) && n >= 0 && n <= 50 ? n : null
    }

    const payload = {
      station_id: Number(body.station_id || 0),
      vat_rate_pct: baseRate,
      fuel_vat_rate_pct: nullableRate(body.fuel_vat_rate_pct),
      lubes_vat_rate_pct: nullableRate(body.lubes_vat_rate_pct),
      gases_vat_rate_pct: nullableRate(body.gases_vat_rate_pct),
      vat_enabled_fuel: body.vat_enabled_fuel ?? true,
      vat_enabled_lubes: body.vat_enabled_lubes ?? true,
      vat_enabled_gases: body.vat_enabled_gases ?? true,
      kra_pin: String(body.kra_pin || "").trim().toUpperCase(),
      company_display_name:
        String(body.company_display_name || "").trim() || "ALPHA ENERGY PETROLEUM GROUP",
      show_vat_breakdown_on_receipts: body.show_vat_breakdown_on_receipts ?? true,
      updated_at: new Date().toISOString(),
    }

    const { data, error } = await db
      .from("tax_settings")
      .upsert(payload, { onConflict: "station_id" })
      .select()
      .single()

    if (error) {
      if (isMissingRelation(error)) {
        return NextResponse.json({
          success: true,
          syncedToDb: false,
          tableReady: false,
          message: "Saved locally; run enterprise_ultra_sync_and_security.sql to sync to Mobile APKs",
        })
      }
      return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }

    const { writeServerAuditLog, getClientIp } = await import("@/lib/server-audit")
    await writeServerAuditLog(schema, {
      station_id: payload.station_id,
      actor_user_id: auth.session.uid,
      actor_username: auth.session.usr,
      actor_role: auth.session.rname,
      action: "TAX_SETTINGS_UPDATE",
      entity_type: "tax_settings",
      entity_id: payload.station_id,
      summary: `Synced VAT ${payload.vat_rate_pct}% & KRA PIN (${payload.kra_pin || "unset"}) to DB`,
      after_data: (data as Record<string, unknown>) || payload,
      ip_address: getClientIp(request),
      source: "web",
    })

    return NextResponse.json({
      success: true,
      syncedToDb: true,
      tableReady: true,
      config: data,
    })
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Failed to save tax settings" },
      { status: 500 }
    )
  }
}
