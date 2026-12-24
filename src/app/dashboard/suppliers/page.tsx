"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  Building2,
  CheckCircle2,
  Copy,
  CreditCard,
  Edit3,
  FileSpreadsheet,
  FileText,
  HandCoins,
  Layers,
  LayoutGrid,
  List,
  Plus,
  Printer,
  RefreshCw,
  Scissors,
  Search,
  ShieldCheck,
  Trash2,
  Truck,
  Wallet,
  X,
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
import { formatCurrency, formatExactPrice, formatDate, getErrorMessage } from "@/lib/utils"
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
  printSupplierPaymentVoucherA4,
} from "@/lib/suppliers-ap-export"
import {
  SupplierFormModal,
  SplitRefillInvoicesModal,
  MakeSupplierPaymentModal,
  DirectSupplierInvoiceModal,
  SupplierStatementModal,
} from "@/components/suppliers/supplier-modals"
import {
  SupplierTower3DIcon,
  ChequeVault3DIcon,
  KraTaxShield3DIcon,
  SplitInvoice3DIcon,
  TankerFuel3DIcon,
  AlphaPlusWaveSvg,
} from "@/components/suppliers/supplier-icons"

const CATEGORY_THEME: Record<
  SupplierCategory,
  { label: string; bar: string; orb: string; chip: string }
> = {
  fuel_omc: {
    label: "Fuel OMC",
    bar: "linear-gradient(90deg, #0ea5e9 0%, #2563eb 55%, #10b981 100%)",
    orb: "radial-gradient(circle at 30% 25%, #67e8f9 0%, #2563eb 55%, #071b45 100%)",
    chip: "bg-blue-50 text-blue-700 border-blue-200",
  },
  lubes: {
    label: "Lubricants",
    bar: "linear-gradient(90deg, #8b5cf6 0%, #6366f1 100%)",
    orb: "radial-gradient(circle at 30% 25%, #ddd6fe 0%, #7c3aed 55%, #3b0764 100%)",
    chip: "bg-purple-50 text-purple-700 border-purple-200",
  },
  lpg_gas: {
    label: "LPG / Gas",
    bar: "linear-gradient(90deg, #f97316 0%, #ef4444 100%)",
    orb: "radial-gradient(circle at 30% 25%, #fed7aa 0%, #ea580c 55%, #7c2d12 100%)",
    chip: "bg-orange-50 text-orange-700 border-orange-200",
  },
  transport: {
    label: "Transport",
    bar: "linear-gradient(90deg, #06b6d4 0%, #0d9488 100%)",
    orb: "radial-gradient(circle at 30% 25%, #a5f3fc 0%, #0d9488 55%, #134e4a 100%)",
    chip: "bg-teal-50 text-teal-700 border-teal-200",
  },
  services: {
    label: "Services",
    bar: "linear-gradient(90deg, #ec4899 0%, #be185d 100%)",
    orb: "radial-gradient(circle at 30% 25%, #fbcfe8 0%, #db2777 55%, #831843 100%)",
    chip: "bg-pink-50 text-pink-700 border-pink-200",
  },
  other: {
    label: "Other",
    bar: "linear-gradient(90deg, #64748b 0%, #334155 100%)",
    orb: "radial-gradient(circle at 30% 25%, #cbd5e1 0%, #475569 55%, #0f172a 100%)",
    chip: "bg-slate-100 text-slate-700 border-slate-200",
  },
}

const BILL_STATUS_STYLE: Record<PayableBillItem["status"], { label: string; dot: string; cls: string }> = {
  paid: { label: "Paid", dot: "bg-emerald-500", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  part_paid: { label: "Part Paid", dot: "bg-amber-500", cls: "bg-amber-50 text-amber-800 border-amber-200" },
  wht_only_left: { label: "WHT Sliver", dot: "bg-purple-500", cls: "bg-purple-50 text-purple-800 border-purple-200" },
  unpaid: { label: "Unpaid", dot: "bg-rose-500", cls: "bg-rose-50 text-rose-700 border-rose-200" },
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
  const [activeSchema, setActiveSchema] = useState("public")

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
    setActiveSchema(getActiveDbSchema() || "public")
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

  const summary = useMemo(() => {
    const accounts = ledger.accounts
    const totalBilled = roundMoney(accounts.reduce((s, a) => s + a.totalBilledValue + a.openingBalance, 0))
    const totalSettled = roundMoney(accounts.reduce((s, a) => s + a.totalSettledValue, 0))
    const totalCleared = roundMoney(accounts.reduce((s, a) => s + a.totalClearedPaid, 0))
    const totalPendingCheques = roundMoney(accounts.reduce((s, a) => s + a.totalPendingCheques, 0))
    const pendingChequesCount = accounts.reduce((s, a) => s + a.pendingChequesCount, 0)
    const totalWhtWithheld = roundMoney(accounts.reduce((s, a) => s + a.totalWhtWithheld, 0))
    const totalWhtPending = roundMoney(accounts.reduce((s, a) => s + a.totalWhtPendingKra, 0))
    const totalOutstanding = roundMoney(accounts.reduce((s, a) => s + Math.max(0, a.outstandingBalance), 0))
    const totalLiters = roundMoney(accounts.reduce((s, a) => s + a.totalLitersSupplied, 0))
    const autoDiscoveredCount = accounts.filter((a) => a.isAutoDiscovered).length
    const unsplitRefillsCount = ledger.allBills.filter((b) => b.kind === "unsplit_refill" && b.remainingBalance > 0.01).length

    return {
      supplierCount: accounts.length,
      registeredCount: suppliers.filter((s) => s.is_active).length,
      autoDiscoveredCount,
      totalLiters,
      totalBilled,
      totalSettled,
      totalCleared,
      totalPendingCheques,
      pendingChequesCount,
      totalWhtWithheld,
      totalWhtPending,
      totalOutstanding,
      unsplitRefillsCount,
    }
  }, [ledger, suppliers])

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

  const pagedAccounts = useMemo(
    () => filteredAccounts.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [filteredAccounts, currentPage, pageSize]
  )
  const pagedBills = useMemo(
    () => filteredBills.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [filteredBills, currentPage, pageSize]
  )
  const pagedPayments = useMemo(
    () => filteredPayments.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [filteredPayments, currentPage, pageSize]
  )

  const chartData = useMemo(() => {
    return ledger.accounts
      .slice()
      .sort((a, b) => b.totalBilledValue - a.totalBilledValue)
      .slice(0, 8)
      .map((a) => ({
        name: a.supplier.supplier_name.length > 14 ? `${a.supplier.supplier_name.slice(0, 12)}…` : a.supplier.supplier_name,
        Billed: roundMoney(a.totalBilledValue + a.openingBalance),
        Settled: roundMoney(a.totalSettledValue),
        Balance: Math.max(0, roundMoney(a.outstandingBalance)),
      }))
  }, [ledger.accounts])

  const activeStatementAccount = useMemo(() => {
    if (!statementAccount) return null
    return ledger.accounts.find((a) => a.key === statementAccount.key) || statementAccount
  }, [statementAccount, ledger.accounts])

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(buildSuppliersAndPaymentsSql(getActiveDbSchema()))
      toast.success(
        "SQL Setup Script Copied!",
        "Run in Supabase SQL Editor for native suppliers, supplier_invoices & supplier_payments tables."
      )
    } catch {
      toast.error("Clipboard blocked", "Open migrations/add_suppliers_and_payments.sql directly.")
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
      toast.info("Auto-discovered Supplier", "Exists from past refill records and is not a saved master profile yet.")
      return
    }
    if (!confirm(`Delete supplier profile "${acc.supplier.supplier_name}"? Past refills remain intact.`)) return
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
      `${res.created.length} invoice tranche(s) saved for ${params.refill.refill_code}.`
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
    toast.success("Supplier Bill Recorded", `${inv.invoice_no} (${formatExactPrice(inv.gross_amount)}) added.`)
    setDirectInvoiceOpen(false)
    setDirectInvoiceSupplier(null)
    await fetchAll()
  }

  const handleFindAndSplitRefill = (refillId: number | null) => {
    if (!refillId) return
    const rf = refills.find((r) => r.refill_id === refillId)
    if (!rf) {
      toast.info("Refill record not in recent 1000 deliveries.")
      return
    }
    setSplitTargetRefill(rf)
  }

  return (
    <DashboardLayout>
      <div
        className="min-h-screen -m-4 sm:-m-6 p-4 sm:p-6 pb-12"
        style={{
          background: "linear-gradient(180deg, #FFFFFF 0%, #F3F8FF 52%, #EAF3FE 100%)",
        }}
      >
      <div className="space-y-4 sm:space-y-5">
        {/* 1. EXACT ALPHAPLUS CANOPY HERO CARD MATCHING SETTINGS PAGE */}
        <div className="relative rounded-[24px] bg-white border-[1.5px] border-[#93C5FD] shadow-[0_14px_36px_rgba(10,61,145,0.10)] overflow-hidden no-print">
          <div className="relative z-10 px-4 sm:px-6 pt-4 pb-3 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="relative w-14 h-14 shrink-0 rounded-full border-[3px] border-[#2563EB] bg-white shadow-md flex items-center justify-center p-1.5">
                <img
                  src="/images/ic-nozzle-gold.png"
                  alt="AlphaPlus Fuel Nozzle"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-lg sm:text-xl font-black italic tracking-tight text-[#0A224E]">
                    Alpha<span className="text-[#2563EB]">Plus</span> Suppliers
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[#86EFAC] bg-[#ECFDF5] text-[10.5px] font-extrabold text-[#15803D]">
                    <span className="w-2 h-2 rounded-full bg-[#22C55E] animate-pulse" />
                    ONLINE • SCHEMA: {activeSchema.toUpperCase()}
                  </span>
                  {usingNativeTables ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#93C5FD] bg-[#EFF6FF] text-[10.5px] font-extrabold text-[#1D4ED8]">
                      <ShieldCheck className="w-3 h-3" /> NATIVE SQL
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleCopySql}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[10.5px] font-extrabold transition"
                      title="Currently synced via Supabase Cloud Settings. Click to copy PostgreSQL table migration."
                    >
                      <Copy className="w-3 h-3" /> Copy SQL
                    </button>
                  )}
                </div>
                <p className="text-xs text-slate-600 font-medium">
                  OMC tanker suppliers, live payable balances, split refill invoices, PDC cheques &amp; KRA WHT/WH-VAT ledger.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setEditingSupplier(null)
                  setSuggestedSupplierName("")
                  setSupplierModalOpen(true)
                }}
                className="px-3.5 py-2 rounded-full bg-[#F8FBFF] hover:bg-[#EFF6FF] text-[#0A224E] border border-[#BFDBFE] text-xs font-extrabold inline-flex items-center gap-1.5 transition"
              >
                <Plus className="w-3.5 h-3.5 text-[#1D4ED8]" /> Register Supplier
              </button>
              <button
                type="button"
                onClick={() => handleOpenPayModal()}
                className="px-4 py-2 rounded-full bg-gradient-to-r from-[#042254] via-[#0B46A2] to-[#042254] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-md hover:opacity-95"
              >
                <CreditCard className="w-3.5 h-3.5 text-emerald-300" /> Pay / Issue Cheque
              </button>
              <img
                src="/images/alphaplus-canopy.png"
                alt="AlphaPlus Station Canopy"
                className="hidden sm:block h-20 w-auto object-contain rounded-xl drop-shadow-sm"
              />
            </div>
          </div>

          {/* AlphaPlus Executive Tab Deck inside Hero */}
          <div className="relative z-10 px-4 sm:px-6 pb-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {[
                {
                  id: "suppliers" as const,
                  label: `Suppliers Directory (${filteredAccounts.length})`,
                  sub: `${summary.registeredCount} Registered · ${summary.totalLiters.toLocaleString()} L`,
                  icon: <Building2 className="w-4 h-4" />,
                },
                {
                  id: "bills" as const,
                  label: `Refills & Split Invoices (${filteredBills.length})`,
                  sub: `${summary.unsplitRefillsCount} unsplit loads ready to split`,
                  icon: <Scissors className="w-4 h-4" />,
                },
                {
                  id: "payments" as const,
                  label: `Payments & Cheques (${filteredPayments.length})`,
                  sub: `${summary.pendingChequesCount} PDC/pending cheques out`,
                  icon: <HandCoins className="w-4 h-4" />,
                },
              ].map((t) => {
                const active = activeTab === t.id
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`relative px-3 py-2.5 rounded-2xl border text-left transition flex items-center gap-2.5 overflow-hidden ${
                      active
                        ? "bg-gradient-to-r from-[#042254] via-[#0B46A2] to-[#1D4ED8] text-white border-[#1D4ED8] shadow-md"
                        : "bg-[#F8FBFF] text-[#0A224E] border-[#BFDBFE] hover:border-[#2563EB]"
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                        active ? "bg-white/15 text-emerald-300" : "bg-[#DBEAFE] text-[#1D4ED8]"
                      }`}
                    >
                      {t.icon}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-black truncate">{t.label}</p>
                      <p className={`text-[10px] truncate ${active ? "text-sky-200" : "text-slate-500"}`}>{t.sub}</p>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Quick Navigation, Actions & Filters Strip */}
          <div className="relative z-10 px-4 sm:px-6 pb-5 pt-2.5 border-t border-blue-50 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Link
                href="/dashboard/supplier-payments"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#ECFDF5] hover:bg-emerald-100 text-[#15803D] border border-[#86EFAC] text-xs font-extrabold transition"
              >
                <HandCoins className="w-3.5 h-3.5" /> Cheque &amp; WHT Center
              </Link>
              <Link
                href="/dashboard/refills"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F8FBFF] hover:bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] text-xs font-extrabold transition"
              >
                <Truck className="w-3.5 h-3.5" /> Tanker Refills
              </Link>
              <button
                type="button"
                onClick={() => {
                  setDirectInvoiceSupplier(null)
                  setDirectInvoiceOpen(true)
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F8FBFF] hover:bg-[#EFF6FF] text-[#0A224E] border border-[#BFDBFE] text-xs font-extrabold transition"
              >
                <FileText className="w-3.5 h-3.5 text-[#1D4ED8]" /> + Direct Bill
              </button>
              <button
                type="button"
                onClick={() => exportSuppliersPortfolioCsv(filteredAccounts)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F8FBFF] hover:bg-[#EFF6FF] text-emerald-700 border border-[#BFDBFE] text-xs font-extrabold transition"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> CSV
              </button>
              <button
                type="button"
                onClick={fetchAll}
                disabled={loading}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#F8FBFF] hover:bg-[#EFF6FF] text-[#0A224E] border border-[#BFDBFE] text-xs font-bold transition"
                title="Refresh"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 ml-auto">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#2563EB] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search supplier, KRA PIN, cheque #..."
                  className="pl-8 pr-3 py-1.5 rounded-full border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-semibold text-[#0A224E] placeholder-slate-400 focus:bg-white focus:border-[#2563EB] outline-none w-52 sm:w-56"
                />
              </div>

              {activeTab === "suppliers" && (
                <>
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value as "all" | SupplierCategory)}
                    className="px-3 py-1.5 rounded-full border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-bold text-[#0A224E] outline-none"
                  >
                    <option value="all">All Categories</option>
                    {Object.entries(CATEGORY_THEME).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={balanceFilter}
                    onChange={(e) => setBalanceFilter(e.target.value as typeof balanceFilter)}
                    className="px-3 py-1.5 rounded-full border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-bold text-[#0A224E] outline-none"
                  >
                    <option value="all">All Balances</option>
                    <option value="with_balance">Balance Due (&gt; 0)</option>
                    <option value="settled">Fully Settled</option>
                    <option value="auto_discovered">Needs Registration</option>
                  </select>
                  <div className="inline-flex rounded-full border border-[#BFDBFE] bg-[#F8FBFF] p-0.5">
                    <button
                      type="button"
                      onClick={() => setViewMode("cards")}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 transition ${
                        viewMode === "cards" ? "bg-[#0B46A2] text-white shadow-xs" : "text-[#0A224E]"
                      }`}
                    >
                      <LayoutGrid className="w-3 h-3" /> Cards
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode("table")}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 transition ${
                        viewMode === "table" ? "bg-[#0B46A2] text-white shadow-xs" : "text-[#0A224E]"
                      }`}
                    >
                      <List className="w-3 h-3" /> Grid
                    </button>
                  </div>
                </>
              )}

              {activeTab === "bills" && (
                <>
                  <select
                    value={stationFilter}
                    onChange={(e) => setStationFilter(e.target.value === "all" ? "all" : Number(e.target.value))}
                    className="px-3 py-1.5 rounded-full border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-bold text-[#0A224E] outline-none"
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
                    className="px-3 py-1.5 rounded-full border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-bold text-[#0A224E] outline-none"
                  >
                    <option value="all">All Statuses</option>
                    <option value="unpaid">Unpaid</option>
                    <option value="part_paid">Part Paid</option>
                    <option value="wht_only_left">WHT Sliver Only</option>
                    <option value="paid">Paid</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => exportPayableBillsCsv(filteredBills)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#ECFDF5] hover:bg-emerald-100 text-[#15803D] border border-[#86EFAC] text-xs font-bold"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" /> Bills CSV
                  </button>
                </>
              )}

              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="px-2.5 py-1.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1"
                >
                  <X className="w-3 h-3" /> Clear
                </button>
              )}
            </div>
          </div>

          <div className="absolute inset-x-0 bottom-0">
            <AlphaPlusWaveSvg heightClass="h-3.5" gradId="suppliersHeroWave" />
          </div>
        </div>

        {/* 2. 4x ULTRA HERO KPIs (With Custom 3D Orbs & Sparklines) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          <UltraHeroCard
            variant="blue"
            icon={<TankerFuel3DIcon className="w-5 h-5" />}
            label="Active Suppliers & Tanker Volume"
            value={`${summary.supplierCount} Suppliers`}
            badge={`${summary.registeredCount} REGISTERED`}
            sublabel={`${summary.totalLiters.toLocaleString()} L delivered${summary.autoDiscoveredCount > 0 ? ` · ${summary.autoDiscoveredCount} to register` : ""}`}
            trendSeries={ledger.accounts.slice(0, 7).map((a) => a.totalLitersSupplied || 100)}
          />
          <UltraHeroCard
            variant="purple"
            icon={<SplitInvoice3DIcon className="w-5 h-5" />}
            label="Total Fuel Refills & Direct Bills"
            value={formatCurrency(summary.totalBilled)}
            badge={`${ledger.allBills.length} BILLS`}
            sublabel={`${summary.unsplitRefillsCount} unsplit load(s) ready to split`}
            trendSeries={ledger.accounts.slice(0, 7).map((a) => a.totalBilledValue)}
            onClick={() => setActiveTab("bills")}
          />
          <UltraHeroCard
            variant="emerald"
            icon={<ChequeVault3DIcon className="w-5 h-5" />}
            label="Settled (Paid + KRA WHT)"
            value={formatCurrency(summary.totalSettled)}
            badge={`${summary.pendingChequesCount} PDC OUT`}
            sublabel={`Cleared: ${formatCurrency(summary.totalCleared)} · Pending Chq: ${formatCurrency(summary.totalPendingCheques)}`}
            trendSeries={ledger.accounts.slice(0, 7).map((a) => a.totalSettledValue)}
            onClick={() => setActiveTab("payments")}
          />
          <UltraHeroCard
            variant={summary.totalOutstanding > 0 ? "rose" : "emerald"}
            icon={<KraTaxShield3DIcon className="w-5 h-5" />}
            label="Net Payable Balance Due"
            value={formatCurrency(summary.totalOutstanding)}
            badge={summary.totalWhtPending > 0 ? "WHT PENDING" : "KRA CLEAN"}
            sublabel={`KRA WHT Pending iTax: ${formatCurrency(summary.totalWhtPending)}`}
            trendSeries={ledger.accounts.slice(0, 7).map((a) => Math.max(0, a.outstandingBalance))}
          />
        </div>

        {/* 3. ANALYTICS & KENYA TAX WORKFLOW COMMAND STRIP */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-7 bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_8px_30px_rgba(15,40,90,0.06)] p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-sm font-black text-slate-900">Supplier Exposure · Billed vs Settled vs Balance</h2>
                <p className="text-[11px] text-slate-500">Top vendors ranked by tanker deliveries &amp; direct bills (no double-counting)</p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-black">
                TOP {chartData.length} VENDORS
              </span>
            </div>
            {chartData.length === 0 ? (
              <div className="h-[210px] flex items-center justify-center text-xs text-slate-400">
                No supplier deliveries or bills recorded yet.
              </div>
            ) : (
              <div className="h-[215px] w-full">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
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

          <div className="xl:col-span-5 bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_8px_30px_rgba(15,40,90,0.06)] p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-black text-slate-900">Split Invoices &amp; KRA WHT Quick Desk</h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Break large fuel loads (e.g. KES 5,269,933.30) into separate invoices &amp; settle via staggered PDC cheques + KRA WHT.
                </p>
              </div>
              <div
                className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 shadow-md"
                style={{ background: "linear-gradient(135deg, #1d4ed8 0%, #7c3aed 100%)" }}
              >
                <KraTaxShield3DIcon className="w-5 h-5" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-2xl bg-gradient-to-br from-[#eff6ff] to-white border border-blue-200/80">
                <div className="text-[10px] font-black uppercase text-blue-700">Unsplit Loads</div>
                <div className="text-lg font-black text-slate-900 tabular-nums mt-0.5">{summary.unsplitRefillsCount} Refill(s)</div>
                <p className="text-[10px] text-slate-500 mt-0.5">Ready to break into invoices</p>
              </div>
              <div className="p-3 rounded-2xl bg-gradient-to-br from-[#fffbeb] to-white border border-amber-200/80">
                <div className="text-[10px] font-black uppercase text-amber-800">PDC / Issued Cheques</div>
                <div className="text-lg font-black text-slate-900 tabular-nums mt-0.5">{formatCurrency(summary.totalPendingCheques)}</div>
                <p className="text-[10px] text-slate-500 mt-0.5">{summary.pendingChequesCount} awaiting clearing</p>
              </div>
              <div className="p-3 rounded-2xl bg-gradient-to-br from-[#faf5ff] to-white border border-purple-200/80">
                <div className="text-[10px] font-black uppercase text-purple-800">KRA WHT Pending</div>
                <div className="text-lg font-black text-slate-900 tabular-nums mt-0.5">{formatCurrency(summary.totalWhtPending)}</div>
                <p className="text-[10px] text-slate-500 mt-0.5">Held: {formatCurrency(summary.totalWhtWithheld)}</p>
              </div>
              <div className="p-3 rounded-2xl bg-gradient-to-br from-[#ecfdf5] to-white border border-emerald-200/80">
                <div className="text-[10px] font-black uppercase text-emerald-800">Refills Dropdown</div>
                <div className="text-lg font-black text-slate-900 tabular-nums mt-0.5">{ledger.dropdownSupplierNames.length} Active</div>
                <p className="text-[10px] text-slate-500 mt-0.5">Synced live to /refills</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
              <Button size="sm" variant="default" onClick={() => setActiveTab("bills")}>
                <Scissors className="w-3.5 h-3.5" /> Split Refill Invoices
              </Button>
              <Link href="/dashboard/supplier-payments">
                <Button size="sm" variant="success">
                  <HandCoins className="w-3.5 h-3.5" /> Open Cheques &amp; WHT Center
                </Button>
              </Link>
            </div>
          </div>
        </div>

        {/* 4. MAIN WORKSPACE CONTENT */}
        {activeTab === "suppliers" && (
          <>
            {pagedAccounts.length === 0 ? (
              <div className="bg-white/95 rounded-[24px] border border-white shadow-[0_8px_30px_rgba(15,40,90,0.06)] py-14 text-center space-y-3">
                <Building2 className="w-10 h-10 text-slate-300 mx-auto" />
                <p className="text-sm font-bold text-slate-700">No suppliers match active filters.</p>
                <Button
                  variant="aurora"
                  size="sm"
                  onClick={() => {
                    setEditingSupplier(null)
                    setSuggestedSupplierName("")
                    setSupplierModalOpen(true)
                  }}
                >
                  <Plus className="w-4 h-4" /> Register First Supplier
                </Button>
              </div>
            ) : viewMode === "cards" ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {pagedAccounts.map((acc) => {
                  const s = acc.supplier
                  const theme = CATEGORY_THEME[s.category] || CATEGORY_THEME.other
                  const totalLiability = acc.totalBilledValue + acc.openingBalance
                  const pctSettled = totalLiability > 0 ? Math.min(100, Math.round((acc.totalSettledValue / totalLiability) * 100)) : 100
                  const initials = s.supplier_name
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((w) => w[0]?.toUpperCase() || "")
                    .join("") || "SP"

                  return (
                    <div
                      key={acc.key}
                      className="group bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_26px_rgba(20,50,120,0.07)] hover:shadow-[0_16px_40px_rgba(20,50,120,0.14)] hover:-translate-y-0.5 transition-all duration-200 overflow-hidden flex flex-col justify-between"
                    >
                      <div className="h-1.5 w-full" style={{ background: theme.bar }} />

                      <div className="p-5 space-y-3.5">
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className="w-11 h-11 rounded-2xl text-white font-black text-sm flex items-center justify-center shrink-0 shadow-md ring-2 ring-white/70"
                              style={{ background: theme.orb }}
                            >
                              {initials}
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-black">
                                  {s.supplier_code}
                                </span>
                                <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${theme.chip}`}>
                                  {theme.label}
                                </span>
                                {acc.isAutoDiscovered && (
                                  <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                                    Needs Profile
                                  </span>
                                )}
                              </div>
                              <h3 className="text-base font-black text-slate-900 truncate">{s.supplier_name}</h3>
                              <p className="text-[11px] text-slate-500 truncate">
                                {s.kra_pin ? `KRA: ${s.kra_pin}` : "No KRA PIN"}
                                {s.bank_name ? ` · ${s.bank_name}` : ""}
                                {s.phone ? ` · ${s.phone}` : ""}
                              </p>
                            </div>
                          </div>

                          <span
                            className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black border ${
                              acc.outstandingBalance > 0.01
                                ? "bg-rose-50 text-rose-700 border-rose-200"
                                : "bg-emerald-50 text-emerald-700 border-emerald-200"
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                acc.outstandingBalance > 0.01 ? "bg-rose-500 animate-pulse" : "bg-emerald-500"
                              }`}
                            />
                            {acc.outstandingBalance > 0.01 ? "DUE" : "SETTLED"}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 text-xs">
                          <div className="p-2.5 rounded-2xl bg-gradient-to-br from-[#f8fbff] to-white border border-slate-200/70">
                            <div className="text-[10px] font-bold text-slate-500">Deliveries &amp; Volume</div>
                            <div className="font-black text-slate-900 tabular-nums mt-0.5">
                              {acc.refillCount} · {acc.totalLitersSupplied.toLocaleString()} L
                            </div>
                          </div>
                          <div className="p-2.5 rounded-2xl bg-gradient-to-br from-[#f8fbff] to-white border border-slate-200/70">
                            <div className="text-[10px] font-bold text-slate-500">Total Invoiced</div>
                            <div className="font-black text-slate-900 tabular-nums mt-0.5">{formatExactPrice(totalLiability)}</div>
                          </div>
                          <div className="p-2.5 rounded-2xl bg-gradient-to-br from-emerald-50/70 to-white border border-emerald-200/70">
                            <div className="text-[10px] font-bold text-emerald-700">Paid + WHT Settled</div>
                            <div className="font-black text-emerald-800 tabular-nums mt-0.5">
                              {formatExactPrice(acc.totalSettledValue)}
                            </div>
                            {acc.totalWhtWithheld > 0 && (
                              <div className="text-[10px] text-purple-700 font-bold">
                                WHT: {formatExactPrice(acc.totalWhtWithheld)}
                              </div>
                            )}
                          </div>
                          <div
                            className={`p-2.5 rounded-2xl border ${
                              acc.outstandingBalance > 0.01
                                ? "bg-gradient-to-br from-rose-50/80 to-white border-rose-200"
                                : "bg-slate-50 border-slate-200"
                            }`}
                          >
                            <div className="text-[10px] font-bold text-rose-700">Balance Due</div>
                            <div className="font-black text-rose-800 tabular-nums mt-0.5">
                              {formatExactPrice(acc.outstandingBalance)}
                            </div>
                            {acc.totalPendingCheques > 0 && (
                              <div className="text-[10px] text-amber-700 font-bold">
                                {acc.pendingChequesCount} PDC: {formatCurrency(acc.totalPendingCheques)}
                              </div>
                            )}
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 mb-1">
                            <span>Account Settlement</span>
                            <span className="text-slate-800">{pctSettled}% Settled</span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden p-0.5">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-blue-600 via-teal-500 to-emerald-500 transition-all"
                              style={{ width: `${pctSettled}%` }}
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                          <Button
                            variant="aurora"
                            size="sm"
                            onClick={() => handleOpenPayModal(s.supplier_name)}
                            className="flex-1"
                          >
                            <CreditCard className="w-3.5 h-3.5" /> Pay / Cheque
                          </Button>
                          <Button variant="outline" size="sm" onClick={() => setStatementAccount(acc)}>
                            <FileText className="w-3.5 h-3.5" /> Statement
                          </Button>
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
                            className="p-2 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 transition"
                            title={acc.isAutoDiscovered ? "Register Full Supplier Profile" : "Edit Supplier"}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {!acc.isAutoDiscovered && s.supplier_id > 0 && (
                            <button
                              type="button"
                              onClick={() => handleDeleteSupplier(acc)}
                              className="p-2 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 transition"
                              title="Delete Supplier"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_8px_32px_rgba(15,40,90,0.08)] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[980px] text-xs text-left">
                    <thead>
                      <tr
                        className="text-white text-[11px] font-bold uppercase tracking-wider"
                        style={{ background: "linear-gradient(135deg, #071b45 0%, #0d2b6b 55%, #1d4ed8 100%)" }}
                      >
                        <th className="px-4 py-3.5">Supplier</th>
                        <th className="px-4 py-3.5">KRA PIN &amp; Bank</th>
                        <th className="px-4 py-3.5 text-right">Deliveries / Liters</th>
                        <th className="px-4 py-3.5 text-right">Total Billed</th>
                        <th className="px-4 py-3.5 text-right">Paid + WHT</th>
                        <th className="px-4 py-3.5 text-right">Pending Cheques</th>
                        <th className="px-4 py-3.5 text-right">Balance Due</th>
                        <th className="px-4 py-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {pagedAccounts.map((acc) => {
                        const s = acc.supplier
                        const theme = CATEGORY_THEME[s.category] || CATEGORY_THEME.other
                        return (
                          <tr key={acc.key} className="hover:bg-blue-50/40 transition">
                            <td className="px-4 py-3.5">
                              <div className="font-black text-slate-900">{s.supplier_name}</div>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <span className="text-[10px] font-bold text-slate-500">{s.supplier_code}</span>
                                <span className={`px-2 py-0.2 rounded-full border text-[10px] font-bold ${theme.chip}`}>
                                  {theme.label}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-slate-600">
                              <div className="font-semibold text-slate-800">{s.kra_pin || "—"}</div>
                              <div className="text-[10px] text-slate-400">{s.bank_name || s.phone || "—"}</div>
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono font-bold tabular-nums">
                              {acc.refillCount} · {acc.totalLitersSupplied.toLocaleString()} L
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono font-bold tabular-nums">
                              {formatExactPrice(acc.totalBilledValue + acc.openingBalance)}
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono font-bold text-emerald-700 tabular-nums">
                              {formatExactPrice(acc.totalSettledValue)}
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono font-bold text-amber-700 tabular-nums">
                              {acc.totalPendingCheques > 0 ? formatExactPrice(acc.totalPendingCheques) : "—"}
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono font-black text-rose-700 tabular-nums">
                              {formatExactPrice(acc.outstandingBalance)}
                            </td>
                            <td className="px-4 py-3.5 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <Button variant="aurora" size="sm" onClick={() => handleOpenPayModal(s.supplier_name)}>
                                  Pay
                                </Button>
                                <Button variant="outline" size="sm" onClick={() => setStatementAccount(acc)}>
                                  Statement
                                </Button>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="bg-gradient-to-r from-[#eff6ff] via-[#f0fdf4] to-[#fffbeb] border-t-2 border-blue-200/80 text-xs font-black">
                        <td colSpan={3} className="px-4 py-3 text-slate-800">
                          PORTFOLIO TOTALS ({filteredAccounts.length} suppliers)
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-slate-900">
                          {formatExactPrice(
                            filteredAccounts.reduce((s, a) => s + a.totalBilledValue + a.openingBalance, 0)
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-emerald-700">
                          {formatExactPrice(filteredAccounts.reduce((s, a) => s + a.totalSettledValue, 0))}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-amber-700">
                          {formatExactPrice(filteredAccounts.reduce((s, a) => s + a.totalPendingCheques, 0))}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-rose-700">
                          {formatExactPrice(filteredAccounts.reduce((s, a) => s + Math.max(0, a.outstandingBalance), 0))}
                        </td>
                        <td />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )}
          </>
        )}

        {/* TAB 2: REFILLS & SPLIT INVOICES */}
        {activeTab === "bills" && (
          <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_8px_32px_rgba(15,40,90,0.08)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1040px] text-xs text-left">
                <thead>
                  <tr
                    className="text-white text-[11px] font-bold uppercase tracking-wider"
                    style={{ background: "linear-gradient(135deg, #071b45 0%, #0d2b6b 55%, #1d4ed8 100%)" }}
                  >
                    <th className="px-4 py-3.5">Date / Station</th>
                    <th className="px-4 py-3.5">Supplier &amp; Invoice #</th>
                    <th className="px-4 py-3.5">Product / Refill</th>
                    <th className="px-4 py-3.5 text-right">Gross Bill</th>
                    <th className="px-4 py-3.5 text-right">Paid Cash/Chq</th>
                    <th className="px-4 py-3.5 text-right">WHT Held</th>
                    <th className="px-4 py-3.5 text-right">Remaining Bal</th>
                    <th className="px-4 py-3.5 text-center">Status</th>
                    <th className="px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {pagedBills.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-12 text-center text-slate-400">
                        No refills or split invoices found for active filter.
                      </td>
                    </tr>
                  ) : (
                    pagedBills.map((b) => {
                      const stBadge = BILL_STATUS_STYLE[b.status]
                      return (
                        <tr key={b.billKey} className="hover:bg-blue-50/40 transition">
                          <td className="px-4 py-3.5">
                            <div className="font-bold text-slate-900">{formatDate(b.billDate)}</div>
                            <div className="text-[10px] text-slate-500">{b.stationName}</div>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="font-black text-slate-900">{b.supplierName}</div>
                            <div className="text-[10px] text-blue-700 font-bold">
                              {b.invoiceNo}
                              {b.kind === "invoice" && b.refillCode ? ` (Split of ${b.refillCode})` : ""}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-slate-600">
                            <div className="font-semibold text-slate-800">{b.fuelName || b.description || b.invoiceType}</div>
                            <div className="text-[10px] text-slate-400">
                              {b.liters ? `${b.liters.toLocaleString()} L` : ""}
                              {b.deliveryNoteNo ? ` · D/N: ${b.deliveryNoteNo}` : ""}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono font-black text-slate-900 tabular-nums">
                            {formatExactPrice(b.grossAmount)}
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono font-bold text-emerald-700 tabular-nums">
                            {formatExactPrice(b.netCashPaid)}
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono font-bold text-purple-700 tabular-nums">
                            {b.whtWithheld > 0 ? formatExactPrice(b.whtWithheld) : "—"}
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono font-black text-rose-700 tabular-nums">
                            {formatExactPrice(b.remainingBalance)}
                          </td>
                          <td className="px-4 py-3.5 text-center">
                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black border ${stBadge.cls}`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${stBadge.dot}`} />
                              {stBadge.label}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {b.refillId && (
                                <Button variant="outline" size="sm" onClick={() => handleFindAndSplitRefill(b.refillId)}>
                                  <Scissors className="w-3 h-3" /> Split Invoices
                                </Button>
                              )}
                              {b.remainingBalance > 0.01 && (
                                <Button variant="aurora" size="sm" onClick={() => handleOpenPayModal(b.supplierName, b)}>
                                  <CreditCard className="w-3 h-3" /> Pay
                                </Button>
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
          </div>
        )}

        {/* TAB 3: RECENT CHEQUES & PAYMENTS */}
        {activeTab === "payments" && (
          <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_8px_32px_rgba(15,40,90,0.08)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-xs text-left">
                <thead>
                  <tr
                    className="text-white text-[11px] font-bold uppercase tracking-wider"
                    style={{ background: "linear-gradient(135deg, #071b45 0%, #0d2b6b 55%, #1d4ed8 100%)" }}
                  >
                    <th className="px-4 py-3.5">Date &amp; Voucher</th>
                    <th className="px-4 py-3.5">Supplier</th>
                    <th className="px-4 py-3.5">Method / Cheque # / Bank</th>
                    <th className="px-4 py-3.5">Invoice / Refill</th>
                    <th className="px-4 py-3.5 text-right">Net Paid</th>
                    <th className="px-4 py-3.5 text-right">WHT</th>
                    <th className="px-4 py-3.5 text-right">Gross Settled</th>
                    <th className="px-4 py-3.5 text-center">Cheque Status</th>
                    <th className="px-4 py-3.5 text-right">Voucher</th>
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
                      <tr key={p.payment_id} className="hover:bg-blue-50/40 transition">
                        <td className="px-4 py-3.5">
                          <div className="font-bold text-slate-900">{formatDate(p.payment_date)}</div>
                          <div className="text-[10px] text-slate-500">{p.payment_code}</div>
                        </td>
                        <td className="px-4 py-3.5 font-black text-slate-900">{p.supplier_name}</td>
                        <td className="px-4 py-3.5">
                          <div className="font-bold uppercase text-slate-800">{p.payment_method.replace("_", " ")}</div>
                          <div className="text-[10px] text-slate-500">
                            {p.cheque_number ? `Chq #${p.cheque_number}` : p.reference_no || "—"}
                            {p.cheque_bank ? ` · ${p.cheque_bank}` : ""}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-blue-700 font-semibold">
                          {p.invoice_no || p.refill_code || "On Account"}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono font-bold text-emerald-700 tabular-nums">
                          {formatExactPrice(p.net_paid)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono font-bold text-purple-700 tabular-nums">
                          {p.wht_amount > 0 ? formatExactPrice(p.wht_amount) : "—"}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono font-black text-slate-900 tabular-nums">
                          {formatExactPrice(p.gross_settled)}
                        </td>
                        <td className="px-4 py-3.5 text-center">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border ${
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
                        <td className="px-4 py-3.5 text-right">
                          <Button variant="outline" size="sm" onClick={() => printSupplierPaymentVoucherA4(p)}>
                            <Printer className="w-3 h-3" /> Print
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="bg-white rounded-[20px] border-[1.5px] border-[#93C5FD] shadow-sm overflow-hidden">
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
