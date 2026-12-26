import { NextRequest, NextResponse } from "next/server"
import { sanitizeDbSchema } from "@/lib/supabase"
import { requireAuthenticatedApi } from "@/lib/server-auth"
import {
  getClientDeviceId,
  getClientIp,
  getServerSupabase,
  isMissingRelationError,
  writeServerAuditLog,
} from "@/lib/server-audit"

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuthenticatedApi(request, { requireAdmin: true })
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.message }, { status: auth.status })
    }

    const { searchParams } = new URL(request.url)
    const schema = sanitizeDbSchema(
      searchParams.get("schema") ||
        request.headers.get("x-db-schema") ||
        auth.session.schema
    )
    const limit = Math.min(200, Math.max(10, Number(searchParams.get("limit") || 50)))
    const entityType = searchParams.get("entity_type")?.trim()
    const action = searchParams.get("action")?.trim()

    const conn = getServerSupabase(schema)
    if (!conn) {
      return NextResponse.json({ success: false, error: "Database not configured" }, { status: 500 })
    }

    let query = conn.client
      .from("audit_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit)

    if (entityType) query = query.eq("entity_type", entityType)
    if (action) query = query.eq("action", action)

    const { data, error } = await query
    if (error) {
      if (isMissingRelationError(error)) {
        return NextResponse.json({ success: true, tableReady: false, logs: [] })
      }
      return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      tableReady: true,
      logs: data || [],
    })
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Failed loading audit logs" },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuthenticatedApi(request)
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.message }, { status: auth.status })
    }

    const body = (await request.json()) as {
      schema?: string
      station_id?: number | null
      action?: string
      entity_type?: string
      entity_id?: string | number | null
      summary?: string | null
      before_data?: Record<string, unknown> | null
      after_data?: Record<string, unknown> | null
    }

    if (!body.action || !body.entity_type) {
      return NextResponse.json(
        { success: false, error: "action and entity_type are required" },
        { status: 400 }
      )
    }

    const schema = sanitizeDbSchema(
      body.schema || request.headers.get("x-db-schema") || auth.session.schema
    )

    const res = await writeServerAuditLog(schema, {
      station_id: body.station_id ?? null,
      actor_user_id: auth.session.uid,
      actor_username: auth.session.usr,
      actor_role: auth.session.rname,
      action: body.action,
      entity_type: body.entity_type,
      entity_id: body.entity_id ?? null,
      summary: body.summary ?? null,
      before_data: body.before_data ?? null,
      after_data: body.after_data ?? null,
      ip_address: getClientIp(request),
      device_id: getClientDeviceId(request),
      source: "web",
    })

    return NextResponse.json({
      success: true,
      tableReady: res.tableReady,
      logged: res.ok,
    })
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Failed saving audit log" },
      { status: 500 }
    )
  }
}
