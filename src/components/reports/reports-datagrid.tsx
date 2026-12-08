"use client"

import React, { useState } from "react"
import Link from "next/link"
import {
  ArrowUpRight,
  Award,
  Building2,
  Calendar,
  CreditCard,
  Download,
  FileSpreadsheet,
  Fuel,
  Gauge,
  Receipt,
  ShieldCheck,
  Smartphone,
  Table2,
  Truck,
  Users,
  Wallet,
} from "lucide-react"
import { formatCurrency, formatDate, formatExactPrice } from "@/lib/utils"
import type {
  AttendantRankRow,
  DailyReportPoint,
  EnrichedExpenseRow,
  FuelGradeAnalyticsRow,
  PaymentChannelRow,
  StationScorecardRow,
} from "./reports-intelligence"

export type ReportGridTab =
  | "stations"
  | "fuel"
  | "attendants"
  | "daily"
  | "payments"
  | "expenses"

function fmtL(v: number): string {
  if (!Number.isFinite(v)) return "0 L"
  if (Math.abs(v) >= 1000) return `${Math.round(v).toLocaleString()} L`
  return `${v.toFixed(1)} L`
}

// ==================== 1. SIDE-BY-SIDE MODULE LAUNCH & BRIEF DECK ====================

export function ExecutiveReportLaunchDeck({
  onSelectTab,
  onExportPackExcel,
}: {
  onSelectTab: (tab: ReportGridTab) => void
  onExportPackExcel: () => void
}) {
  const suites = [
    {
      title: "Branch P&L Scorecard",
      sub: "Station sales, refills & OpEx margins",
      href: "/dashboard/stations",
      tab: "stations" as ReportGridTab,
      icon: Building2,
      tone: "from-blue-600 to-indigo-600",
      bg: "bg-blue-50/70 border-blue-100 hover:border-blue-300",
    },
    {
      title: "Sales & POS Ledger",
      sub: "Live forecourt receipts & tenders",
      href: "/dashboard/sales",
      tab: "payments" as ReportGridTab,
      icon: Wallet,
      tone: "from-emerald-600 to-teal-600",
      bg: "bg-emerald-50/70 border-emerald-100 hover:border-emerald-300",
    },
    {
      title: "Stock Dip & Variance",
      sub: "Opening vs closing tank calibration",
      href: "/dashboard/stock-tracking",
      tab: "fuel" as ReportGridTab,
      icon: Gauge,
      tone: "from-cyan-600 to-blue-600",
      bg: "bg-cyan-50/70 border-cyan-100 hover:border-cyan-300",
    },
    {
      title: "Station Pumps Matrix",
      sub: "Nozzle refills, remaining & meters",
      href: "/dashboard/station-pumps",
      tab: "fuel" as ReportGridTab,
      icon: Fuel,
      tone: "from-purple-600 to-indigo-600",
      bg: "bg-purple-50/70 border-purple-100 hover:border-purple-300",
    },
    {
      title: "M-Pesa C2B & Till",
      sub: "Live Safaricom callback matching",
      href: "/dashboard/c2b-payments",
      tab: "payments" as ReportGridTab,
      icon: Smartphone,
      tone: "from-teal-600 to-emerald-600",
      bg: "bg-teal-50/70 border-teal-100 hover:border-teal-300",
    },
    {
      title: "Credit & Fleet Debt",
      sub: "Corporate credit sales & settlements",
      href: "/dashboard/credit-customers",
      tab: "daily" as ReportGridTab,
      icon: CreditCard,
      tone: "from-violet-600 to-purple-700",
      bg: "bg-violet-50/70 border-violet-100 hover:border-violet-300",
    },
    {
      title: "Attendant Leaderboard",
      sub: "Staff volume, M-Pesa ratio & shifts",
      href: "/dashboard/shifts",
      tab: "attendants" as ReportGridTab,
      icon: Users,
      tone: "from-amber-500 to-orange-600",
      bg: "bg-amber-50/70 border-amber-100 hover:border-amber-300",
    },
    {
      title: "OpEx & Cost Control",
      sub: "Vendor bills, maintenance & utilities",
      href: "/dashboard/expenses",
      tab: "expenses" as ReportGridTab,
      icon: Receipt,
      tone: "from-rose-600 to-orange-600",
      bg: "bg-rose-50/70 border-rose-100 hover:border-rose-300",
    },
  ]

  return (
    <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_28px_rgba(15,40,95,0.06)] p-4 sm:p-5 space-y-3.5 no-print">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            Side-by-Side Functional Report Modules
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Focus a ledger grid below or launch directly into the live sub-module console
          </p>
        </div>
        <button
          type="button"
          onClick={onExportPackExcel}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-900 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition"
        >
          <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-300" /> Download Master Executive Pack (.xls)
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {suites.map((s) => {
          const Icon = s.icon
          return (
            <div
              key={s.title}
              className={`rounded-2xl border p-3.5 transition-all flex flex-col justify-between gap-3 ${s.bg}`}
            >
              <div className="flex items-start gap-2.5">
                <div
                  className={`w-9 h-9 rounded-xl bg-gradient-to-br ${s.tone} text-white flex items-center justify-center shrink-0 shadow-sm`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-black text-slate-900 truncate">{s.title}</p>
                  <p className="text-[10.5px] text-slate-500 leading-snug mt-0.5">{s.sub}</p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/80">
                <button
                  type="button"
                  onClick={() => onSelectTab(s.tab)}
                  className="text-[10.5px] font-black text-slate-800 hover:text-blue-700 transition"
                >
                  Inspect Grid Table →
                </button>
                <Link
                  href={s.href}
                  className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg bg-white text-slate-700 hover:text-blue-700 border border-slate-200 text-[10px] font-bold transition"
                >
                  Open <ArrowUpRight className="w-3 h-3" />
                </Link>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ==================== 2. 6-TAB MASSIVE EXECUTIVE REPORTS DATAGRID ====================

export function ExecutiveReportsDataGrid({
  activeTab,
  onTabChange,
  stationScorecard,
  fuelGradeMatrix,
  attendantLeaderboard,
  dailySeriesFull,
  paymentChannels,
  expenseRows,
  onExportActiveCsv,
}: {
  activeTab: ReportGridTab
  onTabChange: (t: ReportGridTab) => void
  stationScorecard: StationScorecardRow[]
  fuelGradeMatrix: FuelGradeAnalyticsRow[]
  attendantLeaderboard: AttendantRankRow[]
  dailySeriesFull: DailyReportPoint[]
  paymentChannels: PaymentChannelRow[]
  expenseRows: EnrichedExpenseRow[]
  onExportActiveCsv: () => void
}) {
  const [compact, setCompact] = useState(false)
  const pad = compact ? "py-2 px-3" : "py-3 px-3.5"

  const tabs: { id: ReportGridTab; label: string; count: number; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: "stations", label: "Station P&L Scorecard", count: stationScorecard.length, icon: Building2 },
    { id: "fuel", label: "Fuel Grades & Margins", count: fuelGradeMatrix.length, icon: Fuel },
    { id: "attendants", label: "Attendant Leaderboard", count: attendantLeaderboard.length, icon: Users },
    { id: "daily", label: "Daily Audit P&L", count: dailySeriesFull.length, icon: Calendar },
    { id: "payments", label: "Payment Channels", count: paymentChannels.length, icon: Smartphone },
    { id: "expenses", label: "Operating Expenses", count: expenseRows.length, icon: Truck },
  ]

  return (
    <div className="bg-white/95 backdrop-blur-xl rounded-[26px] border border-white shadow-[0_8px_32px_rgba(15,40,95,0.07)] overflow-hidden">
      {/* Toolbar */}
      <div className="p-4 sm:p-5 border-b border-slate-100 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-slate-900 via-blue-700 to-emerald-600 text-white flex items-center justify-center shadow-sm">
              <Table2 className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-slate-900">
                Multi-Module Executive Financial &amp; Operations DataGrids
              </h3>
              <p className="text-xs text-slate-500">
                Switch across 6 deep-dive ledgers synchronized across all stations, pumps &amp; shifts
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            <button
              type="button"
              onClick={() => setCompact((c) => !c)}
              className="px-3 py-1.5 rounded-full bg-[#f4f7fc] hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition"
            >
              {compact ? "Comfortable Rows" : "Compact Rows"}
            </button>
            <button
              type="button"
              onClick={onExportActiveCsv}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold transition"
            >
              <Download className="w-3.5 h-3.5" /> Export Active Table (.csv)
            </button>
          </div>
        </div>

        {/* Tab Pills */}
        <div className="flex flex-wrap gap-1.5 no-print">
          {tabs.map((t) => {
            const Icon = t.icon
            const active = activeTab === t.id
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onTabChange(t.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                  active
                    ? "bg-slate-900 text-white shadow-sm"
                    : "bg-[#f4f7fc] text-slate-600 hover:bg-blue-50 hover:text-blue-700"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                    active ? "bg-white/20 text-white" : "bg-white text-slate-700"
                  }`}
                >
                  {t.count}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Tables */}
      <div className="overflow-x-auto">
        {activeTab === "stations" && (
          <table className="w-full text-xs border-collapse min-w-[1040px]">
            <thead className="bg-[#f4f7fc] text-slate-600 font-extrabold uppercase text-[10px] tracking-wider border-b border-slate-200">
              <tr>
                <th className="sticky left-0 z-10 bg-[#f4f7fc] px-4 py-3 text-left border-r border-slate-200/70">Station Branch</th>
                <th className="px-3.5 py-3 text-center">Status</th>
                <th className="px-3.5 py-3 text-right">Volume Sold</th>
                <th className="px-3.5 py-3 text-right bg-blue-50/40">Gross Sales</th>
                <th className="px-3.5 py-3 text-right text-emerald-700">M-Pesa</th>
                <th className="px-3.5 py-3 text-right text-amber-700">Cash</th>
                <th className="px-3.5 py-3 text-right text-indigo-700">Credit</th>
                <th className="px-3.5 py-3 text-right">Refill Cost</th>
                <th className="px-3.5 py-3 text-right">OpEx</th>
                <th className="px-3.5 py-3 text-right bg-emerald-50/40">Net Contribution</th>
                <th className="px-3.5 py-3 text-right">Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {stationScorecard.map((s) => (
                <tr key={s.stationId} className="hover:bg-blue-50/40">
                  <td className={`sticky left-0 bg-white ${pad} border-r border-slate-100`}>
                    <p className="font-black text-slate-900">{s.stationName}</p>
                    <p className="text-[10px] font-mono text-slate-400">
                      {s.stationCode} · {s.txCount} tx · {s.openShifts} open / {s.closedShifts} closed shifts
                    </p>
                  </td>
                  <td className={`${pad} text-center`}>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        s.isOnline ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${s.isOnline ? "bg-emerald-500" : "bg-slate-400"}`} />
                      {s.isOnline ? "Online" : "Offline"}
                    </span>
                  </td>
                  <td className={`${pad} text-right font-mono font-bold text-slate-700`}>{fmtL(s.litersSold)}</td>
                  <td className={`${pad} text-right font-mono font-black text-blue-900 bg-blue-50/15`}>
                    {formatCurrency(s.grossRevenue)}
                  </td>
                  <td className={`${pad} text-right font-mono text-emerald-700 font-semibold`}>
                    {formatCurrency(s.mpesaSales)}
                  </td>
                  <td className={`${pad} text-right font-mono text-amber-700 font-semibold`}>
                    {formatCurrency(s.cashSales)}
                  </td>
                  <td className={`${pad} text-right font-mono text-indigo-700 font-semibold`}>
                    {formatCurrency(s.creditSales)}
                  </td>
                  <td className={`${pad} text-right font-mono text-purple-700`}>{formatCurrency(s.refillCost)}</td>
                  <td className={`${pad} text-right font-mono text-rose-700`}>{formatCurrency(s.expenses)}</td>
                  <td className={`${pad} text-right font-mono font-black bg-emerald-50/15`}>
                    <span className={s.netContribution >= 0 ? "text-emerald-700" : "text-rose-700"}>
                      {formatCurrency(s.netContribution)}
                    </span>
                  </td>
                  <td className={`${pad} text-right font-mono font-bold text-slate-700`}>{s.sharePct.toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {activeTab === "fuel" && (
          <table className="w-full text-xs border-collapse min-w-[820px]">
            <thead className="bg-[#f4f7fc] text-slate-600 font-extrabold uppercase text-[10px] tracking-wider border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-left">Fuel Grade</th>
                <th className="px-3.5 py-3 text-right">Exact Pump Rate</th>
                <th className="px-3.5 py-3 text-right">Transactions</th>
                <th className="px-3.5 py-3 text-right">Sold Volume</th>
                <th className="px-3.5 py-3 text-right">Refilled In</th>
                <th className="px-3.5 py-3 text-right">Revenue</th>
                <th className="px-3.5 py-3 text-right">Est Gross Profit</th>
                <th className="px-3.5 py-3 text-right">Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {fuelGradeMatrix.map((f) => (
                <tr key={f.fuelName} className="hover:bg-blue-50/40">
                  <td className={pad}>
                    <span
                      className="inline-flex items-center gap-2 px-3 py-1 rounded-full font-bold text-xs"
                      style={{ backgroundColor: `${f.colorCode}18`, color: f.colorCode }}
                    >
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: f.colorCode }} />
                      {f.fuelName}
                    </span>
                  </td>
                  <td className={`${pad} text-right font-mono font-bold text-slate-700`}>
                    {f.unitPrice > 0 ? `${formatExactPrice(f.unitPrice)}/L` : "—"}
                  </td>
                  <td className={`${pad} text-right font-mono`}>{f.txCount.toLocaleString()}</td>
                  <td className={`${pad} text-right font-mono font-bold text-amber-700`}>{fmtL(f.litersSold)}</td>
                  <td className={`${pad} text-right font-mono font-bold text-blue-700`}>{fmtL(f.refilledLiters)}</td>
                  <td className={`${pad} text-right font-mono font-black text-slate-900`}>{formatCurrency(f.revenue)}</td>
                  <td className={`${pad} text-right font-mono font-black text-emerald-700`}>
                    {formatCurrency(f.estGrossProfit)} ({f.marginPct.toFixed(1)}%)
                  </td>
                  <td className={`${pad} text-right font-mono font-bold`}>{f.sharePct.toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {activeTab === "attendants" && (
          <table className="w-full text-xs border-collapse min-w-[860px]">
            <thead className="bg-[#f4f7fc] text-slate-600 font-extrabold uppercase text-[10px] tracking-wider border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-left">Rank &amp; Attendant</th>
                <th className="px-3.5 py-3 text-left">Primary Branch</th>
                <th className="px-3.5 py-3 text-right">Shifts</th>
                <th className="px-3.5 py-3 text-right">Tx Count</th>
                <th className="px-3.5 py-3 text-right">Liters Sold</th>
                <th className="px-3.5 py-3 text-right">Avg Ticket</th>
                <th className="px-3.5 py-3 text-right">M-Pesa Ratio</th>
                <th className="px-3.5 py-3 text-right bg-emerald-50/40">Total Revenue</th>
                <th className="px-3.5 py-3 text-right">Cash Variance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {attendantLeaderboard.map((a, idx) => (
                <tr key={a.attendantId} className="hover:bg-blue-50/40">
                  <td className={pad}>
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`w-6 h-6 rounded-lg flex items-center justify-center text-[10px] font-black ${
                          idx === 0
                            ? "bg-amber-400 text-amber-950"
                            : idx === 1
                            ? "bg-slate-300 text-slate-900"
                            : idx === 2
                            ? "bg-orange-200 text-orange-900"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {idx < 3 ? <Award className="w-3.5 h-3.5" /> : idx + 1}
                      </span>
                      <span className="font-black text-slate-900">{a.attendantName}</span>
                    </div>
                  </td>
                  <td className={`${pad} font-semibold text-slate-700`}>{a.primaryStation}</td>
                  <td className={`${pad} text-right font-mono`}>{a.shiftsCount}</td>
                  <td className={`${pad} text-right font-mono`}>{a.txCount}</td>
                  <td className={`${pad} text-right font-mono font-bold text-blue-700`}>{fmtL(a.litersSold)}</td>
                  <td className={`${pad} text-right font-mono`}>{formatCurrency(a.avgTicket)}</td>
                  <td className={`${pad} text-right font-mono font-bold text-emerald-700`}>{a.mpesaPct.toFixed(0)}%</td>
                  <td className={`${pad} text-right font-mono font-black text-slate-900 bg-emerald-50/15`}>
                    {formatCurrency(a.totalSales)}
                  </td>
                  <td className={`${pad} text-right font-mono font-bold`}>
                    <span className={a.cashVariance < 0 ? "text-rose-600" : "text-slate-600"}>
                      {formatCurrency(a.cashVariance)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {activeTab === "daily" && (
          <table className="w-full text-xs border-collapse min-w-[960px]">
            <thead className="bg-[#f4f7fc] text-slate-600 font-extrabold uppercase text-[10px] tracking-wider border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-left">Date</th>
                <th className="px-3.5 py-3 text-right">Tx</th>
                <th className="px-3.5 py-3 text-right">Sold (L)</th>
                <th className="px-3.5 py-3 text-right">Gross Sales</th>
                <th className="px-3.5 py-3 text-right text-emerald-700">M-Pesa</th>
                <th className="px-3.5 py-3 text-right text-amber-700">Cash</th>
                <th className="px-3.5 py-3 text-right text-indigo-700">Credit Sales</th>
                <th className="px-3.5 py-3 text-right text-cyan-700">Credit Paid</th>
                <th className="px-3.5 py-3 text-right text-rose-700">OpEx</th>
                <th className="px-3.5 py-3 text-right bg-emerald-50/40">Net Operating</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[...dailySeriesFull].reverse().map((d) => (
                <tr key={d.dateKey} className="hover:bg-blue-50/40">
                  <td className={`${pad} font-bold text-slate-900`}>{formatDate(d.dateKey)}</td>
                  <td className={`${pad} text-right font-mono`}>{d.txCount}</td>
                  <td className={`${pad} text-right font-mono`}>{fmtL(d.litersSold)}</td>
                  <td className={`${pad} text-right font-mono font-black text-slate-900`}>{formatCurrency(d.grossSales)}</td>
                  <td className={`${pad} text-right font-mono text-emerald-700`}>{formatCurrency(d.mpesaSales)}</td>
                  <td className={`${pad} text-right font-mono text-amber-700`}>{formatCurrency(d.cashSales)}</td>
                  <td className={`${pad} text-right font-mono text-indigo-700`}>{formatCurrency(d.creditSales)}</td>
                  <td className={`${pad} text-right font-mono text-cyan-700`}>{formatCurrency(d.creditCollected)}</td>
                  <td className={`${pad} text-right font-mono text-rose-700`}>{formatCurrency(d.expenses)}</td>
                  <td className={`${pad} text-right font-mono font-black bg-emerald-50/15`}>
                    <span className={d.netOperating >= 0 ? "text-emerald-700" : "text-rose-700"}>
                      {formatCurrency(d.netOperating)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {activeTab === "payments" && (
          <table className="w-full text-xs border-collapse min-w-[680px]">
            <thead className="bg-[#f4f7fc] text-slate-600 font-extrabold uppercase text-[10px] tracking-wider border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-left">Payment Channel</th>
                <th className="px-3.5 py-3 text-right">Transactions</th>
                <th className="px-3.5 py-3 text-right">Volume (L)</th>
                <th className="px-3.5 py-3 text-right">Avg Ticket</th>
                <th className="px-3.5 py-3 text-right">Total Value</th>
                <th className="px-3.5 py-3 text-right">Share %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paymentChannels.map((c) => (
                <tr key={c.channel} className="hover:bg-blue-50/40">
                  <td className={pad}>
                    <span className="inline-flex items-center gap-2 font-black text-slate-900">
                      <span className="w-3 h-3 rounded-full" style={{ backgroundColor: c.color }} />
                      {c.channel}
                    </span>
                  </td>
                  <td className={`${pad} text-right font-mono`}>{c.txCount.toLocaleString()}</td>
                  <td className={`${pad} text-right font-mono`}>{fmtL(c.liters)}</td>
                  <td className={`${pad} text-right font-mono`}>{formatCurrency(c.avgTicket)}</td>
                  <td className={`${pad} text-right font-mono font-black text-slate-900`}>{formatCurrency(c.amount)}</td>
                  <td className={`${pad} text-right font-mono font-bold text-emerald-700`}>{c.sharePct.toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {activeTab === "expenses" && (
          <table className="w-full text-xs border-collapse min-w-[820px]">
            <thead className="bg-[#f4f7fc] text-slate-600 font-extrabold uppercase text-[10px] tracking-wider border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-left">Code</th>
                <th className="px-3.5 py-3 text-left">Date</th>
                <th className="px-3.5 py-3 text-left">Category</th>
                <th className="px-3.5 py-3 text-left">Description &amp; Vendor</th>
                <th className="px-3.5 py-3 text-left">Station</th>
                <th className="px-3.5 py-3 text-center">Status</th>
                <th className="px-3.5 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {expenseRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                    No operating expenses recorded in selected date window
                  </td>
                </tr>
              ) : (
                expenseRows.map((ex) => (
                  <tr key={ex.id} className="hover:bg-blue-50/40">
                    <td className={`${pad} font-mono font-bold text-rose-700`}>{ex.code}</td>
                    <td className={`${pad} text-slate-600`}>{ex.date ? formatDate(ex.date) : "—"}</td>
                    <td className={pad}>
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold">
                        {ex.category}
                      </span>
                    </td>
                    <td className={pad}>
                      <p className="font-bold text-slate-800">{ex.description}</p>
                      <p className="text-[10px] text-slate-400">Vendor: {ex.vendor}</p>
                    </td>
                    <td className={`${pad} font-semibold text-slate-700`}>{ex.stationName}</td>
                    <td className={`${pad} text-center`}>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                        {ex.status}
                      </span>
                    </td>
                    <td className={`${pad} text-right font-mono font-black text-rose-700`}>
                      {formatCurrency(ex.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
