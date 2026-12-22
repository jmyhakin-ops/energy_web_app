"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import Link from "next/link"
import {
  Wallet,
  Download,
  RefreshCw,
  Fuel,
  Plus,
  FileSpreadsheet,
  Filter,
  Droplets,
  Smartphone,
  Banknote,
  Building2,
  AlertTriangle,
  Search,
  Layers,
  BarChart3,
  Table2,
  Printer,
  RotateCcw,
  Activity,
  Gauge,
  ShieldCheck,
} from "lucide-react"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { UltraHeroCard } from "@/components/ui/ultra-hero-card"
import { toast } from "@/components/ui/toast"
import { formatCurrency, formatExactPrice, getErrorMessage } from "@/lib/utils"
import { supabase, isSupabaseConfigured } from "@/lib/supabase"
import {
  enrichSalesRecords,
  buildDailySalesTrend,
  buildSalesLeaderboard,
  toSalesNairobiDateKey,
  type SaleRecord,
  type StationOption,
  type PumpOption,
  type FuelTypeOption,
  type UserOption,
  type ShiftOption,
  type PumpShiftOption,
  type EnrichedSale,
} from "@/components/sales/sales-intelligence"
import {
  SalesTrendSvgChart,
  TenderAndMixCard,
  SaleReceiptModal,
  UltraAddSaleModal,
  type TenderFilterKey,
} from "@/components/sales/sales-visuals"
import { SalesMassiveDataGrid } from "@/components/sales/sales-datagrid"
import {
  buildReceiptDataFromGeneralSale,
  printCreditThermalReceipt,
} from "@/lib/credit-receipt-print"

type ViewSection = "all" | "analytics" | "grid"
type DatePreset = "today" | "7d" | "30d" | "90d" | "all"

function isoDateDaysAgo(days: number): string {
  const dt = new Date(Date.now() - days * 86_400_000)
  return toSalesNairobiDateKey(dt.toISOString())
}

export default function SalesPage() {
  const [sales, setSales] = useState<SaleRecord[]>([])
  const [totalSalesCount, setTotalSalesCount] = useState(0)
  const [stations, setStations] = useState<StationOption[]>([])
  const [pumps, setPumps] = useState<PumpOption[]>([])
  const [fuelTypes, setFuelTypes] = useState<FuelTypeOption[]>([])
  const [users, setUsers] = useState<UserOption[]>([])
  const [shifts, setShifts] = useState<ShiftOption[]>([])
  const [pumpShifts, setPumpShifts] = useState<PumpShiftOption[]>([])

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [showAddModal, setShowAddModal] = useState(false)
  const [inspectSale, setInspectSale] = useState<EnrichedSale | null>(null)

  // Filters & Layout State
  const [datePreset, setDatePreset] = useState<DatePreset>("all")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [selectedStation, setSelectedStation] = useState<number | null>(null)
  const [selectedPump, setSelectedPump] = useState<number | null>(null)
  const [selectedFuelType, setSelectedFuelType] = useState<number | null>(null)
  const [selectedUser, setSelectedUser] = useState<number | null>(null)
  const [selectedShift, setSelectedShift] = useState<number | null>(null)
  const [selectedPumpShiftId, setSelectedPumpShiftId] = useState<number | null>(null)
  const [activeTender, setActiveTender] = useState<TenderFilterKey>("all")
  const [searchQuery, setSearchQuery] = useState("")
  const [viewSection, setViewSection] = useState<ViewSection>("all")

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
      toast.error("Database not configured", "Please configure Supabase")
      setLoading(false)
      return
    }
    if (isManual) setRefreshing(true)
    else setLoading(true)

    try {
      // Query sales directly for selected closed/live shift or EAT date range so records never miss due to 2500 cap
      let salesQ = supabase
        .from("sales")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(3500)

      if (selectedPumpShiftId) {
        salesQ = salesQ.eq("pump_shift_id", selectedPumpShiftId)
      } else {
        if (dateFrom) salesQ = salesQ.gte("created_at", `${dateFrom}T00:00:00+03:00`)
        if (dateTo) salesQ = salesQ.lte("created_at", `${dateTo}T23:59:59+03:00`)
      }

      const [stRes, pmpRes, ftRes, usrRes, shRes, psRes, salesRes, countRes] = await Promise.all([
        supabase.from("stations").select("*").eq("is_active", true).order("station_name"),
        supabase.from("pumps").select("pump_id, pump_name, station_id, fuel_type_id").eq("is_active", true).order("pump_name"),
        supabase.from("fuel_types").select("fuel_type_id, fuel_name, color_code, price_per_liter").eq("is_active", true).order("fuel_name"),
        // Include closed-shift (locked / is_active=false) pump attendants so Day/Night & historical shift filters work
        supabase.from("users_new").select("user_id, full_name, is_active, role_id").order("full_name"),
        supabase.from("shifts").select("shift_id, shift_name").order("shift_name"),
        supabase
          .from("pump_shifts")
          .select("pump_shift_id, pump_id, shift_id, attendant_id, is_closed, opening_time, closing_time, handover_notes")
          .order("opening_time", { ascending: false })
          .limit(1000),
        salesQ,
        supabase.from("sales").select("sale_id", { count: "exact", head: true }),
      ])

      if (salesRes.error) throw salesRes.error

      setStations((stRes.data || []) as StationOption[])
      setPumps((pmpRes.data || []) as PumpOption[])
      setFuelTypes((ftRes.data || []) as FuelTypeOption[])
      setUsers((usrRes.data || []) as UserOption[])
      setShifts((shRes.data || []) as ShiftOption[])
      setPumpShifts((psRes.data || []) as PumpShiftOption[])
      setSales((salesRes.data || []) as SaleRecord[])
      setTotalSalesCount(countRes.count || salesRes.data?.length || 0)
    } catch (error: unknown) {
      console.error("Failed loading sales workspace:", error)
      toast.error("Failed to Load Sales", getErrorMessage(error, "Database query failed"))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [dateFrom, dateTo, selectedPumpShiftId])

  useEffect(() => {
    fetchData(false)
  }, [fetchData])

  const handleAddSale = async (data: Record<string, unknown>) => {
    if (!supabase) throw new Error("Database not configured")
    const { error } = await supabase.from("sales").insert([data])
    if (error) throw error

    const saleTotal = Number(data.total_amount ?? data.amount ?? 0)
    const isCreditSale =
      String(data.payment_method || "").toLowerCase() === "credit" ||
      String(data.transaction_status || "").toUpperCase() === "CREDIT"

    if (isCreditSale && saleTotal > 0) {
      const custInput = String(data.customer_mobile_no || "").trim()
      const custDigits = custInput.replace(/\D/g, "")
      const { data: custRows } = await supabase
        .from("credit_customers")
        .select("credit_customer_id, customer_name, phone, outstanding_balance")
        .eq("is_active", true)

      const matched = (custRows || []).find((c) => {
        const name = String(c.customer_name || "").trim()
        const phoneDigits = String(c.phone || "").replace(/\D/g, "")
        return (
          (custInput && name.toLowerCase() === custInput.toLowerCase()) ||
          (custDigits.length >= 9 && phoneDigits.endsWith(custDigits.slice(-9)))
        )
      })

      if (matched) {
        const nextBalance = Number(matched.outstanding_balance || 0) + saleTotal
        const { error: balErr } = await supabase
          .from("credit_customers")
          .update({ outstanding_balance: nextBalance, updated_at: new Date().toISOString() })
          .eq("credit_customer_id", matched.credit_customer_id)
        if (balErr) {
          toast.warning("Sale saved, balance sync delayed", balErr.message)
        }
      }
    }

    toast.success(
      "Sale Recorded",
      `${formatCurrency(saleTotal)} · ${Number(data.liters_sold || 0).toFixed(2)} L`
    )
    await fetchData(true)
  }

  // Enrich all loaded sales records
  const enrichedAll = useMemo(
    () =>
      enrichSalesRecords({
        sales,
        stations,
        pumps,
        fuelTypes,
        users,
        shifts,
        pumpShifts,
      }),
    [sales, stations, pumps, fuelTypes, users, shifts, pumpShifts]
  )

  // Window + Dropdown + Search filtered (before tender tab selection so counts stay visible)
  const filteredBase = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return enrichedAll.filter((r) => {
      if (selectedPumpShiftId && r.raw.pump_shift_id !== selectedPumpShiftId) return false
      if (!selectedPumpShiftId && (dateFrom || dateTo)) {
        const saleDate = toSalesNairobiDateKey(r.raw.created_at)
        if (!saleDate) return false
        if (dateFrom && saleDate < dateFrom) return false
        if (dateTo && saleDate > dateTo) return false
      }
      if (selectedStation && r.raw.station_id !== selectedStation) return false
      if (selectedPump && r.raw.pump_id !== selectedPump) return false
      if (selectedFuelType && r.fuelTypeId !== selectedFuelType) return false
      if (selectedUser && r.raw.attendant_id !== selectedUser) return false
      if (selectedShift && r.shiftId !== selectedShift) return false
      if (!q) return true
      return (
        r.receiptNo.toLowerCase().includes(q) ||
        r.stationName.toLowerCase().includes(q) ||
        r.pumpName.toLowerCase().includes(q) ||
        r.fuelName.toLowerCase().includes(q) ||
        r.attendantName.toLowerCase().includes(q) ||
        (r.mpesaCode || "").toLowerCase().includes(q) ||
        (r.phoneOrCustomer || "").toLowerCase().includes(q)
      )
    })
  }, [
    enrichedAll,
    dateFrom,
    dateTo,
    selectedStation,
    selectedPump,
    selectedFuelType,
    selectedUser,
    selectedShift,
    selectedPumpShiftId,
    searchQuery,
  ])

  const tenderCounts = useMemo(() => {
    let mpesa = 0
    let cash = 0
    let credit = 0
    let failed = 0
    let pending = 0
    for (const r of filteredBase) {
      if (r.paymentType === "mpesa_success") mpesa++
      else if (r.paymentType === "cash") cash++
      else if (r.paymentType === "credit") credit++
      else if (r.paymentType === "mpesa_cancelled" || r.paymentType === "mpesa_failed") failed++
      else if (r.paymentType === "mpesa_pending") pending++
    }
    return { mpesa, cash, credit, failed, pending }
  }, [filteredBase])

  const displayedSales = useMemo(() => {
    if (activeTender === "all") return filteredBase
    if (activeTender === "failed") {
      return filteredBase.filter(
        (r) => r.paymentType === "mpesa_cancelled" || r.paymentType === "mpesa_failed"
      )
    }
    return filteredBase.filter((r) => r.paymentType === activeTender)
  }, [filteredBase, activeTender])

  // Hero Stats from filteredBase (reflecting active dimension filters)
  const heroStats = useMemo(() => {
    const valid = filteredBase.filter((r) => r.isValidSale)
    const totalRevenue = valid.reduce((s, r) => s + r.amountKes, 0)
    const mpesaRevenue = valid.filter((r) => r.paymentType === "mpesa_success").reduce((s, r) => s + r.amountKes, 0)
    const cashRevenue = valid.filter((r) => r.paymentType === "cash").reduce((s, r) => s + r.amountKes, 0)
    const creditRevenue = valid.filter((r) => r.paymentType === "credit").reduce((s, r) => s + r.amountKes, 0)
    const totalLiters = valid.reduce((s, r) => s + r.litersSold, 0)
    const avgTicket = valid.length > 0 ? totalRevenue / valid.length : 0
    const failedRows = filteredBase.filter(
      (r) => r.paymentType === "mpesa_cancelled" || r.paymentType === "mpesa_failed"
    )
    const failedAttemptKes = failedRows.reduce((s, r) => s + r.amountKes, 0)

    const pct = (part: number) => (totalRevenue > 0 ? `${Math.round((part / totalRevenue) * 100)}%` : "0%")
    return {
      totalRevenue,
      validCount: valid.length,
      avgTicket,
      totalLiters,
      mpesaRevenue,
      mpesaPct: pct(mpesaRevenue),
      cashRevenue,
      cashPct: pct(cashRevenue),
      creditRevenue,
      creditPct: pct(creditRevenue),
      failedCount: failedRows.length,
      failedAttemptKes,
    }
  }, [filteredBase])

  const dailyTrend = useMemo(() => buildDailySalesTrend(filteredBase), [filteredBase])
  const fuelLeaderboard = useMemo(() => buildSalesLeaderboard(filteredBase, "fuel"), [filteredBase])
  const pumpLeaderboard = useMemo(() => buildSalesLeaderboard(filteredBase, "pump"), [filteredBase])
  const attendantLeaderboard = useMemo(
    () => buildSalesLeaderboard(filteredBase, "attendant"),
    [filteredBase]
  )

  const stationPumps = useMemo(
    () => (selectedStation ? pumps.filter((p) => p.station_id === selectedStation) : pumps),
    [pumps, selectedStation]
  )

  const clearFilters = () => {
    applyPreset("all")
    setSelectedStation(null)
    setSelectedPump(null)
    setSelectedFuelType(null)
    setSelectedUser(null)
    setSelectedShift(null)
    setSelectedPumpShiftId(null)
    setActiveTender("all")
    setSearchQuery("")
  }

  const handleSelectClosedOrLiveShift = (rawVal: string) => {
    if (!rawVal) {
      setSelectedPumpShiftId(null)
      return
    }
    const psId = Number(rawVal)
    setSelectedPumpShiftId(psId)
    const ps = pumpShifts.find((p) => p.pump_shift_id === psId)
    if (ps) {
      if (ps.opening_time) {
        const openKey = toSalesNairobiDateKey(ps.opening_time)
        const closeKey = ps.closing_time ? toSalesNairobiDateKey(ps.closing_time) : isoDateDaysAgo(0)
        setDatePreset("all")
        setDateFrom(openKey)
        setDateTo(closeKey >= openKey ? closeKey : openKey)
      }
      setSelectedShift(ps.shift_id || null)
      setSelectedUser(ps.attendant_id || null)
      setSelectedPump(ps.pump_id || null)
    }
  }

  const hasCustomFilters =
    datePreset !== "all" ||
    dateFrom !== "" ||
    dateTo !== "" ||
    selectedStation !== null ||
    selectedPump !== null ||
    selectedFuelType !== null ||
    selectedUser !== null ||
    selectedShift !== null ||
    selectedPumpShiftId !== null ||
    activeTender !== "all" ||
    searchQuery.trim() !== ""

  // Styled Excel Export (.xls)
  const exportToExcel = () => {
    const filterParts: string[] = []
    if (dateFrom) filterParts.push(`From: ${dateFrom}`)
    if (dateTo) filterParts.push(`To: ${dateTo}`)
    if (selectedStation) filterParts.push(`Station: ${stations.find((s) => s.station_id === selectedStation)?.station_name}`)
    if (selectedPump) filterParts.push(`Pump: ${pumps.find((p) => p.pump_id === selectedPump)?.pump_name}`)
    if (selectedUser) filterParts.push(`Attendant: ${users.find((u) => u.user_id === selectedUser)?.full_name}`)
    if (selectedShift) filterParts.push(`Shift: ${shifts.find((s) => s.shift_id === selectedShift)?.shift_name}`)
    const filterSummary = filterParts.length > 0 ? filterParts.join(" | ") : "All Records"

    let html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
      body{font-family:'Segoe UI',Tahoma,sans-serif}
      .header{background:linear-gradient(135deg,#071b45,#1d4ed8);color:#fff;padding:18px;text-align:center}
      table{width:100%;border-collapse:collapse;margin-top:10px}
      th{background:#1e3a8a;color:#fff;padding:10px 8px;text-align:left;font-size:11px;text-transform:uppercase}
      td{padding:8px;border-bottom:1px solid #e2e8f0;font-size:12px}
      tr:nth-child(even){background:#f8fafc}
    </style></head><body>
    <div class="header"><h1>ALPHA ENERGY · SALES REPORT</h1><p>${filterSummary} · Generated ${new Date().toLocaleString()}</p></div>
    <table><thead><tr>
      <th>Receipt No</th><th>Station</th><th>Pump</th><th>Fuel</th><th>Rate/L</th><th>Shift</th>
      <th style="text-align:right">Liters</th><th style="text-align:right">Amount</th><th>Payment</th>
      <th>Phone / Customer</th><th>M-Pesa Code</th><th>Attendant</th><th>Date/Time</th>
    </tr></thead><tbody>`

    displayedSales.forEach((r) => {
      const strike = r.isValidSale ? "" : 'style="color:#94a3b8;text-decoration:line-through"'
      html += `<tr>
        <td><b>${r.receiptNo}</b></td>
        <td>${r.stationName}</td>
        <td>${r.pumpName}</td>
        <td>${r.fuelName}</td>
        <td>${r.exactRatePerLiter > 0 ? formatExactPrice(r.exactRatePerLiter) : "—"}</td>
        <td>${r.shiftName}</td>
        <td style="text-align:right" ${strike}>${r.litersSold.toFixed(2)} L</td>
        <td style="text-align:right" ${strike}>${formatCurrency(r.amountKes)}</td>
        <td>${r.paymentType.toUpperCase()}</td>
        <td>${r.phoneOrCustomer || "—"}</td>
        <td>${r.mpesaCode || "—"}</td>
        <td>${r.attendantName}</td>
        <td>${new Date(r.raw.created_at).toLocaleString()}</td>
      </tr>`
    })
    html += `</tbody></table></body></html>`

    const blob = new Blob([html], { type: "application/vnd.ms-excel" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `Alpha_Energy_Sales_${dateFrom || new Date().toISOString().slice(0, 10)}.xls`
    a.click()
    URL.revokeObjectURL(url)
    toast.success("Excel Exported", `${displayedSales.length} sales transactions exported`)
  }

  // Exact CSV Export
  const exportToCsv = () => {
    if (displayedSales.length === 0) {
      toast.error("Nothing to Export", "No transactions match active filters")
      return
    }
    const headers = [
      "Receipt_No",
      "Created_At",
      "Station",
      "Pump",
      "Fuel_Grade",
      "Exact_Rate_KES",
      "Liters_Sold",
      "Amount_KES",
      "Settlement_Status",
      "Phone_Or_Customer",
      "Mpesa_Code",
      "Attendant",
      "Shift",
    ]
    const csvRows = [
      headers.join(","),
      ...displayedSales.map((r) =>
        [
          `"${r.receiptNo}"`,
          `"${r.raw.created_at}"`,
          `"${r.stationName}"`,
          `"${r.pumpName}"`,
          `"${r.fuelName}"`,
          r.exactRatePerLiter,
          r.litersSold.toFixed(2),
          r.amountKes,
          r.paymentType.toUpperCase(),
          `"${r.phoneOrCustomer || ""}"`,
          `"${r.mpesaCode || ""}"`,
          `"${r.attendantName}"`,
          `"${r.shiftName}"`,
        ].join(",")
      ),
    ]
    const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `alpha-energy-sales-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success("CSV Exported", `${displayedSales.length} transactions exported`)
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
                style={{ background: "linear-gradient(135deg, #071b45 0%, #2563eb 50%, #059669 100%)" }}
              >
                <Wallet className="w-6 h-6 text-emerald-300" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight truncate">
                    Sales &amp; POS Intelligence Command Center
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10.5px] font-extrabold">
                    <ShieldCheck className="w-3 h-3" />
                    {totalSalesCount.toLocaleString()} Lifetime Tx · {filteredBase.length} Loaded
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  Real-time forecourt receipts, M-Pesa STK settlement trace, unrounded fuel rate splits &amp; tender analytics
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
                  href="/dashboard/shifts"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#f5f3ff] hover:bg-purple-100 text-purple-700 border border-purple-200 text-xs font-bold transition"
                >
                  <Activity className="w-3.5 h-3.5" /> Shifts
                </Link>
                <Link
                  href="/dashboard/mpesa"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#ecfdf5] hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold transition"
                >
                  <Smartphone className="w-3.5 h-3.5" /> M-Pesa
                </Link>
              </div>

              {/* View Section Switcher */}
              <div className="inline-flex items-center p-1 rounded-full bg-slate-100 border border-slate-200/80">
                {(
                  [
                    { id: "all", label: "Full Command", icon: Layers },
                    { id: "analytics", label: "Charts", icon: BarChart3 },
                    { id: "grid", label: "DataGrid", icon: Table2 },
                  ] as const
                ).map((mode) => {
                  const Icon = mode.icon
                  const act = viewSection === mode.id
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setViewSection(mode.id)}
                      className={`px-2.5 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1 transition ${
                        act ? "bg-slate-900 text-white shadow-xs" : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{mode.label}</span>
                    </button>
                  )
                })}
              </div>

              <Button variant="outline" size="sm" onClick={exportToExcel}>
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Excel</span>
              </Button>
              <Button variant="outline" size="sm" onClick={exportToCsv}>
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">CSV</span>
              </Button>
              <Button variant="outline" size="sm" onClick={() => window.print()}>
                <Printer className="w-3.5 h-3.5" />
              </Button>
              <Button variant="outline" size="sm" onClick={() => fetchData(true)} loading={refreshing}>
                <RefreshCw className="w-3.5 h-3.5" />
              </Button>
              <Button variant="aurora" size="sm" onClick={() => setShowAddModal(true)}>
                <Plus className="w-4 h-4" /> Record Sale
              </Button>
            </div>
          </div>

          {/* Multi-Dimension Filter Dock */}
          <div className="pt-3 border-t border-slate-100 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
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
                    { id: "all", label: "All Loaded" },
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

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-64">
                  <Search className="w-3.5 h-3.5 text-blue-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search RCP #, M-Pesa code, phone, staff..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-full border border-slate-200 bg-[#f5f8fd] text-xs font-semibold text-slate-800 placeholder-slate-400 focus:bg-white focus:border-blue-400 outline-none"
                  />
                </div>
                {hasCustomFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold hover:bg-rose-100 transition shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-8 gap-2.5">
              <div>
                <label className="block text-[9.5px] font-bold uppercase text-slate-400 mb-1">From</label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => {
                    setDateFrom(e.target.value)
                    setDatePreset("all")
                  }}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold text-slate-700 outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-[9.5px] font-bold uppercase text-slate-400 mb-1">To</label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => {
                    setDateTo(e.target.value)
                    setDatePreset("all")
                  }}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold text-slate-700 outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-[9.5px] font-bold uppercase text-slate-400 mb-1">Station</label>
                <select
                  value={selectedStation || ""}
                  onChange={(e) => {
                    setSelectedStation(e.target.value ? Number(e.target.value) : null)
                    setSelectedPump(null)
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
                <label className="block text-[9.5px] font-bold uppercase text-slate-400 mb-1">Pump</label>
                <select
                  value={selectedPump || ""}
                  onChange={(e) => setSelectedPump(e.target.value ? Number(e.target.value) : null)}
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
                  value={selectedFuelType || ""}
                  onChange={(e) => setSelectedFuelType(e.target.value ? Number(e.target.value) : null)}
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
                  value={selectedUser || ""}
                  onChange={(e) => {
                    setSelectedUser(e.target.value ? Number(e.target.value) : null)
                    setSelectedPumpShiftId(null)
                  }}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold text-slate-700 outline-none focus:border-blue-500"
                >
                  <option value="">All Staff</option>
                  {users.map((u) => (
                    <option key={u.user_id} value={u.user_id}>
                      {u.full_name}
                      {u.is_active === false ? " (Closed/Locked)" : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[9.5px] font-bold uppercase text-slate-400 mb-1">Shift Type</label>
                <select
                  value={selectedShift || ""}
                  onChange={(e) => {
                    setSelectedShift(e.target.value ? Number(e.target.value) : null)
                    setSelectedPumpShiftId(null)
                  }}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold text-slate-700 outline-none focus:border-blue-500"
                >
                  <option value="">All Shifts</option>
                  {shifts.map((s) => (
                    <option key={s.shift_id} value={s.shift_id}>
                      {s.shift_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[9.5px] font-bold uppercase text-indigo-500 mb-1">Closed / Live Shift</label>
                <select
                  value={selectedPumpShiftId || ""}
                  onChange={(e) => handleSelectClosedOrLiveShift(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl border border-indigo-200 bg-[#f4f7ff] text-xs font-semibold text-slate-700 outline-none focus:border-indigo-500"
                >
                  <option value="">All Shift Sessions</option>
                  {pumpShifts.map((ps) => {
                    const attName = users.find((u) => u.user_id === ps.attendant_id)?.full_name || `Staff #${ps.attendant_id}`
                    const pumpName = pumps.find((p) => p.pump_id === ps.pump_id)?.pump_name || `Pump #${ps.pump_id}`
                    const shName = shifts.find((s) => s.shift_id === ps.shift_id)?.shift_name || "Shift"
                    const dt = ps.opening_time ? toSalesNairobiDateKey(ps.opening_time) : ""
                    const isLockedRecon = !ps.is_closed && Boolean(ps.handover_notes?.includes("[HANDOVER_LOCKED]"))
                    return (
                      <option key={ps.pump_shift_id} value={ps.pump_shift_id}>
                        {ps.is_closed ? "[Closed]" : isLockedRecon ? "[Sales Locked]" : "[Live]"} #{ps.pump_shift_id} · {attName} · {pumpName} · {shName} ({dt})
                      </option>
                    )
                  })}
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* 2. 6-CARD 3D GLOWING ORB KPI HERO STRIP */}
        <div className="grid grid-cols-2 sm:grid-cols-3 2xl:grid-cols-6 gap-3">
          <UltraHeroCard
            variant="blue"
            icon={<Wallet className="w-4 h-4" />}
            value={formatCurrency(heroStats.totalRevenue)}
            label="Valid Revenue"
            badge={`${heroStats.validCount} Tx`}
            sublabel={`Avg: ${formatCurrency(heroStats.avgTicket)}`}
            trendSeries={dailyTrend.map((d) => d.totalKes)}
            onClick={() => setActiveTender("all")}
          />
          <UltraHeroCard
            variant="cyan"
            icon={<Droplets className="w-4 h-4" />}
            value={`${heroStats.totalLiters.toLocaleString("en-KE", { maximumFractionDigits: 1 })} L`}
            label="Fuel Volume"
            badge="Settled"
            sublabel="Valid tenders only"
            trendSeries={dailyTrend.map((d) => d.liters)}
          />
          <UltraHeroCard
            variant="emerald"
            icon={<Smartphone className="w-4 h-4" />}
            value={formatCurrency(heroStats.mpesaRevenue)}
            label="M-Pesa"
            badge={heroStats.mpesaPct}
            sublabel={`${tenderCounts.mpesa} verified`}
            trendSeries={dailyTrend.map((d) => d.mpesaKes)}
            onClick={() => setActiveTender(activeTender === "mpesa_success" ? "all" : "mpesa_success")}
          />
          <UltraHeroCard
            variant="amber"
            icon={<Banknote className="w-4 h-4" />}
            value={formatCurrency(heroStats.cashRevenue)}
            label="Cash"
            badge={heroStats.cashPct}
            sublabel={`${tenderCounts.cash} tickets`}
            trendSeries={dailyTrend.map((d) => d.cashKes)}
            onClick={() => setActiveTender(activeTender === "cash" ? "all" : "cash")}
          />
          <UltraHeroCard
            variant="purple"
            icon={<Building2 className="w-4 h-4" />}
            value={formatCurrency(heroStats.creditRevenue)}
            label="Credit / Fleet"
            badge={heroStats.creditPct}
            sublabel={`${tenderCounts.credit} dispatches`}
            trendSeries={dailyTrend.map((d) => d.creditKes)}
            onClick={() => setActiveTender(activeTender === "credit" ? "all" : "credit")}
          />
          <UltraHeroCard
            variant="rose"
            icon={<AlertTriangle className="w-4 h-4" />}
            value={String(heroStats.failedCount)}
            label="Failed STK"
            badge={`${tenderCounts.pending} Pend`}
            sublabel={formatCurrency(heroStats.failedAttemptKes)}
            trendSeries={dailyTrend.map((d) => d.failedCount)}
            onClick={() => setActiveTender(activeTender === "failed" ? "all" : "failed")}
          />
        </div>

        {/* 3. VISUAL ANALYTICS & ATTRIBUTION SUITE */}
        {(viewSection === "all" || viewSection === "analytics") && (
          <div className="space-y-4">
            <SalesTrendSvgChart data={dailyTrend} />
            <TenderAndMixCard
              rows={filteredBase}
              fuelLeaderboard={fuelLeaderboard}
              pumpLeaderboard={pumpLeaderboard}
              attendantLeaderboard={attendantLeaderboard}
              activeTender={activeTender}
              onSelectTender={setActiveTender}
            />
          </div>
        )}

        {/* 4. SUPER MASSIVE COLORFUL INTELLIGENT SALES DATAGRID */}
        {(viewSection === "all" || viewSection === "grid") && (
          <SalesMassiveDataGrid
            loading={loading}
            rows={displayedSales}
            allRowsInWindowCount={filteredBase.length}
            tenderCounts={tenderCounts}
            activeTender={activeTender}
            onSelectTender={setActiveTender}
            onInspectSale={(s) => setInspectSale(s)}
            onPrintThermalSale={(s) => {
              const ok = printCreditThermalReceipt(
                buildReceiptDataFromGeneralSale(s, stations),
                { autoPrint: true, widthMm: 80 }
              )
              if (!ok) toast.error("Popup Blocked", "Allow popups in your browser to print thermal receipt")
            }}
          />
        )}
      </div>

      {/* Receipt Inspection Modal */}
      {inspectSale && (
        <SaleReceiptModal
          sale={inspectSale}
          stations={stations}
          onClose={() => setInspectSale(null)}
        />
      )}

      {/* Ultra Record Sale Modal */}
      {showAddModal && (
        <UltraAddSaleModal
          stations={stations}
          pumps={pumps}
          fuelTypes={fuelTypes}
          users={users}
          shifts={shifts}
          pumpShifts={pumpShifts}
          nextSaleNumber={totalSalesCount}
          onSave={handleAddSale}
          onClose={() => setShowAddModal(false)}
        />
      )}
    </DashboardLayout>
  )
}
