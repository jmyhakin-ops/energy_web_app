"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  Building2,
  Calendar,
  CheckCircle2,
  FileSpreadsheet,
  Filter,
  HandCoins,
  Landmark,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  TrendingUp,
  Wallet,
} from "lucide-react"
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { UltraHeroCard } from "@/components/ui/ultra-hero-card"
import { UltraPagination } from "@/components/ui/ultra-pagination"
import { toast } from "@/components/ui/toast"
import { loadTaxConfig } from "@/lib/tax-settings"
import { formatCurrency, formatDateTime, getErrorMessage } from "@/lib/utils"
import { supabase, isSupabaseConfigured, getActiveDbSchema } from "@/lib/supabase"
import {
  type BankDepositRecord,
  type BankingExpenseRow,
  type BankingNonFuelSaleRow,
  type BankingPumpShiftRow,
  type BankingSaleRow,
  type CreateBankDepositInput,
  type DebtorPaymentForBank,
  buildBankAccountSummaries,
  computeCashAndBankReconciliation,
  deleteBankDeposit,
  fetchBankDeposits,
  insertBankDeposit,
  reconcileBankDeposit,
  toEatDateKey,
} from "@/lib/cash-drops-banking"
import {
  type MinimalStationRef,
  ReconcileBankModal,
  RecordBankDepositModal,
} from "@/components/banking/banking-modals"
import {
  exportSuperReconciliationExcel,
  printSuperReconciliationReport,
} from "@/lib/banking-reconciliation-export"

type BankingTab = "reconciliation" | "deposits" | "debtors" | "mpesa-sweeps"
type PeriodPreset = "today" | "7d" | "30d" | "month" | "all"

function getEatTodayIso(): string {
  const eatMs = Date.now() + 3 * 3600 * 1000
  return new Date(eatMs).toISOString().slice(0, 10)
}

function addDaysIso(dateIso: string, delta: number): string {
  const d = new Date(`${dateIso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + delta)
  return d.toISOString().slice(0, 10)
}

export default function ManagerOfficeBankingPage() {
  const activeSchema = useMemo(() => getActiveDbSchema(), [])
  const todayIso = useMemo(() => getEatTodayIso(), [])

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [tableMissing, setTableMissing] = useState(false)
  const [activeTab, setActiveTab] = useState<BankingTab>("reconciliation")

  const [preset, setPreset] = useState<PeriodPreset>("30d")
  const [fromDate, setFromDate] = useState<string>(() => addDaysIso(getEatTodayIso(), -29))
  const [toDate, setToDate] = useState<string>(() => getEatTodayIso())
  const [stationFilter, setStationFilter] = useState<number | "all">("all")
  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState<string>("all")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  const [stations, setStations] = useState<MinimalStationRef[]>([])
  const [allPumpShifts, setAllPumpShifts] = useState<BankingPumpShiftRow[]>([])
  const [deposits, setDeposits] = useState<BankDepositRecord[]>([])
  const [fuelSales, setFuelSales] = useState<BankingSaleRow[]>([])
  const [lubeSales, setLubeSales] = useState<BankingNonFuelSaleRow[]>([])
  const [gasSales, setGasSales] = useState<BankingNonFuelSaleRow[]>([])
  const [debtorPayments, setDebtorPayments] = useState<DebtorPaymentForBank[]>([])
  const [expenses, setExpenses] = useState<BankingExpenseRow[]>([])
  const [mpesaC2bTotal, setMpesaC2bTotal] = useState(0)
  const [currentUser, setCurrentUser] = useState<{ id?: number; fullName?: string; username?: string } | null>(null)

  const [showDepositModal, setShowDepositModal] = useState(false)
  const [depositDefaultDate, setDepositDefaultDate] = useState<string>(todayIso)
  const [depositDefaultExpected, setDepositDefaultExpected] = useState<number>(0)
  const [depositDefaultDebtorCash, setDepositDefaultDebtorCash] = useState<number>(0)
  const [depositDefaultBank, setDepositDefaultBank] = useState<string>("KCB Bank Kenya")
  const [reconcileTarget, setReconcileTarget] = useState<BankDepositRecord | null>(null)

  useEffect(() => {
    try {
      const raw = localStorage.getItem("currentUser") || localStorage.getItem("user_session")
      if (raw) {
        const parsed = JSON.parse(raw)
        setCurrentUser({
          id: parsed.id ?? parsed.user_id,
          fullName: parsed.fullName || parsed.full_name,
          username: parsed.username,
        })
      }
    } catch {
      // Ignore storage error
    }
  }, [])

  const applyPreset = (next: PeriodPreset) => {
    setPreset(next)
    const today = getEatTodayIso()
    if (next === "today") {
      setFromDate(today)
      setToDate(today)
    } else if (next === "7d") {
      setFromDate(addDaysIso(today, -6))
      setToDate(today)
    } else if (next === "30d") {
      setFromDate(addDaysIso(today, -29))
      setToDate(today)
    } else if (next === "month") {
      setFromDate(`${today.slice(0, 7)}-01`)
      setToDate(today)
    } else {
      setFromDate("")
      setToDate("")
    }
  }

  const loadAllData = useCallback(async () => {
    if (!isSupabaseConfigured() || !supabase) {
      setLoading(false)
      return
    }
    setRefreshing(true)
    try {
      const client = supabase
      const [
        stationsRes,
        shiftsRes,
        fuelRes,
        lubeRes,
        gasRes,
        creditPayRes,
        creditCustRes,
        expRes,
        c2bRes,
        depositsRes,
      ] = await Promise.all([
        client.from("stations").select("station_id, station_name, station_code").eq("is_active", true).order("station_name"),
        client
          .from("pump_shifts")
          .select("pump_shift_id, attendant_id, station_id, pump_id, opening_time, closing_time, is_closed, cash_sales, actual_cash_collected, amount_received")
          .order("opening_time", { ascending: false })
          .limit(600),
        client
          .from("sales")
          .select("sale_id, station_id, attendant_id, pump_shift_id, amount, total_amount, payment_method, transaction_status, created_at, sale_time")
          .order("created_at", { ascending: false })
          .limit(3500),
        client.from("lubricant_sales").select("sale_id, station_id, attendant_id, total_amount, payment_method, created_at, sale_time").limit(1500),
        client.from("gas_sales").select("sale_id, station_id, attendant_id, total_amount, payment_method, created_at, sale_time").limit(1500),
        client
          .from("credit_payments")
          .select("credit_payment_id, credit_customer_id, amount, payment_method, reference_number, notes, received_by, created_at")
          .order("created_at", { ascending: false })
          .limit(1000),
        client.from("credit_customers").select("credit_customer_id, customer_name"),
        client.from("expenses").select("expense_id, station_id, amount, status, expense_date, created_at").limit(1000),
        client.from("c2b_transactions").select("amount").limit(2000),
        fetchBankDeposits({ limit: 500 }),
      ])

      const custMap = new Map<number, string>()
      ;(creditCustRes.data || []).forEach((c: { credit_customer_id: number; customer_name: string }) => {
        custMap.set(Number(c.credit_customer_id), c.customer_name)
      })

      const joinedPayments = ((creditPayRes.data || []) as DebtorPaymentForBank[]).map((p) => ({
        ...p,
        customer_name: custMap.get(Number(p.credit_customer_id)) || `Debtor #${p.credit_customer_id}`,
      }))

      setStations((stationsRes.data || []) as MinimalStationRef[])
      setAllPumpShifts((shiftsRes.data || []) as BankingPumpShiftRow[])
      setFuelSales((fuelRes.data || []) as BankingSaleRow[])
      setLubeSales(lubeRes.error ? [] : ((lubeRes.data || []) as BankingNonFuelSaleRow[]))
      setGasSales(gasRes.error ? [] : ((gasRes.data || []) as BankingNonFuelSaleRow[]))
      setDebtorPayments(creditPayRes.error ? [] : joinedPayments)
      setExpenses(expRes.error ? [] : ((expRes.data || []) as BankingExpenseRow[]))
      setMpesaC2bTotal(
        c2bRes.error
          ? 0
          : ((c2bRes.data || []) as Array<{ amount?: number }>).reduce((s, r) => s + Number(r.amount || 0), 0)
      )
      setDeposits(depositsRes.deposits)
      setTableMissing(depositsRes.tableMissing)
    } catch (err) {
      toast.error("Load Failed", getErrorMessage(err))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    loadAllData()
  }, [loadAllData])

  const selectedStationId = stationFilter === "all" ? null : stationFilter
  const stationLabel =
    selectedStationId != null
      ? stations.find((s) => s.station_id === selectedStationId)?.station_name || "Station"
      : "All Stations Enterprise"
  const companyDisplayName = useMemo(
    () =>
      loadTaxConfig().companyDisplayName ||
      stations.find((s) => s.station_id === selectedStationId)?.station_name ||
      stations[0]?.station_name ||
      stationLabel,
    [stations, selectedStationId, stationLabel]
  )

  // Office banking reconciles net office cash + debtor collections + M-Pesa sweeps against bank deposits & statements
  const summary = useMemo(
    () =>
      computeCashAndBankReconciliation({
        drops: [],
        deposits,
        fuelSales,
        lubeSales,
        gasSales,
        debtorPayments,
        expenses,
        pumpShifts: allPumpShifts,
        fromDate,
        toDate,
        stationId: selectedStationId,
      }),
    [deposits, fuelSales, lubeSales, gasSales, debtorPayments, expenses, allPumpShifts, fromDate, toDate, selectedStationId]
  )

  const filteredDeposits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return deposits.filter((dep) => {
      if (selectedStationId && dep.station_id && dep.station_id !== selectedStationId) return false
      const dk = String(dep.deposit_date || toEatDateKey(dep.created_at)).slice(0, 10)
      if (fromDate && dk < fromDate) return false
      if (toDate && dk > toDate) return false
      if (statusFilter !== "all" && dep.reconciliation_status !== statusFilter) return false
      if (q) {
        const hay = `${dep.deposit_code || ""} ${dep.bank_name} ${dep.account_number || ""} ${dep.bank_slip_ref || ""} ${dep.deposited_by_name || ""} ${dep.notes || ""}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [deposits, selectedStationId, fromDate, toDate, statusFilter, searchQuery])

  const filteredDebtors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return debtorPayments.filter((p) => {
      const dk = toEatDateKey(p.created_at)
      if (fromDate && dk < fromDate) return false
      if (toDate && dk > toDate) return false
      if (q) {
        const hay = `${p.customer_name || ""} ${p.payment_method} ${p.reference_number || ""} ${p.received_by || ""}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [debtorPayments, fromDate, toDate, searchQuery])

  const mpesaSweepDeposits = useMemo(
    () => filteredDeposits.filter((d) => d.source_type === "mpesa_sweep"),
    [filteredDeposits]
  )
  const totalMpesaSwept = useMemo(
    () => mpesaSweepDeposits.reduce((s, d) => s + Number(d.deposited_amount || 0), 0),
    [mpesaSweepDeposits]
  )

  const bankAccountCards = useMemo(() => buildBankAccountSummaries(filteredDeposits), [filteredDeposits])

  useEffect(() => {
    setPage(1)
  }, [activeTab, fromDate, toDate, selectedStationId, searchQuery, statusFilter])

  const pagedDailyRows = useMemo(
    () => summary.dailyRows.slice((page - 1) * pageSize, page * pageSize),
    [summary.dailyRows, page, pageSize]
  )
  const pagedDeposits = useMemo(
    () => filteredDeposits.slice((page - 1) * pageSize, page * pageSize),
    [filteredDeposits, page, pageSize]
  )
  const pagedDebtors = useMemo(
    () => filteredDebtors.slice((page - 1) * pageSize, page * pageSize),
    [filteredDebtors, page, pageSize]
  )
  const pagedSweeps = useMemo(
    () => mpesaSweepDeposits.slice((page - 1) * pageSize, page * pageSize),
    [mpesaSweepDeposits, page, pageSize]
  )

  const dailyFlowChart = useMemo(
    () =>
      summary.dailyRows
        .slice(0, 14)
        .reverse()
        .map((r) => ({
          day: r.dateKey.slice(5),
          "Office Cash Pool": Math.round(r.expectedCashPoolToBank),
          "Banked Slips": Math.round(r.bankedAmount),
          "Statement Confirmed": Math.round(r.bankStatementConfirmed),
        })),
    [summary.dailyRows]
  )

  const sourceCompositionChart = useMemo(
    () => [
      { channel: "Office Cash Sales", Amount: Math.round(summary.forecourtCashSales) },
      { channel: "Debtor Cash/Chq", Amount: Math.round(summary.debtorCashAndCheque) },
      { channel: "Debtor Bank EFT", Amount: Math.round(summary.debtorBankEft) },
      { channel: "M-Pesa Swept", Amount: Math.round(totalMpesaSwept) },
      { channel: "Paid Expenses (-)", Amount: Math.round(summary.paidExpenses) },
    ],
    [summary, totalMpesaSwept]
  )

  const handleSaveBankDeposit = async (input: CreateBankDepositInput) => {
    await insertBankDeposit(input)
    toast.success("Bank Deposit Recorded", `Banked ${formatCurrency(input.depositedAmount)} into ${input.bankName}`)
    await loadAllData()
  }

  const handleReconcileDeposit = async (params: {
    depositId: number
    bankStatementAmount: number
    expectedAmount: number
    bankSlipRef?: string | null
    reconciledBy: string
    notes?: string | null
  }) => {
    await reconcileBankDeposit(params)
    toast.success("Bank Statement Verified", "Statement match status updated.")
    await loadAllData()
  }

  const handleQuickInstantVerify = async (dep: BankDepositRecord) => {
    try {
      await reconcileBankDeposit({
        depositId: dep.deposit_id,
        bankStatementAmount: Number(dep.deposited_amount || 0),
        expectedAmount: Number(dep.expected_amount || dep.deposited_amount || 0),
        bankSlipRef: dep.bank_slip_ref,
        reconciledBy: currentUser?.fullName || currentUser?.username || "Finance Manager",
        notes: dep.notes || "1-Click Statement Match Verified",
      })
      toast.success("Statement Matched!", `${dep.deposit_code || `Slip #${dep.deposit_id}`} confirmed against bank statement.`)
      await loadAllData()
    } catch (err) {
      toast.error("Verify Failed", getErrorMessage(err))
    }
  }

  const handleDeleteDeposit = async (depositId: number) => {
    if (!confirm("Delete this manager bank deposit slip?")) return
    try {
      await deleteBankDeposit(depositId)
      toast.success("Removed", "Bank deposit deleted.")
      await loadAllData()
    } catch (err) {
      toast.error("Delete Failed", getErrorMessage(err))
    }
  }

  const openBankModal = (params: {
    dateKey?: string
    expectedAmt?: number
    debtorCashAmt?: number
    bankName?: string
  }) => {
    setDepositDefaultDate(params.dateKey || todayIso)
    setDepositDefaultExpected(Math.max(0, params.expectedAmt ?? 0))
    setDepositDefaultDebtorCash(Math.max(0, params.debtorCashAmt ?? 0))
    setDepositDefaultBank(params.bankName || "KCB Bank Kenya")
    setShowDepositModal(true)
  }

  const coveragePct =
    summary.expectedTotalCashPool > 0
      ? Math.min(100, Math.round((summary.totalDepositedToBank / summary.expectedTotalCashPool) * 100))
      : 100

  return (
    <DashboardLayout>
      <div className="space-y-5 pb-12">
        {/* Executive Aurora Manager Banking Canopy */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[26px] border border-white shadow-[0_10px_40px_rgba(12,35,90,0.08)] p-5 sm:p-6">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-[#071b45] text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3 text-sky-300" />
                  ENTERPRISE OFFICE BANKING &amp; TREASURY MATCHING
                </span>
                <span className="px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[10px] font-black">
                  Manager Treasury Desk · Separate From Attendant Cash Drops
                </span>
                <span
                  className={`px-2.5 py-1 rounded-full border text-[10px] font-black ${
                    Math.abs(summary.unbankedCashInSafe) < 5
                      ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                      : "bg-amber-50 border-amber-200 text-amber-800"
                  }`}
                >
                  {summary.unbankedCashInSafe > 5
                    ? `Cash Awaiting Bank Deposit: ${formatCurrency(summary.unbankedCashInSafe)}`
                    : "All Office Cash Banked"}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2.5">
                <Landmark className="w-6 h-6 text-blue-700 shrink-0" />
                Manager Banking, Debtor Settlements &amp; Bank Statement Reconciliation
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 max-w-3xl">
                Record corporate bank deposits by managers, reconcile daily office cash book against actual bank
                statement credits, clear debtor cash/cheque/EFT settlements, and monitor M-Pesa Till-to-Bank sweeps.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button type="button" variant="outline" onClick={loadAllData} disabled={refreshing} className="rounded-xl gap-1.5">
                <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} /> Sync
              </Button>
              <Link
                href="/dashboard/cash-drops"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold"
              >
                Attendant Cash Drops <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  exportSuperReconciliationExcel({
                    companyName: companyDisplayName,
                    stationLabel,
                    fromDate: fromDate || "ALL",
                    toDate: toDate || "ALL",
                    summary,
                    drops: [],
                    deposits: filteredDeposits,
                    debtorPayments: filteredDebtors,
                  })
                }
                className="rounded-xl gap-1.5 border-emerald-200 text-emerald-700 hover:bg-emerald-50"
              >
                <FileSpreadsheet className="w-4 h-4" /> Excel (4 Sheets)
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  printSuperReconciliationReport({
                    companyName: companyDisplayName,
                    stationLabel,
                    schema: activeSchema,
                    fromDate: fromDate || "ALL",
                    toDate: toDate || "ALL",
                    summary,
                    drops: [],
                    deposits: filteredDeposits,
                    debtorPayments: filteredDebtors,
                  })
                }
                className="rounded-xl gap-1.5 border-indigo-200 text-indigo-700 hover:bg-indigo-50"
              >
                <Printer className="w-4 h-4" /> Print A4
              </Button>
              <Button
                type="button"
                onClick={() =>
                  openBankModal({
                    dateKey: todayIso,
                    expectedAmt: Math.max(0, summary.unbankedCashInSafe),
                    debtorCashAmt: summary.debtorCashAndCheque,
                  })
                }
                className="rounded-xl bg-[#071b45] hover:bg-blue-900 text-white font-bold gap-1.5 shadow-sm"
              >
                <Plus className="w-4 h-4" /> Record Bank Deposit
              </Button>
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "today", label: "Today" },
                  { id: "7d", label: "7 Days" },
                  { id: "30d", label: "30 Days" },
                  { id: "month", label: "This Month" },
                  { id: "all", label: "All Time" },
                ] as Array<{ id: PeriodPreset; label: string }>
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition ${
                    preset === p.id ? "bg-[#071b45] text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => {
                    setPreset("all")
                    setFromDate(e.target.value)
                  }}
                  className="bg-transparent font-semibold outline-none"
                />
                <span className="text-slate-400">→</span>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => {
                    setPreset("all")
                    setToDate(e.target.value)
                  }}
                  className="bg-transparent font-semibold outline-none"
                />
              </div>

              <select
                value={stationFilter === "all" ? "all" : String(stationFilter)}
                onChange={(e) => setStationFilter(e.target.value === "all" ? "all" : Number(e.target.value))}
                className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700"
              >
                <option value="all">All Stations ({stations.length})</option>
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
                  placeholder="Search bank, slip ref, debtor..."
                  className="pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium w-56 outline-none"
                />
              </div>
            </div>
          </div>
        </div>

        {tableMissing && (
          <div className="rounded-[20px] bg-amber-50 border border-amber-200 p-4 flex items-center gap-3 text-xs text-amber-900">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            <span>
              Bank deposit table is initializing for schema <strong>{activeSchema}</strong>. Contact your system
              administrator if new deposit slips fail to save.
            </span>
          </div>
        )}

        {/* Row 1: 6 Executive 3D Hero KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
          <UltraHeroCard
            variant="blue"
            icon={<Banknote className="w-5 h-5 text-white" />}
            label="Net Office Cash Pool"
            value={formatCurrency(summary.expectedTotalCashPool)}
            sublabel={`Cash ${formatCurrency(summary.forecourtCashSales)} + Debtors − Exp`}
            badge="CASH BOOK"
            trendSeries={summary.dailyRows.slice(0, 7).reverse().map((r) => r.expectedCashPoolToBank)}
          />
          <UltraHeroCard
            variant="purple"
            icon={<HandCoins className="w-5 h-5 text-white" />}
            label="Debtor Receipts"
            value={formatCurrency(summary.totalDebtorCollections)}
            sublabel={`Cash/Chq ${formatCurrency(summary.debtorCashAndCheque)} · EFT ${formatCurrency(summary.debtorBankEft)}`}
            badge="DEBTORS"
          />
          <UltraHeroCard
            variant="cyan"
            icon={<Landmark className="w-5 h-5 text-white" />}
            label="Total Banked Slips"
            value={formatCurrency(summary.totalDepositedToBank)}
            sublabel={`${filteredDeposits.length} deposit slips posted`}
            badge={`${coveragePct}% BANKED`}
            trendSeries={summary.dailyRows.slice(0, 7).reverse().map((r) => r.bankedAmount)}
          />
          <UltraHeroCard
            variant="emerald"
            icon={<ShieldCheck className="w-5 h-5 text-white" />}
            label="Statement Verified"
            value={formatCurrency(summary.totalBankStatementConfirmed)}
            sublabel={`${summary.reconciledDepositCount} matched · ${summary.pendingReconcileCount} pending`}
            badge="RECONCILED"
          />
          <UltraHeroCard
            variant="amber"
            icon={<Smartphone className="w-5 h-5 text-white" />}
            label="M-Pesa Till Swept"
            value={formatCurrency(totalMpesaSwept)}
            sublabel={`Live C2B Volume: ${formatCurrency(mpesaC2bTotal)}`}
            badge="TILL SWEEP"
          />
          <UltraHeroCard
            variant={summary.unbankedCashInSafe > 50 || summary.bankReconciliationVariance < -50 ? "rose" : "emerald"}
            icon={<Wallet className="w-5 h-5 text-white" />}
            label="Unbanked Office Cash"
            value={formatCurrency(summary.unbankedCashInSafe)}
            sublabel={`Stmt Variance: ${summary.bankReconciliationVariance >= 0 ? "+" : ""}${formatCurrency(summary.bankReconciliationVariance)}`}
            badge={Math.abs(summary.unbankedCashInSafe) < 5 ? "CLEARED" : "BANK RUN"}
          />
        </div>

        {/* Row 2: Bank Accounts Standings Strip */}
        {bankAccountCards.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {bankAccountCards.map((bk) => (
              <Card key={bk.bankKey} className="bg-white/95 rounded-[22px] border border-blue-100 shadow-sm hover:shadow-md transition">
                <CardContent className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-black text-slate-900 truncate flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        {bk.bankName}
                      </p>
                      <p className="text-[10.5px] font-mono text-slate-500">Acct: {bk.accountNumber}</p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-black shrink-0">
                      {bk.depositCount} slip{bk.depositCount > 1 ? "s" : ""}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-slate-100">
                    <div>
                      <span className="text-[10px] text-slate-500 block">Banked Slips</span>
                      <span className="font-mono font-black text-blue-800">{formatCurrency(bk.totalDeposited)}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-emerald-700 block">Stmt Confirmed</span>
                      <span className="font-mono font-black text-emerald-700">
                        {formatCurrency(bk.totalStatementConfirmed)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] font-semibold text-slate-500">
                      {bk.reconciledCount} verified · {bk.pendingCount} pending
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        openBankModal({
                          dateKey: todayIso,
                          expectedAmt: Math.max(0, summary.unbankedCashInSafe),
                          bankName: bk.bankName,
                        })
                      }
                      className="text-[11px] font-bold text-blue-600 hover:underline"
                    >
                      + Deposit Here
                    </button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Row 3: Dual Ultra Recharts Panels */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <Card className="xl:col-span-7 bg-white/95 rounded-[24px] border border-white shadow-[0_8px_32px_rgba(15,40,90,0.06)]">
            <CardContent className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-blue-600" />
                    Office Cash Pool vs Bank Deposit Slips vs Bank Statement Curve
                  </h2>
                  <p className="text-xs text-slate-500">14-day daily parity across office cash &amp; bank clearing</p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 text-[10px] font-black">
                  Coverage {coveragePct}%
                </span>
              </div>
              <div className="h-56">
                {dailyFlowChart.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={dailyFlowChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="day" tick={{ fontSize: 11, fill: "#475569" }} />
                      <YAxis tick={{ fontSize: 10, fill: "#64748b" }} />
                      <Tooltip formatter={(v: unknown) => formatCurrency(Number(v || 0))} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Area type="monotone" dataKey="Office Cash Pool" stroke="#2563eb" fill="#dbeafe" strokeWidth={2} />
                      <Area type="monotone" dataKey="Banked Slips" stroke="#0891b2" fill="#cffafe" strokeWidth={2} />
                      <Area type="monotone" dataKey="Statement Confirmed" stroke="#059669" fill="#d1fae5" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">
                    No banking movements inside this window yet.
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="xl:col-span-5 bg-white/95 rounded-[24px] border border-white shadow-[0_8px_32px_rgba(15,40,90,0.06)]">
            <CardContent className="p-5 space-y-3">
              <div>
                <h2 className="text-sm sm:text-base font-black text-slate-900">
                  Treasury Channel Breakdown (Cash, Debtors, Sweeps, Expenses)
                </h2>
                <p className="text-xs text-slate-500">Composition of net bankable funds across selected window</p>
              </div>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={sourceCompositionChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="channel" tick={{ fontSize: 9.5, fill: "#475569" }} />
                    <YAxis tick={{ fontSize: 10, fill: "#64748b" }} />
                    <Tooltip formatter={(v: unknown) => formatCurrency(Number(v || 0))} />
                    <Bar dataKey="Amount" fill="#071b45" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Row 4: 4 Manager Treasury & Bank Reconciliation Workbench Tabs */}
        <Card className="bg-white/95 rounded-[26px] border border-white shadow-[0_10px_40px_rgba(15,40,90,0.06)] overflow-hidden">
          <div className="px-5 pt-4 pb-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  {
                    id: "reconciliation",
                    label: `Cash ↔ Bank Reconciliation (${summary.dailyRows.length})`,
                    icon: ShieldCheck,
                  },
                  {
                    id: "deposits",
                    label: `Bank Deposit Slips & Statements (${filteredDeposits.length})`,
                    icon: Landmark,
                  },
                  {
                    id: "debtors",
                    label: `Debtor Collections (${filteredDebtors.length})`,
                    icon: HandCoins,
                  },
                  {
                    id: "mpesa-sweeps",
                    label: `M-Pesa Till → Bank Sweeps (${mpesaSweepDeposits.length})`,
                    icon: Smartphone,
                  },
                ] as Array<{
                  id: BankingTab
                  label: string
                  icon: React.ComponentType<{ className?: string }>
                }>
              ).map((tab) => {
                const Icon = tab.icon
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setStatusFilter("all")
                      setActiveTab(tab.id)
                    }}
                    className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition ${
                      activeTab === tab.id ? "bg-[#071b45] text-white shadow-sm" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {tab.label}
                  </button>
                )
              })}
            </div>

            {activeTab === "deposits" && (
              <div className="flex items-center gap-1.5 text-xs">
                <Filter className="w-3.5 h-3.5 text-slate-400" />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold"
                >
                  <option value="all">All Slip Statuses</option>
                  <option value="reconciled">Bank Reconciled</option>
                  <option value="deposited">Pending Stmt Verification</option>
                  <option value="discrepancy">Discrepancy Flagged</option>
                </select>
              </div>
            )}
          </div>

          <CardContent className="p-0">
            {loading ? (
              <div className="p-12 text-center text-sm text-slate-500">
                Loading manager bank deposits, cash book collections, and debtor payments...
              </div>
            ) : activeTab === "reconciliation" ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-[#071b45] text-white text-[11px] uppercase tracking-wider">
                      <th className="px-4 py-3 text-left">Date</th>
                      <th className="px-3 py-3 text-right">Forecourt Cash</th>
                      <th className="px-3 py-3 text-right">Shift Close Cash</th>
                      <th className="px-3 py-3 text-right">Debtor Cash/Chq</th>
                      <th className="px-3 py-3 text-right">Debtor Bank EFT</th>
                      <th className="px-3 py-3 text-right">Paid Expenses</th>
                      <th className="px-3 py-3 text-right">Net Pool to Bank</th>
                      <th className="px-3 py-3 text-right">Banked Slips</th>
                      <th className="px-3 py-3 text-right">Bank Statement</th>
                      <th className="px-3 py-3 text-right">Unbanked Cash</th>
                      <th className="px-3 py-3 text-right">Bank Variance</th>
                      <th className="px-4 py-3 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pagedDailyRows.length === 0 ? (
                      <tr>
                        <td colSpan={12} className="px-4 py-10 text-center text-slate-400">
                          No daily office cash or banking transactions in this window.
                        </td>
                      </tr>
                    ) : (
                      pagedDailyRows.map((row) => (
                        <tr key={row.dateKey} className="hover:bg-blue-50/40 transition">
                          <td className="px-4 py-3 font-bold text-slate-900 whitespace-nowrap">{row.dateKey}</td>
                          <td className="px-3 py-3 text-right font-mono">{formatCurrency(row.forecourtCashSales)}</td>
                          <td className="px-3 py-3 text-right font-mono text-slate-700">{formatCurrency(row.closingCashCollected)}</td>
                          <td className="px-3 py-3 text-right font-mono text-purple-700">{formatCurrency(row.debtorCashAndCheque)}</td>
                          <td className="px-3 py-3 text-right font-mono text-indigo-700">{formatCurrency(row.debtorBankEft)}</td>
                          <td className="px-3 py-3 text-right font-mono text-rose-600">− {formatCurrency(row.paidExpenses)}</td>
                          <td className="px-3 py-3 text-right font-mono font-black text-slate-900">
                            {formatCurrency(row.expectedCashPoolToBank)}
                          </td>
                          <td className="px-3 py-3 text-right font-mono font-bold text-blue-700">
                            {formatCurrency(row.bankedAmount)}
                          </td>
                          <td className="px-3 py-3 text-right font-mono text-emerald-700 font-bold">
                            {formatCurrency(row.bankStatementConfirmed)}
                          </td>
                          <td className="px-3 py-3 text-right font-mono font-black">
                            <span className={row.unbankedCashSafe > 5 ? "text-amber-700" : "text-emerald-700"}>
                              {formatCurrency(row.unbankedCashSafe)}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right font-mono font-bold">
                            <span className={row.bankVariance < -5 ? "text-rose-600" : "text-emerald-700"}>
                              {row.bankVariance >= 0 ? "+" : ""}
                              {formatCurrency(row.bankVariance)}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-center whitespace-nowrap">
                            {row.unbankedCashSafe > 5 ? (
                              <button
                                type="button"
                                onClick={() =>
                                  openBankModal({
                                    dateKey: row.dateKey,
                                    expectedAmt: row.unbankedCashSafe,
                                    debtorCashAmt: row.debtorCashAndCheque,
                                  })
                                }
                                className="px-2.5 py-1 rounded-lg bg-[#071b45] hover:bg-blue-800 text-white text-[11px] font-bold"
                              >
                                Bank Cash
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[10px]">
                                <CheckCircle2 className="w-3 h-3" /> Reconciled
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
                <UltraPagination
                  totalItems={summary.dailyRows.length}
                  currentPage={page}
                  pageSize={pageSize}
                  onPageChange={setPage}
                  onPageSizeChange={setPageSize}
                  itemLabel="daily banking rows"
                />
              </div>
            ) : activeTab === "deposits" ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-[#071b45] text-white text-[11px] uppercase tracking-wider">
                      <th className="px-4 py-3 text-left">Deposit Slip &amp; Date</th>
                      <th className="px-3 py-3 text-left">Bank &amp; Reference</th>
                      <th className="px-3 py-3 text-left">Channel Source</th>
                      <th className="px-3 py-3 text-right">Expected Pool</th>
                      <th className="px-3 py-3 text-right">Slip Deposited</th>
                      <th className="px-3 py-3 text-right">Bank Statement</th>
                      <th className="px-3 py-3 text-right">Variance</th>
                      <th className="px-3 py-3 text-center">Status</th>
                      <th className="px-4 py-3 text-center">Statement Match</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pagedDeposits.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="px-4 py-10 text-center text-slate-400">
                          No manager bank deposit slips logged in this window. Click &quot;Record Bank Deposit&quot; above.
                        </td>
                      </tr>
                    ) : (
                      pagedDeposits.map((dep) => {
                        const stmtVal = dep.bank_statement_amount
                        const varAmt =
                          stmtVal != null
                            ? Number((stmtVal - dep.expected_amount).toFixed(2))
                            : Number(dep.variance_amount || 0)
                        return (
                          <tr key={dep.deposit_id} className="hover:bg-blue-50/40 transition">
                            <td className="px-4 py-3">
                              <p className="font-mono font-bold text-slate-900">
                                {dep.deposit_code || `BNK-${dep.deposit_id}`}
                              </p>
                              <p className="text-[10px] text-slate-500">{dep.deposit_date}</p>
                            </td>
                            <td className="px-3 py-3">
                              <p className="font-bold text-slate-800">{dep.bank_name}</p>
                              <p className="text-[10px] text-slate-500 font-mono">
                                {dep.bank_slip_ref ? `Ref: ${dep.bank_slip_ref}` : "No slip ref"}{" "}
                                {dep.account_number ? `· Acct ${dep.account_number}` : ""}
                              </p>
                            </td>
                            <td className="px-3 py-3 text-slate-600 capitalize">
                              {dep.source_type.replace(/_/g, " ")}
                              {dep.deposited_by_name && (
                                <span className="block text-[10px] text-slate-400">By {dep.deposited_by_name}</span>
                              )}
                            </td>
                            <td className="px-3 py-3 text-right font-mono">{formatCurrency(dep.expected_amount)}</td>
                            <td className="px-3 py-3 text-right font-mono font-black text-blue-700 text-sm">
                              {formatCurrency(dep.deposited_amount)}
                            </td>
                            <td className="px-3 py-3 text-right font-mono font-bold text-emerald-700">
                              {stmtVal != null ? formatCurrency(stmtVal) : "— Pending —"}
                            </td>
                            <td className="px-3 py-3 text-right font-mono font-bold">
                              <span className={varAmt < -1 ? "text-rose-600" : "text-emerald-700"}>
                                {varAmt >= 0 ? "+" : ""}
                                {formatCurrency(varAmt)}
                              </span>
                            </td>
                            <td className="px-3 py-3 text-center">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                  dep.reconciliation_status === "reconciled"
                                    ? "bg-emerald-100 text-emerald-800"
                                    : dep.reconciliation_status === "discrepancy"
                                    ? "bg-rose-100 text-rose-700"
                                    : "bg-amber-100 text-amber-800"
                                }`}
                              >
                                {dep.reconciliation_status}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-center whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                {dep.reconciliation_status !== "reconciled" && (
                                  <button
                                    type="button"
                                    onClick={() => handleQuickInstantVerify(dep)}
                                    className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-bold"
                                  >
                                    Match 1:1
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setReconcileTarget(dep)}
                                  className="px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10.5px] font-bold"
                                >
                                  Edit Stmt
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteDeposit(dep.deposit_id)}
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
                <UltraPagination
                  totalItems={filteredDeposits.length}
                  currentPage={page}
                  pageSize={pageSize}
                  onPageChange={setPage}
                  onPageSizeChange={setPageSize}
                  itemLabel="bank deposit slips"
                />
              </div>
            ) : activeTab === "debtors" ? (
              <div className="p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#f8faff] border border-purple-200 p-4">
                  <div className="flex flex-wrap items-center gap-5 text-xs">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-purple-600 block">
                        Cash &amp; Cheque Debtors (Needs Bank Slip)
                      </span>
                      <span className="text-base font-black font-mono text-slate-900">
                        {formatCurrency(summary.debtorCashAndCheque)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-indigo-600 block">
                        Direct Bank / EFT / RTGS Transfers
                      </span>
                      <span className="text-base font-black font-mono text-indigo-800">
                        {formatCurrency(summary.debtorBankEft)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-emerald-600 block">
                        M-Pesa Debtor Settlements
                      </span>
                      <span className="text-base font-black font-mono text-emerald-800">
                        {formatCurrency(summary.debtorMpesa)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link
                      href="/dashboard/credit-payments"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-purple-200 text-xs font-bold text-purple-700"
                    >
                      Receive Debtor Payment <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() =>
                        openBankModal({
                          dateKey: todayIso,
                          expectedAmt: summary.debtorCashAndCheque,
                          debtorCashAmt: summary.debtorCashAndCheque,
                        })
                      }
                      className="rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs"
                    >
                      Bank Debtor Cash/Cheques
                    </Button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-[#071b45] text-white text-[11px] uppercase tracking-wider">
                        <th className="px-4 py-3 text-left">Payment Date</th>
                        <th className="px-3 py-3 text-left">Corporate Debtor</th>
                        <th className="px-3 py-3 text-center">Method</th>
                        <th className="px-3 py-3 text-left">Slip / Reference</th>
                        <th className="px-3 py-3 text-right">Amount</th>
                        <th className="px-3 py-3 text-left">Received By</th>
                        <th className="px-4 py-3 text-center">Bank Clearance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pagedDebtors.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                            No debtor collections found in this window.
                          </td>
                        </tr>
                      ) : (
                        pagedDebtors.map((pay) => {
                        const pm = (pay.payment_method || "cash").toLowerCase()
                        const routeLabel =
                          pm === "bank" || pm === "eft" || pm === "rtgs"
                            ? "Direct Bank Credit"
                            : pm === "mpesa" || pm === "c2b"
                            ? "M-Pesa Till"
                            : "Deposit to Bank"
                        return (
                          <tr key={pay.credit_payment_id} className="hover:bg-purple-50/40">
                            <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{formatDateTime(pay.created_at)}</td>
                            <td className="px-3 py-3 font-bold text-slate-900">
                              {pay.customer_name || `Customer #${pay.credit_customer_id}`}
                            </td>
                            <td className="px-3 py-3 text-center">
                              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 font-bold uppercase text-[10px]">
                                {pay.payment_method}
                              </span>
                            </td>
                            <td className="px-3 py-3 font-mono">{pay.reference_number || "—"}</td>
                            <td className="px-3 py-3 text-right font-mono font-black">{formatCurrency(pay.amount)}</td>
                            <td className="px-3 py-3">{pay.received_by || "Office"}</td>
                            <td className="px-4 py-3 text-center">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                  pm === "bank"
                                    ? "bg-indigo-100 text-indigo-800"
                                    : pm === "mpesa"
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-amber-100 text-amber-800"
                                }`}
                              >
                                {routeLabel}
                              </span>
                            </td>
                          </tr>
                        )
                      })
                      )}
                    </tbody>
                  </table>
                  <UltraPagination
                    totalItems={filteredDebtors.length}
                    currentPage={page}
                    pageSize={pageSize}
                    onPageChange={setPage}
                    onPageSizeChange={setPageSize}
                    itemLabel="debtor collections"
                  />
                </div>
              </div>
            ) : (
              <div className="p-5 space-y-4">
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs space-y-0.5">
                    <p className="font-black text-emerald-950 text-sm">
                      M-Pesa Till Sweep to Bank Ledger (Total Swept: {formatCurrency(totalMpesaSwept)})
                    </p>
                    <p className="text-emerald-800">
                      Record Safaricom Paybill / Buy Goods Till settlements moved to your bank accounts so M-Pesa bank
                      credits stay matched.
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => openBankModal({ dateKey: todayIso, expectedAmt: 0 })}
                    className="rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs"
                  >
                    + Log M-Pesa Sweep
                  </Button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-[#071b45] text-white text-[11px] uppercase">
                        <th className="px-4 py-3 text-left">Sweep Code &amp; Date</th>
                        <th className="px-3 py-3 text-left">Bank &amp; Settlement Ref</th>
                        <th className="px-3 py-3 text-right">Amount Swept</th>
                        <th className="px-3 py-3 text-right">Bank Statement</th>
                        <th className="px-4 py-3 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pagedSweeps.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                            No M-Pesa Till-to-Bank sweeps recorded yet. Use &quot;Record Bank Deposit&quot; and select
                            source <em>M-Pesa Till Sweep to Bank</em>.
                          </td>
                        </tr>
                      ) : (
                        pagedSweeps.map((dep) => (
                          <tr key={dep.deposit_id} className="hover:bg-emerald-50/40">
                            <td className="px-4 py-3 font-mono font-bold">
                              {dep.deposit_code || `BNK-${dep.deposit_id}`} · {dep.deposit_date}
                            </td>
                            <td className="px-3 py-3">
                              {dep.bank_name} {dep.bank_slip_ref ? `(${dep.bank_slip_ref})` : ""}
                            </td>
                            <td className="px-3 py-3 text-right font-mono font-black text-blue-700">
                              {formatCurrency(dep.deposited_amount)}
                            </td>
                            <td className="px-3 py-3 text-right font-mono text-emerald-700">
                              {dep.bank_statement_amount != null ? formatCurrency(dep.bank_statement_amount) : "Pending"}
                            </td>
                            <td className="px-4 py-3 text-center">
                              <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase">
                                {dep.reconciliation_status}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                  <UltraPagination
                    totalItems={mpesaSweepDeposits.length}
                    currentPage={page}
                    pageSize={pageSize}
                    onPageChange={setPage}
                    onPageSizeChange={setPageSize}
                    itemLabel="M-Pesa bank sweeps"
                  />
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <RecordBankDepositModal
        open={showDepositModal}
        onClose={() => setShowDepositModal(false)}
        stations={stations}
        defaultExpectedAmount={depositDefaultExpected}
        defaultDebtorCashAmount={depositDefaultDebtorCash}
        defaultDate={depositDefaultDate}
        defaultBankName={depositDefaultBank}
        defaultStationId={selectedStationId}
        currentUser={currentUser}
        onSave={handleSaveBankDeposit}
      />

      <ReconcileBankModal
        deposit={reconcileTarget}
        onClose={() => setReconcileTarget(null)}
        currentUserName={currentUser?.fullName || currentUser?.username || "Finance Manager"}
        onConfirm={handleReconcileDeposit}
      />
    </DashboardLayout>
  )
}
