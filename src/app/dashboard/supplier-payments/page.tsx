"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Copy,
  CreditCard,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  HandCoins,
  Landmark,
  Layers,
  Plus,
  Printer,
  RefreshCw,
  Scissors,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Truck,
  XCircle,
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
  type ChequeStatusType,
  type PaymentMethodType,
  fetchSupplierLedgerState,
  splitRefillIntoInvoices,
  upsertDirectSupplierInvoice,
  deleteSupplierInvoice,
  recordSupplierPayments,
  updateChequeStatus,
  markWhtRemitted,
  deleteSupplierPayment,
  buildSupplierAccountsLedger,
  buildSuppliersAndPaymentsSql,
  roundMoney,
} from "@/lib/suppliers-ap"
import {
  exportChequesAndPaymentsCsv,
  exportPayableBillsCsv,
  printSupplierPaymentVoucherA4,
} from "@/lib/suppliers-ap-export"
import {
  SplitRefillInvoicesModal,
  MakeSupplierPaymentModal,
  DirectSupplierInvoiceModal,
  RemitWhtModal,
  SupplierStatementModal,
} from "@/components/suppliers/supplier-modals"

const BILL_STATUS_STYLE: Record<PayableBillItem["status"], { label: string; cls: string }> = {
  paid: { label: "Paid", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  part_paid: { label: "Part Paid", cls: "bg-amber-50 text-amber-700 border-amber-200" },
  wht_only_left: { label: "WHT Only Left", cls: "bg-purple-50 text-purple-700 border-purple-200" },
  unpaid: { label: "Unpaid", cls: "bg-rose-50 text-rose-700 border-rose-200" },
}

const CHEQUE_STATUS_STYLE: Record<ChequeStatusType, { label: string; cls: string }> = {
  cleared: { label: "Cleared", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  presented: { label: "Presented", cls: "bg-blue-50 text-blue-700 border-blue-200" },
  issued: { label: "Issued", cls: "bg-amber-50 text-amber-800 border-amber-200" },
  pdc: { label: "PDC (Post-Dated)", cls: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  bounced: { label: "Bounced", cls: "bg-rose-50 text-rose-700 border-rose-200" },
  na: { label: "Settled", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
}

export default function SupplierPaymentsPage() {
  const [loading, setLoading] = useState(true)
  const [usingNativeTables, setUsingNativeTables] = useState(false)
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([])
  const [invoices, setInvoices] = useState<SupplierInvoiceRecord[]>([])
  const [payments, setPayments] = useState<SupplierPaymentRecord[]>([])
  const [refills, setRefills] = useState<RefillInputRow[]>([])
  const [stations, setStations] = useState<Array<{ station_id: number; station_name: string; station_code?: string }>>([])
  const [currentUserName, setCurrentUserName] = useState("Finance Manager")

  // Filters & Tabs
  const [activeTab, setActiveTab] = useState<"bills" | "cheques" | "wht" | "accounts">("bills")
  const [searchQuery, setSearchQuery] = useState("")
  const [supplierFilter, setSupplierFilter] = useState<string>("all")
  const [stationFilter, setStationFilter] = useState<"all" | number>("all")
  const [billStatusFilter, setBillStatusFilter] = useState<"all" | PayableBillItem["status"]>("all")
  const [methodFilter, setMethodFilter] = useState<"all" | PaymentMethodType>("all")
  const [chequeStatusFilter, setChequeStatusFilter] = useState<"all" | ChequeStatusType>("all")
  const [whtStatusFilter, setWhtStatusFilter] = useState<"all" | "withheld" | "remitted_kra">("all")
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(15)

  // Modals
  const [paymentModalOpen, setPaymentModalOpen] = useState(false)
  const [paymentInitialSupplier, setPaymentInitialSupplier] = useState<string | null>(null)
  const [paymentInitialBill, setPaymentInitialBill] = useState<PayableBillItem | null>(null)
  const [splitTargetRefill, setSplitTargetRefill] = useState<RefillInputRow | null>(null)
  const [directInvoiceOpen, setDirectInvoiceOpen] = useState(false)
  const [remitTargetPayment, setRemitTargetPayment] = useState<SupplierPaymentRecord | null>(null)
  const [statementAccount, setStatementAccount] = useState<EnrichedSupplierAccount | null>(null)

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
      toast.error("Failed to load supplier payments data", getErrorMessage(err))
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

  const supplierKraMap = useMemo(() => {
    const m = new Map<string, string>()
    for (const acc of ledger.accounts) {
      if (acc.supplier.kra_pin) m.set(acc.key, acc.supplier.kra_pin)
    }
    return m
  }, [ledger.accounts])

  // KPI metrics
  const kpis = useMemo(() => {
    const totalBilled = roundMoney(ledger.allBills.reduce((s, b) => s + b.grossAmount, 0))
    const totalRemaining = roundMoney(ledger.accounts.reduce((s, a) => s + Math.max(0, a.outstandingBalance), 0))
    const validPayments = payments.filter((p) => p.cheque_status !== "bounced")
    const totalSettledGross = roundMoney(validPayments.reduce((s, p) => s + p.gross_settled, 0))
    const totalClearedCash = roundMoney(
      validPayments
        .filter((p) => p.cheque_status === "cleared" || p.cheque_status === "na")
        .reduce((s, p) => s + p.net_paid, 0)
    )
    const pendingCheques = validPayments.filter(
      (p) => p.payment_method === "cheque" && ["issued", "pdc", "presented"].includes(p.cheque_status)
    )
    const pendingChequesAmount = roundMoney(pendingCheques.reduce((s, p) => s + p.net_paid, 0))
    const bouncedCheques = payments.filter((p) => p.cheque_status === "bounced")
    const whtRows = validPayments.filter((p) => p.wht_amount > 0)
    const whtTotal = roundMoney(whtRows.reduce((s, p) => s + p.wht_amount, 0))
    const whtRemitted = roundMoney(whtRows.filter((p) => p.wht_status === "remitted_kra").reduce((s, p) => s + p.wht_amount, 0))
    const whtPending = roundMoney(whtTotal - whtRemitted)

    return {
      totalBilled,
      totalRemaining,
      totalSettledGross,
      totalClearedCash,
      pendingChequesCount: pendingCheques.length,
      pendingChequesAmount,
      bouncedCount: bouncedCheques.length,
      whtTotal,
      whtRemitted,
      whtPending,
      whtRowsCount: whtRows.length,
    }
  }, [ledger, payments])

  // Daily payment trend chart (last 10 distinct payment dates)
  const outflowChart = useMemo(() => {
    const byDate = new Map<string, { date: string; Paid: number; WHT: number; PendingCheque: number }>()
    for (const p of payments) {
      if (p.cheque_status === "bounced") continue
      const key = p.payment_date.slice(0, 10)
      const row = byDate.get(key) || { date: key, Paid: 0, WHT: 0, PendingCheque: 0 }
      if (p.payment_method === "cheque" && ["issued", "pdc", "presented"].includes(p.cheque_status)) {
        row.PendingCheque = roundMoney(row.PendingCheque + p.net_paid)
      } else {
        row.Paid = roundMoney(row.Paid + p.net_paid)
      }
      row.WHT = roundMoney(row.WHT + p.wht_amount)
      byDate.set(key, row)
    }
    return Array.from(byDate.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-10)
  }, [payments])

  // Filtered tabs data
  const filteredBills = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return ledger.allBills.filter((b) => {
      if (stationFilter !== "all" && b.stationId !== stationFilter) return false
      if (supplierFilter !== "all" && b.supplierName.toLowerCase() !== supplierFilter.toLowerCase()) return false
      if (billStatusFilter !== "all" && b.status !== billStatusFilter) return false
      if (!q) return true
      return (
        b.supplierName.toLowerCase().includes(q) ||
        b.invoiceNo.toLowerCase().includes(q) ||
        (b.refillCode || "").toLowerCase().includes(q) ||
        (b.deliveryNoteNo || "").toLowerCase().includes(q) ||
        (b.description || "").toLowerCase().includes(q)
      )
    })
  }, [ledger.allBills, stationFilter, supplierFilter, billStatusFilter, searchQuery])

  const filteredPayments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return payments.filter((p) => {
      if (stationFilter !== "all" && p.station_id !== stationFilter) return false
      if (supplierFilter !== "all" && p.supplier_name.toLowerCase() !== supplierFilter.toLowerCase()) return false
      if (methodFilter !== "all" && p.payment_method !== methodFilter) return false
      if (chequeStatusFilter !== "all" && p.cheque_status !== chequeStatusFilter) return false
      if (!q) return true
      return (
        p.supplier_name.toLowerCase().includes(q) ||
        p.payment_code.toLowerCase().includes(q) ||
        (p.cheque_number || "").toLowerCase().includes(q) ||
        (p.cheque_bank || "").toLowerCase().includes(q) ||
        (p.invoice_no || "").toLowerCase().includes(q) ||
        (p.refill_code || "").toLowerCase().includes(q) ||
        (p.reference_no || "").toLowerCase().includes(q)
      )
    })
  }, [payments, stationFilter, supplierFilter, methodFilter, chequeStatusFilter, searchQuery])

  const filteredWhtRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return payments.filter((p) => {
      if (p.wht_amount <= 0 || p.cheque_status === "bounced") return false
      if (supplierFilter !== "all" && p.supplier_name.toLowerCase() !== supplierFilter.toLowerCase()) return false
      if (whtStatusFilter === "withheld" && p.wht_status !== "withheld") return false
      if (whtStatusFilter === "remitted_kra" && p.wht_status !== "remitted_kra") return false
      if (!q) return true
      return (
        p.supplier_name.toLowerCase().includes(q) ||
        (p.invoice_no || "").toLowerCase().includes(q) ||
        (p.wht_cert_no || "").toLowerCase().includes(q) ||
        (p.wht_prn || "").toLowerCase().includes(q)
      )
    })
  }, [payments, supplierFilter, whtStatusFilter, searchQuery])

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return ledger.accounts.filter((a) => {
      if (supplierFilter !== "all" && a.supplier.supplier_name.toLowerCase() !== supplierFilter.toLowerCase()) return false
      if (!q) return true
      return (
        a.supplier.supplier_name.toLowerCase().includes(q) ||
        a.supplier.supplier_code.toLowerCase().includes(q) ||
        (a.supplier.kra_pin || "").toLowerCase().includes(q)
      )
    })
  }, [ledger.accounts, supplierFilter, searchQuery])

  useEffect(() => {
    setCurrentPage(1)
  }, [activeTab, searchQuery, supplierFilter, stationFilter, billStatusFilter, methodFilter, chequeStatusFilter, whtStatusFilter, pageSize])

  const activeTotalCount =
    activeTab === "bills"
      ? filteredBills.length
      : activeTab === "cheques"
      ? filteredPayments.length
      : activeTab === "wht"
      ? filteredWhtRows.length
      : filteredAccounts.length

  const pagedBills = useMemo(
    () => filteredBills.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [filteredBills, currentPage, pageSize]
  )
  const pagedPayments = useMemo(
    () => filteredPayments.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [filteredPayments, currentPage, pageSize]
  )
  const pagedWhtRows = useMemo(
    () => filteredWhtRows.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [filteredWhtRows, currentPage, pageSize]
  )
  const pagedAccounts = useMemo(
    () => filteredAccounts.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [filteredAccounts, currentPage, pageSize]
  )

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(buildSuppliersAndPaymentsSql(getActiveDbSchema()))
      toast.success("SQL Setup Script Copied!", "Run in Supabase SQL Editor for native supplier_invoices & supplier_payments tables.")
    } catch {
      toast.error("Clipboard blocked", "Open migrations/add_suppliers_and_payments.sql directly.")
    }
  }

  const handleOpenPayModal = (supplierName?: string | null, bill?: PayableBillItem | null) => {
    setPaymentInitialSupplier(supplierName || null)
    setPaymentInitialBill(bill || null)
    setPaymentModalOpen(true)
  }

  const handleSavePayments = async (inputs: CreateSupplierPaymentInput[], printVoucher: boolean) => {
    const res = await recordSupplierPayments(inputs)
    toast.success(
      `${res.created.length} Payment Tranche(s) Saved`,
      `Net Paid: ${formatExactPrice(res.created.reduce((s, p) => s + p.net_paid, 0))} · WHT: ${formatExactPrice(res.created.reduce((s, p) => s + p.wht_amount, 0))}`
    )
    setPaymentModalOpen(false)
    setPaymentInitialBill(null)
    if (printVoucher && res.created[0]) {
      printSupplierPaymentVoucherA4(res.created[0])
    }
    await fetchAll()
    return res.created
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
      "Purchase Broken Into Separate Invoices",
      `${res.created.length} invoices saved for ${params.refill.refill_code}. Pay each invoice independently across dates/cheques.`
    )
    setSplitTargetRefill(null)
    await fetchAll()
  }

  const handleSaveDirectInvoice = async (params: Parameters<typeof upsertDirectSupplierInvoice>[0]) => {
    const inv = await upsertDirectSupplierInvoice(params)
    toast.success("Direct Invoice Added", `${inv.invoice_no} (${formatExactPrice(inv.gross_amount)})`)
    setDirectInvoiceOpen(false)
    await fetchAll()
  }

  const handleChequeTransition = async (payment: SupplierPaymentRecord, nextStatus: ChequeStatusType) => {
    if (nextStatus === "bounced") {
      if (!confirm(`Mark Cheque #${payment.cheque_number || payment.payment_code} as BOUNCED? This restores ${formatExactPrice(payment.gross_settled)} back to ${payment.supplier_name}'s payable balance.`)) {
        return
      }
    }
    try {
      await updateChequeStatus({
        paymentId: payment.payment_id,
        chequeStatus: nextStatus,
        clearedDate: nextStatus === "cleared" ? new Date().toISOString().slice(0, 10) : null,
      })
      toast.success(
        `Cheque Marked ${nextStatus.toUpperCase()}`,
        nextStatus === "bounced"
          ? `Supplier balance automatically restored by ${formatExactPrice(payment.gross_settled)}.`
          : `Voucher ${payment.payment_code} updated.`
      )
      await fetchAll()
    } catch (err) {
      toast.error("Failed to update cheque status", getErrorMessage(err))
    }
  }

  const handleDeletePayment = async (payment: SupplierPaymentRecord) => {
    if (!confirm(`Delete payment ${payment.payment_code} (${formatExactPrice(payment.gross_settled)})?`)) return
    try {
      await deleteSupplierPayment(payment.payment_id)
      toast.success("Payment Reversed", `${payment.payment_code} deleted and bill balance recalculated.`)
      await fetchAll()
    } catch (err) {
      toast.error("Delete failed", getErrorMessage(err))
    }
  }

  const handleDeleteSplitInvoice = async (bill: PayableBillItem) => {
    if (!bill.invoiceId) return
    if (bill.netCashPaid > 0 || bill.whtWithheld > 0) {
      toast.error("Cannot delete paid invoice", "Delete its linked payments first before removing this split invoice.")
      return
    }
    if (!confirm(`Delete invoice ${bill.invoiceNo}? If this was a split from a refill and no splits remain, the original refill bill will reappear.`)) return
    try {
      await deleteSupplierInvoice(bill.invoiceId)
      toast.success("Invoice Removed", bill.invoiceNo)
      await fetchAll()
    } catch (err) {
      toast.error("Failed to remove invoice", getErrorMessage(err))
    }
  }

  const handleRemitWht = async (params: {
    paymentIds: number[]
    whtCertNo: string
    whtPrn: string
    remittedDate: string
  }) => {
    await markWhtRemitted(params)
    toast.success("KRA WHT Marked Remitted", `PRN: ${params.whtPrn} · Cert: ${params.whtCertNo}`)
    setRemitTargetPayment(null)
    await fetchAll()
  }

  const handleOpenSplitForRefill = (refillId: number | null) => {
    if (!refillId) return
    const rf = refills.find((r) => r.refill_id === refillId)
    if (!rf) {
      toast.info("Refill record not loaded.")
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
              <HandCoins className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-black uppercase tracking-wider">
                  <Sparkles className="w-3 h-3 text-emerald-600" /> Split Purchases, Multi-Cheques &amp; KRA WHT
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
                  >
                    <Copy className="w-3 h-3" /> Cloud Synced · Copy SQL Setup
                  </button>
                )}
              </div>
              <h1 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight truncate">
                Supplier Payments, Cheque Register &amp; Withholding Tax
              </h1>
              <p className="text-xs md:text-sm text-slate-600 mt-0.5">
                Break huge fuel loads (e.g. KES 5,269,933.30) into separate invoices, issue single or split PDC cheques across dates &amp; track KRA 2%/3%/5% WHT/WH-VAT.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              href="/dashboard/suppliers"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-xs font-bold transition"
            >
              <Building2 className="w-4 h-4" /> Suppliers Master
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
              onClick={() => exportChequesAndPaymentsCsv(filteredPayments)}
              className="rounded-xl text-xs font-bold"
            >
              <FileSpreadsheet className="w-4 h-4 mr-1.5 text-emerald-600" /> Cheques CSV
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
              onClick={() => setDirectInvoiceOpen(true)}
              className="rounded-xl text-xs font-bold border-blue-200 text-blue-700 hover:bg-blue-50"
            >
              <Plus className="w-4 h-4 mr-1" /> Add Bill
            </Button>
            <Button
              type="button"
              onClick={() => handleOpenPayModal()}
              className="rounded-xl text-xs font-black bg-gradient-to-r from-[#071b45] via-[#1d4ed8] to-[#059669] hover:opacity-95 text-white shadow-md"
            >
              <CreditCard className="w-4 h-4 mr-1.5" /> + Pay / Cheque / WHT
            </Button>
          </div>
        </div>

        {/* 4 UltraHero KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          <UltraHeroCard
            variant="blue"
            icon={<Layers className="w-4 h-4" />}
            label="Payables Billed vs Open Balance"
            value={formatExactPrice(kpis.totalRemaining)}
            badge={`${ledger.allBills.filter((b) => b.remainingBalance > 0.01).length} Unpaid`}
            sublabel={`Total Billed: ${formatExactPrice(kpis.totalBilled)}`}
            trendSeries={outflowChart.map((d) => d.Paid + d.PendingCheque)}
            onClick={() => setActiveTab("bills")}
          />
          <UltraHeroCard
            variant="emerald"
            icon={<CheckCircle2 className="w-4 h-4" />}
            label="Cleared Cash, EFT & Settlements"
            value={formatExactPrice(kpis.totalClearedCash)}
            badge={`${payments.length} Vouchers`}
            sublabel={`Total Gross Settled: ${formatExactPrice(kpis.totalSettledGross)}`}
            trendSeries={outflowChart.map((d) => d.Paid)}
            onClick={() => setActiveTab("cheques")}
          />
          <UltraHeroCard
            variant={kpis.bouncedCount > 0 ? "rose" : "amber"}
            icon={<Landmark className="w-4 h-4" />}
            label="Pending / PDC Cheques Out"
            value={formatExactPrice(kpis.pendingChequesAmount)}
            badge={`${kpis.pendingChequesCount} Uncleared`}
            sublabel={kpis.bouncedCount > 0 ? `ALERT: ${kpis.bouncedCount} bounced cheque(s)!` : "Click to manage cheque clearing"}
            trendSeries={outflowChart.map((d) => d.PendingCheque)}
            onClick={() => setActiveTab("cheques")}
          />
          <UltraHeroCard
            variant="purple"
            icon={<FileCheck2 className="w-4 h-4" />}
            label="KRA WHT Held Pending iTax"
            value={formatExactPrice(kpis.whtPending)}
            badge={`${kpis.whtRowsCount} WHT Entries`}
            sublabel={`Remitted: ${formatExactPrice(kpis.whtRemitted)} · Total: ${formatExactPrice(kpis.whtTotal)}`}
            trendSeries={outflowChart.map((d) => d.WHT)}
            onClick={() => setActiveTab("wht")}
          />
        </div>

        {/* Analytics + Split-Invoice Guide Strip */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-7 rounded-[24px] border border-white bg-white/95 backdrop-blur-xl shadow-[0_6px_28px_rgba(15,40,90,0.06)] p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-sm font-black text-slate-900">Supplier Cash Outflows · Paid vs Pending Cheques vs KRA WHT</h2>
                <p className="text-[11px] text-slate-500">Recent 10 payment dates (bounced cheques automatically excluded)</p>
              </div>
              <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                Real-Time Outflow
              </span>
            </div>
            {outflowChart.length === 0 ? (
              <div className="h-[210px] flex items-center justify-center text-xs text-slate-400">
                Record a cheque, EFT, or WHT payment to visualize settlement history.
              </div>
            ) : (
              <div className="h-[210px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={outflowChart} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#475569" }} />
                    <YAxis tick={{ fontSize: 10, fill: "#475569" }} tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`} />
                    <Tooltip
                      formatter={(val: number | string | Array<number | string> | undefined) =>
                        formatExactPrice(Number(val ?? 0))
                      }
                      contentStyle={{ borderRadius: 14, borderColor: "#cbd5e1", fontSize: 12 }}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="Paid" name="Cleared Cash / EFT" stackId="a" fill="#10b981" radius={[0, 0, 0, 0]} />
                    <Bar dataKey="PendingCheque" name="Pending / PDC Cheques" stackId="a" fill="#f59e0b" radius={[0, 0, 0, 0]} />
                    <Bar dataKey="WHT" name="KRA WHT Held" stackId="a" fill="#7c3aed" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="xl:col-span-5 rounded-[24px] border border-white bg-white/95 backdrop-blur-xl shadow-[0_6px_28px_rgba(15,40,90,0.06)] p-5 flex flex-col justify-between gap-3">
            <div>
              <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                <Scissors className="w-4 h-4 text-blue-600" /> How Large Purchases &amp; Withholding Tax Work
              </h2>
              <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                Suppose a fuel refill is <span className="font-black text-slate-900">KES 5,269,933.30</span> and cannot all be paid in one shot because of withholding tax or staggered cheques:
              </p>
              <ol className="text-[11px] text-slate-600 mt-2 space-y-1.5 list-decimal pl-4">
                <li>
                  Click <strong className="text-blue-700">Split Invoices</strong> on any refill to break it into separate invoices (e.g. Principal Tranche 1, Principal Tranche 2, Tax/WHT Holdback). Parent refill balance stays deduplicated.
                </li>
                <li>
                  Click <strong className="text-emerald-700">Pay</strong> to issue a Cheque (or <strong>Multi-Cheque Split / PDC</strong>), withhold 2% WH-VAT or 3%/5% WHT, or pay Principal first.
                </li>
                <li>
                  Return on a later date to pay remaining WHT via <strong>WHT Cert Only</strong> or clear PDC cheques in the <strong>Cheque Register</strong>.
                </li>
              </ol>
            </div>
            <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setActiveTab("bills")
                  setBillStatusFilter("unpaid")
                }}
                className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold"
              >
                Unpaid Bills ({ledger.allBills.filter((b) => b.status === "unpaid").length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("cheques")
                  setChequeStatusFilter("pdc")
                }}
                className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold"
              >
                PDC Cheques ({payments.filter((p) => p.cheque_status === "pdc").length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("wht")
                  setWhtStatusFilter("withheld")
                }}
                className="px-3 py-1.5 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 text-[11px] font-bold"
              >
                WHT Due to KRA ({payments.filter((p) => p.wht_amount > 0 && p.wht_status === "withheld" && p.cheque_status !== "bounced").length})
              </button>
            </div>
          </div>
        </div>

        {/* Main Workspace Tabs & Filters */}
        <div className="rounded-[24px] border border-white bg-white/95 backdrop-blur-xl shadow-[0_6px_28px_rgba(15,40,90,0.06)] p-4 space-y-3.5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab("bills")}
                className={`px-3.5 py-2 rounded-xl text-xs font-black transition flex items-center gap-1.5 ${
                  activeTab === "bills"
                    ? "bg-gradient-to-r from-[#071b45] to-[#1d4ed8] text-white shadow-sm"
                    : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                }`}
              >
                <FileText className="w-3.5 h-3.5" /> Bills &amp; Split Invoices ({filteredBills.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("cheques")}
                className={`px-3.5 py-2 rounded-xl text-xs font-black transition flex items-center gap-1.5 ${
                  activeTab === "cheques"
                    ? "bg-gradient-to-r from-[#071b45] to-[#1d4ed8] text-white shadow-sm"
                    : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                }`}
              >
                <Landmark className="w-3.5 h-3.5" /> Cheques &amp; Vouchers ({filteredPayments.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("wht")}
                className={`px-3.5 py-2 rounded-xl text-xs font-black transition flex items-center gap-1.5 ${
                  activeTab === "wht"
                    ? "bg-gradient-to-r from-[#071b45] to-[#1d4ed8] text-white shadow-sm"
                    : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                }`}
              >
                <FileCheck2 className="w-3.5 h-3.5" /> KRA Withholding Tax ({filteredWhtRows.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("accounts")}
                className={`px-3.5 py-2 rounded-xl text-xs font-black transition flex items-center gap-1.5 ${
                  activeTab === "accounts"
                    ? "bg-gradient-to-r from-[#071b45] to-[#1d4ed8] text-white shadow-sm"
                    : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                }`}
              >
                <Building2 className="w-3.5 h-3.5" /> Supplier Balances ({filteredAccounts.length})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search invoice, cheque #, supplier, PRN..."
                  className="pl-8 pr-3 py-2 w-60 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium focus:bg-white focus:border-blue-500 outline-none"
                />
              </div>

              <select
                value={supplierFilter}
                onChange={(e) => setSupplierFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 max-w-[180px]"
              >
                <option value="all">All Suppliers</option>
                {ledger.dropdownSupplierNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>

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
                    <option value="all">All Statuses</option>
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
                    Bills CSV
                  </Button>
                </>
              )}

              {activeTab === "cheques" && (
                <>
                  <select
                    value={methodFilter}
                    onChange={(e) => setMethodFilter(e.target.value as typeof methodFilter)}
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
                  >
                    <option value="all">All Methods</option>
                    <option value="cheque">Cheque</option>
                    <option value="eft">Bank / EFT</option>
                    <option value="mpesa">M-Pesa Paybill</option>
                    <option value="cash">Cash</option>
                    <option value="wht_only">WHT Cert Only</option>
                  </select>
                  <select
                    value={chequeStatusFilter}
                    onChange={(e) => setChequeStatusFilter(e.target.value as typeof chequeStatusFilter)}
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
                  >
                    <option value="all">All Cheque Statuses</option>
                    <option value="pdc">PDC (Post-Dated)</option>
                    <option value="issued">Issued</option>
                    <option value="presented">Presented</option>
                    <option value="cleared">Cleared</option>
                    <option value="bounced">Bounced</option>
                  </select>
                </>
              )}

              {activeTab === "wht" && (
                <select
                  value={whtStatusFilter}
                  onChange={(e) => setWhtStatusFilter(e.target.value as typeof whtStatusFilter)}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
                >
                  <option value="all">All WHT Entries</option>
                  <option value="withheld">Withheld (Pending iTax)</option>
                  <option value="remitted_kra">Remitted to KRA</option>
                </select>
              )}
            </div>
          </div>

          {/* TAB 1: PAYABLE BILLS & SPLIT INVOICES */}
          {activeTab === "bills" && (
            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-slate-500">
                  <tr>
                    <th className="px-3.5 py-3">Date / Station</th>
                    <th className="px-3.5 py-3">Supplier &amp; Invoice / Refill</th>
                    <th className="px-3.5 py-3">Details / Liters</th>
                    <th className="px-3.5 py-3 text-right">Gross Bill</th>
                    <th className="px-3.5 py-3 text-right">Paid (Cash/Chq)</th>
                    <th className="px-3.5 py-3 text-right">WHT Held</th>
                    <th className="px-3.5 py-3 text-right">Pending Chq</th>
                    <th className="px-3.5 py-3 text-right">Balance Due</th>
                    <th className="px-3.5 py-3 text-center">Status</th>
                    <th className="px-3.5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {pagedBills.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="px-4 py-12 text-center text-slate-400">
                        No payable bills match your filter.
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
                            <div className="text-[10px] font-bold text-blue-700 flex flex-wrap items-center gap-1">
                              <span>{b.invoiceNo}</span>
                              {b.kind === "invoice" && b.refillCode && (
                                <span className="px-1.5 py-0.2 rounded bg-blue-50 border border-blue-200 text-blue-700">
                                  Split of {b.refillCode}
                                </span>
                              )}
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
                          <td className="px-3.5 py-3 text-right font-bold text-amber-700 tabular-nums">
                            {b.chequesPendingAmount > 0 ? formatExactPrice(b.chequesPendingAmount) : "—"}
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
                                  onClick={() => handleOpenSplitForRefill(b.refillId)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-bold"
                                  title="Split purchase into multiple invoices (e.g. Principal vs WHT / VAT tranches)"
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
                              {b.kind === "invoice" && b.invoiceId && b.grossSettled === 0 && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSplitInvoice(b)}
                                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-rose-50 text-rose-600"
                                  title="Delete unpaid invoice"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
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

          {/* TAB 2: CHEQUE REGISTER & PAYMENT VOUCHERS */}
          {activeTab === "cheques" && (
            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-slate-500">
                  <tr>
                    <th className="px-3.5 py-3">Date &amp; Voucher</th>
                    <th className="px-3.5 py-3">Supplier &amp; Bill</th>
                    <th className="px-3.5 py-3">Method / Cheque # / Bank / PDC Date</th>
                    <th className="px-3.5 py-3 text-right">Net Paid</th>
                    <th className="px-3.5 py-3 text-right">WHT Held</th>
                    <th className="px-3.5 py-3 text-right">Gross Settled</th>
                    <th className="px-3.5 py-3 text-center">Cheque Status</th>
                    <th className="px-3.5 py-3 text-right">Cheque Actions &amp; Voucher</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {pagedPayments.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-12 text-center text-slate-400">
                        No cheques or payments match your filter.
                      </td>
                    </tr>
                  ) : (
                    pagedPayments.map((p) => {
                      const stBadge = CHEQUE_STATUS_STYLE[p.cheque_status]
                      const isCheque = p.payment_method === "cheque"
                      return (
                        <tr key={p.payment_id} className="hover:bg-blue-50/30 transition">
                          <td className="px-3.5 py-3">
                            <div className="font-bold text-slate-900">{formatDate(p.payment_date)}</div>
                            <div className="text-[10px] text-slate-500">{p.payment_code}</div>
                          </td>
                          <td className="px-3.5 py-3">
                            <div className="font-black text-slate-900">{p.supplier_name}</div>
                            <div className="text-[10px] text-blue-700 font-semibold">
                              {p.invoice_no || p.refill_code || "On Account"}
                            </div>
                          </td>
                          <td className="px-3.5 py-3">
                            <div className="font-black uppercase text-slate-800 flex items-center gap-1.5">
                              <span>{p.payment_method.replace("_", " ")}</span>
                              {p.cheque_number && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-900 text-[10px]">
                                  #{p.cheque_number}
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {p.cheque_bank || p.reference_no || "—"}
                              {p.cheque_branch ? ` (${p.cheque_branch})` : ""}
                              {p.cheque_date ? ` · Due: ${formatDate(p.cheque_date)}` : ""}
                            </div>
                          </td>
                          <td className="px-3.5 py-3 text-right font-bold text-emerald-700 tabular-nums">
                            {formatExactPrice(p.net_paid)}
                          </td>
                          <td className="px-3.5 py-3 text-right font-bold text-purple-700 tabular-nums">
                            {p.wht_amount > 0 ? (
                              <div>
                                <div>{formatExactPrice(p.wht_amount)}</div>
                                <div className="text-[9px] text-slate-400">{p.wht_rate}%</div>
                              </div>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="px-3.5 py-3 text-right font-black text-slate-900 tabular-nums">
                            {formatExactPrice(p.gross_settled)}
                          </td>
                          <td className="px-3.5 py-3 text-center">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${stBadge.cls}`}>
                              {stBadge.label}
                            </span>
                            {p.cheque_cleared_date && p.cheque_status === "cleared" && (
                              <div className="text-[9px] text-slate-400 mt-0.5">{formatDate(p.cheque_cleared_date)}</div>
                            )}
                          </td>
                          <td className="px-3.5 py-3 text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1">
                              {isCheque && ["issued", "pdc"].includes(p.cheque_status) && (
                                <button
                                  type="button"
                                  onClick={() => handleChequeTransition(p, "presented")}
                                  className="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[10px] font-bold"
                                >
                                  Presented
                                </button>
                              )}
                              {isCheque && ["issued", "pdc", "presented"].includes(p.cheque_status) && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleChequeTransition(p, "cleared")}
                                    className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold"
                                  >
                                    Clear
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleChequeTransition(p, "bounced")}
                                    className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[10px] font-bold"
                                    title="Mark Bounced & Restore Payable Balance"
                                  >
                                    Bounced
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => printSupplierPaymentVoucherA4(p)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 text-[10px] font-bold"
                              >
                                <Printer className="w-3 h-3" /> Voucher
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeletePayment(p)}
                                className="p-1.5 rounded-lg border border-slate-200 hover:bg-rose-50 text-rose-600"
                                title="Delete / Reverse Payment"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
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

          {/* TAB 3: KRA WITHHOLDING TAX TRACKER */}
          {activeTab === "wht" && (
            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-slate-500">
                  <tr>
                    <th className="px-3.5 py-3">Date / Voucher</th>
                    <th className="px-3.5 py-3">Supplier &amp; KRA PIN</th>
                    <th className="px-3.5 py-3">Invoice / Bill</th>
                    <th className="px-3.5 py-3">WHT Rule &amp; Rate</th>
                    <th className="px-3.5 py-3 text-right">Gross Settled</th>
                    <th className="px-3.5 py-3 text-right">WHT Held (KES)</th>
                    <th className="px-3.5 py-3">iTax Cert / PRN</th>
                    <th className="px-3.5 py-3 text-center">Status</th>
                    <th className="px-3.5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {pagedWhtRows.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-12 text-center text-slate-400">
                        No Withholding Tax (WHT / WH-VAT) entries recorded yet.
                      </td>
                    </tr>
                  ) : (
                    pagedWhtRows.map((p) => {
                      const kraPin = supplierKraMap.get(p.supplier_name.trim().toLowerCase()) || "No KRA PIN"
                      const isRemitted = p.wht_status === "remitted_kra"
                      return (
                        <tr key={p.payment_id} className="hover:bg-purple-50/20 transition">
                          <td className="px-3.5 py-3">
                            <div className="font-bold text-slate-900">{formatDate(p.payment_date)}</div>
                            <div className="text-[10px] text-slate-500">{p.payment_code}</div>
                          </td>
                          <td className="px-3.5 py-3">
                            <div className="font-black text-slate-900">{p.supplier_name}</div>
                            <div className="text-[10px] font-bold text-slate-500">{kraPin}</div>
                          </td>
                          <td className="px-3.5 py-3 font-semibold text-blue-700">
                            {p.invoice_no || p.refill_code || "On Account"}
                          </td>
                          <td className="px-3.5 py-3">
                            <div className="font-bold text-slate-800 uppercase">{p.wht_basis.replace(/_/g, " ")}</div>
                            <div className="text-[10px] text-purple-700 font-bold">{p.wht_rate}% Effective</div>
                          </td>
                          <td className="px-3.5 py-3 text-right font-bold text-slate-900 tabular-nums">
                            {formatExactPrice(p.gross_settled)}
                          </td>
                          <td className="px-3.5 py-3 text-right font-black text-purple-800 tabular-nums">
                            {formatExactPrice(p.wht_amount)}
                          </td>
                          <td className="px-3.5 py-3">
                            {p.wht_cert_no || p.wht_prn ? (
                              <div>
                                <div className="font-bold text-slate-800">{p.wht_cert_no || "—"}</div>
                                <div className="text-[10px] text-slate-500">PRN: {p.wht_prn || "—"}</div>
                              </div>
                            ) : (
                              <span className="text-slate-400">Pending iTax Filing</span>
                            )}
                          </td>
                          <td className="px-3.5 py-3 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                                isRemitted
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : "bg-purple-50 text-purple-800 border-purple-200"
                              }`}
                            >
                              {isRemitted ? "Remitted to KRA" : "Held Pending iTax"}
                            </span>
                          </td>
                          <td className="px-3.5 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => setRemitTargetPayment(p)}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold ${
                                isRemitted
                                  ? "border border-slate-200 hover:bg-slate-100 text-slate-700"
                                  : "bg-purple-600 hover:bg-purple-700 text-white"
                              }`}
                            >
                              {isRemitted ? "Update Cert" : "Remit to KRA"}
                            </button>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB 4: SUPPLIER BALANCE ROLLUPS */}
          {activeTab === "accounts" && (
            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-slate-500">
                  <tr>
                    <th className="px-3.5 py-3">Supplier &amp; Code</th>
                    <th className="px-3.5 py-3 text-right">Refills / Liters</th>
                    <th className="px-3.5 py-3 text-right">Total Billed</th>
                    <th className="px-3.5 py-3 text-right">Paid (Cash/Chq)</th>
                    <th className="px-3.5 py-3 text-right">KRA WHT</th>
                    <th className="px-3.5 py-3 text-right">Pending Cheques</th>
                    <th className="px-3.5 py-3 text-right">Net Balance Due</th>
                    <th className="px-3.5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {pagedAccounts.map((acc) => (
                    <tr key={acc.key} className="hover:bg-blue-50/30 transition">
                      <td className="px-3.5 py-3">
                        <div className="font-black text-slate-900">{acc.supplier.supplier_name}</div>
                        <div className="text-[10px] text-slate-500">
                          {acc.supplier.supplier_code}
                          {acc.supplier.kra_pin ? ` · KRA: ${acc.supplier.kra_pin}` : ""}
                        </div>
                      </td>
                      <td className="px-3.5 py-3 text-right font-bold tabular-nums">
                        {acc.refillCount} ({acc.totalLitersSupplied.toLocaleString()} L)
                      </td>
                      <td className="px-3.5 py-3 text-right font-bold tabular-nums">
                        {formatExactPrice(acc.totalBilledValue + acc.openingBalance)}
                      </td>
                      <td className="px-3.5 py-3 text-right font-bold text-emerald-700 tabular-nums">
                        {formatExactPrice(acc.totalCashChequePaid)}
                      </td>
                      <td className="px-3.5 py-3 text-right font-bold text-purple-700 tabular-nums">
                        {acc.totalWhtWithheld > 0 ? formatExactPrice(acc.totalWhtWithheld) : "—"}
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
                            onClick={() => handleOpenPayModal(acc.supplier.supplier_name)}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold"
                          >
                            Pay / Cheque
                          </button>
                          <button
                            type="button"
                            onClick={() => setStatementAccount(acc)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 text-[11px] font-bold"
                          >
                            Statement
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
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
            pageSizeOptions={[15, 30, 50, 100]}
            itemLabel={
              activeTab === "bills"
                ? "payable bills"
                : activeTab === "cheques"
                ? "vouchers"
                : activeTab === "wht"
                ? "WHT entries"
                : "suppliers"
            }
          />
        </div>
      </div>

      {/* Modals */}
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

      <DirectSupplierInvoiceModal
        open={directInvoiceOpen}
        accounts={ledger.accounts}
        stations={stations}
        initialSupplierName={supplierFilter !== "all" ? supplierFilter : null}
        onSave={handleSaveDirectInvoice}
        onClose={() => setDirectInvoiceOpen(false)}
      />

      <RemitWhtModal
        open={Boolean(remitTargetPayment)}
        payment={remitTargetPayment}
        onConfirm={handleRemitWht}
        onClose={() => setRemitTargetPayment(null)}
      />

      <SupplierStatementModal
        open={Boolean(statementAccount)}
        account={
          statementAccount
            ? ledger.accounts.find((a) => a.key === statementAccount.key) || statementAccount
            : null
        }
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
    </DashboardLayout>
  )
}
