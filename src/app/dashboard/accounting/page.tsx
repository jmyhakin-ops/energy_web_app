"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import {
    FileText, Calculator, DollarSign, TrendingUp, TrendingDown,
    Calendar, Building2, Fuel, Users, RefreshCw, Download,
    Filter, BarChart3, PieChart, Loader2, CreditCard, Wallet, Receipt,
    BookOpen, Scale, Banknote, FileSpreadsheet, ChevronDown,
    Sparkles, Printer, Coins, Activity, Landmark
} from "lucide-react"
import {
    BarChart, Bar, LineChart, Line, PieChart as RechartsPie, Pie, Cell,
    XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, AreaChart, Area
} from "recharts"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { UltraHeroCard } from "@/components/ui/ultra-hero-card"
import { toast } from "@/components/ui/toast"
import { formatCurrency } from "@/lib/utils"
import { supabase, isSupabaseConfigured, getActiveDbSchema } from "@/lib/supabase"
import { c2bHostClient } from "@/components/c2b-payments/c2b-intelligence"
import { accountingApi, CashBookEntry, MpesaBookEntry, TrialBalanceAccount, PnLItem, BalanceSheetCategory, LedgerEntry, ReconciliationRecord } from "@/lib/api"

interface Station { station_id: number; station_name: string }

// Tab definitions
const TABS = [
    { id: "overview", label: "Overview", icon: BarChart3 },
    { id: "cashbook", label: "Cash Book", icon: Wallet },
    { id: "mpesa", label: "M-Pesa Book", icon: CreditCard },
    { id: "trial", label: "Trial Balance", icon: Scale },
    { id: "pnl", label: "Profit & Loss", icon: TrendingUp },
    { id: "balance", label: "Balance Sheet", icon: FileText },
    { id: "ledger", label: "Ledgers", icon: BookOpen },
    { id: "reconcile", label: "Reconciliation", icon: RefreshCw },
]

const COLORS = ["#10B981", "#3B82F6", "#F59E0B", "#EF4444", "#8B5CF6", "#EC4899"]

const FINANCE_NAV = [
    { href: "/dashboard/payroll", label: "Payroll", tone: "from-violet-500 to-purple-600" },
    { href: "/dashboard/advances", label: "Advances", tone: "from-cyan-500 to-sky-600" },
    { href: "/dashboard/expenses", label: "Expenses", tone: "from-rose-500 to-pink-600" },
    { href: "/dashboard/vouchers", label: "Vouchers", tone: "from-amber-500 to-orange-600" },
    { href: "/dashboard/c2b-payments", label: "Live C2B", tone: "from-emerald-500 to-teal-600" },
    { href: "/dashboard/reports", label: "Reports", tone: "from-indigo-500 to-blue-600" },
]

// Filter Bar Component
function FilterBar({
    stations, dateFrom, dateTo, selectedStation, onStationChange, onDateFromChange, onDateToChange, onApply
}: {
    stations: Station[]
    dateFrom: string
    dateTo: string
    selectedStation: number
    onStationChange: (id: number) => void
    onDateFromChange: (d: string) => void
    onDateToChange: (d: string) => void
    onApply: () => void
}) {
    const applyPreset = (days: number) => {
        const end = new Date()
        const start = new Date()
        start.setDate(start.getDate() - days)
        onDateFromChange(start.toISOString().split("T")[0])
        onDateToChange(end.toISOString().split("T")[0])
    }

    return (
        <Card className="border-indigo-100/80 bg-gradient-to-br from-white via-indigo-50/30 to-cyan-50/40 shadow-sm">
            <CardContent className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2">
                        <span className="p-1.5 rounded-lg bg-gradient-to-br from-indigo-500 to-blue-600 text-white shadow-sm">
                            <Filter className="w-3.5 h-3.5" />
                        </span>
                        <span className="text-sm font-bold text-slate-800">Ledger Period & Station Filters</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        {[
                            { label: "Today", days: 0 },
                            { label: "7 Days", days: 7 },
                            { label: "30 Days", days: 30 },
                            { label: "90 Days", days: 90 },
                        ].map((p) => (
                            <button
                                key={p.label}
                                type="button"
                                onClick={() => applyPreset(p.days)}
                                className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-white text-indigo-700 border border-indigo-200 hover:bg-indigo-50 transition-colors"
                            >
                                {p.label}
                            </button>
                        ))}
                    </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">From Date</label>
                        <input
                            type="date"
                            value={dateFrom}
                            onChange={(e) => onDateFromChange(e.target.value)}
                            className="w-full px-3 py-2 border border-indigo-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">To Date</label>
                        <input
                            type="date"
                            value={dateTo}
                            onChange={(e) => onDateToChange(e.target.value)}
                            className="w-full px-3 py-2 border border-indigo-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Station Scope</label>
                        <select
                            value={selectedStation}
                            onChange={(e) => onStationChange(parseInt(e.target.value))}
                            className="w-full px-3 py-2 border border-indigo-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
                        >
                            <option value={0}>All Stations</option>
                            {stations.map((s) => (
                                <option key={s.station_id} value={s.station_id}>{s.station_name}</option>
                            ))}
                        </select>
                    </div>
                    <div className="flex items-end">
                        <Button
                            className="w-full bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white rounded-xl shadow-md shadow-indigo-500/20"
                            onClick={onApply}
                        >
                            <RefreshCw className="w-4 h-4 mr-1.5" /> Refresh Ledger
                        </Button>
                    </div>
                </div>
            </CardContent>
        </Card>
    )
}

// Overview Tab — live Supabase + C2B + Payroll + Expenses curves
function OverviewTab({ data }: { data: any }) {
    const revenueData = data.dailySales || []

    const cleanPayment = [
        { name: "M-Pesa / C2B", value: data.mpesaTotal || 0, color: "#10B981" },
        { name: "Cash", value: data.cashTotal || 0, color: "#F59E0B" },
        { name: "Credit", value: data.creditTotal || 0, color: "#3B82F6" },
    ].filter((p) => p.value > 0)

    const expenseTotal = data.expenses || 0
    const payrollGross = data.payrollGross || 0
    const netOperating = data.netOperating ?? ((data.totalRevenue || 0) - expenseTotal - payrollGross)

    const outflowComparison = [
        { name: "Revenue", amount: data.totalRevenue || 0, fill: "#10B981" },
        { name: "M-Pesa C2B", amount: data.mpesaTotal || 0, fill: "#06B6D4" },
        { name: "Expenses", amount: expenseTotal, fill: "#F43F5E" },
        { name: "Payroll", amount: payrollGross, fill: "#8B5CF6" },
        { name: "Net Pos.", amount: Math.max(0, netOperating), fill: "#3B82F6" },
    ]

    return (
        <div className="space-y-6">
            {/* 6 Live Curvy Ultra Hero KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                <UltraHeroCard
                    variant="blue"
                    icon={<TrendingUp className="w-5 h-5" />}
                    value={formatCurrency(data.totalRevenue || 0)}
                    label="Total Revenue Inflow"
                    sublabel={`${revenueData.length} active days captured`}
                    badge="LIVE"
                    trendSeries={data.revenueTrend}
                />
                <UltraHeroCard
                    variant="emerald"
                    icon={<CreditCard className="w-5 h-5" />}
                    value={formatCurrency(data.mpesaTotal || 0)}
                    label="M-Pesa & Live C2B"
                    sublabel={`${data.c2bCount || 0} live C2B callbacks synced`}
                    badge="C2B"
                    trendSeries={data.mpesaTrend}
                />
                <UltraHeroCard
                    variant="amber"
                    icon={<Banknote className="w-5 h-5" />}
                    value={formatCurrency(data.cashTotal || 0)}
                    label="Cash Drawer Inflow"
                    sublabel={`Credit: ${formatCurrency(data.creditTotal || 0)}`}
                    badge="CASH"
                    trendSeries={data.cashTrend}
                />
                <UltraHeroCard
                    variant="rose"
                    icon={<TrendingDown className="w-5 h-5" />}
                    value={formatCurrency(expenseTotal)}
                    label="Operating & Shift Expenses"
                    sublabel={`OpEx: ${formatCurrency(data.opExpenses || 0)}`}
                    badge="EXP"
                    trendSeries={data.expenseTrend}
                />
                <UltraHeroCard
                    variant="purple"
                    icon={<Users className="w-5 h-5" />}
                    value={formatCurrency(payrollGross)}
                    label="Payroll & Statutory Load"
                    sublabel={`Net: ${formatCurrency(data.payrollNet || 0)} | Statutory: ${formatCurrency(data.payrollStatutory || 0)}`}
                    badge="PAY"
                    trendSeries={data.payrollTrend}
                />
                <UltraHeroCard
                    variant="cyan"
                    icon={<Landmark className="w-5 h-5" />}
                    value={formatCurrency(netOperating)}
                    label="Net Operating Position"
                    sublabel={netOperating >= 0 ? "Positive net surplus after costs" : "Outflows exceed collected inflow"}
                    badge={netOperating >= 0 ? "SURPLUS" : "DEFICIT"}
                    trendSeries={data.netTrend}
                />
            </div>

            {/* Charts Row */}
            <div className="grid lg:grid-cols-3 gap-6">
                {/* Daily Curvy Revenue & Collection Trend */}
                <Card className="lg:col-span-2 border-blue-100/80 bg-gradient-to-br from-white via-sky-50/20 to-indigo-50/30 shadow-sm">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-base flex items-center justify-between text-slate-800">
                            <span className="flex items-center gap-2">
                                <Activity className="w-4 h-4 text-blue-600" />
                                Daily Revenue, M-Pesa C2B & Cash Curves (Live Data)
                            </span>
                            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-blue-100 text-blue-700">
                                {revenueData.length} Days
                            </span>
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="h-72">
                            {revenueData.length > 0 ? (
                                <ResponsiveContainer width="100%" height="100%">
                                    <AreaChart data={revenueData}>
                                        <defs>
                                            <linearGradient id="acctFuelGrad" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.35} />
                                                <stop offset="95%" stopColor="#3B82F6" stopOpacity={0.02} />
                                            </linearGradient>
                                            <linearGradient id="acctMpesaGrad" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="5%" stopColor="#10B981" stopOpacity={0.28} />
                                                <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                                            </linearGradient>
                                        </defs>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                                        <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#475569" }} />
                                        <YAxis tick={{ fontSize: 12, fill: "#475569" }} tickFormatter={(v) => `${(v / 1000).toFixed(0)}K`} />
                                        <Tooltip formatter={(v: unknown) => formatCurrency(Number(v || 0))} />
                                        <Legend />
                                        <Area type="monotone" dataKey="total" stroke="#2563EB" strokeWidth={2.5} fill="url(#acctFuelGrad)" name="Total Sales" />
                                        <Area type="monotone" dataKey="mpesa" stroke="#10B981" strokeWidth={2.2} fill="url(#acctMpesaGrad)" name="M-Pesa / C2B" />
                                        <Line type="monotone" dataKey="cash" stroke="#F59E0B" strokeWidth={2.2} dot={{ r: 3 }} name="Cash" />
                                    </AreaChart>
                                </ResponsiveContainer>
                            ) : (
                                <div className="h-full flex items-center justify-center text-slate-400">No sales or C2B callbacks in this date range</div>
                            )}
                        </div>
                    </CardContent>
                </Card>

                {/* Payment Breakdown Donut */}
                <Card className="border-emerald-100/80 bg-gradient-to-br from-white via-emerald-50/25 to-teal-50/30 shadow-sm">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-base flex items-center gap-2 text-slate-800">
                            <PieChart className="w-4 h-4 text-emerald-600" />
                            Collection Mix (Live Split)
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="h-52">
                            {cleanPayment.length > 0 ? (
                                <ResponsiveContainer width="100%" height="100%">
                                    <RechartsPie>
                                        <Pie
                                            data={cleanPayment}
                                            cx="50%"
                                            cy="50%"
                                            innerRadius={52}
                                            outerRadius={76}
                                            paddingAngle={3}
                                            dataKey="value"
                                            label={({ name, percent }: any) => `${name}: ${((percent || 0) * 100).toFixed(0)}%`}
                                        >
                                            {cleanPayment.map((entry, i) => (<Cell key={i} fill={entry.color} />))}
                                        </Pie>
                                        <Tooltip formatter={(v: unknown) => formatCurrency(Number(v || 0))} />
                                    </RechartsPie>
                                </ResponsiveContainer>
                            ) : (
                                <div className="h-full flex items-center justify-center text-slate-400">No payment data</div>
                            )}
                        </div>
                        <div className="space-y-2 mt-3">
                            {cleanPayment.map((pm) => (
                                <div key={pm.name} className="flex items-center justify-between text-sm bg-white/80 rounded-xl px-3 py-1.5 border border-slate-100">
                                    <span className="flex items-center gap-2 font-medium text-slate-700">
                                        <span className="w-3 h-3 rounded-full" style={{ backgroundColor: pm.color }} />
                                        {pm.name}
                                    </span>
                                    <span className="font-bold text-slate-900">{formatCurrency(pm.value)}</span>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Inflow vs Outflow Comparison Chart */}
            <Card className="border-purple-100/80 bg-gradient-to-br from-white via-purple-50/20 to-fuchsia-50/25 shadow-sm">
                <CardHeader className="pb-2">
                    <CardTitle className="text-base flex items-center gap-2 text-slate-800">
                        <BarChart3 className="w-4 h-4 text-purple-600" />
                        Finance Position: Collections vs Expenses & Payroll
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="h-60">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={outflowComparison}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                                <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#475569" }} />
                                <YAxis tick={{ fontSize: 12, fill: "#475569" }} tickFormatter={(v) => `${(v / 1000).toFixed(0)}K`} />
                                <Tooltip formatter={(v: unknown) => formatCurrency(Number(v || 0))} />
                                <Bar dataKey="amount" radius={[10, 10, 0, 0]}>
                                    {outflowComparison.map((entry, idx) => (
                                        <Cell key={idx} fill={entry.fill} />
                                    ))}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </CardContent>
            </Card>
        </div>
    )
}

// Cash Book Tab - Fetches real data from API
function CashBookTab({ dateFrom, dateTo, stationId }: { dateFrom: string; dateTo: string; stationId: number }) {
    const [entries, setEntries] = useState<CashBookEntry[]>([])
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        fetchCashBook()
    }, [dateFrom, dateTo, stationId])

    const fetchCashBook = async () => {
        setLoading(true)
        try {
            const data = await accountingApi.getCashBook({
                start_date: dateFrom,
                end_date: dateTo,
                station_id: stationId || undefined
            })
            // Calculate running balance
            let balance = 0
            const entriesWithBalance = data.entries.map(e => {
                balance += e.debit - e.credit
                return { ...e, balance }
            })
            setEntries(entriesWithBalance)
        } catch (e) {
            console.error('Failed to fetch cash book:', e)
            toast.error('Failed to load cash book data')
        }
        setLoading(false)
    }

    const totalDebit = entries.reduce((s, e) => s + e.debit, 0)
    const totalCredit = entries.reduce((s, e) => s + e.credit, 0)

    if (loading) {
        return (
            <Card>
                <CardContent className="p-8 flex items-center justify-center">
                    <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
                    <span className="ml-2 text-gray-500">Loading cash book...</span>
                </CardContent>
            </Card>
        )
    }

    return (
        <Card>
            <CardHeader>
                <div className="flex items-center justify-between flex-wrap gap-2">
                    <CardTitle className="text-base flex items-center gap-2">💰 Cash Book (Real Data)</CardTitle>
                    <div className="flex gap-2">
                        <span className="px-3 py-1 bg-green-100 text-green-700 rounded-lg text-sm font-semibold">In: {formatCurrency(totalDebit)}</span>
                        <span className="px-3 py-1 bg-red-100 text-red-700 rounded-lg text-sm font-semibold">Out: {formatCurrency(totalCredit)}</span>
                        <Button variant="outline" size="sm" onClick={fetchCashBook}><RefreshCw className="w-4 h-4" /></Button>
                        <Button variant="outline" size="sm"><Download className="w-4 h-4" /> Export</Button>
                    </div>
                </div>
            </CardHeader>
            <CardContent>
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[900px]">
                        <thead>
                            <tr className="border-b-2 border-gray-200 bg-gradient-to-r from-gray-50 to-blue-50">
                                <th className="text-left py-3 px-2 text-xs font-bold text-gray-600">📅 Date/Time</th>
                                <th className="text-left py-3 px-2 text-xs font-bold text-gray-600">🔗 Ref</th>
                                <th className="text-left py-3 px-2 text-xs font-bold text-gray-600">📝 Description</th>
                                <th className="text-left py-3 px-2 text-xs font-bold text-blue-600">🏢 Station</th>
                                <th className="text-left py-3 px-2 text-xs font-bold text-purple-600">⛽ Pump</th>
                                <th className="text-left py-3 px-2 text-xs font-bold text-orange-600">👤 User</th>
                                <th className="text-right py-3 px-2 text-xs font-bold text-green-600">💵 Debit</th>
                                <th className="text-right py-3 px-2 text-xs font-bold text-red-600">💸 Credit</th>
                                <th className="text-right py-3 px-2 text-xs font-bold text-gray-600">💰 Balance</th>
                            </tr>
                        </thead>
                        <tbody>
                            {entries.length === 0 ? (
                                <tr>
                                    <td colSpan={9} className="py-8 text-center text-gray-500">
                                        No transactions found for the selected period
                                    </td>
                                </tr>
                            ) : (
                                entries.map((e, i) => (
                                    <tr key={i} className={`border-b border-gray-100 hover:bg-gray-50 ${e.type === "expense" ? "bg-red-50/30" : ""}`}>
                                        <td className="py-2 px-2 text-sm">
                                            <div>{e.date}</div>
                                            <div className="text-xs text-gray-400">{e.time}</div>
                                        </td>
                                        <td className="py-2 px-2 text-sm font-mono text-blue-600">{e.ref}</td>
                                        <td className="py-2 px-2 text-sm font-medium">{e.description}</td>
                                        <td className="py-2 px-2">
                                            <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded-lg text-xs font-medium">{e.station}</span>
                                        </td>
                                        <td className="py-2 px-2">
                                            {e.pump !== "-" ? (
                                                <span className="px-2 py-1 bg-purple-100 text-purple-700 rounded-lg text-xs font-mono">{e.pump}</span>
                                            ) : (
                                                <span className="text-gray-400">-</span>
                                            )}
                                        </td>
                                        <td className="py-2 px-2">
                                            <span className="px-2 py-1 bg-orange-100 text-orange-700 rounded-lg text-xs">{e.user}</span>
                                        </td>
                                        <td className="py-2 px-2 text-right text-sm font-semibold text-green-600">{e.debit > 0 ? formatCurrency(e.debit) : "-"}</td>
                                        <td className="py-2 px-2 text-right text-sm font-semibold text-red-600">{e.credit > 0 ? formatCurrency(e.credit) : "-"}</td>
                                        <td className={`py-2 px-2 text-right text-sm font-bold ${e.balance >= 0 ? "text-green-700" : "text-red-700"}`}>{formatCurrency(e.balance)}</td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                        {entries.length > 0 && (
                            <tfoot>
                                <tr className="bg-gray-100 font-bold">
                                    <td colSpan={6} className="py-3 px-2 text-sm">📊 TOTALS</td>
                                    <td className="py-3 px-2 text-right text-green-700">{formatCurrency(totalDebit)}</td>
                                    <td className="py-3 px-2 text-right text-red-700">{formatCurrency(totalCredit)}</td>
                                    <td className="py-3 px-2 text-right text-blue-700">{formatCurrency(totalDebit - totalCredit)}</td>
                                </tr>
                            </tfoot>
                        )}
                    </table>
                </div>
            </CardContent>
        </Card>
    )
}

// M-Pesa Book Tab - Fetches real M-Pesa transactions from API
function MpesaBookTab({ dateFrom, dateTo, stationId }: { dateFrom: string; dateTo: string; stationId: number }) {
    const [entries, setEntries] = useState<MpesaBookEntry[]>([])
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        fetchMpesaBook()
    }, [dateFrom, dateTo, stationId])

    const fetchMpesaBook = async () => {
        setLoading(true)
        try {
            const data = await accountingApi.getMpesaBook({
                start_date: dateFrom,
                end_date: dateTo,
                station_id: stationId || undefined
            })
            setEntries(data.entries)
        } catch (e) {
            console.error('Failed to fetch M-Pesa book:', e)
            toast.error('Failed to load M-Pesa data')
        }
        setLoading(false)
    }

    const totalSuccess = entries.filter(e => e.status === "success").reduce((s, e) => s + e.amount, 0)
    const totalLiters = entries.filter(e => e.status === "success").reduce((s, e) => s + e.liters, 0)
    const successCount = entries.filter(e => e.status === "success").length
    const failedCount = entries.filter(e => e.status === "failed").length

    if (loading) {
        return (
            <Card>
                <CardContent className="p-8 flex items-center justify-center">
                    <Loader2 className="w-8 h-8 text-green-600 animate-spin" />
                    <span className="ml-2 text-gray-500">Loading M-Pesa transactions...</span>
                </CardContent>
            </Card>
        )
    }

    return (
        <Card>
            <CardHeader>
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <CardTitle className="text-base flex items-center gap-2">📱 M-Pesa Transaction Book (Real Data)</CardTitle>
                    <div className="flex flex-wrap gap-2">
                        <span className="px-3 py-1 bg-green-100 text-green-700 rounded-lg text-sm font-semibold">✅ {successCount} Success</span>
                        <span className="px-3 py-1 bg-red-100 text-red-700 rounded-lg text-sm font-semibold">❌ {failedCount} Failed</span>
                        <span className="px-3 py-1 bg-blue-100 text-blue-700 rounded-lg text-sm font-semibold">⛽ {totalLiters.toFixed(1)}L</span>
                        <span className="px-3 py-1 bg-purple-100 text-purple-700 rounded-lg text-sm font-bold">{formatCurrency(totalSuccess)}</span>
                        <Button variant="outline" size="sm" onClick={fetchMpesaBook}><RefreshCw className="w-4 h-4" /></Button>
                        <Button variant="outline" size="sm"><Download className="w-4 h-4" /> Export</Button>
                    </div>
                </div>
            </CardHeader>
            <CardContent>
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[1100px]">
                        <thead>
                            <tr className="border-b-2 border-gray-200 bg-gradient-to-r from-green-50 to-emerald-50">
                                <th className="text-left py-3 px-2 text-xs font-bold text-gray-600">📅 Date/Time</th>
                                <th className="text-left py-3 px-2 text-xs font-bold text-gray-600">🔗 Ref</th>
                                <th className="text-left py-3 px-2 text-xs font-bold text-gray-600">📱 Phone</th>
                                <th className="text-left py-3 px-2 text-xs font-bold text-blue-600">🏢 Station</th>
                                <th className="text-left py-3 px-2 text-xs font-bold text-purple-600">⛽ Pump</th>
                                <th className="text-left py-3 px-2 text-xs font-bold text-orange-600">👤 Attendant</th>
                                <th className="text-left py-3 px-2 text-xs font-bold text-cyan-600">🛢️ Fuel</th>
                                <th className="text-right py-3 px-2 text-xs font-bold text-indigo-600">📊 Liters</th>
                                <th className="text-right py-3 px-2 text-xs font-bold text-green-600">💰 Amount</th>
                                <th className="text-left py-3 px-2 text-xs font-bold text-gray-600">🧾 Receipt</th>
                                <th className="text-center py-3 px-2 text-xs font-bold text-gray-600">✅ Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {entries.length === 0 ? (
                                <tr>
                                    <td colSpan={11} className="py-8 text-center text-gray-500">
                                        No M-Pesa transactions found for the selected period
                                    </td>
                                </tr>
                            ) : (
                                entries.map((e, i) => (
                                    <tr key={i} className={`border-b border-gray-100 hover:bg-gray-50 ${e.status === "failed" ? "bg-red-50/50" : ""}`}>
                                        <td className="py-2 px-2 text-sm">
                                            <div>{e.date}</div>
                                            <div className="text-xs text-gray-400">{e.time}</div>
                                        </td>
                                        <td className="py-2 px-2 text-xs font-mono text-blue-600">{e.ref}</td>
                                        <td className="py-2 px-2 text-sm font-mono">{e.phone}</td>
                                        <td className="py-2 px-2">
                                            <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded-lg text-xs font-medium">{e.station}</span>
                                        </td>
                                        <td className="py-2 px-2">
                                            <span className="px-2 py-1 bg-purple-100 text-purple-700 rounded-lg text-xs font-mono">{e.pump}</span>
                                        </td>
                                        <td className="py-2 px-2">
                                            <span className="px-2 py-1 bg-orange-100 text-orange-700 rounded-lg text-xs">{e.user}</span>
                                        </td>
                                        <td className="py-2 px-2">
                                            <span className="px-2 py-1 bg-cyan-100 text-cyan-700 rounded-lg text-xs">{e.fuelType}</span>
                                        </td>
                                        <td className="py-2 px-2 text-right text-sm font-medium text-indigo-600">{e.liters.toFixed(2)}L</td>
                                        <td className="py-2 px-2 text-right text-sm font-bold text-green-600">{formatCurrency(e.amount)}</td>
                                        <td className="py-2 px-2 text-xs font-mono text-gray-600">{e.receipt || "-"}</td>
                                        <td className="py-2 px-2 text-center">
                                            <span className={`px-2 py-1 rounded-lg text-xs font-medium ${e.status === "success" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
                                                {e.status === "success" ? "✅" : "❌"}
                                            </span>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </CardContent>
        </Card>
    )
}


// Trial Balance Tab - Fetches real account balances from API
function TrialBalanceTab({ dateTo }: { dateTo: string }) {
    const [accounts, setAccounts] = useState<TrialBalanceAccount[]>([])
    const [totalDebit, setTotalDebit] = useState(0)
    const [totalCredit, setTotalCredit] = useState(0)
    const [balanced, setBalanced] = useState(true)
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        fetchTrialBalance()
    }, [dateTo])

    const fetchTrialBalance = async () => {
        setLoading(true)
        try {
            const data = await accountingApi.getTrialBalance({
                as_of_date: dateTo
            })
            setAccounts(data.accounts)
            setTotalDebit(data.total_debit)
            setTotalCredit(data.total_credit)
            setBalanced(data.balanced)
        } catch (e) {
            console.error('Failed to fetch trial balance:', e)
            toast.error('Failed to load trial balance')
        }
        setLoading(false)
    }

    if (loading) {
        return (
            <Card>
                <CardContent className="p-8 flex items-center justify-center">
                    <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
                    <span className="ml-2 text-gray-500">Loading trial balance...</span>
                </CardContent>
            </Card>
        )
    }

    return (
        <Card>
            <CardHeader>
                <div className="flex items-center justify-between">
                    <CardTitle className="text-base">⚖️ Trial Balance (Real Data)</CardTitle>
                    <div className="flex gap-2">
                        <span className={`px-3 py-1 rounded-lg text-sm font-bold ${balanced ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
                            {balanced ? "✅ Balanced" : "⚠️ Unbalanced"}
                        </span>
                        <Button variant="outline" size="sm" onClick={fetchTrialBalance}><RefreshCw className="w-4 h-4" /></Button>
                    </div>
                </div>
            </CardHeader>
            <CardContent>
                <div className="overflow-x-auto">
                    <table className="w-full">
                        <thead>
                            <tr className="border-b-2 border-gray-200 bg-blue-50">
                                <th className="text-left py-3 px-3 text-xs font-bold">Code</th>
                                <th className="text-left py-3 px-3 text-xs font-bold">Account Name</th>
                                <th className="text-right py-3 px-3 text-xs font-bold text-green-600">Debit (Dr)</th>
                                <th className="text-right py-3 px-3 text-xs font-bold text-red-600">Credit (Cr)</th>
                            </tr>
                        </thead>
                        <tbody>
                            {accounts.length === 0 ? (
                                <tr>
                                    <td colSpan={4} className="py-8 text-center text-gray-500">
                                        No accounts found
                                    </td>
                                </tr>
                            ) : (
                                accounts.map((a) => (
                                    <tr key={a.code} className="border-b border-gray-100 hover:bg-gray-50">
                                        <td className="py-2 px-3 text-sm font-mono text-gray-500">{a.code}</td>
                                        <td className="py-2 px-3 text-sm font-medium">{a.name}</td>
                                        <td className="py-2 px-3 text-right text-sm">{a.debit > 0 ? formatCurrency(a.debit) : "-"}</td>
                                        <td className="py-2 px-3 text-right text-sm">{a.credit > 0 ? formatCurrency(a.credit) : "-"}</td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                        <tfoot>
                            <tr className="bg-gray-100 font-bold text-lg">
                                <td colSpan={2} className="py-3 px-3">TOTALS</td>
                                <td className="py-3 px-3 text-right text-green-700">{formatCurrency(totalDebit)}</td>
                                <td className="py-3 px-3 text-right text-red-700">{formatCurrency(totalCredit)}</td>
                            </tr>
                        </tfoot>
                    </table>
                </div>
            </CardContent>
        </Card>
    )
}

// Profit & Loss Tab - Fetches real revenue/expense data from API
function ProfitLossTab({ dateFrom, dateTo }: { dateFrom: string; dateTo: string }) {
    const [revenue, setRevenue] = useState<PnLItem[]>([])
    const [expenses, setExpenses] = useState<PnLItem[]>([])
    const [totalRevenue, setTotalRevenue] = useState(0)
    const [totalExpenses, setTotalExpenses] = useState(0)
    const [netProfit, setNetProfit] = useState(0)
    const [margin, setMargin] = useState(0)
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        fetchProfitLoss()
    }, [dateFrom, dateTo])

    const fetchProfitLoss = async () => {
        setLoading(true)
        try {
            const data = await accountingApi.getProfitLoss({
                start_date: dateFrom,
                end_date: dateTo
            })
            setRevenue(data.revenue)
            setExpenses(data.expenses)
            setTotalRevenue(data.total_revenue)
            setTotalExpenses(data.total_expenses)
            setNetProfit(data.net_profit)
            setMargin(data.margin)
        } catch (e) {
            console.error('Failed to fetch P&L:', e)
            toast.error('Failed to load profit & loss data')
        }
        setLoading(false)
    }

    if (loading) {
        return (
            <Card>
                <CardContent className="p-8 flex items-center justify-center">
                    <Loader2 className="w-8 h-8 text-green-600 animate-spin" />
                    <span className="ml-2 text-gray-500">Loading profit & loss...</span>
                </CardContent>
            </Card>
        )
    }

    return (
        <div className="grid lg:grid-cols-2 gap-6">
            <Card className="bg-gradient-to-br from-green-50 to-emerald-50">
                <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle className="text-base text-green-800">📈 Revenue</CardTitle>
                    <Button variant="outline" size="sm" onClick={fetchProfitLoss}><RefreshCw className="w-4 h-4" /></Button>
                </CardHeader>
                <CardContent>
                    {revenue.map((r) => (
                        <div key={r.name} className="flex justify-between py-2 border-b border-green-200">
                            <span className="text-gray-700">{r.name}</span>
                            <span className="font-semibold text-green-700">{formatCurrency(r.amount)}</span>
                        </div>
                    ))}
                    <div className="flex justify-between py-3 mt-2 font-bold text-lg">
                        <span>Total Revenue</span>
                        <span className="text-green-700">{formatCurrency(totalRevenue)}</span>
                    </div>
                </CardContent>
            </Card>

            <Card className="bg-gradient-to-br from-red-50 to-orange-50">
                <CardHeader><CardTitle className="text-base text-red-800">📉 Expenses</CardTitle></CardHeader>
                <CardContent>
                    {expenses.map((e) => (
                        <div key={e.name} className="flex justify-between py-2 border-b border-red-200">
                            <span className="text-gray-700">{e.name}</span>
                            <span className="font-semibold text-red-700">{formatCurrency(e.amount)}</span>
                        </div>
                    ))}
                    <div className="flex justify-between py-3 mt-2 font-bold text-lg">
                        <span>Total Expenses</span>
                        <span className="text-red-700">{formatCurrency(totalExpenses)}</span>
                    </div>
                </CardContent>
            </Card>

            <Card className={`lg:col-span-2 ${netProfit >= 0 ? "bg-gradient-to-r from-green-100 to-emerald-100" : "bg-gradient-to-r from-red-100 to-orange-100"}`}>
                <CardContent className="p-6 text-center">
                    <p className="text-lg font-medium text-gray-600 mb-2">💼 Net {netProfit >= 0 ? "Profit" : "Loss"}</p>
                    <p className={`text-4xl font-bold ${netProfit >= 0 ? "text-green-700" : "text-red-700"}`}>
                        {netProfit >= 0 ? "🎉 " : "⚠️ "}{formatCurrency(Math.abs(netProfit))}
                    </p>
                    <p className="text-sm text-gray-500 mt-2">Margin: {margin.toFixed(1)}%</p>
                </CardContent>
            </Card>
        </div>
    )
}

// Balance Sheet Tab - Fetches real assets/liabilities from API
function BalanceSheetTab({ dateTo }: { dateTo: string }) {
    const [assets, setAssets] = useState<BalanceSheetCategory[]>([])
    const [liabilities, setLiabilities] = useState<BalanceSheetCategory[]>([])
    const [equity, setEquity] = useState<{ name: string; amount: number }[]>([])
    const [totalAssets, setTotalAssets] = useState(0)
    const [totalLiabilities, setTotalLiabilities] = useState(0)
    const [totalEquity, setTotalEquity] = useState(0)
    const [balanced, setBalanced] = useState(true)
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        fetchBalanceSheet()
    }, [dateTo])

    const fetchBalanceSheet = async () => {
        setLoading(true)
        try {
            const data = await accountingApi.getBalanceSheet({
                as_of_date: dateTo
            })
            setAssets(data.assets)
            setLiabilities(data.liabilities)
            setEquity(data.equity)
            setTotalAssets(data.total_assets)
            setTotalLiabilities(data.total_liabilities)
            setTotalEquity(data.total_equity)
            setBalanced(data.balanced)
        } catch (e) {
            console.error('Failed to fetch balance sheet:', e)
            toast.error('Failed to load balance sheet')
        }
        setLoading(false)
    }

    if (loading) {
        return (
            <Card>
                <CardContent className="p-8 flex items-center justify-center">
                    <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
                    <span className="ml-2 text-gray-500">Loading balance sheet...</span>
                </CardContent>
            </Card>
        )
    }

    return (
        <div className="grid lg:grid-cols-2 gap-6">
            <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle className="text-base text-blue-800">📊 Assets</CardTitle>
                    <Button variant="outline" size="sm" onClick={fetchBalanceSheet}><RefreshCw className="w-4 h-4" /></Button>
                </CardHeader>
                <CardContent>
                    {assets.map((cat) => (
                        <div key={cat.category} className="mb-4">
                            <p className="text-sm font-bold text-gray-600 mb-2">{cat.category}</p>
                            {cat.items.map((item) => (
                                <div key={item.name} className="flex justify-between py-1.5 pl-4 border-b border-gray-100">
                                    <span className="text-sm">{item.name}</span>
                                    <span className="text-sm font-medium">{formatCurrency(item.amount)}</span>
                                </div>
                            ))}
                        </div>
                    ))}
                    <div className="flex justify-between py-3 mt-2 font-bold border-t-2">
                        <span>Total Assets</span>
                        <span className="text-blue-700">{formatCurrency(totalAssets)}</span>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle className="text-base text-purple-800">📋 Liabilities & Equity</CardTitle>
                    <span className={`px-3 py-1 rounded-lg text-xs font-bold ${balanced ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
                        {balanced ? "✅" : "⚠️"}
                    </span>
                </CardHeader>
                <CardContent>
                    {liabilities.map((cat) => (
                        <div key={cat.category} className="mb-4">
                            <p className="text-sm font-bold text-gray-600 mb-2">{cat.category}</p>
                            {cat.items.map((item) => (
                                <div key={item.name} className="flex justify-between py-1.5 pl-4 border-b border-gray-100">
                                    <span className="text-sm">{item.name}</span>
                                    <span className="text-sm font-medium">{formatCurrency(item.amount)}</span>
                                </div>
                            ))}
                        </div>
                    ))}
                    <p className="text-sm font-bold text-gray-600 mt-4 mb-2">Equity</p>
                    {equity.map((e) => (
                        <div key={e.name} className="flex justify-between py-1.5 pl-4 border-b border-gray-100">
                            <span className="text-sm">{e.name}</span>
                            <span className="text-sm font-medium">{formatCurrency(e.amount)}</span>
                        </div>
                    ))}
                    <div className="flex justify-between py-3 mt-2 font-bold border-t-2">
                        <span>Total L + E</span>
                        <span className="text-purple-700">{formatCurrency(totalLiabilities + totalEquity)}</span>
                    </div>
                </CardContent>
            </Card>
        </div>
    )
}

// General Ledger Tab - Fetches real ledger entries from API
function LedgerTab({ dateFrom, dateTo }: { dateFrom: string; dateTo: string }) {
    const [selectedAccount, setSelectedAccount] = useState("4000")
    const [entries, setEntries] = useState<LedgerEntry[]>([])
    const [totalDebit, setTotalDebit] = useState(0)
    const [totalCredit, setTotalCredit] = useState(0)
    const [balance, setBalance] = useState(0)
    const [loading, setLoading] = useState(true)

    const accounts = [
        { code: "4000", name: "💰 Fuel Sales Revenue", type: "Revenue" },
        { code: "1100", name: "📱 M-Pesa Float", type: "Asset" },
    ]

    useEffect(() => {
        fetchLedger()
    }, [selectedAccount, dateFrom, dateTo])

    const fetchLedger = async () => {
        setLoading(true)
        try {
            const data = await accountingApi.getLedger({
                account_code: selectedAccount,
                start_date: dateFrom,
                end_date: dateTo
            })
            setEntries(data.entries)
            setTotalDebit(data.total_debit)
            setTotalCredit(data.total_credit)
            setBalance(data.balance)
        } catch (e) {
            console.error('Failed to fetch ledger:', e)
            toast.error('Failed to load ledger data')
        }
        setLoading(false)
    }

    const currentAccount = accounts.find(a => a.code === selectedAccount)

    return (
        <div className="space-y-4">
            {/* Account Selector */}
            <Card>
                <CardContent className="p-4">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                        <div className="flex-1">
                            <label className="block text-sm font-medium text-gray-600 mb-1">📖 Select Account</label>
                            <select
                                value={selectedAccount}
                                onChange={(e) => setSelectedAccount(e.target.value)}
                                className="w-full px-4 py-3 border border-gray-200 rounded-xl bg-white text-sm font-medium"
                            >
                                {accounts.map(a => (
                                    <option key={a.code} value={a.code}>[{a.code}] {a.name}</option>
                                ))}
                            </select>
                        </div>
                        <div className="flex gap-2">
                            <Button variant="outline" size="sm" onClick={fetchLedger}><RefreshCw className="w-4 h-4" /></Button>
                            <Button variant="outline" size="sm"><Download className="w-4 h-4" /> Export</Button>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Account Info Card */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-xl p-4 border border-gray-100">
                    <p className="text-xs text-gray-500">Account Code</p>
                    <p className="text-lg font-bold text-blue-600 font-mono">{selectedAccount}</p>
                </div>
                <div className="bg-white rounded-xl p-4 border border-gray-100">
                    <p className="text-xs text-gray-500">Account Name</p>
                    <p className="text-lg font-bold text-gray-900">{currentAccount?.name}</p>
                </div>
                <div className="bg-white rounded-xl p-4 border border-gray-100">
                    <p className="text-xs text-gray-500">Account Type</p>
                    <p className="text-lg font-bold text-purple-600">{currentAccount?.type}</p>
                </div>
                <div className="bg-white rounded-xl p-4 border border-gray-100">
                    <p className="text-xs text-gray-500">Current Balance</p>
                    <p className="text-lg font-bold text-green-600">{formatCurrency(balance)}</p>
                </div>
            </div>

            {/* Ledger Entries Table */}
            <Card>
                <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2">📖 Ledger Entries - {currentAccount?.name} {loading && <Loader2 className="w-4 h-4 animate-spin" />}</CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[700px]">
                            <thead>
                                <tr className="border-b-2 border-gray-200 bg-gradient-to-r from-blue-50 to-indigo-50">
                                    <th className="text-left py-3 px-3 text-xs font-bold text-gray-600">📅 Date</th>
                                    <th className="text-left py-3 px-3 text-xs font-bold text-gray-600">🔗 Ref</th>
                                    <th className="text-left py-3 px-3 text-xs font-bold text-gray-600">📝 Description</th>
                                    <th className="text-right py-3 px-3 text-xs font-bold text-green-600">💵 Debit</th>
                                    <th className="text-right py-3 px-3 text-xs font-bold text-red-600">💸 Credit</th>
                                    <th className="text-right py-3 px-3 text-xs font-bold text-blue-600">💰 Balance</th>
                                </tr>
                            </thead>
                            <tbody>
                                {entries.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} className="py-8 text-center text-gray-500">
                                            No ledger entries found for the selected period
                                        </td>
                                    </tr>
                                ) : (
                                    entries.map((e, i) => (
                                        <tr key={i} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                                            <td className="py-3 px-3 text-sm">{e.date}</td>
                                            <td className="py-3 px-3 text-sm font-mono text-blue-600">{e.ref}</td>
                                            <td className="py-3 px-3 text-sm font-medium">{e.description}</td>
                                            <td className="py-3 px-3 text-right text-sm font-semibold text-green-600">{e.debit > 0 ? formatCurrency(e.debit) : "-"}</td>
                                            <td className="py-3 px-3 text-right text-sm font-semibold text-red-600">{e.credit > 0 ? formatCurrency(e.credit) : "-"}</td>
                                            <td className="py-3 px-3 text-right text-sm font-bold text-blue-700">{formatCurrency(e.balance)}</td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                            <tfoot>
                                <tr className="bg-gray-100 font-bold">
                                    <td colSpan={3} className="py-3 px-3 text-sm">📊 TOTALS</td>
                                    <td className="py-3 px-3 text-right text-green-700">{formatCurrency(totalDebit)}</td>
                                    <td className="py-3 px-3 text-right text-red-700">{formatCurrency(totalCredit)}</td>
                                    <td className="py-3 px-3 text-right text-blue-700">{formatCurrency(balance)}</td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                </CardContent>
            </Card>
        </div>
    )
}

// Reconciliation Tab - Fetches real reconciliation data from API
function ReconciliationTab({ dateFrom, dateTo }: { dateFrom: string; dateTo: string }) {
    const [reconcileType, setReconcileType] = useState<"bank" | "mpesa">("mpesa")
    const [bankStatement, setBankStatement] = useState<ReconciliationRecord[]>([])
    const [systemRecords, setSystemRecords] = useState<ReconciliationRecord[]>([])
    const [bankTotal, setBankTotal] = useState(0)
    const [systemTotal, setSystemTotal] = useState(0)
    const [difference, setDifference] = useState(0)
    const [matchedCount, setMatchedCount] = useState(0)
    const [unmatchedCount, setUnmatchedCount] = useState(0)
    const [matchRate, setMatchRate] = useState(0)
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        fetchReconciliation()
    }, [reconcileType, dateFrom, dateTo])

    const fetchReconciliation = async () => {
        setLoading(true)
        try {
            const data = await accountingApi.getReconciliation({
                type: reconcileType,
                start_date: dateFrom,
                end_date: dateTo
            })
            setBankStatement(data.bank_statement)
            setSystemRecords(data.system_records)
            setBankTotal(data.bank_total)
            setSystemTotal(data.system_total)
            setDifference(data.difference)
            setMatchedCount(data.matched_count)
            setUnmatchedCount(data.unmatched_count)
            setMatchRate(data.match_rate)
        } catch (e) {
            console.error('Failed to fetch reconciliation:', e)
            toast.error('Failed to load reconciliation data')
        }
        setLoading(false)
    }

    return (
        <div className="space-y-6">
            {/* Reconciliation Type Selector */}
            <div className="flex gap-3">
                <button
                    onClick={() => setReconcileType("bank")}
                    className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all ${reconcileType === "bank" ? "bg-blue-600 text-white" : "bg-white border border-gray-200"}`}
                >
                    🏦 Bank Reconciliation
                </button>
                <button
                    onClick={() => setReconcileType("mpesa")}
                    className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all ${reconcileType === "mpesa" ? "bg-green-600 text-white" : "bg-white border border-gray-200"}`}
                >
                    📱 M-Pesa Reconciliation
                </button>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-xl p-4 border border-blue-200">
                    <p className="text-xs text-blue-600 font-medium">🏦 {reconcileType === "bank" ? "Bank" : "M-Pesa"} Balance</p>
                    <p className="text-2xl font-bold text-blue-700">{formatCurrency(bankTotal)}</p>
                </div>
                <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-xl p-4 border border-purple-200">
                    <p className="text-xs text-purple-600 font-medium">💻 System Balance</p>
                    <p className="text-2xl font-bold text-purple-700">{formatCurrency(systemTotal)}</p>
                </div>
                <div className={`rounded-xl p-4 border ${difference === 0 ? "bg-gradient-to-br from-green-50 to-green-100 border-green-200" : "bg-gradient-to-br from-red-50 to-red-100 border-red-200"}`}>
                    <p className={`text-xs font-medium ${difference === 0 ? "text-green-600" : "text-red-600"}`}>⚖️ Difference</p>
                    <p className={`text-2xl font-bold ${difference === 0 ? "text-green-700" : "text-red-700"}`}>
                        {difference === 0 ? "✅ Matched" : formatCurrency(Math.abs(difference))}
                    </p>
                </div>
                <div className="bg-gradient-to-br from-amber-50 to-amber-100 rounded-xl p-4 border border-amber-200">
                    <p className="text-xs text-amber-600 font-medium">📊 Match Rate</p>
                    <p className="text-2xl font-bold text-amber-700">{matchRate.toFixed(0)}%</p>
                    <p className="text-xs text-amber-600">{matchedCount} matched, {unmatchedCount} pending</p>
                </div>
            </div>

            {/* Side by Side Comparison */}
            <div className="grid lg:grid-cols-2 gap-6">
                {/* Bank Statement */}
                <Card>
                    <CardHeader className="bg-gradient-to-r from-blue-50 to-indigo-50 flex flex-row items-center justify-between">
                        <CardTitle className="text-base flex items-center gap-2">🏦 {reconcileType === "bank" ? "Bank" : "M-Pesa"} Statement</CardTitle>
                        <Button variant="outline" size="sm" onClick={fetchReconciliation}><RefreshCw className="w-4 h-4" /></Button>
                    </CardHeader>
                    <CardContent className="p-0">
                        <div className="overflow-x-auto">
                            <table className="w-full">
                                <thead>
                                    <tr className="border-b border-gray-200 bg-gray-50">
                                        <th className="text-left py-2 px-3 text-xs font-bold">Date</th>
                                        <th className="text-left py-2 px-3 text-xs font-bold">Reference</th>
                                        <th className="text-left py-2 px-3 text-xs font-bold">Description</th>
                                        <th className="text-right py-2 px-3 text-xs font-bold">Amount</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {bankStatement.map((e, i) => (
                                        <tr key={i} className="border-b border-gray-100 hover:bg-gray-50">
                                            <td className="py-2 px-3 text-sm">{e.date}</td>
                                            <td className="py-2 px-3 text-sm font-mono text-xs">{e.ref}</td>
                                            <td className="py-2 px-3 text-sm">{e.description}</td>
                                            <td className={`py-2 px-3 text-right text-sm font-semibold ${e.type === "credit" ? "text-green-600" : "text-red-600"}`}>
                                                {e.type === "credit" ? "+" : "-"}{formatCurrency(e.amount)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                                <tfoot>
                                    <tr className="bg-blue-50 font-bold">
                                        <td colSpan={3} className="py-2 px-3 text-sm">Balance</td>
                                        <td className="py-2 px-3 text-right text-blue-700">{formatCurrency(bankTotal)}</td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                    </CardContent>
                </Card>

                {/* System Records */}
                <Card>
                    <CardHeader className="bg-gradient-to-r from-purple-50 to-pink-50">
                        <CardTitle className="text-base flex items-center gap-2">💻 System Records</CardTitle>
                    </CardHeader>
                    <CardContent className="p-0">
                        <div className="overflow-x-auto">
                            <table className="w-full">
                                <thead>
                                    <tr className="border-b border-gray-200 bg-gray-50">
                                        <th className="text-left py-2 px-3 text-xs font-bold">Date</th>
                                        <th className="text-left py-2 px-3 text-xs font-bold">Reference</th>
                                        <th className="text-left py-2 px-3 text-xs font-bold">Description</th>
                                        <th className="text-right py-2 px-3 text-xs font-bold">Amount</th>
                                        <th className="text-center py-2 px-3 text-xs font-bold">Status</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {systemRecords.map((e, i) => (
                                        <tr key={i} className={`border-b border-gray-100 hover:bg-gray-50 ${!e.matched ? "bg-amber-50" : ""}`}>
                                            <td className="py-2 px-3 text-sm">{e.date}</td>
                                            <td className="py-2 px-3 text-sm font-mono text-xs">{e.ref}</td>
                                            <td className="py-2 px-3 text-sm">{e.description}</td>
                                            <td className={`py-2 px-3 text-right text-sm font-semibold ${e.type === "credit" ? "text-green-600" : "text-red-600"}`}>
                                                {e.type === "credit" ? "+" : "-"}{formatCurrency(e.amount)}
                                            </td>
                                            <td className="py-2 px-3 text-center">
                                                {e.matched ? (
                                                    <span className="px-2 py-1 bg-green-100 text-green-700 rounded-lg text-xs">✅ Matched</span>
                                                ) : (
                                                    <span className="px-2 py-1 bg-amber-100 text-amber-700 rounded-lg text-xs">⏳ Pending</span>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                                <tfoot>
                                    <tr className="bg-purple-50 font-bold">
                                        <td colSpan={3} className="py-2 px-3 text-sm">Balance</td>
                                        <td className="py-2 px-3 text-right text-purple-700">{formatCurrency(systemTotal)}</td>
                                        <td></td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Unmatched Items */}
            {unmatchedCount > 0 && (
                <Card className="border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50">
                    <CardHeader>
                        <CardTitle className="text-base flex items-center gap-2">⚠️ Unmatched Items ({unmatchedCount})</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-2">
                            {systemRecords.filter(r => !r.matched).map((e, i) => (
                                <div key={i} className="flex items-center justify-between p-3 bg-white rounded-xl border border-amber-200">
                                    <div className="flex items-center gap-3">
                                        <span className="text-2xl">⚠️</span>
                                        <div>
                                            <p className="font-medium">{e.description}</p>
                                            <p className="text-xs text-gray-500">{e.date} • Ref: {e.ref}</p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <span className={`font-bold ${e.type === "credit" ? "text-green-600" : "text-red-600"}`}>
                                            {formatCurrency(e.amount)}
                                        </span>
                                        <Button size="sm" variant="outline">🔗 Match</Button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Actions */}
            <Card>
                <CardContent className="p-4 flex flex-wrap gap-3">
                    <Button><Download className="w-4 h-4" /> Export Reconciliation Report</Button>
                    <Button variant="outline">📧 Email Report</Button>
                    <Button variant="outline">🖨️ Print</Button>
                    <Button variant="outline">✅ Mark All as Reconciled</Button>
                </CardContent>
            </Card>
        </div>
    )
}

// Main Page
export default function AccountingPage() {
    const [activeTab, setActiveTab] = useState("overview")
    const [loading, setLoading] = useState(true)
    const [stations, setStations] = useState<Station[]>([])
    const [dateFrom, setDateFrom] = useState(() => {
        const d = new Date()
        d.setDate(d.getDate() - 30)
        return d.toISOString().split("T")[0]
    })
    const [dateTo, setDateTo] = useState(new Date().toISOString().split("T")[0])
    const [selectedStation, setSelectedStation] = useState(0)
    const [data, setData] = useState<any>({})

    useEffect(() => {
        fetchData()
    }, [dateFrom, dateTo, selectedStation])

    const fetchData = async () => {
        setLoading(true)
        try {
            if (isSupabaseConfigured() && supabase) {
                const startIso = `${dateFrom}T00:00:00+03:00`
                const endIso = `${dateTo}T23:59:59+03:00`

                let shiftsQuery = supabase
                    .from("pump_shifts")
                    .select("total_sales, cash_sales, mpesa_sales, credit_sales, shift_expenses, opening_time, station_id")
                    .gte("opening_time", startIso)
                    .lte("opening_time", endIso)
                    .order("opening_time", { ascending: true })
                if (selectedStation > 0) shiftsQuery = shiftsQuery.eq("station_id", selectedStation)

                let expQuery = supabase
                    .from("expenses")
                    .select("amount, expense_date, status, category, station_id")
                    .gte("expense_date", dateFrom)
                    .lte("expense_date", dateTo)
                    .order("expense_date", { ascending: true })
                if (selectedStation > 0) expQuery = expQuery.eq("station_id", selectedStation)

                const payrollQuery = supabase
                    .from("payroll")
                    .select("gross_salary, net_salary, paye, nhif, nssf, housing_levy, pay_period, payment_status, created_at")
                    .order("created_at", { ascending: true })

                const isIsolatedTenant = getActiveDbSchema() !== "public"
                let c2bQuery = c2bHostClient
                    .from("c2b_transactions")
                    .select("amount, transaction_time, is_linked, station_id")
                    .gte("transaction_time", startIso)
                    .lte("transaction_time", endIso)
                    .order("transaction_time", { ascending: true })
                    .limit(2000)
                if (selectedStation > 0) c2bQuery = c2bQuery.eq("station_id", selectedStation)

                let c2bPrimaryQuery = supabase
                    .from("c2b_transactions")
                    .select("amount, transaction_time")
                    .gte("transaction_time", startIso)
                    .lte("transaction_time", endIso)
                    .order("transaction_time", { ascending: true })
                    .limit(1000)
                if (selectedStation > 0) c2bPrimaryQuery = c2bPrimaryQuery.eq("station_id", selectedStation)

                const [stRes, shiftsRes, expRes, payRes, c2bLiveRes, c2bPrimaryRes] = await Promise.all([
                    supabase.from("stations").select("station_id, station_name").order("station_name"),
                    shiftsQuery,
                    expQuery,
                    payrollQuery,
                    isIsolatedTenant ? Promise.resolve({ data: [] as Array<{ amount: number; transaction_time: string }> }) : c2bQuery,
                    c2bPrimaryQuery,
                ])

                setStations(stRes.data || [])
                const shifts = shiftsRes.data || []
                const expRows = (expRes.data || []).filter((e: any) => e.status !== "rejected" && e.status !== "cancelled")
                const payrollRows = payRes.data || []
                const c2b = (!isIsolatedTenant && c2bLiveRes.data && c2bLiveRes.data.length > 0) ? c2bLiveRes.data : (c2bPrimaryRes.data || [])

                const cashTotal = shifts.reduce((s: number, x: any) => s + Number(x.cash_sales || 0), 0)
                const mpesaFromShifts = shifts.reduce((s: number, x: any) => s + Number(x.mpesa_sales || 0), 0)
                const mpesaFromC2B = c2b.reduce((s: number, x: any) => s + Number(x.amount || 0), 0)
                const mpesaTotal = Math.max(mpesaFromShifts, mpesaFromC2B)
                const creditTotal = shifts.reduce((s: number, x: any) => s + Number(x.credit_sales || 0), 0)
                const shiftExpenses = shifts.reduce((s: number, x: any) => s + Number(x.shift_expenses || 0), 0)
                const opExpenses = expRows.reduce((s: number, x: any) => s + Number(x.amount || 0), 0)
                const totalExpenses = shiftExpenses + opExpenses

                const payrollGross = payrollRows.reduce((s: number, x: any) => s + Number(x.gross_salary || 0), 0)
                const payrollNet = payrollRows.reduce((s: number, x: any) => s + Number(x.net_salary || 0), 0)
                const payrollStatutory = payrollRows.reduce(
                    (s: number, x: any) =>
                        s + Number(x.paye || 0) + Number(x.nhif || 0) + Number(x.nssf || 0) + Number(x.housing_levy || 0),
                    0
                )

                const totalRevenue = cashTotal + mpesaTotal + creditTotal
                const netOperating = totalRevenue - totalExpenses - payrollGross

                // Chronological daily aggregation combining POS shifts + Live C2B + Expenses
                const dailyMap: Record<string, { iso: string; total: number; mpesaShift: number; mpesaC2b: number; cash: number; credit: number; exp: number }> = {}
                const ensureDay = (iso: string) => {
                    if (!dailyMap[iso]) {
                        dailyMap[iso] = { iso, total: 0, mpesaShift: 0, mpesaC2b: 0, cash: 0, credit: 0, exp: 0 }
                    }
                    return dailyMap[iso]
                }

                shifts.forEach((sh: any) => {
                    const iso = new Date(sh.opening_time).toISOString().split("T")[0]
                    const b = ensureDay(iso)
                    b.cash += Number(sh.cash_sales || 0)
                    b.mpesaShift += Number(sh.mpesa_sales || 0)
                    b.credit += Number(sh.credit_sales || 0)
                    b.exp += Number(sh.shift_expenses || 0)
                })
                c2b.forEach((tx: any) => {
                    const iso = new Date(tx.transaction_time).toISOString().split("T")[0]
                    const b = ensureDay(iso)
                    b.mpesaC2b += Number(tx.amount || 0)
                })
                expRows.forEach((ex: any) => {
                    const iso = String(ex.expense_date || dateTo).slice(0, 10)
                    const b = ensureDay(iso)
                    b.exp += Number(ex.amount || 0)
                })

                const sortedDays = Object.values(dailyMap).sort((a, b) => a.iso.localeCompare(b.iso))
                const dailySales = sortedDays.map((b) => {
                    const mpesa = Math.max(b.mpesaShift, b.mpesaC2b)
                    const total = b.cash + mpesa + b.credit
                    const [, m, d] = b.iso.split("-")
                    return {
                        name: `${parseInt(m, 10)}/${parseInt(d, 10)}`,
                        total,
                        mpesa,
                        cash: b.cash,
                        exp: b.exp,
                        net: total - b.exp,
                    }
                })

                const revenueTrend = dailySales.map((d) => d.total)
                const mpesaTrend = dailySales.map((d) => d.mpesa)
                const cashTrend = dailySales.map((d) => d.cash)
                const expenseTrend = dailySales.map((d) => d.exp)
                const netTrend = dailySales.map((d) => d.net)
                const payrollTrend = payrollRows.map((p: any) => Number(p.gross_salary || 0))

                setData({
                    totalRevenue,
                    fuelSales: totalRevenue,
                    mpesaTotal,
                    cashTotal,
                    creditTotal,
                    expenses: totalExpenses,
                    opExpenses,
                    payrollGross,
                    payrollNet,
                    payrollStatutory,
                    netOperating,
                    c2bCount: c2b.length,
                    dailySales,
                    revenueTrend,
                    mpesaTrend,
                    cashTrend,
                    expenseTrend,
                    payrollTrend,
                    netTrend,
                })
            }
        } catch (e) {
            console.error(e)
            toast.error("Accounting Load Error", "Could not fetch full ledger metrics.")
        }
        setLoading(false)
    }

    const handleExportFinancialCsv = () => {
        const rows = (data.dailySales || []) as Array<{ name: string; total: number; mpesa: number; cash: number; exp: number; net: number }>
        if (rows.length === 0) {
            toast.error("Nothing to Export", "Select a date range with recorded transactions.")
            return
        }
        const header = ["Date", "Total Revenue", "M-Pesa / C2B", "Cash", "Expenses", "Net Position"]
        const lines = [
            header.join(","),
            ...rows.map((r) => [r.name, r.total, r.mpesa, r.cash, r.exp, r.net].join(",")),
        ]
        const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" })
        const url = URL.createObjectURL(blob)
        const a = document.createElement("a")
        a.href = url
        a.download = `accounting-ledger-${dateFrom}-to-${dateTo}.csv`
        a.click()
        URL.revokeObjectURL(url)
        toast.success("Ledger CSV Exported", `${rows.length} daily ledger records downloaded.`)
    }

    return (
        <DashboardLayout>
            <div className="space-y-6">
                {/* Bright Pearl-Aurora Ultra Header */}
                <div className="relative overflow-hidden rounded-3xl border border-indigo-200/70 bg-gradient-to-br from-white via-indigo-50/70 to-cyan-50/80 p-6 shadow-xl shadow-indigo-500/5">
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                        <div className="space-y-2">
                            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-gradient-to-r from-indigo-600 to-cyan-500 text-white text-xs font-bold shadow-sm">
                                <Sparkles className="w-3.5 h-3.5" />
                                LIVE ACCOUNTING, C2B & STATUTORY LEDGER SUITE
                            </div>
                            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 flex items-center gap-2.5">
                                <span className="p-2 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-md">
                                    <Calculator className="w-6 h-6" />
                                </span>
                                Financial Accounting & General Ledger
                            </h1>
                            <p className="text-slate-600 text-sm max-w-2xl">
                                Real-time POS revenue, live Safaricom C2B callbacks, payroll statutory liabilities, expenses, trial balance, and reconciliation.
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                            <Button
                                variant="outline"
                                onClick={fetchData}
                                className="rounded-xl border-indigo-200 bg-white/90 hover:bg-indigo-50 text-indigo-700 font-semibold"
                            >
                                <RefreshCw className={`w-4 h-4 mr-1.5 ${loading ? "animate-spin" : ""}`} /> Sync Live
                            </Button>
                            <Button
                                variant="outline"
                                onClick={() => window.print()}
                                className="rounded-xl border-cyan-200 bg-white/90 hover:bg-cyan-50 text-cyan-700 font-semibold"
                            >
                                <Printer className="w-4 h-4 mr-1.5" /> Print
                            </Button>
                            <Button
                                onClick={handleExportFinancialCsv}
                                className="rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-semibold shadow-md shadow-emerald-500/20"
                            >
                                <Download className="w-4 h-4 mr-1.5" /> Export Ledger CSV
                            </Button>
                        </div>
                    </div>

                    {/* Quick Finance & Payroll Module Navigation Pills */}
                    <div className="mt-5 pt-4 border-t border-indigo-100/80 flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-500 mr-1">
                            Finance Suite:
                        </span>
                        {FINANCE_NAV.map((item) => (
                            <Link
                                key={item.href}
                                href={item.href}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-white bg-gradient-to-r ${item.tone} shadow-sm hover:scale-[1.03] transition-transform`}
                            >
                                <Coins className="w-3.5 h-3.5" /> {item.label}
                            </Link>
                        ))}
                    </div>
                </div>

                {/* Filters */}
                <FilterBar
                    stations={stations}
                    dateFrom={dateFrom}
                    dateTo={dateTo}
                    selectedStation={selectedStation}
                    onStationChange={setSelectedStation}
                    onDateFromChange={setDateFrom}
                    onDateToChange={setDateTo}
                    onApply={() => {
                        fetchData()
                        toast.success("Accounting Filters Applied", `${dateFrom} → ${dateTo}`)
                    }}
                />

                {/* Vivid Gradient Tabs */}
                <div className="flex gap-2 overflow-x-auto pb-2">
                    {TABS.map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-bold whitespace-nowrap transition-all ${
                                activeTab === tab.id
                                    ? "bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-500 text-white shadow-lg shadow-blue-500/25 scale-[1.02]"
                                    : "bg-white text-slate-700 border border-indigo-100 hover:border-indigo-300 hover:bg-indigo-50/60"
                            }`}
                        >
                            <tab.icon className="w-4 h-4" /> {tab.label}
                        </button>
                    ))}
                </div>

                {/* Content */}
                {loading ? (
                    <div className="flex flex-col items-center justify-center py-20 rounded-3xl bg-white/80 border border-indigo-100">
                        <Loader2 className="w-10 h-10 text-indigo-600 animate-spin mb-3" />
                        <p className="text-sm font-semibold text-slate-600">Syncing general ledger, C2B callbacks & payroll...</p>
                    </div>
                ) : (
                    <>
                        {activeTab === "overview" && <OverviewTab data={data} />}
                        {activeTab === "cashbook" && <CashBookTab dateFrom={dateFrom} dateTo={dateTo} stationId={selectedStation} />}
                        {activeTab === "mpesa" && <MpesaBookTab dateFrom={dateFrom} dateTo={dateTo} stationId={selectedStation} />}
                        {activeTab === "trial" && <TrialBalanceTab dateTo={dateTo} />}
                        {activeTab === "pnl" && <ProfitLossTab dateFrom={dateFrom} dateTo={dateTo} />}
                        {activeTab === "balance" && <BalanceSheetTab dateTo={dateTo} />}
                        {activeTab === "ledger" && <LedgerTab dateFrom={dateFrom} dateTo={dateTo} />}
                        {activeTab === "reconcile" && <ReconciliationTab dateFrom={dateFrom} dateTo={dateTo} />}
                    </>
                )}
            </div>
        </DashboardLayout>
    )
}
