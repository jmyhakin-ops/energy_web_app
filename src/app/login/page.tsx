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
  Gauge,
  AlertCircle,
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
    scheduleNote: string
  }
> = {
  forecourt: {
    id: "forecourt",
    title: "Forecourt",
    sub: "Dispenser & POS",
    badge: "EPRA Pump Control",
    gradient: "linear-gradient(135deg, #059669 0%, #0d9488 52%, #071b45 100%)",
    activeCls: "bg-emerald-600 text-white shadow-md",
    scheduleNote: "Day (06:00–18:00) & Night (18:00–06:00) Shifts · Live C2B Linking",
  },
  admin: {
    id: "admin",
    title: "Station",
    sub: "Manager Desk",
    badge: "Station Admin",
    gradient: "linear-gradient(135deg, #2563eb 0%, #0284c7 52%, #071b45 100%)",
    activeCls: "bg-blue-600 text-white shadow-md",
    scheduleNote: "Stock Dip Variance · Attendant Shift Gate · Payroll & Accounting",
  },
  executive: {
    id: "executive",
    title: "Executive",
    sub: "Multi-Station",
    badge: "HQ Intelligence",
    gradient: "linear-gradient(135deg, #071b45 0%, #2563eb 55%, #10b981 100%)",
    activeCls: "bg-indigo-600 text-white shadow-md",
    scheduleNote: "All Branches Consolidated · Real-Time M-Pesa & KRA Reporting",
  },
}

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
      className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shadow-[0_10px_28px_rgba(16,185,129,0.28)] border border-white/80 shrink-0 transition-transform active:scale-95"
      style={{ background: gradient }}
      title="Alpha Energy Crest"
    >
      <Fuel className="w-6 h-6 text-white" />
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
  const [clickCount, setClickCount] = useState(0)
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
        toast.success("✅ Login Successful!", "Welcome to Alpha Energy")
        router.push("/dashboard")
      } else {
        toast.error("❌ " + (result.error || "Invalid OTP"), "Please try again")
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
      toast.success("✅ New OTP Sent!", result.message)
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
      className="min-h-screen relative overflow-hidden flex flex-col justify-between p-4 sm:p-7 text-slate-800"
      style={{
        background: "linear-gradient(155deg, #eaf3ff 0%, #f5f9ff 42%, #ffffff 74%, #ecfdf5 100%)",
      }}
    >
      {/* Light Pearl-Aurora Dot Grid & Luminous Orbs */}
      <div
        className="absolute inset-0 opacity-[0.35] pointer-events-none"
        style={{
          backgroundImage: "radial-gradient(circle, #cbd5e1 1px, transparent 1px)",
          backgroundSize: "20px 20px",
        }}
      />
      <div className="absolute -top-36 -left-32 w-[460px] h-[460px] rounded-full bg-blue-300/25 blur-3xl pointer-events-none" />
      <div className="absolute top-1/4 -right-36 w-[440px] h-[440px] rounded-full bg-emerald-300/25 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 left-1/3 w-[380px] h-[380px] rounded-full bg-cyan-200/25 blur-3xl pointer-events-none" />

      {/* Top Floating Pearl-White Navbar with Signature Emerald -> Navy -> Cobalt Aurora Ribbon Wave */}
      <header className="relative z-10 max-w-6xl w-full mx-auto bg-white/95 backdrop-blur-xl rounded-[22px] border border-white shadow-[0_10px_34px_rgba(15,40,90,0.10)] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 overflow-hidden">
        <div
          className="absolute inset-0 overflow-hidden rounded-[22px] pointer-events-none select-none"
          aria-hidden="true"
        >
          <div
            className="absolute inset-0 opacity-[0.20]"
            style={{
              backgroundImage: "radial-gradient(circle, #94a3b8 1px, transparent 1px)",
              backgroundSize: "12px 12px",
            }}
          />
          <svg className="absolute inset-0 w-full h-full" viewBox="0 0 1440 80" preserveAspectRatio="none">
            <defs>
              <linearGradient id="loginNavAuroraTop" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#16a34a" />
                <stop offset="12%" stopColor="#047857" />
                <stop offset="30%" stopColor="#071e4e" />
                <stop offset="56%" stopColor="#082864" />
                <stop offset="78%" stopColor="#10b981" />
                <stop offset="93%" stopColor="#4ade80" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#4ade80" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="loginNavAuroraGlow" x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#22c55e" stopOpacity="0.92" />
                <stop offset="48%" stopColor="#0284c7" stopOpacity="0.6" />
                <stop offset="100%" stopColor="#22c55e" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d="M0,0 L1320,0 C1180,14 980,26 830,13 C670,-1 520,24 310,13 C120,3 65,45 48,80 L0,80 Z"
              fill="url(#loginNavAuroraTop)"
            />
            <path
              d="M0,55 C24,25 76,6 185,12 C105,20 75,52 56,80 L0,80 Z"
              fill="url(#loginNavAuroraGlow)"
            />
          </svg>
        </div>

        <div className="relative z-10 flex items-center gap-3 pl-2 sm:pl-4">
          <PearlEnergyCrest gradient={activeDesk.gradient} onClick={handleSecretClick} />
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-[0.16em] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                Intelligent Forecourt Suite
              </span>
              <span className="hidden md:inline-flex items-center gap-1 text-[10px] font-bold text-slate-500">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> Cloud Live
              </span>
            </div>
            <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight mt-0.5">
              ALPHA ENERGY FORECOURT
            </h1>
          </div>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2.5">
          <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#f3f7fd] border border-slate-200/90 text-xs font-mono font-bold text-slate-700">
            <Clock className="w-3.5 h-3.5 text-blue-600" />
            {clock || "--:--:--"} EAT
          </span>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-sm transition"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-emerald-300" /> Station Overview
          </Link>
        </div>
      </header>

      {/* Main Split Pearl Intelligence Workspace */}
      <main className="relative z-10 max-w-6xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-7 items-center my-6 sm:my-8">
        {/* Left Column: Multi-Station Ultra Overview & Live Preview Card */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="lg:col-span-7 space-y-5"
        >
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/95 border border-blue-200/80 shadow-sm text-blue-700 text-xs font-extrabold">
              <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
              Enterprise Multi-Station Control · M-Pesa C2B &amp; EPRA Ready
            </div>
            <h2 className="text-3xl sm:text-5xl font-black tracking-tight text-slate-900 leading-[1.08]">
              Run Every Forecourt with{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-600 via-blue-600 to-indigo-600">
                Precision &amp; Speed
              </span>
            </h2>
            <p className="text-slate-600 text-sm sm:text-base max-w-xl leading-relaxed">
              Unified operations for <strong className="text-emerald-700">M-Pesa STK &amp; Live Till Linking</strong>,{" "}
              <strong className="text-blue-700">EPRA Shift Metering</strong>, tank dip tracking, credit fleet billing,
              and KRA-ready payroll across all stations.
            </p>
          </div>

          {/* Pearl Forecourt System Intelligence Preview Card */}
          <div className="bg-white/92 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_12px_36px_rgba(20,50,120,0.08)] p-4 sm:p-5 space-y-3.5 max-w-xl">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100">
                  <Gauge className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-black text-slate-900">Active Forecourt Operations Preview</p>
                  <p className="text-[11px] text-slate-500 font-medium">{activeDesk.scheduleNote}</p>
                </div>
              </div>
              <span className="px-3 py-1 rounded-full text-[10px] font-black border bg-emerald-100/90 text-emerald-800 border-emerald-200">
                {todayLabel || "Live EAT Sync"}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {[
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
              ].map((feat) => {
                const FIcon = feat.icon
                return (
                  <div
                    key={feat.title}
                    className="p-3 rounded-2xl bg-[#f8fbff] border border-slate-200/75 hover:border-blue-200 transition-colors"
                  >
                    <div
                      className={`w-7 h-7 rounded-lg border flex items-center justify-center mb-1.5 ${feat.tone}`}
                    >
                      <FIcon className="w-3.5 h-3.5" />
                    </div>
                    <p className="text-[11px] font-black text-slate-800">{feat.title}</p>
                    <p className="text-[10px] text-slate-500 mt-0.5 leading-snug">{feat.desc}</p>
                  </div>
                )
              })}
            </div>
          </div>
        </motion.div>

        {/* Right Column: Crystal Frosted Pearl Sign-In Card */}
        <div className="lg:col-span-5">
          <AnimatePresence mode="wait">
            {step === "credentials" && (
              <motion.div
                key="credentials"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0, transition: { duration: 0.45 } }}
                exit={{ opacity: 0, x: -30, transition: { duration: 0.2 } }}
                className="relative bg-white/95 backdrop-blur-2xl rounded-[30px] shadow-[0_24px_70px_rgba(15,40,90,0.12)] border border-white p-6 sm:p-8 space-y-5 overflow-hidden"
              >
                {/* Thin Emerald -> Navy -> Cobalt Aurora Top Curve Accent */}
                <div
                  className="absolute top-0 left-0 right-0 h-1.5"
                  style={{
                    background: "linear-gradient(90deg, #16a34a 0%, #071e4e 50%, #2563eb 82%, #10b981 100%)",
                  }}
                />

                {/* Card Header */}
                <div className="flex items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-3">
                    <div
                      onClick={handleSecretClick}
                      className="w-11 h-11 rounded-2xl flex items-center justify-center text-white shadow-md cursor-pointer transition-transform active:scale-95"
                      style={{ background: activeDesk.gradient }}
                    >
                      <ShieldCheck className="w-6 h-6 text-amber-300" />
                    </div>
                    <div>
                      <h3 className="text-lg font-black text-slate-900">Station &amp; Admin Sign In</h3>
                      <p className="text-xs text-slate-500 font-medium">Select workspace &amp; authenticate</p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black">
                    v3.7 Ultra
                  </span>
                </div>

                {/* Interactive Workspace Entry Selector */}
                <div className="bg-[#f4f8ff] p-2 rounded-2xl border border-slate-200/80 space-y-1.5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 px-1 block">
                    Enter Console As
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(Object.values(DESK_MODES) as typeof DESK_MODES[DeskMode][]).map((opt) => {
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
                          <div className="flex items-center gap-1 text-[11px] font-black">
                            <Icon className="w-3 h-3" />
                            <span>{opt.title}</span>
                          </div>
                          <span
                            className={`text-[9px] font-semibold block truncate ${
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

                {/* Inline Error Alert Banner (shows Manager Lockout / Invalid Password clearly) */}
                {formError && (
                  <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{formError}</span>
                  </div>
                )}

                <form onSubmit={handleCredentialsSubmit} className="space-y-4">
                  <div>
                    <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                      Username or Email
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={formData.username}
                        onChange={(e) => {
                          setFormError(null)
                          setFormData({ ...formData, username: e.target.value })
                        }}
                        placeholder="e.g. manager, admin, supervisor"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-[#f8fbff] text-sm font-semibold text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                        autoComplete="username"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                        Password
                      </label>
                      {capsLock && (
                        <span className="text-[10px] font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                          Caps Lock ON
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? "text" : "password"}
                        value={formData.password}
                        onChange={(e) => {
                          setFormError(null)
                          setFormData({ ...formData, password: e.target.value })
                        }}
                        onKeyUp={(e) => setCapsLock(e.getModifierState("CapsLock"))}
                        placeholder="Enter your password"
                        className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 bg-[#f8fbff] text-sm font-semibold text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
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

                  <div className="flex items-center justify-between text-xs">
                    <label className="flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={formData.remember}
                        onChange={(e) => setFormData({ ...formData, remember: e.target.checked })}
                        className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span className="text-slate-500 font-semibold">Remember session</span>
                    </label>
                    <span className="text-blue-600 font-bold">
                      {activeDesk.badge}
                    </span>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3 rounded-2xl text-white font-black text-sm shadow-[0_10px_28px_rgba(37,99,235,0.28)] hover:opacity-95 active:scale-[0.99] transition flex items-center justify-center gap-2 disabled:opacity-60"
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
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>

                <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span className="flex items-center gap-1.5 font-medium">
                    <Shield className="w-3.5 h-3.5 text-emerald-600" />
                    Enterprise Encryption
                  </span>
                  <span className="font-bold text-slate-600">Support: +254 720 316 175</span>
                </div>
              </motion.div>
            )}

            {/* Step 2: OTP Verification (Matching Pearl Crystal Card) */}
            {step === "otp" && (
              <motion.div
                key="otp"
                initial={{ opacity: 0, x: 30 }}
                animate={{ opacity: 1, x: 0, transition: { duration: 0.35 } }}
                exit={{ opacity: 0, x: -30, transition: { duration: 0.2 } }}
                className="relative bg-white/95 backdrop-blur-2xl rounded-[30px] shadow-[0_24px_70px_rgba(15,40,90,0.12)] border border-white p-6 sm:p-8 space-y-5 overflow-hidden"
              >
                <div
                  className="absolute top-0 left-0 right-0 h-1.5"
                  style={{
                    background: "linear-gradient(90deg, #10b981 0%, #059669 50%, #2563eb 100%)",
                  }}
                />

                <button
                  onClick={() => {
                    setStep("credentials")
                    setOtp("")
                  }}
                  className="inline-flex items-center gap-1.5 text-slate-500 hover:text-slate-900 text-xs font-bold transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to credentials
                </button>

                <div className="text-center">
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center mb-3 shadow-lg shadow-emerald-500/25 mx-auto">
                    <Shield className="w-7 h-7 text-white" />
                  </div>
                  <h3 className="text-xl font-black text-slate-900">Verify Login OTP</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Enter the 6-digit code sent to{" "}
                    <span className="font-bold text-slate-800">
                      {userPhone.slice(0, 7)}****{userPhone.slice(-2)}
                    </span>
                  </p>
                </div>

                <form onSubmit={handleOtpSubmit} className="space-y-4">
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      inputMode="numeric"
                      value={otp}
                      onChange={(e) => handleOtpChange(e.target.value)}
                      placeholder="000000"
                      maxLength={OTP_LENGTH}
                      className="w-full pl-10 pr-4 py-3.5 bg-[#f8fbff] border border-slate-200 rounded-xl text-slate-900 placeholder-slate-300 focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 outline-none transition-all text-center text-2xl font-black tracking-[0.4em]"
                      required
                      autoFocus
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading || otp.length !== OTP_LENGTH}
                    className="w-full py-3 rounded-2xl text-white font-black text-sm shadow-lg flex items-center justify-center gap-2 disabled:opacity-50"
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
                      <p className="text-xs text-slate-400 font-medium">
                        Resend code in <span className="font-bold text-slate-700">{resendTimer}s</span>
                      </p>
                    ) : (
                      <button
                        type="button"
                        onClick={handleResendOtp}
                        disabled={loading}
                        className="inline-flex items-center gap-1.5 text-blue-600 font-bold text-xs hover:underline"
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

      {/* Executive Bottom Footer */}
      <footer className="relative z-10 max-w-6xl w-full mx-auto flex flex-wrap items-center justify-between text-xs text-slate-500 font-medium gap-2">
        <span>© 2026 Alpha Energy Ultra Suite · Developed by Jimhawkins Korir</span>
        <span>Multi-Station Forecourt Security · Kenya EAT Live Sync</span>
      </footer>

      {/* SuperAdmin Override Modal */}
      <AnimatePresence>
        {showSuperAdminModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-sm p-4"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-[24px] p-6 w-full max-w-sm shadow-2xl border border-white"
            >
              <div className="flex items-center gap-3 mb-3 text-rose-600">
                <Shield className="w-6 h-6" />
                <h3 className="font-black text-lg text-slate-900">SuperAdmin Override</h3>
              </div>
              <p className="text-xs text-slate-500 mb-4">
                Toggle OTP requirement. Current status:
                <span className="font-black ml-1 text-slate-800">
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
                  className="w-full px-4 py-2.5 bg-[#f8fbff] border border-slate-200 rounded-xl text-sm outline-none focus:border-blue-500"
                  required
                />
                <input
                  type="password"
                  placeholder="Superadmin Password"
                  value={superAdminCreds.password}
                  onChange={(e) => setSuperAdminCreds({ ...superAdminCreds, password: e.target.value })}
                  className="w-full px-4 py-2.5 bg-[#f8fbff] border border-slate-200 rounded-xl text-sm outline-none focus:border-blue-500"
                  required
                />
                <div className="flex gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowSuperAdminModal(false)}
                    className="flex-1 py-2.5 text-xs text-slate-600 font-bold hover:bg-slate-100 rounded-xl transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2.5 text-xs text-white bg-gradient-to-r from-rose-600 to-red-600 rounded-xl font-bold shadow-sm transition-opacity hover:opacity-95"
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
