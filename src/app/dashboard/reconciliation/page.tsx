"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  ArrowUpRight,
  Calendar,
  Clock,
  Coins,
  Droplet,
  FileSpreadsheet,
  Fuel,
  Gauge,
  HandCoins,
  Landmark,
  Printer,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  UserMinus,
  Users,
} from "lucide-react"
import {
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  AreaChart,
  Area,
} from "recharts"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { UltraHeroCard } from "@/components/ui/ultra-hero-card"
import { UltraPagination } from "@/components/ui/ultra-pagination"
import { toast } from "@/components/ui/toast"
import { formatCurrency, formatDateTime, getErrorMessage } from "@/lib/utils"
import { supabase, isSupabaseConfigured, getActiveDbSchema } from "@/lib/supabase"
import { loadTaxConfig } from "@/lib/tax-settings"
import {
  type BankDepositRecord,
  type BankingExpenseRow,
  type BankingNonFuelSaleRow,
  type BankingPumpShiftRow,
  type BankingSaleRow,
  type CashDropRecord,
  type DebtorPaymentForBank,
  computeCashAndBankReconciliation,
  fetchBankDeposits,
  fetchCashDrops,
  toEatDateKey,
} from "@/lib/cash-drops-banking"
import {
  type EmployeeShortRecord,
  fetchEmployeeShorts,
  isShortDueForPayrollAutoDeduct,
} from "@/lib/employee-shorts"
import { loadUndergroundTanks, computeTankStockSnapshot, type UndergroundTank } from "@/lib/underground-tanks"
import { parseClosingAuditNotes } from "@/lib/shift-intelligence"
import { exportSuperReconciliationExcel, printSuperReconciliationReport } from "@/lib/banking-reconciliation-export"
import { BankMpesaCsvPanel } from "@/components/reconciliation/bank-mpesa-csv-panel"

type ReconcilePillarTab =
  | "overview"
  | "cash-bank"
  | "bank-csv"
  | "shifts-pos"
  | "c2b-mpesa"
  | "stock-tanks"
  | "debtors"
type PeriodPreset = "today" | "7d" | "30d" | "month" | "all"

function getEatToday(): string {
  const eatMs = Date.now() + 3 * 3600 * 1000
  return new Date(eatMs).toISOString().slice(0, 10)
}

function addDays(iso: string, delta: number): string {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + delta)
  return d.toISOString().slice(0, 10)
}

interface C2BRow {
  id: number
  mpesa_receipt: string
  amount: number
  phone?: string | null
  customer_name?: string | null
  station_id?: number | null
  is_linked: boolean
  linked_sale_id?: number | null
  transaction_time?: string | null
}

interface CreditCustomerRow {
  credit_customer_id: number
  customer_name: string
  phone?: string | null
  credit_limit: number
  outstanding_balance: number
  is_active: boolean
}

interface ShiftExtendedRow extends BankingPumpShiftRow {
  pump_id?: number | null
  total_liters?: number | null
  total_sales?: number | null
  mpesa_sales?: number | null
  credit_sales?: number | null
  shift_expenses?: number | null
  cash_variance?: number | null
  handover_notes?: string | null
  attendant?: { full_name?: string | null } | null
  pump?: { pump_name?: string | null } | null
  station?: { station_name?: string | null } | null
}

export default function SuperReconciliationPage() {
  const activeSchema = useMemo(() => getActiveDbSchema(), [])
  const todayIso = useMemo(() => getEatToday(), [])

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [activeTab, setActiveTab] = useState<ReconcilePillarTab>("overview")

  useEffect(() => {
    if (typeof window === "undefined") return
    const tabParam = new URLSearchParams(window.location.search).get("tab")
    if (
      tabParam === "bank-csv" ||
      tabParam === "cash-bank" ||
      tabParam === "shifts-pos" ||
      tabParam === "c2b-mpesa" ||
      tabParam === "stock-tanks" ||
      tabParam === "debtors"
    ) {
      setActiveTab(tabParam)
    }
  }, [])
  const [preset, setPreset] = useState<PeriodPreset>("30d")
  const [fromDate, setFromDate] = useState<string>(() => addDays(getEatToday(), -29))
  const [toDate, setToDate] = useState<string>(() => getEatToday())
  const [stationFilter, setStationFilter] = useState<number | "all">("all")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  // Cross-system state
  const [stations, setStations] = useState<Array<{ station_id: number; station_name: string }>>([])
  const [pumps, setPumps] = useState<Array<{ pump_id: number; pump_name: string; station_id?: number | null; fuel_type_id?: number | null; is_active?: boolean }>>([])
  const [tanks, setTanks] = useState<UndergroundTank[]>([])
  const [shifts, setShifts] = useState<ShiftExtendedRow[]>([])
  const [fuelSales, setFuelSales] = useState<Array<BankingSaleRow & { liters_sold?: number | null; price_per_liter?: number | null; fuel_type_id?: number | null; sale_id_no?: string | null }>>([])
  const [lubeSales, setLubeSales] = useState<BankingNonFuelSaleRow[]>([])
  const [gasSales, setGasSales] = useState<BankingNonFuelSaleRow[]>([])
  const [c2bList, setC2bList] = useState<C2BRow[]>([])
  const [debtorAccounts, setDebtorAccounts] = useState<CreditCustomerRow[]>([])
  const [debtorPayments, setDebtorPayments] = useState<DebtorPaymentForBank[]>([])
  const [refills, setRefills] = useState<Array<{ refill_id: number; station_id: number | null; fuel_type_id: number | null; quantity_liters: number; delivery_date?: string | null; created_at?: string | null; notes?: string | null }>>([])
  const [dips, setDips] = useState<Array<{ dip_reading_id: number; station_id: number | null; fuel_type_id: number | null; reading_liters: number; reading_type?: string | null; created_at?: string | null; notes?: string | null }>>([])
  const [expenses, setExpenses] = useState<BankingExpenseRow[]>([])
  const [vouchersTotal, setVouchersTotal] = useState(0)
  const [payrollTotal, setPayrollTotal] = useState(0)
  const [drops, setDrops] = useState<CashDropRecord[]>([])
  const [deposits, setDeposits] = useState<BankDepositRecord[]>([])
  const [shorts, setShorts] = useState<EmployeeShortRecord[]>([])

  const applyPreset = (p: PeriodPreset) => {
    setPreset(p)
    const today = getEatToday()
    if (p === "today") {
      setFromDate(today)
      setToDate(today)
    } else if (p === "7d") {
      setFromDate(addDays(today, -6))
      setToDate(today)
    } else if (p === "30d") {
      setFromDate(addDays(today, -29))
      setToDate(today)
    } else if (p === "month") {
      setFromDate(`${today.slice(0, 7)}-01`)
      setToDate(today)
    } else {
      setFromDate("")
      setToDate("")
    }
  }

  const loadAll = useCallback(async () => {
    if (!isSupabaseConfigured() || !supabase) {
      setLoading(false)
      return
    }
    setRefreshing(true)
    try {
      const client = supabase
      const [
        stRes,
        ftRes,
        pmpRes,
        shRes,
        salRes,
        lubRes,
        gasRes,
        c2bRes,
        custRes,
        payRes,
        refRes,
        dipRes,
        expRes,
        vouRes,
        payrRes,
        dropsRes,
        depsRes,
        shortsRes,
      ] = await Promise.all([
        client.from("stations").select("station_id, station_name").eq("is_active", true).order("station_name"),
        client.from("fuel_types").select("fuel_type_id, fuel_name, price_per_liter, color_code").eq("is_active", true),
        client.from("pumps").select("pump_id, pump_name, station_id, fuel_type_id, is_active"),
        client
          .from("pump_shifts")
          .select("*, attendant:users_new(full_name), pump:pumps(pump_name), station:stations(station_name)")
          .order("opening_time", { ascending: false })
          .limit(600),
        client
          .from("sales")
          .select("sale_id, sale_id_no, station_id, attendant_id, pump_shift_id, pump_id, fuel_type_id, amount, total_amount, liters_sold, price_per_liter, payment_method, transaction_status, created_at, sale_time")
          .order("created_at", { ascending: false })
          .limit(4000),
        client.from("lubricant_sales").select("sale_id, station_id, attendant_id, total_amount, payment_method, created_at, sale_time").limit(2000),
        client.from("gas_sales").select("sale_id, station_id, attendant_id, total_amount, payment_method, created_at, sale_time").limit(2000),
        client.from("c2b_transactions").select("id, mpesa_receipt, amount, phone, customer_name, station_id, is_linked, linked_sale_id, transaction_time").order("transaction_time", { ascending: false }).limit(2000),
        client.from("credit_customers").select("credit_customer_id, customer_name, phone, credit_limit, outstanding_balance, is_active"),
        client.from("credit_payments").select("credit_payment_id, credit_customer_id, amount, payment_method, reference_number, notes, received_by, created_at").order("created_at", { ascending: false }).limit(1000),
        client.from("fuel_refills").select("refill_id, station_id, fuel_type_id, quantity_liters, delivery_date, created_at, notes").limit(1000),
        client.from("dip_readings").select("dip_reading_id, station_id, fuel_type_id, reading_liters, reading_type, created_at, notes").order("created_at", { ascending: false }).limit(1000),
        client.from("expenses").select("expense_id, station_id, amount, status, expense_date, created_at").limit(1000),
        client.from("vouchers").select("amount, status, created_at").limit(1000),
        client.from("payroll").select("net_salary, payment_status, created_at").limit(500),
        fetchCashDrops({ limit: 1000 }),
        fetchBankDeposits({ limit: 500 }),
        fetchEmployeeShorts({ limit: 500 }),
      ])

      const stList = (stRes.data || []) as Array<{ station_id: number; station_name: string }>
      const ftList = (ftRes.data || []) as Array<{ fuel_type_id: number; fuel_name: string; price_per_liter?: number | null; color_code?: string | null }>
      const pmpList = (pmpRes.data || []) as Array<{ pump_id: number; pump_name: string; station_id?: number | null; fuel_type_id?: number | null; is_active?: boolean }>
      const { tanks: loadedTanks } = await loadUndergroundTanks({
        stations: stList,
        pumps: pmpList,
        fuelTypes: ftList,
      })

      const custMap = new Map<number, string>()
      ;((custRes.data || []) as CreditCustomerRow[]).forEach((c) => custMap.set(c.credit_customer_id, c.customer_name))

      const normShifts = ((shRes.data || []) as Array<Record<string, unknown>>).map((s) => ({
        ...(s as unknown as ShiftExtendedRow),
        attendant: Array.isArray(s.attendant) ? (s.attendant[0] as ShiftExtendedRow["attendant"]) : (s.attendant as ShiftExtendedRow["attendant"]),
        pump: Array.isArray(s.pump) ? (s.pump[0] as ShiftExtendedRow["pump"]) : (s.pump as ShiftExtendedRow["pump"]),
        station: Array.isArray(s.station) ? (s.station[0] as ShiftExtendedRow["station"]) : (s.station as ShiftExtendedRow["station"]),
      }))

      setStations(stList)
      setPumps(pmpList)
      setTanks(loadedTanks)
      setShifts(normShifts)
      setFuelSales((salRes.data || []) as Array<BankingSaleRow & { liters_sold?: number | null; price_per_liter?: number | null; fuel_type_id?: number | null }>)
      setLubeSales(lubRes.error ? [] : ((lubRes.data || []) as BankingNonFuelSaleRow[]))
      setGasSales(gasRes.error ? [] : ((gasRes.data || []) as BankingNonFuelSaleRow[]))
      setC2bList(c2bRes.error ? [] : ((c2bRes.data || []) as C2BRow[]))
      setDebtorAccounts((custRes.data || []) as CreditCustomerRow[])
      setDebtorPayments(
        payRes.error
          ? []
          : ((payRes.data || []) as DebtorPaymentForBank[]).map((p) => ({
              ...p,
              customer_name: custMap.get(Number(p.credit_customer_id)) || `Customer #${p.credit_customer_id}`,
            }))
      )
      setRefills(refRes.error ? [] : (refRes.data || []))
      setDips(dipRes.error ? [] : (dipRes.data || []))
      setExpenses(expRes.error ? [] : ((expRes.data || []) as BankingExpenseRow[]))
      setVouchersTotal(
        vouRes.error
          ? 0
          : ((vouRes.data || []) as Array<{ amount?: number; status?: string }>)
              .filter((v) => (v.status || "").toLowerCase() !== "rejected")
              .reduce((s, v) => s + Number(v.amount || 0), 0)
      )
      setPayrollTotal(
        payrRes.error
          ? 0
          : ((payrRes.data || []) as Array<{ net_salary?: number; payment_status?: string }>)
              .filter((p) => (p.payment_status || "").toLowerCase() === "paid")
              .reduce((s, p) => s + Number(p.net_salary || 0), 0)
      )
      setDrops(dropsRes.drops)
      setDeposits(depsRes.deposits)
      setShorts(shortsRes.shorts)
    } catch (err) {
      toast.error("Sync Failed", getErrorMessage(err))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    loadAll()
  }, [loadAll])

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

  const inRange = useCallback(
    (raw?: string | null) => {
      const dk = toEatDateKey(raw)
      if (!dk) return !fromDate && !toDate
      if (fromDate && dk < fromDate) return false
      if (toDate && dk > toDate) return false
      return true
    },
    [fromDate, toDate]
  )

  const cashBankSummary = useMemo(
    () =>
      computeCashAndBankReconciliation({
        drops,
        deposits,
        fuelSales,
        lubeSales,
        gasSales,
        debtorPayments,
        expenses,
        pumpShifts: shifts,
        fromDate,
        toDate,
        stationId: selectedStationId,
      }),
    [drops, deposits, fuelSales, lubeSales, gasSales, debtorPayments, expenses, shifts, fromDate, toDate, selectedStationId]
  )

  const scopedSales = useMemo(
    () =>
      fuelSales.filter((s) => {
        if (selectedStationId && s.station_id && s.station_id !== selectedStationId) return false
        const st = (s.transaction_status || "").toUpperCase()
        if (st === "FAILED" || st === "CANCELLED" || st === "PENDING") return false
        return inRange(s.sale_time || s.created_at)
      }),
    [fuelSales, selectedStationId, inRange]
  )

  const scopedLubes = useMemo(
    () =>
      lubeSales.filter(
        (l) => (!selectedStationId || !l.station_id || l.station_id === selectedStationId) && inRange(l.sale_time || l.created_at)
      ),
    [lubeSales, selectedStationId, inRange]
  )

  const scopedGases = useMemo(
    () =>
      gasSales.filter(
        (g) => (!selectedStationId || !g.station_id || g.station_id === selectedStationId) && inRange(g.sale_time || g.created_at)
      ),
    [gasSales, selectedStationId, inRange]
  )

  const scopedC2B = useMemo(
    () =>
      c2bList.filter(
        (c) => (!selectedStationId || !c.station_id || c.station_id === selectedStationId) && inRange(c.transaction_time)
      ),
    [c2bList, selectedStationId, inRange]
  )

  const scopedShifts = useMemo(
    () =>
      shifts.filter(
        (sh) => (!selectedStationId || !sh.station_id || sh.station_id === selectedStationId) && inRange(sh.opening_time)
      ),
    [shifts, selectedStationId, inRange]
  )

  // Revenue by channel across Fuel + Lubes + Gases
  const revenueTelemetry = useMemo(() => {
    let fuelRev = 0
    let fuelLiters = 0
    let mpesaRev = 0
    let visaRev = 0
    let creditRev = 0
    let cashRev = 0

    scopedSales.forEach((s) => {
      const amt = Number(s.total_amount ?? s.amount ?? 0)
      fuelRev += amt
      fuelLiters += Number(s.liters_sold || 0)
      const pm = (s.payment_method || "cash").toLowerCase()
      const st = (s.transaction_status || "").toLowerCase()
      if (pm === "credit" || st === "credit") creditRev += amt
      else if (pm === "mpesa" || pm === "c2b") mpesaRev += amt
      else if (pm === "visa" || pm === "card") visaRev += amt
      else cashRev += amt
    })

    let lubesRev = 0
    scopedLubes.forEach((l) => {
      const amt = Number(l.total_amount || 0)
      lubesRev += amt
      const pm = (l.payment_method || "cash").toLowerCase()
      if (pm === "credit") creditRev += amt
      else if (pm === "mpesa" || pm === "c2b") mpesaRev += amt
      else if (pm === "visa" || pm === "card") visaRev += amt
      else cashRev += amt
    })

    let gasesRev = 0
    scopedGases.forEach((g) => {
      const amt = Number(g.total_amount || 0)
      gasesRev += amt
      const pm = (g.payment_method || "mpesa").toLowerCase()
      if (pm === "credit") creditRev += amt
      else if (pm === "mpesa" || pm === "c2b") mpesaRev += amt
      else if (pm === "visa" || pm === "card") visaRev += amt
      else cashRev += amt
    })

    const c2bTotal = scopedC2B.reduce((s, c) => s + Number(c.amount || 0), 0)
    const c2bLinked = scopedC2B.filter((c) => c.is_linked).reduce((s, c) => s + Number(c.amount || 0), 0)
    const c2bUnlinked = scopedC2B.filter((c) => !c.is_linked)
    const c2bUnlinkedSum = c2bUnlinked.reduce((s, c) => s + Number(c.amount || 0), 0)

    const shiftDeclaredTotal = scopedShifts.reduce((s, sh) => s + Number(sh.total_sales || 0), 0)
    const shiftVarianceNet = scopedShifts.reduce((s, sh) => s + Number(sh.cash_variance || 0), 0)
    const shiftMeterVsPosDiff = scopedShifts.reduce((s, sh) => {
      const audit = parseClosingAuditNotes(sh.handover_notes)
      return s + Number(audit?.meterVsPosDiffLiters || 0)
    }, 0)

    return {
      totalGrossRevenue: fuelRev + lubesRev + gasesRev,
      fuelRev,
      lubesRev,
      gasesRev,
      fuelLiters,
      mpesaRev,
      visaRev,
      creditRev,
      cashRev,
      c2bTotal,
      c2bLinked,
      c2bUnlinkedCount: c2bUnlinked.length,
      c2bUnlinkedSum,
      shiftDeclaredTotal,
      shiftVarianceNet,
      shiftMeterVsPosDiff,
    }
  }, [scopedSales, scopedLubes, scopedGases, scopedC2B, scopedShifts])

  // Underground tank physical vs book stock snapshots
  const tankSnapshots = useMemo(() => {
    const targetTanks = tanks.filter((t) => !selectedStationId || t.stationId === selectedStationId)
    return targetTanks.map((tank) =>
      computeTankStockSnapshot({
        tank,
        allTanks: tanks,
        pumps,
        dips,
        refills,
        sales: fuelSales.map((s) => ({
          station_id: s.station_id ?? null,
          pump_id: (s as { pump_id?: number | null }).pump_id ?? null,
          fuel_type_id: s.fuel_type_id ?? null,
          liters_sold: Number(s.liters_sold || 0),
          sale_time: s.sale_time ?? null,
          created_at: s.created_at ?? null,
          transaction_status: s.transaction_status ?? null,
        })),
      })
    )
  }, [tanks, selectedStationId, pumps, dips, refills, fuelSales])

  const totalDebtorExposure = useMemo(
    () => debtorAccounts.reduce((s, c) => s + Number(c.outstanding_balance || 0), 0),
    [debtorAccounts]
  )
  const overLimitDebtors = useMemo(
    () => debtorAccounts.filter((c) => c.credit_limit > 0 && c.outstanding_balance > c.credit_limit),
    [debtorAccounts]
  )

  // Live Cross-System Exceptions Scanner
  const exceptionsFeed = useMemo(() => {
    const list: Array<{
      id: string
      severity: "high" | "medium" | "ok"
      title: string
      detail: string
      href: string
      actionLabel: string
    }> = []

    if (cashBankSummary.unbankedCashInSafe > 50) {
      list.push({
        id: "unbanked-safe",
        severity: "high",
        title: `Unbanked Cash in Office Safe: ${formatCurrency(cashBankSummary.unbankedCashInSafe)}`,
        detail: "Expected cash pool (Forecourt Cash + Debtor Cash/Cheques − Expenses) exceeds logged bank deposits.",
        href: "/dashboard/banking",
        actionLabel: "Bank Safe Cash",
      })
    }
    if (revenueTelemetry.c2bUnlinkedCount > 0) {
      list.push({
        id: "c2b-unlinked",
        severity: "high",
        title: `${revenueTelemetry.c2bUnlinkedCount} Unlinked M-Pesa C2B Callbacks (${formatCurrency(revenueTelemetry.c2bUnlinkedSum)})`,
        detail: "Safaricom Till callbacks awaiting pump attendant/sale allocation.",
        href: "/dashboard/c2b-payments",
        actionLabel: "Link C2B Till",
      })
    }
    if (cashBankSummary.pendingReconcileCount > 0) {
      list.push({
        id: "bank-pending",
        severity: "medium",
        title: `${cashBankSummary.pendingReconcileCount} Bank Deposit Slip(s) Awaiting Statement Verification`,
        detail: "Confirm credited bank statement figures on logged daily deposit slips.",
        href: "/dashboard/banking",
        actionLabel: "Verify Slips",
      })
    }
    if (Math.abs(revenueTelemetry.shiftVarianceNet) > 50) {
      list.push({
        id: "shift-var",
        severity: revenueTelemetry.shiftVarianceNet < 0 ? "high" : "medium",
        title: `Cumulative Shift Handover Variance: ${revenueTelemetry.shiftVarianceNet >= 0 ? "+" : ""}${formatCurrency(revenueTelemetry.shiftVarianceNet)}`,
        detail: `Across ${scopedShifts.length} shifts in window (${revenueTelemetry.shiftMeterVsPosDiff.toFixed(1)} L meter vs POS diff).`,
        href: "/dashboard/shift-history",
        actionLabel: "Audit Shifts",
      })
    }
    tankSnapshots
      .filter((sn) => sn.latestPhysicalDipLiters != null && Math.abs(sn.varianceLiters) > 25)
      .forEach((sn) => {
        list.push({
          id: `tank-${sn.tank.tankId}`,
          severity: sn.varianceLiters < 0 ? "high" : "medium",
          title: `${sn.tank.tankName} Dip Variance: ${sn.varianceLiters >= 0 ? "+" : ""}${sn.varianceLiters.toFixed(1)} L`,
          detail: `Book stock ${sn.currentBookLiters.toFixed(0)} L vs physical dip ${(sn.latestPhysicalDipLiters || 0).toFixed(0)} L.`,
          href: "/dashboard/dip-readings",
          actionLabel: "Inspect Dips",
        })
      })
    if (overLimitDebtors.length > 0) {
      list.push({
        id: "overlimit-debtors",
        severity: "medium",
        title: `${overLimitDebtors.length} Corporate Debtor(s) Over Credit Limit`,
        detail: overLimitDebtors.map((d) => `${d.customer_name} (${formatCurrency(d.outstanding_balance)})`).join(", "),
        href: "/dashboard/credit-payments",
        actionLabel: "Collect Debt",
      })
    }
    const dueShorts = shorts.filter(
      (sh) => (!selectedStationId || !sh.station_id || sh.station_id === selectedStationId) && isShortDueForPayrollAutoDeduct(sh, todayIso)
    )
    if (dueShorts.length > 0) {
      const dueAmt = dueShorts.reduce((s, sh) => s + Number(sh.remaining_balance || 0), 0)
      list.push({
        id: "payroll-shorts-due",
        severity: "high",
        title: `${dueShorts.length} Unpaid Employee Short(s) Past 2nd-of-Month Cutoff (${formatCurrency(dueAmt)})`,
        detail: "Queued for automatic salary deduction when running Monthly Payroll.",
        href: "/dashboard/shorts",
        actionLabel: "Review Shorts",
      })
    }

    if (list.length === 0) {
      list.push({
        id: "all-clear",
        severity: "ok",
        title: "All 6 Enterprise Pillars Balanced",
        detail: "Zero unbanked cash alerts, zero unlinked C2B delays, and clean dip/shift parity in this window.",
        href: "/dashboard/accounting",
        actionLabel: "Open Ledger",
      })
    }
    return list
  }, [cashBankSummary, revenueTelemetry, scopedShifts.length, tankSnapshots, overLimitDebtors, shorts, selectedStationId, todayIso])

  useEffect(() => {
    setPage(1)
  }, [activeTab, fromDate, toDate, selectedStationId])

  const pagedDailyRows = useMemo(
    () => cashBankSummary.dailyRows.slice((page - 1) * pageSize, page * pageSize),
    [cashBankSummary.dailyRows, page, pageSize]
  )
  const pagedShifts = useMemo(
    () => scopedShifts.slice((page - 1) * pageSize, page * pageSize),
    [scopedShifts, page, pageSize]
  )
  const pagedC2B = useMemo(
    () => scopedC2B.slice((page - 1) * pageSize, page * pageSize),
    [scopedC2B, page, pageSize]
  )
  const pagedTanks = useMemo(
    () => tankSnapshots.slice((page - 1) * pageSize, page * pageSize),
    [tankSnapshots, page, pageSize]
  )
  const pagedDebtors = useMemo(
    () => debtorAccounts.slice((page - 1) * pageSize, page * pageSize),
    [debtorAccounts, page, pageSize]
  )

  const dailyReconcileChart = useMemo(
    () =>
      cashBankSummary.dailyRows
        .slice(0, 14)
        .reverse()
        .map((r) => ({
          day: r.dateKey.slice(5),
          "Safe Pool": Math.round(r.expectedCashPoolToBank),
          "Cash Drops": Math.round(r.cashDropsTotal),
          Banked: Math.round(r.bankedAmount),
          "Stmt Confirmed": Math.round(r.bankStatementConfirmed),
        })),
    [cashBankSummary.dailyRows]
  )

  return (
    <DashboardLayout>
      <div className="space-y-5">
        {/* 1. COMPACT PEARL COMMAND HEADER (matches /dashboard/sales density) */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_30px_rgba(15,40,95,0.07)] p-4 sm:p-5 space-y-3.5 no-print">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className="w-12 h-12 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-[0_8px_22px_rgba(16,185,129,0.28)] ring-1 ring-white/40"
                style={{ background: "linear-gradient(135deg, #071b45 0%, #2563eb 50%, #059669 100%)" }}
              >
                <ShieldCheck className="w-6 h-6 text-emerald-300" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight truncate">
                    360° Master Audit &amp; Reconciliation Suite
                  </h1>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10.5px] font-extrabold shrink-0 ${
                      exceptionsFeed.some((e) => e.severity === "high")
                        ? "bg-rose-50 border-rose-200 text-rose-700"
                        : "bg-emerald-50 border-emerald-200 text-emerald-700"
                    }`}
                  >
                    {exceptionsFeed.filter((e) => e.severity !== "ok").length} Audit Alerts
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  Fuel meters vs POS, Safaricom M-Pesa C2B callbacks, Cash Drops, Office Banking, Debtors &amp; Tank Dips
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="hidden 2xl:flex items-center gap-1.5 mr-1">
                <Link
                  href="/dashboard/cash-drops"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold transition"
                >
                  <Coins className="w-3.5 h-3.5" /> Cash Drops
                </Link>
                <Link
                  href="/dashboard/banking"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold transition"
                >
                  <Landmark className="w-3.5 h-3.5" /> Office Banking
                </Link>
                <Link
                  href="/dashboard/shorts"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition"
                >
                  <UserMinus className="w-3.5 h-3.5" /> Shorts
                </Link>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  exportSuperReconciliationExcel({
                    companyName: companyDisplayName,
                    stationLabel,
                    fromDate: fromDate || "ALL",
                    toDate: toDate || "ALL",
                    summary: cashBankSummary,
                    drops,
                    deposits,
                    debtorPayments,
                  })
                }
                className="text-emerald-700 border-emerald-200"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Excel</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  printSuperReconciliationReport({
                    companyName: companyDisplayName,
                    stationLabel,
                    schema: activeSchema,
                    fromDate: fromDate || "ALL",
                    toDate: toDate || "ALL",
                    summary: cashBankSummary,
                    drops,
                    deposits,
                    debtorPayments,
                  })
                }
              >
                <Printer className="w-3.5 h-3.5" />
              </Button>
              <Button variant="outline" size="sm" onClick={loadAll} disabled={refreshing}>
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
              </Button>
            </div>
          </div>

          {/* Period + Station Filters */}
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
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
                  className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
                    preset === p.id
                      ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                      : "bg-[#f8fbff] text-slate-600 border-slate-200 hover:border-blue-300"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 bg-[#f8fbff] border border-slate-200 rounded-full px-3 py-1 text-xs">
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
                className="px-3 py-1.5 bg-[#f8fbff] border border-slate-200 rounded-full text-xs font-bold text-slate-700"
              >
                <option value="all">All Stations ({stations.length})</option>
                {stations.map((s) => (
                  <option key={s.station_id} value={s.station_id}>
                    {s.station_name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* 6 Master Executive KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-3 2xl:grid-cols-6 gap-3">
          <UltraHeroCard
            variant="blue"
            icon={<Fuel className="w-4 h-4" />}
            label="Gross Station Sales"
            value={formatCurrency(revenueTelemetry.totalGrossRevenue)}
            sublabel={`Fuel ${formatCurrency(revenueTelemetry.fuelRev)}`}
            badge={`${revenueTelemetry.fuelLiters.toFixed(0)} L`}
            trendSeries={dailyReconcileChart.map((d) => d["Safe Pool"])}
          />
          <UltraHeroCard
            variant="emerald"
            icon={<Smartphone className="w-4 h-4" />}
            label="M-Pesa C2B & Till"
            value={formatCurrency(revenueTelemetry.mpesaRev)}
            sublabel={`Linked ${formatCurrency(revenueTelemetry.c2bLinked)}`}
            badge={revenueTelemetry.c2bUnlinkedCount === 0 ? "100% LINK" : `${revenueTelemetry.c2bUnlinkedCount} QUEUE`}
          />
          <UltraHeroCard
            variant="cyan"
            icon={<Landmark className="w-4 h-4" />}
            label="Office Cash Banked"
            value={formatCurrency(cashBankSummary.totalDepositedToBank)}
            sublabel={`Attendant Safe Drops: ${formatCurrency(cashBankSummary.cashDropsTotal)}`}
            badge="BANK SLIPS"
            trendSeries={dailyReconcileChart.map((d) => d.Banked)}
          />
          <UltraHeroCard
            variant="purple"
            icon={<HandCoins className="w-4 h-4" />}
            label="Debtor Receivables"
            value={formatCurrency(totalDebtorExposure)}
            sublabel={`Collected ${formatCurrency(cashBankSummary.totalDebtorCollections)}`}
            badge={`${debtorAccounts.length} ACCTS`}
          />
          <UltraHeroCard
            variant="amber"
            icon={<Gauge className="w-4 h-4" />}
            label="Tank Book Stock"
            value={`${tankSnapshots.reduce((s, t) => s + t.currentBookLiters, 0).toLocaleString("en-KE", { maximumFractionDigits: 0 })} L`}
            sublabel={`${tankSnapshots.length} active tank(s)`}
            badge="STOCK"
          />
          <UltraHeroCard
            variant={exceptionsFeed.some((e) => e.severity === "high") ? "rose" : "emerald"}
            icon={<ShieldAlert className="w-4 h-4" />}
            label="Bank & Shift Var"
            value={`${cashBankSummary.bankReconciliationVariance >= 0 ? "+" : ""}${formatCurrency(cashBankSummary.bankReconciliationVariance)}`}
            sublabel={`Shifts: ${revenueTelemetry.shiftVarianceNet >= 0 ? "+" : ""}${formatCurrency(revenueTelemetry.shiftVarianceNet)}`}
            badge={Math.abs(cashBankSummary.bankReconciliationVariance) < 5 ? "CLEAN" : "CHECK"}
          />
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2 bg-white/95 rounded-2xl border border-white p-2 shadow-sm">
          {(
            [
              { id: "overview", label: "360° Exception Radar & Charts", icon: ShieldCheck },
              { id: "cash-bank", label: "Cash, Drops, Debtors & Bank Matrix", icon: Landmark },
              { id: "bank-csv", label: "Bank Statement & M-Pesa CSV Sync", icon: FileSpreadsheet },
              { id: "shifts-pos", label: `Shifts & Meters vs POS (${scopedShifts.length})`, icon: Clock },
              { id: "c2b-mpesa", label: `M-Pesa C2B Ledger (${scopedC2B.length})`, icon: Smartphone },
              { id: "stock-tanks", label: `Underground Tanks & Dips (${tankSnapshots.length})`, icon: Droplet },
              { id: "debtors", label: `Debtor Accounts & Collections (${debtorAccounts.length})`, icon: Users },
            ] as Array<{
              id: ReconcilePillarTab
              label: string
              icon: React.ComponentType<{ className?: string }>
            }>
          ).map((t) => {
            const Icon = t.icon
            const active = activeTab === t.id
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                  active ? "bg-[#071b45] text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            )
          })}
        </div>

        {loading ? (
          <Card className="bg-white/95 rounded-[24px] p-12 text-center text-sm text-slate-500">
            Auditing all station tables across fuel sales, shifts, M-Pesa C2B, debtors, tank dips, drops &amp; banking...
          </Card>
        ) : activeTab === "overview" ? (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* Live Cross-System Audit Exceptions Feed */}
            <Card className="xl:col-span-5 bg-white/95 rounded-[24px] border border-white shadow-sm">
              <CardContent className="p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-rose-600" />
                    Real-Time Station Audit Scanner
                  </h2>
                  <span className="text-[11px] font-bold text-slate-400">{todayIso}</span>
                </div>
                <div className="space-y-2.5">
                  {exceptionsFeed.map((item) => (
                    <div
                      key={item.id}
                      className={`rounded-2xl border p-3.5 flex items-start justify-between gap-3 ${
                        item.severity === "high"
                          ? "bg-rose-50/70 border-rose-200"
                          : item.severity === "medium"
                          ? "bg-amber-50/70 border-amber-200"
                          : "bg-emerald-50/70 border-emerald-200"
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <p className="text-xs font-black text-slate-900">{item.title}</p>
                        <p className="text-[11px] text-slate-600 leading-relaxed">{item.detail}</p>
                      </div>
                      <Link
                        href={item.href}
                        className="shrink-0 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-[11px] font-bold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1"
                      >
                        {item.actionLabel} <ArrowUpRight className="w-3 h-3" />
                      </Link>
                    </div>
                  ))}
                </div>

                {/* Quick Cross-Channel Reconciliation Breakdown */}
                <div className="rounded-2xl bg-[#071b45] text-white p-4 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-blue-200">Fuel Sales + Lubes + Gases</span>
                    <span className="font-mono font-bold">{formatCurrency(revenueTelemetry.totalGrossRevenue)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-emerald-200">M-Pesa + Visa + Credit Invoices</span>
                    <span className="font-mono font-bold">
                      {formatCurrency(revenueTelemetry.mpesaRev + revenueTelemetry.visaRev + revenueTelemetry.creditRev)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-amber-200">Approved Expenses + Vouchers + Paid Payroll</span>
                    <span className="font-mono font-bold">
                      {formatCurrency(cashBankSummary.paidExpenses + vouchersTotal + payrollTotal)}
                    </span>
                  </div>
                  <div className="border-t border-white/15 pt-2 flex justify-between font-black text-sm">
                    <span>Banked + Direct Debtor EFT</span>
                    <span className="text-emerald-300 font-mono">
                      {formatCurrency(cashBankSummary.totalDepositedToBank + cashBankSummary.debtorBankEft)}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Daily Treasury & Statement Reconciliation Visual Chart */}
            <Card className="xl:col-span-7 bg-white/95 rounded-[24px] border border-white shadow-sm">
              <CardContent className="p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-black text-slate-900">
                      Daily Safe Cash Pool vs Drops vs Banked vs Bank Statement
                    </h2>
                    <p className="text-xs text-slate-500">
                      14-day visual parity between forecourt collections, office cash drops, and bank deposits
                    </p>
                  </div>
                </div>
                <div className="h-72 w-full">
                  {dailyReconcileChart.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={dailyReconcileChart} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis dataKey="day" tick={{ fontSize: 11, fill: "#475569" }} />
                        <YAxis tick={{ fontSize: 10, fill: "#64748b" }} />
                        <Tooltip formatter={(val: unknown) => formatCurrency(Number(val || 0))} />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Area type="monotone" dataKey="Safe Pool" stroke="#1d4ed8" fill="#dbeafe" strokeWidth={2} />
                        <Area type="monotone" dataKey="Cash Drops" stroke="#10b981" fill="#d1fae5" strokeWidth={2} />
                        <Area type="monotone" dataKey="Stmt Confirmed" stroke="#071b45" fill="#cbd5e1" strokeWidth={2} />
                      </AreaChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-full flex items-center justify-center text-xs text-slate-400">
                      No cash or deposit data in this range.
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        ) : activeTab === "cash-bank" ? (
          <Card className="bg-white/95 rounded-[24px] border border-white shadow-sm overflow-hidden">
            <CardContent className="p-0">
              <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-black text-slate-900">Daily Cash, Drops, Debtor Receipts &amp; Bank Audit</h3>
                  <p className="text-xs text-slate-500">Record drops, bank safe cash, or verify bank statements from the Banking Suite.</p>
                </div>
                <Link
                  href="/dashboard/banking"
                  className="px-3.5 py-2 rounded-xl bg-[#071b45] text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  Open Banking Action Desk <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-[#071b45] text-white text-[11px] uppercase">
                      <th className="px-4 py-3 text-left">Date</th>
                      <th className="px-3 py-3 text-right">Forecourt Cash</th>
                      <th className="px-3 py-3 text-right">Attendant Drops</th>
                      <th className="px-3 py-3 text-right">Debtor Cash/Chq</th>
                      <th className="px-3 py-3 text-right">Debtor Bank EFT</th>
                      <th className="px-3 py-3 text-right">Expected Safe</th>
                      <th className="px-3 py-3 text-right">Banked Slip</th>
                      <th className="px-3 py-3 text-right">Stmt Confirmed</th>
                      <th className="px-4 py-3 text-right">Unbanked Safe</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pagedDailyRows.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="px-4 py-10 text-center text-slate-400">
                          No daily treasury rows found in this window.
                        </td>
                      </tr>
                    ) : (
                      pagedDailyRows.map((r) => (
                        <tr key={r.dateKey} className="hover:bg-blue-50/40">
                          <td className="px-4 py-2.5 font-bold">{r.dateKey}</td>
                          <td className="px-3 py-2.5 text-right font-mono">{formatCurrency(r.forecourtCashSales)}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-emerald-700 font-bold">
                            {formatCurrency(r.cashDropsTotal)} ({r.cashDropsCount})
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-purple-700">{formatCurrency(r.debtorCashAndCheque)}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-indigo-700">{formatCurrency(r.debtorBankEft)}</td>
                          <td className="px-3 py-2.5 text-right font-mono font-black">{formatCurrency(r.expectedCashPoolToBank)}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-blue-700">{formatCurrency(r.bankedAmount)}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-emerald-800">{formatCurrency(r.bankStatementConfirmed)}</td>
                          <td className="px-4 py-2.5 text-right font-mono font-black text-amber-700">
                            {formatCurrency(r.unbankedCashSafe)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
                <UltraPagination
                  totalItems={cashBankSummary.dailyRows.length}
                  currentPage={page}
                  pageSize={pageSize}
                  onPageChange={setPage}
                  onPageSizeChange={setPageSize}
                  itemLabel="daily reconciliation rows"
                />
              </div>
            </CardContent>
          </Card>
        ) : activeTab === "bank-csv" ? (
          <BankMpesaCsvPanel
            stationId={selectedStationId}
            bankDeposits={deposits}
            c2bRows={c2bList}
            reconciledBy=""
            onSynced={() => loadAll()}
          />
        ) : activeTab === "shifts-pos" ? (
          <Card className="bg-white/95 rounded-[24px] border border-white shadow-sm overflow-hidden">
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-[#071b45] text-white text-[11px] uppercase">
                    <th className="px-4 py-3 text-left">Shift # &amp; Attendant</th>
                    <th className="px-3 py-3 text-left">Pump</th>
                    <th className="px-3 py-3 text-center">Status</th>
                    <th className="px-3 py-3 text-right">Meter Liters</th>
                    <th className="px-3 py-3 text-right">POS vs Meter Diff</th>
                    <th className="px-3 py-3 text-right">Total Sales</th>
                    <th className="px-3 py-3 text-right">M-Pesa / Credit</th>
                    <th className="px-4 py-3 text-right">Cash Variance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedShifts.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                        No pump shifts recorded in this window.
                      </td>
                    </tr>
                  ) : (
                    pagedShifts.map((sh) => {
                      const audit = parseClosingAuditNotes(sh.handover_notes)
                      const mvDiff = Number(audit?.meterVsPosDiffLiters || 0)
                      const cVar = Number(sh.cash_variance || 0)
                      return (
                        <tr key={sh.pump_shift_id} className="hover:bg-blue-50/40">
                          <td className="px-4 py-2.5">
                            <span className="font-bold text-slate-900">
                              #{sh.pump_shift_id} · {sh.attendant?.full_name || `Attendant #${sh.attendant_id}`}
                            </span>
                            <span className="block text-[10px] text-slate-500">{formatDateTime(sh.opening_time || "")}</span>
                          </td>
                          <td className="px-3 py-2.5 font-semibold">{sh.pump?.pump_name || `Pump #${sh.pump_id}`}</td>
                          <td className="px-3 py-2.5 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                                sh.is_closed ? "bg-slate-100 text-slate-700" : "bg-emerald-100 text-emerald-700"
                              }`}
                            >
                              {sh.is_closed ? "CLOSED" : "ACTIVE"}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono">{Number(sh.total_liters || 0).toFixed(2)} L</td>
                          <td className="px-3 py-2.5 text-right font-mono">
                            {mvDiff >= 0 ? "+" : ""}
                            {mvDiff.toFixed(2)} L
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-bold">{formatCurrency(Number(sh.total_sales || 0))}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-slate-600">
                            {formatCurrency(Number(sh.mpesa_sales || 0))} / {formatCurrency(Number(sh.credit_sales || 0))}
                          </td>
                          <td className={`px-4 py-2.5 text-right font-mono font-black ${cVar < -5 ? "text-rose-600" : "text-emerald-700"}`}>
                            {cVar >= 0 ? "+" : ""}
                            {formatCurrency(cVar)}
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
              <UltraPagination
                totalItems={scopedShifts.length}
                currentPage={page}
                pageSize={pageSize}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
                itemLabel="pump shifts"
              />
            </CardContent>
          </Card>
        ) : activeTab === "c2b-mpesa" ? (
          <Card className="bg-white/95 rounded-[24px] border border-white shadow-sm overflow-hidden">
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-[#071b45] text-white text-[11px] uppercase">
                    <th className="px-4 py-3 text-left">Receipt Code</th>
                    <th className="px-3 py-3 text-left">Customer / Phone</th>
                    <th className="px-3 py-3 text-left">Time</th>
                    <th className="px-3 py-3 text-right">Amount</th>
                    <th className="px-4 py-3 text-center">Reconciliation Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedC2B.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                        No M-Pesa C2B callbacks in this window.
                      </td>
                    </tr>
                  ) : (
                    pagedC2B.map((c) => (
                      <tr key={c.id} className="hover:bg-emerald-50/40">
                        <td className="px-4 py-2.5 font-mono font-bold text-slate-900">{c.mpesa_receipt}</td>
                        <td className="px-3 py-2.5">{c.customer_name || c.phone || "Safaricom Payer"}</td>
                        <td className="px-3 py-2.5 text-slate-500">{formatDateTime(c.transaction_time || "")}</td>
                        <td className="px-3 py-2.5 text-right font-mono font-black">{formatCurrency(c.amount)}</td>
                        <td className="px-4 py-2.5 text-center">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                              c.is_linked ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-700"
                            }`}
                          >
                            {c.is_linked ? `LINKED SALE #${c.linked_sale_id || ""}` : "UNLINKED QUEUE"}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
              <UltraPagination
                totalItems={scopedC2B.length}
                currentPage={page}
                pageSize={pageSize}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
                itemLabel="M-Pesa callbacks"
              />
            </CardContent>
          </Card>
        ) : activeTab === "stock-tanks" ? (
          <Card className="bg-white/95 rounded-[24px] border border-white shadow-sm overflow-hidden">
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-[#071b45] text-white text-[11px] uppercase">
                    <th className="px-4 py-3 text-left">Underground Tank</th>
                    <th className="px-3 py-3 text-left">Grade &amp; Linked Pumps</th>
                    <th className="px-3 py-3 text-right">Anchor Dip</th>
                    <th className="px-3 py-3 text-right">Refills In</th>
                    <th className="px-3 py-3 text-right">Pump Outflow</th>
                    <th className="px-3 py-3 text-right">Expected Book</th>
                    <th className="px-3 py-3 text-right">Latest Physical</th>
                    <th className="px-4 py-3 text-right">Stock Variance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedTanks.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                        No underground tanks configured for this station scope.
                      </td>
                    </tr>
                  ) : (
                    pagedTanks.map((sn) => (
                      <tr key={sn.tank.tankId} className="hover:bg-blue-50/40">
                        <td className="px-4 py-3 font-bold text-slate-900">
                          {sn.tank.tankName}
                          <span className="block text-[10px] text-slate-500">{sn.tank.tankCode}</span>
                        </td>
                        <td className="px-3 py-3">
                          <span className="font-semibold">{sn.tank.fuelName || "Fuel"}</span>
                          <span className="block text-[10px] text-slate-500">
                            {sn.linkedPumps.map((p) => p.pump_name).join(", ") || "No linked pumps"}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right font-mono">{sn.anchorLiters.toLocaleString()} L</td>
                        <td className="px-3 py-3 text-right font-mono text-emerald-700">+ {sn.refillsSinceAnchor.toLocaleString()} L</td>
                        <td className="px-3 py-3 text-right font-mono text-rose-600">− {sn.salesSinceAnchor.toLocaleString()} L</td>
                        <td className="px-3 py-3 text-right font-mono font-black">{sn.currentBookLiters.toLocaleString()} L</td>
                        <td className="px-3 py-3 text-right font-mono">
                          {sn.latestPhysicalDipLiters != null ? `${sn.latestPhysicalDipLiters.toLocaleString()} L` : "—"}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-mono font-black ${
                            sn.varianceLiters < -25 ? "text-rose-600" : "text-emerald-700"
                          }`}
                        >
                          {sn.varianceLiters >= 0 ? "+" : ""}
                          {sn.varianceLiters.toFixed(1)} L
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
              <UltraPagination
                totalItems={tankSnapshots.length}
                currentPage={page}
                pageSize={pageSize}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
                itemLabel="underground tanks"
              />
            </CardContent>
          </Card>
        ) : (
          <Card className="bg-white/95 rounded-[24px] border border-white shadow-sm overflow-hidden">
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-[#071b45] text-white text-[11px] uppercase">
                    <th className="px-4 py-3 text-left">Corporate Debtor Account</th>
                    <th className="px-3 py-3 text-left">Phone</th>
                    <th className="px-3 py-3 text-right">Credit Limit</th>
                    <th className="px-3 py-3 text-right">Outstanding Balance</th>
                    <th className="px-4 py-3 text-center">Risk Standing</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedDebtors.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                        No corporate debtor accounts registered.
                      </td>
                    </tr>
                  ) : (
                    pagedDebtors.map((acc) => {
                      const over = acc.credit_limit > 0 && acc.outstanding_balance > acc.credit_limit
                      const isOverpay = acc.outstanding_balance < 0
                      return (
                        <tr key={acc.credit_customer_id} className="hover:bg-purple-50/40">
                          <td className="px-4 py-2.5 font-bold text-slate-900">{acc.customer_name}</td>
                          <td className="px-3 py-2.5 text-slate-500">{acc.phone || "—"}</td>
                          <td className="px-3 py-2.5 text-right font-mono">{formatCurrency(acc.credit_limit)}</td>
                          <td className="px-3 py-2.5 text-right font-mono font-black">{formatCurrency(acc.outstanding_balance)}</td>
                          <td className="px-4 py-2.5 text-center">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                                over
                                  ? "bg-rose-100 text-rose-700"
                                  : isOverpay
                                  ? "bg-blue-100 text-blue-700"
                                  : "bg-emerald-100 text-emerald-700"
                              }`}
                            >
                              {over ? "OVER LIMIT" : isOverpay ? "PREPAYMENT CREDIT" : acc.outstanding_balance === 0 ? "SETTLED" : "ACTIVE DEBTOR"}
                            </span>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
              <UltraPagination
                totalItems={debtorAccounts.length}
                currentPage={page}
                pageSize={pageSize}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
                itemLabel="debtor accounts"
              />
            </CardContent>
          </Card>
        )}
      </div>
    </DashboardLayout>
  )
}
