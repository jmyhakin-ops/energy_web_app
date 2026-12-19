import { NextRequest, NextResponse } from "next/server"
import { sanitizeDbSchema } from "@/lib/supabase"
import { requireAuthenticatedApi } from "@/lib/server-auth"
import { getClientIp, getServerSupabase, writeServerAuditLog } from "@/lib/server-audit"

type SupportedMutation =
  | "fuel_type_price_update"
  | "credit_limit_update"
  | "user_lock_toggle"
  | "sale_void_or_delete"

/**
 * POST /api/db/mutate — Authenticated server-side mutation gateway for high-risk entities.
 * Verifies signed `alpha_session` cookie + Admin/Super Admin role and records before -> after snapshots
 * into `audit_logs`.
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      schema?: string
      operation?: SupportedMutation
      entity_id?: number | string
      payload?: Record<string, unknown>
      reason?: string
    }

    const operation = body.operation
    if (!operation) {
      return NextResponse.json({ success: false, error: "operation is required" }, { status: 400 })
    }

    const schema = sanitizeDbSchema(
      body.schema || request.headers.get("x-db-schema") || process.env.NEXT_PUBLIC_SUPABASE_SCHEMA
    )
    const auth = await requireAuthenticatedApi(request, {
      requireAdmin: true,
      requireSuperAdmin: operation === "sale_void_or_delete",
      schemaOverride: schema,
    })
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.message }, { status: auth.status })
    }

    const conn = getServerSupabase(schema)
    if (!conn) {
      return NextResponse.json({ success: false, error: "Database not configured" }, { status: 500 })
    }
    const db = conn.client
    const ip = getClientIp(request)
    const p = body.payload || {}

    if (operation === "fuel_type_price_update") {
      const fuelTypeId = Number(body.entity_id || p.fuel_type_id)
      const nextPrice = Number(p.price_per_liter)
      if (!Number.isFinite(fuelTypeId) || !Number.isFinite(nextPrice) || nextPrice <= 0) {
        return NextResponse.json({ success: false, error: "Valid fuel_type_id and positive price_per_liter required" }, { status: 400 })
      }
      const { data: before } = await db
        .from("fuel_types")
        .select("*")
        .eq("fuel_type_id", fuelTypeId)
        .maybeSingle()

      const { data: after, error } = await db
        .from("fuel_types")
        .update({
          price_per_liter: nextPrice,
          ...(typeof p.is_active === "boolean" ? { is_active: p.is_active } : {}),
        })
        .eq("fuel_type_id", fuelTypeId)
        .select()
        .single()
      if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 })

      await writeServerAuditLog(schema, {
        actor_user_id: auth.session.uid,
        actor_username: auth.session.usr,
        actor_role: auth.session.rname,
        action: "PRICE_UPDATE",
        entity_type: "fuel_types",
        entity_id: fuelTypeId,
        summary: `Updated ${after?.fuel_name || `Fuel #${fuelTypeId}`} price to KES ${nextPrice}/L`,
        before_data: (before as Record<string, unknown>) || null,
        after_data: (after as Record<string, unknown>) || null,
        ip_address: ip,
        source: "api",
      })
      return NextResponse.json({ success: true, data: after })
    }

    if (operation === "credit_limit_update") {
      const customerId = Number(body.entity_id || p.customer_id)
      const creditLimit = Number(p.credit_limit)
      if (!Number.isFinite(customerId) || !Number.isFinite(creditLimit) || creditLimit < 0) {
        return NextResponse.json({ success: false, error: "Valid customer_id and credit_limit required" }, { status: 400 })
      }
      const { data: before } = await db
        .from("credit_customers")
        .select("*")
        .eq("customer_id", customerId)
        .maybeSingle()

      const { data: after, error } = await db
        .from("credit_customers")
        .update({
          credit_limit: creditLimit,
          ...(typeof p.is_active === "boolean" ? { is_active: p.is_active } : {}),
        })
        .eq("customer_id", customerId)
        .select()
        .single()
      if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 })

      await writeServerAuditLog(schema, {
        actor_user_id: auth.session.uid,
        actor_username: auth.session.usr,
        actor_role: auth.session.rname,
        action: "CREDIT_LIMIT_UPDATE",
        entity_type: "credit_customers",
        entity_id: customerId,
        summary: `Adjusted credit limit for ${after?.customer_name || `#${customerId}`} to KES ${creditLimit.toLocaleString()}`,
        before_data: (before as Record<string, unknown>) || null,
        after_data: (after as Record<string, unknown>) || null,
        ip_address: ip,
        source: "api",
      })
      return NextResponse.json({ success: true, data: after })
    }

    if (operation === "user_lock_toggle") {
      const userId = Number(body.entity_id || p.user_id)
      const isActive = Boolean(p.is_active)
      const { data: before } = await db
        .from("users_new")
        .select("user_id, username, full_name, role_id, is_active")
        .eq("user_id", userId)
        .maybeSingle()

      const { data: after, error } = await db
        .from("users_new")
        .update({ is_active: isActive })
        .eq("user_id", userId)
        .select("user_id, username, full_name, role_id, is_active")
        .single()
      if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 })

      await writeServerAuditLog(schema, {
        actor_user_id: auth.session.uid,
        actor_username: auth.session.usr,
        actor_role: auth.session.rname,
        action: isActive ? "USER_UNLOCK" : "USER_LOCK",
        entity_type: "users_new",
        entity_id: userId,
        summary: `${isActive ? "Unlocked" : "Locked"} user ${after?.username || `#${userId}`}`,
        before_data: (before as Record<string, unknown>) || null,
        after_data: (after as Record<string, unknown>) || null,
        ip_address: ip,
        source: "api",
      })
      return NextResponse.json({ success: true, data: after })
    }

    if (operation === "sale_void_or_delete") {
      const saleId = Number(body.entity_id || p.sale_id)
      if (!Number.isFinite(saleId) || saleId <= 0) {
        return NextResponse.json({ success: false, error: "Valid sale_id required" }, { status: 400 })
      }
      const { data: before } = await db
        .from("sales")
        .select("*")
        .eq("sale_id", saleId)
        .maybeSingle()

      if (!before) {
        return NextResponse.json({ success: false, error: "Sale not found" }, { status: 404 })
      }

      const mode = p.hard_delete === true ? "delete" : "void"
      if (mode === "delete") {
        const { error } = await db.from("sales").delete().eq("sale_id", saleId)
        if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 })
      } else {
        const { error } = await db
          .from("sales")
          .update({ transaction_status: "VOIDED" })
          .eq("sale_id", saleId)
        if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 })
      }

      await writeServerAuditLog(schema, {
        station_id: before.station_id ?? null,
        actor_user_id: auth.session.uid,
        actor_username: auth.session.usr,
        actor_role: auth.session.rname,
        action: mode === "delete" ? "SALE_DELETED" : "SALE_VOIDED",
        entity_type: "sales",
        entity_id: saleId,
        summary: `${mode === "delete" ? "Deleted" : "Voided"} sale ${before.sale_id_no || `#${saleId}`}${body.reason ? `: ${body.reason}` : ""}`,
        before_data: before as Record<string, unknown>,
        after_data: mode === "delete" ? null : { ...before, transaction_status: "VOIDED" },
        ip_address: ip,
        source: "api",
      })
      return NextResponse.json({ success: true, mode, sale_id: saleId })
    }

    return NextResponse.json({ success: false, error: "Unsupported operation" }, { status: 400 })
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Server mutation failed" },
      { status: 500 }
    )
  }
}
