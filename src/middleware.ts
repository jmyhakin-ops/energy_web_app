import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"
import {
  SESSION_COOKIE_NAME,
  checkSlidingRateLimit,
  getClientIp,
  isSuperAdminAccess,
  verifySessionToken,
} from "@/lib/server-auth"

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const ip = getClientIp(request)

  // Strict brute-force throttle on auth, payment & sensitive API endpoints (Vercel WAF Layer)
  if (
    pathname === "/api/login" ||
    pathname === "/api/send-otp" ||
    pathname === "/api/superadmin-otp" ||
    pathname === "/api/mfa"
  ) {
    const authRate = checkSlidingRateLimit(`mw-auth:${ip}:${pathname}`, 25, 5 * 60 * 1000)
    if (!authRate.allowed) {
      return NextResponse.json(
        { success: false, error: `Rate limit exceeded. Try again in ${authRate.retryAfterSec}s.` },
        { status: 429 }
      )
    }
  } else if (
    pathname === "/api/mpesa" ||
    pathname === "/api/mpesa-edge" ||
    pathname === "/api/pay/c2b-register" ||
    pathname === "/api/pay/webhook-key"
  ) {
    const payRate = checkSlidingRateLimit(`mw-pay:${ip}:${pathname}`, 45, 60 * 1000)
    if (!payRate.allowed) {
      return NextResponse.json(
        { success: false, error: `Payment rate limit exceeded. Wait ${payRate.retryAfterSec}s.` },
        { status: 429 }
      )
    }
  } else if (
    pathname === "/api/db/mutate" ||
    pathname.startsWith("/api/backup") ||
    pathname === "/api/users"
  ) {
    const adminRate = checkSlidingRateLimit(`mw-admin:${ip}:${pathname}`, 60, 60 * 1000)
    if (!adminRate.allowed) {
      return NextResponse.json(
        { success: false, error: `Administrative rate limit exceeded. Wait ${adminRate.retryAfterSec}s.` },
        { status: 429 }
      )
    }
  } else {
    const genRate = checkSlidingRateLimit(`mw:${ip}:${pathname}`, 150, 60 * 1000)
    if (!genRate.allowed) {
      return new NextResponse("Too Many Requests", { status: 429 })
    }
  }

  // Server-side protection for ALL dashboard routes: enforce signed HttpOnly alpha_session cookie
  if (pathname === "/dashboard" || pathname.startsWith("/dashboard/")) {
    const token = request.cookies.get(SESSION_COOKIE_NAME)?.value
    const session = await verifySessionToken(token)
    if (!session) {
      const loginUrl = new URL("/login", request.url)
      loginUrl.searchParams.set("next", `${pathname}${request.nextUrl.search || ""}`)
      return NextResponse.redirect(loginUrl)
    }

    // Strict Super Admin / Superuser / Developer ONLY lock on System Settings
    if (pathname === "/dashboard/settings" || pathname.startsWith("/dashboard/settings/")) {
      const allowed = isSuperAdminAccess({
        roleId: session.rid,
        roleName: session.rname,
        username: session.usr,
      })
      if (!allowed) {
        const denyUrl = new URL("/dashboard", request.url)
        denyUrl.searchParams.set("restricted", "settings")
        return NextResponse.redirect(denyUrl)
      }
    }
  }

  const response = NextResponse.next()
  response.headers.set("X-Request-ID", crypto.randomUUID())
  response.headers.set("X-Content-Type-Options", "nosniff")
  response.headers.set("X-Frame-Options", "DENY")

  if (pathname.startsWith("/dashboard") || pathname.startsWith("/api")) {
    response.headers.set(
      "Cache-Control",
      "no-store, no-cache, must-revalidate, proxy-revalidate"
    )
    response.headers.set("Pragma", "no-cache")
    response.headers.set("Expires", "0")
  }

  return response
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|images|icons|apple-icon|icon\\.svg).*)",
  ],
}
