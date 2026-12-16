"use client"

import React, { useMemo, useState } from "react"
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  BookOpen,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Droplets,
  FileSpreadsheet,
  Fuel,
  Gauge,
  Landmark,
  Layers,
  Package,
  Printer,
  Receipt,
  Scale,
  Search,
  ShieldCheck,
  Smartphone,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { formatCurrency } from "@/lib/utils"
import type { AccountClass, UltraFinancialPack } from "@/lib/ultra-accounting-engine"
import { openUltraFinancialA4Print, type PrintPackSection } from "@/lib/ultra-accounting-export"

// ==================== 1. STATEMENT OF PROFIT OR LOSS (IFRS) ====================

export function ProfitLossStatementTab({ pack }: { pack: UltraFinancialPack }) {
  const k = pack.kpis

  return (
    <div className="space-y-6">
      {/* Top P&L Highlights */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-2xl p-4 bg-gradient-to-br from-blue-50 to-indigo-50 border border-blue-200">
          <p className="text-[11px] font-bold uppercase text-blue-700">Gross Revenue</p>
          <p className="text-xl font-black text-slate-900 mt-1">{formatCurrency(k.grossRevenue)}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">{k.fuelLitersSold.toLocaleString()}L + Lubes + LPG</p>
        </div>
        <div className="rounded-2xl p-4 bg-gradient-to-br from-amber-50 to-orange-50 border border-amber-200">
          <p className="text-[11px] font-bold uppercase text-amber-800">Direct COGS</p>
          <p className="text-xl font-black text-amber-900 mt-1">{formatCurrency(k.totalCogs)}</p>
          <p className="text-[11px] text-amber-700 mt-0.5">Fuel + Lubes + LPG + Shrink</p>
        </div>
        <div className="rounded-2xl p-4 bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-200">
          <p className="text-[11px] font-bold uppercase text-emerald-700">Gross Profit</p>
          <p className="text-xl font-black text-emerald-800 mt-1">{formatCurrency(k.grossProfit)}</p>
          <p className="text-[11px] text-emerald-700 mt-0.5">Margin: {k.grossMarginPct.toFixed(2)}%</p>
        </div>
        <div className="rounded-2xl p-4 bg-gradient-to-br from-rose-50 to-pink-50 border border-rose-200">
          <p className="text-[11px] font-bold uppercase text-rose-700">Total Overheads &amp; Payroll</p>
          <p className="text-xl font-black text-rose-800 mt-1">{formatCurrency(k.totalOperatingExpenses)}</p>
          <p className="text-[11px] text-rose-700 mt-0.5">Shift + OpEx + Vouchers + Staff</p>
        </div>
        <div className={`rounded-2xl p-4 border ${k.netProfit >= 0 ? "bg-gradient-to-br from-emerald-600 to-teal-700 text-white border-emerald-500" : "bg-gradient-to-br from-rose-600 to-red-700 text-white border-rose-500"}`}>
          <p className="text-[11px] font-bold uppercase opacity-90">Net Profit (EBITDA)</p>
          <p className="text-xl font-black mt-1">{formatCurrency(k.netProfit)}</p>
          <p className="text-[11px] opacity-90 mt-0.5">Net Margin: {k.netMarginPct.toFixed(2)}%</p>
        </div>
      </div>

      {/* Main IFRS Multi-Step Income Statement */}
      <Card className="border-indigo-200 bg-white shadow-sm overflow-hidden">
        <CardHeader className="bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 text-white flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base font-extrabold flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-emerald-400" />
              IFRS Statement of Profit or Loss (Comprehensive Petrol Station Income Statement)
            </CardTitle>
            <p className="text-xs text-blue-200 mt-0.5">
              Period: {pack.dateFrom} &rarr; {pack.dateTo} &middot; {pack.stationScopeLabel} &middot; {pack.shiftScopeLabel}
            </p>
          </div>
          <Button
            size="sm"
            onClick={() => openUltraFinancialA4Print(pack, "pnl")}
            className="bg-emerald-500 hover:bg-emerald-600 text-white font-bold rounded-xl"
          >
            <Printer className="w-4 h-4 mr-1.5" /> Print P&amp;L (A4 PDF)
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 text-xs font-extrabold uppercase text-slate-600">
                  <th className="py-3 px-4 text-left w-24">Acct</th>
                  <th className="py-3 px-4 text-left">Statement Line Item</th>
                  <th className="py-3 px-4 text-left">Basis / Volume Notes</th>
                  <th className="py-3 px-4 text-right w-28">% Revenue</th>
                  <th className="py-3 px-4 text-right w-44">Amount (KES)</th>
                </tr>
              </thead>
              <tbody>
                <tr className="bg-blue-50/80 border-b border-blue-200">
                  <td colSpan={5} className="py-2.5 px-4 text-xs font-black uppercase tracking-wider text-blue-900">
                    Section A &mdash; Forecourt &amp; Shop Revenue Streams
                  </td>
                </tr>
                {pack.pnl.revenueLines.map((r, i) => (
                  <tr key={i} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono font-bold text-blue-700">{r.code}</td>
                    <td className="py-2.5 px-4 font-bold text-slate-900">{r.label}</td>
                    <td className="py-2.5 px-4 text-xs text-slate-500">{r.subLabel || "Live POS & Shift Sales"}</td>
                    <td className="py-2.5 px-4 text-right font-semibold text-slate-600">{r.shareOfRevenuePct.toFixed(1)}%</td>
                    <td className="py-2.5 px-4 text-right font-extrabold text-emerald-700">{formatCurrency(r.amount)}</td>
                  </tr>
                ))}
                <tr className="bg-emerald-50 border-y-2 border-emerald-300 font-black">
                  <td colSpan={3} className="py-3 px-4 text-emerald-950">TOTAL GROSS REVENUE</td>
                  <td className="py-3 px-4 text-right text-emerald-800">100.0%</td>
                  <td className="py-3 px-4 text-right text-emerald-800 text-base">{formatCurrency(k.grossRevenue)}</td>
                </tr>

                <tr className="bg-amber-50/80 border-b border-amber-200">
                  <td colSpan={5} className="py-2.5 px-4 text-xs font-black uppercase tracking-wider text-amber-900">
                    Section B &mdash; Less: Direct Cost of Goods Sold (Tanker Fuel, Lubes, LPG &amp; Shrinkage)
                  </td>
                </tr>
                {pack.pnl.cogsLines.map((c, i) => (
                  <tr key={i} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono font-bold text-amber-700">{c.code}</td>
                    <td className="py-2.5 px-4 font-semibold text-slate-800">{c.label}</td>
                    <td className="py-2.5 px-4 text-xs text-slate-500">{c.subLabel || "Inventory Cost"}</td>
                    <td className="py-2.5 px-4 text-right text-slate-600">{c.shareOfRevenuePct.toFixed(1)}%</td>
                    <td className="py-2.5 px-4 text-right font-bold text-rose-700">({formatCurrency(c.amount)})</td>
                  </tr>
                ))}
                <tr className="bg-blue-50 border-y-2 border-blue-400 font-black">
                  <td colSpan={3} className="py-3 px-4 text-blue-950">GROSS PROFIT &amp; GROSS MARGIN</td>
                  <td className="py-3 px-4 text-right text-blue-800">{k.grossMarginPct.toFixed(1)}%</td>
                  <td className="py-3 px-4 text-right text-blue-900 text-base">{formatCurrency(k.grossProfit)}</td>
                </tr>

                <tr className="bg-rose-50/80 border-b border-rose-200">
                  <td colSpan={5} className="py-2.5 px-4 text-xs font-black uppercase tracking-wider text-rose-900">
                    Section C &mdash; Less: Station Overheads, Vouchers, Variances &amp; Kenya Statutory Payroll
                  </td>
                </tr>
                {pack.pnl.expenseLines.length === 0 ? (
                  <tr className="border-b border-slate-100">
                    <td colSpan={5} className="py-4 px-4 text-center text-slate-400 text-xs">
                      Zero operating overhead entries recorded in selected date window
                    </td>
                  </tr>
                ) : (
                  pack.pnl.expenseLines.map((e, i) => (
                    <tr key={i} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono font-bold text-rose-700">{e.code}</td>
                      <td className="py-2.5 px-4 font-semibold text-slate-800">{e.label}</td>
                      <td className="py-2.5 px-4 text-xs text-slate-500">{e.subLabel || "Approved Station Expense"}</td>
                      <td className="py-2.5 px-4 text-right text-slate-600">{e.shareOfRevenuePct.toFixed(1)}%</td>
                      <td className="py-2.5 px-4 text-right font-bold text-rose-700">({formatCurrency(e.amount)})</td>
                    </tr>
                  ))
                )}
                <tr className="bg-slate-100 border-y border-slate-300 font-extrabold">
                  <td colSpan={3} className="py-2.5 px-4 text-slate-800">TOTAL OPERATING EXPENSES &amp; PAYROLL</td>
                  <td className="py-2.5 px-4 text-right text-slate-700">
                    {k.grossRevenue > 0 ? ((k.totalOperatingExpenses / k.grossRevenue) * 100).toFixed(1) : "0.0"}%
                  </td>
                  <td className="py-2.5 px-4 text-right text-rose-700">({formatCurrency(k.totalOperatingExpenses)})</td>
                </tr>
              </tbody>
              <tfoot>
                <tr className="bg-slate-900 text-white font-black text-base">
                  <td colSpan={3} className="py-4 px-4">
                    NET OPERATING PROFIT (EBITDA) {k.netProfit >= 0 ? "SURPLUS" : "DEFICIT"}
                    <span className="ml-3 text-xs font-semibold text-blue-300">
                      (After 30% KRA Corporate Tax Est.: {formatCurrency(k.netProfitAfterTax)})
                    </span>
                  </td>
                  <td className="py-4 px-4 text-right text-emerald-300">{k.netMarginPct.toFixed(1)}%</td>
                  <td className={`py-4 px-4 text-right ${k.netProfit >= 0 ? "text-emerald-300" : "text-rose-300"}`}>
                    {formatCurrency(k.netProfit)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Fuel Grade & Product P&L Breakdown */}
      {pack.pnl.fuelGradeLines.length > 0 && (
        <Card className="border-blue-100 bg-white shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Fuel className="w-4 h-4 text-blue-600" />
              Fuel Grade Margin Matrix (Super Petrol / Diesel / Kerosene)
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="bg-blue-50 border-b border-blue-200 text-xs font-bold uppercase text-blue-900">
                    <th className="py-2.5 px-4 text-left">Fuel Grade</th>
                    <th className="py-2.5 px-4 text-right">Litres Sold</th>
                    <th className="py-2.5 px-4 text-right">Cash</th>
                    <th className="py-2.5 px-4 text-right">M-Pesa</th>
                    <th className="py-2.5 px-4 text-right">Credit</th>
                    <th className="py-2.5 px-4 text-right">Total Revenue</th>
                    <th className="py-2.5 px-4 text-right">COGS</th>
                    <th className="py-2.5 px-4 text-right">Gross Profit</th>
                    <th className="py-2.5 px-4 text-right">GP %</th>
                  </tr>
                </thead>
                <tbody>
                  {pack.pnl.fuelGradeLines.map((fg) => (
                    <tr key={fg.division} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-bold text-slate-900">
                        {fg.division} <span className="ml-1 text-xs font-mono text-blue-600">({fg.code})</span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-semibold">{fg.quantity.toLocaleString()} L</td>
                      <td className="py-2.5 px-4 text-right">{formatCurrency(fg.cashSales)}</td>
                      <td className="py-2.5 px-4 text-right text-emerald-700 font-semibold">{formatCurrency(fg.mpesaSales)}</td>
                      <td className="py-2.5 px-4 text-right text-indigo-700">{formatCurrency(fg.creditSales)}</td>
                      <td className="py-2.5 px-4 text-right font-extrabold">{formatCurrency(fg.revenue)}</td>
                      <td className="py-2.5 px-4 text-right text-rose-700">{formatCurrency(fg.cogs)}</td>
                      <td className="py-2.5 px-4 text-right font-extrabold text-emerald-700">{formatCurrency(fg.grossProfit)}</td>
                      <td className="py-2.5 px-4 text-right font-bold text-blue-700">{fg.marginPct.toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

// ==================== 2. DOUBLE-ENTRY TRIAL BALANCE ====================

export function TrialBalanceStatementTab({
  pack,
  onSelectAccount,
}: {
  pack: UltraFinancialPack
  onSelectAccount?: (accountCode: string) => void
}) {
  const [classFilter, setClassFilter] = useState<AccountClass | "All">("All")
  const [search, setSearch] = useState("")

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return pack.trialBalance.filter((t) => {
      if (classFilter !== "All" && t.accountClass !== classFilter) return false
      if (!q) return true
      return (
        t.code.toLowerCase().includes(q) ||
        t.name.toLowerCase().includes(q) ||
        t.subGroup.toLowerCase().includes(q)
      )
    })
  }, [pack.trialBalance, classFilter, search])

  const classes: Array<AccountClass | "All"> = ["All", "Asset", "Liability", "Equity", "Revenue", "COGS", "Expense"]

  return (
    <div className="space-y-4">
      <Card className="border-indigo-200 bg-white shadow-sm">
        <CardHeader className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-t-xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base font-extrabold flex items-center gap-2">
                <Scale className="w-5 h-5 text-emerald-400" />
                Double-Entry Trial Balance (Chart of Accounts 1010&ndash;6200)
              </CardTitle>
              <p className="text-xs text-indigo-200 mt-0.5">
                Click any account row to drill straight into its General Ledger entries
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-3 py-1.5 rounded-full text-xs font-black flex items-center gap-1.5 ${
                  pack.kpis.isTrialBalanced
                    ? "bg-emerald-500 text-white"
                    : "bg-rose-500 text-white"
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                {pack.kpis.isTrialBalanced
                  ? "DR === CR (DIFF KES 0.00)"
                  : `VARIANCE: ${formatCurrency(pack.kpis.trialBalanceDiff)}`}
              </span>
              <Button
                size="sm"
                onClick={() => openUltraFinancialA4Print(pack, "trial")}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl"
              >
                <Printer className="w-4 h-4 mr-1.5" /> Print Trial Balance (A4)
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {classes.map((cls) => (
                <button
                  key={cls}
                  type="button"
                  onClick={() => setClassFilter(cls)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                    classFilter === cls
                      ? "bg-indigo-600 text-white shadow-sm"
                      : "bg-slate-100 text-slate-700 hover:bg-indigo-50"
                  }`}
                >
                  {cls}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search code or account..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[820px] text-sm">
              <thead>
                <tr className="bg-slate-50 border-b-2 border-slate-200 text-xs font-extrabold uppercase text-slate-600">
                  <th className="py-3 px-3 text-left">Code</th>
                  <th className="py-3 px-3 text-left">Account Name</th>
                  <th className="py-3 px-3 text-left">Class</th>
                  <th className="py-3 px-3 text-right">Entries</th>
                  <th className="py-3 px-3 text-right">Total Dr Moves</th>
                  <th className="py-3 px-3 text-right">Total Cr Moves</th>
                  <th className="py-3 px-3 text-right text-blue-700">Closing Debit (Dr)</th>
                  <th className="py-3 px-3 text-right text-emerald-700">Closing Credit (Cr)</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((a) => (
                  <tr
                    key={a.code}
                    onClick={() => onSelectAccount && onSelectAccount(a.code)}
                    className="border-b border-slate-100 hover:bg-blue-50/60 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-3 font-mono font-extrabold text-indigo-700">{a.code}</td>
                    <td className="py-2.5 px-3 font-bold text-slate-900">
                      {a.name}
                      {a.kraNote && (
                        <span className="ml-2 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                          {a.kraNote}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold">
                        {a.accountClass}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right text-xs font-semibold text-slate-500">{a.txCount}</td>
                    <td className="py-2.5 px-3 text-right text-slate-600">{formatCurrency(a.totalDebit)}</td>
                    <td className="py-2.5 px-3 text-right text-slate-600">{formatCurrency(a.totalCredit)}</td>
                    <td className="py-2.5 px-3 text-right font-extrabold text-blue-700">
                      {a.debitBalance > 0 ? formatCurrency(a.debitBalance) : "—"}
                    </td>
                    <td className="py-2.5 px-3 text-right font-extrabold text-emerald-700">
                      {a.creditBalance > 0 ? formatCurrency(a.creditBalance) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-900 text-white font-black text-sm">
                  <td colSpan={4} className="py-3.5 px-3">
                    TRIAL BALANCE TOTALS ({filtered.length} ACCOUNTS SHOWN · FULL TB DR === CR)
                  </td>
                  <td className="py-3.5 px-3 text-right">
                    {formatCurrency(filtered.reduce((s, x) => s + x.totalDebit, 0))}
                  </td>
                  <td className="py-3.5 px-3 text-right">
                    {formatCurrency(filtered.reduce((s, x) => s + x.totalCredit, 0))}
                  </td>
                  <td className="py-3.5 px-3 text-right text-sky-300">
                    {formatCurrency(filtered.reduce((s, x) => s + x.debitBalance, 0))}
                  </td>
                  <td className="py-3.5 px-3 text-right text-emerald-300">
                    {formatCurrency(filtered.reduce((s, x) => s + x.creditBalance, 0))}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

// ==================== 3. BALANCE SHEET (STATEMENT OF FINANCIAL POSITION) ====================

export function BalanceSheetStatementTab({ pack }: { pack: UltraFinancialPack }) {
  const k = pack.kpis

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-indigo-200 shadow-sm">
        <div>
          <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
            <Landmark className="w-5 h-5 text-blue-600" />
            Statement of Financial Position (Balance Sheet as of {pack.dateTo})
          </h3>
          <p className="text-xs text-slate-500">
            Covers Cash Drawer, Safaricom M-Pesa Till Float, Bank, Debtors, Salary Advances, Underground Fuel Dips, Lubes &amp; LPG Stock, Tanker Payables &amp; KRA Statutory Liabilities
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`px-3 py-1.5 rounded-full text-xs font-black ${
              k.isBalanceSheetBalanced ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"
            }`}
          >
            Assets = L + E ({formatCurrency(k.balanceSheetDiff)} diff)
          </span>
          <Button
            size="sm"
            onClick={() => openUltraFinancialA4Print(pack, "balance")}
            className="bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl"
          >
            <Printer className="w-4 h-4 mr-1.5" /> Print Balance Sheet (A4)
          </Button>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* ASSETS CARD */}
        <Card className="border-blue-200 bg-white shadow-sm overflow-hidden">
          <CardHeader className="bg-gradient-to-r from-blue-700 to-indigo-800 text-white">
            <CardTitle className="text-base font-extrabold flex items-center justify-between">
              <span>ASSETS (Current, Liquid &amp; Physical Stock)</span>
              <span>{formatCurrency(k.totalAssets)}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-blue-50 border-b border-blue-200 text-xs font-bold text-blue-900">
                  <th className="py-2.5 px-4 text-left">Acct</th>
                  <th className="py-2.5 px-4 text-left">Asset Account</th>
                  <th className="py-2.5 px-4 text-right">Balance (KES)</th>
                </tr>
              </thead>
              <tbody>
                {pack.balanceSheet.currentAssets.map((a) => (
                  <tr key={a.code} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono font-bold text-blue-700">{a.code}</td>
                    <td className="py-2.5 px-4">
                      <p className="font-bold text-slate-900">{a.name}</p>
                      <p className="text-[11px] text-slate-500">{a.subGroup}</p>
                    </td>
                    <td className="py-2.5 px-4 text-right font-extrabold text-slate-900">{formatCurrency(a.amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-900 text-white font-black">
                  <td colSpan={2} className="py-3.5 px-4">TOTAL ASSETS</td>
                  <td className="py-3.5 px-4 text-right text-sky-300 text-base">{formatCurrency(k.totalAssets)}</td>
                </tr>
              </tfoot>
            </table>
          </CardContent>
        </Card>

        {/* LIABILITIES & EQUITY CARD */}
        <Card className="border-purple-200 bg-white shadow-sm overflow-hidden">
          <CardHeader className="bg-gradient-to-r from-purple-700 to-indigo-900 text-white">
            <CardTitle className="text-base font-extrabold flex items-center justify-between">
              <span>LIABILITIES &amp; SHAREHOLDERS&apos; EQUITY</span>
              <span>{formatCurrency(k.totalLiabilities + k.totalEquity)}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-purple-50 border-b border-purple-200 text-xs font-bold text-purple-900">
                  <th className="py-2.5 px-4 text-left">Acct</th>
                  <th className="py-2.5 px-4 text-left">Liability / Equity Line</th>
                  <th className="py-2.5 px-4 text-right">Balance (KES)</th>
                </tr>
              </thead>
              <tbody>
                <tr className="bg-rose-50/70 border-b border-rose-200">
                  <td colSpan={3} className="py-2 px-4 text-xs font-black uppercase text-rose-900">
                    Current &amp; KRA Statutory Liabilities
                  </td>
                </tr>
                {pack.balanceSheet.currentLiabilities.length === 0 ? (
                  <tr className="border-b border-slate-100">
                    <td colSpan={3} className="py-3 px-4 text-center text-xs text-slate-400">
                      No unpaid liabilities in selected period
                    </td>
                  </tr>
                ) : (
                  pack.balanceSheet.currentLiabilities.map((l) => (
                    <tr key={l.code} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono font-bold text-rose-700">{l.code}</td>
                      <td className="py-2.5 px-4">
                        <p className="font-bold text-slate-900">{l.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {l.subGroup}
                          {l.note ? ` · ${l.note}` : ""}
                        </p>
                      </td>
                      <td className="py-2.5 px-4 text-right font-extrabold text-rose-700">{formatCurrency(l.amount)}</td>
                    </tr>
                  ))
                )}
                <tr className="bg-slate-100 font-bold border-y border-slate-200">
                  <td colSpan={2} className="py-2.5 px-4">Subtotal: Total Liabilities</td>
                  <td className="py-2.5 px-4 text-right text-rose-800">{formatCurrency(k.totalLiabilities)}</td>
                </tr>

                <tr className="bg-emerald-50/70 border-b border-emerald-200">
                  <td colSpan={3} className="py-2 px-4 text-xs font-black uppercase text-emerald-900">
                    Shareholders&apos; Equity &amp; Retained Earnings
                  </td>
                </tr>
                {pack.balanceSheet.equityLines.map((eq) => (
                  <tr key={eq.code} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono font-bold text-emerald-700">{eq.code}</td>
                    <td className="py-2.5 px-4 font-bold text-slate-900">{eq.name}</td>
                    <td className="py-2.5 px-4 text-right font-extrabold text-emerald-700">{formatCurrency(eq.amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-900 text-white font-black">
                  <td colSpan={2} className="py-3.5 px-4">TOTAL LIABILITIES + EQUITY</td>
                  <td className="py-3.5 px-4 text-right text-emerald-300 text-base">
                    {formatCurrency(k.totalLiabilities + k.totalEquity)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

// ==================== 4. 3-COLUMN TREASURY CASHBOOK ====================

export function CashBookTreasuryTab({ pack }: { pack: UltraFinancialPack }) {
  const [channelFilter, setChannelFilter] = useState<"All" | "Cash" | "M-Pesa" | "Bank">("All")
  const [dirFilter, setDirFilter] = useState<"All" | "Inflow" | "Outflow">("All")
  const [search, setSearch] = useState("")

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return pack.cashBook.filter((r) => {
      if (channelFilter !== "All" && r.channel !== channelFilter) return false
      if (dirFilter !== "All" && r.direction !== dirFilter) return false
      if (!q) return true
      return (
        r.ref.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.attendantName.toLowerCase().includes(q) ||
        r.stationName.toLowerCase().includes(q)
      )
    })
  }, [pack.cashBook, channelFilter, dirFilter, search])

  const shown = rows.slice(-300).reverse()
  const cashInTot = rows.reduce((s, x) => s + x.cashIn, 0)
  const cashOutTot = rows.reduce((s, x) => s + x.cashOut, 0)
  const mpInTot = rows.reduce((s, x) => s + x.mpesaIn, 0)
  const mpOutTot = rows.reduce((s, x) => s + x.mpesaOut, 0)
  const bankInTot = rows.reduce((s, x) => s + x.bankIn, 0)
  const bankOutTot = rows.reduce((s, x) => s + x.bankOut, 0)

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl p-4 bg-gradient-to-br from-amber-50 to-orange-50 border border-amber-200">
          <p className="text-[11px] font-bold uppercase text-amber-800">Closing Cash Drawer</p>
          <p className="text-xl font-black text-slate-900 mt-1">{formatCurrency(pack.kpis.cashInDrawer)}</p>
          <p className="text-[11px] text-amber-700">In: {formatCurrency(cashInTot)} | Out: {formatCurrency(cashOutTot)}</p>
        </div>
        <div className="rounded-2xl p-4 bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-200">
          <p className="text-[11px] font-bold uppercase text-emerald-700">Closing M-Pesa Till Float</p>
          <p className="text-xl font-black text-emerald-900 mt-1">{formatCurrency(pack.kpis.mpesaTillFloat)}</p>
          <p className="text-[11px] text-emerald-700">In: {formatCurrency(mpInTot)} | Out: {formatCurrency(mpOutTot)}</p>
        </div>
        <div className="rounded-2xl p-4 bg-gradient-to-br from-blue-50 to-indigo-50 border border-blue-200">
          <p className="text-[11px] font-bold uppercase text-blue-700">Closing Bank / EFT</p>
          <p className="text-xl font-black text-blue-900 mt-1">{formatCurrency(pack.kpis.bankSettlement)}</p>
          <p className="text-[11px] text-blue-700">In: {formatCurrency(bankInTot)} | Out: {formatCurrency(bankOutTot)}</p>
        </div>
        <div className="rounded-2xl p-4 bg-gradient-to-br from-slate-900 to-blue-950 text-white border border-slate-700">
          <p className="text-[11px] font-bold uppercase text-blue-200">Total Combined Treasury</p>
          <p className="text-xl font-black text-emerald-300 mt-1">{formatCurrency(pack.kpis.totalLiquidTreasury)}</p>
          <p className="text-[11px] text-slate-300">{rows.length.toLocaleString()} Filtered Entries</p>
        </div>
      </div>

      <Card className="border-indigo-200 bg-white shadow-sm">
        <CardHeader className="pb-3 flex flex-wrap flex-row items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base font-extrabold flex items-center gap-2">
              <Wallet className="w-5 h-5 text-emerald-600" />
              3-Column Forecourt Cash Book (Cash Drawer &middot; Safaricom M-Pesa &middot; Bank)
            </CardTitle>
            <p className="text-xs text-slate-500">
              Unified inflow &amp; outflow book across Fuel, Lubes, LPG, Live C2B, Debtor Settlements, Expenses, Vouchers, Advances &amp; Payroll
            </p>
          </div>
          <Button
            size="sm"
            onClick={() => openUltraFinancialA4Print(pack, "cashbook")}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl"
          >
            <Printer className="w-4 h-4 mr-1.5" /> Print CashBook (A4)
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(["All", "Cash", "M-Pesa", "Bank"] as const).map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setChannelFilter(ch)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                    channelFilter === ch ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {ch}
                </button>
              ))}
              {(["All", "Inflow", "Outflow"] as const).map((dir) => (
                <button
                  key={dir}
                  type="button"
                  onClick={() => setDirFilter(dir)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                    dirFilter === dir ? "bg-emerald-600 text-white" : "bg-emerald-50 text-emerald-800"
                  }`}
                >
                  {dir}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search ref, party, category..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[1040px] text-xs">
              <thead>
                <tr className="bg-slate-900 text-white font-extrabold uppercase">
                  <th className="py-2.5 px-3 text-left">Date / Time</th>
                  <th className="py-2.5 px-3 text-left">Ref</th>
                  <th className="py-2.5 px-3 text-left">Table / Category</th>
                  <th className="py-2.5 px-3 text-left">Description &amp; Branch</th>
                  <th className="py-2.5 px-3 text-right text-amber-300">Cash In / (Out)</th>
                  <th className="py-2.5 px-3 text-right text-emerald-300">M-Pesa In / (Out)</th>
                  <th className="py-2.5 px-3 text-right text-sky-300">Bank In / (Out)</th>
                  <th className="py-2.5 px-3 text-right">Running Treasury</th>
                </tr>
              </thead>
              <tbody>
                {shown.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">
                      No cashbook movements match these filters
                    </td>
                  </tr>
                ) : (
                  shown.map((c) => {
                    const cashNet = c.cashIn - c.cashOut
                    const mpNet = c.mpesaIn - c.mpesaOut
                    const bkNet = c.bankIn - c.bankOut
                    return (
                      <tr key={c.id} className="border-b border-slate-100 hover:bg-slate-50">
                        <td className="py-2 px-3 whitespace-nowrap">
                          <span className="font-bold text-slate-900">{c.eatDate}</span>
                          <span className="block text-[10px] text-slate-400">{c.eatTime}</span>
                        </td>
                        <td className="py-2 px-3 font-mono font-bold text-blue-700">{c.ref}</td>
                        <td className="py-2 px-3">
                          <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold text-[10px]">
                            {c.category}
                          </span>
                          <span className="block text-[10px] text-slate-400 mt-0.5">{c.sourceTable}</span>
                        </td>
                        <td className="py-2 px-3">
                          <p className="font-semibold text-slate-800">{c.description}</p>
                          <p className="text-[10px] text-slate-500">
                            {c.stationName} &middot; {c.attendantName}
                          </p>
                        </td>
                        <td className={`py-2 px-3 text-right font-bold ${cashNet < 0 ? "text-rose-700" : "text-amber-800"}`}>
                          {cashNet !== 0 ? formatCurrency(cashNet) : "—"}
                        </td>
                        <td className={`py-2 px-3 text-right font-bold ${mpNet < 0 ? "text-rose-700" : "text-emerald-700"}`}>
                          {mpNet !== 0 ? formatCurrency(mpNet) : "—"}
                        </td>
                        <td className={`py-2 px-3 text-right font-bold ${bkNet < 0 ? "text-rose-700" : "text-blue-700"}`}>
                          {bkNet !== 0 ? formatCurrency(bkNet) : "—"}
                        </td>
                        <td className="py-2 px-3 text-right font-black text-slate-900">
                          {formatCurrency(c.runningTotalTreasury)}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 border-t-2 border-slate-300 font-black text-slate-900">
                  <td colSpan={4} className="py-3 px-3">
                    FILTERED PERIOD NET CASHBOOK TOTALS ({rows.length.toLocaleString()} ENTRIES; SHOWING LATEST {shown.length})
                  </td>
                  <td className="py-3 px-3 text-right text-amber-800">{formatCurrency(cashInTot - cashOutTot)}</td>
                  <td className="py-3 px-3 text-right text-emerald-800">{formatCurrency(mpInTot - mpOutTot)}</td>
                  <td className="py-3 px-3 text-right text-blue-800">{formatCurrency(bankInTot - bankOutTot)}</td>
                  <td className="py-3 px-3 text-right text-slate-950">{formatCurrency(pack.kpis.totalLiquidTreasury)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

// ==================== 5. GENERAL LEDGER & DOUBLE-ENTRY JOURNAL REGISTER ====================

export function GeneralLedgerStatementTab({
  pack,
  selectedAccount,
  onSelectAccount,
}: {
  pack: UltraFinancialPack
  selectedAccount: string
  onSelectAccount: (code: string) => void
}) {
  const [search, setSearch] = useState("")
  const [sourceFilter, setSourceFilter] = useState("all")

  const acctMeta = pack.trialBalance.find((a) => a.code === selectedAccount) || pack.trialBalance[0]
  const activeCode = acctMeta?.code || selectedAccount

  const accountEntries = useMemo(() => {
    const q = search.trim().toLowerCase()
    const raw = pack.journals
      .filter((j) => j.accountCode === activeCode)
      .filter((j) => (sourceFilter === "all" ? true : j.sourceTable === sourceFilter))
      .filter(
        (j) =>
          !q ||
          j.ref.toLowerCase().includes(q) ||
          j.description.toLowerCase().includes(q) ||
          j.stationName.toLowerCase().includes(q) ||
          j.attendantName.toLowerCase().includes(q)
      )
      .sort((a, b) => new Date(a.dateIso).getTime() - new Date(b.dateIso).getTime())

    let bal = 0
    const isDebitNormal = acctMeta?.normalSide === "debit"
    return raw
      .map((item) => {
        bal += isDebitNormal ? item.debit - item.credit : item.credit - item.debit
        return { ...item, runningBalance: bal }
      })
      .reverse()
  }, [pack.journals, activeCode, acctMeta?.normalSide, sourceFilter, search])

  const sources = useMemo(() => {
    const s = new Set<string>(pack.journals.map((j) => j.sourceTable))
    return ["all", ...Array.from(s)]
  }, [pack.journals])

  return (
    <div className="space-y-4">
      {/* Account Pill Selector Strip */}
      <Card className="border-indigo-200 bg-white shadow-sm">
        <CardHeader className="pb-2 flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base font-extrabold flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-indigo-600" />
            Select General Ledger Account ({pack.trialBalance.length} Active Accounts)
          </CardTitle>
          <Button
            size="sm"
            onClick={() => openUltraFinancialA4Print(pack, "ledger")}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl"
          >
            <Printer className="w-4 h-4 mr-1.5" /> Print Journal Ledger (A4)
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {pack.trialBalance.map((acc) => {
              const active = acc.code === activeCode
              const closing = acc.debitBalance > 0 ? acc.debitBalance : acc.creditBalance
              return (
                <button
                  key={acc.code}
                  type="button"
                  onClick={() => onSelectAccount(acc.code)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all text-left ${
                    active
                      ? "bg-gradient-to-r from-indigo-600 to-blue-600 text-white border-indigo-600 shadow-sm"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-indigo-50"
                  }`}
                >
                  <span className="font-mono mr-1">[{acc.code}]</span>
                  <span>{acc.name.split("—")[0].trim()}</span>
                  <span className={`ml-1.5 text-[10px] ${active ? "text-emerald-200" : "text-slate-500"}`}>
                    ({formatCurrency(closing)})
                  </span>
                </button>
              )
            })}
          </div>

          {acctMeta && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              <div className="rounded-xl p-3 bg-indigo-50 border border-indigo-200">
                <p className="text-[10px] font-bold uppercase text-indigo-700">Account Code &amp; Class</p>
                <p className="text-sm font-black text-slate-900 mt-0.5">
                  {acctMeta.code} &middot; {acctMeta.accountClass}
                </p>
              </div>
              <div className="rounded-xl p-3 bg-blue-50 border border-blue-200">
                <p className="text-[10px] font-bold uppercase text-blue-700">Total Debits (Dr)</p>
                <p className="text-sm font-black text-blue-900 mt-0.5">{formatCurrency(acctMeta.totalDebit)}</p>
              </div>
              <div className="rounded-xl p-3 bg-emerald-50 border border-emerald-200">
                <p className="text-[10px] font-bold uppercase text-emerald-700">Total Credits (Cr)</p>
                <p className="text-sm font-black text-emerald-900 mt-0.5">{formatCurrency(acctMeta.totalCredit)}</p>
              </div>
              <div className="rounded-xl p-3 bg-slate-900 text-white">
                <p className="text-[10px] font-bold uppercase text-sky-300">Closing Net Balance</p>
                <p className="text-sm font-black text-emerald-300 mt-0.5">
                  {formatCurrency(acctMeta.debitBalance > 0 ? acctMeta.debitBalance : acctMeta.creditBalance)}
                  <span className="ml-1 text-[10px]">({acctMeta.debitBalance > 0 ? "Dr" : "Cr"})</span>
                </p>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap gap-1.5 items-center">
              <span className="text-xs font-bold text-slate-500">Source Table:</span>
              {sources.map((src) => (
                <button
                  key={src}
                  type="button"
                  onClick={() => setSourceFilter(src)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                    sourceFilter === src ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {src}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Filter ledger description or ref..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[840px] text-xs">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 font-extrabold uppercase text-slate-600">
                  <th className="py-2.5 px-3 text-left">Date</th>
                  <th className="py-2.5 px-3 text-left">Ref</th>
                  <th className="py-2.5 px-3 text-left">Source Table</th>
                  <th className="py-2.5 px-3 text-left">Narrative / Station</th>
                  <th className="py-2.5 px-3 text-right text-blue-700">Debit (KES)</th>
                  <th className="py-2.5 px-3 text-right text-emerald-700">Credit (KES)</th>
                  <th className="py-2.5 px-3 text-right">Running Bal</th>
                </tr>
              </thead>
              <tbody>
                {accountEntries.slice(0, 300).map((e) => (
                  <tr key={e.id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-2 px-3 whitespace-nowrap">
                      <span className="font-bold text-slate-900">{e.eatDate}</span>
                      <span className="block text-[10px] text-slate-400">{e.eatTime}</span>
                    </td>
                    <td className="py-2 px-3 font-mono font-bold text-indigo-700">{e.ref}</td>
                    <td className="py-2 px-3">
                      <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-mono text-[10px] font-bold">
                        {e.sourceTable}
                      </span>
                    </td>
                    <td className="py-2 px-3">
                      <p className="font-semibold text-slate-800">{e.description}</p>
                      <p className="text-[10px] text-slate-500">
                        {e.stationName} &middot; {e.attendantName}
                      </p>
                    </td>
                    <td className="py-2 px-3 text-right font-bold text-blue-700">
                      {e.debit > 0 ? formatCurrency(e.debit) : "—"}
                    </td>
                    <td className="py-2 px-3 text-right font-bold text-emerald-700">
                      {e.credit > 0 ? formatCurrency(e.credit) : "—"}
                    </td>
                    <td className="py-2 px-3 text-right font-black text-slate-900">
                      {formatCurrency(e.runningBalance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

// ==================== 6. ALL-TABLES SUB-LEDGERS (BRANCHES, DIPS, DEBTORS, PAYROLL, SHIFTS) ====================

export function OperationsSubLedgersTab({ pack }: { pack: UltraFinancialPack }) {
  const [sub, setSub] = useState<"stations" | "inventory" | "debtors" | "payroll" | "shifts">("stations")

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-3 rounded-2xl border border-indigo-200 shadow-sm">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "stations" as const, label: `Branch P&L (${pack.stations.length})`, icon: Building2 },
            { id: "inventory" as const, label: `Tank Dips, Lubes & LPG (${pack.tankDips.length + pack.inventorySkus.length})`, icon: Fuel },
            { id: "debtors" as const, label: `Fleet Debtors (${pack.debtors.length})`, icon: CreditCard },
            { id: "payroll" as const, label: `Kenya Payroll & KRA (${pack.payrollRows.length})`, icon: Users },
            { id: "shifts" as const, label: `Shift Cash Audit (${pack.shifts.length})`, icon: Clock },
          ].map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setSub(b.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                sub === b.id
                  ? "bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-sm"
                  : "bg-slate-50 text-slate-700 hover:bg-indigo-50 border border-slate-200"
              }`}
            >
              <b.icon className="w-3.5 h-3.5" /> {b.label}
            </button>
          ))}
        </div>
        <Button
          size="sm"
          onClick={() => openUltraFinancialA4Print(pack, "operations")}
          className="bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl"
        >
          <Printer className="w-4 h-4 mr-1.5" /> Print Sub-Ledger (A4)
        </Button>
      </div>

      {sub === "stations" && (
        <Card className="border-indigo-200 bg-white shadow-sm">
          <CardHeader><CardTitle className="text-base">Branch-by-Branch P&amp;L &amp; Till Audit</CardTitle></CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full min-w-[920px] text-xs">
              <thead>
                <tr className="bg-slate-900 text-white uppercase font-bold">
                  <th className="py-3 px-3 text-left">Station</th>
                  <th className="py-3 px-3 text-right">Fuel Rev</th>
                  <th className="py-3 px-3 text-right">Lubes + LPG</th>
                  <th className="py-3 px-3 text-right">Total Rev</th>
                  <th className="py-3 px-3 text-right">Direct COGS</th>
                  <th className="py-3 px-3 text-right">Expenses</th>
                  <th className="py-3 px-3 text-right">Net Profit</th>
                  <th className="py-3 px-3 text-right">Net %</th>
                  <th className="py-3 px-3 text-right">Tank Dip Asset</th>
                  <th className="py-3 px-3 text-right">Unlinked C2B</th>
                </tr>
              </thead>
              <tbody>
                {pack.stations.map((st) => (
                  <tr key={st.stationId} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-2.5 px-3">
                      <p className="font-bold text-slate-900">{st.stationName}</p>
                      <p className="text-[10px] text-slate-500">{st.stationCode} &middot; Till {st.mpesaTill}</p>
                    </td>
                    <td className="py-2.5 px-3 text-right">{formatCurrency(st.fuelRevenue)}</td>
                    <td className="py-2.5 px-3 text-right">{formatCurrency(st.lubesRevenue + st.gasRevenue)}</td>
                    <td className="py-2.5 px-3 text-right font-extrabold text-slate-900">{formatCurrency(st.totalRevenue)}</td>
                    <td className="py-2.5 px-3 text-right text-amber-800">{formatCurrency(st.totalCogs)}</td>
                    <td className="py-2.5 px-3 text-right text-rose-700">{formatCurrency(st.shiftExpenses + st.opExpenses)}</td>
                    <td className={`py-2.5 px-3 text-right font-black ${st.netProfit >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                      {formatCurrency(st.netProfit)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-blue-700">{st.marginPct.toFixed(1)}%</td>
                    <td className="py-2.5 px-3 text-right font-semibold">{formatCurrency(st.tankDipValuation)}</td>
                    <td className="py-2.5 px-3 text-right font-bold text-amber-700">
                      {st.c2bUnlinkedCount} ({formatCurrency(st.c2bUnlinkedKes)})
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {sub === "inventory" && (
        <div className="space-y-4">
          <Card className="border-blue-200 bg-white shadow-sm">
            <CardHeader><CardTitle className="text-base">Underground Tank Wet-Stock Dip Calibration &amp; Refills</CardTitle></CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full min-w-[880px] text-xs">
                <thead>
                  <tr className="bg-blue-950 text-white uppercase font-bold">
                    <th className="py-2.5 px-3 text-left">Station &amp; Fuel Grade</th>
                    <th className="py-2.5 px-3 text-right">WAC Cost/L</th>
                    <th className="py-2.5 px-3 text-right">Refilled (L)</th>
                    <th className="py-2.5 px-3 text-right">Dispensed (L)</th>
                    <th className="py-2.5 px-3 text-right">Book Stock (L)</th>
                    <th className="py-2.5 px-3 text-right">Latest Dip (L)</th>
                    <th className="py-2.5 px-3 text-right">Variance (L)</th>
                    <th className="py-2.5 px-3 text-right">Closing Asset (KES)</th>
                  </tr>
                </thead>
                <tbody>
                  {pack.tankDips.map((d) => (
                    <tr key={d.key} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="py-2.5 px-3">
                        <p className="font-bold text-slate-900">{d.stationName} &mdash; {d.fuelName}</p>
                        <p className="text-[10px] text-slate-500">{d.costSource}</p>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">{formatCurrency(d.wacCostPerL)}</td>
                      <td className="py-2.5 px-3 text-right">{d.refilledLiters.toLocaleString()} L</td>
                      <td className="py-2.5 px-3 text-right">{d.soldLiters.toLocaleString()} L</td>
                      <td className="py-2.5 px-3 text-right font-bold">{d.bookStockLiters.toLocaleString()} L</td>
                      <td className="py-2.5 px-3 text-right font-bold text-blue-700">
                        {d.latestDipLiters !== null ? `${d.latestDipLiters.toLocaleString()} L` : "No Dip"}
                      </td>
                      <td className={`py-2.5 px-3 text-right font-bold ${d.varianceLiters < 0 ? "text-rose-700" : "text-emerald-700"}`}>
                        {d.varianceLiters.toLocaleString()} L
                      </td>
                      <td className="py-2.5 px-3 text-right font-black text-slate-900">{formatCurrency(d.physicalAssetValueKes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          <Card className="border-amber-200 bg-white shadow-sm">
            <CardHeader><CardTitle className="text-base">Lubricants &amp; LPG Cylinders Stock Valuation ({pack.inventorySkus.length} SKUs)</CardTitle></CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full min-w-[820px] text-xs">
                <thead>
                  <tr className="bg-slate-800 text-white uppercase font-bold">
                    <th className="py-2.5 px-3 text-left">Type / SKU</th>
                    <th className="py-2.5 px-3 text-left">Product Name</th>
                    <th className="py-2.5 px-3 text-right">Buy Cost</th>
                    <th className="py-2.5 px-3 text-right">Sell Price</th>
                    <th className="py-2.5 px-3 text-right">Filled Stock</th>
                    <th className="py-2.5 px-3 text-right">Empties</th>
                    <th className="py-2.5 px-3 text-right">Asset Value (@ Cost)</th>
                    <th className="py-2.5 px-3 text-right">Period Sales</th>
                  </tr>
                </thead>
                <tbody>
                  {pack.inventorySkus.map((sku) => (
                    <tr key={`${sku.kind}-${sku.code}`} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="py-2 px-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${sku.kind === "Lubricant" ? "bg-amber-100 text-amber-800" : "bg-sky-100 text-sky-800"}`}>
                          {sku.kind}
                        </span>
                        <span className="ml-1.5 font-mono text-slate-500">{sku.code}</span>
                      </td>
                      <td className="py-2 px-3 font-bold text-slate-900">{sku.name}</td>
                      <td className="py-2 px-3 text-right">{formatCurrency(sku.unitPriceBuy)}</td>
                      <td className="py-2 px-3 text-right">{formatCurrency(sku.unitPriceSell)}</td>
                      <td className="py-2 px-3 text-right font-bold">{sku.stockQty}</td>
                      <td className="py-2 px-3 text-right text-slate-500">{sku.emptyCylinders}</td>
                      <td className="py-2 px-3 text-right font-extrabold text-emerald-700">{formatCurrency(sku.assetCostValue)}</td>
                      <td className="py-2 px-3 text-right font-bold text-blue-700">{formatCurrency(sku.periodRevenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      )}

      {sub === "debtors" && (
        <Card className="border-purple-200 bg-white shadow-sm">
          <CardHeader><CardTitle className="text-base">Corporate &amp; Fleet Debtors Receivables Ledger</CardTitle></CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full min-w-[780px] text-xs">
              <thead>
                <tr className="bg-slate-900 text-white uppercase font-bold">
                  <th className="py-2.5 px-3 text-left">Customer</th>
                  <th className="py-2.5 px-3 text-left">Phone</th>
                  <th className="py-2.5 px-3 text-right">Credit Limit</th>
                  <th className="py-2.5 px-3 text-right">Period Invoices</th>
                  <th className="py-2.5 px-3 text-right">Period Paid</th>
                  <th className="py-2.5 px-3 text-right">Outstanding Bal</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody>
                {pack.debtors.map((d) => (
                  <tr key={d.customerId} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-bold text-slate-900">{d.customerName}</td>
                    <td className="py-2.5 px-3 font-mono">{d.phone}</td>
                    <td className="py-2.5 px-3 text-right">{formatCurrency(d.creditLimit)}</td>
                    <td className="py-2.5 px-3 text-right text-amber-800">{formatCurrency(d.periodCreditSales)}</td>
                    <td className="py-2.5 px-3 text-right text-emerald-700 font-bold">{formatCurrency(d.periodSettlements)}</td>
                    <td className="py-2.5 px-3 text-right font-black text-rose-700">{formatCurrency(d.storedOutstanding)}</td>
                    <td className="py-2.5 px-3 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${d.status === "OVER LIMIT" ? "bg-rose-100 text-rose-800" : d.status === "OWING" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>
                        {d.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {sub === "payroll" && (
        <Card className="border-violet-200 bg-white shadow-sm">
          <CardHeader><CardTitle className="text-base">Kenya Statutory Payroll &amp; KRA Deductions Audit</CardTitle></CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full min-w-[920px] text-xs">
              <thead>
                <tr className="bg-slate-900 text-white uppercase font-bold">
                  <th className="py-2.5 px-3 text-left">Employee</th>
                  <th className="py-2.5 px-3 text-left">Period</th>
                  <th className="py-2.5 px-3 text-right">Basic</th>
                  <th className="py-2.5 px-3 text-right">Gross Pay</th>
                  <th className="py-2.5 px-3 text-right">PAYE</th>
                  <th className="py-2.5 px-3 text-right">SHIF/NHIF</th>
                  <th className="py-2.5 px-3 text-right">NSSF</th>
                  <th className="py-2.5 px-3 text-right">Housing Levy</th>
                  <th className="py-2.5 px-3 text-right">Advance Ded</th>
                  <th className="py-2.5 px-3 text-right">Net Salary</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody>
                {pack.payrollRows.map((p) => (
                  <tr key={p.payrollId} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-2 px-3 font-bold text-slate-900">{p.employeeName}</td>
                    <td className="py-2 px-3 font-mono">{p.payPeriod}</td>
                    <td className="py-2 px-3 text-right">{formatCurrency(p.basicSalary)}</td>
                    <td className="py-2 px-3 text-right font-bold">{formatCurrency(p.grossSalary)}</td>
                    <td className="py-2 px-3 text-right text-rose-700">{formatCurrency(p.paye)}</td>
                    <td className="py-2 px-3 text-right">{formatCurrency(p.shifNhif)}</td>
                    <td className="py-2 px-3 text-right">{formatCurrency(p.nssf)}</td>
                    <td className="py-2 px-3 text-right">{formatCurrency(p.housingLevy)}</td>
                    <td className="py-2 px-3 text-right text-amber-700">{formatCurrency(p.advanceDeduction)}</td>
                    <td className="py-2 px-3 text-right font-black text-emerald-700">{formatCurrency(p.netSalary)}</td>
                    <td className="py-2 px-3 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${p.paymentStatus === "PAID" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
                        {p.paymentStatus}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {sub === "shifts" && (
        <Card className="border-cyan-200 bg-white shadow-sm">
          <CardHeader><CardTitle className="text-base">Pump Shift Meters, Day/Night Control &amp; Cash Variance Audit</CardTitle></CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full min-w-[920px] text-xs">
              <thead>
                <tr className="bg-slate-900 text-white uppercase font-bold">
                  <th className="py-2.5 px-3 text-left">Shift &amp; Time</th>
                  <th className="py-2.5 px-3 text-left">Station / Pump</th>
                  <th className="py-2.5 px-3 text-left">Attendant</th>
                  <th className="py-2.5 px-3 text-right">Litres</th>
                  <th className="py-2.5 px-3 text-right">Cash Sales</th>
                  <th className="py-2.5 px-3 text-right">M-Pesa</th>
                  <th className="py-2.5 px-3 text-right">Total Sales</th>
                  <th className="py-2.5 px-3 text-right">Shift Exp</th>
                  <th className="py-2.5 px-3 text-right">Variance</th>
                </tr>
              </thead>
              <tbody>
                {pack.shifts.map((sh) => (
                  <tr key={sh.pumpShiftId} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-2 px-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${sh.shiftName === "Day Shift" ? "bg-amber-100 text-amber-800" : "bg-indigo-100 text-indigo-800"}`}>
                        {sh.shiftName}
                      </span>
                      <span className="block text-[10px] text-slate-400 mt-0.5">{sh.dateLabel}</span>
                    </td>
                    <td className="py-2 px-3 font-bold text-slate-800">{sh.stationName} &middot; {sh.pumpName}</td>
                    <td className="py-2 px-3">{sh.attendantName}</td>
                    <td className="py-2 px-3 text-right font-semibold">{sh.totalLiters.toLocaleString()} L</td>
                    <td className="py-2 px-3 text-right">{formatCurrency(sh.cashSales)}</td>
                    <td className="py-2 px-3 text-right text-emerald-700 font-semibold">{formatCurrency(sh.mpesaSales)}</td>
                    <td className="py-2 px-3 text-right font-extrabold">{formatCurrency(sh.totalSales)}</td>
                    <td className="py-2 px-3 text-right text-rose-700">{formatCurrency(sh.shiftExpenses)}</td>
                    <td className={`py-2 px-3 text-right font-black ${sh.cashVariance < 0 ? "text-rose-700" : "text-emerald-700"}`}>
                      {formatCurrency(sh.cashVariance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

// ==================== 7. M-PESA C2B, CASH & TANK RECONCILIATION CENTER ====================

export function ReconciliationCenterTab({ pack }: { pack: UltraFinancialPack }) {
  const k = pack.kpis

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl p-4 bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-200">
          <p className="text-[11px] font-bold uppercase text-emerald-700">Live Safaricom C2B Total</p>
          <p className="text-xl font-black text-emerald-900 mt-1">{formatCurrency(k.c2bTotalAmount)}</p>
          <p className="text-[11px] text-emerald-700">{k.c2bMatchedCount} Linked &middot; {k.c2bMatchRatePct.toFixed(1)}% Matched</p>
        </div>
        <div className="rounded-2xl p-4 bg-gradient-to-br from-amber-50 to-orange-50 border border-amber-200">
          <p className="text-[11px] font-bold uppercase text-amber-800">Unlinked Till Suspense (2300)</p>
          <p className="text-xl font-black text-amber-900 mt-1">{formatCurrency(k.c2bUnlinkedAmount)}</p>
          <p className="text-[11px] text-amber-700">{k.c2bUnlinkedCount} receipts awaiting attendant link</p>
        </div>
        <div className="rounded-2xl p-4 bg-gradient-to-br from-rose-50 to-pink-50 border border-rose-200">
          <p className="text-[11px] font-bold uppercase text-rose-700">Shift Cash Variance Net</p>
          <p className="text-xl font-black text-rose-900 mt-1">{formatCurrency(k.totalCashVariance)}</p>
          <p className="text-[11px] text-rose-700">Shortage Losses: {formatCurrency(k.cashShortageLoss)}</p>
        </div>
        <div className="rounded-2xl p-4 bg-gradient-to-br from-blue-50 to-indigo-50 border border-blue-200">
          <p className="text-[11px] font-bold uppercase text-blue-700">KRA Tax &amp; Statutory Reserve</p>
          <p className="text-xl font-black text-blue-900 mt-1">{formatCurrency(k.kraStatutoryTotal)}</p>
          <p className="text-[11px] text-blue-700">PAYE + SHIF + NSSF + Housing Levy</p>
        </div>
      </div>

      <Card className="border-emerald-200 bg-white shadow-sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <Smartphone className="w-5 h-5 text-emerald-600" />
            Safaricom M-Pesa C2B Callback Audit Trail ({pack.c2bAuditRows.length} Recent)
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full min-w-[780px] text-xs">
            <thead>
              <tr className="bg-slate-900 text-white uppercase font-bold">
                <th className="py-2.5 px-3 text-left">M-Pesa Receipt</th>
                <th className="py-2.5 px-3 text-left">EAT Timestamp</th>
                <th className="py-2.5 px-3 text-left">Customer Name</th>
                <th className="py-2.5 px-3 text-left">Phone</th>
                <th className="py-2.5 px-3 text-left">Branch</th>
                <th className="py-2.5 px-3 text-right">Amount (KES)</th>
                <th className="py-2.5 px-3 text-center">POS Link Status</th>
              </tr>
            </thead>
            <tbody>
              {pack.c2bAuditRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No C2B callbacks captured in selected window
                  </td>
                </tr>
              ) : (
                pack.c2bAuditRows.map((tx, idx) => (
                  <tr key={idx} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-2 px-3 font-mono font-bold text-blue-700">{tx.receipt}</td>
                    <td className="py-2 px-3 text-slate-600">{tx.dateTime}</td>
                    <td className="py-2 px-3 font-bold text-slate-900">{tx.customerName}</td>
                    <td className="py-2 px-3 font-mono text-slate-600">{tx.phone}</td>
                    <td className="py-2 px-3">{tx.stationName}</td>
                    <td className="py-2 px-3 text-right font-extrabold text-emerald-700">{formatCurrency(tx.amount)}</td>
                    <td className="py-2 px-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                          tx.isLinked
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {tx.isLinked ? `LINKED #${tx.linkedSaleId || "OK"}` : "UNLINKED"}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
