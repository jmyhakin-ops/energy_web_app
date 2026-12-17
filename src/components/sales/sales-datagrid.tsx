"use client"

import React, { useMemo, useState } from "react"
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Droplets,
  Eye,
  Loader2,
  Printer,
  Receipt,
  Wallet,
} from "lucide-react"
import { formatCurrency, formatExactPrice } from "@/lib/utils"
import {
  PAYMENT_BADGE_MAP,
  type EnrichedSale,
} from "./sales-intelligence"
import type { TenderFilterKey } from "./sales-visuals"

export type SalesZone = "all" | "forecourt" | "payments" | "audit"
export type SalesSortKey =
  | "date"
  | "receipt"
  | "station"
  | "pump"
  | "liters"
  | "amount"
  | "payment"
  | "attendant"

export function SalesMassiveDataGrid({
  loading,
  rows,
  allRowsInWindowCount,
  tenderCounts,
  activeTender,
  onSelectTender,
  onInspectSale,
  onPrintThermalSale,
}: {
  loading: boolean
  rows: EnrichedSale[]
  allRowsInWindowCount: number
  tenderCounts: {
    mpesa: number
    cash: number
    credit: number
    failed: number
    pending: number
  }
  activeTender: TenderFilterKey
  onSelectTender: (k: TenderFilterKey) => void
  onInspectSale: (s: EnrichedSale) => void
  onPrintThermalSale: (s: EnrichedSale) => void
}) {
  const [zone, setZone] = useState<SalesZone>("all")
  const [compact, setCompact] = useState(false)
  const [sortKey, setSortKey] = useState<SalesSortKey>("date")
  const [sortAsc, setSortAsc] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(15)

  const handleSort = (k: SalesSortKey) => {
    if (sortKey === k) setSortAsc((v) => !v)
    else {
      setSortKey(k)
      setSortAsc(k === "receipt" || k === "station" || k === "pump" || k === "attendant")
    }
    setPage(1)
  }

  const sortedRows = useMemo(() => {
    return [...rows].sort((a, b) => {
      let cmp = 0
      switch (sortKey) {
        case "receipt":
          cmp = a.receiptNo.localeCompare(b.receiptNo)
          break
        case "station":
          cmp = a.stationName.localeCompare(b.stationName)
          break
        case "pump":
          cmp = a.pumpName.localeCompare(b.pumpName)
          break
        case "liters":
          cmp = a.litersSold - b.litersSold
          break
        case "amount":
          cmp = a.amountKes - b.amountKes
          break
        case "payment":
          cmp = a.paymentType.localeCompare(b.paymentType)
          break
        case "attendant":
          cmp = a.attendantName.localeCompare(b.attendantName)
          break
        default:
          cmp = a.timestampMs - b.timestampMs
      }
      return sortAsc ? cmp : -cmp
    })
  }, [rows, sortKey, sortAsc])

  const effectiveLimit = pageSize <= 0 ? Math.max(1, sortedRows.length) : pageSize
  const totalPages = Math.max(1, Math.ceil(sortedRows.length / effectiveLimit))
  const safePage = Math.min(page, totalPages)
  const pagedRows = useMemo(() => {
    const start = (safePage - 1) * effectiveLimit
    return sortedRows.slice(start, start + effectiveLimit)
  }, [sortedRows, safePage, effectiveLimit])

  const validTotals = useMemo(() => {
    return rows.reduce(
      (acc, r) => {
        if (!r.isValidSale) return acc
        acc.count += 1
        acc.amount += r.amountKes
        acc.liters += r.litersSold
        if (r.paymentType === "mpesa_success") acc.mpesa += r.amountKes
        else if (r.paymentType === "cash") acc.cash += r.amountKes
        else if (r.paymentType === "credit") acc.credit += r.amountKes
        return acc
      },
      { count: 0, amount: 0, liters: 0, mpesa: 0, cash: 0, credit: 0 }
    )
  }, [rows])

  const showForecourt = zone === "all" || zone === "forecourt"
  const showPayments = zone === "all" || zone === "payments"
  const showAudit = zone === "all" || zone === "audit"
  const pad = compact ? "py-2 px-2.5" : "py-3 px-3"

  return (
    <div className="bg-white/95 backdrop-blur-xl rounded-[26px] border border-white shadow-[0_8px_36px_rgba(12,35,90,0.08)] overflow-hidden">
      {/* Toolbar */}
      <div className="p-4 sm:p-5 border-b border-slate-100 bg-gradient-to-r from-[#f8faff] via-white to-[#ecfdf5]/70 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-xl text-white flex items-center justify-center shadow-sm"
              style={{ background: "linear-gradient(135deg, #071b45 0%, #2563eb 55%, #10b981 100%)" }}
            >
              <Wallet className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                Transactions &amp; POS Settlement DataGrid
                <span className="px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[10.5px] font-mono">
                  {rows.length} rows
                </span>
              </h3>
              <p className="text-[11px] text-slate-500">
                Color-coded by tender channel, fuel grade &amp; verification status · Click Receipt or Inspect for details
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[#f1f5ff] border border-blue-200/70">
              <Columns3 className="w-3.5 h-3.5 text-blue-600 ml-2 mr-0.5" />
              {(
                [
                  { id: "all", label: "All Zones" },
                  { id: "forecourt", label: "Forecourt & Fuel" },
                  { id: "payments", label: "M-Pesa & Tenders" },
                  { id: "audit", label: "Staff & Shift" },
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
              className="px-3 py-1.5 rounded-full border border-slate-200 bg-white text-[11px] font-bold text-slate-700 hover:border-blue-300 transition"
            >
              {compact ? "Comfortable" : "Compact"}
            </button>
          </div>
        </div>

        {/* Tender Quick Pills & Page Size */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: `All (${allRowsInWindowCount})`, activeCls: "bg-slate-900 text-white border-slate-900" },
                { id: "mpesa_success", label: `M-Pesa (${tenderCounts.mpesa})`, activeCls: "bg-emerald-600 text-white border-emerald-600" },
                { id: "cash", label: `Cash (${tenderCounts.cash})`, activeCls: "bg-amber-600 text-white border-amber-600" },
                { id: "credit", label: `Credit (${tenderCounts.credit})`, activeCls: "bg-purple-600 text-white border-purple-600" },
                { id: "failed", label: `Cancelled/Failed (${tenderCounts.failed})`, activeCls: "bg-rose-600 text-white border-rose-600" },
                { id: "mpesa_pending", label: `Pending (${tenderCounts.pending})`, activeCls: "bg-yellow-500 text-slate-950 border-yellow-500" },
              ] as const
            ).map((pill) => {
              const isAct = activeTender === pill.id
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => {
                    onSelectTender(pill.id)
                    setPage(1)
                  }}
                  className={`px-2.5 py-1 rounded-full border text-[11px] font-bold transition ${
                    isAct
                      ? pill.activeCls
                      : "bg-white text-slate-600 border-slate-200 hover:border-blue-300"
                  }`}
                >
                  {pill.label}
                </button>
              )
            })}
          </div>

          <div className="flex items-center gap-2">
            <label className="text-[11px] font-bold text-slate-500">Rows:</label>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value))
                setPage(1)
              }}
              className="px-2.5 py-1 rounded-full border border-slate-200 bg-white text-xs font-bold text-slate-700 outline-none"
            >
              <option value={15}>15</option>
              <option value={30}>30</option>
              <option value={60}>60</option>
              <option value={100}>100</option>
              <option value={0}>All</option>
            </select>
          </div>
        </div>
      </div>

      {/* Data Table */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-24 gap-3">
          <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
          <p className="text-xs font-semibold text-slate-500">Loading POS transactions, M-Pesa receipts, and shift mappings...</p>
        </div>
      ) : pagedRows.length === 0 ? (
        <div className="text-center py-20 px-4">
          <Wallet className="w-12 h-12 mx-auto text-slate-300 mb-3" />
          <p className="text-sm font-bold text-slate-600">No transactions match current filters</p>
          <p className="text-xs text-slate-400 mt-1">Adjust date window, station, pump, attendant, or tender chip above</p>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1260px] text-xs border-collapse">
              <thead>
                {/* Dual-Tier Colorful Zone Banner */}
                <tr className="text-[10px] font-black uppercase tracking-wider text-white">
                  <th colSpan={2} className="py-2 px-3 text-left bg-slate-900 border-r border-white/15">
                    Receipt &amp; Time
                  </th>
                  {showForecourt && (
                    <th colSpan={4} className="py-2 px-3 text-center bg-gradient-to-r from-blue-700 to-cyan-600 border-r border-white/15">
                      Forecourt, Fuel Grade, Unrounded Rate &amp; Liters
                    </th>
                  )}
                  {showPayments && (
                    <th colSpan={4} className="py-2 px-3 text-center bg-gradient-to-r from-emerald-700 via-teal-600 to-indigo-700 border-r border-white/15">
                      Amount &amp; Payment Verification Trace
                    </th>
                  )}
                  {showAudit && (
                    <th colSpan={3} className="py-2 px-3 text-center bg-gradient-to-r from-purple-700 to-rose-600">
                      Staff, Shift &amp; Receipt View
                    </th>
                  )}
                </tr>

                <tr className="bg-slate-50/95 border-b-2 border-slate-200 text-[10.5px] font-extrabold text-slate-600 uppercase">
                  <th className="py-2.5 px-3 text-left">
                    <button type="button" onClick={() => handleSort("receipt")} className="inline-flex items-center gap-1 hover:text-blue-700">
                      Receipt No <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3 text-left border-r border-slate-200/80">
                    <button type="button" onClick={() => handleSort("date")} className="inline-flex items-center gap-1 hover:text-blue-700">
                      Date / Time <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>

                  {showForecourt && (
                    <>
                      <th className="py-2.5 px-2.5 text-left bg-blue-50/40">
                        <button type="button" onClick={() => handleSort("station")} className="inline-flex items-center gap-1 hover:text-blue-700">
                          Station <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-2.5 px-2.5 text-left bg-blue-50/40">
                        <button type="button" onClick={() => handleSort("pump")} className="inline-flex items-center gap-1 hover:text-blue-700">
                          Pump &amp; Fuel Grade <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-2.5 px-2.5 text-right bg-cyan-50/40">Unit Rate</th>
                      <th className="py-2.5 px-2.5 text-right bg-cyan-50/50 border-r border-slate-200/80">
                        <button type="button" onClick={() => handleSort("liters")} className="inline-flex items-center gap-1 hover:text-cyan-700">
                          Liters Sold <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                    </>
                  )}

                  {showPayments && (
                    <>
                      <th className="py-2.5 px-2.5 text-right bg-emerald-50/40">
                        <button type="button" onClick={() => handleSort("amount")} className="inline-flex items-center gap-1 hover:text-emerald-700">
                          Amount (KES) <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-2.5 px-2.5 text-center bg-emerald-50/40">
                        <button type="button" onClick={() => handleSort("payment")} className="inline-flex items-center gap-1 hover:text-emerald-700">
                          Settlement <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-2.5 px-2.5 text-left bg-indigo-50/40">Phone / Credit Account</th>
                      <th className="py-2.5 px-2.5 text-left bg-indigo-50/50 border-r border-slate-200/80">M-Pesa Code</th>
                    </>
                  )}

                  {showAudit && (
                    <>
                      <th className="py-2.5 px-2.5 text-left bg-purple-50/30">
                        <button type="button" onClick={() => handleSort("attendant")} className="inline-flex items-center gap-1 hover:text-purple-700">
                          Attendant <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-2.5 px-2.5 text-left bg-purple-50/30">Shift</th>
                      <th className="py-2.5 px-2.5 text-center bg-rose-50/30">Receipt</th>
                    </>
                  )}
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {pagedRows.map((row) => {
                  const s = row.raw
                  const badge = PAYMENT_BADGE_MAP[row.paymentType]
                  const isStrike = row.paymentType === "mpesa_cancelled" || row.paymentType === "mpesa_failed"
                  const isCredit = row.paymentType === "credit"

                  return (
                    <tr key={s.sale_id} className={`transition-colors ${badge.rowCls}`}>
                      {/* Receipt */}
                      <td className={`${pad} whitespace-nowrap`}>
                        <button
                          type="button"
                          onClick={() => onInspectSale(row)}
                          className="inline-flex items-center gap-1.5 font-mono font-black text-blue-700 hover:text-blue-900 hover:underline"
                        >
                          <Receipt className="w-3.5 h-3.5 text-blue-500" />
                          {row.receiptNo}
                        </button>
                      </td>

                      {/* Timestamp */}
                      <td className={`${pad} whitespace-nowrap border-r border-slate-100`}>
                        <p className="font-semibold text-slate-800">
                          {new Date(s.created_at).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" })}
                        </p>
                        <p className="text-[10px] font-mono text-slate-400">
                          {new Date(s.created_at).toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                        </p>
                      </td>

                      {showForecourt && (
                        <>
                          <td className={`${pad} bg-blue-50/10 whitespace-nowrap font-semibold text-slate-800`}>
                            {row.stationName}
                          </td>

                          <td className={`${pad} bg-blue-50/15`}>
                            <div className="flex flex-wrap items-center gap-1.5 min-w-[140px]">
                              <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-800 font-bold text-[11px]">
                                {row.pumpName}
                              </span>
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border text-[10px] font-bold"
                                style={{
                                  backgroundColor: `${row.fuelColor}15`,
                                  color: row.fuelColor,
                                  borderColor: `${row.fuelColor}40`,
                                }}
                              >
                                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: row.fuelColor }} />
                                {row.fuelName}
                              </span>
                            </div>
                          </td>

                          <td className={`${pad} text-right font-mono bg-cyan-50/15 text-slate-700 font-semibold whitespace-nowrap`}>
                            {row.exactRatePerLiter > 0 ? `${formatExactPrice(row.exactRatePerLiter)}/L` : "—"}
                          </td>

                          <td className={`${pad} text-right font-mono bg-cyan-50/25 border-r border-slate-100 whitespace-nowrap`}>
                            {row.isValidSale ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-xl bg-cyan-100/80 text-cyan-900 font-black">
                                <Droplets className="w-3 h-3 text-cyan-700" />
                                {row.litersSold.toFixed(2)} L
                              </span>
                            ) : (
                              <span className="text-slate-400 line-through">{row.litersSold.toFixed(2)} L</span>
                            )}
                          </td>
                        </>
                      )}

                      {showPayments && (
                        <>
                          <td className={`${pad} text-right font-mono bg-emerald-50/15 whitespace-nowrap`}>
                            <span
                              className={`text-sm font-black ${
                                isStrike ? "text-slate-400 line-through" : "text-slate-900"
                              }`}
                            >
                              {formatCurrency(row.amountKes)}
                            </span>
                          </td>

                          <td className={`${pad} text-center bg-emerald-50/20 whitespace-nowrap`}>
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10px] font-black ${badge.badgeCls}`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${badge.dotCls}`} />
                              {badge.shortLabel}
                            </span>
                          </td>

                          <td className={`${pad} bg-indigo-50/15 whitespace-nowrap`}>
                            {row.phoneOrCustomer ? (
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-lg font-mono text-[11px] font-bold ${
                                  isCredit ? "bg-purple-100 text-purple-800" : "bg-slate-100 text-slate-800"
                                }`}
                              >
                                {row.phoneOrCustomer}
                              </span>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>

                          <td className={`${pad} bg-indigo-50/20 border-r border-slate-100 whitespace-nowrap`}>
                            {row.mpesaCode && row.paymentType === "mpesa_success" ? (
                              <span className="px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 font-mono font-bold text-[11px]">
                                {row.mpesaCode}
                              </span>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                        </>
                      )}

                      {showAudit && (
                        <>
                          <td className={`${pad} bg-purple-50/15 whitespace-nowrap`}>
                            <div className="flex items-center gap-1.5">
                              <span className="w-6 h-6 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-white text-[10px] font-black flex items-center justify-center shrink-0">
                                {row.attendantName.charAt(0).toUpperCase()}
                              </span>
                              <span className="font-semibold text-slate-800">{row.attendantName}</span>
                            </div>
                          </td>

                          <td className={`${pad} bg-purple-50/20 whitespace-nowrap`}>
                            <span className="px-2 py-0.5 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-800 font-bold text-[10.5px]">
                              {row.shiftName} {s.pump_shift_id ? `#${s.pump_shift_id}` : ""}
                            </span>
                          </td>

                          <td className={`${pad} text-center bg-rose-50/10 whitespace-nowrap`}>
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onInspectSale(row)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-900 hover:bg-blue-700 text-white text-[10px] font-bold transition"
                                title="Inspect Transaction Receipt"
                              >
                                <Eye className="w-3 h-3" /> View
                              </button>
                              <button
                                type="button"
                                onClick={() => onPrintThermalSale(row)}
                                className="p-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white transition shadow-xs"
                                title="Quick Print 80mm Thermal Receipt (16% VAT Incl.)"
                              >
                                <Printer className="w-3 h-3" />
                              </button>
                            </div>
                          </td>
                        </>
                      )}
                    </tr>
                  )
                })}
              </tbody>

              {/* Colorful Valid Totals Footer */}
              <tfoot>
                <tr className="border-t-2 border-slate-300 bg-gradient-to-r from-slate-100 via-emerald-50/60 to-blue-50/70 font-black font-mono text-xs text-slate-900">
                  <td colSpan={2} className="py-3 px-3 text-right uppercase text-[10.5px] text-slate-600 border-r border-slate-200">
                    Valid Settled Totals ({validTotals.count}/{rows.length}):
                  </td>
                  {showForecourt && (
                    <>
                      <td colSpan={3} className="py-3 px-2.5 text-right text-slate-400">
                        Total Valid Fuel Volume:
                      </td>
                      <td className="py-3 px-2.5 text-right text-cyan-800 border-r border-slate-200">
                        {validTotals.liters.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} L
                      </td>
                    </>
                  )}
                  {showPayments && (
                    <>
                      <td className="py-3 px-2.5 text-right text-emerald-800">
                        {formatCurrency(validTotals.amount)}
                      </td>
                      <td colSpan={3} className="py-3 px-2.5 text-left text-[10.5px] font-bold border-r border-slate-200">
                        <span className="text-emerald-700 mr-3">M-Pesa: {formatCurrency(validTotals.mpesa)}</span>
                        <span className="text-amber-700 mr-3">Cash: {formatCurrency(validTotals.cash)}</span>
                        <span className="text-purple-700">Credit: {formatCurrency(validTotals.credit)}</span>
                      </td>
                    </>
                  )}
                  {showAudit && <td colSpan={3} />}
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Pagination */}
          {sortedRows.length > effectiveLimit && (
            <div className="px-5 py-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-[#f8faff]">
              <p className="text-xs font-semibold text-slate-500">
                Showing <span className="font-black text-slate-800">{(safePage - 1) * effectiveLimit + 1}</span>–
                <span className="font-black text-slate-800">{Math.min(safePage * effectiveLimit, sortedRows.length)}</span> of{" "}
                <span className="font-black text-slate-800">{sortedRows.length}</span> records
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
      )}
    </div>
  )
}
