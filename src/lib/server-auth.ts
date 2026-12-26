import type { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { sanitizeDbSchema } from "@/lib/supabase"

export const SESSION_COOKIE_NAME = "alpha_session"
export const SESSION_MAX_AGE_SEC = 60 * 60 * 12 // 12 hours

export interface SessionPayload {
  uid: number
  usr: string
  rid: number
  rname: string
  schema: string
  iat: number
  exp: number
}

let warnedFallbackSecret = false

export function isUsingExplicitAuthSecret(): boolean {
  const candidates = [
    process.env.AUTH_SESSION_SECRET,
    process.env.SESSION_SECRET,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    process.env.SUPABASE_JWT_SECRET,
    process.env.DARAJA_WEBHOOK_SECRET,
    process.env.MPESA_CONSUMER_SECRET,
    process.env.AFRICASTALKING_API_KEY,
    process.env.TWILIO_AUTH_TOKEN,
    process.env.VERCEL_OIDC_TOKEN,
  ]
  return candidates.some((v) => typeof v === "string" && v.trim().length >= 16)
}

export function isSupabaseJwtSecretConfigured(): boolean {
  const s = (process.env.SUPABASE_JWT_SECRET || "").trim()
  return s.length >= 24
}

export function isTurnstileConfigured(): boolean {
  return Boolean(
    (process.env.TURNSTILE_SECRET_KEY || "").trim() &&
      (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "").trim()
  )
}

export async function verifyTurnstileToken(
  token: string | null | undefined,
  remoteIp?: string
): Promise<{ ok: boolean; error?: string }> {
  const secret = (process.env.TURNSTILE_SECRET_KEY || "").trim()
  if (!secret) return { ok: true }
  const clean = (token || "").trim()
  if (!clean) {
    return { ok: false, error: "Bot protection check required. Please complete Turnstile verification." }
  }
  try {
    const form = new URLSearchParams()
    form.set("secret", secret)
    form.set("response", clean)
    if (remoteIp && remoteIp !== "unknown") form.set("remoteip", remoteIp)

    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
      cache: "no-store",
    })
    const json = (await res.json().catch(() => null)) as { success?: boolean; "error-codes"?: string[] } | null
    if (!json?.success) {
      return {
        ok: false,
        error: `Cloudflare Turnstile verification failed (${(json?.["error-codes"] || []).join(",") || "invalid"})`,
      }
    }
    return { ok: true }
  } catch {
    return { ok: false, error: "Unable to verify Cloudflare Turnstile challenge" }
  }
}

/**
 * Mints a custom signed Supabase PostgreSQL JWT (HS256) when SUPABASE_JWT_SECRET is set.
 * Carries `role: "authenticated"` and `station_schema` claims so PostgreSQL RLS and
 * `db_pre_request()` strictly isolate tenant schemas (`public`, `stn_*`).
 */
export async function mintSupabaseJwt(
  input: { uid: number; usr: string; rid: number; rname: string; schema: string },
  maxAgeSec = SESSION_MAX_AGE_SEC
): Promise<string | null> {
  const jwtSecret = (process.env.SUPABASE_JWT_SECRET || "").trim()
  if (!jwtSecret || jwtSecret.length < 24) return null

  const nowSec = Math.floor(Date.now() / 1000)
  const cleanSchema = sanitizeDbSchema(input.schema)
  const headerB64 = toBase64Url(
    new TextEncoder().encode(JSON.stringify({ alg: "HS256", typ: "JWT" }))
  )
  const payloadB64 = toBase64Url(
    new TextEncoder().encode(
      JSON.stringify({
        aud: "authenticated",
        role: "authenticated",
        sub: String(input.uid),
        uid: input.uid,
        usr: input.usr,
        rid: input.rid,
        rname: input.rname,
        station_schema: cleanSchema,
        iat: nowSec,
        exp: nowSec + maxAgeSec,
      })
    )
  )
  const signingInput = `${headerB64}.${payloadB64}`
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(jwtSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  )
  const sigBuf = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(signingInput)
  )
  return `${signingInput}.${toBase64Url(new Uint8Array(sigBuf))}`
}

// Web Crypto compatible across BOTH Next.js Edge Middleware and Node.js API Routes
function getSigningSecret(): string {
  const explicit =
    process.env.AUTH_SESSION_SECRET ||
    process.env.SESSION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_JWT_SECRET ||
    process.env.DARAJA_WEBHOOK_SECRET ||
    process.env.MPESA_CONSUMER_SECRET ||
    process.env.AFRICASTALKING_API_KEY ||
    process.env.TWILIO_AUTH_TOKEN ||
    process.env.VERCEL_OIDC_TOKEN
  if (explicit && explicit.trim().length >= 16) {
    return explicit.trim()
  }

  if (process.env.REQUIRE_STRICT_AUTH_SECRET === "true") {
    throw new Error(
      "SECURITY ERROR: AUTH_SESSION_SECRET (or SUPABASE_SERVICE_ROLE_KEY) must be configured when REQUIRE_STRICT_AUTH_SECRET=true."
    )
  }

  if (process.env.NODE_ENV === "production" && !warnedFallbackSecret) {
    warnedFallbackSecret = true
    console.warn(
      "[AlphaEnergy Security] AUTH_SESSION_SECRET is not set; using derived deployment fallback. Configure AUTH_SESSION_SECRET in Vercel environment variables."
    )
  }

  const urlHost = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://alpha-energy.local"
  const projectRef = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "alpha-energy-default"
  const commitTag = process.env.VERCEL_GIT_COMMIT_SHA || "alpha-v2-hmac"
  return `${urlHost}::${projectRef}::${commitTag}`
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = ""
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4)
  const binary = atob(padded)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i)
  }
  return out
}

async function importHmacKey(usage: KeyUsage[]): Promise<CryptoKey> {
  const enc = new TextEncoder()
  return crypto.subtle.importKey(
    "raw",
    enc.encode(getSigningSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    usage
  )
}

export async function signSessionToken(
  input: Omit<SessionPayload, "iat" | "exp">,
  maxAgeSec = SESSION_MAX_AGE_SEC
): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000)
  const payload: SessionPayload = {
    ...input,
    schema: sanitizeDbSchema(input.schema),
    iat: nowSec,
    exp: nowSec + maxAgeSec,
  }
  const encodedPayload = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)))
  const key = await importHmacKey(["sign"])
  const sigBuf = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(encodedPayload)
  )
  const encodedSig = toBase64Url(new Uint8Array(sigBuf))
  return `${encodedPayload}.${encodedSig}`
}

export async function verifySessionToken(
  token?: string | null
): Promise<SessionPayload | null> {
  if (!token || typeof token !== "string") return null
  const dotIdx = token.indexOf(".")
  if (dotIdx <= 0 || dotIdx === token.length - 1) return null

  const encodedPayload = token.slice(0, dotIdx)
  const encodedSig = token.slice(dotIdx + 1)
  if (!encodedPayload || !encodedSig) return null

  try {
    const key = await importHmacKey(["verify"])
    const sigBytes = fromBase64Url(encodedSig)
    const dataBytes = new TextEncoder().encode(encodedPayload)
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      sigBytes.buffer as ArrayBuffer,
      dataBytes
    )
    if (!valid) return null

    const jsonStr = new TextDecoder().decode(fromBase64Url(encodedPayload))
    const parsed = JSON.parse(jsonStr) as SessionPayload
    const nowSec = Math.floor(Date.now() / 1000)

    if (
      !parsed ||
      typeof parsed.uid !== "number" ||
      typeof parsed.usr !== "string" ||
      typeof parsed.exp !== "number" ||
      parsed.exp <= nowSec
    ) {
      return null
    }

    return {
      ...parsed,
      schema: sanitizeDbSchema(parsed.schema),
    }
  } catch {
    return null
  }
}

export async function getSessionFromRequest(
  request: NextRequest
): Promise<SessionPayload | null> {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value
  return verifySessionToken(token)
}

export function attachSessionCookie(response: NextResponse, token: string): void {
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SEC,
  })
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  })
}

export function isAdminOrManagerRole(roleId: number, roleName?: string | null): boolean {
  const rn = (roleName || "").toLowerCase()
  if (rn.includes("attendant") && !rn.includes("admin") && !rn.includes("manager")) {
    return false
  }
  if (
    rn.includes("super") ||
    rn.includes("admin") ||
    rn.includes("manager") ||
    rn.includes("director") ||
    rn.includes("supervisor")
  ) {
    return true
  }
  return roleId === 1 || roleId === 3 || roleId === 4 || roleId === 5 || roleId === 6
}

/**
 * Strict Super Admin / Superuser / Developer check used for Settings, System Config & Tenant Schema endpoints.
 * Regular Admin (role_id=1), Manager (3), Supervisor (4), Director (6) & Pump Attendant (2) are EXCLUDED.
 */
export function isSuperAdminAccess(opts: {
  roleId?: number | null
  roleName?: string | null
  username?: string | null
}): boolean {
  const rn = String(opts.roleName || "").toLowerCase().trim()
  const usr = String(opts.username || "").toLowerCase().trim()
  if (usr === "superadmin" || usr === "superuser") return true
  if (rn.includes("super") || rn.includes("developer")) return true
  if (rn && (rn === "admin" || rn.includes("manager") || rn.includes("supervisor") || rn.includes("attendant") || rn.includes("director"))) {
    return false
  }
  return opts.roleId === 5
}

/**
 * Live DB guard ensuring the caller's session exists, the account is still active (`is_active`),
 * and optionally enforces Admin/Manager or strict Super Admin / Developer privileges against `<schema>.users_new`.
 */
export async function requireAuthenticatedApi(
  request: NextRequest,
  opts: { requireAdmin?: boolean; requireSuperAdmin?: boolean; schemaOverride?: string } = {}
): Promise<{ ok: true; session: SessionPayload } | { ok: false; status: number; message: string }> {
  const session = await getSessionFromRequest(request)
  if (!session) {
    return { ok: false, status: 401, message: "Unauthorized: Please sign in first." }
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (supabaseUrl && supabaseKey) {
    const schema = sanitizeDbSchema(opts.schemaOverride || session.schema)
    const db = createClient(supabaseUrl, supabaseKey, { db: { schema } })
    const { data: liveUser, error } = await db
      .from("users_new")
      .select("user_id, username, role_id, is_active, role:user_roles(role_name)")
      .eq("user_id", session.uid)
      .maybeSingle()

    if (!error && liveUser) {
      if (liveUser.is_active === false) {
        return {
          ok: false,
          status: 403,
          message: "Account locked: Access disabled by Administrator.",
        }
      }
      const roleRel = (liveUser as { role?: { role_name?: string } | Array<{ role_name?: string }> }).role
      const liveRoleName = Array.isArray(roleRel) ? roleRel[0]?.role_name : roleRel?.role_name
      const effectiveRoleName = liveRoleName || session.rname
      const effectiveUsername = liveUser.username || session.usr

      if (
        opts.requireSuperAdmin &&
        !isSuperAdminAccess({
          roleId: liveUser.role_id,
          roleName: effectiveRoleName,
          username: effectiveUsername,
        })
      ) {
        return {
          ok: false,
          status: 403,
          message: "Forbidden: Settings are restricted to Super Admin / Superuser only.",
        }
      }
      if (opts.requireAdmin && !isAdminOrManagerRole(liveUser.role_id, effectiveRoleName)) {
        return {
          ok: false,
          status: 403,
          message: "Forbidden: Administrator or Manager privileges required.",
        }
      }
      return { ok: true, session }
    }
  }

  if (
    opts.requireSuperAdmin &&
    !isSuperAdminAccess({
      roleId: session.rid,
      roleName: session.rname,
      username: session.usr,
    })
  ) {
    return {
      ok: false,
      status: 403,
      message: "Forbidden: Settings are restricted to Super Admin / Superuser only.",
    }
  }
  if (opts.requireAdmin && !isAdminOrManagerRole(session.rid, session.rname)) {
    return {
      ok: false,
      status: 403,
      message: "Forbidden: Administrator or Manager privileges required.",
    }
  }
  return { ok: true, session }
}

/** Escapes SQL LIKE wildcards (`\`, `%`, `_`) cleanly for safe exact ilike lookup */
export function escapeLikeWildcards(input: string): string {
  return input.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_")
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>()

export function checkSlidingRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now()
  if (rateBuckets.size > 5000) {
    for (const [k, v] of rateBuckets.entries()) {
      if (v.resetAt <= now) rateBuckets.delete(k)
    }
  }
  const current = rateBuckets.get(key)
  if (!current || current.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs })
    return { allowed: true, retryAfterSec: 0 }
  }
  if (current.count >= maxRequests) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
    }
  }
  current.count += 1
  return { allowed: true, retryAfterSec: 0 }
}

export function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for")
  if (forwarded) return forwarded.split(",")[0].trim()
  return request.headers.get("x-real-ip") || "unknown"
}
