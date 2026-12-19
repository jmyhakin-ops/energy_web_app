import { getActiveDbSchema } from "@/lib/supabase"

export interface ClientAuditEventInput {
  station_id?: number | null
  action: string
  entity_type: string
  entity_id?: string | number | null
  summary?: string | null
  before_data?: Record<string, unknown> | null
  after_data?: Record<string, unknown> | null
  schema?: string
}

/**
 * Sends a fire-and-forget audit event to `/api/audit-logs`.
 * The server route extracts and verifies the actor from the signed session cookie.
 */
export async function logAuditEvent(input: ClientAuditEventInput): Promise<void> {
  if (typeof window === "undefined") return
  try {
    const schema = input.schema || getActiveDbSchema() || "public"
    await fetch("/api/audit-logs", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-db-schema": schema,
      },
      body: JSON.stringify({
        schema,
        station_id: input.station_id ?? null,
        action: input.action,
        entity_type: input.entity_type,
        entity_id: input.entity_id ?? null,
        summary: input.summary ?? null,
        before_data: input.before_data ?? null,
        after_data: input.after_data ?? null,
      }),
    })
  } catch {
    // Non-blocking audit logging should never interrupt operational workflows
  }
}
