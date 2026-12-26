import { NextRequest, NextResponse } from "next/server"
import { sanitizeDbSchema } from "@/lib/supabase"
import { requireAuthenticatedApi } from "@/lib/server-auth"
import { getClientDeviceId, getClientIp, getServerSupabase, isMissingRelationError, writeServerAuditLog } from "@/lib/server-audit"
import { buildTotpOtpAuthUri, generateTotpSecret, verifyTotpCode } from "@/lib/totp-mfa"

export const dynamic = "force-dynamic"

interface MfaEntry {
  enabled: boolean
  secret: string
  enrolledAt: string
  enrolledBy: string
}

async function loadMfaMap(schema: string): Promise<{
  tableReady: boolean
  map: Record<string, MfaEntry>
  prevJson: Record<string, unknown>
  rowExists: boolean
}> {
  const conn = getServerSupabase(schema)
  if (!conn) return { tableReady: false, map: {}, prevJson: {}, rowExists: false }
  try {
    const { data, error } = await conn.client
      .from("app_settings")
      .select("station_id, settings_json")
      .eq("station_id", 0)
      .maybeSingle()

    if (error) {
      return {
        tableReady: !isMissingRelationError(error),
        map: {},
        prevJson: {},
        rowExists: false,
      }
    }
    const prevJson = ((data?.settings_json || {}) as Record<string, unknown>) || {}
    const rawMap = (prevJson.mfa_enrollments_v1 || {}) as Record<string, MfaEntry>
    return {
      tableReady: true,
      map: typeof rawMap === "object" && rawMap ? rawMap : {},
      prevJson,
      rowExists: Boolean(data),
    }
  } catch {
    return { tableReady: false, map: {}, prevJson: {}, rowExists: false }
  }
}

async function saveMfaMap(
  schema: string,
  prevJson: Record<string, unknown>,
  rowExists: boolean,
  nextMap: Record<string, MfaEntry>
): Promise<boolean> {
  const conn = getServerSupabase(schema)
  if (!conn) return false
  const nextJson = { ...prevJson, mfa_enrollments_v1: nextMap }
  if (rowExists) {
    const { error } = await conn.client
      .from("app_settings")
      .update({ settings_json: nextJson, updated_at: new Date().toISOString() })
      .eq("station_id", 0)
    return !error
  }
  const { error } = await conn.client
    .from("app_settings")
    .insert([{ station_id: 0, settings_json: nextJson, updated_at: new Date().toISOString() }])
  return !error
}

export async function GET(request: NextRequest) {
  const auth = await requireAuthenticatedApi(request, { requireAdmin: true })
  if (!auth.ok) {
    return NextResponse.json({ success: false, error: auth.message }, { status: auth.status })
  }
  const { searchParams } = new URL(request.url)
  const schema = sanitizeDbSchema(
    searchParams.get("schema") || request.headers.get("x-db-schema") || auth.session.schema
  )
  const state = await loadMfaMap(schema)
  const key = auth.session.usr.toLowerCase()
  const mine = state.map[key]

  const enrolledUsers = Object.entries(state.map)
    .filter(([, v]) => v?.enabled)
    .map(([u, v]) => ({ username: u, enrolledAt: v.enrolledAt }))

  return NextResponse.json({
    success: true,
    tableReady: state.tableReady,
    enabledForCurrentUser: Boolean(mine?.enabled),
    enrolledAt: mine?.enrolledAt || null,
    enrolledUsers,
  })
}

export async function POST(request: NextRequest) {
  const auth = await requireAuthenticatedApi(request, { requireAdmin: true })
  if (!auth.ok) {
    return NextResponse.json({ success: false, error: auth.message }, { status: auth.status })
  }

  const body = (await request.json().catch(() => ({}))) as {
    action?: "begin_setup" | "verify_enable" | "disable"
    secret?: string
    code?: string
    schema?: string
  }
  const schema = sanitizeDbSchema(
    body.schema || request.headers.get("x-db-schema") || auth.session.schema
  )
  const key = auth.session.usr.toLowerCase()

  if (body.action === "begin_setup") {
    const secret = generateTotpSecret(20)
    const otpAuthUri = buildTotpOtpAuthUri({
      secret,
      username: auth.session.usr,
      schema,
    })
    return NextResponse.json({
      success: true,
      secret,
      otpAuthUri,
    })
  }

  const state = await loadMfaMap(schema)
  if (!state.tableReady) {
    return NextResponse.json(
      { success: false, error: "Run Security Fortress SQL Step 1 or ensure app_settings table exists first." },
      { status: 400 }
    )
  }

  if (body.action === "verify_enable") {
    const secret = String(body.secret || "").trim()
    const code = String(body.code || "").trim()
    if (!secret || !verifyTotpCode(secret, code)) {
      return NextResponse.json(
        { success: false, error: "Invalid 6-digit Authenticator code. Check device clock & try again." },
        { status: 400 }
      )
    }
    const nextMap: Record<string, MfaEntry> = {
      ...state.map,
      [key]: {
        enabled: true,
        secret,
        enrolledAt: new Date().toISOString(),
        enrolledBy: auth.session.usr,
      },
    }
    const ok = await saveMfaMap(schema, state.prevJson, state.rowExists, nextMap)
    if (!ok) {
      return NextResponse.json({ success: false, error: "Failed saving MFA enrollment" }, { status: 500 })
    }
    await writeServerAuditLog(schema, {
      actor_user_id: auth.session.uid,
      actor_username: auth.session.usr,
      actor_role: auth.session.rname,
      action: "TOTP_MFA_ENABLED",
      entity_type: "user_security",
      entity_id: auth.session.usr,
      summary: `Enabled RFC 6238 Authenticator App MFA for ${auth.session.usr}`,
      ip_address: getClientIp(request),
      device_id: getClientDeviceId(request),
      source: "web",
    })
    return NextResponse.json({ success: true, enabled: true })
  }

  if (body.action === "disable") {
    const existing = state.map[key]
    if (existing?.enabled && body.code) {
      if (!verifyTotpCode(existing.secret, body.code)) {
        return NextResponse.json({ success: false, error: "Current 6-digit Authenticator code is incorrect." }, { status: 400 })
      }
    }
    const nextMap = { ...state.map }
    delete nextMap[key]
    await saveMfaMap(schema, state.prevJson, state.rowExists, nextMap)
    await writeServerAuditLog(schema, {
      actor_user_id: auth.session.uid,
      actor_username: auth.session.usr,
      actor_role: auth.session.rname,
      action: "TOTP_MFA_DISABLED",
      entity_type: "user_security",
      entity_id: auth.session.usr,
      summary: `Disabled Authenticator App MFA for ${auth.session.usr}`,
      ip_address: getClientIp(request),
      device_id: getClientDeviceId(request),
      source: "web",
    })
    return NextResponse.json({ success: true, enabled: false })
  }

  return NextResponse.json({ success: false, error: "Invalid action" }, { status: 400 })
}
