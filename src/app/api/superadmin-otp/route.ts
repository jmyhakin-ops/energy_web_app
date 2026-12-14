import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import bcrypt from "bcryptjs"
import crypto from "crypto"
import { sanitizeDbSchema } from "@/lib/supabase"
import {
  checkSlidingRateLimit,
  getClientIp,
} from "@/lib/server-auth"

export async function POST(request: NextRequest) {
  const ip = getClientIp(request)
  const limit = checkSlidingRateLimit(`superadmin-otp:${ip}`, 5, 10 * 60 * 1000)
  if (!limit.allowed) {
    return NextResponse.json(
      {
        success: false,
        error: `Too many override attempts. Try again in ${limit.retryAfterSec}s.`,
      },
      { status: 429 }
    )
  }

  try {
    const body = (await request.json()) as {
      username?: string
      password?: string
      schema?: string
    }
    const username = String(body.username || "").trim()
    const password = String(body.password || "")
    const schema = sanitizeDbSchema(body.schema || request.headers.get("x-db-schema"))

    if (!username || !password) {
      return NextResponse.json(
        { success: false, error: "Username and password required" },
        { status: 400 }
      )
    }

    // 1. Check optional explicit server-side override password env var first (timing-safe)
    const envOverrideSecret = process.env.SUPERADMIN_OVERRIDE_PASSWORD
    if (
      envOverrideSecret &&
      username.toLowerCase() === "superadmin" &&
      password.length === envOverrideSecret.length &&
      crypto.timingSafeEqual(Buffer.from(password), Buffer.from(envOverrideSecret))
    ) {
      return NextResponse.json({ success: true })
    }

    // 2. Otherwise verify against live active Super Admin / Admin account in database
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const supabaseKey =
      process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    if (!supabaseUrl || !supabaseKey) {
      return NextResponse.json(
        { success: false, error: "Server configuration missing" },
        { status: 500 }
      )
    }

    const db = createClient(supabaseUrl, supabaseKey, { db: { schema } })
    const { data: users } = await db
      .from("users_new")
      .select("user_id, username, password_hash, role_id, is_active")
      .ilike("username", username)
      .limit(10)

    const user = (users || []).find(
      (u) => String(u.username || "").trim().toLowerCase() === username.toLowerCase()
    )
    if (!user || user.is_active === false || (user.role_id !== 1 && user.role_id !== 5)) {
      return NextResponse.json(
        { success: false, error: "Invalid Super Admin credentials" },
        { status: 401 }
      )
    }

    const hash = String(user.password_hash || "")
    let ok = false
    if (hash.startsWith("$2")) {
      ok = await bcrypt.compare(password, hash)
    }
    if (!ok) {
      return NextResponse.json(
        { success: false, error: "Invalid Super Admin credentials" },
        { status: 401 }
      )
    }

    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json(
      { success: false, error: "Override verification error" },
      { status: 500 }
    )
  }
}
