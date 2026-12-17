"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  AlertTriangle,
  ArrowRight,
  BadgeAlert,
  Calendar,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  HandCoins,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserMinus,
  Users,
  Wallet,
} from "lucide-react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Legend,
} from "recharts"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { UltraHeroCard } from "@/components/ui/ultra-hero-card"
import { UltraModalShell } from "@/components/ui/ultra-modal-shell"
import { UltraPagination } from "@/components/ui/ultra-pagination"
import { toast } from "@/components/ui/toast"
import { formatCurrency, getErrorMessage } from "@/lib/utils"
import { supabase, isSupabaseConfigured, getActiveDbSchema } from "@/lib/supabase"
import { exportUltraMultiSheetExcel } from "@/lib/ultra-excel-export"
import { loadTaxConfig } from "@/lib/tax-settings"
import {
  type CreateEmployeeShortInput,
  type EmployeeShortRecord,
  computeShortGraceDeadline,
  deleteEmployeeShort,
  fetchEmployeeShorts,
  getEatTodayDateIso,
  insertEmployeeShort,
  isShortDueForPayrollAutoDeduct,
  recordEmployeeShortRepayment,
} from "@/lib/employee-shorts"

interface StaffUserRef {
  user_id: number
  full_name: string
  username?: string | null
  monthly_salary?: number | null
  role_id?: number
}

interface StationRef {
  station_id: number
  station_name: string
}

const SHORT_CATEGORIES = [
  { id: "shift_cash_short", label: "Shift Cash Shortage" },
  { id: "meter_variance_short", label: "Pump Meter / Dispenser Short" },
  { id: "lubes_gas_short", label: "Lubes & LPG Inventory Short" },
  { id: "uncollected_credit", label: "Unauthorized Credit Short" },
  { id: "equipment_damage", label: "Equipment / Nozzle Damage" },
  { id: "other", label: "Other Staff Recovery" },
]

function RecordEmployeeShortModal({
  open,
  onClose,
  employees,
  stations,
  currentUserName,
  onSave,
}: {
  open: boolean
  onClose: () => void
  employees: StaffUserRef[]
  stations: StationRef[]
  currentUserName: string
  onSave: (input: CreateEmployeeShortInput) => Promise<void>
}) {
  const todayIso = getEatTodayDateIso()
  const [userId, setUserId] = useState<number>(0)
  const [stationId, setStationId] = useState<number>(stations[0]?.station_id || 1)
  const [shortDate, setShortDate] = useState<string>(todayIso)
  const [graceDeadlineDate, setGraceDeadlineDate] = useState<string>(() => computeShortGraceDeadline(todayIso))
  const [category, setCategory] = useState<string>("shift_cash_short")
  const [amountText, setAmountText] = useState<string>("")
  const [paidNowText, setPaidNowText] = useState<string>("0")
  const [description, setDescription] = useState<string>("")
  const [notes, setNotes] = useState<string>("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    const today = getEatTodayDateIso()
    setUserId(employees[0]?.user_id || 0)
    setStationId(stations[0]?.station_id || 1)
    setShortDate(today)
    setGraceDeadlineDate(computeShortGraceDeadline(today))
    setCategory("shift_cash_short")
    setAmountText("")
    setPaidNowText("0")
    setDescription("")
    setNotes("")
  }, [open, employees, stations])

  const handleShortDateChange = (nextDate: string) => {
    setShortDate(nextDate)
    setGraceDeadlineDate(computeShortGraceDeadline(nextDate))
  }

  const amountVal = Number(amountText) || 0
  const paidNowVal = Number(paidNowText) || 0
  const remainingPreview = Math.max(0, amountVal - paidNowVal)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!userId) {
      toast.error("Staff Required", "Choose the employee for this short.")
      return
    }
    if (amountVal <= 0) {
      toast.error("Amount Required", "Enter a short amount greater than 0.")
      return
    }
    setSaving(true)
    try {
      await onSave({
        userId,
        stationId: stationId || null,
        shortDate,
        graceDeadlineDate,
        category,
        description: description.trim() || SHORT_CATEGORIES.find((c) => c.id === category)?.label || "Employee Short",
        amount: amountVal,
        amountPaidNow: paidNowVal,
        recordedByName: currentUserName,
        notes: notes.trim() || null,
      })
      onClose()
    } catch (err) {
      toast.error("Save Failed", getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <UltraModalShell
      open={open}
      onClose={onClose}
      maxWidth="max-w-2xl"
      gradient="linear-gradient(135deg, #071b45 0%, #be123c 58%, #d97706 100%)"
      icon={<UserMinus className="w-5 h-5 text-rose-200" />}
      title="Record Employee Short"
      subtitle="If unpaid by the 2nd of the month, balance automatically flows into Payroll as Shorts deduction"
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-[10px] font-black uppercase">
          2ND OF MONTH AUTO-PAYROLL
        </span>
      }
      footer={
        <>
          <span className="text-xs font-semibold text-slate-600">
            Clearance Deadline: <strong className="text-rose-700">{graceDeadlineDate}</strong> (2nd Cutoff)
          </span>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="record-short-form"
              disabled={saving || amountVal <= 0}
              className="bg-rose-600 hover:bg-rose-700 text-white font-bold"
            >
              {saving ? "Saving Short..." : `Save Short (${formatCurrency(remainingPreview)} Due)`}
            </Button>
          </div>
        </>
      }
    >
      <form id="record-short-form" onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-950 flex items-start gap-2.5">
          <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <strong>2nd-of-Every-Month Auto Deduction Policy:</strong> Any employee short not cleared directly by{" "}
            <strong className="font-mono">{graceDeadlineDate}</strong> is automatically pulled into{" "}
            <strong>Payroll</strong> under <em>Employee Shorts</em> and deducted from monthly salary.
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Employee *</label>
            <select
              value={userId}
              onChange={(e) => setUserId(Number(e.target.value))}
              className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-semibold"
              required
            >
              <option value={0}>Select staff member...</option>
              {employees.map((emp) => (
                <option key={emp.user_id} value={emp.user_id}>
                  {emp.full_name} {emp.monthly_salary ? `(Pay: ${formatCurrency(emp.monthly_salary)})` : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Station</label>
            <select
              value={stationId}
              onChange={(e) => setStationId(Number(e.target.value))}
              className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-semibold"
            >
              {stations.map((s) => (
                <option key={s.station_id} value={s.station_id}>
                  {s.station_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Short Date *</label>
            <input
              type="date"
              value={shortDate}
              onChange={(e) => handleShortDateChange(e.target.value)}
              required
              className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-semibold"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-rose-700 mb-1">
              Must Clear Before (2nd of Month Cutoff) *
            </label>
            <input
              type="date"
              value={graceDeadlineDate}
              onChange={(e) => setGraceDeadlineDate(e.target.value)}
              required
              className="w-full px-3 py-2.5 bg-rose-50/60 border border-rose-200 rounded-xl text-sm font-bold text-rose-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Short Category *</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-semibold"
            >
              {SHORT_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Short Description</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Night shift cash variance on Pump 1"
              className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white rounded-2xl border border-rose-200 p-4">
          <div>
            <label className="block text-[11px] font-bold text-rose-700 mb-1">Total Short Amount (KES) *</label>
            <input
              type="number"
              step="0.01"
              min="1"
              value={amountText}
              onChange={(e) => setAmountText(e.target.value)}
              placeholder="e.g. 2500"
              required
              className="w-full px-3 py-2 bg-rose-50/50 border-2 border-rose-300 rounded-xl font-mono font-black text-base text-rose-950 outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Paid on Spot (Optional)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={paidNowText}
              onChange={(e) => setPaidNowText(e.target.value)}
              className="w-full px-3 py-2 bg-[#f8faff] border border-slate-200 rounded-xl font-mono font-bold text-sm"
            />
          </div>
          <div className="rounded-xl bg-[#071b45] text-white px-3.5 py-2 flex flex-col justify-center">
            <span className="text-[10px] font-bold text-rose-300 uppercase">Unpaid Balance</span>
            <span className="text-base font-black font-mono">{formatCurrency(remainingPreview)}</span>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Supervisor / Audit Notes</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Shift reference, attendant acknowledgement, or repayment plan..."
            className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm"
          />
        </div>
      </form>
    </UltraModalShell>
  )
}

function RepayEmployeeShortModal({
  shortRecord,
  onClose,
  onConfirm,
}: {
  shortRecord: EmployeeShortRecord | null
  onClose: () => void
  onConfirm: (params: {
    shortRecord: EmployeeShortRecord
    paymentAmount: number
    paymentMethod: string
    paymentReference?: string | null
    notes?: string | null
  }) => Promise<void>
}) {
  const [amountText, setAmountText] = useState("")
  const [method, setMethod] = useState("cash")
  const [reference, setReference] = useState("")
  const [notes, setNotes] = useState("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!shortRecord) return
    setAmountText(String(shortRecord.remaining_balance || 0))
    setMethod("cash")
    setReference("")
    setNotes("")
  }, [shortRecord])

  if (!shortRecord) return null
  const payNum = Number(amountText) || 0

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (payNum <= 0) {
      toast.error("Invalid Amount", "Enter payment amount greater than 0.")
      return
    }
    setSaving(true)
    try {
      await onConfirm({
        shortRecord,
        paymentAmount: payNum,
        paymentMethod: method,
        paymentReference: reference.trim() || null,
        notes: notes.trim() || null,
      })
      onClose()
    } catch (err) {
      toast.error("Repayment Failed", getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <UltraModalShell
      open={!!shortRecord}
      onClose={onClose}
      maxWidth="max-w-lg"
      gradient="linear-gradient(135deg, #071b45 0%, #059669 100%)"
      icon={<HandCoins className="w-5 h-5 text-emerald-200" />}
      title={`Settle Short · ${shortRecord.short_code || `#${shortRecord.short_id}`}`}
      subtitle={`${shortRecord.employee?.full_name || `Staff #${shortRecord.user_id}`} · Clear before ${shortRecord.grace_deadline_date}`}
      footer={
        <>
          <span className="text-xs font-bold text-slate-600">
            After Payment:{" "}
            <strong className="text-emerald-700">
              {formatCurrency(Math.max(0, Number(shortRecord.remaining_balance) - payNum))} left
            </strong>
          </span>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="repay-short-form" disabled={saving} className="bg-emerald-600 text-white font-bold">
              {saving ? "Saving..." : "Record Repayment"}
            </Button>
          </div>
        </>
      }
    >
      <form id="repay-short-form" onSubmit={handleSubmit} className="p-5 space-y-4">
        <div className="rounded-2xl bg-[#071b45] text-white p-3.5 grid grid-cols-2 gap-3 text-xs">
          <div>
            <span className="text-blue-200 block">Original Short</span>
            <span className="font-mono font-black text-base">{formatCurrency(shortRecord.amount)}</span>
          </div>
          <div>
            <span className="text-amber-200 block">Remaining Balance</span>
            <span className="font-mono font-black text-base text-amber-300">
              {formatCurrency(shortRecord.remaining_balance)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Amount Paid Now (KES) *</label>
            <input
              type="number"
              step="0.01"
              min="1"
              value={amountText}
              onChange={(e) => setAmountText(e.target.value)}
              required
              className="w-full px-3 py-2.5 bg-white border-2 border-emerald-300 rounded-xl font-mono font-black text-base"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Payment Channel</label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-semibold"
            >
              <option value="cash">Cash at Office</option>
              <option value="mpesa">M-Pesa Till / Paybill</option>
              <option value="bank">Bank Deposit / EFT</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Receipt / M-Pesa Reference</label>
          <input
            type="text"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="e.g. M-Pesa code or office cash voucher"
            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-mono"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Notes</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Received in full by..."
            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm"
          />
        </div>
      </form>
    </UltraModalShell>
  )
}

export default function EmployeeShortsPage() {
  const activeSchema = useMemo(() => getActiveDbSchema(), [])
  const todayIso = useMemo(() => getEatTodayDateIso(), [])

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [tableMissing, setTableMissing] = useState(false)
  const [shorts, setShorts] = useState<EmployeeShortRecord[]>([])
  const [employees, setEmployees] = useState<StaffUserRef[]>([])
  const [stations, setStations] = useState<StationRef[]>([])
  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState<string>("all")
  const [stationFilter, setStationFilter] = useState<number | "all">("all")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [currentUserName, setCurrentUserName] = useState("Station Manager")

  const [showAddModal, setShowAddModal] = useState(false)
  const [repayTarget, setRepayTarget] = useState<EmployeeShortRecord | null>(null)

  useEffect(() => {
    try {
      const raw = localStorage.getItem("currentUser") || localStorage.getItem("user_session")
      if (raw) {
        const parsed = JSON.parse(raw)
        setCurrentUserName(parsed.fullName || parsed.full_name || parsed.username || "Station Manager")
      }
    } catch {
      // Ignore storage error
    }
  }, [])

  const loadData = useCallback(async () => {
    if (!isSupabaseConfigured() || !supabase) {
      setLoading(false)
      return
    }
    setRefreshing(true)
    try {
      const [empRes, stRes, shortsRes] = await Promise.all([
        supabase
          .from("users_new")
          .select("user_id, full_name, username, monthly_salary, role_id")
          .eq("is_active", true)
          .order("full_name"),
        supabase.from("stations").select("station_id, station_name").eq("is_active", true).order("station_name"),
        fetchEmployeeShorts({ limit: 1000 }),
      ])
      setEmployees((empRes.data || []) as StaffUserRef[])
      setStations((stRes.data || []) as StationRef[])
      setShorts(shortsRes.shorts)
      setTableMissing(shortsRes.tableMissing)
    } catch (err) {
      toast.error("Load Failed", getErrorMessage(err))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const filteredShorts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return shorts.filter((s) => {
      if (stationFilter !== "all" && s.station_id && s.station_id !== stationFilter) return false
      if (statusFilter === "payroll_ready") {
        if (!isShortDueForPayrollAutoDeduct(s, todayIso)) return false
      } else if (statusFilter !== "all" && s.status !== statusFilter) {
        return false
      }
      if (q) {
        const hay = `${s.short_code || ""} ${s.employee?.full_name || ""} ${s.description || ""} ${s.category} ${s.notes || ""}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [shorts, stationFilter, statusFilter, searchQuery, todayIso])

  useEffect(() => {
    setPage(1)
  }, [stationFilter, statusFilter, searchQuery])

  const paginatedShorts = useMemo(
    () => filteredShorts.slice((page - 1) * pageSize, page * pageSize),
    [filteredShorts, page, pageSize]
  )

  const kpis = useMemo(() => {
    let totalOriginal = 0
    let unpaidBalance = 0
    let pastCutoffPayrollDue = 0
    let pastCutoffCount = 0
    let repaidDirect = 0
    let deductedInPayroll = 0
    const affectedUsers = new Set<number>()

    shorts.forEach((s) => {
      totalOriginal += Number(s.amount || 0)
      if (s.status === "deducted_in_payroll") {
        deductedInPayroll += Number(s.amount || 0)
      } else {
        repaidDirect += Number(s.amount_paid || 0)
      }
      if (s.status !== "cleared" && s.status !== "deducted_in_payroll" && Number(s.remaining_balance || 0) > 0) {
        unpaidBalance += Number(s.remaining_balance || 0)
        affectedUsers.add(s.user_id)
        if (isShortDueForPayrollAutoDeduct(s, todayIso)) {
          pastCutoffPayrollDue += Number(s.remaining_balance || 0)
          pastCutoffCount += 1
        }
      }
    })

    return {
      totalOriginal,
      unpaidBalance,
      pastCutoffPayrollDue,
      pastCutoffCount,
      repaidDirect,
      deductedInPayroll,
      affectedStaffCount: affectedUsers.size,
    }
  }, [shorts, todayIso])

  const staffChartData = useMemo(() => {
    const map = new Map<number, { name: string; Unpaid: number; Recovered: number }>()
    shorts.forEach((s) => {
      const existing = map.get(s.user_id) || {
        name: (s.employee?.full_name || `Staff #${s.user_id}`).split(" ")[0],
        Unpaid: 0,
        Recovered: 0,
      }
      existing.Unpaid += Number(s.remaining_balance || 0)
      existing.Recovered += Number(s.amount_paid || 0)
      map.set(s.user_id, existing)
    })
    return Array.from(map.values()).slice(0, 10)
  }, [shorts])

  const handleSaveShort = async (input: CreateEmployeeShortInput) => {
    await insertEmployeeShort(input)
    toast.success("Short Recorded", `Grace cutoff set to ${input.graceDeadlineDate} (2nd-of-month rule).`)
    await loadData()
  }

  const handleRepayShort = async (params: {
    shortRecord: EmployeeShortRecord
    paymentAmount: number
    paymentMethod: string
    paymentReference?: string | null
    notes?: string | null
  }) => {
    await recordEmployeeShortRepayment(params)
    toast.success("Short Settled", "Employee repayment recorded cleanly.")
    await loadData()
  }

  const handleDeleteShort = async (shortId: number) => {
    if (!confirm("Delete this employee short entry?")) return
    try {
      await deleteEmployeeShort(shortId)
      toast.success("Deleted", "Employee short removed.")
      await loadData()
    } catch (err) {
      toast.error("Delete Failed", getErrorMessage(err))
    }
  }

  const handleExportExcel = async () => {
    const taxCfg = loadTaxConfig()
    const resolvedStationLabel =
      stationFilter !== "all"
        ? stations.find((s) => s.station_id === stationFilter)?.station_name || "Station"
        : stations[0]?.station_name || "All Stations Enterprise"
    const resolvedCompany =
      taxCfg.companyDisplayName || resolvedStationLabel || "SERVICE STATION ENTERPRISE"

    const staffMap = new Map<
      number,
      {
        employee: string
        count: number
        totalAmount: number
        repaid: number
        deductedPayroll: number
        payrollReadyDue: number
        openBalance: number
      }
    >()
    filteredShorts.forEach((s) => {
      const ex = staffMap.get(s.user_id) || {
        employee: s.employee?.full_name || `Staff #${s.user_id}`,
        count: 0,
        totalAmount: 0,
        repaid: 0,
        deductedPayroll: 0,
        payrollReadyDue: 0,
        openBalance: 0,
      }
      ex.count += 1
      ex.totalAmount += Number(s.amount || 0)
      if (s.status === "deducted_in_payroll") {
        ex.deductedPayroll += Number(s.amount || 0)
      } else {
        ex.repaid += Number(s.amount_paid || 0)
      }
      if (s.status !== "cleared" && s.status !== "deducted_in_payroll") {
        ex.openBalance += Number(s.remaining_balance || 0)
        if (isShortDueForPayrollAutoDeduct(s, todayIso)) {
          ex.payrollReadyDue += Number(s.remaining_balance || 0)
        }
      }
      staffMap.set(s.user_id, ex)
    })
    const staffSummaryRows = Array.from(staffMap.values()).sort((a, b) => b.openBalance - a.openBalance)

    await exportUltraMultiSheetExcel({
      companyName: resolvedCompany,
      companyTagline: "HR Staff Shorts & 2nd-of-Month Auto-Payroll Recovery Suite",
      stationLabel: resolvedStationLabel,
      dateRangeText: `As of ${todayIso} · Rule: Deducted automatically if unpaid after 2nd`,
      fileName: `employee-shorts-${todayIso}`,
      sheets: [
        {
          sheetName: "1. Shorts Register",
          title: "Employee Shorts & Monthly Payroll Recovery Register",
          subtitle: `${filteredShorts.length} short record(s)`,
          tabColorHex: "BE123C",
          accentColorHex: "BE123C",
          summaryItems: [
            { label: "Total Recorded", value: formatCurrency(kpis.totalOriginal) },
            { label: "Payroll Due (After 2nd)", value: formatCurrency(kpis.pastCutoffPayrollDue) },
            { label: "Unpaid Balance", value: formatCurrency(kpis.unpaidBalance) },
            { label: "Recovered / Deducted", value: formatCurrency(kpis.repaidDirect + kpis.deductedInPayroll) },
          ],
          columns: [
            { header: "Short Code", key: "code", minWidth: 16, align: "center", type: "text" },
            { header: "Short Date", key: "shortDate", minWidth: 14, align: "center", type: "text" },
            { header: "Employee Name", key: "employee", minWidth: 24, align: "left", type: "text" },
            { header: "Station", key: "station", minWidth: 18, align: "left", type: "text" },
            { header: "Category", key: "category", minWidth: 22, align: "left", type: "text" },
            { header: "Description / Notes", key: "description", minWidth: 28, align: "left", type: "text" },
            { header: "2nd Cutoff Deadline", key: "deadline", minWidth: 16, align: "center", type: "text" },
            { header: "Total Short", key: "amount", minWidth: 16, align: "right", type: "currency" },
            { header: "Paid / Cleared", key: "paid", minWidth: 16, align: "right", type: "currency" },
            { header: "Unpaid Balance", key: "remaining", minWidth: 16, align: "right", type: "currency" },
            { header: "Payroll Status", key: "status", minWidth: 22, align: "center", type: "text" },
          ],
          rows: filteredShorts.map((s) => ({
            code: s.short_code || `SHRT-${s.short_id}`,
            shortDate: s.short_date,
            employee: s.employee?.full_name || `Staff #${s.user_id}`,
            station: s.station?.station_name || resolvedStationLabel,
            category: s.category.replace(/_/g, " ").toUpperCase(),
            description: s.description || s.notes || "—",
            deadline: s.grace_deadline_date,
            amount: Number(s.amount || 0),
            paid: Number(s.amount_paid || 0),
            remaining: Number(s.remaining_balance || 0),
            status:
              s.status === "deducted_in_payroll"
                ? `DEDUCTED (${s.deducted_pay_period || "PAYROLL"})`
                : isShortDueForPayrollAutoDeduct(s, todayIso)
                ? "PAYROLL DEDUCT DUE"
                : s.status.toUpperCase(),
          })),
          totalsRow: {
            code: `TOTAL (${filteredShorts.length})`,
            shortDate: "",
            employee: "",
            station: "",
            category: "",
            description: "",
            deadline: "",
            amount: filteredShorts.reduce((sum, s) => sum + Number(s.amount || 0), 0),
            paid: filteredShorts.reduce((sum, s) => sum + Number(s.amount_paid || 0), 0),
            remaining: filteredShorts.reduce((sum, s) => sum + Number(s.remaining_balance || 0), 0),
            status: "",
          },
        },
        {
          sheetName: "2. Staff Shorts Summary",
          title: "Employee-by-Employee Shortage & Recovery Position",
          subtitle: `${staffSummaryRows.length} staff member(s)`,
          tabColorHex: "071B45",
          accentColorHex: "071B45",
          summaryItems: [
            { label: "Staff With Shorts", value: String(staffSummaryRows.length) },
            { label: "Due for Payroll Deduct", value: formatCurrency(kpis.pastCutoffPayrollDue) },
            { label: "Total Unpaid", value: formatCurrency(kpis.unpaidBalance) },
          ],
          columns: [
            { header: "Employee Name", key: "employee", minWidth: 26, align: "left", type: "text" },
            { header: "Incidents #", key: "count", minWidth: 12, align: "center", type: "number" },
            { header: "Original Shorts", key: "totalAmount", minWidth: 18, align: "right", type: "currency" },
            { header: "Direct Repayments", key: "repaid", minWidth: 18, align: "right", type: "currency" },
            { header: "Deducted via Payroll", key: "deductedPayroll", minWidth: 18, align: "right", type: "currency" },
            { header: "Due Next Payroll (Past 2nd)", key: "payrollReadyDue", minWidth: 22, align: "right", type: "currency" },
            { header: "Total Unpaid", key: "openBalance", minWidth: 18, align: "right", type: "currency" },
          ],
          rows: staffSummaryRows,
          totalsRow: {
            employee: `TOTAL (${staffSummaryRows.length} employees)`,
            count: staffSummaryRows.reduce((s, r) => s + r.count, 0),
            totalAmount: staffSummaryRows.reduce((s, r) => s + r.totalAmount, 0),
            repaid: staffSummaryRows.reduce((s, r) => s + r.repaid, 0),
            deductedPayroll: staffSummaryRows.reduce((s, r) => s + r.deductedPayroll, 0),
            payrollReadyDue: staffSummaryRows.reduce((s, r) => s + r.payrollReadyDue, 0),
            openBalance: staffSummaryRows.reduce((s, r) => s + r.openBalance, 0),
          },
        },
      ],
    })
  }

  return (
    <DashboardLayout>
      <div className="space-y-5 pb-12">
        {/* Executive Aurora Header */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[26px] border border-white shadow-[0_10px_40px_rgba(12,35,90,0.08)] p-5 sm:p-6">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-[#071b45] text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3 text-rose-300" />
                  STAFF SHORTS &amp; PAYROLL RECOVERY ENGINE
                </span>
                <span className="px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-black">
                  2nd-of-Month Auto-Payroll Rule Active
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2.5">
                <UserMinus className="w-6 h-6 text-rose-600 shrink-0" />
                Employee Shorts &amp; Monthly Payroll Auto-Deduction
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 max-w-3xl">
                Record shift cash shortages, meter variances, or stock shorts per employee. Any short not paid/cleared
                before the <strong>2nd of every month</strong> automatically surfaces in{" "}
                <strong>Payroll → Shorts Deduction</strong> and deducts from net salary.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button type="button" variant="outline" onClick={loadData} disabled={refreshing} className="rounded-xl gap-1.5">
                <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} /> Refresh
              </Button>
              <Button type="button" variant="outline" onClick={handleExportExcel} className="rounded-xl gap-1.5 text-emerald-700 border-emerald-200">
                <FileSpreadsheet className="w-4 h-4" /> Excel
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => window.print()}
                className="rounded-xl gap-1.5"
              >
                <Printer className="w-4 h-4" /> Print
              </Button>
              <Link
                href="/dashboard/payroll"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition"
              >
                Open Payroll <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold gap-1.5 shadow-sm"
              >
                <Plus className="w-4 h-4" /> Enter Employee Short
              </Button>
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: "all", label: `All Shorts (${shorts.length})` },
                { id: "payroll_ready", label: `Past 2nd Cutoff · Payroll Ready (${kpis.pastCutoffCount})` },
                { id: "open", label: "Open" },
                { id: "partially_paid", label: "Partially Paid" },
                { id: "cleared", label: "Cleared Direct" },
                { id: "deducted_in_payroll", label: "Deducted in Payroll" },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStatusFilter(st.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition ${
                    statusFilter === st.id ? "bg-[#071b45] text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={stationFilter === "all" ? "all" : String(stationFilter)}
                onChange={(e) => setStationFilter(e.target.value === "all" ? "all" : Number(e.target.value))}
                className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700"
              >
                <option value="all">All Stations</option>
                {stations.map((s) => (
                  <option key={s.station_id} value={s.station_id}>
                    {s.station_name}
                  </option>
                ))}
              </select>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search staff, short code..."
                  className="pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium w-52 outline-none"
                />
              </div>
            </div>
          </div>
        </div>

        {tableMissing && (
          <div className="rounded-[22px] bg-amber-50/90 border border-amber-200 p-4 flex items-center gap-3 text-xs text-amber-900">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            <span>
              The employee shorts ledger is currently initializing for schema <strong>{activeSchema}</strong>. Contact
              your system administrator if shorts cannot be saved.
            </span>
          </div>
        )}

        {/* 6 UltraHero KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
          <UltraHeroCard
            variant="rose"
            icon={<BadgeAlert className="w-5 h-5 text-white" />}
            label="Past 2nd Cutoff (Payroll Due)"
            value={formatCurrency(kpis.pastCutoffPayrollDue)}
            sublabel={`${kpis.pastCutoffCount} short(s) ready for auto-deduct`}
            badge="AUTO PAYROLL"
          />
          <UltraHeroCard
            variant="amber"
            icon={<ShieldAlert className="w-5 h-5 text-white" />}
            label="Total Unpaid Shorts"
            value={formatCurrency(kpis.unpaidBalance)}
            sublabel={`${kpis.affectedStaffCount} staff with balance`}
            badge="EXPOSURE"
          />
          <UltraHeroCard
            variant="emerald"
            icon={<HandCoins className="w-5 h-5 text-white" />}
            label="Cleared Before Cutoff"
            value={formatCurrency(kpis.repaidDirect)}
            sublabel="Paid direct Cash / M-Pesa"
            badge="REPAID"
          />
          <UltraHeroCard
            variant="purple"
            icon={<Wallet className="w-5 h-5 text-white" />}
            label="Deducted in Payroll"
            value={formatCurrency(kpis.deductedInPayroll)}
            sublabel="Recovered from monthly salaries"
            badge="RECOVERED"
          />
          <UltraHeroCard
            variant="blue"
            icon={<Calendar className="w-5 h-5 text-white" />}
            label="Total Shorts Logged"
            value={formatCurrency(kpis.totalOriginal)}
            sublabel={`${shorts.length} total incidents`}
            badge="ALL TIME"
          />
          <UltraHeroCard
            variant="cyan"
            icon={<Users className="w-5 h-5 text-white" />}
            label="Cutoff Rule Window"
            value="2nd Monthly"
            sublabel={`Today EAT: ${todayIso}`}
            badge="POLICY"
          />
        </div>

        {/* Analytics Chart */}
        {staffChartData.length > 0 && (
          <Card className="bg-white/95 rounded-[24px] border border-white shadow-sm">
            <CardContent className="p-5">
              <h3 className="text-sm font-black text-slate-900 mb-3">
                Staff Shorts Standing: Unpaid vs Recovered / Payroll-Deducted
              </h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={staffChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#475569" }} />
                    <YAxis tick={{ fontSize: 10, fill: "#64748b" }} />
                    <Tooltip formatter={(val: unknown) => formatCurrency(Number(val || 0))} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="Unpaid" fill="#e11d48" radius={[5, 5, 0, 0]} />
                    <Bar dataKey="Recovered" fill="#059669" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Shorts Table */}
        <Card className="bg-white/95 rounded-[26px] border border-white shadow-sm overflow-hidden">
          <CardContent className="p-0 overflow-x-auto">
            {loading ? (
              <div className="p-12 text-center text-sm text-slate-500">Loading employee shorts register...</div>
            ) : (
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-[#071b45] text-white text-[11px] uppercase tracking-wider">
                    <th className="px-4 py-3 text-left">Short Code &amp; Date</th>
                    <th className="px-3 py-3 text-left">Employee</th>
                    <th className="px-3 py-3 text-left">Category &amp; Description</th>
                    <th className="px-3 py-3 text-center">2nd Cutoff Deadline</th>
                    <th className="px-3 py-3 text-right">Short Amount</th>
                    <th className="px-3 py-3 text-right">Paid / Cleared</th>
                    <th className="px-3 py-3 text-right">Unpaid Balance</th>
                    <th className="px-3 py-3 text-center">Payroll Status</th>
                    <th className="px-4 py-3 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedShorts.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-12 text-center text-slate-400">
                        No employee shorts match this filter. Click &quot;Enter Employee Short&quot; to log one.
                      </td>
                    </tr>
                  ) : (
                    paginatedShorts.map((sh) => {
                      const dueForPayroll = isShortDueForPayrollAutoDeduct(sh, todayIso)
                      return (
                        <tr key={sh.short_id} className="hover:bg-rose-50/30 transition">
                          <td className="px-4 py-3">
                            <p className="font-mono font-bold text-slate-900">{sh.short_code || `SHRT-${sh.short_id}`}</p>
                            <p className="text-[10px] text-slate-500">{sh.short_date}</p>
                          </td>
                          <td className="px-3 py-3 font-bold text-slate-900">
                            {sh.employee?.full_name || `Staff #${sh.user_id}`}
                            {sh.station?.station_name && (
                              <span className="block text-[10px] font-normal text-slate-500">{sh.station.station_name}</span>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            <span className="font-semibold text-slate-800 capitalize">{sh.category.replace(/_/g, " ")}</span>
                            <span className="block text-[10.5px] text-slate-500 truncate max-w-xs">
                              {sh.description || sh.notes || "—"}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-center font-mono">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                dueForPayroll
                                  ? "bg-rose-100 text-rose-800"
                                  : sh.status === "cleared" || sh.status === "deducted_in_payroll"
                                  ? "bg-slate-100 text-slate-500"
                                  : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {sh.grace_deadline_date}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right font-mono font-bold">{formatCurrency(sh.amount)}</td>
                          <td className="px-3 py-3 text-right font-mono text-emerald-700">{formatCurrency(sh.amount_paid)}</td>
                          <td className="px-3 py-3 text-right font-mono font-black text-rose-700">
                            {formatCurrency(sh.remaining_balance)}
                          </td>
                          <td className="px-3 py-3 text-center">
                            {sh.status === "deducted_in_payroll" ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px] font-black">
                                <ShieldCheck className="w-3 h-3" /> DEDUCTED ({sh.deducted_pay_period || "PAYROLL"})
                              </span>
                            ) : sh.status === "cleared" ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                                <CheckCircle2 className="w-3 h-3" /> CLEARED
                              </span>
                            ) : dueForPayroll ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-black">
                                <BadgeAlert className="w-3 h-3" /> PAYROLL DEDUCT DUE
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">
                                <Clock className="w-3 h-3" /> GRACE UNTIL {sh.grace_deadline_date}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-center whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {sh.remaining_balance > 0 && sh.status !== "deducted_in_payroll" && (
                                <button
                                  type="button"
                                  onClick={() => setRepayTarget(sh)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold"
                                >
                                  Repay / Clear
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDeleteShort(sh.short_id)}
                                className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-600"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            )}
            <UltraPagination
              totalItems={filteredShorts.length}
              currentPage={page}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              itemLabel="employee shorts"
            />
          </CardContent>
        </Card>
      </div>

      <RecordEmployeeShortModal
        open={showAddModal}
        onClose={() => setShowAddModal(false)}
        employees={employees}
        stations={stations}
        currentUserName={currentUserName}
        onSave={handleSaveShort}
      />

      <RepayEmployeeShortModal
        shortRecord={repayTarget}
        onClose={() => setRepayTarget(null)}
        onConfirm={handleRepayShort}
      />
    </DashboardLayout>
  )
}
