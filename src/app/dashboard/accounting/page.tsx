"use client"

import React, { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import {
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  Coins,
  Database,
  FileSpreadsheet,
  Filter,
  Landmark,
  Layers,
  Loader2,
  Printer,
  RefreshCw,
  Scale,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Wallet,
} from "lucide-react"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { formatCurrency } from "@/lib/utils"
import { c2bHostClient } from "@/components/c2b-payments/c2b-intelligence"
import { getActiveDbSchema, isSupabaseConfigured, supabase } from "@/lib/supabase"
import { buildUltraFinancialReport, type UltraFinancialPack } from "@/lib/ultra-accounting-engine"
import {
  exportUltraFinancialWorkbookExcel,
  openUltraFinancialA4Print,
  type PrintPackSection,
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

interface StationOption {
  station_id: number
  station_name: string
}

type AccountingTabId =
  | "overview"
  | "pnl"
  | "trial"
  | "balance"
  | "cashbook"
  | "ledger"
  | "subledgers"
  | "reconcile"

const TABS: Array<{ id: AccountingTabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "overview", label: "Executive & 22 DB Tables", icon: BarChart3 },
  { id: "pnl", label: "Profit & Loss (IFRS)", icon: TrendingUp },
  { id: "trial", label: "Trial Balance", icon: Scale },
  { id: "balance", label: "Balance Sheet", icon: Landmark },
  { id: "cashbook", label: "Cash & M-Pesa CashBook", icon: Wallet },
  { id: "ledger", label: "General Ledgers", icon: BookOpen },
  { id: "subledgers", label: "Dips, Debtors & Payroll", icon: Layers },
  { id: "reconcile", label: "C2B & Variance Audit", icon: ShieldCheck },
]

const QUICK_FINANCE_LINKS = [
  { href: "/dashboard/reports", label: "Ultra BI Reports", tone: "from-indigo-600 to-blue-600" },
  { href: "/dashboard/payroll", label: "Kenya Payroll", tone: "from-violet-600 to-purple-600" },
  { href: "/dashboard/advances", label: "Advances", tone: "from-cyan-600 to-sky-600" },
  { href: "/dashboard/expenses", label: "Expenses", tone: "from-rose-600 to-pink-600" },
  { href: "/dashboard/vouchers", label: "Vouchers", tone: "from-amber-500 to-orange-600" },
  { href: "/dashboard/c2b-payments", label: "Live C2B", tone: "from-emerald-600 to-teal-600" },
  { href: "/dashboard/credit-customers", label: "Debtors Control", tone: "from-blue-600 to-cyan-600" },
]

function isoDateDaysAgo(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return d.toISOString().split("T")[0]
}

export default function AccountingPage() {
  const [activeTab, setActiveTab] = useState<AccountingTabId>("overview")
  const [selectedLedgerAcct, setSelectedLedgerAcct] = useState("4010")
  const [loading, setLoading] = useState(true)
  const [exportingExcel, setExportingExcel] = useState(false)

  const [stations, setStations] = useState<StationOption[]>([])
  const [dateFrom, setDateFrom] = useState(() => isoDateDaysAgo(30))
  const [dateTo, setDateTo] = useState(() => isoDateDaysAgo(0))
  const [selectedStation, setSelectedStation] = useState(0)
  const [shiftFilter, setShiftFilter] = useState<"all" | "day" | "night">("all")
  const [useEpraFallback, setUseEpraFallback] = useState(true)
  const [pack, setPack] = useState<UltraFinancialPack | null>(null)
  const [schemaName, setSchemaName] = useState("public")

  // Read optional ?tab= query param cleanly on client mount
  useEffect(() => {
    setSchemaName(getActiveDbSchema())
    if (typeof window !== "undefined") {
      const qTab = new URLSearchParams(window.location.search).get("tab")
      if (qTab && TABS.some((t) => t.id === qTab)) {
        setActiveTab(qTab as AccountingTabId)
      }
    }
  }, [])

  const loadStations = useCallback(async () => {
    if (!supabase) return
    const { data } = await supabase
      .from("stations")
      .select("station_id, station_name")
      .order("station_name")
    if (data) setStations(data as StationOption[])
  }, [])

  const fetchFinancialPack = useCallback(async () => {
    if (!isSupabaseConfigured() || !supabase) {
      toast.error("Database Not Configured", "Supabase connection unavailable")
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const result = await buildUltraFinancialReport({
        client: supabase,
        c2bHostClient,
        dateFrom,
        dateTo,
        stationId: selectedStation,
        shiftFilter,
        useEpraCostFallback: useEpraFallback,
      })
      setPack(result)
    } catch (err) {
      console.error("Failed building ultra financial report:", err)
      toast.error("Financial Consolidation Error", "Could not compile all-table ledger report")
    } finally {
      setLoading(false)
    }
  }, [dateFrom, dateTo, selectedStation, shiftFilter, useEpraFallback])

  useEffect(() => {
    loadStations()
  }, [loadStations])

  useEffect(() => {
    fetchFinancialPack()
  }, [fetchFinancialPack])

  const applyPreset = (mode: "today" | "7d" | "30d" | "90d" | "all") => {
    if (mode === "all") {
      setDateFrom("")
      setDateTo(isoDateDaysAgo(0))
    } else if (mode === "today") {
      const t = isoDateDaysAgo(0)
      setDateFrom(t)
      setDateTo(t)
    } else if (mode === "7d") {
      setDateFrom(isoDateDaysAgo(7))
      setDateTo(isoDateDaysAgo(0))
    } else if (mode === "30d") {
      setDateFrom(isoDateDaysAgo(30))
      setDateTo(isoDateDaysAgo(0))
    } else {
      setDateFrom(isoDateDaysAgo(90))
      setDateTo(isoDateDaysAgo(0))
    }
  }

  const handleExport10SheetExcel = async () => {
    if (!pack) return
    setExportingExcel(true)
    try {
      await exportUltraFinancialWorkbookExcel(pack)
      toast.success(
        "10-Sheet Enterprise Financial Workbook Exported",
        `Includes P&L, Trial Balance, Balance Sheet, CashBook, General Ledger & all ${pack.tableCoverage.length} DB tables.`
      )
    } catch (e) {
      console.error(e)
      toast.error("Excel Export Error", "Failed generating 10-sheet workbook")
    } finally {
      setExportingExcel(false)
    }
  }

  const handlePrintActiveA4 = (mode: PrintPackSection) => {
    if (!pack) return
    const ok = openUltraFinancialA4Print(pack, mode)
    if (!ok) toast.error("Popup Blocked", "Please allow popups to view the A4 Financial Audit PDF.")
  }

  const activePrintSection: PrintPackSection =
    activeTab === "pnl"
      ? "pnl"
      : activeTab === "trial"
      ? "trial"
      : activeTab === "balance"
      ? "balance"
      : activeTab === "cashbook"
      ? "cashbook"
      : activeTab === "ledger"
      ? "ledger"
      : "all"

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* 1. SUPER ULTRA PEARL-AURORA HEADER */}
        <div className="relative overflow-hidden rounded-3xl border border-indigo-200/80 bg-gradient-to-br from-white via-blue-50/70 to-emerald-50/60 p-5 sm:p-6 shadow-xl shadow-indigo-500/5">
          <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-slate-900 via-blue-900 to-indigo-800 text-white text-xs font-extrabold shadow-sm">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                  KENYA&apos;S #1 PETROL STATION FINANCIAL &amp; IFRS AUDIT SUITE
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-blue-200 text-xs font-bold text-blue-800">
                  <Database className="w-3.5 h-3.5 text-blue-600" />
                  DB Schema: {schemaName}
                </span>
                {pack && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 border border-emerald-300 text-xs font-extrabold text-emerald-900">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                    TB {pack.kpis.isTrialBalanced ? "BALANCED" : "CHECK"} &middot;{" "}
                    {pack.tableCoverage.filter((t) => t.status === "synced").length}/{pack.tableCoverage.length} Tables Live
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 flex items-center gap-3">
                <span className="p-2.5 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-md">
                  <Landmark className="w-6 h-6" />
                </span>
                P&amp;L, Trial Balance, Balance Sheet, CashBook &amp; Ledgers
              </h1>
              <p className="text-slate-600 text-sm max-w-3xl">
                Full double-entry financial consolidation across all 22 database tables: Forecourt Fuel, Lubricants, LPG Cylinders, Live Safaricom M-Pesa C2B, Tanker Refills, Underground Tank Dips, Fleet Debtors, Payment Vouchers &amp; Kenya KRA Payroll (PAYE, SHIF, NSSF, Housing Levy).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Button
                variant="outline"
                onClick={fetchFinancialPack}
                disabled={loading}
                className="rounded-xl border-indigo-200 bg-white hover:bg-indigo-50 text-indigo-700 font-bold"
              >
                <RefreshCw className={`w-4 h-4 mr-1.5 ${loading ? "animate-spin" : ""}`} /> Sync 22 Tables
              </Button>
              <Button
                variant="outline"
                onClick={() => handlePrintActiveA4(activePrintSection)}
                disabled={!pack}
                className="rounded-xl border-blue-200 bg-white hover:bg-blue-50 text-blue-800 font-bold"
              >
                <Printer className="w-4 h-4 mr-1.5" />
                {activePrintSection === "all" ? "Print A4 Audit Pack" : "Print Tab A4 PDF"}
              </Button>
              <Button
                onClick={() => handlePrintActiveA4("all")}
                disabled={!pack}
                className="rounded-xl bg-gradient-to-r from-blue-600 to-indigo-700 hover:from-blue-700 hover:to-indigo-800 text-white font-bold shadow-md"
              >
                <Printer className="w-4 h-4 mr-1.5" /> Complete A4 Board PDF
              </Button>
              <Button
                onClick={handleExport10SheetExcel}
                disabled={!pack || exportingExcel}
                className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-bold shadow-md"
              >
                {exportingExcel ? (
                  <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                ) : (
                  <FileSpreadsheet className="w-4 h-4 mr-1.5" />
                )}
                10-Sheet Audit Excel (.xlsx)
              </Button>
            </div>
          </div>

          <div className="mt-4 pt-3.5 border-t border-indigo-100/80 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mr-1">
              Connected Finance &amp; BI Suites:
            </span>
            {QUICK_FINANCE_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold text-white bg-gradient-to-r ${item.tone} shadow-sm hover:opacity-95`}
              >
                <Coins className="w-3.5 h-3.5" /> {item.label}
              </Link>
            ))}
          </div>
        </div>

        {/* 2. MASTER FILTER CONTROL BAR */}
        <Card className="border-indigo-100 bg-white shadow-sm">
          <CardContent className="p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-blue-600 text-white">
                  <Filter className="w-3.5 h-3.5" />
                </span>
                <span className="text-sm font-extrabold text-slate-800">
                  Financial Reporting Period, Station, Shift &amp; COGS Engine Filters
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "today", label: "Today" },
                    { id: "7d", label: "7 Days" },
                    { id: "30d", label: "30 Days" },
                    { id: "90d", label: "90 Days" },
                    { id: "all", label: "All History" },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p.id)}
                    className="px-2.5 py-1 rounded-lg text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">From Date</label>
                <div className="relative">
                  <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 bg-slate-50 focus:bg-white focus:border-blue-500 outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">To Date</label>
                <div className="relative">
                  <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 bg-slate-50 focus:bg-white focus:border-blue-500 outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Branch / Station</label>
                <select
                  value={selectedStation}
                  onChange={(e) => setSelectedStation(parseInt(e.target.value, 10) || 0)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 bg-slate-50 focus:bg-white focus:border-blue-500 outline-none"
                >
                  <option value={0}>All Stations Combined</option>
                  {stations.map((s) => (
                    <option key={s.station_id} value={s.station_id}>
                      {s.station_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Shift Scope</label>
                <select
                  value={shiftFilter}
                  onChange={(e) => setShiftFilter(e.target.value as "all" | "day" | "night")}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 bg-slate-50 focus:bg-white focus:border-blue-500 outline-none"
                >
                  <option value="all">All Shifts (Day &amp; Night)</option>
                  <option value="day">Day Shift (06:00&ndash;18:00)</option>
                  <option value="night">Night Shift (18:00&ndash;06:00)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Fuel COGS Costing</label>
                <select
                  value={useEpraFallback ? "epra" : "refills"}
                  onChange={(e) => setUseEpraFallback(e.target.value === "epra")}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 bg-slate-50 focus:bg-white focus:border-blue-500 outline-none"
                >
                  <option value="epra">Actual Refill Cost + EPRA Est.</option>
                  <option value="refills">Logged Tanker Refill Cost Only</option>
                </select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* 3. STATEMENT NAVIGATION TABS */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold whitespace-nowrap transition-all ${
                activeTab === tab.id
                  ? "bg-gradient-to-r from-slate-900 via-blue-700 to-indigo-600 text-white shadow-lg shadow-blue-500/20"
                  : "bg-white text-slate-700 border border-slate-200 hover:border-blue-300 hover:bg-blue-50/50"
              }`}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
            </button>
          ))}
        </div>

        {/* 4. ACTIVE FINANCIAL MODULE */}
        {loading || !pack ? (
          <div className="flex flex-col items-center justify-center py-24 rounded-3xl bg-white border border-indigo-100 shadow-sm">
            <Loader2 className="w-10 h-10 text-blue-600 animate-spin mb-3" />
            <p className="text-sm font-extrabold text-slate-700">
              Consolidating all 22 Supabase tables into IFRS Financial Statements, CashBook &amp; Trial Balance...
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Active Schema: {schemaName} &middot; Range: {dateFrom || "Inception"} &rarr; {dateTo}
            </p>
          </div>
        ) : (
          <>
            {activeTab === "overview" && (
              <AccountingOverviewPanel
                pack={pack}
                onNavigateTab={(t) => setActiveTab(t as AccountingTabId)}
              />
            )}
            {activeTab === "pnl" && <ProfitLossStatementTab pack={pack} />}
            {activeTab === "trial" && (
              <TrialBalanceStatementTab
                pack={pack}
                onSelectAccount={(code) => {
                  setSelectedLedgerAcct(code)
                  setActiveTab("ledger")
                }}
              />
            )}
            {activeTab === "balance" && <BalanceSheetStatementTab pack={pack} />}
            {activeTab === "cashbook" && <CashBookTreasuryTab pack={pack} />}
            {activeTab === "ledger" && (
              <GeneralLedgerStatementTab
                pack={pack}
                selectedAccount={selectedLedgerAcct}
                onSelectAccount={setSelectedLedgerAcct}
              />
            )}
            {activeTab === "subledgers" && <OperationsSubLedgersTab pack={pack} />}
            {activeTab === "reconcile" && <ReconciliationCenterTab pack={pack} />}
          </>
        )}
      </div>
    </DashboardLayout>
  )
}
