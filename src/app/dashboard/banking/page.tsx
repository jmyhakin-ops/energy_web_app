"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  Calendar,
  CheckCircle2,
  Coins,
  Copy,
  Database,
  FileSpreadsheet,
  Filter,
  HandCoins,
  Landmark,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  User,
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
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { UltraHeroCard } from "@/components/ui/ultra-hero-card"
import { toast } from "@/components/ui/toast"
import { formatCurrency, formatDateTime, getErrorMessage } from "@/lib/utils"
import { supabase, isSupabaseConfigured, getActiveDbSchema } from "@/lib/supabase"
import {
  type BankDepositRecord,
  type BankingExpenseRow,
  type BankingNonFuelSaleRow,
  type BankingPumpShiftRow,
  type BankingSaleRow,
  type CashDropRecord,
  type CreateBankDepositInput,
  type CreateCashDropInput,
  type DebtorPaymentForBank,
  buildCashDropsAndBankingSql,
  computeCashAndBankReconciliation,
  deleteBankDeposit,
  deleteCashDrop,
  fetchBankDeposits,
  fetchCashDrops,
  insertBankDeposit,
  insertCashDrop,
  reconcileBankDeposit,
  toEatDateKey,
} from "@/lib/cash-drops-banking"
import {
  type AttendantCashStanding,
  BankingSqlModal,
  type MinimalPumpShiftRef,
  type MinimalStationRef,
  type MinimalUserRef,
  ReconcileBankModal,
  RecordBankDepositModal,
  RecordCashDropModal,
  printSingleCashDropReceipt,
} from "@/components/banking/banking-modals"
import {
  exportSuperReconciliationExcel,
  printSuperReconciliationReport,
} from "@/lib/banking-reconciliation-export"

type WorkbenchTab = "reconciliation" | "drops" | "shift-helper" | "deposits" | "debtors"
type PeriodPreset = "today" | "7d" | "30d" | "month" | "all"

function getEatTodayIso(): string {
  const now = new Date()
  const eatMs = now.getTime() + 3 * 3600 * 1000
  return new Date(eatMs).toISOString().slice(0, 10)
}

function addDaysIso(dateIso: string, delta: number): string {
  const d = new Date(`${dateIso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + delta)
  return d.toISOString().slice(0, 10)
}

function isCashPayment(paymentMethod?: string | null, status?: string | null): boolean {
  const pm = (paymentMethod || "").trim().toLowerCase()
  const st = (status || "").trim().toLowerCase()
  if (st === "failed" || st === "cancelled" || st === "pending" || st === "credit") return false
  if (["mpesa", "c2b", "stk", "credit", "visa", "card", "visa_card", "pdq", "debit_card", "credit_card", "bank_card"].includes(pm)) {
    return false
  }
  return true
}

export default function BankingAndCashDropsPage() {
  const activeSchema = useMemo(() => getActiveDbSchema(), [])
  const todayIso = useMemo(() => getEatTodayIso(), [])

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [tableMissing, setTableMissing] = useState(false)
  const [activeTab, setActiveTab] = useState<WorkbenchTab>("reconciliation")

  // Filters
  const [preset, setPreset] = useState<PeriodPreset>("30d")
  const [fromDate, setFromDate] = useState<string>(() => addDaysIso(getEatTodayIso(), -29))
  const [toDate, setToDate] = useState<string>(() => getEatTodayIso())
  const [stationFilter, setStationFilter] = useState<number | "all">("all")
  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState<string>("all")

  // Live DB Data
  const [stations, setStations] = useState<MinimalStationRef[]>([])
  const [attendants, setAttendants] = useState<MinimalUserRef[]>([])
  const [openShifts, setOpenShifts] = useState<MinimalPumpShiftRef[]>([])
  const [allPumpShifts, setAllPumpShifts] = useState<BankingPumpShiftRow[]>([])
  const [drops, setDrops] = useState<CashDropRecord[]>([])
  const [deposits, setDeposits] = useState<BankDepositRecord[]>([])
  const [fuelSales, setFuelSales] = useState<BankingSaleRow[]>([])
  const [lubeSales, setLubeSales] = useState<BankingNonFuelSaleRow[]>([])
  const [gasSales, setGasSales] = useState<BankingNonFuelSaleRow[]>([])
  const [debtorPayments, setDebtorPayments] = useState<DebtorPaymentForBank[]>([])
  const [expenses, setExpenses] = useState<BankingExpenseRow[]>([])
  const [currentUser, setCurrentUser] = useState<{ id?: number; fullName?: string; username?: string } | null>(null)

  // Modals
  const [showDropModal, setShowDropModal] = useState(false)
  const [preselectAttendantId, setPreselectAttendantId] = useState<number | null>(null)
  const [showDepositModal, setShowDepositModal] = useState(false)
  const [depositDefaultDate, setDepositDefaultDate] = useState<string>(todayIso)
  const [depositDefaultExpected, setDepositDefaultExpected] = useState<number>(0)
  const [depositDefaultDebtorCash, setDepositDefaultDebtorCash] = useState<number>(0)
  const [reconcileTarget, setReconcileTarget] = useState<BankDepositRecord | null>(null)
  const [showSqlModal, setShowSqlModal] = useState(false)

  // Separate Attendant Shift-Close Cash Helper state (Drops + Cash in Hand = Total Cash)
  const [helperAttendantId, setHelperAttendantId] = useState<number>(0)
  const [helperCashCoinsText, setHelperCashCoinsText] = useState<string>("0")
  const [helperCashNotesText, setHelperCashNotesText] = useState<string>("0")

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
        usersRes,
        shiftsRes,
        fuelRes,
        lubeRes,
        gasRes,
        creditPayRes,
        creditCustRes,
        expRes,
        dropsRes,
        depositsRes,
      ] = await Promise.all([
        client.from("stations").select("station_id, station_name, station_code").eq("is_active", true).order("station_name"),
        client.from("users_new").select("user_id, full_name, username, role_id").eq("is_active", true).order("full_name"),
        client
          .from("pump_shifts")
          .select("pump_shift_id, attendant_id, station_id, pump_id, opening_time, closing_time, is_closed, cash_sales, actual_cash_collected, amount_received, pump:pumps(pump_name)")
          .order("opening_time", { ascending: false })
          .limit(500),
        client
          .from("sales")
          .select("sale_id, station_id, attendant_id, pump_shift_id, amount, total_amount, payment_method, transaction_status, created_at, sale_time")
          .order("created_at", { ascending: false })
          .limit(3000),
        client
          .from("lubricant_sales")
          .select("sale_id, station_id, attendant_id, total_amount, payment_method, created_at, sale_time")
          .order("created_at", { ascending: false })
          .limit(1500),
        client
          .from("gas_sales")
          .select("sale_id, station_id, attendant_id, total_amount, payment_method, created_at, sale_time")
          .order("created_at", { ascending: false })
          .limit(1500),
        client
          .from("credit_payments")
          .select("credit_payment_id, credit_customer_id, amount, payment_method, reference_number, notes, received_by, created_at")
          .order("created_at", { ascending: false })
          .limit(1000),
        client.from("credit_customers").select("credit_customer_id, customer_name"),
        client
          .from("expenses")
          .select("expense_id, station_id, amount, status, expense_date, created_at")
          .order("created_at", { ascending: false })
          .limit(1000),
        fetchCashDrops({ limit: 1000 }),
        fetchBankDeposits({ limit: 500 }),
      ])

      const custMap = new Map<number, string>()
      ;(creditCustRes.data || []).forEach((c: { credit_customer_id: number; customer_name: string }) => {
        custMap.set(Number(c.credit_customer_id), c.customer_name)
      })

      const normalizedShifts = ((shiftsRes.data || []) as Array<Record<string, unknown>>).map((s) => ({
        ...(s as unknown as BankingPumpShiftRow),
        pump: Array.isArray(s.pump) ? (s.pump[0] as MinimalPumpShiftRef["pump"]) : (s.pump as MinimalPumpShiftRef["pump"]),
      }))

      const rawCreditPayments = (creditPayRes.data || []) as DebtorPaymentForBank[]
      const joinedPayments = rawCreditPayments.map((p) => ({
        ...p,
        customer_name: custMap.get(Number(p.credit_customer_id)) || `Debtor #${p.credit_customer_id}`,
      }))

      setStations((stationsRes.data || []) as MinimalStationRef[])
      setAttendants((usersRes.data || []) as MinimalUserRef[])
      setAllPumpShifts(normalizedShifts)
      setOpenShifts(
        normalizedShifts
          .filter((s) => !s.is_closed)
          .map((s) => ({
            pump_shift_id: s.pump_shift_id,
            attendant_id: Number(s.attendant_id || 0),
            station_id: s.station_id,
            pump_id: s.pump_id ?? null,
            opening_time: s.opening_time ?? undefined,
            pump: (s as unknown as MinimalPumpShiftRef).pump,
          }))
      )
      setFuelSales((fuelRes.data || []) as BankingSaleRow[])
      setLubeSales(lubeRes.error ? [] : ((lubeRes.data || []) as BankingNonFuelSaleRow[]))
      setGasSales(gasRes.error ? [] : ((gasRes.data || []) as BankingNonFuelSaleRow[]))
      setDebtorPayments(creditPayRes.error ? [] : joinedPayments)
      setExpenses(expRes.error ? [] : ((expRes.data || []) as BankingExpenseRow[]))
      setDrops(dropsRes.drops)
      setDeposits(depositsRes.deposits)
      setTableMissing(dropsRes.tableMissing || depositsRes.tableMissing)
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
      : "All Stations Combined"

  const summary = useMemo(
    () =>
      computeCashAndBankReconciliation({
        drops,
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
    [drops, deposits, fuelSales, lubeSales, gasSales, debtorPayments, expenses, allPumpShifts, fromDate, toDate, selectedStationId]
  )

  // Live Attendant Cash-in-Hand Standings (Today EAT)
  const attendantStandings: AttendantCashStanding[] = useMemo(() => {
    const map = new Map<number, AttendantCashStanding>()
    const ensure = (attId: number, stId?: number | null): AttendantCashStanding => {
      const existing = map.get(attId)
      if (existing) return existing
      const usr = attendants.find((u) => u.user_id === attId)
      const created: AttendantCashStanding = {
        attendantId: attId,
        fullName: usr?.full_name || `Attendant #${attId}`,
        stationId: stId ?? null,
        cashSoldToday: 0,
        droppedToday: 0,
        remainingInHand: 0,
        dropCountToday: 0,
      }
      map.set(attId, created)
      return created
    }

    openShifts.forEach((sh) => {
      if (selectedStationId && sh.station_id && sh.station_id !== selectedStationId) return
      if (sh.attendant_id) ensure(sh.attendant_id, sh.station_id)
    })

    fuelSales.forEach((s) => {
      if (selectedStationId && s.station_id && s.station_id !== selectedStationId) return
      if (!s.attendant_id || !isCashPayment(s.payment_method, s.transaction_status)) return
      if (toEatDateKey(s.sale_time || s.created_at) !== todayIso) return
      ensure(Number(s.attendant_id), s.station_id).cashSoldToday += Number(s.total_amount ?? s.amount ?? 0)
    })

    ;[...lubeSales, ...gasSales].forEach((s) => {
      if (selectedStationId && s.station_id && s.station_id !== selectedStationId) return
      if (!s.attendant_id || !isCashPayment(s.payment_method)) return
      if (toEatDateKey(s.sale_time || s.created_at) !== todayIso) return
      ensure(Number(s.attendant_id), s.station_id).cashSoldToday += Number(s.total_amount ?? 0)
    })

    drops.forEach((d) => {
      if (selectedStationId && d.station_id && d.station_id !== selectedStationId) return
      if (toEatDateKey(d.drop_time || d.created_at) !== todayIso) return
      const row = ensure(Number(d.attendant_id), d.station_id)
      row.droppedToday += Number(d.drop_amount || 0)
      row.dropCountToday += 1
    })

    return Array.from(map.values())
      .map((a) => ({
        ...a,
        cashSoldToday: Number(a.cashSoldToday.toFixed(2)),
        droppedToday: Number(a.droppedToday.toFixed(2)),
        remainingInHand: Number(Math.max(0, a.cashSoldToday - a.droppedToday).toFixed(2)),
      }))
      .sort((a, b) => b.cashSoldToday + b.droppedToday - (a.cashSoldToday + a.droppedToday))
  }, [attendants, openShifts, fuelSales, lubeSales, gasSales, drops, todayIso, selectedStationId])

  const filteredDrops = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return drops.filter((d) => {
      if (selectedStationId && d.station_id && d.station_id !== selectedStationId) return false
      const dk = toEatDateKey(d.drop_time || d.created_at)
      if (fromDate && dk < fromDate) return false
      if (toDate && dk > toDate) return false
      if (statusFilter !== "all" && d.status !== statusFilter) return false
      if (q) {
        const hay = `${d.drop_code || ""} ${d.attendant?.full_name || ""} ${d.received_by_name || ""} ${d.notes_breakdown || ""}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [drops, selectedStationId, fromDate, toDate, statusFilter, searchQuery])

  const filteredDeposits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return deposits.filter((dep) => {
      if (selectedStationId && dep.station_id && dep.station_id !== selectedStationId) return false
      const dk = String(dep.deposit_date || toEatDateKey(dep.created_at)).slice(0, 10)
      if (fromDate && dk < fromDate) return false
      if (toDate && dk > toDate) return false
      if (statusFilter !== "all" && dep.reconciliation_status !== statusFilter) return false
      if (q) {
        const hay = `${dep.deposit_code || ""} ${dep.bank_name} ${dep.bank_slip_ref || ""} ${dep.deposited_by_name || ""} ${dep.notes || ""}`.toLowerCase()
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

  const unbankedDrops = useMemo(
    () => drops.filter((d) => d.status !== "banked" && !d.bank_deposit_id && (!selectedStationId || d.station_id === selectedStationId)),
    [drops, selectedStationId]
  )

  useEffect(() => {
    if (helperAttendantId === 0 && attendantStandings.length > 0) {
      const first = attendantStandings[0]
      setHelperAttendantId(first.attendantId)
      setHelperCashCoinsText("0")
      setHelperCashNotesText(String(first.remainingInHand))
    }
  }, [attendantStandings, helperAttendantId])

  const helperStanding = useMemo(
    () => attendantStandings.find((a) => a.attendantId === helperAttendantId) || attendantStandings[0] || null,
    [attendantStandings, helperAttendantId]
  )
  const helperDropsToday = useMemo(() => {
    const id = helperStanding?.attendantId
    if (!id) return []
    return drops.filter(
      (d) =>
        Number(d.attendant_id) === id &&
        toEatDateKey(d.drop_time || d.created_at) === todayIso
    )
  }, [drops, helperStanding, todayIso])
  const helperDroppedTotal = useMemo(
    () => helperDropsToday.reduce((s, d) => s + Number(d.drop_amount || 0), 0),
    [helperDropsToday]
  )
  const helperCoins = parseFloat(helperCashCoinsText) || 0
  const helperNotes = parseFloat(helperCashNotesText) || 0
  const helperCashInHandNow = Number((helperCoins + helperNotes).toFixed(2))
  const helperCombinedCashTotal = Number((helperDroppedTotal + helperCashInHandNow).toFixed(2))
  const helperVarianceVsSales = Number(
    (helperCombinedCashTotal - (helperStanding?.cashSoldToday || 0)).toFixed(2)
  )

  const chartData = useMemo(
    () =>
      summary.dailyRows
        .slice(0, 14)
        .reverse()
        .map((r) => ({
          day: r.dateKey.slice(5),
          "Forecourt Cash": Math.round(r.forecourtCashSales),
          "Cash Drops": Math.round(r.cashDropsTotal),
          "Debtor Cash/EFT": Math.round(r.debtorCashAndCheque + r.debtorBankEft),
          "Banked Deposits": Math.round(r.bankedAmount),
        })),
    [summary.dailyRows]
  )

  const sqlScript = useMemo(() => buildCashDropsAndBankingSql(activeSchema, true), [activeSchema])

  const handleSaveCashDrop = async (input: CreateCashDropInput) => {
    await insertCashDrop(input)
    toast.success("Cash Drop Recorded", `Dropped ${formatCurrency(input.dropAmount)} · Left ${formatCurrency(input.remainingCashInHand)}`)
    await loadAllData()
  }

  const handleSaveBankDeposit = async (input: CreateBankDepositInput) => {
    await insertBankDeposit(input)
    toast.success("Bank Deposit Saved", `Banked ${formatCurrency(input.depositedAmount)} to ${input.bankName}`)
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
    toast.success("Bank Statement Verified", "Deposit slip reconciliation updated.")
    await loadAllData()
  }

  const handleDeleteDrop = async (dropId: number) => {
    if (!confirm("Delete this cash drop record?")) return
    try {
      await deleteCashDrop(dropId)
      toast.success("Removed", "Cash drop deleted.")
      await loadAllData()
    } catch (err) {
      toast.error("Delete Failed", getErrorMessage(err))
    }
  }

  const handleDeleteDeposit = async (depositId: number) => {
    if (!confirm("Delete this bank deposit record? Linked cash drops will return to Safe/Unbanked.")) return
    try {
      await deleteBankDeposit(depositId)
      toast.success("Removed", "Bank deposit deleted.")
      await loadAllData()
    } catch (err) {
      toast.error("Delete Failed", getErrorMessage(err))
    }
  }

  const openQuickBankModal = (dateKey: string, expectedAmt: number, debtorCashAmt: number) => {
    setDepositDefaultDate(dateKey || todayIso)
    setDepositDefaultExpected(Math.max(0, expectedAmt))
    setDepositDefaultDebtorCash(Math.max(0, debtorCashAmt))
    setShowDepositModal(true)
  }

  const copySqlDirect = async () => {
    try {
      await navigator.clipboard.writeText(sqlScript)
      toast.success("SQL Copied!", `Paste into Supabase SQL Editor for "${activeSchema}".`)
    } catch {
      setShowSqlModal(true)
    }
  }

  const coveragePct =
    summary.expectedTotalCashPool > 0
      ? Math.min(100, Math.round((summary.totalDepositedToBank / summary.expectedTotalCashPool) * 100))
      : 100

  return (
    <DashboardLayout>
      <div className="space-y-5 pb-10">
        {/* Executive Header Banner */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[26px] border border-white shadow-[0_10px_40px_rgba(12,35,90,0.08)] p-5 sm:p-6">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-[#071b45] text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3 text-emerald-300" />
                  TREASURY &amp; BANK RECONCILIATION SUITE
                </span>
                <span className="px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[10px] font-black">
                  Schema: {activeSchema}
                </span>
                <span
                  className={`px-2.5 py-1 rounded-full border text-[10px] font-black ${
                    Math.abs(summary.unbankedCashInSafe) < 5
                      ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                      : "bg-amber-50 border-amber-200 text-amber-800"
                  }`}
                >
                  {summary.unbankedCashInSafe > 5
                    ? `Unbanked in Safe: ${formatCurrency(summary.unbankedCashInSafe)}`
                    : "Safe Cash 100% Banked"}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2.5">
                <Landmark className="w-6 h-6 text-blue-700 shrink-0" />
                Individual Cash Drops, Daily Banking &amp; Debtor Reconciliation
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 max-w-3xl">
                Track every attendant safe drop (e.g. 40k sold → 35k dropped → 5k float left), bank daily cash &amp;
                cheques, and reconcile bank statements against forecourt sales &amp; debtor collections.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                onClick={loadAllData}
                disabled={refreshing}
                className="rounded-xl gap-1.5"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} /> Sync
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowSqlModal(true)}
                className="rounded-xl gap-1.5 border-slate-200"
              >
                <Database className="w-4 h-4 text-blue-600" /> Copy SQL
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  exportSuperReconciliationExcel({
                    stationLabel,
                    fromDate: fromDate || "ALL",
                    toDate: toDate || "ALL",
                    summary,
                    drops: filteredDrops,
                    deposits: filteredDeposits,
                    debtorPayments: filteredDebtors,
                  })
                }
                className="rounded-xl gap-1.5 border-emerald-200 text-emerald-700 hover:bg-emerald-50"
              >
                <FileSpreadsheet className="w-4 h-4" /> Excel
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  printSuperReconciliationReport({
                    stationLabel,
                    schema: activeSchema,
                    fromDate: fromDate || "ALL",
                    toDate: toDate || "ALL",
                    summary,
                    drops: filteredDrops,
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
                onClick={() => {
                  setPreselectAttendantId(null)
                  setShowDropModal(true)
                }}
                className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-1.5 shadow-sm"
              >
                <Coins className="w-4 h-4" /> Record Cash Drop
              </Button>
              <Button
                type="button"
                onClick={() =>
                  openQuickBankModal(
                    todayIso,
                    Math.max(0, summary.unbankedCashInSafe),
                    summary.debtorCashAndCheque
                  )
                }
                className="rounded-xl bg-[#071b45] hover:bg-blue-900 text-white font-bold gap-1.5 shadow-sm"
              >
                <Landmark className="w-4 h-4" /> Bank Daily Cash
              </Button>
            </div>
          </div>

          {/* Filter Strip */}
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
                    preset === p.id
                      ? "bg-[#071b45] text-white shadow-sm"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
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
                  className="bg-transparent font-semibold text-slate-700 outline-none"
                />
                <span className="text-slate-400">→</span>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => {
                    setPreset("all")
                    setToDate(e.target.value)
                  }}
                  className="bg-transparent font-semibold text-slate-700 outline-none"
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
                  placeholder="Search drop, attendant, bank slip..."
                  className="pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium w-56 outline-none focus:border-blue-400"
                />
              </div>
            </div>
          </div>
        </div>

        {/* One-Click SQL Banner when tables aren't created in Supabase yet */}
        {tableMissing && (
          <div className="rounded-[22px] bg-gradient-to-r from-amber-50 via-white to-orange-50 border-2 border-amber-300 p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-sm">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-amber-700" />
              </div>
              <div>
                <h3 className="text-sm font-black text-amber-950">
                  Run One-Time SQL Setup in Supabase ({activeSchema}.cash_drops &amp; {activeSchema}.bank_deposits)
                </h3>
                <p className="text-xs text-amber-800 mt-0.5">
                  Copy and run the table SQL in Supabase SQL Editor so individual attendant Cash Drops (from both APK
                  and Web) and Bank Deposits persist in live PostgreSQL.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button type="button" onClick={copySqlDirect} className="bg-amber-600 hover:bg-amber-700 text-white font-bold gap-1.5">
                <Copy className="w-4 h-4" /> Copy SQL
              </Button>
              <Button type="button" variant="outline" onClick={() => setShowSqlModal(true)}>
                Preview SQL
              </Button>
            </div>
          </div>
        )}

        {/* Row 1: 6 UltraHero KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
          <UltraHeroCard
            variant="blue"
            icon={<Banknote className="w-5 h-5 text-white" />}
            label="Forecourt Cash Sales"
            value={formatCurrency(summary.forecourtCashSales)}
            sublabel="Fuel + Lubes + Gases"
            badge="CASH SALES"
            trendSeries={summary.dailyRows.slice(0, 7).reverse().map((r) => r.forecourtCashSales)}
          />
          <UltraHeroCard
            variant="emerald"
            icon={<Coins className="w-5 h-5 text-white" />}
            label="Individual Cash Drops"
            value={formatCurrency(summary.cashDropsTotal)}
            sublabel={`${summary.cashDropsCount} drops handed to office`}
            badge="DROPPED"
            trendSeries={summary.dailyRows.slice(0, 7).reverse().map((r) => r.cashDropsTotal)}
          />
          <UltraHeroCard
            variant="amber"
            icon={<Wallet className="w-5 h-5 text-white" />}
            label="Left w/ Attendants"
            value={formatCurrency(summary.cashRemainingWithAttendants)}
            sublabel="Cash sold − Drops handed in"
            badge="PUMP FLOAT"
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
            label="Banked Deposits"
            value={formatCurrency(summary.totalDepositedToBank)}
            sublabel={`${summary.reconciledDepositCount} reconciled · ${summary.pendingReconcileCount} pending`}
            badge={`${coveragePct}% BANKED`}
            trendSeries={summary.dailyRows.slice(0, 7).reverse().map((r) => r.bankedAmount)}
          />
          <UltraHeroCard
            variant={summary.unbankedCashInSafe > 50 || summary.bankReconciliationVariance < -50 ? "rose" : "emerald"}
            icon={<ShieldCheck className="w-5 h-5 text-white" />}
            label="Unbanked Office Safe"
            value={formatCurrency(summary.unbankedCashInSafe)}
            sublabel={`Stmt Var: ${summary.bankReconciliationVariance >= 0 ? "+" : ""}${formatCurrency(summary.bankReconciliationVariance)}`}
            badge={Math.abs(summary.unbankedCashInSafe) < 5 ? "CLEAR" : "TO BANK"}
          />
        </div>

        {/* Row 2: Super Ultra Treasury Waterfall + Live Attendant Cash-in-Hand Monitor */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          {/* Money Flow Reconciliation Waterfall & Chart */}
          <Card className="xl:col-span-7 bg-white/95 rounded-[24px] border border-white shadow-[0_8px_32px_rgba(15,40,90,0.06)]">
            <CardContent className="p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-blue-600" />
                    End-to-End Cash, Drops, Debtors &amp; Bank Waterfall
                  </h2>
                  <p className="text-xs text-slate-500">
                    Live reconciliation equation: (Forecourt Cash + Debtor Cash/Cheque − Paid Expenses) vs Banked +
                    Safe
                  </p>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-black border ${
                    Math.abs(summary.bankReconciliationVariance) < 5
                      ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                      : "bg-amber-50 border-amber-200 text-amber-800"
                  }`}
                >
                  Bank Coverage {coveragePct}%
                </span>
              </div>

              {/* 5-Step Flow Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                <div className="rounded-2xl bg-blue-50/80 border border-blue-200 p-3">
                  <span className="text-[10px] font-black uppercase text-blue-700">1. Forecourt Cash</span>
                  <p className="text-sm font-black font-mono text-slate-900 mt-1">
                    {formatCurrency(summary.forecourtCashSales)}
                  </p>
                  <span className="text-[10px] text-slate-500">Dropped: {formatCurrency(summary.cashDropsTotal)}</span>
                </div>
                <div className="rounded-2xl bg-purple-50/80 border border-purple-200 p-3">
                  <span className="text-[10px] font-black uppercase text-purple-700">2. Debtor Cash/Chq</span>
                  <p className="text-sm font-black font-mono text-slate-900 mt-1">
                    + {formatCurrency(summary.debtorCashAndCheque)}
                  </p>
                  <span className="text-[10px] text-slate-500">+ EFT {formatCurrency(summary.debtorBankEft)}</span>
                </div>
                <div className="rounded-2xl bg-rose-50/80 border border-rose-200 p-3">
                  <span className="text-[10px] font-black uppercase text-rose-700">3. Paid Expenses</span>
                  <p className="text-sm font-black font-mono text-rose-800 mt-1">
                    − {formatCurrency(summary.paidExpenses)}
                  </p>
                  <span className="text-[10px] text-slate-500">Approved petty cash</span>
                </div>
                <div className="rounded-2xl bg-[#071b45] text-white p-3">
                  <span className="text-[10px] font-black uppercase text-emerald-300">4. Net Safe Pool</span>
                  <p className="text-sm font-black font-mono mt-1">
                    {formatCurrency(summary.expectedTotalCashPool)}
                  </p>
                  <span className="text-[10px] text-blue-200">Required to bank</span>
                </div>
                <div className="rounded-2xl bg-emerald-50 border border-emerald-300 p-3">
                  <span className="text-[10px] font-black uppercase text-emerald-800">5. Banked &amp; Safe</span>
                  <p className="text-sm font-black font-mono text-emerald-950 mt-1">
                    {formatCurrency(summary.totalDepositedToBank)}
                  </p>
                  <span className="text-[10px] font-bold text-amber-700">
                    Safe: {formatCurrency(summary.unbankedCashInSafe)}
                  </span>
                </div>
              </div>

              {/* Daily Cash vs Drops vs Banking Bar Chart */}
              <div className="h-56 w-full pt-2">
                {chartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="day" tick={{ fontSize: 11, fill: "#475569" }} />
                      <YAxis tick={{ fontSize: 10, fill: "#64748b" }} />
                      <Tooltip
                        formatter={(value: unknown) => formatCurrency(Number(value || 0))}
                        contentStyle={{
                          borderRadius: 12,
                          borderColor: "#cbd5e1",
                          fontSize: 12,
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="Forecourt Cash" fill="#2563eb" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Cash Drops" fill="#10b981" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Debtor Cash/EFT" fill="#7c3aed" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Banked Deposits" fill="#071b45" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">
                    No cash or banking movements inside the selected date window yet.
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Live Attendant Cash-in-Hand & Drops Radar */}
          <Card className="xl:col-span-5 bg-white/95 rounded-[24px] border border-white shadow-[0_8px_32px_rgba(15,40,90,0.06)]">
            <CardContent className="p-5 flex flex-col h-full">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                    <User className="w-4 h-4 text-emerald-600" />
                    Today&apos;s Attendant Cash-in-Hand Radar
                  </h2>
                  <p className="text-xs text-slate-500">
                    Sold vs Dropped to Office vs Balance Kept at Pump ({todayIso})
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setPreselectAttendantId(null)
                    setShowDropModal(true)
                  }}
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Drop
                </Button>
              </div>

              <div className="space-y-2.5 flex-1 overflow-y-auto max-h-72 pr-1">
                {attendantStandings.length === 0 ? (
                  <div className="h-44 flex flex-col items-center justify-center text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-2xl p-4">
                    No cash sales or drops recorded today yet. Record a cash drop anytime when an attendant hands over
                    office cash.
                  </div>
                ) : (
                  attendantStandings.map((att) => (
                    <div
                      key={att.attendantId}
                      className="rounded-2xl bg-[#f8faff] border border-slate-200/80 p-3 flex items-center justify-between gap-3 hover:border-emerald-300 transition"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-slate-900 truncate">{att.fullName}</span>
                          {att.dropCountToday > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                              {att.dropCountToday} drop{att.dropCountToday > 1 ? "s" : ""}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-[11px]">
                          <span className="text-slate-500">
                            Cash Sold: <strong className="text-slate-800">{formatCurrency(att.cashSoldToday)}</strong>
                          </span>
                          <span className="text-emerald-700">
                            Dropped: <strong>{formatCurrency(att.droppedToday)}</strong>
                          </span>
                          <span className="text-amber-700">
                            With Attendant: <strong>{formatCurrency(att.remainingInHand)}</strong>
                          </span>
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setPreselectAttendantId(att.attendantId)
                          setShowDropModal(true)
                        }}
                        className="rounded-xl text-xs font-bold border-emerald-300 text-emerald-700 hover:bg-emerald-50 shrink-0"
                      >
                        Drop Cash
                      </Button>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Interactive Workbench Tabs */}
        <Card className="bg-white/95 rounded-[26px] border border-white shadow-[0_10px_40px_rgba(15,40,90,0.06)] overflow-hidden">
          <div className="px-5 pt-4 pb-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  {
                    id: "reconciliation",
                    label: `Super Reconciliation Matrix (${summary.dailyRows.length})`,
                    icon: ShieldCheck,
                  },
                  { id: "drops", label: `Individual Cash Drops (${filteredDrops.length})`, icon: Coins },
                  { id: "shift-helper", label: "Shift-Close Cash Helper (Drops + Cash)", icon: Wallet },
                  { id: "deposits", label: `Bank Deposits & Statement (${filteredDeposits.length})`, icon: Landmark },
                  { id: "debtors", label: `Debtor Collections (${filteredDebtors.length})`, icon: HandCoins },
                ] as Array<{
                  id: WorkbenchTab
                  label: string
                  icon: React.ComponentType<{ className?: string }>
                }>
              ).map((tab) => {
                const Icon = tab.icon
                const isActive = activeTab === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setStatusFilter("all")
                      setActiveTab(tab.id)
                    }}
                    className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition ${
                      isActive
                        ? "bg-[#071b45] text-white shadow-sm"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {tab.label}
                  </button>
                )
              })}
            </div>

            {activeTab === "drops" && (
              <div className="flex items-center gap-1.5 text-xs">
                <Filter className="w-3.5 h-3.5 text-slate-400" />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold"
                >
                  <option value="all">All Drop Statuses</option>
                  <option value="confirmed">In Safe / Confirmed</option>
                  <option value="banked">Banked</option>
                </select>
              </div>
            )}

            {activeTab === "deposits" && (
              <div className="flex items-center gap-1.5 text-xs">
                <Filter className="w-3.5 h-3.5 text-slate-400" />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold"
                >
                  <option value="all">All Bank Statuses</option>
                  <option value="reconciled">Bank Reconciled</option>
                  <option value="deposited">Pending Statement Verify</option>
                  <option value="discrepancy">Discrepancy Flagged</option>
                </select>
              </div>
            )}
          </div>

          <CardContent className="p-0">
            {loading ? (
              <div className="p-12 text-center text-sm text-slate-500">
                Loading live cash drops, forecourt cash sales, debtor collections, and bank deposits...
              </div>
            ) : activeTab === "reconciliation" ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-[#071b45] text-white text-[11px] uppercase tracking-wider">
                      <th className="px-4 py-3 text-left">Date</th>
                      <th className="px-3 py-3 text-right">Forecourt Cash</th>
                      <th className="px-3 py-3 text-right">Cash Drops</th>
                      <th className="px-3 py-3 text-right">Debtor Cash/Chq</th>
                      <th className="px-3 py-3 text-right">Debtor Bank EFT</th>
                      <th className="px-3 py-3 text-right">Paid Expenses</th>
                      <th className="px-3 py-3 text-right">Expected Pool</th>
                      <th className="px-3 py-3 text-right">Banked Slip</th>
                      <th className="px-3 py-3 text-right">Stmt Confirmed</th>
                      <th className="px-3 py-3 text-right">Unbanked Safe</th>
                      <th className="px-3 py-3 text-right">Bank Variance</th>
                      <th className="px-4 py-3 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {summary.dailyRows.length === 0 ? (
                      <tr>
                        <td colSpan={12} className="px-4 py-10 text-center text-slate-400">
                          No daily treasury movements found for this window.
                        </td>
                      </tr>
                    ) : (
                      summary.dailyRows.map((row) => (
                        <tr key={row.dateKey} className="hover:bg-blue-50/40 transition">
                          <td className="px-4 py-3 font-bold text-slate-900 whitespace-nowrap">{row.dateKey}</td>
                          <td className="px-3 py-3 text-right font-mono">{formatCurrency(row.forecourtCashSales)}</td>
                          <td className="px-3 py-3 text-right font-mono text-emerald-700 font-semibold">
                            {formatCurrency(row.cashDropsTotal)}{" "}
                            <span className="text-[10px] text-slate-400">({row.cashDropsCount})</span>
                          </td>
                          <td className="px-3 py-3 text-right font-mono text-purple-700">
                            {formatCurrency(row.debtorCashAndCheque)}
                          </td>
                          <td className="px-3 py-3 text-right font-mono text-indigo-700">
                            {formatCurrency(row.debtorBankEft)}
                          </td>
                          <td className="px-3 py-3 text-right font-mono text-rose-600">
                            − {formatCurrency(row.paidExpenses)}
                          </td>
                          <td className="px-3 py-3 text-right font-mono font-black text-slate-900">
                            {formatCurrency(row.expectedCashPoolToBank)}
                          </td>
                          <td className="px-3 py-3 text-right font-mono font-bold text-blue-700">
                            {formatCurrency(row.bankedAmount)}
                          </td>
                          <td className="px-3 py-3 text-right font-mono text-emerald-800">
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
                                  openQuickBankModal(row.dateKey, row.unbankedCashSafe, row.debtorCashAndCheque)
                                }
                                className="px-2.5 py-1 rounded-lg bg-[#071b45] hover:bg-blue-800 text-white text-[11px] font-bold transition"
                              >
                                Bank Now
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[10px]">
                                <CheckCircle2 className="w-3 h-3" /> Balanced
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            ) : activeTab === "drops" ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-[#071b45] text-white text-[11px] uppercase tracking-wider">
                      <th className="px-4 py-3 text-left">Drop Code &amp; Time</th>
                      <th className="px-3 py-3 text-left">Pump Attendant</th>
                      <th className="px-3 py-3 text-left">Station</th>
                      <th className="px-3 py-3 text-right">Cash Sales at Drop</th>
                      <th className="px-3 py-3 text-right">Drop Amount</th>
                      <th className="px-3 py-3 text-right">Remaining w/ Attendant</th>
                      <th className="px-3 py-3 text-left">Received By</th>
                      <th className="px-3 py-3 text-center">Status</th>
                      <th className="px-4 py-3 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredDrops.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="px-4 py-10 text-center text-slate-400">
                          No individual cash drops recorded in this period yet. Click &quot;Record Cash Drop&quot; or
                          record directly from the Android Attendant App.
                        </td>
                      </tr>
                    ) : (
                      filteredDrops.map((drop) => (
                        <tr key={drop.drop_id} className="hover:bg-emerald-50/40 transition">
                          <td className="px-4 py-3">
                            <p className="font-mono font-bold text-slate-900">
                              {drop.drop_code || `DRP-${drop.drop_id}`}
                            </p>
                            <p className="text-[10px] text-slate-500">
                              {formatDateTime(drop.drop_time || drop.created_at)}
                            </p>
                          </td>
                          <td className="px-3 py-3 font-bold text-slate-800">
                            {drop.attendant?.full_name || `Attendant #${drop.attendant_id}`}
                            {drop.pump_shift_id ? (
                              <span className="block text-[10px] font-normal text-slate-500">
                                Shift #{drop.pump_shift_id}
                              </span>
                            ) : null}
                          </td>
                          <td className="px-3 py-3 text-slate-600">{drop.station?.station_name || "Station"}</td>
                          <td className="px-3 py-3 text-right font-mono text-slate-700">
                            {formatCurrency(drop.cash_sales_at_drop)}
                          </td>
                          <td className="px-3 py-3 text-right font-mono font-black text-emerald-700 text-sm">
                            {formatCurrency(drop.drop_amount)}
                          </td>
                          <td className="px-3 py-3 text-right font-mono font-bold text-amber-700">
                            {formatCurrency(drop.remaining_cash_in_hand)}
                          </td>
                          <td className="px-3 py-3 text-slate-700">
                            <span className="font-semibold">{drop.received_by_name || "Office"}</span>
                            {drop.notes_breakdown && (
                              <span className="block text-[10px] text-slate-500 truncate max-w-[180px]">
                                {drop.notes_breakdown}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3 text-center">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                drop.status === "banked" || drop.bank_deposit_id
                                  ? "bg-blue-100 text-blue-800"
                                  : "bg-emerald-100 text-emerald-800"
                              }`}
                            >
                              {drop.bank_deposit_id ? `BANKED #${drop.bank_deposit_id}` : drop.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-center whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  printSingleCashDropReceipt(drop, drop.station?.station_name || stationLabel)
                                }
                                title="Print 80mm Drop Receipt"
                                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteDrop(drop.drop_id)}
                                title="Delete Drop"
                                className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-600"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            ) : activeTab === "shift-helper" ? (
              <div className="p-5 sm:p-6 space-y-5 bg-[#f8faff]">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200 p-4">
                  <div>
                    <h3 className="text-base font-black text-slate-900">
                      Attendant Shift-Close Cash Helper (Drops + Cash Now = Grand Total)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Separate reference calculator to help pump attendants sum all office cash drops plus remaining
                      physical cash in hand before closing a shift.
                    </p>
                  </div>
                  <select
                    value={helperStanding?.attendantId || 0}
                    onChange={(e) => {
                      const nextId = Number(e.target.value)
                      setHelperAttendantId(nextId)
                      const nextSt = attendantStandings.find((a) => a.attendantId === nextId)
                      setHelperCashCoinsText("0")
                      setHelperCashNotesText(String(nextSt?.remainingInHand ?? 0))
                    }}
                    className="px-3.5 py-2 bg-[#f8faff] border border-slate-200 rounded-xl text-xs font-bold text-slate-800"
                  >
                    {attendants.map((u) => (
                      <option key={u.user_id} value={u.user_id}>
                        {u.full_name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Live Equation Card */}
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="rounded-2xl bg-blue-50 border border-blue-200 p-4">
                    <span className="text-[10px] font-black uppercase text-blue-700">1. Individual Drops Today</span>
                    <p className="text-xl font-black font-mono text-slate-900 mt-1">
                      {formatCurrency(helperDroppedTotal)}
                    </p>
                    <span className="text-[11px] text-slate-500">{helperDropsToday.length} drop(s) in office</span>
                  </div>
                  <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4">
                    <span className="text-[10px] font-black uppercase text-amber-800">2. Cash In Hand Now</span>
                    <p className="text-xl font-black font-mono text-slate-900 mt-1">
                      + {formatCurrency(helperCashInHandNow)}
                    </p>
                    <span className="text-[11px] text-amber-800">Coins + Notes counted now</span>
                  </div>
                  <div className="rounded-2xl bg-[#071b45] text-white p-4">
                    <span className="text-[10px] font-black uppercase text-emerald-300">3. Combined Total Cash</span>
                    <p className="text-xl font-black font-mono mt-1">{formatCurrency(helperCombinedCashTotal)}</p>
                    <span className="text-[11px] text-blue-200">Total cash figure for shift summary</span>
                  </div>
                  <div
                    className={`rounded-2xl border p-4 ${
                      Math.abs(helperVarianceVsSales) < 5
                        ? "bg-emerald-50 border-emerald-300 text-emerald-950"
                        : helperVarianceVsSales < 0
                        ? "bg-rose-50 border-rose-300 text-rose-950"
                        : "bg-indigo-50 border-indigo-300 text-indigo-950"
                    }`}
                  >
                    <span className="text-[10px] font-black uppercase">
                      4. vs Cash Sold ({formatCurrency(helperStanding?.cashSoldToday || 0)})
                    </span>
                    <p className="text-xl font-black font-mono mt-1">
                      {helperVarianceVsSales >= 0 ? "+" : ""}
                      {formatCurrency(helperVarianceVsSales)}
                    </p>
                    <span className="text-[11px] font-bold">
                      {Math.abs(helperVarianceVsSales) < 5
                        ? "BALANCED"
                        : helperVarianceVsSales < 0
                        ? "SHORT"
                        : "SURPLUS"}
                    </span>
                  </div>
                </div>

                {/* Cash Now Count Inputs + Drops Breakdown */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-black uppercase text-slate-800">
                        Count Remaining Cash With Attendant Now
                      </h4>
                      {helperStanding && helperStanding.remainingInHand > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setHelperCashCoinsText("0")
                            setHelperCashNotesText(String(helperStanding.remainingInHand))
                          }}
                          className="text-[11px] font-bold text-emerald-700 hover:underline"
                        >
                          Fill Remaining ({formatCurrency(helperStanding.remainingInHand)})
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 block mb-1">Cash Coins (KES)</label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={helperCashCoinsText}
                          onChange={(e) => {
                            if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value))
                              setHelperCashCoinsText(e.target.value)
                          }}
                          className="w-full px-3 py-2 bg-[#f8faff] border border-slate-200 rounded-xl font-mono font-bold text-sm"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 block mb-1">Cash Notes (KES)</label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={helperCashNotesText}
                          onChange={(e) => {
                            if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value))
                              setHelperCashNotesText(e.target.value)
                          }}
                          className="w-full px-3 py-2 bg-[#f8faff] border border-slate-200 rounded-xl font-mono font-bold text-sm"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-black uppercase text-slate-800">
                        Individual Drops Included ({helperDropsToday.length})
                      </h4>
                      <button
                        type="button"
                        onClick={() => {
                          setPreselectAttendantId(helperStanding?.attendantId ?? null)
                          setShowDropModal(true)
                        }}
                        className="text-[11px] font-bold text-blue-600 hover:underline"
                      >
                        + Add Drop Now
                      </button>
                    </div>
                    {helperDropsToday.length === 0 ? (
                      <p className="text-xs text-slate-400 py-4 text-center">
                        No drops recorded for this attendant today yet.
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-36 overflow-y-auto">
                        {helperDropsToday.map((d) => (
                          <div
                            key={d.drop_id}
                            className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs"
                          >
                            <span className="font-mono font-bold text-slate-800">
                              {d.drop_code || `DRP-${d.drop_id}`} ·{" "}
                              {new Date(d.drop_time || d.created_at).toLocaleTimeString("en-KE", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                            <span className="font-mono font-black text-emerald-800">
                              {formatCurrency(d.drop_amount)}{" "}
                              <span className="text-[10px] font-normal text-slate-500">
                                (Left {formatCurrency(d.remaining_cash_in_hand)})
                              </span>
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : activeTab === "deposits" ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-[#071b45] text-white text-[11px] uppercase tracking-wider">
                      <th className="px-4 py-3 text-left">Deposit &amp; Date</th>
                      <th className="px-3 py-3 text-left">Bank &amp; Slip Ref</th>
                      <th className="px-3 py-3 text-left">Source / Composition</th>
                      <th className="px-3 py-3 text-right">Expected Pool</th>
                      <th className="px-3 py-3 text-right">Slip Deposited</th>
                      <th className="px-3 py-3 text-right">Bank Statement</th>
                      <th className="px-3 py-3 text-right">Variance</th>
                      <th className="px-3 py-3 text-center">Status</th>
                      <th className="px-4 py-3 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredDeposits.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="px-4 py-10 text-center text-slate-400">
                          No daily bank deposits logged yet. Click &quot;Bank Daily Cash&quot; to record cash drops
                          &amp; debtor receipts deposited to your bank.
                        </td>
                      </tr>
                    ) : (
                      filteredDeposits.map((dep) => {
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
                                {dep.bank_slip_ref ? `Slip: ${dep.bank_slip_ref}` : "No slip ref"}{" "}
                                {dep.account_number ? `· Acct ${dep.account_number}` : ""}
                              </p>
                            </td>
                            <td className="px-3 py-3 text-slate-600">
                              <span className="font-semibold capitalize">{dep.source_type.replace(/_/g, " ")}</span>
                              <span className="block text-[10px] text-slate-500">
                                Drops {formatCurrency(dep.includes_cash_drops)} · Debtors{" "}
                                {formatCurrency(dep.includes_debtor_payments)}
                              </span>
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
                                <button
                                  type="button"
                                  onClick={() => setReconcileTarget(dep)}
                                  className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold"
                                >
                                  {dep.reconciliation_status === "reconciled" ? "Re-verify" : "Reconcile Stmt"}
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
              </div>
            ) : (
              <div className="p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#f8faff] border border-purple-200 p-4">
                  <div className="flex flex-wrap items-center gap-5 text-xs">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-purple-600 block">
                        Cash &amp; Cheque Debtors (Go to Bank Deposit)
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
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-purple-200 text-xs font-bold text-purple-700 hover:bg-purple-50"
                    >
                      Manage Debtor Payments <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => openQuickBankModal(todayIso, summary.debtorCashAndCheque, summary.debtorCashAndCheque)}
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
                        <th className="px-3 py-3 text-left">Debtor / Corporate Account</th>
                        <th className="px-3 py-3 text-center">Method</th>
                        <th className="px-3 py-3 text-left">Reference / Slip / MPesa Code</th>
                        <th className="px-3 py-3 text-right">Amount</th>
                        <th className="px-3 py-3 text-left">Received By</th>
                        <th className="px-4 py-3 text-center">Treasury Route</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredDebtors.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                            No debtor repayments recorded in this window.
                          </td>
                        </tr>
                      ) : (
                        filteredDebtors.map((pay) => {
                          const pm = (pay.payment_method || "cash").toLowerCase()
                          const routeLabel =
                            pm === "bank" || pm === "eft" || pm === "rtgs"
                              ? "Direct Bank Credit"
                              : pm === "mpesa" || pm === "c2b"
                              ? "M-Pesa Till"
                              : "Office Safe -> Bank"
                          return (
                            <tr key={pay.credit_payment_id} className="hover:bg-purple-50/40 transition">
                              <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                                {formatDateTime(pay.created_at)}
                              </td>
                              <td className="px-3 py-3 font-bold text-slate-900">
                                {pay.customer_name || `Customer #${pay.credit_customer_id}`}
                              </td>
                              <td className="px-3 py-3 text-center">
                                <span className="px-2.5 py-0.5 rounded-full bg-slate-100 font-bold uppercase text-[10px]">
                                  {pay.payment_method}
                                </span>
                              </td>
                              <td className="px-3 py-3 font-mono text-slate-700">{pay.reference_number || "—"}</td>
                              <td className="px-3 py-3 text-right font-mono font-black text-slate-900">
                                {formatCurrency(pay.amount)}
                              </td>
                              <td className="px-3 py-3 text-slate-600">{pay.received_by || "Office"}</td>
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
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Modals */}
      <RecordCashDropModal
        open={showDropModal}
        onClose={() => setShowDropModal(false)}
        stations={stations}
        attendants={attendants}
        attendantStandings={attendantStandings}
        openShifts={openShifts}
        defaultAttendantId={preselectAttendantId}
        defaultStationId={selectedStationId}
        currentUser={currentUser}
        onSave={handleSaveCashDrop}
      />

      <RecordBankDepositModal
        open={showDepositModal}
        onClose={() => setShowDepositModal(false)}
        stations={stations}
        unbankedDrops={unbankedDrops}
        defaultExpectedAmount={depositDefaultExpected}
        defaultDebtorCashAmount={depositDefaultDebtorCash}
        defaultDate={depositDefaultDate}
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

      <BankingSqlModal
        open={showSqlModal}
        onClose={() => setShowSqlModal(false)}
        schema={activeSchema}
        sql={sqlScript}
      />
    </DashboardLayout>
  )
}
