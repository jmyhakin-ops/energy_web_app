import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import bcrypt from 'bcryptjs'
import crypto from 'crypto'
import { sanitizeDbSchema } from '@/lib/supabase'
import {
  attachSessionCookie,
  checkSlidingRateLimit,
  getClientIp,
  mintSupabaseJwt,
  signSessionToken,
  verifyTurnstileToken,
} from '@/lib/server-auth'
import { getClientDeviceId, writeServerAuditLog } from '@/lib/server-audit'
import { verifyTotpCode } from '@/lib/totp-mfa'

export const dynamic = 'force-dynamic'

const ROLE_MAP: Record<number, string> = {
  1: 'Admin',
  2: 'Pump Attendant',
  3: 'Manager',
  4: 'Supervisor',
  5: 'Super Admin',
  6: 'Director',
}

async function verifyPasswordHash(plainPassword: string, storedHash: string): Promise<boolean> {
  if (!storedHash) return false
  if (storedHash.startsWith('$2')) {
    return bcrypt.compare(plainPassword, storedHash)
  }
  if (/^[0-9a-f]{64}$/i.test(storedHash)) {
    const sha256Hex = crypto.createHash('sha256').update(plainPassword).digest('hex').toLowerCase()
    const storedBuf = Buffer.from(storedHash.toLowerCase(), 'utf8')
    const computedBuf = Buffer.from(sha256Hex, 'utf8')
    if (storedBuf.length === computedBuf.length) {
      return crypto.timingSafeEqual(storedBuf, computedBuf)
    }
  }
  return false
}

async function tryAuthenticateInSchema(
  supabaseUrl: string,
  supabaseKey: string,
  schema: string,
  username: string,
  password: string
): Promise<{
  status: 'ok' | 'not_found' | 'bad_password' | 'disabled' | 'schema_error'
  user?: {
    user_id: number
    full_name: string
    username: string
    role_id: number
    roleName: string
    mobile_no: string | null
    schema: string
  }
  errorCode?: string
  errorMsg?: string
}> {
  const db = createClient(supabaseUrl, supabaseKey, { db: { schema } })
  const { data: users, error } = await db
    .from('users_new')
    .select('user_id, full_name, username, password_hash, role_id, is_active, mobile_no, role:user_roles(role_name)')
    .ilike('username', username)
    .limit(10)

  if (error) {
    return {
      status: 'schema_error',
      errorCode: error.code,
      errorMsg: error.message,
    }
  }

  const user = (users || []).find(
    (u) => String(u.username || '').trim().toLowerCase() === username.toLowerCase()
  )
  if (!user) return { status: 'not_found' }

  const validPw = await verifyPasswordHash(password, String(user.password_hash || ''))
  if (!validPw) return { status: 'bad_password' }

  if (user.is_active === false) return { status: 'disabled' }

  const roleRel = (user as { role?: { role_name?: string } | Array<{ role_name?: string }> }).role
  const resolvedRole = Array.isArray(roleRel) ? roleRel[0]?.role_name : roleRel?.role_name
  const roleName = resolvedRole || ROLE_MAP[user.role_id] || 'User'

  return {
    status: 'ok',
    user: {
      user_id: user.user_id,
      full_name: user.full_name,
      username: user.username,
      role_id: user.role_id,
      roleName,
      mobile_no: user.mobile_no || null,
      schema,
    },
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

    if (!supabaseUrl || !supabaseKey) {
      return NextResponse.json({ success: false, error: 'Server configuration error' }, { status: 500 })
    }

    const body = await req.json()
    const requestedSchema = sanitizeDbSchema(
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

    // Brute-force login rate limiter (max 12 attempts per 5 mins per IP + username)
    const clientIp = getClientIp(req)
    const deviceId = getClientDeviceId(req)
    const rate = checkSlidingRateLimit(`login:${clientIp}:${username.toLowerCase()}`, 12, 5 * 60 * 1000)
    if (!rate.allowed) {
      return NextResponse.json(
        { success: false, error: `Too many failed login attempts. Try again in ${rate.retryAfterSec}s.` },
        { status: 429 }
      )
    }

    // Optional Cloudflare Turnstile verification (active automatically when TURNSTILE_SECRET_KEY is set)
    const turnstileCheck = await verifyTurnstileToken(body.turnstileToken, clientIp)
    if (!turnstileCheck.ok) {
      return NextResponse.json(
        { success: false, error: turnstileCheck.error || 'Bot check failed' },
        { status: 403 }
      )
    }

    // 1. Try the requested schema first (`public` by default, or specific tenant if pinned via ?db= / Switch)
    const primaryAttempt = await tryAuthenticateInSchema(
      supabaseUrl,
      supabaseKey,
      requestedSchema,
      username,
      password
    )

    let matched = primaryAttempt.status === 'ok' ? primaryAttempt.user : undefined
    let disabledHit = primaryAttempt.status === 'disabled'

    // 2. Zero-click auto-routing: if not authenticated in requestedSchema, look up public.tenant_directory
    //    so customers NEVER need to click "Switch DB" or type schema names manually!
    if (!matched && !disabledHit) {
      try {
        const dirDb = createClient(supabaseUrl, supabaseKey, { db: { schema: 'public' } })
        const { data: dirEntries } = await dirDb
          .from('tenant_directory')
          .select('schema_name')
          .ilike('username', username)
          .eq('is_active', true)
          .limit(20)

        const candidateSchemas = Array.from(
          new Set(
            (dirEntries || [])
              .map((d) => sanitizeDbSchema(String(d.schema_name || '')))
              .filter((s) => s && s !== requestedSchema)
          )
        )

        // Also allow fallback check into "public" if browser happened to stay on another schema
        if (requestedSchema !== 'public' && !candidateSchemas.includes('public')) {
          candidateSchemas.push('public')
        }

        for (const candidate of candidateSchemas) {
          const attempt = await tryAuthenticateInSchema(
            supabaseUrl,
            supabaseKey,
            candidate,
            username,
            password
          )
          if (attempt.status === 'ok' && attempt.user) {
            matched = attempt.user
            break
          }
          if (attempt.status === 'disabled') {
            disabledHit = true
          }
          if (
            attempt.status === 'schema_error' &&
            (attempt.errorCode === 'PGRST106' ||
              (attempt.errorMsg || '').toLowerCase().includes('schema must be one of the following'))
          ) {
            return NextResponse.json(
              {
                success: false,
                error: `Customer schema "${candidate}" is not exposed in Supabase yet. Add "${candidate}" under Project Settings -> Data API -> Exposed schemas and Save.`,
              },
              { status: 400 }
            )
          }
        }
      } catch {
        // tenant_directory table optional — fall through cleanly
      }
    }

    if (matched) {
      // Enforce Authenticator App (TOTP) MFA if user is enrolled in app_settings.mfa_enrollments_v1
      try {
        const mfaDb = createClient(supabaseUrl, supabaseKey, { db: { schema: matched.schema } })
        const { data: cfg } = await mfaDb
          .from('app_settings')
          .select('settings_json')
          .eq('station_id', 0)
          .maybeSingle()
        const sj = (cfg?.settings_json || {}) as Record<string, unknown>
        const mfaMap = (sj.mfa_enrollments_v1 || {}) as Record<
          string,
          { enabled?: boolean; secret?: string }
        >
        const mfaEntry = mfaMap[matched.username.toLowerCase()]
        if (mfaEntry?.enabled && mfaEntry.secret) {
          const totpCode = String(body.totpCode || '').trim()
          if (!totpCode) {
            return NextResponse.json({
              success: false,
              mfaRequired: true,
              username: matched.username,
              schema: matched.schema,
              message: 'Enter your 6-digit Authenticator App code to complete sign-in.',
            })
          }
          if (!verifyTotpCode(mfaEntry.secret, totpCode)) {
            await writeServerAuditLog(matched.schema, {
              actor_user_id: matched.user_id,
              actor_username: matched.username,
              actor_role: matched.roleName,
              action: 'LOGIN_MFA_FAILED',
              entity_type: 'auth',
              entity_id: matched.username,
              summary: `Invalid TOTP MFA code for ${matched.username}`,
              ip_address: clientIp,
              device_id: deviceId,
              source: 'web',
            })
            return NextResponse.json(
              { success: false, mfaRequired: true, error: 'Invalid 6-digit Authenticator code.' },
              { status: 401 }
            )
          }
        }
      } catch {
        // Ignore if app_settings doesn't exist yet
      }

      const [sessionToken, supabaseJwt] = await Promise.all([
        signSessionToken({
          uid: matched.user_id,
          usr: matched.username,
          rid: matched.role_id,
          rname: matched.roleName,
          schema: matched.schema,
        }),
        mintSupabaseJwt({
          uid: matched.user_id,
          usr: matched.username,
          rid: matched.role_id,
          rname: matched.roleName,
          schema: matched.schema,
        }),
      ])

      await writeServerAuditLog(matched.schema, {
        actor_user_id: matched.user_id,
        actor_username: matched.username,
        actor_role: matched.roleName,
        action: 'LOGIN_SUCCESS',
        entity_type: 'auth',
        entity_id: matched.username,
        summary: `Authenticated ${matched.username} (${matched.roleName}) in schema ${matched.schema}`,
        ip_address: clientIp,
        device_id: deviceId,
        source: 'web',
      })

      const response = NextResponse.json({
        success: true,
        supabaseJwt,
        user: {
          id: matched.user_id,
          fullName: matched.full_name,
          username: matched.username,
          roleId: matched.role_id,
          roleName: matched.roleName,
          mobile: matched.mobile_no,
          schema: matched.schema,
        },
      })
      attachSessionCookie(response, sessionToken)
      return response
    }

    if (disabledHit) {
      return NextResponse.json(
        { success: false, error: 'This account has been disabled. Please contact your administrator.' },
        { status: 403 }
      )
    }

    if (
      primaryAttempt.status === 'schema_error' &&
      (primaryAttempt.errorCode === 'PGRST106' ||
        (primaryAttempt.errorMsg || '').toLowerCase().includes('schema must be one of the following'))
    ) {
      return NextResponse.json(
        {
          success: false,
          error: `Schema "${requestedSchema}" is not exposed in Supabase yet. Go to Supabase -> Project Settings -> Data API -> Exposed schemas, add "${requestedSchema}", and Save.`,
        },
        { status: 400 }
      )
    }

    return NextResponse.json(
      { success: false, error: 'Invalid username or password' },
      { status: 401 }
    )
  } catch {
    return NextResponse.json({ success: false, error: 'An unexpected server error occurred' }, { status: 500 })
  }
}
