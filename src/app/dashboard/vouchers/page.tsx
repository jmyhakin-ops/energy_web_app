"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import Link from "next/link"
import {
  Banknote,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  FileText,
  Loader2,
  Phone,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Wallet,
} from "lucide-react"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { UltraHeroCard } from "@/components/ui/ultra-hero-card"
import { UltraModalShell } from "@/components/ui/ultra-modal-shell"
import { toast } from "@/components/ui/toast"
import { formatCurrency, formatDateTime, getErrorMessage } from "@/lib/utils"
import { supabase, isSupabaseConfigured } from "@/lib/supabase"

interface Voucher {
  voucher_id: number
  voucher_code: string
  voucher_type: string
  payee_name: string
  payee_type: string
  description: string
  amount: number
  payment_method: string
  bank_name: string | null
  account_number: string | null
  cheque_number: string | null
  mpesa_receipt: string | null
  payment_date: string
  status: string
  created_at: string
}

const VOUCHER_TYPES = [
  { id: "payment", name: "Payment Voucher", hex: "#2563eb", cls: "bg-blue-100 text-blue-700" },
  { id: "petty_cash", name: "Petty Cash", hex: "#10b981", cls: "bg-emerald-100 text-emerald-700" },
  { id: "reimbursement", name: "Reimbursement", hex: "#7c3aed", cls: "bg-purple-100 text-purple-700" },
]

function generateVoucherCode(type: string): string {
  const prefixes: Record<string, string> = { payment: "PV", petty_cash: "PC", reimbursement: "RB" }
  const date = new Date()
  const rand = Math.floor(Math.random() * 9999)
    .toString()
    .padStart(4, "0")
  return `${prefixes[type] || "VCH"}-${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}-${rand}`
}

function UltraCreateVoucherModal({
  onSave,
  onClose,
}: {
  onSave: (data: Record<string, unknown>) => Promise<void>
  onClose: () => void
}) {
  const [saving, setSaving] = useState(false)
  const [formData, setFormData] = useState({
    voucher_type: "payment",
    payee_name: "",
    payee_type: "supplier",
    description: "",
    amount: 0,
    payment_method: "mpesa",
    bank_name: "",
    account_number: "",
    cheque_number: "",
    mpesa_receipt: "",
    notes: "",
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.payee_name.trim() || !formData.description.trim() || formData.amount <= 0) {
      toast.error("Required", "Enter payee name, description & positive amount")
      return
    }
    setSaving(true)
    try {
      await onSave({
        voucher_code: generateVoucherCode(formData.voucher_type),
        ...formData,
        status: "pending",
        payment_date: new Date().toISOString(),
      })
      onClose()
    } catch (error) {
      toast.error("Save Failed", getErrorMessage(error, "Could not create voucher"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <UltraModalShell
      open
      onClose={onClose}
      maxWidth="max-w-xl"
      gradient="linear-gradient(135deg, #4f46e5 0%, #7c3aed 55%, #059669 100%)"
      icon={<FileText className="w-6 h-6 text-white" />}
      title="Issue Official Payment Voucher"
      subtitle="Supports M-Pesa, Cash Petty Float, Bank EFT & Cheque disbursements"
      footer={
        <>
          <span className="text-xs font-semibold text-slate-500">Generates printable signed voucher slip</span>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose} className="rounded-xl">
              Cancel
            </Button>
            <Button
              type="submit"
              form="ultra-voucher-form"
              disabled={saving}
              className="rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-bold shadow-md"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Create Voucher
            </Button>
          </div>
        </>
      }
    >
      <form
        id="ultra-voucher-form"
        onSubmit={handleSubmit}
        className="p-5 sm:p-6 space-y-4 bg-gradient-to-br from-[#eef2ff] via-[#faf5ff] to-white"
      >
        <div className="grid grid-cols-3 gap-2">
          {VOUCHER_TYPES.map((vt) => (
            <button
              key={vt.id}
              type="button"
              onClick={() => setFormData({ ...formData, voucher_type: vt.id })}
              className={`py-2 px-3 rounded-xl border text-xs font-bold transition ${
                formData.voucher_type === vt.id
                  ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                  : "bg-white text-slate-700 border-slate-200 hover:border-indigo-300"
              }`}
            >
              {vt.name}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[10.5px] font-black uppercase text-slate-600 mb-1">Payee Name *</label>
            <input
              type="text"
              value={formData.payee_name}
              onChange={(e) => setFormData({ ...formData, payee_name: e.target.value })}
              placeholder="Recipient / Company"
              className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl bg-white text-xs font-bold"
              required
            />
          </div>
          <div>
            <label className="block text-[10.5px] font-black uppercase text-slate-600 mb-1">Payee Type</label>
            <select
              value={formData.payee_type}
              onChange={(e) => setFormData({ ...formData, payee_type: e.target.value })}
              className="w-full px-3 py-2.5 border border-slate-200 rounded-xl bg-white text-xs font-bold"
            >
              <option value="supplier">Supplier</option>
              <option value="employee">Employee</option>
              <option value="contractor">Contractor</option>
              <option value="other">Other</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-[10.5px] font-black uppercase text-slate-600 mb-1">Amount (KES) *</label>
          <input
            type="number"
            min="1"
            value={formData.amount || ""}
            onChange={(e) => setFormData({ ...formData, amount: parseFloat(e.target.value) || 0 })}
            placeholder="0"
            className="w-full px-4 py-3 text-xl font-black font-mono text-center border-2 border-indigo-200 rounded-2xl bg-white focus:border-indigo-500 outline-none"
            required
          />
        </div>

        <div>
          <label className="block text-[10.5px] font-black uppercase text-slate-600 mb-1">Purpose / Description *</label>
          <input
            type="text"
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            placeholder="Describe what disbursement settles"
            className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl bg-white text-xs font-medium"
            required
          />
        </div>

        <div>
          <label className="block text-[10.5px] font-black uppercase text-slate-600 mb-1.5">Disbursement Rail</label>
          <div className="grid grid-cols-4 gap-2">
            {[
              { id: "mpesa", label: "M-Pesa", icon: Phone },
              { id: "cash", label: "Cash", icon: Banknote },
              { id: "bank", label: "Bank EFT", icon: Building2 },
              { id: "cheque", label: "Cheque", icon: FileText },
            ].map((m) => {
              const Icon = m.icon
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setFormData({ ...formData, payment_method: m.id })}
                  className={`py-2 px-2 rounded-xl border text-[11px] font-bold flex flex-col items-center gap-1 transition ${
                    formData.payment_method === m.id
                      ? "bg-indigo-600 text-white border-indigo-600"
                      : "bg-white text-slate-700 border-slate-200"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {m.label}
                </button>
              )
            })}
          </div>
        </div>

        {formData.payment_method === "mpesa" && (
          <input
            type="text"
            value={formData.mpesa_receipt}
            onChange={(e) => setFormData({ ...formData, mpesa_receipt: e.target.value })}
            placeholder="M-Pesa Ref / Transaction Code (optional)"
            className="w-full px-3.5 py-2 border border-emerald-200 rounded-xl bg-emerald-50/70 font-mono text-xs"
          />
        )}
        {formData.payment_method === "bank" && (
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="text"
              value={formData.bank_name}
              onChange={(e) => setFormData({ ...formData, bank_name: e.target.value })}
              placeholder="Bank Name"
              className="px-3 py-2 border border-blue-200 rounded-xl bg-blue-50/60 text-xs"
            />
            <input
              type="text"
              value={formData.account_number}
              onChange={(e) => setFormData({ ...formData, account_number: e.target.value })}
              placeholder="Account Number"
              className="px-3 py-2 border border-blue-200 rounded-xl bg-blue-50/60 font-mono text-xs"
            />
          </div>
        )}
        {formData.payment_method === "cheque" && (
          <input
            type="text"
            value={formData.cheque_number}
            onChange={(e) => setFormData({ ...formData, cheque_number: e.target.value })}
            placeholder="Cheque Number"
            className="w-full px-3.5 py-2 border border-amber-200 rounded-xl bg-amber-50/70 font-mono text-xs"
          />
        )}
      </form>
    </UltraModalShell>
  )
}

function UltraPrintVoucherModal({ voucher, onClose }: { voucher: Voucher | null; onClose: () => void }) {
  if (!voucher) return null
  return (
    <UltraModalShell
      open
      onClose={onClose}
      maxWidth="max-w-lg"
      gradient="linear-gradient(135deg, #4338ca 0%, #059669 100%)"
      icon={<Printer className="w-5 h-5 text-white" />}
      title={`Official Voucher · ${voucher.voucher_code}`}
      subtitle={`${voucher.payee_name} · ${formatDateTime(voucher.payment_date || voucher.created_at)}`}
      footer={
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => window.print()} className="rounded-xl">
            <Printer className="w-4 h-4" /> Print Slip
          </Button>
          <Button type="button" onClick={onClose} className="rounded-xl bg-slate-900 text-white">
            Close
          </Button>
        </div>
      }
    >
      <div className="p-5 space-y-4 bg-white">
        <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white flex justify-between items-center">
          <div>
            <p className="text-[10px] uppercase font-bold text-indigo-100">Authorized Disbursement</p>
            <p className="text-2xl font-black font-mono">{formatCurrency(voucher.amount)}</p>
          </div>
          <span className="px-3 py-1 rounded-full bg-white/20 text-xs font-black uppercase">
            {voucher.status}
          </span>
        </div>

        <div className="text-xs bg-[#f8fbff] rounded-2xl border border-slate-200 divide-y divide-slate-200/70">
          <div className="px-4 py-2.5 flex justify-between">
            <span className="text-slate-500">Payee ({voucher.payee_type})</span>
            <span className="font-bold text-slate-900">{voucher.payee_name}</span>
          </div>
          <div className="px-4 py-2.5 flex justify-between">
            <span className="text-slate-500">Description</span>
            <span className="font-semibold text-slate-800">{voucher.description}</span>
          </div>
          <div className="px-4 py-2.5 flex justify-between">
            <span className="text-slate-500">Method &amp; Ref</span>
            <span className="font-mono font-bold text-indigo-700">
              {voucher.payment_method.toUpperCase()}{" "}
              {voucher.mpesa_receipt || voucher.cheque_number || voucher.account_number || ""}
            </span>
          </div>
        </div>
      </div>
    </UltraModalShell>
  )
}

export default function VouchersPage() {
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [vouchers, setVouchers] = useState<Voucher[]>([])
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [printVoucher, setPrintVoucher] = useState<Voucher | null>(null)
  const [filterType, setFilterType] = useState("all")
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
      const { data, error } = await supabase
        .from("vouchers")
        .select("*")
        .order("created_at", { ascending: false })
      if (error) toast.error("Error", error.message)
      else setVouchers((data as Voucher[]) || [])
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    fetchData(false)
  }, [fetchData])

  const handleCreateVoucher = async (data: Record<string, unknown>) => {
    if (!supabase) throw new Error("Database not configured")
    const { error } = await supabase.from("vouchers").insert([data])
    if (error) throw error
    toast.success("Voucher Issued", "Payment voucher recorded cleanly")
    await fetchData(true)
  }

  const updateVoucherStatus = async (id: number, status: "approved" | "paid") => {
    if (!supabase) return
    const payload: Record<string, unknown> = { status }
    if (status === "approved") payload.approved_date = new Date().toISOString()
    const { error } = await supabase.from("vouchers").update(payload).eq("voucher_id", id)
    if (error) toast.error("Error", error.message)
    else {
      toast.success("Updated", `Voucher marked ${status.toUpperCase()}`)
      await fetchData(true)
    }
  }

  const filtered = useMemo(() => {
    return vouchers.filter((v) => {
      if (filterType !== "all" && v.voucher_type !== filterType) return false
      if (filterStatus !== "all" && v.status !== filterStatus) return false
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase()
        if (
          !v.voucher_code.toLowerCase().includes(q) &&
          !v.payee_name.toLowerCase().includes(q) &&
          !v.description.toLowerCase().includes(q)
        ) {
          return false
        }
      }
      return true
    })
  }, [vouchers, filterType, filterStatus, searchQuery])

  const kpis = useMemo(() => {
    const total = filtered.reduce((s, v) => s + Number(v.amount || 0), 0)
    const pending = filtered.filter((v) => v.status === "pending").reduce((s, v) => s + Number(v.amount || 0), 0)
    const approved = filtered.filter((v) => v.status === "approved").reduce((s, v) => s + Number(v.amount || 0), 0)
    const paid = filtered.filter((v) => v.status === "paid").reduce((s, v) => s + Number(v.amount || 0), 0)
    const petty = filtered.filter((v) => v.voucher_type === "petty_cash").reduce((s, v) => s + Number(v.amount || 0), 0)
    return { total, pending, approved, paid, petty }
  }, [filtered])

  const waves = useMemo(() => {
    const chrono = [...filtered].reverse()
    return {
      total: chrono.map((v) => Number(v.amount || 0)),
      pending: chrono.filter((v) => v.status === "pending").map((v) => Number(v.amount || 0)),
      approved: chrono.filter((v) => v.status === "approved").map((v) => Number(v.amount || 0)),
      paid: chrono.filter((v) => v.status === "paid").map((v) => Number(v.amount || 0)),
      petty: chrono.filter((v) => v.voucher_type === "petty_cash").map((v) => Number(v.amount || 0)),
    }
  }, [filtered])

  const exportCsv = () => {
    if (filtered.length === 0) return
    const headers = ["Voucher_Code", "Type", "Payee", "Method", "Description", "Amount_KES", "Status"]
    const rows = [
      headers.join(","),
      ...filtered.map((v) =>
        [
          `"${v.voucher_code}"`,
          `"${v.voucher_type}"`,
          `"${v.payee_name}"`,
          `"${v.payment_method}"`,
          `"${(v.description || "").replace(/"/g, '""')}"`,
          v.amount,
          `"${v.status}"`,
        ].join(",")
      ),
    ]
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `alpha-vouchers-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success("CSV Exported", `${filtered.length} vouchers downloaded`)
  }

  return (
    <DashboardLayout>
      <div className="space-y-5">
        {/* Header */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_30px_rgba(15,40,95,0.07)] p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div
                className="w-12 h-12 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-[0_8px_24px_rgba(79,70,229,0.28)]"
                style={{ background: "linear-gradient(135deg, #4f46e5 0%, #7c3aed 55%, #059669 100%)" }}
              >
                <FileText className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                  Payment Vouchers &amp; Petty Cash Disbursements
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Multi-rail supplier payments, petty cash imprest &amp; instant printable authorization slips
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="hidden 2xl:flex items-center gap-1.5 mr-1">
                <Link href="/dashboard/payroll" className="px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                  Payroll
                </Link>
                <Link href="/dashboard/advances" className="px-3 py-1.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-xs font-bold">
                  Advances
                </Link>
                <Link href="/dashboard/expenses" className="px-3 py-1.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold">
                  Expenses
                </Link>
              </div>
              <Button
                onClick={() => setShowCreateModal(true)}
                className="rounded-full gap-1.5 text-xs font-bold bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" /> Create Voucher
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
              {["all", "payment", "petty_cash", "reimbursement"].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setFilterType(t)}
                  className={`px-3 py-1 rounded-full text-xs font-bold capitalize transition ${
                    filterType === t ? "bg-indigo-600 text-white" : "bg-indigo-50/70 text-indigo-700"
                  }`}
                >
                  {t.replace("_", " ")}
                </button>
              ))}
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search code, payee, note..."
                className="pl-8 pr-3 py-1.5 rounded-full border border-slate-200 bg-[#f8fbff] text-xs outline-none w-52"
              />
            </div>
          </div>
        </div>

        {/* 5 Bright Wavy Hero Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          <UltraHeroCard
            variant="purple"
            icon={<FileText className="w-4 h-4" />}
            label="Total Vouchers"
            value={formatCurrency(kpis.total)}
            badge={`${filtered.length} Slips`}
            sublabel="Issued disbursements"
            trendSeries={waves.total}
          />
          <UltraHeroCard
            variant="amber"
            icon={<Clock className="w-4 h-4" />}
            label="Pending Authorization"
            value={formatCurrency(kpis.pending)}
            badge="Queue"
            sublabel="Awaiting approval"
            trendSeries={waves.pending}
            onClick={() => setFilterStatus("pending")}
          />
          <UltraHeroCard
            variant="blue"
            icon={<CreditCard className="w-4 h-4" />}
            label="Approved Ready"
            value={formatCurrency(kpis.approved)}
            badge="Authorized"
            sublabel="Cleared to release funds"
            trendSeries={waves.approved}
            onClick={() => setFilterStatus("approved")}
          />
          <UltraHeroCard
            variant="emerald"
            icon={<CheckCircle2 className="w-4 h-4" />}
            label="Paid & Disbursed"
            value={formatCurrency(kpis.paid)}
            badge="Settled"
            sublabel="Completed payouts"
            trendSeries={waves.paid}
            onClick={() => setFilterStatus("paid")}
          />
          <UltraHeroCard
            variant="cyan"
            icon={<Wallet className="w-4 h-4" />}
            label="Petty Cash Float"
            value={formatCurrency(kpis.petty)}
            badge="Imprest"
            sublabel="Direct forecourt petty cash"
            trendSeries={waves.petty}
          />
        </div>

        {/* Vouchers Table */}
        <div className="bg-white/95 rounded-[24px] border border-white shadow-[0_6px_28px_rgba(15,40,95,0.06)] overflow-hidden">
          <div className="p-4 border-b border-slate-100">
            <h3 className="text-sm font-black text-slate-900">Disbursement Vouchers Register ({filtered.length})</h3>
          </div>
          {loading ? (
            <div className="py-16 flex justify-center">
              <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-gradient-to-r from-indigo-50 via-purple-50 to-emerald-50 text-slate-700 font-extrabold uppercase text-[10px] border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 text-left">Code</th>
                    <th className="px-3.5 py-3 text-left">Type</th>
                    <th className="px-3.5 py-3 text-left">Payee</th>
                    <th className="px-3.5 py-3 text-left">Description</th>
                    <th className="px-3.5 py-3 text-left">Method</th>
                    <th className="px-3.5 py-3 text-right">Amount</th>
                    <th className="px-3.5 py-3 text-center">Status</th>
                    <th className="px-4 py-3 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-12 text-center text-slate-400">
                        No payment vouchers yet — click Create Voucher to issue one
                      </td>
                    </tr>
                  ) : (
                    filtered.map((v) => {
                      const tInfo = VOUCHER_TYPES.find((t) => t.id === v.voucher_type) || VOUCHER_TYPES[0]
                      return (
                        <tr key={v.voucher_id} className="hover:bg-indigo-50/30">
                          <td className="px-4 py-3 font-mono font-bold text-indigo-700">{v.voucher_code}</td>
                          <td className="px-3.5 py-3">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${tInfo.cls}`}>
                              {tInfo.name}
                            </span>
                          </td>
                          <td className="px-3.5 py-3 font-black text-slate-900">{v.payee_name}</td>
                          <td className="px-3.5 py-3 text-slate-600">{v.description}</td>
                          <td className="px-3.5 py-3 font-bold uppercase text-slate-600">{v.payment_method}</td>
                          <td className="px-3.5 py-3 text-right font-mono font-black text-slate-900">
                            {formatCurrency(v.amount)}
                          </td>
                          <td className="px-3.5 py-3 text-center">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                v.status === "paid"
                                  ? "bg-emerald-100 text-emerald-700"
                                  : v.status === "approved"
                                  ? "bg-blue-100 text-blue-700"
                                  : "bg-amber-100 text-amber-700"
                              }`}
                            >
                              {v.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-center">
                            <div className="flex justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setPrintVoucher(v)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold"
                              >
                                <Printer className="w-3 h-3" /> Print
                              </button>
                              {v.status === "pending" && (
                                <button
                                  type="button"
                                  onClick={() => updateVoucherStatus(v.voucher_id, "approved")}
                                  className="px-2 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold"
                                >
                                  Approve
                                </button>
                              )}
                              {v.status === "approved" && (
                                <button
                                  type="button"
                                  onClick={() => updateVoucherStatus(v.voucher_id, "paid")}
                                  className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold"
                                >
                                  Pay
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

      {showCreateModal && (
        <UltraCreateVoucherModal
          onSave={handleCreateVoucher}
          onClose={() => setShowCreateModal(false)}
        />
      )}
      <UltraPrintVoucherModal voucher={printVoucher} onClose={() => setPrintVoucher(null)} />
    </DashboardLayout>
  )
}
