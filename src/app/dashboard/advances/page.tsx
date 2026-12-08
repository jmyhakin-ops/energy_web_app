"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import Link from "next/link"
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  Users,
  Wallet,
  XCircle,
} from "lucide-react"
import {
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
import { toast } from "@/components/ui/toast"
import { formatCurrency, formatDateTime, getErrorMessage } from "@/lib/utils"
import { supabase, isSupabaseConfigured } from "@/lib/supabase"

interface Employee {
  id: string
  full_name: string
  monthly_salary: number
}

interface SalaryAdvance {
  advance_id: number
  advance_code: string
  user_id: number
  amount: number
  request_date: string
  approved_date: string | null
  repayment_month: string
  status: string
  reason: string
  notes: string
  created_at?: string
  employeeName: string
  employeeSalary: number
}

function generateAdvanceCode(): string {
  const date = new Date()
  const random = Math.floor(Math.random() * 9999)
    .toString()
    .padStart(4, "0")
  return `ADV-${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}-${random}`
}

function UltraAddAdvanceModal({
  employees,
  onSave,
  onClose,
}: {
  employees: Employee[]
  onSave: (data: Record<string, unknown>) => Promise<void>
  onClose: () => void
}) {
  const [saving, setSaving] = useState(false)
  const [formData, setFormData] = useState({
    user_id: "",
    amount: 0,
    reason: "",
    repayment_month: new Date().toISOString().slice(0, 7),
    notes: "",
  })

  const selectedEmployee = employees.find((e) => e.id === formData.user_id)
  const maxAdvance = (selectedEmployee?.monthly_salary || 0) * 0.5
  const capPct =
    maxAdvance > 0 ? Math.min(100, Math.round((formData.amount / maxAdvance) * 100)) : 0

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.user_id) {
      toast.error("Required", "Select an employee")
      return
    }
    if (formData.amount <= 0) {
      toast.error("Required", "Enter a valid advance amount")
      return
    }
    setSaving(true)
    try {
      await onSave({
        advance_code: generateAdvanceCode(),
        user_id: parseInt(formData.user_id, 10),
        amount: formData.amount,
        reason: formData.reason,
        repayment_month: formData.repayment_month,
        notes: formData.notes,
        status: "pending",
        request_date: new Date().toISOString(),
      })
      onClose()
    } catch (error) {
      toast.error("Save Failed", getErrorMessage(error, "Could not save salary advance"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <UltraModalShell
      open
      onClose={onClose}
      maxWidth="max-w-lg"
      gradient="linear-gradient(135deg, #ea580c 0%, #f59e0b 52%, #059669 100%)"
      icon={<Wallet className="w-6 h-6 text-white" />}
      title="Request Employee Salary Advance"
      subtitle="Automatically links approved advance recovery to monthly Kenya Payroll runs"
      footer={
        <>
          <span className="text-xs font-semibold text-slate-500">
            Recommended cap: 50% of gross monthly salary
          </span>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose} className="rounded-xl">
              Cancel
            </Button>
            <Button
              type="submit"
              form="ultra-advance-form"
              disabled={saving}
              className="rounded-xl bg-gradient-to-r from-orange-500 to-amber-600 text-white font-bold shadow-md"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Submit Advance
            </Button>
          </div>
        </>
      }
    >
      <form
        id="ultra-advance-form"
        onSubmit={handleSubmit}
        className="p-5 sm:p-6 space-y-4 bg-gradient-to-br from-[#fffbeb] via-[#fff7ed] to-white"
      >
        <div>
          <label className="block text-[10.5px] font-black uppercase text-slate-600 mb-1">Employee *</label>
          <select
            value={formData.user_id}
            onChange={(e) => setFormData({ ...formData, user_id: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl border border-orange-200 bg-white text-xs font-bold text-slate-900 outline-none focus:ring-2 focus:ring-orange-500"
            required
          >
            <option value="">Choose Employee...</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.full_name} — Base: {formatCurrency(e.monthly_salary || 0)}
              </option>
            ))}
          </select>
        </div>

        {selectedEmployee && (
          <div className="p-3.5 rounded-2xl bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 space-y-2">
            <div className="flex justify-between text-xs font-bold text-blue-900">
              <span>Monthly Base: {formatCurrency(selectedEmployee.monthly_salary || 0)}</span>
              <span className="text-emerald-700">Max 50%: {formatCurrency(maxAdvance)}</span>
            </div>
            <div className="h-2 bg-white rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  formData.amount > maxAdvance && maxAdvance > 0 ? "bg-rose-500" : "bg-emerald-500"
                }`}
                style={{ width: `${capPct}%` }}
              />
            </div>
          </div>
        )}

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-[10.5px] font-black uppercase text-slate-600">Amount (KES) *</label>
            <div className="flex gap-1">
              {[2000, 5000, 10000, 20000].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setFormData({ ...formData, amount: v })}
                  className="px-2 py-0.5 rounded-full bg-orange-100 hover:bg-orange-200 text-orange-800 text-[10px] font-bold"
                >
                  {v / 1000}K
                </button>
              ))}
            </div>
          </div>
          <input
            type="number"
            min="1"
            value={formData.amount || ""}
            onChange={(e) => setFormData({ ...formData, amount: parseFloat(e.target.value) || 0 })}
            placeholder="0"
            className="w-full px-4 py-3 text-xl font-black font-mono text-center border-2 border-orange-300 rounded-2xl bg-white focus:border-orange-500 outline-none"
            required
          />
          {formData.amount > maxAdvance && maxAdvance > 0 && (
            <p className="text-[11px] text-rose-600 font-bold mt-1 flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5" /> Exceeds 50% salary guideline
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[10.5px] font-black uppercase text-slate-600 mb-1">Repayment Month *</label>
            <input
              type="month"
              value={formData.repayment_month}
              onChange={(e) => setFormData({ ...formData, repayment_month: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold"
              required
            />
          </div>
          <div>
            <label className="block text-[10.5px] font-black uppercase text-slate-600 mb-1">Reason</label>
            <input
              type="text"
              value={formData.reason}
              onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
              placeholder="Emergency / School / Personal"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium"
            />
          </div>
        </div>

        <div>
          <label className="block text-[10.5px] font-black uppercase text-slate-600 mb-1">Notes</label>
          <input
            type="text"
            value={formData.notes}
            onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
            placeholder="Optional repayment instructions"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium"
          />
        </div>
      </form>
    </UltraModalShell>
  )
}

export default function SalaryAdvancesPage() {
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [employees, setEmployees] = useState<Employee[]>([])
  const [advances, setAdvances] = useState<SalaryAdvance[]>([])
  const [showAddModal, setShowAddModal] = useState(false)
  const [filterStatus, setFilterStatus] = useState("all")
  const [searchQuery, setSearchQuery] = useState("")

  const fetchData = useCallback(async (isManual = false) => {
    if (!isSupabaseConfigured() || !supabase) {
      setLoading(false)
      return
    }
    if (isManual) setRefreshing(true)
    else setLoading(true)

    try {
      const [empRes, advRes] = await Promise.all([
        supabase
          .from("users_new")
          .select("user_id, full_name, monthly_salary")
          .eq("is_active", true)
          .order("full_name"),
        supabase.from("salary_advances").select("*").order("created_at", { ascending: false }),
      ])

      const empMap = new Map<number, { full_name: string; monthly_salary: number }>()
      const empList: Employee[] = (empRes.data || []).map((u: Record<string, unknown>) => {
        empMap.set(Number(u.user_id), {
          full_name: String(u.full_name || "Staff"),
          monthly_salary: Number(u.monthly_salary || 0),
        })
        return {
          id: String(u.user_id),
          full_name: String(u.full_name || "Staff"),
          monthly_salary: Number(u.monthly_salary || 0),
        }
      })
      setEmployees(empList)

      const mapped: SalaryAdvance[] = (advRes.data || []).map((a: Record<string, unknown>) => {
        const emp = empMap.get(Number(a.user_id))
        return {
          ...(a as unknown as SalaryAdvance),
          employeeName: emp?.full_name || `User #${a.user_id}`,
          employeeSalary: emp?.monthly_salary || 0,
        }
      })
      setAdvances(mapped)
    } catch (error) {
      toast.error("Error", getErrorMessage(error, "Failed to load advances"))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    fetchData(false)
  }, [fetchData])

  const handleSaveAdvance = async (data: Record<string, unknown>) => {
    if (!supabase) throw new Error("Database not configured")
    const { error } = await supabase.from("salary_advances").insert([data])
    if (error) throw error
    toast.success("Advance Submitted", "Salary advance request saved")
    await fetchData(true)
  }

  const updateStatus = async (advanceId: number, status: string) => {
    if (!supabase) return
    const payload: Record<string, unknown> = { status, updated_at: new Date().toISOString() }
    if (status === "approved") payload.approved_date = new Date().toISOString()
    const { error } = await supabase.from("salary_advances").update(payload).eq("advance_id", advanceId)
    if (error) toast.error("Update Failed", error.message)
    else {
      toast.success("Status Updated", `Advance marked ${status.toUpperCase()}`)
      await fetchData(true)
    }
  }

  const filteredAdvances = useMemo(() => {
    return advances.filter((a) => {
      if (filterStatus !== "all" && a.status !== filterStatus) return false
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase()
        if (
          !a.employeeName.toLowerCase().includes(q) &&
          !a.advance_code.toLowerCase().includes(q) &&
          !(a.reason || "").toLowerCase().includes(q)
        ) {
          return false
        }
      }
      return true
    })
  }, [advances, filterStatus, searchQuery])

  const kpis = useMemo(() => {
    const pending = advances.filter((a) => a.status === "pending")
    const approved = advances.filter((a) => a.status === "approved")
    const repaid = advances.filter((a) => a.status === "repaid")
    return {
      totalAmt: advances.reduce((s, a) => s + Number(a.amount || 0), 0),
      pendingAmt: pending.reduce((s, a) => s + Number(a.amount || 0), 0),
      pendingCount: pending.length,
      approvedAmt: approved.reduce((s, a) => s + Number(a.amount || 0), 0),
      approvedCount: approved.length,
      repaidAmt: repaid.reduce((s, a) => s + Number(a.amount || 0), 0),
      repaidCount: repaid.length,
    }
  }, [advances])

  // Real live curvy waves from chronological advances
  const waves = useMemo(() => {
    const chrono = [...advances].reverse()
    return {
      all: chrono.map((a) => Number(a.amount || 0)),
      pending: chrono.filter((a) => a.status === "pending").map((a) => Number(a.amount || 0)),
      approved: chrono.filter((a) => a.status === "approved").map((a) => Number(a.amount || 0)),
      repaid: chrono.filter((a) => a.status === "repaid").map((a) => Number(a.amount || 0)),
      salaries: employees.map((e) => e.monthly_salary || 0),
    }
  }, [advances, employees])

  const monthlyChart = useMemo(() => {
    const map = new Map<string, { month: string; amount: number; count: number }>()
    advances.forEach((a) => {
      const m = a.repayment_month || "Unknown"
      const cur = map.get(m) || { month: m, amount: 0, count: 0 }
      cur.amount += Number(a.amount || 0)
      cur.count += 1
      map.set(m, cur)
    })
    return Array.from(map.values()).sort((a, b) => a.month.localeCompare(b.month))
  }, [advances])

  const exportCsv = () => {
    if (filteredAdvances.length === 0) return
    const headers = ["Code", "Employee", "Amount_KES", "Repayment_Month", "Status", "Reason", "Requested"]
    const rows = [
      headers.join(","),
      ...filteredAdvances.map((a) =>
        [
          `"${a.advance_code}"`,
          `"${a.employeeName}"`,
          a.amount,
          `"${a.repayment_month}"`,
          `"${a.status}"`,
          `"${(a.reason || "").replace(/"/g, '""')}"`,
          `"${a.request_date}"`,
        ].join(",")
      ),
    ]
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `alpha-salary-advances-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success("CSV Exported", `${filteredAdvances.length} salary advances downloaded`)
  }

  return (
    <DashboardLayout>
      <div className="space-y-5">
        {/* Bright Header */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_30px_rgba(15,40,95,0.07)] p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div
                className="w-12 h-12 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-[0_8px_24px_rgba(245,158,11,0.3)]"
                style={{ background: "linear-gradient(135deg, #ea580c 0%, #f59e0b 55%, #059669 100%)" }}
              >
                <Wallet className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                  Employee Salary Advances &amp; Recovery Hub
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Manage staff advance approvals, enforce 50% salary exposure limits &amp; sync automatically to monthly payroll
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="hidden 2xl:flex items-center gap-1.5 mr-1">
                <Link href="/dashboard/payroll" className="px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                  Payroll
                </Link>
                <Link href="/dashboard/expenses" className="px-3 py-1.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold">
                  Expenses
                </Link>
                <Link href="/dashboard/vouchers" className="px-3 py-1.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-bold">
                  Vouchers
                </Link>
              </div>

              <Button
                onClick={() => setShowAddModal(true)}
                className="rounded-full gap-1.5 text-xs font-bold bg-gradient-to-r from-orange-500 to-amber-600 text-white shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" /> Request Advance
              </Button>
              <Button variant="outline" onClick={exportCsv} className="rounded-full gap-1.5 text-xs font-bold">
                <Download className="w-3.5 h-3.5" /> CSV
              </Button>
              <Button variant="outline" onClick={() => fetchData(true)} className="rounded-full gap-1.5 text-xs font-bold">
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
              </Button>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {["all", "pending", "approved", "repaid", "rejected"].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setFilterStatus(st)}
                  className={`px-3.5 py-1 rounded-full text-xs font-bold capitalize transition ${
                    filterStatus === st
                      ? "bg-slate-900 text-white shadow-sm"
                      : "bg-[#f4f7fc] text-slate-600 hover:bg-orange-50 hover:text-orange-700"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search employee, code, reason..."
                className="pl-8 pr-3 py-1.5 rounded-full border border-slate-200 bg-[#f8fbff] text-xs font-medium outline-none focus:border-orange-500 w-56"
              />
            </div>
          </div>
        </div>

        {/* 5 Bright Live Wavy Hero Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          <UltraHeroCard
            variant="purple"
            icon={<CreditCard className="w-4 h-4" />}
            label="Total Advances Issued"
            value={formatCurrency(kpis.totalAmt)}
            badge={`${advances.length} Requests`}
            sublabel="All-time requested advances"
            trendSeries={waves.all}
          />
          <UltraHeroCard
            variant="amber"
            icon={<Clock className="w-4 h-4" />}
            label="Pending Approval"
            value={formatCurrency(kpis.pendingAmt)}
            badge={`${kpis.pendingCount} Queue`}
            sublabel="Awaiting manager sign-off"
            trendSeries={waves.pending}
            onClick={() => setFilterStatus("pending")}
          />
          <UltraHeroCard
            variant="emerald"
            icon={<CheckCircle2 className="w-4 h-4" />}
            label="Approved Active"
            value={formatCurrency(kpis.approvedAmt)}
            badge={`${kpis.approvedCount} Staff`}
            sublabel="Scheduled in payroll deduct"
            trendSeries={waves.approved}
            onClick={() => setFilterStatus("approved")}
          />
          <UltraHeroCard
            variant="cyan"
            icon={<Wallet className="w-4 h-4" />}
            label="Repaid Settled"
            value={formatCurrency(kpis.repaidAmt)}
            badge={`${kpis.repaidCount} Cleared`}
            sublabel="Recovered cleanly via payroll"
            trendSeries={waves.repaid}
          />
          <UltraHeroCard
            variant="blue"
            icon={<Users className="w-4 h-4" />}
            label="Eligible Active Staff"
            value={employees.length}
            badge="50% Salary Rule"
            sublabel="Linked to users_new"
            trendSeries={waves.salaries}
          />
        </div>

        {/* Chart + Table Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 bg-white/95 rounded-[24px] border border-white shadow-[0_6px_28px_rgba(15,40,95,0.06)] p-5">
            <h3 className="text-sm font-black text-slate-900 mb-3">Repayment Exposure by Month</h3>
            <div className="h-64">
              {monthlyChart.length === 0 ? (
                <div className="h-full rounded-2xl bg-slate-50 flex items-center justify-center text-xs text-slate-400">
                  No advance schedule data yet
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#64748b" }} />
                    <YAxis tick={{ fontSize: 10, fill: "#64748b" }} />
                    <Tooltip formatter={(v: unknown) => formatCurrency(Number(v || 0))} />
                    <Bar dataKey="amount" name="Advances (KES)" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="lg:col-span-8 bg-white/95 rounded-[24px] border border-white shadow-[0_6px_28px_rgba(15,40,95,0.06)] overflow-hidden">
            <div className="p-4 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-900">
                Salary Advance Requests Ledger ({filteredAdvances.length})
              </h3>
            </div>
            {loading ? (
              <div className="py-16 flex justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-gradient-to-r from-orange-50 via-amber-50 to-emerald-50 text-slate-700 font-extrabold uppercase text-[10px] border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 text-left">Code</th>
                      <th className="px-3.5 py-3 text-left">Employee</th>
                      <th className="px-3.5 py-3 text-right">Amount</th>
                      <th className="px-3.5 py-3 text-center">Repay Month</th>
                      <th className="px-3.5 py-3 text-left">Reason</th>
                      <th className="px-3.5 py-3 text-center">Status</th>
                      <th className="px-4 py-3 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAdvances.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                          No advance requests match active filters
                        </td>
                      </tr>
                    ) : (
                      filteredAdvances.map((a) => (
                        <tr key={a.advance_id} className="hover:bg-orange-50/30">
                          <td className="px-4 py-3 font-mono font-bold text-orange-700">{a.advance_code}</td>
                          <td className="px-3.5 py-3">
                            <p className="font-black text-slate-900">{a.employeeName}</p>
                            <p className="text-[10px] text-slate-400">
                              {formatDateTime(a.request_date)}
                            </p>
                          </td>
                          <td className="px-3.5 py-3 text-right font-mono font-black text-slate-900">
                            {formatCurrency(a.amount)}
                          </td>
                          <td className="px-3.5 py-3 text-center font-mono font-semibold text-blue-700">
                            {a.repayment_month}
                          </td>
                          <td className="px-3.5 py-3 text-slate-600">{a.reason || "—"}</td>
                          <td className="px-3.5 py-3 text-center">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                a.status === "approved"
                                  ? "bg-emerald-100 text-emerald-700"
                                  : a.status === "repaid"
                                  ? "bg-blue-100 text-blue-700"
                                  : a.status === "rejected"
                                  ? "bg-rose-100 text-rose-700"
                                  : "bg-amber-100 text-amber-700"
                              }`}
                            >
                              {a.status}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-center gap-1">
                              {a.status === "pending" && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => updateStatus(a.advance_id, "approved")}
                                    className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => updateStatus(a.advance_id, "rejected")}
                                    className="p-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200"
                                    title="Reject"
                                  >
                                    <XCircle className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                              {a.status === "approved" && (
                                <button
                                  type="button"
                                  onClick={() => updateStatus(a.advance_id, "repaid")}
                                  className="px-2 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold"
                                >
                                  Mark Repaid
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {showAddModal && (
        <UltraAddAdvanceModal
          employees={employees}
          onSave={handleSaveAdvance}
          onClose={() => setShowAddModal(false)}
        />
      )}
    </DashboardLayout>
  )
}
