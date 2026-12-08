"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import Link from "next/link"
import {
  CheckCircle2,
  Clock,
  Download,
  Landmark,
  Loader2,
  MoreHorizontal,
  Package,
  Plus,
  Receipt,
  RefreshCw,
  Save,
  Search,
  Shield,
  Truck,
  Users,
  Wrench,
  Zap,
  Megaphone,
} from "lucide-react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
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
import { formatCurrency, formatDate, getErrorMessage } from "@/lib/utils"
import { supabase, isSupabaseConfigured } from "@/lib/supabase"

interface Station {
  station_id: number
  station_name: string
}

interface Expense {
  expense_id: number
  expense_code: string
  category: string
  description: string
  amount: number
  station_id: number | null
  vendor_name: string | null
  invoice_number: string | null
  expense_date: string
  due_date: string | null
  status: string
  created_at: string
  stations?: { station_name: string } | null
}

const EXPENSE_CATEGORIES = [
  { id: "fuel_purchase", name: "Fuel Purchase", icon: Truck, hex: "#2563eb", cls: "bg-blue-50 text-blue-700 border-blue-200" },
  { id: "utilities", name: "Utilities", icon: Zap, hex: "#eab308", cls: "bg-amber-50 text-amber-700 border-amber-200" },
  { id: "maintenance", name: "Maintenance", icon: Wrench, hex: "#7c3aed", cls: "bg-purple-50 text-purple-700 border-purple-200" },
  { id: "salaries", name: "Salaries", icon: Users, hex: "#10b981", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  { id: "supplies", name: "Supplies", icon: Package, hex: "#06b6d4", cls: "bg-cyan-50 text-cyan-700 border-cyan-200" },
  { id: "transport", name: "Transport", icon: Truck, hex: "#f97316", cls: "bg-orange-50 text-orange-700 border-orange-200" },
  { id: "marketing", name: "Marketing", icon: Megaphone, hex: "#ec4899", cls: "bg-pink-50 text-pink-700 border-pink-200" },
  { id: "insurance", name: "Insurance", icon: Shield, hex: "#6366f1", cls: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  { id: "taxes", name: "Taxes & Levies", icon: Landmark, hex: "#e11d48", cls: "bg-rose-50 text-rose-700 border-rose-200" },
  { id: "other", name: "Other OpEx", icon: MoreHorizontal, hex: "#64748b", cls: "bg-slate-50 text-slate-700 border-slate-200" },
] as const

function generateExpenseCode(): string {
  const date = new Date()
  const random = Math.floor(Math.random() * 9999)
    .toString()
    .padStart(4, "0")
  return `EXP-${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}-${random}`
}

function UltraAddExpenseModal({
  stations,
  onSave,
  onClose,
}: {
  stations: Station[]
  onSave: (data: Record<string, unknown>) => Promise<void>
  onClose: () => void
}) {
  const [saving, setSaving] = useState(false)
  const [formData, setFormData] = useState({
    category: "maintenance",
    description: "",
    amount: 0,
    station_id: 0,
    vendor_name: "",
    invoice_number: "",
    expense_date: new Date().toISOString().split("T")[0],
    due_date: "",
    notes: "",
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.category || !formData.description.trim() || formData.amount <= 0) {
      toast.error("Required", "Select a category, enter description & positive amount")
      return
    }
    setSaving(true)
    try {
      await onSave({
        expense_code: generateExpenseCode(),
        ...formData,
        station_id: formData.station_id || null,
        due_date: formData.due_date || null,
        vendor_name: formData.vendor_name.trim() || null,
        invoice_number: formData.invoice_number.trim() || null,
        notes: formData.notes.trim() || null,
        status: "pending",
      })
      onClose()
    } catch (error) {
      toast.error("Save Failed", getErrorMessage(error, "Could not save expense"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <UltraModalShell
      open
      onClose={onClose}
      maxWidth="max-w-xl"
      gradient="linear-gradient(135deg, #e11d48 0%, #f97316 55%, #7c3aed 100%)"
      icon={<Receipt className="w-6 h-6 text-white" />}
      title="Record Operating Expense Bill"
      subtitle="Categorizes station OpEx live into P&L Reports & Executive Profit statements"
      footer={
        <>
          <span className="text-xs font-semibold text-slate-500">Syncs immediately with Reports &amp; Accounting</span>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose} className="rounded-xl">
              Cancel
            </Button>
            <Button
              type="submit"
              form="ultra-expense-form"
              disabled={saving}
              className="rounded-xl bg-gradient-to-r from-rose-600 to-orange-600 text-white font-bold shadow-md"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save Expense
            </Button>
          </div>
        </>
      }
    >
      <form
        id="ultra-expense-form"
        onSubmit={handleSubmit}
        className="p-5 sm:p-6 space-y-4 bg-gradient-to-br from-[#fff1f2] via-[#fff7ed] to-white"
      >
        <div>
          <label className="block text-[10.5px] font-black uppercase text-slate-600 mb-2">Expense Category *</label>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {EXPENSE_CATEGORIES.map((cat) => {
              const Icon = cat.icon
              const active = formData.category === cat.id
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setFormData({ ...formData, category: cat.id })}
                  className={`p-2 rounded-xl border text-[11px] font-bold flex flex-col items-center gap-1 transition ${
                    active
                      ? "bg-rose-600 text-white border-rose-600 shadow-sm"
                      : "bg-white border-slate-200 text-slate-700 hover:border-rose-300"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="truncate max-w-full">{cat.name.split(" ")[0]}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[10.5px] font-black uppercase text-slate-600 mb-1">Amount (KES) *</label>
            <input
              type="number"
              min="1"
              value={formData.amount || ""}
              onChange={(e) => setFormData({ ...formData, amount: parseFloat(e.target.value) || 0 })}
              placeholder="0"
              className="w-full px-3.5 py-2.5 text-lg font-black font-mono border-2 border-rose-200 rounded-xl bg-white focus:border-rose-500 outline-none"
              required
            />
          </div>
          <div>
            <label className="block text-[10.5px] font-black uppercase text-slate-600 mb-1">Station Branch</label>
            <select
              value={formData.station_id}
              onChange={(e) => setFormData({ ...formData, station_id: parseInt(e.target.value, 10) || 0 })}
              className="w-full px-3 py-2.5 border border-slate-200 rounded-xl bg-white text-xs font-bold"
            >
              <option value={0}>All Stations / HQ</option>
              {stations.map((s) => (
                <option key={s.station_id} value={s.station_id}>
                  {s.station_name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-[10.5px] font-black uppercase text-slate-600 mb-1">Description *</label>
          <input
            type="text"
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            placeholder="e.g. Pump hose repair or KPLC monthly bill"
            className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl bg-white text-xs font-medium"
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[10.5px] font-black uppercase text-slate-600 mb-1">Vendor</label>
            <input
              type="text"
              value={formData.vendor_name}
              onChange={(e) => setFormData({ ...formData, vendor_name: e.target.value })}
              placeholder="Vendor name"
              className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white text-xs"
            />
          </div>
          <div>
            <label className="block text-[10.5px] font-black uppercase text-slate-600 mb-1">Invoice #</label>
            <input
              type="text"
              value={formData.invoice_number}
              onChange={(e) => setFormData({ ...formData, invoice_number: e.target.value })}
              placeholder="INV-001"
              className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[10.5px] font-black uppercase text-slate-600 mb-1">Expense Date</label>
            <input
              type="date"
              value={formData.expense_date}
              onChange={(e) => setFormData({ ...formData, expense_date: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white text-xs font-bold"
              required
            />
          </div>
        </div>
      </form>
    </UltraModalShell>
  )
}

export default function ExpensesPage() {
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [stations, setStations] = useState<Station[]>([])
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [showAddModal, setShowAddModal] = useState(false)
  const [filterCategory, setFilterCategory] = useState("all")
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
      const [stRes, expRes] = await Promise.all([
        supabase.from("stations").select("station_id, station_name").order("station_name"),
        supabase.from("expenses").select("*, stations(station_name)").order("created_at", { ascending: false }),
      ])
      if (expRes.error) toast.error("Load Error", expRes.error.message)
      setStations(stRes.data || [])
      setExpenses((expRes.data as Expense[]) || [])
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    fetchData(false)
  }, [fetchData])

  const handleSaveExpense = async (data: Record<string, unknown>) => {
    if (!supabase) throw new Error("Database not configured")
    const { error } = await supabase.from("expenses").insert([data])
    if (error) throw error
    toast.success("Expense Saved", "Operating cost recorded")
    await fetchData(true)
  }

  const updateExpenseStatus = async (expenseId: number, status: "approved" | "paid") => {
    if (!supabase) return
    const payload: Record<string, unknown> = { status, updated_at: new Date().toISOString() }
    if (status === "approved") payload.approved_date = new Date().toISOString()
    const { error } = await supabase.from("expenses").update(payload).eq("expense_id", expenseId)
    if (error) toast.error("Error", error.message)
    else {
      toast.success("Updated", `Expense marked ${status.toUpperCase()}`)
      await fetchData(true)
    }
  }

  const filteredExpenses = useMemo(() => {
    return expenses.filter((ex) => {
      if (filterCategory !== "all" && ex.category !== filterCategory) return false
      if (filterStatus !== "all" && ex.status !== filterStatus) return false
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase()
        if (
          !(ex.description || "").toLowerCase().includes(q) &&
          !(ex.expense_code || "").toLowerCase().includes(q) &&
          !(ex.vendor_name || "").toLowerCase().includes(q)
        ) {
          return false
        }
      }
      return true
    })
  }, [expenses, filterCategory, filterStatus, searchQuery])

  const kpis = useMemo(() => {
    const total = filteredExpenses.reduce((s, e) => s + Number(e.amount || 0), 0)
    const pending = filteredExpenses.filter((e) => e.status === "pending").reduce((s, e) => s + Number(e.amount || 0), 0)
    const approved = filteredExpenses.filter((e) => e.status === "approved").reduce((s, e) => s + Number(e.amount || 0), 0)
    const paid = filteredExpenses.filter((e) => e.status === "paid").reduce((s, e) => s + Number(e.amount || 0), 0)
    return { total, pending, approved, paid }
  }, [filteredExpenses])

  const waves = useMemo(() => {
    const chrono = [...filteredExpenses].reverse()
    return {
      total: chrono.map((e) => Number(e.amount || 0)),
      pending: chrono.filter((e) => e.status === "pending").map((e) => Number(e.amount || 0)),
      approved: chrono.filter((e) => e.status === "approved").map((e) => Number(e.amount || 0)),
      paid: chrono.filter((e) => e.status === "paid").map((e) => Number(e.amount || 0)),
    }
  }, [filteredExpenses])

  const categoryChart = useMemo(() => {
    const map = new Map<string, number>()
    filteredExpenses.forEach((e) => {
      map.set(e.category, (map.get(e.category) || 0) + Number(e.amount || 0))
    })
    return Array.from(map.entries()).map(([id, value]) => {
      const meta = EXPENSE_CATEGORIES.find((c) => c.id === id)
      return { name: meta?.name || id, value, color: meta?.hex || "#64748b" }
    })
  }, [filteredExpenses])

  const exportCsv = () => {
    if (filteredExpenses.length === 0) return
    const headers = ["Code", "Date", "Category", "Description", "Vendor", "Station", "Amount_KES", "Status"]
    const rows = [
      headers.join(","),
      ...filteredExpenses.map((e) =>
        [
          `"${e.expense_code}"`,
          `"${e.expense_date}"`,
          `"${e.category}"`,
          `"${(e.description || "").replace(/"/g, '""')}"`,
          `"${e.vendor_name || ""}"`,
          `"${e.stations?.station_name || "HQ"}"`,
          e.amount,
          `"${e.status}"`,
        ].join(",")
      ),
    ]
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `alpha-expenses-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success("CSV Exported", `${filteredExpenses.length} expenses downloaded`)
  }

  return (
    <DashboardLayout>
      <div className="space-y-5">
        {/* Header */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_30px_rgba(15,40,95,0.07)] p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div
                className="w-12 h-12 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-[0_8px_24px_rgba(225,29,72,0.28)]"
                style={{ background: "linear-gradient(135deg, #e11d48 0%, #f97316 55%, #7c3aed 100%)" }}
              >
                <Receipt className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                  Operating Expenses &amp; Vendor Cost Control
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Track maintenance, utilities, supplies &amp; station OpEx with bright category analytics
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="hidden 2xl:flex items-center gap-1.5 mr-1">
                <Link href="/dashboard/payroll" className="px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                  Payroll
                </Link>
                <Link href="/dashboard/vouchers" className="px-3 py-1.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-bold">
                  Vouchers
                </Link>
                <Link href="/dashboard/accounting" className="px-3 py-1.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold">
                  Accounting
                </Link>
              </div>
              <Button
                onClick={() => setShowAddModal(true)}
                className="rounded-full gap-1.5 text-xs font-bold bg-gradient-to-r from-rose-600 to-orange-600 text-white shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" /> Add Expense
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
              {["all", "pending", "approved", "paid"].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setFilterStatus(st)}
                  className={`px-3.5 py-1 rounded-full text-xs font-bold capitalize transition ${
                    filterStatus === st ? "bg-slate-900 text-white" : "bg-[#f4f7fc] text-slate-600"
                  }`}
                >
                  {st}
                </button>
              ))}
              <select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                className="px-3 py-1 rounded-full border border-slate-200 bg-[#f8fbff] text-xs font-bold"
              >
                <option value="all">All Categories</option>
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search description or vendor..."
                className="pl-8 pr-3 py-1.5 rounded-full border border-slate-200 bg-[#f8fbff] text-xs outline-none w-52"
              />
            </div>
          </div>
        </div>

        {/* 5 Bright Wavy Hero Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          <UltraHeroCard
            variant="rose"
            icon={<Receipt className="w-4 h-4" />}
            label="Total OpEx Spend"
            value={formatCurrency(kpis.total)}
            badge={`${filteredExpenses.length} Bills`}
            sublabel="Combined station expenses"
            trendSeries={waves.total}
          />
          <UltraHeroCard
            variant="amber"
            icon={<Clock className="w-4 h-4" />}
            label="Pending Approval"
            value={formatCurrency(kpis.pending)}
            badge="Queue"
            sublabel="Awaiting review"
            trendSeries={waves.pending}
            onClick={() => setFilterStatus("pending")}
          />
          <UltraHeroCard
            variant="blue"
            icon={<CheckCircle2 className="w-4 h-4" />}
            label="Approved Unpaid"
            value={formatCurrency(kpis.approved)}
            badge="Ready to Pay"
            sublabel="Cleared for disbursement"
            trendSeries={waves.approved}
            onClick={() => setFilterStatus("approved")}
          />
          <UltraHeroCard
            variant="emerald"
            icon={<CheckCircle2 className="w-4 h-4" />}
            label="Paid Out"
            value={formatCurrency(kpis.paid)}
            badge="Settled"
            sublabel="Cleared vendor bills"
            trendSeries={waves.paid}
            onClick={() => setFilterStatus("paid")}
          />
          <UltraHeroCard
            variant="purple"
            icon={<Shield className="w-4 h-4" />}
            label="Active Categories"
            value={categoryChart.length}
            badge="OpEx Mix"
            sublabel="Distinct cost centers"
            trendSeries={categoryChart.map((c) => c.value)}
          />
        </div>

        {/* Visual Charts + Table */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 bg-white/95 rounded-[24px] border border-white shadow-[0_6px_28px_rgba(15,40,95,0.06)] p-5 space-y-3">
            <h3 className="text-sm font-black text-slate-900">OpEx Share by Category</h3>
            <div className="h-52">
              {categoryChart.length === 0 ? (
                <div className="h-full rounded-2xl bg-slate-50 flex items-center justify-center text-xs text-slate-400">
                  No category data
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={categoryChart} dataKey="value" nameKey="name" innerRadius={42} outerRadius={72} paddingAngle={3}>
                      {categoryChart.map((c, idx) => (
                        <Cell key={idx} fill={c.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v: unknown) => formatCurrency(Number(v || 0))} />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
            <div className="space-y-1.5">
              {categoryChart.map((c) => (
                <div key={c.name} className="flex justify-between text-xs font-bold">
                  <span className="flex items-center gap-1.5 text-slate-700">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                    {c.name}
                  </span>
                  <span className="font-mono text-slate-900">{formatCurrency(c.value)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-8 bg-white/95 rounded-[24px] border border-white shadow-[0_6px_28px_rgba(15,40,95,0.06)] overflow-hidden">
            <div className="p-4 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-900">Operating Expenses Ledger ({filteredExpenses.length})</h3>
            </div>
            {loading ? (
              <div className="py-16 flex justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-rose-600" />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-gradient-to-r from-rose-50 via-amber-50 to-purple-50 text-slate-700 font-extrabold uppercase text-[10px] border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 text-left">Code</th>
                      <th className="px-3.5 py-3 text-left">Category</th>
                      <th className="px-3.5 py-3 text-left">Description &amp; Vendor</th>
                      <th className="px-3.5 py-3 text-left">Station</th>
                      <th className="px-3.5 py-3 text-left">Date</th>
                      <th className="px-3.5 py-3 text-right">Amount</th>
                      <th className="px-3.5 py-3 text-center">Status</th>
                      <th className="px-4 py-3 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredExpenses.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-12 text-center text-slate-400">
                          No expenses recorded matching active filters
                        </td>
                      </tr>
                    ) : (
                      filteredExpenses.map((ex) => {
                        const catMeta = EXPENSE_CATEGORIES.find((c) => c.id === ex.category)
                        return (
                          <tr key={ex.expense_id} className="hover:bg-rose-50/30">
                            <td className="px-4 py-3 font-mono font-bold text-rose-700">{ex.expense_code}</td>
                            <td className="px-3.5 py-3">
                              <span className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${catMeta?.cls || "bg-slate-50"}`}>
                                {catMeta?.name || ex.category}
                              </span>
                            </td>
                            <td className="px-3.5 py-3">
                              <p className="font-bold text-slate-900">{ex.description}</p>
                              {ex.vendor_name && <p className="text-[10px] text-slate-400">Vendor: {ex.vendor_name}</p>}
                            </td>
                            <td className="px-3.5 py-3 font-semibold text-slate-700">{ex.stations?.station_name || "HQ"}</td>
                            <td className="px-3.5 py-3 text-slate-600">{formatDate(ex.expense_date)}</td>
                            <td className="px-3.5 py-3 text-right font-mono font-black text-rose-700">
                              {formatCurrency(ex.amount)}
                            </td>
                            <td className="px-3.5 py-3 text-center">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                  ex.status === "paid"
                                    ? "bg-emerald-100 text-emerald-700"
                                    : ex.status === "approved"
                                    ? "bg-blue-100 text-blue-700"
                                    : "bg-amber-100 text-amber-700"
                                }`}
                              >
                                {ex.status}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-center">
                              <div className="flex justify-center gap-1">
                                {ex.status === "pending" && (
                                  <button
                                    type="button"
                                    onClick={() => updateExpenseStatus(ex.expense_id, "approved")}
                                    className="px-2 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold"
                                  >
                                    Approve
                                  </button>
                                )}
                                {ex.status === "approved" && (
                                  <button
                                    type="button"
                                    onClick={() => updateExpenseStatus(ex.expense_id, "paid")}
                                    className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold"
                                  >
                                    Mark Paid
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {showAddModal && (
        <UltraAddExpenseModal
          stations={stations}
          onSave={handleSaveExpense}
          onClose={() => setShowAddModal(false)}
        />
      )}
    </DashboardLayout>
  )
}
