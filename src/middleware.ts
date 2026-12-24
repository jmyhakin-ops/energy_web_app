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

  // Strict brute-force throttle on auth & OTP endpoints
  if (
    pathname === "/api/login" ||
    pathname === "/api/send-otp" ||
    pathname === "/api/superadmin-otp"
  ) {
    const authRate = checkSlidingRateLimit(`mw-auth:${ip}:${pathname}`, 25, 5 * 60 * 1000)
    if (!authRate.allowed) {
      return NextResponse.json(
        { success: false, error: `Rate limit exceeded. Try again in ${authRate.retryAfterSec}s.` },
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
