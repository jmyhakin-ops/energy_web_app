"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  Activity,
  AlertTriangle,
  ArrowUpDown,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Download,
  Droplet,
  Edit,
  Eye,
  FileSpreadsheet,
  Fuel,
  Gauge,
  Layers,
  LayoutGrid,
  Loader2,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Sparkles,
  Table2,
  Trash2,
  Truck,
} from "lucide-react"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { UltraHeroCard } from "@/components/ui/ultra-hero-card"
import { toast } from "@/components/ui/toast"
import { exportStyledExcel } from "@/lib/credit-export"
import { activeDbSchema, isSupabaseConfigured, supabase } from "@/lib/supabase"
import { formatCurrency, formatDateTime, formatExactPrice, getErrorMessage } from "@/lib/utils"
import type { ClosedShiftBaselineSource, TankSaleRow } from "@/lib/shift-intelligence"
import { loadUndergroundTanks, resolveTankForRefill, resolveTankForPump, type UndergroundTank } from "@/lib/underground-tanks"
import {
  DIP_TYPE_META,
  VARIANCE_STATUS_STYLES,
  buildDailyDipChartSeries,
  buildEnrichedDipRecords,
  buildLiveTankSummaries,
  type DipFuelPriceRow,
  type DipFuelType,
  type DipHealthStatus,
  type DipNormalizedType,
  type DipPumpRow,
  type DipRawRow,
  type DipRefillRow,
  type DipStation,
  type DipUserRow,
  type EnrichedDipRecord,
} from "@/components/dip-readings/dip-intelligence"
import {
  DeleteDipModal,
  DipAnalyticsStrip,
  DipFormModal,
  InspectDipModal,
  UltraTankGaugeCard,
} from "@/components/dip-readings/dip-visuals"

type ViewMode = "split" | "tanks" | "grid"
type DateWindow = "7d" | "30d" | "90d" | "all"
type SortKey = "created_at" | "station" | "fuel" | "reading" | "value" | "variance" | "type"

function fmtCompactKes(n: number): string {
  const abs = Math.abs(n)
  const sign = n < 0 ? "-" : ""
  if (abs >= 1_000_000) return `${sign}KES ${(abs / 1_000_000).toFixed(2)}M`
  if (abs >= 1_000) return `${sign}KES ${(abs / 1_000).toFixed(1)}K`
  return `${sign}KES ${Math.round(abs).toLocaleString()}`
}

export default function DipReadingsPage() {
  const [rawDips, setRawDips] = useState<DipRawRow[]>([])
  const [stations, setStations] = useState<DipStation[]>([])
  const [fuelTypes, setFuelTypes] = useState<DipFuelType[]>([])
  const [fuelPrices, setFuelPrices] = useState<DipFuelPriceRow[]>([])
  const [pumps, setPumps] = useState<DipPumpRow[]>([])
  const [undergroundTanks, setUndergroundTanks] = useState<UndergroundTank[]>([])
  const [pumpShifts, setPumpShifts] = useState<ClosedShiftBaselineSource[]>([])
  const [refills, setRefills] = useState<DipRefillRow[]>([])
  const [sales, setSales] = useState<TankSaleRow[]>([])
  const [users, setUsers] = useState<DipUserRow[]>([])
  const [currentUserId, setCurrentUserId] = useState<number | null>(null)

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [exportingExcel, setExportingExcel] = useState(false)
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null)

  // Filters & view controls
  const [viewMode, setViewMode] = useState<ViewMode>("split")
  const [dateWindow, setDateWindow] = useState<DateWindow>("30d")
  const [stationFilter, setStationFilter] = useState<number | "">("")
  const [fuelFilter, setFuelFilter] = useState<number | "">("")
  const [typeFilter, setTypeFilter] = useState<DipNormalizedType | "all">("all")
  const [statusFilter, setStatusFilter] = useState<DipHealthStatus | "all">("all")
  const [focusedTankKey, setFocusedTankKey] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [sortKey, setSortKey] = useState<SortKey>("created_at")
  const [sortAsc, setSortAsc] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const rowsPerPage = 15

  // Modals
  const [showFormModal, setShowFormModal] = useState(false)
  const [editingRecord, setEditingRecord] = useState<EnrichedDipRecord | null>(null)
  const [prefillTank, setPrefillTank] = useState<{
    stationId?: number
    fuelTypeId?: number
    tankId?: number | null
    readingType?: DipNormalizedType
  }>({})
  const [inspectRecord, setInspectRecord] = useState<EnrichedDipRecord | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<EnrichedDipRecord | null>(null)

  const fetchData = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true)
    else setLoading(true)

    try {
      if (!isSupabaseConfigured() || !supabase) {
        toast.error("Database Error", "Supabase connection is not configured")
        return
      }

      const [
        dipRes,
        stRes,
        ftRes,
        pumpsRes,
        shiftsRes,
        refillsRes,
        salesRes,
        usersRes,
        fpRes,
        sessionRes,
      ] = await Promise.all([
        supabase
          .from("dip_readings")
          .select(
            "*, station:stations(station_name, station_code), fuel_type:fuel_types(fuel_name, color_code, price_per_liter)"
          )
          .order("created_at", { ascending: false })
          .limit(1000),
        supabase
          .from("stations")
          .select("station_id, station_name, station_code, is_active")
          .eq("is_active", true)
          .order("station_name"),
        supabase
          .from("fuel_types")
          .select("fuel_type_id, fuel_name, color_code, price_per_liter, is_active")
          .eq("is_active", true)
          .order("fuel_name"),
        supabase
          .from("pumps")
          .select("pump_id, pump_name, station_id, fuel_type_id, is_active")
          .order("pump_name"),
        supabase
          .from("pump_shifts")
          .select(
            "pump_shift_id, pump_id, station_id, opening_reading, closing_reading, opening_time, closing_time, closing_dipstick_reading, closing_cash_float, opening_sales_amount, total_sales, total_liters, fuel_price_per_liter, is_closed, pump:pumps(fuel_type_id, fuel_type:fuel_types(fuel_type_id, fuel_name, price_per_liter))"
          )
          .order("opening_time", { ascending: false })
          .limit(600),
        supabase
          .from("fuel_refills")
          .select(
            "refill_id, refill_code, station_id, fuel_type_id, pump_id, supplier_name, quantity_liters, cost_per_liter, total_cost, notes, delivery_date, created_at"
          )
          .order("delivery_date", { ascending: false })
          .limit(800),
        supabase
          .from("sales")
          .select(
            "sale_id, station_id, fuel_type_id, pump_id, liters_sold, amount, total_amount, price_per_liter, transaction_status, created_at"
          )
          .order("created_at", { ascending: false })
          .limit(5000),
        supabase.from("users_new").select("user_id, full_name, username").limit(300),
        supabase
          .from("fuel_prices")
          .select("fuel_type, price, effective_date, station_id")
          .order("effective_date", { ascending: false })
          .limit(200),
        fetch("/api/session", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ])

      if (dipRes.error) throw dipRes.error
      if (stRes.error) throw stRes.error
      if (ftRes.error) throw ftRes.error

      type RawDipQueryRow = Omit<DipRawRow, "station" | "fuel_type"> & {
        station?: DipRawRow["station"] | Array<NonNullable<DipRawRow["station"]>>
        fuel_type?: DipRawRow["fuel_type"] | Array<NonNullable<DipRawRow["fuel_type"]>>
      }
      type RawShiftQueryRow = Omit<ClosedShiftBaselineSource, "pump"> & {
        pump?:
          | (Omit<NonNullable<ClosedShiftBaselineSource["pump"]>, "fuel_type"> & {
              fuel_type?:
                | NonNullable<ClosedShiftBaselineSource["pump"]>["fuel_type"]
                | Array<NonNullable<NonNullable<ClosedShiftBaselineSource["pump"]>["fuel_type"]>>
            })
          | Array<
              Omit<NonNullable<ClosedShiftBaselineSource["pump"]>, "fuel_type"> & {
                fuel_type?:
                  | NonNullable<ClosedShiftBaselineSource["pump"]>["fuel_type"]
                  | Array<NonNullable<NonNullable<ClosedShiftBaselineSource["pump"]>["fuel_type"]>>
              }
            >
      }

      const normalizedDips: DipRawRow[] = ((dipRes.data || []) as RawDipQueryRow[]).map((row) => ({
        ...row,
        station: Array.isArray(row.station) ? row.station[0] || null : row.station ?? null,
        fuel_type: Array.isArray(row.fuel_type) ? row.fuel_type[0] || null : row.fuel_type ?? null,
      }))

      const normalizedShifts: ClosedShiftBaselineSource[] = ((shiftsRes.data || []) as RawShiftQueryRow[]).map((sh) => {
        const pumpObj = Array.isArray(sh.pump) ? sh.pump[0] : sh.pump
        return {
          ...sh,
          pump: pumpObj
            ? {
                ...pumpObj,
                fuel_type: Array.isArray(pumpObj.fuel_type)
                  ? pumpObj.fuel_type[0]
                  : pumpObj.fuel_type,
              }
            : undefined,
        }
      })

      const stLoaded = (stRes.data || []) as DipStation[]
      const ftLoaded = (ftRes.data || []) as DipFuelType[]
      const pumpLoaded = (pumpsRes.data || []) as DipPumpRow[]
      setRawDips(normalizedDips)
      setStations(stLoaded)
      setFuelTypes(ftLoaded)
      setPumps(pumpLoaded)
      setPumpShifts(normalizedShifts)
      setRefills((refillsRes.data || []) as DipRefillRow[])
      setSales((salesRes.data || []) as TankSaleRow[])
      setUsers(!usersRes.error && usersRes.data ? (usersRes.data as DipUserRow[]) : [])
      setFuelPrices(!fpRes.error && fpRes.data ? (fpRes.data as DipFuelPriceRow[]) : [])

      const loadedTanks = await loadUndergroundTanks({
        stations: stLoaded,
        pumps: pumpLoaded,
        fuelTypes: ftLoaded,
      })
      setUndergroundTanks(loadedTanks.tanks)

      if (sessionRes?.authenticated && sessionRes?.user?.id) {
        setCurrentUserId(Number(sessionRes.user.id) || null)
      }
      setLastSyncedAt(new Date())
    } catch (err) {
      console.error("Failed loading live dip readings:", err)
      toast.error("Sync Failed", getErrorMessage(err, "Could not load dip readings from database"))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    fetchData(false)
  }, [fetchData])

  // Enrich all dip records with live price, interval inflows/outflows, and exact book variance per Tank
  const enrichedDips = useMemo(
    () =>
      buildEnrichedDipRecords({
        dipReadings: rawDips,
        stations,
        fuelTypes,
        fuelPrices,
        refills,
        sales,
        users,
        undergroundTanks,
        pumps,
      }),
    [rawDips, stations, fuelTypes, fuelPrices, refills, sales, users, undergroundTanks, pumps]
  )

  // Live underground tank inventory summaries via shared computeStartShiftBaseline anchor engine
  const allTankSummaries = useMemo(
    () =>
      buildLiveTankSummaries({
        stations,
        fuelTypes,
        fuelPrices,
        pumps,
        pumpShifts,
        dipReadings: rawDips,
        enrichedDips,
        refills,
        sales,
        undergroundTanks,
      }),
    [stations, fuelTypes, fuelPrices, pumps, pumpShifts, rawDips, enrichedDips, refills, sales, undergroundTanks]
  )

  const filteredTanks = useMemo(() => {
    return allTankSummaries.filter((t) => {
      if (stationFilter !== "" && t.stationId !== Number(stationFilter)) return false
      if (fuelFilter !== "" && t.fuelTypeId !== Number(fuelFilter)) return false
      return true
    })
  }, [allTankSummaries, stationFilter, fuelFilter])

  // Date-scoped dips & analytics
  const dateScopedDips = useMemo(() => {
    const now = Date.now()
    const cutoff =
      dateWindow === "7d"
        ? now - 7 * 86400_000
        : dateWindow === "30d"
        ? now - 30 * 86400_000
        : dateWindow === "90d"
        ? now - 90 * 86400_000
        : 0

    return enrichedDips.filter((d) => {
      if (stationFilter !== "" && d.station_id !== Number(stationFilter)) return false
      if (fuelFilter !== "" && d.fuel_type_id !== Number(fuelFilter)) return false
      if (focusedTankKey) {
        const recordKey = d.tankKey || `${d.station_id}-${d.fuel_type_id}`
        if (recordKey !== focusedTankKey) return false
      }
      if (cutoff > 0 && new Date(d.created_at).getTime() < cutoff) return false
      return true
    })
  }, [enrichedDips, dateWindow, stationFilter, fuelFilter, focusedTankKey])

  const filteredAndSortedDips = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const list = dateScopedDips.filter((d) => {
      if (typeFilter !== "all" && d.normalizedType !== typeFilter) return false
      if (statusFilter !== "all" && d.varianceStatus !== statusFilter) return false
      if (!q) return true
      return (
        d.stationName.toLowerCase().includes(q) ||
        d.fuelName.toLowerCase().includes(q) ||
        d.recordedByName.toLowerCase().includes(q) ||
        d.cleanNotes.toLowerCase().includes(q) ||
        String(d.dip_reading_id).includes(q)
      )
    })

    return [...list].sort((a, b) => {
      let cmp = 0
      switch (sortKey) {
        case "station":
          cmp = a.stationName.localeCompare(b.stationName)
          break
        case "fuel":
          cmp = a.fuelName.localeCompare(b.fuelName)
          break
        case "reading":
          cmp = a.reading_liters - b.reading_liters
          break
        case "value":
          cmp = a.valuationKes - b.valuationKes
          break
        case "variance":
          cmp = (a.varianceLiters ?? 0) - (b.varianceLiters ?? 0)
          break
        case "type":
          cmp = a.normalizedType.localeCompare(b.normalizedType)
          break
        default:
          cmp = new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      }
      return sortAsc ? cmp : -cmp
    })
  }, [dateScopedDips, searchQuery, typeFilter, statusFilter, sortKey, sortAsc])

  const totalPages = Math.max(1, Math.ceil(filteredAndSortedDips.length / rowsPerPage))
  const paginatedDips = useMemo(() => {
    const start = (currentPage - 1) * rowsPerPage
    return filteredAndSortedDips.slice(start, start + rowsPerPage)
  }, [filteredAndSortedDips, currentPage])

  // Daily chart series matching station & fuel filters
  const dailyChartSeries = useMemo(() => {
    const focusedUt =
      focusedTankKey && focusedTankKey.startsWith("tank-")
        ? undergroundTanks.find((t) => `tank-${t.tankId}` === focusedTankKey) || null
        : null
    const scopedRefills = refills.filter((r) => {
      if (stationFilter !== "" && r.station_id !== Number(stationFilter)) return false
      if (fuelFilter !== "" && r.fuel_type_id !== Number(fuelFilter)) return false
      if (focusedUt) {
        const rt = resolveTankForRefill(r, undergroundTanks)
        if (rt?.tankId !== focusedUt.tankId) return false
      } else if (focusedTankKey && `${r.station_id}-${r.fuel_type_id}` !== focusedTankKey) {
        return false
      }
      return true
    })
    const scopedSales = sales.filter((s) => {
      if (stationFilter !== "" && s.station_id !== Number(stationFilter)) return false
      if (fuelFilter !== "" && s.fuel_type_id !== Number(fuelFilter)) return false
      if (focusedUt) {
        const stTk = resolveTankForPump(undergroundTanks, s.pump_id, s.station_id, s.fuel_type_id)
        if (stTk?.tankId !== focusedUt.tankId) return false
      } else if (focusedTankKey && `${s.station_id}-${s.fuel_type_id}` !== focusedTankKey) {
        return false
      }
      return true
    })
    return buildDailyDipChartSeries({
      dips: dateScopedDips,
      refills: scopedRefills,
      sales: scopedSales,
      daysLimit: dateWindow === "7d" ? 7 : 14,
    })
  }, [dateScopedDips, refills, sales, stationFilter, fuelFilter, focusedTankKey, dateWindow, undergroundTanks])

  // Top KPI Hero summary metrics (live DB computed)
  const kpis = useMemo(() => {
    const totalBookLiters = filteredTanks.reduce((s, t) => s + t.currentBookStock, 0)
    const totalBookValue = filteredTanks.reduce((s, t) => s + t.stockValueKes, 0)
    const refillsSinceDip = filteredTanks.reduce((s, t) => s + t.refillsSinceAnchor, 0)
    const salesSinceDip = filteredTanks.reduce((s, t) => s + t.salesSinceAnchor, 0)
    const alertTanks = filteredTanks.filter((t) => t.healthTier !== "healthy").length

    const calibratedDips = dateScopedDips.filter((d) => d.varianceLiters !== null)
    const netVarianceLiters = calibratedDips.reduce((s, d) => s + (d.varianceLiters || 0), 0)
    const alertVarianceCount = dateScopedDips.filter((d) => d.varianceStatus === "alert").length

    const stockTrend = dailyChartSeries.map((pt) => pt.latestDipLiters || pt.salesLiters)
    const refillTrend = dailyChartSeries.map((pt) => pt.refillsLiters)
    const salesTrend = dailyChartSeries.map((pt) => pt.salesLiters)
    const varianceTrend = dailyChartSeries.map((pt) => Math.abs(pt.netVarianceLiters))

    return {
      totalBookLiters,
      totalBookValue,
      refillsSinceDip,
      salesSinceDip,
      alertTanks,
      netVarianceLiters,
      alertVarianceCount,
      stockTrend,
      refillTrend,
      salesTrend,
      varianceTrend,
    }
  }, [filteredTanks, dateScopedDips, dailyChartSeries])

  // CRUD Handlers against live Supabase dip_readings table
  const handleSaveDip = async (payload: {
    dip_reading_id?: number
    station_id: number
    fuel_type_id: number
    reading_liters: number
    reading_type: DipNormalizedType
    notes: string | null
    tank_id?: number | null
    dip_mm?: number | null
    water_mm?: number | null
    water_liters?: number | null
    net_fuel_liters?: number | null
    temperature_c?: number | null
    epra_variance_pct?: number | null
    epra_alert?: boolean
    water_alert?: boolean
  }) => {
    if (!supabase) throw new Error("Supabase not configured")
    const engFields = {
      tank_id: payload.tank_id ?? null,
      dip_mm: payload.dip_mm ?? null,
      water_mm: payload.water_mm ?? null,
      water_liters: payload.water_liters ?? null,
      net_fuel_liters: payload.net_fuel_liters ?? payload.reading_liters,
      temperature_c: payload.temperature_c ?? null,
      epra_variance_pct: payload.epra_variance_pct ?? null,
      epra_alert: Boolean(payload.epra_alert),
      water_alert: Boolean(payload.water_alert),
    }

    if (payload.dip_reading_id) {
      let { error } = await supabase
        .from("dip_readings")
        .update({
          station_id: payload.station_id,
          fuel_type_id: payload.fuel_type_id,
          reading_liters: payload.reading_liters,
          reading_type: payload.reading_type,
          notes: payload.notes,
          ...engFields,
        })
        .eq("dip_reading_id", payload.dip_reading_id)
      if (error && (error.message || "").toLowerCase().includes("column")) {
        const retry = await supabase
          .from("dip_readings")
          .update({
            station_id: payload.station_id,
            fuel_type_id: payload.fuel_type_id,
            reading_liters: payload.reading_liters,
            reading_type: payload.reading_type,
            notes: payload.notes,
          })
          .eq("dip_reading_id", payload.dip_reading_id)
        error = retry.error
      }
      if (error) throw error
      toast.success("Dip Updated", `Updated calibration #${payload.dip_reading_id} to ${payload.reading_liters.toLocaleString()} L`)
    } else {
      let { error } = await supabase.from("dip_readings").insert([
        {
          station_id: payload.station_id,
          fuel_type_id: payload.fuel_type_id,
          reading_liters: payload.reading_liters,
          reading_type: payload.reading_type,
          recorded_by: currentUserId,
          notes: payload.notes,
          ...engFields,
        },
      ])
      if (error && (error.message || "").toLowerCase().includes("column")) {
        const retry = await supabase.from("dip_readings").insert([
          {
            station_id: payload.station_id,
            fuel_type_id: payload.fuel_type_id,
            reading_liters: payload.reading_liters,
            reading_type: payload.reading_type,
            recorded_by: currentUserId,
            notes: payload.notes,
          },
        ])
        error = retry.error
      }
      if (error) throw error
      toast.success("Dip Recorded", `Saved physical reading: ${payload.reading_liters.toLocaleString()} L`)
    }

    const { logAuditEvent } = await import("@/lib/audit-log")
    logAuditEvent({
      station_id: payload.station_id,
      action: payload.dip_reading_id ? "DIP_UPDATED" : "DIP_RECORDED",
      entity_type: "dip_readings",
      entity_id: payload.dip_reading_id ?? payload.tank_id ?? null,
      summary: `Dip ${payload.reading_liters} L${payload.dip_mm ? ` (${payload.dip_mm}mm)` : ""}${payload.epra_alert ? " [EPRA LOSS ALERT]" : ""}${payload.water_alert ? " [WATER ALERT]" : ""}`,
      after_data: payload as unknown as Record<string, unknown>,
    })
    await fetchData(true)
  }

  const handleDeleteDip = async () => {
    if (!deleteTarget || !supabase) return
    const { error } = await supabase
      .from("dip_readings")
      .delete()
      .eq("dip_reading_id", deleteTarget.dip_reading_id)
    if (error) {
      toast.error("Delete Failed", getErrorMessage(error, "Could not delete dip reading"))
      return
    }
    toast.success("Deleted", `Removed dip reading #${deleteTarget.dip_reading_id}`)
    setDeleteTarget(null)
    await fetchData(true)
  }

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((v) => !v)
    else {
      setSortKey(key)
      setSortAsc(key === "station" || key === "fuel")
    }
  }

  const openQuickDip = (
    stationId?: number,
    fuelTypeId?: number,
    tankId?: number | null,
    readingType?: DipNormalizedType
  ) => {
    setEditingRecord(null)
    setPrefillTank({ stationId, fuelTypeId, tankId, readingType })
    setShowFormModal(true)
  }

  const toggleFocusTank = (tankKey: string) => {
    setFocusedTankKey((prev) => (prev === tankKey ? null : tankKey))
    setCurrentPage(1)
  }

  const handleExportExcel = async () => {
    if (filteredAndSortedDips.length === 0) {
      toast.error("No Records", "No dip readings match active filters")
      return
    }
    setExportingExcel(true)
    try {
      const stationLabel =
        stationFilter !== ""
          ? stations.find((s) => s.station_id === Number(stationFilter))?.station_name || "Station"
          : "All Stations"
      await exportStyledExcel({
        reportTitle: `Underground Tank Dip Readings & Calibration Report`,
        reportSubtitle: `Schema: ${activeDbSchema} · Scope: ${stationLabel} · Date Window: ${dateWindow.toUpperCase()}`,
        fileName: `alpha-energy-dip-readings-${new Date().toISOString().slice(0, 10)}.xlsx`,
        accentColorHex: "059669",
        summaryItems: [
          { label: "Total Book Stock", value: `${Math.round(kpis.totalBookLiters).toLocaleString()} L` },
          { label: "Live Valuation", value: formatCurrency(kpis.totalBookValue) },
          { label: "Dip Records", value: String(filteredAndSortedDips.length) },
          {
            label: "Net Variance",
            value: `${kpis.netVarianceLiters >= 0 ? "+" : ""}${kpis.netVarianceLiters.toFixed(2)} L`,
          },
        ],
        columns: [
          { header: "Dip ID", key: "id", width: 10, type: "number", align: "center" },
          { header: "Timestamp", key: "timestamp", width: 22, type: "text" },
          { header: "Station", key: "station", width: 24, type: "text" },
          { header: "Fuel Grade", key: "fuel", width: 18, type: "text" },
          { header: "Check Type", key: "type", width: 18, type: "text" },
          { header: "Physical Dip (L)", key: "reading", width: 18, type: "liters", align: "right" },
          { header: "Expected Book (L)", key: "expected", width: 18, type: "liters", align: "right" },
          { header: "Variance (L)", key: "variance", width: 16, type: "number", align: "right" },
          { header: "Stock Value", key: "value", width: 20, type: "currency", align: "right" },
          { header: "Recorded By", key: "recorder", width: 20, type: "text" },
          { header: "Notes", key: "notes", width: 32, type: "text" },
        ],
        rows: filteredAndSortedDips.map((d) => ({
          id: d.dip_reading_id,
          timestamp: formatDateTime(d.created_at),
          station: d.stationName,
          fuel: d.fuelName,
          type: DIP_TYPE_META[d.normalizedType].shortLabel,
          reading: d.reading_liters,
          expected: d.expectedBookBeforeDip ?? null,
          variance: d.varianceLiters ?? null,
          value: d.valuationKes,
          recorder: d.recordedByName,
          notes: d.cleanNotes || "—",
        })),
        totalsRow: {
          station: `TOTAL (${filteredAndSortedDips.length} records)`,
          variance: Number(kpis.netVarianceLiters.toFixed(2)),
          value: kpis.totalBookValue,
        },
      })
      toast.success("Excel Exported", `${filteredAndSortedDips.length} calibrated dip rows saved`)
    } catch (err) {
      toast.error("Export Error", getErrorMessage(err, "Could not generate Excel workbook"))
    } finally {
      setExportingExcel(false)
    }
  }

  const handleExportCsv = () => {
    if (filteredAndSortedDips.length === 0) {
      toast.error("No Records", "No dip readings match active filters")
      return
    }
    const headers = [
      "Dip_ID",
      "Timestamp",
      "Station",
      "Fuel_Grade",
      "Type",
      "Physical_Dip_L",
      "Expected_Book_L",
      "Variance_L",
      "Price_Per_L",
      "Stock_Value_KES",
      "Recorded_By",
      "Notes",
    ]
    const csvRows = [
      headers.join(","),
      ...filteredAndSortedDips.map((d) =>
        [
          d.dip_reading_id,
          `"${formatDateTime(d.created_at)}"`,
          `"${d.stationName}"`,
          `"${d.fuelName}"`,
          `"${DIP_TYPE_META[d.normalizedType].shortLabel}"`,
          d.reading_liters.toFixed(2),
          d.expectedBookBeforeDip !== null ? d.expectedBookBeforeDip.toFixed(2) : "",
          d.varianceLiters !== null ? d.varianceLiters.toFixed(2) : "",
          d.livePricePerLiter,
          d.valuationKes.toFixed(2),
          `"${d.recordedByName}"`,
          `"${(d.cleanNotes || "").replace(/"/g, '""')}"`,
        ].join(",")
      ),
    ]
    const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `alpha-energy-dip-readings-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
    toast.success("CSV Downloaded", `${filteredAndSortedDips.length} rows exported`)
  }

  return (
    <DashboardLayout>
      <div className="space-y-4 sm:space-y-5">
        {/* 1. FROSTED EXECUTIVE COMMAND HEADER */}
        <div className="bg-white/95 backdrop-blur-xl border border-white rounded-[24px] p-4 sm:p-5 shadow-[0_6px_28px_rgba(15,40,90,0.07)] space-y-3.5 no-print">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className="w-12 h-12 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-[0_8px_22px_rgba(5,150,105,0.28)]"
                style={{ background: "linear-gradient(135deg, #042f2e 0%, #059669 50%, #1d4ed8 100%)" }}
              >
                <Gauge className="w-6 h-6 text-emerald-200" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                    Tank Dipstick &amp; Live Stock Command Center
                  </h1>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    DB Live ({activeDbSchema})
                  </span>
                  {lastSyncedAt && (
                    <span className="hidden md:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold bg-slate-100 text-slate-600">
                      Synced {lastSyncedAt.toLocaleTimeString("en-KE", { timeStyle: "short" })}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 truncate mt-0.5">
                  Real-time underground tank calibration, book-vs-physical stick variance, tanker inflows &amp; daily burn cover
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="bg-[#f1f6fd] p-1 rounded-2xl border border-slate-200/80 flex items-center gap-1">
                {([
                  { id: "split", label: "Split", icon: Layers },
                  { id: "tanks", label: "Tanks", icon: LayoutGrid },
                  { id: "grid", label: "Ledger", icon: Table2 },
                ] as const).map((opt) => {
                  const VIcon = opt.icon
                  const active = viewMode === opt.id
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setViewMode(opt.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all inline-flex items-center gap-1.5 ${
                        active
                          ? "bg-gradient-to-r from-emerald-600 to-blue-600 text-white shadow-sm"
                          : "text-slate-600 hover:text-slate-900 hover:bg-white/75"
                      }`}
                    >
                      <VIcon className="w-3.5 h-3.5" />
                      <span>{opt.label}</span>
                    </button>
                  )
                })}
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={handleExportExcel}
                loading={exportingExcel}
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" /> Excel
              </Button>
              <Button variant="outline" size="sm" onClick={handleExportCsv} className="hidden sm:inline-flex">
                <Download className="w-3.5 h-3.5 text-slate-600" /> CSV
              </Button>
              <Button variant="outline" size="sm" onClick={() => window.print()} className="hidden md:inline-flex">
                <Printer className="w-3.5 h-3.5 text-slate-600" /> Print
              </Button>
              <Button variant="outline" size="sm" onClick={() => fetchData(true)} loading={refreshing}>
                <RefreshCw className="w-3.5 h-3.5" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  openQuickDip(
                    stationFilter !== "" ? Number(stationFilter) : undefined,
                    fuelFilter !== "" ? Number(fuelFilter) : undefined,
                    undefined,
                    "shift_open"
                  )
                }
                className="border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100 font-bold"
              >
                Opening Dip
              </Button>
              <Button
                variant="aurora"
                size="sm"
                onClick={() =>
                  openQuickDip(
                    stationFilter !== "" ? Number(stationFilter) : undefined,
                    fuelFilter !== "" ? Number(fuelFilter) : undefined,
                    undefined,
                    "shift_close"
                  )
                }
              >
                <Plus className="w-4 h-4" /> Closing Dip
              </Button>
            </div>
          </div>

          {/* Filter Strip: Date Window + Station + Fuel + Context + Search + Cross-Links */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 pt-2.5 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-1.5">
              {([
                { id: "7d", label: "7 Days" },
                { id: "30d", label: "30 Days" },
                { id: "90d", label: "90 Days" },
                { id: "all", label: "All Time" },
              ] as const).map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => {
                    setDateWindow(w.id)
                    setCurrentPage(1)
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition border ${
                    dateWindow === w.id
                      ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                      : "bg-[#f8faff] text-slate-600 border-slate-200 hover:border-blue-300"
                  }`}
                >
                  {w.label}
                </button>
              ))}

              <select
                value={stationFilter}
                onChange={(e) => {
                  setStationFilter(e.target.value === "" ? "" : Number(e.target.value))
                  setFocusedTankKey(null)
                  setCurrentPage(1)
                }}
                className="px-3 py-1.5 rounded-full text-xs font-semibold bg-[#f5f8fd] text-slate-700 border border-slate-200 outline-none focus:border-blue-400 cursor-pointer"
              >
                <option value="">All Stations ({stations.length})</option>
                {stations.map((s) => (
                  <option key={s.station_id} value={s.station_id}>
                    {s.station_name}
                  </option>
                ))}
              </select>

              <select
                value={fuelFilter}
                onChange={(e) => {
                  setFuelFilter(e.target.value === "" ? "" : Number(e.target.value))
                  setFocusedTankKey(null)
                  setCurrentPage(1)
                }}
                className="px-3 py-1.5 rounded-full text-xs font-semibold bg-[#f5f8fd] text-slate-700 border border-slate-200 outline-none focus:border-blue-400 cursor-pointer"
              >
                <option value="">All Fuel Grades</option>
                {fuelTypes.map((ft) => (
                  <option key={ft.fuel_type_id} value={ft.fuel_type_id}>
                    {ft.fuel_name}
                  </option>
                ))}
              </select>

              <select
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value as DipNormalizedType | "all")
                  setCurrentPage(1)
                }}
                className="px-3 py-1.5 rounded-full text-xs font-semibold bg-[#f5f8fd] text-slate-700 border border-slate-200 outline-none focus:border-blue-400 cursor-pointer"
              >
                <option value="all">All Calibration Types</option>
                {(Object.keys(DIP_TYPE_META) as DipNormalizedType[]).map((t) => (
                  <option key={t} value={t}>
                    {DIP_TYPE_META[t].label}
                  </option>
                ))}
              </select>

              <Link
                href="/dashboard/tanks"
                className="px-2.5 py-1.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200 hover:bg-indigo-100 transition inline-flex items-center gap-1"
              >
                Underground Tanks
              </Link>
              <Link
                href="/dashboard/refills"
                className="px-2.5 py-1.5 rounded-full text-[11px] font-bold bg-teal-50 text-teal-700 border border-teal-200 hover:bg-teal-100 transition inline-flex items-center gap-1"
              >
                <Truck className="w-3 h-3" /> Refills
              </Link>
              <Link
                href="/dashboard/stock-tracking"
                className="px-2.5 py-1.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition inline-flex items-center gap-1"
              >
                <Activity className="w-3 h-3" /> Stock Audit
              </Link>
            </div>

            <div className="relative w-full xl:w-72 flex-shrink-0">
              <Search className="w-4 h-4 text-emerald-600 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setCurrentPage(1)
                }}
                placeholder="Search station, fuel, staff or note..."
                className="w-full pl-10 pr-4 py-2 rounded-full border border-slate-200/90 bg-[#f5f8fd] text-xs sm:text-sm font-medium text-slate-800 placeholder-slate-400 focus:bg-white focus:border-blue-400 outline-none transition"
              />
            </div>
          </div>

          {focusedTankKey && (
            <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-800">
              <span className="font-semibold">
                Showing calibration logs scoped to selected tank card
              </span>
              <button
                type="button"
                onClick={() => setFocusedTankKey(null)}
                className="font-bold text-blue-700 hover:underline"
              >
                Clear Tank Focus
              </button>
            </div>
          )}
        </div>

        {/* 2. 4x 3D GLOWING ORB KPI HERO CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <UltraHeroCard
            variant="emerald"
            icon={<Droplet className="w-4 h-4" />}
            value={`${Math.round(kpis.totalBookLiters).toLocaleString()} L`}
            label="Live Book Fuel Stock"
            badge={`${filteredTanks.length} Tanks`}
            sublabel={`Asset value: ${fmtCompactKes(kpis.totalBookValue)}`}
            trendSeries={kpis.stockTrend}
            onClick={() => setViewMode("tanks")}
          />
          <UltraHeroCard
            variant="cyan"
            icon={<Truck className="w-4 h-4" />}
            value={`+${Math.round(kpis.refillsSinceDip).toLocaleString()} L`}
            label="Refills Since Anchor"
            badge="Tanker Inflow"
            sublabel={`Delivered after last dip/shift`}
            trendSeries={kpis.refillTrend}
          />
          <UltraHeroCard
            variant="blue"
            icon={<Fuel className="w-4 h-4" />}
            value={`−${Math.round(kpis.salesSinceDip).toLocaleString()} L`}
            label="Dispensed Since Anchor"
            badge="Live POS Outflow"
            sublabel="Deducted automatically from tank book"
            trendSeries={kpis.salesTrend}
          />
          <UltraHeroCard
            variant={kpis.alertVarianceCount > 0 || kpis.alertTanks > 0 ? "rose" : "amber"}
            icon={
              kpis.alertVarianceCount > 0 ? (
                <AlertTriangle className="w-4 h-4" />
              ) : (
                <Gauge className="w-4 h-4" />
              )
            }
            value={`${kpis.netVarianceLiters >= 0 ? "+" : ""}${kpis.netVarianceLiters.toFixed(1)} L`}
            label="Cumulative Calibration Var"
            badge={
              kpis.alertVarianceCount > 0
                ? `${kpis.alertVarianceCount} Alert${kpis.alertVarianceCount > 1 ? "s" : ""}`
                : `${dateScopedDips.length} Checks`
            }
            sublabel={
              kpis.alertTanks > 0
                ? `${kpis.alertTanks} low/critical tank level(s)`
                : "Click to inspect variance rows"
            }
            trendSeries={kpis.varianceTrend}
            onClick={() => setStatusFilter(kpis.alertVarianceCount > 0 ? "alert" : "all")}
          />
        </div>

        {/* 3. MAIN CONTENT */}
        {loading ? (
          <div className="bg-white/95 rounded-[24px] border border-white p-14 flex flex-col items-center justify-center gap-3 shadow-sm">
            <Loader2 className="w-8 h-8 text-emerald-600 animate-spin" />
            <p className="text-sm font-semibold text-slate-600">
              Synchronizing live dip_readings, tank refills, shifts &amp; sales from {activeDbSchema}...
            </p>
          </div>
        ) : (
          <>
            {/* Analytics Strip (Chart + Fuel Grade Stock Composition) */}
            <DipAnalyticsStrip
              chartSeries={dailyChartSeries}
              tanks={filteredTanks}
              records={dateScopedDips}
              activeStatusFilter={statusFilter}
              onSelectStatusFilter={(s) => {
                setStatusFilter(s)
                setCurrentPage(1)
              }}
            />

            {/* LIVE UNDERGROUND TANK GAUGE BENTO GRID */}
            {(viewMode === "split" || viewMode === "tanks") && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <div>
                    <h2 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-emerald-600" />
                      Live Underground Tank Gauges &amp; Book Anchors
                    </h2>
                    <p className="text-xs text-slate-500">
                      Real-time book balance = Latest Anchor (Dipstick / Shift Close) + Deliveries − POS Fuel Sales
                    </p>
                  </div>
                  <span className="text-xs font-bold text-slate-500">
                    {filteredTanks.length} active tank line{filteredTanks.length === 1 ? "" : "s"}
                  </span>
                </div>

                {filteredTanks.length === 0 ? (
                  <div className="bg-white/95 rounded-[24px] border border-white p-10 text-center space-y-3 shadow-sm">
                    <Gauge className="w-12 h-12 mx-auto text-slate-300" />
                    <div>
                      <p className="text-sm font-bold text-slate-700">No active tank telemetry found yet</p>
                      <p className="text-xs text-slate-500 mt-1">
                        Record your first tank dipstick reading to initialize live underground stock tracking.
                      </p>
                    </div>
                    <Button variant="aurora" size="sm" onClick={() => openQuickDip()}>
                      <Plus className="w-4 h-4" /> Record Opening Tank Dip
                    </Button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {filteredTanks.map((tank) => (
                      <UltraTankGaugeCard
                        key={tank.key}
                        tank={tank}
                        isFocused={focusedTankKey === tank.key}
                        onQuickDip={openQuickDip}
                        onFocusTank={toggleFocusTank}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* DIP CALIBRATION LEDGER DATAGRID */}
            {(viewMode === "split" || viewMode === "grid") && (
              <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_28px_rgba(15,40,95,0.06)] overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
                      <BarChart3 className="w-4 h-4 text-blue-600" />
                      Dipstick Calibration &amp; Variance Ledger
                    </h2>
                    <p className="text-xs text-slate-500">
                      Every physical stick check compared sequentially against deliveries and forecourt sales
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                    <span>
                      Showing {paginatedDips.length} of {filteredAndSortedDips.length} records
                    </span>
                  </div>
                </div>

                {filteredAndSortedDips.length === 0 ? (
                  <div className="p-12 text-center space-y-2.5">
                    <Gauge className="w-10 h-10 mx-auto text-slate-300" />
                    <p className="text-sm font-bold text-slate-700">No dip readings match active filters</p>
                    <p className="text-xs text-slate-400">
                      Adjust the date range, station filter, or log a fresh tank calibration reading.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[980px] text-left border-collapse">
                      <thead>
                        <tr className="bg-[#f4f8ff] border-b border-slate-200/80 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                          <th className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => handleSort("created_at")}
                              className="inline-flex items-center gap-1 hover:text-slate-800"
                            >
                              Date &amp; Time <ArrowUpDown className="w-3 h-3" />
                            </button>
                          </th>
                          <th className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => handleSort("station")}
                              className="inline-flex items-center gap-1 hover:text-slate-800"
                            >
                              Station <ArrowUpDown className="w-3 h-3" />
                            </button>
                          </th>
                          <th className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => handleSort("fuel")}
                              className="inline-flex items-center gap-1 hover:text-slate-800"
                            >
                              Fuel Grade <ArrowUpDown className="w-3 h-3" />
                            </button>
                          </th>
                          <th className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleSort("reading")}
                              className="inline-flex items-center gap-1 ml-auto hover:text-slate-800"
                            >
                              Physical Dip <ArrowUpDown className="w-3 h-3" />
                            </button>
                          </th>
                          <th className="py-3 px-4 text-right">Book Expected</th>
                          <th className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleSort("variance")}
                              className="inline-flex items-center gap-1 ml-auto hover:text-slate-800"
                            >
                              Variance <ArrowUpDown className="w-3 h-3" />
                            </button>
                          </th>
                          <th className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleSort("value")}
                              className="inline-flex items-center gap-1 ml-auto hover:text-slate-800"
                            >
                              Stock Value <ArrowUpDown className="w-3 h-3" />
                            </button>
                          </th>
                          <th className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => handleSort("type")}
                              className="inline-flex items-center gap-1 hover:text-slate-800"
                            >
                              Type &amp; Staff <ArrowUpDown className="w-3 h-3" />
                            </button>
                          </th>
                          <th className="py-3 px-4 text-right no-print">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {paginatedDips.map((d) => {
                          const vStyle = VARIANCE_STATUS_STYLES[d.varianceStatus]
                          const tMeta = DIP_TYPE_META[d.normalizedType]
                          return (
                            <tr key={d.dip_reading_id} className={`transition-colors ${vStyle.rowCls}`}>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <p className="font-bold text-slate-800">
                                  {new Date(d.created_at).toLocaleDateString("en-KE", { dateStyle: "medium" })}
                                </p>
                                <p className="text-[10.5px] text-slate-400">
                                  {new Date(d.created_at).toLocaleTimeString("en-KE", { timeStyle: "short" })} · #
                                  {d.dip_reading_id}
                                </p>
                              </td>

                              <td className="py-3 px-4">
                                <p className="font-bold text-slate-900">
                                  {d.tankName || d.stationName}
                                </p>
                                {d.tankName ? (
                                  <p className="text-[10.5px] font-medium text-slate-500">{d.stationName}</p>
                                ) : d.stationCode ? (
                                  <p className="text-[10.5px] font-mono text-slate-400">{d.stationCode}</p>
                                ) : null}
                              </td>

                              <td className="py-3 px-4 whitespace-nowrap">
                                <span
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border"
                                  style={{
                                    backgroundColor: `${d.colorCode}15`,
                                    borderColor: `${d.colorCode}40`,
                                    color: d.colorCode,
                                  }}
                                >
                                  <span
                                    className="w-1.5 h-1.5 rounded-full"
                                    style={{ backgroundColor: d.colorCode }}
                                  />
                                  {d.fuelName}
                                </span>
                                {d.livePricePerLiter > 0 && (
                                  <p className="text-[10px] font-mono text-slate-400 mt-0.5 pl-1">
                                    {formatExactPrice(d.livePricePerLiter)}/L
                                  </p>
                                )}
                              </td>

                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <p className="font-mono font-black text-sm text-emerald-700">
                                  {d.reading_liters.toLocaleString("en-KE", { maximumFractionDigits: 2 })} L
                                </p>
                                {d.dipMm != null && (
                                  <p className="text-[10px] font-mono text-blue-700 font-bold">
                                    {d.dipMm}mm{(d.waterMm ?? 0) > 0 ? ` · H2O ${d.waterMm}mm` : ""}
                                  </p>
                                )}
                                {(d.refillsInPeriod > 0 || d.salesInPeriod > 0) && (
                                  <p className="text-[10px] font-mono text-slate-400">
                                    +{Math.round(d.refillsInPeriod)} / −{Math.round(d.salesInPeriod)} L
                                  </p>
                                )}
                              </td>

                              <td className="py-3 px-4 text-right whitespace-nowrap font-mono font-bold text-slate-700">
                                {d.expectedBookBeforeDip !== null
                                  ? `${d.expectedBookBeforeDip.toLocaleString("en-KE", { maximumFractionDigits: 2 })} L`
                                  : "Baseline"}
                              </td>

                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-extrabold font-mono ${vStyle.badgeCls}`}>
                                  {d.varianceLiters !== null
                                    ? `${d.varianceLiters >= 0 ? "+" : ""}${d.varianceLiters.toFixed(1)} L`
                                    : "Initial"}
                                </span>
                                {d.epraBreached && (
                                  <p className="text-[9.5px] font-black text-rose-700 mt-0.5">
                                    EPRA {d.epraVariancePct?.toFixed(2)}% &gt; {d.epraLimitPct}%
                                  </p>
                                )}
                                {d.waterAlert && (
                                  <p className="text-[9.5px] font-black text-amber-700 mt-0.5">
                                    WATER {d.waterMm}mm
                                  </p>
                                )}
                                {d.varianceKes !== null && (
                                  <p className={`text-[10px] font-mono mt-0.5 ${vStyle.textCls}`}>
                                    {formatExactPrice(d.varianceKes, { signed: true })}
                                  </p>
                                )}
                              </td>

                              <td className="py-3 px-4 text-right whitespace-nowrap font-mono font-extrabold text-slate-900">
                                {formatCurrency(d.valuationKes)}
                              </td>

                              <td className="py-3 px-4">
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-bold ${tMeta.badgeCls}`}>
                                  {tMeta.shortLabel}
                                </span>
                                <p className="text-[10.5px] text-slate-500 truncate max-w-[160px] mt-0.5">
                                  {d.recordedByName}
                                  {d.cleanNotes ? ` · ${d.cleanNotes}` : ""}
                                </p>
                              </td>

                              <td className="py-3 px-4 text-right whitespace-nowrap no-print">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setInspectRecord(d)}
                                    title="Inspect calibration details"
                                    className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingRecord(d)
                                      setShowFormModal(true)
                                    }}
                                    title="Edit dip reading"
                                    className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 transition"
                                  >
                                    <Edit className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget(d)}
                                    title="Delete dip reading"
                                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="px-5 py-3.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600 no-print">
                    <span>
                      Page <strong>{currentPage}</strong> of <strong>{totalPages}</strong> ({filteredAndSortedDips.length}{" "}
                      total records)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={currentPage <= 1}
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      >
                        <ChevronLeft className="w-3.5 h-3.5" /> Prev
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={currentPage >= totalPages}
                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      >
                        Next <ChevronRight className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Add / Edit Physical Dip Modal */}
      {showFormModal && (
        <DipFormModal
          editingRecord={editingRecord}
          stations={stations}
          fuelTypes={fuelTypes}
          tanks={allTankSummaries}
          undergroundTanks={undergroundTanks}
          initialStationId={prefillTank.stationId}
          initialFuelTypeId={prefillTank.fuelTypeId}
          initialTankId={prefillTank.tankId}
          initialReadingType={prefillTank.readingType}
          onSave={handleSaveDip}
          onClose={() => {
            setShowFormModal(false)
            setEditingRecord(null)
            setPrefillTank({})
          }}
        />
      )}

      {/* Inspect Calibration Modal */}
      {inspectRecord && (
        <InspectDipModal
          record={inspectRecord}
          onEdit={() => {
            const target = inspectRecord
            setInspectRecord(null)
            setEditingRecord(target)
            setShowFormModal(true)
          }}
          onClose={() => setInspectRecord(null)}
        />
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <DeleteDipModal
          record={deleteTarget}
          onConfirm={handleDeleteDip}
          onClose={() => setDeleteTarget(null)}
        />
      )}
    </DashboardLayout>
  )
}
