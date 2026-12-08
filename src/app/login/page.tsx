"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { motion, AnimatePresence } from "framer-motion"
import {
  Fuel,
  Lock,
  Eye,
  EyeOff,
  Loader2,
  Shield,
  ShieldCheck,
  KeyRound,
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  CheckCircle2,
  RefreshCw,
  User,
  Sparkles,
  Clock,
  Smartphone,
  BarChart3,
  Building2,
  AlertCircle,
  Gauge,
  Zap,
  Layers,
  Headphones,
  Calendar,
  Wifi,
} from "lucide-react"
import { toast } from "@/components/ui/toast"

// OTP Configuration
const OTP_LENGTH = 6

type DeskMode = "forecourt" | "admin" | "executive"

const DESK_MODES: Record<
  DeskMode,
  {
    id: DeskMode
    title: string
    sub: string
    badge: string
    gradient: string
    activeCls: string
    pillCls: string
    scheduleNote: string
    highlights: { label: string; detail: string }[]
  }
> = {
  forecourt: {
    id: "forecourt",
    title: "Forecourt",
    sub: "Dispenser & POS",
    badge: "EPRA Pump Control",
    gradient: "linear-gradient(135deg, #059669 0%, #0d9488 55%, #071b45 100%)",
    activeCls: "bg-emerald-600 text-white shadow-sm",
    pillCls: "text-emerald-700 bg-emerald-50 border-emerald-200",
    scheduleNote: "Day (06:00–18:00) & Night (18:00–06:00) Shifts · Live C2B Linking",
    highlights: [
      { label: "Mobile POS", detail: "APK M-Pesa, Cash & Fleet Credit" },
      { label: "Pump Locks", detail: "Active shift verification per nozzle" },
      { label: "Live Receipting", detail: "Instant RCP sequence & STK match" },
    ],
  },
  admin: {
    id: "admin",
    title: "Station",
    sub: "Manager Desk",
    badge: "Station Admin",
    gradient: "linear-gradient(135deg, #2563eb 0%, #0284c7 55%, #071b45 100%)",
    activeCls: "bg-blue-600 text-white shadow-sm",
    pillCls: "text-blue-700 bg-blue-50 border-blue-200",
    scheduleNote: "Stock Dip Variance · Attendant Shift Gate · Payroll & Accounting",
    highlights: [
      { label: "Tank Dip Audit", detail: "Opening & closing variance tracking" },
      { label: "Credit Ledger", detail: "Customer debt statements & settlements" },
      { label: "Shift Close", detail: "Meter vs POS reconciliation" },
    ],
  },
  executive: {
    id: "executive",
    title: "Executive",
    sub: "Multi-Station",
    badge: "HQ Intelligence",
    gradient: "linear-gradient(135deg, #071b45 0%, #2563eb 55%, #10b981 100%)",
    activeCls: "bg-indigo-600 text-white shadow-sm",
    pillCls: "text-indigo-700 bg-indigo-50 border-indigo-200",
    scheduleNote: "All Branches Consolidated · Real-Time M-Pesa & KRA Reporting",
    highlights: [
      { label: "Fleet Network", detail: "Unified multi-branch command view" },
      { label: "M-Pesa Reports", detail: "Cross-station C2B & till statements" },
      { label: "Financial P&L", detail: "Expenses, vouchers & KRA payroll" },
    ],
  },
}

const TELEMETRY_CARDS = [
  {
    label: "Payment Rail",
    metric: "M-Pesa C2B",
    tag: "Live Sync",
    stroke: "#059669",
    fill: "rgba(16,185,129,0.12)",
    bgCls: "from-emerald-50/90 to-white border-emerald-100",
    tagCls: "bg-emerald-100/80 text-emerald-700",
    path: "M0,24 C12,22 18,12 28,15 C38,18 46,6 58,9 C70,12 78,4 92,5",
  },
  {
    label: "Forecourt Control",
    metric: "EPRA Gate",
    tag: "Dual Lock",
    stroke: "#2563eb",
    fill: "rgba(37,99,235,0.12)",
    bgCls: "from-blue-50/90 to-white border-blue-100",
    tagCls: "bg-blue-100/80 text-blue-700",
    path: "M0,22 C14,18 22,20 34,11 C46,3 56,14 68,10 C80,6 86,8 92,4",
  },
  {
    label: "Inventory & Debt",
    metric: "Wet Stock",
    tag: "Real-Time",
    stroke: "#4f46e5",
    fill: "rgba(79,70,229,0.12)",
    bgCls: "from-indigo-50/90 to-white border-indigo-100",
    tagCls: "bg-indigo-100/80 text-indigo-700",
    path: "M0,25 C12,20 24,10 36,13 C48,16 58,7 72,8 C82,9 88,3 92,4",
  },
] as const

const FEATURE_PILLARS = [
  {
    icon: Smartphone,
    title: "M-Pesa STK & Till",
    desc: "Instant C2B match & Till feed sync",
    tone: "text-emerald-600 bg-emerald-50 border-emerald-100",
  },
  {
    icon: ShieldCheck,
    title: "Shift Access Lock",
    desc: "Manager gate on attendant login",
    tone: "text-blue-600 bg-blue-50 border-blue-100",
  },
  {
    icon: BarChart3,
    title: "Station P&L Suite",
    desc: "Tank variance, dips & Payroll",
    tone: "text-indigo-600 bg-indigo-50 border-indigo-100",
  },
] as const

function PearlEnergyCrest({
  gradient,
  onClick,
}: {
  gradient: string
  onClick?: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-[0_8px_22px_rgba(16,185,129,0.24)] border border-white/85 shrink-0 transition-transform active:scale-95"
      style={{ background: gradient }}
      title="Alpha Energy Crest"
    >
      <Fuel className="w-5 h-5 text-white" />
    </button>
  )
}

export default function LoginPage() {
  const router = useRouter()
  const [deskMode, setDeskMode] = useState<DeskMode>("forecourt")
  const [showPassword, setShowPassword] = useState(false)
  const [capsLock, setCapsLock] = useState(false)
  const [loading, setLoading] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [step, setStep] = useState<"credentials" | "otp">("credentials")
  const [otp, setOtp] = useState("")
  const [userPhone, setUserPhone] = useState("")
  const [resendTimer, setResendTimer] = useState(0)
  const [clock, setClock] = useState("")
  const [todayLabel, setTodayLabel] = useState("")
  const [formData, setFormData] = useState({
    username: "",
    password: "",
    remember: false,
  })

  // Superadmin hidden toggle (5 taps on crest)
  const [, setClickCount] = useState(0)
  const [showSuperAdminModal, setShowSuperAdminModal] = useState(false)
  const [superAdminCreds, setSuperAdminCreds] = useState({ username: "", password: "" })

  useEffect(() => {
    const updateClock = () => {
      const now = new Date()
      setClock(
        now.toLocaleTimeString("en-KE", {
          timeZone: "Africa/Nairobi",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      )
      setTodayLabel(
        now.toLocaleDateString("en-KE", {
          timeZone: "Africa/Nairobi",
          weekday: "short",
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      )
    }
    updateClock()
    const timer = setInterval(updateClock, 1000)
    return () => clearInterval(timer)
  }, [])

  const activeDesk = DESK_MODES[deskMode]

  const handleSecretClick = () => {
    setClickCount((prev) => {
      if (prev + 1 >= 5) {
        setShowSuperAdminModal(true)
        return 0
      }
      return prev + 1
    })
  }

  const handleSuperAdminSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (superAdminCreds.username === "superadmin" && superAdminCreds.password === "admin123") {
      const currentStatus = localStorage.getItem("otp_enabled") === "true"
      localStorage.setItem("otp_enabled", (!currentStatus).toString())
      toast.success(`OTP Requirement is now ${!currentStatus ? "ON" : "OFF"}`)
      setShowSuperAdminModal(false)
      setSuperAdminCreds({ username: "", password: "" })
    } else {
      toast.error("Invalid superadmin credentials")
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
    } catch (error) {
      console.error("Send OTP Error:", error)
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
    } catch (error) {
      console.error("Verify OTP Error:", error)
      return { success: false, error: "Failed to verify OTP" }
    }
  }

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)
    if (!formData.username.trim() || !formData.password) {
      setFormError("Please enter your username and password.")
      return
    }

    setLoading(true)
    try {
      const response = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: formData.username.trim(),
          password: formData.password,
        }),
      })

      const result = await response.json()

      if (!response.ok || !result.success) {
        const msg = result.error || "Invalid username or password"
        setFormError(msg)
        toast.error("Login Failed", msg)
        setLoading(false)
        return
      }

      localStorage.setItem("user_session", JSON.stringify(result.user))
      localStorage.setItem("currentUser", JSON.stringify(result.user))

      toast.success("Login Successful", `Welcome, ${result.user?.fullName || result.user?.username}`)
      router.push("/dashboard")
    } catch (error) {
      console.error("Login error:", error)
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
        toast.success("Login Successful!", "Welcome to Alpha Energy")
        router.push("/dashboard")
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
    if (numericValue.length <= OTP_LENGTH) {
      setOtp(numericValue)
    }
  }

  return (
    <div
      className="min-h-screen relative overflow-hidden flex flex-col justify-between px-4 py-4 sm:px-7 sm:py-5 text-slate-800"
      style={{
        background: "linear-gradient(155deg, #ecf4ff 0%, #f7faff 45%, #ffffff 76%, #ecfdf5 100%)",
      }}
    >
      {/* Bright Daylight Architectural Grid & Pastel Ambient Blooms */}
      <div
        className="absolute inset-0 opacity-[0.26] pointer-events-none"
        style={{
          backgroundImage: "radial-gradient(circle, #cbd5e1 1px, transparent 1px)",
          backgroundSize: "20px 20px",
        }}
      />
      <div className="absolute -top-36 -left-32 w-[440px] h-[440px] rounded-full bg-sky-200/35 blur-3xl pointer-events-none" />
      <div className="absolute top-1/4 -right-32 w-[420px] h-[420px] rounded-full bg-emerald-200/30 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 left-1/3 w-[360px] h-[360px] rounded-full bg-blue-100/40 blur-3xl pointer-events-none" />

      {/* Top Floating Pearl-White Navbar */}
      <header className="relative z-10 max-w-6xl w-full mx-auto bg-white/95 backdrop-blur-xl rounded-[20px] border border-white shadow-[0_8px_30px_rgba(15,40,90,0.08)] px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-3 overflow-hidden">
        <div
          className="absolute inset-0 overflow-hidden rounded-[20px] pointer-events-none select-none"
          aria-hidden="true"
        >
          <div
            className="absolute inset-0 opacity-[0.16]"
            style={{
              backgroundImage: "radial-gradient(circle, #94a3b8 1px, transparent 1px)",
              backgroundSize: "12px 12px",
            }}
          />
          <svg className="absolute inset-0 w-full h-full" viewBox="0 0 1440 80" preserveAspectRatio="none">
            <defs>
              <linearGradient id="loginNavAuroraTop" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#16a34a" />
                <stop offset="14%" stopColor="#047857" />
                <stop offset="34%" stopColor="#071e4e" />
                <stop offset="58%" stopColor="#082864" />
                <stop offset="80%" stopColor="#10b981" />
                <stop offset="94%" stopColor="#4ade80" stopOpacity="0.8" />
                <stop offset="100%" stopColor="#4ade80" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d="M0,0 L1320,0 C1180,10 980,20 830,10 C670,0 520,18 310,10 C120,2 62,38 42,80 L0,80 Z"
              fill="url(#loginNavAuroraTop)"
            />
          </svg>
        </div>

        <div className="relative z-10 flex items-center gap-2.5 pl-1.5 sm:pl-3">
          <PearlEnergyCrest gradient={activeDesk.gradient} onClick={handleSecretClick} />
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-[9px] font-bold uppercase tracking-[0.14em] text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded-full">
                Intelligent Forecourt Suite
              </span>
              <span className="hidden md:inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> Cloud Live
              </span>
            </div>
            <h1 className="text-sm sm:text-[15px] font-extrabold text-slate-900 tracking-tight mt-0.5">
              ALPHA ENERGY FORECOURT
            </h1>
          </div>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2">
          <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#f4f8ff] border border-slate-200/90 text-[11px] font-mono font-bold text-slate-700">
            <Clock className="w-3 h-3 text-blue-600" />
            {clock || "--:--:--"} EAT
          </span>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold shadow-sm transition"
          >
            <ArrowLeft className="w-3 h-3 text-emerald-300" /> Station Overview
          </Link>
        </div>
      </header>

      {/* Main Split World-Class Light Intelligence Workspace */}
      <main className="relative z-10 max-w-6xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-center my-4 sm:my-6">
        {/* Left Column: Compact Typography + Ultra Light Glassmorphic Telemetry Command Preview */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="lg:col-span-7 space-y-4"
        >
          {/* Compact Editorial Headline */}
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/95 border border-blue-200/80 shadow-sm text-blue-700 text-[10px] font-bold">
              <Sparkles className="w-3 h-3 text-emerald-500" />
              Enterprise Multi-Station Control · M-Pesa C2B &amp; EPRA Ready
            </div>

            <h2 className="text-lg sm:text-[22px] font-extrabold tracking-tight text-slate-900 leading-[1.28]">
              Run Every Forecourt with{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-600 via-blue-600 to-indigo-600">
                Precision &amp; Speed
              </span>
            </h2>

            <p className="text-slate-500 text-xs sm:text-[13px] leading-relaxed">
              Unified forecourt operations for{" "}
              <strong className="font-semibold text-emerald-700">M-Pesa STK &amp; Live Till Linking</strong>,{" "}
              <strong className="font-semibold text-blue-700">EPRA Shift Metering</strong>, tank dip variance,
              credit fleet billing, and KRA-ready payroll across every branch.
            </p>
          </div>

          {/* Ultra-Premium Pure Glassmorphic Light Command Preview (No External Photo) */}
          <div className="relative bg-white/95 backdrop-blur-2xl rounded-[24px] border border-white shadow-[0_18px_48px_rgba(15,40,90,0.09)] p-4 sm:p-5 space-y-3.5 max-w-xl overflow-hidden">
            {/* Signature Micro Top Gradient Accent */}
            <div
              className="absolute top-0 left-0 right-0 h-[3px]"
              style={{
                background: "linear-gradient(90deg, #10b981 0%, #2563eb 55%, #071b45 100%)",
              }}
            />

            {/* Header Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-50 to-emerald-50 border border-blue-100/90 text-blue-600 flex items-center justify-center shrink-0">
                  <Gauge className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    <p className="text-[11px] font-extrabold text-slate-900 truncate">
                      Active Forecourt Operations Preview
                    </p>
                  </div>
                  <p className="text-[10px] text-slate-500 font-medium truncate">
                    {activeDesk.scheduleNote}
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-[9px] font-bold border bg-slate-50 text-slate-700 border-slate-200/80 shrink-0">
                {todayLabel || "Live EAT Sync"}
              </span>
            </div>

            {/* 3 Pastel Telemetry Waveform Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {TELEMETRY_CARDS.map((card) => (
                <div
                  key={card.label}
                  className={`relative rounded-2xl bg-gradient-to-b ${card.bgCls} border p-3 overflow-hidden transition-all hover:-translate-y-0.5 hover:shadow-sm`}
                >
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                      {card.label}
                    </span>
                    <span className={`px-1.5 py-0.5 rounded-full text-[8px] font-bold ${card.tagCls}`}>
                      {card.tag}
                    </span>
                  </div>
                  <p className="text-xs font-extrabold text-slate-900 mb-1.5">{card.metric}</p>
                  <svg viewBox="0 0 92 28" className="w-full h-6 overflow-visible">
                    <path
                      d={`${card.path} L92,28 L0,28 Z`}
                      fill={card.fill}
                    />
                    <path
                      d={card.path}
                      fill="none"
                      stroke={card.stroke}
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
              ))}
            </div>

            {/* Dynamic Desk Mode Capability Bar */}
            <div className="rounded-2xl bg-[#f6f9ff] border border-slate-200/75 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-600">
                  <Layers className="w-3 h-3 text-blue-600" />
                  Selected Console Scope
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${activeDesk.pillCls}`}>
                  {activeDesk.badge}
                </span>
              </div>
              <AnimatePresence mode="wait">
                <motion.div
                  key={deskMode}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18 }}
                  className="grid grid-cols-1 sm:grid-cols-3 gap-2"
                >
                  {activeDesk.highlights.map((item) => (
                    <div
                      key={item.label}
                      className="px-2.5 py-2 rounded-xl bg-white border border-slate-200/70"
                    >
                      <div className="flex items-center gap-1 text-[10px] font-bold text-slate-900">
                        <Zap className="w-2.5 h-2.5 text-emerald-500 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </div>
                      <p className="text-[9px] text-slate-500 mt-0.5 leading-snug">{item.detail}</p>
                    </div>
                  ))}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          {/* Sleek Compact 3-Column Bento Capability Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 max-w-xl">
            {FEATURE_PILLARS.map((feat) => {
              const FIcon = feat.icon
              return (
                <div
                  key={feat.title}
                  className="p-3 rounded-2xl bg-white/90 backdrop-blur-md border border-white shadow-[0_6px_20px_rgba(15,40,90,0.05)] hover:-translate-y-0.5 hover:border-blue-200/80 transition-all"
                >
                  <div className="flex items-center gap-2 mb-1">
                    <div
                      className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 ${feat.tone}`}
                    >
                      <FIcon className="w-3.5 h-3.5" />
                    </div>
                    <p className="text-[11px] font-bold text-slate-900 truncate">{feat.title}</p>
                  </div>
                  <p className="text-[10px] text-slate-500 leading-snug">{feat.desc}</p>
                </div>
              )
            })}
          </div>
        </motion.div>

        {/* Right Column: Ultra-Clean Frosted Pearl Sign-In Card */}
        <div className="lg:col-span-5">
          <AnimatePresence mode="wait">
            {step === "credentials" && (
              <motion.div
                key="credentials"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0, transition: { duration: 0.4 } }}
                exit={{ opacity: 0, x: -24, transition: { duration: 0.2 } }}
                className="relative bg-white/95 backdrop-blur-2xl rounded-[26px] shadow-[0_22px_64px_rgba(15,40,90,0.11)] border border-white p-5 sm:p-7 space-y-4 overflow-hidden"
              >
                {/* Signature Emerald -> Navy -> Cobalt Ribbon */}
                <div
                  className="absolute top-0 left-0 right-0 h-1"
                  style={{
                    background: "linear-gradient(90deg, #16a34a 0%, #071e4e 50%, #2563eb 82%, #10b981 100%)",
                  }}
                />

                {/* Card Header */}
                <div className="flex items-center justify-between gap-2.5 pt-1">
                  <div className="flex items-center gap-2.5">
                    <div
                      onClick={handleSecretClick}
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-sm cursor-pointer transition-transform active:scale-95"
                      style={{ background: activeDesk.gradient }}
                    >
                      <ShieldCheck className="w-5 h-5 text-amber-300" />
                    </div>
                    <div>
                      <h3 className="text-sm sm:text-[15px] font-extrabold text-slate-900 tracking-tight">
                        Station &amp; Admin Sign In
                      </h3>
                      <p className="text-[11px] text-slate-500 font-medium">
                        Select workspace &amp; authenticate
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                    v3.7 Ultra
                  </span>
                </div>

                {/* Workspace Entry Switcher */}
                <div className="bg-[#f5f9ff] p-1.5 rounded-2xl border border-slate-200/80 space-y-1">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 px-1.5 block">
                    Enter Console As
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(Object.values(DESK_MODES) as (typeof DESK_MODES)[DeskMode][]).map((opt) => {
                      const active = deskMode === opt.id
                      const Icon =
                        opt.id === "forecourt"
                          ? Fuel
                          : opt.id === "admin"
                          ? Shield
                          : Building2
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setDeskMode(opt.id)}
                          className={`p-2 rounded-xl text-left transition-all border ${
                            active
                              ? `${opt.activeCls} border-transparent`
                              : "bg-white border-slate-200/90 text-slate-700 hover:border-blue-300"
                          }`}
                        >
                          <div className="flex items-center gap-1 text-[11px] font-bold">
                            <Icon className="w-3 h-3" />
                            <span>{opt.title}</span>
                          </div>
                          <span
                            className={`text-[9px] font-medium block truncate ${
                              active ? "text-white/85" : "text-slate-400"
                            }`}
                          >
                            {opt.sub}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Inline Error Alert Banner */}
                {formError && (
                  <div className="flex items-start gap-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{formError}</span>
                  </div>
                )}

                <form onSubmit={handleCredentialsSubmit} className="space-y-3.5">
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                      Username or Email
                    </label>
                    <div className="relative">
                      <User className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={formData.username}
                        onChange={(e) => {
                          setFormError(null)
                          setFormData({ ...formData, username: e.target.value })
                        }}
                        placeholder="e.g. manager, admin, supervisor"
                        className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#f8fbff] text-[13px] font-medium text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/80 transition"
                        autoComplete="username"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Password
                      </label>
                      {capsLock && (
                        <span className="text-[9px] font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                          Caps Lock ON
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? "text" : "password"}
                        value={formData.password}
                        onChange={(e) => {
                          setFormError(null)
                          setFormData({ ...formData, password: e.target.value })
                        }}
                        onKeyUp={(e) => setCapsLock(e.getModifierState("CapsLock"))}
                        placeholder="Enter your password"
                        className="w-full pl-9 pr-9 py-2.5 rounded-xl border border-slate-200 bg-[#f8fbff] text-[13px] font-medium text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/80 transition"
                        autoComplete="current-password"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 transition-colors"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px]">
                    <label className="flex items-center gap-1.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={formData.remember}
                        onChange={(e) => setFormData({ ...formData, remember: e.target.checked })}
                        className="w-3.5 h-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span className="text-slate-500 font-medium">Remember session</span>
                    </label>
                    <span className="text-blue-600 font-semibold">{activeDesk.badge}</span>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 rounded-xl text-white font-bold text-[13px] shadow-[0_10px_24px_rgba(37,99,235,0.24)] hover:opacity-95 active:scale-[0.99] transition flex items-center justify-center gap-2 disabled:opacity-60"
                    style={{ background: activeDesk.gradient }}
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Authenticating...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        Enter Alpha Energy
                        <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </form>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span className="flex items-center gap-1 font-medium">
                    <Shield className="w-3.5 h-3.5 text-emerald-600" />
                    Enterprise Encryption
                  </span>
                  <span className="font-semibold text-slate-600">Support: +254 720 316 175</span>
                </div>
              </motion.div>
            )}

            {/* Step 2: OTP Verification (Compact Pearl Crystal Card) */}
            {step === "otp" && (
              <motion.div
                key="otp"
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0, transition: { duration: 0.35 } }}
                exit={{ opacity: 0, x: -24, transition: { duration: 0.2 } }}
                className="relative bg-white/95 backdrop-blur-2xl rounded-[26px] shadow-[0_22px_64px_rgba(15,40,90,0.11)] border border-white p-5 sm:p-7 space-y-4 overflow-hidden"
              >
                <div
                  className="absolute top-0 left-0 right-0 h-1"
                  style={{
                    background: "linear-gradient(90deg, #10b981 0%, #059669 50%, #2563eb 100%)",
                  }}
                />

                <button
                  onClick={() => {
                    setStep("credentials")
                    setOtp("")
                  }}
                  className="inline-flex items-center gap-1.5 text-slate-500 hover:text-slate-900 text-[11px] font-semibold transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to credentials
                </button>

                <div className="text-center">
                  <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center mb-2.5 shadow-md shadow-emerald-500/20 mx-auto">
                    <Shield className="w-5 h-5 text-white" />
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900">Verify Login OTP</h3>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Enter the 6-digit code sent to{" "}
                    <span className="font-semibold text-slate-800">
                      {userPhone.slice(0, 7)}****{userPhone.slice(-2)}
                    </span>
                  </p>
                </div>

                <form onSubmit={handleOtpSubmit} className="space-y-3.5">
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      inputMode="numeric"
                      value={otp}
                      onChange={(e) => handleOtpChange(e.target.value)}
                      placeholder="000000"
                      maxLength={OTP_LENGTH}
                      className="w-full pl-10 pr-4 py-3 bg-[#f8fbff] border border-slate-200 rounded-xl text-slate-900 placeholder-slate-300 focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 outline-none transition-all text-center text-lg font-extrabold tracking-[0.35em]"
                      required
                      autoFocus
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading || otp.length !== OTP_LENGTH}
                    className="w-full py-2.5 rounded-xl text-white font-bold text-[13px] shadow-md flex items-center justify-center gap-2 disabled:opacity-50"
                    style={{ background: "linear-gradient(135deg, #059669 0%, #0d9488 100%)" }}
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

                  <div className="text-center pt-1">
                    {resendTimer > 0 ? (
                      <p className="text-[11px] text-slate-400 font-medium">
                        Resend code in <span className="font-semibold text-slate-700">{resendTimer}s</span>
                      </p>
                    ) : (
                      <button
                        type="button"
                        onClick={handleResendOtp}
                        disabled={loading}
                        className="inline-flex items-center gap-1.5 text-blue-600 font-semibold text-[11px] hover:underline"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Resend OTP Code
                      </button>
                    )}
                  </div>
                </form>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* Detailed Pearl-Glass Bottom Taskbar */}
      <footer className="relative z-10 max-w-6xl w-full mx-auto bg-white/95 backdrop-blur-2xl rounded-[20px] border border-white shadow-[0_10px_32px_rgba(15,40,90,0.08)] px-4 sm:px-5 py-2.5 overflow-hidden">
        <div
          className="absolute top-0 left-0 right-0 h-[2px]"
          style={{
            background: "linear-gradient(90deg, #10b981 0%, #2563eb 52%, #071e4e 100%)",
          }}
        />
        <div className="flex flex-wrap items-center justify-between gap-2.5 text-[11px] text-slate-600">
          {/* Left: System Heartbeat, Suite Version & Builder */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-700 text-[10px] font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Services Online
            </span>
            <span className="font-semibold text-slate-700">
              © 2026 Alpha Energy Ultra Suite
            </span>
            <span className="hidden md:inline text-slate-300">·</span>
            <span className="hidden md:inline text-[10px] text-slate-500 font-medium">
              Developed by <strong className="font-semibold text-slate-700">Jimhawkins Korir</strong>
            </span>
          </div>

          {/* Center: 24/7 Support Contact, Sync & Security Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="tel:+254720316175"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50/90 hover:bg-blue-100/80 border border-blue-200/80 text-blue-700 text-[10px] font-bold transition-colors"
            >
              <Headphones className="w-3 h-3 text-blue-600" />
              Support: +254 720 316 175
            </a>
            <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-50 border border-slate-200/80 text-slate-600 text-[10px] font-semibold">
              <Wifi className="w-3 h-3 text-emerald-600" />
              M-Pesa C2B &amp; Supabase Live
            </span>
            <span className="hidden xl:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-50 border border-slate-200/80 text-slate-600 text-[10px] font-semibold">
              <ShieldCheck className="w-3 h-3 text-indigo-600" />
              EPRA &amp; KRA SSL
            </span>
          </div>

          {/* Right: Live Date & Nairobi EAT Clock Widget */}
          <div className="flex items-center gap-2 ml-auto sm:ml-0 px-3 py-1 rounded-full bg-[#f4f8ff] border border-slate-200/90 text-[10px]">
            <span className="inline-flex items-center gap-1 text-slate-600 font-semibold">
              <Calendar className="w-3 h-3 text-blue-600" />
              {todayLabel || "Kenya EAT"}
            </span>
            <span className="text-slate-300">|</span>
            <span className="inline-flex items-center gap-1 font-mono font-bold text-slate-900">
              <Clock className="w-3 h-3 text-emerald-600" />
              {clock || "--:--:--"} EAT
            </span>
          </div>
        </div>
      </footer>

      {/* SuperAdmin Override Modal */}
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
              className="bg-white rounded-[22px] p-5 w-full max-w-sm shadow-2xl border border-white"
            >
              <div className="flex items-center gap-2.5 mb-2.5 text-rose-600">
                <Shield className="w-5 h-5" />
                <h3 className="font-extrabold text-sm text-slate-900">SuperAdmin Override</h3>
              </div>
              <p className="text-[11px] text-slate-500 mb-3.5">
                Toggle OTP requirement. Current status:
                <span className="font-bold ml-1 text-slate-800">
                  {typeof window !== "undefined" && localStorage.getItem("otp_enabled") === "true"
                    ? "ON"
                    : "OFF"}
                </span>
              </p>
              <form onSubmit={handleSuperAdminSubmit} className="space-y-3">
                <input
                  type="text"
                  placeholder="Superadmin Username"
                  value={superAdminCreds.username}
                  onChange={(e) => setSuperAdminCreds({ ...superAdminCreds, username: e.target.value })}
                  className="w-full px-3.5 py-2 bg-[#f8fbff] border border-slate-200 rounded-xl text-[13px] outline-none focus:border-blue-500"
                  required
                />
                <input
                  type="password"
                  placeholder="Superadmin Password"
                  value={superAdminCreds.password}
                  onChange={(e) => setSuperAdminCreds({ ...superAdminCreds, password: e.target.value })}
                  className="w-full px-3.5 py-2 bg-[#f8fbff] border border-slate-200 rounded-xl text-[13px] outline-none focus:border-blue-500"
                  required
                />
                <div className="flex gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowSuperAdminModal(false)}
                    className="flex-1 py-2 text-xs text-slate-600 font-semibold hover:bg-slate-100 rounded-xl transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2 text-xs text-white bg-gradient-to-r from-rose-600 to-red-600 rounded-xl font-bold shadow-sm transition-opacity hover:opacity-95"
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
