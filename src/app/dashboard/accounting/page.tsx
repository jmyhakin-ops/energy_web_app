"use client"

import React, { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import {
  BarChart3,
  BookOpen,
  Coins,
  FileSpreadsheet,
  Filter,
  Landmark,
  Layers,
  Loader2,
  Printer,
  RefreshCw,
  RotateCcw,
  Scale,
  ShieldCheck,
  Smartphone,
  TrendingUp,
  Wallet,
} from "lucide-react"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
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

type DatePreset = "today" | "7d" | "30d" | "90d" | "all"

const TABS: Array<{ id: AccountingTabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "overview", label: "Overview & 22 Tables", icon: BarChart3 },
  { id: "pnl", label: "Profit & Loss", icon: TrendingUp },
  { id: "trial", label: "Trial Balance", icon: Scale },
  { id: "balance", label: "Balance Sheet", icon: Landmark },
  { id: "cashbook", label: "Cash & M-Pesa Book", icon: Wallet },
  { id: "ledger", label: "General Ledgers", icon: BookOpen },
  { id: "subledgers", label: "Dips, Debtors & Payroll", icon: Layers },
  { id: "reconcile", label: "C2B & Variance", icon: ShieldCheck },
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
  const [datePreset, setDatePreset] = useState<DatePreset>("30d")
  const [dateFrom, setDateFrom] = useState(() => isoDateDaysAgo(30))
  const [dateTo, setDateTo] = useState(() => isoDateDaysAgo(0))
  const [selectedStation, setSelectedStation] = useState(0)
  const [shiftFilter, setShiftFilter] = useState<"all" | "day" | "night">("all")
  const [useEpraFallback, setUseEpraFallback] = useState(true)
  const [pack, setPack] = useState<UltraFinancialPack | null>(null)
  const [schemaName, setSchemaName] = useState("public")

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

  const applyPreset = (mode: DatePreset) => {
    setDatePreset(mode)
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

  const syncedCount = pack ? pack.tableCoverage.filter((t) => t.status === "synced").length : 0
  const hasFilters =
    datePreset !== "30d" || selectedStation !== 0 || shiftFilter !== "all" || !useEpraFallback

  return (
    <DashboardLayout>
      <div className="space-y-5">
        {/* 1. SIGNATURE PEARL-WHITE FROSTED COMMAND HEADER (Matches Reports, C2B & Gases) */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_8px_32px_rgba(15,40,95,0.08)] p-4 sm:p-5 space-y-3.5 no-print">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className="w-12 h-12 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-[0_10px_26px_rgba(37,99,235,0.32)] ring-1 ring-white/40"
                style={{ background: "linear-gradient(135deg, #071b45 0%, #2563eb 50%, #059669 100%)" }}
              >
                <Landmark className="w-6 h-6 text-emerald-300" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight truncate">
                    Alpha Energy &middot; IFRS Financial Accounting &amp; General Ledger
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10.5px] font-extrabold shrink-0">
                    <ShieldCheck className="w-3 h-3" />
                    DB: {schemaName} &middot;{" "}
                    {pack ? `TB ${pack.kpis.isTrialBalanced ? "Balanced" : "Check"} · ${syncedCount}/22 Tables` : "Syncing"}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  Real-time P&amp;L, Double-Entry Trial Balance, Balance Sheet, 3-Column CashBook, Ledgers, Tank Dips, Debtors &amp; KRA Payroll
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="hidden 2xl:flex items-center gap-1.5 mr-1">
                <Link
                  href="/dashboard/reports"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold transition"
                >
                  <BarChart3 className="w-3.5 h-3.5" /> Reports
                </Link>
                <Link
                  href="/dashboard/c2b-payments"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold transition"
                >
                  <Smartphone className="w-3.5 h-3.5" /> Live C2B
                </Link>
                <Link
                  href="/dashboard/payroll"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 text-xs font-bold transition"
                >
                  <Coins className="w-3.5 h-3.5" /> Payroll
                </Link>
              </div>

              <Button
                variant="outline"
                onClick={handleExport10SheetExcel}
                disabled={!pack || exportingExcel}
                className="rounded-full gap-1.5 text-xs font-bold border-emerald-200 text-emerald-700 hover:bg-emerald-50"
              >
                {exportingExcel ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                )}
                10-Sheet Audit Excel
              </Button>
              <Button
                variant="outline"
                onClick={() => handlePrintActiveA4("all")}
                disabled={!pack}
                className="rounded-full gap-1.5 text-xs font-bold border-blue-200 text-blue-700 hover:bg-blue-50"
              >
                <Printer className="w-3.5 h-3.5" /> A4 Board PDF
              </Button>
              {activePrintSection !== "all" && (
                <Button
                  variant="outline"
                  onClick={() => handlePrintActiveA4(activePrintSection)}
                  disabled={!pack}
                  className="rounded-full gap-1.5 text-xs font-bold"
                >
                  <Printer className="w-3.5 h-3.5" /> Print Tab
                </Button>
              )}
              <Button
                variant="outline"
                onClick={fetchFinancialPack}
                disabled={loading}
                className="rounded-full gap-1.5 text-xs font-bold"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Sync
              </Button>
            </div>
          </div>

          {/* Filter Pills Row (Exact Match to Reports / C2B Command Bar) */}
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
                value={selectedStation}
                onChange={(e) => setSelectedStation(parseInt(e.target.value, 10) || 0)}
                className="ml-1 px-3 py-1 rounded-full border border-slate-200 bg-[#f8fbff] text-xs font-semibold text-slate-800 outline-none"
              >
                <option value={0}>All Stations ({stations.length})</option>
                {stations.map((s) => (
                  <option key={s.station_id} value={s.station_id}>
                    {s.station_name}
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

              <select
                value={useEpraFallback ? "epra" : "refills"}
                onChange={(e) => setUseEpraFallback(e.target.value === "epra")}
                className="px-3 py-1 rounded-full border border-slate-200 bg-[#f8fbff] text-xs font-semibold text-slate-800 outline-none"
              >
                <option value="epra">COGS: Refill + EPRA Est.</option>
                <option value="refills">COGS: Tanker Refills Only</option>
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
                    applyPreset("30d")
                    setSelectedStation(0)
                    setShiftFilter("all")
                    setUseEpraFallback(true)
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold"
                >
                  <RotateCcw className="w-3 h-3" /> Reset
                </button>
              )}
            </div>
          </div>
        </div>

        {/* 2. SLEEK PEARL PILL TAB SWITCHER (Matches ExecutiveReportsDataGrid) */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[22px] border border-white shadow-[0_6px_24px_rgba(15,40,95,0.06)] p-1.5 flex items-center gap-1.5 overflow-x-auto no-print">
          {TABS.map((tab) => {
            const active = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
                  active
                    ? "bg-slate-900 text-white shadow-sm"
                    : "text-slate-600 hover:bg-[#f4f7fc] hover:text-slate-900"
                }`}
              >
                <tab.icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            )
          })}
        </div>

        {/* 3. ACTIVE FINANCIAL STATEMENT VIEW */}
        {loading || !pack ? (
          <div className="bg-white/95 backdrop-blur-xl rounded-[26px] border border-white shadow-[0_8px_32px_rgba(15,40,95,0.07)] py-20 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-9 h-9 text-blue-600 animate-spin" />
            <p className="text-sm font-bold text-slate-600">
              Consolidating all 22 Supabase tables into IFRS P&amp;L, Trial Balance, Balance Sheet &amp; CashBook...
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
