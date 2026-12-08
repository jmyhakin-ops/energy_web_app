"use client"

import React, { useMemo, useState } from "react"
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Download,
  Eye,
  FileSpreadsheet,
  Fuel,
  Search,
  Table2,
  UserCheck,
} from "lucide-react"
import { formatCurrency, formatDate, formatExactPrice } from "@/lib/utils"
import type { EnrichedPump } from "./pump-intelligence"
import { HEALTH_BADGE_MAP } from "./pump-visuals"

type ColumnGroup = "all" | "stock" | "revenue" | "shifts"
type SortField =
  | "pump"
  | "station"
  | "purchased"
  | "sold"
  | "available"
  | "variance"
  | "mpesa"
  | "revenue"
  | "health"

function fmtL(v: number): string {
  if (!Number.isFinite(v)) return "0 L"
  if (Math.abs(v) >= 1000) return `${Math.round(v).toLocaleString()} L`
  return `${v.toFixed(1)} L`
}

/**
 * High-density multi-column forecourt nozzle telemetry, stock, tender & calibration grid.
 */
export function StationPumpsMassiveDataGrid({
  pumps,
  onInspectPump,
  onExportExcel,
  onExportCsv,
}: {
  pumps: EnrichedPump[]
  onInspectPump: (pump: EnrichedPump) => void
  onExportExcel: () => void
  onExportCsv: () => void
}) {
  const [group, setGroup] = useState<ColumnGroup>("all")
  const [quickFilter, setQuickFilter] = useState("")
  const [sortField, setSortField] = useState<SortField>("revenue")
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc")

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"))
    } else {
      setSortField(field)
      setSortDir("desc")
    }
  }

  const rows = useMemo(() => {
    const q = quickFilter.trim().toLowerCase()
    const filtered = q
      ? pumps.filter(
          (p) =>
            p.pump_name.toLowerCase().includes(q) ||
            p.pump_code.toLowerCase().includes(q) ||
            p.stationName.toLowerCase().includes(q) ||
            p.fuelName.toLowerCase().includes(q) ||
            (p.activeAttendantName || "").toLowerCase().includes(q) ||
            (p.lastAttendantName || "").toLowerCase().includes(q)
        )
      : pumps

    return [...filtered].sort((a, b) => {
      const mul = sortDir === "asc" ? 1 : -1
      switch (sortField) {
        case "pump":
          return a.pump_name.localeCompare(b.pump_name) * mul
        case "station":
          return a.stationName.localeCompare(b.stationName) * mul
        case "purchased":
          return (a.purchasedLiters - b.purchasedLiters) * mul
        case "sold":
          return (a.soldLiters - b.soldLiters) * mul
        case "available":
          return (a.availableLiters - b.availableLiters) * mul
        case "variance":
          return (Math.abs(a.meterVsPosVarianceLiters) - Math.abs(b.meterVsPosVarianceLiters)) * mul
        case "mpesa":
          return (a.mpesaKes - b.mpesaKes) * mul
        case "health":
          return a.healthStatus.localeCompare(b.healthStatus) * mul
        default:
          return (a.revenueKes - b.revenueKes) * mul
      }
    })
  }, [pumps, quickFilter, sortField, sortDir])

  const totals = useMemo(
    () => ({
      purchased: rows.reduce((s, p) => s + p.purchasedLiters, 0),
      sold: rows.reduce((s, p) => s + p.soldLiters, 0),
      available: rows.reduce((s, p) => s + p.availableLiters, 0),
      variance: rows.reduce((s, p) => s + p.meterVsPosVarianceLiters, 0),
      mpesa: rows.reduce((s, p) => s + p.mpesaKes, 0),
      cash: rows.reduce((s, p) => s + p.cashKes, 0),
      credit: rows.reduce((s, p) => s + p.creditKes, 0),
      revenue: rows.reduce((s, p) => s + p.revenueKes, 0),
      txCount: rows.reduce((s, p) => s + p.validTxCount, 0),
    }),
    [rows]
  )

  const showStock = group === "all" || group === "stock"
  const showRevenue = group === "all" || group === "revenue"
  const showShifts = group === "all" || group === "shifts"

  const renderSortIcon = (f: SortField) => {
    if (sortField !== f) return <ArrowUpDown className="w-3 h-3 opacity-45" />
    return sortDir === "asc" ? <ArrowUp className="w-3 h-3 text-blue-600" /> : <ArrowDown className="w-3 h-3 text-blue-600" />
  }

  return (
    <div className="bg-white/95 backdrop-blur-xl rounded-[26px] border border-white shadow-[0_8px_32px_rgba(15,40,95,0.07)] overflow-hidden">
      {/* Toolbar Header */}
      <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-slate-900 via-blue-700 to-emerald-600 text-white flex items-center justify-center shadow-sm">
            <Table2 className="w-5 h-5 text-emerald-300" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-black text-slate-900">
              Multi-Station Pump Hardware &amp; Stock Telemetry Grid
            </h3>
            <p className="text-xs text-slate-500">
              {rows.length} dispensers · Click any row to open full sales, refill deliveries &amp; shift meter audit
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Column Group Tabs */}
          <div className="flex items-center gap-1 bg-[#f4f7fc] p-1 rounded-full border border-slate-200/80">
            {[
              { id: "all" as const, label: "All Columns" },
              { id: "stock" as const, label: "Stock & Dips" },
              { id: "revenue" as const, label: "Revenue & Channels" },
              { id: "shifts" as const, label: "Shifts & Variance" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setGroup(t.id)}
                className={`px-3 py-1 rounded-full text-[11px] font-bold transition ${
                  group === t.id ? "bg-slate-900 text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={quickFilter}
              onChange={(e) => setQuickFilter(e.target.value)}
              placeholder="Filter nozzle or attendant..."
              className="pl-8 pr-3 py-1.5 rounded-full bg-[#f8fbff] border border-slate-200 text-xs font-medium outline-none focus:border-blue-500 w-44"
            />
          </div>

          <button
            type="button"
            onClick={onExportExcel}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold transition"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
          </button>
          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold transition"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
        </div>
      </div>

      {/* Massive Horizontal Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse min-w-[980px]">
          <thead className="bg-[#f4f7fc] text-slate-600 font-extrabold uppercase text-[10px] tracking-wider border-b border-slate-200">
            <tr>
              <th className="sticky left-0 z-20 bg-[#f4f7fc] px-4 py-3 text-left border-r border-slate-200/70">
                <button type="button" onClick={() => toggleSort("pump")} className="inline-flex items-center gap-1">
                  Pump / Nozzle {renderSortIcon("pump")}
                </button>
              </th>
              <th className="px-3.5 py-3 text-left">
                <button type="button" onClick={() => toggleSort("station")} className="inline-flex items-center gap-1">
                  Station {renderSortIcon("station")}
                </button>
              </th>
              <th className="px-3.5 py-3 text-left">Grade &amp; Unit Price</th>

              {showShifts && (
                <>
                  <th className="px-3.5 py-3 text-left">Shift &amp; Attendant</th>
                  <th className="px-3.5 py-3 text-right">
                    <button type="button" onClick={() => toggleSort("variance")} className="inline-flex items-center gap-1 ml-auto">
                      Meter Var {renderSortIcon("variance")}
                    </button>
                  </th>
                </>
              )}

              {showStock && (
                <>
                  <th className="px-3.5 py-3 text-right">
                    <button type="button" onClick={() => toggleSort("purchased")} className="inline-flex items-center gap-1 ml-auto">
                      Refilled (In) {renderSortIcon("purchased")}
                    </button>
                  </th>
                  <th className="px-3.5 py-3 text-right">
                    <button type="button" onClick={() => toggleSort("sold")} className="inline-flex items-center gap-1 ml-auto">
                      Dispensed {renderSortIcon("sold")}
                    </button>
                  </th>
                  <th className="px-3.5 py-3 text-right">
                    <button type="button" onClick={() => toggleSort("available")} className="inline-flex items-center gap-1 ml-auto">
                      Available {renderSortIcon("available")}
                    </button>
                  </th>
                  <th className="px-3.5 py-3 text-right">Tank Dip</th>
                </>
              )}

              {showRevenue && (
                <>
                  <th className="px-3.5 py-3 text-right">
                    <button type="button" onClick={() => toggleSort("mpesa")} className="inline-flex items-center gap-1 ml-auto">
                      M-Pesa {renderSortIcon("mpesa")}
                    </button>
                  </th>
                  <th className="px-3.5 py-3 text-right">Cash</th>
                  <th className="px-3.5 py-3 text-right">Credit</th>
                  <th className="px-3.5 py-3 text-right">
                    <button type="button" onClick={() => toggleSort("revenue")} className="inline-flex items-center gap-1 ml-auto">
                      Total Revenue {renderSortIcon("revenue")}
                    </button>
                  </th>
                </>
              )}

              <th className="px-3.5 py-3 text-center">
                <button type="button" onClick={() => toggleSort("health")} className="inline-flex items-center gap-1 mx-auto">
                  Health {renderSortIcon("health")}
                </button>
              </th>
              <th className="px-3.5 py-3 text-center">Inspect</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={15} className="px-4 py-12 text-center text-slate-400 font-medium">
                  No pumps match active filters
                </td>
              </tr>
            ) : (
              rows.map((p) => {
                const hb = HEALTH_BADGE_MAP[p.healthStatus]
                const varAlert = Math.abs(p.meterVsPosVarianceLiters) > 25

                return (
                  <tr
                    key={p.pump_id}
                    onClick={() => onInspectPump(p)}
                    className="group cursor-pointer hover:bg-blue-50/50 transition-colors"
                  >
                    <td className="sticky left-0 z-10 bg-white group-hover:bg-[#f1f6ff] px-4 py-3 border-r border-slate-100">
                      <div className="flex items-center gap-2.5">
                        <div
                          className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                          style={{ backgroundColor: `${p.fuelColor}20` }}
                        >
                          <Fuel className="w-4 h-4" style={{ color: p.fuelColor }} />
                        </div>
                        <div>
                          <p className="font-black text-slate-900">{p.pump_name}</p>
                          <p className="text-[10px] font-mono text-slate-400">
                            {p.pump_code} · {p.validTxCount} tx
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="px-3.5 py-3">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            p.stationOnline ? "bg-emerald-500" : "bg-slate-300"
                          }`}
                        />
                        <div>
                          <p className="font-bold text-slate-800">{p.stationName}</p>
                          <p className="text-[10px] text-slate-400">{p.stationCode}</p>
                        </div>
                      </div>
                    </td>

                    <td className="px-3.5 py-3">
                      <span
                        className="inline-block px-2 py-0.5 rounded-full text-[10.5px] font-bold"
                        style={{ backgroundColor: `${p.fuelColor}18`, color: p.fuelColor }}
                      >
                        {p.fuelName}
                      </span>
                      <p className="text-[10.5px] font-mono font-bold text-slate-600 mt-0.5">
                        {p.pricePerLiter > 0 ? `${formatExactPrice(p.pricePerLiter)}/L` : "—"}
                      </p>
                    </td>

                    {showShifts && (
                      <>
                        <td className="px-3.5 py-3">
                          {p.hasOpenShift ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                              <UserCheck className="w-3 h-3" /> {p.activeAttendantName}
                            </span>
                          ) : (
                            <span className="text-slate-500 font-medium">
                              {p.lastAttendantName ? `Last: ${p.lastAttendantName}` : "Idle"}
                            </span>
                          )}
                          <p className="text-[10px] text-slate-400 mt-0.5">{p.shiftCount} shifts</p>
                        </td>
                        <td className="px-3.5 py-3 text-right font-mono">
                          {p.meterDispensedLiters > 0 ? (
                            <span
                              className={`font-bold ${
                                varAlert ? "text-purple-700" : "text-slate-700"
                              }`}
                            >
                              {p.meterVsPosVarianceLiters >= 0 ? "+" : ""}
                              {p.meterVsPosVarianceLiters.toFixed(1)} L
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      </>
                    )}

                    {showStock && (
                      <>
                        <td className="px-3.5 py-3 text-right font-mono">
                          <span className="font-bold text-blue-700">{fmtL(p.purchasedLiters)}</span>
                          {p.lastRefillDate && (
                            <p className="text-[10px] text-slate-400 font-sans">
                              {formatDate(p.lastRefillDate)}
                            </p>
                          )}
                        </td>
                        <td className="px-3.5 py-3 text-right font-mono font-bold text-amber-700">
                          {fmtL(p.soldLiters)}
                        </td>
                        <td className="px-3.5 py-3 text-right font-mono">
                          <span
                            className={`font-black ${
                              p.availablePct > 35
                                ? "text-emerald-700"
                                : p.availablePct > 15
                                ? "text-amber-700"
                                : "text-rose-700"
                            }`}
                          >
                            {fmtL(p.availableLiters)}
                          </span>
                          <p className="text-[10px] text-slate-400">
                            {p.availablePct.toFixed(0)}%
                            {p.daysCover !== null ? ` · ${p.daysCover.toFixed(1)}d` : ""}
                          </p>
                        </td>
                        <td className="px-3.5 py-3 text-right font-mono text-cyan-700 font-bold">
                          {p.tankDipLiters !== null ? fmtL(p.tankDipLiters) : "—"}
                        </td>
                      </>
                    )}

                    {showRevenue && (
                      <>
                        <td className="px-3.5 py-3 text-right font-mono font-semibold text-teal-700">
                          {formatCurrency(p.mpesaKes)}
                        </td>
                        <td className="px-3.5 py-3 text-right font-mono font-semibold text-amber-700">
                          {formatCurrency(p.cashKes)}
                        </td>
                        <td className="px-3.5 py-3 text-right font-mono font-semibold text-indigo-700">
                          {formatCurrency(p.creditKes)}
                        </td>
                        <td className="px-3.5 py-3 text-right font-mono">
                          <span className="font-black text-slate-900">{formatCurrency(p.revenueKes)}</span>
                          <p className="text-[10px] text-slate-400">{p.revenueSharePct.toFixed(1)}% share</p>
                        </td>
                      </>
                    )}

                    <td className="px-3.5 py-3 text-center">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold ${hb.badgeCls}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${hb.dotCls}`} />
                        {hb.label}
                      </span>
                    </td>

                    <td className="px-3.5 py-3 text-center" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => onInspectPump(p)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-blue-700 text-white text-[10.5px] font-bold transition"
                      >
                        <Eye className="w-3 h-3" /> View
                      </button>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>

          {/* Network Summary Footer */}
          {rows.length > 0 && (
            <tfoot className="bg-[#f4f8ff] border-t-2 border-slate-200 font-black text-xs text-slate-900">
              <tr>
                <td className="sticky left-0 z-10 bg-[#f4f8ff] px-4 py-3 border-r border-slate-200/70">
                  TOTAL ({rows.length} PUMPS)
                </td>
                <td className="px-3.5 py-3 text-slate-500 font-semibold">{totals.txCount} valid tx</td>
                <td className="px-3.5 py-3" />

                {showShifts && (
                  <>
                    <td className="px-3.5 py-3 text-emerald-700">
                      {rows.filter((r) => r.hasOpenShift).length} live open
                    </td>
                    <td className="px-3.5 py-3 text-right font-mono">
                      {totals.variance >= 0 ? "+" : ""}
                      {totals.variance.toFixed(1)} L
                    </td>
                  </>
                )}

                {showStock && (
                  <>
                    <td className="px-3.5 py-3 text-right font-mono text-blue-800">{fmtL(totals.purchased)}</td>
                    <td className="px-3.5 py-3 text-right font-mono text-amber-800">{fmtL(totals.sold)}</td>
                    <td className="px-3.5 py-3 text-right font-mono text-emerald-800">{fmtL(totals.available)}</td>
                    <td className="px-3.5 py-3" />
                  </>
                )}

                {showRevenue && (
                  <>
                    <td className="px-3.5 py-3 text-right font-mono text-teal-800">{formatCurrency(totals.mpesa)}</td>
                    <td className="px-3.5 py-3 text-right font-mono text-amber-800">{formatCurrency(totals.cash)}</td>
                    <td className="px-3.5 py-3 text-right font-mono text-indigo-800">{formatCurrency(totals.credit)}</td>
                    <td className="px-3.5 py-3 text-right font-mono text-slate-950">{formatCurrency(totals.revenue)}</td>
                  </>
                )}

                <td colSpan={2} className="px-3.5 py-3 text-center text-[10px] text-slate-500 font-semibold">
                  Click any row for telemetry
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  )
}
