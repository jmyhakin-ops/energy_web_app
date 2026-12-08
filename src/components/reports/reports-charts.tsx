"use client"

import React, { useState } from "react"
import {
  Activity,
  BarChart3,
  Building2,
  Clock,
  Compass,
  Fuel,
  LineChart as LineChartIcon,
  PieChart as PieChartIcon,
  TrendingUp,
} from "lucide-react"
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { formatCurrency } from "@/lib/utils"
import type {
  DailyReportPoint,
  ExpenseCategoryRow,
  FuelGradeAnalyticsRow,
  HourlyTrafficPoint,
  PaymentChannelRow,
  RadarStationPoint,
  StationScorecardRow,
} from "./reports-intelligence"

interface TooltipPayloadEntry {
  name?: string
  value?: number | string
  color?: string
  dataKey?: string
}

function ExecutiveTooltip({
  active,
  label,
  payload,
  litersKeys = ["litersSold", "Liters (L)"],
}: {
  active?: boolean
  label?: string | number
  payload?: TooltipPayloadEntry[]
  litersKeys?: string[]
}) {
  if (!active || !payload || payload.length === 0) return null
  return (
    <div className="bg-white/95 backdrop-blur-xl border border-slate-200/90 rounded-2xl shadow-[0_14px_34px_rgba(15,23,42,0.14)] px-3.5 py-2.5 text-xs min-w-[175px]">
      {label !== undefined && (
        <p className="font-black text-slate-900 border-b border-slate-100 pb-1 mb-1.5">{label}</p>
      )}
      <div className="space-y-1">
        {payload.map((entry, idx) => {
          const val = Number(entry.value || 0)
          const isLiters =
            litersKeys.includes(String(entry.dataKey || "")) ||
            litersKeys.includes(String(entry.name || ""))
          const isIndex = String(entry.name || "").includes("%")
          return (
            <div key={idx} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-slate-600 font-semibold">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: entry.color || "#2563eb" }}
                />
                {entry.name}
              </span>
              <span className="font-mono font-black text-slate-900">
                {isLiters
                  ? `${Math.round(val).toLocaleString()} L`
                  : isIndex
                  ? `${val.toFixed(0)}`
                  : formatCurrency(val)}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function fmtAxisKes(v: number): string {
  if (Math.abs(v) >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`
  if (Math.abs(v) >= 1_000) return `${(v / 1_000).toFixed(0)}K`
  return String(Math.round(v))
}

function ChartCardShell({
  title,
  subtitle,
  icon,
  badge,
  rightSlot,
  children,
}: {
  title: string
  subtitle: string
  icon: React.ReactNode
  badge?: string
  rightSlot?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_28px_rgba(15,40,95,0.06)] p-4 sm:p-5 flex flex-col justify-between gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#f4f8ff] border border-slate-200/80 flex items-center justify-center shrink-0">
            {icon}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-black text-slate-900 tracking-tight truncate">{title}</h3>
              {badge && (
                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold">
                  {badge}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5 truncate">{subtitle}</p>
          </div>
        </div>
        {rightSlot}
      </div>
      {children}
    </div>
  )
}

// ==================== massive 8-CHART EXECUTIVE GALLERY ====================

export function ReportsChartsGallery({
  dailySeries,
  hourlyBuckets,
  stationScorecard,
  fuelGradeMatrix,
  paymentChannels,
  expenseCategories,
  radarStationSeries,
  top3Stations,
  financialBridge,
}: {
  dailySeries: DailyReportPoint[]
  hourlyBuckets: HourlyTrafficPoint[]
  stationScorecard: StationScorecardRow[]
  fuelGradeMatrix: FuelGradeAnalyticsRow[]
  paymentChannels: PaymentChannelRow[]
  expenseCategories: ExpenseCategoryRow[]
  radarStationSeries: RadarStationPoint[]
  top3Stations: StationScorecardRow[]
  financialBridge: { name: string; amount: number; fill: string }[]
}) {
  const [lineMetric, setLineMetric] = useState<"channels" | "netflow">("channels")

  const totalPaymentKes = paymentChannels.reduce((s, c) => s + c.amount, 0)
  const radarColors = ["#2563eb", "#10b981", "#7c3aed"]

  return (
    <div className="space-y-5">
      {/* ROW 1: 2 MASSIVE COMPOSED AREA+LINE & MULTI-LINEAR PAYMENT CHARTS SIDE BY SIDE */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* CHART 1: Composed Gross Revenue Area + Liters Line + Expenses */}
        <div className="xl:col-span-7">
          <ChartCardShell
            title="Executive Revenue, Fuel Cost & Liters Velocity"
            subtitle="Daily Gross Revenue (Area), Operating Expenses (Bars) & Volume Dispensed (Liters Line)"
            icon={<TrendingUp className="w-4 h-4 text-blue-600" />}
            badge="Composed Chart"
          >
            <div className="h-[290px] w-full">
              {dailySeries.length === 0 ? (
                <div className="h-full rounded-2xl bg-slate-50 border border-dashed border-slate-200 flex items-center justify-center text-xs text-slate-400">
                  No daily sales data in selected period
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={dailySeries} margin={{ top: 10, right: 12, left: -10, bottom: 0 }}>
                    <defs>
                      <linearGradient id="rptGrossRevArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2563eb" stopOpacity={0.34} />
                        <stop offset="95%" stopColor="#2563eb" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                    <YAxis
                      yAxisId="left"
                      tickFormatter={fmtAxisKes}
                      tick={{ fontSize: 11, fill: "#64748b" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      tickFormatter={(v) => `${Math.round(Number(v || 0))}L`}
                      tick={{ fontSize: 10, fill: "#0d9488" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={<ExecutiveTooltip />} />
                    <Legend wrapperStyle={{ fontSize: 11, fontWeight: 700 }} />
                    <Area
                      yAxisId="left"
                      type="monotone"
                      dataKey="grossSales"
                      name="Gross Sales (KES)"
                      stroke="#2563eb"
                      strokeWidth={2.5}
                      fill="url(#rptGrossRevArea)"
                    />
                    <Bar
                      yAxisId="left"
                      dataKey="expenses"
                      name="Expenses (KES)"
                      fill="#f59e0b"
                      radius={[4, 4, 0, 0]}
                      barSize={12}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="litersSold"
                      name="Liters (L)"
                      stroke="#0d9488"
                      strokeWidth={2.5}
                      dot={{ r: 3, fill: "#0d9488" }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              )}
            </div>
          </ChartCardShell>
        </div>

        {/* CHART 2: Multi-Series Linear Payment Channel Comparison */}
        <div className="xl:col-span-5">
          <ChartCardShell
            title="Multi-Linear Channel & Net Operating Trend"
            subtitle="Real-time M-Pesa, Cash, Credit Sales & Credit Collections trajectories"
            icon={<LineChartIcon className="w-4 h-4 text-emerald-600" />}
            rightSlot={
              <div className="flex items-center gap-1 bg-[#f4f7fc] p-1 rounded-full border border-slate-200/80">
                <button
                  type="button"
                  onClick={() => setLineMetric("channels")}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition ${
                    lineMetric === "channels" ? "bg-slate-900 text-white" : "text-slate-600"
                  }`}
                >
                  Channels
                </button>
                <button
                  type="button"
                  onClick={() => setLineMetric("netflow")}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition ${
                    lineMetric === "netflow" ? "bg-emerald-600 text-white" : "text-slate-600"
                  }`}
                >
                  Collections vs Net
                </button>
              </div>
            }
          >
            <div className="h-[290px] w-full">
              {dailySeries.length === 0 ? (
                <div className="h-full rounded-2xl bg-slate-50 border border-dashed border-slate-200 flex items-center justify-center text-xs text-slate-400">
                  No trend data available
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={dailySeries} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={fmtAxisKes} tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} />
                    <Tooltip content={<ExecutiveTooltip />} />
                    <Legend wrapperStyle={{ fontSize: 11, fontWeight: 700 }} />
                    {lineMetric === "channels" ? (
                      <>
                        <Line type="monotone" dataKey="mpesaSales" name="M-Pesa" stroke="#10b981" strokeWidth={2.5} dot={{ r: 2.5 }} />
                        <Line type="monotone" dataKey="cashSales" name="Cash" stroke="#f59e0b" strokeWidth={2.5} dot={{ r: 2.5 }} />
                        <Line type="monotone" dataKey="creditSales" name="Credit Issued" stroke="#7c3aed" strokeWidth={2.5} dot={{ r: 2.5 }} />
                      </>
                    ) : (
                      <>
                        <Line type="monotone" dataKey="creditCollected" name="Credit Paid" stroke="#06b6d4" strokeWidth={2.5} dot={{ r: 2.5 }} />
                        <Line type="monotone" dataKey="refillCost" name="Refill Cost" stroke="#8b5cf6" strokeWidth={2} strokeDasharray="4 4" dot={false} />
                        <Line type="monotone" dataKey="netOperating" name="Net Contribution" stroke="#059669" strokeWidth={2.5} dot={{ r: 2.5 }} />
                      </>
                    )}
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </ChartCardShell>
        </div>
      </div>

      {/* ROW 2: 3 SIDE-BY-SIDE CHARTS — STATION CLUSTER BAR · PAYMENT DONUT · FUEL GRADE BAR */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* CHART 3: Station Revenue vs Expenses Clustered Bar Chart */}
        <div className="lg:col-span-5">
          <ChartCardShell
            title="Branch Revenue vs Cost & Net Margin"
            subtitle="Side-by-side comparison across active service stations"
            icon={<Building2 className="w-4 h-4 text-blue-600" />}
            badge={`${stationScorecard.length} Branches`}
          >
            <div className="h-[260px] w-full">
              {stationScorecard.length === 0 ? (
                <div className="h-full rounded-2xl bg-slate-50 flex items-center justify-center text-xs text-slate-400">
                  No station metrics
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={stationScorecard.slice(0, 8)}
                    margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis
                      dataKey="stationName"
                      tick={{ fontSize: 10, fill: "#475569" }}
                      axisLine={false}
                      tickLine={false}
                      interval={0}
                      tickFormatter={(v) => String(v).slice(0, 10)}
                    />
                    <YAxis tickFormatter={fmtAxisKes} tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} />
                    <Tooltip content={<ExecutiveTooltip />} />
                    <Legend wrapperStyle={{ fontSize: 11, fontWeight: 700 }} />
                    <Bar dataKey="grossRevenue" name="Revenue" fill="#2563eb" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="mpesaSales" name="M-Pesa" fill="#10b981" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="expenses" name="OpEx" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </ChartCardShell>
        </div>

        {/* CHART 4: Interactive Payment Rail Donut */}
        <div className="lg:col-span-3">
          <ChartCardShell
            title="Settlement Mix Donut"
            subtitle="M-Pesa vs Cash vs Credit share"
            icon={<PieChartIcon className="w-4 h-4 text-emerald-600" />}
          >
            <div className="h-[190px] w-full relative">
              {paymentChannels.length === 0 ? (
                <div className="h-full rounded-2xl bg-slate-50 flex items-center justify-center text-xs text-slate-400">
                  No payments recorded
                </div>
              ) : (
                <>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={paymentChannels}
                        dataKey="amount"
                        nameKey="channel"
                        cx="50%"
                        cy="50%"
                        innerRadius={48}
                        outerRadius={76}
                        paddingAngle={3}
                      >
                        {paymentChannels.map((c, idx) => (
                          <Cell key={idx} fill={c.color} />
                        ))}
                      </Pie>
                      <Tooltip content={<ExecutiveTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-[9.5px] font-bold uppercase text-slate-400">Total Mix</span>
                    <span className="text-xs font-black font-mono text-slate-900">
                      {fmtAxisKes(totalPaymentKes)}
                    </span>
                  </div>
                </>
              )}
            </div>
            <div className="space-y-1.5 pt-1 border-t border-slate-100">
              {paymentChannels.map((c) => (
                <div key={c.channel} className="flex items-center justify-between text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-bold text-slate-700">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                    {c.channel}
                  </span>
                  <span className="font-mono font-black text-slate-900">
                    {c.sharePct.toFixed(1)}% ({formatCurrency(c.amount)})
                  </span>
                </div>
              ))}
            </div>
          </ChartCardShell>
        </div>

        {/* CHART 5: Fuel Grade Revenue & Color-Coded Dominance */}
        <div className="lg:col-span-4">
          <ChartCardShell
            title="Fuel Grade Dominance"
            subtitle="Revenue by Petrol, Diesel & Kerosene"
            icon={<Fuel className="w-4 h-4 text-purple-600" />}
            badge={`${fuelGradeMatrix.length} Grades`}
          >
            <div className="h-[260px] w-full">
              {fuelGradeMatrix.length === 0 ? (
                <div className="h-full rounded-2xl bg-slate-50 flex items-center justify-center text-xs text-slate-400">
                  No fuel sales recorded
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={fuelGradeMatrix}
                    layout="vertical"
                    margin={{ top: 4, right: 18, left: 6, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                    <XAxis type="number" tickFormatter={fmtAxisKes} tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} />
                    <YAxis
                      type="category"
                      dataKey="fuelName"
                      width={96}
                      tick={{ fontSize: 10.5, fontWeight: 700, fill: "#334155" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={<ExecutiveTooltip />} />
                    <Bar dataKey="revenue" name="Grade Sales (KES)" radius={[0, 8, 8, 0]} barSize={22}>
                      {fuelGradeMatrix.map((f, idx) => (
                        <Cell key={idx} fill={f.colorCode || "#3b82f6"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </ChartCardShell>
        </div>
      </div>

      {/* ROW 3: 3 MORE ADVANCED ANALYTICAL CHARTS — 24H PEAK CURVE · STATION RADAR · P&L BRIDGE + EXPENSES */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* CHART 6: 24-Hour Peak Traffic Curve */}
        <div className="lg:col-span-4">
          <ChartCardShell
            title="24-Hour Forecourt Peak Rush Curve"
            subtitle="Hourly fueling intensity across morning, midday & night shifts"
            icon={<Clock className="w-4 h-4 text-cyan-600" />}
            badge="Hourly Area"
          >
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={hourlyBuckets} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="rptHourlyGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.03} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="hourLabel" interval={3} tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={fmtAxisKes} tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <Tooltip content={<ExecutiveTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    name="Hourly Revenue"
                    stroke="#0891b2"
                    strokeWidth={2.5}
                    fill="url(#rptHourlyGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </ChartCardShell>
        </div>

        {/* CHART 7: Top 3 Stations Multi-Dimensional Radar Chart */}
        <div className="lg:col-span-4">
          <ChartCardShell
            title="Multi-Axis Station Benchmark Radar"
            subtitle="Top branches indexed across Revenue, Volume, M-Pesa %, Activity & Margin"
            icon={<Compass className="w-4 h-4 text-indigo-600" />}
            badge="Radar Index"
          >
            <div className="h-[250px] w-full">
              {radarStationSeries.length === 0 ? (
                <div className="h-full rounded-2xl bg-slate-50 flex items-center justify-center text-xs text-slate-400">
                  No station comparison available
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={radarStationSeries} outerRadius="72%">
                    <PolarGrid stroke="#cbd5e1" />
                    <PolarAngleAxis dataKey="metric" tick={{ fontSize: 10.5, fontWeight: 700, fill: "#475569" }} />
                    <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
                    {top3Stations.map((st, idx) => (
                      <Radar
                        key={st.stationId}
                        name={`${st.stationName} (%)`}
                        dataKey={st.stationName}
                        stroke={radarColors[idx % radarColors.length]}
                        fill={radarColors[idx % radarColors.length]}
                        fillOpacity={0.18}
                      />
                    ))}
                    <Legend wrapperStyle={{ fontSize: 10.5, fontWeight: 700 }} />
                    <Tooltip content={<ExecutiveTooltip />} />
                  </RadarChart>
                </ResponsiveContainer>
              )}
            </div>
          </ChartCardShell>
        </div>

        {/* CHART 8: P&L Financial Bridge + Operating Expenses Breakdown */}
        <div className="lg:col-span-4">
          <ChartCardShell
            title="P&L Cashflow & Expense Mix"
            subtitle="Revenue vs Refill COGS, OpEx & Net Operating Contribution"
            icon={<Activity className="w-4 h-4 text-amber-600" />}
            badge="Financial Bridge"
          >
            <div className="h-[175px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={financialBridge} margin={{ top: 6, right: 6, left: -14, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 9.5, fill: "#475569", fontWeight: 700 }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={fmtAxisKes} tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <Tooltip content={<ExecutiveTooltip />} />
                  <Bar dataKey="amount" name="Amount (KES)" radius={[6, 6, 0, 0]} barSize={24}>
                    {financialBridge.map((b, idx) => (
                      <Cell key={idx} fill={b.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-1.5">
              {expenseCategories.length === 0 ? (
                <span className="text-[11px] text-slate-400">Zero operating expenses logged in period</span>
              ) : (
                expenseCategories.slice(0, 4).map((ec) => (
                  <span
                    key={ec.category}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#f8fbff] border border-slate-200 text-[10px] font-bold text-slate-700"
                  >
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: ec.color }} />
                    {ec.category}: {formatCurrency(ec.amount)}
                  </span>
                ))
              )}
            </div>
          </ChartCardShell>
        </div>
      </div>
    </div>
  )
}
