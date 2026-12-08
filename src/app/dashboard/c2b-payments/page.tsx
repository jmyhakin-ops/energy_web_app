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
  c2bHostClient,
  enrichC2BTransactions,
  nairobiDateDaysAgo,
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

type DatePreset = "today" | "since_yesterday" | "7d" | "30d" | "all"
type ViewSection = "all" | "charts" | "grid"

export default function C2BPaymentsPage() {
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [livePoll, setLivePoll] = useState(true)
  const [lastSyncedAt, setLastSyncedAt] = useState<string>("")

  const [rawTransactions, setRawTransactions] = useState<C2BTransactionRaw[]>([])
  const [stations, setStations] = useState<C2BStationMeta[]>([])
  const [sales, setSales] = useState<C2BSaleMeta[]>([])
  const [users, setUsers] = useState<C2BUserMeta[]>([])

  // Exact live DB totals from Safaricom C2B host
  const [dbTotals, setDbTotals] = useState({ totalUnlinked: 0, totalLinked: 0 })

  // Filters — default to Since Yesterday in Kenya EAT (+03:00)
  const [datePreset, setDatePreset] = useState<DatePreset>("since_yesterday")
  const [filterDateFrom, setFilterDateFrom] = useState<string>(() => nairobiDateDaysAgo(1))
  const [filterDateTo, setFilterDateTo] = useState<string>(() => nairobiDateDaysAgo(0))
  const [searchQuery, setSearchQuery] = useState("")
  const [filterReceipt, setFilterReceipt] = useState("")
  const [filterTill, setFilterTill] = useState<number | "">("")
  const [filterMinAmount, setFilterMinAmount] = useState("")
  const [filterMaxAmount, setFilterMaxAmount] = useState("")

  const [statusTab, setStatusTab] = useState<C2BStatusTab>("unlinked")
  const [tabInitialized, setTabInitialized] = useState(false)
  const [viewSection, setViewSection] = useState<ViewSection>("all")
  const [inspectTxn, setInspectTxn] = useState<EnrichedC2BTransaction | null>(null)

  const applyPreset = (preset: DatePreset) => {
    setDatePreset(preset)
    if (preset === "all") {
      setFilterDateFrom("")
      setFilterDateTo("")
    } else if (preset === "today") {
      const t = nairobiDateDaysAgo(0)
      setFilterDateFrom(t)
      setFilterDateTo(t)
    } else if (preset === "since_yesterday") {
      setFilterDateFrom(nairobiDateDaysAgo(1))
      setFilterDateTo(nairobiDateDaysAgo(0))
    } else if (preset === "7d") {
      setFilterDateFrom(nairobiDateDaysAgo(7))
      setFilterDateTo(nairobiDateDaysAgo(0))
    } else {
      setFilterDateFrom(nairobiDateDaysAgo(30))
      setFilterDateTo(nairobiDateDaysAgo(0))
    }
  }

  /**
   * Query BOTH live Safaricom Daraja C2B host (pxcdaivlvltmdifxietb) and primary POS Supabase (modp),
   * applying active server-side date/receipt/till/amount filters cleanly so 71,864+ callbacks stay fast.
   */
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
        // Build live Safaricom host queries reflecting active server filters
        let pxUnlinkedQ = c2bHostClient
          .from("c2b_transactions")
          .select("*")
          .eq("is_linked", false)
          .order("transaction_time", { ascending: false })
          .limit(1000)

        let pxLinkedQ = c2bHostClient
          .from("c2b_transactions")
          .select("*")
          .eq("is_linked", true)
          .order("transaction_time", { ascending: false })
          .limit(600)

        // Apply Nairobi EAT (+03:00) date bounds directly on server
        if (filterDateFrom) {
          const fromIso = `${filterDateFrom}T00:00:00+03:00`
          pxUnlinkedQ = pxUnlinkedQ.gte("transaction_time", fromIso)
          pxLinkedQ = pxLinkedQ.gte("transaction_time", fromIso)
        }
        if (filterDateTo) {
          const toIso = `${filterDateTo}T23:59:59+03:00`
          pxUnlinkedQ = pxUnlinkedQ.lte("transaction_time", toIso)
          pxLinkedQ = pxLinkedQ.lte("transaction_time", toIso)
        }
        if (filterTill !== "") {
          pxUnlinkedQ = pxUnlinkedQ.eq("station_id", Number(filterTill))
          pxLinkedQ = pxLinkedQ.eq("station_id", Number(filterTill))
        }
        if (filterReceipt.trim()) {
          const code = `%${filterReceipt.trim()}%`
          pxUnlinkedQ = pxUnlinkedQ.ilike("mpesa_receipt", code)
          pxLinkedQ = pxLinkedQ.ilike("mpesa_receipt", code)
        }
        if (filterMinAmount) {
          const minA = parseFloat(filterMinAmount)
          if (Number.isFinite(minA)) {
            pxUnlinkedQ = pxUnlinkedQ.gte("amount", minA)
            pxLinkedQ = pxLinkedQ.gte("amount", minA)
          }
        }
        if (filterMaxAmount) {
          const maxA = parseFloat(filterMaxAmount)
          if (Number.isFinite(maxA)) {
            pxUnlinkedQ = pxUnlinkedQ.lte("amount", maxA)
            pxLinkedQ = pxLinkedQ.lte("amount", maxA)
          }
        }

        const [
          pxUnlinkedRes,
          pxLinkedRes,
          pxUnlinkedCountRes,
          pxLinkedCountRes,
          modpTxnRes,
          stRes,
          saleRes,
          usrRes,
        ] = await Promise.all([
          pxUnlinkedQ,
          pxLinkedQ,
          c2bHostClient.from("c2b_transactions").select("id", { count: "exact", head: true }).eq("is_linked", false),
          c2bHostClient.from("c2b_transactions").select("id", { count: "exact", head: true }).eq("is_linked", true),
          supabase.from("c2b_transactions").select("*").order("created_at", { ascending: false }).limit(500),
          supabase
            .from("stations")
            .select("station_id, station_name, station_code, mpesa_till_number")
            .eq("is_active", true)
            .order("station_name"),
          supabase
            .from("sales")
            .select(
              "sale_id, sale_id_no, amount, total_amount, liters_sold, station_id, mpesa_receipt_number, created_at, transaction_status"
            )
            .order("created_at", { ascending: false })
            .limit(1200),
          supabase.from("users_new").select("user_id, full_name").eq("is_active", true),
        ])

        const liveRows: C2BTransactionRaw[] = [
          ...((pxUnlinkedRes.data as C2BTransactionRaw[]) || []).map((r) => ({ ...r, sourceHost: "live_px" as const })),
          ...((pxLinkedRes.data as C2BTransactionRaw[]) || []).map((r) => ({ ...r, sourceHost: "live_px" as const })),
        ]

        const modpRows: C2BTransactionRaw[] = ((modpTxnRes.data as C2BTransactionRaw[]) || []).map((r) => ({
          ...r,
          sourceHost: "modp" as const,
        }))

        // Deduplicate by mpesa_receipt, prioritizing live_px host
        const byReceipt = new Map<string, C2BTransactionRaw>()
        for (const r of [...liveRows, ...modpRows]) {
          const key = (r.mpesa_receipt || String(r.id)).trim().toUpperCase()
          const existing = byReceipt.get(key)
          if (!existing || (!existing.is_linked && r.is_linked)) {
            byReceipt.set(key, r)
          }
        }

        const merged = Array.from(byReceipt.values()).sort((a, b) =>
          (b.transaction_time || b.created_at || "").localeCompare(a.transaction_time || a.created_at || "")
        )

        setRawTransactions(merged)
        setDbTotals({
          totalUnlinked: pxUnlinkedCountRes.count || 0,
          totalLinked: pxLinkedCountRes.count || 0,
        })

        if (!tabInitialized) {
          setStatusTab(liveRows.some((r) => !r.is_linked) ? "unlinked" : "all")
          setTabInitialized(true)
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
        toast.error("Error", getErrorMessage(err, "Failed to load live C2B payments"))
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [
      filterDateFrom,
      filterDateTo,
      filterTill,
      filterReceipt,
      filterMinAmount,
      filterMaxAmount,
      rawTransactions.length,
      tabInitialized,
    ]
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

  // Accurate client filtering using Africa/Nairobi EAT date keys
  const filteredBase = useMemo(() => {
    return enrichedAll.filter((t) => {
      const dk = t.nairobiDateKey
      if (filterDateFrom && (!dk || dk < filterDateFrom)) return false
      if (filterDateTo && (!dk || dk > filterDateTo)) return false
      if (filterTill !== "" && t.raw.station_id !== Number(filterTill)) return false
      if (filterReceipt.trim()) {
        if (!t.receipt.toLowerCase().includes(filterReceipt.trim().toLowerCase())) return false
      }
      if (filterMinAmount) {
        const minA = parseFloat(filterMinAmount)
        if (Number.isFinite(minA) && t.amountKes < minA) return false
      }
      if (filterMaxAmount) {
        const maxA = parseFloat(filterMaxAmount)
        if (Number.isFinite(maxA) && t.amountKes > maxA) return false
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase()
        const hay = `${t.receipt} ${t.customerName} ${t.phoneDisplay} ${t.rawPhone} ${t.stationName} ${t.linkedSaleReceipt || ""} ${t.accountReference}`.toLowerCase()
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
      unlinked: filteredBase
        .filter((t) => !t.isLinked)
        .slice(0, 24)
        .reverse()
        .map((t) => t.amountKes),
      linked: dailyFlow.map((d) => d.linkedKes),
      tickets: filteredBase.slice(0, 24).reverse().map((t) => t.amountKes),
      tills: tillRollups.map((r) => r.totalKes),
      counts: dailyFlow.map((d) => d.txCount),
    }),
    [dailyFlow, filteredBase, tillRollups]
  )

  // Reconcile Link / Unlink against BOTH pxcdaivlvltmdifxietb live host and modp DB cleanly
  const handleLinkToSale = async (txn: EnrichedC2BTransaction, saleId: number) => {
    if (!supabase) throw new Error("Database not configured")
    const nowIso = new Date().toISOString()

    // 1. Update live Daraja host WITHOUT linked_sale_id to avoid foreign key errors across projects
    if (txn.raw.sourceHost === "live_px") {
      const { error: pxErr } = await c2bHostClient
        .from("c2b_transactions")
        .update({ is_linked: true, linked_at: nowIso })
        .eq("mpesa_receipt", txn.receipt)
      if (pxErr) throw pxErr
    }

    // 2. Also update modp if present
    await supabase
      .from("c2b_transactions")
      .update({ is_linked: true, linked_sale_id: saleId, linked_at: nowIso })
      .eq("mpesa_receipt", txn.receipt)

    // 3. Attach M-Pesa receipt reference to the selected sale
    await supabase
      .from("sales")
      .update({ mpesa_receipt_number: txn.receipt })
      .eq("sale_id", saleId)

    toast.success("C2B Reconciled Live", `${txn.receipt} marked linked & matched to sale #${saleId}`)
    await fetchData(true)
  }

  const handleUnlink = async (txn: EnrichedC2BTransaction) => {
    if (!supabase) return
    try {
      await c2bHostClient
        .from("c2b_transactions")
        .update({ is_linked: false, linked_at: null })
        .eq("mpesa_receipt", txn.receipt)

      await supabase
        .from("c2b_transactions")
        .update({ is_linked: false, linked_sale_id: null, linked_at: null })
        .eq("mpesa_receipt", txn.receipt)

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
    <div class="header"><h1>ALPHA ENERGY · LIVE M-PESA C2B TILL CALLBACKS</h1><p>Window: ${filterDateFrom || "All"} to ${filterDateTo || "Present"} · Generated ${new Date().toLocaleString()}</p></div>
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
                    Live M-Pesa C2B &amp; Unlinked Float Command Center
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-orange-50 text-orange-700 border border-orange-200 text-[10.5px] font-extrabold">
                    <ShieldCheck className="w-3 h-3" />
                    Window: {stats.unlinkedCount} Unlinked · {stats.linkedCount} Linked (DB Total:{" "}
                    {dbTotals.totalUnlinked.toLocaleString()} Unlinked)
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  Connected directly to live Safaricom C2B host (`pxcdaivlvltmdifxietb`) · Default view shows unlinked callbacks from yesterday &amp; today
                  {lastSyncedAt ? ` · Synced ${lastSyncedAt} EAT` : ""}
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
                {livePoll ? "Live Auto-Sync 30s" : "Paused"}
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
                  <Filter className="w-3.5 h-3.5 text-emerald-600" /> EAT Window:
                </span>
                {(
                  [
                    { id: "today", label: "Today Only" },
                    { id: "since_yesterday", label: "Since Yesterday" },
                    { id: "7d", label: "7 Days" },
                    { id: "30d", label: "30 Days" },
                    { id: "all", label: "All Recent" },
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
                  placeholder="Receipt (server lookup)..."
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
                title="From Date (EAT)"
              />
              <input
                type="date"
                value={filterDateTo}
                onChange={(e) => {
                  setDatePreset("all")
                  setFilterDateTo(e.target.value)
                }}
                className="px-2.5 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold outline-none"
                title="To Date (EAT)"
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
                    title="Clear All Filters"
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
            label="Window C2B Volume"
            value={formatCurrency(stats.totalKes)}
            badge={`${stats.totalCount} Tx`}
            sublabel="Live Safaricom Till callbacks"
            trendSeries={kpiSeries.total}
            onClick={() => setStatusTab("all")}
          />
          <UltraHeroCard
            variant="rose"
            icon={<Link2Off className="w-4 h-4" />}
            label="Unlinked Float"
            value={formatCurrency(stats.unlinkedKes)}
            badge={`${stats.unlinkedCount} In Window`}
            sublabel={`All DB unlinked: ${dbTotals.totalUnlinked.toLocaleString()}`}
            trendSeries={kpiSeries.unlinked}
            onClick={() => setStatusTab("unlinked")}
          />
          <UltraHeroCard
            variant="emerald"
            icon={<CheckCircle2 className="w-4 h-4" />}
            label="Linked Settled"
            value={formatCurrency(stats.linkedKes)}
            badge={`${stats.linkRatePct}% Rate`}
            sublabel={`${stats.linkedCount} linked in period`}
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
            badge={`${tillRollups.length} Tills`}
            sublabel="Branches receiving live C2B"
            trendSeries={kpiSeries.tills}
          />
          <UltraHeroCard
            variant="amber"
            icon={<Clock className="w-4 h-4" />}
            label="Latest Callback"
            value={stats.latestAge}
            badge={livePoll ? "Live 30s" : "Paused"}
            sublabel="Freshness on live Till feed"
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
