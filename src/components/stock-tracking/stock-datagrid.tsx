"use client"

import React, { useMemo, useState } from "react"
import {
  ArrowUpDown,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Droplet,
  Eye,
  Fuel,
  Gauge,
  Loader2,
  ShieldAlert,
  Truck,
  Banknote,
  Smartphone,
  CreditCard,
  Activity,
  Columns3,
} from "lucide-react"
import { formatCurrency, formatDateTime, formatExactPrice } from "@/lib/utils"
import {
  STATUS_STYLES,
  normalizeJoin,
  type EnrichedShiftAudit,
  type NozzleMovementRow,
  type PumpStockSnapshot,
  type StockGrandTotals,
  type RefillFullRow,
  type DipFullRow,
  type ShiftRawRow,
  type ShiftSalesAggregate,
  type PumpInfo,
  type FuelTypeInfo,
  type VarStatus,
} from "./stock-intelligence"

export type LedgerTab = "matrix" | "pumps" | "nozzles" | "active_shifts" | "refills" | "dips"
export type ZonePreset = "fit" | "sales" | "dips" | "variances" | "all"
export type MatrixSortKey =
  | "date"
  | "station"
  | "pump"
  | "meter_liters"
  | "pos_liters"
  | "sales"
  | "dip_drop"
  | "tank_var"
  | "cash_var"
  | "open_diff"

function fmtCompactDate(d: string) {
  return new Date(d).toLocaleDateString("en-KE", { day: "2-digit", month: "short" })
}

function fmtCompactTime(d: string) {
  return new Date(d).toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit" })
}

export function ShiftMassiveDataGrid({
  loading,
  rows,
  pumpSnapshots,
  nozzleHistory,
  grandTotals,
  selectedNozzleKey,
  onSelectNozzleKey,
  activeShifts,
  salesByShiftId,
  pumps,
  fuelTypes,
  refills,
  dipReadings,
  activeTab,
  onTabChange,
  onInspectShift,
  filterStatus,
  onFilterStatus,
}: {
  loading: boolean
  rows: EnrichedShiftAudit[]
  pumpSnapshots: PumpStockSnapshot[]
  nozzleHistory: NozzleMovementRow[]
  grandTotals: StockGrandTotals
  selectedNozzleKey: string | null
  onSelectNozzleKey: (key: string | null) => void
  activeShifts: ShiftRawRow[]
  salesByShiftId: Map<number, ShiftSalesAggregate>
  pumps: PumpInfo[]
  fuelTypes: FuelTypeInfo[]
  refills: RefillFullRow[]
  dipReadings: DipFullRow[]
  activeTab: LedgerTab
  onTabChange: (t: LedgerTab) => void
  onInspectShift: (r: EnrichedShiftAudit) => void
  filterStatus: VarStatus | null
  onFilterStatus: (s: VarStatus | null) => void
}) {
  const [zone, setZone] = useState<ZonePreset>("fit")
  const [compact, setCompact] = useState(true)
  const [sortKey, setSortKey] = useState<MatrixSortKey>("date")
  const [sortAsc, setSortAsc] = useState(false)
  const [page, setPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(15)
  const [nozzleFilter, setNozzleFilter] = useState<"all" | "live" | "moved" | "variance">("all")
  const [nozzlePage, setNozzlePage] = useState(1)

  const activeNozzlesByShiftId = useMemo(() => {
    const map = new Map<number, NozzleMovementRow[]>()
    for (const row of nozzleHistory) {
      if (row.isClosed) continue
      const list = map.get(row.pumpShiftId) || []
      list.push(row)
      map.set(row.pumpShiftId, list)
    }
    return map
  }, [nozzleHistory])

  const filteredNozzleHistory = useMemo(() => {
    return nozzleHistory.filter((n) => {
      if (selectedNozzleKey && `${n.pumpId}_N${n.nozzleNumber}` !== selectedNozzleKey) return false
      if (nozzleFilter === "live" && n.isClosed) return false
      if (nozzleFilter === "moved" && n.dispensedLiters <= 0.001) return false
      if (nozzleFilter === "variance" && Math.abs(n.meterVarianceLiters) < 0.05) return false
      return true
    })
  }, [nozzleHistory, selectedNozzleKey, nozzleFilter])

  const nozzleLimit = rowsPerPage <= 0 ? Math.max(1, filteredNozzleHistory.length) : rowsPerPage
  const nozzleTotalPages = Math.max(1, Math.ceil(filteredNozzleHistory.length / nozzleLimit))
  const safeNozzlePage = Math.min(nozzlePage, nozzleTotalPages)
  const pagedNozzleRows = useMemo(() => {
    const start = (safeNozzlePage - 1) * nozzleLimit
    return filteredNozzleHistory.slice(start, start + nozzleLimit)
  }, [filteredNozzleHistory, safeNozzlePage, nozzleLimit])

  const nozzleTotals = useMemo(() => {
    return filteredNozzleHistory.reduce(
      (acc, n) => ({
        dispensed: acc.dispensed + n.dispensedLiters,
        variance: acc.variance + n.meterVarianceLiters,
        varianceKes: acc.varianceKes + n.meterVarianceKes,
        sales: acc.sales + n.totalAmountKes,
      }),
      { dispensed: 0, variance: 0, varianceKes: 0, sales: 0 }
    )
  }, [filteredNozzleHistory])

  const handleSort = (key: MatrixSortKey) => {
    if (sortKey === key) setSortAsc((v) => !v)
    else {
      setSortKey(key)
      setSortAsc(key === "station" || key === "pump")
    }
    setPage(1)
  }

  const sortedRows = useMemo(() => {
    return [...rows].sort((a, b) => {
      let cmp = 0
      switch (sortKey) {
        case "station":
          cmp = a.stationName.localeCompare(b.stationName)
          break
        case "pump":
          cmp = a.pumpName.localeCompare(b.pumpName)
          break
        case "meter_liters":
          cmp = a.meterLiters - b.meterLiters
          break
        case "pos_liters":
          cmp = a.posLiters - b.posLiters
          break
        case "sales":
          cmp = a.declaredTotalSales - b.declaredTotalSales
          break
        case "dip_drop":
          cmp = a.dipDrop - b.dipDrop
          break
        case "tank_var":
          cmp = Math.abs(a.tankVariance) - Math.abs(b.tankVariance)
          break
        case "cash_var":
          cmp = Math.abs(a.cashVariance) - Math.abs(b.cashVariance)
          break
        case "open_diff":
          cmp = Math.abs(a.openDipDiff) - Math.abs(b.openDipDiff)
          break
        default:
          cmp =
            new Date(a.raw.closing_time || a.raw.opening_time).getTime() -
            new Date(b.raw.closing_time || b.raw.opening_time).getTime()
      }
      return sortAsc ? cmp : -cmp
    })
  }, [rows, sortKey, sortAsc])

  const effectiveLimit = rowsPerPage <= 0 ? Math.max(1, sortedRows.length) : rowsPerPage
  const totalPages = Math.max(1, Math.ceil(sortedRows.length / effectiveLimit))
  const safePage = Math.min(page, totalPages)
  const pagedRows = useMemo(() => {
    const start = (safePage - 1) * effectiveLimit
    return sortedRows.slice(start, start + effectiveLimit)
  }, [sortedRows, safePage, effectiveLimit])

  // Aggregates across filtered matrix rows
  const totals = useMemo(() => {
    return rows.reduce(
      (acc, r) => ({
        meterLiters: acc.meterLiters + r.meterLiters,
        posLiters: acc.posLiters + r.posLiters,
        posGap: acc.posGap + r.meterVsPosDiff,
        declaredSales: acc.declaredSales + r.declaredTotalSales,
        mpesa: acc.mpesa + r.mpesaSales,
        credit: acc.credit + r.creditSales,
        midRefills: acc.midRefills + r.midShiftRefills,
        dipDrop: acc.dipDrop + r.dipDrop,
        tankVar: acc.tankVar + r.tankVariance,
        tankVarKes: acc.tankVarKes + r.tankVarianceKes,
        cashVar: acc.cashVar + r.cashVariance,
      }),
      {
        meterLiters: 0,
        posLiters: 0,
        posGap: 0,
        declaredSales: 0,
        mpesa: 0,
        credit: 0,
        midRefills: 0,
        dipDrop: 0,
        tankVar: 0,
        tankVarKes: 0,
        cashVar: 0,
      }
    )
  }, [rows])

  const showSales = zone === "all" || zone === "sales"
  const showDips = zone === "all" || zone === "dips"
  const showVariances = zone === "all" || zone === "variances"
  const cellPad = compact ? "py-2 px-2.5" : "py-2.5 px-3"

  const activeShiftTotals = useMemo(() => {
    return activeShifts.reduce(
      (acc, sh) => {
        const agg = salesByShiftId.get(sh.pump_shift_id)
        const nzList = activeNozzlesByShiftId.get(sh.pump_shift_id) || []
        const nzMove = nzList.reduce((s, n) => s + n.dispensedLiters, 0)
        return {
          posL: acc.posL + (agg?.liters || 0),
          posSales: acc.posSales + (agg?.amount || 0),
          nozzleMoveL: acc.nozzleMoveL + (nzMove > 0 ? nzMove : agg?.liters || 0),
        }
      },
      { posL: 0, posSales: 0, nozzleMoveL: 0 }
    )
  }, [activeShifts, salesByShiftId, activeNozzlesByShiftId])

  const refillTotals = useMemo(() => {
    return refills.reduce(
      (acc, rf) => ({
        liters: acc.liters + Number(rf.quantity_liters || 0),
        cost: acc.cost + Number(rf.total_cost || 0),
      }),
      { liters: 0, cost: 0 }
    )
  }, [refills])

  const dipTotals = useMemo(() => {
    return dipReadings.reduce(
      (acc, d) => {
        const ft = normalizeJoin(d.fuel_type)
        const rate = Number(ft?.price_per_liter || 0)
        const l = Number(d.reading_liters || 0)
        return {
          liters: acc.liters + l,
          value: acc.value + (rate > 0 ? l * rate : 0),
        }
      },
      { liters: 0, value: 0 }
    )
  }, [dipReadings])

  return (
    <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_8px_36px_rgba(12,35,90,0.08)] overflow-hidden">
      {/* DataGrid Executive Control Header */}
      <div className="p-4 border-b border-slate-100 bg-gradient-to-r from-[#f8faff] via-white to-[#f0fdf9] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Primary Ledger Switcher Tabs */}
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-2xl bg-slate-100/90 border border-slate-200/70">
            {(
              [
                {
                  id: "matrix",
                  label: "Shift Audit Matrix",
                  count: rows.length,
                  icon: BarChart3,
                  activeCls: "bg-gradient-to-r from-[#071b45] via-[#1d4ed8] to-[#059669] text-white shadow-sm",
                },
                {
                  id: "pumps",
                  label: "Pump Totals",
                  count: pumpSnapshots.length,
                  icon: Gauge,
                  activeCls: "bg-gradient-to-r from-emerald-700 to-teal-600 text-white shadow-sm",
                },
                {
                  id: "nozzles",
                  label: "Nozzles & History",
                  count: nozzleHistory.length,
                  icon: Fuel,
                  activeCls: "bg-gradient-to-r from-[#1e3a8a] to-[#059669] text-white shadow-sm",
                },
                {
                  id: "active_shifts",
                  label: "Active Live",
                  count: activeShifts.length,
                  icon: Activity,
                  activeCls: "bg-blue-600 text-white shadow-sm",
                },
                {
                  id: "refills",
                  label: "Deliveries",
                  count: refills.length,
                  icon: Truck,
                  activeCls: "bg-teal-600 text-white shadow-sm",
                },
                {
                  id: "dips",
                  label: "Dip Log",
                  count: dipReadings.length,
                  icon: Droplet,
                  activeCls: "bg-emerald-600 text-white shadow-sm",
                },
              ] as const
            ).map((t) => {
              const Icon = t.icon
              const isAct = activeTab === t.id
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onTabChange(t.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11.5px] font-bold transition ${
                    isAct ? t.activeCls : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                      isAct ? "bg-white/20 text-white" : "bg-white text-slate-700"
                    }`}
                  >
                    {t.count}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Zone Presets + Density (for Matrix tab) */}
          {activeTab === "matrix" && (
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex items-center gap-0.5 p-1 rounded-full bg-[#f1f5ff] border border-blue-200/70">
                <Columns3 className="w-3.5 h-3.5 text-blue-600 ml-2 mr-0.5" />
                {(
                  [
                    { id: "fit", label: "Fit Screen" },
                    { id: "sales", label: "Meters & Value" },
                    { id: "dips", label: "Dips & Refills" },
                    { id: "variances", label: "Variances" },
                    { id: "all", label: "Wide 15-Col" },
                  ] as const
                ).map((z) => (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => setZone(z.id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition ${
                      zone === z.id ? "bg-slate-900 text-white shadow-xs" : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {z.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setCompact((c) => !c)}
                className="px-2.5 py-1.5 rounded-full border border-slate-200 bg-white text-[11px] font-bold text-slate-700 hover:border-blue-300 transition"
              >
                {compact ? "Spacious" : "Compact"}
              </button>
            </div>
          )}
        </div>

        {/* Status Quick Chips on Matrix */}
        {activeTab === "matrix" && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-500 mr-1">Audit Filter:</span>
              {([null, "ok", "warning", "alert"] as const).map((st) => {
                const active = filterStatus === st
                const cfg = st ? STATUS_STYLES[st] : null
                return (
                  <button
                    key={st ?? "all"}
                    type="button"
                    onClick={() => {
                      onFilterStatus(st)
                      setPage(1)
                    }}
                    className={`px-2.5 py-1 rounded-full border text-[11px] font-bold transition ${
                      active
                        ? "bg-slate-900 text-white border-slate-900"
                        : cfg
                        ? cfg.badgeCls + " hover:opacity-90"
                        : "bg-white text-slate-600 border-slate-200 hover:border-blue-300"
                    }`}
                  >
                    {st === null ? "All Shifts" : cfg?.label}
                  </button>
                )
              })}
            </div>

            <div className="flex items-center gap-2">
              <label className="text-[11px] font-bold text-slate-500">Rows:</label>
              <select
                value={rowsPerPage}
                onChange={(e) => {
                  setRowsPerPage(Number(e.target.value))
                  setPage(1)
                }}
                className="px-2.5 py-1 rounded-full border border-slate-200 bg-white text-xs font-bold text-slate-700 outline-none"
              >
                <option value={15}>15</option>
                <option value={30}>30</option>
                <option value={60}>60</option>
                <option value={0}>All</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Content Area */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-24 gap-3">
          <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
          <p className="text-xs font-semibold text-slate-500">Loading shift audits, POS sales, refills, and tank dips...</p>
        </div>
      ) : activeTab === "matrix" ? (
        <>
          {pagedRows.length === 0 ? (
            <div className="text-center py-20 px-4">
              <ShieldAlert className="w-12 h-12 mx-auto text-slate-300 mb-3" />
              <p className="text-sm font-bold text-slate-600">No shift audit records match current filters</p>
              <p className="text-xs text-slate-400 mt-1">Adjust date window, station, fuel grade, or status filter above</p>
            </div>
          ) : zone === "fit" ? (
            /* DEFAULT CLEAN FIT-TO-SCREEN 9-COLUMN EXECUTIVE MATRIX (Zero horizontal clipping on laptops) */
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-gradient-to-r from-[#071b45] via-[#1d4ed8] to-[#059669] text-[10px] font-black uppercase tracking-wider text-white">
                    <th className="py-2.5 px-3 text-left">Shift</th>
                    <th className="py-2.5 px-2.5 text-left">Pump &amp; Nozzles (A/B)</th>
                    <th className="py-2.5 px-2.5 text-left">Attendant</th>
                    <th className="py-2.5 px-2.5 text-right">Meter Vol (L)</th>
                    <th className="py-2.5 px-2.5 text-right">POS &amp; Gap</th>
                    <th className="py-2.5 px-2.5 text-right">Total Value</th>
                    <th className="py-2.5 px-2.5 text-right">Tank Dip (L)</th>
                    <th className="py-2.5 px-2.5 text-right">Tank Var</th>
                    <th className="py-2.5 px-2.5 text-center">Audit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedRows.map((r) => {
                    const s = r.raw
                    const sc = STATUS_STYLES[r.status]
                    const stamp = s.closing_time || s.opening_time
                    const hasDipCheck = r.closeDip > 0 && (r.openDip > 0 || r.midShiftRefills > 0 || Boolean(r.closeAudit))
                    const hasPosData = Boolean(r.closeAudit) || r.posSalesCount > 0
                    const stCode = r.stationCode || r.stationName.split(" ")[0]
                    return (
                      <tr key={s.pump_shift_id} className={`transition-colors ${sc.rowTint}`}>
                        <td className={`${cellPad} whitespace-nowrap`}>
                          <span className="font-mono font-black text-slate-900">#{s.pump_shift_id}</span>
                          <span className="text-[10px] text-slate-500 ml-1">{fmtCompactDate(stamp)}</span>
                          <p className="text-[9.5px] text-slate-400">
                            {fmtCompactTime(s.opening_time)}–{s.closing_time ? fmtCompactTime(s.closing_time) : "—"}
                          </p>
                        </td>

                        <td className={cellPad}>
                          <div className="flex items-center gap-1.5 min-w-0">
                            <p className="font-black text-slate-900 truncate max-w-[140px]" title={r.pumpName}>
                              {r.pumpName}
                            </p>
                            <span
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold border shrink-0"
                              style={{
                                backgroundColor: `${r.fuelColor}12`,
                                color: r.fuelColor,
                                borderColor: `${r.fuelColor}35`,
                              }}
                            >
                              {r.fuelName}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1 mt-0.5">
                            <span className="text-[9.5px] font-semibold text-slate-500">
                              {stCode} · {formatExactPrice(r.exactFuelPrice)}/L
                            </span>
                            {r.nozzles.map((nz) => (
                              <span
                                key={nz.key}
                                className={`px-1.5 py-0.2 rounded text-[9px] font-mono font-bold ${
                                  nz.nozzleLetter === "A"
                                    ? "bg-blue-50 text-blue-800 border border-blue-200/70"
                                    : "bg-emerald-50 text-emerald-800 border border-emerald-200/70"
                                }`}
                              >
                                {nz.nozzleLetter}:{nz.dispensedLiters.toFixed(1)}L
                              </span>
                            ))}
                          </div>
                        </td>

                        <td className={`${cellPad} max-w-[130px]`}>
                          <p className="font-bold text-slate-700 truncate" title={r.attendantName}>
                            {r.attendantName}
                          </p>
                        </td>

                        <td className={`${cellPad} text-right font-mono whitespace-nowrap`}>
                          <span className="inline-flex px-2 py-0.5 rounded-lg bg-blue-50 text-blue-900 font-black border border-blue-200/60">
                            {r.meterLiters.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} L
                          </span>
                          <p className="text-[9.5px] text-slate-400 mt-0.5">
                            {Number(s.opening_reading || 0).toLocaleString("en-KE", { maximumFractionDigits: 1 })}→
                            {Number(s.closing_reading ?? s.opening_reading ?? 0).toLocaleString("en-KE", { maximumFractionDigits: 1 })}
                          </p>
                        </td>

                        <td className={`${cellPad} text-right font-mono whitespace-nowrap`}>
                          {hasPosData ? (
                            <>
                              <p className="font-bold text-indigo-900">
                                {r.posLiters.toFixed(1)} L <span className="text-[9px] text-slate-400">({r.posSalesCount})</span>
                              </p>
                              <span
                                className={`inline-block px-1.5 py-0.2 rounded-full text-[9px] font-black ${
                                  Math.abs(r.meterVsPosDiff) < 0.5
                                    ? "bg-emerald-100 text-emerald-700"
                                    : Math.abs(r.meterVsPosDiff) < 5
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-rose-100 text-rose-700"
                                }`}
                              >
                                {r.meterVsPosDiff >= 0 ? "+" : ""}{r.meterVsPosDiff.toFixed(1)} L
                              </span>
                            </>
                          ) : (
                            <span className="text-slate-400 text-[10px]">—</span>
                          )}
                        </td>

                        <td className={`${cellPad} text-right font-mono whitespace-nowrap`}>
                          <p className="font-black text-slate-900">{formatCurrency(r.declaredTotalSales)}</p>
                          {(r.mpesaSales > 0 || r.creditSales > 0) && (
                            <p className="text-[9px] text-slate-500">
                              {r.mpesaSales > 0 ? `M:${Math.round(r.mpesaSales).toLocaleString()}` : ""}
                              {r.mpesaSales > 0 && r.creditSales > 0 ? " · " : ""}
                              {r.creditSales > 0 ? `C:${Math.round(r.creditSales).toLocaleString()}` : ""}
                            </p>
                          )}
                        </td>

                        <td className={`${cellPad} text-right font-mono whitespace-nowrap`}>
                          {r.openDip > 0 || r.closeDip > 0 ? (
                            <>
                              <p className="font-bold text-slate-800">
                                {r.openDip > 0 ? r.openDip.toLocaleString("en-KE", { maximumFractionDigits: 0 }) : "—"} →{" "}
                                <span className="text-emerald-800 font-black">
                                  {r.closeDip > 0 ? r.closeDip.toLocaleString("en-KE", { maximumFractionDigits: 0 }) : "—"}
                                </span>
                              </p>
                              <p className="text-[9px] text-slate-400">
                                {r.midShiftRefills > 0
                                  ? `+Refill ${r.midShiftRefills.toLocaleString()}L`
                                  : r.expectedCloseDip > 0
                                  ? `Exp ${r.expectedCloseDip.toLocaleString("en-KE", { maximumFractionDigits: 0 })}`
                                  : ""}
                              </p>
                            </>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>

                        <td className={`${cellPad} text-right font-mono whitespace-nowrap`}>
                          {hasDipCheck ? (
                            <>
                              <span className={`inline-block px-1.5 py-0.5 rounded-full text-[10px] font-black border ${sc.badgeCls}`}>
                                {r.tankVariance >= 0 ? "+" : ""}{r.tankVariance.toFixed(1)} L
                              </span>
                              <p className={`text-[9px] font-bold ${r.tankVariance < 0 ? "text-rose-600" : "text-emerald-700"}`}>
                                {formatExactPrice(r.tankVarianceKes, { signed: true })}
                              </p>
                            </>
                          ) : (
                            <span className="text-slate-400 text-[10px]">No Dip</span>
                          )}
                        </td>

                        <td className={`${cellPad} text-center whitespace-nowrap`}>
                          <div className="flex items-center justify-center gap-1.5">
                            <span className={`w-2 h-2 rounded-full ${sc.dotCls}`} title={sc.label} />
                            <button
                              type="button"
                              onClick={() => onInspectShift(r)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-900 hover:bg-blue-700 text-white text-[10px] font-bold transition shadow-xs"
                              title="Open Full Forensic Shift Audit"
                            >
                              <Eye className="w-3 h-3" /> Audit
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-300 bg-gradient-to-r from-slate-100 via-blue-50/70 to-emerald-50/70 font-black font-mono text-xs text-slate-900">
                    <td colSpan={3} className="py-3 px-3 text-right uppercase tracking-wider text-[10.5px] text-slate-700">
                      Grand Total ({rows.length} Shifts):
                    </td>
                    <td className="py-3 px-2.5 text-right text-blue-800 whitespace-nowrap">
                      {totals.meterLiters.toLocaleString("en-KE", { maximumFractionDigits: 1 })} L
                    </td>
                    <td className="py-3 px-2.5 text-right text-indigo-800 whitespace-nowrap">
                      {totals.posLiters.toLocaleString("en-KE", { maximumFractionDigits: 1 })} L
                      <div className="text-[9px] text-amber-700">
                        Gap {totals.posGap >= 0 ? "+" : ""}{totals.posGap.toFixed(1)} L
                      </div>
                    </td>
                    <td className="py-3 px-2.5 text-right text-emerald-800 whitespace-nowrap">
                      {formatCurrency(totals.declaredSales)}
                    </td>
                    <td className="py-3 px-2.5 text-right text-purple-800 whitespace-nowrap">
                      Drop {totals.dipDrop.toLocaleString("en-KE", { maximumFractionDigits: 0 })} L
                    </td>
                    <td className={`py-3 px-2.5 text-right whitespace-nowrap ${Math.abs(totals.tankVar) < 5 ? "text-emerald-700" : "text-rose-700"}`}>
                      {totals.tankVar >= 0 ? "+" : ""}{totals.tankVar.toFixed(1)} L
                      <div className="text-[9px]">{formatExactPrice(totals.tankVarKes, { signed: true })}</div>
                    </td>
                    <td className="py-3 px-2.5 text-center text-[10px] text-slate-500">All Exact</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className={`w-full ${zone === "all" ? "min-w-[1280px]" : ""} text-xs border-collapse`}>
                <thead>
                  {/* Super Zone Header Band */}
                  <tr className="text-[10px] font-black uppercase tracking-wider text-white">
                    <th colSpan={3} className="py-2 px-3 text-left bg-slate-900 border-r border-white/15">
                      Shift &amp; Nozzle Identity
                    </th>
                    {showSales && (
                      <th colSpan={4} className="py-2 px-3 text-center bg-gradient-to-r from-blue-700 to-indigo-700 border-r border-white/15">
                        Pump Meter, POS &amp; Revenue Channels
                      </th>
                    )}
                    {showDips && (
                      <th colSpan={4} className="py-2 px-3 text-center bg-gradient-to-r from-teal-700 to-emerald-700 border-r border-white/15">
                        Underground Tank Dippings &amp; Mid-Shift Refills
                      </th>
                    )}
                    {showVariances && (
                      <th colSpan={5} className="py-2 px-3 text-center bg-gradient-to-r from-rose-700 to-amber-600">
                        Variances, KES Impact &amp; Audit Verdict
                      </th>
                    )}
                  </tr>

                  {/* Column Sort Headers */}
                  <tr className="bg-slate-50/95 border-b-2 border-slate-200 text-[10.5px] font-extrabold text-slate-600 uppercase">
                    <th className="py-2.5 px-3 text-left">
                      <button type="button" onClick={() => handleSort("date")} className="inline-flex items-center gap-1 hover:text-blue-700">
                        Shift / Time <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3 text-left">
                      <button type="button" onClick={() => handleSort("station")} className="inline-flex items-center gap-1 hover:text-blue-700">
                        Station / Pump / Fuel <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3 text-left border-r border-slate-200/80">Attendant</th>

                    {showSales && (
                      <>
                        <th className="py-2.5 px-2.5 text-right bg-blue-50/40">Open → Close Meter</th>
                        <th className="py-2.5 px-2.5 text-right bg-blue-50/40">
                          <button type="button" onClick={() => handleSort("meter_liters")} className="inline-flex items-center gap-1 hover:text-blue-700">
                            Meter Sold (L) <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="py-2.5 px-2.5 text-right bg-indigo-50/40">
                          <button type="button" onClick={() => handleSort("pos_liters")} className="inline-flex items-center gap-1 hover:text-indigo-700">
                            POS &amp; Gap <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="py-2.5 px-2.5 text-right bg-indigo-50/50 border-r border-slate-200/80">
                          <button type="button" onClick={() => handleSort("sales")} className="inline-flex items-center gap-1 hover:text-indigo-700">
                            Sales &amp; Tenders <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                      </>
                    )}

                    {showDips && (
                      <>
                        <th className="py-2.5 px-2.5 text-right bg-teal-50/40">Open Dip (+Audit)</th>
                        <th className="py-2.5 px-2.5 text-right bg-teal-50/40">Mid-Refills</th>
                        <th className="py-2.5 px-2.5 text-right bg-emerald-50/40">Exp → Close Dip</th>
                        <th className="py-2.5 px-2.5 text-right bg-emerald-50/50 border-r border-slate-200/80">
                          <button type="button" onClick={() => handleSort("dip_drop")} className="inline-flex items-center gap-1 hover:text-emerald-700">
                            Dip Drop <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                      </>
                    )}

                    {showVariances && (
                      <>
                        <th className="py-2.5 px-2.5 text-right bg-rose-50/40">
                          <button type="button" onClick={() => handleSort("tank_var")} className="inline-flex items-center gap-1 hover:text-rose-700">
                            Tank Var (L &amp; KES) <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="py-2.5 px-2.5 text-right bg-amber-50/40">
                          <button type="button" onClick={() => handleSort("cash_var")} className="inline-flex items-center gap-1 hover:text-amber-700">
                            Cash Var <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="py-2.5 px-2.5 text-left bg-rose-50/30">Root Causes</th>
                        <th className="py-2.5 px-2.5 text-center bg-rose-50/30">Status</th>
                        <th className="py-2.5 px-2.5 text-center bg-rose-50/30">Audit</th>
                      </>
                    )}
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {pagedRows.map((r) => {
                    const s = r.raw
                    const sc = STATUS_STYLES[r.status]
                    const stamp = s.closing_time || s.opening_time
                    const hasDipCheck = r.closeDip > 0 && (r.openDip > 0 || r.midShiftRefills > 0 || Boolean(r.closeAudit))
                    const hasPosData = Boolean(r.closeAudit) || r.posSalesCount > 0

                    return (
                      <tr key={s.pump_shift_id} className={`transition-colors ${sc.rowTint}`}>
                        {/* Shift ID & Date */}
                        <td className={`${cellPad} whitespace-nowrap`}>
                          <div className="flex flex-col">
                            <span className="font-mono font-black text-slate-900">#{s.pump_shift_id}</span>
                            <span className="text-[10.5px] font-semibold text-slate-600">{fmtCompactDate(stamp)}</span>
                            <span className="text-[9.5px] text-slate-400">
                              {fmtCompactTime(s.opening_time)} → {s.closing_time ? fmtCompactTime(s.closing_time) : "—"}
                            </span>
                          </div>
                        </td>

                        {/* Station / Pump / Fuel */}
                        <td className={cellPad}>
                          <div className="space-y-0.5 min-w-[155px]">
                            <p className="font-black text-slate-900 truncate">{r.pumpName}</p>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[9.5px] font-bold">
                                {r.stationName}
                              </span>
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9.5px] font-bold border"
                                style={{
                                  backgroundColor: `${r.fuelColor}15`,
                                  color: r.fuelColor,
                                  borderColor: `${r.fuelColor}40`,
                                }}
                              >
                                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: r.fuelColor }} />
                                {r.fuelName}
                              </span>
                            </div>
                            <p className="text-[9.5px] font-mono text-slate-500">
                              Rate: {formatExactPrice(r.exactFuelPrice)}/L
                            </p>
                            {r.nozzles && r.nozzles.length > 0 && (
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {r.nozzles.map((nz) => (
                                  <span
                                    key={nz.key}
                                    className={`inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[9px] font-mono font-bold ${
                                      nz.nozzleLetter === "A"
                                        ? "bg-blue-50 text-blue-800 border border-blue-200/70"
                                        : "bg-emerald-50 text-emerald-800 border border-emerald-200/70"
                                    }`}
                                  >
                                    {nz.nozzleLetter}: {nz.dispensedLiters.toFixed(1)}L
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </td>

                        {/* Attendant */}
                        <td className={`${cellPad} border-r border-slate-100`}>
                          <span className="inline-flex items-center gap-1 font-bold text-slate-700 whitespace-nowrap">
                            {r.attendantName}
                          </span>
                        </td>

                        {showSales && (
                          <>
                            {/* Open -> Close Meter */}
                            <td className={`${cellPad} text-right font-mono bg-blue-50/15 whitespace-nowrap`}>
                              {r.nozzles && r.nozzles.some((n) => n.openingMeter > 0 || n.dispensedLiters > 0) ? (
                                <div className="space-y-0.5">
                                  {r.nozzles
                                    .filter((n) => n.openingMeter > 0 || n.dispensedLiters > 0 || n.nozzleNumber === 1)
                                    .map((nz) => (
                                      <p key={nz.key} className="text-[10px] text-slate-700">
                                        <span className="font-sans font-black text-slate-500 mr-1">{nz.nozzleLetter}:</span>
                                        {nz.openingMeter.toLocaleString("en-KE", { maximumFractionDigits: 2 })} →{" "}
                                        <span className="font-black text-slate-900">
                                          {nz.actualClosingMeter.toLocaleString("en-KE", { maximumFractionDigits: 2 })}
                                        </span>
                                      </p>
                                    ))}
                                </div>
                              ) : (
                                <>
                                  <p className="text-slate-600 text-[10.5px]">{s.opening_reading.toLocaleString()}</p>
                                  <p className="font-black text-slate-900">→ {(s.closing_reading ?? s.opening_reading).toLocaleString()}</p>
                                </>
                              )}
                              {Math.abs(r.openMeterDiff) >= 0.01 && (
                                <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 text-[9px] font-bold">
                                  Open Diff {r.openMeterDiff >= 0 ? "+" : ""}{r.openMeterDiff.toFixed(2)}
                                </span>
                              )}
                            </td>

                            {/* Meter Sold L */}
                            <td className={`${cellPad} text-right bg-blue-50/25 whitespace-nowrap`}>
                              <span className="inline-flex px-2 py-1 rounded-xl bg-blue-100/80 text-blue-900 font-mono font-black">
                                {r.meterLiters.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} L
                              </span>
                            </td>

                            {/* POS L & Gap */}
                            <td className={`${cellPad} text-right font-mono bg-indigo-50/15 whitespace-nowrap`}>
                              {hasPosData ? (
                                <div className="space-y-0.5">
                                  <p className="font-bold text-indigo-900">
                                    {r.posLiters.toFixed(2)} L{" "}
                                    <span className="text-[9.5px] text-slate-500">({r.posSalesCount}tx)</span>
                                  </p>
                                  <span
                                    className={`inline-block px-1.5 py-0.5 rounded-full text-[9.5px] font-black ${
                                      Math.abs(r.meterVsPosDiff) < 0.5
                                        ? "bg-emerald-100 text-emerald-700"
                                        : Math.abs(r.meterVsPosDiff) < 5
                                        ? "bg-amber-100 text-amber-800"
                                        : "bg-rose-100 text-rose-700"
                                    }`}
                                  >
                                    {r.meterVsPosDiff >= 0 ? "+" : ""}{r.meterVsPosDiff.toFixed(2)} L
                                  </span>
                                </div>
                              ) : (
                                <span className="text-slate-400 text-[10px]">No POS link</span>
                              )}
                            </td>

                            {/* Declared Sales + Tenders */}
                            <td className={`${cellPad} text-right bg-indigo-50/20 border-r border-slate-100 whitespace-nowrap`}>
                              <p className="font-mono font-black text-slate-900">
                                {formatCurrency(r.declaredTotalSales)}
                              </p>
                              <div className="flex items-center justify-end gap-1 mt-0.5 text-[9px] font-mono">
                                {r.mpesaSales > 0 && (
                                  <span className="px-1 py-0.5 rounded bg-emerald-100 text-emerald-700 font-bold">
                                    M:{Math.round(r.mpesaSales).toLocaleString()}
                                  </span>
                                )}
                                {r.creditSales > 0 && (
                                  <span className="px-1 py-0.5 rounded bg-purple-100 text-purple-700 font-bold">
                                    C:{Math.round(r.creditSales).toLocaleString()}
                                  </span>
                                )}
                              </div>
                            </td>
                          </>
                        )}

                        {showDips && (
                          <>
                            {/* Open Dip + Open Audit */}
                            <td className={`${cellPad} text-right font-mono bg-teal-50/15 whitespace-nowrap`}>
                              <p className="font-bold text-slate-800">
                                {r.openDip > 0 ? `${r.openDip.toLocaleString()} L` : "—"}
                              </p>
                              {r.openAudit && (
                                <span
                                  className={`inline-block mt-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-black ${
                                    Math.abs(r.openDipDiff) < 5
                                      ? "bg-emerald-100 text-emerald-700"
                                      : Math.abs(r.openDipDiff) < 20
                                      ? "bg-amber-100 text-amber-800"
                                      : "bg-rose-100 text-rose-700"
                                  }`}
                                >
                                  Open {r.openDipDiff >= 0 ? "+" : ""}{r.openDipDiff.toFixed(1)} L
                                </span>
                              )}
                            </td>

                            {/* Mid-Shift Refills */}
                            <td className={`${cellPad} text-right font-mono bg-teal-50/20 whitespace-nowrap`}>
                              {r.midShiftRefills > 0 ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 font-black">
                                  +{r.midShiftRefills.toLocaleString()} L
                                </span>
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>

                            {/* Expected -> Physical Close Dip */}
                            <td className={`${cellPad} text-right font-mono bg-emerald-50/15 whitespace-nowrap`}>
                              {r.closeDip > 0 ? (
                                <>
                                  <p className="text-[10px] text-slate-500">
                                    Exp: {r.expectedCloseDip > 0 ? `${r.expectedCloseDip.toLocaleString()} L` : "—"}
                                  </p>
                                  <p className="font-black text-emerald-950">{r.closeDip.toLocaleString()} L</p>
                                </>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>

                            {/* Dip Drop */}
                            <td className={`${cellPad} text-right font-mono bg-emerald-50/25 border-r border-slate-100 whitespace-nowrap`}>
                              {r.dipDrop > 0 ? (
                                <span className="px-2 py-1 rounded-xl bg-purple-100/80 text-purple-900 font-black">
                                  {r.dipDrop.toFixed(1)} L
                                </span>
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>
                          </>
                        )}

                        {showVariances && (
                          <>
                            {/* Tank Variance L & KES */}
                            <td className={`${cellPad} text-right font-mono bg-rose-50/15 whitespace-nowrap`}>
                              {hasDipCheck ? (
                                <div className="space-y-0.5">
                                  <span
                                    className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-black border ${sc.badgeCls}`}
                                  >
                                    {r.tankVariance >= 0 ? "+" : ""}
                                    {r.tankVariance.toFixed(2)} L
                                  </span>
                                  {r.exactFuelPrice > 0 && (
                                    <p className={`text-[9.5px] font-bold ${r.tankVariance < 0 ? "text-rose-600" : "text-emerald-700"}`}>
                                      {formatExactPrice(r.tankVarianceKes, { signed: true })}
                                    </p>
                                  )}
                                </div>
                              ) : (
                                <span className="text-slate-400 text-[10px]">No Close Dip</span>
                              )}
                            </td>

                            {/* Cash Variance */}
                            <td className={`${cellPad} text-right font-mono bg-amber-50/15 whitespace-nowrap`}>
                              <span
                                className={`inline-block px-2 py-0.5 rounded-full text-[10.5px] font-black ${
                                  Math.abs(r.cashVariance) < 1
                                    ? "bg-emerald-50 text-emerald-700"
                                    : r.cashVariance < 0
                                    ? "bg-rose-100 text-rose-700"
                                    : "bg-blue-100 text-blue-700"
                                }`}
                              >
                                {formatExactPrice(r.cashVariance, { signed: true })}
                              </span>
                            </td>

                            {/* Root-Cause Chips */}
                            <td className={`${cellPad} bg-rose-50/10`}>
                              <div className="flex flex-wrap gap-1 max-w-[165px]">
                                {r.rootCauses.length > 0 ? (
                                  r.rootCauses.slice(0, 3).map((rc) => (
                                    <span
                                      key={rc}
                                      className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold ${
                                        rc.includes("Short") || rc.includes("Drift") || rc.includes("Gap")
                                          ? "bg-rose-100 text-rose-700"
                                          : rc.includes("Refill")
                                          ? "bg-teal-100 text-teal-800"
                                          : "bg-amber-100 text-amber-800"
                                      }`}
                                    >
                                      {rc}
                                    </span>
                                  ))
                                ) : (
                                  <span className="text-[10px] text-emerald-600 font-bold">Clean Match</span>
                                )}
                              </div>
                            </td>

                            {/* Status Badge */}
                            <td className={`${cellPad} text-center bg-rose-50/10 whitespace-nowrap`}>
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-black ${sc.badgeCls}`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${sc.dotCls}`} />
                                {sc.label}
                              </span>
                            </td>

                            {/* Inspect Action */}
                            <td className={`${cellPad} text-center bg-rose-50/10`}>
                              <button
                                type="button"
                                onClick={() => onInspectShift(r)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-900 hover:bg-blue-700 text-white text-[10px] font-bold transition shadow-xs"
                                title="Open Full Forensic Shift Audit"
                              >
                                <Eye className="w-3 h-3" /> Audit
                              </button>
                            </td>
                          </>
                        )}
                      </tr>
                    )
                  })}
                </tbody>

                {/* Colorful Totals Summary Footer */}
                <tfoot>
                  <tr className="border-t-2 border-slate-300 bg-gradient-to-r from-slate-100 via-blue-50/60 to-emerald-50/60 font-black font-mono text-xs text-slate-900">
                    <td colSpan={3} className="py-3 px-3 text-right uppercase tracking-wider text-[10.5px] text-slate-600 border-r border-slate-200">
                      Filtered Totals ({rows.length} Shifts):
                    </td>
                    {showSales && (
                      <>
                        <td className="py-3 px-2.5 text-right text-slate-400">—</td>
                        <td className="py-3 px-2.5 text-right text-blue-800">
                          {totals.meterLiters.toLocaleString("en-KE", { maximumFractionDigits: 1 })} L
                        </td>
                        <td className="py-3 px-2.5 text-right text-indigo-800">
                          {totals.posLiters.toLocaleString("en-KE", { maximumFractionDigits: 1 })} L
                          <div className="text-[9.5px] font-bold text-amber-700">
                            Gap {totals.posGap >= 0 ? "+" : ""}{totals.posGap.toFixed(1)} L
                          </div>
                        </td>
                        <td className="py-3 px-2.5 text-right text-emerald-800 border-r border-slate-200">
                          {formatCurrency(totals.declaredSales)}
                        </td>
                      </>
                    )}
                    {showDips && (
                      <>
                        <td className="py-3 px-2.5 text-right text-slate-400">—</td>
                        <td className="py-3 px-2.5 text-right text-teal-800">
                          +{totals.midRefills.toLocaleString("en-KE", { maximumFractionDigits: 0 })} L
                        </td>
                        <td className="py-3 px-2.5 text-right text-slate-400">—</td>
                        <td className="py-3 px-2.5 text-right text-purple-800 border-r border-slate-200">
                          {totals.dipDrop.toLocaleString("en-KE", { maximumFractionDigits: 1 })} L
                        </td>
                      </>
                    )}
                    {showVariances && (
                      <>
                        <td className={`py-3 px-2.5 text-right ${Math.abs(totals.tankVar) < 5 ? "text-emerald-700" : totals.tankVar < 0 ? "text-rose-700" : "text-amber-700"}`}>
                          {totals.tankVar >= 0 ? "+" : ""}{totals.tankVar.toFixed(1)} L
                          <div className="text-[9.5px]">{formatExactPrice(totals.tankVarKes, { signed: true })}</div>
                        </td>
                        <td className={`py-3 px-2.5 text-right ${Math.abs(totals.cashVar) < 1 ? "text-emerald-700" : totals.cashVar < 0 ? "text-rose-700" : "text-blue-700"}`}>
                          {formatExactPrice(totals.cashVar, { signed: true })}
                        </td>
                        <td colSpan={3} />
                      </>
                    )}
                  </tr>
                </tfoot>
              </table>
            </div>
          )}

          {/* Pagination Footer */}
          {sortedRows.length > effectiveLimit && (
            <div className="px-5 py-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-[#f8faff]">
              <p className="text-xs font-semibold text-slate-500">
                Showing <span className="font-black text-slate-800">{(safePage - 1) * effectiveLimit + 1}</span>–
                <span className="font-black text-slate-800">{Math.min(safePage * effectiveLimit, sortedRows.length)}</span> of{" "}
                <span className="font-black text-slate-800">{sortedRows.length}</span> shifts
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-full border border-slate-200 bg-white disabled:opacity-40 hover:bg-slate-100 transition"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-3 text-xs font-black text-slate-700">
                  Page {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1.5 rounded-full border border-slate-200 bg-white disabled:opacity-40 hover:bg-slate-100 transition"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </>
      ) : activeTab === "pumps" ? (
        /* TAB 2: PUMPS TOTAL VOLUMES, BALANCES & VALUES LEDGER */
        <div className="overflow-x-auto">
          {pumpSnapshots.length === 0 ? (
            <div className="py-16 text-center text-xs text-slate-400">No pumps match current filters</div>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-gradient-to-r from-[#ecfdf5] via-white to-[#eff6ff] border-b-2 border-slate-200 text-[10.5px] font-black uppercase text-slate-700">
                  <th className="py-2.5 px-3 text-left">Pump / Dispenser</th>
                  <th className="py-2.5 px-3 text-left">Fuel (Cost / Sell)</th>
                  <th className="py-2.5 px-3 text-right">Nozzle A (Vol / Val)</th>
                  <th className="py-2.5 px-3 text-right">Nozzle B (Vol / Val)</th>
                  <th className="py-2.5 px-3 text-right">Meter Balance</th>
                  <th className="py-2.5 px-3 text-right">Total Liters (L)</th>
                  <th className="py-2.5 px-3 text-right">Cost Value (KES)</th>
                  <th className="py-2.5 px-3 text-right">Sales Value (KES)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pumpSnapshots.map((p) => (
                  <tr key={p.pumpId} className="hover:bg-blue-50/35">
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2">
                        <span className="font-black text-slate-900">{p.pumpName}</span>
                        {p.status === "live" && (
                          <span className="px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[9px] font-black uppercase">
                            Live
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-500">
                        {p.stationName} · {p.shiftCount} shifts
                      </p>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border"
                        style={{
                          backgroundColor: `${p.fuelColor}12`,
                          color: p.fuelColor,
                          borderColor: `${p.fuelColor}40`,
                        }}
                      >
                        {p.fuelName}
                      </span>
                      <p className="text-[10px] font-mono text-slate-500 mt-0.5">
                        {p.exactCostPerLiter > 0 ? `C:${formatExactPrice(p.exactCostPerLiter)} · ` : ""}S:{formatExactPrice(p.exactFuelPrice)}/L
                      </p>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                      <p className="font-bold text-[#1e3a8a]">
                        {(p.nozzleA?.windowDispensedLiters ?? 0).toLocaleString("en-KE", { maximumFractionDigits: 2 })} L
                      </p>
                      <p className="text-[10px] text-slate-500">{formatCurrency(p.nozzleA?.windowSalesKes ?? 0)}</p>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                      <p className="font-bold text-emerald-800">
                        {(p.nozzleB?.windowDispensedLiters ?? 0).toLocaleString("en-KE", { maximumFractionDigits: 2 })} L
                      </p>
                      <p className="text-[10px] text-slate-500">{formatCurrency(p.nozzleB?.windowSalesKes ?? 0)}</p>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-800 whitespace-nowrap">
                      {p.combinedBalanceMeterLiters.toLocaleString("en-KE", { maximumFractionDigits: 2 })} L
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                      <span className="inline-flex px-2 py-0.5 rounded-lg bg-blue-50 text-blue-900 font-black border border-blue-200/60">
                        {p.totalDispensedLiters.toLocaleString("en-KE", { maximumFractionDigits: 2 })} L
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-blue-800 whitespace-nowrap">
                      {p.totalCostKes > 0 ? formatCurrency(p.totalCostKes) : "—"}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-black text-emerald-800 whitespace-nowrap">
                      {formatCurrency(p.totalSalesKes)}
                      {p.totalProfitKes > 0 && (
                        <p className="text-[9.5px] text-indigo-700 font-bold">+{formatCurrency(p.totalProfitKes)}</p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-300 bg-gradient-to-r from-slate-100 via-emerald-50/70 to-blue-50/70 font-black font-mono text-xs text-slate-900">
                  <td colSpan={2} className="py-3 px-3 text-right uppercase text-[10.5px] text-slate-700">
                    Pumps Grand Final Total ({grandTotals.pumpCount} Pumps):
                  </td>
                  <td className="py-3 px-3 text-right text-[#1e3a8a]">
                    {grandTotals.nozzleAVolumeLiters.toLocaleString("en-KE", { maximumFractionDigits: 2 })} L
                    <div className="text-[9.5px]">{formatCurrency(grandTotals.nozzleAValueKes)}</div>
                  </td>
                  <td className="py-3 px-3 text-right text-emerald-800">
                    {grandTotals.nozzleBVolumeLiters.toLocaleString("en-KE", { maximumFractionDigits: 2 })} L
                    <div className="text-[9.5px]">{formatCurrency(grandTotals.nozzleBValueKes)}</div>
                  </td>
                  <td className="py-3 px-3 text-right text-slate-900">
                    {grandTotals.totalPumpBalanceMeterLiters.toLocaleString("en-KE", { maximumFractionDigits: 1 })} L
                  </td>
                  <td className="py-3 px-3 text-right text-blue-800">
                    {grandTotals.totalPumpVolumeLiters.toLocaleString("en-KE", { maximumFractionDigits: 2 })} L
                  </td>
                  <td className="py-3 px-3 text-right text-blue-800">
                    {grandTotals.totalPumpCostValueKes > 0 ? formatCurrency(grandTotals.totalPumpCostValueKes) : "—"}
                  </td>
                  <td className="py-3 px-3 text-right text-emerald-800">
                    {formatCurrency(grandTotals.totalPumpValueKes)}
                    {grandTotals.totalPumpProfitKes > 0 && (
                      <div className="text-[9.5px] text-indigo-700">+{formatCurrency(grandTotals.totalPumpProfitKes)}</div>
                    )}
                  </td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      ) : activeTab === "nozzles" ? (
        /* TAB 3: NOZZLE BALANCES, MOVEMENT & FULL HISTORY */
        <>
          <div className="px-4 py-2.5 bg-[#f8fbff] border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "all", label: "All Rows" },
                  { id: "live", label: "Live Shifts" },
                  { id: "moved", label: "With Movement" },
                  { id: "variance", label: "With Variance" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setNozzleFilter(f.id)
                    setNozzlePage(1)
                  }}
                  className={`px-2.5 py-1 rounded-full border text-[11px] font-bold transition ${
                    nozzleFilter === f.id
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-white text-slate-600 border-slate-200 hover:border-blue-300"
                  }`}
                >
                  {f.label}
                </button>
              ))}
              {selectedNozzleKey && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectNozzleKey(null)
                    setNozzlePage(1)
                  }}
                  className="px-2.5 py-1 rounded-full bg-blue-100 border border-blue-300 text-blue-800 text-[11px] font-extrabold hover:bg-blue-200 transition"
                >
                  Filtered Nozzle ×
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <label className="text-[11px] font-bold text-slate-500">Rows:</label>
              <select
                value={rowsPerPage}
                onChange={(e) => {
                  setRowsPerPage(Number(e.target.value))
                  setNozzlePage(1)
                }}
                className="px-2.5 py-1 rounded-full border border-slate-200 bg-white text-xs font-bold text-slate-700 outline-none"
              >
                <option value={15}>15</option>
                <option value={30}>30</option>
                <option value={60}>60</option>
                <option value={0}>All</option>
              </select>
            </div>
          </div>

          {pagedNozzleRows.length === 0 ? (
            <div className="py-16 text-center text-xs text-slate-400">
              No nozzle movement or history records match current filters
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-gradient-to-r from-[#eff6ff] via-white to-[#ecfdf5] border-b-2 border-slate-200 text-[10.5px] font-black uppercase text-slate-700">
                    <th className="py-2.5 px-3 text-left">Shift / Time</th>
                    <th className="py-2.5 px-2.5 text-left">Pump &amp; Nozzle</th>
                    <th className="py-2.5 px-2.5 text-left">Attendant</th>
                    <th className="py-2.5 px-2.5 text-right">Open Meter</th>
                    <th className="py-2.5 px-2.5 text-right">Volume Move (L)</th>
                    <th className="py-2.5 px-2.5 text-right">Actual Balance</th>
                    <th className="py-2.5 px-2.5 text-right">Value (KES)</th>
                    <th className="py-2.5 px-2.5 text-right">Var (L)</th>
                    <th className="py-2.5 px-2.5 text-center">Audit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedNozzleRows.map((nz) => (
                    <tr
                      key={nz.key}
                      className={nz.isClosed ? "hover:bg-blue-50/35" : "bg-emerald-50/25 hover:bg-emerald-50/50"}
                    >
                      <td className="py-2 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-black text-slate-900">#{nz.pumpShiftId}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase ${
                              nz.isClosed
                                ? "bg-slate-100 text-slate-600"
                                : "bg-emerald-100 text-emerald-800"
                            }`}
                          >
                            {nz.isClosed ? "Closed" : "Live"}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500">{fmtCompactDate(nz.timestamp)} · {fmtCompactTime(nz.timestamp)}</p>
                      </td>
                      <td className="py-2 px-2.5">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`w-5 h-5 rounded-full text-[10px] font-black text-white flex items-center justify-center shrink-0 ${
                              nz.nozzleLetter === "A" ? "bg-[#1e3a8a]" : "bg-[#059669]"
                            }`}
                          >
                            {nz.nozzleLetter}
                          </span>
                          <div className="min-w-0">
                            <p className="font-black text-slate-900 truncate max-w-[165px]">{nz.nozzleLabel}</p>
                            <p className="text-[10px] text-slate-500 truncate">
                              <span style={{ color: nz.fuelColor }} className="font-bold">
                                {nz.fuelName}
                              </span>{" "}
                              · {formatExactPrice(nz.exactFuelPrice)}/L
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-2 px-2.5 font-semibold text-slate-700 max-w-[130px] truncate">{nz.attendantName}</td>
                      <td className="py-2 px-2.5 text-right font-mono text-slate-700 whitespace-nowrap">
                        {nz.openingMeter.toLocaleString("en-KE", { maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono whitespace-nowrap">
                        <span className="inline-flex px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 font-black border border-blue-200/70">
                          +{nz.dispensedLiters.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} L
                        </span>
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono font-black text-slate-900 whitespace-nowrap">
                        {nz.actualClosingMeter.toLocaleString("en-KE", { maximumFractionDigits: 2 })} L
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono font-bold text-emerald-800 whitespace-nowrap">
                        {formatCurrency(nz.totalAmountKes)}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono whitespace-nowrap">
                        {Math.abs(nz.meterVarianceLiters) < 0.05 ? (
                          <span className="text-emerald-700 font-bold">0.00</span>
                        ) : (
                          <span className={`font-black ${nz.meterVarianceLiters < 0 ? "text-rose-700" : "text-amber-700"}`}>
                            {nz.meterVarianceLiters >= 0 ? "+" : ""}{nz.meterVarianceLiters.toFixed(2)} L
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-2.5 text-center whitespace-nowrap">
                        {nz.parentAudit ? (
                          <button
                            type="button"
                            onClick={() => nz.parentAudit && onInspectShift(nz.parentAudit)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-900 hover:bg-blue-700 text-white text-[10px] font-bold transition"
                          >
                            <Eye className="w-3 h-3" /> Audit
                          </button>
                        ) : (
                          <span className="text-[10px] font-bold text-emerald-700">Live</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-300 bg-gradient-to-r from-slate-100 via-blue-50/60 to-emerald-50/60 font-black font-mono text-xs text-slate-900">
                    <td colSpan={4} className="py-3 px-3 text-right uppercase text-[10.5px] text-slate-700">
                      Grand Total ({filteredNozzleHistory.length} Nozzle Records):
                    </td>
                    <td className="py-3 px-2.5 text-right text-blue-800">
                      +{nozzleTotals.dispensed.toLocaleString("en-KE", { maximumFractionDigits: 2 })} L
                    </td>
                    <td />
                    <td className="py-3 px-2.5 text-right text-emerald-800">{formatCurrency(nozzleTotals.sales)}</td>
                    <td className={`py-3 px-2.5 text-right ${Math.abs(nozzleTotals.variance) < 0.05 ? "text-emerald-700" : "text-rose-700"}`}>
                      {nozzleTotals.variance >= 0 ? "+" : ""}{nozzleTotals.variance.toFixed(2)} L
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}

          {filteredNozzleHistory.length > nozzleLimit && (
            <div className="px-5 py-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-[#f8faff]">
              <p className="text-xs font-semibold text-slate-500">
                Showing <span className="font-black text-slate-800">{(safeNozzlePage - 1) * nozzleLimit + 1}</span>–
                <span className="font-black text-slate-800">{Math.min(safeNozzlePage * nozzleLimit, filteredNozzleHistory.length)}</span> of{" "}
                <span className="font-black text-slate-800">{filteredNozzleHistory.length}</span> nozzle records
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safeNozzlePage <= 1}
                  onClick={() => setNozzlePage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-full border border-slate-200 bg-white disabled:opacity-40 hover:bg-slate-100 transition"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-3 text-xs font-black text-slate-700">
                  Page {safeNozzlePage} / {nozzleTotalPages}
                </span>
                <button
                  type="button"
                  disabled={safeNozzlePage >= nozzleTotalPages}
                  onClick={() => setNozzlePage((p) => Math.min(nozzleTotalPages, p + 1))}
                  className="p-1.5 rounded-full border border-slate-200 bg-white disabled:opacity-40 hover:bg-slate-100 transition"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </>
      ) : activeTab === "active_shifts" ? (
        /* TAB 2: ACTIVE LIVE SHIFTS MONITOR */
        <div className="overflow-x-auto">
          {activeShifts.length === 0 ? (
            <div className="py-16 text-center text-xs text-slate-400">No open pump shifts active right now</div>
          ) : (
            <table className="w-full min-w-[900px] text-xs">
              <thead>
                <tr className="bg-blue-50/70 border-b border-blue-100 text-[10.5px] font-black uppercase text-blue-900">
                  <th className="py-3 px-4 text-left">Shift</th>
                  <th className="py-3 px-4 text-left">Station / Pump / Fuel</th>
                  <th className="py-3 px-4 text-left">Attendant</th>
                  <th className="py-3 px-4 text-left">Opened</th>
                  <th className="py-3 px-4 text-right">Open Meter</th>
                  <th className="py-3 px-4 text-right">Open Dip</th>
                  <th className="py-3 px-4 text-right">Live POS Sold (L)</th>
                  <th className="py-3 px-4 text-right">Live POS Sales</th>
                  <th className="py-3 px-4 text-right">Est Auto Close Meter</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeShifts.map((sh) => {
                  const pump = normalizeJoin(sh.pump)
                  const station = normalizeJoin(sh.station)
                  const attendant = normalizeJoin(sh.attendant)
                  const fallbackPump = pumps.find((p) => p.pump_id === sh.pump_id)
                  const ftMeta = normalizeJoin(pump?.fuel_type) || fuelTypes.find((f) => f.fuel_type_id === fallbackPump?.fuel_type_id)
                  const agg = salesByShiftId.get(sh.pump_shift_id)
                  const posL = agg?.liters || 0
                  const autoClose = sh.opening_reading + posL
                  const shiftNozzles = activeNozzlesByShiftId.get(sh.pump_shift_id) || []
                  return (
                    <tr key={sh.pump_shift_id} className="hover:bg-blue-50/40">
                      <td className="py-3 px-4 font-mono font-black text-blue-700">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                          #{sh.pump_shift_id}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900">{pump?.pump_name || fallbackPump?.pump_name || `Pump #${sh.pump_id}`}</p>
                        <p className="text-[10.5px] text-slate-500">
                          {station?.station_name || "Station"} · {ftMeta?.fuel_name || "Fuel"}
                        </p>
                        {shiftNozzles.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {shiftNozzles.map((nz) => (
                              <span
                                key={nz.key}
                                className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold ${
                                  nz.nozzleLetter === "A"
                                    ? "bg-blue-50 text-blue-800 border border-blue-200/70"
                                    : "bg-emerald-50 text-emerald-800 border border-emerald-200/70"
                                }`}
                              >
                                {nz.nozzleLetter}: +{nz.dispensedLiters.toFixed(2)}L (Bal {nz.actualClosingMeter.toLocaleString("en-KE", { maximumFractionDigits: 2 })})
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-700">{attendant?.full_name || "—"}</td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{formatDateTime(sh.opening_time)}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-slate-800">
                        {shiftNozzles.length > 0 ? (
                          <div className="space-y-0.5 text-[10.5px]">
                            {shiftNozzles.map((nz) => (
                              <div key={nz.key}>
                                {nz.nozzleLetter}: {nz.openingMeter.toLocaleString("en-KE", { maximumFractionDigits: 2 })} L
                              </div>
                            ))}
                          </div>
                        ) : (
                          `${sh.opening_reading.toLocaleString()} L`
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-emerald-700 font-bold">
                        {sh.opening_dipstick_reading ? `${sh.opening_dipstick_reading.toLocaleString()} L` : "—"}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-black text-blue-700">
                        {posL.toFixed(2)} L ({agg?.count || 0} tx)
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-black text-emerald-700">
                        {formatCurrency(agg?.amount || 0)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-black text-slate-900">
                        {shiftNozzles.length > 0 ? (
                          <div className="space-y-0.5 text-[10.5px]">
                            {shiftNozzles.map((nz) => (
                              <div key={nz.key}>
                                {nz.nozzleLetter}: {nz.actualClosingMeter.toLocaleString("en-KE", { maximumFractionDigits: 2 })} L
                              </div>
                            ))}
                          </div>
                        ) : (
                          `${autoClose.toLocaleString("en-KE", { maximumFractionDigits: 2 })} L`
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-300 bg-gradient-to-r from-slate-100 via-blue-50/60 to-emerald-50/60 font-black font-mono text-xs text-slate-900">
                  <td colSpan={6} className="py-3 px-4 text-right uppercase text-[10.5px] text-slate-700">
                    Active Live Totals ({activeShifts.length} Shifts):
                  </td>
                  <td className="py-3 px-4 text-right text-blue-800">
                    {activeShiftTotals.posL.toFixed(2)} L
                  </td>
                  <td className="py-3 px-4 text-right text-emerald-800">
                    {formatCurrency(activeShiftTotals.posSales)}
                  </td>
                  <td className="py-3 px-4 text-right text-indigo-800">
                    Move {activeShiftTotals.nozzleMoveL.toFixed(2)} L
                  </td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      ) : activeTab === "refills" ? (
        /* TAB 5: TANKER DELIVERIES LEDGER */
        <div className="overflow-x-auto">
          {refills.length === 0 ? (
            <div className="py-16 text-center text-xs text-slate-400">No tanker deliveries match active filters</div>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-teal-50/70 border-b border-teal-100 text-[10.5px] font-black uppercase text-teal-900">
                  <th className="py-3 px-4 text-left">Refill Code</th>
                  <th className="py-3 px-4 text-left">Delivery Date</th>
                  <th className="py-3 px-4 text-left">Station</th>
                  <th className="py-3 px-4 text-left">Fuel Grade</th>
                  <th className="py-3 px-4 text-left">Supplier / DN</th>
                  <th className="py-3 px-4 text-right">Volume (L)</th>
                  <th className="py-3 px-4 text-right">Exact Cost/L</th>
                  <th className="py-3 px-4 text-right">Total Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {refills.slice(0, 100).map((rf) => {
                  const st = normalizeJoin(rf.station)
                  const ft = normalizeJoin(rf.fuel_type)
                  return (
                    <tr key={rf.refill_id} className="hover:bg-teal-50/35">
                      <td className="py-3 px-4 font-mono font-black text-teal-700">{rf.refill_code}</td>
                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">{formatDateTime(rf.delivery_date)}</td>
                      <td className="py-3 px-4 font-semibold text-slate-800">{st?.station_name || "—"}</td>
                      <td className="py-3 px-4 font-bold text-slate-700">{ft?.fuel_name || "—"}</td>
                      <td className="py-3 px-4 text-slate-600">
                        {rf.supplier_name || "—"} {rf.delivery_note_no ? `(${rf.delivery_note_no})` : ""}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-black text-teal-700">
                        +{Number(rf.quantity_liters || 0).toLocaleString()} L
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-700">
                        {rf.cost_per_liter ? formatExactPrice(rf.cost_per_liter) : "—"}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                        {rf.total_cost ? formatCurrency(rf.total_cost) : "—"}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-300 bg-gradient-to-r from-slate-100 via-teal-50/60 to-emerald-50/60 font-black font-mono text-xs text-slate-900">
                  <td colSpan={5} className="py-3 px-4 text-right uppercase text-[10.5px] text-slate-700">
                    Deliveries Grand Total ({refills.length} Refills):
                  </td>
                  <td className="py-3 px-4 text-right text-teal-800">
                    +{refillTotals.liters.toLocaleString("en-KE", { maximumFractionDigits: 1 })} L
                  </td>
                  <td />
                  <td className="py-3 px-4 text-right text-emerald-800">
                    {refillTotals.cost > 0 ? formatCurrency(refillTotals.cost) : "—"}
                  </td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      ) : (
        /* TAB 6: PHYSICAL DIPSTICK READINGS LOG */
        <div className="overflow-x-auto">
          {dipReadings.length === 0 ? (
            <div className="py-16 text-center text-xs text-slate-400">No physical dipstick logs match active filters</div>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-emerald-50/70 border-b border-emerald-100 text-[10.5px] font-black uppercase text-emerald-900">
                  <th className="py-3 px-4 text-left">Timestamp</th>
                  <th className="py-3 px-4 text-left">Station</th>
                  <th className="py-3 px-4 text-left">Fuel Grade</th>
                  <th className="py-3 px-4 text-left">Reading Type</th>
                  <th className="py-3 px-4 text-right">Dip Level (L)</th>
                  <th className="py-3 px-4 text-right">Exact Asset Value</th>
                  <th className="py-3 px-4 text-left">Operator Audit Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dipReadings.slice(0, 120).map((d) => {
                  const st = normalizeJoin(d.station)
                  const ft = normalizeJoin(d.fuel_type)
                  const rate = Number(ft?.price_per_liter || 0)
                  const val = rate > 0 ? Number(d.reading_liters || 0) * rate : 0
                  const rType = (d.reading_type || "manual").toLowerCase()
                  const badgeCls = rType.includes("refill")
                    ? "bg-teal-100 text-teal-800"
                    : rType.includes("open")
                    ? "bg-blue-100 text-blue-800"
                    : rType.includes("close")
                    ? "bg-rose-100 text-rose-800"
                    : "bg-emerald-100 text-emerald-800"
                  return (
                    <tr key={d.dip_reading_id} className="hover:bg-emerald-50/30">
                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">{formatDateTime(d.created_at)}</td>
                      <td className="py-3 px-4 font-semibold text-slate-800">{st?.station_name || "—"}</td>
                      <td className="py-3 px-4 font-bold text-slate-700">{ft?.fuel_name || "—"}</td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${badgeCls}`}>
                          {rType.replace("_", " ")}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-black text-emerald-800">
                        {Number(d.reading_liters || 0).toLocaleString("en-KE", { maximumFractionDigits: 2 })} L
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                        {val > 0 ? formatCurrency(val) : "—"}
                      </td>
                      <td className="py-3 px-4 text-slate-600 max-w-sm truncate" title={d.notes || ""}>
                        {d.notes || "—"}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-300 bg-gradient-to-r from-slate-100 via-emerald-50/60 to-blue-50/60 font-black font-mono text-xs text-slate-900">
                  <td colSpan={4} className="py-3 px-4 text-right uppercase text-[10.5px] text-slate-700">
                    Logged Dips Summary ({dipReadings.length} Readings):
                  </td>
                  <td className="py-3 px-4 text-right text-emerald-800">
                    {dipTotals.liters.toLocaleString("en-KE", { maximumFractionDigits: 1 })} L
                  </td>
                  <td className="py-3 px-4 text-right text-slate-900">
                    {dipTotals.value > 0 ? formatCurrency(dipTotals.value) : "—"}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      )}
    </div>
  )
}
