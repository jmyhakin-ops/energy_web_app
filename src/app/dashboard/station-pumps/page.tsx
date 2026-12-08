"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import Link from "next/link"
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Building2,
  Download,
  Droplets,
  FileSpreadsheet,
  Filter,
  Fuel,
  Gauge,
  LayoutGrid,
  Loader2,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Table2,
  TrendingUp,
  Truck,
  Wallet,
} from "lucide-react"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { UltraHeroCard } from "@/components/ui/ultra-hero-card"
import { toast } from "@/components/ui/toast"
import { formatCurrency, formatExactPrice, getErrorMessage } from "@/lib/utils"
import { supabase, isSupabaseConfigured } from "@/lib/supabase"
import {
  buildStationPumpIntelligence,
  groupPumpsByStation,
  type DipReadingRecord,
  type EnrichedPump,
  type FuelTypeRecord,
  type PumpHealthStatus,
  type PumpRecord,
  type PumpShiftRecord,
  type RefillRecord,
  type SaleRecord,
  type StationRecord,
} from "@/components/station-pumps/pump-intelligence"
import {
  FuelGradeAndTenderCard,
  PumpDeepInspectorModal,
  PumpThroughputChart,
  StationPumpCardsBoard,
} from "@/components/station-pumps/pump-visuals"
import { StationPumpsMassiveDataGrid } from "@/components/station-pumps/pump-datagrid"

type ViewSection = "all" | "cards" | "grid" | "charts"
type DatePreset = "today" | "7d" | "30d" | "90d" | "all"
type StatusFilter = "all" | "open_shift" | PumpHealthStatus

function isoDateDaysAgo(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return d.toISOString().slice(0, 10)
}

function fmtL(v: number): string {
  if (!Number.isFinite(v)) return "0 L"
  if (Math.abs(v) >= 1000) return `${Math.round(v).toLocaleString()} L`
  return `${v.toFixed(1)} L`
}

export default function StationPumpsPage() {
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const [stations, setStations] = useState<StationRecord[]>([])
  const [fuelTypes, setFuelTypes] = useState<FuelTypeRecord[]>([])
  const [pumps, setPumps] = useState<PumpRecord[]>([])
  const [refills, setRefills] = useState<RefillRecord[]>([])
  const [sales, setSales] = useState<SaleRecord[]>([])
  const [pumpShifts, setPumpShifts] = useState<PumpShiftRecord[]>([])
  const [dipReadings, setDipReadings] = useState<DipReadingRecord[]>([])

  // Filters & Layout State
  const [datePreset, setDatePreset] = useState<DatePreset>("all")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [filterStation, setFilterStation] = useState<number | "">("")
  const [filterFuel, setFilterFuel] = useState<number | "">("")
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all")
  const [searchQuery, setSearchQuery] = useState("")
  const [viewSection, setViewSection] = useState<ViewSection>("all")
  const [inspectPump, setInspectPump] = useState<EnrichedPump | null>(null)

  const applyPreset = (preset: DatePreset) => {
    setDatePreset(preset)
    if (preset === "all") {
      setDateFrom("")
      setDateTo("")
    } else if (preset === "today") {
      const t = isoDateDaysAgo(0)
      setDateFrom(t)
      setDateTo(t)
    } else if (preset === "7d") {
      setDateFrom(isoDateDaysAgo(7))
      setDateTo(isoDateDaysAgo(0))
    } else if (preset === "30d") {
      setDateFrom(isoDateDaysAgo(30))
      setDateTo(isoDateDaysAgo(0))
    } else {
      setDateFrom(isoDateDaysAgo(90))
      setDateTo(isoDateDaysAgo(0))
    }
  }

  const fetchData = useCallback(async (isManual = false) => {
    if (!isSupabaseConfigured() || !supabase) {
      toast.error("Database not configured", "Please configure Supabase connection")
      setLoading(false)
      return
    }
    if (isManual) setRefreshing(true)
    else setLoading(true)

    try {
      const [stRes, ftRes, pmpRes, refRes, saleRes, shRes, dipRes] = await Promise.all([
        supabase
          .from("stations")
          .select("station_id, station_name, station_code, city, is_online, is_active")
          .eq("is_active", true)
          .order("station_name"),
        supabase
          .from("fuel_types")
          .select("fuel_type_id, fuel_name, color_code, price_per_liter")
          .eq("is_active", true)
          .order("fuel_name"),
        supabase
          .from("pumps")
          .select("pump_id, pump_name, station_id, fuel_type_id, is_active")
          .eq("is_active", true)
          .order("pump_name"),
        supabase
          .from("fuel_refills")
          .select(
            "refill_id, refill_code, pump_id, station_id, fuel_type_id, quantity_liters, cost_per_liter, total_cost, delivery_date, created_at, supplier_name"
          )
          .order("delivery_date", { ascending: false })
          .limit(2500),
        supabase
          .from("sales")
          .select(
            "sale_id, sale_id_no, pump_shift_id, pump_id, station_id, fuel_type_id, attendant_id, liters_sold, amount, total_amount, price_per_liter, payment_method, transaction_status, customer_mobile_no, mpesa_receipt_number, created_at"
          )
          .order("created_at", { ascending: false })
          .limit(5000),
        supabase
          .from("pump_shifts")
          .select(
            "pump_shift_id, pump_id, station_id, attendant_id, opening_reading, closing_reading, opening_dipstick_reading, closing_dipstick_reading, opening_time, closing_time, total_liters, total_sales, cash_sales, mpesa_sales, credit_sales, is_closed, fuel_price_per_liter, handover_notes, attendant:users_new(full_name)"
          )
          .order("opening_time", { ascending: false })
          .limit(1200),
        supabase
          .from("dip_readings")
          .select("dip_reading_id, station_id, fuel_type_id, reading_liters, reading_type, created_at, notes")
          .order("created_at", { ascending: false })
          .limit(400),
      ])

      if (stRes.error) throw stRes.error
      if (pmpRes.error) throw pmpRes.error

      setStations(stRes.data || [])
      setFuelTypes(ftRes.data || [])
      setPumps(pmpRes.data || [])
      setRefills(refRes.data || [])
      setSales(saleRes.data || [])
      setPumpShifts((shRes.data as PumpShiftRecord[]) || [])
      setDipReadings(dipRes.data || [])
    } catch (error) {
      toast.error("Failed to Load Hardware Data", getErrorMessage(error, "Database query failed"))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    fetchData(false)
  }, [fetchData])

  // Master intelligence engine across active date window
  const intelligence = useMemo(
    () =>
      buildStationPumpIntelligence({
        stations,
        pumps,
        fuelTypes,
        refills,
        sales,
        pumpShifts,
        dipReadings,
        dateFrom,
        dateTo,
      }),
    [stations, pumps, fuelTypes, refills, sales, pumpShifts, dipReadings, dateFrom, dateTo]
  )

  // Filtered pumps by station, fuel grade, health status, and search query
  const filteredPumps = useMemo(() => {
    let list = intelligence.enrichedPumps

    if (filterStation !== "") {
      list = list.filter((p) => p.station_id === Number(filterStation))
    }
    if (filterFuel !== "") {
      list = list.filter((p) => p.fuel_type_id === Number(filterFuel))
    }
    if (statusFilter === "open_shift") {
      list = list.filter((p) => p.hasOpenShift)
    } else if (statusFilter !== "all") {
      list = list.filter((p) => p.healthStatus === statusFilter)
    }

    if (searchQuery.trim() !== "") {
      const q = searchQuery.trim().toLowerCase()
      list = list.filter(
        (p) =>
          p.pump_name.toLowerCase().includes(q) ||
          p.pump_code.toLowerCase().includes(q) ||
          p.stationName.toLowerCase().includes(q) ||
          p.fuelName.toLowerCase().includes(q) ||
          (p.activeAttendantName || "").toLowerCase().includes(q) ||
          (p.lastAttendantName || "").toLowerCase().includes(q)
      )
    }
    return list
  }, [intelligence.enrichedPumps, filterStation, filterFuel, statusFilter, searchQuery])

  // Stations shown in visual board
  const activeStationBlocks = useMemo(() => {
    const hasNarrowFilter =
      filterStation !== "" || filterFuel !== "" || statusFilter !== "all" || searchQuery.trim() !== ""
    const matchingStations = stations.filter((s) =>
      hasNarrowFilter ? filteredPumps.some((p) => p.station_id === s.station_id) : true
    )
    return groupPumpsByStation(matchingStations, filteredPumps)
  }, [stations, filteredPumps, filterStation, filterFuel, statusFilter, searchQuery])

  // Filtered totals for KPI hero strip
  const filteredTotals = useMemo(() => {
    const purchased = filteredPumps.reduce((s, p) => s + p.purchasedLiters, 0)
    const sold = filteredPumps.reduce((s, p) => s + p.soldLiters, 0)
    const available = filteredPumps.reduce((s, p) => s + p.availableLiters, 0)
    const revenue = filteredPumps.reduce((s, p) => s + p.revenueKes, 0)
    const mpesa = filteredPumps.reduce((s, p) => s + p.mpesaKes, 0)
    const cash = filteredPumps.reduce((s, p) => s + p.cashKes, 0)
    const credit = filteredPumps.reduce((s, p) => s + p.creditKes, 0)
    const openShifts = filteredPumps.reduce((s, p) => s + p.openShiftCount, 0)
    const txCount = filteredPumps.reduce((s, p) => s + p.validTxCount, 0)
    const meterVariance = filteredPumps.reduce((s, p) => s + p.meterVsPosVarianceLiters, 0)
    const alerts = filteredPumps.filter((p) => p.healthStatus !== "HEALTHY").length

    return {
      purchased,
      sold,
      available,
      revenue,
      mpesa,
      cash,
      credit,
      openShifts,
      txCount,
      meterVariance,
      alerts,
    }
  }, [filteredPumps])

  // Real data-driven KPI wave trends
  const kpiSeries = useMemo(() => {
    const flow = intelligence.dailyFlow
    return {
      refills: flow.map((d) => d.refilledLiters),
      sold: flow.map((d) => d.soldLiters),
      revenue: flow.map((d) => d.revenueKes),
      tx: flow.map((d) => d.txCount),
      availByPump: filteredPumps.map((p) => p.availableLiters),
      varianceByPump: filteredPumps.map((p) => Math.abs(p.meterVsPosVarianceLiters)),
    }
  }, [intelligence.dailyFlow, filteredPumps])

  const hasActiveFilters =
    datePreset !== "all" ||
    dateFrom !== "" ||
    dateTo !== "" ||
    filterStation !== "" ||
    filterFuel !== "" ||
    statusFilter !== "all" ||
    searchQuery.trim() !== ""

  const clearAllFilters = () => {
    applyPreset("all")
    setFilterStation("")
    setFilterFuel("")
    setStatusFilter("all")
    setSearchQuery("")
  }

  // Excel (.xls) Export
  const exportToExcel = () => {
    let html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
      body{font-family:'Segoe UI',Tahoma,sans-serif}
      .header{background:linear-gradient(135deg,#071b45,#1d4ed8);color:#fff;padding:18px;text-align:center}
      table{width:100%;border-collapse:collapse;margin-top:10px}
      th{background:#1e3a8a;color:#fff;padding:10px 8px;text-align:left;font-size:11px;text-transform:uppercase}
      td{padding:8px;border-bottom:1px solid #e2e8f0;font-size:12px}
      tr:nth-child(even){background:#f8fafc}
    </style></head><body>
    <div class="header"><h1>ALPHA ENERGY · STATION &amp; PUMP INVENTORY REPORT</h1><p>Generated ${new Date().toLocaleString()}</p></div>
    <table><thead><tr>
      <th>Pump</th><th>Code</th><th>Station</th><th>Fuel Grade</th><th>Rate/L</th>
      <th>Shift Status</th><th>Refilled (L)</th><th>Sold (L)</th><th>Available (L)</th>
      <th>Tank Dip (L)</th><th>Meter Var (L)</th><th>M-Pesa</th><th>Cash</th><th>Credit</th><th>Total Revenue</th><th>Health</th>
    </tr></thead><tbody>`

    filteredPumps.forEach((p) => {
      html += `<tr>
        <td><b>${p.pump_name}</b></td>
        <td>${p.pump_code}</td>
        <td>${p.stationName}</td>
        <td>${p.fuelName}</td>
        <td>${p.pricePerLiter > 0 ? formatExactPrice(p.pricePerLiter) : "—"}</td>
        <td>${p.hasOpenShift ? `OPEN (${p.activeAttendantName})` : "IDLE"}</td>
        <td>${p.purchasedLiters.toFixed(1)}</td>
        <td>${p.soldLiters.toFixed(1)}</td>
        <td>${p.availableLiters.toFixed(1)}</td>
        <td>${p.tankDipLiters !== null ? p.tankDipLiters.toFixed(1) : "—"}</td>
        <td>${p.meterVsPosVarianceLiters.toFixed(1)}</td>
        <td>${formatCurrency(p.mpesaKes)}</td>
        <td>${formatCurrency(p.cashKes)}</td>
        <td>${formatCurrency(p.creditKes)}</td>
        <td><b>${formatCurrency(p.revenueKes)}</b></td>
        <td>${p.healthStatus}</td>
      </tr>`
    })
    html += `</tbody></table></body></html>`

    const blob = new Blob([html], { type: "application/vnd.ms-excel" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `Alpha_Energy_Station_Pumps_${new Date().toISOString().slice(0, 10)}.xls`
    a.click()
    URL.revokeObjectURL(url)
    toast.success("Excel Exported", `${filteredPumps.length} pump records exported`)
  }

  // CSV Export
  const exportToCsv = () => {
    if (filteredPumps.length === 0) {
      toast.error("Nothing to Export", "No pumps match active filters")
      return
    }
    const headers = [
      "Pump_Name",
      "Pump_Code",
      "Station",
      "Fuel_Grade",
      "Unit_Price_KES",
      "Open_Shift_Attendant",
      "Refilled_L",
      "Sold_L",
      "Available_L",
      "Tank_Dip_L",
      "Meter_Variance_L",
      "Mpesa_KES",
      "Cash_KES",
      "Credit_KES",
      "Total_Revenue_KES",
      "Health",
    ]
    const csvRows = [
      headers.join(","),
      ...filteredPumps.map((p) =>
        [
          `"${p.pump_name}"`,
          `"${p.pump_code}"`,
          `"${p.stationName}"`,
          `"${p.fuelName}"`,
          p.pricePerLiter,
          `"${p.activeAttendantName || "Idle"}"`,
          p.purchasedLiters.toFixed(2),
          p.soldLiters.toFixed(2),
          p.availableLiters.toFixed(2),
          p.tankDipLiters !== null ? p.tankDipLiters.toFixed(2) : "",
          p.meterVsPosVarianceLiters.toFixed(2),
          p.mpesaKes,
          p.cashKes,
          p.creditKes,
          p.revenueKes,
          `"${p.healthStatus}"`,
        ].join(",")
      ),
    ]
    const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `alpha-station-pumps-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success("CSV Exported", `${filteredPumps.length} pump telemetry rows exported`)
  }

  return (
    <DashboardLayout>
      <div className="space-y-5">
        {/* 1. EXECUTIVE PEARL COMMAND HEADER */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_30px_rgba(15,40,95,0.07)] p-4 sm:p-5 space-y-3.5 no-print">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className="w-12 h-12 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-[0_8px_22px_rgba(37,99,235,0.28)] ring-1 ring-white/40"
                style={{ background: "linear-gradient(135deg, #071b45 0%, #2563eb 50%, #059669 100%)" }}
              >
                <Fuel className="w-6 h-6 text-emerald-300" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight truncate">
                    Station &amp; Pump Inventory Command Center
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10.5px] font-extrabold">
                    <ShieldCheck className="w-3 h-3" />
                    {intelligence.totals.stationsOnline}/{intelligence.totals.totalStations} Online ·{" "}
                    {filteredPumps.length} Nozzles · {filteredTotals.openShifts} Open Shifts
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  Real-time fuel nozzle volumes, tank dipstick baselines, meter calibration variance &amp; tender breakdown
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="hidden 2xl:flex items-center gap-1.5 mr-1">
                <Link
                  href="/dashboard/stock-tracking"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#f4f8ff] hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold transition"
                >
                  <Gauge className="w-3.5 h-3.5" /> Stock Audit
                </Link>
                <Link
                  href="/dashboard/refills"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#ecfdf5] hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold transition"
                >
                  <Truck className="w-3.5 h-3.5" /> Refills
                </Link>
                <Link
                  href="/dashboard/shifts"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#f5f3ff] hover:bg-purple-100 text-purple-700 border border-purple-200 text-xs font-bold transition"
                >
                  <Activity className="w-3.5 h-3.5" /> Shifts
                </Link>
                <Link
                  href="/dashboard/sales"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 text-xs font-bold transition"
                >
                  <Wallet className="w-3.5 h-3.5" /> Sales POS
                </Link>
              </div>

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
                <Printer className="w-3.5 h-3.5" /> Print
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

          {/* Interactive Window & Filter Control Deck */}
          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              {/* Quick Window Presets */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 mr-1">
                  <Filter className="w-3.5 h-3.5 text-blue-600" /> Window:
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
                        : "bg-[#f4f7fc] text-slate-600 hover:bg-blue-50 hover:text-blue-700"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* View Mode Switcher */}
              <div className="flex items-center gap-1 bg-[#f4f7fc] p-1 rounded-full border border-slate-200/80">
                {[
                  { id: "all" as const, label: "All Views", icon: LayersIconFallback },
                  { id: "cards" as const, label: "Hardware Cards", icon: LayoutGrid },
                  { id: "grid" as const, label: "Massive Grid", icon: Table2 },
                  { id: "charts" as const, label: "Charts", icon: BarChart3 },
                ].map((v) => {
                  const Icon = v.icon
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setViewSection(v.id)}
                      className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold transition ${
                        viewSection === v.id
                          ? "bg-white text-slate-900 shadow-sm border border-slate-200/70"
                          : "text-slate-500 hover:text-slate-900"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {v.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Dropdown Filters */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
              <div className="relative lg:col-span-2">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search pump, code, station, fuel, attendant..."
                  className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <select
                value={filterStation}
                onChange={(e) => setFilterStation(e.target.value === "" ? "" : Number(e.target.value))}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold text-slate-800 focus:bg-white outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">All Stations ({stations.length})</option>
                {stations.map((s) => (
                  <option key={s.station_id} value={s.station_id}>
                    {s.station_name}
                  </option>
                ))}
              </select>

              <select
                value={filterFuel}
                onChange={(e) => setFilterFuel(e.target.value === "" ? "" : Number(e.target.value))}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold text-slate-800 focus:bg-white outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">All Fuel Grades ({fuelTypes.length})</option>
                {fuelTypes.map((f) => (
                  <option key={f.fuel_type_id} value={f.fuel_type_id}>
                    {f.fuel_name}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold text-slate-800 focus:bg-white outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">All Pump States</option>
                <option value="open_shift">Open Shift Live</option>
                <option value="HEALTHY">Optimal Stock</option>
                <option value="REORDER">Low Stock (&lt;35%)</option>
                <option value="CRITICAL">Critical Stock (&lt;15%)</option>
                <option value="VARIANCE">Meter Variance Alert</option>
              </select>

              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => {
                    setDatePreset("all")
                    setDateFrom(e.target.value)
                  }}
                  className="w-1/2 px-2 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-[11px] font-semibold outline-none focus:border-blue-500"
                  title="From Date"
                />
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => {
                    setDatePreset("all")
                    setDateTo(e.target.value)
                  }}
                  className="w-1/2 px-2 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-[11px] font-semibold outline-none focus:border-blue-500"
                  title="To Date"
                />
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    title="Reset Filters"
                    className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 2. 6-CARD DATA-DRIVEN ULTRA HERO STRIP */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
          <UltraHeroCard
            variant="blue"
            icon={<TrendingUp className="w-4 h-4" />}
            label="Total Refilled"
            value={fmtL(filteredTotals.purchased)}
            badge={`${intelligence.totals.refillCount} Drops`}
            sublabel="Stock added to tanks/pumps"
            trendSeries={kpiSeries.refills}
          />
          <UltraHeroCard
            variant="purple"
            icon={<Fuel className="w-4 h-4" />}
            label="Dispensed Volume"
            value={fmtL(filteredTotals.sold)}
            badge={`${filteredTotals.txCount} Tx`}
            sublabel="Total POS liters pumped"
            trendSeries={kpiSeries.sold}
          />
          <UltraHeroCard
            variant="cyan"
            icon={<Droplets className="w-4 h-4" />}
            label="Available Reserve"
            value={fmtL(filteredTotals.available)}
            badge={
              filteredTotals.purchased > 0
                ? `${Math.min(100, Math.round((filteredTotals.available / filteredTotals.purchased) * 100))}% Left`
                : "Live"
            }
            sublabel="Book balance across nozzles"
            trendSeries={kpiSeries.availByPump}
          />
          <UltraHeroCard
            variant="emerald"
            icon={<Wallet className="w-4 h-4" />}
            label="Forecourt Revenue"
            value={formatCurrency(filteredTotals.revenue)}
            badge="M-Pesa + Cash"
            sublabel={`M-Pesa: ${formatCurrency(filteredTotals.mpesa)}`}
            trendSeries={kpiSeries.revenue}
          />
          <UltraHeroCard
            variant="amber"
            icon={<Gauge className="w-4 h-4" />}
            label="Open Shifts & Meter"
            value={`${filteredTotals.openShifts} / ${filteredPumps.length}`}
            badge={`${filteredTotals.meterVariance >= 0 ? "+" : ""}${filteredTotals.meterVariance.toFixed(0)}L Var`}
            sublabel="Live clocked-in nozzles"
            trendSeries={kpiSeries.tx}
          />
          <UltraHeroCard
            variant="rose"
            icon={<AlertTriangle className="w-4 h-4" />}
            label="Stock & Cal Alerts"
            value={filteredTotals.alerts}
            badge={filteredTotals.alerts > 0 ? "Action Needed" : "All Optimal"}
            sublabel="Low reserve or variance >25L"
            trendSeries={kpiSeries.varianceByPump}
            onClick={() => setStatusFilter(statusFilter === "all" ? "CRITICAL" : "all")}
          />
        </div>

        {/* Loading State */}
        {loading ? (
          <div className="bg-white/95 rounded-[26px] border border-white shadow-sm py-24 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-10 h-10 text-blue-600 animate-spin" />
            <p className="text-sm font-bold text-slate-600">Loading live forecourt pumps, tank dips &amp; sales...</p>
          </div>
        ) : (
          <>
            {/* 3. ANALYTICS & FUEL GRADE MIX CHARTS */}
            {(viewSection === "all" || viewSection === "charts") && (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                <div className="xl:col-span-7">
                  <PumpThroughputChart data={intelligence.dailyFlow} />
                </div>
                <div className="xl:col-span-5">
                  <FuelGradeAndTenderCard
                    fuelRollups={intelligence.fuelRollups}
                    totals={{
                      ...intelligence.totals,
                      activePumps: filteredPumps.length,
                      revenueKes: filteredTotals.revenue,
                      mpesaKes: filteredTotals.mpesa,
                      cashKes: filteredTotals.cash,
                      creditKes: filteredTotals.credit,
                      openShifts: filteredTotals.openShifts,
                    }}
                  />
                </div>
              </div>
            )}

            {/* 4. GROUPED STATION & HARDWARE CARDS */}
            {(viewSection === "all" || viewSection === "cards") && (
              <StationPumpCardsBoard
                stationBlocks={activeStationBlocks}
                onInspectPump={setInspectPump}
              />
            )}

            {/* 5. MASSIVE MULTI-COLUMN DATAGRID */}
            {(viewSection === "all" || viewSection === "grid") && (
              <StationPumpsMassiveDataGrid
                pumps={filteredPumps}
                onInspectPump={setInspectPump}
                onExportExcel={exportToExcel}
                onExportCsv={exportToCsv}
              />
            )}
          </>
        )}
      </div>

      {/* 6. DEEP NOZZLE TELEMETRY INSPECTOR MODAL */}
      <PumpDeepInspectorModal pump={inspectPump} onClose={() => setInspectPump(null)} />
    </DashboardLayout>
  )
}

function LayersIconFallback({ className }: { className?: string }) {
  return <Building2 className={className} />
}
