"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  Calendar,
  CheckCircle2,
  Coins,
  FileSpreadsheet,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  User,
  Wallet,
} from "lucide-react"
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { UltraHeroCard } from "@/components/ui/ultra-hero-card"
import { UltraPagination } from "@/components/ui/ultra-pagination"
import { toast } from "@/components/ui/toast"
import { formatCurrency, formatDateTime, getErrorMessage } from "@/lib/utils"
import { supabase, isSupabaseConfigured, getActiveDbSchema } from "@/lib/supabase"
import { exportUltraMultiSheetExcel } from "@/lib/ultra-excel-export"
import { loadTaxConfig } from "@/lib/tax-settings"
import {
  type BankingNonFuelSaleRow,
  type BankingSaleRow,
  type CashDropRecord,
  type CreateCashDropInput,
  deleteCashDrop,
  fetchCashDrops,
  insertCashDrop,
  toEatDateKey,
} from "@/lib/cash-drops-banking"
import {
  type AttendantCashStanding,
  type MinimalPumpShiftRef,
  type MinimalStationRef,
  type MinimalUserRef,
  RecordCashDropModal,
  printSingleCashDropReceipt,
} from "@/components/banking/banking-modals"

type DropsTab = "drops-log" | "risk-radar" | "shift-helper"
type PeriodPreset = "today" | "7d" | "30d" | "all"

function getEatTodayIso(): string {
  const eatMs = Date.now() + 3 * 3600 * 1000
  return new Date(eatMs).toISOString().slice(0, 10)
}

function addDaysIso(dateIso: string, delta: number): string {
  const d = new Date(`${dateIso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + delta)
  return d.toISOString().slice(0, 10)
}

function isCashSale(pm?: string | null, status?: string | null): boolean {
  const p = (pm || "").trim().toLowerCase()
  const st = (status || "").trim().toLowerCase()
  if (st === "failed" || st === "cancelled" || st === "pending" || st === "credit") return false
  return !["mpesa", "c2b", "stk", "credit", "visa", "card", "visa_card", "pdq", "debit_card", "credit_card", "bank_card"].includes(p)
}

const EXCESS_CASH_RISK_THRESHOLD = 15000

export default function AttendantCashDropsPage() {
  const activeSchema = useMemo(() => getActiveDbSchema(), [])
  const todayIso = useMemo(() => getEatTodayIso(), [])

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [tableMissing, setTableMissing] = useState(false)
  const [activeTab, setActiveTab] = useState<DropsTab>("drops-log")
  const [preset, setPreset] = useState<PeriodPreset>("today")
  const [fromDate, setFromDate] = useState<string>(() => getEatTodayIso())
  const [toDate, setToDate] = useState<string>(() => getEatTodayIso())
  const [stationFilter, setStationFilter] = useState<number | "all">("all")
  const [searchQuery, setSearchQuery] = useState("")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  const [stations, setStations] = useState<MinimalStationRef[]>([])
  const [attendants, setAttendants] = useState<MinimalUserRef[]>([])
  const [openShifts, setOpenShifts] = useState<MinimalPumpShiftRef[]>([])
  const [drops, setDrops] = useState<CashDropRecord[]>([])
  const [fuelSales, setFuelSales] = useState<BankingSaleRow[]>([])
  const [lubeSales, setLubeSales] = useState<BankingNonFuelSaleRow[]>([])
  const [gasSales, setGasSales] = useState<BankingNonFuelSaleRow[]>([])
  const [currentUser, setCurrentUser] = useState<{ id?: number; fullName?: string; username?: string } | null>(null)

  const [showDropModal, setShowDropModal] = useState(false)
  const [preselectAttendantId, setPreselectAttendantId] = useState<number | null>(null)

  // Separate Attendant Shift-Close Cash Helper
  const [helperAttendantId, setHelperAttendantId] = useState<number>(0)
  const [helperCoinsText, setHelperCoinsText] = useState("0")
  const [helperNotesText, setHelperNotesText] = useState("0")

  useEffect(() => {
    try {
      const raw = localStorage.getItem("currentUser") || localStorage.getItem("user_session")
      if (raw) {
        const parsed = JSON.parse(raw)
        setCurrentUser({
          id: parsed.id ?? parsed.user_id,
          fullName: parsed.fullName || parsed.full_name,
          username: parsed.username,
        })
      }
    } catch {
      // Ignore storage error
    }
  }, [])

  const applyPreset = (p: PeriodPreset) => {
    setPreset(p)
    const today = getEatTodayIso()
    if (p === "today") {
      setFromDate(today)
      setToDate(today)
    } else if (p === "7d") {
      setFromDate(addDaysIso(today, -6))
      setToDate(today)
    } else if (p === "30d") {
      setFromDate(addDaysIso(today, -29))
      setToDate(today)
    } else {
      setFromDate("")
      setToDate("")
    }
  }

  const loadData = useCallback(async () => {
    if (!isSupabaseConfigured() || !supabase) {
      setLoading(false)
      return
    }
    setRefreshing(true)
    try {
      const client = supabase
      const [stRes, usrRes, shRes, salRes, lubRes, gasRes, dropsRes] = await Promise.all([
        client.from("stations").select("station_id, station_name, station_code").eq("is_active", true).order("station_name"),
        client.from("users_new").select("user_id, full_name, username, role_id").eq("is_active", true).order("full_name"),
        client
          .from("pump_shifts")
          .select("pump_shift_id, attendant_id, station_id, pump_id, opening_time, pump:pumps(pump_name)")
          .eq("is_closed", false),
        client
          .from("sales")
          .select("sale_id, station_id, attendant_id, pump_shift_id, amount, total_amount, payment_method, transaction_status, created_at, sale_time")
          .order("created_at", { ascending: false })
          .limit(3000),
        client
          .from("lubricant_sales")
          .select("sale_id, station_id, attendant_id, total_amount, payment_method, created_at, sale_time")
          .limit(1500),
        client
          .from("gas_sales")
          .select("sale_id, station_id, attendant_id, total_amount, payment_method, created_at, sale_time")
          .limit(1500),
        fetchCashDrops({ limit: 1000 }),
      ])

      const normOpen = ((shRes.data || []) as Array<Record<string, unknown>>).map((s) => ({
        pump_shift_id: Number(s.pump_shift_id),
        attendant_id: Number(s.attendant_id || 0),
        station_id: s.station_id ? Number(s.station_id) : null,
        pump_id: s.pump_id ? Number(s.pump_id) : null,
        opening_time: s.opening_time ? String(s.opening_time) : undefined,
        pump: Array.isArray(s.pump) ? (s.pump[0] as MinimalPumpShiftRef["pump"]) : (s.pump as MinimalPumpShiftRef["pump"]),
      }))

      setStations((stRes.data || []) as MinimalStationRef[])
      setAttendants((usrRes.data || []) as MinimalUserRef[])
      setOpenShifts(normOpen)
      setFuelSales((salRes.data || []) as BankingSaleRow[])
      setLubeSales(lubRes.error ? [] : ((lubRes.data || []) as BankingNonFuelSaleRow[]))
      setGasSales(gasRes.error ? [] : ((gasRes.data || []) as BankingNonFuelSaleRow[]))
      setDrops(dropsRes.drops)
      setTableMissing(dropsRes.tableMissing)
    } catch (err) {
      toast.error("Load Failed", getErrorMessage(err))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const selectedStationId = stationFilter === "all" ? null : stationFilter

  const attendantStandings: AttendantCashStanding[] = useMemo(() => {
    const map = new Map<number, AttendantCashStanding>()
    const ensure = (attId: number, stId?: number | null): AttendantCashStanding => {
      const ex = map.get(attId)
      if (ex) return ex
      const usr = attendants.find((u) => u.user_id === attId)
      const created: AttendantCashStanding = {
        attendantId: attId,
        fullName: usr?.full_name || `Attendant #${attId}`,
        stationId: stId ?? null,
        cashSoldToday: 0,
        droppedToday: 0,
        remainingInHand: 0,
        dropCountToday: 0,
      }
      map.set(attId, created)
      return created
    }

    openShifts.forEach((sh) => {
      if (selectedStationId && sh.station_id && sh.station_id !== selectedStationId) return
      if (sh.attendant_id) ensure(sh.attendant_id, sh.station_id)
    })

    fuelSales.forEach((s) => {
      if (selectedStationId && s.station_id && s.station_id !== selectedStationId) return
      if (!s.attendant_id || !isCashSale(s.payment_method, s.transaction_status)) return
      if (toEatDateKey(s.sale_time || s.created_at) !== todayIso) return
      ensure(Number(s.attendant_id), s.station_id).cashSoldToday += Number(s.total_amount ?? s.amount ?? 0)
    })

    ;[...lubeSales, ...gasSales].forEach((s) => {
      if (selectedStationId && s.station_id && s.station_id !== selectedStationId) return
      if (!s.attendant_id || !isCashSale(s.payment_method)) return
      if (toEatDateKey(s.sale_time || s.created_at) !== todayIso) return
      ensure(Number(s.attendant_id), s.station_id).cashSoldToday += Number(s.total_amount ?? 0)
    })

    drops.forEach((d) => {
      if (selectedStationId && d.station_id && d.station_id !== selectedStationId) return
      if (toEatDateKey(d.drop_time || d.created_at) !== todayIso) return
      const row = ensure(Number(d.attendant_id), d.station_id)
      row.droppedToday += Number(d.drop_amount || 0)
      row.dropCountToday += 1
    })

    return Array.from(map.values())
      .map((a) => ({
        ...a,
        cashSoldToday: Number(a.cashSoldToday.toFixed(2)),
        droppedToday: Number(a.droppedToday.toFixed(2)),
        remainingInHand: Number(Math.max(0, a.cashSoldToday - a.droppedToday).toFixed(2)),
      }))
      .sort((a, b) => b.remainingInHand - a.remainingInHand || b.droppedToday - a.droppedToday)
  }, [attendants, openShifts, fuelSales, lubeSales, gasSales, drops, todayIso, selectedStationId])

  useEffect(() => {
    if (helperAttendantId === 0 && attendantStandings.length > 0) {
      setHelperAttendantId(attendantStandings[0].attendantId)
      setHelperCoinsText("0")
      setHelperNotesText(String(attendantStandings[0].remainingInHand))
    }
  }, [attendantStandings, helperAttendantId])

  const filteredDrops = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return drops.filter((d) => {
      if (selectedStationId && d.station_id && d.station_id !== selectedStationId) return false
      const dk = toEatDateKey(d.drop_time || d.created_at)
      if (fromDate && dk < fromDate) return false
      if (toDate && dk > toDate) return false
      if (q) {
        const hay = `${d.drop_code || ""} ${d.attendant?.full_name || ""} ${d.received_by_name || ""} ${d.notes_breakdown || ""}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [drops, selectedStationId, fromDate, toDate, searchQuery])

  useEffect(() => {
    setPage(1)
  }, [activeTab, selectedStationId, fromDate, toDate, searchQuery])

  const paginatedDrops = useMemo(
    () => filteredDrops.slice((page - 1) * pageSize, page * pageSize),
    [filteredDrops, page, pageSize]
  )

  const stationLabel =
    selectedStationId != null
      ? stations.find((s) => s.station_id === selectedStationId)?.station_name || "Station"
      : "All Stations Enterprise"

  const kpis = useMemo(() => {
    const totalDroppedPeriod = filteredDrops.reduce((s, d) => s + Number(d.drop_amount || 0), 0)
    const todaySold = attendantStandings.reduce((s, a) => s + a.cashSoldToday, 0)
    const todayDropped = attendantStandings.reduce((s, a) => s + a.droppedToday, 0)
    const totalRemainingWithAttendants = attendantStandings.reduce((s, a) => s + a.remainingInHand, 0)
    const riskCount = attendantStandings.filter((a) => a.remainingInHand > EXCESS_CASH_RISK_THRESHOLD).length
    const avgDrop = filteredDrops.length > 0 ? totalDroppedPeriod / filteredDrops.length : 0
    return {
      totalDroppedPeriod,
      dropCount: filteredDrops.length,
      todaySold,
      todayDropped,
      totalRemainingWithAttendants,
      riskCount,
      avgDrop,
    }
  }, [filteredDrops, attendantStandings])

  const attendantChartData = useMemo(
    () =>
      attendantStandings.slice(0, 8).map((a) => ({
        name: a.fullName.split(" ")[0],
        "Dropped Safe": Math.round(a.droppedToday),
        "Held at Pump": Math.round(a.remainingInHand),
      })),
    [attendantStandings]
  )

  const dailyDropTrend = useMemo(() => {
    const map = new Map<string, { day: string; Dropped: number; Drops: number }>()
    drops.forEach((d) => {
      if (selectedStationId && d.station_id && d.station_id !== selectedStationId) return
      const dk = toEatDateKey(d.drop_time || d.created_at)
      if (!dk) return
      const ex = map.get(dk) || { day: dk.slice(5), Dropped: 0, Drops: 0 }
      ex.Dropped += Number(d.drop_amount || 0)
      ex.Drops += 1
      map.set(dk, ex)
    })
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-14)
      .map((x) => x[1])
  }, [drops, selectedStationId])

  const helperStanding = useMemo(
    () => attendantStandings.find((a) => a.attendantId === helperAttendantId) || attendantStandings[0] || null,
    [attendantStandings, helperAttendantId]
  )
  const helperDropsToday = useMemo(() => {
    const id = helperStanding?.attendantId
    if (!id) return []
    return drops.filter(
      (d) => Number(d.attendant_id) === id && toEatDateKey(d.drop_time || d.created_at) === todayIso
    )
  }, [drops, helperStanding, todayIso])
  const helperDroppedTotal = helperDropsToday.reduce((s, d) => s + Number(d.drop_amount || 0), 0)
  const helperCashNow = Number(((parseFloat(helperCoinsText) || 0) + (parseFloat(helperNotesText) || 0)).toFixed(2))
  const helperTotalClosingCash = Number((helperDroppedTotal + helperCashNow).toFixed(2))
  const helperDiffVsSales = Number((helperTotalClosingCash - (helperStanding?.cashSoldToday || 0)).toFixed(2))

  const handleSaveDrop = async (input: CreateCashDropInput) => {
    await insertCashDrop(input)
    toast.success("Safe Drop Recorded", `Dropped ${formatCurrency(input.dropAmount)} · Left at pump ${formatCurrency(input.remainingCashInHand)}`)
    await loadData()
  }

  const handleDeleteDrop = async (dropId: number) => {
    if (!confirm("Delete this cash drop voucher?")) return
    try {
      await deleteCashDrop(dropId)
      toast.success("Deleted", "Cash drop voucher removed.")
      await loadData()
    } catch (err) {
      toast.error("Delete Failed", getErrorMessage(err))
    }
  }

  const handleExportExcel = async () => {
    const taxCfg = loadTaxConfig()
    const resolvedCompany =
      taxCfg.companyDisplayName ||
      stations.find((s) => s.station_id === selectedStationId)?.station_name ||
      stations[0]?.station_name ||
      stationLabel
    await exportUltraMultiSheetExcel({
      companyName: resolvedCompany,
      companyTagline: "Forecourt Mid-Shift Attendant Cash Custody (Separate from Office Banking)",
      stationLabel,
      dateRangeText: `${fromDate || "ALL"} → ${toDate || "ALL"}`,
      fileName: `attendant-cash-drops-${todayIso}`,
      sheets: [
        {
          sheetName: "1. Safe Drop Vouchers",
          title: "Pump Attendant Safe Cash Drops Register",
          subtitle: `${filteredDrops.length} voucher(s) recorded`,
          tabColorHex: "059669",
          accentColorHex: "059669",
          summaryItems: [
            { label: "Cash Sold Today", value: formatCurrency(kpis.todaySold) },
            { label: "Dropped Today", value: formatCurrency(kpis.todayDropped) },
            { label: "Left w/ Attendants", value: formatCurrency(kpis.totalRemainingWithAttendants) },
            { label: "Period Drops Total", value: formatCurrency(kpis.totalDroppedPeriod) },
          ],
          columns: [
            { header: "Drop Voucher", key: "code", minWidth: 16, align: "center", type: "text" },
            { header: "Drop Timestamp", key: "time", minWidth: 20, align: "left", type: "text" },
            { header: "Station", key: "station", minWidth: 18, align: "left", type: "text" },
            { header: "Pump Attendant", key: "attendant", minWidth: 24, align: "left", type: "text" },
            { header: "Cash Sold at Drop", key: "sold", minWidth: 18, align: "right", type: "currency" },
            { header: "Dropped to Safe", key: "dropped", minWidth: 18, align: "right", type: "currency" },
            { header: "Left at Pump", key: "remaining", minWidth: 18, align: "right", type: "currency" },
            { header: "Safe Receiver", key: "receiver", minWidth: 20, align: "left", type: "text" },
            { header: "Coins / Notes Breakdown", key: "notes", minWidth: 24, align: "left", type: "text" },
          ],
          rows: filteredDrops.map((d) => ({
            code: d.drop_code || `DRP-${d.drop_id}`,
            time: formatDateTime(d.drop_time || d.created_at),
            station: d.station?.station_name || stationLabel,
            attendant: d.attendant?.full_name || `Attendant #${d.attendant_id}`,
            sold: Number(d.cash_sales_at_drop || 0),
            dropped: Number(d.drop_amount || 0),
            remaining: Number(d.remaining_cash_in_hand || 0),
            receiver: d.received_by_name || "Office Safe",
            notes: d.notes_breakdown || "—",
          })),
          totalsRow: {
            code: `TOTAL (${filteredDrops.length} drops)`,
            time: "",
            station: "",
            attendant: "",
            sold: filteredDrops.reduce((s, d) => s + Number(d.cash_sales_at_drop || 0), 0),
            dropped: filteredDrops.reduce((s, d) => s + Number(d.drop_amount || 0), 0),
            remaining: filteredDrops.reduce((s, d) => s + Number(d.remaining_cash_in_hand || 0), 0),
            receiver: "",
            notes: "",
          },
        },
        {
          sheetName: "2. Attendant Risk Radar",
          title: "Live Shift Attendant Cash Exposure Standing",
          subtitle: `Excess Risk Threshold: ${formatCurrency(EXCESS_CASH_RISK_THRESHOLD)}`,
          tabColorHex: "071B45",
          accentColorHex: "071B45",
          summaryItems: [
            { label: "Active Attendants", value: String(attendantStandings.length) },
            { label: "High Cash Risk Staff", value: String(kpis.riskCount) },
            { label: "Net Cash Still at Pumps", value: formatCurrency(kpis.totalRemainingWithAttendants) },
          ],
          columns: [
            { header: "Pump Attendant", key: "fullName", minWidth: 24, align: "left", type: "text" },
            { header: "Drops Today #", key: "dropCountToday", minWidth: 14, align: "center", type: "number" },
            { header: "Cash Sold Today", key: "cashSoldToday", minWidth: 18, align: "right", type: "currency" },
            { header: "Dropped to Safe", key: "droppedToday", minWidth: 18, align: "right", type: "currency" },
            { header: "Left at Pump", key: "remainingInHand", minWidth: 18, align: "right", type: "currency" },
            { header: "Risk Status", key: "riskStatus", minWidth: 22, align: "center", type: "text" },
          ],
          rows: attendantStandings.map((a) => ({
            fullName: a.fullName,
            dropCountToday: a.dropCountToday,
            cashSoldToday: a.cashSoldToday,
            droppedToday: a.droppedToday,
            remainingInHand: a.remainingInHand,
            riskStatus:
              a.remainingInHand > EXCESS_CASH_RISK_THRESHOLD
                ? "HIGH EXPOSURE — DROP NOW"
                : "SAFE LEVEL",
          })),
          totalsRow: {
            fullName: `TOTAL (${attendantStandings.length} staff)`,
            dropCountToday: attendantStandings.reduce((s, a) => s + a.dropCountToday, 0),
            cashSoldToday: attendantStandings.reduce((s, a) => s + a.cashSoldToday, 0),
            droppedToday: attendantStandings.reduce((s, a) => s + a.droppedToday, 0),
            remainingInHand: attendantStandings.reduce((s, a) => s + a.remainingInHand, 0),
            riskStatus: "",
          },
        },
      ],
    })
  }

  return (
    <DashboardLayout>
      <div className="space-y-5 pb-12">
        {/* Executive Aurora Header */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[26px] border border-white shadow-[0_10px_40px_rgba(12,35,90,0.08)] p-5 sm:p-6">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-[#071b45] text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3 text-emerald-300" />
                  FORECOURT SAFE CUSTODY &amp; RISK PREVENTION
                </span>
                <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-black">
                  Attendant → Office Safe (Separate From Banking)
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2.5">
                <Coins className="w-6 h-6 text-emerald-600 shrink-0" />
                Pump Attendant Cash Drops &amp; Shift-Close Cash Helper
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 max-w-3xl">
                Track mid-shift cash surrendered by pump attendants to the office safe so excess cash is never carried at
                the pumps (e.g. KES 40,000 sold → KES 35,000 dropped → KES 5,000 change left). Includes separate
                shift-close totals calculator.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button type="button" variant="outline" onClick={loadData} disabled={refreshing} className="rounded-xl gap-1.5">
                <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} /> Sync
              </Button>
              <Button type="button" variant="outline" onClick={handleExportExcel} className="rounded-xl gap-1.5 text-emerald-700 border-emerald-200">
                <FileSpreadsheet className="w-4 h-4" /> Excel
              </Button>
              <Link
                href="/dashboard/shifts"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold"
              >
                Forecourt Shifts <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Button
                type="button"
                onClick={() => {
                  setPreselectAttendantId(null)
                  setShowDropModal(true)
                }}
                className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-1.5 shadow-sm"
              >
                <Plus className="w-4 h-4" /> Record Cash Drop
              </Button>
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "today", label: "Today" },
                  { id: "7d", label: "7 Days" },
                  { id: "30d", label: "30 Days" },
                  { id: "all", label: "All Time" },
                ] as Array<{ id: PeriodPreset; label: string }>
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition ${
                    preset === p.id ? "bg-[#071b45] text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => {
                    setPreset("all")
                    setFromDate(e.target.value)
                  }}
                  className="bg-transparent font-semibold outline-none"
                />
                <span className="text-slate-400">→</span>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => {
                    setPreset("all")
                    setToDate(e.target.value)
                  }}
                  className="bg-transparent font-semibold outline-none"
                />
              </div>

              <select
                value={stationFilter === "all" ? "all" : String(stationFilter)}
                onChange={(e) => setStationFilter(e.target.value === "all" ? "all" : Number(e.target.value))}
                className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700"
              >
                <option value="all">All Stations ({stations.length})</option>
                {stations.map((s) => (
                  <option key={s.station_id} value={s.station_id}>
                    {s.station_name}
                  </option>
                ))}
              </select>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search attendant or drop code..."
                  className="pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium w-52 outline-none"
                />
              </div>
            </div>
          </div>
        </div>

        {tableMissing && (
          <div className="rounded-[20px] bg-amber-50 border border-amber-200 p-4 flex items-center gap-3 text-xs text-amber-900">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            <span>
              The cash drops store is initializing for schema <strong>{activeSchema}</strong>. Contact your system
              administrator if new safe drops cannot be saved.
            </span>
          </div>
        )}

        {/* 6 UltraHero KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
          <UltraHeroCard
            variant="blue"
            icon={<Banknote className="w-5 h-5 text-white" />}
            label="Today's Forecourt Cash"
            value={formatCurrency(kpis.todaySold)}
            sublabel="Live Cash Sold across attendants"
            badge="TODAY CASH"
          />
          <UltraHeroCard
            variant="emerald"
            icon={<Coins className="w-5 h-5 text-white" />}
            label="Dropped to Office Safe"
            value={formatCurrency(kpis.totalDroppedPeriod)}
            sublabel={`${kpis.dropCount} safe drop voucher(s)`}
            badge="IN SAFE"
            trendSeries={dailyDropTrend.map((x) => x.Dropped)}
          />
          <UltraHeroCard
            variant="amber"
            icon={<Wallet className="w-5 h-5 text-white" />}
            label="Remaining at Pumps"
            value={formatCurrency(kpis.totalRemainingWithAttendants)}
            sublabel="Working float currently held by staff"
            badge="AT PUMPS"
          />
          <UltraHeroCard
            variant={kpis.riskCount > 0 ? "rose" : "emerald"}
            icon={<ShieldAlert className="w-5 h-5 text-white" />}
            label="Excess Cash Alerts"
            value={kpis.riskCount}
            sublabel={`Attendants > ${formatCurrency(EXCESS_CASH_RISK_THRESHOLD)}`}
            badge={kpis.riskCount > 0 ? "DROP NOW" : "SAFE LEVEL"}
          />
          <UltraHeroCard
            variant="cyan"
            icon={<TrendingUp className="w-5 h-5 text-white" />}
            label="Avg Cash Drop Size"
            value={formatCurrency(kpis.avgDrop)}
            sublabel="Per safe handover trip"
            badge="AVERAGE"
          />
          <UltraHeroCard
            variant="purple"
            icon={<ShieldCheck className="w-5 h-5 text-white" />}
            label="Today Drop Ratio"
            value={`${kpis.todaySold > 0 ? Math.min(100, Math.round((kpis.todayDropped / kpis.todaySold) * 100)) : 100}%`}
            sublabel="Secured in office safe today"
            badge="CUSTODY"
          />
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <Card className="lg:col-span-7 bg-white/95 rounded-[24px] border border-white shadow-sm">
            <CardContent className="p-5">
              <h3 className="text-sm font-black text-slate-900 mb-3">
                Attendant Safe Exposure: Dropped in Safe vs Still Held at Pump
              </h3>
              <div className="h-56">
                {attendantChartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={attendantChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#475569" }} />
                      <YAxis tick={{ fontSize: 10, fill: "#64748b" }} />
                      <Tooltip formatter={(val: unknown) => formatCurrency(Number(val || 0))} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="Dropped Safe" fill="#059669" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Held at Pump" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">
                    No active attendant cash activity today yet.
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-5 bg-white/95 rounded-[24px] border border-white shadow-sm">
            <CardContent className="p-5">
              <h3 className="text-sm font-black text-slate-900 mb-3">14-Day Safe Drop Volume Curve</h3>
              <div className="h-56">
                {dailyDropTrend.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={dailyDropTrend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="day" tick={{ fontSize: 11, fill: "#475569" }} />
                      <YAxis tick={{ fontSize: 10, fill: "#64748b" }} />
                      <Tooltip formatter={(val: unknown) => formatCurrency(Number(val || 0))} />
                      <Area type="monotone" dataKey="Dropped" stroke="#059669" fill="#d1fae5" strokeWidth={2.5} />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">
                    Record cash drops to view historical safe trends.
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 3 Workbench Tabs */}
        <Card className="bg-white/95 rounded-[26px] border border-white shadow-sm overflow-hidden">
          <div className="px-5 pt-4 pb-3 border-b border-slate-100 flex flex-wrap items-center gap-2">
            {[
              { id: "drops-log" as const, label: `Individual Safe Drops Log (${filteredDrops.length})`, icon: Coins },
              { id: "risk-radar" as const, label: `Live Attendant Cash Risk Monitor (${attendantStandings.length})`, icon: User },
              { id: "shift-helper" as const, label: "Attendant Shift-Close Cash Helper", icon: Wallet },
            ].map((t) => {
              const Icon = t.icon
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition ${
                    activeTab === t.id ? "bg-[#071b45] text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              )
            })}
          </div>

          <CardContent className="p-0">
            {loading ? (
              <div className="p-12 text-center text-sm text-slate-500">Loading attendant safe drops...</div>
            ) : activeTab === "drops-log" ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-[#071b45] text-white text-[11px] uppercase">
                      <th className="px-4 py-3 text-left">Drop Voucher &amp; Time</th>
                      <th className="px-3 py-3 text-left">Pump Attendant</th>
                      <th className="px-3 py-3 text-left">Station</th>
                      <th className="px-3 py-3 text-right">Cash Sold at Drop</th>
                      <th className="px-3 py-3 text-right">Drop to Office Safe</th>
                      <th className="px-3 py-3 text-right">Left w/ Attendant</th>
                      <th className="px-3 py-3 text-left">Safe Receiver &amp; Notes</th>
                      <th className="px-4 py-3 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredDrops.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-12 text-center text-slate-400">
                          No attendant safe drops recorded in this period. Click &quot;Record Cash Drop&quot; or log from
                          the Android Attendant App.
                        </td>
                      </tr>
                    ) : (
                      paginatedDrops.map((d) => (
                        <tr key={d.drop_id} className="hover:bg-emerald-50/30">
                          <td className="px-4 py-3">
                            <p className="font-mono font-bold text-slate-900">{d.drop_code || `DRP-${d.drop_id}`}</p>
                            <p className="text-[10px] text-slate-500">{formatDateTime(d.drop_time || d.created_at)}</p>
                          </td>
                          <td className="px-3 py-3 font-bold text-slate-900">
                            {d.attendant?.full_name || `Attendant #${d.attendant_id}`}
                          </td>
                          <td className="px-3 py-3 text-slate-600">{d.station?.station_name || "Station"}</td>
                          <td className="px-3 py-3 text-right font-mono">{formatCurrency(d.cash_sales_at_drop)}</td>
                          <td className="px-3 py-3 text-right font-mono font-black text-emerald-700 text-sm">
                            {formatCurrency(d.drop_amount)}
                          </td>
                          <td className="px-3 py-3 text-right font-mono font-bold text-amber-700">
                            {formatCurrency(d.remaining_cash_in_hand)}
                          </td>
                          <td className="px-3 py-3">
                            <span className="font-semibold text-slate-800">{d.received_by_name || "Office Safe"}</span>
                            {d.notes_breakdown && (
                              <span className="block text-[10px] text-slate-500 truncate max-w-xs">{d.notes_breakdown}</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-center whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => printSingleCashDropReceipt(d, d.station?.station_name ?? undefined)}
                                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700"
                                title="Print 80mm Drop Receipt"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteDrop(d.drop_id)}
                                className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-600"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
                <UltraPagination
                  totalItems={filteredDrops.length}
                  currentPage={page}
                  pageSize={pageSize}
                  onPageChange={setPage}
                  onPageSizeChange={setPageSize}
                  itemLabel="safe drop vouchers"
                />
              </div>
            ) : activeTab === "risk-radar" ? (
              <div className="p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {attendantStandings.map((att) => {
                  const highRisk = att.remainingInHand > EXCESS_CASH_RISK_THRESHOLD
                  return (
                    <div
                      key={att.attendantId}
                      className={`rounded-2xl border p-4 space-y-3 ${
                        highRisk ? "bg-rose-50/70 border-rose-300" : "bg-[#f8faff] border-slate-200"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-black text-slate-900 text-sm">{att.fullName}</span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                            highRisk ? "bg-rose-600 text-white" : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {highRisk ? "EXCESS CASH — DROP NOW" : `${att.dropCountToday} DROPS OK`}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-xs">
                        <div>
                          <span className="text-[10px] text-slate-500 block">Cash Sold</span>
                          <span className="font-mono font-bold">{formatCurrency(att.cashSoldToday)}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-emerald-700 block">Dropped</span>
                          <span className="font-mono font-bold text-emerald-700">{formatCurrency(att.droppedToday)}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-amber-700 block">Held at Pump</span>
                          <span className="font-mono font-black text-amber-800">{formatCurrency(att.remainingInHand)}</span>
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          setPreselectAttendantId(att.attendantId)
                          setShowDropModal(true)
                        }}
                        className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs"
                      >
                        Record Cash Drop for {att.fullName.split(" ")[0]}
                      </Button>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="p-5 sm:p-6 space-y-4 bg-[#f8faff]">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200 p-4">
                  <div>
                    <h3 className="text-sm font-black text-slate-900">
                      Attendant Shift-Close Cash Helper (Drops + Cash Now = Grand Total)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Dedicated reference worksheet helping pump attendants add all mid-shift office drops plus remaining
                      cash in hand at shift end.
                    </p>
                  </div>
                  <select
                    value={helperStanding?.attendantId || 0}
                    onChange={(e) => {
                      const nextId = Number(e.target.value)
                      setHelperAttendantId(nextId)
                      const nextSt = attendantStandings.find((a) => a.attendantId === nextId)
                      setHelperCoinsText("0")
                      setHelperNotesText(String(nextSt?.remainingInHand ?? 0))
                    }}
                    className="px-3.5 py-2 bg-[#f8faff] border border-slate-200 rounded-xl text-xs font-bold"
                  >
                    {attendants.map((u) => (
                      <option key={u.user_id} value={u.user_id}>
                        {u.full_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4">
                    <span className="text-[10px] font-black uppercase text-emerald-800">1. Office Safe Drops</span>
                    <p className="text-xl font-black font-mono text-emerald-950 mt-1">
                      {formatCurrency(helperDroppedTotal)}
                    </p>
                    <span className="text-[11px] text-emerald-700">{helperDropsToday.length} drops today</span>
                  </div>
                  <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4">
                    <span className="text-[10px] font-black uppercase text-amber-800">2. Cash In Hand Now</span>
                    <p className="text-xl font-black font-mono text-slate-900 mt-1">+ {formatCurrency(helperCashNow)}</p>
                    <span className="text-[11px] text-amber-700">Coins + Notes at pump</span>
                  </div>
                  <div className="rounded-2xl bg-[#071b45] text-white p-4">
                    <span className="text-[10px] font-black uppercase text-emerald-300">3. Total Closing Cash</span>
                    <p className="text-xl font-black font-mono mt-1">{formatCurrency(helperTotalClosingCash)}</p>
                    <span className="text-[11px] text-blue-200">Drops + Remaining Cash</span>
                  </div>
                  <div className="rounded-2xl bg-white border border-slate-200 p-4">
                    <span className="text-[10px] font-black uppercase text-slate-500">
                      4. vs Cash Sold ({formatCurrency(helperStanding?.cashSoldToday || 0)})
                    </span>
                    <p
                      className={`text-xl font-black font-mono mt-1 ${
                        Math.abs(helperDiffVsSales) < 5
                          ? "text-emerald-700"
                          : helperDiffVsSales < 0
                          ? "text-rose-600"
                          : "text-blue-700"
                      }`}
                    >
                      {helperDiffVsSales >= 0 ? "+" : ""}
                      {formatCurrency(helperDiffVsSales)}
                    </p>
                    <span className="text-[11px] font-bold text-slate-600">
                      {Math.abs(helperDiffVsSales) < 5 ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <CheckCircle2 className="w-3 h-3" /> BALANCED
                        </span>
                      ) : helperDiffVsSales < 0 ? (
                        "CASH SHORT"
                      ) : (
                        "CASH SURPLUS"
                      )}
                    </span>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Remaining Coins at Pump (KES)</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={helperCoinsText}
                      onChange={(e) => {
                        if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) setHelperCoinsText(e.target.value)
                      }}
                      className="w-full px-3 py-2 bg-[#f8faff] border border-slate-200 rounded-xl font-mono font-bold text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Remaining Notes at Pump (KES)</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={helperNotesText}
                      onChange={(e) => {
                        if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) setHelperNotesText(e.target.value)
                      }}
                      className="w-full px-3 py-2 bg-[#f8faff] border border-slate-200 rounded-xl font-mono font-bold text-sm"
                    />
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <RecordCashDropModal
        open={showDropModal}
        onClose={() => setShowDropModal(false)}
        stations={stations}
        attendants={attendants}
        attendantStandings={attendantStandings}
        openShifts={openShifts}
        defaultAttendantId={preselectAttendantId}
        defaultStationId={selectedStationId}
        currentUser={currentUser}
        onSave={handleSaveDrop}
      />
    </DashboardLayout>
  )
}
