"use client"

import React from "react"
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react"

interface UltraPaginationProps {
    totalItems: number
    currentPage: number
    pageSize: number
    onPageChange: (page: number) => void
    onPageSizeChange?: (pageSize: number) => void
    pageSizeOptions?: number[]
    itemLabel?: string
    className?: string
}

/**
 * Clean enterprise pagination bar with page size selector and range summary.
 */
export function UltraPagination({
    totalItems,
    currentPage,
    pageSize,
    onPageChange,
    onPageSizeChange,
    pageSizeOptions = [10, 25, 50, 100],
    itemLabel = "records",
    className = "",
}: UltraPaginationProps) {
    const safePageSize = Math.max(1, pageSize)
    const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize))
    const safePage = Math.min(Math.max(1, currentPage), totalPages)
    const startIdx = totalItems === 0 ? 0 : (safePage - 1) * safePageSize + 1
    const endIdx = Math.min(totalItems, safePage * safePageSize)

    const visiblePages = React.useMemo(() => {
        const pages: (number | "ellipsis")[] = []
        if (totalPages <= 7) {
            for (let i = 1; i <= totalPages; i++) pages.push(i)
            return pages
        }
        pages.push(1)
        if (safePage > 3) pages.push("ellipsis")
        const from = Math.max(2, safePage - 1)
        const to = Math.min(totalPages - 1, safePage + 1)
        for (let i = from; i <= to; i++) pages.push(i)
        if (safePage < totalPages - 2) pages.push("ellipsis")
        pages.push(totalPages)
        return pages
    }, [safePage, totalPages])

    return (
        <div
            className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 bg-gradient-to-r from-slate-50 via-white to-slate-50 border-t border-slate-200 ${className}`}
        >
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                <span>
                    Showing{" "}
                    <span className="font-bold text-slate-900 tabular-nums">
                        {startIdx}–{endIdx}
                    </span>{" "}
                    of{" "}
                    <span className="font-bold text-slate-900 tabular-nums">
                        {totalItems.toLocaleString()}
                    </span>{" "}
                    {itemLabel}
                </span>

                {onPageSizeChange && (
                    <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
                        <span>Rows:</span>
                        <select
                            value={safePageSize}
                            onChange={(e) => {
                                onPageSizeChange(Number(e.target.value))
                                onPageChange(1)
                            }}
                            className="h-7 px-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                        >
                            {pageSizeOptions.map((opt) => (
                                <option key={opt} value={opt}>
                                    {opt} / page
                                </option>
                            ))}
                        </select>
                    </label>
                )}
            </div>

            <div className="flex items-center gap-1">
                <button
                    type="button"
                    onClick={() => onPageChange(1)}
                    disabled={safePage <= 1}
                    title="First Page"
                    className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                    <ChevronsLeft className="w-3.5 h-3.5" />
                </button>
                <button
                    type="button"
                    onClick={() => onPageChange(safePage - 1)}
                    disabled={safePage <= 1}
                    title="Previous Page"
                    className="h-8 px-2.5 inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Prev</span>
                </button>

                <div className="flex items-center gap-1 mx-1">
                    {visiblePages.map((item, idx) =>
                        item === "ellipsis" ? (
                            <span
                                key={`el-${idx}`}
                                className="px-1.5 text-xs font-semibold text-slate-400 select-none"
                            >
                                …
                            </span>
                        ) : (
                            <button
                                key={item}
                                type="button"
                                onClick={() => onPageChange(item)}
                                className={`h-8 min-w-[32px] px-2 rounded-lg text-xs font-bold tabular-nums transition-all ${
                                    item === safePage
                                        ? "bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-sm shadow-indigo-500/25"
                                        : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                                }`}
                            >
                                {item}
                            </button>
                        )
                    )}
                </div>

                <button
                    type="button"
                    onClick={() => onPageChange(safePage + 1)}
                    disabled={safePage >= totalPages}
                    title="Next Page"
                    className="h-8 px-2.5 inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                    <span className="hidden sm:inline">Next</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                    type="button"
                    onClick={() => onPageChange(totalPages)}
                    disabled={safePage >= totalPages}
                    title="Last Page"
                    className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                    <ChevronsRight className="w-3.5 h-3.5" />
                </button>
            </div>
        </div>
    )
}
