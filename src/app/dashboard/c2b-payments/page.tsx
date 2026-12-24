"use client"

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react"
import Link from "next/link"
import {
  Building2,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Fuel,
  Hash,
  Landmark,
  Link2Off,
  Moon,
  Printer,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  UserCheck,
  Wallet,
} from "lucide-react"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { UltraHeroCard } from "@/components/ui/ultra-hero-card"
import { toast } from "@/components/ui/toast"
import { formatCurrency, getErrorMessage } from "@/lib/utils"
import {
  exportC2BPremiumExcel,
  exportC2BPremiumPDF,
  type C2BExportFilterMeta,
} from "@/lib/c2b-export"
import { supabase, isSupabaseConfigured, getActiveDbSchema } from "@/lib/supabase"
import {
  DEFAULT_CREDITOR_C2B_SETTINGS,
  extractApkVisibilityFromStations,
  formatApkVisibilityWindow,
  loadCreditorC2BSettings,
  saveCreditorC2BSettings,
  syncApkVisibilityToSupabase,
  type CreditorC2BSettings,
} from "@/lib/creditor-c2b-settings"
import {
  buildAttendantC2BRollups,
  buildDailyC2BFlow,
  buildStationTillRollups,
  c2bHostClient,
  clampSaleTimeStrictlyToShift,
  enrichC2BTransactions,
  isTimeStrictlyInsideShift,
  matchesC2BSearch,
  nairobiDateDaysAgo,
  toNairobiDateKey,
  type C2BAttendantAssignmentMeta,
  type C2BCreditCustomerMeta,
  type C2BCreditPaymentMeta,
  type C2BFuelTypeMeta,
  type C2BGasMeta,
  type C2BGasSaleMeta,
  type C2BLubricantMeta,
  type C2BLubricantSaleMeta,
  type C2BPumpMeta,
  type C2BSaleMeta,
  type C2BShiftDefMeta,
  type C2BShiftMeta,
  type C2BStationMeta,
  type C2BTransactionRaw,
  type C2BUserMeta,
  type CreateSaleLinkPayload,
  type EnrichedC2BTransaction,
  type SplitAllocationInput,
} from "@/components/c2b-payments/c2b-intelligence"
import {
  AttendantC2BLeaderboardCard,
  C2BBulkLinkModal,
  C2BFlowTrendChart,
  C2BInspectorModal,
  TillDistributionCard,
  type RelinkShiftHint,
} from "@/components/c2b-payments/c2b-visuals"
import {
  C2BMassiveDataGrid,
  type C2BStatusTab,
} from "@/components/c2b-payments/c2b-datagrid"
import {
  buildReceiptDataFromC2B,
  printCreditThermalReceipt,
} from "@/lib/credit-receipt-print"

type DatePreset = "today" | "since_yesterday" | "7d" | "30d" | "all"
type ViewSection = "all" | "charts" | "grid"

export default function C2BPaymentsPage() {
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [livePoll, setLivePoll] = useState(true)
  const [lastSyncedAt, setLastSyncedAt] = useState<string>("")

  const [rawTransactions, setRawTransactions] = useState<C2BTransactionRaw[]>([])
  const [stations, setStations] = useState<C2BStationMeta[]>([])
  const [pumps, setPumps] = useState<C2BPumpMeta[]>([])
  const [fuelTypes, setFuelTypes] = useState<C2BFuelTypeMeta[]>([])
  const [shifts, setShifts] = useState<C2BShiftMeta[]>([])
  const [shiftDefs, setShiftDefs] = useState<C2BShiftDefMeta[]>([])
  const [attendantAssignments, setAttendantAssignments] = useState<C2BAttendantAssignmentMeta[]>([])
  const [sales, setSales] = useState<C2BSaleMeta[]>([])
  const [lubricants, setLubricants] = useState<C2BLubricantMeta[]>([])
  const [gases, setGases] = useState<C2BGasMeta[]>([])
  const [lubricantSales, setLubricantSales] = useState<C2BLubricantSaleMeta[]>([])
  const [gasSales, setGasSales] = useState<C2BGasSaleMeta[]>([])
  const [users, setUsers] = useState<C2BUserMeta[]>([])
  const [creditors, setCreditors] = useState<C2BCreditCustomerMeta[]>([])
  const [creditPayments, setCreditPayments] = useState<C2BCreditPaymentMeta[]>([])

  const [creditorSettings, setCreditorSettings] = useState<CreditorC2BSettings>(DEFAULT_CREDITOR_C2B_SETTINGS)
  const [relinkHintsByReceipt, setRelinkHintsByReceipt] = useState<Record<string, RelinkShiftHint>>({})
  const [autoSettlingCreditors, setAutoSettlingCreditors] = useState(false)
  const manuallyUnlinkedRef = useRef<Set<string>>(new Set())
  const autoSettlingRunRef = useRef(false)

  const [apkMinutesDraft, setApkMinutesDraft] = useState<string>("3")
  useEffect(() => {
    const loaded = loadCreditorC2BSettings()
    setCreditorSettings(loaded)
    setApkMinutesDraft(String(Math.round((loaded.apkC2bVisibilitySeconds / 60) * 100) / 100))
  }, [])

  useEffect(() => {
    setApkMinutesDraft(String(Math.round((creditorSettings.apkC2bVisibilitySeconds / 60) * 100) / 100))
  }, [creditorSettings.apkC2bVisibilitySeconds])

  const updateCreditorSettings = (patch: Partial<CreditorC2BSettings>) => {
    setCreditorSettings((prev) => {
      const next = { ...prev, ...patch }
      saveCreditorC2BSettings(next)
      return next
    })
  }

  // Exact live DB totals from Safaricom C2B host
  const [dbTotals, setDbTotals] = useState({ totalUnlinked: 0, totalLinked: 0 })

  // Filters — default to Since Yesterday in Kenya EAT (+03:00), showing BOTH Linked + Unlinked ("all")
  const [datePreset, setDatePreset] = useState<DatePreset>("since_yesterday")
  const [filterDateFrom, setFilterDateFrom] = useState<string>(() => nairobiDateDaysAgo(1))
  const [filterDateTo, setFilterDateTo] = useState<string>(() => nairobiDateDaysAgo(0))
  const [searchQuery, setSearchQuery] = useState("")
  const [filterReceipt, setFilterReceipt] = useState("")
  const [filterTill, setFilterTill] = useState<number | "">("")
  const [filterAttendant, setFilterAttendant] = useState<number | "">("")
  const [filterPumpShiftId, setFilterPumpShiftId] = useState<number | "">("")
  const [filterShiftWindow, setFilterShiftWindow] = useState<"all" | "day" | "night">("all")
  const [filterMinAmount, setFilterMinAmount] = useState("")
  const [filterMaxAmount, setFilterMaxAmount] = useState("")

  const [statusTab, setStatusTab] = useState<C2BStatusTab>("all")
  const [viewSection, setViewSection] = useState<ViewSection>("all")
  const [inspectTxn, setInspectTxn] = useState<EnrichedC2BTransaction | null>(null)
  const [bulkLinkTxns, setBulkLinkTxns] = useState<EnrichedC2BTransaction[]>([])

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
   * Fetch BOTH live Safaricom Daraja C2B host (pxcdaivlvltmdifxietb) and primary POS Supabase (modp),
   * along with stations, pumps, fuel prices, shifts, attendant assignments, sales & staff.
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
          .limit(1000)

        // Apply Nairobi EAT (+03:00) date, receipt & amount filters cleanly server-side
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

        const currentSchema = getActiveDbSchema()
        const isIsolatedTenant = currentSchema !== "public"
        const emptyPxRes = Promise.resolve({ data: [] as C2BTransactionRaw[], count: 0, error: null })

        // Apply Nairobi EAT (+03:00) date, receipt & amount filters cleanly to primary schema C2B query as well
        // so closed-shift & historical Day/Night Shift lookups are never cut off at 500 rows.
        let modpTxnQ = supabase
          .from("c2b_transactions")
          .select("*")
          .order("transaction_time", { ascending: false })
          .limit(2500)

        let salesQ = supabase
          .from("sales")
          .select(
            "sale_id, sale_id_no, amount, total_amount, liters_sold, price_per_liter, station_id, pump_id, pump_shift_id, attendant_id, fuel_type_id, mpesa_receipt_number, created_at, sale_time, transaction_status"
          )
          .order("sale_id", { ascending: false })
          .limit(3500)

        if (filterPumpShiftId !== "") {
          salesQ = salesQ.eq("pump_shift_id", Number(filterPumpShiftId))
        }
        if (filterDateFrom) {
          const fromIso = `${filterDateFrom}T00:00:00+03:00`
          modpTxnQ = modpTxnQ.gte("transaction_time", fromIso)
          if (filterPumpShiftId === "") {
            salesQ = salesQ.gte("created_at", fromIso)
          }
        }
        if (filterDateTo) {
          const toIso = `${filterDateTo}T23:59:59+03:00`
          modpTxnQ = modpTxnQ.lte("transaction_time", toIso)
          if (filterPumpShiftId === "") {
            salesQ = salesQ.lte("created_at", toIso)
          }
        }
        if (filterReceipt.trim()) {
          modpTxnQ = modpTxnQ.ilike("mpesa_receipt", `%${filterReceipt.trim()}%`)
        }
        if (filterMinAmount) {
          const minA = parseFloat(filterMinAmount)
          if (Number.isFinite(minA)) modpTxnQ = modpTxnQ.gte("amount", minA)
        }
        if (filterMaxAmount) {
          const maxA = parseFloat(filterMaxAmount)
          if (Number.isFinite(maxA)) modpTxnQ = modpTxnQ.lte("amount", maxA)
        }

        const [
          pxUnlinkedRes,
          pxLinkedRes,
          pxUnlinkedCountRes,
          pxLinkedCountRes,
          modpTxnRes,
          stRes,
          pumpRes,
          fuelRes,
          shiftRes,
          attAssignRes,
          saleRes,
          usrRes,
          credRes,
          credPayRes,
          shiftDefRes,
          lubRes,
          gasRes,
          lubSalesRes,
          gasSalesRes,
        ] = await Promise.all([
          isIsolatedTenant ? emptyPxRes : pxUnlinkedQ,
          isIsolatedTenant ? emptyPxRes : pxLinkedQ,
          isIsolatedTenant
            ? emptyPxRes
            : c2bHostClient.from("c2b_transactions").select("id", { count: "exact", head: true }).eq("is_linked", false),
          isIsolatedTenant
            ? emptyPxRes
            : c2bHostClient.from("c2b_transactions").select("id", { count: "exact", head: true }).eq("is_linked", true),
          modpTxnQ,
          supabase
            .from("stations")
            .select("station_id, station_name, station_code, mpesa_till_number, last_sync_at")
            .eq("is_active", true)
            .order("station_name"),
          supabase
            .from("pumps")
            .select("pump_id, pump_name, station_id, fuel_type_id, is_active")
            .order("pump_id"),
          supabase
            .from("fuel_types")
            .select("fuel_type_id, fuel_name, fuel_code, price_per_liter, color_code")
            .order("fuel_type_id"),
          supabase
            .from("pump_shifts")
            .select(
              "pump_shift_id, pump_id, station_id, attendant_id, shift_id, is_closed, opening_time, closing_time, mpesa_sales, total_sales, total_liters, handover_notes"
            )
            .order("opening_time", { ascending: false })
            .limit(1500),
          supabase
            .from("attendant_stations")
            .select("attendant_id, station_id, station_role, is_active")
            .eq("is_active", true),
          salesQ,
          // Include closed-shift (locked / is_active=false) pump attendants so historical Day/Night shift filters work 100%
          supabase
            .from("users_new")
            .select("user_id, full_name, role_id, is_active")
            .order("full_name"),
          supabase
            .from("credit_customers")
            .select("credit_customer_id, customer_name, phone, email, outstanding_balance, credit_limit, is_active")
            .eq("is_active", true)
            .order("customer_name"),
          supabase
            .from("credit_payments")
            .select("credit_payment_id, credit_customer_id, amount, payment_method, reference_number, notes, received_by, created_at")
            .order("created_at", { ascending: false })
            .limit(1000),
          supabase.from("shifts").select("shift_id, shift_name").order("shift_id"),
          supabase
            .from("lubricants")
            .select("lubricant_id, lubricant_name, lubricant_code, brand, selling_price, stock_quantity, color_code, is_active")
            .eq("is_active", true)
            .order("lubricant_name"),
          supabase
            .from("gases")
            .select("gas_id, gas_name, gas_code, brand, weight_kg, sale_type, selling_price, stock_quantity, empty_cylinders, color_code, is_active")
            .eq("is_active", true)
            .order("gas_name"),
          supabase
            .from("lubricant_sales")
            .select("sale_id, station_id, lubricant_id, attendant_id, quantity, unit_price, total_amount, payment_method, mpesa_receipt, sale_time, created_at")
            .order("sale_id", { ascending: false })
            .limit(800),
          supabase
            .from("gas_sales")
            .select("sale_id, station_id, gas_id, attendant_id, quantity, unit_price, total_amount, payment_method, mpesa_receipt, sale_time, created_at")
            .order("sale_id", { ascending: false })
            .limit(800),
        ])

        const liveRows: C2BTransactionRaw[] = [
          ...((pxUnlinkedRes.data as C2BTransactionRaw[]) || []).map((r) => ({ ...r, sourceHost: "live_px" as const })),
          ...((pxLinkedRes.data as C2BTransactionRaw[]) || []).map((r) => ({ ...r, sourceHost: "live_px" as const })),
        ]

        const modpRows: C2BTransactionRaw[] = ((modpTxnRes.data as C2BTransactionRaw[]) || []).map((r) => ({
          ...r,
          sourceHost: "modp" as const,
        }))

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
        setDbTotals(
          isIsolatedTenant
            ? {
                totalUnlinked: modpRows.filter((r) => !r.is_linked).length,
                totalLinked: modpRows.filter((r) => Boolean(r.is_linked)).length,
              }
            : {
                totalUnlinked: pxUnlinkedCountRes.count || 0,
                totalLinked: pxLinkedCountRes.count || 0,
              }
        )
        const loadedStations = (stRes.data as Array<C2BStationMeta & { last_sync_at?: string | null }>) || []
        setStations(loadedStations)
        const remoteVisibilitySec = extractApkVisibilityFromStations(loadedStations)
        if (remoteVisibilitySec !== null) {
          setCreditorSettings((prev) => {
            if (prev.apkC2bVisibilitySeconds === remoteVisibilitySec) return prev
            const next = { ...prev, apkC2bVisibilitySeconds: remoteVisibilitySec }
            saveCreditorC2BSettings(next)
            return next
          })
        }
        setPumps((pumpRes.data as C2BPumpMeta[]) || [])
        setFuelTypes((fuelRes.data as C2BFuelTypeMeta[]) || [])
        setShifts((shiftRes.data as C2BShiftMeta[]) || [])
        setShiftDefs((shiftDefRes.data as C2BShiftDefMeta[]) || [])
        setAttendantAssignments((attAssignRes.data as C2BAttendantAssignmentMeta[]) || [])
        setSales((saleRes.data as C2BSaleMeta[]) || [])
        setLubricants(!lubRes.error && lubRes.data ? (lubRes.data as C2BLubricantMeta[]) : [])
        setGases(!gasRes.error && gasRes.data ? (gasRes.data as C2BGasMeta[]) : [])
        setLubricantSales(!lubSalesRes.error && lubSalesRes.data ? (lubSalesRes.data as C2BLubricantSaleMeta[]) : [])
        setGasSales(!gasSalesRes.error && gasSalesRes.data ? (gasSalesRes.data as C2BGasSaleMeta[]) : [])
        setUsers((usrRes.data as C2BUserMeta[]) || [])
        setCreditors((credRes.data as C2BCreditCustomerMeta[]) || [])
        setCreditPayments((credPayRes.data as C2BCreditPaymentMeta[]) || [])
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
    [filterDateFrom, filterDateTo, filterReceipt, filterMinAmount, filterMaxAmount, filterPumpShiftId, rawTransactions.length]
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

  // Enrich callbacks with Station, Pump, Fuel, Lubes, Gases, Shift, Attendant & Saved Creditor metadata
  const enrichedAll = useMemo(
    () =>
      enrichC2BTransactions({
        transactions: rawTransactions,
        stations: stations as C2BStationMeta[],
        pumps,
        fuelTypes,
        shifts,
        shiftDefs,
        sales,
        lubricants,
        gases,
        lubricantSales,
        gasSales,
        users,
        creditors,
        creditPayments,
      }),
    [
      rawTransactions,
      stations,
      pumps,
      fuelTypes,
      shifts,
      shiftDefs,
      sales,
      lubricants,
      gases,
      lubricantSales,
      gasSales,
      users,
      creditors,
      creditPayments,
    ]
  )

  // Keep open Inspector modal synced with live updates
  useEffect(() => {
    setInspectTxn((prev) => (prev ? enrichedAll.find((x) => x.id === prev.id) ?? prev : null))
  }, [enrichedAll])

  // Client filtering using Nairobi EAT date keys + Station + Attendant + Amount + Receipt + Search
  const filteredBase = useMemo(() => {
    return enrichedAll.filter((t) => {
      const dk = t.nairobiDateKey
      if (filterDateFrom && (!dk || dk < filterDateFrom)) return false
      if (filterDateTo && (!dk || dk > filterDateTo)) return false
      if (filterTill !== "" && t.stationId !== Number(filterTill) && t.raw.station_id !== Number(filterTill)) {
        return false
      }
      if (filterAttendant !== "") {
        const targetAttId = Number(filterAttendant)
        const matchesAtt =
          t.attendantId === targetAttId ||
          t.splitAllocations.some((sp) => sp.attendantId === targetAttId)
        if (!matchesAtt) return false
      }
      if (filterPumpShiftId !== "") {
        const targetPsId = Number(filterPumpShiftId)
        const matchesPs =
          t.shiftId === targetPsId ||
          t.splitAllocations.some((sp) => sp.shiftId === targetPsId)
        if (!matchesPs) return false
      }
      if (filterShiftWindow !== "all" && t.shiftWindow !== filterShiftWindow) {
        return false
      }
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
      if (searchQuery.trim() && !matchesC2BSearch(t, searchQuery)) return false
      return true
    })
  }, [
    enrichedAll,
    filterDateFrom,
    filterDateTo,
    filterTill,
    filterAttendant,
    filterPumpShiftId,
    filterShiftWindow,
    filterReceipt,
    filterMinAmount,
    filterMaxAmount,
    searchQuery,
  ])

  const dailyFlow = useMemo(() => buildDailyC2BFlow(filteredBase), [filteredBase])
  const tillRollups = useMemo(() => buildStationTillRollups(filteredBase), [filteredBase])
  const attendantRollups = useMemo(() => buildAttendantC2BRollups(filteredBase), [filteredBase])

  const nextReceiptPreview = useMemo(() => {
    const latest = sales[0]?.sale_id_no || ""
    const num = parseInt(latest.replace(/[^0-9]/g, ""), 10) || sales.length || 0
    return `RCP-${String(num + 1).padStart(5, "0")}`
  }, [sales])

  const stats = useMemo(() => {
    const unlinked = filteredBase.filter((t) => !t.isLinked)
    const creditorPending = unlinked.filter((t) => Boolean(t.matchedCreditor))
    const linked = filteredBase.filter((t) => t.isLinked)
    const totalKes = filteredBase.reduce((s, t) => s + t.amountKes, 0)
    const unlinkedKes = unlinked.reduce((s, t) => s + t.amountKes, 0)
    const linkedKes = linked.reduce((s, t) => s + t.amountKes, 0)
    const avgKes = filteredBase.length > 0 ? totalKes / filteredBase.length : 0
    const maxKes = filteredBase.reduce((m, t) => Math.max(m, t.amountKes), 0)
    const activeTills = new Set(filteredBase.filter((t) => t.stationId).map((t) => t.stationId)).size
    const linkRatePct = filteredBase.length > 0 ? Math.round((linked.length / filteredBase.length) * 100) : 100
    const latestAge = filteredBase[0]?.ageLabel || "—"

    return {
      totalCount: filteredBase.length,
      unlinkedCount: unlinked.length,
      creditorPendingCount: creditorPending.length,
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

  // ===== SHARED APK-EXACT DATABASE SAVE: INSERT POS SALE ROW & MARK C2B LINKED =====
  const resolveSaleTimestampIso = (
    explicitIso?: string | null,
    txnFallbackIso?: string | null,
    targetShift?: C2BShiftMeta
  ): string => {
    const candidate = explicitIso || txnFallbackIso
    let baseIso = new Date().toISOString()
    if (candidate) {
      const parsed = new Date(candidate)
      if (!Number.isNaN(parsed.getTime())) baseIso = parsed.toISOString()
    }
    if (targetShift) {
      return clampSaleTimeStrictlyToShift(targetShift, baseIso)
    }
    return baseIso
  }

  const insertPosSaleRow = async (
    txn: EnrichedC2BTransaction,
    payload: CreateSaleLinkPayload,
    amountKes: number,
    resolvedShiftId: number,
    isTargetShiftClosed: boolean,
    receiptNumStart: number
  ): Promise<{ saleId: number; saleIdNo: string; usedReceiptNum: number }> => {
    if (!supabase) throw new Error("Database not configured")

    const targetShift = shifts.find((s) => s.pump_shift_id === resolvedShiftId)
    if (targetShift) {
      if (targetShift.station_id && payload.stationId && targetShift.station_id !== payload.stationId) {
        throw new Error(`Strict Shift Guard: Shift #${resolvedShiftId} belongs to a different station.`)
      }
      if (payload.pumpId && targetShift.pump_id !== payload.pumpId) {
        throw new Error(`Strict Shift Guard: Shift #${resolvedShiftId} belongs to a different pump.`)
      }
      const checkIso = payload.saleTimeIso || txn.raw.transaction_time || txn.eventIso
      if (checkIso && !isTimeStrictlyInsideShift(checkIso, targetShift, 1)) {
        // Allow post-close late payments on closed shifts by pinning inside shift; block pre-open / wrong-shift timestamps
        const tMs = new Date(checkIso).getTime()
        const openMs = new Date(targetShift.opening_time).getTime()
        if (Number.isFinite(tMs) && Number.isFinite(openMs) && tMs < openMs - 60_000) {
          throw new Error(`Strict Shift Date/Time Guard: Payment time is before Shift #${resolvedShiftId} opened.`)
        }
      }
    }

    const recordedSaleIso = resolveSaleTimestampIso(
      payload.saleTimeIso,
      txn.raw.transaction_time || txn.eventIso,
      targetShift
    )
    const litersSold = payload.pricePerLiter > 0 ? amountKes / payload.pricePerLiter : 0
    const customerMobile = (txn.rawPhone || txn.phoneDisplay || "C2B").slice(0, 20)

    let createdSale: { sale_id: number; sale_id_no: string } | null = null
    let usedNum = receiptNumStart
    let lastError: unknown = null

    for (let attempt = 0; attempt < 6; attempt++) {
      usedNum = receiptNumStart + attempt
      const candidateReceipt = `RCP-${String(usedNum).padStart(5, "0")}`
      const { data: inserted, error: insertErr } = await supabase
        .from("sales")
        .insert({
          sale_id_no: candidateReceipt,
          pump_shift_id: resolvedShiftId,
          pump_id: payload.pumpId,
          attendant_id: payload.attendantId,
          amount: amountKes,
          customer_mobile_no: customerMobile,
          transaction_status: "M-PESA",
          station_id: payload.stationId,
          fuel_type_id: payload.fuelTypeId,
          liters_sold: litersSold,
          price_per_liter: payload.pricePerLiter,
          total_amount: amountKes,
          payment_method: "mpesa",
          sale_time: recordedSaleIso,
          created_at: recordedSaleIso,
          mpesa_receipt_number: txn.receipt.slice(0, 20),
        })
        .select("sale_id, sale_id_no")
        .single()

      if (!insertErr && inserted) {
        createdSale = inserted as { sale_id: number; sale_id_no: string }
        break
      }

      lastError = insertErr
      const msg = (insertErr?.message || "").toLowerCase()
      if (msg.includes("duplicate") || msg.includes("23505") || insertErr?.code === "23505") {
        continue
      }
      throw insertErr
    }

    if (!createdSale) {
      throw lastError || new Error("Failed to insert POS sale record")
    }

    // Post-close vs Temp-Closed customer M-Pesa linking:
    // - On TEMP_CLOSED shifts (before Manager final close): increment mpesa_sales AND total_sales; meter readings stay LOCKED so next started shift isn't disturbed.
    // - On FINAL-CLOSED shifts (after Manager final close): increment mpesa_sales ONLY; meter readings & total_sales stay LOCKED.
    if (isTargetShiftClosed) {
      const { data: shiftNow } = await supabase
        .from("pump_shifts")
        .select("mpesa_sales, total_sales, handover_notes")
        .eq("pump_shift_id", resolvedShiftId)
        .single()

      if (shiftNow) {
        const isTempClosedTarget = String(shiftNow.handover_notes || "").includes("[TEMP_CLOSED]")
        const updBody: Record<string, number> = {
          mpesa_sales: Number(shiftNow.mpesa_sales || 0) + amountKes,
        }
        if (isTempClosedTarget) {
          updBody.total_sales = Number(shiftNow.total_sales || 0) + amountKes
        }
        await supabase
          .from("pump_shifts")
          .update(updBody)
          .eq("pump_shift_id", resolvedShiftId)
      }
    }

    return { saleId: createdSale.sale_id, saleIdNo: createdSale.sale_id_no, usedReceiptNum: usedNum }
  }

  const markC2BReceiptLinked = async (
    txn: EnrichedC2BTransaction,
    opts: { linkedSaleId: number | null; linkedBy: number | null }
  ) => {
    if (!supabase) throw new Error("Database not configured")
    const nowIso = new Date().toISOString()
    const isIsolatedTenant = getActiveDbSchema() !== "public"

    // 1. Mark linked on live Daraja host ONLY when on default public schema & sourced from pxcda
    if (!isIsolatedTenant && txn.raw.sourceHost !== "modp") {
      const { error: pxErr } = await c2bHostClient
        .from("c2b_transactions")
        .update({ is_linked: true, linked_at: nowIso })
        .eq("mpesa_receipt", txn.receipt)
      if (pxErr) throw pxErr
    }

    // 2. Update primary Supabase schema c2b_transactions
    const { error: modpErr } = await supabase
      .from("c2b_transactions")
      .update({
        is_linked: true,
        linked_sale_id: opts.linkedSaleId,
        linked_at: nowIso,
        linked_by: opts.linkedBy,
      })
      .eq("mpesa_receipt", txn.receipt)
    if (isIsolatedTenant && modpErr) throw modpErr
  }

  const createPosSaleAndMarkLinked = async (
    txn: EnrichedC2BTransaction,
    payload: CreateSaleLinkPayload,
    resolvedShiftId: number,
    isTargetShiftClosed: boolean,
    receiptNumStart: number
  ): Promise<{ saleId: number; saleIdNo: string }> => {
    const saved = await insertPosSaleRow(
      txn,
      payload,
      txn.amountKes,
      resolvedShiftId,
      isTargetShiftClosed,
      receiptNumStart
    )
    await markC2BReceiptLinked(txn, { linkedSaleId: saved.saleId, linkedBy: payload.attendantId })
    return { saleId: saved.saleId, saleIdNo: saved.saleIdNo }
  }

  const resolveOrOpenShift = async (
    payload: CreateSaleLinkPayload
  ): Promise<{ shiftId: number; isClosed: boolean }> => {
    if (!supabase) throw new Error("Database not configured")
    if (typeof payload.shiftOption === "number" && payload.shiftOption > 0) {
      const found = shifts.find((s) => s.pump_shift_id === payload.shiftOption)
      return { shiftId: payload.shiftOption, isClosed: Boolean(found?.is_closed) }
    }

    // Determine Nairobi hour for Day Shift (4: 06:00–16:59) vs Night Shift (5: 17:00–05:59) from sale timestamp
    const refDate = payload.saleTimeIso ? new Date(payload.saleTimeIso) : new Date()
    const validRef = Number.isNaN(refDate.getTime()) ? new Date() : refDate
    const nairobiHour = Number(
      new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Nairobi", hour: "2-digit", hour12: false }).format(validRef)
    )
    const shiftDefId = nairobiHour >= 6 && nairobiHour < 17 ? 4 : 5

    const { data: opened, error: openErr } = await supabase
      .from("pump_shifts")
      .insert({
        pump_id: payload.pumpId,
        shift_id: shiftDefId,
        attendant_id: payload.attendantId,
        station_id: payload.stationId,
        opening_reading: 0,
        opening_time: validRef.toISOString(),
        is_closed: false,
        fuel_price_per_liter: payload.pricePerLiter,
      })
      .select("pump_shift_id")
      .single()

    if (openErr || !opened) {
      throw openErr || new Error("Could not auto-open shift for selected pump")
    }
    return { shiftId: opened.pump_shift_id, isClosed: false }
  }

  const getLatestReceiptCount = async (): Promise<number> => {
    if (!supabase) return 0
    const { data } = await supabase
      .from("sales")
      .select("sale_id_no")
      .order("sale_id", { ascending: false })
      .limit(1)
    const latest = data?.[0]?.sale_id_no || ""
    return parseInt(latest.replace(/[^0-9]/g, ""), 10) || 0
  }

  const insertLubricantSaleRow = async (
    txn: EnrichedC2BTransaction,
    payload: {
      stationId: number
      attendantId: number
      lubricantId?: number | null
      quantity?: number
      unitPrice?: number
      saleTimeIso?: string
    },
    amountKes: number
  ): Promise<{ saleId: number; saleIdNo: string; itemLabel: string }> => {
    if (!supabase) throw new Error("Database not configured")
    const lubId = Number(payload.lubricantId || 0)
    if (!lubId) throw new Error("Select a valid lubricant product")
    const qty = Math.max(1, Number(payload.quantity || 1))

    const { data: liveLub, error: lubFetchErr } = await supabase
      .from("lubricants")
      .select("lubricant_id, lubricant_name, selling_price, stock_quantity")
      .eq("lubricant_id", lubId)
      .single()

    if (lubFetchErr || !liveLub) throw lubFetchErr || new Error("Lubricant item not found")
    if (Number(liveLub.stock_quantity || 0) < qty) {
      throw new Error(
        `Insufficient stock for ${liveLub.lubricant_name}: ${liveLub.stock_quantity} left (need ${qty})`
      )
    }

    const unitPrice = Number(liveLub.selling_price || payload.unitPrice || amountKes / qty)
    const nowIso = new Date().toISOString()
    const recordedSaleIso = resolveSaleTimestampIso(payload.saleTimeIso, txn.raw.transaction_time || txn.eventIso)

    const { data: inserted, error: insertErr } = await supabase
      .from("lubricant_sales")
      .insert({
        station_id: payload.stationId || null,
        lubricant_id: lubId,
        attendant_id: payload.attendantId,
        quantity: qty,
        unit_price: unitPrice,
        total_amount: amountKes,
        payment_method: "mpesa",
        mpesa_receipt: txn.receipt.slice(0, 60),
        sale_time: recordedSaleIso,
        created_at: recordedSaleIso,
      })
      .select("sale_id")
      .single()

    if (insertErr || !inserted) {
      throw insertErr || new Error(`Failed to record lubricant sale for ${liveLub.lubricant_name}`)
    }

    const nextStock = Math.max(0, Number(liveLub.stock_quantity || 0) - qty)
    await supabase
      .from("lubricants")
      .update({ stock_quantity: nextStock, updated_at: nowIso })
      .eq("lubricant_id", lubId)

    return {
      saleId: Number(inserted.sale_id),
      saleIdNo: `LUBE-#${inserted.sale_id}`,
      itemLabel: `${qty}× ${liveLub.lubricant_name}`,
    }
  }

  const insertGasSaleRow = async (
    txn: EnrichedC2BTransaction,
    payload: {
      stationId: number
      attendantId: number
      gasId?: number | null
      quantity?: number
      unitPrice?: number
      saleTimeIso?: string
    },
    amountKes: number
  ): Promise<{ saleId: number; saleIdNo: string; itemLabel: string }> => {
    if (!supabase) throw new Error("Database not configured")
    const gasId = Number(payload.gasId || 0)
    if (!gasId) throw new Error("Select a valid LPG Gas product")
    const qty = Math.max(1, Number(payload.quantity || 1))

    const { data: liveGas, error: gasFetchErr } = await supabase
      .from("gases")
      .select("gas_id, gas_name, sale_type, selling_price, stock_quantity, empty_cylinders")
      .eq("gas_id", gasId)
      .single()

    if (gasFetchErr || !liveGas) throw gasFetchErr || new Error("LPG Gas product not found")
    if (Number(liveGas.stock_quantity || 0) < qty) {
      throw new Error(
        `Insufficient stock for ${liveGas.gas_name}: ${liveGas.stock_quantity} left (need ${qty})`
      )
    }

    const unitPrice = Number(liveGas.selling_price || payload.unitPrice || amountKes / qty)
    const nowIso = new Date().toISOString()
    const recordedSaleIso = resolveSaleTimestampIso(payload.saleTimeIso, txn.raw.transaction_time || txn.eventIso)

    const { data: inserted, error: insertErr } = await supabase
      .from("gas_sales")
      .insert({
        station_id: payload.stationId || null,
        gas_id: gasId,
        attendant_id: payload.attendantId,
        quantity: qty,
        unit_price: unitPrice,
        total_amount: amountKes,
        payment_method: "mpesa",
        mpesa_receipt: txn.receipt.slice(0, 60),
        sale_time: recordedSaleIso,
        created_at: recordedSaleIso,
      })
      .select("sale_id")
      .single()

    if (insertErr || !inserted) {
      throw insertErr || new Error(`Failed to record LPG Gas sale for ${liveGas.gas_name}`)
    }

    const nextStock = Math.max(0, Number(liveGas.stock_quantity || 0) - qty)
    const isRefill = String(liveGas.sale_type || "").toLowerCase() === "refill"
    const nextEmpties = isRefill ? Number(liveGas.empty_cylinders || 0) + qty : Number(liveGas.empty_cylinders || 0)
    await supabase
      .from("gases")
      .update({ stock_quantity: nextStock, empty_cylinders: nextEmpties, updated_at: nowIso })
      .eq("gas_id", gasId)

    return {
      saleId: Number(inserted.sale_id),
      saleIdNo: `GAS-#${inserted.sale_id}`,
      itemLabel: `${qty}× ${liveGas.gas_name}`,
    }
  }

  const handleCreateSaleAndLink = async (txn: EnrichedC2BTransaction, payload: CreateSaleLinkPayload) => {
    const category = payload.category || "fuel"
    const stationLabel = stations.find((s) => s.station_id === payload.stationId)?.station_name || "Station"
    const attLabel = users.find((u) => u.user_id === payload.attendantId)?.full_name || "Attendant"

    if (category === "lubes") {
      const saved = await insertLubricantSaleRow(txn, payload, txn.amountKes)
      await markC2BReceiptLinked(txn, { linkedSaleId: null, linkedBy: payload.attendantId })
      toast.success(
        "Lubricant Sale & C2B Linked",
        `${saved.saleIdNo} (${txn.receipt}) saved → ${stationLabel} · ${saved.itemLabel} · ${attLabel}`
      )
    } else if (category === "gases") {
      const saved = await insertGasSaleRow(txn, payload, txn.amountKes)
      await markC2BReceiptLinked(txn, { linkedSaleId: null, linkedBy: payload.attendantId })
      toast.success(
        "LPG Gas Sale & C2B Linked",
        `${saved.saleIdNo} (${txn.receipt}) saved → ${stationLabel} · ${saved.itemLabel} · ${attLabel}`
      )
    } else {
      const [{ shiftId, isClosed }, latestCount] = await Promise.all([
        resolveOrOpenShift(payload),
        getLatestReceiptCount(),
      ])
      const saved = await createPosSaleAndMarkLinked(txn, payload, shiftId, isClosed, latestCount + 1)
      const pumpLabel = pumps.find((p) => p.pump_id === payload.pumpId)?.pump_name || "Pump"
      toast.success(
        "POS Sale Created & C2B Linked",
        `${saved.saleIdNo} (${txn.receipt}) saved → ${stationLabel} · ${pumpLabel} · ${attLabel}`
      )
    }

    setRelinkHintsByReceipt((prev) => {
      const next = { ...prev }
      delete next[txn.receipt]
      return next
    })
    await fetchData(true)
  }

  const handleSplitCreateAndLink = async (txn: EnrichedC2BTransaction, splits: SplitAllocationInput[]) => {
    if (!supabase) throw new Error("Database not configured")
    if (splits.length < 1) throw new Error("Add at least one split allocation (Fuel, Lubes, or Gas)")

    const latestCount = await getLatestReceiptCount()
    let nextNum = latestCount + 1
    let firstFuelSaleId: number | null = null
    let firstAttendantId: number | null = null
    const openedShiftCache = new Map<string, { shiftId: number; isClosed: boolean }>()
    const summaryParts: string[] = []

    for (const row of splits) {
      const attLabel = users.find((u) => u.user_id === row.attendantId)?.full_name || "Attendant"
      if (firstAttendantId === null && row.attendantId > 0) firstAttendantId = row.attendantId

      if (row.category === "lubes") {
        const saved = await insertLubricantSaleRow(txn, row, row.amountKes)
        summaryParts.push(`${saved.itemLabel} (${attLabel}: ${formatCurrency(row.amountKes)})`)
      } else if (row.category === "gases") {
        const saved = await insertGasSaleRow(txn, row, row.amountKes)
        summaryParts.push(`${saved.itemLabel} (${attLabel}: ${formatCurrency(row.amountKes)})`)
      } else {
        const cacheKey = `${row.pumpId}-${row.attendantId}-${row.shiftOption}`
        let shiftInfo = openedShiftCache.get(cacheKey)
        if (!shiftInfo) {
          shiftInfo = await resolveOrOpenShift(row)
          openedShiftCache.set(cacheKey, shiftInfo)
        }

        const saved = await insertPosSaleRow(
          txn,
          row,
          row.amountKes,
          shiftInfo.shiftId,
          shiftInfo.isClosed,
          nextNum
        )
        nextNum = saved.usedReceiptNum + 1
        if (firstFuelSaleId === null) firstFuelSaleId = saved.saleId

        const pumpLabel = pumps.find((p) => p.pump_id === row.pumpId)?.pump_name || "Pump"
        summaryParts.push(`${pumpLabel} (${attLabel}: ${formatCurrency(row.amountKes)})`)
      }
    }

    await markC2BReceiptLinked(txn, { linkedSaleId: firstFuelSaleId, linkedBy: firstAttendantId })
    setRelinkHintsByReceipt((prev) => {
      const next = { ...prev }
      delete next[txn.receipt]
      return next
    })

    const totalLineCount = (txn.splitAllocations?.length || 0) + splits.length
    toast.success(
      `Split Payment Linked (${splits.length} New · ${totalLineCount} Total Sharing ${txn.receipt})`,
      `${txn.receipt} split across ${summaryParts.join(" · ")}`
    )
    await fetchData(true)
  }

  const settleCreditorPaymentCore = async (
    txn: EnrichedC2BTransaction,
    creditor: C2BCreditCustomerMeta
  ): Promise<boolean> => {
    if (!supabase) throw new Error("Database not configured")

    const { data: existingPay } = await supabase
      .from("credit_payments")
      .select("credit_payment_id")
      .eq("reference_number", txn.receipt)
      .limit(1)

    if (!existingPay || existingPay.length === 0) {
      const { error: payErr } = await supabase.from("credit_payments").insert({
        credit_customer_id: creditor.credit_customer_id,
        amount: txn.amountKes,
        payment_method: "mpesa",
        reference_number: txn.receipt,
        notes: `Web C2B Creditor Settlement (${txn.customerName} · ${txn.phoneDisplay})`,
        received_by: "Web Office Auto/Creditor Link",
      })
      if (payErr) throw payErr

      const { data: custNow } = await supabase
        .from("credit_customers")
        .select("outstanding_balance")
        .eq("credit_customer_id", creditor.credit_customer_id)
        .single()

      if (custNow) {
        const nextBalance = Number((Number(custNow.outstanding_balance || 0) - txn.amountKes).toFixed(2))
        await supabase
          .from("credit_customers")
          .update({ outstanding_balance: nextBalance })
          .eq("credit_customer_id", creditor.credit_customer_id)
      }
    }

    await markC2BReceiptLinked(txn, { linkedSaleId: null, linkedBy: null })
    return !existingPay || existingPay.length === 0
  }

  const handleSettleCreditor = async (txn: EnrichedC2BTransaction, creditor: C2BCreditCustomerMeta) => {
    await settleCreditorPaymentCore(txn, creditor)
    toast.success(
      "Creditor C2B Payment Settled",
      `${txn.receipt} (${formatCurrency(txn.amountKes)}) applied to ${creditor.customer_name}`
    )
    await fetchData(true)
  }

  const handleAutoSettleAllCreditors = useCallback(
    async (silentIfEmpty = false) => {
      const pending = enrichedAll.filter(
        (t) => !t.isLinked && t.matchedCreditor && !manuallyUnlinkedRef.current.has(t.receipt)
      )
      if (pending.length === 0) {
        if (!silentIfEmpty) {
          toast.info("No Pending Creditor Receipts", "All matched creditor C2B receipts are already settled")
        }
        return
      }
      if (autoSettlingRunRef.current) return
      autoSettlingRunRef.current = true
      setAutoSettlingCreditors(true)
      try {
        let count = 0
        for (const txn of pending) {
          if (!txn.matchedCreditor) continue
          await settleCreditorPaymentCore(txn, txn.matchedCreditor)
          count += 1
        }
        if (count > 0) {
          toast.success(
            `Auto-Settled ${count} Creditor Receipt${count > 1 ? "s" : ""}`,
            "Applied to creditor debt ledger & removed from pending queue"
          )
          await fetchData(true)
        }
      } catch (err) {
        toast.error("Creditor Auto-Settle Error", getErrorMessage(err, "Failed to auto-settle creditor C2B"))
      } finally {
        autoSettlingRunRef.current = false
        setAutoSettlingCreditors(false)
      }
    },
    [enrichedAll, fetchData]
  )

  useEffect(() => {
    if (!creditorSettings.autoLinkCreditorC2b || loading) return
    const hasPending = enrichedAll.some(
      (t) => !t.isLinked && t.matchedCreditor && !manuallyUnlinkedRef.current.has(t.receipt)
    )
    if (hasPending) {
      handleAutoSettleAllCreditors(true)
    }
  }, [creditorSettings.autoLinkCreditorC2b, enrichedAll, loading, handleAutoSettleAllCreditors])

  const handleBulkCreateAndLink = async (txns: EnrichedC2BTransaction[], payload: CreateSaleLinkPayload) => {
    const [{ shiftId, isClosed }, latestCount] = await Promise.all([
      resolveOrOpenShift(payload),
      getLatestReceiptCount(),
    ])

    let nextNum = latestCount + 1
    let okCount = 0
    for (const txn of txns) {
      await createPosSaleAndMarkLinked(txn, payload, shiftId, isClosed, nextNum)
      nextNum += 1
      okCount += 1
    }

    const stationLabel = stations.find((s) => s.station_id === payload.stationId)?.station_name || "Station"
    const pumpLabel = pumps.find((p) => p.pump_id === payload.pumpId)?.pump_name || "Pump"
    const attLabel = users.find((u) => u.user_id === payload.attendantId)?.full_name || "Attendant"

    toast.success(
      `Batch Reconciled ${okCount} Callbacks`,
      `Created ${okCount} POS sales on ${stationLabel} · ${pumpLabel} · ${attLabel}`
    )
    await fetchData(true)
  }

  const handleLinkToExistingSale = async (txn: EnrichedC2BTransaction, saleId: number) => {
    if (!supabase) throw new Error("Database not configured")
    const nowIso = new Date().toISOString()

    const { data: saleRow } = await supabase
      .from("sales")
      .select("sale_id, pump_shift_id, amount, total_amount, transaction_status, sale_time")
      .eq("sale_id", saleId)
      .single()

    if (txn.raw.sourceHost === "live_px" && getActiveDbSchema() === "public") {
      const { error: pxErr } = await c2bHostClient
        .from("c2b_transactions")
        .update({ is_linked: true, linked_at: nowIso })
        .eq("mpesa_receipt", txn.receipt)
      if (pxErr) throw pxErr
    }

    await supabase
      .from("c2b_transactions")
      .update({ is_linked: true, linked_sale_id: saleId, linked_at: nowIso })
      .eq("mpesa_receipt", txn.receipt)

    await supabase
      .from("sales")
      .update({
        mpesa_receipt_number: txn.receipt,
        transaction_status: "M-PESA",
        payment_method: "mpesa",
      })
      .eq("sale_id", saleId)

    // If attaching to a sale inside a closed shift that wasn't already M-PESA, increment closed shift M-Pesa total ONLY (meters untouched)
    const saleShiftId = saleRow?.pump_shift_id ? Number(saleRow.pump_shift_id) : 0
    const wasAlreadyMpesa = String(saleRow?.transaction_status || "").toUpperCase() === "M-PESA"
    if (saleShiftId > 0 && !wasAlreadyMpesa) {
      const { data: shiftNow } = await supabase
        .from("pump_shifts")
        .select("is_closed, mpesa_sales")
        .eq("pump_shift_id", saleShiftId)
        .single()
      if (shiftNow?.is_closed) {
        const incAmt = Number(saleRow?.total_amount || saleRow?.amount || txn.amountKes)
        await supabase
          .from("pump_shifts")
          .update({ mpesa_sales: Number(shiftNow.mpesa_sales || 0) + incAmt })
          .eq("pump_shift_id", saleShiftId)
      }
    }

    toast.success("C2B Matched to Existing Sale", `${txn.receipt} linked to sale #${saleId}`)
    await fetchData(true)
  }

  const handleReassignSameShift = async (
    txn: EnrichedC2BTransaction,
    updates: {
      saleId: number
      sourceTable: "sales" | "lubricant_sales" | "gas_sales"
      newAttendantId: number
      shiftId: number | null
    }[]
  ) => {
    if (!supabase) throw new Error("Database not configured")
    for (const item of updates) {
      if (!item.saleId || !item.newAttendantId) continue
      const { error: updErr } = await supabase
        .from(item.sourceTable)
        .update({ attendant_id: item.newAttendantId })
        .eq("sale_id", item.saleId)
      if (updErr) throw updErr
    }

    if (updates[0]?.newAttendantId) {
      await supabase
        .from("c2b_transactions")
        .update({ linked_by: updates[0].newAttendantId })
        .eq("mpesa_receipt", txn.receipt)
    }

    const firstAttName =
      users.find((u) => u.user_id === updates[0]?.newAttendantId)?.full_name || "New Attendant"
    toast.success(
      "Attendant Attribution Reassigned",
      `${txn.receipt} (${updates.length} allocation${updates.length > 1 ? "s" : ""}) reassigned → ${firstAttName}`
    )
    await fetchData(true)
  }

  const handleUnlink = async (txn: EnrichedC2BTransaction) => {
    if (!supabase) return
    try {
      manuallyUnlinkedRef.current.add(txn.receipt)

      // 1. Reverse Creditor Settlement if settled via credit_payments
      if (txn.creditorSettledPayment) {
        const pay = txn.creditorSettledPayment
        const { error: delPayErr } = await supabase
          .from("credit_payments")
          .delete()
          .eq("credit_payment_id", pay.credit_payment_id)
        if (delPayErr) throw delPayErr

        const { data: custNow } = await supabase
          .from("credit_customers")
          .select("outstanding_balance")
          .eq("credit_customer_id", pay.credit_customer_id)
          .single()

        if (custNow) {
          await supabase
            .from("credit_customers")
            .update({ outstanding_balance: Number(custNow.outstanding_balance || 0) + Number(pay.amount || 0) })
            .eq("credit_customer_id", pay.credit_customer_id)
        }
      }

      // 2. Capture Same-Shift Provision hint & reverse Fuel + Lubricant + LPG Gas allocations
      const allocations = txn.splitAllocations || []
      const primaryShiftId = allocations.find((a) => a.shiftId)?.shiftId ?? txn.shiftId
      if (primaryShiftId) {
        setRelinkHintsByReceipt((prev) => ({
          ...prev,
          [txn.receipt]: {
            shiftId: primaryShiftId,
            stationId: txn.stationId,
            pumpId: txn.pumpId,
            previousAttendantName: txn.attendantName,
          },
        }))
      }

      const fuelSaleIdsToDelete = Array.from(
        new Set(
          [
            ...allocations.filter((a) => a.sourceTable === "sales").map((a) => a.saleId),
            ...(txn.linkedSaleId ? [txn.linkedSaleId] : []),
          ].filter((id): id is number => Boolean(id && id > 0))
        )
      )

      const lubAllocs = allocations.filter((a) => a.sourceTable === "lubricant_sales")
      const gasAllocs = allocations.filter((a) => a.sourceTable === "gas_sales")

      // Reversing closed-shift M-Pesa link: decrement mpesa_sales (and total_sales if still Temp-Closed), leaving meter readings locked
      for (const alloc of allocations) {
        if (alloc.sourceTable === "sales" && alloc.isShiftClosed && alloc.shiftId) {
          const { data: shiftNow } = await supabase
            .from("pump_shifts")
            .select("mpesa_sales, total_sales, handover_notes")
            .eq("pump_shift_id", alloc.shiftId)
            .single()

          if (shiftNow) {
            const isTempClosedTarget = String(shiftNow.handover_notes || "").includes("[TEMP_CLOSED]")
            const updBody: Record<string, number> = {
              mpesa_sales: Math.max(0, Number(shiftNow.mpesa_sales || 0) - alloc.amountKes),
            }
            if (isTempClosedTarget) {
              updBody.total_sales = Math.max(0, Number(shiftNow.total_sales || 0) - alloc.amountKes)
            }
            await supabase
              .from("pump_shifts")
              .update(updBody)
              .eq("pump_shift_id", alloc.shiftId)
          }
        }
      }

      if (fuelSaleIdsToDelete.length > 0) {
        const { error: delSaleErr } = await supabase.from("sales").delete().in("sale_id", fuelSaleIdsToDelete)
        if (delSaleErr) throw delSaleErr
      }

      if (lubAllocs.length > 0) {
        const lubIds = lubAllocs.map((a) => a.saleId)
        const { error: delLubErr } = await supabase.from("lubricant_sales").delete().in("sale_id", lubIds)
        if (delLubErr) throw delLubErr
        // Restore stock_quantity cleanly
        for (const a of lubAllocs) {
          if (a.itemId && (a.quantityUnits || 0) > 0) {
            const { data: liveLub } = await supabase
              .from("lubricants")
              .select("stock_quantity")
              .eq("lubricant_id", a.itemId)
              .single()
            if (liveLub) {
              await supabase
                .from("lubricants")
                .update({
                  stock_quantity: Number(liveLub.stock_quantity || 0) + Number(a.quantityUnits || 0),
                  updated_at: new Date().toISOString(),
                })
                .eq("lubricant_id", a.itemId)
            }
          }
        }
      }

      if (gasAllocs.length > 0) {
        const gasIds = gasAllocs.map((a) => a.saleId)
        const { error: delGasErr } = await supabase.from("gas_sales").delete().in("sale_id", gasIds)
        if (delGasErr) throw delGasErr
        // Restore stock_quantity & empty_cylinders cleanly
        for (const a of gasAllocs) {
          if (a.itemId && (a.quantityUnits || 0) > 0) {
            const { data: liveGas } = await supabase
              .from("gases")
              .select("stock_quantity, empty_cylinders, sale_type")
              .eq("gas_id", a.itemId)
              .single()
            if (liveGas) {
              const qty = Number(a.quantityUnits || 0)
              const isRefill = String(liveGas.sale_type || "").toLowerCase() === "refill"
              await supabase
                .from("gases")
                .update({
                  stock_quantity: Number(liveGas.stock_quantity || 0) + qty,
                  empty_cylinders: isRefill
                    ? Math.max(0, Number(liveGas.empty_cylinders || 0) - qty)
                    : Number(liveGas.empty_cylinders || 0),
                  updated_at: new Date().toISOString(),
                })
                .eq("gas_id", a.itemId)
            }
          }
        }
      }

      // 3. Reset C2B transaction flags (skip legacy pxcda host on isolated customer schemas)
      if (getActiveDbSchema() === "public") {
        await c2bHostClient
          .from("c2b_transactions")
          .update({ is_linked: false, linked_at: null })
          .eq("mpesa_receipt", txn.receipt)
      }

      await supabase
        .from("c2b_transactions")
        .update({ is_linked: false, linked_sale_id: null, linked_at: null, linked_by: null })
        .eq("mpesa_receipt", txn.receipt)

      const reversedCount = fuelSaleIdsToDelete.length + lubAllocs.length + gasAllocs.length
      toast.success(
        "C2B Link Undone · Stock & Shifts Restored",
        primaryShiftId
          ? `${txn.receipt} reversed (${reversedCount} sale(s)) — Shift #${primaryShiftId} preserved for reassignment`
          : `${txn.receipt} returned to Unlinked Queue (${reversedCount} allocation(s) reversed)`
      )
      await fetchData(true)
    } catch (err) {
      toast.error("Unlink Failed", getErrorMessage(err, "Could not unlink callback"))
    }
  }

  const getStatusScopedRows = useCallback((): EnrichedC2BTransaction[] => {
    return filteredBase.filter((t) => {
      if (statusTab === "unlinked" && t.isLinked) return false
      if (statusTab === "creditor_pending" && (t.isLinked || !t.matchedCreditor)) return false
      if (statusTab === "linked" && !t.isLinked) return false
      return true
    })
  }, [filteredBase, statusTab])

  const buildExportFilterMeta = useCallback(
    (quickFilter = ""): C2BExportFilterMeta => {
      const stationObj = filterTill !== "" ? stations.find((s) => s.station_id === Number(filterTill)) : null
      const attObj = filterAttendant !== "" ? users.find((u) => u.user_id === Number(filterAttendant)) : null
      return {
        statusTab,
        shiftFilter: filterShiftWindow,
        datePreset,
        dateFrom: filterDateFrom,
        dateTo: filterDateTo,
        stationLabel: stationObj ? `${stationObj.station_name}${stationObj.mpesa_till_number ? ` (${stationObj.mpesa_till_number})` : ""}` : "",
        attendantLabel: attObj?.full_name || "",
        receiptFilter: filterReceipt,
        searchQuery,
        quickFilter,
        minAmount: filterMinAmount,
        maxAmount: filterMaxAmount,
      }
    },
    [
      statusTab,
      filterShiftWindow,
      datePreset,
      filterDateFrom,
      filterDateTo,
      filterTill,
      stations,
      filterAttendant,
      users,
      filterReceipt,
      searchQuery,
      filterMinAmount,
      filterMaxAmount,
    ]
  )

  // Exports (Premium Auto-fit Excel .xlsx, A4 PDF & Print with Footer Totals, CSV)
  const exportToExcel = async (rowsOverride?: EnrichedC2BTransaction[], quickFilter = "") => {
    const targetRows = rowsOverride ?? getStatusScopedRows()
    if (targetRows.length === 0) {
      toast.error("Nothing to Export", "No C2B callbacks match active filters")
      return
    }
    try {
      toast.loading("Building Premium Excel Workbook...")
      await exportC2BPremiumExcel(targetRows, buildExportFilterMeta(quickFilter))
      toast.dismiss()
      toast.success(
        "Premium Excel Downloaded",
        `${targetRows.length} C2B callbacks exported with autofit layout, filters & SUM totals`
      )
    } catch (err) {
      toast.dismiss()
      toast.error("Excel Export Failed", getErrorMessage(err, "Could not build .xlsx workbook"))
    }
  }

  const exportToPdfOrPrint = (
    rowsOverride?: EnrichedC2BTransaction[],
    quickFilter = "",
    autoTriggerPrint = true
  ) => {
    const targetRows = rowsOverride ?? getStatusScopedRows()
    if (targetRows.length === 0) {
      toast.error("Nothing to Export", "No C2B callbacks match active filters")
      return
    }
    const opened = exportC2BPremiumPDF(targetRows, buildExportFilterMeta(quickFilter), autoTriggerPrint)
    if (!opened) {
      toast.error("Popup Blocked", "Allow popups to open the A4 PDF / Print statement")
    }
  }

  const exportToCsv = (rowsOverride?: EnrichedC2BTransaction[], quickFilter = "") => {
    const targetRows = rowsOverride ?? getStatusScopedRows()
    if (targetRows.length === 0) {
      toast.error("Nothing to Export", "No C2B callbacks match active filters")
      return
    }
    const headers = [
      "Mpesa_Receipt",
      "Customer",
      "Phone_Or_MSISDN",
      "Amount_KES",
      "Station",
      "Pump",
      "Fuel_Type",
      "Liters_Sold",
      "Pump_Attendant",
      "Shift_Window",
      "Shift_ID",
      "Status",
      "Linked_Sale_Receipt",
      "Transaction_Time",
    ]
    const totalKes = targetRows.reduce((s, r) => s + r.amountKes, 0)
    const totalLiters = targetRows.reduce((s, r) => s + Number(r.litersSold || 0), 0)
    const csvRows = [
      headers.join(","),
      ...targetRows.map((t) =>
        [
          `"${t.receipt}"`,
          `"${t.customerName}"`,
          `"${t.phoneDisplay}"`,
          t.amountKes,
          `"${t.stationName}"`,
          `"${t.pumpName || ""}"`,
          `"${t.fuelName || ""}"`,
          t.litersSold ? Number(t.litersSold).toFixed(2) : "",
          `"${t.attendantName || ""}"`,
          `"${t.shiftWindowLabel}"`,
          t.shiftId || "",
          t.isLinked ? "LINKED" : "UNLINKED",
          `"${t.linkedSaleReceipt || ""}"`,
          `"${t.eventIso}"`,
        ].join(",")
      ),
      [
        `"GRAND TOTAL (${targetRows.length})"`,
        `""`,
        `""`,
        totalKes.toFixed(2),
        `""`,
        `""`,
        `""`,
        totalLiters.toFixed(2),
        `""`,
        `""`,
        `""`,
        `""`,
        `""`,
        `"Filter:${quickFilter || statusTab}${filterShiftWindow !== "all" ? `/${filterShiftWindow}` : ""}"`,
      ].join(","),
    ]
    const blob = new Blob(["\uFEFF" + csvRows.join("\n")], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `alpha-c2b-manager-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success("CSV Exported", `${targetRows.length} callbacks exported`)
  }

  const hasFilters =
    datePreset !== "all" ||
    filterDateFrom !== "" ||
    filterDateTo !== "" ||
    searchQuery !== "" ||
    filterReceipt !== "" ||
    filterTill !== "" ||
    filterAttendant !== "" ||
    filterPumpShiftId !== "" ||
    filterShiftWindow !== "all" ||
    filterMinAmount !== "" ||
    filterMaxAmount !== ""

  const clearFilters = () => {
    applyPreset("all")
    setSearchQuery("")
    setFilterReceipt("")
    setFilterTill("")
    setFilterAttendant("")
    setFilterPumpShiftId("")
    setFilterShiftWindow("all")
    setFilterMinAmount("")
    setFilterMaxAmount("")
    setStatusTab("all")
  }

  const handleSelectPumpShiftFilter = (rawVal: string) => {
    if (!rawVal) {
      setFilterPumpShiftId("")
      return
    }
    const psId = Number(rawVal)
    setFilterPumpShiftId(psId)
    const matched = shifts.find((sh) => sh.pump_shift_id === psId)
    if (matched) {
      // Automatically align date & shift window so server pulls all transactions for that shift cleanly
      const openKey = toNairobiDateKey(matched.opening_time)
      const closeKey = matched.closing_time ? toNairobiDateKey(matched.closing_time) : nairobiDateDaysAgo(0)
      if (openKey) {
        setDatePreset("all")
        setFilterDateFrom(openKey)
        setFilterDateTo(closeKey && closeKey >= openKey ? closeKey : openKey)
      }
      if (matched.shift_id === 4) setFilterShiftWindow("day")
      else if (matched.shift_id === 5) setFilterShiftWindow("night")
      else setFilterShiftWindow("all")
      setFilterAttendant(matched.attendant_id || "")
    }
  }

  return (
    <DashboardLayout>
      <div className="space-y-5">
        {/* 1. EXECUTIVE PEARL MANAGER COMMAND HEADER */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_30px_rgba(15,40,95,0.07)] p-4 sm:p-5 space-y-3.5 no-print">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className="w-12 h-12 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-[0_8px_22px_rgba(16,185,129,0.28)] ring-1 ring-white/40"
                style={{ background: "linear-gradient(135deg, #059669 0%, #0284c7 55%, #4f46e5 100%)" }}
              >
                <Smartphone className="w-6 h-6 text-white" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight truncate">
                    Manager M-Pesa C2B &amp; Station Reconciliation Center
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10.5px] font-extrabold">
                    <ShieldCheck className="w-3 h-3" />
                    Window: {stats.linkedCount} Linked · {stats.unlinkedCount} Unlinked (DB:{" "}
                    {dbTotals.totalLinked.toLocaleString()} Linked / {dbTotals.totalUnlinked.toLocaleString()} Unlinked)
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  Shows BOTH Linked &amp; Unlinked live Safaricom Till callbacks · Link directly to Station, Pump, Shift &amp; Pump Attendant just like the mobile APK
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
                  href="/dashboard/sales"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#f4f8ff] hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold transition"
                >
                  <Fuel className="w-3.5 h-3.5" /> Sales POS
                </Link>
              </div>

              <Link
                href="/dashboard/settings?tab=c2b"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-extrabold transition"
              >
                <Radio className="w-3.5 h-3.5" /> C2B Credentials &amp; Stations
              </Link>

              <button
                type="button"
                onClick={() =>
                  updateCreditorSettings({
                    hideCreditorC2bFromAttendants: !creditorSettings.hideCreditorC2bFromAttendants,
                  })
                }
                title="When enabled, registered creditor M-Pesa payments are hidden from mobile Pump Attendants"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                  creditorSettings.hideCreditorC2bFromAttendants
                    ? "bg-amber-50 text-amber-800 border-amber-300 shadow-xs"
                    : "bg-slate-100 text-slate-600 border-slate-200"
                }`}
              >
                <Landmark className="w-3.5 h-3.5" />
                {creditorSettings.hideCreditorC2bFromAttendants
                  ? "Creditors Hidden on APK"
                  : "Creditors Visible on APK"}
              </button>

              <button
                type="button"
                onClick={() =>
                  updateCreditorSettings({
                    autoLinkCreditorC2b: !creditorSettings.autoLinkCreditorC2b,
                  })
                }
                title="Automatically settle saved creditor M-Pesa receipts in Web App"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                  creditorSettings.autoLinkCreditorC2b
                    ? "bg-purple-600 text-white border-purple-600 shadow-sm"
                    : "bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100"
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                {creditorSettings.autoLinkCreditorC2b ? "Auto-Link Creditors ON" : "Auto-Link Creditors OFF"}
              </button>

              {stats.creditorPendingCount > 0 && (
                <button
                  type="button"
                  disabled={autoSettlingCreditors}
                  onClick={() => handleAutoSettleAllCreditors(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold bg-gradient-to-r from-amber-600 to-orange-600 text-white shadow-sm hover:opacity-95 disabled:opacity-60 transition"
                >
                  <Landmark className="w-3.5 h-3.5" />
                  {autoSettlingCreditors
                    ? "Settling..."
                    : `Settle Creditors (${stats.creditorPendingCount})`}
                </button>
              )}

              <div className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1 rounded-full text-xs font-bold border bg-blue-50 text-blue-800 border-blue-200">
                <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>APK Show:</span>
                <input
                  type="number"
                  step="0.5"
                  min={0.5}
                  max={1440}
                  aria-label="Mobile APK Unlinked Visibility Minutes"
                  value={apkMinutesDraft}
                  onChange={(e) => setApkMinutesDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      const btn = e.currentTarget.nextElementSibling?.nextElementSibling
                      if (btn instanceof HTMLButtonElement) btn.click()
                    }
                  }}
                  className="w-14 px-1.5 py-0.5 rounded-lg bg-white border border-blue-200 font-mono font-extrabold text-blue-900 text-center outline-none focus:border-blue-500"
                />
                <span className="text-[11px] font-semibold text-blue-700">mins</span>
                <button
                  type="button"
                  onClick={async () => {
                    const mins = parseFloat(apkMinutesDraft)
                    if (!Number.isFinite(mins) || mins <= 0) {
                      toast.error("Invalid Minutes", "Specify a positive number of minutes (e.g. 3 or 5)")
                      return
                    }
                    try {
                      const saved = await syncApkVisibilityToSupabase(supabase, Math.round(mins * 60))
                      updateCreditorSettings({ apkC2bVisibilitySeconds: saved })
                      toast.success(
                        "APK Visibility Window Synced",
                        `Unlinked C2B payments now hide on Mobile APK after ${formatApkVisibilityWindow(saved)} (Web App shows all)`
                      )
                    } catch {
                      toast.error("Sync Failed", "Could not sync APK window to database")
                    }
                  }}
                  className="px-2.5 py-0.5 rounded-full bg-blue-700 hover:bg-blue-800 text-white text-[11px] font-extrabold transition"
                  title={`Currently active: ${formatApkVisibilityWindow(creditorSettings.apkC2bVisibilitySeconds)}`}
                >
                  Apply
                </button>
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
                onClick={() => exportToExcel()}
                className="rounded-full gap-1.5 text-xs font-bold border-emerald-200 text-emerald-700 hover:bg-emerald-50"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> Excel (.xlsx)
              </Button>
              <Button
                variant="outline"
                onClick={() => exportToPdfOrPrint(undefined, "", true)}
                className="rounded-full gap-1.5 text-xs font-bold border-rose-200 text-rose-700 hover:bg-rose-50"
              >
                <FileText className="w-3.5 h-3.5" /> PDF
              </Button>
              <Button
                variant="outline"
                onClick={() => exportToPdfOrPrint(undefined, "", true)}
                className="rounded-full gap-1.5 text-xs font-bold border-indigo-200 text-indigo-700 hover:bg-indigo-50"
              >
                <Printer className="w-3.5 h-3.5" /> Print A4
              </Button>
              <Button
                variant="outline"
                onClick={() => exportToCsv()}
                className="rounded-full gap-1.5 text-xs font-bold border-blue-200 text-blue-700 hover:bg-blue-50"
              >
                <Download className="w-3.5 h-3.5" /> CSV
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

          {/* Window, Status & Multi-Filter Bar */}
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
                        ? "bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-sm"
                        : "bg-[#f4f7fc] text-slate-600 hover:bg-emerald-50 hover:text-emerald-700"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Day / Night Shift Filter Selector */}
                <div className="flex items-center gap-1 bg-[#f4f7fc] p-1 rounded-full border border-slate-200/80">
                  {[
                    { id: "all" as const, label: "All Shifts", icon: null },
                    { id: "day" as const, label: "Day Shift", icon: "day" as const },
                    { id: "night" as const, label: "Night Shift", icon: "night" as const },
                  ].map((sh) => (
                    <button
                      key={sh.id}
                      type="button"
                      onClick={() => setFilterShiftWindow(sh.id)}
                      className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold transition ${
                        filterShiftWindow === sh.id
                          ? sh.id === "night"
                            ? "bg-indigo-900 text-amber-200 shadow-sm"
                            : sh.id === "day"
                            ? "bg-amber-500 text-white shadow-sm"
                            : "bg-white text-slate-900 shadow-sm"
                          : "text-slate-500 hover:text-slate-900"
                      }`}
                    >
                      {sh.icon === "day" && <Sun className="w-3 h-3" />}
                      {sh.icon === "night" && <Moon className="w-3 h-3" />}
                      {sh.label}
                    </button>
                  ))}
                </div>

                {/* Status Mode Selector right in top bar */}
                <div className="flex items-center gap-1 bg-[#f4f7fc] p-1 rounded-full border border-slate-200/80">
                  {[
                    { id: "all" as const, label: "Both Linked & Unlinked" },
                    { id: "unlinked" as const, label: "Unlinked" },
                    { id: "linked" as const, label: "Linked" },
                  ].map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setStatusTab(st.id)}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold transition ${
                        statusTab === st.id
                          ? "bg-white text-emerald-700 shadow-sm"
                          : "text-slate-500 hover:text-slate-900"
                      }`}
                    >
                      {st.label}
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
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-9 gap-2.5">
              <div className="relative xl:col-span-2">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search amount (e.g. 2000), receipt, customer, pump, attendant..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold outline-none focus:bg-white focus:border-emerald-500"
                />
              </div>

              <div className="relative">
                <Hash className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={filterReceipt}
                  onChange={(e) => setFilterReceipt(e.target.value)}
                  placeholder="Receipt (server)..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold outline-none focus:bg-white focus:border-emerald-500"
                />
              </div>

              <select
                value={filterTill}
                onChange={(e) => setFilterTill(e.target.value === "" ? "" : Number(e.target.value))}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold text-slate-800 outline-none focus:bg-white"
              >
                <option value="">All Stations / Tills</option>
                {stations.map((s) => (
                  <option key={s.station_id} value={s.station_id}>
                    {s.station_name}
                    {s.mpesa_till_number ? ` (${s.mpesa_till_number})` : ""}
                  </option>
                ))}
              </select>

              <select
                value={filterAttendant}
                onChange={(e) => {
                  setFilterAttendant(e.target.value === "" ? "" : Number(e.target.value))
                  setFilterPumpShiftId("")
                }}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold text-slate-800 outline-none focus:bg-white"
              >
                <option value="">All Pump Attendants</option>
                {users.map((u) => (
                  <option key={u.user_id} value={u.user_id}>
                    {u.full_name}
                    {u.is_active === false ? " (Closed/Locked)" : ""}
                  </option>
                ))}
              </select>

              <select
                value={filterPumpShiftId}
                onChange={(e) => handleSelectPumpShiftFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-indigo-200 bg-[#f4f7ff] text-xs font-semibold text-slate-800 outline-none focus:bg-white focus:border-indigo-500"
                title="Load exact transactions for any live or previously closed shift"
              >
                <option value="">All Live &amp; Closed Shifts</option>
                {shifts.map((sh) => {
                  const attName = users.find((u) => u.user_id === sh.attendant_id)?.full_name || `Staff #${sh.attendant_id}`
                  const pumpName = pumps.find((p) => p.pump_id === sh.pump_id)?.pump_name || `Pump #${sh.pump_id}`
                  const shiftType = sh.shift_id === 5 ? "Night" : sh.shift_id === 4 ? "Day" : "Shift"
                  const dt = sh.opening_time ? toNairobiDateKey(sh.opening_time) : ""
                  const isTemp = sh.is_closed && sh.handover_notes?.includes("[TEMP_CLOSED]")
                  const isLockedRecon = !sh.is_closed && sh.handover_notes?.includes("[HANDOVER_LOCKED]")
                  return (
                    <option key={sh.pump_shift_id} value={sh.pump_shift_id}>
                      {!sh.is_closed ? (isLockedRecon ? "[Sales Locked]" : "[Live]") : isTemp ? "[Temp Recon]" : "[Closed]"} #{sh.pump_shift_id} · {attName} · {pumpName} · {shiftType} ({dt})
                    </option>
                  )
                })}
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
                  placeholder="Min"
                  className="w-1/2 px-2 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold outline-none"
                />
                <input
                  type="number"
                  value={filterMaxAmount}
                  onChange={(e) => setFilterMaxAmount(e.target.value)}
                  placeholder="Max"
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
            sublabel="Both Linked + Unlinked Till feed"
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
            label="Linked & Settled"
            value={formatCurrency(stats.linkedKes)}
            badge={`${stats.linkRatePct}% Rate`}
            sublabel={`${stats.linkedCount} linked in period`}
            trendSeries={kpiSeries.linked}
            onClick={() => setStatusTab("linked")}
          />
          <UltraHeroCard
            variant="purple"
            icon={<UserCheck className="w-4 h-4" />}
            label="Linked Attendants"
            value={attendantRollups.length}
            badge={`Avg ${formatCurrency(stats.avgKes)}`}
            sublabel={`Max ticket ${formatCurrency(stats.maxKes)}`}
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

        {/* 3. LIVE FLOW CHART, STATION HEALTH & ATTENDANT LEADERBOARD */}
        {(viewSection === "all" || viewSection === "charts") && (
          <div className="space-y-5">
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
            <AttendantC2BLeaderboardCard
              rollups={attendantRollups}
              activeAttendantId={filterAttendant}
              onSelectAttendant={setFilterAttendant}
            />
          </div>
        )}

        {/* 4. MASSIVE C2B ENTERPRISE DATAGRID (BOTH LINKED & UNLINKED WITH PUMP/STATION/ATTENDANT) */}
        {(viewSection === "all" || viewSection === "grid") && (
          <C2BMassiveDataGrid
            loading={loading}
            items={filteredBase}
            statusTab={statusTab}
            onStatusTabChange={setStatusTab}
            unlinkedCount={stats.unlinkedCount}
            creditorPendingCount={stats.creditorPendingCount}
            linkedCount={stats.linkedCount}
            apkVisibilitySeconds={creditorSettings.apkC2bVisibilitySeconds}
            onInspectTxn={setInspectTxn}
            onPrintThermalTxn={(txn) => {
              const ok = printCreditThermalReceipt(
                buildReceiptDataFromC2B(txn, stations),
                { autoPrint: true, widthMm: 80 }
              )
              if (!ok) toast.error("Popup Blocked", "Allow popups in your browser to print thermal receipt")
            }}
            onOpenBulkLink={(selected) => setBulkLinkTxns(selected)}
            onExportExcel={(rows, q) => exportToExcel(rows, q)}
            onExportPdf={(rows, q) => exportToPdfOrPrint(rows, q, true)}
            onExportPrint={(rows, q) => exportToPdfOrPrint(rows, q, true)}
            onExportCsv={(rows, q) => exportToCsv(rows, q)}
          />
        )}
      </div>

      {/* 5. C2B CALLBACK INSPECTOR & APK-EXACT PUMP / STATION / ATTENDANT LINK MODAL */}
      <C2BInspectorModal
        txn={inspectTxn}
        candidateSales={sales}
        stations={stations}
        pumps={pumps}
        fuelTypes={fuelTypes}
        lubricants={lubricants}
        gases={gases}
        shifts={shifts}
        users={users}
        attendantAssignments={attendantAssignments}
        creditors={creditors}
        nextReceiptPreview={nextReceiptPreview}
        relinkHint={inspectTxn ? relinkHintsByReceipt[inspectTxn.receipt] || null : null}
        onCreateSaleAndLink={handleCreateSaleAndLink}
        onSplitCreateAndLink={handleSplitCreateAndLink}
        onLinkToExistingSale={handleLinkToExistingSale}
        onSettleCreditor={handleSettleCreditor}
        onReassignSameShift={handleReassignSameShift}
        onUnlink={handleUnlink}
        onClose={() => setInspectTxn(null)}
      />

      {/* 6. MANAGER BULK LINK MODAL */}
      <C2BBulkLinkModal
        txns={bulkLinkTxns}
        stations={stations}
        pumps={pumps}
        fuelTypes={fuelTypes}
        shifts={shifts}
        users={users}
        attendantAssignments={attendantAssignments}
        nextReceiptPreview={nextReceiptPreview}
        onBulkCreateAndLink={handleBulkCreateAndLink}
        onClose={() => setBulkLinkTxns([])}
      />
    </DashboardLayout>
  )
}
