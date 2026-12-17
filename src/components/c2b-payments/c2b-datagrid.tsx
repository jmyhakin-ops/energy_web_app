"use client"

import React, { useEffect, useMemo, useState } from "react"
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
  FileSpreadsheet,
  FileText,
  Fuel,
  GitBranch,
  Landmark,
  Link2,
  Link2Off,
  Loader2,
  Moon,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  Smartphone,
  Sun,
  UserCheck,
} from "lucide-react"
import { toast } from "@/components/ui/toast"
import { formatCurrency, formatDateTime } from "@/lib/utils"
import { matchesC2BSearch, type EnrichedC2BTransaction } from "./c2b-intelligence"

export type C2BStatusTab = "all" | "unlinked" | "creditor_pending" | "linked"
type SortField = "time" | "receipt" | "customer" | "amount" | "station" | "attendant" | "status"

export function C2BMassiveDataGrid({
  loading,
  items,
  statusTab,
  onStatusTabChange,
  unlinkedCount,
  creditorPendingCount = 0,
  linkedCount,
  apkVisibilitySeconds = 180,
  onInspectTxn,
  onPrintThermalTxn,
  onOpenBulkLink,
  onExportExcel,
  onExportPdf,
  onExportPrint,
  onExportCsv,
}: {
  loading: boolean
  items: EnrichedC2BTransaction[]
  statusTab: C2BStatusTab
  onStatusTabChange: (tab: C2BStatusTab) => void
  unlinkedCount: number
  creditorPendingCount?: number
  linkedCount: number
  apkVisibilitySeconds?: number
  onInspectTxn: (txn: EnrichedC2BTransaction) => void
  onPrintThermalTxn: (txn: EnrichedC2BTransaction) => void
  onOpenBulkLink: (txns: EnrichedC2BTransaction[]) => void
  onExportExcel: (rows?: EnrichedC2BTransaction[], quickQuery?: string) => void
  onExportPdf?: (rows?: EnrichedC2BTransaction[], quickQuery?: string) => void
  onExportPrint?: (rows?: EnrichedC2BTransaction[], quickQuery?: string) => void
  onExportCsv: (rows?: EnrichedC2BTransaction[], quickQuery?: string) => void
}) {
  const [quickFilter, setQuickFilter] = useState("")
  const [compact, setCompact] = useState(false)
  const [sortField, setSortField] = useState<SortField>("time")
  const [sortAsc, setSortAsc] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const [nowMs, setNowMs] = useState<number>(0)

  useEffect(() => {
    const init = setTimeout(() => setNowMs(Date.now()), 0)
    const timer = setInterval(() => setNowMs(Date.now()), 15_000)
    return () => {
      clearTimeout(init)
      clearInterval(timer)
    }
  }, [items])

  const handleSort = (field: SortField) => {
    if (sortField === field) setSortAsc((v) => !v)
    else {
      setSortField(field)
      setSortAsc(field === "customer" || field === "receipt" || field === "station" || field === "attendant")
    }
    setPage(1)
  }

  const rows = useMemo(() => {
    const q = quickFilter.trim().toLowerCase()
    const filtered = items.filter((t) => {
      if (statusTab === "unlinked" && t.isLinked) return false
      if (statusTab === "creditor_pending" && (t.isLinked || !t.matchedCreditor)) return false
      if (statusTab === "linked" && !t.isLinked) return false
      if (q && !matchesC2BSearch(t, q)) return false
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
        case "attendant":
          return (a.attendantName || "zzz").localeCompare(b.attendantName || "zzz") * mul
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

  const pageUnlinkedRows = pagedRows.filter((r) => !r.isLinked)
  const selectedUnlinkedTxns = useMemo(
    () => items.filter((t) => !t.isLinked && selectedIds.has(t.id)),
    [items, selectedIds]
  )

  const toggleSelectId = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleSelectPageUnlinked = () => {
    const allChecked =
      pageUnlinkedRows.length > 0 && pageUnlinkedRows.every((r) => selectedIds.has(r.id))
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (allChecked) pageUnlinkedRows.forEach((r) => next.delete(r.id))
      else pageUnlinkedRows.forEach((r) => next.add(r.id))
      return next
    })
  }

  const totals = useMemo(
    () => ({
      amount: rows.reduce((s, r) => s + r.amountKes, 0),
      liters: rows.reduce((s, r) => s + Number(r.litersSold || 0), 0),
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
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 via-teal-500 to-blue-600 text-white flex items-center justify-center shadow-sm">
              <Smartphone className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-slate-900">
                M-Pesa C2B Callbacks &amp; Pump / Attendant Reconciliation Ledger
              </h3>
              <p className="text-xs text-slate-500">
                Showing Linked &amp; Unlinked callbacks · Station, Pump, Fuel, Shift &amp; Pump Attendant traceability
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
                placeholder="Search amount, receipt, name, pump..."
                className="pl-8 pr-3 py-1.5 rounded-full bg-[#f8fbff] border border-slate-200 text-xs font-medium outline-none focus:border-emerald-500 w-56"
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
              onClick={() => onExportExcel(rows, quickFilter)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold transition"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Excel (.xlsx)
            </button>

            {onExportPdf && (
              <button
                type="button"
                onClick={() => onExportPdf(rows, quickFilter)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition"
              >
                <FileText className="w-3.5 h-3.5" /> PDF
              </button>
            )}

            {onExportPrint && (
              <button
                type="button"
                onClick={() => onExportPrint(rows, quickFilter)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold transition"
              >
                <Printer className="w-3.5 h-3.5" /> Print A4
              </button>
            )}

            <button
              type="button"
              onClick={() => onExportCsv(rows, quickFilter)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold transition"
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </button>
          </div>
        </div>

        {/* Status Tabs + Bulk Action Bar + Page Size */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: "all" as const, label: `All Linked + Unlinked (${linkedCount + unlinkedCount})`, activeClass: "bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-md" },
              { id: "unlinked" as const, label: `Unlinked Queue (${unlinkedCount})`, activeClass: "bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-md" },
              { id: "creditor_pending" as const, label: `Creditors Pending (${creditorPendingCount})`, activeClass: "bg-gradient-to-r from-amber-600 to-orange-600 text-white shadow-md" },
              { id: "linked" as const, label: `Linked & Settled (${linkedCount})`, activeClass: "bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-md" },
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
                    ? t.activeClass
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

        {/* Floating Bulk Selection Bar for Managers */}
        {selectedUnlinkedTxns.length > 0 && (
          <div className="p-3 rounded-2xl bg-gradient-to-r from-emerald-50 via-teal-50 to-sky-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
              <span className="px-2.5 py-1 rounded-full bg-emerald-600 text-white font-black">
                {selectedUnlinkedTxns.length} Selected
              </span>
              <span>
                Batch Total:{" "}
                <strong className="font-mono text-emerald-700">
                  {formatCurrency(selectedUnlinkedTxns.reduce((s, t) => s + t.amountKes, 0))}
                </strong>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => onOpenBulkLink(selectedUnlinkedTxns)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-blue-600 text-white text-xs font-black shadow-sm hover:opacity-95"
              >
                <Link2 className="w-3.5 h-3.5" /> Bulk Link to Station, Pump &amp; Attendant
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Table */}
      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center gap-2 text-slate-500">
          <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
          <span className="text-xs font-bold">Loading live Linked &amp; Unlinked C2B callbacks...</span>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse min-w-[1160px]">
              <thead className="bg-[#f4f7fc] text-slate-600 font-extrabold uppercase text-[10px] tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-3 py-3 text-center w-9">
                    <input
                      type="checkbox"
                      checked={pageUnlinkedRows.length > 0 && pageUnlinkedRows.every((r) => selectedIds.has(r.id))}
                      onChange={toggleSelectPageUnlinked}
                      title="Select all unlinked callbacks on page"
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                  </th>
                  <th className="sticky left-0 z-20 bg-[#f4f7fc] px-3.5 py-3 text-left border-r border-slate-200/70">
                    <button type="button" onClick={() => handleSort("receipt")} className="inline-flex items-center gap-1">
                      M-Pesa Receipt {sortIcon("receipt")}
                    </button>
                  </th>
                  <th className="px-3 py-3 text-left">
                    <button type="button" onClick={() => handleSort("customer")} className="inline-flex items-center gap-1">
                      Customer {sortIcon("customer")}
                    </button>
                  </th>
                  <th className="px-3 py-3 text-right bg-emerald-50/40">
                    <button type="button" onClick={() => handleSort("amount")} className="inline-flex items-center gap-1 ml-auto">
                      Amount {sortIcon("amount")}
                    </button>
                  </th>
                  <th className="px-3 py-3 text-left">
                    <button type="button" onClick={() => handleSort("station")} className="inline-flex items-center gap-1">
                      Station / Till {sortIcon("station")}
                    </button>
                  </th>
                  <th className="px-3 py-3 text-left">Pump &amp; Fuel</th>
                  <th className="px-3 py-3 text-left">
                    <button type="button" onClick={() => handleSort("attendant")} className="inline-flex items-center gap-1">
                      Pump Attendant {sortIcon("attendant")}
                    </button>
                  </th>
                  <th className="px-3 py-3 text-left">POS Sale</th>
                  <th className="px-3 py-3 text-left">
                    <button type="button" onClick={() => handleSort("time")} className="inline-flex items-center gap-1">
                      Timestamp &amp; Age {sortIcon("time")}
                    </button>
                  </th>
                  <th className="px-3 py-3 text-center">
                    <button type="button" onClick={() => handleSort("status")} className="inline-flex items-center gap-1 mx-auto">
                      Status {sortIcon("status")}
                    </button>
                  </th>
                  <th className="px-3 py-3 text-center">Action</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {pagedRows.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-14 text-center text-slate-400">
                      <CheckCircle2 className="w-10 h-10 mx-auto mb-2 text-emerald-400 opacity-75" />
                      <p className="font-bold text-slate-600">No C2B transactions in this view</p>
                      <p className="text-[11px] mt-1">Switch status tab or clear active filters</p>
                    </td>
                  </tr>
                ) : (
                  pagedRows.map((row) => (
                    <tr
                      key={row.id}
                      onClick={() => onInspectTxn(row)}
                      className="group cursor-pointer hover:bg-emerald-50/35 transition-colors"
                    >
                      <td className="px-3 py-2 text-center" onClick={(e) => e.stopPropagation()}>
                        {!row.isLinked ? (
                          <input
                            type="checkbox"
                            checked={selectedIds.has(row.id)}
                            onChange={() => toggleSelectId(row.id)}
                            className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                          />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 mx-auto" />
                        )}
                      </td>

                      <td className={`sticky left-0 z-10 bg-white group-hover:bg-[#f2fdf8] ${pad} border-r border-slate-100`}>
                        <div className="flex items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 font-mono font-black text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg">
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
                        <p className="text-[10px] font-mono text-slate-500">{row.phoneDisplay}</p>
                        {row.matchedCreditor && (
                          <span
                            className={`mt-0.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9.5px] font-extrabold border ${
                              row.creditorSettledPayment
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-amber-50 text-amber-800 border-amber-200"
                            }`}
                          >
                            <Landmark className="w-2.5 h-2.5" />
                            Creditor · {row.matchedCreditor.customer_name}
                          </span>
                        )}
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
                          <Building2 className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                          <div>
                            <p className="font-bold text-slate-800">{row.stationName}</p>
                            {row.callbackStationName ? (
                              <p className="text-[9.5px] font-mono text-slate-400">
                                Till: {row.callbackStationName}
                              </p>
                            ) : row.tillNumber ? (
                              <p className="text-[9.5px] font-mono text-slate-400">Till {row.tillNumber}</p>
                            ) : null}
                          </div>
                        </div>
                      </td>

                      <td className={pad}>
                        {row.creditorSettledPayment ? (
                          <div>
                            <span className="inline-flex items-center gap-1 font-bold text-amber-800">
                              <Landmark className="w-3 h-3 text-amber-600" />
                              Creditor Settlement
                            </span>
                            <p className="text-[10px] text-amber-700/90">
                              Account #{row.creditorSettledPayment.credit_customer_id}
                            </p>
                          </div>
                        ) : row.splitAllocations.length > 1 || row.isPartialSplit ? (
                          <div>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-extrabold text-[10px] border ${
                                row.isPartialSplit && !row.isLinked
                                  ? "bg-blue-50 text-blue-700 border-blue-200"
                                  : "bg-indigo-50 text-indigo-700 border-indigo-200"
                              }`}
                            >
                              <GitBranch className="w-3 h-3" />
                              {row.isPartialSplit && !row.isLinked
                                ? `PARTIAL (${row.splitAllocations.length}) · ${formatCurrency(row.remainingKes)} LEFT`
                                : `SPLIT (${row.splitAllocations.length})`}
                            </span>
                            <p className="text-[10px] text-slate-600 font-semibold mt-0.5 truncate max-w-[190px]">
                              {row.splitAllocations.map((a) => a.pumpName).join(" + ")}
                              {row.litersSold ? ` · ${Number(row.litersSold).toFixed(2)} L` : ""}
                            </p>
                          </div>
                        ) : row.pumpName ? (
                          <div>
                            <span className="inline-flex items-center gap-1 font-bold text-slate-800">
                              <Fuel className="w-3 h-3 text-emerald-600" />
                              {row.pumpName}
                            </span>
                            <p className="text-[10px] text-slate-500">
                              {row.fuelName || "Fuel"}
                              {row.litersSold ? ` · ${Number(row.litersSold).toFixed(2)} L` : ""}
                            </p>
                          </div>
                        ) : row.matchedCreditor ? (
                          <span className="text-[10.5px] text-amber-700 font-bold">Office Debt / Split</span>
                        ) : (
                          <span className="text-[10.5px] text-orange-600 font-bold">Assign Pump / Lube / Gas</span>
                        )}
                      </td>

                      <td className={pad}>
                        <div className="space-y-1">
                          {row.creditorSettledPayment ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 font-bold text-[10.5px]">
                              <Landmark className="w-3 h-3" />
                              Web Credit Office
                            </span>
                          ) : row.isSplitLink && row.splitAllocations.length > 1 ? (
                            <div>
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-purple-50 text-purple-800 border border-purple-200 font-bold text-[10.5px]">
                                <UserCheck className="w-3 h-3" />
                                {Array.from(new Set(row.splitAllocations.map((a) => a.attendantName))).join(", ")}
                              </span>
                              <p className="text-[9.5px] font-mono text-slate-400 mt-0.5">
                                {row.splitAllocations.length} split allocations
                              </p>
                            </div>
                          ) : row.attendantName ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-purple-50 text-purple-800 border border-purple-200 font-bold text-[10.5px]">
                              <UserCheck className="w-3 h-3" />
                              {row.attendantName}
                            </span>
                          ) : (
                            <span className="text-[10.5px] text-slate-400 font-semibold">— Assign Staff</span>
                          )}

                          <div className="flex flex-wrap items-center gap-1">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9.5px] font-extrabold border ${
                                row.shiftWindow === "night"
                                  ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                                  : "bg-amber-50 text-amber-700 border-amber-200"
                              }`}
                            >
                              {row.shiftWindow === "night" ? (
                                <Moon className="w-2.5 h-2.5" />
                              ) : (
                                <Sun className="w-2.5 h-2.5" />
                              )}
                              {row.shiftWindowLabel}
                            </span>
                            {row.shiftId && (
                              <span className="text-[9.5px] font-mono text-slate-400">#{row.shiftId}</span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className={pad}>
                        {row.isLinked && row.creditorSettledPayment ? (
                          <span className="inline-block px-2 py-0.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 font-mono font-bold text-[10.5px]">
                            CR-PAY #{row.creditorSettledPayment.credit_payment_id}
                          </span>
                        ) : row.isLinked && row.linkedSaleReceipt ? (
                          <span className="inline-block px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono font-bold text-[10.5px]">
                            {row.isSplitLink ? `SPLIT (${row.splitAllocations.length}) · ` : ""}
                            {row.linkedSaleReceipt}
                          </span>
                        ) : row.isPartialSplit && row.linkedSaleReceipt ? (
                          <span className="inline-block px-2 py-0.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 font-mono font-bold text-[10.5px]">
                            {row.linkedSaleReceipt}
                          </span>
                        ) : row.matchedCreditor ? (
                          <span className="text-[10.5px] text-amber-700 font-bold">Web Creditor Pending</span>
                        ) : (
                          <div>
                            <span className="text-[10.5px] text-orange-600 font-bold block">Needs POS Sale</span>
                            {nowMs > 0 &&
                            row.eventIso &&
                            Number.isFinite(Date.parse(row.eventIso)) &&
                            nowMs - Date.parse(row.eventIso) > apkVisibilitySeconds * 1000 ? (
                              <span className="text-[9.5px] font-bold text-indigo-600">
                                Hidden on APK (&gt;{Math.round(apkVisibilitySeconds)}s) · Web Only
                              </span>
                            ) : (
                              <span className="text-[9.5px] font-semibold text-emerald-600">
                                Visible on APK queue
                              </span>
                            )}
                          </div>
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
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                              row.creditorSettledPayment
                                ? "bg-amber-50 text-amber-800 border-amber-200"
                                : row.isSplitLink
                                ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                                : "bg-emerald-50 text-emerald-700 border-emerald-200"
                            }`}
                          >
                            <CheckCircle2 className="w-3 h-3" />{" "}
                            {row.creditorSettledPayment ? "CREDITOR" : row.isSplitLink ? "SPLIT LINKED" : "LINKED"}
                          </span>
                        ) : row.matchedCreditor ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border bg-amber-50 text-amber-800 border-amber-200">
                            <Landmark className="w-3 h-3" /> CREDITOR WEB ONLY
                          </span>
                        ) : row.isPartialSplit ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border bg-blue-50 text-blue-700 border-blue-200">
                            <GitBranch className="w-3 h-3" /> PARTIAL ({formatCurrency(row.remainingKes)} LEFT)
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

                      <td className={`${pad} text-center whitespace-nowrap`} onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onInspectTxn(row)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-white text-[10.5px] font-bold transition ${
                              row.isLinked
                                ? "bg-indigo-600 hover:bg-indigo-700"
                                : row.matchedCreditor
                                ? "bg-gradient-to-r from-amber-600 to-orange-600 hover:opacity-95 shadow-sm"
                                : "bg-gradient-to-r from-emerald-600 to-teal-600 hover:opacity-95 shadow-sm"
                            }`}
                          >
                            {row.isLinked ? (
                              <RotateCcw className="w-3 h-3" />
                            ) : row.matchedCreditor ? (
                              <Landmark className="w-3 h-3" />
                            ) : (
                              <Link2 className="w-3 h-3" />
                            )}
                            {row.isLinked
                              ? "Audit / Undo"
                              : row.isPartialSplit
                              ? "Finish Split"
                              : row.matchedCreditor
                              ? "Settle / Link"
                              : "Link / Split"}
                          </button>
                          <button
                            type="button"
                            onClick={() => onPrintThermalTxn(row)}
                            className="p-1.5 rounded-lg bg-slate-900 hover:bg-emerald-700 text-white transition shadow-xs"
                            title="Quick Print 80mm Thermal Receipt (VAT Incl.)"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>

              {rows.length > 0 && (
                <tfoot className="bg-gradient-to-r from-emerald-50 via-[#f4f8ff] to-indigo-50 border-t-2 border-emerald-500/40 font-black text-xs text-slate-900">
                  <tr>
                    <td colSpan={2} className="sticky left-0 z-10 bg-[#ecfdf5] px-4 py-3 border-r border-emerald-200/70">
                      TOTAL ({rows.length} C2B)
                    </td>
                    <td className="px-3.5 py-3 text-[11px] font-bold text-slate-600">
                      Linked: <span className="text-emerald-700">{formatCurrency(totals.linkedKes)}</span> · Unlinked:{" "}
                      <span className="text-orange-600">{formatCurrency(totals.unlinkedKes)}</span>
                    </td>
                    <td className="px-3.5 py-3 text-right font-mono text-emerald-800">
                      {formatCurrency(totals.amount)}
                    </td>
                    <td className="px-3.5 py-3 text-[11px] font-bold text-slate-600">
                      All Stations
                    </td>
                    <td className="px-3.5 py-3 font-mono text-[11px] font-extrabold text-blue-800">
                      {totals.liters.toFixed(2)} L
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
