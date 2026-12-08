"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import Link from "next/link"
import {
  BarChart3,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  Filter,
  Fuel,
  Hash,
  Link2Off,
  Printer,
  Radio,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Smartphone,
  Wallet,
} from "lucide-react"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { UltraHeroCard } from "@/components/ui/ultra-hero-card"
import { toast } from "@/components/ui/toast"
import { formatCurrency, getErrorMessage } from "@/lib/utils"
import { supabase, isSupabaseConfigured } from "@/lib/supabase"
import {
  buildDailyC2BFlow,
  buildStationTillRollups,
  enrichC2BTransactions,
  type C2BSaleMeta,
  type C2BStationMeta,
  type C2BTransactionRaw,
  type C2BUserMeta,
  type EnrichedC2BTransaction,
} from "@/components/c2b-payments/c2b-intelligence"
import {
  C2BFlowTrendChart,
  C2BInspectorModal,
  TillDistributionCard,
} from "@/components/c2b-payments/c2b-visuals"
import {
  C2BMassiveDataGrid,
  type C2BStatusTab,
} from "@/components/c2b-payments/c2b-datagrid"

type DatePreset = "today" | "7d" | "30d" | "90d" | "all"
type ViewSection = "all" | "charts" | "grid"

function isoDateDaysAgo(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return d.toISOString().slice(0, 10)
}

export default function C2BPaymentsPage() {
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [livePoll, setLivePoll] = useState(true)
  const [lastSyncedAt, setLastSyncedAt] = useState<string>("")

  const [rawTransactions, setRawTransactions] = useState<C2BTransactionRaw[]>([])
  const [stations, setStations] = useState<C2BStationMeta[]>([])
  const [sales, setSales] = useState<C2BSaleMeta[]>([])
  const [users, setUsers] = useState<C2BUserMeta[]>([])

  // Filters
  const [datePreset, setDatePreset] = useState<DatePreset>("all")
  const [filterDateFrom, setFilterDateFrom] = useState("")
  const [filterDateTo, setFilterDateTo] = useState("")
  const [searchQuery, setSearchQuery] = useState("")
  const [filterReceipt, setFilterReceipt] = useState("")
  const [filterTill, setFilterTill] = useState<number | "">("")
  const [filterMinAmount, setFilterMinAmount] = useState("")
  const [filterMaxAmount, setFilterMaxAmount] = useState("")

  const [statusTab, setStatusTab] = useState<C2BStatusTab>("all")
  const [tabInitialized, setTabInitialized] = useState(false)
  const [viewSection, setViewSection] = useState<ViewSection>("all")
  const [inspectTxn, setInspectTxn] = useState<EnrichedC2BTransaction | null>(null)

  const applyPreset = (preset: DatePreset) => {
    setDatePreset(preset)
    if (preset === "all") {
      setFilterDateFrom("")
      setFilterDateTo("")
    } else if (preset === "today") {
      const t = isoDateDaysAgo(0)
      setFilterDateFrom(t)
      setFilterDateTo(t)
    } else if (preset === "7d") {
      setFilterDateFrom(isoDateDaysAgo(7))
      setFilterDateTo(isoDateDaysAgo(0))
    } else if (preset === "30d") {
      setFilterDateFrom(isoDateDaysAgo(30))
      setFilterDateTo(isoDateDaysAgo(0))
    } else {
      setFilterDateFrom(isoDateDaysAgo(90))
      setFilterDateTo(isoDateDaysAgo(0))
    }
  }

  const fetchData = useCallback(
    async (silent = false) => {
      if (!isSupabaseConfigured() || !supabase) {
        toast.error("Database Error", "Supabase not configured")
        setLoading(false)
        return
      }
      if (!silent && rawTransactions.length === 0) setLoading(true)
      else if (silent) setRefreshing(true)

      try {
        const [txnRes, stRes, saleRes, usrRes] = await Promise.all([
          supabase
            .from("c2b_transactions")
            .select("*")
            .order("created_at", { ascending: false })
            .limit(2000),
          supabase
            .from("stations")
            .select("station_id, station_name, station_code, mpesa_till_number")
            .eq("is_active", true)
            .order("station_name"),
          supabase
            .from("sales")
            .select("sale_id, sale_id_no, amount, total_amount, liters_sold, station_id, created_at, transaction_status")
            .order("created_at", { ascending: false })
            .limit(1000),
          supabase.from("users_new").select("user_id, full_name").eq("is_active", true),
        ])

        if (txnRes.error) {
          toast.error("Failed to Load C2B", txnRes.error.message)
        } else {
          const rows = (txnRes.data as C2BTransactionRaw[]) || []
          setRawTransactions(rows)
          if (!tabInitialized) {
            const hasUnlinked = rows.some((r) => !r.is_linked)
            setStatusTab(hasUnlinked ? "unlinked" : "all")
            setTabInitialized(true)
          }
        }

        setStations((stRes.data as C2BStationMeta[]) || [])
        setSales((saleRes.data as C2BSaleMeta[]) || [])
        setUsers((usrRes.data as C2BUserMeta[]) || [])
        setLastSyncedAt(
          new Date().toLocaleTimeString("en-KE", {
            timeZone: "Africa/Nairobi",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })
        )
      } catch (err) {
        toast.error("Error", getErrorMessage(err, "Failed to load C2B payments"))
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [rawTransactions.length, tabInitialized]
  )

  useEffect(() => {
    fetchData(false)
  }, [fetchData])

  // Optional 30s live polling
  useEffect(() => {
    if (!livePoll) return
    const interval = setInterval(() => {
      fetchData(true)
    }, 30_000)
    return () => clearInterval(interval)
  }, [livePoll, fetchData])

  // Enrichment
  const enrichedAll = useMemo(
    () =>
      enrichC2BTransactions({
        transactions: rawTransactions,
        stations,
        sales,
        users,
      }),
    [rawTransactions, stations, sales, users]
  )

  // Apply header filters (before unlinked/linked status tab)
  const filteredBase = useMemo(() => {
    return enrichedAll.filter((t) => {
      const dk = t.eventIso ? t.eventIso.slice(0, 10) : ""
      if (filterDateFrom && (!dk || dk < filterDateFrom)) return false
      if (filterDateTo && (!dk || dk > filterDateTo)) return false
      if (filterTill !== "" && t.raw.station_id !== Number(filterTill)) return false
      if (filterReceipt.trim()) {
        if (!t.receipt.toLowerCase().includes(filterReceipt.trim().toLowerCase())) return false
      }
      if (filterMinAmount) {
        if (t.amountKes < parseFloat(filterMinAmount)) return false
      }
      if (filterMaxAmount) {
        if (t.amountKes > parseFloat(filterMaxAmount)) return false
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase()
        const hay = `${t.receipt} ${t.customerName} ${t.phoneDisplay} ${t.stationName} ${t.linkedSaleReceipt || ""} ${t.accountReference}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [
    enrichedAll,
    filterDateFrom,
    filterDateTo,
    filterTill,
    filterReceipt,
    filterMinAmount,
    filterMaxAmount,
    searchQuery,
  ])

  const dailyFlow = useMemo(() => buildDailyC2BFlow(filteredBase), [filteredBase])
  const tillRollups = useMemo(() => buildStationTillRollups(filteredBase), [filteredBase])

  const stats = useMemo(() => {
    const unlinked = filteredBase.filter((t) => !t.isLinked)
    const linked = filteredBase.filter((t) => t.isLinked)
    const totalKes = filteredBase.reduce((s, t) => s + t.amountKes, 0)
    const unlinkedKes = unlinked.reduce((s, t) => s + t.amountKes, 0)
    const linkedKes = linked.reduce((s, t) => s + t.amountKes, 0)
    const avgKes = filteredBase.length > 0 ? totalKes / filteredBase.length : 0
    const maxKes = filteredBase.reduce((m, t) => Math.max(m, t.amountKes), 0)
    const activeTills = new Set(filteredBase.filter((t) => t.raw.station_id).map((t) => t.raw.station_id)).size
    const linkRatePct = filteredBase.length > 0 ? Math.round((linked.length / filteredBase.length) * 100) : 100
    const latestAge = filteredBase[0]?.ageLabel || "—"

    return {
      totalCount: filteredBase.length,
      unlinkedCount: unlinked.length,
      linkedCount: linked.length,
      totalKes,
      unlinkedKes,
      linkedKes,
      avgKes,
      maxKes,
      activeTills,
      linkRatePct,
      latestAge,
    }
  }, [filteredBase])

  const kpiSeries = useMemo(
    () => ({
      total: dailyFlow.map((d) => d.totalKes),
      unlinked: dailyFlow.map((d) => d.unlinkedKes),
      linked: dailyFlow.map((d) => d.linkedKes),
      tickets: filteredBase.slice(0, 20).reverse().map((t) => t.amountKes),
      tills: tillRollups.map((r) => r.totalKes),
      counts: dailyFlow.map((d) => d.txCount),
    }),
    [dailyFlow, filteredBase, tillRollups]
  )

  // Reconcile Link / Unlink Handlers
  const handleLinkToSale = async (txn: EnrichedC2BTransaction, saleId: number) => {
    if (!supabase) throw new Error("Database not configured")
    const { error } = await supabase
      .from("c2b_transactions")
      .update({
        is_linked: true,
        linked_sale_id: saleId,
        linked_at: new Date().toISOString(),
      })
      .eq("id", txn.id)

    if (error) throw error

    await supabase
      .from("sales")
      .update({
        mpesa_receipt_number: txn.receipt,
      })
      .eq("sale_id", saleId)

    toast.success("C2B Reconciled", `${txn.receipt} linked cleanly to sale #${saleId}`)
    await fetchData(true)
  }

  const handleUnlink = async (txn: EnrichedC2BTransaction) => {
    if (!supabase) return
    try {
      const { error } = await supabase
        .from("c2b_transactions")
        .update({
          is_linked: false,
          linked_sale_id: null,
          linked_at: null,
        })
        .eq("id", txn.id)
      if (error) throw error
      toast.success("C2B Unlinked", `${txn.receipt} moved back to Unlinked Queue`)
      await fetchData(true)
    } catch (err) {
      toast.error("Unlink Failed", getErrorMessage(err, "Could not unlink callback"))
    }
  }

  // Exports
  const exportToExcel = () => {
    let html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
      body{font-family:'Segoe UI',Tahoma,sans-serif}
      .header{background:linear-gradient(135deg,#065f46,#071b45);color:#fff;padding:18px;text-align:center}
      table{width:100%;border-collapse:collapse;margin-top:10px}
      th{background:#0f172a;color:#fff;padding:10px 8px;text-align:left;font-size:11px;text-transform:uppercase}
      td{padding:8px;border-bottom:1px solid #e2e8f0;font-size:12px}
      tr:nth-child(even){background:#f8fafc}
    </style></head><body>
    <div class="header"><h1>ALPHA ENERGY · M-PESA C2B TILL CALLBACKS</h1><p>Generated ${new Date().toLocaleString()}</p></div>
    <table><thead><tr>
      <th>Receipt</th><th>Customer</th><th>Phone/ID</th><th>Amount</th>
      <th>Station/Till</th><th>Linked Sale</th><th>Time</th><th>Status</th>
    </tr></thead><tbody>`

    filteredBase.forEach((t) => {
      html += `<tr>
        <td><b>${t.receipt}</b></td>
        <td>${t.customerName}</td>
        <td>${t.phoneDisplay}</td>
        <td><b>${formatCurrency(t.amountKes)}</b></td>
        <td>${t.stationName} ${t.tillNumber ? `(${t.tillNumber})` : ""}</td>
        <td>${t.linkedSaleReceipt || "Unlinked"}</td>
        <td>${t.eventIso ? new Date(t.eventIso).toLocaleString() : "—"}</td>
        <td>${t.isLinked ? "LINKED" : "UNLINKED"}</td>
      </tr>`
    })
    html += `</tbody></table></body></html>`

    const blob = new Blob([html], { type: "application/vnd.ms-excel" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `Alpha_Energy_C2B_Payments_${new Date().toISOString().slice(0, 10)}.xls`
    a.click()
    URL.revokeObjectURL(url)
    toast.success("Excel Exported", `${filteredBase.length} C2B callbacks exported`)
  }

  const exportToCsv = () => {
    if (filteredBase.length === 0) {
      toast.error("Nothing to Export", "No C2B callbacks match active filters")
      return
    }
    const headers = [
      "Mpesa_Receipt",
      "Customer",
      "Phone_Or_MSISDN",
      "Amount_KES",
      "Station",
      "Till_Number",
      "Status",
      "Linked_Sale_Receipt",
      "Transaction_Time",
    ]
    const csvRows = [
      headers.join(","),
      ...filteredBase.map((t) =>
        [
          `"${t.receipt}"`,
          `"${t.customerName}"`,
          `"${t.phoneDisplay}"`,
          t.amountKes,
          `"${t.stationName}"`,
          `"${t.tillNumber || ""}"`,
          t.isLinked ? "LINKED" : "UNLINKED",
          `"${t.linkedSaleReceipt || ""}"`,
          `"${t.eventIso}"`,
        ].join(",")
      ),
    ]
    const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `alpha-c2b-payments-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success("CSV Exported", `${filteredBase.length} callbacks exported`)
  }

  const hasFilters =
    datePreset !== "all" ||
    filterDateFrom !== "" ||
    filterDateTo !== "" ||
    searchQuery !== "" ||
    filterReceipt !== "" ||
    filterTill !== "" ||
    filterMinAmount !== "" ||
    filterMaxAmount !== ""

  const clearFilters = () => {
    applyPreset("all")
    setSearchQuery("")
    setFilterReceipt("")
    setFilterTill("")
    setFilterMinAmount("")
    setFilterMaxAmount("")
  }

  return (
    <DashboardLayout>
      <div className="space-y-5">
        {/* 1. EXECUTIVE PEARL COMMAND HEADER */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_30px_rgba(15,40,95,0.07)] p-4 sm:p-5 space-y-3.5 no-print">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className="w-12 h-12 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-[0_8px_22px_rgba(16,185,129,0.28)] ring-1 ring-white/40"
                style={{ background: "linear-gradient(135deg, #071b45 0%, #059669 55%, #0284c7 100%)" }}
              >
                <Smartphone className="w-6 h-6 text-emerald-200" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight truncate">
                    M-Pesa C2B Live Feed &amp; Reconciliation Hub
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10.5px] font-extrabold">
                    <ShieldCheck className="w-3 h-3" />
                    {stats.linkedCount} Linked · {stats.unlinkedCount} Unlinked
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  Real-time Safaricom Till callbacks, linked receipt traceability &amp; unlinked float settlement
                  {lastSyncedAt ? ` · Last synced ${lastSyncedAt} EAT` : ""}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="hidden 2xl:flex items-center gap-1.5 mr-1">
                <Link
                  href="/dashboard/mpesa"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold transition"
                >
                  <Smartphone className="w-3.5 h-3.5" /> M-Pesa STK
                </Link>
                <Link
                  href="/dashboard/mpesa-statement"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold transition"
                >
                  <Receipt className="w-3.5 h-3.5" /> Statement
                </Link>
                <Link
                  href="/dashboard/sales"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#f4f8ff] hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold transition"
                >
                  <Fuel className="w-3.5 h-3.5" /> Sales POS
                </Link>
              </div>

              <button
                type="button"
                onClick={() => setLivePoll((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold border transition ${
                  livePoll
                    ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                    : "bg-slate-100 text-slate-600 border-slate-200"
                }`}
              >
                <Radio className={`w-3.5 h-3.5 ${livePoll ? "animate-pulse" : ""}`} />
                {livePoll ? "Live Auto-Sync 30s" : "Auto-Sync Paused"}
              </button>

              <Button
                variant="outline"
                onClick={exportToExcel}
                className="rounded-full gap-1.5 text-xs font-bold border-emerald-200 text-emerald-700 hover:bg-emerald-50"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
              </Button>
              <Button
                variant="outline"
                onClick={exportToCsv}
                className="rounded-full gap-1.5 text-xs font-bold border-blue-200 text-blue-700 hover:bg-blue-50"
              >
                <Download className="w-3.5 h-3.5" /> CSV
              </Button>
              <Button
                variant="outline"
                onClick={() => window.print()}
                className="rounded-full gap-1.5 text-xs font-bold"
              >
                <Printer className="w-3.5 h-3.5" />
              </Button>
              <Button
                variant="outline"
                onClick={() => fetchData(true)}
                disabled={refreshing}
                className="rounded-full gap-1.5 text-xs font-bold"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} /> Refresh
              </Button>
            </div>
          </div>

          {/* Window & Filter Bar */}
          <div className="pt-3 border-t border-slate-100 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 mr-1">
                  <Filter className="w-3.5 h-3.5 text-emerald-600" /> Window:
                </span>
                {(
                  [
                    { id: "today", label: "Today" },
                    { id: "7d", label: "7 Days" },
                    { id: "30d", label: "30 Days" },
                    { id: "90d", label: "90 Days" },
                    { id: "all", label: "All Time" },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p.id)}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition ${
                      datePreset === p.id
                        ? "bg-slate-900 text-white shadow-sm"
                        : "bg-[#f4f7fc] text-slate-600 hover:bg-emerald-50 hover:text-emerald-700"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 bg-[#f4f7fc] p-1 rounded-full border border-slate-200/80">
                {[
                  { id: "all" as const, label: "All Views" },
                  { id: "charts" as const, label: "Trends Only" },
                  { id: "grid" as const, label: "Grid Only" },
                ].map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setViewSection(v.id)}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold transition ${
                      viewSection === v.id ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2.5">
              <div className="relative xl:col-span-2">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search customer, receipt, sale, till..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold outline-none focus:bg-white focus:border-emerald-500"
                />
              </div>

              <div className="relative">
                <Hash className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={filterReceipt}
                  onChange={(e) => setFilterReceipt(e.target.value)}
                  placeholder="Receipt code..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold outline-none focus:bg-white focus:border-emerald-500"
                />
              </div>

              <select
                value={filterTill}
                onChange={(e) => setFilterTill(e.target.value === "" ? "" : Number(e.target.value))}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold text-slate-800 outline-none focus:bg-white"
              >
                <option value="">All Tills / Stations</option>
                {stations.map((s) => (
                  <option key={s.station_id} value={s.station_id}>
                    {s.station_name}
                    {s.mpesa_till_number ? ` (${s.mpesa_till_number})` : ""}
                  </option>
                ))}
              </select>

              <input
                type="date"
                value={filterDateFrom}
                onChange={(e) => {
                  setDatePreset("all")
                  setFilterDateFrom(e.target.value)
                }}
                className="px-2.5 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold outline-none"
                title="From Date"
              />
              <input
                type="date"
                value={filterDateTo}
                onChange={(e) => {
                  setDatePreset("all")
                  setFilterDateTo(e.target.value)
                }}
                className="px-2.5 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold outline-none"
                title="To Date"
              />

              <div className="flex gap-1.5">
                <input
                  type="number"
                  value={filterMinAmount}
                  onChange={(e) => setFilterMinAmount(e.target.value)}
                  placeholder="Min KES"
                  className="w-1/2 px-2 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold outline-none"
                />
                <input
                  type="number"
                  value={filterMaxAmount}
                  onChange={(e) => setFilterMaxAmount(e.target.value)}
                  placeholder="Max KES"
                  className="w-1/2 px-2 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold outline-none"
                />
                {hasFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    title="Reset Filters"
                    className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 2. 6-CARD LIVE TRENDS HERO STRIP */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
          <UltraHeroCard
            variant="blue"
            icon={<Wallet className="w-4 h-4" />}
            label="Total C2B Volume"
            value={formatCurrency(stats.totalKes)}
            badge={`${stats.totalCount} Tx`}
            sublabel="All M-Pesa Till callbacks"
            trendSeries={kpiSeries.total}
            onClick={() => setStatusTab("all")}
          />
          <UltraHeroCard
            variant="rose"
            icon={<Link2Off className="w-4 h-4" />}
            label="Unlinked Float"
            value={formatCurrency(stats.unlinkedKes)}
            badge={`${stats.unlinkedCount} Open`}
            sublabel="Awaiting POS sale link"
            trendSeries={kpiSeries.unlinked}
            onClick={() => setStatusTab("unlinked")}
          />
          <UltraHeroCard
            variant="emerald"
            icon={<CheckCircle2 className="w-4 h-4" />}
            label="Linked Settled"
            value={formatCurrency(stats.linkedKes)}
            badge={`${stats.linkRatePct}% Linked`}
            sublabel={`${stats.linkedCount} reconciled to sales`}
            trendSeries={kpiSeries.linked}
            onClick={() => setStatusTab("linked")}
          />
          <UltraHeroCard
            variant="purple"
            icon={<BarChart3 className="w-4 h-4" />}
            label="Avg Ticket Size"
            value={formatCurrency(stats.avgKes)}
            badge={`Max ${formatCurrency(stats.maxKes)}`}
            sublabel="Mean callback amount"
            trendSeries={kpiSeries.tickets}
          />
          <UltraHeroCard
            variant="cyan"
            icon={<Building2 className="w-4 h-4" />}
            label="Active Till Stations"
            value={stats.activeTills}
            badge={`${tillRollups.length} Feeds`}
            sublabel="Branches receiving C2B"
            trendSeries={kpiSeries.tills}
          />
          <UltraHeroCard
            variant="amber"
            icon={<Clock className="w-4 h-4" />}
            label="Latest Callback"
            value={stats.latestAge}
            badge={livePoll ? "Live 30s" : "Paused"}
            sublabel="Time since last webhook"
            trendSeries={kpiSeries.counts}
          />
        </div>

        {/* 3. LIVE FLOW CHART & TILL BREAKDOWN */}
        {(viewSection === "all" || viewSection === "charts") && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div className="xl:col-span-7">
              <C2BFlowTrendChart data={dailyFlow} />
            </div>
            <div className="xl:col-span-5">
              <TillDistributionCard
                rollups={tillRollups}
                totalKes={stats.totalKes}
                onSelectStation={(stId) => setFilterTill(stId ?? "")}
              />
            </div>
          </div>
        )}

        {/* 4. MASSIVE C2B ENTERPRISE DATAGRID */}
        {(viewSection === "all" || viewSection === "grid") && (
          <C2BMassiveDataGrid
            loading={loading}
            items={filteredBase}
            statusTab={statusTab}
            onStatusTabChange={setStatusTab}
            unlinkedCount={stats.unlinkedCount}
            linkedCount={stats.linkedCount}
            onInspectTxn={setInspectTxn}
            onExportExcel={exportToExcel}
            onExportCsv={exportToCsv}
          />
        )}
      </div>

      {/* 5. C2B CALLBACK INSPECTOR & LINK MODAL */}
      <C2BInspectorModal
        txn={inspectTxn}
        candidateSales={sales}
        onLinkToSale={handleLinkToSale}
        onUnlink={handleUnlink}
        onClose={() => setInspectTxn(null)}
      />
    </DashboardLayout>
  )
}
