import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import bcrypt from 'bcryptjs'
import crypto from 'crypto'
import { sanitizeDbSchema } from '@/lib/supabase'
import {
  attachSessionCookie,
  checkSlidingRateLimit,
  getClientIp,
  signSessionToken,
} from '@/lib/server-auth'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

    if (!supabaseUrl || !supabaseKey) {
      console.error('Login API error: Missing Supabase URL or Key in environment variables')
      return NextResponse.json({ success: false, error: 'Server configuration error' }, { status: 500 })
    }

    const body = await req.json()
    const rawSchema = sanitizeDbSchema(
      String(body.schema || req.headers.get('x-db-schema') || process.env.NEXT_PUBLIC_SUPABASE_SCHEMA || 'public')
    )

    const username = body.username ? String(body.username).trim() : ''
    const password = body.password ? String(body.password) : ''

    if (!username || !password) {
      return NextResponse.json({ success: false, error: 'Username and password are required' }, { status: 400 })
    }
    if (username.length > 80 || password.length > 128 || username.includes('%') || username.includes('*')) {
      return NextResponse.json({ success: false, error: 'Invalid credentials format' }, { status: 400 })
    }

    // Brute-force login rate limiter (max 10 attempts per 5 mins per IP + username)
    const clientIp = getClientIp(req)
    const rate = checkSlidingRateLimit(`login:${clientIp}:${rawSchema}:${username.toLowerCase()}`, 10, 5 * 60 * 1000)
    if (!rate.allowed) {
      return NextResponse.json(
        { success: false, error: `Too many failed login attempts. Try again in ${rate.retryAfterSec}s.` },
        { status: 429 }
      )
    }

    const supabase = createClient(supabaseUrl, supabaseKey, { db: { schema: rawSchema } })

    // Query users_new table cleanly (supports underscores like admin_rivah + exact case-insensitive verification)
    const { data: users, error } = await supabase
      .from('users_new')
      .select('user_id, full_name, username, password_hash, role_id, is_active, mobile_no, role:user_roles(role_name)')
      .ilike('username', username)
      .limit(10)

    if (error) {
      console.error('Supabase query error:', error.code || error.message || 'DB_ERR')
      if (error.code === 'PGRST106' || (error.message || '').toLowerCase().includes('schema must be one of the following')) {
        return NextResponse.json(
          {
            success: false,
            error: `Schema "${rawSchema}" is not exposed in Supabase yet. Go to Supabase -> Project Settings -> Data API -> Exposed schemas, add "${rawSchema}", and Save.`,
          },
          { status: 400 }
        )
      }
      if (error.code === '3F000' || error.code === '42P01') {
        return NextResponse.json(
          {
            success: false,
            error: `Tables for schema "${rawSchema}" were not found. Run the SQL script from Settings -> New Customer DB in Supabase SQL Editor first.`,
          },
          { status: 400 }
        )
      }
      return NextResponse.json({ success: false, error: 'Database error occurred' }, { status: 500 })
    }

    const user = (users || []).find(
      (u) => String(u.username || '').trim().toLowerCase() === username.toLowerCase()
    )

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          error:
            rawSchema === 'public'
              ? 'Invalid username or password (currently on DB: "public" — click DB Switcher if this account belongs to a new customer schema)'
              : `Invalid username or password in schema "${rawSchema}"`,
        },
        { status: 401 }
      )
    }

    if (user.is_active === false) {
      return NextResponse.json({ success: false, error: 'This account has been disabled. Please contact your administrator.' }, { status: 403 })
    }

    // Verify hashed password (supports BCrypt primary and constant-time 64-hex SHA-256 fallback)
    const storedHash = String(user.password_hash || '')
    let isPasswordValid = false
    if (storedHash.startsWith('$2')) {
      isPasswordValid = await bcrypt.compare(password, storedHash)
    } else if (/^[0-9a-f]{64}$/i.test(storedHash)) {
      const sha256Hex = crypto.createHash('sha256').update(password).digest('hex').toLowerCase()
      const storedBuf = Buffer.from(storedHash.toLowerCase(), 'utf8')
      const computedBuf = Buffer.from(sha256Hex, 'utf8')
      if (storedBuf.length === computedBuf.length) {
        isPasswordValid = crypto.timingSafeEqual(storedBuf, computedBuf)
      }
    }
    if (!isPasswordValid) {
      return NextResponse.json({ success: false, error: 'Invalid username or password' }, { status: 401 })
    }

    const roleMap: Record<number, string> = {
      1: 'Admin',
      2: 'Pump Attendant',
      3: 'Manager',
      4: 'Supervisor',
      5: 'Super Admin',
      6: 'Director'
    }

    const roleRel = (user as { role?: { role_name?: string } | Array<{ role_name?: string }> }).role
    const resolvedRole = Array.isArray(roleRel) ? roleRel[0]?.role_name : roleRel?.role_name
    const roleName = resolvedRole || roleMap[user.role_id] || 'User'

    const sessionToken = await signSessionToken({
      uid: user.user_id,
      usr: user.username,
      rid: user.role_id,
      rname: roleName,
      schema: rawSchema,
    })

    const response = NextResponse.json({
      success: true,
      user: {
        id: user.user_id,
        fullName: user.full_name,
        username: user.username,
        roleId: user.role_id,
        roleName: roleName,
        mobile: user.mobile_no,
        schema: rawSchema,
      }
    })
    attachSessionCookie(response, sessionToken)
    return response
  } catch {
    return NextResponse.json({ success: false, error: 'An unexpected server error occurred' }, { status: 500 })
  }
}
