import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import bcrypt from "bcryptjs"
import { sanitizeDbSchema } from "@/lib/supabase"
import {
  requireAuthenticatedApi,
} from "@/lib/server-auth"

function getServerDb(schema = "public") {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return null
  return createClient(url, key, { db: { schema } })
}

const SAFE_USER_SELECT =
  "user_id, full_name, username, mobile_no, role_id, is_active, national_id, monthly_salary, bank_name, bank_account, kra_pin, nhif_number, nssf_number, employment_date, created_at, role:user_roles(role_id, role_name)"

/**
 * POST /api/users — Secure server-side staff/admin creation & update across any branch OR isolated customer schema.
 * Never returns password_hash; enforces Admin/Manager cookie auth & BCrypt cost 12 hashing.
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      targetSchema?: string
      user_id?: number
      full_name?: string
      username?: string
      password?: string
      mobile_no?: string
      role_id?: number
      is_active?: boolean
      national_id?: string | null
      monthly_salary?: number
      bank_name?: string | null
      bank_account?: string | null
      kra_pin?: string | null
      nhif_number?: string | null
      nssf_number?: string | null
      employment_date?: string | null
      primary_station_id?: number | null
    }

    const auth = await requireAuthenticatedApi(request, { requireAdmin: true })
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.message }, { status: auth.status })
    }

    const targetSchema = sanitizeDbSchema(
      body.targetSchema || request.headers.get("x-db-schema") || auth.session.schema
    )
    const db = getServerDb(targetSchema)
    if (!db) {
      return NextResponse.json({ success: false, error: "Database not configured" }, { status: 500 })
    }

    const fullName = String(body.full_name || "").trim()
    const cleanUsername = String(body.username || "").trim().toLowerCase().replace(/\s+/g, "")
    const passwordRaw = String(body.password || "").trim()
    const mobileNo = String(body.mobile_no || "").trim()
    const roleId = Number(body.role_id || 2)
    const isEditing = Boolean(body.user_id && body.user_id > 0)

    if (!fullName || cleanUsername.length < 2 || cleanUsername.includes("%") || cleanUsername.includes("*")) {
      return NextResponse.json(
        { success: false, error: "Full name and valid username (min 2 chars, no % or *) are required" },
        { status: 400 }
      )
    }

    if (!isEditing && passwordRaw.length < 4) {
      return NextResponse.json(
        { success: false, error: "Password must be at least 4 characters" },
        { status: 400 }
      )
    }
    if (isEditing && passwordRaw.length > 0 && passwordRaw.length < 4) {
      return NextResponse.json(
        { success: false, error: "New password must be at least 4 characters" },
        { status: 400 }
      )
    }

    let dupQ = db
      .from("users_new")
      .select("user_id, username")
      .ilike("username", cleanUsername)
    if (isEditing && body.user_id) {
      dupQ = dupQ.neq("user_id", body.user_id)
    }
    const { data: dupRows, error: dupErr } = await dupQ.limit(10)
    if (dupErr) {
      return NextResponse.json({ success: false, error: dupErr.message }, { status: 500 })
    }
    if ((dupRows || []).some((r) => String(r.username || "").trim().toLowerCase() === cleanUsername)) {
      return NextResponse.json(
        { success: false, error: `Username "@${cleanUsername}" already exists in schema "${targetSchema}"` },
        { status: 409 }
      )
    }

    const profileFields: Record<string, unknown> = {
      full_name: fullName,
      username: cleanUsername,
      mobile_no: mobileNo,
      role_id: roleId,
      is_active: body.is_active ?? true,
      national_id: body.national_id || null,
      monthly_salary: Number(body.monthly_salary) || 0,
      bank_name: body.bank_name || null,
      bank_account: body.bank_account || null,
      kra_pin: body.kra_pin || null,
      nhif_number: body.nhif_number || null,
      nssf_number: body.nssf_number || null,
      employment_date: body.employment_date || null,
    }

    if (passwordRaw) {
      profileFields.password_hash = await bcrypt.hash(passwordRaw, 12)
    }

    let savedUser: Record<string, unknown> | null = null
    if (isEditing && body.user_id) {
      const { data: updated, error: updErr } = await db
        .from("users_new")
        .update(profileFields)
        .eq("user_id", body.user_id)
        .select(SAFE_USER_SELECT)
        .single()
      if (updErr) {
        return NextResponse.json({ success: false, error: updErr.message }, { status: 500 })
      }
      savedUser = updated as unknown as Record<string, unknown>
    } else {
      const { data: inserted, error: insErr } = await db
        .from("users_new")
        .insert(profileFields)
        .select(SAFE_USER_SELECT)
        .single()
      if (insErr) {
        return NextResponse.json({ success: false, error: insErr.message }, { status: 500 })
      }
      savedUser = inserted as unknown as Record<string, unknown>
    }

    // Bind station assignment in target schema cleanly
    const savedUserId = Number(savedUser?.user_id || body.user_id || 0)
    const stationId = body.primary_station_id ? Number(body.primary_station_id) : null
    if (savedUserId > 0 && stationId && stationId > 0) {
      const { data: existingAssign } = await db
        .from("attendant_stations")
        .select("id, is_primary_station")
        .eq("attendant_id", savedUserId)
        .eq("station_id", stationId)
        .maybeSingle()

      const isAdminLike = roleId === 1 || roleId === 3 || roleId === 4 || roleId === 5 || roleId === 6
      if (!existingAssign) {
        await db.from("attendant_stations").insert({
          attendant_id: savedUserId,
          station_id: stationId,
          station_role: isAdminLike ? "station_admin" : "attendant",
          is_primary_station: true,
          is_active: true,
          can_view_own_sales: true,
          can_process_sales: true,
          can_manage_shift: isAdminLike,
        })
      } else if (!existingAssign.is_primary_station) {
        await db
          .from("attendant_stations")
          .update({ is_primary_station: true, is_active: true })
          .eq("id", existingAssign.id)
      }
    }

    // Auto-register user in public.tenant_directory for zero-click login routing
    try {
      const dirDb = getServerDb("public")
      if (dirDb && targetSchema !== "public") {
        await dirDb.from("tenant_directory").upsert(
          {
            username: cleanUsername,
            schema_name: targetSchema,
            is_active: body.is_active ?? true,
          },
          { onConflict: "username,schema_name" }
        )
      }
    } catch {
      // Optional directory table not yet migrated
    }

    return NextResponse.json({
      success: true,
      user: savedUser,
      schema: targetSchema,
    })
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Failed to save user account",
      },
      { status: 500 }
    )
  }
}
