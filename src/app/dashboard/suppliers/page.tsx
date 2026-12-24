"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  Fuel,
  HandCoins,
  Layers,
  LayoutGrid,
  ListFilter,
  Phone,
  Plus,
  Printer,
  RefreshCw,
  Scissors,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Truck,
  Wallet,
} from "lucide-react"
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { UltraHeroCard } from "@/components/ui/ultra-hero-card"
import { UltraPagination } from "@/components/ui/ultra-pagination"
import { toast } from "@/components/ui/toast"
import { formatExactPrice, formatDate, getErrorMessage } from "@/lib/utils"
import { supabase, isSupabaseConfigured, getActiveDbSchema } from "@/lib/supabase"
import {
  type SupplierRecord,
  type SupplierInvoiceRecord,
  type SupplierPaymentRecord,
  type RefillInputRow,
  type EnrichedSupplierAccount,
  type PayableBillItem,
  type CreateSupplierPaymentInput,
  type SupplierCategory,
  fetchSupplierLedgerState,
  upsertSupplier,
  deleteSupplier,
  splitRefillIntoInvoices,
  upsertDirectSupplierInvoice,
  recordSupplierPayments,
  buildSupplierAccountsLedger,
  buildSuppliersAndPaymentsSql,
  roundMoney,
} from "@/lib/suppliers-ap"
import {
  exportSuppliersPortfolioCsv,
  exportPayableBillsCsv,
  printSupplierStatementA4,
  printSupplierPaymentVoucherA4,
} from "@/lib/suppliers-ap-export"
import {
  SupplierFormModal,
  SplitRefillInvoicesModal,
  MakeSupplierPaymentModal,
  DirectSupplierInvoiceModal,
  SupplierStatementModal,
} from "@/components/suppliers/supplier-modals"

const CATEGORY_LABELS: Record<SupplierCategory, string> = {
  fuel_omc: "Fuel OMC",
  lubes: "Lubricants",
  lpg_gas: "LPG / Gas",
  transport: "Transport",
  services: "Services",
  other: "Other",
}

const BILL_STATUS_STYLE: Record<PayableBillItem["status"], { label: string; cls: string }> = {
  paid: { label: "Paid", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  part_paid: { label: "Part Paid", cls: "bg-amber-50 text-amber-700 border-amber-200" },
  wht_only_left: { label: "WHT Only Left", cls: "bg-purple-50 text-purple-700 border-purple-200" },
  unpaid: { label: "Unpaid", cls: "bg-rose-50 text-rose-700 border-rose-200" },
}

export default function SuppliersPage() {
  const [loading, setLoading] = useState(true)
  const [usingNativeTables, setUsingNativeTables] = useState(false)
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([])
  const [invoices, setInvoices] = useState<SupplierInvoiceRecord[]>([])
  const [payments, setPayments] = useState<SupplierPaymentRecord[]>([])
  const [refills, setRefills] = useState<RefillInputRow[]>([])
  const [stations, setStations] = useState<Array<{ station_id: number; station_name: string; station_code?: string }>>([])
  const [currentUserName, setCurrentUserName] = useState("Finance Manager")

  // Tabs & UI state
  const [activeTab, setActiveTab] = useState<"suppliers" | "bills" | "payments">("suppliers")
  const [viewMode, setViewMode] = useState<"cards" | "table">("cards")
  const [searchQuery, setSearchQuery] = useState("")
  const [categoryFilter, setCategoryFilter] = useState<"all" | SupplierCategory>("all")
  const [balanceFilter, setBalanceFilter] = useState<"all" | "with_balance" | "settled" | "auto_discovered">("all")
  const [billStatusFilter, setBillStatusFilter] = useState<"all" | PayableBillItem["status"]>("all")
  const [stationFilter, setStationFilter] = useState<"all" | number>("all")
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(12)

  // Modals
  const [supplierModalOpen, setSupplierModalOpen] = useState(false)
  const [editingSupplier, setEditingSupplier] = useState<SupplierRecord | null>(null)
  const [suggestedSupplierName, setSuggestedSupplierName] = useState<string>("")
  const [statementAccount, setStatementAccount] = useState<EnrichedSupplierAccount | null>(null)
  const [splitTargetRefill, setSplitTargetRefill] = useState<RefillInputRow | null>(null)
  const [paymentModalOpen, setPaymentModalOpen] = useState(false)
  const [paymentInitialSupplier, setPaymentInitialSupplier] = useState<string | null>(null)
  const [paymentInitialBill, setPaymentInitialBill] = useState<PayableBillItem | null>(null)
  const [directInvoiceOpen, setDirectInvoiceOpen] = useState(false)
  const [directInvoiceSupplier, setDirectInvoiceSupplier] = useState<string | null>(null)

  useEffect(() => {
    try {
      const raw = localStorage.getItem("currentUser") || localStorage.getItem("user_session")
      if (raw) {
        const parsed = JSON.parse(raw)
        const name = parsed?.fullName || parsed?.full_name || parsed?.username
        if (name) setCurrentUserName(String(name))
      }
    } catch {
      // ignore storage errors
    }
  }, [])

  const fetchAll = useCallback(async () => {
    setLoading(true)
    try {
      const [ledgerState, refillsRes, stationsRes] = await Promise.all([
        fetchSupplierLedgerState(),
        isSupabaseConfigured() && supabase
          ? supabase
              .from("fuel_refills")
              .select("*, station:stations(station_name, station_code), fuel_type:fuel_types(fuel_name, color_code)")
              .order("delivery_date", { ascending: false })
              .limit(1000)
          : Promise.resolve({ data: [], error: null }),
        isSupabaseConfigured() && supabase
          ? supabase.from("stations").select("station_id, station_name, station_code").eq("is_active", true).order("station_name")
          : Promise.resolve({ data: [], error: null }),
      ])

      setSuppliers(ledgerState.suppliers)
      setInvoices(ledgerState.invoices)
      setPayments(ledgerState.payments)
      setUsingNativeTables(ledgerState.usingNativeTables)

      if (!refillsRes.error && Array.isArray(refillsRes.data)) {
        setRefills(refillsRes.data as RefillInputRow[])
      }
      if (!stationsRes.error && Array.isArray(stationsRes.data)) {
        setStations(stationsRes.data as Array<{ station_id: number; station_name: string; station_code?: string }>)
      }
    } catch (err) {
      toast.error("Failed to load suppliers ledger", getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchAll()
  }, [fetchAll])

  const ledger = useMemo(() => {
    return buildSupplierAccountsLedger({
      suppliers,
      invoices,
      payments,
      refills,
      stations,
    })
  }, [suppliers, invoices, payments, refills, stations])

  // Portfolio totals
  const summary = useMemo(() => {
    const accounts = ledger.accounts
    const totalBilled = roundMoney(accounts.reduce((s, a) => s + a.totalBilledValue + a.openingBalance, 0))
    const totalSettled = roundMoney(accounts.reduce((s, a) => s + a.totalSettledValue, 0))
    const totalCashPaid = roundMoney(accounts.reduce((s, a) => s + a.totalCashChequePaid, 0))
    const totalCleared = roundMoney(accounts.reduce((s, a) => s + a.totalClearedPaid, 0))
    const totalPendingCheques = roundMoney(accounts.reduce((s, a) => s + a.totalPendingCheques, 0))
    const pendingChequesCount = accounts.reduce((s, a) => s + a.pendingChequesCount, 0)
    const totalWhtWithheld = roundMoney(accounts.reduce((s, a) => s + a.totalWhtWithheld, 0))
    const totalWhtPending = roundMoney(accounts.reduce((s, a) => s + a.totalWhtPendingKra, 0))
    const totalOutstanding = roundMoney(accounts.reduce((s, a) => s + Math.max(0, a.outstandingBalance), 0))
    const totalLiters = roundMoney(accounts.reduce((s, a) => s + a.totalLitersSupplied, 0))
    const autoDiscoveredCount = accounts.filter((a) => a.isAutoDiscovered).length

    const splitRefillIds = new Set(invoices.filter((i) => i.refill_id && i.status !== "void").map((i) => i.refill_id))
    const unsplitRefillsCount = ledger.allBills.filter((b) => b.kind === "unsplit_refill" && b.remainingBalance > 0.01).length

    return {
      supplierCount: accounts.length,
      registeredCount: suppliers.filter((s) => s.is_active).length,
      autoDiscoveredCount,
      totalLiters,
      totalBilled,
      totalSettled,
      totalCashPaid,
      totalCleared,
      totalPendingCheques,
      pendingChequesCount,
      totalWhtWithheld,
      totalWhtPending,
      totalOutstanding,
      splitRefillIds,
      unsplitRefillsCount,
    }
  }, [ledger, suppliers, invoices])

  // Filtered Suppliers
  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return ledger.accounts.filter((acc) => {
      if (categoryFilter !== "all" && acc.supplier.category !== categoryFilter) return false
      if (balanceFilter === "with_balance" && acc.outstandingBalance <= 0.01) return false
      if (balanceFilter === "settled" && acc.outstandingBalance > 0.01) return false
      if (balanceFilter === "auto_discovered" && !acc.isAutoDiscovered) return false
      if (!q) return true
      return (
        acc.supplier.supplier_name.toLowerCase().includes(q) ||
        acc.supplier.supplier_code.toLowerCase().includes(q) ||
        (acc.supplier.kra_pin || "").toLowerCase().includes(q) ||
        (acc.supplier.phone || "").toLowerCase().includes(q) ||
        (acc.supplier.contact_person || "").toLowerCase().includes(q)
      )
    })
  }, [ledger.accounts, searchQuery, categoryFilter, balanceFilter])

  // Filtered Bills
  const filteredBills = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return ledger.allBills.filter((b) => {
      if (stationFilter !== "all" && b.stationId !== stationFilter) return false
      if (billStatusFilter !== "all" && b.status !== billStatusFilter) return false
      if (!q) return true
      return (
        b.supplierName.toLowerCase().includes(q) ||
        b.invoiceNo.toLowerCase().includes(q) ||
        (b.refillCode || "").toLowerCase().includes(q) ||
        (b.deliveryNoteNo || "").toLowerCase().includes(q) ||
        (b.stationName || "").toLowerCase().includes(q) ||
        (b.description || "").toLowerCase().includes(q)
      )
    })
  }, [ledger.allBills, stationFilter, billStatusFilter, searchQuery])

  // Filtered Payments
  const filteredPayments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return payments.filter((p) => {
      if (stationFilter !== "all" && p.station_id !== stationFilter) return false
      if (!q) return true
      return (
        p.supplier_name.toLowerCase().includes(q) ||
        p.payment_code.toLowerCase().includes(q) ||
        (p.cheque_number || "").toLowerCase().includes(q) ||
        (p.invoice_no || "").toLowerCase().includes(q) ||
        (p.refill_code || "").toLowerCase().includes(q) ||
        (p.reference_no || "").toLowerCase().includes(q)
      )
    })
  }, [payments, stationFilter, searchQuery])

  useEffect(() => {
    setCurrentPage(1)
  }, [activeTab, searchQuery, categoryFilter, balanceFilter, billStatusFilter, stationFilter, pageSize])

  const activeTotalCount =
    activeTab === "suppliers"
      ? filteredAccounts.length
      : activeTab === "bills"
      ? filteredBills.length
      : filteredPayments.length

  const pagedAccounts = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return filteredAccounts.slice(start, start + pageSize)
  }, [filteredAccounts, currentPage, pageSize])

  const pagedBills = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return filteredBills.slice(start, start + pageSize)
  }, [filteredBills, currentPage, pageSize])

  const pagedPayments = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return filteredPayments.slice(start, start + pageSize)
  }, [filteredPayments, currentPage, pageSize])

  // Chart data: Top 8 suppliers by total volume/billed
  const chartData = useMemo(() => {
    return ledger.accounts
      .slice()
      .sort((a, b) => b.totalBilledValue - a.totalBilledValue)
      .slice(0, 8)
      .map((a) => ({
        name: a.supplier.supplier_name.length > 16 ? `${a.supplier.supplier_name.slice(0, 14)}…` : a.supplier.supplier_name,
        Billed: roundMoney(a.totalBilledValue + a.openingBalance),
        Settled: roundMoney(a.totalSettledValue),
        Balance: Math.max(0, roundMoney(a.outstandingBalance)),
      }))
  }, [ledger.accounts])

  // Keep statement account fresh when ledger refreshes
  const activeStatementAccount = useMemo(() => {
    if (!statementAccount) return null
    return ledger.accounts.find((a) => a.key === statementAccount.key) || statementAccount
  }, [statementAccount, ledger.accounts])

  const handleCopySql = async () => {
    try {
      const sql = buildSuppliersAndPaymentsSql(getActiveDbSchema())
      await navigator.clipboard.writeText(sql)
      toast.success(
        "SQL Setup Script Copied!",
        "Run it in Supabase SQL Editor to create suppliers, supplier_invoices & supplier_payments tables."
      )
    } catch {
      toast.error("Clipboard blocked", "Open migrations/add_suppliers_and_payments.sql directly to copy the SQL.")
    }
  }

  const handleSaveSupplier = async (
    data: Omit<SupplierRecord, "supplier_id" | "created_at" | "supplier_code"> & {
      supplier_id?: number
      supplier_code?: string
    }
  ) => {
    await upsertSupplier(data)
    toast.success(data.supplier_id ? "Supplier Updated" : "Supplier Registered", `${data.supplier_name} saved cleanly.`)
    setSupplierModalOpen(false)
    setEditingSupplier(null)
    setSuggestedSupplierName("")
    await fetchAll()
  }

  const handleDeleteSupplier = async (acc: EnrichedSupplierAccount) => {
    if (acc.isAutoDiscovered || acc.supplier.supplier_id <= 0) {
      toast.info("Auto-discovered Refill Supplier", "This supplier exists only from fuel refills history and isn't a master profile yet.")
      return
    }
    if (!confirm(`Delete supplier profile "${acc.supplier.supplier_name}"? Past refills will remain intact.`)) return
    try {
      await deleteSupplier(acc.supplier.supplier_id)
      toast.success("Supplier Removed", acc.supplier.supplier_name)
      await fetchAll()
    } catch (err) {
      toast.error("Failed to remove supplier", getErrorMessage(err))
    }
  }

  const handleOpenPayModal = (supplierName?: string | null, bill?: PayableBillItem | null) => {
    setPaymentInitialSupplier(supplierName || null)
    setPaymentInitialBill(bill || null)
    setPaymentModalOpen(true)
  }

  const handleSaveSplitInvoices = async (params: {
    refill: RefillInputRow
    supplierId: number | null
    supplierName: string
    invoiceDate: string
    lines: Parameters<typeof splitRefillIntoInvoices>[0]["lines"]
    replaceExistingForRefill: boolean
  }) => {
    const res = await splitRefillIntoInvoices(params)
    toast.success(
      "Refill Broken Into Invoices",
      `${res.created.length} invoice tranche(s) saved for ${params.refill.refill_code}. Parent refill won't double-count.`
    )
    setSplitTargetRefill(null)
    await fetchAll()
  }

  const handleSavePayments = async (inputs: CreateSupplierPaymentInput[], printVoucher: boolean) => {
    const res = await recordSupplierPayments(inputs)
    toast.success(
      `${res.created.length} Payment Tranche(s) Recorded`,
      `Settled ${formatExactPrice(res.created.reduce((s, p) => s + p.gross_settled, 0))} for ${inputs[0]?.supplierName}.`
    )
    setPaymentModalOpen(false)
    setPaymentInitialBill(null)
    if (printVoucher && res.created[0]) {
      printSupplierPaymentVoucherA4(res.created[0])
    }
    await fetchAll()
    return res.created
  }

  const handleSaveDirectInvoice = async (params: Parameters<typeof upsertDirectSupplierInvoice>[0]) => {
    const inv = await upsertDirectSupplierInvoice(params)
    toast.success("Supplier Bill Recorded", `${inv.invoice_no} (${formatExactPrice(inv.gross_amount)}) added to payables.`)
    setDirectInvoiceOpen(false)
    setDirectInvoiceSupplier(null)
    await fetchAll()
  }

  const handleFindAndSplitRefill = (refillId: number | null) => {
    if (!refillId) return
    const rf = refills.find((r) => r.refill_id === refillId)
    if (!rf) {
      toast.info("Refill record not loaded in recent 1000 deliveries.")
      return
    }
    setSplitTargetRefill(rf)
  }

  return (
    <DashboardLayout>
      <div className="space-y-5 pb-10">
        {/* Executive Pearl Command Header */}
        <div className="rounded-[24px] border border-white bg-white/95 backdrop-blur-xl shadow-[0_6px_28px_rgba(15,40,90,0.07)] p-5 md:p-6 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#071b45] via-[#1d4ed8] to-[#059669] text-white flex items-center justify-center shadow-lg shrink-0">
              <Building2 className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[#0A224E] text-[10px] font-black uppercase tracking-wider">
                  <Sparkles className="w-3 h-3 text-blue-600" /> Accounts Payable &amp; OMC Supplier Ledger
                </span>
                {usingNativeTables ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                    <ShieldCheck className="w-3 h-3" /> Native SQL Tables Active
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={handleCopySql}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-[10px] font-bold transition"
                    title="Currently persisting cleanly via Supabase Cloud Settings + Local Cache. Click to copy SQL migration for dedicated PostgreSQL tables."
                  >
                    <Copy className="w-3 h-3" /> Cloud Synced · Copy SQL Setup
                  </button>
                )}
              </div>
              <h1 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight truncate">
                Suppliers, Deliveries &amp; Payable Balances
              </h1>
              <p className="text-xs md:text-sm text-slate-600 mt-0.5">
                Track OMC &amp; service suppliers, tanker liters supplied, split large refill invoices, KRA WHT/WH-VAT, cheques issued &amp; live balances.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              href="/dashboard/supplier-payments"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold transition"
            >
              <HandCoins className="w-4 h-4" /> Payments, Cheques &amp; WHT
            </Link>
            <Link
              href="/dashboard/refills"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-bold transition"
            >
              <Truck className="w-4 h-4" /> Refills
            </Link>
            <Button
              type="button"
              variant="outline"
              onClick={() => exportSuppliersPortfolioCsv(filteredAccounts)}
              className="rounded-xl text-xs font-bold"
            >
              <FileSpreadsheet className="w-4 h-4 mr-1.5 text-emerald-600" /> Export CSV
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={fetchAll}
              disabled={loading}
              className="rounded-xl text-xs font-bold"
            >
              <RefreshCw className={`w-4 h-4 mr-1.5 ${loading ? "animate-spin" : ""}`} /> Refresh
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setDirectInvoiceSupplier(null)
                setDirectInvoiceOpen(true)
              }}
              className="rounded-xl text-xs font-bold border-blue-200 text-blue-700 hover:bg-blue-50"
            >
              <FileText className="w-4 h-4 mr-1.5" /> + Direct Bill
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setEditingSupplier(null)
                setSuggestedSupplierName("")
                setSupplierModalOpen(true)
              }}
              className="rounded-xl text-xs font-bold border-slate-300 text-slate-800 hover:bg-slate-50"
            >
              <Plus className="w-4 h-4 mr-1.5" /> Register Supplier
            </Button>
            <Button
              type="button"
              onClick={() => handleOpenPayModal()}
              className="rounded-xl text-xs font-black bg-gradient-to-r from-[#071b45] via-[#1d4ed8] to-[#059669] hover:opacity-95 text-white shadow-md"
            >
              <CreditCard className="w-4 h-4 mr-1.5" /> Pay / Issue Cheque
            </Button>
          </div>
        </div>

        {/* 4 Executive UltraHero KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          <UltraHeroCard
            variant="blue"
            icon={<Truck className="w-4 h-4" />}
            label="Active Suppliers & Volume"
            value={`${summary.supplierCount} Suppliers`}
            badge={`${summary.registeredCount} Registered`}
            sublabel={`${summary.totalLiters.toLocaleString()} L fuel delivered${summary.autoDiscoveredCount > 0 ? ` · ${summary.autoDiscoveredCount} from refills` : ""}`}
            trendSeries={ledger.accounts.slice(0, 7).map((a) => a.totalLitersSupplied || 100)}
          />
          <UltraHeroCard
            variant="purple"
            icon={<Layers className="w-4 h-4" />}
            label="Total Refills & Direct Bills"
            value={formatExactPrice(summary.totalBilled)}
            badge={`${ledger.allBills.length} Bills`}
            sublabel={`${summary.unsplitRefillsCount} unsplit refill(s) ready to split`}
            trendSeries={ledger.accounts.slice(0, 7).map((a) => a.totalBilledValue)}
          />
          <UltraHeroCard
            variant="emerald"
            icon={<CheckCircle2 className="w-4 h-4" />}
            label="Settled (Paid + KRA WHT)"
            value={formatExactPrice(summary.totalSettled)}
            badge={`${summary.pendingChequesCount} PDC/Pending`}
            sublabel={`Cleared: ${formatExactPrice(summary.totalCleared)} · Cheques Out: ${formatExactPrice(summary.totalPendingCheques)}`}
            trendSeries={ledger.accounts.slice(0, 7).map((a) => a.totalSettledValue)}
          />
          <UltraHeroCard
            variant={summary.totalOutstanding > 0 ? "rose" : "emerald"}
            icon={<Wallet className="w-4 h-4" />}
            label="Net Payable Balance Due"
            value={formatExactPrice(summary.totalOutstanding)}
            badge={summary.totalWhtPending > 0 ? `WHT Pending` : "KRA Clean"}
            sublabel={`KRA WHT Pending: ${formatExactPrice(summary.totalWhtPending)}`}
            trendSeries={ledger.accounts.slice(0, 7).map((a) => Math.max(0, a.outstandingBalance))}
          />
        </div>

        {/* Analytics & Workflow Banner */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-7 rounded-[24px] border border-white bg-white/95 backdrop-blur-xl shadow-[0_6px_28px_rgba(15,40,90,0.06)] p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-sm font-black text-slate-900">Top Suppliers · Billed vs Settled vs Balance Due</h2>
                <p className="text-[11px] text-slate-500">Live KES exposure per fuel/service vendor (split invoices deduplicated cleanly)</p>
              </div>
              <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                Top {chartData.length} Vendors
              </span>
            </div>
            {chartData.length === 0 ? (
              <div className="h-[220px] flex items-center justify-center text-xs text-slate-400">
                No supplier deliveries or bills recorded yet.
              </div>
            ) : (
              <div className="h-[225px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#475569" }} />
                    <YAxis tick={{ fontSize: 10, fill: "#475569" }} tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`} />
                    <Tooltip
                      formatter={(val: number | string | Array<number | string> | undefined) =>
                        formatExactPrice(Number(val ?? 0))
                      }
                      contentStyle={{ borderRadius: 14, borderColor: "#cbd5e1", fontSize: 12 }}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="Billed" fill="#1d4ed8" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="Settled" fill="#10b981" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="Balance" fill="#f43f5e" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="xl:col-span-5 rounded-[24px] border border-white bg-white/95 backdrop-blur-xl shadow-[0_6px_28px_rgba(15,40,90,0.06)] p-5 flex flex-col justify-between gap-4">
            <div>
              <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-blue-600" /> Kenya Tax &amp; Split-Invoice Quick Actions
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Designed for high-value fuel loads (e.g. KES 5,269,933.30) paid across multiple invoices, PDC cheques &amp; staggered KRA WHT tranches.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="p-3 rounded-2xl bg-gradient-to-br from-blue-50 to-indigo-50/70 border border-blue-200/80">
                <div className="text-[10px] font-black uppercase text-blue-700">Unsplit Fuel Refills</div>
                <div className="text-lg font-black text-slate-900 mt-0.5 tabular-nums">{summary.unsplitRefillsCount} Load(s)</div>
                <p className="text-[10px] text-slate-600 mt-0.5">
                  Break a tanker load into Principal + VAT/WHT invoices without double counting.
                </p>
              </div>

              <div className="p-3 rounded-2xl bg-gradient-to-br from-amber-50 to-orange-50/70 border border-amber-200/80">
                <div className="text-[10px] font-black uppercase text-amber-800">Cheques Issued / PDC</div>
                <div className="text-lg font-black text-slate-900 mt-0.5 tabular-nums">
                  {formatExactPrice(summary.totalPendingCheques)}
                </div>
                <p className="text-[10px] text-slate-600 mt-0.5">
                  {summary.pendingChequesCount} uncleared cheque(s) awaiting bank clearing.
                </p>
              </div>

              <div className="p-3 rounded-2xl bg-gradient-to-br from-purple-50 to-fuchsia-50/70 border border-purple-200/80">
                <div className="text-[10px] font-black uppercase text-purple-800">KRA WHT Held</div>
                <div className="text-lg font-black text-slate-900 mt-0.5 tabular-nums">
                  {formatExactPrice(summary.totalWhtPending)}
                </div>
                <p className="text-[10px] text-slate-600 mt-0.5">
                  Total withheld: {formatExactPrice(summary.totalWhtWithheld)} across all bills.
                </p>
              </div>

              <div className="p-3 rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50/70 border border-emerald-200/80">
                <div className="text-[10px] font-black uppercase text-emerald-800">Refills Dropdown Sync</div>
                <div className="text-lg font-black text-slate-900 mt-0.5 tabular-nums">{ledger.dropdownSupplierNames.length} Active</div>
                <p className="text-[10px] text-slate-600 mt-0.5">
                  Available immediately inside Add Tanker Delivery dropdown.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setActiveTab("bills")}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition"
              >
                <Scissors className="w-3.5 h-3.5" /> Split a Refill into Invoices
              </button>
              <Link
                href="/dashboard/supplier-payments"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition"
              >
                <CreditCard className="w-3.5 h-3.5" /> Open Cheque &amp; WHT Center
              </Link>
            </div>
          </div>
        </div>

        {/* Navigation Tabs + Search / Filter Strip */}
        <div className="rounded-[24px] border border-white bg-white/95 backdrop-blur-xl shadow-[0_6px_28px_rgba(15,40,90,0.06)] p-4 space-y-3.5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab("suppliers")}
                className={`px-4 py-2 rounded-xl text-xs font-black transition flex items-center gap-1.5 ${
                  activeTab === "suppliers"
                    ? "bg-gradient-to-r from-[#071b45] to-[#1d4ed8] text-white shadow-sm"
                    : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                }`}
              >
                <Building2 className="w-3.5 h-3.5" /> Suppliers Directory ({filteredAccounts.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("bills")}
                className={`px-4 py-2 rounded-xl text-xs font-black transition flex items-center gap-1.5 ${
                  activeTab === "bills"
                    ? "bg-gradient-to-r from-[#071b45] to-[#1d4ed8] text-white shadow-sm"
                    : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                }`}
              >
                <FileText className="w-3.5 h-3.5" /> Refills &amp; Split Invoices ({filteredBills.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("payments")}
                className={`px-4 py-2 rounded-xl text-xs font-black transition flex items-center gap-1.5 ${
                  activeTab === "payments"
                    ? "bg-gradient-to-r from-[#071b45] to-[#1d4ed8] text-white shadow-sm"
                    : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                }`}
              >
                <HandCoins className="w-3.5 h-3.5" /> Recent Payments &amp; Cheques ({filteredPayments.length})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search supplier, KRA PIN, cheque #, invoice..."
                  className="pl-8 pr-3 py-2 w-64 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium focus:bg-white focus:border-blue-500 outline-none"
                />
              </div>

              {activeTab === "suppliers" && (
                <>
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value as "all" | SupplierCategory)}
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
                  >
                    <option value="all">All Categories</option>
                    {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <select
                    value={balanceFilter}
                    onChange={(e) => setBalanceFilter(e.target.value as typeof balanceFilter)}
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
                  >
                    <option value="all">All Balances</option>
                    <option value="with_balance">Balance Due (&gt; 0)</option>
                    <option value="settled">Fully Settled</option>
                    <option value="auto_discovered">Needs Registration</option>
                  </select>
                  <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5">
                    <button
                      type="button"
                      onClick={() => setViewMode("cards")}
                      className={`p-1.5 rounded-lg ${viewMode === "cards" ? "bg-white shadow text-blue-700" : "text-slate-500"}`}
                      title="Cards View"
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode("table")}
                      className={`p-1.5 rounded-lg ${viewMode === "table" ? "bg-white shadow text-blue-700" : "text-slate-500"}`}
                      title="Table View"
                    >
                      <ListFilter className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </>
              )}

              {activeTab === "bills" && (
                <>
                  <select
                    value={stationFilter}
                    onChange={(e) => setStationFilter(e.target.value === "all" ? "all" : Number(e.target.value))}
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
                  >
                    <option value="all">All Stations</option>
                    {stations.map((st) => (
                      <option key={st.station_id} value={st.station_id}>
                        {st.station_name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={billStatusFilter}
                    onChange={(e) => setBillStatusFilter(e.target.value as typeof billStatusFilter)}
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
                  >
                    <option value="all">All Bill Statuses</option>
                    <option value="unpaid">Unpaid</option>
                    <option value="part_paid">Part Paid</option>
                    <option value="wht_only_left">WHT Only Left</option>
                    <option value="paid">Paid</option>
                  </select>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => exportPayableBillsCsv(filteredBills)}
                    className="rounded-xl text-xs font-bold"
                  >
                    <Download className="w-3.5 h-3.5 mr-1" /> Bills CSV
                  </Button>
                </>
              )}
            </div>
          </div>

          {/* TAB 1: SUPPLIERS DIRECTORY */}
          {activeTab === "suppliers" && (
            <>
              {pagedAccounts.length === 0 ? (
                <div className="py-14 text-center space-y-3">
                  <Building2 className="w-10 h-10 text-slate-300 mx-auto" />
                  <p className="text-sm font-bold text-slate-700">No suppliers match the current filter.</p>
                  <Button
                    type="button"
                    onClick={() => {
                      setEditingSupplier(null)
                      setSuggestedSupplierName("")
                      setSupplierModalOpen(true)
                    }}
                    className="rounded-xl text-xs font-bold bg-blue-600 text-white"
                  >
                    <Plus className="w-4 h-4 mr-1.5" /> Register First Fuel / Gas Supplier
                  </Button>
                </div>
              ) : viewMode === "cards" ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {pagedAccounts.map((acc) => {
                    const s = acc.supplier
                    const pctSettled =
                      acc.totalBilledValue + acc.openingBalance > 0
                        ? Math.min(100, Math.round((acc.totalSettledValue / (acc.totalBilledValue + acc.openingBalance)) * 100))
                        : 100
                    return (
                      <div
                        key={acc.key}
                        className="rounded-[22px] border border-slate-200/90 bg-gradient-to-b from-white to-slate-50/70 p-4 shadow-sm hover:shadow-md transition flex flex-col justify-between gap-3.5"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5 mb-1">
                                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-black">
                                  {s.supplier_code}
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold">
                                  {CATEGORY_LABELS[s.category]}
                                </span>
                                {acc.isAutoDiscovered && (
                                  <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                                    From Refills · Register Profile
                                  </span>
                                )}
                              </div>
                              <h3 className="text-base font-black text-slate-900 truncate">{s.supplier_name}</h3>
                              <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                                {s.kra_pin ? `KRA: ${s.kra_pin}` : "No KRA PIN yet"}
                                {s.bank_name ? ` · ${s.bank_name}` : ""}
                                {s.phone ? ` · ${s.phone}` : ""}
                              </p>
                            </div>
                            <span
                              className={`shrink-0 px-2.5 py-1 rounded-full text-[10px] font-black border ${
                                acc.outstandingBalance > 0.01
                                  ? "bg-rose-50 text-rose-700 border-rose-200"
                                  : "bg-emerald-50 text-emerald-700 border-emerald-200"
                              }`}
                            >
                              {acc.outstandingBalance > 0.01 ? "Balance Due" : "Settled"}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2 mt-3 text-xs">
                            <div className="p-2.5 rounded-xl bg-white border border-slate-200/70">
                              <div className="text-[10px] font-bold text-slate-500">Refills &amp; Liters</div>
                              <div className="font-black text-slate-900 tabular-nums mt-0.5">
                                {acc.refillCount} ({acc.totalLitersSupplied.toLocaleString()} L)
                              </div>
                            </div>
                            <div className="p-2.5 rounded-xl bg-white border border-slate-200/70">
                              <div className="text-[10px] font-bold text-slate-500">Total Billed</div>
                              <div className="font-black text-slate-900 tabular-nums mt-0.5">
                                {formatExactPrice(acc.totalBilledValue + acc.openingBalance)}
                              </div>
                            </div>
                            <div className="p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-200/70">
                              <div className="text-[10px] font-bold text-emerald-700">Paid + WHT Settled</div>
                              <div className="font-black text-emerald-800 tabular-nums mt-0.5">
                                {formatExactPrice(acc.totalSettledValue)}
                              </div>
                              {acc.totalWhtWithheld > 0 && (
                                <div className="text-[10px] text-purple-700 font-semibold">
                                  WHT: {formatExactPrice(acc.totalWhtWithheld)}
                                </div>
                              )}
                            </div>
                            <div
                              className={`p-2.5 rounded-xl border ${
                                acc.outstandingBalance > 0.01
                                  ? "bg-rose-50/70 border-rose-200"
                                  : "bg-slate-50 border-slate-200"
                              }`}
                            >
                              <div className="text-[10px] font-bold text-rose-700">Payable Balance</div>
                              <div className="font-black text-rose-800 tabular-nums mt-0.5">
                                {formatExactPrice(acc.outstandingBalance)}
                              </div>
                              {acc.totalPendingCheques > 0 && (
                                <div className="text-[10px] text-amber-700 font-semibold">
                                  {acc.pendingChequesCount} PDC/Chq: {formatExactPrice(acc.totalPendingCheques)}
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Settlement progress bar */}
                          <div className="mt-3">
                            <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 mb-1">
                              <span>Settlement Progress</span>
                              <span>{pctSettled}% Settled</span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-blue-600 to-emerald-500 transition-all"
                                style={{ width: `${pctSettled}%` }}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-slate-200/80">
                          <button
                            type="button"
                            onClick={() => handleOpenPayModal(s.supplier_name)}
                            className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl bg-gradient-to-r from-[#071b45] to-[#1d4ed8] text-white text-[11px] font-black hover:opacity-95 transition"
                          >
                            <CreditCard className="w-3.5 h-3.5" /> Pay / Cheque
                          </button>
                          <button
                            type="button"
                            onClick={() => setStatementAccount(acc)}
                            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-bold transition"
                          >
                            <FileText className="w-3.5 h-3.5" /> Statement
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (acc.isAutoDiscovered) {
                                setEditingSupplier(null)
                                setSuggestedSupplierName(s.supplier_name)
                              } else {
                                setEditingSupplier(s)
                                setSuggestedSupplierName("")
                              }
                              setSupplierModalOpen(true)
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-white hover:bg-blue-50 border border-slate-200 text-blue-700 text-[11px] font-bold transition"
                            title={acc.isAutoDiscovered ? "Register Full Supplier Profile" : "Edit Supplier"}
                          >
                            <Edit3 className="w-3.5 h-3.5" /> {acc.isAutoDiscovered ? "Register" : ""}
                          </button>
                          {!acc.isAutoDiscovered && s.supplier_id > 0 && (
                            <button
                              type="button"
                              onClick={() => handleDeleteSupplier(acc)}
                              className="inline-flex items-center justify-center p-2 rounded-xl bg-white hover:bg-rose-50 border border-slate-200 text-rose-600 transition"
                              title="Delete Supplier"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-slate-200">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-slate-500">
                      <tr>
                        <th className="px-3.5 py-3">Supplier</th>
                        <th className="px-3.5 py-3">KRA PIN &amp; Bank</th>
                        <th className="px-3.5 py-3 text-right">Refills / Liters</th>
                        <th className="px-3.5 py-3 text-right">Total Billed</th>
                        <th className="px-3.5 py-3 text-right">Paid + WHT</th>
                        <th className="px-3.5 py-3 text-right">Pending Chq</th>
                        <th className="px-3.5 py-3 text-right">Balance Due</th>
                        <th className="px-3.5 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {pagedAccounts.map((acc) => {
                        const s = acc.supplier
                        return (
                          <tr key={acc.key} className="hover:bg-blue-50/30 transition">
                            <td className="px-3.5 py-3">
                              <div className="font-black text-slate-900">{s.supplier_name}</div>
                              <div className="text-[10px] text-slate-500">
                                {s.supplier_code} · {CATEGORY_LABELS[s.category]}
                                {acc.isAutoDiscovered && (
                                  <span className="ml-1.5 text-amber-700 font-bold">(Unregistered)</span>
                                )}
                              </div>
                            </td>
                            <td className="px-3.5 py-3 text-slate-600">
                              <div>{s.kra_pin || "—"}</div>
                              <div className="text-[10px] text-slate-400">{s.bank_name || s.phone || "—"}</div>
                            </td>
                            <td className="px-3.5 py-3 text-right font-bold tabular-nums">
                              {acc.refillCount} · {acc.totalLitersSupplied.toLocaleString()} L
                            </td>
                            <td className="px-3.5 py-3 text-right font-bold tabular-nums">
                              {formatExactPrice(acc.totalBilledValue + acc.openingBalance)}
                            </td>
                            <td className="px-3.5 py-3 text-right font-bold text-emerald-700 tabular-nums">
                              {formatExactPrice(acc.totalSettledValue)}
                            </td>
                            <td className="px-3.5 py-3 text-right font-bold text-amber-700 tabular-nums">
                              {acc.totalPendingCheques > 0 ? formatExactPrice(acc.totalPendingCheques) : "—"}
                            </td>
                            <td className="px-3.5 py-3 text-right font-black text-rose-700 tabular-nums">
                              {formatExactPrice(acc.outstandingBalance)}
                            </td>
                            <td className="px-3.5 py-3 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleOpenPayModal(s.supplier_name)}
                                  className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold"
                                >
                                  Pay
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setStatementAccount(acc)}
                                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 text-[11px] font-bold"
                                >
                                  Statement
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (acc.isAutoDiscovered) {
                                      setEditingSupplier(null)
                                      setSuggestedSupplierName(s.supplier_name)
                                    } else {
                                      setEditingSupplier(s)
                                    }
                                    setSupplierModalOpen(true)
                                  }}
                                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-blue-50 text-blue-700"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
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
            </>
          )}

          {/* TAB 2: REFILLS & SPLIT INVOICES DUE */}
          {activeTab === "bills" && (
            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-slate-500">
                  <tr>
                    <th className="px-3.5 py-3">Date / Station</th>
                    <th className="px-3.5 py-3">Supplier &amp; Invoice #</th>
                    <th className="px-3.5 py-3">Product / Refill</th>
                    <th className="px-3.5 py-3 text-right">Gross Bill</th>
                    <th className="px-3.5 py-3 text-right">Cash / Chq Paid</th>
                    <th className="px-3.5 py-3 text-right">WHT Held</th>
                    <th className="px-3.5 py-3 text-right">Remaining Bal</th>
                    <th className="px-3.5 py-3 text-center">Status</th>
                    <th className="px-3.5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {pagedBills.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-12 text-center text-slate-400">
                        No refills or split invoices found for the active filter.
                      </td>
                    </tr>
                  ) : (
                    pagedBills.map((b) => {
                      const stBadge = BILL_STATUS_STYLE[b.status]
                      return (
                        <tr key={b.billKey} className="hover:bg-blue-50/30 transition">
                          <td className="px-3.5 py-3">
                            <div className="font-bold text-slate-900">{formatDate(b.billDate)}</div>
                            <div className="text-[10px] text-slate-500">{b.stationName}</div>
                          </td>
                          <td className="px-3.5 py-3">
                            <div className="font-black text-slate-900">{b.supplierName}</div>
                            <div className="text-[10px] text-blue-700 font-bold">
                              {b.invoiceNo}
                              {b.kind === "invoice" && b.refillCode ? ` (Split from ${b.refillCode})` : ""}
                            </div>
                          </td>
                          <td className="px-3.5 py-3 text-slate-600">
                            <div className="font-semibold text-slate-800">{b.fuelName || b.description || b.invoiceType}</div>
                            <div className="text-[10px] text-slate-400">
                              {b.liters ? `${b.liters.toLocaleString()} L` : ""}
                              {b.deliveryNoteNo ? ` · D/N: ${b.deliveryNoteNo}` : ""}
                            </div>
                          </td>
                          <td className="px-3.5 py-3 text-right font-black text-slate-900 tabular-nums">
                            {formatExactPrice(b.grossAmount)}
                          </td>
                          <td className="px-3.5 py-3 text-right font-bold text-emerald-700 tabular-nums">
                            {formatExactPrice(b.netCashPaid)}
                          </td>
                          <td className="px-3.5 py-3 text-right font-bold text-purple-700 tabular-nums">
                            {b.whtWithheld > 0 ? formatExactPrice(b.whtWithheld) : "—"}
                          </td>
                          <td className="px-3.5 py-3 text-right font-black text-rose-700 tabular-nums">
                            {formatExactPrice(b.remainingBalance)}
                          </td>
                          <td className="px-3.5 py-3 text-center">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${stBadge.cls}`}>
                              {stBadge.label}
                            </span>
                          </td>
                          <td className="px-3.5 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {b.refillId && (
                                <button
                                  type="button"
                                  onClick={() => handleFindAndSplitRefill(b.refillId)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-bold"
                                  title="Break into multiple invoices (e.g. Principal + VAT/WHT tranches)"
                                >
                                  <Scissors className="w-3 h-3" /> Split Invoices
                                </button>
                              )}
                              {b.remainingBalance > 0.01 && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenPayModal(b.supplierName, b)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold"
                                >
                                  <CreditCard className="w-3 h-3" /> Pay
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

          {/* TAB 3: RECENT CHEQUES & PAYMENTS */}
          {activeTab === "payments" && (
            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-slate-500">
                  <tr>
                    <th className="px-3.5 py-3">Date &amp; Voucher</th>
                    <th className="px-3.5 py-3">Supplier</th>
                    <th className="px-3.5 py-3">Method / Cheque # / Bank</th>
                    <th className="px-3.5 py-3">Invoice / Refill</th>
                    <th className="px-3.5 py-3 text-right">Net Paid</th>
                    <th className="px-3.5 py-3 text-right">WHT</th>
                    <th className="px-3.5 py-3 text-right">Gross Settled</th>
                    <th className="px-3.5 py-3 text-center">Cheque Status</th>
                    <th className="px-3.5 py-3 text-right">Voucher</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {pagedPayments.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-12 text-center text-slate-400">
                        No supplier payments or cheques recorded yet.
                      </td>
                    </tr>
                  ) : (
                    pagedPayments.map((p) => (
                      <tr key={p.payment_id} className="hover:bg-blue-50/30 transition">
                        <td className="px-3.5 py-3">
                          <div className="font-bold text-slate-900">{formatDate(p.payment_date)}</div>
                          <div className="text-[10px] text-slate-500">{p.payment_code}</div>
                        </td>
                        <td className="px-3.5 py-3 font-black text-slate-900">{p.supplier_name}</td>
                        <td className="px-3.5 py-3">
                          <div className="font-bold uppercase text-slate-800">{p.payment_method.replace("_", " ")}</div>
                          <div className="text-[10px] text-slate-500">
                            {p.cheque_number ? `Chq #${p.cheque_number}` : p.reference_no || "—"}
                            {p.cheque_bank ? ` · ${p.cheque_bank}` : ""}
                          </div>
                        </td>
                        <td className="px-3.5 py-3 text-slate-600">
                          {p.invoice_no || p.refill_code || "On Account"}
                        </td>
                        <td className="px-3.5 py-3 text-right font-bold text-emerald-700 tabular-nums">
                          {formatExactPrice(p.net_paid)}
                        </td>
                        <td className="px-3.5 py-3 text-right font-bold text-purple-700 tabular-nums">
                          {p.wht_amount > 0 ? formatExactPrice(p.wht_amount) : "—"}
                        </td>
                        <td className="px-3.5 py-3 text-right font-black text-slate-900 tabular-nums">
                          {formatExactPrice(p.gross_settled)}
                        </td>
                        <td className="px-3.5 py-3 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                              p.cheque_status === "cleared" || p.cheque_status === "na"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : p.cheque_status === "bounced"
                                ? "bg-rose-50 text-rose-700 border-rose-200"
                                : "bg-amber-50 text-amber-800 border-amber-200"
                            }`}
                          >
                            {p.cheque_status === "na" ? "Settled" : p.cheque_status}
                          </span>
                        </td>
                        <td className="px-3.5 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => printSupplierPaymentVoucherA4(p)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 text-[11px] font-bold"
                          >
                            <Printer className="w-3 h-3" /> Print
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          <UltraPagination
            totalItems={activeTotalCount}
            currentPage={currentPage}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
            pageSizeOptions={[12, 24, 50, 100]}
            itemLabel={activeTab === "suppliers" ? "suppliers" : activeTab === "bills" ? "payable bills" : "payments"}
          />
        </div>
      </div>

      {/* Modals */}
      <SupplierFormModal
        open={supplierModalOpen}
        supplier={editingSupplier}
        suggestedName={suggestedSupplierName}
        onSave={handleSaveSupplier}
        onClose={() => {
          setSupplierModalOpen(false)
          setEditingSupplier(null)
          setSuggestedSupplierName("")
        }}
      />

      <SupplierStatementModal
        open={Boolean(activeStatementAccount)}
        account={activeStatementAccount}
        onPaySupplier={(acc, bill) => {
          setStatementAccount(null)
          handleOpenPayModal(acc.supplier.supplier_name, bill || null)
        }}
        onSplitRefill={(rf) => {
          setStatementAccount(null)
          setSplitTargetRefill(rf)
        }}
        onClose={() => setStatementAccount(null)}
      />

      <SplitRefillInvoicesModal
        open={Boolean(splitTargetRefill)}
        refill={splitTargetRefill}
        existingSplitCount={
          splitTargetRefill
            ? invoices.filter((i) => i.refill_id === splitTargetRefill.refill_id && i.status !== "void").length
            : 0
        }
        onSave={handleSaveSplitInvoices}
        onClose={() => setSplitTargetRefill(null)}
      />

      <MakeSupplierPaymentModal
        open={paymentModalOpen}
        accounts={ledger.accounts}
        allBills={ledger.allBills}
        initialSupplierName={paymentInitialSupplier}
        initialBill={paymentInitialBill}
        paidByName={currentUserName}
        onSavePayments={handleSavePayments}
        onClose={() => {
          setPaymentModalOpen(false)
          setPaymentInitialBill(null)
        }}
      />

      <DirectSupplierInvoiceModal
        open={directInvoiceOpen}
        accounts={ledger.accounts}
        stations={stations}
        initialSupplierName={directInvoiceSupplier}
        onSave={handleSaveDirectInvoice}
        onClose={() => setDirectInvoiceOpen(false)}
      />
    </DashboardLayout>
  )
}
