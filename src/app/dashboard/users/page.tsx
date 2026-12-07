"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import Link from "next/link"
import bcrypt from "bcryptjs"
import {
  Users,
  UserPlus,
  Search,
  Edit,
  Trash2,
  Eye,
  EyeOff,
  Shield,
  ShieldCheck,
  Phone,
  AtSign,
  KeyRound,
  CheckCircle2,
  XCircle,
  Loader2,
  Save,
  RefreshCw,
  UserCheck,
  UserX,
  Building2,
  Wallet,
  CreditCard,
  FileText,
  Calendar,
  Download,
  Printer,
  LayoutGrid,
  Table2,
  Layers,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Lock,
  Unlock,
  Activity,
  Sparkles,
  Fuel,
  BadgeCheck,
  Wand2,
  TrendingUp,
} from "lucide-react"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { UltraHeroCard } from "@/components/ui/ultra-hero-card"
import { UltraModalShell } from "@/components/ui/ultra-modal-shell"
import { toast } from "@/components/ui/toast"
import { formatCurrency, formatDate, getErrorMessage } from "@/lib/utils"
import { supabase, isSupabaseConfigured } from "@/lib/supabase"

// ==================== DOMAIN INTERFACES ====================

interface UserRole {
  role_id: number
  role_name: string
}

interface StationBasic {
  station_id: number
  station_name: string
  station_code: string
}

interface AttendantStationLink {
  id: number
  attendant_id: number
  station_id: number
  station_role: string
  is_primary_station: boolean
  is_active: boolean
  station?: StationBasic | null
}

interface OpenShiftRow {
  pump_shift_id: number
  attendant_id: number
  pump_id: number
  station_id: number
  opening_time: string
  is_closed: boolean
  pump?: { pump_name: string } | null
}

interface SaleRow {
  attendant_id: number | null
  amount: number | null
  total_amount: number | null
  liters_sold: number | null
  created_at?: string | null
}

interface UserRecord {
  user_id: number
  full_name: string
  username: string
  mobile_no: string | null
  role_id: number
  is_active: boolean
  created_at: string
  role?: UserRole | null
  national_id?: string | null
  monthly_salary?: number | null
  bank_name?: string | null
  bank_account?: string | null
  kra_pin?: string | null
  nhif_number?: string | null
  nssf_number?: string | null
  employment_date?: string | null
}

interface UserTelemetry {
  stations: StationBasic[]
  primaryStation: StationBasic | null
  openShift: OpenShiftRow | null
  totalSales: number
  totalLiters: number
  txCount: number
}

interface UserFormPayload {
  full_name: string
  username: string
  password: string
  mobile_no: string
  role_id: number
  is_active: boolean
  national_id: string
  monthly_salary: number
  bank_name: string
  bank_account: string
  kra_pin: string
  nhif_number: string
  nssf_number: string
  employment_date: string
  primary_station_id: number | null
}

type StatusFilter = "all" | "active" | "inactive" | "on_shift" | "admins" | "attendants"
type ViewMode = "both" | "cards" | "grid"
type SortKey = "full_name" | "role" | "station" | "salary" | "sales" | "status"

// ==================== CRYPTO & HELPERS ====================

// BCrypt Hash function matching Web Login (/api/login) and Android POS app (BCrypt cost 12)
async function hashPasswordBCrypt(password: string): Promise<string> {
  return bcrypt.hash(password, 12)
}

function getQuickPinFromPhone(phone?: string | null): string | null {
  if (!phone) return null
  const digits = phone.replace(/\D/g, "")
  return digits.length >= 9 ? digits.slice(-4) : null
}

function normalizeKenyanPhone(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ""
  const cleaned = trimmed.replace(/[^0-9+]/g, "")
  if (!cleaned) return ""
  if (cleaned.startsWith("+")) return cleaned
  if (cleaned.startsWith("0")) return "+254" + cleaned.substring(1)
  if (cleaned.startsWith("254")) return "+" + cleaned
  return "+254" + cleaned
}

function getRoleVisuals(roleName?: string | null, roleId?: number) {
  const name = (roleName || "").toLowerCase()
  if (roleId === 1 || name.includes("super")) {
    return {
      bar: "linear-gradient(90deg, #7c3aed 0%, #2563eb 100%)",
      avatar: "linear-gradient(135deg, #4c1d95 0%, #7c3aed 60%, #2563eb 100%)",
      pill: "bg-purple-50 text-purple-700 border-purple-200",
    }
  }
  if (roleId === 2 || name.includes("admin") || name.includes("manager")) {
    return {
      bar: "linear-gradient(90deg, #2563eb 0%, #0284c7 100%)",
      avatar: "linear-gradient(135deg, #071b45 0%, #1d4ed8 60%, #0284c7 100%)",
      pill: "bg-blue-50 text-blue-700 border-blue-200",
    }
  }
  if (name.includes("attendant") || roleId === 3 || roleId === 4) {
    return {
      bar: "linear-gradient(90deg, #10b981 0%, #0d9488 100%)",
      avatar: "linear-gradient(135deg, #042f2e 0%, #059669 60%, #0d9488 100%)",
      pill: "bg-emerald-50 text-emerald-700 border-emerald-200",
    }
  }
  return {
    bar: "linear-gradient(90deg, #f59e0b 0%, #ea580c 100%)",
    avatar: "linear-gradient(135deg, #78350f 0%, #d97706 60%, #ea580c 100%)",
    pill: "bg-amber-50 text-amber-800 border-amber-200",
  }
}

function fmtCompact(n: number): string {
  if (n >= 1_000_000) return `KES ${(n / 1_000_000).toFixed(2)}M`
  if (n >= 1_000) return `KES ${(n / 1_000).toFixed(1)}K`
  return `KES ${Math.round(n || 0)}`
}

// ==================== ADD / EDIT USER MODAL (ULTRA MODAL SHELL) ====================

function UserFormModal({
  user,
  roles,
  stations,
  currentPrimaryStationId,
  onSave,
  onClose,
}: {
  user: UserRecord | null
  roles: UserRole[]
  stations: StationBasic[]
  currentPrimaryStationId: number | null
  onSave: (payload: UserFormPayload) => Promise<void>
  onClose: () => void
}) {
  const isEditing = !!user
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  const [formData, setFormData] = useState<UserFormPayload>({
    full_name: user?.full_name || "",
    username: user?.username || "",
    password: "",
    mobile_no: user?.mobile_no || "",
    role_id: user?.role_id || roles.find((r) => r.role_name.toLowerCase().includes("attendant"))?.role_id || roles[0]?.role_id || 1,
    is_active: user?.is_active ?? true,
    national_id: user?.national_id || "",
    monthly_salary: Number(user?.monthly_salary) || 0,
    bank_name: user?.bank_name || "",
    bank_account: user?.bank_account || "",
    kra_pin: user?.kra_pin || "",
    nhif_number: user?.nhif_number || "",
    nssf_number: user?.nssf_number || "",
    employment_date: user?.employment_date ? String(user.employment_date).slice(0, 10) : "",
    primary_station_id: currentPrimaryStationId ?? null,
  })

  const generateStrongPass = () => {
    const num = Math.floor(1000 + Math.random() * 9000)
    setFormData((prev) => ({ ...prev, password: `AE@${num}` }))
    setShowPassword(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.full_name.trim()) {
      toast.error("Validation Error", "Full name is required")
      return
    }
    const cleanUsername = formData.username.trim().toLowerCase().replace(/\s+/g, "")
    if (!cleanUsername || cleanUsername.length < 2) {
      toast.error("Validation Error", "Valid username is required (min 2 characters)")
      return
    }
    if (!isEditing && formData.password.trim().length < 4) {
      toast.error("Validation Error", "Password must be at least 4 characters")
      return
    }
    if (isEditing && formData.password.trim().length > 0 && formData.password.trim().length < 4) {
      toast.error("Validation Error", "New password must be at least 4 characters")
      return
    }
    const normalizedPhone = normalizeKenyanPhone(formData.mobile_no)
    const phoneDigits = normalizedPhone.replace(/\D/g, "")
    if (!normalizedPhone || phoneDigits.length < 10) {
      toast.error(
        "Invalid Mobile Number",
        "Enter a full mobile phone number (at least 10 digits, e.g. 0712345678). Its last 4 digits act as the Attendant APK Quick PIN."
      )
      return
    }

    setLoading(true)
    try {
      await onSave({
        ...formData,
        full_name: formData.full_name.trim(),
        username: cleanUsername,
        mobile_no: normalizedPhone,
        kra_pin: formData.kra_pin.trim().toUpperCase(),
      })
      onClose()
    } catch (error: unknown) {
      toast.error("Save Failed", getErrorMessage(error, "Failed to save user"))
    } finally {
      setLoading(false)
    }
  }

  const inputCls =
    "w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200/90 bg-[#f8fbff] text-sm font-medium text-slate-800 placeholder-slate-400 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 outline-none transition"

  const plainInputCls =
    "w-full px-3.5 py-2.5 rounded-xl border border-slate-200/90 bg-[#f8fbff] text-sm font-medium text-slate-800 placeholder-slate-400 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 outline-none transition"

  return (
    <UltraModalShell
      open={true}
      onClose={onClose}
      maxWidth="max-w-2xl"
      gradient={
        isEditing
          ? "linear-gradient(135deg, #071b45 0%, #1d4ed8 55%, #0284c7 100%)"
          : "linear-gradient(135deg, #041d29 0%, #059669 52%, #1d4ed8 100%)"
      }
      icon={<Users className="w-5 h-5 text-emerald-300" />}
      title={isEditing ? `Edit Profile · ${user.full_name}` : "Create Staff & POS Account"}
      subtitle={
        isEditing
          ? "Update credentials, role access, station assignment & statutory payroll profile"
          : "Provision staff login, role permissions, station access & payroll details"
      }
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-[11px] font-bold">
          {isEditing ? `@${user.username}` : "New Staff"}
        </span>
      }
      footer={
        <>
          <p className="text-xs text-slate-500 font-medium hidden sm:block">
            Passwords use BCrypt sync with Web &amp; Android POS terminals
          </p>
          <div className="flex items-center gap-2 ml-auto">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" form="user-form" variant="aurora" size="sm" loading={loading}>
              <Save className="w-3.5 h-3.5" />
              {isEditing ? "Save Profile" : "Create Account"}
            </Button>
          </div>
        </>
      }
    >
      <form id="user-form" onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5">
        {/* Section 1: Identity & Access Credentials */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-700">
              <Sparkles className="w-3.5 h-3.5 text-emerald-500" /> Identity &amp; POS Credentials
            </div>
            <button
              type="button"
              onClick={generateStrongPass}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-bold transition"
            >
              <Wand2 className="w-3 h-3" /> Generate Password
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Full Name *</label>
              <div className="relative">
                <UserCheck className="w-4 h-4 text-blue-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={formData.full_name}
                  onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                  placeholder="e.g. Mary Wanjiku"
                  className={inputCls}
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Username *</label>
              <div className="relative">
                <AtSign className="w-4 h-4 text-emerald-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={formData.username}
                  onChange={(e) =>
                    setFormData({ ...formData, username: e.target.value.toLowerCase().replace(/\s+/g, "") })
                  }
                  placeholder="e.g. mary.wanjiku"
                  className={inputCls}
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Password {isEditing ? "(leave blank to keep current)" : "*"}
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? "text" : "password"}
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  placeholder={isEditing ? "••••••••" : "Min 4 characters"}
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200/90 bg-[#f8fbff] text-sm font-medium text-slate-800 placeholder-slate-400 focus:bg-white focus:border-blue-500 outline-none transition"
                  required={!isEditing}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  title={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Mobile Phone *</label>
              <div className="relative">
                <Phone className="w-4 h-4 text-blue-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  value={formData.mobile_no}
                  onChange={(e) => setFormData({ ...formData, mobile_no: e.target.value })}
                  onBlur={() =>
                    setFormData((prev) => ({
                      ...prev,
                      mobile_no: prev.mobile_no ? normalizeKenyanPhone(prev.mobile_no) : "",
                    }))
                  }
                  placeholder="0712345678 or +254712345678"
                  className={inputCls}
                  required
                />
              </div>
              {(() => {
                const pin = getQuickPinFromPhone(normalizeKenyanPhone(formData.mobile_no))
                return pin ? (
                  <p className="text-[11px] font-semibold text-emerald-700 mt-1">
                    Android Quick PIN: <span className="font-bold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">{pin}</span> (last 4 digits)
                  </p>
                ) : (
                  <p className="text-[10.5px] text-slate-400 mt-1">
                    Full 10+ digit phone (e.g. 0712345678); last 4 digits = Attendant Quick PIN
                  </p>
                )
              })()}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">System Role *</label>
              <div className="relative">
                <Shield className="w-4 h-4 text-purple-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <select
                  value={formData.role_id}
                  onChange={(e) => setFormData({ ...formData, role_id: parseInt(e.target.value, 10) })}
                  className={`${inputCls} appearance-none`}
                  required
                >
                  {roles.map((r) => (
                    <option key={r.role_id} value={r.role_id}>
                      {r.role_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Primary Station Branch</label>
              <div className="relative">
                <Building2 className="w-4 h-4 text-emerald-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <select
                  value={formData.primary_station_id ?? ""}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      primary_station_id: e.target.value ? parseInt(e.target.value, 10) : null,
                    })
                  }
                  className={`${inputCls} appearance-none`}
                >
                  <option value="">All / Unassigned</option>
                  {stations.map((st) => (
                    <option key={st.station_id} value={st.station_id}>
                      {st.station_name} ({st.station_code})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Section 2: Statutory & Payroll Profile */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-700">
            <Wallet className="w-3.5 h-3.5" /> Payroll &amp; Statutory Details
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Monthly Salary (KES)</label>
              <input
                type="number"
                min={0}
                step="100"
                value={formData.monthly_salary || ""}
                onChange={(e) => setFormData({ ...formData, monthly_salary: parseFloat(e.target.value) || 0 })}
                placeholder="e.g. 25000"
                className={plainInputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">National ID No.</label>
              <input
                type="text"
                value={formData.national_id}
                onChange={(e) => setFormData({ ...formData, national_id: e.target.value })}
                placeholder="e.g. 34567890"
                className={plainInputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Employment Date</label>
              <input
                type="date"
                value={formData.employment_date}
                onChange={(e) => setFormData({ ...formData, employment_date: e.target.value })}
                className={plainInputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">KRA PIN</label>
              <input
                type="text"
                value={formData.kra_pin}
                onChange={(e) => setFormData({ ...formData, kra_pin: e.target.value.toUpperCase() })}
                placeholder="e.g. A012345678B"
                className={plainInputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">NHIF / SHA Number</label>
              <input
                type="text"
                value={formData.nhif_number}
                onChange={(e) => setFormData({ ...formData, nhif_number: e.target.value })}
                placeholder="Optional"
                className={plainInputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">NSSF Number</label>
              <input
                type="text"
                value={formData.nssf_number}
                onChange={(e) => setFormData({ ...formData, nssf_number: e.target.value })}
                placeholder="Optional"
                className={plainInputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Bank Name</label>
              <input
                type="text"
                value={formData.bank_name}
                onChange={(e) => setFormData({ ...formData, bank_name: e.target.value })}
                placeholder="e.g. KCB / Equity / Coop"
                className={plainInputCls}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Bank Account / M-Pesa Payout No.</label>
              <input
                type="text"
                value={formData.bank_account}
                onChange={(e) => setFormData({ ...formData, bank_account: e.target.value })}
                placeholder="Account number"
                className={plainInputCls}
              />
            </div>
          </div>
        </div>

        {/* Section 3: Account Access Lock Switch */}
        <label
          className={`flex items-center justify-between p-4 rounded-2xl border cursor-pointer transition ${
            formData.is_active
              ? "bg-emerald-50/75 border-emerald-200"
              : "bg-rose-50/75 border-rose-200"
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                formData.is_active ? "bg-emerald-500 text-white" : "bg-rose-500 text-white"
              }`}
            >
              {formData.is_active ? <Unlock className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">
                {formData.is_active ? "Active Login Access Enabled" : "Account Access Locked"}
              </p>
              <p className="text-xs text-slate-500">
                Controls access to Web Dashboard &amp; Android POS mobile terminal
              </p>
            </div>
          </div>
          <input
            type="checkbox"
            checked={formData.is_active}
            onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
            className="w-5 h-5 accent-emerald-600 rounded"
          />
        </label>
      </form>
    </UltraModalShell>
  )
}

// ==================== INSPECT USER MODAL (ULTRA MODAL SHELL) ====================

function ViewUserModal({
  user,
  roleName,
  telemetry,
  onEdit,
  onToggleLock,
  onClose,
}: {
  user: UserRecord
  roleName: string
  telemetry: UserTelemetry
  onEdit: () => void
  onToggleLock: () => void
  onClose: () => void
}) {
  const rv = getRoleVisuals(roleName, user.role_id)

  return (
    <UltraModalShell
      open={true}
      onClose={onClose}
      maxWidth="max-w-3xl"
      gradient={
        user.is_active
          ? "linear-gradient(135deg, #071b45 0%, #1d4ed8 55%, #059669 100%)"
          : "linear-gradient(135deg, #334155 0%, #475569 55%, #0f172a 100%)"
      }
      icon={<Users className="w-5 h-5 text-emerald-300" />}
      title={user.full_name}
      subtitle={`@${user.username} · ${roleName} · Staff ID #${user.user_id}`}
      badge={
        <span
          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
            user.is_active
              ? "bg-emerald-400/20 border-emerald-300/40 text-emerald-100"
              : "bg-rose-400/20 border-rose-300/40 text-rose-100"
          }`}
        >
          {user.is_active ? "Active Access" : "Locked"}
        </span>
      }
      footer={
        <>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={onToggleLock}>
              {user.is_active ? <Lock className="w-3.5 h-3.5 text-rose-600" /> : <Unlock className="w-3.5 h-3.5 text-emerald-600" />}
              {user.is_active ? "Lock Access" : "Unlock Access"}
            </Button>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <Button variant="outline" size="sm" onClick={onClose}>
              Close
            </Button>
            <Button variant="aurora" size="sm" onClick={onEdit}>
              <Edit className="w-3.5 h-3.5" /> Edit Profile
            </Button>
          </div>
        </>
      }
    >
      <div className="p-5 sm:p-6 space-y-5">
        {/* Top Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-blue-50/80 border border-blue-200/70 p-3.5 text-center">
            <p className="text-[11px] font-semibold text-blue-700">Total Sales Handled</p>
            <p className="text-base sm:text-lg font-extrabold text-slate-900 mt-0.5">{fmtCompact(telemetry.totalSales)}</p>
          </div>
          <div className="rounded-2xl bg-emerald-50/80 border border-emerald-200/70 p-3.5 text-center">
            <p className="text-[11px] font-semibold text-emerald-700">Liters Dispensed</p>
            <p className="text-base sm:text-lg font-extrabold text-slate-900 mt-0.5">
              {telemetry.totalLiters.toLocaleString(undefined, { maximumFractionDigits: 1 })} L
            </p>
          </div>
          <div className="rounded-2xl bg-purple-50/80 border border-purple-200/70 p-3.5 text-center">
            <p className="text-[11px] font-semibold text-purple-700">Transactions</p>
            <p className="text-base sm:text-lg font-extrabold text-slate-900 mt-0.5">{telemetry.txCount.toLocaleString()}</p>
          </div>
          <div className="rounded-2xl bg-amber-50/80 border border-amber-200/70 p-3.5 text-center">
            <p className="text-[11px] font-semibold text-amber-800">Monthly Salary</p>
            <p className="text-base sm:text-lg font-extrabold text-slate-900 mt-0.5">
              {formatCurrency(Number(user.monthly_salary) || 0)}
            </p>
          </div>
        </div>

        {/* Account & Live Operational Card */}
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2.5 shadow-sm">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <BadgeCheck className="w-3.5 h-3.5 text-blue-600" /> Account &amp; Contact
            </h4>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Username</span>
                <span className="font-bold text-slate-800">@{user.username}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Mobile</span>
                <span className="font-bold text-slate-800">{user.mobile_no || "—"}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Android Quick PIN</span>
                <span className="font-bold text-emerald-700">
                  {getQuickPinFromPhone(user.mobile_no) || "Uses 4-digit password / update phone"}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 items-center">
                <span className="text-slate-500">Role</span>
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${rv.pill}`}>
                  {roleName}
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-500">Created</span>
                <span className="font-semibold text-slate-700">{user.created_at ? formatDate(user.created_at) : "—"}</span>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2.5 shadow-sm">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-emerald-600" /> Stations &amp; Live Shift
            </h4>
            {telemetry.openShift ? (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs">
                <p className="font-bold text-emerald-800 flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-emerald-600 animate-pulse" />
                  Live Shift Active — {telemetry.openShift.pump?.pump_name || `Pump #${telemetry.openShift.pump_id}`}
                </p>
                <p className="text-[11px] text-emerald-700 mt-0.5">
                  Opened {new Date(telemetry.openShift.opening_time).toLocaleString()}
                </p>
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
                No active pump shift right now
              </div>
            )}

            <div>
              <p className="text-[11px] font-semibold text-slate-500 mb-1.5">Assigned Stations ({telemetry.stations.length})</p>
              {telemetry.stations.length === 0 ? (
                <p className="text-xs text-slate-400 italic">No station assignments recorded yet.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {telemetry.stations.map((st) => (
                    <span
                      key={st.station_id}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-semibold"
                    >
                      <Building2 className="w-3 h-3" /> {st.station_name}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Statutory & Banking Details */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3 shadow-sm">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <CreditCard className="w-3.5 h-3.5 text-amber-600" /> Statutory &amp; Banking Profile
          </h4>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-2.5 rounded-xl bg-[#f8fbff] border border-slate-200/60">
              <p className="text-[10px] text-slate-400 font-semibold">National ID</p>
              <p className="font-bold text-slate-800 mt-0.5">{user.national_id || "—"}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-[#f8fbff] border border-slate-200/60">
              <p className="text-[10px] text-slate-400 font-semibold">KRA PIN</p>
              <p className="font-bold text-slate-800 mt-0.5">{user.kra_pin || "—"}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-[#f8fbff] border border-slate-200/60">
              <p className="text-[10px] text-slate-400 font-semibold">Employment Date</p>
              <p className="font-bold text-slate-800 mt-0.5">{user.employment_date ? formatDate(user.employment_date) : "—"}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-[#f8fbff] border border-slate-200/60">
              <p className="text-[10px] text-slate-400 font-semibold">NHIF / SHA No</p>
              <p className="font-bold text-slate-800 mt-0.5">{user.nhif_number || "—"}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-[#f8fbff] border border-slate-200/60">
              <p className="text-[10px] text-slate-400 font-semibold">NSSF No</p>
              <p className="font-bold text-slate-800 mt-0.5">{user.nssf_number || "—"}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-[#f8fbff] border border-slate-200/60">
              <p className="text-[10px] text-slate-400 font-semibold">Bank &amp; Account</p>
              <p className="font-bold text-slate-800 mt-0.5 truncate">
                {user.bank_name || user.bank_account
                  ? `${user.bank_name || "Bank"} · ${user.bank_account || "—"}`
                  : "—"}
              </p>
            </div>
          </div>
        </div>
      </div>
    </UltraModalShell>
  )
}

// ==================== ULTRA STAFF CARD ====================

function UltraUserCard({
  user,
  roleName,
  telemetry,
  onToggleStatus,
  onView,
  onEdit,
  onDelete,
}: {
  user: UserRecord
  roleName: string
  telemetry: UserTelemetry
  onToggleStatus: () => void
  onView: () => void
  onEdit: () => void
  onDelete: () => void
}) {
  const rv = getRoleVisuals(roleName, user.role_id)
  const initial = user.full_name?.trim()?.charAt(0)?.toUpperCase() || "U"

  return (
    <div className="group bg-white/95 backdrop-blur-xl rounded-[22px] border border-white shadow-[0_4px_24px_rgba(20,50,120,0.06),0_1px_3px_rgba(0,0,0,0.03)] hover:shadow-[0_14px_36px_rgba(20,50,120,0.13)] hover:-translate-y-0.5 transition-all duration-200 overflow-hidden flex flex-col justify-between">
      <div className="h-1 w-full" style={{ background: rv.bar }} />

      <div className="p-4 sm:p-5 space-y-3.5">
        {/* Header */}
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative shrink-0">
              <div
                className="w-11 h-11 rounded-2xl flex items-center justify-center text-white font-bold text-base shadow-md"
                style={{ background: rv.avatar }}
              >
                {initial}
              </div>
              {telemetry.openShift && (
                <span
                  className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-white animate-pulse"
                  title="Currently Live on Shift"
                />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm sm:text-base text-slate-900 truncate">{user.full_name}</h3>
              <p className="text-xs text-slate-500 truncate mt-0.5">
                @{user.username} {user.mobile_no ? `· ${user.mobile_no}` : ""}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleStatus}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition shrink-0 ${
              user.is_active
                ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                : "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100"
            }`}
            title={user.is_active ? "Click to lock user access" : "Click to activate user access"}
          >
            {user.is_active ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
            {user.is_active ? "Active" : "Locked"}
          </button>
        </div>

        {/* Role & Station Ribbon */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${rv.pill}`}>
            <Shield className="w-3 h-3" />
            {roleName}
          </span>
          {telemetry.openShift ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
              <Fuel className="w-3 h-3 text-emerald-600" />
              Live · {telemetry.openShift.pump?.pump_name || "On Shift"}
            </span>
          ) : telemetry.primaryStation ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[10px] font-semibold truncate max-w-[160px]">
              <Building2 className="w-3 h-3 text-blue-600 shrink-0" />
              {telemetry.primaryStation.station_name}
            </span>
          ) : (
            <span className="text-[10px] text-slate-400 font-medium">Unassigned</span>
          )}
        </div>

        {/* 4 Telemetry Micro Tiles */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="p-2.5 rounded-xl bg-[#f8faff] border border-slate-100 text-center">
            <p className="text-[10px] text-slate-400 font-semibold">Stations</p>
            <p className="text-xs font-bold text-slate-800 mt-0.5">{telemetry.stations.length || 0}</p>
          </div>
          <div className="p-2.5 rounded-xl bg-amber-50/60 border border-amber-100 text-center">
            <p className="text-[10px] text-amber-700 font-semibold">Salary</p>
            <p className="text-xs font-bold text-amber-900 mt-0.5 truncate">
              {user.monthly_salary ? fmtCompact(user.monthly_salary) : "—"}
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-blue-50/70 border border-blue-100 text-center">
            <p className="text-[10px] text-blue-600 font-semibold">Sales</p>
            <p className="text-xs font-bold text-blue-900 mt-0.5 truncate">{fmtCompact(telemetry.totalSales)}</p>
          </div>
          <div className="p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-100 text-center">
            <p className="text-[10px] text-emerald-700 font-semibold">Liters</p>
            <p className="text-xs font-bold text-emerald-900 mt-0.5 truncate">
              {telemetry.totalLiters >= 1000
                ? `${(telemetry.totalLiters / 1000).toFixed(1)}K L`
                : `${Math.round(telemetry.totalLiters)} L`}
            </p>
          </div>
        </div>

        {/* Statutory / Action Strip */}
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
          <div className="flex items-center gap-1.5 text-[10px] text-slate-500 min-w-0 truncate">
            {user.national_id && (
              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-semibold">
                ID {user.national_id}
              </span>
            )}
            {user.kra_pin && (
              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-semibold">
                {user.kra_pin}
              </span>
            )}
            {!user.national_id && !user.kra_pin && (
              <span className="text-slate-400">ID #{user.user_id}</span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onView}
              className="p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
              title="Inspect User Profile"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onEdit}
              className="p-2 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-600 transition"
              title="Edit User"
            >
              <Edit className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              className="p-2 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 transition"
              title="Delete User"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ==================== MAIN EXECUTIVE USERS PAGE ====================

export default function UsersPage() {
  const [users, setUsers] = useState<UserRecord[]>([])
  const [roles, setRoles] = useState<UserRole[]>([])
  const [stations, setStations] = useState<StationBasic[]>([])
  const [assignments, setAssignments] = useState<AttendantStationLink[]>([])
  const [openShifts, setOpenShifts] = useState<OpenShiftRow[]>([])
  const [sales, setSales] = useState<SaleRow[]>([])

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [bulkUpdating, setBulkUpdating] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all")
  const [selectedRoleId, setSelectedRoleId] = useState<string>("all")
  const [selectedStationId, setSelectedStationId] = useState<string>("all")
  const [viewMode, setViewMode] = useState<ViewMode>("both")
  const [sortKey, setSortKey] = useState<SortKey>("full_name")
  const [sortAsc, setSortAsc] = useState(true)
  const [currentPage, setCurrentPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(10)

  const [showFormModal, setShowFormModal] = useState(false)
  const [showViewModal, setShowViewModal] = useState(false)
  const [selectedUser, setSelectedUser] = useState<UserRecord | null>(null)

  const fetchData = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true)
    else setLoading(true)

    try {
      if (!isSupabaseConfigured() || !supabase) {
        toast.error("Database not configured", "Please configure Supabase credentials")
        setUsers([])
        return
      }

      const [rolesRes, usersRes, stationsRes, assignRes, shiftsRes, salesRes] = await Promise.all([
        supabase.from("user_roles").select("role_id, role_name").order("role_id"),
        supabase.from("users_new").select("*, role:user_roles(role_id, role_name)").order("full_name"),
        supabase.from("stations").select("station_id, station_name, station_code").eq("is_active", true).order("station_name"),
        supabase
          .from("attendant_stations")
          .select("id, attendant_id, station_id, station_role, is_primary_station, is_active, station:stations(station_id, station_name, station_code)")
          .eq("is_active", true),
        supabase
          .from("pump_shifts")
          .select("pump_shift_id, attendant_id, pump_id, station_id, opening_time, is_closed, pump:pumps(pump_name)")
          .eq("is_closed", false),
        supabase.from("sales").select("attendant_id, amount, total_amount, liters_sold, created_at").limit(10000),
      ])

      if (rolesRes.error) throw rolesRes.error
      if (usersRes.error) throw usersRes.error

      setRoles((rolesRes.data || []) as UserRole[])

      const normalizedUsers = (usersRes.data || []).map((u: any) => ({
        ...u,
        role: Array.isArray(u.role) ? u.role[0] : u.role,
      })) as UserRecord[]
      setUsers(normalizedUsers)

      setStations((stationsRes.data || []) as StationBasic[])

      const normalizedAssign = (assignRes.data || []).map((a: any) => ({
        ...a,
        station: Array.isArray(a.station) ? a.station[0] : a.station,
      })) as AttendantStationLink[]
      setAssignments(normalizedAssign)

      const normalizedShifts = (shiftsRes.data || []).map((sh: any) => ({
        ...sh,
        pump: Array.isArray(sh.pump) ? sh.pump[0] : sh.pump,
      })) as OpenShiftRow[]
      setOpenShifts(normalizedShifts)

      setSales((salesRes.data || []) as SaleRow[])
    } catch (error: unknown) {
      console.error("Failed fetching users telemetry:", error)
      toast.error("Error", getErrorMessage(error, "Failed to load users"))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    fetchData(false)
  }, [fetchData])

  const handleSaveUser = async (payload: UserFormPayload) => {
    if (!supabase) throw new Error("Database not configured")

    // Check username uniqueness before mutating
    let dupQuery = supabase
      .from("users_new")
      .select("user_id, username")
      .ilike("username", payload.username)
    if (selectedUser) {
      dupQuery = dupQuery.neq("user_id", selectedUser.user_id)
    }
    const { data: dupRows, error: dupErr } = await dupQuery.limit(1)
    if (dupErr) throw dupErr
    if (dupRows && dupRows.length > 0) {
      throw new Error(`Username "@${payload.username}" is already in use`)
    }

    let savedUserId = selectedUser?.user_id || null

    if (selectedUser) {
      const updateData: Record<string, unknown> = {
        full_name: payload.full_name,
        username: payload.username,
        mobile_no: payload.mobile_no,
        role_id: payload.role_id,
        is_active: payload.is_active,
        national_id: payload.national_id || null,
        monthly_salary: payload.monthly_salary || 0,
        bank_name: payload.bank_name || null,
        bank_account: payload.bank_account || null,
        kra_pin: payload.kra_pin || null,
        nhif_number: payload.nhif_number || null,
        nssf_number: payload.nssf_number || null,
        employment_date: payload.employment_date || null,
      }

      if (payload.password && payload.password.trim() !== "") {
        updateData.password_hash = await hashPasswordBCrypt(payload.password.trim())
      }

      const { error } = await supabase
        .from("users_new")
        .update(updateData)
        .eq("user_id", selectedUser.user_id)
      if (error) throw error

      toast.success("Profile Updated", `${payload.full_name} has been updated`)
    } else {
      const hashedPassword = await hashPasswordBCrypt(payload.password.trim())
      const { data: inserted, error } = await supabase
        .from("users_new")
        .insert({
          full_name: payload.full_name,
          username: payload.username,
          password_hash: hashedPassword,
          mobile_no: payload.mobile_no,
          role_id: payload.role_id,
          is_active: payload.is_active,
          national_id: payload.national_id || null,
          monthly_salary: payload.monthly_salary || 0,
          bank_name: payload.bank_name || null,
          bank_account: payload.bank_account || null,
          kra_pin: payload.kra_pin || null,
          nhif_number: payload.nhif_number || null,
          nssf_number: payload.nssf_number || null,
          employment_date: payload.employment_date || null,
        })
        .select("user_id")
        .single()

      if (error) throw error
      savedUserId = inserted?.user_id || null
      toast.success("Account Created", `${payload.full_name} added successfully`)
    }

    // Best-effort primary station sync without rolling back user profile
    if (savedUserId && payload.primary_station_id) {
      try {
        const existingAssign = assignments.find(
          (a) => a.attendant_id === savedUserId && a.station_id === payload.primary_station_id
        )
        if (!existingAssign) {
          const roleLabel =
            roles.find((r) => r.role_id === payload.role_id)?.role_name?.toLowerCase().includes("admin")
              ? "station_admin"
              : "attendant"
          const { error: assignErr } = await supabase.from("attendant_stations").insert([
            {
              attendant_id: savedUserId,
              station_id: payload.primary_station_id,
              station_role: roleLabel,
              is_primary_station: true,
              is_active: true,
              can_view_own_sales: true,
              can_process_sales: true,
              can_manage_shift: roleLabel !== "attendant",
            },
          ])
          if (assignErr) {
            toast.warning("User Saved, Station Link Skipped", getErrorMessage(assignErr, "Could not link station"))
          }
        } else if (!existingAssign.is_primary_station) {
          await supabase
            .from("attendant_stations")
            .update({ is_primary_station: true })
            .eq("id", existingAssign.id)
        }
      } catch (e) {
        console.warn("Station sync warning:", e)
      }
    }

    fetchData(true)
  }

  const handleToggleStatus = async (user: UserRecord) => {
    if (user.user_id === 1 && user.is_active) {
      toast.error("Protected Account", "Primary Super Admin cannot be locked")
      return
    }
    try {
      if (!supabase) throw new Error("Database not configured")
      const newStatus = !user.is_active
      const { error } = await supabase
        .from("users_new")
        .update({ is_active: newStatus })
        .eq("user_id", user.user_id)
      if (error) throw error
      toast.success(
        newStatus ? "User Unlocked" : "User Locked",
        `${user.full_name} is now ${newStatus ? "enabled" : "locked from POS & Web"}`
      )
      fetchData(true)
    } catch (error: unknown) {
      toast.error("Error", getErrorMessage(error, "Failed to update user access"))
    }
  }

  const handleBulkAttendantLock = async (mode: "off_shift" | "lock_all" | "unlock_all") => {
    if (!supabase) {
      toast.error("Database not configured")
      return
    }
    const onShiftIds = new Set(openShifts.filter((s) => !s.is_closed).map((s) => s.attendant_id))
    const isAttendant = (u: UserRecord) => {
      const rn = getRoleName(u).toLowerCase()
      return u.role_id === 2 || rn.includes("attendant")
    }

    const targets = users.filter((u) => {
      if (!isAttendant(u) || u.user_id === 1) return false
      if (mode === "off_shift") return u.is_active && !onShiftIds.has(u.user_id)
      if (mode === "lock_all") return u.is_active
      return !u.is_active
    })

    if (targets.length === 0) {
      toast.success(
        "Up to Date",
        mode === "unlock_all"
          ? "All pump attendants are already unlocked."
          : "No matching active attendants need locking."
      )
      return
    }

    const nextActive = mode === "unlock_all"
    const confirmMsg =
      mode === "off_shift"
        ? `Lock POS & Web login for ${targets.length} off-shift pump attendant(s)?`
        : mode === "lock_all"
        ? `Lock POS & Web login for ALL ${targets.length} active pump attendant(s)?`
        : `Unlock POS & Web login for ${targets.length} locked pump attendant(s)?`

    if (!confirm(confirmMsg)) return

    setBulkUpdating(true)
    try {
      const ids = targets.map((t) => t.user_id)
      const { error } = await supabase
        .from("users_new")
        .update({ is_active: nextActive })
        .in("user_id", ids)
      if (error) throw error
      toast.success(
        nextActive ? "Attendants Unlocked" : "Attendants Locked",
        `${targets.length} pump attendant account(s) ${nextActive ? "unlocked" : "locked"}`
      )
      fetchData(true)
    } catch (error: unknown) {
      toast.error("Bulk Lock Failed", getErrorMessage(error, "Could not update attendants"))
    } finally {
      setBulkUpdating(false)
    }
  }

  const handleDeleteUser = async (user: UserRecord) => {
    if (user.user_id === 1) {
      toast.error("Protected Account", "Primary Super Admin account cannot be deleted")
      return
    }
    if (!confirm(`Are you sure you want to delete "${user.full_name}" (@${user.username})?`)) return
    try {
      if (!supabase) throw new Error("Database not configured")
      const { error } = await supabase.from("users_new").delete().eq("user_id", user.user_id)
      if (error) throw error
      toast.success("User Deleted", user.full_name)
      fetchData(true)
    } catch (error: unknown) {
      toast.error("Error", getErrorMessage(error, "Failed to delete user"))
    }
  }

  // Telemetry computation per user
  const telemetryByUser = useMemo(() => {
    const map: Record<number, UserTelemetry> = {}
    for (const u of users) {
      const uid = u.user_id
      const userAssigns = assignments.filter((a) => a.attendant_id === uid && a.is_active && a.station)
      const userStations = userAssigns.map((a) => a.station!).filter(Boolean)
      const primaryAssign = userAssigns.find((a) => a.is_primary_station) || userAssigns[0] || null
      const openShift = openShifts.find((s) => s.attendant_id === uid && !s.is_closed) || null
      const userSales = sales.filter((s) => s.attendant_id === uid)

      let totalSales = 0
      let totalLiters = 0
      for (const s of userSales) {
        totalSales += Number(s.amount || s.total_amount || 0)
        totalLiters += Number(s.liters_sold || 0)
      }

      map[uid] = {
        stations: userStations,
        primaryStation: primaryAssign?.station || null,
        openShift,
        totalSales,
        totalLiters,
        txCount: userSales.length,
      }
    }
    return map
  }, [users, assignments, openShifts, sales])

  const getRoleName = useCallback(
    (u: UserRecord) => {
      return u.role?.role_name || roles.find((r) => r.role_id === u.role_id)?.role_name || "Staff"
    },
    [roles]
  )

  // Rollup KPI metrics
  const metrics = useMemo(() => {
    const total = users.length
    const active = users.filter((u) => u.is_active).length
    const inactive = total - active
    const onShiftIds = new Set(openShifts.filter((s) => !s.is_closed).map((s) => s.attendant_id))
    const liveStaffCount = users.filter((u) => onShiftIds.has(u.user_id)).length
    const totalPayroll = users
      .filter((u) => u.is_active)
      .reduce((acc, u) => acc + (Number(u.monthly_salary) || 0), 0)
    const totalStaffSales = Object.values(telemetryByUser).reduce((acc, t) => acc + t.totalSales, 0)
    const adminsCount = users.filter((u) => {
      const rn = getRoleName(u).toLowerCase()
      return u.role_id <= 2 || rn.includes("admin") || rn.includes("manager")
    }).length
    const attendantsCount = total - adminsCount

    return {
      total,
      active,
      inactive,
      liveStaffCount,
      totalPayroll,
      totalStaffSales,
      adminsCount,
      attendantsCount,
    }
  }, [users, openShifts, telemetryByUser, getRoleName])

  // Filtering & Sorting
  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const filtered = users.filter((u) => {
      const tel = telemetryByUser[u.user_id]
      const rn = getRoleName(u).toLowerCase()

      const matchesQ =
        !q ||
        u.full_name.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        (u.mobile_no || "").toLowerCase().includes(q) ||
        (u.national_id || "").toLowerCase().includes(q) ||
        (u.kra_pin || "").toLowerCase().includes(q) ||
        rn.includes(q)

      const matchesRole = selectedRoleId === "all" || String(u.role_id) === selectedRoleId

      const matchesStation =
        selectedStationId === "all" ||
        (tel?.stations || []).some((st) => String(st.station_id) === selectedStationId)

      const isAdminRole = u.role_id <= 2 || rn.includes("admin") || rn.includes("manager")
      const matchesStatus =
        statusFilter === "all"
          ? true
          : statusFilter === "active"
          ? u.is_active
          : statusFilter === "inactive"
          ? !u.is_active
          : statusFilter === "on_shift"
          ? !!tel?.openShift
          : statusFilter === "admins"
          ? isAdminRole
          : !isAdminRole

      return matchesQ && matchesRole && matchesStation && matchesStatus
    })

    return [...filtered].sort((a, b) => {
      const ta = telemetryByUser[a.user_id]
      const tb = telemetryByUser[b.user_id]
      let cmp = 0
      switch (sortKey) {
        case "role":
          cmp = getRoleName(a).localeCompare(getRoleName(b))
          break
        case "station":
          cmp = (ta?.primaryStation?.station_name || "zzz").localeCompare(tb?.primaryStation?.station_name || "zzz")
          break
        case "salary":
          cmp = (Number(a.monthly_salary) || 0) - (Number(b.monthly_salary) || 0)
          break
        case "sales":
          cmp = (ta?.totalSales || 0) - (tb?.totalSales || 0)
          break
        case "status":
          cmp = Number(a.is_active) - Number(b.is_active)
          break
        default:
          cmp = a.full_name.localeCompare(b.full_name)
      }
      return sortAsc ? cmp : -cmp
    })
  }, [users, searchQuery, selectedRoleId, selectedStationId, statusFilter, telemetryByUser, sortKey, sortAsc, getRoleName])

  const effectiveRowsPerPage = rowsPerPage <= 0 ? Math.max(1, filteredAndSorted.length) : rowsPerPage
  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / effectiveRowsPerPage))
  const paginatedUsers = useMemo(() => {
    const start = (currentPage - 1) * effectiveRowsPerPage
    return filteredAndSorted.slice(start, start + effectiveRowsPerPage)
  }, [filteredAndSorted, currentPage, effectiveRowsPerPage])

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((v) => !v)
    else {
      setSortKey(key)
      setSortAsc(key === "full_name" || key === "role" || key === "station")
    }
  }

  const handleExportCsv = () => {
    if (filteredAndSorted.length === 0) {
      toast.error("No Data", "No users match active filters")
      return
    }
    const headers = [
      "User_ID",
      "Full_Name",
      "Username",
      "Phone",
      "Role",
      "Primary_Station",
      "Status",
      "Monthly_Salary_KES",
      "National_ID",
      "KRA_PIN",
      "Total_Sales_KES",
      "Total_Liters",
    ]
    const rows = [
      headers.join(","),
      ...filteredAndSorted.map((u) => {
        const tel = telemetryByUser[u.user_id]
        return [
          u.user_id,
          `"${u.full_name}"`,
          `"${u.username}"`,
          `"${u.mobile_no || ""}"`,
          `"${getRoleName(u)}"`,
          `"${tel?.primaryStation?.station_name || ""}"`,
          u.is_active ? "ACTIVE" : "LOCKED",
          Number(u.monthly_salary) || 0,
          `"${u.national_id || ""}"`,
          `"${u.kra_pin || ""}"`,
          Math.round(tel?.totalSales || 0),
          (tel?.totalLiters || 0).toFixed(2),
        ].join(",")
      }),
    ]
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `alpha-energy-users-${new Date().toISOString().split("T")[0]}.csv`
    link.click()
    URL.revokeObjectURL(url)
    toast.success("CSV Exported", `${filteredAndSorted.length} staff records exported`)
  }

  const emptyTelemetry: UserTelemetry = {
    stations: [],
    primaryStation: null,
    openShift: null,
    totalSales: 0,
    totalLiters: 0,
    txCount: 0,
  }

  return (
    <DashboardLayout>
      <div className="space-y-4 sm:space-y-5">
        {/* 1. EXECUTIVE PEARL COMMAND HEADER */}
        <div className="bg-white/95 backdrop-blur-xl border border-white rounded-[24px] p-4 sm:p-5 shadow-[0_6px_28px_rgba(15,40,90,0.07)] space-y-3.5 no-print">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className="w-12 h-12 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-[0_8px_22px_rgba(37,99,235,0.28)] ring-1 ring-white/40"
                style={{ background: "linear-gradient(135deg, #071b45 0%, #1d4ed8 52%, #059669 100%)" }}
              >
                <Users className="w-6 h-6 text-emerald-300" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight truncate">
                    User &amp; Access Command Center
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    {metrics.active} Active Staff
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  Staff accounts, RBAC roles, POS access lock, station links &amp; payroll directory
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="hidden lg:flex items-center gap-1.5 mr-1">
                <Link
                  href="/dashboard/users/roles"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#f4f8ff] hover:bg-blue-100 text-blue-700 border border-blue-200/80 text-xs font-semibold transition"
                >
                  <ShieldCheck className="w-3.5 h-3.5" /> Roles ({roles.length})
                </Link>
                <Link
                  href="/dashboard/attendants"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#f0fdf4] hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 text-xs font-semibold transition"
                >
                  <Building2 className="w-3.5 h-3.5" /> Station Links
                </Link>
              </div>

              <div className="inline-flex items-center p-1 rounded-full bg-slate-100 border border-slate-200/80">
                {(
                  [
                    { id: "both", label: "Split", icon: Layers },
                    { id: "cards", label: "Cards", icon: LayoutGrid },
                    { id: "grid", label: "DataGrid", icon: Table2 },
                  ] as const
                ).map((mode) => {
                  const Icon = mode.icon
                  const active = viewMode === mode.id
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setViewMode(mode.id)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                        active ? "bg-white text-blue-700 shadow-sm" : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{mode.label}</span>
                    </button>
                  )
                })}
              </div>

              <Button variant="outline" size="sm" onClick={handleExportCsv}>
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Export</span>
              </Button>
              <Button variant="outline" size="sm" onClick={() => window.print()}>
                <Printer className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Print</span>
              </Button>
              <Button variant="outline" size="sm" onClick={() => fetchData(true)} loading={refreshing}>
                <RefreshCw className="w-3.5 h-3.5" />
              </Button>
              <Button
                variant="aurora"
                size="sm"
                onClick={() => {
                  setSelectedUser(null)
                  setShowFormModal(true)
                }}
              >
                <UserPlus className="w-4 h-4" /> Add User
              </Button>
            </div>
          </div>

          {/* Search & Filter Pills Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "all", label: `All (${metrics.total})` },
                  { id: "active", label: `Active (${metrics.active})` },
                  { id: "inactive", label: `Locked (${metrics.inactive})` },
                  { id: "on_shift", label: `Live On Shift (${metrics.liveStaffCount})` },
                  { id: "admins", label: `Admins (${metrics.adminsCount})` },
                  { id: "attendants", label: `Attendants (${metrics.attendantsCount})` },
                ] as const
              ).map((pill) => {
                const active = statusFilter === pill.id
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => {
                      setStatusFilter(pill.id)
                      setCurrentPage(1)
                    }}
                    className={`px-3 py-1 rounded-full text-xs font-semibold transition border ${
                      active
                        ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                        : "bg-[#f8fbff] text-slate-600 border-slate-200/80 hover:border-blue-300"
                    }`}
                  >
                    {pill.label}
                  </button>
                )
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 ml-auto w-full sm:w-auto">
              <select
                value={selectedRoleId}
                onChange={(e) => {
                  setSelectedRoleId(e.target.value)
                  setCurrentPage(1)
                }}
                className="px-3 py-1.5 rounded-full border border-slate-200 bg-[#f8fbff] text-xs font-semibold text-slate-700 outline-none focus:border-blue-500"
              >
                <option value="all">All Roles</option>
                {roles.map((r) => (
                  <option key={r.role_id} value={String(r.role_id)}>
                    {r.role_name}
                  </option>
                ))}
              </select>

              <select
                value={selectedStationId}
                onChange={(e) => {
                  setSelectedStationId(e.target.value)
                  setCurrentPage(1)
                }}
                className="px-3 py-1.5 rounded-full border border-slate-200 bg-[#f8fbff] text-xs font-semibold text-slate-700 outline-none focus:border-blue-500"
              >
                <option value="all">All Stations</option>
                {stations.map((st) => (
                  <option key={st.station_id} value={String(st.station_id)}>
                    {st.station_name}
                  </option>
                ))}
              </select>

              <div className="relative flex-1 sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value)
                    setCurrentPage(1)
                  }}
                  placeholder="Search name, @user, ID, KRA..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-full border border-slate-200 bg-[#f8fbff] text-xs font-medium text-slate-800 placeholder-slate-400 focus:bg-white focus:border-blue-500 outline-none transition"
                />
              </div>
            </div>
          </div>
        </div>

        {/* 2. 4x ULTRA HERO METRICS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <UltraHeroCard
            variant="blue"
            icon={<Users className="w-6 h-6" />}
            value={metrics.total}
            label="Total Workforce Accounts"
            sublabel={`${roles.length} configured system roles`}
            badge="DIRECTORY"
            onClick={() => setStatusFilter("all")}
          />
          <UltraHeroCard
            variant="emerald"
            icon={<UserCheck className="w-6 h-6" />}
            value={`${metrics.active}/${metrics.total}`}
            label="Active POS & Web Access"
            sublabel={`${metrics.inactive} locked or disabled`}
            badge="ACCESS LOCK"
            onClick={() => setStatusFilter(statusFilter === "active" ? "inactive" : "active")}
          />
          <UltraHeroCard
            variant="purple"
            icon={<Activity className="w-6 h-6" />}
            value={metrics.liveStaffCount}
            label="Live Forecourt Attendants"
            sublabel={`${metrics.attendantsCount} field attendants total`}
            badge="LIVE SHIFT"
            onClick={() => setStatusFilter("on_shift")}
          />
          <UltraHeroCard
            variant="amber"
            icon={<Wallet className="w-6 h-6" />}
            value={fmtCompact(metrics.totalPayroll)}
            label="Monthly Payroll Rollup"
            sublabel={`${fmtCompact(metrics.totalStaffSales)} attributed POS sales`}
            badge="PAYROLL"
            href="/dashboard/payroll"
          />
        </div>

        {/* 2B. SYNCHRONIZED POS & WEB ACCESS LOCK COMMAND BAR */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[20px] border border-white px-4 py-3.5 shadow-[0_4px_20px_rgba(15,40,90,0.06)] flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
              <Lock className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-900">
                User &amp; Pump Attendant Access Lock Controls
              </p>
              <p className="text-[11px] text-slate-500 truncate">
                Changes lock/unlock Web Dashboard &amp; Android POS terminals immediately (matches POS Lock Screen)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              loading={bulkUpdating}
              onClick={() => handleBulkAttendantLock("off_shift")}
              className="border-amber-200 bg-amber-50/80 hover:bg-amber-100 text-amber-800"
            >
              <Lock className="w-3.5 h-3.5" /> Lock Off-Shift Attendants
            </Button>
            <Button
              variant="outline"
              size="sm"
              loading={bulkUpdating}
              onClick={() => handleBulkAttendantLock("lock_all")}
              className="border-rose-200 bg-rose-50/80 hover:bg-rose-100 text-rose-700"
            >
              <Lock className="w-3.5 h-3.5" /> Lock All Attendants
            </Button>
            <Button
              variant="outline"
              size="sm"
              loading={bulkUpdating}
              onClick={() => handleBulkAttendantLock("unlock_all")}
              className="border-emerald-200 bg-emerald-50/80 hover:bg-emerald-100 text-emerald-700"
            >
              <Unlock className="w-3.5 h-3.5" /> Unlock All Attendants
            </Button>
          </div>
        </div>

        {/* 3. WORKFORCE CARDS GRID */}
        {(viewMode === "both" || viewMode === "cards") && (
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <LayoutGrid className="w-3.5 h-3.5 text-blue-600" /> Staff Profiles ({filteredAndSorted.length})
              </h2>
              <span className="text-[11px] font-semibold text-slate-400">
                Click Active/Locked pill to control Android POS &amp; Web access instantly
              </span>
            </div>

            {loading ? (
              <div className="bg-white/95 rounded-[24px] border border-white p-12 flex items-center justify-center shadow-sm">
                <Loader2 className="w-7 h-7 text-blue-600 animate-spin" />
              </div>
            ) : filteredAndSorted.length === 0 ? (
              <div className="bg-white/95 rounded-[24px] border border-white p-12 text-center shadow-sm">
                <UserX className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-bold text-slate-700">No staff accounts match your filters</p>
                <p className="text-xs text-slate-400 mt-1">Adjust search, role, station, or create a new user</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {paginatedUsers.map((u) => (
                  <UltraUserCard
                    key={u.user_id}
                    user={u}
                    roleName={getRoleName(u)}
                    telemetry={telemetryByUser[u.user_id] || emptyTelemetry}
                    onToggleStatus={() => handleToggleStatus(u)}
                    onView={() => {
                      setSelectedUser(u)
                      setShowViewModal(true)
                    }}
                    onEdit={() => {
                      setSelectedUser(u)
                      setShowFormModal(true)
                    }}
                    onDelete={() => handleDeleteUser(u)}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* 4. SORTABLE EXECUTIVE TELEMETRY DATAGRID */}
        {(viewMode === "both" || viewMode === "grid") && (
          <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_8px_32px_rgba(15,40,90,0.08)] overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5 bg-[#fbfdff]">
              <div className="flex items-center gap-2">
                <Table2 className="w-4 h-4 text-blue-600" />
                <h2 className="text-sm font-bold text-slate-900">Workforce Telemetry Matrix</h2>
                <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[11px] font-bold border border-blue-200">
                  {filteredAndSorted.length} records
                </span>
              </div>

              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                <span>Rows:</span>
                <select
                  value={rowsPerPage}
                  onChange={(e) => {
                    setRowsPerPage(parseInt(e.target.value, 10))
                    setCurrentPage(1)
                  }}
                  className="px-2.5 py-1 rounded-full border border-slate-200 bg-white text-xs font-bold text-slate-700 outline-none"
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={0}>All</option>
                </select>
              </div>
            </div>

            {loading ? (
              <div className="p-12 flex items-center justify-center">
                <Loader2 className="w-7 h-7 text-blue-600 animate-spin" />
              </div>
            ) : filteredAndSorted.length === 0 ? (
              <div className="p-12 text-center text-xs text-slate-400">No users match your filters</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[920px] text-left border-collapse">
                  <thead>
                    <tr
                      className="text-white text-[11px] font-bold uppercase tracking-wider"
                      style={{ background: "linear-gradient(135deg, #071b45 0%, #0d2b6b 55%, #1d4ed8 100%)" }}
                    >
                      <th className="py-3.5 px-4 cursor-pointer select-none" onClick={() => handleSort("full_name")}>
                        <span className="inline-flex items-center gap-1">
                          Staff Member <ArrowUpDown className="w-3 h-3 opacity-75" />
                        </span>
                      </th>
                      <th className="py-3.5 px-4">Contact</th>
                      <th className="py-3.5 px-4 cursor-pointer select-none" onClick={() => handleSort("role")}>
                        <span className="inline-flex items-center gap-1">
                          Role <ArrowUpDown className="w-3 h-3 opacity-75" />
                        </span>
                      </th>
                      <th className="py-3.5 px-4 cursor-pointer select-none" onClick={() => handleSort("station")}>
                        <span className="inline-flex items-center gap-1">
                          Station &amp; Shift <ArrowUpDown className="w-3 h-3 opacity-75" />
                        </span>
                      </th>
                      <th className="py-3.5 px-4 text-right cursor-pointer select-none" onClick={() => handleSort("salary")}>
                        <span className="inline-flex items-center gap-1 justify-end">
                          Salary <ArrowUpDown className="w-3 h-3 opacity-75" />
                        </span>
                      </th>
                      <th className="py-3.5 px-4 text-right cursor-pointer select-none" onClick={() => handleSort("sales")}>
                        <span className="inline-flex items-center gap-1 justify-end">
                          POS Sales <ArrowUpDown className="w-3 h-3 opacity-75" />
                        </span>
                      </th>
                      <th className="py-3.5 px-4 text-center cursor-pointer select-none" onClick={() => handleSort("status")}>
                        <span className="inline-flex items-center gap-1 justify-center">
                          POS Lock <ArrowUpDown className="w-3 h-3 opacity-75" />
                        </span>
                      </th>
                      <th className="py-3.5 px-4 text-right no-print">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {paginatedUsers.map((u) => {
                      const tel = telemetryByUser[u.user_id] || emptyTelemetry
                      const rn = getRoleName(u)
                      const rv = getRoleVisuals(rn, u.role_id)

                      return (
                        <tr key={u.user_id} className="hover:bg-[#f4f8ff]/80 transition-colors">
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2.5">
                              <div
                                className="w-9 h-9 rounded-xl flex items-center justify-center text-white font-bold text-xs shrink-0"
                                style={{ background: rv.avatar }}
                              >
                                {u.full_name?.charAt(0)?.toUpperCase() || "U"}
                              </div>
                              <div>
                                <p className="font-bold text-slate-900">{u.full_name}</p>
                                <p className="text-[11px] text-slate-500">
                                  @{u.username}
                                  {u.national_id ? ` · ID ${u.national_id}` : ""}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <p className="font-semibold text-slate-700 flex items-center gap-1">
                              <Phone className="w-3 h-3 text-blue-500" />
                              {u.mobile_no || "—"}
                            </p>
                            {u.kra_pin && <p className="text-[10px] text-slate-400 mt-0.5">KRA: {u.kra_pin}</p>}
                          </td>

                          <td className="py-3.5 px-4">
                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${rv.pill}`}>
                              <Shield className="w-3 h-3" /> {rn}
                            </span>
                          </td>

                          <td className="py-3.5 px-4">
                            {tel.openShift ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                                Live · {tel.openShift.pump?.pump_name || "Shift"}
                              </span>
                            ) : tel.primaryStation ? (
                              <span className="font-semibold text-slate-700">
                                {tel.primaryStation.station_name}
                                {tel.stations.length > 1 ? ` (+${tel.stations.length - 1})` : ""}
                              </span>
                            ) : (
                              <span className="text-slate-400 italic">Unassigned</span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-right font-bold text-slate-800">
                            {u.monthly_salary ? formatCurrency(Number(u.monthly_salary)) : "—"}
                          </td>

                          <td className="py-3.5 px-4 text-right">
                            <p className="font-bold text-blue-800">{formatCurrency(tel.totalSales)}</p>
                            <p className="text-[10px] text-slate-400">
                              {tel.totalLiters.toLocaleString(undefined, { maximumFractionDigits: 1 })} L · {tel.txCount} tx
                            </p>
                          </td>

                          <td className="py-3.5 px-4 text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(u)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                                u.is_active
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                                  : "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100"
                              }`}
                            >
                              {u.is_active ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                              {u.is_active ? "Active" : "Locked"}
                            </button>
                          </td>

                          <td className="py-3.5 px-4 text-right no-print">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedUser(u)
                                  setShowViewModal(true)
                                }}
                                className="p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
                                title="Inspect"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedUser(u)
                                  setShowFormModal(true)
                                }}
                                className="p-1.5 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-600 transition"
                                title="Edit"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteUser(u)}
                                className="p-1.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 transition"
                                title="Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination & Rollup Footer */}
            {filteredAndSorted.length > 0 && (
              <div className="px-4 sm:px-5 py-3.5 border-t border-slate-100 bg-[#fbfdff] flex flex-wrap items-center justify-between gap-3 no-print">
                <p className="text-xs font-semibold text-slate-500">
                  Page <span className="text-slate-800 font-bold">{currentPage}</span> of{" "}
                  <span className="text-slate-800 font-bold">{totalPages}</span> • Showing{" "}
                  <span className="text-slate-800 font-bold">{paginatedUsers.length}</span> of{" "}
                  <span className="text-slate-800 font-bold">{filteredAndSorted.length}</span> staff accounts
                </p>

                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage <= 1}
                  >
                    <ChevronLeft className="w-3.5 h-3.5" /> Prev
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage >= totalPages}
                  >
                    Next <ChevronRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {showFormModal && (
        <UserFormModal
          user={selectedUser}
          roles={roles}
          stations={stations}
          currentPrimaryStationId={
            selectedUser ? telemetryByUser[selectedUser.user_id]?.primaryStation?.station_id ?? null : null
          }
          onSave={handleSaveUser}
          onClose={() => {
            setShowFormModal(false)
            setSelectedUser(null)
          }}
        />
      )}

      {/* Inspect Profile Modal */}
      {showViewModal && selectedUser && (
        <ViewUserModal
          user={selectedUser}
          roleName={getRoleName(selectedUser)}
          telemetry={telemetryByUser[selectedUser.user_id] || emptyTelemetry}
          onEdit={() => {
            setShowViewModal(false)
            setShowFormModal(true)
          }}
          onToggleLock={async () => {
            const target = selectedUser
            await handleToggleStatus(target)
            setShowViewModal(false)
            setSelectedUser(null)
          }}
          onClose={() => {
            setShowViewModal(false)
            setSelectedUser(null)
          }}
        />
      )}
    </DashboardLayout>
  )
}
