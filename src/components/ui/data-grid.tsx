"use client"

import * as React from "react"
import {
    ColumnDef,
    ColumnFiltersState,
    SortingState,
    flexRender,
    getCoreRowModel,
    getFilteredRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    useReactTable,
} from "@tanstack/react-table"
import { Search, ChevronLeft, ChevronRight, RefreshCw, Download, ArrowUpDown } from "lucide-react"
import { Button } from "./button"

interface DataGridProps<TData, TValue> {
    columns: ColumnDef<TData, TValue>[]
    data: TData[]
    searchPlaceholder?: string
    title?: string
    subtitle?: string
    onRefresh?: () => void
    onExport?: () => void
}

export function DataGrid<TData, TValue>({
    columns,
    data,
    searchPlaceholder = "Search...",
    title,
    subtitle,
    onRefresh,
    onExport,
}: DataGridProps<TData, TValue>) {
    const [sorting, setSorting] = React.useState<SortingState>([])
    const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>([])
    const [globalFilter, setGlobalFilter] = React.useState("")

    const table = useReactTable({
        data,
        columns,
        getCoreRowModel: getCoreRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
        onSortingChange: setSorting,
        onColumnFiltersChange: setColumnFilters,
        onGlobalFilterChange: setGlobalFilter,
        state: { sorting, columnFilters, globalFilter },
        initialState: { pagination: { pageSize: 5 } },
    })

    return (
        <div className="space-y-3 sm:space-y-4">
            {/* Header */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    {title && <h3 className="text-base sm:text-lg font-black text-slate-800 tracking-tight">{title}</h3>}
                    {subtitle && <p className="text-xs sm:text-sm text-slate-500 font-medium">{subtitle}</p>}
                </div>
                <div className="flex items-center gap-2">
                    {/* Search Pill */}
                    <div className="flex items-center gap-2 px-3.5 py-2 bg-[#f5f8fd] border border-slate-200/90 rounded-full flex-1 sm:flex-none sm:w-56 focus-within:bg-white focus-within:border-blue-400 transition-all shadow-[inset_0_1px_2px_rgba(15,23,42,0.03)]">
                        <Search className="w-4 h-4 text-slate-400 flex-shrink-0" />
                        <input
                            type="text"
                            placeholder={searchPlaceholder}
                            value={globalFilter}
                            onChange={(e) => setGlobalFilter(e.target.value)}
                            className="bg-transparent border-none outline-none text-xs sm:text-sm font-medium text-slate-700 placeholder-slate-400 w-full"
                        />
                    </div>
                    {onRefresh && (
                        <Button variant="outline" size="icon" onClick={onRefresh} className="flex-shrink-0">
                            <RefreshCw className="w-4 h-4" />
                        </Button>
                    )}
                    {onExport && (
                        <Button variant="outline" size="sm" onClick={onExport} className="hidden sm:flex flex-shrink-0">
                            <Download className="w-4 h-4" /> Export
                        </Button>
                    )}
                </div>
            </div>

            {/* Table - Frosted Container */}
            <div className="rounded-[20px] border border-slate-200/80 bg-white/95 overflow-hidden shadow-[0_2px_12px_rgba(15,23,42,0.04)]">
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[600px]">
                        <thead className="bg-[#f8faff] border-b border-slate-100">
                            {table.getHeaderGroups().map((headerGroup) => (
                                <tr key={headerGroup.id}>
                                    {headerGroup.headers.map((header) => (
                                        <th
                                            key={header.id}
                                            className="px-3.5 sm:px-4 py-3 text-left text-[10px] font-black text-slate-400 uppercase tracking-wider whitespace-nowrap"
                                        >
                                            {header.isPlaceholder ? null : (
                                                <div
                                                    className={`flex items-center gap-1 ${header.column.getCanSort() ? "cursor-pointer select-none hover:text-slate-700" : ""}`}
                                                    onClick={header.column.getToggleSortingHandler()}
                                                >
                                                    {flexRender(header.column.columnDef.header, header.getContext())}
                                                    {header.column.getCanSort() && <ArrowUpDown className="w-3 h-3" />}
                                                </div>
                                            )}
                                        </th>
                                    ))}
                                </tr>
                            ))}
                        </thead>
                        <tbody className="bg-white divide-y divide-slate-100">
                            {table.getRowModel().rows?.length ? (
                                table.getRowModel().rows.map((row) => (
                                    <tr key={row.id} className="hover:bg-blue-50/40 transition-colors">
                                        {row.getVisibleCells().map((cell) => (
                                            <td key={cell.id} className="px-3.5 sm:px-4 py-3 text-xs sm:text-sm font-medium text-slate-700 whitespace-nowrap">
                                                {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                            </td>
                                        ))}
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan={columns.length} className="px-4 py-10 text-center">
                                        <p className="text-slate-400 text-xs sm:text-sm font-medium">No results found</p>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Pagination */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
                <p className="text-xs font-semibold text-slate-500 text-center sm:text-left">
                    Page {table.getState().pagination.pageIndex + 1} of {table.getPageCount() || 1}
                    <span className="hidden sm:inline"> • {table.getFilteredRowModel().rows.length} results</span>
                </p>
                <div className="flex items-center gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => table.previousPage()}
                        disabled={!table.getCanPreviousPage()}
                    >
                        <ChevronLeft className="w-4 h-4" />
                        <span className="hidden sm:inline">Prev</span>
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => table.nextPage()}
                        disabled={!table.getCanNextPage()}
                    >
                        <span className="hidden sm:inline">Next</span>
                        <ChevronRight className="w-4 h-4" />
                    </Button>
                </div>
            </div>
        </div>
    )
}
