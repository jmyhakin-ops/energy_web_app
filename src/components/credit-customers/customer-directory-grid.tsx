"use client"

import React, { useMemo, useState } from "react"
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Building2,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  HandCoins,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Printer,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react"
import { UltraModalShell } from "@/components/ui/ultra-modal-shell"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { formatCurrency, formatDateTime, getErrorMessage } from "@/lib/utils"
import type {
  AccountHealthTier,
  CreditCustomerRow,
  EnrichedCreditAccount,
} from "@/components/credit-sales/credit-intelligence"

type DirectoryFilter = "all" | "owing" | "overpaid" | "out_of_sync" | "risk" | "active" | "inactive"
type SortField = "name" | "limit" | "sales" | "paid" | "balance" | "orders"
type BalanceDirection = "zero" | "owes_business" | "business_owes"

const HEALTH_BADGES: Record<
  AccountHealthTier,
  { label: string; cls: string; dotCls: string }
> = {
  overpaid: {
    label: "Prepaid / Overpaid",
    cls: "bg-teal-50 text-teal-700 border-teal-200",
    dotCls: "bg-teal-500",
  },
  cleared: {
    label: "Cleared",
    cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dotCls: "bg-emerald-500",
  },
  active: {
    label: "Active",
    cls: "bg-blue-50 text-blue-700 border-blue-200",
    dotCls: "bg-blue-500",
  },
  near_limit: {
    label: "Near Limit",
    cls: "bg-amber-50 text-amber-700 border-amber-200",
    dotCls: "bg-amber-500",
  },
  over_limit: {
    label: "Over Limit",
    cls: "bg-rose-50 text-rose-700 border-rose-200",
    dotCls: "bg-rose-500",
  },
}

// ==================== 1. ULTRA ADD / EDIT CUSTOMER MODAL ====================

export function UltraCustomerFormModal({
  customer,
  onSave,
  onClose,
}: {
  customer?: CreditCustomerRow | null
  onSave: (data: {
    customer_name: string
    phone: string | null
    email: string | null
    address: string | null
    credit_limit: number
    opening_balance: number
    is_active: boolean
  }) => Promise<void>
  onClose: () => void
}) {
  const initialBal = Number(customer?.outstanding_balance || 0)
  const [saving, setSaving] = useState(false)
  const [balanceDirection, setBalanceDirection] = useState<BalanceDirection>(() =>
    initialBal > 0.009 ? "owes_business" : initialBal < -0.009 ? "business_owes" : "zero"
  )
  const [absOpeningAmount, setAbsOpeningAmount] = useState<string>(() =>
    Math.abs(initialBal) > 0.009 ? String(Number(Math.abs(initialBal).toFixed(2))) : ""
  )
  const [formData, setFormData] = useState({
    customer_name: customer?.customer_name || "",
    phone: customer?.phone || "",
    email: customer?.email || "",
    address: customer?.address || "",
    credit_limit: Number(customer?.credit_limit || 0),
    is_active: customer ? customer.is_active : true,
  })

  const parsedAbsAmount = Math.max(0, parseFloat(absOpeningAmount) || 0)
  const signedOpeningBalance =
    balanceDirection === "owes_business"
      ? Number(parsedAbsAmount.toFixed(2))
      : balanceDirection === "business_owes"
      ? Number((-parsedAbsAmount).toFixed(2))
      : 0

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.customer_name.trim()) {
      toast.error("Required Field", "Customer or company name is required")
      return
    }
    setSaving(true)
    try {
      await onSave({
        customer_name: formData.customer_name.trim(),
        phone: formData.phone.trim() || null,
        email: formData.email.trim() || null,
        address: formData.address.trim() || null,
        credit_limit: Number(formData.credit_limit || 0),
        opening_balance: signedOpeningBalance,
        is_active: formData.is_active,
      })
      onClose()
    } catch (error) {
      toast.error("Save Failed", getErrorMessage(error, "Could not save credit customer"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <UltraModalShell
      open
      onClose={onClose}
      maxWidth="max-w-lg"
      gradient="linear-gradient(135deg, #071b45 0%, #5b21b6 55%, #059669 100%)"
      icon={<Building2 className="w-5 h-5 text-emerald-200" />}
      title={customer ? `Edit Account · ${customer.customer_name}` : "Register Fleet / Credit Customer"}
      subtitle={
        customer
          ? "Update corporate profile, credit ceiling, stored balance & active access"
          : "Create a managed fleet or corporate credit account synced to APK & POS"
      }
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-[10px] font-black">
          {customer ? `ACCT-${String(customer.credit_customer_id).padStart(3, "0")}` : "NEW ACCOUNT"}
        </span>
      }
      footer={
        <>
          <span className="text-[11px] text-slate-500 font-medium flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            Syncs live with Android APK Fleet Sales
          </span>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={onClose} className="rounded-xl">
              Cancel
            </Button>
            <Button
              type="submit"
              form="ultra-customer-form"
              disabled={saving}
              variant="aurora"
              className="rounded-xl"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {customer ? "Save Changes" : "Create Account"}
            </Button>
          </div>
        </>
      }
    >
      <form id="ultra-customer-form" onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
        <div>
          <label className="block text-[10.5px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
            Customer / Company Name *
          </label>
          <input
            type="text"
            value={formData.customer_name}
            onChange={(e) => setFormData({ ...formData, customer_name: e.target.value })}
            placeholder="e.g. ABC TRANSPORTERS LTD"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-900 focus:ring-2 focus:ring-purple-500 outline-none"
            autoFocus
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[10.5px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
              Phone Number
            </label>
            <div className="relative">
              <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="tel"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                placeholder="07XXXXXXXX"
                className="w-full pl-8 pr-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-purple-500 outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10.5px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                placeholder="accounts@company.co.ke"
                className="w-full pl-8 pr-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-purple-500 outline-none"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-[10.5px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
            Physical / Billing Address
          </label>
          <div className="relative">
            <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              placeholder="Station hub, road or box address"
              className="w-full pl-8 pr-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-purple-500 outline-none"
            />
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white border border-slate-200/80 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-[10.5px] font-black uppercase tracking-wider text-slate-600">
              Credit Ceiling Limit (KES)
            </label>
            <div className="flex flex-wrap gap-1">
              {[
                { label: "Unlimited", val: 0 },
                { label: "50K", val: 50_000 },
                { label: "100K", val: 100_000 },
                { label: "250K", val: 250_000 },
                { label: "500K", val: 500_000 },
              ].map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => setFormData({ ...formData, credit_limit: p.val })}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition ${
                    formData.credit_limit === p.val
                      ? "bg-purple-600 text-white border-purple-600"
                      : "bg-slate-50 text-slate-600 border-slate-200 hover:border-purple-300"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          <input
            type="number"
            min="0"
            step="100"
            value={formData.credit_limit || ""}
            onChange={(e) => setFormData({ ...formData, credit_limit: parseFloat(e.target.value) || 0 })}
            placeholder="0 = Unlimited Credit"
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-sm font-mono font-bold text-slate-900 focus:bg-white focus:ring-2 focus:ring-purple-500 outline-none"
          />
        </div>

        {/* Opening Balance / Overpayment Direction Selector */}
        <div className="p-3.5 rounded-2xl bg-[#f8fbff] border border-blue-200/80 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <label className="block text-[10.5px] font-black uppercase tracking-wider text-slate-700">
                {customer ? "Account Balance Type (Owes vs Overpayment)" : "Opening Balance / Overpayment Direction *"}
              </label>
              <p className="text-[10.5px] text-slate-500">
                Indicate whether this customer owes the station or has credit / overpayment money with the station
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {[
              {
                id: "zero" as const,
                title: "Settled (KES 0)",
                sub: "No opening debt or credit",
                activeCls: "border-slate-700 bg-slate-900 text-white shadow-sm",
                idleCls: "border-slate-200 bg-white text-slate-700 hover:border-slate-300",
              },
              {
                id: "owes_business" as const,
                title: "Owes Business (+)",
                sub: "Customer owes station money",
                activeCls: "border-rose-600 bg-rose-600 text-white shadow-sm",
                idleCls: "border-rose-200 bg-white text-rose-700 hover:bg-rose-50",
              },
              {
                id: "business_owes" as const,
                title: "Has Credit / Overpayment (−)",
                sub: "Station owes customer (prepaid)",
                activeCls: "border-emerald-600 bg-emerald-600 text-white shadow-sm",
                idleCls: "border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50",
              },
            ].map((opt) => {
              const active = balanceDirection === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setBalanceDirection(opt.id)
                    if (opt.id === "zero") setAbsOpeningAmount("")
                  }}
                  className={`p-2.5 rounded-xl border text-left transition ${active ? opt.activeCls : opt.idleCls}`}
                >
                  <p className="text-xs font-black leading-tight">{opt.title}</p>
                  <p className={`text-[10px] mt-0.5 leading-tight ${active ? "text-white/85" : "text-slate-500"}`}>
                    {opt.sub}
                  </p>
                </button>
              )
            })}
          </div>

          {balanceDirection !== "zero" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div>
                <label className="block text-[10px] font-black uppercase tracking-wider text-slate-600 mb-1">
                  {balanceDirection === "owes_business"
                    ? "Amount Customer Owes Station (KES)"
                    : "Customer Credit / Overpayment Held (KES)"}
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={absOpeningAmount}
                  onChange={(e) => setAbsOpeningAmount(e.target.value)}
                  placeholder="e.g. 5000"
                  className={`w-full px-3.5 py-2.5 rounded-xl border bg-white text-sm font-mono font-black outline-none ${
                    balanceDirection === "owes_business"
                      ? "border-rose-300 text-rose-700 focus:ring-2 focus:ring-rose-500"
                      : "border-emerald-300 text-emerald-700 focus:ring-2 focus:ring-emerald-500"
                  }`}
                />
              </div>

              <div
                className={`p-3 rounded-xl border text-xs ${
                  balanceDirection === "owes_business"
                    ? "bg-rose-50 border-rose-200 text-rose-800"
                    : "bg-emerald-50 border-emerald-200 text-emerald-800"
                }`}
              >
                <p className="text-[10px] font-black uppercase">
                  {balanceDirection === "owes_business" ? "Debtor (Asset Receivable)" : "Prepayment / Overpayment (Customer Credit)"}
                </p>
                <p className="font-mono font-black text-sm mt-0.5">
                  {balanceDirection === "owes_business"
                    ? `+${formatCurrency(parsedAbsAmount)} Owed to Station`
                    : `${formatCurrency(parsedAbsAmount)} In Customer's Favor`}
                </p>
                <p className="text-[10px] opacity-85 mt-0.5">
                  {balanceDirection === "owes_business"
                    ? "Added to customer's debt & Accounts Receivable."
                    : "Future fuel credit dispatches automatically deduct from this money first."}
                </p>
              </div>
            </div>
          )}

          <div className="p-3 rounded-2xl bg-white border border-slate-200 flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-slate-800">Account Access Status</p>
              <p className="text-[10px] text-slate-400">Visible in Web Office &amp; APK Fleet list</p>
            </div>
            <button
              type="button"
              onClick={() => setFormData({ ...formData, is_active: !formData.is_active })}
              className={`px-3 py-1 rounded-full text-xs font-black transition ${
                formData.is_active
                  ? "bg-emerald-100 text-emerald-700 border border-emerald-200"
                  : "bg-slate-200 text-slate-600 border border-slate-300"
              }`}
            >
              {formData.is_active ? "ACTIVE" : "SUSPENDED"}
            </button>
          </div>
        </div>
      </form>
    </UltraModalShell>
  )
}

// ==================== 2. MASSIVE COLOR-CODED CUSTOMER DIRECTORY DATAGRID ====================

export function CustomerDirectoryGrid({
  loading,
  accounts,
  onReceivePayment,
  onOpenStatement,
  onPrintStatementA4,
  onSyncAccount,
  onEditCustomer,
  onToggleActive,
  onDeleteCustomer,
  onAddCustomer,
  onExportExcel,
  onExportPdf,
  onExportCsv,
  onBatchPrintStatements,
}: {
  loading: boolean
  accounts: EnrichedCreditAccount[]
  onReceivePayment: (cust: CreditCustomerRow) => void
  onOpenStatement: (cust: CreditCustomerRow) => void
  onPrintStatementA4?: (cust: CreditCustomerRow) => void
  onSyncAccount: (acc: EnrichedCreditAccount) => Promise<void>
  onEditCustomer: (cust: CreditCustomerRow) => void
  onToggleActive: (cust: CreditCustomerRow) => Promise<void>
  onDeleteCustomer: (cust: CreditCustomerRow) => Promise<void>
  onAddCustomer: () => void
  onExportExcel?: () => void
  onExportPdf?: () => void
  onExportCsv?: () => void
  onBatchPrintStatements?: () => void
}) {
  const [filter, setFilter] = useState<DirectoryFilter>("all")
  const [quickSearch, setQuickSearch] = useState("")
  const [compact, setCompact] = useState(false)
  const [sortField, setSortField] = useState<SortField>("balance")
  const [sortAsc, setSortAsc] = useState(false)
  const [syncingId, setSyncingId] = useState<number | null>(null)

  const handleSort = (field: SortField) => {
    if (sortField === field) setSortAsc((v) => !v)
    else {
      setSortField(field)
      setSortAsc(field === "name")
    }
  }

  const rows = useMemo(() => {
    const q = quickSearch.trim().toLowerCase()
    const filtered = accounts.filter((acc) => {
      const c = acc.customer
      if (filter === "owing" && acc.effectiveBalance <= 0.01) return false
      if (filter === "overpaid" && acc.effectiveBalance >= -0.01) return false
      if (filter === "out_of_sync" && !acc.isOutOfSync) return false
      if (filter === "risk" && acc.healthTier !== "near_limit" && acc.healthTier !== "over_limit") return false
      if (filter === "active" && !c.is_active) return false
      if (filter === "inactive" && c.is_active) return false

      if (q) {
        return (
          c.customer_name.toLowerCase().includes(q) ||
          (c.phone || "").toLowerCase().includes(q) ||
          (c.email || "").toLowerCase().includes(q) ||
          (c.address || "").toLowerCase().includes(q)
        )
      }
      return true
    })

    return [...filtered].sort((a, b) => {
      const mul = sortAsc ? 1 : -1
      switch (sortField) {
        case "name":
          return a.customer.customer_name.localeCompare(b.customer.customer_name) * mul
        case "limit":
          return (Number(a.customer.credit_limit || 0) - Number(b.customer.credit_limit || 0)) * mul
        case "sales":
          return (a.totalCreditSalesKes - b.totalCreditSalesKes) * mul
        case "paid":
          return (a.totalPaidKes - b.totalPaidKes) * mul
        case "orders":
          return (a.salesCount - b.salesCount) * mul
        default:
          return (a.effectiveBalance - b.effectiveBalance) * mul
      }
    })
  }, [accounts, filter, quickSearch, sortField, sortAsc])

  const totals = useMemo(
    () => ({
      limit: rows.reduce((s, a) => s + Number(a.customer.credit_limit || 0), 0),
      salesKes: rows.reduce((s, a) => s + a.totalCreditSalesKes, 0),
      liters: rows.reduce((s, a) => s + a.totalLiters, 0),
      paidKes: rows.reduce((s, a) => s + a.totalPaidKes, 0),
      effectiveBal: rows.reduce((s, a) => s + a.effectiveBalance, 0),
      dbBal: rows.reduce((s, a) => s + a.dbStoredBalance, 0),
      outOfSync: rows.filter((a) => a.isOutOfSync).length,
    }),
    [rows]
  )

  const sortIcon = (f: SortField) => {
    if (sortField !== f) return <ArrowUpDown className="w-3 h-3 opacity-45" />
    return sortAsc ? <ArrowUp className="w-3 h-3 text-purple-700" /> : <ArrowDown className="w-3 h-3 text-purple-700" />
  }

  const pad = compact ? "py-2 px-3" : "py-3 px-3.5"

  return (
    <div className="bg-white/95 backdrop-blur-xl rounded-[26px] border border-white shadow-[0_8px_32px_rgba(15,40,95,0.07)] overflow-hidden">
      {/* Toolbar */}
      <div className="p-4 sm:p-5 border-b border-slate-100 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-slate-900 via-purple-700 to-emerald-600 text-white flex items-center justify-center shadow-sm">
              <Users className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-slate-900">
                Registered Credit Customer Accounts Directory
              </h3>
              <p className="text-xs text-slate-500">
                {rows.length} accounts · Instant Receive Payment, Printable Statement, DB Ledger Sync &amp; CRUD controls
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Search customer, phone, email..."
                className="pl-8 pr-3 py-1.5 rounded-full bg-[#f8fbff] border border-slate-200 text-xs font-medium outline-none focus:border-purple-500 w-52"
              />
            </div>

            <button
              type="button"
              onClick={() => setCompact((c) => !c)}
              className="px-3 py-1.5 rounded-full bg-[#f4f7fc] hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition"
            >
              {compact ? "Comfortable Rows" : "Compact Rows"}
            </button>

            {onExportExcel && (
              <button
                type="button"
                onClick={onExportExcel}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-bold transition"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> Excel (.xlsx)
              </button>
            )}

            {onExportPdf && (
              <button
                type="button"
                onClick={onExportPdf}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold transition"
              >
                <Printer className="w-3.5 h-3.5" /> A4 PDF / Print
              </button>
            )}

            {onBatchPrintStatements && (
              <button
                type="button"
                onClick={onBatchPrintStatements}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[11px] font-bold transition"
              >
                <FileText className="w-3.5 h-3.5" /> Batch A4
              </button>
            )}

            {onExportCsv && (
              <button
                type="button"
                onClick={onExportCsv}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-bold transition"
              >
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
            )}

            <button
              type="button"
              onClick={onAddCustomer}
              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-sm transition"
            >
              <UserPlus className="w-3.5 h-3.5" /> New Customer
            </button>
          </div>
        </div>

        {/* Filter Chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "all" as const, label: `All (${accounts.length})` },
            { id: "owing" as const, label: `Owes Business (${accounts.filter((a) => a.effectiveBalance > 0.01).length})` },
            { id: "overpaid" as const, label: `Overpaid / Has Credit (${accounts.filter((a) => a.effectiveBalance < -0.01).length})` },
            { id: "out_of_sync" as const, label: `Out of Sync (${accounts.filter((a) => a.isOutOfSync).length})` },
            {
              id: "risk" as const,
              label: `Limit Risk (${accounts.filter((a) => a.healthTier === "near_limit" || a.healthTier === "over_limit").length})`,
            },
            { id: "active" as const, label: "Active Only" },
            { id: "inactive" as const, label: "Suspended" },
          ].map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setFilter(pill.id)}
              className={`px-3 py-1 rounded-full text-[11px] font-bold transition ${
                filter === pill.id
                  ? "bg-slate-900 text-white shadow-sm"
                  : "bg-[#f4f7fc] text-slate-600 hover:bg-purple-50 hover:text-purple-700"
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      {/* Directory Grid */}
      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center gap-2 text-slate-500">
          <Loader2 className="w-8 h-8 animate-spin text-purple-600" />
          <span className="text-xs font-bold">Loading credit accounts...</span>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse min-w-[1060px]">
            <thead className="bg-[#f4f7fc] text-slate-600 font-extrabold uppercase text-[10px] tracking-wider border-b border-slate-200">
              <tr>
                <th className="sticky left-0 z-20 bg-[#f4f7fc] px-4 py-3 text-left border-r border-slate-200/70">
                  <button type="button" onClick={() => handleSort("name")} className="inline-flex items-center gap-1">
                    Account / Fleet {sortIcon("name")}
                  </button>
                </th>
                <th className="px-3.5 py-3 text-left">Contact &amp; Status</th>
                <th className="px-3.5 py-3 text-right">
                  <button type="button" onClick={() => handleSort("limit")} className="inline-flex items-center gap-1 ml-auto">
                    Limit &amp; Usage {sortIcon("limit")}
                  </button>
                </th>
                <th className="px-3.5 py-3 text-right bg-purple-50/40">
                  <button type="button" onClick={() => handleSort("sales")} className="inline-flex items-center gap-1 ml-auto">
                    Fuel Purchases {sortIcon("sales")}
                  </button>
                </th>
                <th className="px-3.5 py-3 text-right bg-emerald-50/40">
                  <button type="button" onClick={() => handleSort("paid")} className="inline-flex items-center gap-1 ml-auto">
                    Total Paid {sortIcon("paid")}
                  </button>
                </th>
                <th className="px-3.5 py-3 text-right bg-rose-50/40">
                  <button type="button" onClick={() => handleSort("balance")} className="inline-flex items-center gap-1 ml-auto">
                    True Balance Due {sortIcon("balance")}
                  </button>
                </th>
                <th className="px-3.5 py-3 text-center">Health</th>
                <th className="px-4 py-3 text-center bg-slate-100/70">Actions (Pay · Statement · CRUD)</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-14 text-center text-slate-400">
                    <Building2 className="w-10 h-10 mx-auto mb-2 opacity-40" />
                    <p className="font-bold text-slate-600">No matching credit customer accounts</p>
                    <p className="text-[11px] mt-1">Try adjusting filter pills or register a new customer</p>
                  </td>
                </tr>
              ) : (
                rows.map((acc) => {
                  const c = acc.customer
                  const hb = HEALTH_BADGES[acc.healthTier]
                  const limit = Number(c.credit_limit || 0)
                  const recoveryPct =
                    acc.totalCreditSalesKes > 0
                      ? Math.min(100, Math.round((acc.totalPaidKes / acc.totalCreditSalesKes) * 100))
                      : 100

                  return (
                    <tr key={c.credit_customer_id} className="group hover:bg-purple-50/35 transition-colors">
                      <td className={`sticky left-0 z-10 bg-white group-hover:bg-[#f9f6ff] ${pad} border-r border-slate-100`}>
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-purple-100 to-blue-100 text-purple-800 flex items-center justify-center font-black text-[11px] shrink-0">
                            {c.customer_name.trim().slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="font-black text-slate-900 truncate max-w-[180px]">{c.customer_name.trim()}</p>
                            <p className="text-[10px] font-mono text-slate-400">
                              ACCT-{String(c.credit_customer_id).padStart(3, "0")} · {acc.salesCount} orders
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className={pad}>
                        <div className="space-y-0.5">
                          <p className="font-mono font-semibold text-slate-700">{c.phone || "No phone"}</p>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onToggleActive(c)}
                              title="Click to toggle Active/Suspended"
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-bold border transition ${
                                c.is_active
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                                  : "bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200"
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${c.is_active ? "bg-emerald-500" : "bg-slate-400"}`}
                              />
                              {c.is_active ? "Active" : "Suspended"}
                            </button>
                            {c.email && (
                              <span className="text-[10px] text-slate-400 truncate max-w-[120px]">{c.email}</span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className={`${pad} text-right`}>
                        {limit > 0 ? (
                          <div className="space-y-1 min-w-[115px] ml-auto">
                            <p className="font-mono font-bold text-slate-800">{formatCurrency(limit)}</p>
                            <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  acc.utilizationPct >= 100
                                    ? "bg-rose-500"
                                    : acc.utilizationPct >= 80
                                    ? "bg-amber-500"
                                    : "bg-blue-500"
                                }`}
                                style={{ width: `${Math.min(100, acc.utilizationPct)}%` }}
                              />
                            </div>
                            <p className="text-[9.5px] text-slate-400 font-semibold">
                              {acc.utilizationPct.toFixed(0)}% used
                            </p>
                          </div>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
                            Unlimited
                          </span>
                        )}
                      </td>

                      <td className={`${pad} text-right font-mono bg-purple-50/15`}>
                        <p className="font-bold text-purple-900">{formatCurrency(acc.totalCreditSalesKes)}</p>
                        <p className="text-[10px] text-slate-500 font-sans">
                          {acc.totalLiters.toFixed(1)} L · {acc.salesCount} tx
                        </p>
                      </td>

                      <td className={`${pad} text-right font-mono bg-emerald-50/15`}>
                        <p className="font-bold text-emerald-700">{formatCurrency(acc.totalPaidKes)}</p>
                        <p className="text-[10px] text-slate-500 font-sans">
                          {acc.paymentsCount} pmt · {recoveryPct}% recovered
                        </p>
                      </td>

                      <td className={`${pad} text-right font-mono bg-rose-50/15`}>
                        {acc.effectiveBalance < -0.01 ? (
                          <div className="space-y-0.5">
                            <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-black bg-teal-100 text-teal-800 border border-teal-200">
                              Cr {formatCurrency(Math.abs(acc.effectiveBalance))}
                            </span>
                            <p className="text-[9.5px] font-bold text-teal-700 font-sans">
                              Overpayment · Business owes customer
                            </p>
                          </div>
                        ) : (
                          <>
                            <span
                              className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-black ${
                                acc.effectiveBalance > 0.01
                                  ? "bg-rose-100 text-rose-700"
                                  : "bg-emerald-100 text-emerald-700"
                              }`}
                            >
                              {acc.effectiveBalance > 0.01 ? `Owes ${formatCurrency(acc.effectiveBalance)}` : formatCurrency(0)}
                            </span>
                            {acc.isOutOfSync ? (
                              <p className="text-[9.5px] font-bold text-amber-600 mt-0.5 flex items-center justify-end gap-1 font-sans">
                                <AlertTriangle className="w-3 h-3" />
                                DB Stored: {formatCurrency(acc.dbStoredBalance)}
                              </p>
                            ) : (
                              <p className="text-[9.5px] text-slate-400 mt-0.5 font-sans flex items-center justify-end gap-1">
                                <CheckCircle2 className="w-2.5 h-2.5 text-emerald-500" />
                                {c.updated_at ? formatDateTime(c.updated_at).split(",")[0] : "Synced"}
                              </p>
                            )}
                          </>
                        )}
                      </td>

                      <td className={`${pad} text-center`}>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold ${hb.cls}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${hb.dotCls}`} />
                          {hb.label}
                        </span>
                      </td>

                      <td className={`${pad} bg-slate-50/40`}>
                        <div className="flex items-center justify-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => onReceivePayment(c)}
                            title="Receive Payment / Reconcile"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-bold shadow-sm transition"
                          >
                            <HandCoins className="w-3.5 h-3.5" /> Pay
                          </button>

                          <button
                            type="button"
                            onClick={() => onOpenStatement(c)}
                            title="View Interactive Statement"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[10.5px] font-bold transition"
                          >
                            <FileText className="w-3.5 h-3.5" /> Statement
                          </button>

                          {onPrintStatementA4 && (
                            <button
                              type="button"
                              onClick={() => onPrintStatementA4(c)}
                              title="Direct A4 Print / PDF Statement"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[10.5px] font-bold shadow-sm transition"
                            >
                              <Printer className="w-3.5 h-3.5" /> A4
                            </button>
                          )}

                          {acc.isOutOfSync && (
                            <button
                              type="button"
                              disabled={syncingId === c.credit_customer_id}
                              onClick={async () => {
                                setSyncingId(c.credit_customer_id)
                                try {
                                  await onSyncAccount(acc)
                                } finally {
                                  setSyncingId(null)
                                }
                              }}
                              title="Sync DB outstanding_balance to true ledger balance"
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 text-[10.5px] font-bold transition disabled:opacity-50"
                            >
                              <RefreshCw className={`w-3 h-3 ${syncingId === c.credit_customer_id ? "animate-spin" : ""}`} />
                              Sync
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => onEditCustomer(c)}
                            title="Edit Account Details"
                            className="p-1.5 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 transition"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => onDeleteCustomer(c)}
                            title="Delete Account"
                            className="p-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition"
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

            {/* Totals Footer */}
            {rows.length > 0 && (
              <tfoot className="bg-[#f4f8ff] border-t-2 border-slate-200 font-black text-xs text-slate-900">
                <tr>
                  <td className="sticky left-0 z-10 bg-[#f4f8ff] px-4 py-3 border-r border-slate-200/70">
                    TOTAL ({rows.length} ACCOUNTS)
                  </td>
                  <td className="px-3.5 py-3 text-[11px] font-semibold text-amber-700">
                    {totals.outOfSync > 0 ? `${totals.outOfSync} out of sync` : "All ledgers synced"}
                  </td>
                  <td className="px-3.5 py-3 text-right font-mono">{formatCurrency(totals.limit)}</td>
                  <td className="px-3.5 py-3 text-right font-mono text-purple-900">
                    {formatCurrency(totals.salesKes)} ({totals.liters.toFixed(0)} L)
                  </td>
                  <td className="px-3.5 py-3 text-right font-mono text-emerald-700">
                    {formatCurrency(totals.paidKes)}
                  </td>
                  <td className="px-3.5 py-3 text-right font-mono text-rose-700">
                    {formatCurrency(totals.effectiveBal)}
                  </td>
                  <td colSpan={2} className="px-3.5 py-3 text-center text-[10px] font-semibold text-slate-500">
                    DB Stored Sum: {formatCurrency(totals.dbBal)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
    </div>
  )
}
