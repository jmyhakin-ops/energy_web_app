"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import Link from "next/link"
import {
  BadgeCheck,
  Banknote,
  Building2,
  Calculator,
  CheckCircle2,
  CreditCard,
  Download,
  FileSpreadsheet,
  FileText,
  Landmark,
  Loader2,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react"
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { UltraHeroCard } from "@/components/ui/ultra-hero-card"
import { UltraModalShell } from "@/components/ui/ultra-modal-shell"
import { UltraPagination } from "@/components/ui/ultra-pagination"
import { toast } from "@/components/ui/toast"
import { formatCurrency, getErrorMessage } from "@/lib/utils"
import { supabase, isSupabaseConfigured } from "@/lib/supabase"
import { exportUltraMultiSheetExcel } from "@/lib/ultra-excel-export"
import { loadTaxConfig } from "@/lib/tax-settings"
import {
  calculateCurrentKenyaTax,
  formatKenyanPeriod,
  type NssfRegimeId,
} from "@/components/finance/kenya-payroll-engine"
import {
  type EmployeeShortRecord,
  fetchEmployeeShorts,
  getEatTodayDateIso,
  isShortDueForPayrollAutoDeduct,
  markShortsDeductedInPayroll,
  parseShortsDeductionTag,
  serializeShortsDeductionTag,
} from "@/lib/employee-shorts"

interface Employee {
  id: string
  full_name: string
  phone_number: string
  national_id: string
  monthly_salary: number
  bank_name: string
  bank_account: string
  kra_pin: string
}

interface PayrollRecord {
  payroll_id: number
  payroll_code: string
  user_id: number
  pay_period: string
  basic_salary: number
  overtime_pay?: number
  allowances?: number
  bonuses?: number
  gross_salary: number
  paye: number
  nhif: number // Stores SHIF 2.75% in DB
  nssf: number
  housing_levy: number
  salary_advance_deduction: number
  other_deductions?: number
  total_deductions: number
  net_salary: number
  payment_method?: string | null
  payment_status: string
  payment_date: string | null
  notes?: string | null
  created_at?: string
  employeeName: string
  employeeKraPin?: string
  employeeBank?: string
  employeeAccount?: string
  shortsDeduction?: number
  shortsCodes?: string[]
}

function generatePayrollCode(): string {
  const d = new Date()
  const rand = Math.floor(Math.random() * 9999)
    .toString()
    .padStart(4, "0")
  return `PAY-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}-${rand}`
}

// ==================== 1. BRIGHT ULTRA KENYA TAX CALCULATOR MODAL ====================

function UltraKenyaTaxCalculatorModal({ onClose }: { onClose: () => void }) {
  const [salary, setSalary] = useState(65000)
  const [allowances, setAllowances] = useState(5000)
  const [overtime, setOvertime] = useState(0)
  const [regime, setRegime] = useState<NssfRegimeId>("2026_phase4")

  const gross = Math.max(0, salary + allowances + overtime)
  const tax = useMemo(() => calculateCurrentKenyaTax(gross, regime), [gross, regime])

  return (
    <UltraModalShell
      open
      onClose={onClose}
      maxWidth="max-w-4xl"
      gradient="linear-gradient(135deg, #059669 0%, #0284c7 52%, #4f46e5 100%)"
      icon={<Calculator className="w-6 h-6 text-white" />}
      title="Kenya Statutory Tax Calculator · KRA PAYE + SHIF 2.75% + NSSF + Housing Levy"
      subtitle="Live interactive Kenya statutory calculator with allowable SHIF/NSSF/AHL relief & PAYE band breakdown"
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/20 border border-white/30 text-[10px] font-black text-white">
          LIVE KENYA LAW
        </span>
      }
      footer={
        <>
          <span className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            Allowable Deductions Before PAYE: {formatCurrency(tax.allowableDeductions)}
          </span>
          <Button type="button" onClick={onClose} className="rounded-xl bg-slate-900 text-white hover:bg-slate-800">
            Done
          </Button>
        </>
      }
    >
      <div className="p-5 sm:p-6 space-y-5 bg-gradient-to-br from-[#f0fdf4] via-[#f0f9ff] to-[#faf5ff]">
        {/* Regime Toggle + Quick Salary Presets */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl p-3.5 border border-emerald-200/70 shadow-sm">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10.5px] font-black uppercase text-slate-500 mr-1">NSSF Regime:</span>
            {(
              [
                { id: "2026_phase4", label: "Feb 2026 Phase 4 (Max 6,480)" },
                { id: "2025_phase3", label: "2025 Phase 3 (Max 4,320)" },
              ] as const
            ).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRegime(r.id)}
                className={`px-3 py-1 rounded-full text-xs font-bold transition ${
                  regime === r.id
                    ? "bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm"
                    : "bg-slate-100 text-slate-600 hover:bg-emerald-50"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {[25000, 45000, 65000, 100000, 180000, 350000].map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setSalary(amt)}
                className="px-2.5 py-1 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-bold"
              >
                {(amt / 1000).toFixed(0)}K
              </button>
            ))}
          </div>
        </div>

        {/* Inputs + Bright Summary Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 bg-white rounded-2xl p-4 border border-blue-100 shadow-sm space-y-3.5">
            <h4 className="text-xs font-black uppercase tracking-wider text-blue-700 flex items-center gap-1.5">
              <Wallet className="w-4 h-4" /> Gross Earnings Setup
            </h4>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Basic Salary (KES)</label>
              <input
                type="number"
                value={salary || ""}
                onChange={(e) => setSalary(Number(e.target.value) || 0)}
                className="w-full px-3.5 py-2.5 rounded-xl border-2 border-blue-200 bg-[#f5f9ff] text-base font-black font-mono text-slate-900 focus:border-blue-500 outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Allowances</label>
                <input
                  type="number"
                  value={allowances || ""}
                  onChange={(e) => setAllowances(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-mono font-bold text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Overtime</label>
                <input
                  type="number"
                  value={overtime || ""}
                  onChange={(e) => setOvertime(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-mono font-bold text-sm"
                />
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-md">
              <div className="flex justify-between items-center">
                <div>
                  <p className="text-[10px] font-bold uppercase text-emerald-100">Net Take-Home Pay</p>
                  <p className="text-2xl font-black font-mono mt-0.5">{formatCurrency(tax.netSalary)}</p>
                </div>
                <div className="text-right">
                  <span className="px-2.5 py-1 rounded-full bg-white/20 text-[11px] font-bold">
                    Gross: {formatCurrency(tax.grossSalary)}
                  </span>
                  <p className="text-[10px] text-emerald-100 mt-1">
                    Tax Burden: {tax.effectiveTaxRatePct}%
                  </p>
                </div>
              </div>
            </div>

            {/* Employer Statutory Mirror */}
            <div className="p-3 rounded-2xl bg-indigo-50/80 border border-indigo-200 text-xs space-y-1">
              <p className="font-black text-indigo-800 text-[11px] uppercase">Employer Monthly Cost</p>
              <div className="flex justify-between">
                <span className="text-indigo-700">Employer NSSF (6%) + AHL (1.5%) + NITA (50)</span>
                <span className="font-mono font-bold text-indigo-900">
                  {formatCurrency(tax.employerNssf + tax.employerHousingLevy + tax.nitaLevy)}
                </span>
              </div>
              <div className="flex justify-between font-black text-indigo-950 pt-1 border-t border-indigo-200">
                <span>Total Cost to Company</span>
                <span className="font-mono">{formatCurrency(tax.totalEmployerCost)}</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm space-y-3.5">
            <h4 className="text-xs font-black uppercase tracking-wider text-purple-700 flex items-center gap-1.5">
              <Landmark className="w-4 h-4" /> Statutory Deductions &amp; KRA PAYE Bands
            </h4>

            {/* 4 Colorful Statutory Tiles */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200">
                <p className="text-[10px] font-bold text-rose-600 uppercase">Net PAYE</p>
                <p className="text-sm font-black font-mono text-rose-800 mt-0.5">{formatCurrency(tax.paye)}</p>
                <p className="text-[9px] text-rose-500">After 2,400 relief</p>
              </div>
              <div className="p-2.5 rounded-xl bg-cyan-50 border border-cyan-200">
                <p className="text-[10px] font-bold text-cyan-600 uppercase">SHIF (2.75%)</p>
                <p className="text-sm font-black font-mono text-cyan-800 mt-0.5">{formatCurrency(tax.shif)}</p>
                <p className="text-[9px] text-cyan-600">Replaced NHIF</p>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
                <p className="text-[10px] font-bold text-amber-600 uppercase">NSSF Tier I+II</p>
                <p className="text-sm font-black font-mono text-amber-800 mt-0.5">{formatCurrency(tax.nssf)}</p>
                <p className="text-[9px] text-amber-600">T1: {tax.nssfTier1} · T2: {tax.nssfTier2}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-purple-50 border border-purple-200">
                <p className="text-[10px] font-bold text-purple-600 uppercase">Housing (1.5%)</p>
                <p className="text-sm font-black font-mono text-purple-800 mt-0.5">{formatCurrency(tax.housingLevy)}</p>
                <p className="text-[9px] text-purple-600">Affordable Levy</p>
              </div>
            </div>

            {/* PAYE Graduated Bands Breakdown */}
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-xs">
                <thead className="bg-[#f4f8ff] text-slate-600 font-bold text-[10px] uppercase border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2 text-left">KRA PAYE Band</th>
                    <th className="px-3 py-2 text-center">Rate</th>
                    <th className="px-3 py-2 text-right">Taxable Slice</th>
                    <th className="px-3 py-2 text-right">Tax Charged</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {tax.payeBands.map((b) => (
                    <tr key={b.label} className={b.taxableSlice > 0 ? "bg-white" : "bg-slate-50/60 opacity-60"}>
                      <td className="px-3 py-1.5 font-semibold text-slate-800">{b.label}</td>
                      <td className="px-3 py-1.5 text-center font-mono font-bold text-blue-700">{b.rateLabel}</td>
                      <td className="px-3 py-1.5 text-right font-mono">{formatCurrency(b.taxableSlice)}</td>
                      <td className="px-3 py-1.5 text-right font-mono font-bold text-rose-700">
                        {formatCurrency(b.taxAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-emerald-50 font-black text-xs border-t border-emerald-200">
                  <tr>
                    <td colSpan={2} className="px-3 py-2 text-emerald-800">
                      Taxable Pay: {formatCurrency(tax.taxableIncome)}
                    </td>
                    <td className="px-3 py-2 text-right text-emerald-700">
                      Relief: -{formatCurrency(tax.personalRelief)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-rose-800">
                      {formatCurrency(tax.paye)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      </div>
    </UltraModalShell>
  )
}

// ==================== 2. BRIGHT ULTRA GENERATE PAYROLL MODAL ====================

function UltraGeneratePayrollModal({
  employees,
  defaultPeriod,
  onGenerate,
  onClose,
}: {
  employees: Employee[]
  defaultPeriod: string
  onGenerate: (data: Record<string, unknown>, deductedShortIds?: number[]) => Promise<void>
  onClose: () => void
}) {
  const [saving, setSaving] = useState(false)
  const [loadingAdvances, setLoadingAdvances] = useState(false)
  const [payPeriod, setPayPeriod] = useState(defaultPeriod)
  const [regime, setRegime] = useState<NssfRegimeId>("2026_phase4")
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null)
  const [approvedAdvances, setApprovedAdvances] = useState(0)
  const [overdueShorts, setOverdueShorts] = useState<EmployeeShortRecord[]>([])
  const [graceShorts, setGraceShorts] = useState<EmployeeShortRecord[]>([])
  const [includeGraceShorts, setIncludeGraceShorts] = useState(false)
  const [shortsDeduction, setShortsDeduction] = useState(0)
  const [existingPayroll, setExistingPayroll] = useState<{ payroll_code: string; payment_status: string } | null>(null)
  const [formData, setFormData] = useState({
    basic_salary: 0,
    overtime_pay: 0,
    allowances: 0,
    bonuses: 0,
    salary_advance: 0,
    other_deductions: 0,
    payment_method: "bank",
    notes: "",
  })

  const activeShortsList = useMemo(
    () => (includeGraceShorts ? [...overdueShorts, ...graceShorts] : overdueShorts),
    [includeGraceShorts, overdueShorts, graceShorts]
  )
  const gross = formData.basic_salary + formData.overtime_pay + formData.allowances + formData.bonuses
  const tax = useMemo(() => calculateCurrentKenyaTax(gross, regime), [gross, regime])
  const totalDeductions = tax.totalStatutory + formData.salary_advance + shortsDeduction + formData.other_deductions
  const netSalary = Math.max(0, gross - totalDeductions)

  const checkEmployeePeriod = async (userId: string, period: string) => {
    if (!supabase || !userId) return
    setLoadingAdvances(true)
    try {
      const uid = parseInt(userId, 10)
      const [advRes, exRes, shortsRes] = await Promise.all([
        supabase
          .from("salary_advances")
          .select("amount")
          .eq("user_id", uid)
          .eq("repayment_month", period)
          .eq("status", "approved"),
        supabase
          .from("payroll")
          .select("payroll_code, payment_status")
          .eq("user_id", uid)
          .eq("pay_period", period)
          .maybeSingle(),
        fetchEmployeeShorts({ userId: uid, limit: 200 }),
      ])

      const advSum = (advRes.data || []).reduce((s, a) => s + Number(a.amount || 0), 0)
      setApprovedAdvances(advSum)
      setFormData((prev) => ({ ...prev, salary_advance: advSum }))
      setExistingPayroll((exRes.data as { payroll_code: string; payment_status: string } | null) || null)

      const todayIso = getEatTodayDateIso()
      const periodCutoffIso = `${period}-02`
      const effectiveCheckIso = todayIso > periodCutoffIso ? todayIso : todayIso
      const openList = shortsRes.shorts.filter(
        (s) => s.status !== "cleared" && s.status !== "deducted_in_payroll" && Number(s.remaining_balance || 0) > 0
      )
      const pastDue = openList.filter((s) => isShortDueForPayrollAutoDeduct(s, effectiveCheckIso))
      const inGrace = openList.filter((s) => !isShortDueForPayrollAutoDeduct(s, effectiveCheckIso))
      setOverdueShorts(pastDue)
      setGraceShorts(inGrace)
      setIncludeGraceShorts(false)
      const pastSum = Number(pastDue.reduce((sum, s) => sum + Number(s.remaining_balance || 0), 0).toFixed(2))
      setShortsDeduction(pastSum)
    } finally {
      setLoadingAdvances(false)
    }
  }

  const handleEmployeeSelect = async (userId: string) => {
    const emp = employees.find((e) => e.id === userId) || null
    setSelectedEmployee(emp)
    if (emp) {
      setFormData((prev) => ({ ...prev, basic_salary: emp.monthly_salary || 0 }))
      await checkEmployeePeriod(emp.id, payPeriod)
    } else {
      setExistingPayroll(null)
      setApprovedAdvances(0)
    }
  }

  const handlePeriodChange = async (period: string) => {
    setPayPeriod(period)
    if (selectedEmployee) {
      await checkEmployeePeriod(selectedEmployee.id, period)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedEmployee) {
      toast.error("Select Employee", "Choose a staff member to generate payroll")
      return
    }
    if (existingPayroll) {
      toast.error(
        "Duplicate Pay Period",
        `${selectedEmployee.full_name} already has payroll ${existingPayroll.payroll_code} for ${payPeriod}`
      )
      return
    }

    setSaving(true)
    try {
      const baseNote =
        formData.notes || `KRA SHIF 2.75% + ${regime === "2026_phase4" ? "NSSF 2026" : "NSSF 2025"} + AHL 1.5%`
      const deductedIds = shortsDeduction > 0 ? activeShortsList.map((s) => s.short_id) : []
      const deductedCodes =
        shortsDeduction > 0
          ? activeShortsList.map((s) => s.short_code || `SHRT-${s.short_id}`)
          : []
      const notesWithShorts =
        shortsDeduction > 0
          ? serializeShortsDeductionTag(
              {
                version: 1,
                amount: Number(shortsDeduction.toFixed(2)),
                shortIds: deductedIds,
                shortCodes: deductedCodes,
              },
              baseNote
            )
          : baseNote

      await onGenerate(
        {
          payroll_code: generatePayrollCode(),
          user_id: parseInt(selectedEmployee.id, 10),
          pay_period: payPeriod,
          basic_salary: formData.basic_salary,
          overtime_pay: formData.overtime_pay,
          allowances: formData.allowances,
          bonuses: formData.bonuses,
          gross_salary: gross,
          paye: tax.paye,
          nhif: tax.shif, // Stores SHIF 2.75% into legacy column safely
          nssf: tax.nssf,
          housing_levy: tax.housingLevy,
          salary_advance_deduction: formData.salary_advance,
          other_deductions: Number((formData.other_deductions + shortsDeduction).toFixed(2)),
          total_deductions: Number(totalDeductions.toFixed(2)),
          net_salary: Number(netSalary.toFixed(2)),
          payment_method: formData.payment_method,
          payment_status: "pending",
          notes: notesWithShorts,
        },
        deductedIds
      )
      onClose()
    } catch (error) {
      toast.error("Generate Failed", getErrorMessage(error, "Could not save payroll run"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <UltraModalShell
      open
      onClose={onClose}
      maxWidth="max-w-4xl"
      gradient="linear-gradient(135deg, #059669 0%, #2563eb 52%, #7c3aed 100%)"
      icon={<Wallet className="w-6 h-6 text-white" />}
      title="Generate Bright Kenya Payroll Run"
      subtitle="Auto-syncs approved salary advances, applies current KRA PAYE + SHIF 2.75% + NSSF + Housing Levy"
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/20 border border-white/30 text-[10px] font-black text-white">
          {formatKenyanPeriod(payPeriod)}
        </span>
      }
      footer={
        <>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 font-semibold">
            <BadgeCheck className="w-4 h-4 text-emerald-600" />
            <span>Employer NSSF+AHL+NITA: {formatCurrency(tax.employerNssf + tax.employerHousingLevy + tax.nitaLevy)}</span>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={onClose} className="rounded-xl">
              Cancel
            </Button>
            <Button
              type="submit"
              form="ultra-payroll-form"
              disabled={saving || !!existingPayroll}
              className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-bold shadow-md disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {existingPayroll ? "Already Processed" : `Confirm & Save (${formatCurrency(netSalary)})`}
            </Button>
          </div>
        </>
      }
    >
      <form
        id="ultra-payroll-form"
        onSubmit={handleSubmit}
        className="p-5 sm:p-6 space-y-5 bg-gradient-to-br from-[#ecfdf5] via-[#eff6ff] to-[#faf5ff]"
      >
        {/* Top Row: Employee, Period, Regime */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-white p-4 rounded-2xl border border-blue-100 shadow-sm">
          <div>
            <label className="block text-[10.5px] font-black uppercase text-slate-500 mb-1">Staff Member *</label>
            <select
              value={selectedEmployee?.id || ""}
              onChange={(e) => handleEmployeeSelect(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-bold text-slate-900 outline-none focus:ring-2 focus:ring-emerald-500"
              required
            >
              <option value="">Choose Employee...</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.full_name} ({formatCurrency(e.monthly_salary || 0)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10.5px] font-black uppercase text-slate-500 mb-1">Pay Period *</label>
            <input
              type="month"
              value={payPeriod}
              onChange={(e) => handlePeriodChange(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-bold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
          </div>

          <div>
            <label className="block text-[10.5px] font-black uppercase text-slate-500 mb-1">NSSF Tier Schedule</label>
            <select
              value={regime}
              onChange={(e) => setRegime(e.target.value as NssfRegimeId)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-bold text-slate-900 outline-none focus:ring-2 focus:ring-purple-500"
            >
              <option value="2026_phase4">Feb 2026 Phase 4 (Max KES 6,480)</option>
              <option value="2025_phase3">2025 Phase 3 (Max KES 4,320)</option>
            </select>
          </div>
        </div>

        {/* Employee KRA & Bank Strip */}
        {selectedEmployee && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs shadow-sm">
            <span className="font-black flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-300" />
              {selectedEmployee.full_name}
            </span>
            <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-blue-100">
              <span>KRA PIN: {selectedEmployee.kra_pin || "Not Set"}</span>
              <span>Bank: {selectedEmployee.bank_name || "M-Pesa / Cash"}</span>
              <span>Acc: {selectedEmployee.bank_account || selectedEmployee.phone_number || "—"}</span>
            </div>
          </div>
        )}

        {existingPayroll && selectedEmployee && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border-2 border-rose-300 text-rose-800 text-xs font-bold">
            Payroll {existingPayroll.payroll_code} is already processed for {selectedEmployee.full_name} in {payPeriod} (Status:{" "}
            {existingPayroll.payment_status.toUpperCase()}). Switch month to generate another run.
          </div>
        )}

        {/* Earnings & Non-Statutory Deductions */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl p-4 border border-emerald-200/80 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase text-emerald-700">1. Earnings Components</span>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-mono text-xs font-black">
                Gross: {formatCurrency(gross)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { key: "basic_salary" as const, label: "Basic Salary" },
                { key: "overtime_pay" as const, label: "Overtime Pay" },
                { key: "allowances" as const, label: "Allowances" },
                { key: "bonuses" as const, label: "Bonuses" },
              ].map((f) => (
                <div key={f.key}>
                  <label className="block text-[10.5px] font-bold text-slate-500 mb-1">{f.label}</label>
                  <input
                    type="number"
                    min="0"
                    value={formData[f.key] || ""}
                    onChange={(e) => setFormData({ ...formData, [f.key]: Number(e.target.value) || 0 })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] font-mono font-bold text-sm text-slate-900 focus:bg-white focus:border-emerald-500 outline-none"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-amber-200/80 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase text-amber-700">2. Advances &amp; Method</span>
              {loadingAdvances ? (
                <span className="text-[10px] text-amber-600 font-bold">Checking advances...</span>
              ) : approvedAdvances > 0 ? (
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">
                  Auto-Loaded {formatCurrency(approvedAdvances)}
                </span>
              ) : null}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10.5px] font-bold text-slate-500 mb-1">Advance Deduction</label>
                <input
                  type="number"
                  min="0"
                  value={formData.salary_advance || ""}
                  onChange={(e) => setFormData({ ...formData, salary_advance: Number(e.target.value) || 0 })}
                  className="w-full px-3 py-2 rounded-xl border border-amber-200 bg-amber-50/70 font-mono font-bold text-sm text-amber-900"
                />
              </div>
              <div>
                <label className="block text-[10.5px] font-bold text-rose-600 mb-1">
                  Shorts Deduction (Unpaid by 2nd)
                </label>
                <input
                  type="number"
                  min="0"
                  value={shortsDeduction || ""}
                  onChange={(e) => setShortsDeduction(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-xl border border-rose-200 bg-rose-50/70 font-mono font-bold text-sm text-rose-900"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-[10.5px] font-bold text-slate-500 mb-1">Other Manual Deductions</label>
                <input
                  type="number"
                  min="0"
                  value={formData.other_deductions || ""}
                  onChange={(e) => setFormData({ ...formData, other_deductions: Number(e.target.value) || 0 })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] font-mono font-bold text-sm"
                />
              </div>
            </div>

            {(overdueShorts.length > 0 || graceShorts.length > 0) && (
              <div className="rounded-xl bg-rose-50/80 border border-rose-200 p-3 space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-black text-rose-800">
                    Employee Shorts ({overdueShorts.length} past 2nd cutoff auto-deducted)
                  </span>
                  {graceShorts.length > 0 && (
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeGraceShorts}
                        onChange={(e) => {
                          const checked = e.target.checked
                          setIncludeGraceShorts(checked)
                          const nextList = checked ? [...overdueShorts, ...graceShorts] : overdueShorts
                          setShortsDeduction(
                            Number(nextList.reduce((s, x) => s + Number(x.remaining_balance || 0), 0).toFixed(2))
                          )
                        }}
                      />
                      Include {graceShorts.length} active grace short(s) too
                    </label>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeShortsList.map((s) => (
                    <span
                      key={s.short_id}
                      className="px-2 py-0.5 rounded-full bg-white border border-rose-200 font-mono text-[10px] font-bold text-rose-900"
                    >
                      {s.short_code || `SHRT-${s.short_id}`}: {formatCurrency(s.remaining_balance)} (due {s.grace_deadline_date})
                    </span>
                  ))}
                </div>
              </div>
            )}
            <div>
              <label className="block text-[10.5px] font-bold text-slate-500 mb-1">Disbursement Channel</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: "bank", label: "Bank EFT" },
                  { id: "mpesa", label: "M-Pesa B2C" },
                  { id: "cash", label: "Cash" },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setFormData({ ...formData, payment_method: m.id })}
                    className={`py-2 rounded-xl text-xs font-bold border transition ${
                      formData.payment_method === m.id
                        ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                        : "bg-white text-slate-600 border-slate-200 hover:border-blue-300"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Vibrant Auto-Calculated Kenya Statutory Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
          {[
            { label: "Taxable Pay", val: tax.taxableIncome, cls: "bg-blue-50 border-blue-200 text-blue-800" },
            { label: "KRA PAYE", val: tax.paye, cls: "bg-rose-50 border-rose-200 text-rose-800" },
            { label: "SHIF (2.75%)", val: tax.shif, cls: "bg-cyan-50 border-cyan-200 text-cyan-800" },
            { label: "NSSF (6%)", val: tax.nssf, cls: "bg-amber-50 border-amber-200 text-amber-800" },
            { label: "Housing (1.5%)", val: tax.housingLevy, cls: "bg-purple-50 border-purple-200 text-purple-800" },
            { label: "Net Take-Home", val: netSalary, cls: "bg-emerald-500 border-emerald-600 text-white" },
          ].map((s) => (
            <div key={s.label} className={`p-3 rounded-2xl border ${s.cls}`}>
              <p className="text-[10px] font-bold uppercase opacity-80">{s.label}</p>
              <p className="text-sm font-black font-mono mt-1 truncate">{formatCurrency(s.val)}</p>
            </div>
          ))}
        </div>
      </form>
    </UltraModalShell>
  )
}

// ==================== 3. PRINTABLE OFFICIAL PAYSLIP MODAL ====================

function UltraPayslipModal({
  record,
  onClose,
}: {
  record: PayrollRecord | null
  onClose: () => void
}) {
  if (!record) return null
  return (
    <UltraModalShell
      open
      onClose={onClose}
      maxWidth="max-w-lg"
      gradient="linear-gradient(135deg, #0284c7 0%, #059669 100%)"
      icon={<FileText className="w-5 h-5 text-white" />}
      title={`Employee Payslip · ${record.payroll_code}`}
      subtitle={`${record.employeeName} · ${formatKenyanPeriod(record.pay_period)}`}
      footer={
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => window.print()} className="rounded-xl">
            <Printer className="w-4 h-4" /> Print Payslip
          </Button>
          <Button type="button" onClick={onClose} className="rounded-xl bg-slate-900 text-white">
            Close
          </Button>
        </div>
      }
    >
      <div className="p-5 space-y-4 bg-white">
        <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white flex justify-between items-center">
          <div>
            <p className="text-[10px] uppercase font-bold text-emerald-100">Net Paid Amount</p>
            <p className="text-2xl font-black font-mono">{formatCurrency(record.net_salary)}</p>
          </div>
          <span className="px-3 py-1 rounded-full bg-white/20 text-xs font-black uppercase">
            {record.payment_status}
          </span>
        </div>

        <div className="text-xs bg-[#f8fbff] rounded-2xl border border-slate-200 divide-y divide-slate-200/70">
          <div className="px-4 py-2 flex justify-between">
            <span className="text-slate-500">Employee &amp; KRA PIN</span>
            <span className="font-bold text-slate-900">
              {record.employeeName} {record.employeeKraPin ? `(${record.employeeKraPin})` : ""}
            </span>
          </div>
          <div className="px-4 py-2 flex justify-between">
            <span className="text-slate-500">Gross Earnings</span>
            <span className="font-mono font-bold text-blue-700">{formatCurrency(record.gross_salary)}</span>
          </div>
          <div className="px-4 py-2 flex justify-between">
            <span className="text-slate-500">KRA PAYE</span>
            <span className="font-mono text-rose-700">-{formatCurrency(record.paye)}</span>
          </div>
          <div className="px-4 py-2 flex justify-between">
            <span className="text-slate-500">SHIF (2.75%)</span>
            <span className="font-mono text-rose-700">-{formatCurrency(record.nhif)}</span>
          </div>
          <div className="px-4 py-2 flex justify-between">
            <span className="text-slate-500">NSSF (Tier I + II)</span>
            <span className="font-mono text-rose-700">-{formatCurrency(record.nssf)}</span>
          </div>
          <div className="px-4 py-2 flex justify-between">
            <span className="text-slate-500">Affordable Housing Levy (1.5%)</span>
            <span className="font-mono text-rose-700">-{formatCurrency(record.housing_levy)}</span>
          </div>
          <div className="px-4 py-2 flex justify-between">
            <span className="text-slate-500">Salary Advance Recovery</span>
            <span className="font-mono text-amber-700">-{formatCurrency(record.salary_advance_deduction)}</span>
          </div>
          <div className="px-4 py-2 flex justify-between">
            <span className="text-slate-500">
              Employee Shorts Deduction{" "}
              {record.shortsCodes && record.shortsCodes.length > 0 ? `(${record.shortsCodes.join(", ")})` : ""}
            </span>
            <span className="font-mono text-rose-700 font-bold">
              -{formatCurrency(record.shortsDeduction ?? 0)}
            </span>
          </div>
          {Number(record.other_deductions || 0) - Number(record.shortsDeduction || 0) > 0 && (
            <div className="px-4 py-2 flex justify-between">
              <span className="text-slate-500">Other Deductions</span>
              <span className="font-mono text-rose-700">
                -{formatCurrency(Math.max(0, Number(record.other_deductions || 0) - Number(record.shortsDeduction || 0)))}
              </span>
            </div>
          )}
          <div className="px-4 py-2.5 flex justify-between font-black bg-emerald-50">
            <span className="text-emerald-900">Net Take-Home Pay</span>
            <span className="font-mono text-emerald-700">{formatCurrency(record.net_salary)}</span>
          </div>
        </div>
      </div>
    </UltraModalShell>
  )
}

// ==================== 4. MAIN BRIGHT ULTRA PAYROLL PAGE ====================

export default function PayrollPage() {
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [employees, setEmployees] = useState<Employee[]>([])
  const [allPayroll, setAllPayroll] = useState<PayrollRecord[]>([])
  const [payPeriod, setPayPeriod] = useState(new Date().toISOString().slice(0, 7))
  const [showAllPeriods, setShowAllPeriods] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [showCalculator, setShowCalculator] = useState(false)
  const [showGenerateModal, setShowGenerateModal] = useState(false)
  const [viewPayslip, setViewPayslip] = useState<PayrollRecord | null>(null)

  const fetchData = useCallback(async (isManual = false) => {
    if (!isSupabaseConfigured() || !supabase) {
      toast.error("Database Error", "Supabase is not configured")
      setLoading(false)
      return
    }
    if (isManual) setRefreshing(true)
    else setLoading(true)

    try {
      const [empRes, payRes] = await Promise.all([
        supabase
          .from("users_new")
          .select("user_id, full_name, mobile_no, national_id, monthly_salary, bank_name, bank_account, kra_pin")
          .eq("is_active", true)
          .order("full_name"),
        supabase.from("payroll").select("*").order("created_at", { ascending: false }).limit(400),
      ])

      const empMap = new Map<number, Employee>()
      const empList: Employee[] = (empRes.data || []).map((u: Record<string, unknown>) => {
        const emp: Employee = {
          id: String(u.user_id || ""),
          full_name: String(u.full_name || "Staff"),
          phone_number: String(u.mobile_no || ""),
          national_id: String(u.national_id || ""),
          monthly_salary: Number(u.monthly_salary || 0),
          bank_name: String(u.bank_name || ""),
          bank_account: String(u.bank_account || ""),
          kra_pin: String(u.kra_pin || ""),
        }
        empMap.set(Number(u.user_id), emp)
        return emp
      })
      setEmployees(empList)

      const enriched: PayrollRecord[] = (payRes.data || []).map((p: Record<string, unknown>) => {
        const emp = empMap.get(Number(p.user_id))
        const meta = parseShortsDeductionTag(p.notes as string | null | undefined)
        return {
          ...(p as unknown as PayrollRecord),
          employeeName: emp?.full_name || `Employee #${p.user_id}`,
          employeeKraPin: emp?.kra_pin || "",
          employeeBank: emp?.bank_name || "",
          employeeAccount: emp?.bank_account || "",
          shortsDeduction: meta?.amount ?? 0,
          shortsCodes: meta?.shortCodes ?? [],
        }
      })
      setAllPayroll(enriched)
    } catch (error) {
      toast.error("Load Failed", getErrorMessage(error, "Could not load payroll records"))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    fetchData(false)
  }, [fetchData])

  const displayedRecords = useMemo(() => {
    return allPayroll.filter((p) => {
      if (!showAllPeriods && p.pay_period !== payPeriod) return false
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase()
        if (
          !p.employeeName.toLowerCase().includes(q) &&
          !p.payroll_code.toLowerCase().includes(q) &&
          !p.pay_period.toLowerCase().includes(q)
        ) {
          return false
        }
      }
      return true
    })
  }, [allPayroll, showAllPeriods, payPeriod, searchQuery])

  useEffect(() => {
    setPage(1)
  }, [showAllPeriods, payPeriod, searchQuery])

  const paginatedRecords = useMemo(
    () => displayedRecords.slice((page - 1) * pageSize, page * pageSize),
    [displayedRecords, page, pageSize]
  )

  const handleGeneratePayroll = async (data: Record<string, unknown>, deductedShortIds?: number[]) => {
    if (!supabase) throw new Error("Database not configured")
    const { data: insertedRows, error } = await supabase.from("payroll").insert([data]).select("payroll_id")
    if (error) throw error
    const createdPayrollId = Array.isArray(insertedRows) && insertedRows[0] ? Number(insertedRows[0].payroll_id) : null
    if (deductedShortIds && deductedShortIds.length > 0) {
      await markShortsDeductedInPayroll({
        shortIds: deductedShortIds,
        payrollId: createdPayrollId,
        payPeriod: String(data.pay_period || payPeriod),
      })
    }
    toast.success("Payroll Generated", "Kenya SHIF + NSSF + PAYE + Employee Shorts saved cleanly")
    await fetchData(true)
  }

  const handleMarkPaid = async (payrollId: number) => {
    if (!supabase) return
    const { error } = await supabase
      .from("payroll")
      .update({ payment_status: "paid", payment_date: new Date().toISOString() })
      .eq("payroll_id", payrollId)
    if (error) toast.error("Error", error.message)
    else {
      toast.success("Salary Disbursed", "Payroll marked as paid")
      await fetchData(true)
    }
  }

  const kpis = useMemo(() => {
    const src = displayedRecords
    const totalGross = src.reduce((s, p) => s + Number(p.gross_salary || 0), 0)
    const totalNet = src.reduce((s, p) => s + Number(p.net_salary || 0), 0)
    const totalPaye = src.reduce((s, p) => s + Number(p.paye || 0), 0)
    const totalStatutory = src.reduce(
      (s, p) => s + Number(p.paye || 0) + Number(p.nhif || 0) + Number(p.nssf || 0) + Number(p.housing_levy || 0),
      0
    )
    const totalAdvances = src.reduce((s, p) => s + Number(p.salary_advance_deduction || 0), 0)
    const paidCount = src.filter((p) => p.payment_status === "paid").length
    const pendingCount = src.length - paidCount
    return { totalGross, totalNet, totalPaye, totalStatutory, totalAdvances, paidCount, pendingCount }
  }, [displayedRecords])

  // Real data-driven curvy sparkline waves (using chronological payroll records + employee base salaries!)
  const kpiWaves = useMemo(() => {
    const chrono = [...displayedRecords].reverse()
    return {
      employees: employees.map((e) => e.monthly_salary || 0),
      gross: chrono.map((r) => r.gross_salary || 0),
      paye: chrono.map((r) => r.paye || 0),
      statutory: chrono.map((r) => (r.paye || 0) + (r.nhif || 0) + (r.nssf || 0) + (r.housing_levy || 0)),
      advances: chrono.map((r) => r.salary_advance_deduction || 0),
      net: chrono.map((r) => r.net_salary || 0),
    }
  }, [displayedRecords, employees])

  // Period-by-period chart series
  const periodChartSeries = useMemo(() => {
    const map = new Map<string, { period: string; gross: number; net: number; statutory: number }>()
    allPayroll.forEach((r) => {
      if (!map.has(r.pay_period)) {
        map.set(r.pay_period, { period: r.pay_period, gross: 0, net: 0, statutory: 0 })
      }
      const pt = map.get(r.pay_period)!
      pt.gross += r.gross_salary || 0
      pt.net += r.net_salary || 0
      pt.statutory += (r.paye || 0) + (r.nhif || 0) + (r.nssf || 0) + (r.housing_levy || 0)
    })
    return Array.from(map.values()).sort((a, b) => a.period.localeCompare(b.period))
  }, [allPayroll])

  const exportCsv = () => {
    if (displayedRecords.length === 0) {
      toast.error("No Records", "Nothing to export")
      return
    }
    const headers = ["Payroll_Code", "Period", "Employee", "Gross_KES", "PAYE_KES", "SHIF_KES", "NSSF_KES", "Housing_KES", "Advances_KES", "Shorts_KES", "Net_KES", "Status"]
    const rows = [
      headers.join(","),
      ...displayedRecords.map((p) =>
        [
          `"${p.payroll_code}"`,
          `"${p.pay_period}"`,
          `"${p.employeeName}"`,
          p.gross_salary,
          p.paye,
          p.nhif,
          p.nssf,
          p.housing_levy,
          p.salary_advance_deduction,
          p.shortsDeduction ?? 0,
          p.net_salary,
          `"${p.payment_status}"`,
        ].join(",")
      ),
    ]
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `alpha-payroll-${payPeriod}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success("CSV Exported", `${displayedRecords.length} payroll runs downloaded`)
  }

  const exportExcel = async () => {
    if (displayedRecords.length === 0) {
      toast.error("No Records", "Nothing to export")
      return
    }
    const taxCfg = loadTaxConfig()
    const totalShortsAmt = displayedRecords.reduce((s, p) => s + Number(p.shortsDeduction || 0), 0)
    await exportUltraMultiSheetExcel({
      companyName: taxCfg.companyDisplayName || "SERVICE STATION ENTERPRISE",
      companyTagline: "Kenya KRA Statutory Payroll (PAYE, SHIF 2.75%, NSSF, Housing 1.5%, Advances & Shorts)",
      stationLabel: showAllPeriods ? "All Pay Periods" : formatKenyanPeriod(payPeriod),
      dateRangeText: showAllPeriods ? "All Historical Runs" : formatKenyanPeriod(payPeriod),
      fileName: `payroll-register-${payPeriod}`,
      sheets: [
        {
          sheetName: "1. Payroll Ledger",
          title: "Monthly Payroll & Statutory Deductions Schedule",
          subtitle: `${displayedRecords.length} payroll run(s)`,
          tabColorHex: "059669",
          accentColorHex: "071B45",
          summaryItems: [
            { label: "Gross Payroll", value: formatCurrency(kpis.totalGross) },
            { label: "Total Statutory Tax", value: formatCurrency(kpis.totalStatutory) },
            { label: "Advances Recovered", value: formatCurrency(kpis.totalAdvances) },
            { label: "Employee Shorts", value: formatCurrency(totalShortsAmt) },
            { label: "Net Disbursable Pay", value: formatCurrency(kpis.totalNet) },
          ],
          columns: [
            { header: "Payroll Code", key: "code", minWidth: 16, align: "center", type: "text" },
            { header: "Pay Period", key: "period", minWidth: 12, align: "center", type: "text" },
            { header: "Employee Name", key: "employee", minWidth: 24, align: "left", type: "text" },
            { header: "KRA PIN", key: "kraPin", minWidth: 15, align: "center", type: "text" },
            { header: "Bank & Account", key: "bank", minWidth: 22, align: "left", type: "text" },
            { header: "Gross Pay", key: "gross", minWidth: 16, align: "right", type: "currency" },
            { header: "PAYE", key: "paye", minWidth: 14, align: "right", type: "currency" },
            { header: "SHIF 2.75%", key: "shif", minWidth: 14, align: "right", type: "currency" },
            { header: "NSSF", key: "nssf", minWidth: 14, align: "right", type: "currency" },
            { header: "Housing 1.5%", key: "housing", minWidth: 15, align: "right", type: "currency" },
            { header: "Advances", key: "advances", minWidth: 14, align: "right", type: "currency" },
            { header: "Employee Shorts", key: "shorts", minWidth: 16, align: "right", type: "currency" },
            { header: "Net Take-Home", key: "net", minWidth: 17, align: "right", type: "currency" },
            { header: "Status", key: "status", minWidth: 12, align: "center", type: "text" },
          ],
          rows: displayedRecords.map((p) => ({
            code: p.payroll_code,
            period: p.pay_period,
            employee: p.employeeName,
            kraPin: p.employeeKraPin || "—",
            bank: p.employeeBank ? `${p.employeeBank} ${p.employeeAccount || ""}`.trim() : "—",
            gross: Number(p.gross_salary || 0),
            paye: Number(p.paye || 0),
            shif: Number(p.nhif || 0),
            nssf: Number(p.nssf || 0),
            housing: Number(p.housing_levy || 0),
            advances: Number(p.salary_advance_deduction || 0),
            shorts: Number(p.shortsDeduction || 0),
            net: Number(p.net_salary || 0),
            status: (p.payment_status || "pending").toUpperCase(),
          })),
          totalsRow: {
            code: `TOTAL (${displayedRecords.length})`,
            period: "",
            employee: "",
            kraPin: "",
            bank: "",
            gross: kpis.totalGross,
            paye: kpis.totalPaye,
            shif: displayedRecords.reduce((s, p) => s + Number(p.nhif || 0), 0),
            nssf: displayedRecords.reduce((s, p) => s + Number(p.nssf || 0), 0),
            housing: displayedRecords.reduce((s, p) => s + Number(p.housing_levy || 0), 0),
            advances: kpis.totalAdvances,
            shorts: totalShortsAmt,
            net: kpis.totalNet,
            status: "",
          },
        },
      ],
    })
    toast.success("Excel Exported", `${displayedRecords.length} payroll runs downloaded`)
  }

  return (
    <DashboardLayout>
      <div className="space-y-5">
        {/* 1. BRIGHT AURORA HEADER */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_30px_rgba(15,40,95,0.07)] p-4 sm:p-5 space-y-3.5 no-print">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div
                className="w-12 h-12 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-[0_8px_24px_rgba(16,185,129,0.3)]"
                style={{ background: "linear-gradient(135deg, #059669 0%, #0284c7 55%, #4f46e5 100%)" }}
              >
                <Wallet className="w-6 h-6 text-white" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                    Kenya Statutory Payroll &amp; Tax Suite
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10.5px] font-extrabold">
                    <Sparkles className="w-3 h-3" />
                    KRA PAYE · SHIF 2.75% · NSSF Tier I/II · AHL 1.5%
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Bright payroll processing, live salary advance auto-deductions, KRA bands simulator &amp; instant printable payslips
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="hidden 2xl:flex items-center gap-1.5 mr-1">
                <Link href="/dashboard/advances" className="px-3 py-1.5 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 text-xs font-bold">
                  Advances
                </Link>
                <Link href="/dashboard/shorts" className="px-3 py-1.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold">
                  Employee Shorts
                </Link>
                <Link href="/dashboard/expenses" className="px-3 py-1.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold">
                  Expenses
                </Link>
                <Link href="/dashboard/vouchers" className="px-3 py-1.5 rounded-full bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold">
                  Vouchers
                </Link>
                <Link href="/dashboard/accounting" className="px-3 py-1.5 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold">
                  Accounting
                </Link>
              </div>

              <Button
                type="button"
                onClick={() => setShowCalculator(true)}
                className="rounded-full gap-1.5 text-xs font-bold bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm"
              >
                <Calculator className="w-3.5 h-3.5" /> Kenya Tax Calculator
              </Button>
              <Button
                type="button"
                onClick={() => setShowGenerateModal(true)}
                className="rounded-full gap-1.5 text-xs font-bold bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" /> Generate Payroll
              </Button>
              <Button variant="outline" onClick={exportExcel} className="rounded-full gap-1.5 text-xs font-bold border-emerald-200 text-emerald-700 hover:bg-emerald-50">
                <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
              </Button>
              <Button variant="outline" onClick={exportCsv} className="rounded-full gap-1.5 text-xs font-bold">
                <Download className="w-3.5 h-3.5" /> CSV
              </Button>
              <Button variant="outline" onClick={() => fetchData(true)} className="rounded-full gap-1.5 text-xs font-bold">
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
              </Button>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAllPeriods(true)}
                className={`px-3 py-1 rounded-full text-xs font-bold transition ${
                  showAllPeriods ? "bg-slate-900 text-white" : "bg-[#f4f7fc] text-slate-600"
                }`}
              >
                All Pay Periods ({allPayroll.length})
              </button>
              <button
                type="button"
                onClick={() => setShowAllPeriods(false)}
                className={`px-3 py-1 rounded-full text-xs font-bold transition ${
                  !showAllPeriods ? "bg-emerald-600 text-white" : "bg-[#f4f7fc] text-slate-600"
                }`}
              >
                Month: {formatKenyanPeriod(payPeriod)}
              </button>
              <input
                type="month"
                value={payPeriod}
                onChange={(e) => {
                  setPayPeriod(e.target.value)
                  setShowAllPeriods(false)
                }}
                className="px-3 py-1 rounded-full border border-slate-200 bg-[#f8fbff] text-xs font-bold"
              />
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search employee or payroll code..."
                className="pl-8 pr-3 py-1.5 rounded-full border border-slate-200 bg-[#f8fbff] text-xs font-medium outline-none focus:border-emerald-500 w-56"
              />
            </div>
          </div>
        </div>

        {/* 2. 6 BRIGHT WAVY LIVE-DATA HERO CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
          <UltraHeroCard
            variant="blue"
            icon={<Users className="w-4 h-4" />}
            label="Active Payroll Staff"
            value={employees.length}
            badge={`${displayedRecords.length} Runs`}
            sublabel={`${kpis.paidCount} Paid · ${kpis.pendingCount} Pending`}
            trendSeries={kpiWaves.employees}
          />
          <UltraHeroCard
            variant="purple"
            icon={<Banknote className="w-4 h-4" />}
            label="Gross Salaries"
            value={formatCurrency(kpis.totalGross)}
            badge="Earnings"
            sublabel="Basic + OT + Allowances"
            trendSeries={kpiWaves.gross}
          />
          <UltraHeroCard
            variant="rose"
            icon={<Landmark className="w-4 h-4" />}
            label="KRA PAYE Tax"
            value={formatCurrency(kpis.totalPaye)}
            badge="With Relief"
            sublabel="After KES 2,400 relief"
            trendSeries={kpiWaves.paye}
          />
          <UltraHeroCard
            variant="cyan"
            icon={<ShieldCheck className="w-4 h-4" />}
            label="Total Statutory"
            value={formatCurrency(kpis.totalStatutory)}
            badge="PAYE+SHIF+NSSF"
            sublabel="Includes 1.5% Housing Levy"
            trendSeries={kpiWaves.statutory}
          />
          <UltraHeroCard
            variant="amber"
            icon={<CreditCard className="w-4 h-4" />}
            label="Advances Recovered"
            value={formatCurrency(kpis.totalAdvances)}
            badge="Deductions"
            sublabel="Auto-offset from approved"
            trendSeries={kpiWaves.advances}
          />
          <UltraHeroCard
            variant="emerald"
            icon={<CheckCircle2 className="w-4 h-4" />}
            label="Net Take-Home"
            value={formatCurrency(kpis.totalNet)}
            badge="Disbursement"
            sublabel="Final net pay to staff"
            trendSeries={kpiWaves.net}
          />
        </div>

        {/* 3. PAYROLL PERIOD CURVE & EMPLOYEE SALARY DISTRIBUTION */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-white/95 rounded-[24px] border border-white shadow-[0_6px_28px_rgba(15,40,95,0.06)] p-5">
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2 mb-3">
              <TrendingUp className="w-4 h-4 text-emerald-600" />
              Monthly Payroll Disbursement Curve (Gross vs Net vs Statutory)
            </h3>
            <div className="h-56">
              {periodChartSeries.length === 0 ? (
                <div className="h-full rounded-2xl bg-slate-50 flex items-center justify-center text-xs text-slate-400">
                  Generate your first payroll run to populate monthly trends
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={periodChartSeries}>
                    <defs>
                      <linearGradient id="payGrossGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="payNetGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="period" tick={{ fontSize: 11, fill: "#64748b" }} />
                    <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
                    <Tooltip formatter={(v: unknown) => formatCurrency(Number(v || 0))} />
                    <Area type="monotone" dataKey="gross" name="Gross Pay" stroke="#2563eb" fill="url(#payGrossGrad)" strokeWidth={2.5} />
                    <Area type="monotone" dataKey="net" name="Net Pay" stroke="#059669" fill="url(#payNetGrad)" strokeWidth={2.5} />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white/95 rounded-[24px] border border-white shadow-[0_6px_28px_rgba(15,40,95,0.06)] p-5">
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2 mb-3">
              <Building2 className="w-4 h-4 text-purple-600" />
              Staff Base Salary Structure
            </h3>
            <div className="h-56">
              {employees.length === 0 ? (
                <div className="h-full rounded-2xl bg-slate-50 flex items-center justify-center text-xs text-slate-400">
                  No active employees loaded
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={employees.slice(0, 8)}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="full_name" tick={{ fontSize: 10, fill: "#475569" }} tickFormatter={(v) => String(v).split(" ")[0]} />
                    <YAxis tick={{ fontSize: 10, fill: "#64748b" }} />
                    <Tooltip formatter={(v: unknown) => formatCurrency(Number(v || 0))} />
                    <Bar dataKey="monthly_salary" name="Monthly Base" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>

        {/* 4. COLORFUL PAYROLL DATAGRID */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[26px] border border-white shadow-[0_8px_32px_rgba(15,40,95,0.07)] overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="text-sm sm:text-base font-black text-slate-900">
                Payroll Ledger ({displayedRecords.length} Records)
              </h3>
              <p className="text-xs text-slate-500">Click Payslip for printable Kenya statutory deduction slip</p>
            </div>
          </div>

          {loading ? (
            <div className="py-16 flex justify-center">
              <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs min-w-[980px]">
                <thead className="bg-gradient-to-r from-emerald-50 via-blue-50 to-purple-50 text-slate-700 font-extrabold uppercase text-[10px] border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 text-left">Payroll Code</th>
                    <th className="px-3.5 py-3 text-left">Period</th>
                    <th className="px-3.5 py-3 text-left">Employee</th>
                    <th className="px-3.5 py-3 text-right">Gross Pay</th>
                    <th className="px-3.5 py-3 text-right text-rose-700">PAYE</th>
                    <th className="px-3.5 py-3 text-right text-cyan-700">SHIF 2.75%</th>
                    <th className="px-3.5 py-3 text-right text-amber-700">NSSF</th>
                    <th className="px-3.5 py-3 text-right text-purple-700">Housing 1.5%</th>
                    <th className="px-3.5 py-3 text-right text-orange-700">Advances</th>
                    <th className="px-3.5 py-3 text-right text-rose-700">Shorts</th>
                    <th className="px-3.5 py-3 text-right bg-emerald-50/70 text-emerald-800">Net Pay</th>
                    <th className="px-3.5 py-3 text-center">Status</th>
                    <th className="px-4 py-3 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedRecords.length === 0 ? (
                    <tr>
                      <td colSpan={13} className="px-4 py-12 text-center text-slate-400">
                        No payroll runs found for active period. Click &quot;Generate Payroll&quot; above.
                      </td>
                    </tr>
                  ) : (
                    paginatedRecords.map((p) => (
                      <tr key={p.payroll_id} className="hover:bg-emerald-50/30">
                        <td className="px-4 py-3 font-mono font-bold text-blue-700">{p.payroll_code}</td>
                        <td className="px-3.5 py-3 font-semibold text-slate-700">{p.pay_period}</td>
                        <td className="px-3.5 py-3 font-black text-slate-900">{p.employeeName}</td>
                        <td className="px-3.5 py-3 text-right font-mono font-bold">{formatCurrency(p.gross_salary)}</td>
                        <td className="px-3.5 py-3 text-right font-mono text-rose-700">{formatCurrency(p.paye)}</td>
                        <td className="px-3.5 py-3 text-right font-mono text-cyan-700">{formatCurrency(p.nhif)}</td>
                        <td className="px-3.5 py-3 text-right font-mono text-amber-700">{formatCurrency(p.nssf)}</td>
                        <td className="px-3.5 py-3 text-right font-mono text-purple-700">{formatCurrency(p.housing_levy)}</td>
                        <td className="px-3.5 py-3 text-right font-mono text-orange-700">
                          {formatCurrency(p.salary_advance_deduction)}
                        </td>
                        <td className="px-3.5 py-3 text-right font-mono font-bold text-rose-700">
                          {formatCurrency(p.shortsDeduction ?? 0)}
                        </td>
                        <td className="px-3.5 py-3 text-right font-mono font-black text-emerald-700 bg-emerald-50/20">
                          {formatCurrency(p.net_salary)}
                        </td>
                        <td className="px-3.5 py-3 text-center">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              p.payment_status === "paid"
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-amber-100 text-amber-700"
                            }`}
                          >
                            {p.payment_status === "paid" ? "PAID" : "PENDING"}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setViewPayslip(p)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[10.5px] font-bold"
                            >
                              <Printer className="w-3 h-3" /> Payslip
                            </button>
                            {p.payment_status !== "paid" && (
                              <button
                                type="button"
                                onClick={() => handleMarkPaid(p.payroll_id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-bold"
                              >
                                <CheckCircle2 className="w-3 h-3" /> Pay
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
              <UltraPagination
                totalItems={displayedRecords.length}
                currentPage={page}
                pageSize={pageSize}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
                itemLabel="payroll runs"
              />
            </div>
          )}
        </div>
      </div>

      {showCalculator && <UltraKenyaTaxCalculatorModal onClose={() => setShowCalculator(false)} />}
      {showGenerateModal && (
        <UltraGeneratePayrollModal
          employees={employees}
          defaultPeriod={payPeriod}
          onGenerate={handleGeneratePayroll}
          onClose={() => setShowGenerateModal(false)}
        />
      )}
      <UltraPayslipModal record={viewPayslip} onClose={() => setViewPayslip(null)} />
    </DashboardLayout>
  )
}
