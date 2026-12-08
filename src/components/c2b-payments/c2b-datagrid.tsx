"use client"

import React, { useMemo, useState } from "react"
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  Link2Off,
  Loader2,
  Receipt,
  Search,
  Smartphone,
} from "lucide-react"
import { toast } from "@/components/ui/toast"
import { formatCurrency, formatDateTime } from "@/lib/utils"
import type { EnrichedC2BTransaction } from "./c2b-intelligence"

export type C2BStatusTab = "all" | "unlinked" | "linked"
type SortField = "time" | "receipt" | "customer" | "amount" | "station" | "status"

export function C2BMassiveDataGrid({
  loading,
  items,
  statusTab,
  onStatusTabChange,
  unlinkedCount,
  linkedCount,
  onInspectTxn,
  onExportExcel,
  onExportCsv,
}: {
  loading: boolean
  items: EnrichedC2BTransaction[]
  statusTab: C2BStatusTab
  onStatusTabChange: (tab: C2BStatusTab) => void
  unlinkedCount: number
  linkedCount: number
  onInspectTxn: (txn: EnrichedC2BTransaction) => void
  onExportExcel: () => void
  onExportCsv: () => void
}) {
  const [quickFilter, setQuickFilter] = useState("")
  const [compact, setCompact] = useState(false)
  const [sortField, setSortField] = useState<SortField>("time")
  const [sortAsc, setSortAsc] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)

  const handleSort = (field: SortField) => {
    if (sortField === field) setSortAsc((v) => !v)
    else {
      setSortField(field)
      setSortAsc(field === "customer" || field === "receipt" || field === "station")
    }
    setPage(1)
  }

  const rows = useMemo(() => {
    const q = quickFilter.trim().toLowerCase()
    const filtered = items.filter((t) => {
      if (statusTab === "unlinked" && t.isLinked) return false
      if (statusTab === "linked" && !t.isLinked) return false
      if (q) {
        return (
          t.receipt.toLowerCase().includes(q) ||
          t.customerName.toLowerCase().includes(q) ||
          t.phoneDisplay.toLowerCase().includes(q) ||
          t.stationName.toLowerCase().includes(q) ||
          (t.linkedSaleReceipt || "").toLowerCase().includes(q)
        )
      }
      return true
    })

    return [...filtered].sort((a, b) => {
      const mul = sortAsc ? 1 : -1
      switch (sortField) {
        case "receipt":
          return a.receipt.localeCompare(b.receipt) * mul
        case "customer":
          return a.customerName.localeCompare(b.customerName) * mul
        case "amount":
          return (a.amountKes - b.amountKes) * mul
        case "station":
          return a.stationName.localeCompare(b.stationName) * mul
        case "status":
          return (Number(a.isLinked) - Number(b.isLinked)) * mul
        default:
          return a.eventIso.localeCompare(b.eventIso) * mul
      }
    })
  }, [items, statusTab, quickFilter, sortField, sortAsc])

  const effectiveSize = pageSize <= 0 ? Math.max(1, rows.length) : pageSize
  const totalPages = Math.max(1, Math.ceil(rows.length / effectiveSize))
  const safePage = Math.min(page, totalPages)
  const pagedRows = rows.slice((safePage - 1) * effectiveSize, safePage * effectiveSize)

  const totals = useMemo(
    () => ({
      amount: rows.reduce((s, r) => s + r.amountKes, 0),
      linkedKes: rows.filter((r) => r.isLinked).reduce((s, r) => s + r.amountKes, 0),
      unlinkedKes: rows.filter((r) => !r.isLinked).reduce((s, r) => s + r.amountKes, 0),
    }),
    [rows]
  )

  const sortIcon = (f: SortField) => {
    if (sortField !== f) return <ArrowUpDown className="w-3 h-3 opacity-45" />
    return sortAsc ? <ArrowUp className="w-3 h-3 text-emerald-700" /> : <ArrowDown className="w-3 h-3 text-emerald-700" />
  }

  const pad = compact ? "py-2 px-3" : "py-3 px-3.5"

  return (
    <div className="bg-white/95 backdrop-blur-xl rounded-[26px] border border-white shadow-[0_8px_32px_rgba(15,40,95,0.07)] overflow-hidden">
      {/* Header Toolbar */}
      <div className="p-4 sm:p-5 border-b border-slate-100 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-600 via-teal-600 to-slate-900 text-white flex items-center justify-center shadow-sm">
              <Smartphone className="w-5 h-5 text-emerald-200" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-slate-900">
                M-Pesa C2B Callbacks &amp; Reconciliation Ledger
              </h3>
              <p className="text-xs text-slate-500">
                {rows.length} callbacks · Smart Daraja hash badges, linked POS receipt traceability &amp; 1-click inspection
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={quickFilter}
                onChange={(e) => {
                  setQuickFilter(e.target.value)
                  setPage(1)
                }}
                placeholder="Quick receipt, name, sale..."
                className="pl-8 pr-3 py-1.5 rounded-full bg-[#f8fbff] border border-slate-200 text-xs font-medium outline-none focus:border-emerald-500 w-48"
              />
            </div>

            <button
              type="button"
              onClick={() => setCompact((c) => !c)}
              className="px-3 py-1.5 rounded-full bg-[#f4f7fc] hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition"
            >
              {compact ? "Comfortable" : "Compact"}
            </button>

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

        {/* Status Tabs + Page Size */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: "all" as const, label: `All Callbacks (${linkedCount + unlinkedCount})` },
              { id: "unlinked" as const, label: `Unlinked Queue (${unlinkedCount})` },
              { id: "linked" as const, label: `Linked to Sales (${linkedCount})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  onStatusTabChange(t.id)
                  setPage(1)
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition ${
                  statusTab === t.id
                    ? "bg-slate-900 text-white shadow-sm"
                    : "bg-[#f4f7fc] text-slate-600 hover:bg-emerald-50 hover:text-emerald-700"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>Show</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value))
                setPage(1)
              }}
              className="px-2.5 py-1 rounded-full border border-slate-200 bg-white text-xs font-bold text-slate-700 outline-none"
            >
              {[10, 25, 50, 100, 0].map((s) => (
                <option key={s} value={s}>
                  {s === 0 ? "All" : s}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center gap-2 text-slate-500">
          <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
          <span className="text-xs font-bold">Loading M-Pesa C2B callbacks...</span>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse min-w-[980px]">
              <thead className="bg-[#f4f7fc] text-slate-600 font-extrabold uppercase text-[10px] tracking-wider border-b border-slate-200">
                <tr>
                  <th className="sticky left-0 z-20 bg-[#f4f7fc] px-4 py-3 text-left border-r border-slate-200/70">
                    <button type="button" onClick={() => handleSort("receipt")} className="inline-flex items-center gap-1">
                      M-Pesa Receipt {sortIcon("receipt")}
                    </button>
                  </th>
                  <th className="px-3.5 py-3 text-left">
                    <button type="button" onClick={() => handleSort("customer")} className="inline-flex items-center gap-1">
                      Customer {sortIcon("customer")}
                    </button>
                  </th>
                  <th className="px-3.5 py-3 text-left">Phone / Daraja ID</th>
                  <th className="px-3.5 py-3 text-right bg-emerald-50/40">
                    <button type="button" onClick={() => handleSort("amount")} className="inline-flex items-center gap-1 ml-auto">
                      Amount {sortIcon("amount")}
                    </button>
                  </th>
                  <th className="px-3.5 py-3 text-left">
                    <button type="button" onClick={() => handleSort("station")} className="inline-flex items-center gap-1">
                      Station / Till {sortIcon("station")}
                    </button>
                  </th>
                  <th className="px-3.5 py-3 text-left">Linked POS Sale</th>
                  <th className="px-3.5 py-3 text-left">
                    <button type="button" onClick={() => handleSort("time")} className="inline-flex items-center gap-1">
                      Timestamp &amp; Age {sortIcon("time")}
                    </button>
                  </th>
                  <th className="px-3.5 py-3 text-center">
                    <button type="button" onClick={() => handleSort("status")} className="inline-flex items-center gap-1 mx-auto">
                      Status {sortIcon("status")}
                    </button>
                  </th>
                  <th className="px-3.5 py-3 text-center">Inspect</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {pagedRows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-14 text-center text-slate-400">
                      <CheckCircle2 className="w-10 h-10 mx-auto mb-2 text-emerald-400 opacity-75" />
                      <p className="font-bold text-slate-600">No C2B transactions in this view</p>
                      <p className="text-[11px] mt-1">Switch to All Callbacks or clear active filters</p>
                    </td>
                  </tr>
                ) : (
                  pagedRows.map((row) => (
                    <tr
                      key={row.id}
                      onClick={() => onInspectTxn(row)}
                      className="group cursor-pointer hover:bg-emerald-50/35 transition-colors"
                    >
                      <td className={`sticky left-0 z-10 bg-white group-hover:bg-[#f2fdf8] ${pad} border-r border-slate-100`}>
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 font-mono font-black text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                            <Receipt className="w-3 h-3" />
                            {row.receipt}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              navigator.clipboard?.writeText(row.receipt)
                              toast.success("Copied", `${row.receipt} copied`)
                            }}
                            title="Copy M-Pesa Receipt"
                            className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-slate-200/70 text-slate-500 transition"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                        </div>
                      </td>

                      <td className={pad}>
                        <p className="font-bold text-slate-900">{row.customerName}</p>
                        {row.accountReference !== "—" && (
                          <p className="text-[10px] font-mono text-slate-400">Ref: {row.accountReference}</p>
                        )}
                      </td>

                      <td className={pad}>
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10.5px] font-mono font-semibold ${
                            row.isHashedPhone
                              ? "bg-slate-100 text-slate-600 border border-slate-200"
                              : "bg-blue-50 text-blue-700 border border-blue-100"
                          }`}
                          title={row.rawPhone}
                        >
                          {row.phoneDisplay}
                        </span>
                      </td>

                      <td className={`${pad} text-right font-mono bg-emerald-50/15`}>
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-black ${
                            row.amountKes >= 5000
                              ? "bg-emerald-100 text-emerald-800"
                              : row.amountKes >= 1000
                              ? "bg-blue-100 text-blue-700"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {formatCurrency(row.amountKes)}
                        </span>
                      </td>

                      <td className={pad}>
                        <div className="flex items-center gap-1.5">
                          <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <div>
                            <p className="font-bold text-slate-800">{row.stationName}</p>
                            {row.tillNumber && (
                              <p className="text-[10px] font-mono text-slate-400">Till {row.tillNumber}</p>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className={pad}>
                        {row.isLinked && row.linkedSaleReceipt ? (
                          <div>
                            <span className="inline-block px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono font-bold text-[10.5px]">
                              {row.linkedSaleReceipt}
                            </span>
                            {row.linkedByName && (
                              <p className="text-[10px] text-slate-400 mt-0.5">by {row.linkedByName}</p>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-orange-600 font-bold">Awaiting Sale Link</span>
                        )}
                      </td>

                      <td className={pad}>
                        <p className="font-semibold text-slate-700">
                          {row.eventIso ? formatDateTime(row.eventIso) : "—"}
                        </p>
                        <p className="text-[10px] text-slate-400">{row.ageLabel}</p>
                      </td>

                      <td className={`${pad} text-center`}>
                        {row.isLinked ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                            <CheckCircle2 className="w-3 h-3" /> LINKED
                          </span>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                              row.isStaleUnlinked
                                ? "bg-rose-50 text-rose-700 border-rose-200"
                                : "bg-orange-50 text-orange-700 border-orange-200"
                            }`}
                          >
                            <Link2Off className="w-3 h-3" /> UNLINKED
                          </span>
                        )}
                      </td>

                      <td className={`${pad} text-center`} onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => onInspectTxn(row)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-emerald-700 text-white text-[10.5px] font-bold transition"
                        >
                          <Eye className="w-3 h-3" /> {row.isLinked ? "Inspect" : "Link"}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>

              {rows.length > 0 && (
                <tfoot className="bg-[#f4f8ff] border-t-2 border-slate-200 font-black text-xs text-slate-900">
                  <tr>
                    <td className="sticky left-0 z-10 bg-[#f4f8ff] px-4 py-3 border-r border-slate-200/70">
                      TOTAL ({rows.length} C2B)
                    </td>
                    <td colSpan={2} className="px-3.5 py-3 text-slate-500 font-semibold">
                      Linked: {formatCurrency(totals.linkedKes)} · Unlinked: {formatCurrency(totals.unlinkedKes)}
                    </td>
                    <td className="px-3.5 py-3 text-right font-mono text-emerald-800">
                      {formatCurrency(totals.amount)}
                    </td>
                    <td colSpan={5} className="px-3.5 py-3 text-right text-[11px] font-semibold text-slate-500">
                      Page {safePage} of {totalPages}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="px-5 py-3.5 border-t border-slate-100 bg-[#f8fbff] flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-500 font-medium">
                Showing {(safePage - 1) * effectiveSize + 1}–{Math.min(safePage * effectiveSize, rows.length)} of{" "}
                <strong className="text-slate-800">{rows.length}</strong> callbacks
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 font-bold disabled:opacity-40"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Prev
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 font-bold disabled:opacity-40"
                >
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
