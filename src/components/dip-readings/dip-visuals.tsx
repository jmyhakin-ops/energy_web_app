"use client"

import React, { useMemo, useState } from "react"
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Edit,
  Eye,
  Gauge,
  Printer,
  Save,
  Trash2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { UltraModalShell } from "@/components/ui/ultra-modal-shell"
import { toast } from "@/components/ui/toast"
import { exactDecimalDiff, formatCurrency, formatDateTime, formatExactPrice } from "@/lib/utils"
import {
  appendDipEngineeringTag,
  appendTankTagToNotes,
  evaluateEpraWetStockTolerance,
  interpolateLitersFromMm,
  interpolateMmFromLiters,
  parseTankTagFromNotes,
  type UndergroundTank,
} from "@/lib/underground-tanks"
import {
  DIP_TYPE_META,
  VARIANCE_STATUS_STYLES,
  type DailyDipChartPoint,
  type DipFuelType,
  type DipHealthStatus,
  type DipNormalizedType,
  type DipStation,
  type EnrichedDipRecord,
  type TankDipSummary,
} from "./dip-intelligence"

// ==================== 1. ULTRA TANK GAUGE CYLINDER CARD ====================

export function UltraTankGaugeCard({
  tank,
  isFocused,
  onQuickDip,
  onFocusTank,
}: {
  tank: TankDipSummary
  isFocused?: boolean
  onQuickDip: (
    stationId: number,
    fuelTypeId: number,
    tankId?: number | null,
    readingType?: DipNormalizedType
  ) => void
  onFocusTank: (tankKey: string) => void
}) {
  const fc = tank.colorCode || "#059669"
  const healthBadge =
    tank.healthTier === "critical"
      ? { cls: "bg-rose-50 text-rose-700 border-rose-200", label: "Critical Low" }
      : tank.healthTier === "low"
      ? { cls: "bg-amber-50 text-amber-800 border-amber-200", label: "Low Level" }
      : { cls: "bg-emerald-50 text-emerald-700 border-emerald-200", label: "Healthy" }

  const calStyle = VARIANCE_STATUS_STYLES[tank.calibrationStatus]

  return (
    <div
      className={`group bg-white/95 backdrop-blur-xl rounded-[22px] border transition-all duration-200 p-4 flex flex-col justify-between gap-3 relative overflow-hidden ${
        isFocused
          ? "border-blue-500 ring-2 ring-blue-500/20 shadow-[0_12px_32px_rgba(37,99,235,0.16)]"
          : "border-white/95 shadow-[0_6px_26px_rgba(15,40,95,0.06)] hover:shadow-[0_14px_34px_rgba(37,99,235,0.13)] hover:-translate-y-0.5"
      }`}
    >
      {/* Top Accent Ribbon */}
      <div
        className="absolute top-0 left-0 right-0 h-1.5"
        style={{ background: `linear-gradient(90deg, ${fc}, ${fc}99)` }}
      />

      {/* Station + Fuel Header */}
      <div className="flex items-start justify-between gap-2 pt-1">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: fc }} />
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">
              {tank.stationName}
            </span>
          </div>
          <div className="flex items-center gap-2 mt-0.5">
            <h3 className="text-base font-black text-slate-900 tracking-tight truncate">
              {tank.tankName || tank.fuelName}
            </h3>
            {tank.liveSellPrice > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-[10px] font-bold font-mono text-slate-700 shrink-0">
                {formatExactPrice(tank.liveSellPrice)}/L
              </span>
            )}
          </div>
          {tank.tankName && (
            <p className="text-[10.5px] font-bold text-slate-500 mt-0.5 truncate">
              {tank.fuelName}
              {tank.linkedPumpNames && tank.linkedPumpNames.length > 0
                ? ` · ${tank.linkedPumpNames.join(", ")}`
                : ""}
            </p>
          )}
        </div>

        <div className="flex flex-col items-end gap-1 shrink-0">
          <span className={`px-2 py-0.5 rounded-full border text-[10px] font-extrabold ${healthBadge.cls}`}>
            {healthBadge.label}
          </span>
          {tank.epraBreached && (
            <span className="px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[9.5px] font-extrabold">
              EPRA Loss Alert
            </span>
          )}
          {tank.waterAlert && (
            <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-300 text-amber-800 text-[9.5px] font-extrabold">
              Water {tank.latestWaterMm?.toFixed(0) || ">20"}mm
            </span>
          )}
          {tank.openShiftsCount > 0 ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[9.5px] font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
              {tank.openShiftsCount} Shift{tank.openShiftsCount > 1 ? "s" : ""} Live
            </span>
          ) : (
            <span className="text-[10px] font-semibold text-slate-400">
              {tank.linkedPumpsCount} pump{tank.linkedPumpsCount === 1 ? "" : "s"} ({tank.linkedPumpsCount * 2} nozzles)
            </span>
          )}
        </div>
      </div>

      {/* Tank Cylinder + Book Stock Balance */}
      <div className="flex items-center gap-3.5 bg-[#f7fafe] rounded-2xl p-3 border border-slate-100">
        <div
          className="w-11 h-20 rounded-xl bg-slate-200/80 border border-slate-300/75 p-0.5 flex flex-col justify-end overflow-hidden shrink-0 relative"
          title={`Tank fill ${tank.fillPct.toFixed(0)}% of ~${tank.capacityLiters.toLocaleString()} L scale`}
        >
          <div
            className="w-full rounded-lg transition-all duration-500 relative overflow-hidden"
            style={{
              height: `${Math.max(5, Math.min(100, tank.fillPct))}%`,
              background:
                tank.healthTier === "critical"
                  ? "linear-gradient(180deg, #fb7185 0%, #e11d48 100%)"
                  : tank.healthTier === "low"
                  ? "linear-gradient(180deg, #fbbf24 0%, #d97706 100%)"
                  : `linear-gradient(180deg, ${fc}cc 0%, ${fc} 100%)`,
            }}
          >
            <div className="absolute inset-x-0 top-0 h-1 bg-white/45" />
          </div>
          <span className="absolute inset-x-0 bottom-1 text-center text-[9px] font-black text-white drop-shadow">
            {Math.round(tank.fillPct)}%
          </span>
        </div>

        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-lg sm:text-xl font-black text-slate-900 font-mono tracking-tight truncate">
              {tank.currentBookStock.toLocaleString("en-KE", { maximumFractionDigits: 1 })} L
            </p>
            {tank.daysCoverEst !== null && (
              <span className="text-[10px] font-bold text-slate-500 shrink-0">
                ~{tank.daysCoverEst}d cover
              </span>
            )}
          </div>
          <p className="text-xs font-extrabold text-emerald-700 font-mono truncate">
            Value: {formatCurrency(tank.stockValueKes)}
          </p>
          <p className="text-[10px] text-slate-500 font-medium truncate">
            Anchor: {tank.dipAnchorLiters.toLocaleString()} L · {tank.dipAnchorLabel}
          </p>
        </div>
      </div>

      {/* Inflow / Outflow Equation Pills */}
      <div className="grid grid-cols-3 gap-1.5 text-center">
        <div className="px-2 py-1.5 rounded-xl bg-slate-50 border border-slate-100">
          <p className="text-[9px] font-bold uppercase text-slate-400">Last Dip</p>
          <p className="text-[11px] font-black font-mono text-slate-800">
            {tank.latestDipLiters.toLocaleString("en-KE", { maximumFractionDigits: 0 })} L
          </p>
        </div>
        <div className="px-2 py-1.5 rounded-xl bg-teal-50/75 border border-teal-100">
          <p className="text-[9px] font-bold uppercase text-teal-600">+ Refills</p>
          <p className="text-[11px] font-black font-mono text-teal-700">
            +{tank.refillsSinceAnchor.toLocaleString("en-KE", { maximumFractionDigits: 0 })} L
          </p>
        </div>
        <div className="px-2 py-1.5 rounded-xl bg-blue-50/75 border border-blue-100">
          <p className="text-[9px] font-bold uppercase text-blue-600">− Sales</p>
          <p className="text-[11px] font-black font-mono text-blue-700">
            −{tank.salesSinceAnchor.toLocaleString("en-KE", { maximumFractionDigits: 1 })} L
          </p>
        </div>
      </div>

      {/* Last Calibration & Quick Actions */}
      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[10.5px]">
        <div className="min-w-0 flex flex-col">
          {tank.lastCalibrationDiffLiters !== null ? (
            <span className={`font-bold truncate ${calStyle.textCls}`}>
              Last Var: {tank.lastCalibrationDiffLiters >= 0 ? "+" : ""}
              {tank.lastCalibrationDiffLiters.toFixed(1)} L
            </span>
          ) : (
            <span className="font-medium text-slate-400 truncate">
              {tank.latestDipDate
                ? new Date(tank.latestDipDate).toLocaleDateString("en-KE", { dateStyle: "medium" })
                : "No dip logged yet"}
            </span>
          )}
          {tank.latestDipDate && tank.lastCalibrationDiffLiters !== null && (
            <span className="text-[9.5px] text-slate-400 truncate">
              {new Date(tank.latestDipDate).toLocaleDateString("en-KE", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onFocusTank(tank.key)}
            className={`px-2.5 py-1.5 rounded-full text-[10.5px] font-bold border transition ${
              isFocused
                ? "bg-blue-600 text-white border-blue-600"
                : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
            }`}
          >
            {isFocused ? "Showing Log" : "Logs"}
          </button>
          <button
            type="button"
            onClick={() => onQuickDip(tank.stationId, tank.fuelTypeId, tank.tankId, "shift_open")}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[10.5px] transition shadow-xs"
            title="Record Opening Shift Dip (Auto + Manual)"
          >
            Open Dip
          </button>
          <button
            type="button"
            onClick={() => onQuickDip(tank.stationId, tank.fuelTypeId, tank.tankId, "shift_close")}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10.5px] transition shadow-xs"
            title="Record Closing Shift Dip (Auto + Manual)"
          >
            Close Dip
          </button>
        </div>
      </div>
    </div>
  )
}

// ==================== 2. VISUAL ANALYTICS ROW (SVG + GRADE BREAKDOWN) ====================

export function DipAnalyticsStrip({
  chartSeries,
  tanks,
  records,
  activeStatusFilter,
  onSelectStatusFilter,
}: {
  chartSeries: DailyDipChartPoint[]
  tanks: TankDipSummary[]
  records: EnrichedDipRecord[]
  activeStatusFilter: DipHealthStatus | "all"
  onSelectStatusFilter: (status: DipHealthStatus | "all") => void
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const activePoint = hoverIdx !== null ? chartSeries[hoverIdx] : chartSeries[chartSeries.length - 1] || null

  const maxVol = useMemo(
    () => Math.max(100, ...chartSeries.map((d) => Math.max(d.latestDipLiters, d.refillsLiters, d.salesLiters))),
    [chartSeries]
  )

  const fuelComposition = useMemo(() => {
    const map = new Map<string, { name: string; color: string; liters: number; value: number; tanks: number }>()
    for (const t of tanks) {
      const existing = map.get(t.fuelName) || {
        name: t.fuelName,
        color: t.colorCode || "#059669",
        liters: 0,
        value: 0,
        tanks: 0,
      }
      existing.liters += t.currentBookStock
      existing.value += t.stockValueKes
      existing.tanks += 1
      map.set(t.fuelName, existing)
    }
    const items = Array.from(map.values()).sort((a, b) => b.liters - a.liters)
    const total = Math.max(1, items.reduce((s, i) => s + i.liters, 0))
    return items.map((i) => ({ ...i, sharePct: (i.liters / total) * 100 }))
  }, [tanks])

  const healthCounts = useMemo(() => {
    const counts = { ok: 0, warning: 0, alert: 0, baseline: 0 }
    for (const r of records) {
      counts[r.varianceStatus] += 1
    }
    return counts
  }, [records])

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      {/* Left 7 cols: Daily Tank Dip Level, Refills & Sales Flow */}
      <div className="xl:col-span-7 bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_28px_rgba(15,40,95,0.06)] p-5 flex flex-col justify-between gap-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-600" />
              Tank Dip Trajectory, Tanker Refills &amp; Dispensed Volume
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Hover any day to inspect recorded dipstick depth, deliveries, and book variance
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
            <span className="inline-flex items-center gap-1.5 text-emerald-700">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Tank Dip (L)
            </span>
            <span className="inline-flex items-center gap-1.5 text-blue-700">
              <span className="w-2.5 h-2.5 rounded-sm bg-blue-500" /> Sales (L)
            </span>
            <span className="inline-flex items-center gap-1.5 text-teal-700">
              <span className="w-2.5 h-2.5 rounded-sm bg-teal-500" /> Refill (L)
            </span>
          </div>
        </div>

        {chartSeries.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">
            No dip, refill, or sales activity in the active filter range
          </div>
        ) : (
          <>
            <div className="w-full overflow-x-auto">
              <svg viewBox="0 0 680 185" className="w-full min-w-[440px] h-44 select-none">
                <defs>
                  <linearGradient id="dipBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" />
                    <stop offset="100%" stopColor="#34d399" stopOpacity="0.8" />
                  </linearGradient>
                  <linearGradient id="salesBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2563eb" />
                    <stop offset="100%" stopColor="#60a5fa" stopOpacity="0.8" />
                  </linearGradient>
                </defs>

                {[0.25, 0.5, 0.75, 1].map((frac) => {
                  const y = 152 - frac * 124
                  return (
                    <g key={frac}>
                      <line x1="42" y1={y} x2="668" y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
                      <text x="38" y={y + 3} textAnchor="end" className="fill-slate-400 text-[9px] font-mono">
                        {Math.round(maxVol * frac).toLocaleString()}
                      </text>
                    </g>
                  )
                })}

                {chartSeries.map((pt, i) => {
                  const slotW = 616 / chartSeries.length
                  const barW = Math.min(14, Math.max(5, slotW * 0.25))
                  const cx = 48 + i * slotW + slotW / 2
                  const dipH = pt.latestDipLiters > 0 ? Math.max(3, (pt.latestDipLiters / maxVol) * 124) : 0
                  const salesH = pt.salesLiters > 0 ? Math.max(2, (pt.salesLiters / maxVol) * 124) : 0
                  const refillH = pt.refillsLiters > 0 ? Math.max(2, (pt.refillsLiters / maxVol) * 124) : 0
                  const isHov = hoverIdx === i

                  return (
                    <g
                      key={pt.dateKey}
                      onMouseEnter={() => setHoverIdx(i)}
                      onMouseLeave={() => setHoverIdx(null)}
                      className="cursor-pointer"
                    >
                      {isHov && (
                        <rect
                          x={cx - slotW / 2 + 2}
                          y="14"
                          width={slotW - 4}
                          height="142"
                          rx="6"
                          fill="#f0f9ff"
                        />
                      )}
                      {dipH > 0 && (
                        <rect
                          x={cx - barW * 1.5 - 1}
                          y={152 - dipH}
                          width={barW}
                          height={dipH}
                          rx="3"
                          fill="url(#dipBarGrad)"
                        />
                      )}
                      {salesH > 0 && (
                        <rect
                          x={cx - barW * 0.5}
                          y={152 - salesH}
                          width={barW}
                          height={salesH}
                          rx="3"
                          fill="url(#salesBarGrad)"
                        />
                      )}
                      {refillH > 0 && (
                        <rect
                          x={cx + barW * 0.5 + 1}
                          y={152 - refillH}
                          width={barW}
                          height={refillH}
                          rx="3"
                          fill="#0d9488"
                        />
                      )}
                      {pt.absVarianceLiters > 10 && (
                        <circle
                          cx={cx}
                          cy={18}
                          r={isHov ? 4.5 : 3.5}
                          fill={pt.absVarianceLiters > 35 ? "#e11d48" : "#f59e0b"}
                        />
                      )}
                      <text x={cx} y="172" textAnchor="middle" className="fill-slate-500 text-[9px] font-semibold">
                        {pt.label}
                      </text>
                    </g>
                  )
                })}
              </svg>
            </div>

            {activePoint && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 bg-[#f5f9ff] border border-blue-100 rounded-2xl p-3 text-xs">
                <div>
                  <p className="text-[10px] font-bold text-slate-400 uppercase">{activePoint.label}</p>
                  <p className="font-black text-slate-800">{activePoint.dipCount} Dips</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-emerald-600 uppercase">Dip Level</p>
                  <p className="font-black font-mono text-emerald-800">
                    {activePoint.latestDipLiters.toLocaleString()} L
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-blue-600 uppercase">Dispensed</p>
                  <p className="font-black font-mono text-blue-800">
                    {activePoint.salesLiters.toLocaleString()} L
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-teal-600 uppercase">Refills</p>
                  <p className="font-black font-mono text-teal-800">
                    +{activePoint.refillsLiters.toLocaleString()} L
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-slate-500 uppercase">Net Var</p>
                  <p
                    className={`font-black font-mono ${
                      Math.abs(activePoint.netVarianceLiters) <= 10
                        ? "text-emerald-700"
                        : activePoint.netVarianceLiters < 0
                        ? "text-rose-700"
                        : "text-amber-700"
                    }`}
                  >
                    {activePoint.netVarianceLiters >= 0 ? "+" : ""}
                    {activePoint.netVarianceLiters.toFixed(1)} L
                  </p>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Right 5 cols: Grade Composition & Calibration Accuracy Filters */}
      <div className="xl:col-span-5 bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_28px_rgba(15,40,95,0.06)] p-5 flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-blue-600" />
              Grade Composition &amp; Audit Accuracy
            </h3>
            <span className="text-[11px] font-bold text-slate-400">{tanks.length} Active Tanks</span>
          </div>

          {fuelComposition.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400">
              No tank inventory balances computed yet
            </div>
          ) : (
            <div className="space-y-2.5">
              {fuelComposition.map((g) => (
                <div key={g.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800 flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: g.color }} />
                      {g.name}
                      <span className="text-[10px] font-semibold text-slate-400">({g.tanks} tanks)</span>
                    </span>
                    <span className="font-mono font-black text-slate-900">
                      {Math.round(g.liters).toLocaleString()} L{" "}
                      <span className="text-[10px] font-semibold text-emerald-700">
                        · {formatCurrency(g.value)}
                      </span>
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${Math.max(4, g.sharePct)}%`, backgroundColor: g.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Interactive Calibration Health Filter Tiles */}
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Filter Log by Calibration Status
            </span>
            {activeStatusFilter !== "all" && (
              <button
                type="button"
                onClick={() => onSelectStatusFilter("all")}
                className="text-[11px] font-bold text-blue-600 hover:underline"
              >
                Show All ({records.length})
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(
              [
                { key: "ok", label: "Calibrated", count: healthCounts.ok, cls: "bg-emerald-50 border-emerald-200 text-emerald-800" },
                { key: "warning", label: "Minor Drift", count: healthCounts.warning, cls: "bg-amber-50 border-amber-200 text-amber-800" },
                { key: "alert", label: "Variance Alert", count: healthCounts.alert, cls: "bg-rose-50 border-rose-200 text-rose-800" },
                { key: "baseline", label: "Baselines", count: healthCounts.baseline, cls: "bg-slate-50 border-slate-200 text-slate-700" },
              ] as const
            ).map((tile) => {
              const active = activeStatusFilter === tile.key
              return (
                <button
                  key={tile.key}
                  type="button"
                  onClick={() => onSelectStatusFilter(active ? "all" : tile.key)}
                  className={`p-2 rounded-xl border text-left transition ${tile.cls} ${
                    active ? "ring-2 ring-blue-500 shadow-xs" : "hover:opacity-90"
                  }`}
                >
                  <p className="text-[10px] font-bold truncate">{tile.label}</p>
                  <p className="text-base font-black font-mono mt-0.5">{tile.count}</p>
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

// ==================== 3. ADD / EDIT DIP READING MODAL ====================

export function DipFormModal({
  editingRecord,
  stations,
  fuelTypes,
  tanks,
  undergroundTanks = [],
  initialStationId,
  initialFuelTypeId,
  initialTankId,
  initialReadingType,
  onSave,
  onClose,
}: {
  editingRecord: EnrichedDipRecord | null
  stations: DipStation[]
  fuelTypes: DipFuelType[]
  tanks: TankDipSummary[]
  undergroundTanks?: UndergroundTank[]
  initialStationId?: number
  initialFuelTypeId?: number
  initialTankId?: number | null
  initialReadingType?: DipNormalizedType
  onSave: (payload: {
    dip_reading_id?: number
    station_id: number
    fuel_type_id: number
    reading_liters: number
    reading_type: DipNormalizedType
    notes: string | null
    tank_id?: number | null
    dip_mm?: number | null
    water_mm?: number | null
    water_liters?: number | null
    net_fuel_liters?: number | null
    temperature_c?: number | null
    epra_variance_pct?: number | null
    epra_alert?: boolean
    water_alert?: boolean
  }) => Promise<void>
  onClose: () => void
}) {
  const isEditing = !!editingRecord
  const parsedEditTankId = editingRecord?.notes ? parseTankTagFromNotes(editingRecord.notes)?.tankId ?? null : null
  const [stationId, setStationId] = useState<number>(
    editingRecord?.station_id || initialStationId || stations[0]?.station_id || 0
  )
  const [selectedTankId, setSelectedTankId] = useState<number | null>(
    editingRecord?.tankId ?? parsedEditTankId ?? initialTankId ?? null
  )
  const [fuelTypeId, setFuelTypeId] = useState<number>(
    editingRecord?.fuel_type_id || initialFuelTypeId || fuelTypes[0]?.fuel_type_id || 0
  )
  const [readingType, setReadingType] = useState<DipNormalizedType>(
    editingRecord?.normalizedType || initialReadingType || "shift_open"
  )

  const stationUndergroundTanks = undergroundTanks.filter(
    (t) => t.stationId === stationId && t.isActive
  )

  const activeUndergroundTank =
    stationUndergroundTanks.find((t) => t.tankId === selectedTankId) ||
    stationUndergroundTanks.find((t) => t.fuelTypeId === fuelTypeId) ||
    null

  const matchedTank =
    (activeUndergroundTank
      ? tanks.find((t) => t.tankId === activeUndergroundTank.tankId)
      : undefined) ||
    tanks.find((t) => t.stationId === stationId && t.fuelTypeId === fuelTypeId) ||
    null

  const [litersText, setLitersText] = useState<string>(
    editingRecord ? String(editingRecord.reading_liters) : ""
  )
  const [dipMmText, setDipMmText] = useState<string>(
    editingRecord?.dipMm != null ? String(editingRecord.dipMm) : ""
  )
  const [waterMmText, setWaterMmText] = useState<string>(
    editingRecord?.waterMm != null ? String(editingRecord.waterMm) : "0"
  )
  const [tempText, setTempText] = useState<string>(
    editingRecord?.temperatureC != null ? String(editingRecord.temperatureC) : "20"
  )
  const [notes, setNotes] = useState<string>(editingRecord?.cleanNotes || "")
  const [saving, setSaving] = useState(false)

  const selectedFuel = fuelTypes.find((f) => f.fuel_type_id === fuelTypeId)
  const liveRate = matchedTank?.liveSellPrice || selectedFuel?.price_per_liter || 0
  const parsedDipMm = dipMmText.trim() !== "" ? parseFloat(dipMmText) : null
  const parsedWaterMm = waterMmText.trim() !== "" ? Math.max(0, parseFloat(waterMmText) || 0) : 0
  const parsedTempC = tempText.trim() !== "" ? parseFloat(tempText) : null
  const grossFromMm =
    parsedDipMm !== null && parsedDipMm > 0
      ? interpolateLitersFromMm(parsedDipMm, activeUndergroundTank)
      : null
  const waterLiters =
    parsedWaterMm > 0 ? interpolateLitersFromMm(parsedWaterMm, activeUndergroundTank) : 0
  const physicalLiters = parseFloat(litersText) || 0
  const netFuelLiters = Math.max(0, physicalLiters)
  const expectedBook = isEditing
    ? editingRecord?.expectedBookBeforeDip ?? null
    : matchedTank
    ? matchedTank.currentBookStock
    : null
  const varianceLiters =
    expectedBook !== null && physicalLiters > 0 ? exactDecimalDiff(physicalLiters, expectedBook) : null
  const varianceKes = varianceLiters !== null && liveRate > 0 ? varianceLiters * liveRate : null
  const stockValuation = physicalLiters * liveRate
  const epraEval = evaluateEpraWetStockTolerance({
    fuelName: selectedFuel?.fuel_name,
    expectedBookLiters: expectedBook,
    actualNetLiters: netFuelLiters,
    waterMm: parsedWaterMm,
  })

  const handleStationChange = (nextSt: number) => {
    setStationId(nextSt)
    const nextTanks = undergroundTanks.filter((t) => t.stationId === nextSt && t.isActive)
    const first = nextTanks[0] || null
    setSelectedTankId(first?.tankId ?? null)
    if (first?.fuelTypeId) setFuelTypeId(first.fuelTypeId)
  }

  const handleTankSelect = (nextTkId: number) => {
    setSelectedTankId(nextTkId || null)
    const found = undergroundTanks.find((t) => t.tankId === nextTkId)
    if (found?.fuelTypeId) {
      setFuelTypeId(found.fuelTypeId)
    }
  }

  const handleStationOrFuelChange = (nextSt: number, nextFt: number) => {
    setStationId(nextSt)
    setFuelTypeId(nextFt)
    const firstMatch = undergroundTanks.find(
      (t) => t.stationId === nextSt && t.fuelTypeId === nextFt && t.isActive
    )
    setSelectedTankId(firstMatch?.tankId ?? null)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!stationId || !fuelTypeId || physicalLiters <= 0) {
      toast.error("Validation Error", "Select station, fuel grade, and enter a positive liter reading")
      return
    }
    setSaving(true)
    try {
      const auditTag =
        expectedBook !== null && varianceLiters !== null
          ? `[AUDIT_DIP Auto=${expectedBook.toFixed(2)}L Phys=${physicalLiters.toFixed(2)}L Diff=${
              varianceLiters >= 0 ? "+" : ""
            }${varianceLiters.toFixed(2)}L]`
          : ""
      const baseNotes = [auditTag, notes.trim()].filter(Boolean).join(" ")
      const withTank = activeUndergroundTank
        ? appendTankTagToNotes(baseNotes, activeUndergroundTank)
        : baseNotes
      const combinedNotes = appendDipEngineeringTag(withTank, {
        dipMm: parsedDipMm,
        waterMm: parsedWaterMm,
        waterLiters,
        netFuelLiters,
        temperatureC: Number.isFinite(parsedTempC) ? parsedTempC : null,
        epraVariancePct: epraEval.variancePct,
        epraAlert: epraEval.epraBreached,
        waterAlert: epraEval.waterAlert,
      })
      await onSave({
        dip_reading_id: editingRecord?.dip_reading_id,
        station_id: stationId,
        fuel_type_id: fuelTypeId,
        reading_liters: physicalLiters,
        reading_type: readingType,
        notes: combinedNotes,
        tank_id: activeUndergroundTank?.tankId ?? null,
        dip_mm: parsedDipMm,
        water_mm: parsedWaterMm,
        water_liters: waterLiters,
        net_fuel_liters: netFuelLiters,
        temperature_c: Number.isFinite(parsedTempC) ? parsedTempC : null,
        epra_variance_pct: epraEval.variancePct,
        epra_alert: epraEval.epraBreached,
        water_alert: epraEval.waterAlert,
      })
      onClose()
    } catch (err) {
      toast.error("Database Error", err instanceof Error ? err.message : "Failed to save dip reading")
    } finally {
      setSaving(false)
    }
  }

  return (
    <UltraModalShell
      open
      onClose={onClose}
      maxWidth="max-w-xl"
      gradient={
        isEditing
          ? "linear-gradient(135deg, #071b45 0%, #1d4ed8 55%, #0284c7 100%)"
          : "linear-gradient(135deg, #042f2e 0%, #059669 55%, #1d4ed8 100%)"
      }
      icon={<Gauge className="w-5 h-5 text-emerald-300" />}
      title={isEditing ? `Edit Dip #${editingRecord.dip_reading_id}` : "Record Underground Tank Dip"}
      subtitle="Calibrate live tank inventory & reconcile book stock against physical dipstick"
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-[11px] font-bold">
          {selectedFuel?.fuel_name || "Fuel Tank"}
        </span>
      }
      footer={
        <>
          <span className="text-xs text-slate-500 font-medium hidden sm:inline">
            Syncs live tank anchors across Shifts &amp; Financial Reports
          </span>
          <div className="flex items-center gap-2 ml-auto">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" form="dip-reading-form" variant="aurora" size="sm" loading={saving}>
              <Save className="w-3.5 h-3.5" />
              {isEditing ? "Save Changes" : "Save Physical Dip"}
            </Button>
          </div>
        </>
      }
    >
      <form id="dip-reading-form" onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-4 shadow-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Station Branch *</label>
              <select
                value={stationId}
                onChange={(e) => handleStationChange(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200/90 bg-[#f8fbff] text-sm font-semibold text-slate-800 focus:bg-white focus:border-blue-500 outline-none"
                required
              >
                {stations.map((s) => (
                  <option key={s.station_id} value={s.station_id}>
                    {s.station_name}
                  </option>
                ))}
              </select>
            </div>

            {stationUndergroundTanks.length > 0 ? (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">Underground Tank *</label>
                <select
                  value={activeUndergroundTank?.tankId || ""}
                  onChange={(e) => handleTankSelect(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200/90 bg-[#f8fbff] text-sm font-semibold text-slate-800 focus:bg-white focus:border-blue-500 outline-none"
                  required
                >
                  {stationUndergroundTanks.map((ut) => (
                    <option key={ut.tankId} value={ut.tankId}>
                      {ut.tankName} ({ut.fuelName || "Fuel"})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">Fuel Grade *</label>
                <select
                  value={fuelTypeId}
                  onChange={(e) => handleStationOrFuelChange(stationId, Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200/90 bg-[#f8fbff] text-sm font-semibold text-slate-800 focus:bg-white focus:border-blue-500 outline-none"
                  required
                >
                  {fuelTypes.map((ft) => (
                    <option key={ft.fuel_type_id} value={ft.fuel_type_id}>
                      {ft.fuel_name} ({formatExactPrice(ft.price_per_liter)}/L)
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Engineering Dipstick (mm -> L), Water Paste Cut & Temperature */}
          <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200/80 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="text-[11px] font-black uppercase tracking-wide text-blue-900">
                Engineering Millimeter Dipstick &amp; Water-Paste Calculator
              </span>
              <span className="text-[10px] font-bold text-blue-700">
                EPRA Limit: {epraEval.limitPct}% · Water Cut &le; {epraEval.waterThresholdMm} mm
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[10.5px] font-bold text-slate-600 mb-1">
                  Dipstick Height (mm)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={dipMmText}
                  onChange={(e) => {
                    const val = e.target.value
                    if (val === "" || /^\d*\.?\d*$/.test(val)) {
                      setDipMmText(val)
                      const mm = parseFloat(val)
                      if (Number.isFinite(mm) && mm > 0) {
                        const gross = interpolateLitersFromMm(mm, activeUndergroundTank)
                        const water = parsedWaterMm > 0 ? interpolateLitersFromMm(parsedWaterMm, activeUndergroundTank) : 0
                        setLitersText(String(Math.max(0, Math.round((gross - water) * 100) / 100)))
                      }
                    }
                  }}
                  placeholder="e.g. 1425"
                  className="w-full px-3 py-2 rounded-xl border border-blue-200 bg-white text-xs font-mono font-black text-slate-900 outline-none focus:border-blue-500"
                />
                {grossFromMm !== null && (
                  <p className="text-[10px] text-blue-700 font-semibold mt-0.5">
                    Chart Gross: {grossFromMm.toLocaleString("en-KE")} L
                  </p>
                )}
              </div>
              <div>
                <label className="block text-[10.5px] font-bold text-slate-600 mb-1">
                  Water Paste Cut (mm)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={waterMmText}
                  onChange={(e) => {
                    const val = e.target.value
                    if (val === "" || /^\d*\.?\d*$/.test(val)) {
                      setWaterMmText(val)
                      const wMm = Math.max(0, parseFloat(val) || 0)
                      if (parsedDipMm !== null && parsedDipMm > 0) {
                        const gross = interpolateLitersFromMm(parsedDipMm, activeUndergroundTank)
                        const wL = wMm > 0 ? interpolateLitersFromMm(wMm, activeUndergroundTank) : 0
                        setLitersText(String(Math.max(0, Math.round((gross - wL) * 100) / 100)))
                      }
                    }
                  }}
                  placeholder="0"
                  className={`w-full px-3 py-2 rounded-xl border bg-white text-xs font-mono font-black outline-none ${
                    epraEval.waterAlert ? "border-rose-400 text-rose-700" : "border-blue-200 text-slate-900"
                  }`}
                />
                <p className={`text-[10px] font-semibold mt-0.5 ${epraEval.waterAlert ? "text-rose-700 font-bold" : "text-slate-500"}`}>
                  {epraEval.waterAlert
                    ? `ALERT: Water ${parsedWaterMm}mm (${waterLiters.toFixed(1)} L)`
                    : `Water Vol: ${waterLiters.toFixed(1)} L`}
                </p>
              </div>
              <div>
                <label className="block text-[10.5px] font-bold text-slate-600 mb-1">
                  Tank Temp (&deg;C)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={tempText}
                  onChange={(e) => {
                    if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) {
                      setTempText(e.target.value)
                    }
                  }}
                  placeholder="20"
                  className="w-full px-3 py-2 rounded-xl border border-blue-200 bg-white text-xs font-mono font-bold text-slate-900 outline-none focus:border-blue-500"
                />
              </div>
            </div>
          </div>

          {/* Side-by-Side Auto Expected Figure vs Manual Physical Stick Input */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/90">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-black uppercase tracking-wide text-blue-700">
                  Auto Figure ({readingType === "shift_close" ? "Expected Close" : readingType === "shift_open" ? "Expected Open" : "Book Stock"})
                </label>
                <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 text-[9px] font-black">AUTO</span>
              </div>
              <div className="px-3.5 py-2.5 rounded-xl bg-white border border-blue-200 font-mono font-black text-base text-slate-900">
                {expectedBook !== null ? `${expectedBook.toLocaleString("en-KE", { maximumFractionDigits: 2 })} L` : "0.00 L"}
              </div>
              {matchedTank && (
                <button
                  type="button"
                  onClick={() => {
                    setLitersText(String(matchedTank.currentBookStock))
                    const eqMm = interpolateMmFromLiters(matchedTank.currentBookStock, activeUndergroundTank)
                    if (eqMm > 0) setDipMmText(String(eqMm))
                  }}
                  className="mt-1.5 text-[11px] font-bold text-blue-600 hover:underline"
                >
                  Copy Auto ({matchedTank.currentBookStock.toLocaleString("en-KE", { maximumFractionDigits: 2 })} L) to Manual &rarr;
                </button>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-black uppercase tracking-wide text-emerald-700 mb-1">
                Manual Physical Dip (Net L) *
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={litersText}
                onChange={(e) => {
                  const val = e.target.value
                  if (val === "" || /^\d*\.?\d*$/.test(val)) {
                    setLitersText(val)
                    const ltrs = parseFloat(val)
                    if (Number.isFinite(ltrs) && ltrs > 0) {
                      const eqMm = interpolateMmFromLiters(ltrs, activeUndergroundTank)
                      if (eqMm > 0) setDipMmText(String(eqMm))
                    }
                  }
                }}
                placeholder="Enter net liters or dip mm above..."
                className="w-full px-3.5 py-2.5 rounded-xl border-2 border-emerald-300 bg-white text-base font-black font-mono text-slate-900 focus:border-emerald-500 outline-none"
                required
              />
              {epraEval.variancePct !== null && (
                <p
                  className={`mt-1 text-[10.5px] font-bold ${
                    epraEval.epraBreached ? "text-rose-700" : "text-emerald-700"
                  }`}
                >
                  EPRA Variance: {epraEval.variancePct >= 0 ? "+" : ""}
                  {epraEval.variancePct.toFixed(2)}% ({epraEval.epraBreached ? `EXCEEDS ${epraEval.limitPct}% LIMIT` : `Within ${epraEval.limitPct}%`})
                </p>
              )}
            </div>
          </div>

          {/* Check Type Pills */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Dip Calibration Context</label>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(DIP_TYPE_META) as DipNormalizedType[]).map((key) => {
                const meta = DIP_TYPE_META[key]
                const active = readingType === key
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setReadingType(key)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                      active
                        ? "bg-slate-900 text-white border-slate-900 shadow-xs"
                        : "bg-[#f8faff] text-slate-600 border-slate-200 hover:border-blue-300"
                    }`}
                  >
                    {meta.shortLabel}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Live Telemetry Comparison Box */}
          <div className="rounded-2xl bg-[#071b45] text-white p-4 space-y-2 shadow-inner">
            <div className="flex items-center justify-between text-xs">
              <span className="text-blue-200 font-semibold">
                {isEditing ? "Expected Book Before This Dip" : "Current Live Auto Book Stock"}
              </span>
              <span className="font-mono font-black text-emerald-300 text-sm">
                {expectedBook !== null
                  ? `${expectedBook.toLocaleString("en-KE", { maximumFractionDigits: 2 })} L`
                  : "Initial Baseline (No Prior Anchor)"}
              </span>
            </div>

            {matchedTank && !isEditing && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-blue-200/80">
                <span>
                  Anchor: {matchedTank.dipAnchorLiters.toLocaleString()} L · +Refills:{" "}
                  {matchedTank.refillsSinceAnchor.toLocaleString()} L · −Sales:{" "}
                  {matchedTank.salesSinceAnchor.toLocaleString()} L
                </span>
                <button
                  type="button"
                  onClick={() => setLitersText(String(matchedTank.currentBookStock))}
                  className="text-emerald-300 hover:text-white font-bold underline"
                >
                  Copy Book Level
                </button>
              </div>
            )}

            {physicalLiters > 0 && (
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/10 text-xs">
                <div>
                  <span className="text-slate-300 block text-[10px] uppercase font-bold">Physical Value</span>
                  <span className="font-mono font-black text-white text-sm">
                    {formatCurrency(stockValuation)}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-slate-300 block text-[10px] uppercase font-bold">
                    Book vs Physical Variance
                  </span>
                  {varianceLiters !== null ? (
                    <span
                      className={`font-mono font-black text-sm ${
                        Math.abs(varianceLiters) <= 10
                          ? "text-emerald-300"
                          : Math.abs(varianceLiters) <= 35
                          ? "text-amber-300"
                          : "text-rose-300"
                      }`}
                    >
                      {varianceLiters >= 0 ? "+" : ""}
                      {varianceLiters.toFixed(2)} L
                      {varianceKes !== null ? ` (${formatExactPrice(varianceKes, { signed: true })})` : ""}
                    </span>
                  ) : (
                    <span className="font-mono font-bold text-slate-300">Sets Baseline</span>
                  )}
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Audit Notes / Observations</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Morning stick dip verified by supervisor — clean water paste test"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200/90 bg-[#f8fbff] text-sm font-medium text-slate-800 focus:bg-white focus:border-blue-500 outline-none"
            />
          </div>
        </div>
      </form>
    </UltraModalShell>
  )
}

// ==================== 4. INSPECT DIP CALIBRATION MODAL ====================

export function InspectDipModal({
  record,
  onEdit,
  onClose,
}: {
  record: EnrichedDipRecord
  onEdit: () => void
  onClose: () => void
}) {
  const fc = record.colorCode || "#059669"
  const calStyle = VARIANCE_STATUS_STYLES[record.varianceStatus]
  const typeMeta = DIP_TYPE_META[record.normalizedType]

  return (
    <UltraModalShell
      open
      onClose={onClose}
      maxWidth="max-w-lg"
      gradient="linear-gradient(135deg, #071b45 0%, #1d4ed8 55%, #059669 100%)"
      icon={<Eye className="w-5 h-5 text-emerald-300" />}
      title={`Dip Calibration #${record.dip_reading_id}`}
      subtitle={`${record.stationName} · ${formatDateTime(record.created_at)}`}
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-[11px] font-bold">
          {record.fuelName}
        </span>
      }
      footer={
        <>
          <span className="text-xs text-slate-500 font-medium hidden sm:inline">
            Recorded by {record.recordedByName}
          </span>
          <div className="flex items-center gap-2 ml-auto">
            <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="w-3.5 h-3.5" /> Print
            </Button>
            <Button type="button" variant="aurora" size="sm" onClick={onEdit}>
              <Edit className="w-3.5 h-3.5" /> Edit Reading
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
        </>
      }
    >
      <div className="p-5 sm:p-6 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200">
            <p className="text-[10px] font-bold uppercase text-emerald-700">Physical Dip</p>
            <p className="text-lg font-black font-mono text-emerald-900 mt-0.5">
              {record.reading_liters.toLocaleString("en-KE", { maximumFractionDigits: 2 })} L
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-blue-50 border border-blue-200">
            <p className="text-[10px] font-bold uppercase text-blue-700">Expected Book</p>
            <p className="text-lg font-black font-mono text-blue-900 mt-0.5">
              {record.expectedBookBeforeDip !== null
                ? `${record.expectedBookBeforeDip.toLocaleString("en-KE", { maximumFractionDigits: 2 })} L`
                : "Baseline"}
            </p>
          </div>
          <div className={`col-span-2 sm:col-span-1 p-3.5 rounded-2xl border ${calStyle.badgeCls}`}>
            <p className="text-[10px] font-bold uppercase">Net Variance</p>
            <p className="text-lg font-black font-mono mt-0.5">
              {record.varianceLiters !== null
                ? `${record.varianceLiters >= 0 ? "+" : ""}${record.varianceLiters.toFixed(2)} L`
                : "Baseline"}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2.5 text-xs shadow-sm">
          <div className="flex justify-between py-1 border-b border-slate-100">
            <span className="text-slate-500 font-medium">Station Branch</span>
            <span className="font-bold text-slate-900">{record.stationName}</span>
          </div>
          <div className="flex justify-between py-1 border-b border-slate-100">
            <span className="text-slate-500 font-medium">Fuel Grade &amp; Live Price</span>
            <span className="font-bold" style={{ color: fc }}>
              {record.fuelName} ({formatExactPrice(record.livePricePerLiter)}/L)
            </span>
          </div>
          <div className="flex justify-between py-1 border-b border-slate-100">
            <span className="text-slate-500 font-medium">Total Stock Valuation</span>
            <span className="font-black font-mono text-emerald-700">{formatCurrency(record.valuationKes)}</span>
          </div>
          <div className="flex justify-between py-1 border-b border-slate-100">
            <span className="text-slate-500 font-medium">Check Type</span>
            <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${typeMeta.badgeCls}`}>
              {typeMeta.label}
            </span>
          </div>
          <div className="flex justify-between py-1 border-b border-slate-100">
            <span className="text-slate-500 font-medium">Interval Movement (Since Prev Dip)</span>
            <span className="font-mono font-bold text-slate-800">
              +{record.refillsInPeriod.toLocaleString()} L In / −{record.salesInPeriod.toLocaleString()} L Out
            </span>
          </div>
          {record.varianceKes !== null && (
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500 font-medium">Variance Cash Equivalent</span>
              <span className={`font-mono font-black ${calStyle.textCls}`}>
                {formatExactPrice(record.varianceKes, { signed: true })}
              </span>
            </div>
          )}
          {(record.dipMm != null || record.waterMm != null || record.epraVariancePct != null) && (
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500 font-medium">Engineering Dip / Water / EPRA</span>
              <span className="font-mono font-bold text-slate-800">
                {record.dipMm != null ? `${record.dipMm}mm` : "—"} · Water {record.waterMm ?? 0}mm
                {record.epraVariancePct != null
                  ? ` · ${record.epraVariancePct.toFixed(2)}% (Limit ${record.epraLimitPct ?? 0.5}%)`
                  : ""}
              </span>
            </div>
          )}
          <div className="pt-1">
            <span className="text-slate-500 font-medium block mb-1">Audit Remarks</span>
            <p className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-slate-700">
              {record.cleanNotes || "No extra supervisor notes recorded."}
            </p>
          </div>
        </div>
      </div>
    </UltraModalShell>
  )
}

// ==================== 5. DELETE DIP CONFIRMATION MODAL ====================

export function DeleteDipModal({
  record,
  onConfirm,
  onClose,
}: {
  record: EnrichedDipRecord
  onConfirm: () => Promise<void>
  onClose: () => void
}) {
  const [deleting, setDeleting] = useState(false)

  const handleDelete = async () => {
    setDeleting(true)
    try {
      await onConfirm()
      onClose()
    } finally {
      setDeleting(false)
    }
  }

  return (
    <UltraModalShell
      open
      onClose={onClose}
      maxWidth="max-w-md"
      gradient="linear-gradient(135deg, #4c0519 0%, #be123c 55%, #e11d48 100%)"
      icon={<AlertTriangle className="w-5 h-5 text-rose-200" />}
      title="Delete Dip Reading"
      subtitle={`Dip #${record.dip_reading_id} · ${record.stationName}`}
      footer={
        <div className="flex items-center gap-2 ml-auto">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            loading={deleting}
            onClick={handleDelete}
            className="bg-rose-600 hover:bg-rose-700 text-white border-0"
          >
            <Trash2 className="w-3.5 h-3.5" /> Confirm Delete
          </Button>
        </div>
      }
    >
      <div className="p-5 sm:p-6 space-y-3 text-sm text-slate-700">
        <p>
          Remove physical dip reading of{" "}
          <strong className="font-mono text-slate-900">
            {record.reading_liters.toLocaleString()} L ({record.fuelName})
          </strong>{" "}
          recorded on {formatDateTime(record.created_at)}?
        </p>
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
          Tank book stock anchors will immediately recalculate using the next most recent physical dip or closed shift baseline.
        </div>
      </div>
    </UltraModalShell>
  )
}
