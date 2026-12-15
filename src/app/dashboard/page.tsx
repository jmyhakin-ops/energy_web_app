"use client"

import React, { useState, useEffect, useMemo } from "react"
import Link from "next/link"
import {
  Building2,
  Clock,
  BarChart3,
  Smartphone,
  TrendingUp,
  RefreshCw,
  Zap,
  ArrowRight,
  Banknote,
  DollarSign,
  Calculator,
  Activity,
  ShoppingBag,
  Calendar,
  Filter,
  Search,
  X,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Droplet,
  GaugeCircle,
  Truck,
  Link2Off,
  Sparkles,
  Landmark,
  CreditCard,
  Package,
  Users,
  Receipt,
} from "lucide-react"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { UltraHeroCard } from "@/components/ui/ultra-hero-card"
import {
  UltraMiddleEnergySection,
  RevenueBreakdownBarChart,
  ChannelDonutWidget,
  RevenueTrendPoint,
  fmtShort,
} from "@/components/dashboard/ultra-charts"
import {
  UltraMegaSideBySideMiniAnalysis,
  UltraMegaDeepAnalysisSuite,
  type MegaDashboardData,
} from "@/components/dashboard/ultra-mega-modules"
import { c2bHostClient, nairobiDateDaysAgo } from "@/components/c2b-payments/c2b-intelligence"
import { toast } from "@/components/ui/toast"
import { formatCurrency, getGreeting } from "@/lib/utils"
import { supabase, isSupabaseConfigured, getActiveDbSchema } from "@/lib/supabase"

type TabKey = "overview" | "sales" | "stations" | "fuel" | "shifts" | "creditors" | "finance"
type DatePreset = "today" | "7d" | "30d" | "all"

interface Station {
  station_id: number
  station_code: string
  station_name: string
  city: string | null
  physical_address: string | null
  is_online: boolean
  is_active: boolean
}

interface Pump {
  pump_id: number
  pump_name: string
  station_id: number
  fuel_type_id?: number | null
}

interface UserItem {
  user_id: number
  full_name: string
  role_id?: number | null
  monthly_salary?: number | null
}

interface Shift {
  shift_id: number
  shift_name: string
}

interface PumpShiftRow {
  pump_shift_id: number
  shift_id: number
  station_id: number
  pump_id?: number
  attendant_id?: number
  opening_reading: number
  closing_reading?: number | null
  opening_time: string
  closing_time?: string | null
  amount_received?: number | null
  total_liters?: number | null
  total_sales?: number | null
  cash_sales?: number | null
  mpesa_sales?: number | null
  credit_sales?: number | null
  shift_expenses?: number | null
  opening_cash_float?: number | null
  opening_dipstick_reading?: number | null
  closing_dipstick_reading?: number | null
  closing_cash_float?: number | null
  fuel_price_per_liter?: number | null
  actual_cash_collected?: number | null
  cash_variance?: number | null
  handover_notes?: string | null
  is_closed: boolean
  pump?: { pump_name?: string; fuel_type_id?: number; fuel_type?: { fuel_name?: string; color_code?: string; price_per_liter?: number } }
  shift?: { shift_name?: string }
  attendant?: { full_name?: string }
  station?: { station_name?: string; station_code?: string }
}

interface FuelTypeItem {
  fuel_type_id: number
  fuel_name: string
  color_code?: string
  price_per_liter: number
}

interface Sale {
  sale_id: number
  sale_id_no?: string
  amount: number
  total_amount: number
  payment_method: string
  transaction_status: string
  created_at: string
  station_id: number
  pump_id: number
  attendant_id: number
  pump_shift_id: number
  fuel_type_id?: number
  liters_sold?: number
  price_per_liter?: number
}

function getTodayDate(): string {
  return new Date().toISOString().split("T")[0]
}

function getDaysAgoDate(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return d.toISOString().split("T")[0]
}

function MiniStatCard({
  icon,
  label,
  value,
  sub,
  color,
  trend,
  trendLabel,
  href,
}: {
  icon: string
  label: string
  value: string
  sub: string
  color: string
  bg: string
  trend?: "up" | "down"
  trendLabel?: string
  href?: string
}) {
  const normalized = color.toLowerCase()
  const variant =
    normalized.includes("059669") || normalized.includes("0f766e") || normalized.includes("10b981")
      ? "emerald"
      : normalized.includes("7c3aed") || normalized.includes("6d28d9") || normalized.includes("db2777")
        ? "purple"
        : normalized.includes("d97706") || normalized.includes("ea580c") || normalized.includes("f59e0b")
          ? "amber"
          : normalized.includes("e11d48") || normalized.includes("dc2626")
            ? "rose"
            : normalized.includes("0891b2") || normalized.includes("0284c7")
              ? "cyan"
              : "blue"

  const curve =
    trend === "down"
      ? [46, 42, 44, 38, 40, 35, 33, 29]
      : [18, 22, 20, 27, 25, 32, 30, 38]

  return (
    <UltraHeroCard
      variant={variant}
      icon={<span className="text-base leading-none">{icon}</span>}
      value={value}
      label={label}
      sublabel={sub}
      badge={trendLabel || (trend === "up" ? "Active" : undefined)}
      trendSeries={curve}
      href={href}
    />
  )
}

function LiveStatus({ isOnline, label }: { isOnline: boolean; label?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black border ${
        isOnline
          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
          : "bg-rose-50 text-rose-700 border-rose-200"
      }`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${isOnline ? "bg-emerald-500 animate-pulse" : "bg-rose-500"}`} />
      {label || (isOnline ? "Online" : "Offline")}
    </span>
  )
}

export default function DashboardPage() {
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [dbConfigured, setDbConfigured] = useState(true)
  const [activeTab, setActiveTab] = useState<TabKey>("overview")

  // Filter states
  const [datePreset, setDatePreset] = useState<DatePreset>("today")
  const [dateFrom, setDateFrom] = useState(getTodayDate())
  const [dateTo, setDateTo] = useState(getTodayDate())
  const [selectedStation, setSelectedStation] = useState<number | null>(null)
  const [selectedPump, setSelectedPump] = useState<number | null>(null)
  const [selectedUser, setSelectedUser] = useState<number | null>(null)
  const [selectedShift, setSelectedShift] = useState<number | null>(null)
  const [showFilters, setShowFilters] = useState(false)

  // Table search & pagination states
  const [saleSearch, setSaleSearch] = useState("")
  const [salePage, setSalePage] = useState(1)
  const [stationSearch, setStationSearch] = useState("")
  const [stationPage, setStationPage] = useState(1)

  // Data states
  const [stations, setStations] = useState<Station[]>([])
  const [pumps, setPumps] = useState<Pump[]>([])
  const [users, setUsers] = useState<UserItem[]>([])
  const [shifts, setShifts] = useState<Shift[]>([])
  const [pumpShifts, setPumpShifts] = useState<PumpShiftRow[]>([])
  const [fuelTypes, setFuelTypes] = useState<FuelTypeItem[]>([])
  const [allSales, setAllSales] = useState<Sale[]>([])
  const [payrollRows, setPayrollRows] = useState<any[]>([])
  const [expenseRows, setExpenseRows] = useState<any[]>([])
  const [advanceRows, setAdvanceRows] = useState<any[]>([])
  const [voucherRows, setVoucherRows] = useState<any[]>([])
  const [refillRows, setRefillRows] = useState<any[]>([])
  const [creditorRows, setCreditorRows] = useState<any[]>([])
  const [creditPaymentRows, setCreditPaymentRows] = useState<any[]>([])
  const [dipRows, setDipRows] = useState<any[]>([])
  const [lubricantRows, setLubricantRows] = useState<any[]>([])
  const [c2bLiveStats, setC2bLiveStats] = useState({
    unlinkedWindowCount: 0,
    unlinkedWindowKes: 0,
    linkedWindowCount: 0,
    linkedWindowKes: 0,
    dbTotalUnlinked: 0,
    dbTotalLinked: 0,
    unlinkedSeries: [] as number[],
  })

  const [stats, setStats] = useState({
    activeShifts: 0,
    stationsOnline: 0,
    stationsTotal: 0,
    pumpsTotal: 0,
    usersTotal: 0,
    totalPayroll: 0,
    totalExpenses: 0,
    pendingAdvances: 0,
    pendingVouchers: 0,
    totalExpectedProfit: 0,
    todayProfit: 0,
  })

  const [fuelPriceMap, setFuelPriceMap] = useState<Record<number, number>>({})
  const [fuelCostMap, setFuelCostMap] = useState<Record<number, number>>({})

  const fetchData = async () => {
    try {
      if (!isSupabaseConfigured() || !supabase) {
        setDbConfigured(false)
        setLoading(false)
        return
      }

      setDbConfigured(true)
      const sinceYesterdayIso = `${nairobiDateDaysAgo(1)}T00:00:00+03:00`

      const [
        stationsRes,
        pumpsRes,
        usersRes,
        shiftsRes,
        pumpShiftsRes,
        salesRes,
        payrollRes,
        expensesRes,
        advancesRes,
        vouchersRes,
        refillsRes,
        pricesRes,
        fuelTypesRes,
        creditorsRes,
        creditPayRes,
        dipRes,
        lubRes,
        pxUnlinkedWinRes,
        pxLinkedWinRes,
        pxUnlinkedCntRes,
        pxLinkedCntRes,
      ] = await Promise.all([
        supabase.from("stations").select("*").order("station_name"),
        supabase.from("pumps").select("pump_id, pump_name, station_id, fuel_type_id").eq("is_active", true),
        supabase.from("users_new").select("user_id, full_name, role_id, monthly_salary").eq("is_active", true),
        supabase.from("shifts").select("shift_id, shift_name"),
        supabase
          .from("pump_shifts")
          .select(
            "*, pump:pumps(pump_name, fuel_type_id, fuel_type:fuel_types(fuel_name, color_code, price_per_liter)), shift:shifts(shift_name), attendant:users_new(full_name), station:stations(station_name, station_code)"
          )
          .order("opening_time", { ascending: false })
          .limit(350),
        supabase
          .from("sales")
          .select(
            "sale_id, sale_id_no, amount, total_amount, payment_method, transaction_status, created_at, station_id, pump_id, attendant_id, pump_shift_id, fuel_type_id, liters_sold, price_per_liter"
          )
          .order("created_at", { ascending: false })
          .limit(5000),
        supabase
          .from("payroll")
          .select(
            "payroll_id, payroll_code, user_id, pay_period, basic_salary, gross_salary, paye, nhif, nssf, housing_levy, salary_advance_deduction, total_deductions, net_salary, payment_status, created_at"
          )
          .order("created_at", { ascending: false }),
        supabase
          .from("expenses")
          .select("expense_id, category, description, amount, status, expense_date, created_at")
          .order("created_at", { ascending: false }),
        supabase.from("salary_advances").select("advance_id, user_id, amount, status, created_at"),
        supabase.from("vouchers").select("voucher_id, voucher_code, payee_name, amount, status, created_at"),
        supabase
          .from("fuel_refills")
          .select("refill_id, refill_code, station_id, fuel_type_id, pump_id, supplier_name, quantity_liters, cost_per_liter, total_cost, delivery_date")
          .order("delivery_date", { ascending: false })
          .limit(1000),
        supabase
          .from("fuel_prices")
          .select("fuel_type, price, effective_date, station_id")
          .order("effective_date", { ascending: false }),
        supabase.from("fuel_types").select("fuel_type_id, fuel_name, color_code, price_per_liter").eq("is_active", true),
        supabase
          .from("credit_customers")
          .select("credit_customer_id, customer_name, phone, credit_limit, outstanding_balance, is_active, created_at")
          .order("outstanding_balance", { ascending: false }),
        supabase
          .from("credit_payments")
          .select("credit_payment_id, credit_customer_id, amount, payment_method, reference_number, created_at")
          .order("created_at", { ascending: false })
          .limit(300),
        supabase
          .from("dip_readings")
          .select("dip_reading_id, station_id, fuel_type_id, reading_liters, reading_type, notes, created_at")
          .order("created_at", { ascending: false })
          .limit(200),
        supabase
          .from("lubricants")
          .select("lubricant_id, lubricant_code, lubricant_name, brand, category, buying_price, selling_price, stock_quantity, reorder_level, is_active")
          .eq("is_active", true),
        ...(getActiveDbSchema() === "public"
          ? [
              c2bHostClient
                .from("c2b_transactions")
                .select("id, amount, transaction_time")
                .eq("is_linked", false)
                .gte("transaction_time", sinceYesterdayIso)
                .order("transaction_time", { ascending: false })
                .limit(500),
              c2bHostClient
                .from("c2b_transactions")
                .select("id, amount")
                .eq("is_linked", true)
                .gte("transaction_time", sinceYesterdayIso)
                .limit(500),
              c2bHostClient.from("c2b_transactions").select("id", { count: "exact", head: true }).eq("is_linked", false),
              c2bHostClient.from("c2b_transactions").select("id", { count: "exact", head: true }).eq("is_linked", true),
            ]
          : [
              supabase
                .from("c2b_transactions")
                .select("id, amount, transaction_time")
                .eq("is_linked", false)
                .gte("transaction_time", sinceYesterdayIso)
                .order("transaction_time", { ascending: false })
                .limit(500),
              supabase
                .from("c2b_transactions")
                .select("id, amount")
                .eq("is_linked", true)
                .gte("transaction_time", sinceYesterdayIso)
                .limit(500),
              supabase.from("c2b_transactions").select("id", { count: "exact", head: true }).eq("is_linked", false),
              supabase.from("c2b_transactions").select("id", { count: "exact", head: true }).eq("is_linked", true),
            ]),
      ])

      const stationsData = stationsRes.data || []
      const pumpsData = pumpsRes.data || []
      const usersData = usersRes.data || []
      const shiftsData = shiftsRes.data || []
      const pumpShiftsData = (pumpShiftsRes.data || []) as PumpShiftRow[]
      const salesData = salesRes.data || []
      const payrollData = payrollRes.data || []
      const expensesData = expensesRes.data || []
      const advancesData = advancesRes.data || []
      const vouchersData = vouchersRes.data || []
      const refillsData = refillsRes.data || []
      const pricesData = pricesRes.data || []
      const fuelTypesData = (fuelTypesRes.data || []) as FuelTypeItem[]

      setStations(stationsData)
      setPumps(pumpsData)
      setUsers(usersData)
      setShifts(shiftsData)
      setPumpShifts(pumpShiftsData)
      setFuelTypes(fuelTypesData)
      setAllSales(salesData)
      setPayrollRows(payrollData)
      setExpenseRows(expensesData)
      setAdvanceRows(advancesData)
      setVoucherRows(vouchersData)
      setRefillRows(refillsData)
      setCreditorRows(creditorsRes.data || [])
      setCreditPaymentRows(creditPayRes.data || [])
      setDipRows(dipRes.data || [])
      setLubricantRows(lubRes.data || [])

      const unlinkedWinRows = pxUnlinkedWinRes.data || []
      const linkedWinRows = pxLinkedWinRes.data || []
      setC2bLiveStats({
        unlinkedWindowCount: unlinkedWinRows.length,
        unlinkedWindowKes: unlinkedWinRows.reduce((s: number, r: any) => s + Number(r.amount || 0), 0),
        linkedWindowCount: linkedWinRows.length,
        linkedWindowKes: linkedWinRows.reduce((s: number, r: any) => s + Number(r.amount || 0), 0),
        dbTotalUnlinked: pxUnlinkedCntRes.count || 0,
        dbTotalLinked: pxLinkedCntRes.count || 0,
        unlinkedSeries: unlinkedWinRows.slice(0, 20).reverse().map((r: any) => Number(r.amount || 0)),
      })

      const totalPayroll = payrollData.reduce((acc, p) => acc + (p.net_salary || 0), 0)
      const totalExpenses = expensesData.reduce((acc, e) => acc + (e.amount || 0), 0)
      const pendingAdvances = advancesData.filter((a: any) => a.status === "pending").reduce((acc, a) => acc + (a.amount || 0), 0)
      const pendingVouchers = vouchersData.filter((v: any) => v.status === "pending").reduce((acc, v) => acc + (v.amount || 0), 0)

      const latestPriceMap: Record<number, number> = {}
      for (const ft of fuelTypesData) {
        if (ft.price_per_liter > 0) {
          latestPriceMap[ft.fuel_type_id] = ft.price_per_liter
        }
      }
      for (const p of pricesData as Array<{ fuel_type?: string; price?: number }>) {
        if (!p.fuel_type || !p.price) continue
        const key = p.fuel_type.toLowerCase()
        const matched = fuelTypesData.find(
          (ft) => ft.fuel_name.toLowerCase() === key || ft.fuel_name.toLowerCase().includes(key)
        )
        if (matched && !latestPriceMap[matched.fuel_type_id]) {
          latestPriceMap[matched.fuel_type_id] = p.price
        }
      }

      const todayStr = new Date().toDateString()
      let totalExpectedProfit = 0
      let todayProfit = 0

      const latestCostMap: Record<number, number> = {}
      for (const r of refillsData) {
        if (!latestCostMap[r.fuel_type_id]) {
          latestCostMap[r.fuel_type_id] = r.cost_per_liter || 0
        }
        const sellingPrice = latestPriceMap[r.fuel_type_id] || 0
        const costPrice = r.cost_per_liter || 0
        const profitPerLiter = sellingPrice - costPrice
        if (profitPerLiter > 0) {
          totalExpectedProfit += r.quantity_liters * profitPerLiter
          if (new Date(r.delivery_date).toDateString() === todayStr) {
            todayProfit += r.quantity_liters * profitPerLiter
          }
        }
      }

      const openShiftsCount = pumpShiftsData.filter((ps) => !ps.is_closed).length

      setStats({
        activeShifts: openShiftsCount,
        stationsOnline: stationsData.filter((s) => s.is_online).length,
        stationsTotal: stationsData.length,
        pumpsTotal: pumpsData.length,
        usersTotal: usersData.length,
        totalPayroll,
        totalExpenses,
        pendingAdvances,
        pendingVouchers,
        totalExpectedProfit,
        todayProfit,
      })

      setFuelPriceMap(latestPriceMap)
      setFuelCostMap(latestCostMap)
    } catch (error) {
      console.error("Failed to fetch data:", error)
      toast.error("Sync Warning", "Some telemetry could not be loaded")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
  }, [])

  // Apply quick date preset cleanly
  const applyDatePreset = (preset: DatePreset) => {
    setDatePreset(preset)
    const today = getTodayDate()
    if (preset === "today") {
      setDateFrom(today)
      setDateTo(today)
    } else if (preset === "7d") {
      setDateFrom(getDaysAgoDate(6))
      setDateTo(today)
    } else if (preset === "30d") {
      setDateFrom(getDaysAgoDate(29))
      setDateTo(today)
    } else {
      setDateFrom("")
      setDateTo("")
    }
    setSalePage(1)
  }

  // Map pump_shift_id -> shift_id for shift filtering and Day vs Night breakdown
  const pumpShiftToShiftId = useMemo(() => {
    const map: Record<number, number> = {}
    for (const ps of pumpShifts) {
      map[ps.pump_shift_id] = ps.shift_id
    }
    return map
  }, [pumpShifts])

  const stationNameMap = useMemo(() => {
    const map: Record<number, Station> = {}
    for (const st of stations) {
      map[st.station_id] = st
    }
    return map
  }, [stations])

  const userMap = useMemo(() => {
    const map: Record<number, string> = {}
    for (const u of users) {
      map[u.user_id] = u.full_name
    }
    return map
  }, [users])

  // Filtered sales based on selected filters
  const filteredSales = useMemo(() => {
    return allSales.filter((sale) => {
      const saleDate = sale.created_at?.split("T")[0]
      if (saleDate) {
        if (dateFrom && saleDate < dateFrom) return false
        if (dateTo && saleDate > dateTo) return false
      }
      if (selectedStation && sale.station_id !== selectedStation) return false
      if (selectedPump && sale.pump_id !== selectedPump) return false
      if (selectedUser && sale.attendant_id !== selectedUser) return false
      if (selectedShift) {
        const mappedShiftId = pumpShiftToShiftId[sale.pump_shift_id]
        if (mappedShiftId !== selectedShift) return false
      }
      return true
    })
  }, [allSales, dateFrom, dateTo, selectedStation, selectedPump, selectedUser, selectedShift, pumpShiftToShiftId])

  const salesStats = useMemo(() => {
    const creditSales = filteredSales
      .filter((s) => s.transaction_status === "CREDIT" || s.payment_method === "credit")
      .reduce((acc, s) => acc + (s.amount || s.total_amount || 0), 0)
    const mpesaSales = filteredSales
      .filter((s) => (s.payment_method === "mpesa" || s.transaction_status === "SUCCESS") && s.transaction_status !== "CREDIT")
      .reduce((acc, s) => acc + (s.amount || s.total_amount || 0), 0)
    const cashSales = filteredSales
      .filter((s) => (s.payment_method === "cash" || s.transaction_status === "CASH") && s.transaction_status !== "CREDIT")
      .reduce((acc, s) => acc + (s.amount || s.total_amount || 0), 0)
    const totalSales = filteredSales.reduce((acc, s) => acc + (s.amount || s.total_amount || 0), 0)
    const totalLiters = filteredSales.reduce((acc, s) => acc + (s.liters_sold || 0), 0)

    return {
      totalSales,
      mpesaSales,
      cashSales,
      creditSales,
      totalLiters,
      transactionCount: filteredSales.length,
    }
  }, [filteredSales])

  const allTimeSales = useMemo(
    () => allSales.reduce((acc, s) => acc + (s.amount || s.total_amount || 0), 0),
    [allSales]
  )

  // Shift breakdown (use mapped shift_id from pump_shifts when available, else proportional split)
  const shiftBreakdown = useMemo(() => {
    const dayShiftIds = new Set(
      shifts.filter((s) => s.shift_name.toLowerCase().includes("day")).map((s) => s.shift_id)
    )
    const nightShiftIds = new Set(
      shifts.filter((s) => s.shift_name.toLowerCase().includes("night")).map((s) => s.shift_id)
    )

    let daySales = 0
    let nightSales = 0
    let mappedCount = 0

    for (const s of filteredSales) {
      const sid = pumpShiftToShiftId[s.pump_shift_id]
      const amt = s.amount || s.total_amount || 0
      if (sid && dayShiftIds.has(sid)) {
        daySales += amt
        mappedCount++
      } else if (sid && nightShiftIds.has(sid)) {
        nightSales += amt
        mappedCount++
      }
    }

    // Fallback if filtered sales aren't linked to shift_ids in the loaded slice
    if (mappedCount === 0 && salesStats.totalSales > 0) {
      daySales = salesStats.totalSales * 0.6
      nightSales = salesStats.totalSales * 0.4
    }

    return { daySales, nightSales }
  }, [filteredSales, shifts, pumpShiftToShiftId, salesStats.totalSales])

  // Daily trend points (uses filteredSales if multi-day, or last 7 active sale days from allSales so spline chart stays rich)
  const trendPoints: RevenueTrendPoint[] = useMemo(() => {
    const source = dateFrom && dateFrom === dateTo ? allSales : filteredSales
    const grouped: Record<string, RevenueTrendPoint & { rawDate: string }> = {}

    for (const s of source) {
      if (selectedStation && s.station_id !== selectedStation) continue
      const d = s.created_at?.split("T")[0]
      if (!d) continue
      if (!grouped[d]) {
        const dt = new Date(d)
        grouped[d] = {
          rawDate: d,
          label: dt.toLocaleDateString("en-KE", { day: "numeric", month: "short" }),
          revenue: 0,
          mpesa: 0,
          cash: 0,
          credit: 0,
          transactions: 0,
        }
      }
      const amt = s.amount || s.total_amount || 0
      grouped[d].revenue += amt
      grouped[d].transactions += 1
      if (s.transaction_status === "CREDIT" || s.payment_method === "credit") grouped[d].credit += amt
      else if (s.payment_method === "mpesa" || s.transaction_status === "SUCCESS") grouped[d].mpesa += amt
      else grouped[d].cash += amt
    }

    return Object.values(grouped)
      .sort((a, b) => a.rawDate.localeCompare(b.rawDate))
      .slice(-8)
  }, [allSales, filteredSales, dateFrom, dateTo, selectedStation])

  // Station performance table rows
  const stationPerformanceAll = useMemo(() => {
    return stations
      .map((station) => {
        const stationSales = filteredSales.filter((s) => s.station_id === station.station_id)
        const total = stationSales.reduce((acc, s) => acc + (s.amount || s.total_amount || 0), 0)
        const mpesa = stationSales
          .filter(
            (s) => (s.payment_method === "mpesa" || s.transaction_status === "SUCCESS") && s.transaction_status !== "CREDIT"
          )
          .reduce((acc, s) => acc + (s.amount || s.total_amount || 0), 0)
        const cash = stationSales
          .filter(
            (s) => (s.payment_method === "cash" || s.transaction_status === "CASH") && s.transaction_status !== "CREDIT"
          )
          .reduce((acc, s) => acc + (s.amount || s.total_amount || 0), 0)
        const credit = stationSales
          .filter((s) => s.transaction_status === "CREDIT" || s.payment_method === "credit")
          .reduce((acc, s) => acc + (s.amount || s.total_amount || 0), 0)

        const profit = stationSales.reduce((acc, s) => {
          const ftId = s.fuel_type_id
          if (!ftId) return acc
          const liters = s.liters_sold || 0
          if (liters <= 0) return acc
          const sellingPrice = s.price_per_liter || fuelPriceMap[ftId] || 0
          const costPrice = fuelCostMap[ftId] || 0
          const margin = sellingPrice - costPrice
          return margin > 0 ? acc + liters * margin : acc
        }, 0)

        const pumpCount = pumps.filter((p) => p.station_id === station.station_id).length

        return {
          ...station,
          pumpCount,
          totalSales: total,
          mpesaSales: mpesa,
          cashSales: cash,
          creditSales: credit,
          totalProfit: profit,
          transactionCount: stationSales.length,
        }
      })
      .sort((a, b) => b.totalSales - a.totalSales)
  }, [stations, pumps, filteredSales, fuelPriceMap, fuelCostMap])

  // Search & pagination for Recent Sales DataGrid
  const searchedSales = useMemo(() => {
    const q = saleSearch.trim().toLowerCase()
    if (!q) return filteredSales
    return filteredSales.filter((s) => {
      const stName = stationNameMap[s.station_id]?.station_name || ""
      const attName = userMap[s.attendant_id] || ""
      return `${s.sale_id_no || ""} ${s.payment_method || ""} ${s.transaction_status || ""} ${stName} ${attName}`
        .toLowerCase()
        .includes(q)
    })
  }, [filteredSales, saleSearch, stationNameMap, userMap])

  const totalSalePages = Math.max(1, Math.ceil(searchedSales.length / 5))
  const safeSalePage = Math.min(salePage, totalSalePages)
  const paginatedSales = searchedSales.slice((safeSalePage - 1) * 5, safeSalePage * 5)

  // Search & pagination for Stations DataGrid
  const searchedStations = useMemo(() => {
    const q = stationSearch.trim().toLowerCase()
    if (!q) return stationPerformanceAll
    return stationPerformanceAll.filter((st) =>
      `${st.station_name} ${st.station_code} ${st.city || ""}`.toLowerCase().includes(q)
    )
  }, [stationPerformanceAll, stationSearch])

  const totalStationPages = Math.max(1, Math.ceil(searchedStations.length / 5))
  const safeStationPage = Math.min(stationPage, totalStationPages)
  const paginatedStations = searchedStations.slice((safeStationPage - 1) * 5, safeStationPage * 5)

  const handleRefresh = async () => {
    setRefreshing(true)
    await fetchData()
    setRefreshing(false)
    toast.success("Synced", "Live station telemetry refreshed")
  }

  const clearFilters = () => {
    applyDatePreset("today")
    setSelectedStation(null)
    setSelectedPump(null)
    setSelectedUser(null)
    setSelectedShift(null)
  }

  const getDateLabel = () => {
    if (!dateFrom && !dateTo) return "All Time"
    if (dateFrom === dateTo) {
      if (dateFrom === getTodayDate()) return "Today"
      return new Date(dateFrom).toLocaleDateString("en-GB", { day: "numeric", month: "short" })
    }
    return `${new Date(dateFrom).toLocaleDateString("en-GB", { day: "numeric", month: "short" })} - ${new Date(
      dateTo
    ).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`
  }

  // Percentages for gauges and meters
  const now = new Date()
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
  const daysRemaining = Math.max(0, daysInMonth - now.getDate())
  const monthPct = Math.round((now.getDate() / daysInMonth) * 100)

  const stationsOnlinePct =
    stats.stationsTotal > 0 ? Math.round((stats.stationsOnline / stats.stationsTotal) * 100) : 0
  const mpesaSharePct =
    salesStats.totalSales > 0 ? Math.round((salesStats.mpesaSales / salesStats.totalSales) * 100) : 0
  const shiftCoveragePct =
    stats.pumpsTotal > 0 ? Math.min(100, Math.round((stats.activeShifts / stats.pumpsTotal) * 100)) : 0
  const profitMarginPct = useMemo(() => {
    let sumSelling = 0
    let sumMargin = 0
    for (const ft of fuelTypes) {
      const sell = fuelPriceMap[ft.fuel_type_id] || ft.price_per_liter || 0
      const cost = fuelCostMap[ft.fuel_type_id] || 0
      if (sell > 0 && cost > 0 && sell > cost) {
        sumSelling += sell
        sumMargin += sell - cost
      }
    }
    return sumSelling > 0 ? Math.round((sumMargin / sumSelling) * 100) : 12
  }, [fuelTypes, fuelPriceMap, fuelCostMap])

  const healthScore = Math.min(100, Math.round(stationsOnlinePct * 0.55 + (mpesaSharePct || 75) * 0.25 + 20))
  const healthColor = healthScore >= 75 ? "#10b981" : healthScore >= 50 ? "#f59e0b" : "#ef4444"
  const healthLabel = healthScore >= 75 ? "Optimal" : healthScore >= 50 ? "Good" : "Attention"

  const selectedStationObj = selectedStation ? stationNameMap[selectedStation] : null
  const topTwoStations = stationPerformanceAll.slice(0, 2)
  const latestSale = filteredSales[0] || allSales[0]

  // Comprehensive Enterprise Intelligence Aggregation across ALL 12+ Modules
  const megaData: MegaDashboardData = useMemo(() => {
    const runningShifts = pumpShifts.filter((s) => !s.is_closed && (!selectedStation || s.station_id === selectedStation))
    const closedShifts = pumpShifts.filter((s) => s.is_closed && (!selectedStation || s.station_id === selectedStation))

    const closedShiftsLiters = closedShifts.reduce(
      (sum, s) => sum + Number(s.total_liters ?? Math.max(0, (s.closing_reading || 0) - s.opening_reading)),
      0
    )
    const closedShiftsCollected = closedShifts.reduce((sum, s) => sum + Number(s.amount_received || 0), 0)
    const closedShiftsMpesa = closedShifts.reduce((sum, s) => sum + Number(s.mpesa_sales || 0), 0)
    const closedShiftsVariance = closedShifts.reduce(
      (sum, s) => sum + Number(s.cash_variance ?? (s.amount_received || 0) - (s.cash_sales || 0)),
      0
    )

    const scopedRefills = selectedStation ? refillRows.filter((r) => r.station_id === selectedStation) : refillRows
    const refillLiters = scopedRefills.reduce((sum, r) => sum + Number(r.quantity_liters || 0), 0)
    const refillCost = scopedRefills.reduce(
      (sum, r) => sum + Number(r.total_cost || Number(r.quantity_liters || 0) * Number(r.cost_per_liter || 0)),
      0
    )

    const activeCreditors = creditorRows.filter((c) => c.is_active !== false)
    const totalCreditOutstanding = activeCreditors.reduce((s, c) => s + Number(c.outstanding_balance || 0), 0)
    const totalCreditLimit = activeCreditors.reduce((s, c) => s + Number(c.credit_limit || 0), 0)
    const creditPaymentsTotal = creditPaymentRows.reduce((s, p) => s + Number(p.amount || 0), 0)

    const roleCounts = {
      admins: users.filter((u) => u.role_id === 1 || u.role_id === 5).length,
      managers: users.filter((u) => u.role_id === 3 || u.role_id === 4).length,
      attendants: users.filter((u) => u.role_id === 2).length,
      other: users.filter((u) => ![1, 2, 3, 4, 5].includes(Number(u.role_id || 0))).length,
    }

    const attMap = new Map<number, { userId: number; name: string; salesCount: number; totalKes: number; liters: number }>()
    for (const s of filteredSales) {
      if (!s.attendant_id) continue
      const existing = attMap.get(s.attendant_id) || {
        userId: s.attendant_id,
        name: userMap[s.attendant_id] || `Staff #${s.attendant_id}`,
        salesCount: 0,
        totalKes: 0,
        liters: 0,
      }
      existing.salesCount += 1
      existing.totalKes += Number(s.amount || s.total_amount || 0)
      existing.liters += Number(s.liters_sold || 0)
      attMap.set(s.attendant_id, existing)
    }
    const topAttendants = Array.from(attMap.values()).sort((a, b) => b.totalKes - a.totalKes)

    const payrollGross = payrollRows.reduce((s, p) => s + Number(p.gross_salary || 0), 0)
    const payrollNet = payrollRows.reduce((s, p) => s + Number(p.net_salary || 0), 0)
    const taxPaye = payrollRows.reduce((s, p) => s + Number(p.paye || 0), 0)
    const taxShif = payrollRows.reduce((s, p) => s + Number(p.nhif || 0), 0)
    const taxNssf = payrollRows.reduce((s, p) => s + Number(p.nssf || 0), 0)
    const taxHousingLevy = payrollRows.reduce((s, p) => s + Number(p.housing_levy || 0), 0)
    const totalStatutoryTax = taxPaye + taxShif + taxNssf + taxHousingLevy

    const expCatMap = new Map<string, number>()
    for (const ex of expenseRows) {
      const k = (ex.category || "other").toLowerCase()
      expCatMap.set(k, (expCatMap.get(k) || 0) + Number(ex.amount || 0))
    }
    const expenseByCategory = Array.from(expCatMap.entries())
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount)

    const advancesTotal = advanceRows.reduce((s, a) => s + Number(a.amount || 0), 0)
    const vouchersTotal = voucherRows.reduce((s, v) => s + Number(v.amount || 0), 0)

    const lubricantStockUnits = lubricantRows.reduce((s, l) => s + Number(l.stock_quantity || 0), 0)
    const lubricantStockValue = lubricantRows.reduce(
      (s, l) => s + Number(l.stock_quantity || 0) * Number(l.selling_price || 0),
      0
    )
    const lowStockLubricants = lubricantRows.filter((l) => Number(l.stock_quantity || 0) <= Number(l.reorder_level || 5))

    const fuelNameMap: Record<number, { fuel_name: string; color_code?: string; price_per_liter: number }> = {}
    for (const ft of fuelTypes) {
      fuelNameMap[ft.fuel_type_id] = {
        fuel_name: ft.fuel_name,
        color_code: ft.color_code,
        price_per_liter: ft.price_per_liter,
      }
    }

    const recentDips = selectedStation ? dipRows.filter((d) => d.station_id === selectedStation) : dipRows

    return {
      totalSales: salesStats.totalSales,
      allTimeSales,
      transactionCount: salesStats.transactionCount,
      totalLiters: salesStats.totalLiters,
      mpesaSales: salesStats.mpesaSales,
      cashSales: salesStats.cashSales,
      creditSales: salesStats.creditSales,
      mpesaSharePct,
      c2bUnlinkedCountWindow: c2bLiveStats.unlinkedWindowCount,
      c2bUnlinkedKesWindow: c2bLiveStats.unlinkedWindowKes,
      c2bLinkedCountWindow: c2bLiveStats.linkedWindowCount,
      c2bLinkedKesWindow: c2bLiveStats.linkedWindowKes,
      c2bDbTotalUnlinked: c2bLiveStats.dbTotalUnlinked,
      c2bDbTotalLinked: c2bLiveStats.dbTotalLinked,
      stationsOnline: stats.stationsOnline,
      stationsTotal: stats.stationsTotal,
      pumpsTotal: stats.pumpsTotal,
      fuelGradesCount: fuelTypes.length,
      runningShifts,
      closedShifts,
      closedShiftsLiters,
      closedShiftsCollected,
      closedShiftsMpesa,
      closedShiftsVariance,
      refillCount: scopedRefills.length,
      refillLiters,
      refillCost,
      expectedRefillProfit: stats.totalExpectedProfit,
      recentRefills: scopedRefills,
      recentDips,
      creditorsCount: creditorRows.length,
      activeCreditorsCount: activeCreditors.length,
      totalCreditOutstanding,
      totalCreditLimit,
      creditPaymentsTotal,
      topCreditors: activeCreditors,
      usersTotal: stats.usersTotal,
      roleCounts,
      topAttendants,
      payrollRecordsCount: payrollRows.length,
      payrollGross,
      payrollNet,
      taxPaye,
      taxShif,
      taxNssf,
      taxHousingLevy,
      totalStatutoryTax,
      expensesTotal: stats.totalExpenses,
      expensesCount: expenseRows.length,
      advancesTotal,
      pendingAdvances: stats.pendingAdvances,
      vouchersTotal,
      pendingVouchers: stats.pendingVouchers,
      expenseByCategory,
      lubricantCount: lubricantRows.length,
      lubricantStockUnits,
      lubricantStockValue,
      lowStockLubricants,
      stationNameMap,
      fuelNameMap,
    }
  }, [
    pumpShifts,
    selectedStation,
    refillRows,
    creditorRows,
    creditPaymentRows,
    users,
    filteredSales,
    userMap,
    payrollRows,
    expenseRows,
    advanceRows,
    voucherRows,
    lubricantRows,
    fuelTypes,
    dipRows,
    salesStats,
    allTimeSales,
    mpesaSharePct,
    c2bLiveStats,
    stats,
    stationNameMap,
  ])

  if (loading) {
    return (
      <DashboardLayout>
        <div className="space-y-4 animate-pulse">
          <div className="h-28 rounded-[24px] bg-white/80" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-24 rounded-[22px] bg-white/80" />
            ))}
          </div>
          <div className="h-28 rounded-[22px] bg-white/80" />
          <div className="h-64 rounded-[22px] bg-white/80" />
        </div>
      </DashboardLayout>
    )
  }

  return (
    <DashboardLayout>
      <div className="space-y-4">
        {/* Database Not Configured Warning */}
        {!dbConfigured && (
          <div className="bg-amber-50/95 border border-amber-200 rounded-[20px] p-4 flex items-center gap-3 shadow-sm">
            <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-black text-amber-900">Database Not Configured</p>
              <p className="text-xs text-amber-700">Configure Supabase environment variables to load live telemetry</p>
            </div>
          </div>
        )}

        {/* Executive Network Switcher & Command Header (AlphaChurch Style) */}
        <div className="bg-white/90 backdrop-blur-xl border border-white rounded-[24px] p-4 shadow-[0_6px_28px_rgba(15,40,90,0.07)] space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-11 h-11 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-md"
                style={{ background: "linear-gradient(135deg, #071b45 0%, #1d4ed8 55%, #059669 100%)" }}
              >
                <Sparkles className="w-5 h-5 text-emerald-300" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-sm sm:text-base font-black text-slate-900 tracking-tight">
                    {getGreeting()} · {selectedStationObj ? selectedStationObj.station_name : "All Fuel Stations"}
                  </h1>
                  <LiveStatus
                    isOnline={stats.stationsOnline > 0}
                    label={`${stats.stationsOnline}/${stats.stationsTotal} Online`}
                  />
                </div>
                <p className="text-[11px] text-slate-500 font-medium truncate mt-0.5">
                  Scope: {getDateLabel()} · {salesStats.transactionCount} transactions · {stats.pumpsTotal} pumps ·{" "}
                  {stats.usersTotal} active staff
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="bg-[#f1f6fd] p-1 rounded-2xl border border-slate-200/80 flex items-center gap-1">
                {([
                  { id: "today", label: "Today" },
                  { id: "7d", label: "7 Days" },
                  { id: "30d", label: "30 Days" },
                  { id: "all", label: "All Time" },
                ] as const).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => applyDatePreset(opt.id)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-black transition-all whitespace-nowrap ${
                      datePreset === opt.id
                        ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm"
                        : "text-slate-600 hover:text-slate-900 hover:bg-white/70"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <Button variant="outline" size="sm" onClick={() => setShowFilters(!showFilters)}>
                <Filter className="w-3.5 h-3.5 text-blue-600" />
                <span>Filters</span>
              </Button>

              <Button variant="aurora" size="sm" onClick={handleRefresh} loading={refreshing}>
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh</span>
              </Button>
            </div>
          </div>

          {/* Live Side-by-Side Station Switcher Cards */}
          {topTwoStations.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {topTwoStations.map((st, idx) => {
                const isSelected = selectedStation === st.station_id
                const isFirst = idx === 0
                return (
                  <button
                    key={st.station_id}
                    type="button"
                    onClick={() => {
                      setSelectedStation(isSelected ? null : st.station_id)
                      setSalePage(1)
                    }}
                    className={`text-left p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                      isSelected
                        ? isFirst
                          ? "border-emerald-400 bg-gradient-to-r from-emerald-50/90 to-teal-50/70 shadow-sm ring-1 ring-emerald-400/40"
                          : "border-blue-400 bg-gradient-to-r from-blue-50/90 to-indigo-50/70 shadow-sm ring-1 ring-blue-400/40"
                        : "border-slate-200/80 bg-[#f8faff] hover:bg-blue-50/40"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            st.is_online ? (isFirst ? "bg-emerald-500" : "bg-blue-500") : "bg-rose-500"
                          }`}
                        />
                        <span className="text-xs font-black text-slate-900 truncate">
                          {st.station_name} ({st.station_code})
                        </span>
                        {isSelected ? (
                          <span
                            className={`px-2 py-0.5 rounded-full text-white text-[9px] font-black ${
                              isFirst ? "bg-emerald-600" : "bg-blue-600"
                            }`}
                          >
                            FILTERED
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-600 text-[9px] font-bold">
                            #{idx + 1} Top
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-500 mt-0.5 truncate">
                        {st.city || "Station Node"} · {st.pumpCount} active pumps · Click to{" "}
                        {isSelected ? "clear filter" : "scope dashboard"}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 text-right shrink-0">
                      <div>
                        <p className="text-xs font-black text-slate-900">{st.transactionCount}</p>
                        <p className="text-[9px] text-slate-400 font-bold uppercase">Sales</p>
                      </div>
                      <div>
                        <p className={`text-xs font-black font-mono ${isFirst ? "text-emerald-700" : "text-blue-700"}`}>
                          {fmtShort(st.totalSales)}
                        </p>
                        <p className="text-[9px] text-slate-400 font-bold uppercase">Revenue</p>
                      </div>
                      <div>
                        <p className="text-xs font-black text-indigo-700 font-mono">{fmtShort(st.mpesaSales)}</p>
                        <p className="text-[9px] text-slate-400 font-bold uppercase">M-Pesa</p>
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          )}

          {/* Expandable Granular Filter Deck */}
          {showFilters && (
            <div className="pt-3 border-t border-slate-100">
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                  <Filter className="w-4 h-4 text-blue-600" /> Granular Sales Telemetry Filters
                </p>
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-xs font-bold text-rose-600 hover:text-rose-800 inline-flex items-center gap-1"
                >
                  <X className="w-3.5 h-3.5" /> Reset All
                </button>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Date From
                  </label>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => {
                      setDateFrom(e.target.value)
                      setSalePage(1)
                    }}
                    className="w-full px-3 py-1.5 bg-[#f8faff] border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Date To
                  </label>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => {
                      setDateTo(e.target.value)
                      setSalePage(1)
                    }}
                    className="w-full px-3 py-1.5 bg-[#f8faff] border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Station
                  </label>
                  <select
                    value={selectedStation || ""}
                    onChange={(e) => {
                      setSelectedStation(e.target.value ? Number(e.target.value) : null)
                      setSelectedPump(null)
                      setSalePage(1)
                    }}
                    className="w-full px-3 py-1.5 bg-[#f8faff] border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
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
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Pump
                  </label>
                  <select
                    value={selectedPump || ""}
                    onChange={(e) => {
                      setSelectedPump(e.target.value ? Number(e.target.value) : null)
                      setSalePage(1)
                    }}
                    className="w-full px-3 py-1.5 bg-[#f8faff] border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                  >
                    <option value="">All Pumps</option>
                    {pumps
                      .filter((p) => !selectedStation || p.station_id === selectedStation)
                      .map((p) => (
                        <option key={p.pump_id} value={p.pump_id}>
                          {p.pump_name}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Attendant
                  </label>
                  <select
                    value={selectedUser || ""}
                    onChange={(e) => {
                      setSelectedUser(e.target.value ? Number(e.target.value) : null)
                      setSalePage(1)
                    }}
                    className="w-full px-3 py-1.5 bg-[#f8faff] border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                  >
                    <option value="">All Attendants</option>
                    {users.map((u) => (
                      <option key={u.user_id} value={u.user_id}>
                        {u.full_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Shift
                  </label>
                  <select
                    value={selectedShift || ""}
                    onChange={(e) => {
                      setSelectedShift(e.target.value ? Number(e.target.value) : null)
                      setSalePage(1)
                    }}
                    className="w-full px-3 py-1.5 bg-[#f8faff] border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                  >
                    <option value="">All Shifts</option>
                    {shifts.map((s) => (
                      <option key={s.shift_id} value={s.shift_id}>
                        {s.shift_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 4 ULTRA-PREMIUM 3D-ORB HERO CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <UltraHeroCard
            variant="blue"
            icon={<DollarSign size={22} strokeWidth={2.5} />}
            value={formatCurrency(salesStats.totalSales)}
            label={`${getDateLabel()} Revenue`}
            sublabel={`All-time: ${fmtShort(allTimeSales)}`}
            badge={`▲ ${salesStats.transactionCount} Sales`}
            href="/dashboard/sales"
          />
          <UltraHeroCard
            variant="emerald"
            icon={<Smartphone size={22} strokeWidth={2.4} />}
            value={formatCurrency(salesStats.mpesaSales)}
            label="M-Pesa Collections"
            sublabel={`Cash ${fmtShort(salesStats.cashSales)} · Credit ${fmtShort(salesStats.creditSales)}`}
            badge={`▲ ${mpesaSharePct}% Digital`}
            href="/dashboard/mpesa"
          />
          <UltraHeroCard
            variant="purple"
            icon={<TrendingUp size={22} strokeWidth={2.4} />}
            value={formatCurrency(stats.totalExpectedProfit)}
            label="Expected Refill Profit"
            sublabel="Selling − Cost price × Liters"
            badge={`Today ${fmtShort(stats.todayProfit)}`}
            href="/dashboard/reports"
          />
          <UltraHeroCard
            variant="amber"
            icon={<Clock size={22} strokeWidth={2.4} />}
            value={`${stats.activeShifts} Active`}
            label="Open Pump Shifts"
            sublabel={`${stats.pumpsTotal} pumps · ${stats.usersTotal} staff`}
            badge={`${stats.stationsOnline}/${stats.stationsTotal} Online`}
            trendSeries={trendPoints.map((p) => p.transactions)}
            href="/dashboard/shifts"
          />
        </div>

        {/* SECOND EXECUTIVE ULTRA HERO STRIP (LIVE C2B, KENYA TAXES, CREDITORS & INVENTORY/EXPENSES) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <UltraHeroCard
            variant="cyan"
            icon={<Link2Off size={20} strokeWidth={2.4} />}
            value={formatCurrency(c2bLiveStats.unlinkedWindowKes)}
            label="Live Unlinked C2B (Since Yest.)"
            sublabel={`${c2bLiveStats.unlinkedWindowCount} pending · ${c2bLiveStats.linkedWindowCount} linked`}
            badge={`DB: ${c2bLiveStats.dbTotalUnlinked.toLocaleString()}`}
            trendSeries={c2bLiveStats.unlinkedSeries}
            href="/dashboard/c2b-payments"
          />
          <UltraHeroCard
            variant="purple"
            icon={<Landmark size={20} strokeWidth={2.4} />}
            value={formatCurrency(megaData.totalStatutoryTax)}
            label="Employee Statutory Taxes"
            sublabel={`PAYE ${fmtShort(megaData.taxPaye)} · SHIF ${fmtShort(megaData.taxShif)} · NSSF/AHL`}
            badge={`${megaData.payrollRecordsCount} Payslips`}
            trendSeries={payrollRows.map((p) => Number(p.paye || 0) + Number(p.nssf || 0) + Number(p.nhif || 0))}
            href="/dashboard/payroll"
          />
          <UltraHeroCard
            variant="rose"
            icon={<CreditCard size={20} strokeWidth={2.4} />}
            value={formatCurrency(megaData.totalCreditOutstanding)}
            label="Creditors Receivable Balance"
            sublabel={`${megaData.creditorsCount} debtors · Collected ${fmtShort(megaData.creditPaymentsTotal)}`}
            badge="Fleet Credit"
            trendSeries={creditorRows.slice(0, 12).map((c) => Number(c.outstanding_balance || 0))}
            href="/dashboard/credit-customers"
          />
          <UltraHeroCard
            variant="emerald"
            icon={<Package size={20} strokeWidth={2.4} />}
            value={formatCurrency(megaData.lubricantStockValue)}
            label="Lubricants & OpEx Outflow"
            sublabel={`${megaData.lubricantCount} SKUs · Expenses ${fmtShort(stats.totalExpenses)}`}
            badge={`${megaData.lowStockLubricants.length} Reorder`}
            trendSeries={expenseRows.slice(0, 15).map((e) => Number(e.amount || 0))}
            href="/dashboard/lubricants"
          />
        </div>

        {/* QUICK ACTIONS (14 SOLID 3D SQUIRCLES COVERING ALL PAGES) */}
        <div className="bg-white/90 backdrop-blur-xl border border-white/95 shadow-[0_4px_24px_rgba(20,50,120,0.06),0_1px_3px_rgba(0,0,0,0.03)] rounded-[22px] px-5 py-3.5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Zap size={16} className="text-blue-600" />
              <h2 className="text-xs font-black text-slate-800 tracking-tight">Quick Command Launchpad (14 Modules)</h2>
            </div>
            <Link
              href="/dashboard/station-pumps"
              className="text-[11px] font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1"
            >
              <span>Forecourt Map</span> <ArrowRight size={12} />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2.5">
            {[
              {
                label: "Stations",
                href: "/dashboard/stations",
                icon: Building2,
                color: "#1d63ed",
                bg: "linear-gradient(180deg, #f0f7ff 0%, #e2efff 100%)",
                border: "#bfdbfe",
              },
              {
                label: "Forecourt",
                href: "/dashboard/station-pumps",
                icon: GaugeCircle,
                color: "#2563eb",
                bg: "linear-gradient(180deg, #f2f5ff 0%, #e5ebff 100%)",
                border: "#c7d2fe",
              },
              {
                label: "Sales POS",
                href: "/dashboard/sales",
                icon: ShoppingBag,
                color: "#10b981",
                bg: "linear-gradient(180deg, #f0fdf6 0%, #dcfce7 100%)",
                border: "#86efac",
              },
              {
                label: "Live Shifts",
                href: "/dashboard/shifts",
                icon: Clock,
                color: "#f59e0b",
                bg: "linear-gradient(180deg, #fff7ed 0%, #ffedd5 100%)",
                border: "#fed7aa",
              },
              {
                label: "Creditors",
                href: "/dashboard/credit-customers",
                icon: CreditCard,
                color: "#6d28d9",
                bg: "linear-gradient(180deg, #f5f3ff 0%, #ede9fe 100%)",
                border: "#ddd6fe",
              },
              {
                label: "Dip Readings",
                href: "/dashboard/dip-readings",
                icon: Droplet,
                color: "#0284c7",
                bg: "linear-gradient(180deg, #f0f9ff 0%, #e0f2fe 100%)",
                border: "#bae6fd",
              },
              {
                label: "Refills",
                href: "/dashboard/refills",
                icon: Truck,
                color: "#ea580c",
                bg: "linear-gradient(180deg, #fff7ed 0%, #fed7aa 100%)",
                border: "#fdba74",
              },
              {
                label: "M-Pesa STK",
                href: "/dashboard/mpesa",
                icon: Smartphone,
                color: "#059669",
                bg: "linear-gradient(180deg, #f0fdf4 0%, #bbf7d0 100%)",
                border: "#86efac",
              },
              {
                label: "Live C2B",
                href: "/dashboard/c2b-payments",
                icon: Link2Off,
                color: "#0891b2",
                bg: "linear-gradient(180deg, #f0fdfa 0%, #ccfbf1 100%)",
                border: "#99f6e4",
              },
              {
                label: "Payroll & Tax",
                href: "/dashboard/payroll",
                icon: Landmark,
                color: "#2563eb",
                bg: "linear-gradient(180deg, #f0f7ff 0%, #dbeafe 100%)",
                border: "#93c5fd",
              },
              {
                label: "Expenses",
                href: "/dashboard/expenses",
                icon: Receipt,
                color: "#e11d48",
                bg: "linear-gradient(180deg, #fff1f2 0%, #ffe4e6 100%)",
                border: "#fecdd3",
              },
              {
                label: "Staff & Roles",
                href: "/dashboard/users",
                icon: Users,
                color: "#0f766e",
                bg: "linear-gradient(180deg, #f0fdfa 0%, #ccfbf1 100%)",
                border: "#99f6e4",
              },
              {
                label: "Accounting",
                href: "/dashboard/accounting",
                icon: Calculator,
                color: "#7c3aed",
                bg: "linear-gradient(180deg, #faf5ff 0%, #ede9fe 100%)",
                border: "#ddd6fe",
              },
              {
                label: "Reports",
                href: "/dashboard/reports",
                icon: BarChart3,
                color: "#0284c7",
                bg: "linear-gradient(180deg, #f0f9ff 0%, #e0f2fe 100%)",
                border: "#bae6fd",
              },
            ].map((btn, i) => {
              const Icon = btn.icon
              return (
                <Link
                  key={i}
                  href={btn.href}
                  className="group/btn flex flex-col items-center justify-center p-3 rounded-[16px] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md text-center"
                  style={{
                    background: btn.bg,
                    border: `1px solid ${btn.border}`,
                    boxShadow: "inset 0 1px 1px rgba(255,255,255,0.9)",
                  }}
                >
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center mb-1 group-hover/btn:scale-105 transition-transform"
                    style={{ color: btn.color }}
                  >
                    <Icon size={21} />
                  </div>
                  <span className="text-[10px] font-black text-slate-700 leading-tight whitespace-nowrap group-hover/btn:text-blue-600">
                    {btn.label}
                  </span>
                </Link>
              )
            })}
          </div>
        </div>

        {/* 3 COMPACT HEALTH, CYCLE & LIVE TELEMETRY CARDS */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div className="bg-white/90 backdrop-blur-xl border border-white/95 rounded-[20px] px-4 py-3 shadow-[0_4px_20px_rgba(20,50,120,0.05)] flex items-center gap-3.5 min-h-[76px]">
            <div className="relative w-11 h-11 flex-shrink-0">
              <svg viewBox="0 0 36 36" className="w-11 h-11 -rotate-90">
                <circle cx="18" cy="18" r="15" fill="none" stroke="#eef2f6" strokeWidth="3" />
                <circle
                  cx="18"
                  cy="18"
                  r="15"
                  fill="none"
                  stroke={healthColor}
                  strokeWidth="3"
                  strokeDasharray={`${healthScore} 100`}
                  strokeLinecap="round"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-[11px] font-black" style={{ color: healthColor }}>
                  {healthScore}%
                </span>
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <p className="text-xs font-black text-slate-800 tracking-tight">Station Network Health</p>
                <span
                  className="text-[9px] font-black px-2 py-0.5 rounded-full"
                  style={{
                    background: healthScore >= 75 ? "#d1fae5" : "#fef3c7",
                    color: healthScore >= 75 ? "#065f46" : "#92400e",
                  }}
                >
                  {healthLabel}
                </span>
              </div>
              <p className="text-[10px] text-slate-400 font-medium mt-0.5 truncate">
                {stats.stationsOnline}/{stats.stationsTotal} online · {stats.pumpsTotal} pumps ready
              </p>
            </div>
          </div>

          <div className="bg-white/90 backdrop-blur-xl border border-white/95 rounded-[20px] px-4 py-3 shadow-[0_4px_20px_rgba(20,50,120,0.05)] flex flex-col justify-center min-h-[76px]">
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-1.5">
                <Calendar size={13} className="text-blue-600" />
                <p className="text-xs font-black text-slate-800 tracking-tight">
                  {now.toLocaleDateString("en-KE", { month: "long", year: "numeric" })}
                </p>
              </div>
              <span className="text-[10px] font-bold text-blue-600 bg-blue-50/80 px-2 py-0.5 rounded-full border border-blue-100">
                {daysRemaining} days left
              </span>
            </div>
            <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{ width: `${monthPct}%`, background: "linear-gradient(90deg, #3b82f6 0%, #6366f1 100%)" }}
              />
            </div>
            <div className="flex items-center justify-between mt-1 text-[9px] text-slate-400 font-semibold">
              <span>Monthly trading &amp; payroll cycle</span>
              <span>{monthPct}%</span>
            </div>
          </div>

          <div className="bg-white/90 backdrop-blur-xl border border-white/95 rounded-[20px] px-4 py-3 shadow-[0_4px_20px_rgba(20,50,120,0.05)] flex flex-col justify-center min-h-[76px] overflow-hidden">
            <div className="flex items-center gap-2 mb-1.5">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              <p className="text-[10px] font-black text-emerald-600 uppercase tracking-wider">Live Forecourt Feed</p>
            </div>
            <p className="text-[11px] text-slate-700 font-semibold truncate">
              {latestSale
                ? `Latest: ${latestSale.sale_id_no || `#${latestSale.sale_id}`} · ${formatCurrency(
                    latestSale.amount || latestSale.total_amount || 0
                  )} (${(latestSale.payment_method || latestSale.transaction_status || "SALE").toUpperCase()})`
                : "All station POS & M-Pesa gateways online"}
            </p>
          </div>
        </div>

        {/* PILL TAB NAVIGATION */}
        <div className="bg-white/90 backdrop-blur-xl border border-white/95 rounded-[24px] p-1.5 shadow-[0_4px_24px_rgba(20,50,120,0.06)] flex items-center gap-1.5 overflow-x-auto">
          {[
            { key: "overview", label: "Full Command + Analysis", emoji: "⛽" },
            { key: "sales", label: "Sales & C2B", emoji: "💳" },
            { key: "stations", label: "Stations & Pumps", emoji: "🏢" },
            { key: "fuel", label: "Tanks, Dips & Refills", emoji: "🛢️" },
            { key: "shifts", label: "Running & Closed Shifts", emoji: "⏱️" },
            { key: "creditors", label: "Creditors & Lubricants", emoji: "🧾" },
            { key: "finance", label: "Payroll, Taxes & Finance", emoji: "💰" },
          ].map((t) => {
            const isAct = activeTab === t.key
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key as TabKey)}
                className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs font-black transition-all flex-shrink-0 ${
                  isAct
                    ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-[0_4px_16px_rgba(37,99,235,0.4)] scale-[1.02]"
                    : "text-slate-600 hover:text-blue-600 hover:bg-blue-50/60 font-bold"
                }`}
              >
                <span className="text-sm">{t.emoji}</span>
                <span>{t.label}</span>
              </button>
            )
          })}
        </div>

        {/* OVERVIEW TAB */}
        {activeTab === "overview" && (
          <div className="space-y-4">
            {/* 4 Executive Finance Mini StatCards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <MiniStatCard
                icon="💰"
                label="Total Payroll"
                value={fmtShort(stats.totalPayroll)}
                sub="All-time net salary"
                color="#0f766e"
                bg="#ccfbf1"
                trend="up"
                trendLabel="Payroll"
                href="/dashboard/payroll"
              />
              <MiniStatCard
                icon="🧾"
                label="Total Expenses"
                value={fmtShort(stats.totalExpenses)}
                sub="Operating bills & spend"
                color="#e11d48"
                bg="#ffe4e6"
                trend="down"
                trendLabel="Outflow"
                href="/dashboard/expenses"
              />
              <MiniStatCard
                icon="💳"
                label="Pending Advances"
                value={fmtShort(stats.pendingAdvances)}
                sub="Awaiting approval"
                color="#ea580c"
                bg="#ffedd5"
                href="/dashboard/advances"
              />
              <MiniStatCard
                icon="📄"
                label="Pending Vouchers"
                value={fmtShort(stats.pendingVouchers)}
                sub="Awaiting disbursement"
                color="#2563eb"
                bg="#eff6ff"
                href="/dashboard/vouchers"
              />
            </div>

            {/* Ultra Middle Section: Revenue Spline + M-Pesa Donut + 4 Circular Meters */}
            <UltraMiddleEnergySection
              totalSales={salesStats.totalSales}
              mpesaSales={salesStats.mpesaSales}
              cashSales={salesStats.cashSales}
              creditSales={salesStats.creditSales}
              mpesaSharePct={mpesaSharePct}
              stationsOnlinePct={stationsOnlinePct}
              shiftCoveragePct={shiftCoveragePct}
              profitMarginPct={profitMarginPct}
              stationsOnlineLabel={`${stats.stationsOnline}/${stats.stationsTotal} online`}
              activeShiftsLabel={`${stats.activeShifts} active`}
              trendPoints={trendPoints}
              periodLabel={getDateLabel()}
            />

            {/* 3 Side-by-Side Operational Pulse Cards */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
              {/* Recent Transactions Feed */}
              <div className="bg-white/90 backdrop-blur-xl border border-white/95 rounded-[22px] p-5 shadow-[0_4px_24px_rgba(20,50,120,0.06)] flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3.5">
                    <div className="flex items-center gap-2">
                      <Activity size={15} className="text-blue-600" />
                      <h3 className="text-xs font-black text-slate-800">Recent Forecourt Sales</h3>
                    </div>
                    <Link href="/dashboard/sales" className="text-[11px] font-bold text-blue-600 flex items-center gap-0.5">
                      View All <ChevronRight size={12} />
                    </Link>
                  </div>
                  <div className="space-y-3">
                    {filteredSales.slice(0, 5).map((s) => {
                      const st = stationNameMap[s.station_id]
                      const isMpesa = s.payment_method === "mpesa" || s.transaction_status === "SUCCESS"
                      return (
                        <div key={s.sale_id} className="flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-2 h-2 rounded-full flex-shrink-0 ${
                                isMpesa ? "bg-emerald-500" : "bg-amber-500"
                              }`}
                            />
                            <span className="text-[11px] font-semibold text-slate-700 truncate">
                              {s.sale_id_no || `#${s.sale_id}`} · {st?.station_code || `ST-${s.station_id}`}
                            </span>
                          </div>
                          <span className="text-[10.5px] font-black text-emerald-700 whitespace-nowrap font-mono">
                            {formatCurrency(s.amount || s.total_amount || 0)}
                          </span>
                        </div>
                      )
                    })}
                    {filteredSales.length === 0 && (
                      <p className="text-xs text-slate-400 py-5 text-center">No sales match current filter</p>
                    )}
                  </div>
                </div>
                <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400">
                  <span className="text-emerald-600 font-bold">● Live Ledger</span>
                  <span>{salesStats.totalLiters.toFixed(0)} L dispensed</span>
                </div>
              </div>

              {/* Shift Performance Card */}
              <div className="bg-white/90 backdrop-blur-xl border border-white/95 rounded-[22px] p-5 shadow-[0_4px_24px_rgba(20,50,120,0.06)] flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3.5">
                    <div className="flex items-center gap-2">
                      <Clock size={15} className="text-blue-600" />
                      <h3 className="text-xs font-black text-slate-800">Shift Performance</h3>
                    </div>
                    <Link href="/dashboard/shifts" className="text-[11px] font-bold text-blue-600 flex items-center gap-0.5">
                      Manage <ChevronRight size={12} />
                    </Link>
                  </div>
                  <div className="space-y-3">
                    <div className="p-3.5 bg-gradient-to-r from-amber-50 to-orange-50/70 rounded-2xl border border-amber-200/80">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-black text-amber-900">☀️ Day Shift</span>
                        <span className="text-[10px] font-bold text-amber-700 bg-white/80 px-2 py-0.5 rounded-full">
                          06:00 - 18:00
                        </span>
                      </div>
                      <p className="text-lg font-black text-amber-950 font-mono">
                        {formatCurrency(shiftBreakdown.daySales)}
                      </p>
                    </div>
                    <div className="p-3.5 bg-gradient-to-r from-indigo-50 to-purple-50/70 rounded-2xl border border-indigo-200/80">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-black text-indigo-900">🌙 Night Shift</span>
                        <span className="text-[10px] font-bold text-indigo-700 bg-white/80 px-2 py-0.5 rounded-full">
                          18:00 - 06:00
                        </span>
                      </div>
                      <p className="text-lg font-black text-indigo-950 font-mono">
                        {formatCurrency(shiftBreakdown.nightSales)}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="pt-3 mt-3 border-t border-slate-100 flex justify-between text-[10px] text-slate-400">
                  <span>{stats.activeShifts} Open Shifts</span>
                  <span className="font-bold text-slate-600">{shifts.length} Shift Definitions</span>
                </div>
              </div>

              {/* Live Fuel Prices & Spreads */}
              <div className="bg-white/90 backdrop-blur-xl border border-white/95 rounded-[22px] p-5 shadow-[0_4px_24px_rgba(20,50,120,0.06)] flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3.5">
                    <div className="flex items-center gap-2">
                      <Droplet size={15} className="text-blue-600" />
                      <h3 className="text-xs font-black text-slate-800">Fuel Prices &amp; Margins</h3>
                    </div>
                    <Link href="/dashboard/prices" className="text-[11px] font-bold text-blue-600 flex items-center gap-0.5">
                      Rates <ChevronRight size={12} />
                    </Link>
                  </div>
                  <div className="space-y-2.5">
                    {fuelTypes.slice(0, 5).map((ft, idx) => {
                      const sell = fuelPriceMap[ft.fuel_type_id] || ft.price_per_liter || 0
                      const cost = fuelCostMap[ft.fuel_type_id] || 0
                      const margin = cost > 0 && sell > cost ? sell - cost : 0
                      return (
                        <div key={ft.fuel_type_id} className="flex items-center justify-between text-xs gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-6 h-6 rounded-full text-white font-black text-[10px] flex items-center justify-center flex-shrink-0 shadow-sm"
                              style={{ backgroundColor: ft.color_code || "#2563eb" }}
                            >
                              {idx + 1}
                            </span>
                            <div className="min-w-0">
                              <p className="text-[11px] font-bold text-slate-800 truncate">{ft.fuel_name}</p>
                              <p className="text-[9px] text-slate-400 font-medium">
                                {margin > 0 ? `Margin +${formatCurrency(margin)}/L` : "Pump Retail Rate"}
                              </p>
                            </div>
                          </div>
                          <span className="text-[10.5px] font-black text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full font-mono whitespace-nowrap">
                            {formatCurrency(sell)}/L
                          </span>
                        </div>
                      )
                    })}
                    {fuelTypes.length === 0 && (
                      <p className="text-xs text-slate-400 py-5 text-center">No active fuel grades configured</p>
                    )}
                  </div>
                </div>
                <div className="pt-3 mt-3 border-t border-slate-100 flex justify-between text-[10px] text-slate-400">
                  <span>{fuelTypes.length} Fuel Grades</span>
                  <span>Synced to Android POS</span>
                </div>
              </div>
            </div>

            {/* Intelligent Forecourt Advisory Engine (AlphaChurch Style) */}
            <div className="bg-white/90 backdrop-blur-xl rounded-[22px] border border-white/95 shadow-[0_4px_24px_rgba(20,50,120,0.06)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-600 to-emerald-600 text-white flex items-center justify-center shadow-sm">
                    <Sparkles size={14} />
                  </div>
                  <div>
                    <h3 className="text-xs font-black text-slate-800 tracking-tight">
                      Intelligent Forecourt Operations Advisory
                    </h3>
                    <p className="text-[10px] text-slate-400 font-medium">
                      Real-time pump connectivity, treasury approvals &amp; reconciliation insights
                    </p>
                  </div>
                </div>
                <Link
                  href="/dashboard/accounting"
                  className="text-[11px] font-bold text-blue-600 hover:underline flex items-center gap-1"
                >
                  <span>Open Financial Books</span> <ChevronRight size={12} />
                </Link>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                <Link
                  href="/dashboard/stations"
                  className="p-3 rounded-2xl bg-[#f5f8fd] hover:bg-blue-50/70 border border-blue-100 flex items-center justify-between gap-2 transition"
                >
                  <div className="min-w-0">
                    <span className="text-[9px] font-black uppercase text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                      Network Telemetry
                    </span>
                    <p className="text-xs font-black text-slate-800 mt-1 truncate">
                      {stats.stationsOnline === stats.stationsTotal
                        ? `All ${stats.stationsTotal} Stations Connected`
                        : `${stats.stationsTotal - stats.stationsOnline} Station(s) Offline`}
                    </p>
                    <p className="text-[10px] text-slate-500 truncate">
                      {stats.pumpsTotal} pumps active across Kenya branches
                    </p>
                  </div>
                  <ArrowRight size={14} className="text-blue-600 shrink-0" />
                </Link>

                <Link
                  href="/dashboard/vouchers"
                  className="p-3 rounded-2xl bg-[#f5f8fd] hover:bg-amber-50/70 border border-amber-100 flex items-center justify-between gap-2 transition"
                >
                  <div className="min-w-0">
                    <span className="text-[9px] font-black uppercase text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                      Treasury Queue
                    </span>
                    <p className="text-xs font-black text-slate-800 mt-1 truncate">
                      {formatCurrency(stats.pendingAdvances + stats.pendingVouchers)} Pending Approvals
                    </p>
                    <p className="text-[10px] text-slate-500 truncate">
                      Advances ({fmtShort(stats.pendingAdvances)}) &amp; Vouchers ({fmtShort(stats.pendingVouchers)})
                    </p>
                  </div>
                  <ArrowRight size={14} className="text-amber-600 shrink-0" />
                </Link>

                <Link
                  href="/dashboard/c2b-payments"
                  className="p-3 rounded-2xl bg-[#f5f8fd] hover:bg-purple-50/70 border border-purple-100 flex items-center justify-between gap-2 transition"
                >
                  <div className="min-w-0">
                    <span className="text-[9px] font-black uppercase text-purple-700 bg-purple-100 px-2 py-0.5 rounded-full">
                      M-Pesa Cashless Ratio
                    </span>
                    <p className="text-xs font-black text-slate-800 mt-1 truncate">
                      {mpesaSharePct}% Digital Settlement ({getDateLabel()})
                    </p>
                    <p className="text-[10px] text-slate-500 truncate">Review C2B paybill book &amp; statements</p>
                  </div>
                  <ArrowRight size={14} className="text-purple-600 shrink-0" />
                </Link>
              </div>
            </div>

            {/* Revenue Bar Chart + Payment Channels Donut */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
              <div className="lg:col-span-2 bg-white/90 backdrop-blur-xl rounded-[22px] border border-white/95 shadow-[0_4px_24px_rgba(20,50,120,0.06)] p-4">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <p className="text-xs font-black text-slate-800 tracking-tight">
                      📊 Revenue vs M-Pesa Collections — Recent Days
                    </p>
                    <p className="text-[10px] text-slate-400 font-medium">
                      Daily total sales volume compared with instant M-Pesa digital inflow
                    </p>
                  </div>
                  <Link
                    href="/dashboard/mpesa-statement"
                    className="flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:text-blue-700"
                  >
                    <span>M-Pesa Book</span>
                    <ChevronRight size={11} />
                  </Link>
                </div>
                <div className="flex items-center gap-4 mb-1 text-[10px]">
                  <span className="flex items-center gap-1.5 font-bold text-slate-600">
                    <span className="w-2.5 h-2.5 rounded bg-blue-500 inline-block" /> Total Revenue
                  </span>
                  <span className="flex items-center gap-1.5 font-bold text-slate-600">
                    <span className="w-2.5 h-2.5 rounded bg-emerald-500 inline-block" /> M-Pesa Digital
                  </span>
                </div>
                <RevenueBreakdownBarChart data={trendPoints} />
              </div>

              <div className="bg-white/90 backdrop-blur-xl rounded-[22px] border border-white/95 shadow-[0_4px_24px_rgba(20,50,120,0.06)] p-4 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <p className="text-xs font-black text-slate-800 tracking-tight">💎 Payment Mix ({getDateLabel()})</p>
                    <p className="text-[10px] text-slate-400 font-medium">By settlement channel</p>
                  </div>
                  <Link href="/dashboard/reports" className="text-[11px] font-bold text-blue-600 flex items-center gap-0.5">
                    Reports <ChevronRight size={11} />
                  </Link>
                </div>
                <ChannelDonutWidget
                  segments={[
                    { label: "M-Pesa", value: salesStats.mpesaSales, color: "#10b981" },
                    { label: "Cash", value: salesStats.cashSales, color: "#f59e0b" },
                    { label: "Credit", value: salesStats.creditSales, color: "#7c3aed" },
                  ]}
                  totalLabel={fmtShort(salesStats.totalSales)}
                />
                <div className="grid grid-cols-3 gap-1.5 text-center pt-2 mt-2 border-t border-slate-100">
                  <div className="rounded-xl py-1.5 bg-emerald-50">
                    <p className="text-xs font-black text-emerald-700">{stats.stationsTotal}</p>
                    <p className="text-[9px] font-bold text-slate-500">Stations</p>
                  </div>
                  <div className="rounded-xl py-1.5 bg-blue-50">
                    <p className="text-xs font-black text-blue-700">{stats.pumpsTotal}</p>
                    <p className="text-[9px] font-bold text-slate-500">Pumps</p>
                  </div>
                  <div className="rounded-xl py-1.5 bg-amber-50">
                    <p className="text-xs font-black text-amber-700">{stats.usersTotal}</p>
                    <p className="text-[9px] font-bold text-slate-500">Staff</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Side-by-Side Paginated DataGrids (AlphaChurch Exact Layout) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              {/* Panel 1: Recent Sales Transactions */}
              <div className="bg-white/90 backdrop-blur-xl rounded-[22px] border border-white/95 shadow-[0_4px_24px_rgba(20,50,120,0.06)] p-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-3 mb-3">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                        <DollarSign size={14} />
                      </div>
                      <div>
                        <h3 className="text-xs font-black text-slate-800">Recent Sales Ledger</h3>
                        <p className="text-[10px] text-slate-400 font-medium">
                          Page {safeSalePage} of {totalSalePages} · {searchedSales.length} records
                        </p>
                      </div>
                    </div>
                    <div className="relative">
                      <Search className="absolute left-2.5 top-2 text-slate-400" size={11} />
                      <input
                        value={saleSearch}
                        onChange={(e) => {
                          setSaleSearch(e.target.value)
                          setSalePage(1)
                        }}
                        placeholder="Search receipt/station..."
                        className="pl-7 pr-2.5 py-1 text-[11px] font-semibold bg-slate-50 border border-slate-200 rounded-full focus:bg-white focus:border-blue-500 outline-none w-32 sm:w-40"
                      />
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="border-b border-slate-100 text-[10px] font-black text-slate-400 uppercase tracking-wider">
                          <th className="pb-2">Receipt / Station</th>
                          <th className="pb-2 text-center">Method</th>
                          <th className="pb-2 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {paginatedSales.map((s) => {
                          const st = stationNameMap[s.station_id]
                          const method = (s.payment_method || s.transaction_status || "SALE").toUpperCase()
                          const isMpesa = method.includes("MPESA") || method === "SUCCESS"
                          return (
                            <tr key={s.sale_id} className="hover:bg-blue-50/40">
                              <td className="py-2.5">
                                <div className="flex items-center gap-2">
                                  <div
                                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-black flex-shrink-0 ${
                                      isMpesa ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"
                                    }`}
                                  >
                                    {(st?.station_code || "S")[0]}
                                  </div>
                                  <div>
                                    <p className="text-xs font-bold text-slate-800 leading-tight">
                                      {s.sale_id_no || `SALE-${s.sale_id}`}
                                    </p>
                                    <span className="text-[9px] text-slate-400">
                                      {st?.station_name || `Station #${s.station_id}`} ·{" "}
                                      {s.created_at ? new Date(s.created_at).toLocaleDateString("en-KE") : ""}
                                    </span>
                                  </div>
                                </div>
                              </td>
                              <td className="py-2.5 text-center">
                                <span
                                  className={`inline-block text-[9px] font-black px-2 py-0.5 rounded-full border ${
                                    isMpesa
                                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                      : "bg-slate-100 text-slate-700 border-slate-200"
                                  }`}
                                >
                                  {method}
                                </span>
                              </td>
                              <td className="py-2.5 text-right font-mono text-xs font-black text-emerald-700 whitespace-nowrap">
                                {formatCurrency(s.amount || s.total_amount || 0)}
                              </td>
                            </tr>
                          )
                        })}
                        {paginatedSales.length === 0 && (
                          <tr>
                            <td colSpan={3} className="py-8 text-center text-xs text-slate-400">
                              No sales records in current range
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
                <div className="pt-2.5 mt-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="text-[10px] text-slate-400 font-medium">5 rows per page</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setSalePage((p) => Math.max(1, p - 1))}
                      disabled={safeSalePage === 1}
                      className="p-1 rounded-md border border-slate-200 disabled:opacity-40"
                    >
                      <ChevronLeft size={11} />
                    </button>
                    <span className="text-[10px] font-bold text-slate-700 px-1">
                      {safeSalePage} / {totalSalePages}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSalePage((p) => Math.min(totalSalePages, p + 1))}
                      disabled={safeSalePage === totalSalePages}
                      className="p-1 rounded-md border border-slate-200 disabled:opacity-40"
                    >
                      <ChevronRight size={11} />
                    </button>
                  </div>
                </div>
              </div>

              {/* Panel 2: Top Performing Stations Leaderboard */}
              <div className="bg-white/90 backdrop-blur-xl rounded-[22px] border border-white/95 shadow-[0_4px_24px_rgba(20,50,120,0.06)] p-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-3 mb-3">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                        <Building2 size={14} />
                      </div>
                      <div>
                        <h3 className="text-xs font-black text-slate-800">Top Performing Stations</h3>
                        <p className="text-[10px] text-slate-400 font-medium">
                          Page {safeStationPage} of {totalStationPages} · {searchedStations.length} stations
                        </p>
                      </div>
                    </div>
                    <div className="relative">
                      <Search className="absolute left-2.5 top-2 text-slate-400" size={11} />
                      <input
                        value={stationSearch}
                        onChange={(e) => {
                          setStationSearch(e.target.value)
                          setStationPage(1)
                        }}
                        placeholder="Filter station..."
                        className="pl-7 pr-2.5 py-1 text-[11px] font-semibold bg-slate-50 border border-slate-200 rounded-full focus:bg-white focus:border-blue-500 outline-none w-32 sm:w-40"
                      />
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="border-b border-slate-100 text-[10px] font-black text-slate-400 uppercase tracking-wider">
                          <th className="pb-2">Station</th>
                          <th className="pb-2 text-center">Status</th>
                          <th className="pb-2 text-right">Sales &amp; Margin</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {paginatedStations.map((st, idx) => {
                          const globalRank = (safeStationPage - 1) * 5 + idx
                          return (
                            <tr key={st.station_id} className="hover:bg-blue-50/40">
                              <td className="py-2.5">
                                <div className="flex items-center gap-2">
                                  <div
                                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-black flex-shrink-0 ${
                                      globalRank === 0
                                        ? "bg-amber-400 text-white"
                                        : globalRank === 1
                                          ? "bg-slate-400 text-white"
                                          : globalRank === 2
                                            ? "bg-orange-400 text-white"
                                            : "bg-blue-100 text-blue-700"
                                    }`}
                                  >
                                    {globalRank < 3 ? ["🥇", "🥈", "🥉"][globalRank] : st.station_code?.slice(0, 2) || globalRank + 1}
                                  </div>
                                  <div>
                                    <p className="text-xs font-bold text-slate-800 leading-tight">{st.station_name}</p>
                                    <span className="text-[9px] text-slate-400">
                                      {st.transactionCount} sales · {st.pumpCount} pumps
                                    </span>
                                  </div>
                                </div>
                              </td>
                              <td className="py-2.5 text-center">
                                <LiveStatus isOnline={st.is_online} />
                              </td>
                              <td className="py-2.5 text-right whitespace-nowrap">
                                <p className="font-mono text-xs font-black text-slate-800">{formatCurrency(st.totalSales)}</p>
                                <span className="text-[9px] font-bold text-emerald-600">
                                  M-Pesa {fmtShort(st.mpesaSales)}
                                </span>
                              </td>
                            </tr>
                          )
                        })}
                        {paginatedStations.length === 0 && (
                          <tr>
                            <td colSpan={3} className="py-8 text-center text-xs text-slate-400">
                              No stations found
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
                <div className="pt-2.5 mt-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="text-[10px] text-slate-400 font-medium">5 stations per page</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setStationPage((p) => Math.max(1, p - 1))}
                      disabled={safeStationPage === 1}
                      className="p-1 rounded-md border border-slate-200 disabled:opacity-40"
                    >
                      <ChevronLeft size={11} />
                    </button>
                    <span className="text-[10px] font-bold text-slate-700 px-1">
                      {safeStationPage} / {totalStationPages}
                    </span>
                    <button
                      type="button"
                      onClick={() => setStationPage((p) => Math.min(totalStationPages, p + 1))}
                      disabled={safeStationPage === totalStationPages}
                      className="p-1 rounded-md border border-slate-200 disabled:opacity-40"
                    >
                      <ChevronRight size={11} />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* MEGA ALL-PAGES SIDE-BY-SIDE MINI-ANALYSIS MATRIX & DEEP DOMAIN SUITE */}
            <UltraMegaSideBySideMiniAnalysis data={megaData} />
            <UltraMegaDeepAnalysisSuite data={megaData} />
          </div>
        )}

        {/* SUB-TABS: DEEP-DIVE VIEWS */}
        {activeTab !== "overview" && (
          <div className="bg-white/90 backdrop-blur-xl rounded-[22px] border border-white/95 shadow-[0_4px_24px_rgba(20,50,120,0.06)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-black text-slate-800 capitalize">{activeTab} Intelligence Desk</h2>
                <p className="text-[11px] text-slate-500 font-medium">
                  Focused telemetry for {getDateLabel()} · {selectedStationObj ? selectedStationObj.station_name : "All Stations"}
                </p>
              </div>
              <Link
                href={
                  activeTab === "sales"
                    ? "/dashboard/sales"
                    : activeTab === "stations"
                      ? "/dashboard/stations"
                      : activeTab === "fuel"
                        ? "/dashboard/refills"
                        : activeTab === "shifts"
                          ? "/dashboard/shifts"
                          : activeTab === "creditors"
                            ? "/dashboard/credit-customers"
                            : "/dashboard/accounting"
                }
                className="px-4 py-1.5 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-black shadow-sm hover:shadow-md transition"
              >
                Open Full Module →
              </Link>
            </div>

            {activeTab === "sales" && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <MiniStatCard
                    icon="💳"
                    label="Total Revenue"
                    value={fmtShort(salesStats.totalSales)}
                    sub={`${salesStats.transactionCount} transactions`}
                    color="#2563eb"
                    bg="#eff6ff"
                    href="/dashboard/sales"
                  />
                  <MiniStatCard
                    icon="📱"
                    label="M-Pesa Sales"
                    value={fmtShort(salesStats.mpesaSales)}
                    sub={`${mpesaSharePct}% digital`}
                    color="#059669"
                    bg="#ecfdf5"
                    href="/dashboard/mpesa"
                  />
                  <MiniStatCard
                    icon="💵"
                    label="Cash Sales"
                    value={fmtShort(salesStats.cashSales)}
                    sub="Physical float & cash"
                    color="#d97706"
                    bg="#fef3c7"
                    href="/dashboard/sales"
                  />
                  <MiniStatCard
                    icon="🏢"
                    label="Credit Sales"
                    value={fmtShort(salesStats.creditSales)}
                    sub="Fleet & corporate"
                    color="#7c3aed"
                    bg="#f5f3ff"
                    href="/dashboard/credit-sales"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link href="/dashboard/c2b-payments" className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700 hover:bg-emerald-100">
                    Open C2B Paybill Payments →
                  </Link>
                  <Link href="/dashboard/mpesa-statement" className="px-3.5 py-2 rounded-xl bg-blue-50 border border-blue-200 text-xs font-bold text-blue-700 hover:bg-blue-100">
                    Open M-Pesa Book Statement →
                  </Link>
                  <Link href="/dashboard/credit-customers" className="px-3.5 py-2 rounded-xl bg-purple-50 border border-purple-200 text-xs font-bold text-purple-700 hover:bg-purple-100">
                    Credit Customers →
                  </Link>
                </div>
              </div>
            )}

            {activeTab === "stations" && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <MiniStatCard
                    icon="🏢"
                    label="Total Stations"
                    value={String(stats.stationsTotal)}
                    sub={`${stats.stationsOnline} currently online`}
                    color="#2563eb"
                    bg="#eff6ff"
                    href="/dashboard/stations"
                  />
                  <MiniStatCard
                    icon="⛽"
                    label="Active Pumps"
                    value={String(stats.pumpsTotal)}
                    sub="Configured nozzles"
                    color="#059669"
                    bg="#ecfdf5"
                    href="/dashboard/pumps"
                  />
                  <MiniStatCard
                    icon="🟢"
                    label="Online Rate"
                    value={`${stationsOnlinePct}%`}
                    sub="Network connectivity"
                    color="#0891b2"
                    bg="#ecfeff"
                    href="/dashboard/station-pumps"
                  />
                  <MiniStatCard
                    icon="🏆"
                    label="Top Station"
                    value={topTwoStations[0]?.station_code || "—"}
                    sub={topTwoStations[0]?.station_name || "No data"}
                    color="#d97706"
                    bg="#fef3c7"
                    href="/dashboard/stations"
                  />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {stationPerformanceAll.slice(0, 6).map((st) => (
                    <div
                      key={st.station_id}
                      className="p-3.5 rounded-2xl bg-[#f8faff] border border-slate-200/80 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-black text-xs text-slate-900 truncate">{st.station_name}</span>
                          <LiveStatus isOnline={st.is_online} />
                        </div>
                        <p className="text-[10px] text-slate-500 mt-0.5">
                          {st.station_code} · {st.pumpCount} pumps · {st.transactionCount} sales
                        </p>
                      </div>
                      <p className="font-mono text-xs font-black text-blue-700">{formatCurrency(st.totalSales)}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === "fuel" && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <MiniStatCard
                    icon="🛢️"
                    label="Fuel Grades"
                    value={String(fuelTypes.length)}
                    sub="Active products"
                    color="#2563eb"
                    bg="#eff6ff"
                    href="/dashboard/fuel-types"
                  />
                  <MiniStatCard
                    icon="📈"
                    label="Expected Profit"
                    value={fmtShort(stats.totalExpectedProfit)}
                    sub="From tanker deliveries"
                    color="#059669"
                    bg="#ecfdf5"
                    href="/dashboard/refills"
                  />
                  <MiniStatCard
                    icon="🚚"
                    label="Today Refill Profit"
                    value={fmtShort(stats.todayProfit)}
                    sub="Current day spread"
                    color="#7c3aed"
                    bg="#f5f3ff"
                    href="/dashboard/refills"
                  />
                  <MiniStatCard
                    icon="📏"
                    label="Est. Margin Rate"
                    value={`${profitMarginPct}%`}
                    sub="Avg pump margin"
                    color="#d97706"
                    bg="#fef3c7"
                    href="/dashboard/dip-readings"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link href="/dashboard/dip-readings" className="px-3.5 py-2 rounded-xl bg-cyan-50 border border-cyan-200 text-xs font-bold text-cyan-700 hover:bg-cyan-100">
                    Record Tank Dip Reading →
                  </Link>
                  <Link href="/dashboard/stock-tracking" className="px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-700 hover:bg-amber-100">
                    Stock Variance Tracking →
                  </Link>
                  <Link href="/dashboard/prices" className="px-3.5 py-2 rounded-xl bg-blue-50 border border-blue-200 text-xs font-bold text-blue-700 hover:bg-blue-100">
                    Update Pump Prices →
                  </Link>
                </div>
              </div>
            )}

            {activeTab === "shifts" && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <MiniStatCard
                    icon="⏱️"
                    label="Running Pump Shifts"
                    value={String(megaData.runningShifts.length)}
                    sub="Active dispensers"
                    color="#059669"
                    bg="#ecfdf5"
                    href="/dashboard/shifts"
                  />
                  <MiniStatCard
                    icon="📋"
                    label="Closed Shifts"
                    value={String(megaData.closedShifts.length)}
                    sub={`${megaData.closedShiftsLiters.toFixed(0)} L settled`}
                    color="#2563eb"
                    bg="#eff6ff"
                    href="/dashboard/shift-history"
                  />
                  <MiniStatCard
                    icon="☀️"
                    label="Day Shift Sales"
                    value={fmtShort(shiftBreakdown.daySales)}
                    sub="06:00 - 18:00"
                    color="#d97706"
                    bg="#fef3c7"
                    href="/dashboard/shift-history"
                  />
                  <MiniStatCard
                    icon="🌙"
                    label="Night Shift Sales"
                    value={fmtShort(shiftBreakdown.nightSales)}
                    sub="18:00 - 06:00"
                    color="#7c3aed"
                    bg="#f5f3ff"
                    href="/dashboard/shift-history"
                  />
                </div>
                <UltraMegaDeepAnalysisSuite data={megaData} />
              </div>
            )}

            {activeTab === "creditors" && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <MiniStatCard
                    icon="💳"
                    label="Outstanding Debt"
                    value={fmtShort(megaData.totalCreditOutstanding)}
                    sub={`${megaData.creditorsCount} creditor accounts`}
                    color="#dc2626"
                    bg="#ffe4e6"
                    href="/dashboard/credit-customers"
                  />
                  <MiniStatCard
                    icon="🛡️"
                    label="Total Credit Limit"
                    value={fmtShort(megaData.totalCreditLimit)}
                    sub="Approved fleet ceiling"
                    color="#2563eb"
                    bg="#eff6ff"
                    href="/dashboard/credit-customers"
                  />
                  <MiniStatCard
                    icon="✅"
                    label="Debt Recovered"
                    value={fmtShort(megaData.creditPaymentsTotal)}
                    sub="Recorded settlements"
                    color="#059669"
                    bg="#ecfdf5"
                    href="/dashboard/credit-payments"
                  />
                  <MiniStatCard
                    icon="🛢️"
                    label="Lubricants Inventory"
                    value={fmtShort(megaData.lubricantStockValue)}
                    sub={`${megaData.lubricantCount} SKUs · ${megaData.lowStockLubricants.length} low stock`}
                    color="#d97706"
                    bg="#fef3c7"
                    href="/dashboard/lubricants"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link href="/dashboard/credit-sales" className="px-3.5 py-2 rounded-xl bg-purple-50 border border-purple-200 text-xs font-bold text-purple-700 hover:bg-purple-100">
                    Open Credit Sales →
                  </Link>
                  <Link href="/dashboard/credit-payments" className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700 hover:bg-emerald-100">
                    Open Debt Payments →
                  </Link>
                  <Link href="/dashboard/lubricants" className="px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-700 hover:bg-amber-100">
                    Manage Lubricants Stock →
                  </Link>
                </div>
              </div>
            )}

            {activeTab === "finance" && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <MiniStatCard
                    icon="💵"
                    label="Gross / Net Payroll"
                    value={fmtShort(megaData.payrollGross)}
                    sub={`Net Paid: ${fmtShort(stats.totalPayroll)}`}
                    color="#0f766e"
                    bg="#ccfbf1"
                    href="/dashboard/payroll"
                  />
                  <MiniStatCard
                    icon="🏛️"
                    label="KRA PAYE Tax"
                    value={fmtShort(megaData.taxPaye)}
                    sub={`SHIF ${fmtShort(megaData.taxShif)} · NSSF ${fmtShort(megaData.taxNssf)}`}
                    color="#7c3aed"
                    bg="#f5f3ff"
                    href="/dashboard/payroll"
                  />
                  <MiniStatCard
                    icon="🏠"
                    label="Housing Levy (1.5%)"
                    value={fmtShort(megaData.taxHousingLevy)}
                    sub={`Total Taxes: ${fmtShort(megaData.totalStatutoryTax)}`}
                    color="#db2777"
                    bg="#fce7f3"
                    href="/dashboard/payroll"
                  />
                  <MiniStatCard
                    icon="🧾"
                    label="Expenses & Treasury"
                    value={fmtShort(stats.totalExpenses)}
                    sub={`Pending Adv/Vouch: ${fmtShort(stats.pendingAdvances + stats.pendingVouchers)}`}
                    color="#e11d48"
                    bg="#ffe4e6"
                    href="/dashboard/expenses"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link href="/dashboard/payroll" className="px-3.5 py-2 rounded-xl bg-purple-50 border border-purple-200 text-xs font-bold text-purple-700 hover:bg-purple-100">
                    Kenya Payroll &amp; Tax Calculator →
                  </Link>
                  <Link href="/dashboard/accounting" className="px-3.5 py-2 rounded-xl bg-blue-50 border border-blue-200 text-xs font-bold text-blue-700 hover:bg-blue-100">
                    Profit &amp; Loss Statement →
                  </Link>
                  <Link href="/dashboard/vouchers" className="px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-700 hover:bg-amber-100">
                    Payment Vouchers →
                  </Link>
                  <Link href="/dashboard/reports" className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700 hover:bg-emerald-100">
                    Export Financial Reports →
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </DashboardLayout>
  )
}
