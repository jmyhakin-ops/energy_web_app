"use client"

import React, { useMemo } from "react"
import {
  Activity,
  Banknote,
  Building2,
  CheckCircle2,
  CreditCard,
  Database,
  Droplets,
  Flame,
  Fuel,
  Landmark,
  Layers,
  Package,
  PieChart as PieIcon,
  Receipt,
  Scale,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react"
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { UltraHeroCard } from "@/components/ui/ultra-hero-card"
import { formatCurrency } from "@/lib/utils"
import type { UltraFinancialPack } from "@/lib/ultra-accounting-engine"

const DIVISION_COLORS: Record<string, string> = {
  FUEL: "#2563EB",
  LUBES: "#F59E0B",
  LPG: "#0EA5E9",
}

const CHANNEL_COLORS = ["#10B981", "#F59E0B", "#6366F1"]

export function AccountingOverviewPanel({
  pack,
  onNavigateTab,
}: {
  pack: UltraFinancialPack
  onNavigateTab: (tab: string) => void
}) {
  const k = pack.kpis

  const trends = useMemo(() => {
    const rev = pack.pnl.dailyTrend.map((d) => d.revenue)
    const net = pack.pnl.dailyTrend.map((d) => d.netProfit)
    const mp = pack.pnl.dailyTrend.map((d) => d.mpesa)
    const exp = pack.pnl.dailyTrend.map((d) => d.expenses)
    return { rev, net, mp, exp }
  }, [pack.pnl.dailyTrend])

  const paymentMix = useMemo(() => {
    const cash = pack.pnl.productLines.reduce((s, x) => s + x.cashSales, 0)
    const mpesa = pack.pnl.productLines.reduce((s, x) => s + x.mpesaSales, 0)
    const credit = pack.pnl.productLines.reduce((s, x) => s + x.creditSales, 0)
    return [
      { name: "M-Pesa / C2B", value: mpesa, color: CHANNEL_COLORS[0] },
      { name: "Cash Drawer", value: cash, color: CHANNEL_COLORS[1] },
      { name: "Corporate Credit", value: credit, color: CHANNEL_COLORS[2] },
    ].filter((i) => i.value > 0)
  }, [pack.pnl.productLines])

  const syncedTables = pack.tableCoverage.filter((t) => t.status === "synced").length
  const totalTables = pack.tableCoverage.length

  return (
    <div className="space-y-6">
      {/* 1. 8 ULTRA KPI HERO CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <UltraHeroCard
          variant="blue"
          icon={<TrendingUp className="w-5 h-5" />}
          label="Gross Operating Revenue"
          value={formatCurrency(k.grossRevenue)}
          badge={`${pack.pnl.dailyTrend.length} Days`}
          sublabel={`${k.fuelLitersSold.toLocaleString()}L Fuel + Lubes + LPG`}
          trendSeries={trends.rev}
          onClick={() => onNavigateTab("pnl")}
        />
        <UltraHeroCard
          variant="emerald"
          icon={<Scale className="w-5 h-5" />}
          label="Gross Profit (Post-COGS)"
          value={formatCurrency(k.grossProfit)}
          badge={`${k.grossMarginPct.toFixed(1)}% GP`}
          sublabel={`COGS: ${formatCurrency(k.totalCogs)}`}
          trendSeries={trends.rev}
          onClick={() => onNavigateTab("pnl")}
        />
        <UltraHeroCard
          variant="amber"
          icon={<Receipt className="w-5 h-5" />}
          label="Operating Overheads & Payroll"
          value={formatCurrency(k.totalOperatingExpenses)}
          badge={`${k.grossRevenue > 0 ? ((k.totalOperatingExpenses / k.grossRevenue) * 100).toFixed(1) : "0.0"}% Cost`}
          sublabel={`Payroll: ${formatCurrency(k.payrollGrossExpense)} | OpEx: ${formatCurrency(k.categorizedOpEx + k.shiftExpenses)}`}
          trendSeries={trends.exp}
          onClick={() => onNavigateTab("subledgers")}
        />
        <UltraHeroCard
          variant={k.netProfit >= 0 ? "cyan" : "rose"}
          icon={<Landmark className="w-5 h-5" />}
          label="Net Operating Profit (EBITDA)"
          value={formatCurrency(k.netProfit)}
          badge={`${k.netMarginPct.toFixed(1)}% Net`}
          sublabel={`After 30% Tax Est: ${formatCurrency(k.netProfitAfterTax)}`}
          trendSeries={trends.net}
          onClick={() => onNavigateTab("pnl")}
        />

        <UltraHeroCard
          variant="purple"
          icon={<ShieldCheck className="w-5 h-5" />}
          label="Total Assets (Balance Sheet)"
          value={formatCurrency(k.totalAssets)}
          badge={k.isBalanceSheetBalanced ? "BALANCED" : "VARIANCE"}
          sublabel={`Liabilities: ${formatCurrency(k.totalLiabilities)} | Equity: ${formatCurrency(k.totalEquity)}`}
          onClick={() => onNavigateTab("balance")}
        />
        <UltraHeroCard
          variant="emerald"
          icon={<Wallet className="w-5 h-5" />}
          label="Liquid Cash + M-Pesa + Bank"
          value={formatCurrency(k.totalLiquidTreasury)}
          badge="TREASURY"
          sublabel={`Cash: ${formatCurrency(k.cashInDrawer)} | Till: ${formatCurrency(k.mpesaTillFloat)}`}
          trendSeries={trends.mp}
          onClick={() => onNavigateTab("cashbook")}
        />
        <UltraHeroCard
          variant="blue"
          icon={<Fuel className="w-5 h-5" />}
          label="Wet-Stock + Lubes + LPG Stock"
          value={formatCurrency(k.totalInventoryAsset)}
          badge="ASSETS"
          sublabel={`Fuel: ${formatCurrency(k.fuelInventoryAsset)} | Shop: ${formatCurrency(k.lubesInventoryAsset + k.gasInventoryAsset)}`}
          onClick={() => onNavigateTab("subledgers")}
        />
        <UltraHeroCard
          variant="rose"
          icon={<CreditCard className="w-5 h-5" />}
          label="Debtors + Unlinked C2B Float"
          value={formatCurrency(k.creditReceivables)}
          badge={`${k.c2bUnlinkedCount} Unlinked`}
          sublabel={`Unlinked C2B: ${formatCurrency(k.c2bUnlinkedAmount)} | Paid: ${formatCurrency(k.creditCollectedInPeriod)}`}
          onClick={() => onNavigateTab("reconcile")}
        />
      </div>

      {/* 2. PRODUCT DIVISION P&L MATRIX (FUEL + LUBRICANTS + LPG GASES) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {pack.pnl.productLines.map((div) => {
          const isFuel = div.code === "FUEL"
          const isLubes = div.code === "LUBES"
          const Icon = isFuel ? Fuel : isLubes ? Package : Flame
          const borderCls = isFuel
            ? "border-blue-200 bg-gradient-to-br from-white via-blue-50/40 to-indigo-50/60"
            : isLubes
            ? "border-amber-200 bg-gradient-to-br from-white via-amber-50/40 to-orange-50/50"
            : "border-sky-200 bg-gradient-to-br from-white via-sky-50/40 to-cyan-50/60"
          const pillCls = isFuel
            ? "bg-blue-600 text-white"
            : isLubes
            ? "bg-amber-500 text-white"
            : "bg-sky-600 text-white"

          return (
            <Card key={div.code} className={`${borderCls} shadow-sm`}>
              <CardContent className="p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className={`p-2 rounded-xl shadow-sm ${pillCls}`}>
                      <Icon className="w-4 h-4" />
                    </span>
                    <div>
                      <p className="text-xs font-black uppercase tracking-wider text-slate-500">{div.code} DIVISION</p>
                      <h3 className="text-sm font-extrabold text-slate-900">{div.division}</h3>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-white border border-slate-200 text-xs font-extrabold text-emerald-700">
                    {div.marginPct.toFixed(1)}% GP
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
                  <div className="bg-white/90 rounded-xl p-2 border border-slate-100">
                    <p className="text-[10px] font-bold text-slate-400 uppercase">Revenue</p>
                    <p className="font-black text-slate-900 mt-0.5">{formatCurrency(div.revenue)}</p>
                  </div>
                  <div className="bg-white/90 rounded-xl p-2 border border-slate-100">
                    <p className="text-[10px] font-bold text-slate-400 uppercase">COGS</p>
                    <p className="font-bold text-rose-700 mt-0.5">{formatCurrency(div.cogs)}</p>
                  </div>
                  <div className="bg-white/90 rounded-xl p-2 border border-slate-100">
                    <p className="text-[10px] font-bold text-slate-400 uppercase">Gross Profit</p>
                    <p className="font-black text-emerald-700 mt-0.5">{formatCurrency(div.grossProfit)}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 pt-1 border-t border-slate-200/70">
                  <span>
                    Volume: <strong className="text-slate-900">{div.quantity.toLocaleString()} {div.unitsLabel}</strong>
                  </span>
                  <span className="text-indigo-700">{div.costBasisNote}</span>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* 3. FINANCIAL CURVES & CHANNEL SPLIT */}
      <div className="grid lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 border-indigo-100 bg-white shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center justify-between text-slate-800">
              <span className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-blue-600" />
                Daily Revenue, Direct COGS &amp; Net Contribution Trend
              </span>
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                {pack.pnl.dailyTrend.length} Active Days
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-72">
              {pack.pnl.dailyTrend.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={pack.pnl.dailyTrend}>
                    <defs>
                      <linearGradient id="finRevGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2563EB" stopOpacity={0.32} />
                        <stop offset="95%" stopColor="#2563EB" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="finProfitGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10B981" stopOpacity={0.32} />
                        <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#475569" }} />
                    <YAxis tick={{ fontSize: 11, fill: "#475569" }} tickFormatter={(v) => `${(Number(v) / 1000).toFixed(0)}K`} />
                    <Tooltip formatter={(v: unknown) => formatCurrency(Number(v || 0))} />
                    <Legend />
                    <Area type="monotone" dataKey="revenue" stroke="#2563EB" strokeWidth={2.5} fill="url(#finRevGrad)" name="Gross Revenue" />
                    <Area type="monotone" dataKey="cogs" stroke="#F59E0B" strokeWidth={2} fillOpacity={0.08} fill="#F59E0B" name="Direct COGS" />
                    <Area type="monotone" dataKey="netProfit" stroke="#10B981" strokeWidth={2.5} fill="url(#finProfitGrad)" name="Net Contribution" />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-slate-400 text-sm font-medium">
                  No sales or treasury entries in the selected date window
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="border-emerald-100 bg-gradient-to-br from-white via-emerald-50/20 to-teal-50/30 shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2 text-slate-800">
              <PieIcon className="w-4 h-4 text-emerald-600" />
              Tender Channel &amp; Fuel Grade Share
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-48">
              {paymentMix.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={paymentMix}
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={72}
                      paddingAngle={3}
                      dataKey="value"
                    >
                      {paymentMix.map((entry, i) => (
                        <Cell key={i} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v: unknown) => formatCurrency(Number(v || 0))} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-slate-400 text-sm">No payment activity</div>
              )}
            </div>
            <div className="space-y-1.5 mt-2">
              {paymentMix.map((pm) => (
                <div key={pm.name} className="flex items-center justify-between text-xs bg-white rounded-xl px-3 py-1.5 border border-slate-100">
                  <span className="flex items-center gap-2 font-bold text-slate-700">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: pm.color }} />
                    {pm.name}
                  </span>
                  <span className="font-black text-slate-900">{formatCurrency(pm.value)}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 4. BRANCH FINANCIAL COMPARISON CHART */}
      {pack.stations.length > 0 && (
        <Card className="border-indigo-100 bg-white shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center justify-between text-slate-800">
              <span className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-indigo-600" />
                Branch Revenue, COGS &amp; Net Profit Comparison
              </span>
              <span className="text-xs font-semibold text-slate-500">
                {pack.stations.length} Active Branches
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={pack.stations}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="stationName" tick={{ fontSize: 11, fill: "#334155" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#475569" }} tickFormatter={(v) => `${(Number(v) / 1000).toFixed(0)}K`} />
                  <Tooltip formatter={(v: unknown) => formatCurrency(Number(v || 0))} />
                  <Legend />
                  <Bar dataKey="totalRevenue" name="Gross Revenue" fill="#2563EB" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="totalCogs" name="Direct COGS" fill="#F59E0B" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="netProfit" name="Net Profit" fill="#10B981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 5. ALL 22 DATABASE TABLES SYNC & AUDIT COVERAGE MATRIX */}
      <Card className="border-indigo-200/80 bg-gradient-to-br from-white via-slate-50/70 to-indigo-50/40 shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-base flex items-center gap-2 text-slate-900">
              <span className="p-1.5 rounded-xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white">
                <Database className="w-4 h-4" />
              </span>
              Full 22-Table Database Synchronization &amp; Audit Proof ({pack.schemaName})
            </CardTitle>
            <div className="flex items-center gap-2 text-xs font-bold">
              <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> {syncedTables}/{totalTables} Active Tables Populated
              </span>
              <span className="px-3 py-1 rounded-full bg-blue-100 text-blue-800 border border-blue-200">
                {pack.journals.length.toLocaleString()} Double-Entry Lines Posted
              </span>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
            {pack.tableCoverage.map((item) => {
              const badgeCls =
                item.status === "synced"
                  ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                  : item.status === "empty"
                  ? "bg-amber-50 text-amber-700 border-amber-200"
                  : "bg-slate-100 text-slate-500 border-slate-200"
              return (
                <div
                  key={item.table}
                  className="bg-white rounded-xl p-3 border border-slate-200/80 hover:border-indigo-300 transition-colors flex flex-col justify-between gap-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-mono font-extrabold text-indigo-700 truncate">{item.table}</p>
                      <p className="text-[11px] font-bold text-slate-700 truncate">{item.domain}</p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-black border shrink-0 ${badgeCls}`}>
                      {item.status === "synced" ? `${item.rowsTotal} ROWS` : item.status === "empty" ? "0 ROWS" : "OPTIONAL"}
                    </span>
                  </div>
                  <p className="text-[10.5px] text-slate-500 leading-snug">{item.roleInReports}</p>
                  <div className="pt-1 border-t border-slate-100 flex items-center justify-between text-[10.5px]">
                    <span className="text-slate-400 font-semibold">Period Rows: {item.rowsInPeriod}</span>
                    <span className="font-extrabold text-slate-900">
                      {item.financialImpactKes > 0 ? formatCurrency(item.financialImpactKes) : "Metadata"}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
