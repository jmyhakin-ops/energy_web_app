"use client"

import React, { useMemo, useState } from "react"
import {
  BookOpen,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Fuel,
  Landmark,
  Printer,
  Receipt,
  Scale,
  Search,
  Smartphone,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { UltraHeroCard } from "@/components/ui/ultra-hero-card"
import { formatCurrency } from "@/lib/utils"
import type { AccountClass, UltraFinancialPack } from "@/lib/ultra-accounting-engine"
import { openUltraFinancialA4Print } from "@/lib/ultra-accounting-export"

// ==================== 1. STATEMENT OF PROFIT OR LOSS (PEARL-AURORA) ====================

export function ProfitLossStatementTab({ pack }: { pack: UltraFinancialPack }) {
  const k = pack.kpis
  const revTrend = pack.pnl.dailyTrend.map((d) => d.revenue)
  const netTrend = pack.pnl.dailyTrend.map((d) => d.netProfit)
  const expTrend = pack.pnl.dailyTrend.map((d) => d.expenses)

  return (
    <div className="space-y-5">
      {/* UltraHeroCard P&L Metric Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        <UltraHeroCard
          variant="blue"
          icon={<TrendingUp className="w-4 h-4" />}
          label="Gross Revenue"
          value={formatCurrency(k.grossRevenue)}
          badge="100% REV"
          sublabel={`${k.fuelLitersSold.toLocaleString()}L + Lubes + LPG`}
          trendSeries={revTrend}
        />
        <UltraHeroCard
          variant="amber"
          icon={<Fuel className="w-4 h-4" />}
          label="Direct COGS"
          value={formatCurrency(k.totalCogs)}
          badge="COST"
          sublabel="Fuel + Lubes + LPG + Shrink"
        />
        <UltraHeroCard
          variant="emerald"
          icon={<Scale className="w-4 h-4" />}
          label="Gross Profit"
          value={formatCurrency(k.grossProfit)}
          badge={`${k.grossMarginPct.toFixed(1)}% GP`}
          sublabel="Revenue minus Direct COGS"
          trendSeries={revTrend}
        />
        <UltraHeroCard
          variant="rose"
          icon={<Receipt className="w-4 h-4" />}
          label="Overheads & Payroll"
          value={formatCurrency(k.totalOperatingExpenses)}
          badge="OPEX"
          sublabel="Shifts + Bills + Vouchers + Staff"
          trendSeries={expTrend}
        />
        <UltraHeroCard
          variant={k.netProfit >= 0 ? "cyan" : "rose"}
          icon={<Landmark className="w-4 h-4" />}
          label="Net Profit (EBITDA)"
          value={formatCurrency(k.netProfit)}
          badge={`${k.netMarginPct.toFixed(1)}% Net`}
          sublabel={`After 30% Tax: ${formatCurrency(k.netProfitAfterTax)}`}
          trendSeries={netTrend}
        />
      </div>

      {/* Main IFRS Multi-Step Income Statement in Pearl DataGrid Card */}
      <div className="bg-white/95 backdrop-blur-xl rounded-[26px] border border-white shadow-[0_8px_32px_rgba(15,40,95,0.07)] overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl text-white flex items-center justify-center shadow-sm"
              style={{ background: "linear-gradient(135deg, #071b45 0%, #2563eb 55%, #059669 100%)" }}
            >
              <TrendingUp className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-slate-900">
                Statement of Profit or Loss (IFRS Forecourt Income Statement)
              </h3>
              <p className="text-xs text-slate-500">
                {pack.dateFrom} &rarr; {pack.dateTo} &middot; {pack.stationScopeLabel} &middot; {pack.shiftScopeLabel}
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => openUltraFinancialA4Print(pack, "pnl")}
            className="rounded-full gap-1.5 text-xs font-bold border-emerald-200 text-emerald-700 hover:bg-emerald-50"
          >
            <Printer className="w-3.5 h-3.5" /> Print P&amp;L (A4 PDF)
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-xs border-collapse">
            <thead className="bg-[#f4f7fc] border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-600">
              <tr>
                <th className="py-3 px-4 text-left w-24">Acct</th>
                <th className="py-3 px-4 text-left">Statement Line Item</th>
                <th className="py-3 px-4 text-left">Basis / Volume Detail</th>
                <th className="py-3 px-4 text-right w-28">% Revenue</th>
                <th className="py-3 px-4 text-right w-44">Amount (KES)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr className="bg-blue-50/70">
                <td colSpan={5} className="py-2 px-4 text-[10.5px] font-black uppercase tracking-wider text-blue-800">
                  Section A &mdash; Forecourt &amp; Shop Revenue Streams
                </td>
              </tr>
              {pack.pnl.revenueLines.map((r, i) => (
                <tr key={i} className="hover:bg-blue-50/30">
                  <td className="py-2.5 px-4 font-mono font-black text-blue-700">{r.code}</td>
                  <td className="py-2.5 px-4 font-bold text-slate-900">{r.label}</td>
                  <td className="py-2.5 px-4 text-slate-500">{r.subLabel || "Live POS & Shift Sales"}</td>
                  <td className="py-2.5 px-4 text-right font-semibold text-slate-600">{r.shareOfRevenuePct.toFixed(1)}%</td>
                  <td className="py-2.5 px-4 text-right font-mono font-black text-emerald-700">{formatCurrency(r.amount)}</td>
                </tr>
              ))}
              <tr className="bg-emerald-50/70 font-black">
                <td colSpan={3} className="py-2.5 px-4 text-emerald-950">TOTAL GROSS REVENUE</td>
                <td className="py-2.5 px-4 text-right text-emerald-800">100.0%</td>
                <td className="py-2.5 px-4 text-right font-mono text-emerald-800 text-sm">{formatCurrency(k.grossRevenue)}</td>
              </tr>

              <tr className="bg-amber-50/70">
                <td colSpan={5} className="py-2 px-4 text-[10.5px] font-black uppercase tracking-wider text-amber-800">
                  Section B &mdash; Less: Direct Cost of Goods Sold (Tanker Fuel, Lubes, LPG &amp; Shrinkage)
                </td>
              </tr>
              {pack.pnl.cogsLines.map((c, i) => (
                <tr key={i} className="hover:bg-amber-50/20">
                  <td className="py-2.5 px-4 font-mono font-black text-amber-700">{c.code}</td>
                  <td className="py-2.5 px-4 font-semibold text-slate-800">{c.label}</td>
                  <td className="py-2.5 px-4 text-slate-500">{c.subLabel || "Inventory Cost"}</td>
                  <td className="py-2.5 px-4 text-right text-slate-600">{c.shareOfRevenuePct.toFixed(1)}%</td>
                  <td className="py-2.5 px-4 text-right font-mono font-bold text-rose-700">({formatCurrency(c.amount)})</td>
                </tr>
              ))}
              <tr className="bg-blue-50/70 font-black">
                <td colSpan={3} className="py-2.5 px-4 text-blue-950">GROSS PROFIT &amp; GROSS MARGIN</td>
                <td className="py-2.5 px-4 text-right text-blue-800">{k.grossMarginPct.toFixed(1)}%</td>
                <td className="py-2.5 px-4 text-right font-mono text-blue-900 text-sm">{formatCurrency(k.grossProfit)}</td>
              </tr>

              <tr className="bg-rose-50/60">
                <td colSpan={5} className="py-2 px-4 text-[10.5px] font-black uppercase tracking-wider text-rose-800">
                  Section C &mdash; Less: Station Overheads, Vouchers, Variances &amp; Kenya Statutory Payroll
                </td>
              </tr>
              {pack.pnl.expenseLines.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-5 px-4 text-center text-slate-400">
                    Zero operating overhead entries recorded in selected date window
                  </td>
                </tr>
              ) : (
                pack.pnl.expenseLines.map((e, i) => (
                  <tr key={i} className="hover:bg-rose-50/20">
                    <td className="py-2.5 px-4 font-mono font-black text-rose-700">{e.code}</td>
                    <td className="py-2.5 px-4 font-semibold text-slate-800">{e.label}</td>
                    <td className="py-2.5 px-4 text-slate-500">{e.subLabel || "Approved Station Expense"}</td>
                    <td className="py-2.5 px-4 text-right text-slate-600">{e.shareOfRevenuePct.toFixed(1)}%</td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold text-rose-700">({formatCurrency(e.amount)})</td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot className="bg-[#f4f7fc] border-t-2 border-blue-200 font-black">
              <tr>
                <td colSpan={3} className="py-3.5 px-4 text-slate-900">
                  NET OPERATING PROFIT (EBITDA) &mdash; {k.netProfit >= 0 ? "SURPLUS" : "DEFICIT"}
                  <span className="ml-2 font-semibold text-slate-500">
                    (Est. Post-Tax PAT: {formatCurrency(k.netProfitAfterTax)})
                  </span>
                </td>
                <td className="py-3.5 px-4 text-right text-blue-700">{k.netMarginPct.toFixed(1)}%</td>
                <td className={`py-3.5 px-4 text-right font-mono text-base ${k.netProfit >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                  {formatCurrency(k.netProfit)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Fuel Grade Margin Matrix */}
      {pack.pnl.fuelGradeLines.length > 0 && (
        <div className="bg-white/95 backdrop-blur-xl rounded-[26px] border border-white shadow-[0_8px_32px_rgba(15,40,95,0.07)] overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
              <Fuel className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm font-black text-slate-900">Fuel Grade Profitability Matrix</h3>
              <p className="text-xs text-slate-500">Sales volume, tender channel split &amp; estimated gross profit per fuel grade</p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-xs border-collapse">
              <thead className="bg-[#f4f7fc] border-b border-slate-200 text-[10px] font-black uppercase text-slate-600">
                <tr>
                  <th className="py-2.5 px-4 text-left">Fuel Grade</th>
                  <th className="py-2.5 px-4 text-right">Litres Sold</th>
                  <th className="py-2.5 px-4 text-right">Cash</th>
                  <th className="py-2.5 px-4 text-right">M-Pesa</th>
                  <th className="py-2.5 px-4 text-right">Credit</th>
                  <th className="py-2.5 px-4 text-right">Revenue</th>
                  <th className="py-2.5 px-4 text-right">COGS</th>
                  <th className="py-2.5 px-4 text-right">Gross Profit</th>
                  <th className="py-2.5 px-4 text-right">GP %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pack.pnl.fuelGradeLines.map((fg) => (
                  <tr key={fg.division} className="hover:bg-blue-50/30">
                    <td className="py-2.5 px-4 font-bold text-slate-900">
                      {fg.division} <span className="ml-1 text-[10.5px] font-mono text-blue-600">({fg.code})</span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold">{fg.quantity.toLocaleString()} L</td>
                    <td className="py-2.5 px-4 text-right font-mono">{formatCurrency(fg.cashSales)}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-emerald-700 font-bold">{formatCurrency(fg.mpesaSales)}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-indigo-700">{formatCurrency(fg.creditSales)}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-black">{formatCurrency(fg.revenue)}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-rose-700">{formatCurrency(fg.cogs)}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-black text-emerald-700">{formatCurrency(fg.grossProfit)}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold text-blue-700">{fg.marginPct.toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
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
    <div className="bg-white/95 backdrop-blur-xl rounded-[26px] border border-white shadow-[0_8px_32px_rgba(15,40,95,0.07)] overflow-hidden">
      <div className="p-4 sm:p-5 border-b border-slate-100 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl text-white flex items-center justify-center shadow-sm"
              style={{ background: "linear-gradient(135deg, #071b45 0%, #2563eb 55%, #059669 100%)" }}
            >
              <Scale className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-slate-900">
                Double-Entry Trial Balance (Chart of Accounts 1010&ndash;6200)
              </h3>
              <p className="text-xs text-slate-500">Click any account row to drill down into its General Ledger entries</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-3 py-1 rounded-full text-xs font-extrabold border inline-flex items-center gap-1.5 ${
                pack.kpis.isTrialBalanced
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-rose-50 text-rose-700 border-rose-200"
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {pack.kpis.isTrialBalanced
                ? "DR === CR (Diff KES 0.00)"
                : `Variance: ${formatCurrency(pack.kpis.trialBalanceDiff)}`}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => openUltraFinancialA4Print(pack, "trial")}
              className="rounded-full gap-1.5 text-xs font-bold border-blue-200 text-blue-700 hover:bg-blue-50"
            >
              <Printer className="w-3.5 h-3.5" /> Print Trial Balance (A4)
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap gap-1.5">
            {classes.map((cls) => (
              <button
                key={cls}
                type="button"
                onClick={() => setClassFilter(cls)}
                className={`px-3 py-1 rounded-full text-xs font-bold transition ${
                  classFilter === cls
                    ? "bg-slate-900 text-white shadow-sm"
                    : "bg-[#f4f7fc] text-slate-600 hover:bg-blue-50 hover:text-blue-700"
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
              className="w-full pl-8 pr-3 py-1.5 rounded-full border border-slate-200 bg-[#f8fbff] text-xs font-semibold outline-none focus:border-blue-500"
            />
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] text-xs border-collapse">
          <thead className="bg-[#f4f7fc] border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-600">
            <tr>
              <th className="py-3 px-4 text-left">Code</th>
              <th className="py-3 px-4 text-left">Account Name</th>
              <th className="py-3 px-4 text-left">Class</th>
              <th className="py-3 px-4 text-right">Entries</th>
              <th className="py-3 px-4 text-right">Total Dr Moves</th>
              <th className="py-3 px-4 text-right">Total Cr Moves</th>
              <th className="py-3 px-4 text-right text-blue-700">Closing Debit (Dr)</th>
              <th className="py-3 px-4 text-right text-emerald-700">Closing Credit (Cr)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((a) => (
              <tr
                key={a.code}
                onClick={() => onSelectAccount && onSelectAccount(a.code)}
                className="hover:bg-blue-50/40 cursor-pointer transition-colors"
              >
                <td className="py-2.5 px-4 font-mono font-black text-blue-700">{a.code}</td>
                <td className="py-2.5 px-4 font-bold text-slate-900">
                  {a.name}
                  {a.kraNote && (
                    <span className="ml-2 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                      {a.kraNote}
                    </span>
                  )}
                </td>
                <td className="py-2.5 px-4">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#f4f7fc] border border-slate-200 text-slate-700 text-[10.5px] font-bold">
                    {a.accountClass}
                  </span>
                </td>
                <td className="py-2.5 px-4 text-right font-mono text-slate-500">{a.txCount}</td>
                <td className="py-2.5 px-4 text-right font-mono text-slate-600">{formatCurrency(a.totalDebit)}</td>
                <td className="py-2.5 px-4 text-right font-mono text-slate-600">{formatCurrency(a.totalCredit)}</td>
                <td className="py-2.5 px-4 text-right font-mono font-black text-blue-700">
                  {a.debitBalance > 0 ? formatCurrency(a.debitBalance) : "—"}
                </td>
                <td className="py-2.5 px-4 text-right font-mono font-black text-emerald-700">
                  {a.creditBalance > 0 ? formatCurrency(a.creditBalance) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="bg-[#f4f7fc] border-t-2 border-blue-200 font-black text-slate-900">
            <tr>
              <td colSpan={4} className="py-3.5 px-4">
                TRIAL BALANCE TOTALS ({filtered.length} ACCOUNTS)
              </td>
              <td className="py-3.5 px-4 text-right font-mono">
                {formatCurrency(filtered.reduce((s, x) => s + x.totalDebit, 0))}
              </td>
              <td className="py-3.5 px-4 text-right font-mono">
                {formatCurrency(filtered.reduce((s, x) => s + x.totalCredit, 0))}
              </td>
              <td className="py-3.5 px-4 text-right font-mono text-blue-700 text-sm">
                {formatCurrency(filtered.reduce((s, x) => s + x.debitBalance, 0))}
              </td>
              <td className="py-3.5 px-4 text-right font-mono text-emerald-700 text-sm">
                {formatCurrency(filtered.reduce((s, x) => s + x.creditBalance, 0))}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  )
}

// ==================== 3. BALANCE SHEET (PEARL-AURORA) ====================

export function BalanceSheetStatementTab({ pack }: { pack: UltraFinancialPack }) {
  const k = pack.kpis

  return (
    <div className="space-y-4">
      <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_24px_rgba(15,40,95,0.06)] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
            <Landmark className="w-4 h-4 text-blue-600" />
            Statement of Financial Position (Balance Sheet as of {pack.dateTo})
          </h3>
          <p className="text-xs text-slate-500">
            Cash Drawer, M-Pesa Till Float, Bank, Fleet Receivables, Staff Advances, Fuel/Lubes/LPG Inventory, Supplier Payables &amp; KRA Statutory Taxes
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`px-3 py-1 rounded-full text-xs font-extrabold border ${
              k.isBalanceSheetBalanced
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-rose-50 text-rose-700 border-rose-200"
            }`}
          >
            Assets = L + E ({formatCurrency(k.balanceSheetDiff)} diff)
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => openUltraFinancialA4Print(pack, "balance")}
            className="rounded-full gap-1.5 text-xs font-bold border-blue-200 text-blue-700 hover:bg-blue-50"
          >
            <Printer className="w-3.5 h-3.5" /> Print Balance Sheet (A4)
          </Button>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        {/* ASSETS */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[26px] border border-white shadow-[0_8px_32px_rgba(15,40,95,0.07)] overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-blue-50/70 to-indigo-50/40">
            <span className="text-sm font-black text-blue-950">ASSETS (Liquid, Receivables &amp; Stock)</span>
            <span className="font-mono font-black text-blue-700 text-sm">{formatCurrency(k.totalAssets)}</span>
          </div>
          <table className="w-full text-xs border-collapse">
            <thead className="bg-[#f4f7fc] border-b border-slate-200 text-[10px] font-black uppercase text-slate-600">
              <tr>
                <th className="py-2.5 px-4 text-left">Acct</th>
                <th className="py-2.5 px-4 text-left">Asset Account</th>
                <th className="py-2.5 px-4 text-right">Balance (KES)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pack.balanceSheet.currentAssets.map((a) => (
                <tr key={a.code} className="hover:bg-blue-50/30">
                  <td className="py-2.5 px-4 font-mono font-black text-blue-700">{a.code}</td>
                  <td className="py-2.5 px-4">
                    <p className="font-bold text-slate-900">{a.name}</p>
                    <p className="text-[10.5px] text-slate-500">{a.subGroup}</p>
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono font-black text-slate-900">{formatCurrency(a.amount)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-[#f4f7fc] border-t-2 border-blue-200 font-black">
              <tr>
                <td colSpan={2} className="py-3 px-4 text-slate-900">TOTAL ASSETS</td>
                <td className="py-3 px-4 text-right font-mono text-blue-700 text-sm">{formatCurrency(k.totalAssets)}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* LIABILITIES & EQUITY */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[26px] border border-white shadow-[0_8px_32px_rgba(15,40,95,0.07)] overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-purple-50/70 to-emerald-50/40">
            <span className="text-sm font-black text-slate-900">LIABILITIES &amp; SHAREHOLDERS&apos; EQUITY</span>
            <span className="font-mono font-black text-emerald-700 text-sm">
              {formatCurrency(k.totalLiabilities + k.totalEquity)}
            </span>
          </div>
          <table className="w-full text-xs border-collapse">
            <thead className="bg-[#f4f7fc] border-b border-slate-200 text-[10px] font-black uppercase text-slate-600">
              <tr>
                <th className="py-2.5 px-4 text-left">Acct</th>
                <th className="py-2.5 px-4 text-left">Liability / Equity Line</th>
                <th className="py-2.5 px-4 text-right">Balance (KES)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr className="bg-rose-50/60">
                <td colSpan={3} className="py-2 px-4 text-[10px] font-black uppercase text-rose-800">
                  Current &amp; KRA Statutory Liabilities
                </td>
              </tr>
              {pack.balanceSheet.currentLiabilities.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-4 px-4 text-center text-slate-400">
                    No unpaid liabilities in selected period
                  </td>
                </tr>
              ) : (
                pack.balanceSheet.currentLiabilities.map((l) => (
                  <tr key={l.code} className="hover:bg-rose-50/20">
                    <td className="py-2.5 px-4 font-mono font-black text-rose-700">{l.code}</td>
                    <td className="py-2.5 px-4">
                      <p className="font-bold text-slate-900">{l.name}</p>
                      <p className="text-[10.5px] text-slate-500">
                        {l.subGroup}
                        {l.note ? ` · ${l.note}` : ""}
                      </p>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-black text-rose-700">{formatCurrency(l.amount)}</td>
                  </tr>
                ))
              )}
              <tr className="bg-[#f4f7fc] font-bold">
                <td colSpan={2} className="py-2 px-4 text-slate-700">Subtotal: Total Liabilities</td>
                <td className="py-2 px-4 text-right font-mono text-rose-800">{formatCurrency(k.totalLiabilities)}</td>
              </tr>

              <tr className="bg-emerald-50/60">
                <td colSpan={3} className="py-2 px-4 text-[10px] font-black uppercase text-emerald-800">
                  Shareholders&apos; Equity &amp; Retained Earnings
                </td>
              </tr>
              {pack.balanceSheet.equityLines.map((eq) => (
                <tr key={eq.code} className="hover:bg-emerald-50/20">
                  <td className="py-2.5 px-4 font-mono font-black text-emerald-700">{eq.code}</td>
                  <td className="py-2.5 px-4 font-bold text-slate-900">{eq.name}</td>
                  <td className="py-2.5 px-4 text-right font-mono font-black text-emerald-700">{formatCurrency(eq.amount)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-[#f4f7fc] border-t-2 border-emerald-200 font-black">
              <tr>
                <td colSpan={2} className="py-3 px-4 text-slate-900">TOTAL LIABILITIES + EQUITY</td>
                <td className="py-3 px-4 text-right font-mono text-emerald-700 text-sm">
                  {formatCurrency(k.totalLiabilities + k.totalEquity)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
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
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <UltraHeroCard
          variant="amber"
          icon={<Wallet className="w-4 h-4" />}
          label="Closing Cash Drawer"
          value={formatCurrency(pack.kpis.cashInDrawer)}
          badge="CASH"
          sublabel={`In: ${formatCurrency(cashInTot)} | Out: ${formatCurrency(cashOutTot)}`}
        />
        <UltraHeroCard
          variant="emerald"
          icon={<Smartphone className="w-4 h-4" />}
          label="M-Pesa Till Float"
          value={formatCurrency(pack.kpis.mpesaTillFloat)}
          badge="M-PESA"
          sublabel={`In: ${formatCurrency(mpInTot)} | Out: ${formatCurrency(mpOutTot)}`}
        />
        <UltraHeroCard
          variant="blue"
          icon={<CreditCard className="w-4 h-4" />}
          label="Bank / Visa Card / EFT"
          value={formatCurrency(pack.kpis.bankSettlement)}
          badge="BANK/CARD"
          sublabel={`In: ${formatCurrency(bankInTot)} | Out: ${formatCurrency(bankOutTot)}`}
        />
        <UltraHeroCard
          variant="cyan"
          icon={<Landmark className="w-4 h-4" />}
          label="Combined Liquid Treasury"
          value={formatCurrency(pack.kpis.totalLiquidTreasury)}
          badge={`${rows.length} Entries`}
          sublabel="Cash Drawer + M-Pesa Till + Bank"
        />
      </div>

      <div className="bg-white/95 backdrop-blur-xl rounded-[26px] border border-white shadow-[0_8px_32px_rgba(15,40,95,0.07)] overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-black text-slate-900">
                3-Column Forecourt Cash Book (Cash Drawer &middot; Safaricom M-Pesa &middot; Bank / Visa)
              </h3>
              <p className="text-xs text-slate-500">
                Unified inflow &amp; outflow book across Fuel, Lubes, LPG, Live C2B, Debtors, Expenses, Vouchers, Advances &amp; Payroll
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => openUltraFinancialA4Print(pack, "cashbook")}
              className="rounded-full gap-1.5 text-xs font-bold border-emerald-200 text-emerald-700 hover:bg-emerald-50"
            >
              <Printer className="w-3.5 h-3.5" /> Print CashBook (A4)
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(["All", "Cash", "M-Pesa", "Bank"] as const).map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setChannelFilter(ch)}
                  className={`px-3 py-1 rounded-full text-xs font-bold ${
                    channelFilter === ch ? "bg-slate-900 text-white" : "bg-[#f4f7fc] text-slate-600 hover:bg-blue-50"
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
                  className={`px-3 py-1 rounded-full text-xs font-bold ${
                    dirFilter === dir
                      ? "bg-emerald-600 text-white"
                      : "bg-emerald-50 text-emerald-700 border border-emerald-200"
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
                className="w-full pl-8 pr-3 py-1.5 rounded-full border border-slate-200 bg-[#f8fbff] text-xs font-semibold outline-none focus:border-blue-500"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-xs border-collapse">
            <thead className="bg-[#f4f7fc] border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-600">
              <tr>
                <th className="py-3 px-4 text-left">Date / Time</th>
                <th className="py-3 px-4 text-left">Ref</th>
                <th className="py-3 px-4 text-left">Category &amp; Source</th>
                <th className="py-3 px-4 text-left">Description &amp; Branch</th>
                <th className="py-3 px-4 text-right text-amber-700">Cash In / (Out)</th>
                <th className="py-3 px-4 text-right text-emerald-700">M-Pesa In / (Out)</th>
                <th className="py-3 px-4 text-right text-blue-700">Bank / Visa</th>
                <th className="py-3 px-4 text-right">Running Treasury</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shown.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    No cashbook movements match these filters
                  </td>
                </tr>
              ) : (
                shown.map((c) => {
                  const cashNet = c.cashIn - c.cashOut
                  const mpNet = c.mpesaIn - c.mpesaOut
                  const bkNet = c.bankIn - c.bankOut
                  return (
                    <tr key={c.id} className="hover:bg-blue-50/30">
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <span className="font-bold text-slate-900">{c.eatDate}</span>
                        <span className="block text-[10px] text-slate-400">{c.eatTime}</span>
                      </td>
                      <td className="py-2.5 px-4 font-mono font-bold text-blue-700">{c.ref}</td>
                      <td className="py-2.5 px-4">
                        <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-bold text-[10px]">
                          {c.category}
                        </span>
                        <span className="block text-[10px] text-slate-400 mt-0.5 font-mono">{c.sourceTable}</span>
                      </td>
                      <td className="py-2.5 px-4">
                        <p className="font-semibold text-slate-800">{c.description}</p>
                        <p className="text-[10px] text-slate-500">
                          {c.stationName} &middot; {c.attendantName}
                        </p>
                      </td>
                      <td className={`py-2.5 px-4 text-right font-mono font-bold ${cashNet < 0 ? "text-rose-700" : "text-amber-700"}`}>
                        {cashNet !== 0 ? formatCurrency(cashNet) : "—"}
                      </td>
                      <td className={`py-2.5 px-4 text-right font-mono font-bold ${mpNet < 0 ? "text-rose-700" : "text-emerald-700"}`}>
                        {mpNet !== 0 ? formatCurrency(mpNet) : "—"}
                      </td>
                      <td className={`py-2.5 px-4 text-right font-mono font-bold ${bkNet < 0 ? "text-rose-700" : "text-blue-700"}`}>
                        {bkNet !== 0 ? formatCurrency(bkNet) : "—"}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-black text-slate-900">
                        {formatCurrency(c.runningTotalTreasury)}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
            <tfoot className="bg-[#f4f7fc] border-t-2 border-blue-200 font-black text-slate-900">
              <tr>
                <td colSpan={4} className="py-3 px-4">
                  NET PERIOD CASHBOOK ({rows.length.toLocaleString()} ENTRIES; SHOWING LATEST {shown.length})
                </td>
                <td className="py-3 px-4 text-right font-mono text-amber-800">{formatCurrency(cashInTot - cashOutTot)}</td>
                <td className="py-3 px-4 text-right font-mono text-emerald-700">{formatCurrency(mpInTot - mpOutTot)}</td>
                <td className="py-3 px-4 text-right font-mono text-blue-700">{formatCurrency(bankInTot - bankOutTot)}</td>
                <td className="py-3 px-4 text-right font-mono text-slate-950">{formatCurrency(pack.kpis.totalLiquidTreasury)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  )
}

// ==================== 5. GENERAL LEDGER & JOURNAL REGISTER ====================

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
      <div className="bg-white/95 backdrop-blur-xl rounded-[26px] border border-white shadow-[0_8px_32px_rgba(15,40,95,0.07)] overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
                <BookOpen className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-sm sm:text-base font-black text-slate-900">
                  General Ledger &amp; Double-Entry Journals ({pack.trialBalance.length} Active Accounts)
                </h3>
                <p className="text-xs text-slate-500">Pick an account below to inspect every Debit &amp; Credit posting</p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => openUltraFinancialA4Print(pack, "ledger")}
              className="rounded-full gap-1.5 text-xs font-bold border-blue-200 text-blue-700 hover:bg-blue-50"
            >
              <Printer className="w-3.5 h-3.5" /> Print Journal Ledger (A4)
            </Button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {pack.trialBalance.map((acc) => {
              const active = acc.code === activeCode
              const closing = acc.debitBalance > 0 ? acc.debitBalance : acc.creditBalance
              return (
                <button
                  key={acc.code}
                  type="button"
                  onClick={() => onSelectAccount(acc.code)}
                  className={`px-3 py-1 rounded-full text-xs font-bold border transition-all ${
                    active
                      ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                      : "bg-[#f4f7fc] text-slate-700 border-slate-200 hover:bg-blue-50"
                  }`}
                >
                  <span className="font-mono mr-1">[{acc.code}]</span>
                  <span>{acc.name.split("—")[0].trim()}</span>
                  <span className={`ml-1.5 text-[10px] ${active ? "text-emerald-300" : "text-slate-500"}`}>
                    ({formatCurrency(closing)})
                  </span>
                </button>
              )
            })}
          </div>

          {acctMeta && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              <div className="rounded-2xl p-3 bg-[#f4f7fc] border border-slate-200/80">
                <p className="text-[10px] font-bold uppercase text-slate-500">Account Code &amp; Class</p>
                <p className="text-sm font-black text-slate-900 mt-0.5">
                  {acctMeta.code} &middot; {acctMeta.accountClass}
                </p>
              </div>
              <div className="rounded-2xl p-3 bg-blue-50/70 border border-blue-200/70">
                <p className="text-[10px] font-bold uppercase text-blue-700">Total Debits (Dr)</p>
                <p className="text-sm font-mono font-black text-blue-900 mt-0.5">{formatCurrency(acctMeta.totalDebit)}</p>
              </div>
              <div className="rounded-2xl p-3 bg-emerald-50/70 border border-emerald-200/70">
                <p className="text-[10px] font-bold uppercase text-emerald-700">Total Credits (Cr)</p>
                <p className="text-sm font-mono font-black text-emerald-900 mt-0.5">{formatCurrency(acctMeta.totalCredit)}</p>
              </div>
              <div className="rounded-2xl p-3 bg-indigo-50/70 border border-indigo-200/70">
                <p className="text-[10px] font-bold uppercase text-indigo-700">Closing Net Balance</p>
                <p className="text-sm font-mono font-black text-slate-900 mt-0.5">
                  {formatCurrency(acctMeta.debitBalance > 0 ? acctMeta.debitBalance : acctMeta.creditBalance)}
                  <span className="ml-1 text-[10px] text-indigo-700">({acctMeta.debitBalance > 0 ? "Dr" : "Cr"})</span>
                </p>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap gap-1.5 items-center">
              <span className="text-xs font-bold text-slate-500">Source:</span>
              {sources.map((src) => (
                <button
                  key={src}
                  type="button"
                  onClick={() => setSourceFilter(src)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                    sourceFilter === src ? "bg-slate-900 text-white" : "bg-[#f4f7fc] text-slate-600"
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
                placeholder="Filter description or ref..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-full border border-slate-200 bg-[#f8fbff] text-xs font-semibold outline-none focus:border-blue-500"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[840px] text-xs border-collapse">
            <thead className="bg-[#f4f7fc] border-b border-slate-200 text-[10px] font-black uppercase text-slate-600">
              <tr>
                <th className="py-3 px-4 text-left">Date</th>
                <th className="py-3 px-4 text-left">Ref</th>
                <th className="py-3 px-4 text-left">Source Table</th>
                <th className="py-3 px-4 text-left">Narrative / Station</th>
                <th className="py-3 px-4 text-right text-blue-700">Debit (KES)</th>
                <th className="py-3 px-4 text-right text-emerald-700">Credit (KES)</th>
                <th className="py-3 px-4 text-right">Running Bal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {accountEntries.slice(0, 300).map((e) => (
                <tr key={e.id} className="hover:bg-blue-50/30">
                  <td className="py-2.5 px-4 whitespace-nowrap">
                    <span className="font-bold text-slate-900">{e.eatDate}</span>
                    <span className="block text-[10px] text-slate-400">{e.eatTime}</span>
                  </td>
                  <td className="py-2.5 px-4 font-mono font-bold text-blue-700">{e.ref}</td>
                  <td className="py-2.5 px-4">
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-mono text-[10px] font-bold">
                      {e.sourceTable}
                    </span>
                  </td>
                  <td className="py-2.5 px-4">
                    <p className="font-semibold text-slate-800">{e.description}</p>
                    <p className="text-[10px] text-slate-500">
                      {e.stationName} &middot; {e.attendantName}
                    </p>
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono font-bold text-blue-700">
                    {e.debit > 0 ? formatCurrency(e.debit) : "—"}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono font-bold text-emerald-700">
                    {e.credit > 0 ? formatCurrency(e.credit) : "—"}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono font-black text-slate-900">
                    {formatCurrency(e.runningBalance)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

// ==================== 6. SUB-LEDGERS (BRANCHES, DIPS, DEBTORS, PAYROLL, SHIFTS) ====================

export function OperationsSubLedgersTab({ pack }: { pack: UltraFinancialPack }) {
  const [sub, setSub] = useState<"stations" | "inventory" | "debtors" | "payroll" | "shifts">("stations")

  return (
    <div className="space-y-4">
      <div className="bg-white/95 backdrop-blur-xl rounded-[22px] border border-white shadow-[0_6px_24px_rgba(15,40,95,0.06)] p-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "stations" as const, label: `Branch P&L (${pack.stations.length})`, icon: Building2 },
            { id: "inventory" as const, label: `Tank Dips, Lubes & LPG (${pack.tankDips.length + pack.inventorySkus.length})`, icon: Fuel },
            { id: "debtors" as const, label: `Fleet Debtors (${pack.debtors.length})`, icon: CreditCard },
            { id: "payroll" as const, label: `Kenya Payroll (${pack.payrollRows.length})`, icon: Users },
            { id: "shifts" as const, label: `Shift Cash Audit (${pack.shifts.length})`, icon: Clock },
          ].map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setSub(b.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition ${
                sub === b.id
                  ? "bg-slate-900 text-white shadow-sm"
                  : "text-slate-600 hover:bg-[#f4f7fc] hover:text-slate-900"
              }`}
            >
              <b.icon className="w-3.5 h-3.5" /> {b.label}
            </button>
          ))}
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => openUltraFinancialA4Print(pack, "operations")}
          className="rounded-full gap-1.5 text-xs font-bold border-blue-200 text-blue-700 hover:bg-blue-50"
        >
          <Printer className="w-3.5 h-3.5" /> Print Sub-Ledger (A4)
        </Button>
      </div>

      {sub === "stations" && (
        <div className="bg-white/95 rounded-[26px] border border-white shadow-[0_8px_32px_rgba(15,40,95,0.07)] overflow-hidden">
          <div className="p-4 border-b border-slate-100">
            <h3 className="text-sm font-black text-slate-900">Branch-by-Branch P&amp;L &amp; Till Audit</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-xs border-collapse">
              <thead className="bg-[#f4f7fc] border-b border-slate-200 text-[10px] font-black uppercase text-slate-600">
                <tr>
                  <th className="py-3 px-4 text-left">Station</th>
                  <th className="py-3 px-4 text-right">Fuel Rev</th>
                  <th className="py-3 px-4 text-right">Lubes + LPG</th>
                  <th className="py-3 px-4 text-right">Total Rev</th>
                  <th className="py-3 px-4 text-right">COGS</th>
                  <th className="py-3 px-4 text-right">Expenses</th>
                  <th className="py-3 px-4 text-right">Net Profit</th>
                  <th className="py-3 px-4 text-right">Net %</th>
                  <th className="py-3 px-4 text-right">Tank Dip Asset</th>
                  <th className="py-3 px-4 text-right">Unlinked C2B</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pack.stations.map((st) => (
                  <tr key={st.stationId} className="hover:bg-blue-50/30">
                    <td className="py-2.5 px-4">
                      <p className="font-bold text-slate-900">{st.stationName}</p>
                      <p className="text-[10px] text-slate-500">{st.stationCode} &middot; Till {st.mpesaTill}</p>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono">{formatCurrency(st.fuelRevenue)}</td>
                    <td className="py-2.5 px-4 text-right font-mono">{formatCurrency(st.lubesRevenue + st.gasRevenue)}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-black text-slate-900">{formatCurrency(st.totalRevenue)}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-amber-800">{formatCurrency(st.totalCogs)}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-rose-700">{formatCurrency(st.shiftExpenses + st.opExpenses)}</td>
                    <td className={`py-2.5 px-4 text-right font-mono font-black ${st.netProfit >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                      {formatCurrency(st.netProfit)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold text-blue-700">{st.marginPct.toFixed(1)}%</td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold">{formatCurrency(st.tankDipValuation)}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold text-amber-700">
                      {st.c2bUnlinkedCount} ({formatCurrency(st.c2bUnlinkedKes)})
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {sub === "inventory" && (
        <div className="space-y-4">
          <div className="bg-white/95 rounded-[26px] border border-white shadow-[0_8px_32px_rgba(15,40,95,0.07)] overflow-hidden">
            <div className="p-4 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-900">Underground Tank Wet-Stock Dip Calibration &amp; Refills</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] text-xs border-collapse">
                <thead className="bg-[#f4f7fc] border-b border-slate-200 text-[10px] font-black uppercase text-slate-600">
                  <tr>
                    <th className="py-2.5 px-4 text-left">Station &amp; Fuel Grade</th>
                    <th className="py-2.5 px-4 text-right">WAC Cost/L</th>
                    <th className="py-2.5 px-4 text-right">Refilled (L)</th>
                    <th className="py-2.5 px-4 text-right">Dispensed (L)</th>
                    <th className="py-2.5 px-4 text-right">Book Stock (L)</th>
                    <th className="py-2.5 px-4 text-right">Latest Dip (L)</th>
                    <th className="py-2.5 px-4 text-right">Variance (L)</th>
                    <th className="py-2.5 px-4 text-right">Asset Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pack.tankDips.map((d) => (
                    <tr key={d.key} className="hover:bg-blue-50/30">
                      <td className="py-2.5 px-4">
                        <p className="font-bold text-slate-900">{d.stationName} &mdash; {d.fuelName}</p>
                        <p className="text-[10px] text-slate-500">{d.costSource}</p>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono">{formatCurrency(d.wacCostPerL)}</td>
                      <td className="py-2.5 px-4 text-right font-mono">{d.refilledLiters.toLocaleString()} L</td>
                      <td className="py-2.5 px-4 text-right font-mono">{d.soldLiters.toLocaleString()} L</td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold">{d.bookStockLiters.toLocaleString()} L</td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold text-blue-700">
                        {d.latestDipLiters !== null ? `${d.latestDipLiters.toLocaleString()} L` : "No Dip"}
                      </td>
                      <td className={`py-2.5 px-4 text-right font-mono font-bold ${d.varianceLiters < 0 ? "text-rose-700" : "text-emerald-700"}`}>
                        {d.varianceLiters.toLocaleString()} L
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-black text-slate-900">{formatCurrency(d.physicalAssetValueKes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white/95 rounded-[26px] border border-white shadow-[0_8px_32px_rgba(15,40,95,0.07)] overflow-hidden">
            <div className="p-4 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-900">Lubricants &amp; LPG Cylinders Stock Valuation ({pack.inventorySkus.length} SKUs)</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-xs border-collapse">
                <thead className="bg-[#f4f7fc] border-b border-slate-200 text-[10px] font-black uppercase text-slate-600">
                  <tr>
                    <th className="py-2.5 px-4 text-left">Type / SKU</th>
                    <th className="py-2.5 px-4 text-left">Product Name</th>
                    <th className="py-2.5 px-4 text-right">Buy Cost</th>
                    <th className="py-2.5 px-4 text-right">Sell Price</th>
                    <th className="py-2.5 px-4 text-right">Stock</th>
                    <th className="py-2.5 px-4 text-right">Empties</th>
                    <th className="py-2.5 px-4 text-right">Asset Value</th>
                    <th className="py-2.5 px-4 text-right">Period Sales</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pack.inventorySkus.map((sku) => (
                    <tr key={`${sku.kind}-${sku.code}`} className="hover:bg-blue-50/30">
                      <td className="py-2.5 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${sku.kind === "Lubricant" ? "bg-amber-50 text-amber-800 border border-amber-200" : "bg-sky-50 text-sky-800 border border-sky-200"}`}>
                          {sku.kind}
                        </span>
                        <span className="ml-1.5 font-mono text-slate-500">{sku.code}</span>
                      </td>
                      <td className="py-2.5 px-4 font-bold text-slate-900">{sku.name}</td>
                      <td className="py-2.5 px-4 text-right font-mono">{formatCurrency(sku.unitPriceBuy)}</td>
                      <td className="py-2.5 px-4 text-right font-mono">{formatCurrency(sku.unitPriceSell)}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold">{sku.stockQty}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-500">{sku.emptyCylinders}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-black text-emerald-700">{formatCurrency(sku.assetCostValue)}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold text-blue-700">{formatCurrency(sku.periodRevenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {sub === "debtors" && (
        <div className="bg-white/95 rounded-[26px] border border-white shadow-[0_8px_32px_rgba(15,40,95,0.07)] overflow-hidden">
          <div className="p-4 border-b border-slate-100">
            <h3 className="text-sm font-black text-slate-900">Corporate &amp; Fleet Debtors Receivables Ledger</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-xs border-collapse">
              <thead className="bg-[#f4f7fc] border-b border-slate-200 text-[10px] font-black uppercase text-slate-600">
                <tr>
                  <th className="py-3 px-4 text-left">Customer</th>
                  <th className="py-3 px-4 text-left">Phone</th>
                  <th className="py-3 px-4 text-right">Credit Limit</th>
                  <th className="py-3 px-4 text-right">Period Invoices</th>
                  <th className="py-3 px-4 text-right">Period Paid</th>
                  <th className="py-3 px-4 text-right">Outstanding Bal</th>
                  <th className="py-3 px-4 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pack.debtors.map((d) => (
                  <tr key={d.customerId} className="hover:bg-blue-50/30">
                    <td className="py-2.5 px-4 font-bold text-slate-900">{d.customerName}</td>
                    <td className="py-2.5 px-4 font-mono">{d.phone}</td>
                    <td className="py-2.5 px-4 text-right font-mono">{formatCurrency(d.creditLimit)}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-amber-800">{formatCurrency(d.periodCreditSales)}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-emerald-700 font-bold">{formatCurrency(d.periodSettlements)}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-black text-rose-700">{formatCurrency(d.storedOutstanding)}</td>
                    <td className="py-2.5 px-4 text-center">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${d.status === "OVER LIMIT" ? "bg-rose-50 text-rose-700 border border-rose-200" : d.status === "OWING" ? "bg-amber-50 text-amber-700 border border-amber-200" : "bg-emerald-50 text-emerald-700 border border-emerald-200"}`}>
                        {d.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {sub === "payroll" && (
        <div className="bg-white/95 rounded-[26px] border border-white shadow-[0_8px_32px_rgba(15,40,95,0.07)] overflow-hidden">
          <div className="p-4 border-b border-slate-100">
            <h3 className="text-sm font-black text-slate-900">Kenya Statutory Payroll &amp; KRA Deductions Audit</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-xs border-collapse">
              <thead className="bg-[#f4f7fc] border-b border-slate-200 text-[10px] font-black uppercase text-slate-600">
                <tr>
                  <th className="py-3 px-4 text-left">Employee</th>
                  <th className="py-3 px-4 text-left">Period</th>
                  <th className="py-3 px-4 text-right">Basic</th>
                  <th className="py-3 px-4 text-right">Gross Pay</th>
                  <th className="py-3 px-4 text-right">PAYE</th>
                  <th className="py-3 px-4 text-right">SHIF/NHIF</th>
                  <th className="py-3 px-4 text-right">NSSF</th>
                  <th className="py-3 px-4 text-right">Housing Levy</th>
                  <th className="py-3 px-4 text-right">Advance Ded</th>
                  <th className="py-3 px-4 text-right">Net Salary</th>
                  <th className="py-3 px-4 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pack.payrollRows.map((p) => (
                  <tr key={p.payrollId} className="hover:bg-blue-50/30">
                    <td className="py-2.5 px-4 font-bold text-slate-900">{p.employeeName}</td>
                    <td className="py-2.5 px-4 font-mono">{p.payPeriod}</td>
                    <td className="py-2.5 px-4 text-right font-mono">{formatCurrency(p.basicSalary)}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold">{formatCurrency(p.grossSalary)}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-rose-700">{formatCurrency(p.paye)}</td>
                    <td className="py-2.5 px-4 text-right font-mono">{formatCurrency(p.shifNhif)}</td>
                    <td className="py-2.5 px-4 text-right font-mono">{formatCurrency(p.nssf)}</td>
                    <td className="py-2.5 px-4 text-right font-mono">{formatCurrency(p.housingLevy)}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-amber-700">{formatCurrency(p.advanceDeduction)}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-black text-emerald-700">{formatCurrency(p.netSalary)}</td>
                    <td className="py-2.5 px-4 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${p.paymentStatus === "PAID" ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-amber-50 text-amber-700 border border-amber-200"}`}>
                        {p.paymentStatus}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {sub === "shifts" && (
        <div className="bg-white/95 rounded-[26px] border border-white shadow-[0_8px_32px_rgba(15,40,95,0.07)] overflow-hidden">
          <div className="p-4 border-b border-slate-100">
            <h3 className="text-sm font-black text-slate-900">Pump Shift Meters, Day/Night Control &amp; Cash Variance Audit</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-xs border-collapse">
              <thead className="bg-[#f4f7fc] border-b border-slate-200 text-[10px] font-black uppercase text-slate-600">
                <tr>
                  <th className="py-3 px-4 text-left">Shift &amp; Time</th>
                  <th className="py-3 px-4 text-left">Station / Pump</th>
                  <th className="py-3 px-4 text-left">Attendant</th>
                  <th className="py-3 px-4 text-right">Litres</th>
                  <th className="py-3 px-4 text-right">Cash Sales</th>
                  <th className="py-3 px-4 text-right">M-Pesa</th>
                  <th className="py-3 px-4 text-right">Total Sales</th>
                  <th className="py-3 px-4 text-right">Shift Exp</th>
                  <th className="py-3 px-4 text-right">Variance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pack.shifts.map((sh) => (
                  <tr key={sh.pumpShiftId} className="hover:bg-blue-50/30">
                    <td className="py-2.5 px-4">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${sh.shiftName === "Day Shift" ? "bg-amber-50 text-amber-800 border border-amber-200" : "bg-indigo-50 text-indigo-800 border border-indigo-200"}`}>
                        {sh.shiftName}
                      </span>
                      <span className="block text-[10px] text-slate-400 mt-0.5">{sh.dateLabel}</span>
                    </td>
                    <td className="py-2.5 px-4 font-bold text-slate-800">{sh.stationName} &middot; {sh.pumpName}</td>
                    <td className="py-2.5 px-4">{sh.attendantName}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold">{sh.totalLiters.toLocaleString()} L</td>
                    <td className="py-2.5 px-4 text-right font-mono">{formatCurrency(sh.cashSales)}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-emerald-700 font-bold">{formatCurrency(sh.mpesaSales)}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-black">{formatCurrency(sh.totalSales)}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-rose-700">{formatCurrency(sh.shiftExpenses)}</td>
                    <td className={`py-2.5 px-4 text-right font-mono font-black ${sh.cashVariance < 0 ? "text-rose-700" : "text-emerald-700"}`}>
                      {formatCurrency(sh.cashVariance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

// ==================== 7. C2B & CASH VARIANCE AUDIT CENTER ====================

export function ReconciliationCenterTab({ pack }: { pack: UltraFinancialPack }) {
  const k = pack.kpis

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <UltraHeroCard
          variant="emerald"
          icon={<Smartphone className="w-4 h-4" />}
          label="Live Safaricom C2B Total"
          value={formatCurrency(k.c2bTotalAmount)}
          badge={`${k.c2bMatchRatePct.toFixed(1)}% Linked`}
          sublabel={`${k.c2bMatchedCount} matched callbacks`}
        />
        <UltraHeroCard
          variant="amber"
          icon={<CreditCard className="w-4 h-4" />}
          label="Unlinked Till Suspense (2300)"
          value={formatCurrency(k.c2bUnlinkedAmount)}
          badge={`${k.c2bUnlinkedCount} Waiting`}
          sublabel="Receipts awaiting attendant link"
        />
        <UltraHeroCard
          variant="rose"
          icon={<Scale className="w-4 h-4" />}
          label="Shift Cash Variance Net"
          value={formatCurrency(k.totalCashVariance)}
          badge="AUDIT"
          sublabel={`Shortage losses: ${formatCurrency(k.cashShortageLoss)}`}
        />
        <UltraHeroCard
          variant="blue"
          icon={<Landmark className="w-4 h-4" />}
          label="KRA Statutory Reserve"
          value={formatCurrency(k.kraStatutoryTotal)}
          badge="PAYE/SHIF"
          sublabel="PAYE + SHIF + NSSF + Housing Levy"
        />
      </div>

      <div className="bg-white/95 rounded-[26px] border border-white shadow-[0_8px_32px_rgba(15,40,95,0.07)] overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <Smartphone className="w-4 h-4" />
          </span>
          <div>
            <h3 className="text-sm sm:text-base font-black text-slate-900">
              Safaricom M-Pesa C2B Callback Audit Trail ({pack.c2bAuditRows.length} Recent)
            </h3>
            <p className="text-xs text-slate-500">Live Safaricom Till confirmations compared against POS linked sales</p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-xs border-collapse">
            <thead className="bg-[#f4f7fc] border-b border-slate-200 text-[10px] font-black uppercase text-slate-600">
              <tr>
                <th className="py-3 px-4 text-left">M-Pesa Receipt</th>
                <th className="py-3 px-4 text-left">EAT Timestamp</th>
                <th className="py-3 px-4 text-left">Customer Name</th>
                <th className="py-3 px-4 text-left">Phone</th>
                <th className="py-3 px-4 text-left">Branch</th>
                <th className="py-3 px-4 text-right">Amount (KES)</th>
                <th className="py-3 px-4 text-center">POS Link Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pack.c2bAuditRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    No C2B callbacks captured in selected window
                  </td>
                </tr>
              ) : (
                pack.c2bAuditRows.map((tx, idx) => (
                  <tr key={idx} className="hover:bg-blue-50/30">
                    <td className="py-2.5 px-4 font-mono font-bold text-blue-700">{tx.receipt}</td>
                    <td className="py-2.5 px-4 text-slate-600">{tx.dateTime}</td>
                    <td className="py-2.5 px-4 font-bold text-slate-900">{tx.customerName}</td>
                    <td className="py-2.5 px-4 font-mono text-slate-600">{tx.phone}</td>
                    <td className="py-2.5 px-4">{tx.stationName}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-black text-emerald-700">{formatCurrency(tx.amount)}</td>
                    <td className="py-2.5 px-4 text-center">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${
                          tx.isLinked
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-amber-50 text-amber-800 border-amber-200"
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
        </div>
      </div>
    </div>
  )
}
