"use client"

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react"
import Link from "next/link"
import {
  Activity,
  BarChart3,
  CreditCard,
  Download,
  Droplets,
  FileSpreadsheet,
  FileText,
  Filter,
  Fuel,
  Gauge,
  Loader2,
  Printer,
  Receipt,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  TrendingUp,
  Truck,
  Wallet,
} from "lucide-react"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { UltraHeroCard } from "@/components/ui/ultra-hero-card"
import { toast } from "@/components/ui/toast"
import { formatCurrency, getErrorMessage } from "@/lib/utils"
import { supabase, isSupabaseConfigured } from "@/lib/supabase"
import {
  buildExecutiveReportAnalytics,
  type RptCreditCustomer,
  type RptCreditPayment,
  type RptExpense,
  type RptFuelType,
  type RptRefill,
  type RptSale,
  type RptShift,
  type RptStation,
  type RptUser,
} from "@/components/reports/reports-intelligence"
import { ReportsChartsGallery } from "@/components/reports/reports-charts"
import {
  ExecutiveReportLaunchDeck,
  ExecutiveReportsDataGrid,
  type ReportGridTab,
} from "@/components/reports/reports-datagrid"
import { DirectorsReportModal } from "@/components/reports/directors-report-modal"
import { c2bHostClient } from "@/components/c2b-payments/c2b-intelligence"
import { buildUltraFinancialReport, type UltraFinancialPack } from "@/lib/ultra-accounting-engine"
import {
  exportUltraFinancialWorkbookExcel,
  openUltraFinancialA4Print,
} from "@/lib/ultra-accounting-export"
import { AccountingOverviewPanel } from "@/components/accounting/accounting-overview"
import {
  BalanceSheetStatementTab,
  CashBookTreasuryTab,
  GeneralLedgerStatementTab,
  OperationsSubLedgersTab,
  ProfitLossStatementTab,
  ReconciliationCenterTab,
  TrialBalanceStatementTab,
} from "@/components/accounting/financial-statements-tabs"

type DatePreset = "today" | "7d" | "30d" | "90d" | "all"
type ViewMode = "financial" | "all" | "charts" | "grid" | "briefs"
type FinSubTab = "overview" | "pnl" | "trial" | "balance" | "cashbook" | "ledger" | "subledgers" | "reconcile"

function isoDateDaysAgo(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return d.toISOString().slice(0, 10)
}

function fmtL(v: number): string {
  if (!Number.isFinite(v)) return "0 L"
  if (Math.abs(v) >= 1000) return `${Math.round(v).toLocaleString()} L`
  return `${v.toFixed(1)} L`
}

export default function ReportsPage() {
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const [stations, setStations] = useState<RptStation[]>([])
  const [fuelTypes, setFuelTypes] = useState<RptFuelType[]>([])
  const [users, setUsers] = useState<RptUser[]>([])
  const [sales, setSales] = useState<RptSale[]>([])
  const [shifts, setShifts] = useState<RptShift[]>([])
  const [refills, setRefills] = useState<RptRefill[]>([])
  const [expenses, setExpenses] = useState<RptExpense[]>([])
  const [creditCustomers, setCreditCustomers] = useState<RptCreditCustomer[]>([])
  const [creditPayments, setCreditPayments] = useState<RptCreditPayment[]>([])

  // Master Filters
  const [datePreset, setDatePreset] = useState<DatePreset>("all")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [stationId, setStationId] = useState<number | null>(null)
  const [fuelTypeId, setFuelTypeId] = useState<number | null>(null)
  const [shiftFilter, setShiftFilter] = useState<"all" | "day" | "night">("all")
  const [viewMode, setViewMode] = useState<ViewMode>("all")
  const [finTab, setFinTab] = useState<FinSubTab>("pnl")
  const [selectedLedgerAcct, setSelectedLedgerAcct] = useState("4010")
  const [financialPack, setFinancialPack] = useState<UltraFinancialPack | null>(null)
  const [finLoading, setFinLoading] = useState(false)
  const [activeTab, setActiveTab] = useState<ReportGridTab>("stations")
  const [showDirectorsModal, setShowDirectorsModal] = useState(false)
  const gridRef = useRef<HTMLDivElement>(null)

  const applyPreset = (preset: DatePreset) => {
    setDatePreset(preset)
    if (preset === "all") {
      setDateFrom("")
      setDateTo("")
    } else if (preset === "today") {
      const t = isoDateDaysAgo(0)
      setDateFrom(t)
      setDateTo(t)
    } else if (preset === "7d") {
      setDateFrom(isoDateDaysAgo(7))
      setDateTo(isoDateDaysAgo(0))
    } else if (preset === "30d") {
      setDateFrom(isoDateDaysAgo(30))
      setDateTo(isoDateDaysAgo(0))
    } else {
      setDateFrom(isoDateDaysAgo(90))
      setDateTo(isoDateDaysAgo(0))
    }
  }

  const fetchData = useCallback(async (isManual = false) => {
    if (!isSupabaseConfigured() || !supabase) {
      toast.error("Database Error", "Supabase is not configured")
      setLoading(false)
      return
    }
    if (isManual) setRefreshing(true)
    else setLoading(true)

    try {
      const [stRes, ftRes, usrRes, saleRes, shRes, rfRes, expRes, ccRes, cpRes] = await Promise.all([
        supabase
          .from("stations")
          .select("station_id, station_name, station_code, city, is_online, mpesa_till_number")
          .eq("is_active", true)
          .order("station_name"),
        supabase
          .from("fuel_types")
          .select("fuel_type_id, fuel_name, color_code, price_per_liter")
          .eq("is_active", true)
          .order("fuel_name"),
        supabase.from("users_new").select("user_id, full_name").eq("is_active", true),
        supabase
          .from("sales")
          .select(
            "sale_id, sale_id_no, pump_shift_id, pump_id, station_id, fuel_type_id, attendant_id, liters_sold, amount, total_amount, price_per_liter, payment_method, transaction_status, created_at"
          )
          .order("created_at", { ascending: false })
          .limit(6000),
        supabase
          .from("pump_shifts")
          .select(
            "pump_shift_id, pump_id, station_id, attendant_id, opening_reading, closing_reading, total_liters, total_sales, cash_sales, mpesa_sales, credit_sales, cash_variance, is_closed, opening_time"
          )
          .order("opening_time", { ascending: false })
          .limit(1500),
        supabase
          .from("fuel_refills")
          .select(
            "refill_id, station_id, fuel_type_id, pump_id, quantity_liters, cost_per_liter, total_cost, delivery_date, created_at"
          )
          .order("delivery_date", { ascending: false })
          .limit(2000),
        supabase
          .from("expenses")
          .select("expense_id, expense_code, category, description, amount, station_id, vendor_name, expense_date, status, created_at")
          .order("created_at", { ascending: false })
          .limit(1000),
        supabase
          .from("credit_customers")
          .select("credit_customer_id, customer_name, credit_limit, outstanding_balance, is_active"),
        supabase
          .from("credit_payments")
          .select("credit_payment_id, credit_customer_id, amount, payment_method, created_at")
          .order("created_at", { ascending: false })
          .limit(1000),
      ])

      if (stRes.error) throw stRes.error
      if (saleRes.error) throw saleRes.error

      setStations((stRes.data as RptStation[]) || [])
      setFuelTypes((ftRes.data as RptFuelType[]) || [])
      setUsers((usrRes.data as RptUser[]) || [])
      setSales((saleRes.data as RptSale[]) || [])
      setShifts((shRes.data as RptShift[]) || [])
      setRefills((rfRes.data as RptRefill[]) || [])
      setExpenses((expRes.data as RptExpense[]) || [])
      setCreditCustomers((ccRes.data as RptCreditCustomer[]) || [])
      setCreditPayments((cpRes.data as RptCreditPayment[]) || [])
    } catch (error) {
      toast.error("Failed to Load Reports", getErrorMessage(error, "Could not query Supabase tables"))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    fetchData(false)
  }, [fetchData])

  const fetchFinancialPack = useCallback(async () => {
    if (!isSupabaseConfigured() || !supabase) return
    setFinLoading(true)
    try {
      const pack = await buildUltraFinancialReport({
        client: supabase,
        c2bHostClient,
        dateFrom,
        dateTo,
        stationId: stationId || 0,
        shiftFilter,
        useEpraCostFallback: true,
      })
      setFinancialPack(pack)
    } catch (e) {
      console.error("Failed building reports financial pack:", e)
    } finally {
      setFinLoading(false)
    }
  }, [dateFrom, dateTo, stationId, shiftFilter])

  useEffect(() => {
    fetchFinancialPack()
  }, [fetchFinancialPack])

  const analytics = useMemo(
    () =>
      buildExecutiveReportAnalytics({
        stations,
        fuelTypes,
        users,
        sales,
        shifts,
        refills,
        expenses,
        creditCustomers,
        creditPayments,
        dateFrom,
        dateTo,
        stationIdFilter: stationId,
        fuelTypeIdFilter: fuelTypeId,
      }),
    [
      stations,
      fuelTypes,
      users,
      sales,
      shifts,
      refills,
      expenses,
      creditCustomers,
      creditPayments,
      dateFrom,
      dateTo,
      stationId,
      fuelTypeId,
    ]
  )

  const kpiWaves = useMemo(() => {
    const s = analytics.chartDailySeries
    return {
      gross: s.map((d) => d.grossSales),
      liters: s.map((d) => d.litersSold),
      mpesa: s.map((d) => d.mpesaSales),
      refill: s.map((d) => d.refillCost),
      opex: s.map((d) => d.expenses),
      net: s.map((d) => Math.max(0, d.netOperating)),
      credit: s.map((d) => d.creditSales),
      shifts: analytics.stationScorecard.map((st) => st.closedShifts + st.openShifts),
    }
  }, [analytics.chartDailySeries, analytics.stationScorecard])

  // Master Executive Multi-Sheet ExcelJS Workbook (.xlsx — All 22 DB Tables + P&L + TB + BS + CashBook + Ledgers)
  const exportMasterExcelPack = async () => {
    try {
      let pack = financialPack
      if (!pack && supabase) {
        pack = await buildUltraFinancialReport({
          client: supabase,
          c2bHostClient,
          dateFrom,
          dateTo,
          stationId: stationId || 0,
          shiftFilter,
          useEpraCostFallback: true,
        })
        setFinancialPack(pack)
      }
      if (!pack) {
        toast.error("Nothing to Export", "Database connection unavailable")
        return
      }
      await exportUltraFinancialWorkbookExcel(pack)
      toast.success(
        "10-Sheet Enterprise Financial Workbook Exported",
        `Includes P&L, Trial Balance, Balance Sheet, CashBook, General Ledger & all ${pack.tableCoverage.length} DB tables.`
      )
    } catch (err) {
      toast.error("Excel Export Failed", getErrorMessage(err, "Could not build Excel workbook"))
    }
  }

  const printBoardPackA4 = async () => {
    let pack = financialPack
    if (!pack && supabase) {
      pack = await buildUltraFinancialReport({
        client: supabase,
        c2bHostClient,
        dateFrom,
        dateTo,
        stationId: stationId || 0,
        shiftFilter,
        useEpraCostFallback: true,
      })
      setFinancialPack(pack)
    }
    if (pack) {
      const ok = openUltraFinancialA4Print(pack, "all")
      if (!ok) toast.error("Popup Blocked", "Allow popups to open the A4 Board Pack PDF.")
    } else {
      window.print()
    }
  }

  // Export whichever grid tab is active to CSV
  const exportActiveTableCsv = () => {
    let rows: Record<string, string | number>[] = []
    if (activeTab === "stations") {
      rows = analytics.stationScorecard.map((s) => ({
        Station: s.stationName,
        Code: s.stationCode,
        Transactions: s.txCount,
        Liters_Sold: Number(s.litersSold.toFixed(2)),
        Gross_Revenue_KES: s.grossRevenue,
        Mpesa_KES: s.mpesaSales,
        Cash_KES: s.cashSales,
        Credit_KES: s.creditSales,
        Refill_Cost_KES: s.refillCost,
        Expenses_KES: s.expenses,
        Net_Contribution_KES: s.netContribution,
      }))
    } else if (activeTab === "fuel") {
      rows = analytics.fuelGradeMatrix.map((f) => ({
        Fuel_Grade: f.fuelName,
        Unit_Price_KES: f.unitPrice,
        Transactions: f.txCount,
        Sold_Liters: Number(f.litersSold.toFixed(2)),
        Refilled_Liters: Number(f.refilledLiters.toFixed(2)),
        Revenue_KES: f.revenue,
        Est_Gross_Profit_KES: f.estGrossProfit,
        Margin_Pct: Number(f.marginPct.toFixed(1)),
      }))
    } else if (activeTab === "attendants") {
      rows = analytics.attendantLeaderboard.map((a, idx) => ({
        Rank: idx + 1,
        Attendant: a.attendantName,
        Station: a.primaryStation,
        Shifts: a.shiftsCount,
        Transactions: a.txCount,
        Liters_Sold: Number(a.litersSold.toFixed(2)),
        Total_Sales_KES: a.totalSales,
        Mpesa_Ratio_Pct: Number(a.mpesaPct.toFixed(1)),
        Cash_Variance_KES: a.cashVariance,
      }))
    } else if (activeTab === "daily") {
      rows = analytics.dailySeriesFull.map((d) => ({
        Date: d.dateKey,
        Transactions: d.txCount,
        Liters_Sold: Number(d.litersSold.toFixed(2)),
        Gross_Sales_KES: d.grossSales,
        Mpesa_KES: d.mpesaSales,
        Cash_KES: d.cashSales,
        Credit_Sales_KES: d.creditSales,
        Credit_Paid_KES: d.creditCollected,
        Expenses_KES: d.expenses,
        Net_Operating_KES: d.netOperating,
      }))
    } else if (activeTab === "payments") {
      rows = analytics.paymentChannels.map((c) => ({
        Channel: c.channel,
        Transactions: c.txCount,
        Liters: Number(c.liters.toFixed(2)),
        Total_KES: c.amount,
        Share_Pct: Number(c.sharePct.toFixed(1)),
      }))
    } else {
      rows = analytics.expenseRows.map((e) => ({
        Code: e.code,
        Date: e.date,
        Category: e.category,
        Vendor: e.vendor,
        Description: e.description,
        Station: e.stationName,
        Status: e.status,
        Amount_KES: e.amount,
      }))
    }

    if (rows.length === 0) {
      toast.error("Nothing to Export", "Active table has no rows")
      return
    }
    const headers = Object.keys(rows[0])
    const csv = [
      headers.join(","),
      ...rows.map((r) => headers.map((h) => `"${String(r[h] ?? "").replace(/"/g, '""')}"`).join(",")),
    ].join("\n")

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `alpha-report-${activeTab}-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success("CSV Exported", `${rows.length} ${activeTab} rows downloaded`)
  }

  const handleSelectTabAndScroll = (tab: ReportGridTab) => {
    setActiveTab(tab)
    if (viewMode === "charts" || viewMode === "briefs" || viewMode === "financial") setViewMode("all")
    setTimeout(() => {
      gridRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
    }, 60)
  }

  const hasFilters =
    datePreset !== "all" || dateFrom !== "" || dateTo !== "" || stationId !== null || fuelTypeId !== null || shiftFilter !== "all"

  return (
    <DashboardLayout>
      <div className="space-y-5">
        {/* 1. MOTHER OF ALL REPORTS — PEARL EXECUTIVE COMMAND HEADER */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_8px_32px_rgba(15,40,95,0.08)] p-4 sm:p-5 space-y-3.5 no-print">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className="w-12 h-12 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-[0_10px_26px_rgba(37,99,235,0.32)] ring-1 ring-white/40"
                style={{ background: "linear-gradient(135deg, #071b45 0%, #2563eb 50%, #059669 100%)" }}
              >
                <BarChart3 className="w-6 h-6 text-emerald-300" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight truncate">
                    Alpha Energy · Enterprise Executive Reports &amp; BI Suite
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10.5px] font-extrabold">
                    <ShieldCheck className="w-3 h-3" />
                    {analytics.kpis.activeStations} Branches · {analytics.kpis.txCount.toLocaleString()} Sales ·{" "}
                    {fmtL(analytics.kpis.totalLitersSold)}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  Consolidated multi-station P&amp;L, fuel grade profitability, M-Pesa C2B cashflow, hourly forecourt rush &amp; shift audits
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="hidden 2xl:flex items-center gap-1.5 mr-1">
                <Link
                  href="/dashboard/sales"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold transition"
                >
                  <Wallet className="w-3.5 h-3.5" /> Sales
                </Link>
                <Link
                  href="/dashboard/stock-tracking"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-cyan-50 hover:bg-cyan-100 text-cyan-700 border border-cyan-200 text-xs font-bold transition"
                >
                  <Gauge className="w-3.5 h-3.5" /> Stock Audit
                </Link>
                <Link
                  href="/dashboard/station-pumps"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 text-xs font-bold transition"
                >
                  <Fuel className="w-3.5 h-3.5" /> Pumps
                </Link>
                <Link
                  href="/dashboard/credit-customers"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold transition"
                >
                  <CreditCard className="w-3.5 h-3.5" /> Credit
                </Link>
              </div>

              <Button
                variant="aurora"
                onClick={() => setShowDirectorsModal(true)}
                className="rounded-full gap-1.5 text-xs font-bold"
              >
                <FileText className="w-3.5 h-3.5" /> Directors Brief / Thermal
              </Button>
              <Button
                variant="outline"
                onClick={exportMasterExcelPack}
                className="rounded-full gap-1.5 text-xs font-bold border-emerald-200 text-emerald-700 hover:bg-emerald-50"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> 10-Sheet Audit Excel
              </Button>
              <Button
                variant="outline"
                onClick={exportActiveTableCsv}
                className="rounded-full gap-1.5 text-xs font-bold border-blue-200 text-blue-700 hover:bg-blue-50"
              >
                <Download className="w-3.5 h-3.5" /> CSV
              </Button>
              <Button
                variant="outline"
                onClick={printBoardPackA4}
                className="rounded-full gap-1.5 text-xs font-bold"
              >
                <Printer className="w-3.5 h-3.5" /> A4 Board PDF
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  fetchData(true)
                  fetchFinancialPack()
                }}
                disabled={refreshing || finLoading}
                className="rounded-full gap-1.5 text-xs font-bold"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing || finLoading ? "animate-spin" : ""}`} /> Sync All Tables
              </Button>
            </div>
          </div>

          {/* Filter & View Switcher Bar */}
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 mr-1">
                <Filter className="w-3.5 h-3.5 text-blue-600" /> Period:
              </span>
              {(
                [
                  { id: "today", label: "Today" },
                  { id: "7d", label: "7 Days" },
                  { id: "30d", label: "30 Days" },
                  { id: "90d", label: "90 Days" },
                  { id: "all", label: "All Time" },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className={`px-3 py-1 rounded-full text-xs font-bold transition ${
                    datePreset === p.id
                      ? "bg-slate-900 text-white shadow-sm"
                      : "bg-[#f4f7fc] text-slate-600 hover:bg-blue-50 hover:text-blue-700"
                  }`}
                >
                  {p.label}
                </button>
              ))}

              <select
                value={stationId ?? ""}
                onChange={(e) => setStationId(e.target.value ? Number(e.target.value) : null)}
                className="ml-1 px-3 py-1 rounded-full border border-slate-200 bg-[#f8fbff] text-xs font-semibold text-slate-800 outline-none"
              >
                <option value="">All Stations ({stations.length})</option>
                {stations.map((s) => (
                  <option key={s.station_id} value={s.station_id}>
                    {s.station_name}
                  </option>
                ))}
              </select>

              <select
                value={fuelTypeId ?? ""}
                onChange={(e) => setFuelTypeId(e.target.value ? Number(e.target.value) : null)}
                className="px-3 py-1 rounded-full border border-slate-200 bg-[#f8fbff] text-xs font-semibold text-slate-800 outline-none"
              >
                <option value="">All Fuel Grades</option>
                {fuelTypes.map((f) => (
                  <option key={f.fuel_type_id} value={f.fuel_type_id}>
                    {f.fuel_name}
                  </option>
                ))}
              </select>

              <select
                value={shiftFilter}
                onChange={(e) => setShiftFilter(e.target.value as "all" | "day" | "night")}
                className="px-3 py-1 rounded-full border border-slate-200 bg-[#f8fbff] text-xs font-semibold text-slate-800 outline-none"
              >
                <option value="all">All Shifts (Day/Night)</option>
                <option value="day">Day Shift Only</option>
                <option value="night">Night Shift Only</option>
              </select>

              <input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDatePreset("all")
                  setDateFrom(e.target.value)
                }}
                className="px-2.5 py-1 rounded-full border border-slate-200 bg-[#f8fbff] text-[11px] font-semibold outline-none"
                title="From Date"
              />
              <input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDatePreset("all")
                  setDateTo(e.target.value)
                }}
                className="px-2.5 py-1 rounded-full border border-slate-200 bg-[#f8fbff] text-[11px] font-semibold outline-none"
                title="To Date"
              />

              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    applyPreset("all")
                    setStationId(null)
                    setFuelTypeId(null)
                    setShiftFilter("all")
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold"
                >
                  <RotateCcw className="w-3 h-3" /> Reset
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1 bg-[#f4f7fc] p-1 rounded-full border border-slate-200/80">
              {[
                { id: "all" as const, label: "Full Suite + P&L" },
                { id: "financial" as const, label: "IFRS P&L · TB · BS · CashBook" },
                { id: "charts" as const, label: "8 Charts" },
                { id: "grid" as const, label: "6 Grids" },
                { id: "briefs" as const, label: "Quick Modules" },
              ].map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setViewMode(v.id)}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold transition ${
                    viewMode === v.id ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 2. 8-CARD EXECUTIVE ULTRA HERO MATRIX (3D ORBS + REAL WAVES) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <UltraHeroCard
            variant="emerald"
            icon={<TrendingUp className="w-4 h-4" />}
            label="Gross Fuel Revenue"
            value={formatCurrency(analytics.kpis.grossRevenue)}
            badge={`${analytics.kpis.txCount.toLocaleString()} Sales`}
            sublabel={`Avg ticket: ${formatCurrency(analytics.kpis.avgTicket)}`}
            trendSeries={kpiWaves.gross}
          />
          <UltraHeroCard
            variant="blue"
            icon={<Droplets className="w-4 h-4" />}
            label="Total Volume Dispensed"
            value={fmtL(analytics.kpis.totalLitersSold)}
            badge={`In: ${fmtL(analytics.kpis.totalRefillLiters)}`}
            sublabel="Across active dispensers & grades"
            trendSeries={kpiWaves.liters}
          />
          <UltraHeroCard
            variant="cyan"
            icon={<Smartphone className="w-4 h-4" />}
            label="M-Pesa Cashflow"
            value={formatCurrency(analytics.kpis.totalMpesa)}
            badge={`${analytics.kpis.mpesaSharePct}% Share`}
            sublabel={`Cash: ${formatCurrency(analytics.kpis.totalCash)}`}
            trendSeries={kpiWaves.mpesa}
          />
          <UltraHeroCard
            variant="purple"
            icon={<Truck className="w-4 h-4" />}
            label="Refill Stock Purchases"
            value={formatCurrency(analytics.kpis.totalRefillCost)}
            badge={fmtL(analytics.kpis.totalRefillLiters)}
            sublabel="Bulk & direct nozzle deliveries"
            trendSeries={kpiWaves.refill}
          />
          <UltraHeroCard
            variant="amber"
            icon={<Receipt className="w-4 h-4" />}
            label="Operating Expenses"
            value={formatCurrency(analytics.kpis.totalExpensesKes)}
            badge={`${analytics.expenseRows.length} Bills`}
            sublabel="Maintenance, utilities & station OpEx"
            trendSeries={kpiWaves.opex}
            onClick={() => handleSelectTabAndScroll("expenses")}
          />
          <UltraHeroCard
            variant="emerald"
            icon={<Wallet className="w-4 h-4" />}
            label="Est Net Contribution"
            value={formatCurrency(analytics.kpis.estNetProfit)}
            badge={`${analytics.kpis.netMarginPct.toFixed(1)}% Margin`}
            sublabel="Gross sales - refill COGS - OpEx"
            trendSeries={kpiWaves.net}
          />
          <UltraHeroCard
            variant="rose"
            icon={<CreditCard className="w-4 h-4" />}
            label="Credit Portfolio & Paid"
            value={formatCurrency(analytics.kpis.totalCredit)}
            badge={`Paid: ${formatCurrency(analytics.kpis.totalCreditCollections)}`}
            sublabel={`Stored DB debt: ${formatCurrency(analytics.kpis.totalCreditReceivables)}`}
            trendSeries={kpiWaves.credit}
          />
          <UltraHeroCard
            variant="blue"
            icon={<Activity className="w-4 h-4" />}
            label="Shift & Cash Audit"
            value={`${analytics.kpis.closedShiftsCount} Closed`}
            badge={`${analytics.kpis.openShiftsCount} Open Live`}
            sublabel={`Shift variance: ${formatCurrency(analytics.kpis.cashVarianceTotal)}`}
            trendSeries={kpiWaves.shifts}
            onClick={() => handleSelectTabAndScroll("attendants")}
          />
        </div>

        {/* Loading State */}
        {loading ? (
          <div className="bg-white/95 rounded-[26px] border border-white shadow-sm py-24 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-10 h-10 text-blue-600 animate-spin" />
            <p className="text-sm font-bold text-slate-600">
              Compiling live station sales, fuel margins, expenses, shifts &amp; M-Pesa analytics...
            </p>
          </div>
        ) : (
          <>
            {/* 3. CONSOLIDATED 22-TABLE IFRS FINANCIAL STATEMENTS SUITE (PEARL-AURORA) */}
            {(viewMode === "all" || viewMode === "financial") && (
              <div className="bg-white/95 backdrop-blur-xl rounded-[26px] border border-white shadow-[0_8px_32px_rgba(15,40,95,0.07)] p-4 sm:p-5 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
                  <div>
                    <h2 className="text-sm sm:text-base font-black text-slate-900">
                      Consolidated IFRS Financial Statements &amp; 22-Table Audit Suite
                    </h2>
                    <p className="text-xs text-slate-500">
                      Live P&amp;L, Double-Entry Trial Balance, Balance Sheet, 3-Column CashBook, General Ledgers, Tank Dips, Debtors &amp; KRA Payroll
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: "pnl", label: "Profit & Loss" },
                        { id: "trial", label: "Trial Balance" },
                        { id: "balance", label: "Balance Sheet" },
                        { id: "cashbook", label: "CashBook" },
                        { id: "ledger", label: "Ledgers" },
                        { id: "subledgers", label: "Dips · Debtors · Payroll" },
                        { id: "reconcile", label: "C2B Audit" },
                        { id: "overview", label: "22 DB Tables" },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setFinTab(t.id)}
                        className={`px-3 py-1.5 rounded-full text-xs font-bold transition ${
                          finTab === t.id
                            ? "bg-slate-900 text-white shadow-sm"
                            : "bg-[#f4f7fc] text-slate-600 hover:bg-blue-50 hover:text-blue-700"
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {finLoading || !financialPack ? (
                  <div className="py-12 flex items-center justify-center gap-2 text-slate-500 text-sm font-semibold">
                    <Loader2 className="w-5 h-5 text-blue-600 animate-spin" />
                    Consolidating all 22 tables into P&amp;L, Trial Balance, Balance Sheet &amp; CashBook...
                  </div>
                ) : (
                  <>
                    {finTab === "overview" && (
                      <AccountingOverviewPanel
                        pack={financialPack}
                        onNavigateTab={(tab) => setFinTab(tab as FinSubTab)}
                      />
                    )}
                    {finTab === "pnl" && <ProfitLossStatementTab pack={financialPack} />}
                    {finTab === "trial" && (
                      <TrialBalanceStatementTab
                        pack={financialPack}
                        onSelectAccount={(code) => {
                          setSelectedLedgerAcct(code)
                          setFinTab("ledger")
                        }}
                      />
                    )}
                    {finTab === "balance" && <BalanceSheetStatementTab pack={financialPack} />}
                    {finTab === "cashbook" && <CashBookTreasuryTab pack={financialPack} />}
                    {finTab === "ledger" && (
                      <GeneralLedgerStatementTab
                        pack={financialPack}
                        selectedAccount={selectedLedgerAcct}
                        onSelectAccount={setSelectedLedgerAcct}
                      />
                    )}
                    {finTab === "subledgers" && <OperationsSubLedgersTab pack={financialPack} />}
                    {finTab === "reconcile" && <ReconciliationCenterTab pack={financialPack} />}
                  </>
                )}
              </div>
            )}

            {/* 4. SIDE-BY-SIDE FUNCTIONAL BRIEF & QUICK-LAUNCH CARDS */}
            {(viewMode === "all" || viewMode === "briefs") && (
              <ExecutiveReportLaunchDeck
                onSelectTab={handleSelectTabAndScroll}
                onExportPackExcel={exportMasterExcelPack}
              />
            )}

            {/* 4. MASSIVE 8-CHART GRAPHICAL BI GALLERY */}
            {(viewMode === "all" || viewMode === "charts") && (
              <ReportsChartsGallery
                dailySeries={analytics.chartDailySeries}
                hourlyBuckets={analytics.hourlyBuckets}
                stationScorecard={analytics.stationScorecard}
                fuelGradeMatrix={analytics.fuelGradeMatrix}
                paymentChannels={analytics.paymentChannels}
                expenseCategories={analytics.expenseCategories}
                radarStationSeries={analytics.radarStationSeries}
                top3Stations={analytics.top3Stations}
                financialBridge={analytics.financialBridge}
              />
            )}

            {/* 5. 6-TAB MASSIVE EXECUTIVE DATAGRIDS */}
            {(viewMode === "all" || viewMode === "grid") && (
              <div ref={gridRef}>
                <ExecutiveReportsDataGrid
                  activeTab={activeTab}
                  onTabChange={setActiveTab}
                  stationScorecard={analytics.stationScorecard}
                  fuelGradeMatrix={analytics.fuelGradeMatrix}
                  attendantLeaderboard={analytics.attendantLeaderboard}
                  dailySeriesFull={analytics.dailySeriesFull}
                  paymentChannels={analytics.paymentChannels}
                  expenseRows={analytics.expenseRows}
                  onExportActiveCsv={exportActiveTableCsv}
                />
              </div>
            )}
          </>
        )}
      </div>

      <DirectorsReportModal
        open={showDirectorsModal}
        onClose={() => setShowDirectorsModal(false)}
        initialStationId={stationId}
        initialDateFrom={dateFrom || undefined}
        initialDateTo={dateTo || undefined}
        initialShiftWindow={shiftFilter}
      />
    </DashboardLayout>
  )
}
