"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import Link from "next/link"
import {
  ShieldAlert,
  RefreshCw,
  Download,
  Printer,
  Gauge,
  Droplet,
  Truck,
  DollarSign,
  AlertTriangle,
  Activity,
  Search,
  Filter,
  Layers,
  LayoutGrid,
  Table2,
  BarChart3,
  Plus,
  ShieldCheck,
  TrendingUp,
  RotateCcw,
} from "lucide-react"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { UltraHeroCard } from "@/components/ui/ultra-hero-card"
import { toast } from "@/components/ui/toast"
import { formatCurrency, formatExactPrice, getErrorMessage } from "@/lib/utils"
import { type TankSaleRow } from "@/lib/shift-intelligence"
import { supabase, isSupabaseConfigured, getActiveDbSchema } from "@/lib/supabase"
import {
  enrichClosedShiftAudits,
  computeLiveTankSnapshots,
  buildNozzleSnapshotsAndHistory,
  buildPumpSnapshots,
  buildStockGrandTotals,
  buildDailyVarianceTrend,
  buildRiskLeaderboard,
  type StationInfo,
  type FuelTypeInfo,
  type PumpInfo,
  type ShiftRawRow,
  type RefillFullRow,
  type DipFullRow,
  type EnrichedShiftAudit,
  type ShiftSalesAggregate,
  type VarStatus,
} from "@/components/stock-tracking/stock-intelligence"
import {
  GrandTotalsCommandStrip,
  LiveTankBentoCard,
  LiveTankGrandTotalBar,
  PumpCardsSection,
  NozzleBalancesSection,
  VarianceTrendChartSvg,
  AuditHealthDonutAndLeaderboard,
  ShiftAuditDetailModal,
  RecordAuditDipModal,
} from "@/components/stock-tracking/stock-visuals"
import { ShiftMassiveDataGrid, type LedgerTab } from "@/components/stock-tracking/stock-datagrid"
import { DirectorsReportModal } from "@/components/reports/directors-report-modal"
import { FileText } from "lucide-react"

type ViewSection = "all" | "tanks" | "pumps" | "nozzles" | "analytics" | "grid"
type DatePreset = "today" | "7d" | "30d" | "90d" | "all"

function isoDateDaysAgo(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return d.toISOString().slice(0, 10)
}

export default function StockTrackingPage() {
  const [shifts, setShifts] = useState<ShiftRawRow[]>([])
  const [refills, setRefills] = useState<RefillFullRow[]>([])
  const [dipReadings, setDipReadings] = useState<DipFullRow[]>([])
  const [salesRows, setSalesRows] = useState<TankSaleRow[]>([])
  const [stations, setStations] = useState<StationInfo[]>([])
  const [pumps, setPumps] = useState<PumpInfo[]>([])
  const [fuelTypes, setFuelTypes] = useState<FuelTypeInfo[]>([])
  const [attendants, setAttendants] = useState<{ user_id: number; full_name: string }[]>([])

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  // Filters & Layout State
  const [datePreset, setDatePreset] = useState<DatePreset>("30d")
  const [fromDate, setFromDate] = useState(() => isoDateDaysAgo(30))
  const [toDate, setToDate] = useState(() => isoDateDaysAgo(0))
  const [filterStation, setFilterStation] = useState<number | null>(null)
  const [filterPump, setFilterPump] = useState<number | null>(null)
  const [filterFuelType, setFilterFuelType] = useState<number | null>(null)
  const [filterAttendant, setFilterAttendant] = useState<number | null>(null)
  const [filterStatus, setFilterStatus] = useState<VarStatus | null>(null)
  const [selectedNozzleKey, setSelectedNozzleKey] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [viewSection, setViewSection] = useState<ViewSection>("all")
  const [activeTab, setActiveTab] = useState<LedgerTab>("matrix")

  // Interactive Modals
  const [inspectShift, setInspectShift] = useState<EnrichedShiftAudit | null>(null)
  const [dipModalPreset, setDipModalPreset] = useState<{ stationId?: number; fuelTypeId?: number } | null>(null)
  const [showDirectorsModal, setShowDirectorsModal] = useState(false)
  const [costOverrides, setCostOverrides] = useState<Record<number, number>>({})

  useEffect(() => {
    if (typeof window === "undefined") return
    try {
      const schema = getActiveDbSchema() || "public"
      const raw = localStorage.getItem(`alpha_energy_stock_cost_overrides_${schema}`)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (parsed && typeof parsed === "object") setCostOverrides(parsed)
      }
    } catch {
      // Ignore storage errors
    }
  }, [])

  const handleCostOverrideChange = useCallback((fuelTypeId: number, costPerLiter: number) => {
    setCostOverrides((prev) => {
      const next = { ...prev }
      if (costPerLiter > 0) next[fuelTypeId] = costPerLiter
      else delete next[fuelTypeId]
      if (typeof window !== "undefined") {
        try {
          const schema = getActiveDbSchema() || "public"
          localStorage.setItem(`alpha_energy_stock_cost_overrides_${schema}`, JSON.stringify(next))
        } catch {
          // Ignore storage quota errors
        }
      }
      return next
    })
  }, [])

  const applyPreset = (preset: DatePreset) => {
    setDatePreset(preset)
    if (preset === "all") {
      setFromDate("")
      setToDate("")
    } else if (preset === "today") {
      const today = isoDateDaysAgo(0)
      setFromDate(today)
      setToDate(today)
    } else if (preset === "7d") {
      setFromDate(isoDateDaysAgo(7))
      setToDate(isoDateDaysAgo(0))
    } else if (preset === "30d") {
      setFromDate(isoDateDaysAgo(30))
      setToDate(isoDateDaysAgo(0))
    } else {
      setFromDate(isoDateDaysAgo(90))
      setToDate(isoDateDaysAgo(0))
    }
  }

  const fetchData = useCallback(async (isManual = false) => {
    if (!isSupabaseConfigured() || !supabase) {
      setLoading(false)
      return
    }
    if (isManual) setRefreshing(true)
    else setLoading(true)

    try {
      const [stRes, pRes, ftRes, uRes, shRes, rfRes, dipRes, salesRes] = await Promise.all([
        supabase
          .from("stations")
          .select("station_id, station_name, station_code")
          .eq("is_active", true)
          .order("station_name"),
        supabase.from("pumps").select("pump_id, pump_name, station_id, fuel_type_id").eq("is_active", true).order("pump_name"),
        supabase
          .from("fuel_types")
          .select("fuel_type_id, fuel_name, color_code, price_per_liter")
          .eq("is_active", true)
          .order("fuel_name"),
        supabase.from("users_new").select("user_id, full_name").order("full_name"),
        supabase
          .from("pump_shifts")
          .select(
            "pump_shift_id, pump_id, station_id, attendant_id, opening_reading, closing_reading, opening_dipstick_reading, closing_dipstick_reading, opening_cash_float, closing_cash_float, opening_sales_amount, opening_time, closing_time, total_liters, total_sales, cash_sales, mpesa_sales, credit_sales, shift_expenses, amount_received, actual_cash_collected, cash_variance, fuel_price_per_liter, handover_notes, is_closed, pump:pumps(pump_name, fuel_type_id, fuel_type:fuel_types(fuel_name, color_code, fuel_type_id, price_per_liter)), attendant:users_new(full_name), station:stations(station_name, station_code)"
          )
          .order("opening_time", { ascending: false })
          .limit(1000),
        supabase
          .from("fuel_refills")
          .select(
            "refill_id, refill_code, station_id, fuel_type_id, pump_id, quantity_liters, cost_per_liter, total_cost, delivery_date, created_at, supplier_name, delivery_note_no, fuel_type:fuel_types(fuel_name, color_code), station:stations(station_name, station_code)"
          )
          .order("delivery_date", { ascending: false })
          .limit(500),
        supabase
          .from("dip_readings")
          .select(
            "dip_reading_id, station_id, fuel_type_id, reading_liters, reading_type, created_at, notes, station:stations(station_name), fuel_type:fuel_types(fuel_name, color_code, price_per_liter)"
          )
          .order("created_at", { ascending: false })
          .limit(400),
        supabase
          .from("sales")
          .select(
            "sale_id, pump_shift_id, pump_id, station_id, fuel_type_id, liters_sold, amount, total_amount, price_per_liter, payment_method, transaction_status, created_at"
          )
          .neq("transaction_status", "CANCELLED")
          .neq("transaction_status", "FAILED")
          .order("created_at", { ascending: false })
          .limit(10000),
      ])

      if (shRes.error) throw shRes.error

      setStations((stRes.data || []) as StationInfo[])
      setPumps((pRes.data || []) as PumpInfo[])
      setFuelTypes((ftRes.data || []) as FuelTypeInfo[])
      setAttendants((uRes.data || []) as { user_id: number; full_name: string }[])
      setShifts((shRes.data || []) as unknown as ShiftRawRow[])
      setRefills((rfRes.data || []) as unknown as RefillFullRow[])
      setDipReadings((dipRes.data || []) as unknown as DipFullRow[])
      setSalesRows((salesRes.data || []) as unknown as TankSaleRow[])
    } catch (error: unknown) {
      console.error("Stock tracking fetch error:", error)
      toast.error("Failed to Load Stock Telemetry", getErrorMessage(error, "Database query failed"))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    fetchData(false)
  }, [fetchData])

  // Index POS sales per pump_shift_id for exact Meter vs POS and tender reconciliation
  const salesByShiftId = useMemo(() => {
    const map = new Map<number, ShiftSalesAggregate>()
    for (const s of salesRows as Array<TankSaleRow & { pump_shift_id?: number; payment_method?: string }>) {
      const shId = s.pump_shift_id
      if (!shId) continue
      const status = (s.transaction_status || "").toUpperCase()
      if (status === "PENDING" || status === "CANCELLED" || status === "FAILED") continue
      let agg = map.get(shId)
      if (!agg) {
        agg = { liters: 0, amount: 0, count: 0, mpesa: 0, credit: 0, cash: 0 }
        map.set(shId, agg)
      }
      const amt = Number(s.total_amount || s.amount || 0)
      const rate = Number(s.price_per_liter || 0)
      const lit = s.liters_sold && s.liters_sold > 0 ? Number(s.liters_sold) : amt > 0 && rate > 0 ? amt / rate : 0
      const pm = (s.payment_method || "CASH").toUpperCase()

      agg.liters += lit
      agg.amount += amt
      agg.count += 1
      if (pm === "MPESA" || pm === "M-PESA") agg.mpesa += amt
      else if (pm === "CREDIT") agg.credit += amt
      else agg.cash += amt
    }
    return map
  }, [salesRows])

  const closedShiftsAll = useMemo(() => shifts.filter((s) => s.is_closed), [shifts])
  const openShiftsAll = useMemo(() => shifts.filter((s) => !s.is_closed), [shifts])

  const stationPumps = useMemo(() => {
    if (!filterStation) return pumps
    return pumps.filter((p) => p.station_id === filterStation)
  }, [pumps, filterStation])

  // Live Tank Snapshots across monitored stations & fuel types
  const liveTanks = useMemo(() => {
    const all = computeLiveTankSnapshots({
      stations,
      fuelTypes,
      pumps,
      closedShifts: closedShiftsAll,
      openShifts: openShiftsAll,
      dipReadings,
      refills,
      sales: salesRows,
      costOverrides,
    })
    return all.filter(
      (t) =>
        (!filterStation || t.stationId === filterStation) &&
        (!filterFuelType || t.fuelTypeId === filterFuelType)
    )
  }, [stations, fuelTypes, pumps, closedShiftsAll, openShiftsAll, dipReadings, refills, salesRows, costOverrides, filterStation, filterFuelType])

  // Filter Closed Shifts by Date + Station + Pump + Fuel + Attendant + Search
  const filteredClosedShifts = useMemo(() => {
    return closedShiftsAll.filter((s) => {
      const stamp = new Date(s.closing_time || s.opening_time)
      if (fromDate && stamp < new Date(fromDate)) return false
      if (toDate) {
        const end = new Date(toDate)
        end.setDate(end.getDate() + 1)
        if (stamp >= end) return false
      }
      if (filterStation && s.station_id !== filterStation) return false
      if (filterPump && s.pump_id !== filterPump) return false
      if (filterAttendant && s.attendant_id !== filterAttendant) return false
      return true
    })
  }, [closedShiftsAll, fromDate, toDate, filterStation, filterPump, filterAttendant])

  const enrichedAllInWindow = useMemo(() => {
    const base = enrichClosedShiftAudits(filteredClosedShifts, refills, pumps, fuelTypes, salesByShiftId)
    const q = searchQuery.trim().toLowerCase()
    return base.filter((r) => {
      if (filterFuelType && r.fuelTypeId !== filterFuelType) return false
      if (!q) return true
      return (
        String(r.raw.pump_shift_id).includes(q) ||
        r.stationName.toLowerCase().includes(q) ||
        r.pumpName.toLowerCase().includes(q) ||
        r.fuelName.toLowerCase().includes(q) ||
        r.attendantName.toLowerCase().includes(q) ||
        r.rootCauses.some((rc) => rc.toLowerCase().includes(q))
      )
    })
  }, [filteredClosedShifts, refills, pumps, fuelTypes, salesByShiftId, filterFuelType, searchQuery])

  const displayRows = useMemo(() => {
    if (!filterStatus) return enrichedAllInWindow
    return enrichedAllInWindow.filter((r) => r.status === filterStatus)
  }, [enrichedAllInWindow, filterStatus])

  const filteredActiveShifts = useMemo(() => {
    return openShiftsAll.filter((s) => {
      if (filterStation && s.station_id !== filterStation) return false
      if (filterPump && s.pump_id !== filterPump) return false
      if (filterAttendant && s.attendant_id !== filterAttendant) return false
      if (filterFuelType) {
        const pm = pumps.find((p) => p.pump_id === s.pump_id)
        if (pm?.fuel_type_id !== filterFuelType) return false
      }
      return true
    })
  }, [openShiftsAll, filterStation, filterPump, filterAttendant, filterFuelType, pumps])

  const filteredRefills = useMemo(() => {
    return refills.filter((r) => {
      if (fromDate && new Date(r.delivery_date) < new Date(fromDate)) return false
      if (toDate) {
        const t = new Date(toDate)
        t.setDate(t.getDate() + 1)
        if (new Date(r.delivery_date) >= t) return false
      }
      if (filterStation && r.station_id !== filterStation) return false
      if (filterFuelType && r.fuel_type_id !== filterFuelType) return false
      return true
    })
  }, [refills, fromDate, toDate, filterStation, filterFuelType])

  const filteredDips = useMemo(() => {
    return dipReadings.filter((d) => {
      if (fromDate && new Date(d.created_at) < new Date(fromDate)) return false
      if (toDate) {
        const t = new Date(toDate)
        t.setDate(t.getDate() + 1)
        if (new Date(d.created_at) >= t) return false
      }
      if (filterStation && d.station_id !== filterStation) return false
      if (filterFuelType && d.fuel_type_id !== filterFuelType) return false
      return true
    })
  }, [dipReadings, fromDate, toDate, filterStation, filterFuelType])

  // Pump & Nozzle Balances, Movement & History
  const filteredPumpsForNozzles = useMemo(() => {
    return stationPumps.filter((p) => {
      if (filterPump && p.pump_id !== filterPump) return false
      if (filterFuelType && p.fuel_type_id !== filterFuelType) return false
      return true
    })
  }, [stationPumps, filterPump, filterFuelType])

  const nozzleBundle = useMemo(
    () =>
      buildNozzleSnapshotsAndHistory({
        stations,
        pumps: filteredPumpsForNozzles,
        fuelTypes,
        allClosedShifts: closedShiftsAll,
        allOpenShifts: openShiftsAll,
        filteredClosedAudits: enrichedAllInWindow,
        filteredActiveShifts,
        salesByShiftId,
        refills,
        costOverrides,
      }),
    [
      stations,
      filteredPumpsForNozzles,
      fuelTypes,
      closedShiftsAll,
      openShiftsAll,
      enrichedAllInWindow,
      filteredActiveShifts,
      salesByShiftId,
      refills,
      costOverrides,
    ]
  )

  const pumpSnapshots = useMemo(
    () =>
      buildPumpSnapshots({
        pumps: filteredPumpsForNozzles,
        stations,
        fuelTypes,
        nozzleSnapshots: nozzleBundle.snapshots,
        filteredClosedAudits: enrichedAllInWindow,
        filteredActiveShifts,
        salesByShiftId,
      }),
    [filteredPumpsForNozzles, stations, fuelTypes, nozzleBundle.snapshots, enrichedAllInWindow, filteredActiveShifts, salesByShiftId]
  )

  const grandTotals = useMemo(
    () =>
      buildStockGrandTotals({
        liveTanks,
        pumpSnapshots,
        nozzleSnapshots: nozzleBundle.snapshots,
        filteredRefills,
        enrichedAudits: enrichedAllInWindow,
        fuelTypes,
        allRefills: refills,
        costOverrides,
      }),
    [liveTanks, pumpSnapshots, nozzleBundle.snapshots, filteredRefills, enrichedAllInWindow, fuelTypes, refills, costOverrides]
  )

  // Visual Analytics Computations
  const dailyTrend = useMemo(
    () => buildDailyVarianceTrend(enrichedAllInWindow, filteredRefills),
    [enrichedAllInWindow, filteredRefills]
  )
  const pumpLeaderboard = useMemo(
    () => buildRiskLeaderboard(enrichedAllInWindow, "pump"),
    [enrichedAllInWindow]
  )
  const attendantLeaderboard = useMemo(
    () => buildRiskLeaderboard(enrichedAllInWindow, "attendant"),
    [enrichedAllInWindow]
  )

  // Hero Aggregates
  const heroStats = useMemo(() => {
    const totalMeterLiters = enrichedAllInWindow.reduce((s, r) => s + r.meterLiters, 0)
    const totalPosLiters = enrichedAllInWindow.reduce((s, r) => s + r.posLiters, 0)
    const netPosGap = enrichedAllInWindow.reduce((s, r) => s + r.meterVsPosDiff, 0)
    const totalTankVarLiters = enrichedAllInWindow.reduce((s, r) => s + r.tankVariance, 0)
    const totalTankVarKes = enrichedAllInWindow.reduce((s, r) => s + r.tankVarianceKes, 0)
    const totalDeclaredSales = enrichedAllInWindow.reduce((s, r) => s + r.declaredTotalSales, 0)
    const totalCashVar = enrichedAllInWindow.reduce((s, r) => s + r.cashVariance, 0)
    const totalRefillsLiters = filteredRefills.reduce((s, r) => s + Number(r.quantity_liters || 0), 0)
    const totalLiveStockL = liveTanks.reduce((s, t) => s + t.estimatedStockLiters, 0)
    const totalLiveStockValue = liveTanks.reduce((s, t) => s + t.estimatedStockValue, 0)
    const alertCount = enrichedAllInWindow.filter((r) => r.status === "alert").length
    const warningCount = enrichedAllInWindow.filter((r) => r.status === "warning").length
    return {
      totalMeterLiters,
      totalPosLiters,
      netPosGap,
      totalTankVarLiters,
      totalTankVarKes,
      totalDeclaredSales,
      totalCashVar,
      totalRefillsLiters,
      totalLiveStockL,
      totalLiveStockValue,
      alertCount,
      warningCount,
    }
  }, [enrichedAllInWindow, filteredRefills, liveTanks])

  const handleSaveDipReading = async (payload: {
    station_id: number
    fuel_type_id: number
    reading_liters: number
    reading_type: string
    notes: string | null
  }) => {
    if (!supabase) throw new Error("Database not configured")
    const { error } = await supabase.from("dip_readings").insert([payload])
    if (error) throw error
    toast.success("Tank Dip Saved", `${payload.reading_liters.toLocaleString()} L logged cleanly`)
    await fetchData(true)
  }

  const handleExportCsv = () => {
    if (displayRows.length === 0) {
      toast.error("Nothing to Export", "No shift audit rows match your filters")
      return
    }
    const headers = [
      "Shift_ID",
      "Closing_Time",
      "Station",
      "Pump",
      "Fuel_Grade",
      "Exact_Price_KES",
      "Attendant",
      "Open_Meter",
      "Close_Meter",
      "Meter_Sold_L",
      "POS_Recorded_L",
      "Meter_vs_POS_Diff_L",
      "Declared_Sales_KES",
      "Mpesa_KES",
      "Credit_KES",
      "Open_Dip_L",
      "Open_Dip_Diff_L",
      "Mid_Shift_Refills_L",
      "Expected_Close_Dip_L",
      "Physical_Close_Dip_L",
      "Tank_Variance_L",
      "Tank_Variance_KES",
      "Cash_Variance_KES",
      "Status",
      "Root_Causes",
      "Nozzle_A_Move_L",
      "Nozzle_A_Balance_Meter",
      "Nozzle_B_Move_L",
      "Nozzle_B_Balance_Meter",
    ]
    const csvRows = [
      headers.join(","),
      ...displayRows.map((r) => {
        const nA = r.nozzles?.find((n) => n.nozzleNumber === 1)
        const nB = r.nozzles?.find((n) => n.nozzleNumber === 2)
        return [
          r.raw.pump_shift_id,
          `"${r.raw.closing_time || r.raw.opening_time}"`,
          `"${r.stationName}"`,
          `"${r.pumpName}"`,
          `"${r.fuelName}"`,
          r.exactFuelPrice,
          `"${r.attendantName}"`,
          r.raw.opening_reading,
          r.raw.closing_reading ?? r.raw.opening_reading,
          r.meterLiters.toFixed(2),
          r.posLiters.toFixed(2),
          r.meterVsPosDiff.toFixed(2),
          r.declaredTotalSales.toFixed(2),
          r.mpesaSales.toFixed(2),
          r.creditSales.toFixed(2),
          r.openDip,
          r.openDipDiff.toFixed(2),
          r.midShiftRefills.toFixed(2),
          r.expectedCloseDip.toFixed(2),
          r.closeDip,
          r.tankVariance.toFixed(2),
          r.tankVarianceKes.toFixed(2),
          r.cashVariance.toFixed(2),
          r.status.toUpperCase(),
          `"${r.rootCauses.join(" | ")}"`,
          nA ? nA.dispensedLiters.toFixed(3) : "0.000",
          nA ? nA.actualClosingMeter.toFixed(3) : "0.000",
          nB ? nB.dispensedLiters.toFixed(3) : "0.000",
          nB ? nB.actualClosingMeter.toFixed(3) : "0.000",
        ].join(",")
      }),
    ]
    const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `alpha-energy-stock-audit-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
    toast.success("Forensic CSV Exported", `${displayRows.length} shift audit rows exported`)
  }

  const resetFilters = () => {
    applyPreset("30d")
    setFilterStation(null)
    setFilterPump(null)
    setFilterFuelType(null)
    setFilterAttendant(null)
    setFilterStatus(null)
    setSelectedNozzleKey(null)
    setSearchQuery("")
  }

  const hasCustomFilters =
    filterStation !== null ||
    filterPump !== null ||
    filterFuelType !== null ||
    filterAttendant !== null ||
    filterStatus !== null ||
    selectedNozzleKey !== null ||
    searchQuery.trim() !== "" ||
    datePreset !== "30d"

  return (
    <DashboardLayout>
      <div className="space-y-5">
        {/* 1. EXECUTIVE PEARL COMMAND HEADER */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_30px_rgba(15,40,95,0.07)] p-4 sm:p-5 space-y-3.5 no-print">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className="w-12 h-12 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-[0_8px_22px_rgba(30,64,175,0.28)] ring-1 ring-white/40"
                style={{ background: "linear-gradient(135deg, #071b45 0%, #1d4ed8 48%, #059669 100%)" }}
              >
                <ShieldAlert className="w-6 h-6 text-emerald-300" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight truncate">
                    Stock Tracking &amp; Variance Command Center
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[10.5px] font-extrabold">
                    <Droplet className="w-3 h-3 text-blue-600" />
                    {grandTotals.tankCount} Tanks · {grandTotals.pumpCount} Pumps · {grandTotals.nozzleCount} Nozzles
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  Real-time tank inventory, mid-shift refills, POS-to-meter gaps, dipstick variances &amp; exact financial impact
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="hidden 2xl:flex items-center gap-1.5 mr-1">
                <Link
                  href="/dashboard/refills"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#f0fdfa] hover:bg-teal-100 text-teal-800 border border-teal-200 text-xs font-bold transition"
                >
                  <Truck className="w-3.5 h-3.5" /> Deliveries
                </Link>
                <Link
                  href="/dashboard/dip-readings"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#f4f8ff] hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold transition"
                >
                  <Gauge className="w-3.5 h-3.5" /> Dip Log
                </Link>
                <Link
                  href="/dashboard/shifts"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#f5f3ff] hover:bg-purple-100 text-purple-700 border border-purple-200 text-xs font-bold transition"
                >
                  <Activity className="w-3.5 h-3.5" /> Shifts
                </Link>
              </div>

              {/* Section Focus Switcher */}
              <div className="inline-flex items-center p-1 rounded-full bg-slate-100 border border-slate-200/80">
                {(
                  [
                    { id: "all", label: "All", icon: Layers },
                    { id: "tanks", label: "Tanks", icon: Droplet },
                    { id: "pumps", label: "Pumps", icon: Gauge },
                    { id: "nozzles", label: "Nozzles", icon: Activity },
                    { id: "analytics", label: "Charts", icon: BarChart3 },
                    { id: "grid", label: "Grid", icon: Table2 },
                  ] as const
                ).map((mode) => {
                  const Icon = mode.icon
                  const active = viewSection === mode.id
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setViewSection(mode.id)}
                      className={`px-2.5 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1 transition ${
                        active ? "bg-slate-900 text-white shadow-xs" : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{mode.label}</span>
                    </button>
                  )
                })}
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowDirectorsModal(true)}
                className="border-emerald-200 text-emerald-700 hover:bg-emerald-50 font-bold"
              >
                <FileText className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Directors Brief</span>
              </Button>
              <Button variant="outline" size="sm" onClick={handleExportCsv}>
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">CSV</span>
              </Button>
              <Button variant="outline" size="sm" onClick={() => window.print()}>
                <Printer className="w-3.5 h-3.5" />
              </Button>
              <Button variant="outline" size="sm" onClick={() => fetchData(true)} loading={refreshing}>
                <RefreshCw className="w-3.5 h-3.5" />
              </Button>
              <Button variant="aurora" size="sm" onClick={() => setDipModalPreset({})}>
                <Plus className="w-4 h-4" /> Log Tank Dip
              </Button>
            </div>
          </div>

          {/* Sticky Multi-Dimension Filter Dock */}
          <div className="pt-3 border-t border-slate-100 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* Quick Window Presets */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 mr-1">
                  <Filter className="w-3.5 h-3.5" /> Window:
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
                    className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
                      datePreset === p.id
                        ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                        : "bg-[#f8fbff] text-slate-600 border-slate-200 hover:border-blue-300"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Search Bar & Reset */}
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-64">
                  <Search className="w-3.5 h-3.5 text-blue-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search shift #, pump, staff, cause..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-full border border-slate-200 bg-[#f5f8fd] text-xs font-semibold text-slate-800 placeholder-slate-400 focus:bg-white focus:border-blue-400 outline-none"
                  />
                </div>
                {hasCustomFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold hover:bg-rose-100 transition shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              <div>
                <label className="block text-[9.5px] font-bold uppercase text-slate-400 mb-1">From</label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => {
                    setFromDate(e.target.value)
                    setDatePreset("all")
                  }}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold text-slate-700 outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-[9.5px] font-bold uppercase text-slate-400 mb-1">To</label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => {
                    setToDate(e.target.value)
                    setDatePreset("all")
                  }}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold text-slate-700 outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-[9.5px] font-bold uppercase text-slate-400 mb-1">Station</label>
                <select
                  value={filterStation || ""}
                  onChange={(e) => {
                    setFilterStation(e.target.value ? Number(e.target.value) : null)
                    setFilterPump(null)
                  }}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold text-slate-700 outline-none focus:border-blue-500"
                >
                  <option value="">All Stations</option>
                  {stations.map((s) => (
                    <option key={s.station_id} value={s.station_id}>
                      {s.station_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[9.5px] font-bold uppercase text-slate-400 mb-1">Pump / Dispenser</label>
                <select
                  value={filterPump || ""}
                  onChange={(e) => setFilterPump(e.target.value ? Number(e.target.value) : null)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold text-slate-700 outline-none focus:border-blue-500"
                >
                  <option value="">All Pumps</option>
                  {stationPumps.map((p) => (
                    <option key={p.pump_id} value={p.pump_id}>
                      {p.pump_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[9.5px] font-bold uppercase text-slate-400 mb-1">Fuel Grade</label>
                <select
                  value={filterFuelType || ""}
                  onChange={(e) => setFilterFuelType(e.target.value ? Number(e.target.value) : null)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold text-slate-700 outline-none focus:border-blue-500"
                >
                  <option value="">All Fuels</option>
                  {fuelTypes.map((f) => (
                    <option key={f.fuel_type_id} value={f.fuel_type_id}>
                      {f.fuel_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[9.5px] font-bold uppercase text-slate-400 mb-1">Attendant</label>
                <select
                  value={filterAttendant || ""}
                  onChange={(e) => setFilterAttendant(e.target.value ? Number(e.target.value) : null)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold text-slate-700 outline-none focus:border-blue-500"
                >
                  <option value="">All Staff</option>
                  {attendants.map((u) => (
                    <option key={u.user_id} value={u.user_id}>
                      {u.full_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* 2. GRAND FINAL TOTALS MASTER CARD (TOP OF PAGE — TANKS, PUMPS & NOZZLES: LITERS x COST & SALES PRICE) */}
        <GrandTotalsCommandStrip
          totals={grandTotals}
          costOverrides={costOverrides}
          onChangeCostOverride={handleCostOverrideChange}
        />

        {/* 3. 6-CARD 3D GLOWING ORB KPI HERO STRIP */}
        <div className="grid grid-cols-2 sm:grid-cols-3 2xl:grid-cols-6 gap-3">
          <UltraHeroCard
            variant="blue"
            icon={<Gauge className="w-4 h-4" />}
            value={`${heroStats.totalMeterLiters.toLocaleString("en-KE", { maximumFractionDigits: 0 })} L`}
            label="Meter Sold"
            badge={`${filteredActiveShifts.length} Live`}
            sublabel={`${enrichedAllInWindow.length} closed shifts`}
            trendSeries={dailyTrend.map((d) => d.meterLiters)}
            onClick={() => setActiveTab("matrix")}
          />
          <UltraHeroCard
            variant="purple"
            icon={<Activity className="w-4 h-4" />}
            value={`${heroStats.totalPosLiters.toLocaleString("en-KE", { maximumFractionDigits: 0 })} L`}
            label="POS Volume"
            badge={`${heroStats.netPosGap >= 0 ? "+" : ""}${heroStats.netPosGap.toFixed(1)} L`}
            sublabel="Meter minus POS"
            trendSeries={dailyTrend.map((d) => d.meterLiters)}
          />
          <UltraHeroCard
            variant={Math.abs(heroStats.totalTankVarLiters) < 5 ? "emerald" : Math.abs(heroStats.totalTankVarLiters) < 25 ? "amber" : "rose"}
            icon={<TrendingUp className="w-4 h-4" />}
            value={`${heroStats.totalTankVarLiters >= 0 ? "+" : ""}${heroStats.totalTankVarLiters.toFixed(1)} L`}
            label="Tank Variance"
            badge={formatExactPrice(heroStats.totalTankVarKes, { signed: true })}
            sublabel="Refill-adjusted"
            trendSeries={dailyTrend.map((d) => d.absVarianceLiters)}
          />
          <UltraHeroCard
            variant="cyan"
            icon={<Droplet className="w-4 h-4" />}
            value={`${heroStats.totalLiveStockL.toLocaleString("en-KE", { maximumFractionDigits: 0 })} L`}
            label="Tank Stock"
            badge={`+${heroStats.totalRefillsLiters.toLocaleString("en-KE", { maximumFractionDigits: 0 })} L`}
            sublabel={formatCurrency(heroStats.totalLiveStockValue)}
            trendSeries={liveTanks.map((t) => t.estimatedStockLiters)}
            onClick={() => setActiveTab("refills")}
          />
          <UltraHeroCard
            variant="emerald"
            icon={<DollarSign className="w-4 h-4" />}
            value={formatCurrency(heroStats.totalDeclaredSales)}
            label="Shift Sales"
            badge={`Cash ${formatExactPrice(heroStats.totalCashVar, { signed: true })}`}
            sublabel="Declared channels"
            trendSeries={dailyTrend.map((d) => d.refillLiters)}
          />
          <UltraHeroCard
            variant="rose"
            icon={<ShieldAlert className="w-4 h-4" />}
            value={`${heroStats.alertCount} / ${heroStats.warningCount}`}
            label="Alerts / Warn"
            badge={heroStats.alertCount > 0 ? "Review" : "Healthy"}
            sublabel="Filter critical shifts"
            trendSeries={dailyTrend.map((d) => d.absVarianceLiters)}
            onClick={() => {
              setFilterStatus(filterStatus === "alert" ? null : "alert")
              setActiveTab("matrix")
            }}
          />
        </div>

        {/* 4. SECTION A: LIVE UNDERGROUND TANK CARDS */}
        {(viewSection === "all" || viewSection === "tanks") && liveTanks.length > 0 && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <Droplet className="w-4 h-4 text-blue-600" />
                  Underground Tank Cards (Volume On Hand &amp; Asset Value)
                </h2>
                <p className="text-xs text-slate-500">
                  Synchronized 1:1 with Mobile &amp; Web Start Shift Auto Dip calculations
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={() => setDipModalPreset({})}>
                <Plus className="w-3.5 h-3.5" /> Log Physical Dip
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {liveTanks.map((tank) => (
                <LiveTankBentoCard
                  key={tank.key}
                  tank={tank}
                  onRecordDip={(stationId, fuelTypeId) => setDipModalPreset({ stationId, fuelTypeId })}
                />
              ))}
            </div>

            <LiveTankGrandTotalBar totals={grandTotals} />
          </div>
        )}

        {/* 4B. DISPENSER PUMP CARDS (TOTAL VOLUME, METER BALANCE & VALUE PER PUMP) */}
        {(viewSection === "all" || viewSection === "pumps") && pumpSnapshots.length > 0 && (
          <PumpCardsSection
            pumps={pumpSnapshots}
            totals={grandTotals}
            selectedPumpId={filterPump}
            onSelectPump={(pumpId) => {
              setFilterPump((prev) => (prev === pumpId ? null : pumpId))
              setActiveTab("pumps")
            }}
          />
        )}

        {/* 4C. INDIVIDUAL NOZZLE CARDS (NOZZLE A & B BALANCES, VOLUMES, VALUES & GRAND TOTAL) */}
        {(viewSection === "all" || viewSection === "nozzles") && nozzleBundle.snapshots.length > 0 && (
          <NozzleBalancesSection
            snapshots={nozzleBundle.snapshots}
            totals={grandTotals}
            selectedNozzleKey={selectedNozzleKey}
            onSelectNozzleHistory={(nozzleKey) => {
              setSelectedNozzleKey((prev) => (prev === nozzleKey ? null : nozzleKey))
              setActiveTab("nozzles")
              if (viewSection === "nozzles") setViewSection("all")
              const gridEl = document.getElementById("stock-tracking-datagrid")
              if (gridEl) gridEl.scrollIntoView({ behavior: "smooth", block: "start" })
            }}
          />
        )}

        {/* 5. SECTION B: VISUAL ANALYTICS & ATTRIBUTION SUITE */}
        {(viewSection === "all" || viewSection === "analytics") && (
          <div className="space-y-4">
            <VarianceTrendChartSvg data={dailyTrend} />
            <AuditHealthDonutAndLeaderboard
              rows={enrichedAllInWindow}
              pumpLeaderboard={pumpLeaderboard}
              attendantLeaderboard={attendantLeaderboard}
              activeStatus={filterStatus}
              onSelectStatus={(s) => {
                setFilterStatus(s)
                setActiveTab("matrix")
              }}
            />
          </div>
        )}

        {/* 6. SECTION C: FIT-TO-SCREEN INTELLIGENT DATAGRID */}
        {(viewSection === "all" || viewSection === "grid") && (
          <div id="stock-tracking-datagrid">
            <ShiftMassiveDataGrid
              loading={loading}
              rows={displayRows}
              pumpSnapshots={pumpSnapshots}
              nozzleHistory={nozzleBundle.history}
              grandTotals={grandTotals}
              selectedNozzleKey={selectedNozzleKey}
              onSelectNozzleKey={setSelectedNozzleKey}
              activeShifts={filteredActiveShifts}
              salesByShiftId={salesByShiftId}
              pumps={pumps}
              fuelTypes={fuelTypes}
              refills={filteredRefills}
              dipReadings={filteredDips}
              activeTab={activeTab}
              onTabChange={setActiveTab}
              onInspectShift={(r) => setInspectShift(r)}
              filterStatus={filterStatus}
              onFilterStatus={setFilterStatus}
            />
          </div>
        )}
      </div>

      {/* Forensic Shift Audit Modal */}
      {inspectShift && (
        <ShiftAuditDetailModal row={inspectShift} onClose={() => setInspectShift(null)} />
      )}

      {/* Record Physical Tank Dip Modal */}
      {dipModalPreset && (
        <RecordAuditDipModal
          stations={stations}
          fuelTypes={fuelTypes}
          tanks={liveTanks}
          initialStationId={dipModalPreset.stationId}
          initialFuelTypeId={dipModalPreset.fuelTypeId}
          onSave={handleSaveDipReading}
          onClose={() => setDipModalPreset(null)}
        />
      )}

      {/* Directors Datewise, Shiftwise & Thermal Report Modal */}
      <DirectorsReportModal
        open={showDirectorsModal}
        onClose={() => setShowDirectorsModal(false)}
        initialStationId={filterStation}
        initialDateFrom={datePreset === "all" ? undefined : fromDate}
        initialDateTo={datePreset === "all" ? undefined : toDate}
        initialCostOverrides={costOverrides}
      />
    </DashboardLayout>
  )
}
