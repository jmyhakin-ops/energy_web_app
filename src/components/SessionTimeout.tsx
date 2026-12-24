"use client"

import React, { useCallback, useEffect, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { AlertCircle, Eye, EyeOff, Loader2, Lock, LogOut, ShieldCheck, Unlock } from "lucide-react"
import { getActiveDbSchema, sanitizeDbSchema, setActiveDbSchema } from "@/lib/supabase"
import { toast } from "@/components/ui/toast"

const TIMEOUT_MS = 5 * 60 * 1000 // 5 minutes inactivity threshold
const LAST_PATH_KEY = "alpha_last_dashboard_path"
const LOCK_EVENT_NAME = "alpha:lock-screen"

interface LockedUserInfo {
  fullName?: string
  full_name?: string
  username?: string
  roleName?: string
}

export function triggerAppLockScreen() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(LOCK_EVENT_NAME))
  }
}

export function SessionTimeout() {
  const router = useRouter()
  const pathname = usePathname()

  const [locked, setLocked] = useState(false)
  const [lockedUser, setLockedUser] = useState<LockedUserInfo | null>(null)
  const [usernameInput, setUsernameInput] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [unlocking, setUnlocking] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [clockLabel, setClockLabel] = useState("")

  // Track last active dashboard page so even a full cookie expiration resumes the exact URL
  useEffect(() => {
    if (typeof window === "undefined") return
    if (pathname.startsWith("/dashboard")) {
      const fullPath = `${window.location.pathname}${window.location.search || ""}`
      try {
        window.localStorage.setItem(LAST_PATH_KEY, fullPath)
      } catch {
        // ignore storage errors
      }
    } else if (pathname === "/login" || pathname === "/") {
      setLocked(false)
    }
  }, [pathname])

  const engageLockScreen = useCallback(() => {
    if (typeof window === "undefined") return
    if (pathname === "/login" || pathname === "/") return

    try {
      const raw =
        window.localStorage.getItem("currentUser") || window.localStorage.getItem("user_session")
      if (raw) {
        const parsed = JSON.parse(raw) as LockedUserInfo
        setLockedUser(parsed)
        setUsernameInput(String(parsed.username || ""))
      } else {
        setLockedUser(null)
        setUsernameInput("")
      }
    } catch {
      setLockedUser(null)
      setUsernameInput("")
    }

    setPassword("")
    setErrorMsg(null)
    setShowPassword(false)
    setClockLabel(
      new Intl.DateTimeFormat("en-KE", {
        timeZone: "Africa/Nairobi",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      }).format(new Date())
    )
    setLocked(true)
  }, [pathname])

  // Idle timer + manual lock listener — locks IN PLACE without closing active page or modals
  useEffect(() => {
    if (pathname === "/login" || pathname === "/") return

    let timeoutId: ReturnType<typeof setTimeout> | null = null

    const resetTimeout = () => {
      if (locked) return
      if (timeoutId) clearTimeout(timeoutId)
      timeoutId = setTimeout(() => {
        engageLockScreen()
      }, TIMEOUT_MS)
    }

    resetTimeout()

    const events: Array<keyof WindowEventMap> = [
      "mousedown",
      "mousemove",
      "keydown",
      "scroll",
      "touchstart",
      "click",
      "wheel",
    ]
    events.forEach((ev) => window.addEventListener(ev, resetTimeout))
    window.addEventListener(LOCK_EVENT_NAME, engageLockScreen)

    return () => {
      if (timeoutId) clearTimeout(timeoutId)
      events.forEach((ev) => window.removeEventListener(ev, resetTimeout))
      window.removeEventListener(LOCK_EVENT_NAME, engageLockScreen)
    }
  }, [pathname, locked, engageLockScreen])

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault()
    const targetUsername = (lockedUser?.username || usernameInput).trim()
    if (!targetUsername || !password) {
      setErrorMsg("Enter your password to unlock and resume your page.")
      return
    }

    setUnlocking(true)
    setErrorMsg(null)
    try {
      const schema = getActiveDbSchema() || "public"
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: targetUsername,
          password,
          dbSchema: schema,
        }),
      })
      const result = await res.json().catch(() => null)
      if (!res.ok || !result?.success) {
        setErrorMsg(result?.error || "Invalid password. Please try again.")
        setUnlocking(false)
        return
      }

      try {
        window.localStorage.setItem("user_session", JSON.stringify(result.user))
        window.localStorage.setItem("currentUser", JSON.stringify(result.user))
        if (result.user?.schema) {
          setActiveDbSchema(sanitizeDbSchema(result.user.schema))
        }
      } catch {
        // ignore storage errors
      }

      setPassword("")
      setErrorMsg(null)
      setLocked(false)
      toast.success("Session Unlocked", "Resumed exact page where you left off.")
    } catch {
      setErrorMsg("Network error while verifying credentials. Please retry.")
    } finally {
      setUnlocking(false)
    }
  }

  const handleSwitchAccount = () => {
    const fullPath =
      typeof window !== "undefined"
        ? `${window.location.pathname}${window.location.search || ""}`
        : pathname
    setLocked(false)
    const nextQ = fullPath.startsWith("/dashboard") ? `?next=${encodeURIComponent(fullPath)}` : ""
    router.push(`/login${nextQ}`)
  }

  if (!locked || pathname === "/login" || pathname === "/") {
    return null
  }

  const displayName = lockedUser?.fullName || lockedUser?.full_name || lockedUser?.username || "Operator"
  const activeSchema = getActiveDbSchema() || "public"

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xl"
      role="dialog"
      aria-modal="true"
      aria-label="Session Locked"
    >
      <div className="relative w-full max-w-md rounded-[26px] bg-white border-[1.5px] border-[#93C5FD] shadow-[0_24px_64px_rgba(4,24,68,0.45)] overflow-hidden">
        <div
          className="px-6 pt-5 pb-4 text-white flex items-center justify-between gap-3"
          style={{ background: "linear-gradient(135deg, #042254 0%, #0B46A2 55%, #1D4ED8 100%)" }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-full border-2 border-emerald-300/80 bg-white p-1.5 flex items-center justify-center shrink-0 shadow">
              <img
                src="/images/ic-nozzle-gold.png"
                alt="AlphaPlus"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-emerald-300" />
                <span className="text-xs font-black uppercase tracking-wider text-emerald-300">
                  Workspace Locked
                </span>
              </div>
              <h2 className="text-base font-black truncate">{displayName}</h2>
              <p className="text-[11px] text-sky-200 truncate">
                @{lockedUser?.username || "user"} · {lockedUser?.roleName || "Staff"} · {clockLabel}
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-white/15 border border-white/25 text-[10px] font-black uppercase shrink-0">
            {activeSchema}
          </span>
        </div>

        <form onSubmit={handleUnlock} className="p-6 space-y-4">
          <div className="px-3.5 py-2.5 rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] text-[11.5px] font-semibold text-[#0A224E] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#1D4ED8] shrink-0" />
            <span>
              Your active page (<strong className="font-mono">{pathname}</strong>) and open work remain intact underneath.
            </span>
          </div>

          {!lockedUser?.username && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Username</label>
              <input
                type="text"
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                placeholder="Enter username"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold focus:border-[#2563EB] outline-none"
                required
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Password / PIN</label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password to resume..."
                autoFocus
                className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold focus:border-[#2563EB] outline-none"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700 flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            <button
              type="submit"
              disabled={unlocking}
              className="flex-1 py-2.5 px-4 rounded-full bg-gradient-to-r from-[#042254] via-[#0B46A2] to-[#1D4ED8] text-white text-xs font-black inline-flex items-center justify-center gap-2 shadow-md hover:opacity-95 disabled:opacity-60"
            >
              {unlocking ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Verifying...
                </>
              ) : (
                <>
                  <Unlock className="w-4 h-4 text-emerald-300" /> Unlock &amp; Resume Page
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleSwitchAccount}
              className="py-2.5 px-4 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" /> Switch User
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
