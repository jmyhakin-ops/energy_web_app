"use client"

import { useState } from "react"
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
  AlertCircle,
  Check,
  Cloud,
  Smartphone,
  Gauge,
} from "lucide-react"
import { toast } from "@/components/ui/toast"
import { PosBottomTaskbar } from "@/components/layout/pos-bottom-taskbar"

const OTP_LENGTH = 6

const CAPABILITY_BADGES = [
  { label: "Pump & Tank Inventory", icon: Fuel },
  { label: "M-Pesa C2B & Billing", icon: Smartphone },
  { label: "Secure & Reliable", icon: ShieldCheck },
  { label: "Cloud Backup", icon: Cloud },
]

const HERO_BULLETS = [
  "Fuel & Forecourt Pumps",
  "Safaricom M-Pesa C2B",
  "Shifts, Dips & Refills",
  "Creditors & KRA Payroll",
]

export default function LoginPage() {
  const router = useRouter()
  const [showPassword, setShowPassword] = useState(false)
  const [capsLock, setCapsLock] = useState(false)
  const [loading, setLoading] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [showForgotHelp, setShowForgotHelp] = useState(false)
  const [step, setStep] = useState<"credentials" | "otp">("credentials")
  const [otp, setOtp] = useState("")
  const [userPhone] = useState("")
  const [resendTimer, setResendTimer] = useState(0)
  const [formData, setFormData] = useState({
    username: "",
    password: "",
  })

  // Secret SuperAdmin OTP toggle (5 taps on brand emblem)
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
        toast.success("Login Successful!", "Welcome to AlphaEnergy POS")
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
    if (numericValue.length <= OTP_LENGTH) setOtp(numericValue)
  }

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col justify-between bg-[#071426] text-white relative">
      {/* Main Full-Viewport POS Showcase & Login Workspace */}
      <main className="relative flex-1 flex items-center overflow-hidden">
        {/* Background Modern Petrol Station Artwork on Center-Right with Seamless Left Dark Gradient Blend */}
        <div className="absolute inset-0 pointer-events-none select-none overflow-hidden">
          <img
            src="/petrol-station-bg.png"
            alt="AlphaEnergy Forecourt Station"
            className="hidden md:block absolute right-[12%] lg:right-[18%] top-0 h-full w-[58%] object-cover object-center opacity-90"
          />
          {/* Smooth Gradient Blend Scrim */}
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(90deg, #071426 0%, #071426 28%, rgba(7,20,38,0.68) 46%, rgba(7,20,38,0.18) 68%, rgba(7,20,38,0.88) 92%, #071426 100%)",
            }}
          />

          {/* Signature Emerald & Amber Curved Foreground Ribbon Swoosh (AlphaRetail Style) */}
          <svg
            viewBox="0 0 1440 820"
            preserveAspectRatio="xMidYMid slice"
            className="hidden lg:block absolute inset-0 w-full h-full"
          >
            <defs>
              <linearGradient id="emeraldSwoosh" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#10b981" />
                <stop offset="55%" stopColor="#059669" />
                <stop offset="100%" stopColor="#22c55e" />
              </linearGradient>
              <linearGradient id="goldSwoosh" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#fbbf24" />
                <stop offset="100%" stopColor="#d97706" />
              </linearGradient>
              <path id="ribbonCurvePath" d="M 415 565 Q 690 735 1030 615" />
            </defs>

            {/* Outer Amber Gold Ring Arc */}
            <path
              d="M 555 -30 C 375 215, 360 545, 585 730 C 785 885, 1110 790, 1230 560"
              fill="none"
              stroke="url(#goldSwoosh)"
              strokeWidth="22"
              strokeLinecap="round"
              opacity="0.92"
            />
            {/* Inner Bold Emerald Ribbon Arc */}
            <path
              d="M 595 -40 C 390 225, 395 570, 645 710 C 865 835, 1165 710, 1240 430"
              fill="none"
              stroke="url(#emeraldSwoosh)"
              strokeWidth="36"
              strokeLinecap="round"
              opacity="0.96"
            />
            {/* Highlight Specular Edge */}
            <path
              d="M 595 -40 C 390 225, 395 570, 645 710 C 865 835, 1165 710, 1240 430"
              fill="none"
              stroke="rgba(255,255,255,0.28)"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <text
              fill="#ffffff"
              fontSize="20"
              fontWeight="800"
              letterSpacing="0.5"
              fontFamily="Inter, Segoe UI, sans-serif"
            >
              <textPath href="#ribbonCurvePath" startOffset="12%">
                Fuel Smarter &amp; Grow with AlphaEnergy
              </textPath>
            </text>
          </svg>
        </div>

        {/* Content Container: Fitted Side-by-Side Hero Left + Clean Sign-In Card Right */}
        <div className="relative z-20 max-w-7xl w-full mx-auto px-5 sm:px-8 lg:px-10 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
          {/* LEFT SHOWCASE COLUMN (Zero Metric Cards) */}
          <motion.div
            initial={{ opacity: 0, x: -18 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-6 space-y-5"
          >
            {/* Brand Header Lockup */}
            <div className="flex items-center gap-3.5">
              <button
                type="button"
                onClick={handleSecretClick}
                className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-400 via-emerald-500 to-teal-600 flex items-center justify-center shadow-[0_10px_28px_rgba(16,185,129,0.45)] ring-1 ring-white/30 transition-transform active:scale-95 shrink-0"
                title="AlphaEnergy Enterprise POS"
              >
                <Fuel className="w-8 h-8 text-[#041527]" strokeWidth={2.5} />
              </button>
              <div>
                <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white leading-none">
                  Alpha<span className="text-emerald-400">Energy</span>
                </h1>
                <p className="text-[11px] sm:text-xs font-extrabold tracking-[0.18em] text-slate-300 uppercase mt-1">
                  ENTERPRISE FUEL POS SYSTEM
                </p>
              </div>
            </div>

            {/* Bold Main Headline */}
            <div className="space-y-3 max-w-md">
              <h2 className="text-2xl sm:text-3xl lg:text-[34px] font-black tracking-tight text-white leading-[1.15]">
                Everything You Need
                <br />
                to Run Your Stations.
              </h2>

              <ul className="space-y-2 pt-1">
                {HERO_BULLETS.map((bullet) => (
                  <li key={bullet} className="flex items-center gap-2.5 text-sm sm:text-base font-bold text-slate-100">
                    <span className="w-5 h-5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-400 flex items-center justify-center shrink-0">
                      <Check className="w-3.5 h-3.5" strokeWidth={3} />
                    </span>
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Script Glow Tagline */}
            <p
              className="text-2xl sm:text-3xl italic font-semibold text-emerald-400 tracking-wide drop-shadow-[0_0_16px_rgba(16,185,129,0.45)]"
              style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
            >
              Smart Stations...
              <span className="block pl-6 text-emerald-300">Better Tomorrow!</span>
            </p>

            {/* 4 Premium Pill Badges (No Metric Cards) */}
            <div className="flex flex-wrap gap-2.5 max-w-md pt-1">
              {CAPABILITY_BADGES.map((cap) => {
                const Icon = cap.icon
                return (
                  <span
                    key={cap.label}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#0b1b33]/85 backdrop-blur-md border border-white/15 text-xs font-bold text-slate-100 shadow-sm hover:border-emerald-400/50 transition-colors"
                  >
                    <Icon className="w-3.5 h-3.5 text-emerald-400" />
                    {cap.label}
                  </span>
                )
              })}
            </div>
          </motion.div>

          {/* RIGHT CRISP FITTING SIGN-IN CARD */}
          <div className="lg:col-span-6 flex justify-center lg:justify-end">
            <AnimatePresence mode="wait">
              {step === "credentials" && (
                <motion.div
                  key="credentials"
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  transition={{ duration: 0.35 }}
                  className="w-full max-w-[400px] bg-white rounded-[24px] shadow-[0_28px_75px_rgba(0,0,0,0.55)] border border-white p-6 sm:p-7 text-slate-900 space-y-4"
                >
                  {/* Secure Access Mini Header */}
                  <div className="flex items-center gap-3 pb-1">
                    <div className="w-10 h-10 rounded-xl bg-[#0b1f3b] text-white flex items-center justify-center shadow-md shrink-0">
                      <Lock className="w-4 h-4 text-emerald-300" />
                    </div>
                    <div>
                      <p className="text-[10px] font-black uppercase tracking-widest text-emerald-600">
                        SECURE ACCESS
                      </p>
                      <p className="text-xs text-slate-500 font-medium">
                        Sign in to your AlphaEnergy account
                      </p>
                    </div>
                  </div>

                  {/* Welcome Heading */}
                  <div>
                    <h3 className="text-2xl font-black tracking-tight text-slate-900">Welcome back</h3>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">
                      Sign in to continue to <strong className="text-slate-800">AlphaEnergy POS</strong>
                    </p>
                  </div>

                  {/* Error Banner */}
                  {formError && (
                    <div className="flex items-start gap-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <span>{formError}</span>
                    </div>
                  )}

                  {/* Credentials Form */}
                  <form onSubmit={handleCredentialsSubmit} className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-slate-500" />
                        Username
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
                          placeholder="Enter your username"
                          className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm font-medium text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/70 focus:border-emerald-500 transition"
                          autoComplete="username"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 text-slate-500" />
                          Password or PIN
                        </label>
                        {capsLock && (
                          <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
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
                          placeholder="Enter your password or PIN"
                          className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm font-medium text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/70 focus:border-emerald-500 transition"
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

                    <div className="flex items-center justify-between text-xs pt-0.5">
                      <Link
                        href="/"
                        className="text-slate-500 hover:text-slate-800 font-semibold inline-flex items-center gap-1"
                      >
                        <Gauge className="w-3.5 h-3.5 text-emerald-600" /> Platform Tour
                      </Link>
                      <button
                        type="button"
                        onClick={() => setShowForgotHelp((v) => !v)}
                        className="text-blue-700 hover:text-blue-900 font-bold"
                      >
                        Forgot password?
                      </button>
                    </div>

                    {showForgotHelp && (
                      <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-[11px] text-blue-800 font-medium">
                        Contact your Station Manager or Super Admin (+254 720 316 175) to reset your account PIN/password.
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-3 rounded-xl bg-[#0d2240] hover:bg-gradient-to-r hover:from-[#0d2240] hover:to-emerald-700 text-white font-black text-sm shadow-lg shadow-slate-900/20 active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Signing In...
                        </>
                      ) : (
                        <>
                          <ArrowRight className="w-4 h-4" />
                          Sign In
                        </>
                      )}
                    </button>
                  </form>

                  {/* Security Note & Card Footer */}
                  <div className="space-y-3 pt-1">
                    <p className="text-center text-[11px] text-slate-500 font-medium flex items-center justify-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      Your data is protected and secure
                    </p>
                    <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-[10.5px] text-slate-400 font-semibold">
                      <span>© 2026 AlphaEnergy POS v3.8</span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        <span className="text-emerald-700 font-bold">Online</span>
                        <span>|</span>
                        <span>Enterprise Ready</span>
                      </span>
                    </div>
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
                  className="w-full max-w-[400px] bg-white rounded-[24px] shadow-[0_28px_75px_rgba(0,0,0,0.55)] border border-white p-6 sm:p-7 text-slate-900 space-y-4"
                >
                  <button
                    onClick={() => {
                      setStep("credentials")
                      setOtp("")
                    }}
                    className="inline-flex items-center gap-1.5 text-slate-500 hover:text-slate-900 text-xs font-semibold"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Back to credentials
                  </button>

                  <div className="text-center">
                    <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center mb-2.5 shadow-md mx-auto">
                      <Shield className="w-5 h-5 text-white" />
                    </div>
                    <h3 className="text-lg font-black text-slate-900">Verify Login OTP</h3>
                    <p className="text-xs text-slate-500 mt-1">
                      Enter the 6-digit code sent to{" "}
                      <span className="font-semibold text-slate-800">
                        {userPhone ? `${userPhone.slice(0, 7)}****` : "your phone"}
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
                        className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-300 focus:bg-white focus:border-emerald-500 outline-none text-center text-lg font-extrabold tracking-[0.35em]"
                        required
                        autoFocus
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={loading || otp.length !== OTP_LENGTH}
                      className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white font-black text-sm shadow-md flex items-center justify-center gap-2 disabled:opacity-50"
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
                          className="inline-flex items-center gap-1.5 text-blue-600 font-semibold text-xs hover:underline"
                        >
                          <RefreshCw className="w-3.5 h-3.5" /> Resend OTP Code
                        </button>
                      )}
                    </div>
                  </form>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </main>

      {/* Flush AlphaRetail-Style Dark Bottom Taskbar */}
      <PosBottomTaskbar />

      {/* SuperAdmin OTP Override Modal */}
      <AnimatePresence>
        {showSuperAdminModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-[22px] p-5 w-full max-w-sm shadow-2xl border border-white text-slate-900"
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
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-[13px] outline-none focus:border-blue-500"
                  required
                />
                <input
                  type="password"
                  placeholder="Superadmin Password"
                  value={superAdminCreds.password}
                  onChange={(e) => setSuperAdminCreds({ ...superAdminCreds, password: e.target.value })}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-[13px] outline-none focus:border-blue-500"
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
