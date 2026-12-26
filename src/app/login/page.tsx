"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { motion, AnimatePresence } from "framer-motion"
import {
  Lock,
  Eye,
  EyeOff,
  Loader2,
  Shield,
  ShieldCheck,
  KeyRound,
  ArrowLeft,
  LogIn,
  CheckCircle,
  RefreshCw,
  User,
  AlertCircle,
  Check,
  Cloud,
  Smartphone,
  Fuel,
  Gauge,
  Sun,
  Moon,
  Headphones,
  Database,
  X,
  BarChart3,
  Landmark,
  CreditCard,
  Clock,
  Wifi,
  Activity,
  Flame,
  Package,
  FileSpreadsheet,
  Printer,
  Layers,
  Delete,
  PhoneCall,
} from "lucide-react"
import { toast } from "@/components/ui/toast"
import {
  applySupabaseSessionJwt,
  getActiveDbSchema,
  setActiveDbSchema,
  sanitizeDbSchema,
} from "@/lib/supabase"

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ""

const OTP_LENGTH = 6
const REMEMBER_USERNAME_KEY = "alpha_remember_username"

function getSafeReturnPath(raw: string | null): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed.startsWith("/dashboard") || trimmed.startsWith("//") || trimmed.includes(":")) {
    return null
  }
  return trimmed
}

type ModuleId = "fuel" | "lubes" | "gases" | "finance"
type RoleHintId = "Admin" | "Manager" | "Supervisor"

const CAPABILITY_BADGES = [
  { label: "Pump & Tank Inventory", icon: Fuel },
  { label: "M-Pesa C2B & Billing", icon: Smartphone },
  { label: "eTIMS & EPRA Ready", icon: ShieldCheck },
  { label: "Cloud Backup", icon: Cloud },
  { label: "10-Sheet Excel Audit", icon: FileSpreadsheet },
  { label: "A4 Board PDF Reports", icon: Printer },
]

const PLATFORM_STATS = [
  {
    value: "22 Tables",
    label: "Unified Live Schema",
    sub: "Fuel, Lubes, LPG, Payroll & C2B",
    icon: Database,
    accent: "text-[#1D4ED8]",
    bg: "bg-[#EFF6FF]",
    border: "border-[#BFDBFE]",
  },
  {
    value: "6 Ledgers",
    label: "IFRS Accounting Suite",
    sub: "P&L, Trial Balance, BS & CashBook",
    icon: Landmark,
    accent: "text-[#047857]",
    bg: "bg-[#ECFDF5]",
    border: "border-[#A7F3D0]",
  },
  {
    value: "Day / Night",
    label: "Shift Auto-Control",
    sub: "Pump lock & C2B expiry window",
    icon: Clock,
    accent: "text-[#B45309]",
    bg: "bg-[#FFFBEB]",
    border: "border-[#FDE68A]",
  },
  {
    value: "4 Tenders",
    label: "Instant Reconciliation",
    sub: "M-Pesa, Cash, Visa & Credit",
    icon: CreditCard,
    accent: "text-[#4338CA]",
    bg: "bg-[#EEF2FF]",
    border: "border-[#C7D2FE]",
  },
]

const MODULE_SHOWCASE: Record<
  ModuleId,
  {
    title: string
    subtitle: string
    image: string
    badge: string
    features: Array<{ title: string; detail: string; icon: React.ComponentType<{ className?: string }> }>
  }
> = {
  fuel: {
    title: "Forecourt Fuel & Dispensers",
    subtitle: "Super Petrol (PMS), Diesel (AGO) & Kerosene (DPK) real-time control",
    image: "/images/ic-nozzle-gold.png",
    badge: "ASSIGNED PUMP LOCK",
    features: [
      { title: "Locked Nozzle POS", detail: "Attendants sell only on assigned pump shifts", icon: Lock },
      { title: "Tank Dip Calibration", detail: "Wet-stock variance vs tanker refills", icon: Gauge },
      { title: "Live C2B Linking", detail: "Instant Safaricom Till receipt matching", icon: Smartphone },
      { title: "Additive Cash Notes", detail: "Quick +5 to +5k denomination calculator", icon: CreditCard },
    ],
  },
  lubes: {
    title: "Lubricants & Forecourt Shop",
    subtitle: "Multi-SKU oils, coolants & additives with live stock deduction",
    image: "/images/ic-lubes-bottles.png",
    badge: "MULTI-SKU CART",
    features: [
      { title: "Live Stock Deduction", detail: "Instant reorder alerts & SKU buying cost", icon: Package },
      { title: "M-Pesa & Split Cash", detail: "Link partial C2B receipt + cash balance", icon: Smartphone },
      { title: "Gross Margin Tracking", detail: "Auto-posted to Acct 4020 / 5020 COGS", icon: BarChart3 },
      { title: "Shop Shift Summary", detail: "Attendant daily lube sales card on APK", icon: Layers },
    ],
  },
  gases: {
    title: "LPG Cooking Gas & Cylinders",
    subtitle: "6kg, 13kg & 50kg refills, full sets, empty returns & C2B sales",
    image: "/images/ic-gas-cylinder.png",
    badge: "REFILL & EMPTIES",
    features: [
      { title: "Refill vs Outright", detail: "Tracks filled stock and empty cylinders", icon: Flame },
      { title: "Dual Web + APK POS", detail: "Sell cylinders directly from forecourt", icon: Smartphone },
      { title: "Asset Valuation", detail: "Included in Balance Sheet stock Acct 1330", icon: Landmark },
      { title: "Auto Receipt Ledger", detail: "Full audit trace by branch & attendant", icon: ShieldCheck },
    ],
  },
  finance: {
    title: "IFRS Accounting & KRA Payroll",
    subtitle: "Enterprise financial statements compiled across all 22 tables",
    image: "/images/ic-nozzle-gold.png",
    badge: "AUDIT READY",
    features: [
      { title: "P&L & Trial Balance", detail: "Double-entry balanced Dr === Cr reporting", icon: Landmark },
      { title: "3-Column CashBook", detail: "Cash Drawer, M-Pesa Till & Bank/Visa", icon: Activity },
      { title: "10-Sheet Excel Pack", detail: "Auto-fitted .xlsx with filters & totals", icon: FileSpreadsheet },
      { title: "A4 Board PDF Print", detail: "Ready with 3-signature audit sign-off", icon: Printer },
    ],
  },
}

const ROLE_HINTS: Array<{ id: RoleHintId; desc: string }> = [
  { id: "Admin", desc: "Full Enterprise" },
  { id: "Manager", desc: "Branch & C2B" },
  { id: "Supervisor", desc: "Shifts & Stock" },
]

const PIN_PAD_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"]

/** Reusable signature smooth blue curve wave matching Android AlphaPlus POS cards */
function AlphaPlusWaveSvg({
  heightClass = "h-3.5",
  gradId = "alphaCardWaveGrad",
}: {
  heightClass?: string
  gradId?: string
}) {
  return (
    <svg
      viewBox="0 0 400 24"
      preserveAspectRatio="none"
      className={`w-full ${heightClass} block pointer-events-none select-none`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="35%" stopColor="#93C5FD" />
          <stop offset="70%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
      </defs>
      <path
        d="M 0 18 C 136 10, 268 3, 400 13 L 400 24 L 0 24 Z"
        fill={`url(#${gradId})`}
      />
    </svg>
  )
}

export default function LoginPage() {
  const router = useRouter()
  const [showPassword, setShowPassword] = useState(false)
  const [capsLock, setCapsLock] = useState(false)
  const [loading, setLoading] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [showForgotHelp, setShowForgotHelp] = useState(false)
  const [showPinPad, setShowPinPad] = useState(false)
  const [rememberUsername, setRememberUsername] = useState(false)
  const [selectedModule, setSelectedModule] = useState<ModuleId>("fuel")
  const [selectedRole, setSelectedRole] = useState<RoleHintId>("Admin")
  const [step, setStep] = useState<"credentials" | "otp" | "mfa">("credentials")
  const [totpCode, setTotpCode] = useState("")
  const [turnstileToken, setTurnstileToken] = useState("")
  const [otp, setOtp] = useState("")
  const [userPhone] = useState("")
  const [resendTimer, setResendTimer] = useState(0)
  const [formData, setFormData] = useState({
    username: "",
    password: "",
  })

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(REMEMBER_USERNAME_KEY)
      if (saved && saved.trim()) {
        setFormData((prev) => ({ ...prev, username: saved }))
        setRememberUsername(true)
      }
    } catch {
      // Ignore storage access restrictions
    }
  }, [])

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY || step !== "credentials") return
    const w = window as unknown as {
      onAlphaTurnstileSuccess?: (tok: string) => void
      onAlphaTurnstileExpired?: () => void
    }
    w.onAlphaTurnstileSuccess = (tok: string) => setTurnstileToken(tok)
    w.onAlphaTurnstileExpired = () => setTurnstileToken("")

    if (!document.getElementById("cf-turnstile-script")) {
      const s = document.createElement("script")
      s.id = "cf-turnstile-script"
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js"
      s.async = true
      s.defer = true
      document.head.appendChild(s)
    }
  }, [step])

  // Isolated PostgreSQL tenant DB schema support (same Supabase project, separate schema)
  const [dbSchema, setDbSchema] = useState("public")
  const [showSchemaModal, setShowSchemaModal] = useState(false)
  const [schemaDraft, setSchemaDraft] = useState("public")
  const [returnToPath, setReturnToPath] = useState<string | null>(null)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const safeNext = getSafeReturnPath(params.get("next"))
    if (safeNext) {
      setReturnToPath(safeNext)
    }
    const urlSchema = params.get("db") || params.get("schema")
    if (urlSchema && urlSchema.trim()) {
      const cleanUrlSchema = sanitizeDbSchema(urlSchema)
      const current = getActiveDbSchema()
      setActiveDbSchema(cleanUrlSchema)
      setDbSchema(cleanUrlSchema)
      setSchemaDraft(cleanUrlSchema)
      if (cleanUrlSchema !== current) {
        params.delete("db")
        params.delete("schema")
        const qs = params.toString()
        window.location.replace(`/login${qs ? `?${qs}` : ""}`)
      }
      return
    }
    const active = getActiveDbSchema()
    setDbSchema(active)
    setSchemaDraft(active)
  }, [])

  const handleApplySchema = (e: React.FormEvent) => {
    e.preventDefault()
    const clean = sanitizeDbSchema(schemaDraft.trim() || "public")
    setActiveDbSchema(clean)
    setDbSchema(clean)
    setShowSchemaModal(false)
    toast.success(
      "Database Workspace Switched",
      `Connecting to schema "${clean}" inside Supabase...`
    )
    window.setTimeout(() => {
      window.location.reload()
    }, 350)
  }

  // Live Nairobi clock & Day/Night shift state
  const [clockTime, setClockTime] = useState("--:-- --")
  const [clockDate, setClockDate] = useState("Kenya EAT")
  const [isDayShift, setIsDayShift] = useState(true)

  useEffect(() => {
    const updateClock = () => {
      const now = new Date()
      setClockTime(
        now.toLocaleTimeString("en-US", {
          timeZone: "Africa/Nairobi",
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        })
      )
      setClockDate(
        now.toLocaleDateString("en-GB", {
          timeZone: "Africa/Nairobi",
          weekday: "short",
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      )
      const nairobiHour = Number(
        now.toLocaleString("en-US", {
          timeZone: "Africa/Nairobi",
          hour: "numeric",
          hour12: false,
        })
      )
      setIsDayShift(nairobiHour >= 6 && nairobiHour <= 17)
    }
    updateClock()
    const timer = setInterval(updateClock, 15_000)
    return () => clearInterval(timer)
  }, [])

  // Secret SuperAdmin OTP toggle (5 taps on brand nozzle emblem)
  const [, setClickCount] = useState(0)
  const [showSuperAdminModal, setShowSuperAdminModal] = useState(false)
  const [superAdminCreds, setSuperAdminCreds] = useState({ username: "", password: "" })

  const handleSecretClick = () => {
    setClickCount((prev) => {
      if (prev + 1 >= 5) {
        setShowSuperAdminModal(true)
        return 0
      }
      return prev + 1
    })
  }

  const handleSuperAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const resp = await fetch("/api/superadmin-otp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-db-schema": dbSchema,
        },
        body: JSON.stringify({
          username: superAdminCreds.username.trim(),
          password: superAdminCreds.password,
          schema: dbSchema,
        }),
      })
      const json = (await resp.json()) as { success?: boolean; error?: string }
      if (resp.ok && json.success) {
        const currentStatus = localStorage.getItem("otp_enabled") === "true"
        localStorage.setItem("otp_enabled", (!currentStatus).toString())
        toast.success(`OTP Requirement is now ${!currentStatus ? "ON" : "OFF"}`)
        setShowSuperAdminModal(false)
        setSuperAdminCreds({ username: "", password: "" })
      } else {
        toast.error(json.error || "Invalid Super Admin credentials")
      }
    } catch {
      toast.error("Unable to verify Super Admin override")
    }
  }

  const startResendTimer = () => {
    setResendTimer(60)
    const interval = setInterval(() => {
      setResendTimer((prev) => {
        if (prev <= 1) {
          clearInterval(interval)
          return 0
        }
        return prev - 1
      })
    }, 1000)
  }

  const sendOtp = async (phone: string) => {
    try {
      const response = await fetch("/api/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send", phone }),
      })
      return await response.json()
    } catch {
      return { success: false, error: "Failed to connect to SMS service" }
    }
  }

  const verifyOtp = async (phone: string, otpCode: string) => {
    try {
      const response = await fetch("/api/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", phone, otp: otpCode }),
      })
      return await response.json()
    } catch {
      return { success: false, error: "Failed to verify OTP" }
    }
  }

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)
    if (!formData.username.trim() || !formData.password) {
      setFormError("Please enter your username and password or PIN.")
      return
    }

    setLoading(true)
    try {
      const response = await fetch("/api/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-db-schema": dbSchema,
        },
        body: JSON.stringify({
          username: formData.username.trim(),
          password: formData.password,
          schema: dbSchema,
          ...(totpCode.trim() ? { totpCode: totpCode.trim() } : {}),
          ...(turnstileToken ? { turnstileToken } : {}),
        }),
      })

      const result = await response.json()

      if (result.mfaRequired && !result.success) {
        setStep("mfa")
        setFormError(result.error || null)
        toast.info("Authenticator MFA Required", "Enter the 6-digit code from your Authenticator App.")
        setLoading(false)
        return
      }

      if (!response.ok || !result.success) {
        const msg = result.error || "Invalid username or password"
        setFormError(msg)
        toast.error("Login Failed", msg)
        setLoading(false)
        return
      }

      localStorage.setItem("user_session", JSON.stringify(result.user))
      localStorage.setItem("currentUser", JSON.stringify(result.user))
      try {
        if (rememberUsername) {
          localStorage.setItem(REMEMBER_USERNAME_KEY, formData.username.trim())
        } else {
          localStorage.removeItem(REMEMBER_USERNAME_KEY)
        }
      } catch {
        // Ignore storage errors
      }

      const resolvedSchema = sanitizeDbSchema(result.user?.schema || dbSchema)
      const switchedTenant = resolvedSchema !== getActiveDbSchema()
      setActiveDbSchema(resolvedSchema)
      applySupabaseSessionJwt(result.supabaseJwt, resolvedSchema)

      toast.success("Login Successful", `Welcome, ${result.user?.fullName || result.user?.username}`)
      const targetPath = returnToPath || "/dashboard"
      if (switchedTenant) {
        // Clean full load so Supabase client targets the auto-routed customer schema immediately
        window.location.href = targetPath
      } else {
        router.push(targetPath)
      }
    } catch {
      const msg = "Unable to connect to server. Please try again."
      setFormError(msg)
      toast.error("Login Failed", msg)
    } finally {
      setLoading(false)
    }
  }

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const result = await verifyOtp(userPhone, otp)
      if (result.success) {
        toast.success("Login Successful!", "Welcome to AlphaPlus Fuel Station POS")
        router.push(returnToPath || "/dashboard")
      } else {
        toast.error(result.error || "Invalid OTP", "Please try again")
        setOtp("")
      }
    } catch {
      toast.error("Verification Failed", "Please try again")
    } finally {
      setLoading(false)
    }
  }

  const handleResendOtp = async () => {
    if (resendTimer > 0) return
    setLoading(true)
    const result = await sendOtp(userPhone)
    if (result.success) {
      toast.success("New OTP Sent!", result.message)
      startResendTimer()
    } else {
      toast.error("Failed to resend", result.error)
    }
    setLoading(false)
  }

  const handleOtpChange = (value: string) => {
    const numericValue = value.replace(/\D/g, "")
    if (numericValue.length <= OTP_LENGTH) setOtp(numericValue)
  }

  const activeShowcase = MODULE_SHOWCASE[selectedModule]

  return (
    <div
      className="min-h-dvh w-full overflow-x-hidden flex flex-col justify-between text-[#0A224E]"
      style={{
        background: "linear-gradient(180deg, #FFFFFF 0%, #F1F7FF 48%, #E4F0FE 100%)",
      }}
    >
      {/* 1. EXACT ALPHAPULS PETROL STATION CANOPY HEADER + GLOSSY CURVED BLUE WAVE */}
      <header className="relative w-full bg-white shrink-0 overflow-hidden shadow-[0_4px_24px_rgba(10,61,145,0.06)]">
        {/* Right-Aligned Daytime AlphaPlus Station Canopy Artwork */}
        <img
          src="/images/alphaplus-canopy.png"
          alt="AlphaPlus Fuel Station Canopy"
          className="hidden sm:block pointer-events-none select-none absolute right-2 sm:right-4 lg:right-8 bottom-0.5 sm:bottom-1 h-[84px] sm:h-[96px] md:h-[112px] xl:h-[126px] w-auto object-contain opacity-95"
        />

        <div className="relative z-10 w-full px-4 sm:px-6 lg:px-10 xl:px-14 2xl:px-20 pt-2.5 sm:pt-3 pb-4 sm:pb-5 flex items-center justify-between gap-3 sm:gap-4">
          {/* Left: 3D Nozzle Emblem inside Signature Blue Sweep Ring + AlphaPlus Lockup */}
          <div className="flex items-center gap-3.5">
            <button
              type="button"
              onClick={handleSecretClick}
              title="AlphaPlus Fuel Station POS"
              className="relative w-14 h-14 sm:w-16 sm:h-16 flex items-center justify-center rounded-full hover:scale-105 active:scale-95 transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 shrink-0"
            >
              <svg viewBox="0 0 80 80" className="absolute inset-0 w-full h-full" aria-hidden="true">
                <defs>
                  <linearGradient id="nozzleSweepArc" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#0A3D91" />
                    <stop offset="45%" stopColor="#1D4ED8" />
                    <stop offset="100%" stopColor="#38BDF8" />
                  </linearGradient>
                </defs>
                <path
                  d="M 22 68 A 32 32 0 1 1 56 12"
                  fill="none"
                  stroke="url(#nozzleSweepArc)"
                  strokeWidth="8"
                  strokeLinecap="round"
                />
              </svg>
              <img
                src="/images/ic-nozzle-gold.png"
                alt="Fuel Nozzle"
                className="relative z-10 w-10 h-10 sm:w-12 sm:h-12 object-contain translate-x-0.5"
              />
            </button>

            <div>
              <h1 className="text-2xl sm:text-3xl font-black italic tracking-tight leading-none">
                <span className="text-[#0A224E]">Alpha</span>
                <span className="text-[#2563EB]">Plus</span>
              </h1>
              <p className="text-base sm:text-xl font-bold text-[#0F2B5B] leading-tight mt-0.5">
                Fuel Station
              </p>
              <p className="text-[11px] sm:text-xs font-semibold italic text-[#1D4ED8]">
                Fueling a Better Tomorrow
              </p>
            </div>
          </div>

          {/* Center-Right: Telemetry Status Pills */}
          <div className="flex items-center gap-2 sm:mr-48 md:mr-64 xl:mr-72">
            <span className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F8FBFF] border border-[#BFDBFE] text-[11px] font-bold text-[#0A224E] shadow-xs">
              <Clock className="w-3.5 h-3.5 text-[#1D4ED8]" />
              {clockTime}
              <span className="text-[#1D4ED8] text-[10px]">EAT</span>
            </span>

            <span className="hidden md:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F3F8FF] border border-[#BFDBFE] text-[11px] font-bold text-[#0A224E] shadow-xs">
              {isDayShift ? (
                <Sun className="w-3.5 h-3.5 text-amber-500" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-[#1D4ED8]" />
              )}
              {isDayShift ? "Day Shift" : "Night Shift"}
            </span>

            <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white border-[1.5px] border-[#4ADE80] text-[11.5px] font-extrabold text-[#15803D] shadow-sm tracking-wide">
              <span className="w-2 h-2 rounded-full bg-[#16A34A] animate-pulse" />
              POS LIVE
            </span>
          </div>
        </div>

        {/* Signature Smooth Blue Bottom Curve Wave */}
        <svg
          viewBox="0 0 1440 44"
          preserveAspectRatio="none"
          className="relative z-10 w-full h-5 sm:h-6 block pointer-events-none select-none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="alphaHeaderWaveGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#0A4FD3" />
              <stop offset="35%" stopColor="#2563EB" />
              <stop offset="70%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#1D4ED8" />
            </linearGradient>
          </defs>
          <path
            d="M 0 31 C 400 4, 890 25, 1440 11 L 1440 44 L 0 44 Z"
            fill="url(#alphaHeaderWaveGrad)"
          />
          <path
            d="M 0 35 C 430 12, 930 30, 1440 18"
            fill="none"
            stroke="#93C5FD"
            strokeOpacity="0.6"
            strokeWidth="2.5"
          />
        </svg>
      </header>

      {/* 2. MAIN FORECOURT WORKSPACE STAGE — RICH, BALANCED & FULL-VIEWPORT */}
      <main className="relative flex-1 w-full flex flex-col justify-center py-4 sm:py-5 lg:py-6 xl:py-8 px-4 sm:px-6 lg:px-10 xl:px-14 2xl:px-20 overflow-hidden">
        {/* Subtle Forecourt Architectural Dot Grid & Ambient Sky Glow Orbs */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.42]"
          aria-hidden="true"
          style={{
            backgroundImage: "radial-gradient(#93C5FD 1px, transparent 1px)",
            backgroundSize: "26px 26px",
          }}
        />
        <div
          className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full blur-3xl opacity-35"
          aria-hidden="true"
          style={{ background: "radial-gradient(circle, #60A5FA 0%, transparent 70%)" }}
        />
        <div
          className="pointer-events-none absolute -bottom-24 right-0 w-[460px] h-[460px] rounded-full blur-3xl opacity-30"
          aria-hidden="true"
          style={{ background: "radial-gradient(circle, #38BDF8 0%, transparent 70%)" }}
        />

        <div className="relative z-10 w-full grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 xl:gap-10 items-stretch">
          {/* LEFT ALPHAPULS FORECOURT COMMAND SHOWCASE */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="order-2 lg:order-1 lg:col-span-7 xl:col-span-8 flex flex-col justify-center gap-4 xl:gap-5"
          >
            {/* Status Telemetry Pill Bar */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#93C5FD] shadow-sm text-[11px] font-extrabold text-[#1D4ED8] tracking-wider uppercase">
                <span className="w-2 h-2 rounded-full bg-[#2563EB]" />
                Enterprise Forecourt Management Portal
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#ECFDF5] border border-[#86EFAC] text-[10.5px] font-extrabold text-[#15803D]">
                <Wifi className="w-3.5 h-3.5" /> Safaricom Daraja C2B v2
              </span>
              <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/90 border border-[#BFDBFE] text-[10.5px] font-extrabold text-[#0A224E]">
                <Landmark className="w-3.5 h-3.5 text-[#1D4ED8]" /> 22-Table IFRS Suite
              </span>
            </div>

            {/* Hero Headline */}
            <div className="space-y-1.5 xl:space-y-2.5">
              <h2
                className="font-black tracking-tight text-[#0A224E] leading-[1.1]"
                style={{ fontSize: "clamp(1.6rem, 2.5vw, 2.65rem)" }}
              >
                Control Every Pump,{" "}
                <span className="text-[#2563EB]">Shift &amp; C2B Settlement.</span>
              </h2>
              <p className="text-xs sm:text-sm xl:text-[15px] text-[#475569] font-medium max-w-3xl leading-relaxed">
                Kenya&apos;s unified petrol station platform combining real-time M-Pesa Till callbacks,
                assigned pump security, underground tank dips, lubricants &amp; LPG cylinders, fleet credit billing,
                and audited IFRS financial statements.
              </p>
            </div>

            {/* Interactive 3-Card Forecourt Modules (Click to preview details below) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 xl:gap-3.5 w-full">
              {(
                [
                  {
                    id: "fuel" as ModuleId,
                    title: "Fuel & Dispensers",
                    sub: "Live M-Pesa C2B & Dips",
                    img: "/images/ic-nozzle-gold.png",
                    gradId: "alphaFuelCardWave",
                  },
                  {
                    id: "lubes" as ModuleId,
                    title: "Lubricants & Shop",
                    sub: "Multi-SKU Cart & Ledger",
                    img: "/images/ic-lubes-bottles.png",
                    gradId: "alphaLubesCardWave",
                  },
                  {
                    id: "gases" as ModuleId,
                    title: "LPG Gases & 6/13kg",
                    sub: "Refill, Outright & C2B",
                    img: "/images/ic-gas-cylinder.png",
                    gradId: "alphaGasCardWave",
                  },
                ]
              ).map((m) => {
                const active = selectedModule === m.id
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedModule(m.id)}
                    className={`relative text-left rounded-[18px] bg-white overflow-hidden p-3.5 pb-6 flex items-center gap-3 transition-all ${
                      active
                        ? "border-2 border-[#2563EB] shadow-[0_12px_28px_rgba(37,99,235,0.18)] -translate-y-0.5"
                        : "border border-[#93C5FD] shadow-[0_6px_18px_rgba(10,61,145,0.08)] hover:border-[#2563EB]/70"
                    }`}
                  >
                    <img
                      src={m.img}
                      alt={m.title}
                      className="w-11 h-11 object-contain shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-black text-[#0A224E] truncate">{m.title}</p>
                      <p className="text-[11px] font-semibold text-[#1D4ED8] truncate">{m.sub}</p>
                    </div>
                    {active && (
                      <span className="w-5 h-5 rounded-full bg-[#2563EB] text-white flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3" strokeWidth={3} />
                      </span>
                    )}
                    <div className="absolute inset-x-0 bottom-0">
                      <AlphaPlusWaveSvg heightClass="h-3" gradId={m.gradId} />
                    </div>
                  </button>
                )
              })}
            </div>

            {/* 4-Card Executive Platform Architecture Stats Deck */}
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 w-full">
              {PLATFORM_STATS.map((stat) => {
                const Icon = stat.icon
                return (
                  <div
                    key={stat.label}
                    className={`rounded-[16px] bg-white/95 backdrop-blur-sm border ${stat.border} shadow-[0_6px_18px_rgba(10,61,145,0.06)] p-3.5 flex items-start gap-2.5`}
                  >
                    <span className={`w-9 h-9 rounded-xl ${stat.bg} flex items-center justify-center shrink-0`}>
                      <Icon className={`w-4 h-4 ${stat.accent}`} />
                    </span>
                    <div className="min-w-0">
                      <p className={`text-sm font-black ${stat.accent} leading-tight`}>{stat.value}</p>
                      <p className="text-[11.5px] font-extrabold text-[#0A224E] truncate mt-0.5">{stat.label}</p>
                      <p className="text-[10px] text-slate-500 font-medium truncate">{stat.sub}</p>
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Interactive Module Command Preview Card (Fills 1920x1080 purposefully!) */}
            <div className="relative rounded-[20px] bg-white/95 backdrop-blur-md border border-[#93C5FD] shadow-[0_12px_34px_rgba(10,61,145,0.09)] overflow-hidden p-4 xl:p-5 pb-7">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  <img
                    src={activeShowcase.image}
                    alt={activeShowcase.title}
                    className="w-9 h-9 object-contain shrink-0"
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-black text-[#0A224E]">{activeShowcase.title}</h3>
                      <span className="px-2 py-0.5 rounded-full bg-[#EFF6FF] border border-[#93C5FD] text-[9.5px] font-black text-[#1D4ED8] tracking-wider">
                        {activeShowcase.badge}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 font-medium">{activeShowcase.subtitle}</p>
                  </div>
                </div>

                {/* Extra Switch Tab for IFRS Finance Preview */}
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      { id: "fuel" as ModuleId, label: "Fuel" },
                      { id: "lubes" as ModuleId, label: "Lubes" },
                      { id: "gases" as ModuleId, label: "LPG" },
                      { id: "finance" as ModuleId, label: "IFRS Finance" },
                    ]
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedModule(t.id)}
                      className={`px-2.5 py-1 rounded-full text-[10.5px] font-extrabold transition ${
                        selectedModule === t.id
                          ? "bg-[#0A224E] text-white shadow-sm"
                          : "bg-[#F3F8FF] text-[#1D4ED8] hover:bg-[#DBEAFE]"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5 pt-3">
                {activeShowcase.features.map((feat) => {
                  const Icon = feat.icon
                  return (
                    <div
                      key={feat.title}
                      className="rounded-xl bg-[#F8FBFF] border border-[#DBEAFE] p-3 flex flex-col gap-1"
                    >
                      <div className="flex items-center gap-1.5">
                        <Icon className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
                        <p className="text-[11.5px] font-extrabold text-[#0A224E] truncate">{feat.title}</p>
                      </div>
                      <p className="text-[10.5px] text-slate-600 leading-snug">{feat.detail}</p>
                    </div>
                  )
                })}
              </div>

              <div className="absolute inset-x-0 bottom-0">
                <AlphaPlusWaveSvg heightClass="h-3" gradId="alphaPreviewPanelWave" />
              </div>
            </div>

            {/* Compact Enterprise Capability Chips */}
            <div className="flex flex-wrap gap-2 w-full">
              {CAPABILITY_BADGES.map((cap) => {
                const Icon = cap.icon
                return (
                  <span
                    key={cap.label}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#BFDBFE] text-[11px] font-bold text-[#0A224E] shadow-xs"
                  >
                    <span className="w-4 h-4 rounded-full bg-[#EFF6FF] border border-[#93C5FD] flex items-center justify-center shrink-0">
                      <Check className="w-2.5 h-2.5 text-[#1D4ED8]" strokeWidth={3} />
                    </span>
                    <Icon className="w-3.5 h-3.5 text-[#2563EB]" />
                    {cap.label}
                  </span>
                )
              })}
            </div>
          </motion.div>

          {/* RIGHT FLOATING ALPHAPULS SIGN-IN CONSOLE + SECURITY TELEMETRY CARD */}
          <div className="order-1 lg:order-2 lg:col-span-5 xl:col-span-4 flex flex-col justify-center items-center lg:items-end gap-3.5 w-full">
            <AnimatePresence mode="wait">
              {step === "credentials" && (
                <motion.div
                  key="credentials"
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  transition={{ duration: 0.32 }}
                  className="relative w-full max-w-[440px] rounded-[24px] bg-white border-[1.5px] border-[#93C5FD] shadow-[0_20px_54px_rgba(10,61,145,0.16)] overflow-hidden"
                >
                  <div className="p-5 sm:p-6 pb-7 space-y-3.5">
                    {/* Top Secure Access Header */}
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#0A224E] flex items-center justify-center shadow-sm shrink-0">
                          <Lock className="w-4 h-4 text-[#60A5FA]" />
                        </div>
                        <div>
                          <p className="text-[10px] font-black uppercase tracking-[0.14em] text-[#1D4ED8]">
                            SECURE FORECOURT ACCESS
                          </p>
                          <h3 className="text-2xl font-black tracking-tight text-[#0A224E] leading-tight">
                            Welcome back
                          </h3>
                        </div>
                      </div>

                      <span className="px-2.5 py-1 rounded-full bg-[#ECFDF5] border border-[#86EFAC] text-[10px] font-extrabold text-[#15803D] shrink-0">
                        eTIMS
                      </span>
                    </div>

                    <p className="text-xs text-[#475569] font-medium -mt-1">
                      Sign in to continue to <strong className="text-[#0A224E]">AlphaPlus Fuel Station POS</strong>
                    </p>
                    {returnToPath && (
                      <div className="px-3 py-1.5 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-[11px] font-bold text-[#1D4ED8] flex items-center gap-1.5">
                        <RefreshCw className="w-3 h-3 shrink-0" />
                        <span className="truncate">Will automatically resume: {returnToPath}</span>
                      </div>
                    )}

                    {/* Role Workspace Selector Pills */}
                    <div className="grid grid-cols-3 gap-1.5 bg-[#F3F8FF] p-1 rounded-xl border border-[#DBEAFE]">
                      {ROLE_HINTS.map((role) => {
                        const active = selectedRole === role.id
                        return (
                          <button
                            key={role.id}
                            type="button"
                            onClick={() => setSelectedRole(role.id)}
                            className={`rounded-lg py-1.5 px-2 text-center transition-all ${
                              active
                                ? "bg-[#0A224E] text-white shadow-sm"
                                : "text-[#0A224E] hover:bg-white/80"
                            }`}
                          >
                            <p className="text-[11px] font-extrabold leading-none">{role.id}</p>
                            <p className={`text-[9px] mt-0.5 leading-none ${active ? "text-[#93C5FD]" : "text-slate-500"}`}>
                              {role.desc}
                            </p>
                          </button>
                        )
                      })}
                    </div>

                    {/* Error Banner */}
                    {formError && (
                      <div className="flex items-start gap-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <span>{formError}</span>
                      </div>
                    )}

                    {/* Credentials Form */}
                    <form onSubmit={handleCredentialsSubmit} className="space-y-3">
                      <div>
                        <label className="text-xs font-bold text-[#0A224E] mb-1 flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-[#1D4ED8]" />
                          Username
                        </label>
                        <div className="relative">
                          <User className="w-4 h-4 text-[#1D4ED8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={formData.username}
                            onChange={(e) => {
                              setFormError(null)
                              setFormData({ ...formData, username: e.target.value })
                            }}
                            placeholder={`Enter ${selectedRole.toLowerCase()} username`}
                            className="w-full pl-10 pr-3.5 py-2.5 rounded-[14px] border border-[#BFDBFE] bg-[#F8FBFF] text-sm font-semibold text-[#0A224E] placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB] transition"
                            autoComplete="username"
                            required
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-xs font-bold text-[#0A224E] flex items-center gap-1.5">
                            <Lock className="w-3.5 h-3.5 text-[#1D4ED8]" />
                            Password or PIN
                          </label>
                          <div className="flex items-center gap-1.5">
                            {capsLock && (
                              <span className="text-[10px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                                Caps ON
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => setShowPinPad((v) => !v)}
                              className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] px-2 py-0.5 rounded-full border border-[#BFDBFE] transition"
                            >
                              <KeyRound className="w-2.5 h-2.5" />
                              {showPinPad ? "Hide Pad" : "PIN Pad"}
                            </button>
                          </div>
                        </div>
                        <div className="relative">
                          <Lock className="w-4 h-4 text-[#1D4ED8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            type={showPassword ? "text" : "password"}
                            value={formData.password}
                            onChange={(e) => {
                              setFormError(null)
                              setFormData({ ...formData, password: e.target.value })
                            }}
                            onKeyUp={(e) => setCapsLock(e.getModifierState("CapsLock"))}
                            placeholder="Enter your password or PIN"
                            className="w-full pl-10 pr-10 py-2.5 rounded-[14px] border border-[#BFDBFE] bg-[#F8FBFF] text-sm font-semibold text-[#0A224E] placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB] transition"
                            autoComplete="current-password"
                            required
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#1D4ED8] transition-colors"
                            aria-label={showPassword ? "Hide password" : "Show password"}
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      {/* Optional Touchscreen Numeric PIN Pad Drawer */}
                      <AnimatePresence initial={false}>
                        {showPinPad && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            exit={{ opacity: 0, height: 0 }}
                            className="overflow-hidden"
                          >
                            <div className="grid grid-cols-3 gap-1.5 pt-1 pb-0.5">
                              {PIN_PAD_KEYS.map((digit) => (
                                <button
                                  key={digit}
                                  type="button"
                                  onClick={() =>
                                    setFormData((prev) => ({ ...prev, password: prev.password + digit }))
                                  }
                                  className="py-2 rounded-xl bg-[#F3F8FF] hover:bg-[#DBEAFE] border border-[#BFDBFE] text-sm font-black text-[#0A224E] active:scale-95 transition"
                                >
                                  {digit}
                                </button>
                              ))}
                              <button
                                type="button"
                                onClick={() => setFormData((prev) => ({ ...prev, password: "" }))}
                                className="py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-xs font-extrabold text-rose-700"
                              >
                                Clear
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setFormData((prev) => ({ ...prev, password: prev.password + "0" }))
                                }
                                className="py-2 rounded-xl bg-[#F3F8FF] hover:bg-[#DBEAFE] border border-[#BFDBFE] text-sm font-black text-[#0A224E]"
                              >
                                0
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setFormData((prev) => ({ ...prev, password: prev.password.slice(0, -1) }))
                                }
                                className="py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 flex items-center justify-center text-slate-700"
                                aria-label="Backspace"
                              >
                                <Delete className="w-4 h-4" />
                              </button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      {/* Remember Username + Links Row */}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-0.5">
                        <label className="inline-flex items-center gap-1.5 text-[#334155] font-semibold cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={rememberUsername}
                            onChange={(e) => setRememberUsername(e.target.checked)}
                            className="w-3.5 h-3.5 rounded border-[#93C5FD] text-[#1D4ED8] focus:ring-[#2563EB]"
                          />
                          Remember username
                        </label>
                        <div className="flex items-center gap-3">
                          <Link
                            href="/"
                            className="text-[#475569] hover:text-[#0A224E] font-bold inline-flex items-center gap-1"
                          >
                            <Gauge className="w-3.5 h-3.5 text-[#1D4ED8]" /> Tour
                          </Link>
                          <button
                            type="button"
                            onClick={() => setShowForgotHelp((v) => !v)}
                            className="text-[#1D4ED8] hover:text-[#0A224E] font-bold"
                          >
                            Forgot?
                          </button>
                        </div>
                      </div>

                      {showForgotHelp && (
                        <div className="p-2.5 rounded-xl bg-[#EFF6FF] border border-[#93C5FD] text-[11px] text-[#0A224E] font-semibold">
                          Contact Station Manager or Support (+254 720 316 175) to reset credentials.
                        </div>
                      )}

                      {TURNSTILE_SITE_KEY && (
                        <div className="flex justify-center pt-1">
                          <div
                            className="cf-turnstile"
                            data-sitekey={TURNSTILE_SITE_KEY}
                            data-callback="onAlphaTurnstileSuccess"
                            data-expired-callback="onAlphaTurnstileExpired"
                            data-theme="light"
                          />
                        </div>
                      )}

                      {/* Signature Glossy Navy Capsule CTA */}
                      <button
                        type="submit"
                        disabled={loading}
                        className="relative w-full h-[48px] rounded-full overflow-hidden text-white font-extrabold text-[15px] shadow-[0_8px_22px_rgba(7,27,69,0.34)] active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
                        style={{
                          background:
                            "linear-gradient(90deg, #042254 0%, #0B46A2 38%, #0F56C2 62%, #042254 100%)",
                        }}
                      >
                        <svg
                          viewBox="0 0 400 50"
                          preserveAspectRatio="none"
                          className="absolute inset-0 w-full h-full pointer-events-none select-none"
                          aria-hidden="true"
                        >
                          <polygon points="16,50 36,0 56,0 36,50" fill="rgba(56,189,248,0.34)" />
                          <polygon points="44,50 64,0 84,0 64,50" fill="rgba(96,165,250,0.20)" />
                          <polygon points="316,0 336,0 356,50 336,50" fill="rgba(96,165,250,0.20)" />
                          <polygon points="344,0 364,0 384,50 364,50" fill="rgba(56,189,248,0.34)" />
                        </svg>

                        <span className="relative z-10 inline-flex items-center gap-2">
                          {loading ? (
                            <>
                              <Loader2 className="w-5 h-5 animate-spin" />
                              Signing In...
                            </>
                          ) : (
                            <>
                              <LogIn className="w-5 h-5" />
                              Sign In to Forecourt
                            </>
                          )}
                        </span>
                      </button>
                    </form>

                    {/* Security Footer Line */}
                    <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-[11px] font-semibold">
                      <span className="inline-flex items-center gap-1.5 text-[#475569]">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#16A34A]" />
                        Protected &amp; eTIMS Ready
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          if (e.shiftKey) {
                            setSchemaDraft(dbSchema)
                            setShowSchemaModal(true)
                          }
                        }}
                        className="text-[#1D4ED8] font-bold cursor-default"
                        title="AlphaPlus Enterprise POS"
                      >
                        POS v4.0
                      </button>
                    </div>
                  </div>

                  {/* Signature Bottom Curved Blue Wave inside Card */}
                  <div className="absolute inset-x-0 bottom-0">
                    <AlphaPlusWaveSvg heightClass="h-3.5" gradId="alphaLoginCardWave" />
                  </div>
                </motion.div>
              )}

              {/* Authenticator App (TOTP) MFA Step */}
              {step === "mfa" && (
                <motion.div
                  key="mfa"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="relative w-full max-w-[440px] rounded-[24px] bg-white border-[1.5px] border-[#93C5FD] shadow-[0_18px_50px_rgba(10,61,145,0.14)] overflow-hidden p-5 sm:p-6 pb-8 space-y-3.5"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setStep("credentials")
                      setTotpCode("")
                      setFormError(null)
                    }}
                    className="inline-flex items-center gap-1.5 text-slate-500 hover:text-[#0A224E] text-xs font-bold"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Back to credentials
                  </button>

                  <div className="text-center">
                    <div className="w-11 h-11 rounded-xl bg-[#0A224E] flex items-center justify-center mb-2.5 shadow-md mx-auto">
                      <ShieldCheck className="w-5 h-5 text-[#34D399]" />
                    </div>
                    <h3 className="text-lg font-black text-[#0A224E]">Authenticator App Verification</h3>
                    <p className="text-xs text-slate-500 mt-1">
                      Enter the 6-digit code from Google Authenticator / Authy for{" "}
                      <span className="font-semibold text-[#0A224E]">@{formData.username.trim()}</span>
                    </p>
                  </div>

                  {formError && (
                    <div className="flex items-start gap-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{formError}</span>
                    </div>
                  )}

                  <form onSubmit={handleCredentialsSubmit} className="space-y-3.5">
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-[#1D4ED8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        inputMode="numeric"
                        value={totpCode}
                        onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        placeholder="000000"
                        maxLength={6}
                        className="w-full pl-10 pr-4 py-3 bg-[#F8FBFF] border border-[#BFDBFE] rounded-[14px] text-[#0A224E] placeholder-slate-300 focus:bg-white focus:border-[#2563EB] outline-none text-center text-lg font-extrabold tracking-[0.35em]"
                        required
                        autoFocus
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={loading || totpCode.length !== 6}
                      className="w-full py-3 rounded-full bg-gradient-to-r from-[#042254] via-[#0B46A2] to-[#042254] text-white font-black text-sm shadow-md flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Verifying Code...
                        </>
                      ) : (
                        <>
                          <CheckCircle className="w-4 h-4" />
                          Verify &amp; Enter Dashboard
                        </>
                      )}
                    </button>
                  </form>

                  <div className="absolute inset-x-0 bottom-0">
                    <AlphaPlusWaveSvg heightClass="h-3.5" gradId="alphaMfaCardWave" />
                  </div>
                </motion.div>
              )}

              {/* OTP Verification Step */}
              {step === "otp" && (
                <motion.div
                  key="otp"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="relative w-full max-w-[440px] rounded-[24px] bg-white border-[1.5px] border-[#93C5FD] shadow-[0_18px_50px_rgba(10,61,145,0.14)] overflow-hidden p-5 sm:p-6 pb-8 space-y-3.5"
                >
                  <button
                    onClick={() => {
                      setStep("credentials")
                      setOtp("")
                    }}
                    className="inline-flex items-center gap-1.5 text-slate-500 hover:text-[#0A224E] text-xs font-bold"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Back to credentials
                  </button>

                  <div className="text-center">
                    <div className="w-11 h-11 rounded-xl bg-[#0A224E] flex items-center justify-center mb-2.5 shadow-md mx-auto">
                      <Shield className="w-5 h-5 text-[#60A5FA]" />
                    </div>
                    <h3 className="text-lg font-black text-[#0A224E]">Verify Login OTP</h3>
                    <p className="text-xs text-slate-500 mt-1">
                      Enter the 6-digit code sent to{" "}
                      <span className="font-semibold text-[#0A224E]">
                        {userPhone ? `${userPhone.slice(0, 7)}****` : "your phone"}
                      </span>
                    </p>
                  </div>

                  <form onSubmit={handleOtpSubmit} className="space-y-3.5">
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-[#1D4ED8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        inputMode="numeric"
                        value={otp}
                        onChange={(e) => handleOtpChange(e.target.value)}
                        placeholder="000000"
                        maxLength={OTP_LENGTH}
                        className="w-full pl-10 pr-4 py-3 bg-[#F8FBFF] border border-[#BFDBFE] rounded-[14px] text-[#0A224E] placeholder-slate-300 focus:bg-white focus:border-[#2563EB] outline-none text-center text-lg font-extrabold tracking-[0.35em]"
                        required
                        autoFocus
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={loading || otp.length !== OTP_LENGTH}
                      className="w-full py-3 rounded-full bg-gradient-to-r from-[#042254] via-[#0B46A2] to-[#042254] text-white font-black text-sm shadow-md flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Verifying...
                        </>
                      ) : (
                        <>
                          <CheckCircle className="w-4 h-4" />
                          Verify &amp; Enter Dashboard
                        </>
                      )}
                    </button>

                    <div className="text-center">
                      {resendTimer > 0 ? (
                        <p className="text-xs text-slate-400">Resend code in {resendTimer}s</p>
                      ) : (
                        <button
                          type="button"
                          onClick={handleResendOtp}
                          disabled={loading}
                          className="inline-flex items-center gap-1.5 text-[#1D4ED8] font-bold text-xs hover:underline"
                        >
                          <RefreshCw className="w-3.5 h-3.5" /> Resend OTP Code
                        </button>
                      )}
                    </div>
                  </form>

                  <div className="absolute inset-x-0 bottom-0">
                    <AlphaPlusWaveSvg heightClass="h-3.5" gradId="alphaOtpCardWave" />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Compact Security & System Health Telemetry Card beneath Sign-In */}
            <div className="hidden sm:block relative w-full max-w-[440px] rounded-[20px] bg-white/95 backdrop-blur-md border border-[#BFDBFE] shadow-[0_10px_28px_rgba(10,61,145,0.08)] overflow-hidden p-4 pb-6 space-y-2.5">
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl bg-[#F8FBFF] border border-[#DBEAFE] p-2.5 text-center">
                  <Shield className="w-4 h-4 text-[#1D4ED8] mx-auto mb-1" />
                  <p className="text-[10px] font-black text-[#0A224E]">HttpOnly SSL</p>
                  <p className="text-[9px] text-slate-500">Signed Session</p>
                </div>
                <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] p-2.5 text-center">
                  <Activity className="w-4 h-4 text-[#15803D] mx-auto mb-1" />
                  <p className="text-[10px] font-black text-[#15803D]">{clockTime}</p>
                  <p className="text-[9px] text-emerald-700/80">Kenya EAT Live</p>
                </div>
                <div className="rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] p-2.5 text-center">
                  <Smartphone className="w-4 h-4 text-[#2563EB] mx-auto mb-1" />
                  <p className="text-[10px] font-black text-[#0A224E]">APK v4.0</p>
                  <p className="text-[9px] text-slate-500">Synced Mobile</p>
                </div>
              </div>
              <a
                href="tel:+254720316175"
                className="flex items-center justify-between rounded-xl bg-[#F8FBFF] hover:bg-[#EFF6FF] border border-[#DBEAFE] px-3 py-2 text-[11px] transition"
              >
                <span className="inline-flex items-center gap-1.5 font-bold text-[#0A224E]">
                  <PhoneCall className="w-3.5 h-3.5 text-[#1D4ED8]" />
                  24/7 Forecourt Helpdesk
                </span>
                <span className="font-mono font-extrabold text-[#1D4ED8]">+254 720 316 175</span>
              </a>
              <div className="absolute inset-x-0 bottom-0">
                <AlphaPlusWaveSvg heightClass="h-2.5" gradId="alphaSecurityCardWave" />
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* 3. LIGHT FROSTED ALPHAPULS BOTTOM FOOTER STRIP — NO DB CONTROL */}
      <footer className="relative z-20 w-full bg-white/95 border-t border-[#BFDBFE] text-[#0A224E] px-4 sm:px-6 lg:px-10 xl:px-14 2xl:px-20 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-bold">
            <span className="w-2 h-2 rounded-full bg-[#16A34A] animate-pulse" />
            <span>{clockTime}</span>
            <span className="text-slate-400">·</span>
            <span className="text-slate-600 font-semibold">{clockDate}</span>
          </span>

          <span className="text-slate-300 hidden sm:inline">|</span>

          <a
            href="tel:+254720316175"
            className="hidden sm:inline-flex items-center gap-1.5 text-slate-600 hover:text-[#1D4ED8] font-semibold transition-colors"
            title="24/7 Support: +254 720 316 175"
          >
            <Headphones className="w-3.5 h-3.5 text-[#1D4ED8]" />
            <span>24/7 Support</span>
          </a>

          <span className="text-slate-300 hidden md:inline">|</span>

          <span className="hidden md:inline-flex items-center gap-1.5 text-emerald-700 font-bold">
            <ShieldCheck className="w-3.5 h-3.5 text-[#16A34A]" />
            <span>EPRA &amp; eTIMS Compliant</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-xs">
          <span className="font-black italic text-[#0A224E]">Alpha</span>
          <span className="font-black italic text-[#2563EB] -ml-1">Plus</span>
          <span className="text-slate-400 font-semibold hidden sm:inline">• Fueling a Better Tomorrow</span>
        </div>
      </footer>

      {/* Tenant DB Schema Switcher Modal */}
      <AnimatePresence>
        {showSchemaModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-[22px] p-5 w-full max-w-sm shadow-2xl border border-[#93C5FD] text-slate-900"
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2 text-[#0A224E]">
                  <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#2563EB] to-[#0A224E] text-white flex items-center justify-center">
                    <Database className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-sm">Customer DB Schema</h3>
                    <p className="text-[11px] text-slate-500">Same Supabase • Isolated Tables</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSchemaModal(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-[11px] text-slate-600 mb-3 leading-relaxed">
                Leave as <strong>public</strong> for the default station tables, or enter an
                isolated customer schema slug (e.g. <code>stn_eldoret</code>) created in
                Settings → New Customer DB.
              </p>
              <form onSubmit={handleApplySchema} className="space-y-3">
                <input
                  type="text"
                  placeholder="public or stn_eldoret"
                  value={schemaDraft}
                  onChange={(e) => setSchemaDraft(e.target.value)}
                  className="w-full px-3.5 py-2 bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl text-[13px] font-bold text-[#0A224E] outline-none focus:border-blue-600"
                  required
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSchemaDraft("public")
                    }}
                    className="px-3 py-2 text-xs text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl font-bold"
                  >
                    Reset Public
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2 text-xs text-white bg-gradient-to-r from-[#042254] via-[#0B46A2] to-[#042254] rounded-xl font-bold shadow-sm"
                  >
                    Connect &amp; Reload
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* SuperAdmin OTP Override Modal */}
      <AnimatePresence>
        {showSuperAdminModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-[22px] p-5 w-full max-w-sm shadow-2xl border border-[#93C5FD] text-slate-900"
            >
              <div className="flex items-center gap-2.5 mb-2.5 text-rose-600">
                <Shield className="w-5 h-5" />
                <h3 className="font-extrabold text-sm">SuperAdmin Override</h3>
              </div>
              <p className="text-[11px] text-slate-500 mb-3.5">
                Toggle OTP requirement. Current status:
                <span className="font-bold ml-1 text-slate-800">
                  {typeof window !== "undefined" && localStorage.getItem("otp_enabled") === "true" ? "ON" : "OFF"}
                </span>
              </p>
              <form onSubmit={handleSuperAdminSubmit} className="space-y-3">
                <input
                  type="text"
                  placeholder="Superadmin Username"
                  value={superAdminCreds.username}
                  onChange={(e) => setSuperAdminCreds({ ...superAdminCreds, username: e.target.value })}
                  className="w-full px-3.5 py-2 bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl text-[13px] outline-none focus:border-blue-600"
                  required
                />
                <input
                  type="password"
                  placeholder="Superadmin Password"
                  value={superAdminCreds.password}
                  onChange={(e) => setSuperAdminCreds({ ...superAdminCreds, password: e.target.value })}
                  className="w-full px-3.5 py-2 bg-[#F8FBFF] border border-[#BFDBFE] rounded-xl text-[13px] outline-none focus:border-blue-600"
                  required
                />
                <div className="flex gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowSuperAdminModal(false)}
                    className="flex-1 py-2 text-xs text-slate-600 font-semibold hover:bg-slate-100 rounded-xl"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2 text-xs text-white bg-gradient-to-r from-rose-600 to-red-600 rounded-xl font-bold shadow-sm"
                  >
                    Toggle OTP
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
