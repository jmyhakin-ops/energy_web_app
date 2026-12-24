"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  Building2,
  CheckCircle2,
  Copy,
  CreditCard,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Landmark,
  Layers,
  Plus,
  Printer,
  RefreshCw,
  Scissors,
  Search,
  ShieldCheck,
  Trash2,
  Truck,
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
import {
  ChequeVault3DIcon,
  KraTaxShield3DIcon,
  SplitInvoice3DIcon,
  SupplierTower3DIcon,
  AlphaPlusWaveSvg,
} from "@/components/suppliers/supplier-icons"

const BILL_STATUS_STYLE: Record<PayableBillItem["status"], { label: string; dot: string; cls: string }> = {
  paid: { label: "Paid", dot: "bg-emerald-500", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  part_paid: { label: "Part Paid", dot: "bg-amber-500", cls: "bg-amber-50 text-amber-800 border-amber-200" },
  wht_only_left: { label: "WHT Only Left", dot: "bg-purple-500", cls: "bg-purple-50 text-purple-800 border-purple-200" },
  unpaid: { label: "Unpaid", dot: "bg-rose-500", cls: "bg-rose-50 text-rose-700 border-rose-200" },
}

const CHEQUE_STATUS_STYLE: Record<ChequeStatusType, { label: string; dot: string; cls: string }> = {
  cleared: { label: "Cleared", dot: "bg-emerald-500", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  presented: { label: "Presented", dot: "bg-blue-500", cls: "bg-blue-50 text-blue-700 border-blue-200" },
  issued: { label: "Issued", dot: "bg-amber-500", cls: "bg-amber-50 text-amber-800 border-amber-200" },
  pdc: { label: "PDC (Post-Dated)", dot: "bg-indigo-500", cls: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  bounced: { label: "Bounced", dot: "bg-rose-500", cls: "bg-rose-50 text-rose-700 border-rose-200" },
  na: { label: "Settled", dot: "bg-emerald-500", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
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
  const [activeSchema, setActiveSchema] = useState("public")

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
      `${res.created.length} invoices saved for ${params.refill.refill_code}.`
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
      if (
        !confirm(
          `Mark Cheque #${payment.cheque_number || payment.payment_code} as BOUNCED? This restores ${formatExactPrice(payment.gross_settled)} to ${payment.supplier_name}'s payable balance.`
        )
      ) {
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
          ? `Supplier balance restored by ${formatExactPrice(payment.gross_settled)}.`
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
    if (!confirm(`Delete invoice ${bill.invoiceNo}?`)) return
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
                    Alpha<span className="text-[#2563EB]">Plus</span> Supplier Payments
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
                    >
                      <Copy className="w-3 h-3" /> Copy SQL
                    </button>
                  )}
                </div>
                <p className="text-xs text-slate-600 font-medium">
                  Break large fuel purchases into split invoices, pay via multi-PDC cheques, and track KRA WHT / WH-VAT settlements.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setDirectInvoiceOpen(true)}
                className="px-3.5 py-2 rounded-full bg-[#F8FBFF] hover:bg-[#EFF6FF] text-[#0A224E] border border-[#BFDBFE] text-xs font-extrabold inline-flex items-center gap-1.5 transition"
              >
                <Plus className="w-3.5 h-3.5 text-[#1D4ED8]" /> Add Bill
              </button>
              <button
                type="button"
                onClick={() => handleOpenPayModal()}
                className="px-4 py-2 rounded-full bg-gradient-to-r from-[#042254] via-[#0B46A2] to-[#042254] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-md hover:opacity-95"
              >
                <CreditCard className="w-3.5 h-3.5 text-emerald-300" /> + Pay / Cheque / WHT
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
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
              {[
                {
                  id: "bills" as const,
                  label: `Bills & Split Invoices (${filteredBills.length})`,
                  sub: `${ledger.allBills.filter((b) => b.remainingBalance > 0.01).length} Open · Break loads`,
                  icon: <FileText className="w-4 h-4" />,
                },
                {
                  id: "cheques" as const,
                  label: `Cheques & Vouchers (${filteredPayments.length})`,
                  sub: `${kpis.pendingChequesCount} PDC/Pending clearing`,
                  icon: <Landmark className="w-4 h-4" />,
                },
                {
                  id: "wht" as const,
                  label: `KRA Withholding Tax (${filteredWhtRows.length})`,
                  sub: `Pending iTax: ${formatCurrency(kpis.whtPending)}`,
                  icon: <FileCheck2 className="w-4 h-4" />,
                },
                {
                  id: "accounts" as const,
                  label: `Supplier Balances (${filteredAccounts.length})`,
                  sub: `Total Due: ${formatCurrency(kpis.totalRemaining)}`,
                  icon: <Building2 className="w-4 h-4" />,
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

          {/* Quick Links, Exports & Filters Strip */}
          <div className="relative z-10 px-4 sm:px-6 pb-5 pt-2.5 border-t border-blue-50 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Link
                href="/dashboard/suppliers"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#EFF6FF] hover:bg-blue-100 text-[#1D4ED8] border border-[#BFDBFE] text-xs font-extrabold transition"
              >
                <Building2 className="w-3.5 h-3.5" /> Suppliers Master
              </Link>
              <Link
                href="/dashboard/refills"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F8FBFF] hover:bg-[#EFF6FF] text-[#0A224E] border border-[#BFDBFE] text-xs font-extrabold transition"
              >
                <Truck className="w-3.5 h-3.5 text-[#1D4ED8]" /> Tanker Refills
              </Link>
              <button
                type="button"
                onClick={() => exportChequesAndPaymentsCsv(filteredPayments)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#ECFDF5] hover:bg-emerald-100 text-[#15803D] border border-[#86EFAC] text-xs font-extrabold transition"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> Cheques CSV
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
                  placeholder="Search invoice, cheque #, PRN..."
                  className="pl-8 pr-3 py-1.5 rounded-full border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-semibold text-[#0A224E] placeholder-slate-400 focus:bg-white focus:border-[#2563EB] outline-none w-52 sm:w-56"
                />
              </div>

              <select
                value={supplierFilter}
                onChange={(e) => setSupplierFilter(e.target.value)}
                className="px-3 py-1.5 rounded-full border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-bold text-[#0A224E] outline-none max-w-[175px]"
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
                    <option value="wht_only_left">WHT Only Left</option>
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

              {activeTab === "cheques" && (
                <>
                  <select
                    value={methodFilter}
                    onChange={(e) => setMethodFilter(e.target.value as typeof methodFilter)}
                    className="px-3 py-1.5 rounded-full border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-bold text-[#0A224E] outline-none"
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
                    className="px-3 py-1.5 rounded-full border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-bold text-[#0A224E] outline-none"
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
                  className="px-3 py-1.5 rounded-full border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-bold text-[#0A224E] outline-none"
                >
                  <option value="all">All WHT Entries</option>
                  <option value="withheld">Withheld (Pending iTax)</option>
                  <option value="remitted_kra">Remitted to KRA</option>
                </select>
              )}

              {(searchQuery || supplierFilter !== "all" || billStatusFilter !== "all") && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("")
                    setSupplierFilter("all")
                    setBillStatusFilter("all")
                    setMethodFilter("all")
                    setChequeStatusFilter("all")
                    setWhtStatusFilter("all")
                  }}
                  className="px-2.5 py-1.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1"
                >
                  <X className="w-3 h-3" /> Reset
                </button>
              )}
            </div>
          </div>

          <div className="absolute inset-x-0 bottom-0">
            <AlphaPlusWaveSvg heightClass="h-3.5" gradId="paymentsHeroWave" />
          </div>
        </div>

        {/* 2. 4x ULTRA HERO KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          <UltraHeroCard
            variant="blue"
            icon={<SplitInvoice3DIcon className="w-5 h-5" />}
            label="Payables Billed vs Open Balance"
            value={formatCurrency(kpis.totalRemaining)}
            badge={`${ledger.allBills.filter((b) => b.remainingBalance > 0.01).length} UNPAID`}
            sublabel={`Total Billed: ${formatCurrency(kpis.totalBilled)}`}
            trendSeries={outflowChart.map((d) => d.Paid + d.PendingCheque)}
            onClick={() => setActiveTab("bills")}
          />
          <UltraHeroCard
            variant="emerald"
            icon={<CheckCircle2 className="w-5 h-5" />}
            label="Cleared Cash, EFT & Settlements"
            value={formatCurrency(kpis.totalClearedCash)}
            badge={`${payments.length} VOUCHERS`}
            sublabel={`Gross Settled: ${formatCurrency(kpis.totalSettledGross)}`}
            trendSeries={outflowChart.map((d) => d.Paid)}
            onClick={() => setActiveTab("cheques")}
          />
          <UltraHeroCard
            variant={kpis.bouncedCount > 0 ? "rose" : "amber"}
            icon={<ChequeVault3DIcon className="w-5 h-5" />}
            label="Pending / PDC Cheques Out"
            value={formatCurrency(kpis.pendingChequesAmount)}
            badge={`${kpis.pendingChequesCount} UNCLEARED`}
            sublabel={kpis.bouncedCount > 0 ? `ALERT: ${kpis.bouncedCount} bounced cheque(s)!` : "Click to clear or mark presented"}
            trendSeries={outflowChart.map((d) => d.PendingCheque)}
            onClick={() => setActiveTab("cheques")}
          />
          <UltraHeroCard
            variant="purple"
            icon={<KraTaxShield3DIcon className="w-5 h-5" />}
            label="KRA WHT Held Pending iTax"
            value={formatCurrency(kpis.whtPending)}
            badge={`${kpis.whtRowsCount} WHT`}
            sublabel={`Remitted: ${formatCurrency(kpis.whtRemitted)} · Total: ${formatCurrency(kpis.whtTotal)}`}
            trendSeries={outflowChart.map((d) => d.WHT)}
            onClick={() => setActiveTab("wht")}
          />
        </div>

        {/* 3. OUTFLOW ANALYTICS + LARGE PURCHASE SPLIT WORKFLOW */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-7 bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_8px_30px_rgba(15,40,90,0.06)] p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-sm font-black text-slate-900">Supplier Cash Outflows · Cleared vs PDC vs KRA WHT</h2>
                <p className="text-[11px] text-slate-500">Latest 10 settlement dates (bounced cheques automatically excluded)</p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black">
                LIVE LEDGER
              </span>
            </div>
            {outflowChart.length === 0 ? (
              <div className="h-[205px] flex items-center justify-center text-xs text-slate-400">
                Record a cheque, EFT, or WHT tranche to visualize settlement velocity.
              </div>
            ) : (
              <div className="h-[210px] w-full">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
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

          <div className="xl:col-span-5 bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_8px_30px_rgba(15,40,90,0.06)] p-5 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-black text-slate-900">Splitting Large Loads &amp; Staggered WHT</h2>
                <p className="text-[11px] text-slate-600 mt-1">
                  For example a refill of <span className="font-black text-slate-900">KES 5,269,933.30</span> paid in parts across dates:
                </p>
              </div>
              <div
                className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 shadow-md"
                style={{ background: "linear-gradient(135deg, #071b45 0%, #2563eb 100%)" }}
              >
                <SupplierTower3DIcon className="w-5 h-5" />
              </div>
            </div>

            <div className="space-y-2 text-[11px] text-slate-600">
              <div className="p-2.5 rounded-2xl bg-[#f4f8ff] border border-blue-200/70">
                <strong className="text-blue-800">1. Break into Invoices:</strong> Click <em>Split Invoices</em> on any refill to create Principal &amp; VAT/WHT invoices with zero double-counting.
              </div>
              <div className="p-2.5 rounded-2xl bg-[#ecfdf5] border border-emerald-200/70">
                <strong className="text-emerald-800">2. Multi-Cheque / PDC + WHT:</strong> Issue split cheques across due dates, withhold 2%/3%/5% WHT, or pay remaining tax slivers later via <em>WHT Cert Only</em>.
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setActiveTab("bills")
                  setBillStatusFilter("unpaid")
                }}
                className="text-rose-700 border-rose-200"
              >
                Unpaid ({ledger.allBills.filter((b) => b.status === "unpaid").length})
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setActiveTab("cheques")
                  setChequeStatusFilter("pdc")
                }}
                className="text-amber-800 border-amber-200"
              >
                PDC Cheques ({payments.filter((p) => p.cheque_status === "pdc").length})
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setActiveTab("wht")
                  setWhtStatusFilter("withheld")
                }}
                className="text-purple-800 border-purple-200"
              >
                WHT Due ({payments.filter((p) => p.wht_amount > 0 && p.wht_status === "withheld" && p.cheque_status !== "bounced").length})
              </Button>
            </div>
          </div>
        </div>

        {/* 4. EXECUTIVE TABLES & LEDGER */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_8px_32px_rgba(15,40,90,0.08)] overflow-hidden">
          {/* TAB 1: BILLS & SPLIT INVOICES */}
          {activeTab === "bills" && (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1060px] text-xs text-left">
                <thead>
                  <tr
                    className="text-white text-[11px] font-bold uppercase tracking-wider"
                    style={{ background: "linear-gradient(135deg, #071b45 0%, #0d2b6b 55%, #1d4ed8 100%)" }}
                  >
                    <th className="px-4 py-3.5">Date / Station</th>
                    <th className="px-4 py-3.5">Supplier &amp; Invoice / Refill</th>
                    <th className="px-4 py-3.5">Details / Liters</th>
                    <th className="px-4 py-3.5 text-right">Gross Bill</th>
                    <th className="px-4 py-3.5 text-right">Paid Cash/Chq</th>
                    <th className="px-4 py-3.5 text-right">WHT Held</th>
                    <th className="px-4 py-3.5 text-right">Pending Chq</th>
                    <th className="px-4 py-3.5 text-right">Balance Due</th>
                    <th className="px-4 py-3.5 text-center">Status</th>
                    <th className="px-4 py-3.5 text-right">Actions</th>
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
                        <tr key={b.billKey} className="hover:bg-blue-50/40 transition">
                          <td className="px-4 py-3.5">
                            <div className="font-bold text-slate-900">{formatDate(b.billDate)}</div>
                            <div className="text-[10px] text-slate-500">{b.stationName}</div>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="font-black text-slate-900">{b.supplierName}</div>
                            <div className="text-[10px] font-bold text-blue-700 flex flex-wrap items-center gap-1 mt-0.5">
                              <span>{b.invoiceNo}</span>
                              {b.kind === "invoice" && b.refillCode && (
                                <span className="px-1.5 py-0.2 rounded-full bg-blue-50 border border-blue-200 text-blue-700">
                                  Split of {b.refillCode}
                                </span>
                              )}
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
                          <td className="px-4 py-3.5 text-right font-mono font-bold text-amber-700 tabular-nums">
                            {b.chequesPendingAmount > 0 ? formatExactPrice(b.chequesPendingAmount) : "—"}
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
                                <Button variant="outline" size="sm" onClick={() => handleOpenSplitForRefill(b.refillId)}>
                                  <Scissors className="w-3 h-3" /> Split Invoices
                                </Button>
                              )}
                              {b.remainingBalance > 0.01 && (
                                <Button variant="aurora" size="sm" onClick={() => handleOpenPayModal(b.supplierName, b)}>
                                  <CreditCard className="w-3 h-3" /> Pay
                                </Button>
                              )}
                              {b.kind === "invoice" && b.invoiceId && b.grossSettled === 0 && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSplitInvoice(b)}
                                  className="p-2 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 transition"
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
                <tfoot>
                  <tr className="bg-gradient-to-r from-[#eff6ff] via-[#f0fdf4] to-[#fffbeb] border-t-2 border-blue-200/80 text-xs font-black">
                    <td colSpan={3} className="px-4 py-3 text-slate-800">
                      FILTERED BILLS TOTALS ({filteredBills.length} bills)
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-900">
                      {formatExactPrice(filteredBills.reduce((s, b) => s + b.grossAmount, 0))}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-emerald-700">
                      {formatExactPrice(filteredBills.reduce((s, b) => s + b.netCashPaid, 0))}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-purple-700">
                      {formatExactPrice(filteredBills.reduce((s, b) => s + b.whtWithheld, 0))}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-amber-700">
                      {formatExactPrice(filteredBills.reduce((s, b) => s + b.chequesPendingAmount, 0))}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-rose-700">
                      {formatExactPrice(filteredBills.reduce((s, b) => s + b.remainingBalance, 0))}
                    </td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}

          {/* TAB 2: CHEQUE REGISTER & PAYMENT VOUCHERS */}
          {activeTab === "cheques" && (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1020px] text-xs text-left">
                <thead>
                  <tr
                    className="text-white text-[11px] font-bold uppercase tracking-wider"
                    style={{ background: "linear-gradient(135deg, #071b45 0%, #0d2b6b 55%, #1d4ed8 100%)" }}
                  >
                    <th className="px-4 py-3.5">Date &amp; Voucher</th>
                    <th className="px-4 py-3.5">Supplier &amp; Bill</th>
                    <th className="px-4 py-3.5">Method / Cheque # / Bank / PDC Date</th>
                    <th className="px-4 py-3.5 text-right">Net Paid</th>
                    <th className="px-4 py-3.5 text-right">WHT Held</th>
                    <th className="px-4 py-3.5 text-right">Gross Settled</th>
                    <th className="px-4 py-3.5 text-center">Cheque Status</th>
                    <th className="px-4 py-3.5 text-right">Cheque Clearing &amp; Voucher</th>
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
                        <tr key={p.payment_id} className="hover:bg-blue-50/40 transition">
                          <td className="px-4 py-3.5">
                            <div className="font-bold text-slate-900">{formatDate(p.payment_date)}</div>
                            <div className="text-[10px] text-slate-500">{p.payment_code}</div>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="font-black text-slate-900">{p.supplier_name}</div>
                            <div className="text-[10px] text-blue-700 font-semibold">{p.invoice_no || p.refill_code || "On Account"}</div>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="font-black uppercase text-slate-800 flex items-center gap-1.5">
                              <span>{p.payment_method.replace("_", " ")}</span>
                              {p.cheque_number && (
                                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-900 text-[10px]">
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
                          <td className="px-4 py-3.5 text-right font-mono font-bold text-emerald-700 tabular-nums">
                            {formatExactPrice(p.net_paid)}
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono font-bold text-purple-700 tabular-nums">
                            {p.wht_amount > 0 ? (
                              <div>
                                <div>{formatExactPrice(p.wht_amount)}</div>
                                <div className="text-[9px] text-slate-400">{p.wht_rate}%</div>
                              </div>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono font-black text-slate-900 tabular-nums">
                            {formatExactPrice(p.gross_settled)}
                          </td>
                          <td className="px-4 py-3.5 text-center">
                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black border ${stBadge.cls}`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${stBadge.dot}`} />
                              {stBadge.label}
                            </span>
                            {p.cheque_cleared_date && p.cheque_status === "cleared" && (
                              <div className="text-[9px] text-slate-400 mt-0.5">{formatDate(p.cheque_cleared_date)}</div>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              {isCheque && ["issued", "pdc"].includes(p.cheque_status) && (
                                <Button size="sm" variant="outline" onClick={() => handleChequeTransition(p, "presented")} className="text-blue-700 border-blue-200">
                                  Presented
                                </Button>
                              )}
                              {isCheque && ["issued", "pdc", "presented"].includes(p.cheque_status) && (
                                <>
                                  <Button size="sm" variant="success" onClick={() => handleChequeTransition(p, "cleared")}>
                                    Clear
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="destructive"
                                    onClick={() => handleChequeTransition(p, "bounced")}
                                    title="Mark Bounced & Restore Payable Balance"
                                  >
                                    Bounced
                                  </Button>
                                </>
                              )}
                              <Button size="sm" variant="outline" onClick={() => printSupplierPaymentVoucherA4(p)}>
                                <Printer className="w-3 h-3" /> Voucher
                              </Button>
                              <button
                                type="button"
                                onClick={() => handleDeletePayment(p)}
                                className="p-2 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 transition"
                                title="Delete / Reverse Payment"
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
            </div>
          )}

          {/* TAB 3: KRA WITHHOLDING TAX */}
          {activeTab === "wht" && (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px] text-xs text-left">
                <thead>
                  <tr
                    className="text-white text-[11px] font-bold uppercase tracking-wider"
                    style={{ background: "linear-gradient(135deg, #4c1d95 0%, #6d28d9 55%, #1d4ed8 100%)" }}
                  >
                    <th className="px-4 py-3.5">Date / Voucher</th>
                    <th className="px-4 py-3.5">Supplier &amp; KRA PIN</th>
                    <th className="px-4 py-3.5">Invoice / Bill</th>
                    <th className="px-4 py-3.5">WHT Rule &amp; Rate</th>
                    <th className="px-4 py-3.5 text-right">Gross Settled</th>
                    <th className="px-4 py-3.5 text-right">WHT Held (KES)</th>
                    <th className="px-4 py-3.5">iTax Cert / PRN</th>
                    <th className="px-4 py-3.5 text-center">Status</th>
                    <th className="px-4 py-3.5 text-right">Action</th>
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
                        <tr key={p.payment_id} className="hover:bg-purple-50/30 transition">
                          <td className="px-4 py-3.5">
                            <div className="font-bold text-slate-900">{formatDate(p.payment_date)}</div>
                            <div className="text-[10px] text-slate-500">{p.payment_code}</div>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="font-black text-slate-900">{p.supplier_name}</div>
                            <div className="text-[10px] font-bold text-slate-500">{kraPin}</div>
                          </td>
                          <td className="px-4 py-3.5 font-semibold text-blue-700">
                            {p.invoice_no || p.refill_code || "On Account"}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="font-bold text-slate-800 uppercase">{p.wht_basis.replace(/_/g, " ")}</div>
                            <div className="text-[10px] text-purple-700 font-bold">{p.wht_rate}% Effective</div>
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono font-bold text-slate-900 tabular-nums">
                            {formatExactPrice(p.gross_settled)}
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono font-black text-purple-800 tabular-nums">
                            {formatExactPrice(p.wht_amount)}
                          </td>
                          <td className="px-4 py-3.5">
                            {p.wht_cert_no || p.wht_prn ? (
                              <div>
                                <div className="font-bold text-slate-800">{p.wht_cert_no || "—"}</div>
                                <div className="text-[10px] text-slate-500">PRN: {p.wht_prn || "—"}</div>
                              </div>
                            ) : (
                              <span className="text-slate-400">Pending iTax Filing</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-center">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${
                                isRemitted
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : "bg-purple-50 text-purple-800 border-purple-200"
                              }`}
                            >
                              {isRemitted ? "Remitted to KRA" : "Held Pending iTax"}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <Button
                              size="sm"
                              variant={isRemitted ? "outline" : "default"}
                              onClick={() => setRemitTargetPayment(p)}
                            >
                              {isRemitted ? "Update Cert" : "Remit to KRA"}
                            </Button>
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
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] text-xs text-left">
                <thead>
                  <tr
                    className="text-white text-[11px] font-bold uppercase tracking-wider"
                    style={{ background: "linear-gradient(135deg, #071b45 0%, #0d2b6b 55%, #1d4ed8 100%)" }}
                  >
                    <th className="px-4 py-3.5">Supplier &amp; Code</th>
                    <th className="px-4 py-3.5 text-right">Refills / Liters</th>
                    <th className="px-4 py-3.5 text-right">Total Billed</th>
                    <th className="px-4 py-3.5 text-right">Paid Cash/Chq</th>
                    <th className="px-4 py-3.5 text-right">KRA WHT</th>
                    <th className="px-4 py-3.5 text-right">Pending Cheques</th>
                    <th className="px-4 py-3.5 text-right">Net Balance Due</th>
                    <th className="px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {pagedAccounts.map((acc) => (
                    <tr key={acc.key} className="hover:bg-blue-50/40 transition">
                      <td className="px-4 py-3.5">
                        <div className="font-black text-slate-900">{acc.supplier.supplier_name}</div>
                        <div className="text-[10px] text-slate-500">
                          {acc.supplier.supplier_code}
                          {acc.supplier.kra_pin ? ` · KRA: ${acc.supplier.kra_pin}` : ""}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-bold tabular-nums">
                        {acc.refillCount} ({acc.totalLitersSupplied.toLocaleString()} L)
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-bold tabular-nums">
                        {formatExactPrice(acc.totalBilledValue + acc.openingBalance)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-bold text-emerald-700 tabular-nums">
                        {formatExactPrice(acc.totalCashChequePaid)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-bold text-purple-700 tabular-nums">
                        {acc.totalWhtWithheld > 0 ? formatExactPrice(acc.totalWhtWithheld) : "—"}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-bold text-amber-700 tabular-nums">
                        {acc.totalPendingCheques > 0 ? formatExactPrice(acc.totalPendingCheques) : "—"}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-black text-rose-700 tabular-nums">
                        {formatExactPrice(acc.outstandingBalance)}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button size="sm" variant="aurora" onClick={() => handleOpenPayModal(acc.supplier.supplier_name)}>
                            Pay / Cheque
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => setStatementAccount(acc)}>
                            Statement
                          </Button>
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
