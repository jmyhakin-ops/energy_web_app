"use client"

import React, { useMemo, useState } from "react"
import Link from "next/link"
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Banknote,
  Building2,
  Calendar,
  CheckCircle2,
  CreditCard,
  Droplets,
  Fuel,
  Gauge,
  History,
  Layers,
  ShieldCheck,
  Smartphone,
  TrendingUp,
  Truck,
  UserCheck,
} from "lucide-react"
import { UltraModalShell } from "@/components/ui/ultra-modal-shell"
import { formatCurrency, formatDate, formatDateTime, formatExactPrice } from "@/lib/utils"
import type {
  DailyPumpFlowPoint,
  EnrichedPump,
  EnrichedStationBlock,
  FuelGradeRollup,
  PumpHealthStatus,
} from "./pump-intelligence"

export const HEALTH_BADGE_MAP: Record<
  PumpHealthStatus,
  { label: string; badgeCls: string; dotCls: string }
> = {
  HEALTHY: {
    label: "Optimal",
    badgeCls: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dotCls: "bg-emerald-500",
  },
  REORDER: {
    label: "Low Stock",
    badgeCls: "bg-amber-50 text-amber-700 border-amber-200",
    dotCls: "bg-amber-500",
  },
  CRITICAL: {
    label: "Critical",
    badgeCls: "bg-rose-50 text-rose-700 border-rose-200",
    dotCls: "bg-rose-500",
  },
  VARIANCE: {
    label: "Var Alert",
    badgeCls: "bg-purple-50 text-purple-700 border-purple-200",
    dotCls: "bg-purple-500",
  },
}

function fmtLiters(v: number): string {
  if (!Number.isFinite(v)) return "0 L"
  if (Math.abs(v) >= 1000) return `${Math.round(v).toLocaleString()} L`
  return `${v.toFixed(1)} L`
}

// ==================== 1. DAILY REFILLS VS DISPENSED SVG CHART ====================

export function PumpThroughputChart({ data }: { data: DailyPumpFlowPoint[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const [chartMode, setChartMode] = useState<"volume" | "revenue">("volume")
  const active = hoverIdx !== null ? data[hoverIdx] : data[data.length - 1] || null

  const maxMetric = useMemo(() => {
    if (chartMode === "revenue") {
      return Math.max(1000, ...data.map((d) => d.revenueKes))
    }
    return Math.max(100, ...data.map((d) => Math.max(d.refilledLiters, d.soldLiters)))
  }, [data, chartMode])

  return (
    <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_28px_rgba(15,40,95,0.06)] p-5 flex flex-col justify-between gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <Activity className="w-4 h-4 text-blue-600" />
            Forecourt Intake vs Dispense Velocity
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Compare daily tank refills received against pump sales volume and revenue
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-[#f4f7fc] p-1 rounded-full border border-slate-200/80">
          <button
            type="button"
            onClick={() => setChartMode("volume")}
            className={`px-3 py-1 rounded-full text-[11px] font-bold transition ${
              chartMode === "volume" ? "bg-slate-900 text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Refill vs Sold (L)
          </button>
          <button
            type="button"
            onClick={() => setChartMode("revenue")}
            className={`px-3 py-1 rounded-full text-[11px] font-bold transition ${
              chartMode === "revenue" ? "bg-blue-600 text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Revenue (KES)
          </button>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="h-44 rounded-2xl bg-slate-50 border border-dashed border-slate-200 flex items-center justify-center text-xs text-slate-400 font-medium">
          No throughput data in the selected date window
        </div>
      ) : (
        <div className="space-y-3">
          {/* Interactive Hover Readout Strip */}
          {active && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-2xl bg-[#f5f9ff] border border-blue-100 text-xs">
              <div className="flex items-center gap-2">
                <Calendar className="w-3.5 h-3.5 text-blue-600" />
                <span className="font-black text-slate-800">{active.label}</span>
                <span className="text-[11px] text-slate-500 font-medium">
                  ({active.txCount} pump sales)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] font-bold">
                <span className="text-emerald-700">Refilled: {fmtLiters(active.refilledLiters)}</span>
                <span className="text-blue-700">Sold: {fmtLiters(active.soldLiters)}</span>
                <span className="text-indigo-700">Rev: {formatCurrency(active.revenueKes)}</span>
              </div>
            </div>
          )}

          {/* Bars Container */}
          <div className="h-44 flex items-end gap-1.5 sm:gap-2 px-1 pt-2 border-b border-slate-100">
            {data.map((d, idx) => {
              const isHover = hoverIdx === idx
              const refH =
                chartMode === "volume"
                  ? Math.max(d.refilledLiters > 0 ? 6 : 0, (d.refilledLiters / maxMetric) * 140)
                  : 0
              const soldH =
                chartMode === "volume"
                  ? Math.max(d.soldLiters > 0 ? 6 : 0, (d.soldLiters / maxMetric) * 140)
                  : Math.max(d.revenueKes > 0 ? 6 : 0, (d.revenueKes / maxMetric) * 140)

              return (
                <div
                  key={d.dateKey}
                  onMouseEnter={() => setHoverIdx(idx)}
                  onMouseLeave={() => setHoverIdx(null)}
                  className={`flex-1 min-w-0 flex flex-col items-center justify-end gap-1.5 cursor-pointer transition-opacity ${
                    hoverIdx !== null && !isHover ? "opacity-60" : "opacity-100"
                  }`}
                >
                  <div className="w-full flex items-end justify-center gap-0.5 sm:gap-1 h-[142px]">
                    {chartMode === "volume" ? (
                      <>
                        <div
                          className="w-1/2 max-w-[14px] rounded-t-md bg-gradient-to-t from-emerald-600 to-teal-400 transition-all duration-300"
                          style={{ height: `${refH}px` }}
                          title={`Refilled: ${fmtLiters(d.refilledLiters)}`}
                        />
                        <div
                          className="w-1/2 max-w-[14px] rounded-t-md bg-gradient-to-t from-blue-600 to-cyan-400 transition-all duration-300"
                          style={{ height: `${soldH}px` }}
                          title={`Sold: ${fmtLiters(d.soldLiters)}`}
                        />
                      </>
                    ) : (
                      <div
                        className="w-full max-w-[24px] rounded-t-md bg-gradient-to-t from-indigo-700 via-blue-600 to-cyan-400 transition-all duration-300"
                        style={{ height: `${soldH}px` }}
                        title={`Revenue: ${formatCurrency(d.revenueKes)}`}
                      />
                    )}
                  </div>
                  <span className="text-[9.5px] font-semibold text-slate-400 truncate max-w-full">
                    {d.label}
                  </span>
                </div>
              )
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between text-[11px] font-bold text-slate-500">
            <div className="flex items-center gap-4">
              {chartMode === "volume" ? (
                <>
                  <span className="inline-flex items-center gap-1.5 text-emerald-700">
                    <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Refilled In (L)
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-blue-700">
                    <span className="w-2.5 h-2.5 rounded-sm bg-blue-500" /> Dispensed Sold (L)
                  </span>
                </>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-indigo-700">
                  <span className="w-2.5 h-2.5 rounded-sm bg-blue-600" /> Daily Forecourt Sales (KES)
                </span>
              )}
            </div>
            <span className="text-[10.5px] text-slate-400">Latest {data.length} active days</span>
          </div>
        </div>
      )}
    </div>
  )
}

// ==================== 2. FUEL GRADE & TENDER CHANNEL MIX CARD ====================

export function FuelGradeAndTenderCard({
  fuelRollups,
  totals,
}: {
  fuelRollups: FuelGradeRollup[]
  totals: {
    revenueKes: number
    mpesaKes: number
    cashKes: number
    creditKes: number
    stationsOnline: number
    totalStations: number
    openShifts: number
    activePumps: number
  }
}) {
  const safeRev = Math.max(1, totals.revenueKes)
  const channels = [
    {
      label: "M-Pesa & C2B Till",
      amount: totals.mpesaKes,
      pct: (totals.mpesaKes / safeRev) * 100,
      barCls: "from-emerald-500 to-teal-500",
      textCls: "text-emerald-700",
      bgCls: "bg-emerald-50/80 border-emerald-100",
      icon: Smartphone,
    },
    {
      label: "Forecourt Cash",
      amount: totals.cashKes,
      pct: (totals.cashKes / safeRev) * 100,
      barCls: "from-amber-500 to-orange-500",
      textCls: "text-amber-700",
      bgCls: "bg-amber-50/80 border-amber-100",
      icon: Banknote,
    },
    {
      label: "Fleet Credit",
      amount: totals.creditKes,
      pct: (totals.creditKes / safeRev) * 100,
      barCls: "from-indigo-500 to-purple-600",
      textCls: "text-indigo-700",
      bgCls: "bg-indigo-50/80 border-indigo-100",
      icon: CreditCard,
    },
  ]

  return (
    <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_28px_rgba(15,40,95,0.06)] p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <Layers className="w-4 h-4 text-purple-600" />
            Grade Revenue &amp; Settlement Mix
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Live share across fuel grades and payment channels
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-slate-900 text-white text-[10px] font-bold">
          {totals.openShifts} / {totals.activePumps} Open Shifts
        </span>
      </div>

      {/* Fuel Grades Breakdown */}
      <div className="space-y-2.5">
        {fuelRollups.length === 0 ? (
          <p className="text-xs text-slate-400">No fuel grades linked</p>
        ) : (
          fuelRollups.map((g) => (
            <div
              key={g.fuelName}
              className="p-2.5 rounded-2xl bg-[#f8fbff] border border-slate-200/75 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-3 h-3 rounded-full shrink-0 ring-2 ring-white shadow-sm"
                    style={{ backgroundColor: g.fuelColor }}
                  />
                  <span className="font-bold text-slate-900 truncate">{g.fuelName}</span>
                  <span className="text-[10px] font-semibold text-slate-400">
                    ({g.pumpCount} pumps)
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0 font-mono">
                  {g.pricePerLiter > 0 && (
                    <span className="text-[10px] font-bold text-slate-500">
                      {formatExactPrice(g.pricePerLiter)}/L
                    </span>
                  )}
                  <span className="font-black text-slate-900">{formatCurrency(g.revenueKes)}</span>
                </div>
              </div>

              <div className="h-1.5 bg-slate-200/70 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.max(2, g.sharePct)}%`,
                    backgroundColor: g.fuelColor,
                  }}
                />
              </div>

              <div className="flex items-center justify-between text-[10px] text-slate-500 font-semibold">
                <span>Refilled: {fmtLiters(g.purchasedLiters)} · Sold: {fmtLiters(g.soldLiters)}</span>
                <span className="text-emerald-700 font-bold">
                  Avail: {fmtLiters(g.availableLiters)} ({g.sharePct.toFixed(0)}%)
                </span>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Tender Breakdown */}
      <div className="pt-2 border-t border-slate-100 grid grid-cols-3 gap-2">
        {channels.map((ch) => {
          const Icon = ch.icon
          return (
            <div key={ch.label} className={`p-2.5 rounded-2xl border ${ch.bgCls}`}>
              <div className="flex items-center gap-1 text-[10px] font-bold text-slate-600">
                <Icon className={`w-3 h-3 ${ch.textCls}`} />
                <span className="truncate">{ch.label.split(" ")[0]}</span>
              </div>
              <p className={`text-xs font-black font-mono mt-1 truncate ${ch.textCls}`}>
                {formatCurrency(ch.amount)}
              </p>
              <div className="mt-1.5 h-1 bg-white/80 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full bg-gradient-to-r ${ch.barCls}`}
                  style={{ width: `${Math.min(100, Math.max(4, ch.pct))}%` }}
                />
              </div>
              <p className="text-[9.5px] font-bold text-slate-400 mt-1">{ch.pct.toFixed(1)}% share</p>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ==================== 3. GROUPED STATION & ULTRA NOZZLE HARDWARE BOARD ====================

export function StationPumpCardsBoard({
  stationBlocks,
  onInspectPump,
}: {
  stationBlocks: EnrichedStationBlock[]
  onInspectPump: (pump: EnrichedPump) => void
}) {
  return (
    <div className="space-y-6">
      {stationBlocks.map((block) => {
        const st = block.station
        return (
          <section
            key={st.station_id}
            className="bg-white/95 backdrop-blur-xl rounded-[26px] border border-white shadow-[0_8px_32px_rgba(15,40,95,0.07)] p-4 sm:p-6 space-y-5"
          >
            {/* Rich Station Header Banner */}
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div className="flex items-start sm:items-center gap-3.5">
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shadow-md shrink-0"
                  style={{
                    background: "linear-gradient(135deg, #071b45 0%, #2563eb 55%, #059669 100%)",
                  }}
                >
                  <Building2 className="w-6 h-6 text-emerald-300" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
                      {st.station_name}
                    </h2>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border ${
                        st.is_online
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-slate-100 text-slate-500 border-slate-200"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          st.is_online ? "bg-emerald-500 animate-pulse" : "bg-slate-400"
                        }`}
                      />
                      {st.is_online ? "Station Online" : "Offline"}
                    </span>
                    {block.openShiftCount > 0 && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[10.5px] font-bold">
                        <UserCheck className="w-3 h-3" />
                        {block.openShiftCount} Open Shift{block.openShiftCount > 1 ? "s" : ""}
                      </span>
                    )}
                    {block.alertCount > 0 && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10.5px] font-bold">
                        <AlertTriangle className="w-3 h-3" />
                        {block.alertCount} Alert{block.alertCount > 1 ? "s" : ""}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {st.station_code}
                    {st.city ? ` · ${st.city}` : ""} · {block.totalPumps} Active Nozzle
                    {block.totalPumps === 1 ? "" : "s"} · {block.txCount} Transactions
                  </p>
                </div>
              </div>

              {/* Station Aggregated KPI Pill Strip */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="px-3 py-1.5 rounded-2xl bg-blue-50/80 border border-blue-100 text-right">
                  <p className="text-[9.5px] font-bold uppercase text-blue-500">Refilled</p>
                  <p className="text-xs font-black font-mono text-blue-800">{fmtLiters(block.purchasedLiters)}</p>
                </div>
                <div className="px-3 py-1.5 rounded-2xl bg-amber-50/80 border border-amber-100 text-right">
                  <p className="text-[9.5px] font-bold uppercase text-amber-600">Dispensed</p>
                  <p className="text-xs font-black font-mono text-amber-800">{fmtLiters(block.soldLiters)}</p>
                </div>
                <div className="px-3 py-1.5 rounded-2xl bg-emerald-50/80 border border-emerald-100 text-right">
                  <p className="text-[9.5px] font-bold uppercase text-emerald-600">Available</p>
                  <p className="text-xs font-black font-mono text-emerald-800">{fmtLiters(block.availableLiters)}</p>
                </div>
                <div className="px-3 py-1.5 rounded-2xl bg-indigo-50/80 border border-indigo-100 text-right">
                  <p className="text-[9.5px] font-bold uppercase text-indigo-600">Revenue</p>
                  <p className="text-xs font-black font-mono text-indigo-800">{formatCurrency(block.revenueKes)}</p>
                </div>
              </div>
            </div>

            {/* Latest Physical Tank Dip Strip if present */}
            {block.tankDipsByFuel.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-[#f7faff] border border-slate-200/75 text-xs">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-slate-700 mr-1">
                  <Droplets className="w-3.5 h-3.5 text-cyan-600" />
                  Latest Tank Dipstick Baselines:
                </span>
                {block.tankDipsByFuel.map((d) => (
                  <span
                    key={d.fuelName}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[11px] font-bold text-slate-800"
                  >
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: d.fuelColor }} />
                    {d.fuelName}: <span className="font-mono text-cyan-700">{fmtLiters(d.liters)}</span>
                    <span className="text-[10px] font-normal text-slate-400">
                      ({formatDate(d.recordedAt)})
                    </span>
                  </span>
                ))}
              </div>
            )}

            {/* Pumps Matrix */}
            {block.pumps.length === 0 ? (
              <div className="flex items-center justify-center py-8 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                <p className="text-slate-400 text-xs font-medium">No active pumps match filters for this station</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {block.pumps.map((pump) => {
                  const hb = HEALTH_BADGE_MAP[pump.healthStatus]
                  const varWarn = Math.abs(pump.meterVsPosVarianceLiters) > 25

                  return (
                    <div
                      key={pump.pump_id}
                      className="group relative bg-gradient-to-b from-white to-[#f8fbff] rounded-[22px] border border-slate-200/80 hover:border-blue-300 shadow-[0_4px_18px_rgba(15,40,95,0.04)] hover:shadow-[0_14px_34px_rgba(37,99,235,0.12)] transition-all duration-200 p-4 flex flex-col justify-between gap-3.5 overflow-hidden"
                    >
                      {/* Top Color Strip Matching Grade */}
                      <div
                        className="absolute top-0 left-0 right-0 h-1"
                        style={{ backgroundColor: pump.fuelColor }}
                      />

                      {/* Card Header */}
                      <div className="flex items-start justify-between gap-2 pt-0.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border border-white shadow-sm"
                            style={{ backgroundColor: `${pump.fuelColor}1f` }}
                          >
                            <Fuel className="w-5 h-5" style={{ color: pump.fuelColor }} />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="font-black text-slate-900 text-sm truncate">{pump.pump_name}</p>
                              <span className="text-[10px] font-mono font-bold text-slate-400">
                                {pump.pump_code}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                              <span
                                className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                                style={{
                                  backgroundColor: `${pump.fuelColor}18`,
                                  color: pump.fuelColor,
                                }}
                              >
                                {pump.fuelName}
                              </span>
                              {pump.pricePerLiter > 0 && (
                                <span className="text-[10px] font-mono font-bold text-slate-600">
                                  {formatExactPrice(pump.pricePerLiter)}/L
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold shrink-0 ${hb.badgeCls}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${hb.dotCls}`} />
                          {hb.label}
                        </span>
                      </div>

                      {/* Open Shift Attendant Status Bar */}
                      <div
                        className={`px-3 py-2 rounded-xl border text-[11px] flex items-center justify-between gap-2 ${
                          pump.hasOpenShift
                            ? "bg-emerald-50/80 border-emerald-200 text-emerald-800"
                            : "bg-slate-50 border-slate-200/80 text-slate-600"
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5 font-bold truncate">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              pump.hasOpenShift ? "bg-emerald-500 animate-pulse" : "bg-slate-400"
                            }`}
                          />
                          {pump.hasOpenShift
                            ? `OPEN: ${pump.activeAttendantName}`
                            : pump.lastAttendantName
                            ? `Last: ${pump.lastAttendantName}`
                            : "No Shifts Logged"}
                        </span>
                        <span className="font-mono text-[10px] font-bold shrink-0">
                          {pump.validTxCount} tx
                        </span>
                      </div>

                      {/* Available Stock Fill Gauge */}
                      <div>
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="font-semibold text-slate-500">
                            Stock Balance {pump.daysCover !== null ? `· ~${pump.daysCover.toFixed(1)}d cover` : ""}
                          </span>
                          <span className="font-black font-mono text-slate-800">
                            {pump.availablePct.toFixed(0)}% remaining
                          </span>
                        </div>
                        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${Math.max(pump.availableLiters > 0 ? 4 : 0, pump.availablePct)}%`,
                              background:
                                pump.availablePct > 35
                                  ? `linear-gradient(90deg, ${pump.fuelColor}88, ${pump.fuelColor})`
                                  : pump.availablePct > 15
                                  ? "linear-gradient(90deg, #fbbf24, #d97706)"
                                  : "linear-gradient(90deg, #fb7185, #e11d48)",
                            }}
                          />
                        </div>
                      </div>

                      {/* 2x3 High-Density Metrics Grid */}
                      <div className="grid grid-cols-3 gap-2">
                        <div className="p-2 rounded-xl bg-blue-50/75 border border-blue-100">
                          <p className="text-[9.5px] font-bold text-blue-600 uppercase">Refilled</p>
                          <p className="text-xs font-black font-mono text-blue-900 mt-0.5 truncate">
                            {pump.purchasedLiters > 0 ? fmtLiters(pump.purchasedLiters) : "—"}
                          </p>
                        </div>
                        <div className="p-2 rounded-xl bg-amber-50/75 border border-amber-100">
                          <p className="text-[9.5px] font-bold text-amber-600 uppercase">Dispensed</p>
                          <p className="text-xs font-black font-mono text-amber-900 mt-0.5 truncate">
                            {pump.soldLiters > 0 ? fmtLiters(pump.soldLiters) : "—"}
                          </p>
                        </div>
                        <div className="p-2 rounded-xl bg-emerald-50/75 border border-emerald-100">
                          <p className="text-[9.5px] font-bold text-emerald-600 uppercase">Available</p>
                          <p className="text-xs font-black font-mono text-emerald-900 mt-0.5 truncate">
                            {pump.availableLiters > 0 ? fmtLiters(pump.availableLiters) : "—"}
                          </p>
                        </div>
                        <div className="p-2 rounded-xl bg-teal-50/70 border border-teal-100">
                          <p className="text-[9.5px] font-bold text-teal-600 uppercase">M-Pesa</p>
                          <p className="text-[11px] font-black font-mono text-teal-900 mt-0.5 truncate">
                            {formatCurrency(pump.mpesaKes)}
                          </p>
                        </div>
                        <div className="p-2 rounded-xl bg-indigo-50/70 border border-indigo-100">
                          <p className="text-[9.5px] font-bold text-indigo-600 uppercase">Cash+Cr</p>
                          <p className="text-[11px] font-black font-mono text-indigo-900 mt-0.5 truncate">
                            {formatCurrency(pump.cashKes + pump.creditKes)}
                          </p>
                        </div>
                        <div
                          className={`p-2 rounded-xl border ${
                            varWarn
                              ? "bg-purple-50 border-purple-200"
                              : "bg-slate-50 border-slate-200/80"
                          }`}
                        >
                          <p className="text-[9.5px] font-bold text-slate-500 uppercase">Meter Var</p>
                          <p
                            className={`text-[11px] font-black font-mono mt-0.5 truncate ${
                              varWarn ? "text-purple-700" : "text-slate-700"
                            }`}
                          >
                            {pump.meterDispensedLiters > 0
                              ? `${pump.meterVsPosVarianceLiters >= 0 ? "+" : ""}${pump.meterVsPosVarianceLiters.toFixed(1)}L`
                              : "—"}
                          </p>
                        </div>
                      </div>

                      {/* Footer: Total Revenue & Deep Inspector Button */}
                      <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                        <div>
                          <p className="text-[9.5px] font-bold uppercase text-slate-400">Total Revenue</p>
                          <p className="text-sm font-black font-mono text-emerald-700">
                            {formatCurrency(pump.revenueKes)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onInspectPump(pump)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-blue-700 text-white text-[11px] font-bold shadow-sm transition"
                        >
                          Inspect Telemetry
                          <ArrowUpRight className="w-3.5 h-3.5 text-emerald-300" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        )
      })}
    </div>
  )
}

// ==================== 4. PUMP DEEP TELEMETRY INSPECTOR MODAL ====================

export function PumpDeepInspectorModal({
  pump,
  onClose,
}: {
  pump: EnrichedPump | null
  onClose: () => void
}) {
  const [tab, setTab] = useState<"sales" | "refills" | "shifts">("sales")

  if (!pump) return null

  const hb = HEALTH_BADGE_MAP[pump.healthStatus]
  const maxSpark = Math.max(1, ...pump.dailyLitersSeries)

  return (
    <UltraModalShell
      open={Boolean(pump)}
      onClose={onClose}
      maxWidth="max-w-5xl"
      icon={<Fuel className="w-6 h-6 text-white" />}
      title={`${pump.pump_name} · Telemetry & Stock Ledger`}
      subtitle={`${pump.stationName} (${pump.stationCode}) · ${pump.fuelName} · ${
        pump.pricePerLiter > 0 ? `${formatExactPrice(pump.pricePerLiter)}/L` : "Rate Unset"
      }`}
      badge={
        <div className="flex items-center gap-1.5">
          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${hb.badgeCls}`}>
            {hb.label}
          </span>
          {pump.hasOpenShift && (
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-400/20 text-emerald-200 border border-emerald-300/30 text-[10px] font-black">
              LIVE SHIFT · {pump.activeAttendantName}
            </span>
          )}
        </div>
      }
      footer={
        <>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Pump ID #{pump.pump_id} · {pump.shiftCount} recorded shifts · {pump.refillCount} refills</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/dashboard/refills"
              className="px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold transition"
            >
              Add Fuel Refill
            </Link>
            <Link
              href="/dashboard/stock-tracking"
              className="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold transition"
            >
              Open Stock Audit
            </Link>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition"
            >
              Close
            </button>
          </div>
        </>
      }
    >
      <div className="p-5 sm:p-6 space-y-5">
        {/* 6 Mini Metric Tiles */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {[
            { label: "Total Refilled", val: fmtLiters(pump.purchasedLiters), cls: "bg-blue-50 border-blue-200 text-blue-800" },
            { label: "POS Dispensed", val: fmtLiters(pump.soldLiters), cls: "bg-amber-50 border-amber-200 text-amber-800" },
            { label: "Available Stock", val: fmtLiters(pump.availableLiters), cls: "bg-emerald-50 border-emerald-200 text-emerald-800" },
            { label: "Total Revenue", val: formatCurrency(pump.revenueKes), cls: "bg-indigo-50 border-indigo-200 text-indigo-800" },
            {
              label: "Meter vs POS",
              val: pump.meterDispensedLiters > 0 ? `${pump.meterVsPosVarianceLiters >= 0 ? "+" : ""}${pump.meterVsPosVarianceLiters.toFixed(1)}L` : "No Shift",
              cls: Math.abs(pump.meterVsPosVarianceLiters) > 25 ? "bg-purple-50 border-purple-200 text-purple-800" : "bg-slate-50 border-slate-200 text-slate-800",
            },
            {
              label: "Latest Tank Dip",
              val: pump.tankDipLiters !== null ? fmtLiters(pump.tankDipLiters) : "Unlogged",
              cls: "bg-cyan-50 border-cyan-200 text-cyan-800",
            },
          ].map((m) => (
            <div key={m.label} className={`p-3 rounded-2xl border ${m.cls}`}>
              <p className="text-[10px] font-bold uppercase opacity-75">{m.label}</p>
              <p className="text-sm font-black font-mono mt-1 truncate">{m.val}</p>
            </div>
          ))}
        </div>

        {/* 14-Day Velocity Sparkline + Tender Bar */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-black text-slate-800 flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-blue-600" />
                Recent Daily Volume Trend (Liters)
              </span>
              <span className="text-[11px] font-semibold text-slate-400">
                Avg Ticket: {pump.avgTicketLiters.toFixed(1)} L / {formatCurrency(pump.avgTicketKes)}
              </span>
            </div>
            <div className="h-20 flex items-end gap-1.5 pt-2 border-b border-slate-100">
              {pump.dailyLitersSeries.map((val, i) => {
                const h = val > 0 ? Math.max(8, (val / maxSpark) * 64) : 4
                return (
                  <div key={i} className="flex-1 flex flex-col items-center justify-end">
                    <div
                      className="w-full rounded-t bg-gradient-to-t from-blue-600 to-cyan-400"
                      style={{ height: `${h}px` }}
                      title={`${val.toFixed(1)} L`}
                    />
                  </div>
                )
              })}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2.5">
            <p className="text-xs font-black text-slate-800">Channel Split on This Pump</p>
            <div className="space-y-2 text-[11px]">
              <div className="flex justify-between font-bold">
                <span className="text-emerald-700">M-Pesa ({pump.mpesaSharePct.toFixed(0)}%)</span>
                <span className="font-mono">{formatCurrency(pump.mpesaKes)}</span>
              </div>
              <div className="flex justify-between font-bold">
                <span className="text-amber-700">Cash ({pump.cashSharePct.toFixed(0)}%)</span>
                <span className="font-mono">{formatCurrency(pump.cashKes)}</span>
              </div>
              <div className="flex justify-between font-bold">
                <span className="text-indigo-700">Credit ({pump.creditSharePct.toFixed(0)}%)</span>
                <span className="font-mono">{formatCurrency(pump.creditKes)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Sub-Tabs for Deep Ledgers */}
        <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
          <div className="flex flex-wrap items-center gap-1 p-2 bg-[#f5f8fd] border-b border-slate-200/80">
            {[
              { id: "sales" as const, label: `Pump Sales (${pump.recentSales.length})`, icon: Activity },
              { id: "refills" as const, label: `Refill Deliveries (${pump.recentRefills.length})`, icon: Truck },
              { id: "shifts" as const, label: `Shift Meters (${pump.recentShifts.length})`, icon: History },
            ].map((t) => {
              const Icon = t.icon
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                    tab === t.id
                      ? "bg-slate-900 text-white shadow-sm"
                      : "text-slate-600 hover:bg-white hover:text-slate-900"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              )
            })}
          </div>

          <div className="overflow-x-auto max-h-72">
            {tab === "sales" && (
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-500 font-bold uppercase text-[10px] border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-2.5 text-left">Receipt</th>
                    <th className="px-4 py-2.5 text-left">Date/Time</th>
                    <th className="px-4 py-2.5 text-left">Method</th>
                    <th className="px-4 py-2.5 text-left">Status</th>
                    <th className="px-4 py-2.5 text-right">Liters</th>
                    <th className="px-4 py-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pump.recentSales.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        No sales recorded for this pump in active window
                      </td>
                    </tr>
                  ) : (
                    pump.recentSales.map((s) => (
                      <tr key={s.sale_id} className="hover:bg-blue-50/40">
                        <td className="px-4 py-2 font-mono font-bold text-slate-800">{s.sale_id_no || `#${s.sale_id}`}</td>
                        <td className="px-4 py-2 text-slate-500">{formatDateTime(s.created_at)}</td>
                        <td className="px-4 py-2 font-bold uppercase text-[10px] text-slate-700">{s.payment_method || "cash"}</td>
                        <td className="px-4 py-2">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                            <CheckCircle2 className="w-3 h-3" /> {s.transaction_status}
                          </span>
                        </td>
                        <td className="px-4 py-2 text-right font-mono">{Number(s.liters_sold || 0).toFixed(2)} L</td>
                        <td className="px-4 py-2 text-right font-mono font-black text-slate-900">
                          {formatCurrency(Number(s.total_amount ?? s.amount ?? 0))}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}

            {tab === "refills" && (
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-500 font-bold uppercase text-[10px] border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-2.5 text-left">Refill Code</th>
                    <th className="px-4 py-2.5 text-left">Delivery Date</th>
                    <th className="px-4 py-2.5 text-left">Supplier</th>
                    <th className="px-4 py-2.5 text-left">Scope</th>
                    <th className="px-4 py-2.5 text-right">Quantity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pump.recentRefills.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                        No refills recorded for this pump/tank in active window
                      </td>
                    </tr>
                  ) : (
                    pump.recentRefills.map((r, i) => (
                      <tr key={r.refill_id || i} className="hover:bg-blue-50/40">
                        <td className="px-4 py-2 font-mono font-bold text-blue-700">{r.refill_code || `RF-${i + 1}`}</td>
                        <td className="px-4 py-2 text-slate-600">{formatDate(r.delivery_date || r.created_at || "")}</td>
                        <td className="px-4 py-2 text-slate-700 font-semibold">{r.supplier_name || "Station Bulk Delivery"}</td>
                        <td className="px-4 py-2 text-[10px] font-bold text-slate-500">
                          {r.pump_id === pump.pump_id ? "Direct Nozzle" : "Shared Tank Split"}
                        </td>
                        <td className="px-4 py-2 text-right font-mono font-black text-emerald-700">
                          +{Number(r.quantity_liters || 0).toLocaleString()} L
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}

            {tab === "shifts" && (
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-500 font-bold uppercase text-[10px] border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-2.5 text-left">Shift</th>
                    <th className="px-4 py-2.5 text-left">Opened</th>
                    <th className="px-4 py-2.5 text-left">Status</th>
                    <th className="px-4 py-2.5 text-right">Open Meter</th>
                    <th className="px-4 py-2.5 text-right">Close Meter</th>
                    <th className="px-4 py-2.5 text-right">Meter Sold</th>
                    <th className="px-4 py-2.5 text-right">Total Sales</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pump.recentShifts.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                        No shift meter logs for this pump
                      </td>
                    </tr>
                  ) : (
                    pump.recentShifts.map((sh) => {
                      const openR = Number(sh.opening_reading || 0)
                      const closeR = Number(sh.closing_reading || 0)
                      const mSold = sh.is_closed && closeR > openR ? closeR - openR : Number(sh.total_liters || 0)
                      return (
                        <tr key={sh.pump_shift_id} className="hover:bg-blue-50/40">
                          <td className="px-4 py-2 font-mono font-bold text-slate-800">#{sh.pump_shift_id}</td>
                          <td className="px-4 py-2 text-slate-500">{sh.opening_time ? formatDateTime(sh.opening_time) : "—"}</td>
                          <td className="px-4 py-2">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                sh.is_closed ? "bg-slate-100 text-slate-700" : "bg-emerald-50 text-emerald-700"
                              }`}
                            >
                              {sh.is_closed ? "CLOSED" : "OPEN LIVE"}
                            </span>
                          </td>
                          <td className="px-4 py-2 text-right font-mono">{openR.toLocaleString()}</td>
                          <td className="px-4 py-2 text-right font-mono">{sh.is_closed ? closeR.toLocaleString() : "—"}</td>
                          <td className="px-4 py-2 text-right font-mono font-bold text-blue-700">{mSold.toFixed(1)} L</td>
                          <td className="px-4 py-2 text-right font-mono font-black text-emerald-700">
                            {formatCurrency(Number(sh.total_sales || 0))}
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </UltraModalShell>
  )
}
