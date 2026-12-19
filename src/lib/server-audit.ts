import { NextRequest } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { sanitizeDbSchema } from "@/lib/supabase"

export interface AuditLogInput {
  station_id?: number | null
  actor_user_id?: number | null
  actor_username?: string | null
  actor_role?: string | null
  action: string
  entity_type: string
  entity_id?: string | number | null
  summary?: string | null
  before_data?: Record<string, unknown> | null
  after_data?: Record<string, unknown> | null
  ip_address?: string | null
  source?: "web" | "android" | "api" | "webhook"
}

export function getServerSupabase(schema = "public") {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
  const key = serviceKey || anonKey
  if (!url || !key) return null
  return {
    client: createClient(url, key, {
      db: { schema: sanitizeDbSchema(schema) },
      auth: { persistSession: false, autoRefreshToken: false },
    }),
    usingServiceRole: Boolean(serviceKey),
  }
}

export function isMissingRelationError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false
  const msg = (err.message || "").toLowerCase()
  return (
    err.code === "PGRST205" ||
    err.code === "42P01" ||
    msg.includes("does not exist") ||
    msg.includes("schema cache")
  )
}

export function getClientIp(request?: NextRequest | Request | null): string | null {
  if (!request) return null
  const xff = request.headers.get("x-forwarded-for")
  if (xff) {
    const first = xff.split(",")[0]?.trim()
    if (first) return first.slice(0, 80)
  }
  const realIp = request.headers.get("x-real-ip")?.trim()
  return realIp ? realIp.slice(0, 80) : null
}

/**
 * Persists an immutable audit trail entry into `audit_logs`.
 * Gracefully returns `{ ok: false, tableReady: false }` if the migration hasn't run yet.
 */
export async function writeServerAuditLog(
  schema: string,
  entry: AuditLogInput
): Promise<{ ok: boolean; tableReady: boolean; error?: string }> {
  try {
    const conn = getServerSupabase(schema)
    if (!conn) return { ok: false, tableReady: false, error: "Supabase not configured" }

    const { error } = await conn.client.from("audit_logs").insert([
      {
        station_id: entry.station_id ?? null,
        actor_user_id: entry.actor_user_id ?? null,
        actor_username: entry.actor_username ? String(entry.actor_username).slice(0, 120) : null,
        actor_role: entry.actor_role ? String(entry.actor_role).slice(0, 80) : null,
        action: String(entry.action || "EVENT").slice(0, 80),
        entity_type: String(entry.entity_type || "system").slice(0, 80),
        entity_id:
          entry.entity_id !== undefined && entry.entity_id !== null
            ? String(entry.entity_id).slice(0, 120)
            : null,
        summary: entry.summary ? String(entry.summary).slice(0, 500) : null,
        before_data: entry.before_data ?? null,
        after_data: entry.after_data ?? null,
        ip_address: entry.ip_address ? String(entry.ip_address).slice(0, 80) : null,
        source: entry.source || "web",
      },
    ])

    if (error) {
      if (isMissingRelationError(error)) {
        return { ok: false, tableReady: false }
      }
      return { ok: false, tableReady: true, error: error.message }
    }
    return { ok: true, tableReady: true }
  } catch (err) {
    return {
      ok: false,
      tableReady: false,
      error: err instanceof Error ? err.message : "Failed writing audit log",
    }
  }
}
