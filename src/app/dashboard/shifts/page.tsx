"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import Link from "next/link"
import {
  Clock,
  Play,
  Pause,
  Sun,
  Moon,
  Building2,
  RefreshCw,
  Search,
  Download,
  Eye,
  TrendingUp,
  Droplet,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Printer,
  Sparkles,
  FileText,
  Lock,
  Unlock,
  RotateCcw,
} from "lucide-react"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { UltraHeroCard } from "@/components/ui/ultra-hero-card"
import { UltraModalShell } from "@/components/ui/ultra-modal-shell"
import { fmtShort } from "@/components/dashboard/ultra-charts"
import { toast } from "@/components/ui/toast"
import { formatCurrency, formatDateTime, getErrorMessage } from "@/lib/utils"
import {
  DipReadingRow,
  TankRefillRow,
  TankSaleRow,
  isShiftTempClosed,
  isShiftHandoverLocked,
  parseHandoverLockedNotes,
  mergeHandoverLockedIntoNotes,
  stripHandoverLockedTag,
  stripTempClosedTag,
  parseTempClosedNotes,
  parseAttendantCoinsNotes,
} from "@/lib/shift-intelligence"
import { loadUndergroundTanks, resolveTankForPump, appendTankTagToNotes, type UndergroundTank } from "@/lib/underground-tanks"
import { fetchFuelReturns, insertFuelReturn, type FuelReturnRecord } from "@/lib/fuel-returns"
import { supabase, isSupabaseConfigured } from "@/lib/supabase"
import { loadCreditorC2BSettings, saveCreditorC2BSettings } from "@/lib/creditor-c2b-settings"
import {
  StartShiftModal,
  EndShiftModal,
  ShiftDetailsModal,
  type ShiftBatchCloseItem,
  Station,
  Pump,
  Shift,
  AttendantUser,
  PumpShift,
} from "@/components/shifts/shift-modals"
import { printShiftAuditFromRecord } from "@/components/shifts/close-shift-report-printer"

type ShiftsTab = "active" | "reconciling" | "completed" | "analytics"
type ShiftWindowFilter = "all" | "day" | "night"

interface LiveShiftSalesSummary {
  count: number
  totalSales: number
  mpesaSales: number
  liters: number
}

/**
 * Active Forecourt Shift Card with live elapsed timer, fuel grade pill,
 * POS sales counter, and quick Close & Inspect actions.
 */
function UltraShiftCard({
  shift,
  liveSales,
  onEnd,
  onInspect,
}: {
  shift: PumpShift
  liveSales?: LiveShiftSalesSummary
  onEnd: () => void
  onInspect: () => void
}) {
  const [nowMs, setNowMs] = useState(0)
  useEffect(() => {
    const syncNow = () => setNowMs(Date.now())
    const initTimer = setTimeout(syncNow, 0)
    const interval = setInterval(syncNow, 60000)
    return () => {
      clearTimeout(initTimer)
      clearInterval(interval)
    }
  }, [])
  const isNight = shift.shift?.shift_name?.toLowerCase().includes("night")
  const durationMs = shift.opening_time && nowMs > 0 ? Math.max(0, nowMs - new Date(shift.opening_time).getTime()) : 0
  const hrs = Math.floor(durationMs / (1000 * 60 * 60))
  const mins = Math.floor((durationMs % (1000 * 60 * 60)) / (1000 * 60))
  const fuelColor = shift.pump?.fuel_type?.color_code || "#3b82f6"
  const fuelName = shift.pump?.fuel_type?.fuel_name || "Fuel"

  return (
    <div className="group bg-white/95 backdrop-blur-xl rounded-[22px] border border-white shadow-[0_4px_24px_rgba(20,50,120,0.06),0_1px_3px_rgba(0,0,0,0.03)] hover:shadow-[0_12px_34px_rgba(20,50,120,0.12)] hover:-translate-y-0.5 transition-all duration-200 p-4 flex flex-col justify-between overflow-hidden relative">
      {/* Subtle Top Fuel Accent */}
      <div className="absolute top-0 left-0 right-0 h-1" style={{ backgroundColor: fuelColor }} />

      <div>
        {/* Card Header */}
        <div className="flex items-start justify-between gap-2 mb-3 pt-1">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 shadow-sm ${
                isNight ? "bg-indigo-100 text-indigo-600" : "bg-amber-100 text-amber-600"
              }`}
            >
              {isNight ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="font-bold text-sm text-slate-900 truncate">{shift.pump?.pump_name || "Pump"}</p>
                <span
                  className="text-[10px] font-semibold px-2 py-0.5 rounded-full text-white flex-shrink-0"
                  style={{ backgroundColor: fuelColor }}
                >
                  {fuelName}
                </span>
              </div>
              <p className="text-xs text-slate-500 truncate mt-0.5">
                {shift.station?.station_name} {shift.station?.station_code ? `(${shift.station.station_code})` : ""}
              </p>
            </div>
          </div>

          {!shift.is_closed && shift.handover_notes?.includes("[HANDOVER_LOCKED]") ? (
            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 inline-flex items-center gap-1 flex-shrink-0">
              Sales Locked · Recon
            </span>
          ) : (
            <span className="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1.5 flex-shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Active
            </span>
          )}
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-3 gap-2 mb-3">
          <div className="p-2.5 bg-[#f8faff] rounded-xl border border-slate-100 text-center">
            <p className="text-[10px] text-slate-400 font-medium">Attendant</p>
            <p className="text-xs font-bold text-slate-800 truncate mt-0.5">
              {shift.attendant?.full_name?.split(" ")[0] || "—"}
            </p>
          </div>
          <div className="p-2.5 bg-[#f8faff] rounded-xl border border-slate-100 text-center">
            <p className="text-[10px] text-slate-400 font-medium">Open Meter</p>
            <p className="text-xs font-bold font-mono text-slate-800 mt-0.5">
              {shift.opening_reading.toLocaleString("en-KE", { maximumFractionDigits: 1 })}
            </p>
          </div>
          <div className="p-2.5 bg-blue-50/70 rounded-xl border border-blue-100 text-center">
            <p className="text-[10px] text-blue-600 font-medium">Elapsed</p>
            <p className="text-xs font-bold text-blue-800 mt-0.5">
              {hrs}h {mins}m
            </p>
          </div>
        </div>

        {/* Live POS Activity + Opening Float Strip */}
        <div className="p-2.5 rounded-xl bg-slate-50/80 border border-slate-200/60 flex items-center justify-between text-xs mb-3">
          <div>
            <p className="text-[10px] text-slate-400 font-medium">POS Sales Recorded</p>
            <p className="font-bold text-slate-800 font-mono">
              {liveSales ? `${formatCurrency(liveSales.totalSales)} (${liveSales.count} tx)` : "KES 0 (0 tx)"}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] text-slate-400 font-medium">Open Float</p>
            <p className="font-semibold text-slate-700 font-mono">{formatCurrency(shift.opening_cash_float || 0)}</p>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2 pt-1">
        <button
          type="button"
          onClick={onInspect}
          className="px-3 py-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition flex items-center justify-center gap-1"
          title="Inspect Shift Details"
        >
          <Eye size={14} />
          <span>View</span>
        </button>
        <button
          type="button"
          onClick={onEnd}
          className="flex-1 py-2 px-3 rounded-full bg-gradient-to-r from-rose-500 to-red-600 hover:from-rose-600 hover:to-red-700 text-white text-xs font-semibold shadow-[0_4px_14px_rgba(225,29,72,0.28)] hover:shadow-[0_6px_18px_rgba(225,29,72,0.38)] transition flex items-center justify-center gap-1.5"
        >
          <Pause className="w-3.5 h-3.5" />
          <span>End &amp; Reconcile</span>
        </button>
      </div>
    </div>
  )
}

export default function ShiftsPage() {
  const [stations, setStations] = useState<Station[]>([])
  const [pumps, setPumps] = useState<Pump[]>([])
  const [shifts, setShifts] = useState<Shift[]>([])
  const [users, setUsers] = useState<AttendantUser[]>([])
  const [pumpShifts, setPumpShifts] = useState<PumpShift[]>([])
  const [dipReadings, setDipReadings] = useState<DipReadingRow[]>([])
  const [refills, setRefills] = useState<TankRefillRow[]>([])
  const [tankSales, setTankSales] = useState<TankSaleRow[]>([])
  const [undergroundTanks, setUndergroundTanks] = useState<UndergroundTank[]>([])
  const [liveSalesMap, setLiveSalesMap] = useState<Record<number, LiveShiftSalesSummary>>({})
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  // Filter, tab, and pagination states
  const [activeTab, setActiveTab] = useState<ShiftsTab>("active")
  const [selectedStationId, setSelectedStationId] = useState<number | null>(null)
  const [windowFilter, setWindowFilter] = useState<ShiftWindowFilter>("all")
  const [searchQuery, setSearchQuery] = useState("")
  const [completedPage, setCompletedPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(10)

  // Modal states
  const [showStartModal, setShowStartModal] = useState(false)
  const [showEndModal, setShowEndModal] = useState(false)
  const [showRttModal, setShowRttModal] = useState(false)
  const [fuelReturns, setFuelReturns] = useState<FuelReturnRecord[]>([])
  const [rttShiftId, setRttShiftId] = useState<number>(0)
  const [rttNozzle, setRttNozzle] = useState<"A" | "B">("A")
  const [rttLitersInput, setRttLitersInput] = useState("")
  const [rttReason, setRttReason] = useState("pump_testing")
  const [rttBackToTank, setRttBackToTank] = useState(true)
  const [rttNotes, setRttNotes] = useState("")
  const [savingRtt, setSavingRtt] = useState(false)
  const [selectedShift, setSelectedShift] = useState<PumpShift | null>(null)
  const [inspectShift, setInspectShift] = useState<PumpShift | null>(null)
  const [autoLockOnClose, setAutoLockOnClose] = useState(true)

  useEffect(() => {
    setAutoLockOnClose(loadCreditorC2BSettings().autoLockAttendantOnShiftClose)
    try {
      const tabParam = new URLSearchParams(window.location.search).get("tab")
      if (tabParam === "reconciling" || tabParam === "completed" || tabParam === "analytics" || tabParam === "active") {
        setActiveTab(tabParam)
      }
    } catch {
      // Ignore query parse failures
    }
  }, [])

  const toggleAutoLockOnClose = () => {
    const next = !autoLockOnClose
    setAutoLockOnClose(next)
    const prev = loadCreditorC2BSettings()
    saveCreditorC2BSettings({ ...prev, autoLockAttendantOnShiftClose: next })
    toast.success(
      next ? "Shift-Close Auto-Lock Enabled" : "Shift-Close Auto-Lock Paused",
      next
        ? "Attendants are locked & Android pop-ups blocked when their last shift closes until next shift starts"
        : "Attendants stay unlocked after shift close unless locked manually"
    )
  }

  const fetchData = useCallback(async () => {
    try {
      if (!isSupabaseConfigured() || !supabase) {
        toast.error("Database Error", "Supabase not configured")
        setLoading(false)
        return
      }

      const [stationsRes, pumpsRes, shiftsRes, usersRes, pumpShiftsRes, dipRes, refRes, tankSalesRes] = await Promise.all([
        supabase.from("stations").select("*").eq("is_active", true).order("station_name"),
        supabase
          .from("pumps")
          .select("*, fuel_type:fuel_types(fuel_type_id, fuel_name, color_code, price_per_liter)")
          .eq("is_active", true),
        supabase.from("shifts").select("*").order("shift_id"),
        supabase.from("users_new").select("user_id, full_name, is_active, role_id").order("full_name"),
        supabase
          .from("pump_shifts")
          .select(
            "*, pump:pumps(pump_name, fuel_type_id, fuel_type:fuel_types(fuel_type_id, fuel_name, color_code, price_per_liter)), shift:shifts(*), attendant:users_new(full_name), station:stations(station_name, station_code)"
          )
          .order("opening_time", { ascending: false })
          .limit(300),
        supabase
          .from("dip_readings")
          .select("dip_reading_id, station_id, fuel_type_id, reading_liters, reading_type, created_at, notes")
          .order("created_at", { ascending: false })
          .limit(300),
        supabase
          .from("fuel_refills")
          .select("refill_id, refill_code, station_id, fuel_type_id, pump_id, quantity_liters, delivery_date, created_at, supplier_name, notes")
          .order("delivery_date", { ascending: false })
          .limit(500),
        supabase
          .from("sales")
          .select("sale_id, station_id, fuel_type_id, pump_id, liters_sold, amount, total_amount, price_per_liter, transaction_status, created_at")
          .order("created_at", { ascending: false })
          .limit(2000),
      ])

      const psData = (pumpShiftsRes.data || []) as PumpShift[]
      const stData = stationsRes.data || []
      const pmData = pumpsRes.data || []
      setStations(stData)
      setPumps(pmData)
      setShifts(shiftsRes.data || [])
      setUsers(usersRes.data || [])
      setPumpShifts(psData)
      setDipReadings((dipRes.data || []) as DipReadingRow[])
      setRefills((refRes.data || []) as TankRefillRow[])
      setTankSales((tankSalesRes.data || []) as TankSaleRow[])
      const rttList = await fetchFuelReturns({ limit: 250 })
      setFuelReturns(rttList)

      const loadedTanks = await loadUndergroundTanks({
        stations: stData.map((s) => ({ station_id: s.station_id, station_name: s.station_name })),
        pumps: pmData.map((p) => ({
          pump_id: p.pump_id,
          pump_name: p.pump_name,
          station_id: p.station_id,
          fuel_type_id: p.fuel_type_id,
          is_active: p.is_active,
        })),
        fuelTypes: pmData
          .filter((p) => p.fuel_type)
          .map((p) => ({
            fuel_type_id: p.fuel_type_id || p.fuel_type?.fuel_type_id || 0,
            fuel_name: p.fuel_type?.fuel_name || "Fuel",
            price_per_liter: p.fuel_type?.price_per_liter,
            color_code: p.fuel_type?.color_code,
          }))
          .filter((f) => f.fuel_type_id > 0),
      })
      setUndergroundTanks(loadedTanks.tanks)

      // Fetch real-time POS sales for currently open pump_shifts
      const openIds = psData.filter((s) => !s.is_closed).map((s) => s.pump_shift_id)
      if (openIds.length > 0) {
        const { data: openSales } = await supabase
          .from("sales")
          .select("pump_shift_id, amount, total_amount, liters_sold, payment_method, transaction_status")
          .in("pump_shift_id", openIds)

        const summaryMap: Record<number, LiveShiftSalesSummary> = {}
        for (const s of openSales || []) {
          const psId = s.pump_shift_id
          if (!summaryMap[psId]) {
            summaryMap[psId] = { count: 0, totalSales: 0, mpesaSales: 0, liters: 0 }
          }
          const amt = s.amount || s.total_amount || 0
          summaryMap[psId].count += 1
          summaryMap[psId].totalSales += amt
          summaryMap[psId].liters += s.liters_sold || 0
          if (s.payment_method === "mpesa" || s.transaction_status === "SUCCESS") {
            summaryMap[psId].mpesaSales += amt
          }
        }
        setLiveSalesMap(summaryMap)
      } else {
        setLiveSalesMap({})
      }
    } catch (error) {
      console.error("Failed loading shifts:", error)
      toast.error("Error", "Failed to load shifts data")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const handleRefresh = async () => {
    setRefreshing(true)
    await fetchData()
    setRefreshing(false)
    toast.success("Refreshed", "Shift records synced")
  }

  const handleStartShift = async (data: Record<string, unknown>) => {
    if (!supabase) throw new Error("No database configured")
    const { error } = await supabase.from("pump_shifts").insert([data])
    if (error) throw error

    // Auto-unlock Pump Attendant POS access & Android alerts when a new shift starts
    const attId = Number(data.attendant_id || 0)
    let unlockedAttendant = false
    if (attId > 0) {
      const targetUser = users.find((u) => u.user_id === attId)
      if (!targetUser || targetUser.is_active === false) {
        await supabase.from("users_new").update({ is_active: true }).eq("user_id", attId)
        unlockedAttendant = true
      }
    }

    toast.success(
      unlockedAttendant ? "Shift Started · Attendant Unlocked" : "Shift Started",
      unlockedAttendant
        ? "Pump shift is live and attendant POS & notifications are now enabled"
        : "Forecourt pump shift is now live"
    )
    fetchData()
  }

  const handleStartShiftBatch = async (
    shiftPayloads: Array<Record<string, unknown>>,
    dipPayloads: Array<Record<string, unknown>>
  ) => {
    if (!supabase || shiftPayloads.length === 0) throw new Error("No shifts selected")
    const { error } = await supabase.from("pump_shifts").insert(shiftPayloads)
    if (error) throw error

    if (dipPayloads.length > 0) {
      await supabase.from("dip_readings").insert(dipPayloads)
    }

    const attId = Number(shiftPayloads[0]?.attendant_id || 0)
    let unlockedAttendant = false
    if (attId > 0) {
      const targetUser = users.find((u) => u.user_id === attId)
      if (!targetUser || targetUser.is_active === false) {
        await supabase.from("users_new").update({ is_active: true }).eq("user_id", attId)
        unlockedAttendant = true
      }
    }

    toast.success(
      unlockedAttendant
        ? `${shiftPayloads.length} Pump Shift${shiftPayloads.length > 1 ? "s" : ""} Started · Attendant Unlocked`
        : `${shiftPayloads.length} Pump Shift${shiftPayloads.length > 1 ? "s" : ""} Started`,
      `${shiftPayloads.length} pump(s) (${shiftPayloads.length * 2} nozzles) opened & tank dips logged`
    )
    fetchData()
  }

  const handleEndShift = async (data: Record<string, unknown>) => {
    if (!supabase || !selectedShift) throw new Error("Invalid shift selection")
    const isTempClose = isShiftTempClosed(String(data.handover_notes || ""))
    const { error } = await supabase
      .from("pump_shifts")
      .update(data)
      .eq("pump_shift_id", selectedShift.pump_shift_id)
    if (error) throw error

    // Also sync closing physical dipstick reading to dip_readings ONLY on Final Close (not on Temporary Reconcile)
    const closeDip = Number(data.closing_dipstick_reading || 0)
    if (!isTempClose && closeDip > 0) {
      const matchedPump = pumps.find((p) => p.pump_id === selectedShift.pump_id)
      const ftId = matchedPump?.fuel_type_id || matchedPump?.fuel_type?.fuel_type_id
      if (ftId) {
        const linkedTk = resolveTankForPump(
          undergroundTanks,
          selectedShift.pump_id,
          selectedShift.station_id,
          ftId
        )
        const baseNote = `Shift #${selectedShift.pump_shift_id} close (${linkedTk ? linkedTk.tankName : matchedPump?.pump_name || "Pump"})`
        await supabase.from("dip_readings").insert([
          {
            station_id: selectedShift.station_id,
            fuel_type_id: ftId,
            reading_liters: closeDip,
            reading_type: "shift_close",
            recorded_by: selectedShift.attendant_id,
            notes: linkedTk ? appendTankTagToNotes(baseNote, linkedTk) : baseNote,
          },
        ])
      }
    }

    // Lock Pump Attendant & block Android pop-up alerts once ALL their open & temp-closed shifts are Final Closed
    let lockedMessage = ""
    if (!isTempClose && autoLockOnClose && selectedShift.attendant_id) {
      const [{ data: openRemaining }, { data: tempRemaining }] = await Promise.all([
        supabase
          .from("pump_shifts")
          .select("pump_shift_id")
          .eq("attendant_id", selectedShift.attendant_id)
          .eq("is_closed", false)
          .limit(1),
        supabase
          .from("pump_shifts")
          .select("pump_shift_id")
          .eq("attendant_id", selectedShift.attendant_id)
          .eq("is_closed", true)
          .ilike("handover_notes", "%[TEMP_CLOSED]%")
          .limit(1),
      ])

      if ((!openRemaining || openRemaining.length === 0) && (!tempRemaining || tempRemaining.length === 0)) {
        const { data: userRow } = await supabase
          .from("users_new")
          .select("user_id, role_id, full_name")
          .eq("user_id", selectedShift.attendant_id)
          .single()

        if (userRow && userRow.role_id === 2) {
          await supabase
            .from("users_new")
            .update({ is_active: false })
            .eq("user_id", selectedShift.attendant_id)
          lockedMessage = ` · ${userRow.full_name} totally locked from POS & pop-ups until next shift`
        }
      }
    }

    toast.success(
      isTempClose ? "Shift Temporarily Closed (Pending Reconciliation)" : "Final Shift Closed & Locked",
      isTempClose
        ? `Provisional meters saved & pump freed for next attendant. Reconcile M-Pesa/C2B, then click Final Close.`
        : `${formatCurrency(Number(data.amount_received || 0))} finalized${lockedMessage}`
    )
    fetchData()
  }

  const handleEndShiftBatch = async (items: ShiftBatchCloseItem[]) => {
    if (!supabase || items.length === 0) throw new Error("No shifts selected to close")
    const isTempClose = items.some((it) => isShiftTempClosed(String(it.payload.handover_notes || "")))

    for (const item of items) {
      const { error } = await supabase
        .from("pump_shifts")
        .update(item.payload)
        .eq("pump_shift_id", item.pumpShiftId)
      if (error) throw error

      if (!isTempClose && item.closingDip && item.closingDip > 0 && item.fuelTypeId) {
        const linkedTk = resolveTankForPump(
          undergroundTanks,
          item.pumpId,
          item.stationId,
          item.fuelTypeId
        )
        const baseNote = `Shift #${item.pumpShiftId} close (${linkedTk ? linkedTk.tankName : item.pumpName})`
        await supabase.from("dip_readings").insert([
          {
            station_id: item.stationId,
            fuel_type_id: item.fuelTypeId,
            reading_liters: item.closingDip,
            reading_type: "shift_close",
            recorded_by: item.attendantId,
            notes: linkedTk ? appendTankTagToNotes(baseNote, linkedTk) : baseNote,
          },
        ])
      }
    }

    const attId = items[0].attendantId
    let lockedMessage = ""
    if (!isTempClose && autoLockOnClose && attId) {
      const [{ data: openRemaining }, { data: tempRemaining }] = await Promise.all([
        supabase
          .from("pump_shifts")
          .select("pump_shift_id")
          .eq("attendant_id", attId)
          .eq("is_closed", false)
          .limit(1),
        supabase
          .from("pump_shifts")
          .select("pump_shift_id")
          .eq("attendant_id", attId)
          .eq("is_closed", true)
          .ilike("handover_notes", "%[TEMP_CLOSED]%")
          .limit(1),
      ])

      if ((!openRemaining || openRemaining.length === 0) && (!tempRemaining || tempRemaining.length === 0)) {
        const { data: userRow } = await supabase
          .from("users_new")
          .select("user_id, role_id, full_name")
          .eq("user_id", attId)
          .single()

        if (userRow && userRow.role_id === 2) {
          await supabase.from("users_new").update({ is_active: false }).eq("user_id", attId)
          lockedMessage = ` · ${userRow.full_name} totally locked from POS & pop-ups until next shift`
        }
      }
    }

    const totalCashRecorded = items.reduce((sum, it) => sum + Number(it.payload.amount_received || 0), 0)
    toast.success(
      isTempClose
        ? `${items.length} Pump Shift${items.length === 1 ? "" : "s"} Temp-Closed (Reconciling)`
        : `${items.length} Pump Shift${items.length === 1 ? "" : "s"} Final Closed`,
      isTempClose
        ? `Provisional handover (${formatCurrency(totalCashRecorded)}) saved in Reconciling tab. Finalize after C2B checks.`
        : `Cash ${formatCurrency(totalCashRecorded)} finalized${lockedMessage}`
    )
    fetchData()
  }

  const handleReopenTempShift = async (shiftIds: number[]) => {
    if (!supabase || shiftIds.length === 0) return
    const targetShifts = pumpShifts.filter((s) => shiftIds.includes(s.pump_shift_id))
    for (const sh of targetShifts) {
      const busyLive = pumpShifts.find(
        (other) => !other.is_closed && other.pump_id === sh.pump_id && !shiftIds.includes(other.pump_shift_id)
      )
      if (busyLive) {
        throw new Error(
          `${sh.pump?.pump_name || "Pump"} already has live Shift #${busyLive.pump_shift_id} open. Keep this shift in Temp Reconcile and click Final Close once done.`
        )
      }
    }

    for (const sh of targetShifts) {
      const cleanNotes = stripTempClosedTag(sh.handover_notes)
      const { error } = await supabase
        .from("pump_shifts")
        .update({
          is_closed: false,
          closing_time: null,
          handover_notes: cleanNotes || null,
        })
        .eq("pump_shift_id", sh.pump_shift_id)
      if (error) throw error
    }

    const attId = targetShifts[0]?.attendant_id
    if (attId) {
      await supabase.from("users_new").update({ is_active: true }).eq("user_id", attId)
    }

    toast.success("Shift Re-Opened Live", `${targetShifts.length} pump shift(s) restored to Active Forecourt Shifts.`)
    fetchData()
  }

  const handleToggleHandoverSalesLockBatch = async (shiftIds: number[], lockSales: boolean) => {
    if (!supabase || shiftIds.length === 0) return
    const targets = pumpShifts.filter((s) => shiftIds.includes(s.pump_shift_id) && !s.is_closed)
    if (targets.length === 0) return
    const nowIso = new Date().toISOString()
    for (const sh of targets) {
      const nextNotes = lockSales
        ? mergeHandoverLockedIntoNotes(sh.handover_notes, {
            lockedAt: nowIso,
            lockedBy: "Supervisor Handoff",
            note: "Sales locked without closing shift so next shift can start immediately while reconciling >3m C2B & pending sales.",
          })
        : stripHandoverLockedTag(sh.handover_notes)
      const { error } = await supabase
        .from("pump_shifts")
        .update({ handover_notes: nextNotes || null })
        .eq("pump_shift_id", sh.pump_shift_id)
      if (error) throw error
    }
    toast.success(
      lockSales ? "Sales Locked · Pump Freed for Next Shift" : "Sales Unlocked · Restored to Live",
      lockSales
        ? `${targets.length} pump shift(s) moved to Temp Close / Reconcile queue (kept open for >3m C2B). You can start the next shift now!`
        : `${targets.length} pump shift(s) can now record live sales again.`
    )
    if (lockSales) setActiveTab("reconciling")
    fetchData()
  }

  // Matches shared station + shift window + search filters
  const matchesFilter = useCallback(
    (s: PumpShift) => {
      if (selectedStationId && s.station_id !== selectedStationId) return false
      if (windowFilter !== "all") {
        const isNight = s.shift?.shift_name?.toLowerCase().includes("night")
        if (windowFilter === "night" && !isNight) return false
        if (windowFilter === "day" && isNight) return false
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        return (
          s.attendant?.full_name?.toLowerCase().includes(q) ||
          s.pump?.pump_name?.toLowerCase().includes(q) ||
          s.station?.station_name?.toLowerCase().includes(q) ||
          s.station?.station_code?.toLowerCase().includes(q) ||
          s.pump?.fuel_type?.fuel_name?.toLowerCase().includes(q)
        )
      }
      return true
    },
    [selectedStationId, windowFilter, searchQuery]
  )

  const activeShifts = useMemo(
    () => pumpShifts.filter((s) => !s.is_closed && !isShiftHandoverLocked(s.handover_notes) && matchesFilter(s)),
    [pumpShifts, matchesFilter]
  )

  const handoverLockedShifts = useMemo(
    () => pumpShifts.filter((s) => !s.is_closed && isShiftHandoverLocked(s.handover_notes) && matchesFilter(s)),
    [pumpShifts, matchesFilter]
  )

  const handoverLockedGroups = useMemo(() => {
    const map = new Map<
      string,
      { attendantName: string; shiftWindow: string; stationName: string; lockedAt: string; shifts: PumpShift[] }
    >()
    for (const sh of handoverLockedShifts) {
      const hl = parseHandoverLockedNotes(sh.handover_notes)
      const key = `hl-${sh.attendant_id}-${sh.station_id}-${sh.shift_id}-${hl?.lockedAt?.slice(0, 16) || sh.opening_time.slice(0, 13)}`
      const cur = map.get(key) || {
        attendantName: sh.attendant?.full_name || "Attendant",
        shiftWindow: sh.shift?.shift_name || "Shift",
        stationName: sh.station?.station_name || "Station",
        lockedAt: hl?.lockedAt || sh.opening_time,
        shifts: [],
      }
      cur.shifts.push(sh)
      map.set(key, cur)
    }
    return Array.from(map.entries()).map(([key, val]) => ({ key, ...val }))
  }, [handoverLockedShifts])

  const activeAttendantGroups = useMemo(() => {
    const map = new Map<string, { attendantName: string; shiftWindow: string; stationName: string; shifts: PumpShift[] }>()
    for (const sh of activeShifts) {
      const key = `${sh.attendant_id}-${sh.station_id}-${sh.shift_id}`
      const cur = map.get(key) || {
        attendantName: sh.attendant?.full_name || "Attendant",
        shiftWindow: sh.shift?.shift_name || "Shift",
        stationName: sh.station?.station_name || "Station",
        shifts: [],
      }
      cur.shifts.push(sh)
      map.set(key, cur)
    }
    return Array.from(map.entries()).map(([key, val]) => ({ key, ...val }))
  }, [activeShifts])
  const tempClosedShifts = useMemo(
    () => pumpShifts.filter((s) => s.is_closed && isShiftTempClosed(s.handover_notes) && matchesFilter(s)),
    [pumpShifts, matchesFilter]
  )

  const reconcilingCount = tempClosedShifts.length + handoverLockedShifts.length

  const tempClosedGroups = useMemo(() => {
    const map = new Map<
      string,
      { attendantName: string; shiftWindow: string; stationName: string; tempClosedAt: string; shifts: PumpShift[] }
    >()
    for (const sh of tempClosedShifts) {
      const tc = parseTempClosedNotes(sh.handover_notes)
      const key = `${sh.attendant_id}-${sh.station_id}-${sh.shift_id}`
      const cur = map.get(key) || {
        attendantName: sh.attendant?.full_name || "Attendant",
        shiftWindow: sh.shift?.shift_name || "Shift",
        stationName: sh.station?.station_name || "Station",
        tempClosedAt: tc?.tempClosedAt || sh.closing_time || sh.opening_time,
        shifts: [],
      }
      cur.shifts.push(sh)
      map.set(key, cur)
    }
    return Array.from(map.entries()).map(([key, val]) => ({ key, ...val }))
  }, [tempClosedShifts])

  const completedShifts = useMemo(
    () => pumpShifts.filter((s) => s.is_closed && !isShiftTempClosed(s.handover_notes) && matchesFilter(s)),
    [pumpShifts, matchesFilter]
  )

  const totalCompletedPages = Math.max(1, Math.ceil(completedShifts.length / rowsPerPage))
  const safeCompletedPage = Math.min(completedPage, totalCompletedPages)
  const paginatedCompleted = completedShifts.slice(
    (safeCompletedPage - 1) * rowsPerPage,
    safeCompletedPage * rowsPerPage
  )

  // KPI Metrics across filtered scope
  const metrics = useMemo(() => {
    const scopedAll = pumpShifts.filter(matchesFilter)
    const scopedActive = scopedAll.filter((s) => !s.is_closed)
    const scopedClosed = scopedAll.filter((s) => s.is_closed)

    const dayActive = scopedActive.filter((s) => !s.shift?.shift_name?.toLowerCase().includes("night")).length
    const nightActive = scopedActive.filter((s) => s.shift?.shift_name?.toLowerCase().includes("night")).length

    const completedToday = scopedClosed.filter(
      (s) => s.closing_time && new Date(s.closing_time).toDateString() === new Date().toDateString()
    ).length

    const totalCollected = scopedClosed.reduce((acc, s) => acc + (s.amount_received || 0), 0)
    const totalMpesa = scopedClosed.reduce((acc, s) => acc + (s.mpesa_sales || 0), 0)
    const totalCredit = scopedClosed.reduce((acc, s) => acc + (s.credit_sales || 0), 0)
    const totalLiters = scopedClosed.reduce(
      (acc, s) => acc + (s.total_liters ?? Math.max(0, (s.closing_reading || 0) - s.opening_reading)),
      0
    )
    const totalVariance = scopedClosed.reduce(
      (acc, s) => acc + (s.cash_variance ?? (s.amount_received || 0) - (s.cash_sales || 0)),
      0
    )

    const exactOrZeroVar = scopedClosed.filter((s) => {
      const v = s.cash_variance ?? (s.amount_received || 0) - (s.cash_sales || 0)
      return Math.abs(v) < 50
    }).length

    const reconciliationPct = scopedClosed.length > 0 ? Math.round((exactOrZeroVar / scopedClosed.length) * 100) : 100

    const dayRevenue = scopedClosed
      .filter((s) => !s.shift?.shift_name?.toLowerCase().includes("night"))
      .reduce((acc, s) => acc + (s.total_sales || s.amount_received || 0), 0)
    const nightRevenue = scopedClosed
      .filter((s) => s.shift?.shift_name?.toLowerCase().includes("night"))
      .reduce((acc, s) => acc + (s.total_sales || s.amount_received || 0), 0)
    const daySharePct =
      dayRevenue + nightRevenue > 0 ? Math.round((dayRevenue / (dayRevenue + nightRevenue)) * 100) : 60

    const stationsWithActive = new Set(scopedActive.map((s) => s.station_id)).size

    return {
      activeCount: scopedActive.length,
      dayActive,
      nightActive,
      completedCount: scopedClosed.length,
      completedToday,
      totalCollected,
      totalMpesa,
      totalCredit,
      totalLiters,
      totalVariance,
      reconciliationPct,
      dayRevenue,
      nightRevenue,
      daySharePct,
      stationsWithActive,
    }
  }, [pumpShifts, matchesFilter])

  // Open shifts per station for pill counters
  const activeCountByStation = useMemo(() => {
    const map: Record<number, number> = {}
    for (const ps of pumpShifts) {
      if (!ps.is_closed) map[ps.station_id] = (map[ps.station_id] || 0) + 1
    }
    return map
  }, [pumpShifts])

  // Station summary breakdown for Analytics tab
  const stationShiftSummary = useMemo(() => {
    return stations.map((st) => {
      const list = pumpShifts.filter((ps) => ps.station_id === st.station_id)
      const active = list.filter((ps) => !ps.is_closed).length
      const closed = list.filter((ps) => ps.is_closed)
      const collected = closed.reduce((acc, s) => acc + (s.amount_received || 0), 0)
      const mpesa = closed.reduce((acc, s) => acc + (s.mpesa_sales || 0), 0)
      const liters = closed.reduce(
        (acc, s) => acc + (s.total_liters ?? Math.max(0, (s.closing_reading || 0) - s.opening_reading)),
        0
      )
      return { ...st, active, closedCount: closed.length, collected, mpesa, liters }
    })
  }, [stations, pumpShifts])

  const varianceAlerts = useMemo(() => {
    return completedShifts
      .map((s) => {
        const cashVar = s.cash_variance ?? (s.amount_received || 0) - (s.cash_sales || 0)
        return { shift: s, cashVar }
      })
      .filter((item) => Math.abs(item.cashVar) >= 1)
      .slice(0, 8)
  }, [completedShifts])

  const handleExportCsv = () => {
    const target = activeTab === "active" ? activeShifts : completedShifts
    if (target.length === 0) {
      toast.info("Nothing to export", "No shifts match current filters")
      return
    }
    const headers = [
      "Shift_ID",
      "Status",
      "Station",
      "Pump",
      "Fuel_Type",
      "Attendant",
      "Shift_Window",
      "Opening_Time",
      "Closing_Time",
      "Opening_Meter",
      "Closing_Meter",
      "Liters_Sold",
      "Total_Sales",
      "M_Pesa",
      "Credit",
      "Expenses",
      "Cash_Collected",
      "Cash_Variance",
    ]
    const csvRows = [
      headers.join(","),
      ...target.map((s) => {
        const liters = s.total_liters ?? Math.max(0, (s.closing_reading || 0) - s.opening_reading)
        const v = s.cash_variance ?? (s.amount_received || 0) - (s.cash_sales || 0)
        return [
          s.pump_shift_id,
          s.is_closed ? "CLOSED" : "ACTIVE",
          `"${s.station?.station_name || ""}"`,
          `"${s.pump?.pump_name || ""}"`,
          `"${s.pump?.fuel_type?.fuel_name || ""}"`,
          `"${s.attendant?.full_name || ""}"`,
          `"${s.shift?.shift_name || ""}"`,
          `"${s.opening_time}"`,
          `"${s.closing_time || ""}"`,
          s.opening_reading,
          s.closing_reading ?? "",
          liters.toFixed(2),
          s.total_sales || 0,
          s.mpesa_sales || 0,
          s.credit_sales || 0,
          s.shift_expenses || 0,
          s.amount_received || 0,
          s.is_closed ? v : 0,
        ].join(",")
      }),
    ]
    const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `alpha-energy-shifts-${new Date().toISOString().split("T")[0]}.csv`
    link.click()
    URL.revokeObjectURL(url)
    toast.success("Export Ready", `${target.length} shift records exported to CSV`)
  }

  const latestEventShift = pumpShifts[0]
  const selectedStationObj = selectedStationId ? stations.find((s) => s.station_id === selectedStationId) : null

  return (
    <DashboardLayout>
      <div className="space-y-4 pb-24 md:pb-6">
        {/* Executive Shift Command Header + Station Quick-Select Bar */}
        <div className="bg-white/90 backdrop-blur-xl border border-white rounded-[20px] sm:rounded-[24px] p-3.5 sm:p-4 shadow-[0_6px_28px_rgba(15,40,90,0.07)] space-y-3 sm:space-y-3.5 no-print">
          <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-11 h-11 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-md"
                style={{ background: "linear-gradient(135deg, #071b45 0%, #1d4ed8 55%, #059669 100%)" }}
              >
                <Clock className="w-5 h-5 text-emerald-300" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                    Shift Management &amp; Handover · {selectedStationObj ? selectedStationObj.station_name : "All Stations"}
                  </h1>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    {metrics.activeCount} Live Active
                  </span>
                </div>
                <p className="text-xs text-slate-500 truncate mt-0.5">
                  Start shifts, track live nozzle meters, reconcile M-Pesa &amp; cash handovers across {stations.length} stations
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Day / Night Window Switcher Pill */}
              <div className="bg-[#f1f6fd] p-1 rounded-2xl border border-slate-200/80 flex items-center gap-1">
                {([
                  { id: "all", label: "All Shifts" },
                  { id: "day", label: "☀️ Day" },
                  { id: "night", label: "🌙 Night" },
                ] as const).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setWindowFilter(opt.id)
                      setCompletedPage(1)
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
                      windowFilter === opt.id
                        ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm"
                        : "text-slate-600 hover:text-slate-900 hover:bg-white/70"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={toggleAutoLockOnClose}
                title="Automatically lock pump attendant POS access & block Android pop-up alerts when their shift closes until a new shift starts"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                  autoLockOnClose
                    ? "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100"
                    : "bg-slate-100 text-slate-600 border-slate-200"
                }`}
              >
                {autoLockOnClose ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                {autoLockOnClose ? "Shift-Close Lock ON" : "Shift-Close Lock OFF"}
              </button>

              <Button variant="outline" size="sm" onClick={handleExportCsv}>
                <Download className="w-3.5 h-3.5 text-slate-600" /> Export
              </Button>

              <Button variant="outline" size="sm" onClick={handleRefresh} loading={refreshing}>
                <RefreshCw className="w-3.5 h-3.5" />
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const firstOpen = pumpShifts.find((ps) => !ps.is_closed)
                  if (firstOpen) setRttShiftId(firstOpen.pump_shift_id)
                  setShowRttModal(true)
                }}
                className="border-orange-200 bg-orange-50/70 text-orange-800 hover:bg-orange-100"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Return Fuel (RTT)
                {fuelReturns.length > 0 ? ` (${fuelReturns.length})` : ""}
              </Button>

              <Button variant="aurora" size="sm" onClick={() => setShowStartModal(true)}>
                <Play className="w-3.5 h-3.5" /> Start Shift
              </Button>
            </div>
          </div>

          {/* Station Quick-Filter Pills + Search */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
              <button
                type="button"
                onClick={() => {
                  setSelectedStationId(null)
                  setCompletedPage(1)
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition flex-shrink-0 border ${
                  selectedStationId === null
                    ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                    : "bg-[#f8faff] text-slate-600 border-slate-200 hover:border-blue-300"
                }`}
              >
                All Stations ({stations.length})
              </button>
              {stations.map((s) => {
                const isSel = selectedStationId === s.station_id
                const openHere = activeCountByStation[s.station_id] || 0
                return (
                  <button
                    key={s.station_id}
                    type="button"
                    onClick={() => {
                      setSelectedStationId(isSel ? null : s.station_id)
                      setCompletedPage(1)
                    }}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold transition flex-shrink-0 inline-flex items-center gap-1.5 border ${
                      isSel
                        ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                        : "bg-[#f8faff] text-slate-600 border-slate-200 hover:border-blue-300"
                    }`}
                  >
                    <span>{s.station_name}</span>
                    {openHere > 0 && (
                      <span
                        className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                          isSel ? "bg-white/25 text-white" : "bg-emerald-100 text-emerald-700"
                        }`}
                      >
                        {openHere}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>

            <div className="relative w-full lg:w-64 flex-shrink-0">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setCompletedPage(1)
                }}
                placeholder="Search attendant, pump, fuel..."
                className="w-full pl-9 pr-3 py-1.5 bg-[#f8faff] border border-slate-200 rounded-full text-xs font-medium text-slate-800 focus:bg-white focus:border-blue-500 outline-none transition"
              />
            </div>
          </div>
        </div>

        {/* 4 ULTRA-PREMIUM 3D-ORB HERO CARDS */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5 no-print">
          <UltraHeroCard
            variant="emerald"
            icon={<Play size={22} strokeWidth={2.5} />}
            value={metrics.activeCount}
            label="Active Pump Shifts"
            sublabel={`Across ${metrics.stationsWithActive} station(s)`}
            badge={`${metrics.dayActive} Day · ${metrics.nightActive} Night`}
            onClick={() => setActiveTab("active")}
          />
          <UltraHeroCard
            variant="blue"
            icon={<Droplet size={22} strokeWidth={2.4} />}
            value={`${metrics.totalLiters.toLocaleString("en-KE", { maximumFractionDigits: 0 })} L`}
            label="Total Volume Dispensed"
            sublabel={`${metrics.completedCount} completed shifts`}
            badge={`${metrics.completedToday} Closed Today`}
            onClick={() => setActiveTab("completed")}
          />
          <UltraHeroCard
            variant="purple"
            icon={<TrendingUp size={22} strokeWidth={2.4} />}
            value={formatCurrency(metrics.totalCollected)}
            label="Total Cash Collected"
            sublabel={`M-Pesa ${fmtShort(metrics.totalMpesa)} · Credit ${fmtShort(metrics.totalCredit)}`}
            badge="Verified Handover"
            onClick={() => setActiveTab("completed")}
          />
          <UltraHeroCard
            variant={metrics.totalVariance < 0 ? "rose" : "amber"}
            icon={<AlertCircle size={22} strokeWidth={2.4} />}
            value={`${metrics.totalVariance >= 0 ? "+" : ""}${formatCurrency(metrics.totalVariance)}`}
            label="Net Cash Variance"
            sublabel={`${varianceAlerts.length} shift(s) with variance`}
            badge={`${metrics.reconciliationPct}% Exact`}
            onClick={() => setActiveTab("analytics")}
          />
        </div>

        {/* 3 COMPACT INTELLIGENCE BARS */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 no-print">
          <div className="bg-white/90 backdrop-blur-xl border border-white/95 rounded-[20px] px-4 py-3 shadow-[0_4px_20px_rgba(20,50,120,0.05)] flex items-center gap-3.5 min-h-[76px]">
            <div className="relative w-11 h-11 flex-shrink-0">
              <svg viewBox="0 0 36 36" className="w-11 h-11 -rotate-90">
                <circle cx="18" cy="18" r="15" fill="none" stroke="#eef2f6" strokeWidth="3" />
                <circle
                  cx="18"
                  cy="18"
                  r="15"
                  fill="none"
                  stroke={metrics.reconciliationPct >= 80 ? "#10b981" : "#f59e0b"}
                  strokeWidth="3"
                  strokeDasharray={`${metrics.reconciliationPct} 100`}
                  strokeLinecap="round"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-[11px] font-bold text-slate-800">{metrics.reconciliationPct}%</span>
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <p className="text-xs font-bold text-slate-800">Handover Accuracy</p>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                  {metrics.reconciliationPct >= 80 ? "Healthy" : "Review"}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate mt-0.5">
                Shifts settled within ±KES 50 cash tolerance
              </p>
            </div>
          </div>

          <div className="bg-white/90 backdrop-blur-xl border border-white/95 rounded-[20px] px-4 py-3 shadow-[0_4px_20px_rgba(20,50,120,0.05)] flex flex-col justify-center min-h-[76px]">
            <div className="flex items-center justify-between mb-1.5">
              <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Sun size={13} className="text-amber-500" /> Day vs Night Mix
              </p>
              <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">
                {metrics.daySharePct}% Day · {100 - metrics.daySharePct}% Night
              </span>
            </div>
            <div className="h-1.5 bg-indigo-100 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{ width: `${metrics.daySharePct}%`, background: "linear-gradient(90deg, #f59e0b 0%, #3b82f6 100%)" }}
              />
            </div>
            <div className="flex items-center justify-between mt-1 text-[10px] text-slate-400 font-medium">
              <span>Day: {fmtShort(metrics.dayRevenue)}</span>
              <span>Night: {fmtShort(metrics.nightRevenue)}</span>
            </div>
          </div>

          <div className="bg-white/90 backdrop-blur-xl border border-white/95 rounded-[20px] px-4 py-3 shadow-[0_4px_20px_rgba(20,50,120,0.05)] flex flex-col justify-center min-h-[76px] overflow-hidden">
            <div className="flex items-center gap-2 mb-1.5">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              <p className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider">Latest Shift Telemetry</p>
            </div>
            <p className="text-xs text-slate-700 font-medium truncate">
              {latestEventShift
                ? `${latestEventShift.attendant?.full_name || "Attendant"} · ${latestEventShift.pump?.pump_name || "Pump"} (${
                    latestEventShift.is_closed
                      ? `Closed · ${formatCurrency(latestEventShift.amount_received || 0)}`
                      : "Active Open"
                  })`
                : "No shift events recorded yet"}
            </p>
          </div>
        </div>

        {/* PILL TAB NAVIGATION */}
        <div className="bg-white/90 backdrop-blur-xl border border-white/95 rounded-[24px] p-1.5 shadow-[0_4px_24px_rgba(20,50,120,0.06)] flex items-center justify-between gap-2 flex-wrap no-print">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {[
              { key: "active", label: `Active Shifts (${activeShifts.length})`, emoji: "🟢" },
              { key: "reconciling", label: `Reconcile & Final Close (${reconcilingCount})`, emoji: "🟡" },
              { key: "completed", label: `Completed Handovers (${completedShifts.length})`, emoji: "📋" },
              { key: "analytics", label: "Analytics & Variances", emoji: "📊" },
            ].map((t) => {
              const isAct = activeTab === t.key
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setActiveTab(t.key as ShiftsTab)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition-all flex-shrink-0 ${
                    isAct
                      ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-[0_4px_16px_rgba(37,99,235,0.4)] scale-[1.02]"
                      : "text-slate-600 hover:text-blue-600 hover:bg-blue-50/60"
                  }`}
                >
                  <span>{t.emoji}</span>
                  <span>{t.label}</span>
                </button>
              )
            })}
          </div>

          <Link
            href="/dashboard/shift-history"
            className="text-xs font-semibold text-blue-600 hover:text-blue-700 px-3 py-1.5 inline-flex items-center gap-1"
          >
            <span>Full Shift History</span> <ArrowRight size={13} />
          </Link>
        </div>

        {/* TAB 1: ACTIVE SHIFTS GRID */}
        {activeTab === "active" && (
          <div className="bg-white/85 backdrop-blur-xl border border-white/95 rounded-[22px] p-5 shadow-[0_4px_24px_rgba(20,50,120,0.06)] space-y-4">
            {reconcilingCount > 0 && (
              <div className="rounded-2xl bg-gradient-to-r from-amber-50 via-orange-50/70 to-indigo-50 border border-amber-300/80 p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-amber-950">
                  <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    {tempClosedShifts.length} Temp-Closed &amp; {handoverLockedShifts.length} Sales-Locked shift(s) awaiting closing reading edits, C2B reconciliation &amp; Final Close
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("reconciling")}
                  className="px-3 py-1 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-black transition shadow-xs"
                >
                  Edit &amp; Finalize Reconcile Queue &rarr;
                </button>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                <h2 className="text-sm font-bold text-slate-800">
                  Live Forecourt Shifts ({activeShifts.length})
                </h2>
              </div>
              <Button variant="outline" size="sm" onClick={() => setShowStartModal(true)}>
                <Play className="w-3.5 h-3.5 text-emerald-600" /> Assign Pump Shift
              </Button>
            </div>

            {loading ? (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 animate-pulse">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-52 rounded-[22px] bg-slate-100" />
                ))}
              </div>
            ) : activeShifts.length === 0 ? (
              <div className="text-center py-14">
                <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-3">
                  <Clock className="w-7 h-7" />
                </div>
                <p className="text-sm font-bold text-slate-700">No active pump shifts match your filters</p>
                <p className="text-xs text-slate-400 mt-1">
                  Start a new shift to track nozzle readings, POS sales, and attendant float
                </p>
                <Button onClick={() => setShowStartModal(true)} variant="aurora" size="sm" className="mt-4">
                  <Play className="w-3.5 h-3.5" /> Start First Shift
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                {activeAttendantGroups.length > 0 && (
                  <div className="rounded-2xl bg-gradient-to-r from-[#f8faff] via-white to-[#f0fdf4] border border-blue-200/80 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="text-[11px] font-black uppercase tracking-wider text-slate-700">
                        Active Pump Attendants — Multi-Nozzle Close &amp; Shift Summary ({activeAttendantGroups.length})
                      </span>
                      <span className="text-[10.5px] text-slate-500 font-medium">
                        Auto-fills Fuel + Dual Nozzles + Lubes + Gases + M-Pesa + Invoices from DB
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                      {activeAttendantGroups.map((grp) => (
                        <div
                          key={grp.key}
                          className="p-3 rounded-xl bg-white border border-slate-200/90 shadow-xs flex flex-col justify-between gap-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-black text-slate-900 truncate">{grp.attendantName}</p>
                              <p className="text-[10px] text-slate-500 truncate">
                                {grp.stationName} · {grp.shiftWindow} · {grp.shifts.length} pump(s) ({grp.shifts.length * 2} nozzles)
                              </p>
                            </div>
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[9.5px] font-black shrink-0">
                              {grp.shifts.map((s) => s.pump?.pump_name).filter(Boolean).join(", ")}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <button
                              type="button"
                              onClick={async () => {
                                const ok = await printShiftAuditFromRecord(supabase, grp.shifts[0], grp.shifts)
                                if (!ok) toast.error("Popup Blocked", "Allow popups to open Shift Summary Report")
                              }}
                              className="px-2.5 py-2 sm:py-1.5 rounded-full bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-[11px] sm:text-[10.5px] font-bold text-indigo-700 inline-flex items-center gap-1 transition"
                            >
                              <Printer size={12} /> Live Summary
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await handleToggleHandoverSalesLockBatch(
                                    grp.shifts.map((s) => s.pump_shift_id),
                                    true
                                  )
                                } catch (err) {
                                  toast.error("Handoff Lock Failed", getErrorMessage(err))
                                }
                              }}
                              className="px-2.5 py-2 sm:py-1.5 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-300 text-[11px] sm:text-[10.5px] font-bold text-amber-900 inline-flex items-center gap-1 transition"
                              title="Lock sales on these pumps without closing so next shift can start immediately while this shift reconciles >3m C2B"
                            >
                              <Lock size={12} /> Handoff
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedShift(grp.shifts[0])
                                setShowEndModal(true)
                              }}
                              className="flex-1 min-w-[130px] px-2.5 py-2 sm:py-1.5 rounded-full bg-gradient-to-r from-rose-600 to-red-600 hover:opacity-95 text-white text-[11px] sm:text-[10.5px] font-bold inline-flex items-center justify-center gap-1 transition"
                            >
                              <Pause size={12} /> Close All &amp; Print
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {activeShifts.map((shift) => (
                    <UltraShiftCard
                      key={shift.pump_shift_id}
                      shift={shift}
                      liveSales={liveSalesMap[shift.pump_shift_id]}
                      onEnd={() => {
                        setSelectedShift(shift)
                        setShowEndModal(true)
                      }}
                      onInspect={() => setInspectShift(shift)}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 1B: TEMPORARILY CLOSED & SALES-LOCKED RECONCILIATION */}
        {activeTab === "reconciling" && (
          <div className="bg-white/90 backdrop-blur-xl border border-amber-200/80 rounded-[22px] p-5 shadow-[0_4px_24px_rgba(20,50,120,0.06)] space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-600" /> Temp Closed &amp; Sales-Locked Reconciliation ({reconcilingCount})
                </h2>
                <p className="text-xs text-slate-500">
                  Pumps are free for the next attendant&apos;s shift. Link &gt;3 min expired C2B transactions, edit any pump closing meter readings below, and click{" "}
                  <strong>Edit Closing &amp; Final Close</strong> to finalize permanently.
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <Button variant="outline" size="sm" onClick={() => setShowStartModal(true)}>
                  <Play className="w-3.5 h-3.5 text-emerald-600" /> Start Next Shift
                </Button>
                <Link
                  href="/dashboard/c2b-payments"
                  className="px-3 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition"
                >
                  <ArrowRight size={13} /> C2B Reconciliation
                </Link>
              </div>
            </div>

            {handoverLockedGroups.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-[11px] font-black uppercase tracking-wider text-indigo-800 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-indigo-600" /> Sales-Locked Unclosed Shifts — Ready for &gt;3m C2B Reconcile &amp; Final Closure ({handoverLockedShifts.length})
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                  {handoverLockedGroups.map((grp) => {
                    const liveSum = grp.shifts.reduce((acc, s) => acc + (liveSalesMap[s.pump_shift_id]?.totalSales || 0), 0)
                    const liveMpesa = grp.shifts.reduce((acc, s) => acc + (liveSalesMap[s.pump_shift_id]?.mpesaSales || 0), 0)
                    const liveLiters = grp.shifts.reduce((acc, s) => acc + (liveSalesMap[s.pump_shift_id]?.liters || 0), 0)
                    return (
                      <div
                        key={grp.key}
                        className="rounded-2xl bg-gradient-to-br from-indigo-50/70 via-white to-white border border-indigo-300 p-4 shadow-xs space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-900 border border-indigo-300 text-[10px] font-black uppercase mb-1">
                              <Lock className="w-2.5 h-2.5" /> SALES LOCKED · OPEN FOR RECON
                            </span>
                            <p className="text-sm font-black text-slate-900 truncate">{grp.attendantName}</p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {grp.stationName} · {grp.shiftWindow} · {grp.shifts.length} pump(s)
                            </p>
                            <p className="text-[10px] text-indigo-800 font-semibold mt-0.5">
                              Locked: {formatDateTime(grp.lockedAt)}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 text-[11px] tabular-nums">
                          <div>
                            <span className="text-slate-400 block text-[9.5px] font-bold">POS LTRS</span>
                            <span className="font-black text-slate-900">{liveLiters.toFixed(1)} L</span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[9.5px] font-bold">M-PESA</span>
                            <span className="font-black text-emerald-700">{formatCurrency(liveMpesa)}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[9.5px] font-bold">POS SALES</span>
                            <span className="font-black text-slate-900">{formatCurrency(liveSum)}</span>
                          </div>
                        </div>

                        <div className="space-y-1">
                          {grp.shifts.map((sh) => (
                            <div
                              key={sh.pump_shift_id}
                              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-indigo-50/50 border border-indigo-100 text-[11px]"
                            >
                              <span className="font-bold text-slate-800 truncate">
                                {sh.pump?.pump_name || `Pump #${sh.pump_id}`} (#{sh.pump_shift_id}) · Open {sh.opening_reading.toFixed(1)}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedShift(sh)
                                  setShowEndModal(true)
                                }}
                                className="px-2 py-0.5 rounded-md bg-white hover:bg-indigo-600 hover:text-white border border-indigo-200 text-indigo-700 text-[10px] font-extrabold shrink-0 transition"
                              >
                                Enter Closing
                              </button>
                            </div>
                          ))}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedShift(grp.shifts[0])
                              setShowEndModal(true)
                            }}
                            className="flex-1 px-3 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:brightness-105 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 shadow-sm transition"
                          >
                            <CheckCircle2 size={13} /> Enter Readings &amp; Final Close
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await handleToggleHandoverSalesLockBatch(
                                  grp.shifts.map((s) => s.pump_shift_id),
                                  false
                                )
                              } catch (err) {
                                toast.error("Unlock Failed", getErrorMessage(err))
                              }
                            }}
                            className="px-2.5 py-2 rounded-xl bg-white hover:bg-blue-50 border border-slate-200 text-blue-700 text-xs font-bold inline-flex items-center gap-1 transition"
                            title="Unlock Sales & restore back to Live Selling Shift"
                          >
                            <Unlock size={13} />
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {tempClosedGroups.length === 0 && handoverLockedGroups.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400 font-medium">
                No temporarily closed or sales-locked shifts awaiting finalization.
              </div>
            ) : tempClosedGroups.length > 0 && (
              <div className="space-y-2.5">
                {handoverLockedGroups.length > 0 && (
                  <p className="text-[11px] font-black uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-amber-600" /> Temporarily Closed Shifts — Edit Closing Readings &amp; Finalize ({tempClosedShifts.length})
                  </p>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                  {tempClosedGroups.map((grp) => {
                    const totalLiters = grp.shifts.reduce(
                      (s, sh) => s + Number(sh.total_liters ?? Math.max(0, (sh.closing_reading || 0) - sh.opening_reading)),
                      0
                    )
                    const totalSales = grp.shifts.reduce((s, sh) => s + Number(sh.total_sales || 0), 0)
                    const totalMpesa = grp.shifts.reduce((s, sh) => s + Number(sh.mpesa_sales || 0), 0)
                    const cashVar = grp.shifts.reduce((s, sh) => s + Number(sh.cash_variance || 0), 0)
                    const phoneCoins = grp.shifts
                      .map((sh) => parseAttendantCoinsNotes(sh.handover_notes))
                      .filter((c): c is NonNullable<ReturnType<typeof parseAttendantCoinsNotes>> => Boolean(c))
                      .sort((a, b) => new Date(b.submittedAt || 0).getTime() - new Date(a.submittedAt || 0).getTime())[0]
                    return (
                      <div
                        key={grp.key}
                        className="rounded-2xl bg-gradient-to-br from-amber-50/60 via-white to-white border border-amber-300 p-4 shadow-xs space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="inline-block px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black uppercase mb-1">
                              TEMP CLOSED · EDITABLE
                            </span>
                            <p className="text-sm font-black text-slate-900 truncate">{grp.attendantName}</p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {grp.stationName} · {grp.shiftWindow} · {grp.shifts.length} pump(s)
                            </p>
                            <p className="text-[10px] text-amber-800 font-semibold mt-0.5">
                              Temp Closed: {formatDateTime(grp.tempClosedAt)}
                            </p>
                            {phoneCoins && (
                              <p className="text-[10px] text-emerald-700 font-extrabold mt-0.5">
                                Phone Coins Submitted: {formatCurrency(phoneCoins.coins)}
                                {(phoneCoins.notesInHand || 0) > 0 ? ` · Notes ${formatCurrency(phoneCoins.notesInHand || 0)}` : ""}
                              </p>
                            )}
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black font-mono shrink-0 ${
                              cashVar < 0
                                ? "bg-rose-100 text-rose-700"
                                : cashVar > 0
                                  ? "bg-blue-100 text-blue-700"
                                  : "bg-emerald-100 text-emerald-700"
                            }`}
                          >
                            Var: {cashVar >= 0 ? "+" : ""}
                            {formatCurrency(cashVar)}
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 text-[11px] tabular-nums">
                          <div>
                            <span className="text-slate-400 block text-[9.5px] font-bold">FUEL</span>
                            <span className="font-black text-slate-900">{totalLiters.toFixed(1)} L</span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[9.5px] font-bold">M-PESA</span>
                            <span className="font-black text-emerald-700">{formatCurrency(totalMpesa)}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[9.5px] font-bold">TOTAL</span>
                            <span className="font-black text-slate-900">{formatCurrency(totalSales)}</span>
                          </div>
                        </div>

                        {/* Individual Pump Reading Breakdown with Direct Edit Action */}
                        <div className="space-y-1">
                          {grp.shifts.map((sh) => {
                            const pumpL = Number(sh.total_liters ?? Math.max(0, (sh.closing_reading || sh.opening_reading) - sh.opening_reading))
                            return (
                              <div
                                key={sh.pump_shift_id}
                                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-amber-50/50 border border-amber-200/70 text-[11px]"
                              >
                                <div className="min-w-0">
                                  <p className="font-bold text-slate-800 truncate">
                                    {sh.pump?.pump_name || `Pump #${sh.pump_id}`} (#{sh.pump_shift_id})
                                  </p>
                                  <p className="text-[10px] font-mono text-slate-600 truncate">
                                    {sh.opening_reading.toFixed(2)} &rarr;{" "}
                                    <strong>{(sh.closing_reading ?? sh.opening_reading).toFixed(2)}</strong> ({pumpL.toFixed(2)} L)
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedShift(sh)
                                    setShowEndModal(true)
                                  }}
                                  className="px-2 py-0.5 rounded-md bg-white hover:bg-amber-600 hover:text-white border border-amber-300 text-amber-900 text-[10px] font-extrabold shrink-0 transition"
                                >
                                  Edit Reading
                                </button>
                              </div>
                            )
                          })}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedShift(grp.shifts[0])
                              setShowEndModal(true)
                            }}
                            className="flex-1 px-3 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 shadow-sm transition"
                          >
                            <CheckCircle2 size={13} /> Edit Closing &amp; Final Close
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await printShiftAuditFromRecord(supabase, grp.shifts[0], grp.shifts)
                              if (!ok) toast.error("Popup Blocked", "Allow popups to print Provisional Shift Sheet")
                            }}
                            className="px-2.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-bold inline-flex items-center gap-1 transition"
                            title="Print Provisional Handover Sheet"
                          >
                            <Printer size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await handleReopenTempShift(grp.shifts.map((s) => s.pump_shift_id))
                              } catch (err) {
                                toast.error("Cannot Re-Open", getErrorMessage(err))
                              }
                            }}
                            className="px-2.5 py-2 rounded-xl bg-white hover:bg-blue-50 border border-slate-200 text-blue-700 text-xs font-bold inline-flex items-center gap-1 transition"
                            title="Restore back to Live Active Shift (if pump is free)"
                          >
                            <Unlock size={13} />
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: COMPLETED HANDOVERS LEDGER */}
        {activeTab === "completed" && (
          <div className="bg-white/90 backdrop-blur-xl border border-white/95 rounded-[22px] p-5 shadow-[0_4px_24px_rgba(20,50,120,0.06)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-800">Completed Shift Handovers ({completedShifts.length})</h2>
                <p className="text-xs text-slate-500">
                  Page {safeCompletedPage} of {totalCompletedPages} · Click Inspect to view or print full handover slip
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={rowsPerPage}
                  onChange={(e) => {
                    setRowsPerPage(Number(e.target.value))
                    setCompletedPage(1)
                  }}
                  className="px-3 py-1.5 bg-[#f8faff] border border-slate-200 rounded-full text-xs font-semibold text-slate-700 outline-none"
                >
                  <option value={10}>10 rows</option>
                  <option value={20}>20 rows</option>
                  <option value={50}>50 rows</option>
                </select>
                <Button variant="outline" size="sm" onClick={() => window.print()}>
                  <Printer className="w-3.5 h-3.5" /> Print
                </Button>
              </div>
            </div>

            {completedShifts.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400 font-medium">
                No completed shifts found for the selected filter
              </div>
            ) : (
              <>
                {/* Mobile Touch Cards (< md) */}
                <div className="md:hidden space-y-2.5">
                  {paginatedCompleted.map((shift) => {
                    const liters =
                      shift.total_liters ?? Math.max(0, (shift.closing_reading || 0) - shift.opening_reading)
                    const isNight = shift.shift?.shift_name?.toLowerCase().includes("night")
                    const variance = shift.cash_variance ?? (shift.amount_received || 0) - (shift.cash_sales || 0)
                    const fuelColor = shift.pump?.fuel_type?.color_code || "#3b82f6"
                    return (
                      <div
                        key={`m-${shift.pump_shift_id}`}
                        className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-2 h-8 rounded-full shrink-0" style={{ backgroundColor: fuelColor }} />
                            <div className="min-w-0">
                              <p className="text-xs font-black text-slate-900 truncate">{shift.attendant?.full_name || "Attendant"}</p>
                              <p className="text-[11px] text-slate-500 truncate">
                                {shift.station?.station_name} · {shift.pump?.pump_name} ({shift.pump?.fuel_type?.fuel_name || "Fuel"})
                              </p>
                            </div>
                          </div>
                          <span
                            className={`text-[10px] font-black px-2 py-0.5 rounded-full font-mono shrink-0 ${
                              variance < 0
                                ? "bg-rose-100 text-rose-700"
                                : variance > 0
                                  ? "bg-blue-100 text-blue-700"
                                  : "bg-emerald-100 text-emerald-700"
                            }`}
                          >
                            {variance >= 0 ? "+" : ""}
                            {formatCurrency(variance)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-[10.5px]">
                          <span
                            className={`inline-flex items-center gap-1 font-bold px-2 py-0.5 rounded-full ${
                              isNight ? "bg-indigo-100 text-indigo-700" : "bg-amber-100 text-amber-700"
                            }`}
                          >
                            {isNight ? <Moon size={10} /> : <Sun size={10} />}
                            {shift.shift?.shift_name}
                          </span>
                          <span className="text-slate-400 font-medium">
                            {shift.closing_time ? formatDateTime(shift.closing_time) : "—"}
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2 p-2 rounded-xl bg-[#f8faff] border border-slate-200/70 text-[10.5px] font-mono">
                          <div>
                            <span className="block text-[9px] font-sans font-bold text-slate-400">METERS ({liters.toFixed(1)}L)</span>
                            <span className="font-bold text-slate-800">{shift.opening_reading.toFixed(0)}→{(shift.closing_reading || 0).toFixed(0)}</span>
                          </div>
                          <div>
                            <span className="block text-[9px] font-sans font-bold text-emerald-600">M-PESA</span>
                            <span className="font-bold text-emerald-700">{fmtShort(shift.mpesa_sales || 0)}</span>
                          </div>
                          <div className="text-right">
                            <span className="block text-[9px] font-sans font-bold text-slate-400">CASH IN</span>
                            <span className="font-black text-slate-900">{fmtShort(shift.amount_received || 0)}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 pt-0.5 no-print">
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await printShiftAuditFromRecord(supabase, shift)
                              if (!ok) toast.error("Popup Blocked", "Allow popups to open Printable Close Shift Report")
                            }}
                            className="flex-1 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-xs font-bold text-emerald-700 inline-flex items-center justify-center gap-1.5 transition"
                          >
                            <Printer size={13} /> Print Report
                          </button>
                          <button
                            type="button"
                            onClick={() => setInspectShift(shift)}
                            className="flex-1 py-2 rounded-xl bg-[#f5f8fd] hover:bg-blue-50 border border-slate-200 text-xs font-bold text-blue-700 inline-flex items-center justify-center gap-1.5 transition"
                          >
                            <FileText size={13} /> Inspect
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>

                {/* Desktop Data Table (>= md) */}
                <div className="hidden md:block rounded-[18px] border border-slate-200/80 overflow-hidden bg-white">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[820px] text-left">
                      <thead className="bg-[#f8faff] border-b border-slate-100 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        <tr>
                          <th className="py-3 px-4">Station &amp; Pump</th>
                          <th className="py-3 px-4">Attendant</th>
                          <th className="py-3 px-4">Window / Closed</th>
                          <th className="py-3 px-4 text-right">Meter &amp; Liters</th>
                          <th className="py-3 px-4 text-right">M-Pesa / Credit</th>
                          <th className="py-3 px-4 text-right">Cash Handover</th>
                          <th className="py-3 px-4 text-center">Variance</th>
                          <th className="py-3 px-4 text-right no-print">Audit</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {paginatedCompleted.map((shift) => {
                          const liters =
                            shift.total_liters ?? Math.max(0, (shift.closing_reading || 0) - shift.opening_reading)
                          const isNight = shift.shift?.shift_name?.toLowerCase().includes("night")
                          const variance = shift.cash_variance ?? (shift.amount_received || 0) - (shift.cash_sales || 0)
                          const fuelColor = shift.pump?.fuel_type?.color_code || "#3b82f6"
                          return (
                            <tr key={shift.pump_shift_id} className="hover:bg-blue-50/40 transition-colors">
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-2.5">
                                  <span
                                    className="w-2.5 h-8 rounded-full flex-shrink-0"
                                    style={{ backgroundColor: fuelColor }}
                                  />
                                  <div>
                                    <p className="font-bold text-slate-800">{shift.station?.station_name}</p>
                                    <p className="text-[11px] text-slate-500">
                                      {shift.pump?.pump_name} · {shift.pump?.fuel_type?.fuel_name || "Fuel"}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-2">
                                  <div className="w-7 h-7 rounded-full bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center flex-shrink-0">
                                    {(shift.attendant?.full_name || "A")[0]}
                                  </div>
                                  <span className="font-semibold text-slate-700">{shift.attendant?.full_name}</span>
                                </div>
                              </td>
                              <td className="py-3 px-4">
                                <span
                                  className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                    isNight ? "bg-indigo-100 text-indigo-700" : "bg-amber-100 text-amber-700"
                                  }`}
                                >
                                  {isNight ? <Moon size={10} /> : <Sun size={10} />}
                                  {shift.shift?.shift_name}
                                </span>
                                <p className="text-[10px] text-slate-400 mt-0.5">
                                  {shift.closing_time ? formatDateTime(shift.closing_time) : "—"}
                                </p>
                              </td>
                              <td className="py-3 px-4 text-right font-mono">
                                <p className="font-bold text-slate-800">{liters.toFixed(1)} L</p>
                                <p className="text-[10px] text-slate-400">
                                  {shift.opening_reading.toFixed(0)} → {(shift.closing_reading || 0).toFixed(0)}
                                </p>
                              </td>
                              <td className="py-3 px-4 text-right font-mono">
                                <p className="font-semibold text-emerald-700">M-Pesa: {fmtShort(shift.mpesa_sales || 0)}</p>
                                <p className="text-[10px] text-purple-600">Credit: {fmtShort(shift.credit_sales || 0)}</p>
                              </td>
                              <td className="py-3 px-4 text-right font-mono">
                                <p className="font-bold text-slate-900">{formatCurrency(shift.amount_received || 0)}</p>
                                <p className="text-[10px] text-slate-400">Exp: {fmtShort(shift.shift_expenses || 0)}</p>
                              </td>
                              <td className="py-3 px-4 text-center">
                                <span
                                  className={`inline-block text-[10px] font-bold px-2.5 py-0.5 rounded-full font-mono ${
                                    variance < 0
                                      ? "bg-rose-100 text-rose-700"
                                      : variance > 0
                                        ? "bg-blue-100 text-blue-700"
                                        : "bg-emerald-100 text-emerald-700"
                                  }`}
                                >
                                  {variance >= 0 ? "+" : ""}
                                  {formatCurrency(variance)}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right no-print">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const ok = await printShiftAuditFromRecord(supabase, shift)
                                      if (!ok) toast.error("Popup Blocked", "Allow popups to open Printable Close Shift Report")
                                    }}
                                    className="px-2.5 py-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-xs font-semibold text-emerald-700 inline-flex items-center gap-1 transition"
                                    title="Open Ultra Printable Close Shift Report"
                                  >
                                    <Printer size={12} /> Print
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setInspectShift(shift)}
                                    className="px-3 py-1.5 rounded-full bg-[#f5f8fd] hover:bg-blue-50 border border-slate-200 text-xs font-semibold text-blue-700 inline-flex items-center gap-1 transition"
                                  >
                                    <FileText size={12} /> Inspect
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}

            {/* Pagination Footer */}
            <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs no-print">
              <span className="text-slate-500 font-medium">
                Showing {paginatedCompleted.length} of {completedShifts.length} closed shifts
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCompletedPage((p) => Math.max(1, p - 1))}
                  disabled={safeCompletedPage === 1}
                >
                  <ChevronLeft size={13} /> Prev
                </Button>
                <span className="px-2 font-bold text-slate-700">
                  {safeCompletedPage} / {totalCompletedPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCompletedPage((p) => Math.min(totalCompletedPages, p + 1))}
                  disabled={safeCompletedPage === totalCompletedPages}
                >
                  Next <ChevronRight size={13} />
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: ANALYTICS & VARIANCE AUDIT */}
        {activeTab === "analytics" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Station Shift Comparison Table (7 Cols) */}
            <div className="lg:col-span-7 bg-white/90 backdrop-blur-xl border border-white/95 rounded-[22px] p-5 shadow-[0_4px_24px_rgba(20,50,120,0.06)]">
              <div className="flex items-center justify-between mb-3.5">
                <div>
                  <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                    <Building2 size={15} className="text-blue-600" /> Station Shift Performance Breakdown
                  </h2>
                  <p className="text-xs text-slate-400">Aggregated shift handovers &amp; M-Pesa totals per branch</p>
                </div>
              </div>
              <div className="space-y-2.5">
                {stationShiftSummary.map((st) => (
                  <div
                    key={st.station_id}
                    className="p-3.5 rounded-2xl bg-[#f8faff] border border-slate-200/70 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-bold text-slate-900">
                          {st.station_name} ({st.station_code})
                        </p>
                        {st.active > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                            {st.active} Live
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {st.closedCount} closed shifts · {st.liters.toLocaleString("en-KE", { maximumFractionDigits: 0 })} L
                      </p>
                    </div>
                    <div className="text-right font-mono">
                      <p className="text-xs font-bold text-slate-900">{formatCurrency(st.collected)}</p>
                      <p className="text-[10px] font-semibold text-emerald-600">M-Pesa: {formatCurrency(st.mpesa)}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Cash Variance Watchlist (5 Cols) */}
            <div className="lg:col-span-5 bg-white/90 backdrop-blur-xl border border-white/95 rounded-[22px] p-5 shadow-[0_4px_24px_rgba(20,50,120,0.06)]">
              <div className="flex items-center justify-between mb-3.5">
                <div>
                  <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                    <Sparkles size={15} className="text-amber-500" /> Handover Variance Watchlist
                  </h2>
                  <p className="text-xs text-slate-400">Closed shifts with shortages or surpluses</p>
                </div>
              </div>
              <div className="space-y-2.5">
                {varianceAlerts.map(({ shift, cashVar }) => (
                  <button
                    key={shift.pump_shift_id}
                    type="button"
                    onClick={() => setInspectShift(shift)}
                    className="w-full text-left p-3 rounded-2xl bg-[#f8faff] hover:bg-blue-50/60 border border-slate-200/70 flex items-center justify-between gap-2 transition"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 truncate">
                        {shift.attendant?.full_name} · {shift.pump?.pump_name}
                      </p>
                      <p className="text-[10px] text-slate-500 truncate">
                        {shift.station?.station_name} ·{" "}
                        {shift.closing_time ? new Date(shift.closing_time).toLocaleDateString("en-KE") : ""}
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold font-mono flex-shrink-0 ${
                        cashVar < 0 ? "bg-rose-100 text-rose-700" : "bg-blue-100 text-blue-700"
                      }`}
                    >
                      {cashVar >= 0 ? "+" : ""}
                      {formatCurrency(cashVar)}
                    </span>
                  </button>
                ))}
                {varianceAlerts.length === 0 && (
                  <div className="py-10 text-center text-xs text-emerald-700 font-semibold flex flex-col items-center gap-2">
                    <CheckCircle2 className="w-6 h-6 text-emerald-500" />
                    <span>All closed shifts reconciled cleanly with zero variance!</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Start Shift Modal */}
      {showStartModal && (
        <StartShiftModal
          stations={stations}
          pumps={pumps}
          shifts={shifts}
          users={users}
          pumpShifts={pumpShifts}
          selectedStationId={selectedStationId}
          dipReadings={dipReadings}
          refills={refills}
          sales={tankSales}
          onSave={handleStartShift}
          onSaveBatch={handleStartShiftBatch}
          onClose={() => setShowStartModal(false)}
        />
      )}

      {/* Close & Reconcile Shift Modal */}
      {showEndModal && selectedShift && (
        <EndShiftModal
          shift={selectedShift}
          allShifts={pumpShifts}
          onSave={handleEndShift}
          onSaveBatch={handleEndShiftBatch}
          onReopenShift={handleReopenTempShift}
          onDraftSaved={(updatedShifts) => {
            const byId = new Map(updatedShifts.map((u) => [u.pump_shift_id, u.handover_notes]))
            setPumpShifts((prev) =>
              prev.map((s) => (byId.has(s.pump_shift_id) ? { ...s, handover_notes: byId.get(s.pump_shift_id) || undefined } : s))
            )
            setSelectedShift((prev) =>
              prev && byId.has(prev.pump_shift_id)
                ? { ...prev, handover_notes: byId.get(prev.pump_shift_id) || undefined }
                : prev
            )
          }}
          onClose={() => {
            setShowEndModal(false)
            setSelectedShift(null)
          }}
        />
      )}

      {/* Handover Audit Slip Modal */}
      {inspectShift && <ShiftDetailsModal shift={inspectShift} onClose={() => setInspectShift(null)} />}

      {/* Return Fuel (RTT / Pump Testing / Excess Fueling) Modal */}
      {showRttModal && (
        <UltraModalShell
          open
          onClose={() => setShowRttModal(false)}
          maxWidth="max-w-xl"
          gradient="linear-gradient(135deg, #071b45 0%, #c2410c 55%, #ea580c 100%)"
          icon={<RotateCcw className="w-6 h-6 text-white" />}
          title="Return Fuel to Tank (RTT &amp; Pump Testing)"
          subtitle="Record forward-meter calibration tests or excess fueling so Close Shift &amp; Tank Dips stay 100% exact"
        >
          <div className="p-5 space-y-4 bg-[#f8faff]">
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                const activeSh =
                  pumpShifts.find((s) => s.pump_shift_id === rttShiftId) ||
                  pumpShifts.find((s) => !s.is_closed)
                if (!activeSh) {
                  toast.error("No Active Shift", "Select or open a pump shift first")
                  return
                }
                const ltrs = parseFloat(rttLitersInput) || 0
                if (ltrs <= 0) {
                  toast.error("Invalid Volume", "Enter liters returned (> 0)")
                  return
                }
                const unitPrice = Number(
                  activeSh.fuel_price_per_liter || activeSh.pump?.fuel_type?.price_per_liter || 0
                )
                setSavingRtt(true)
                try {
                  const created = await insertFuelReturn({
                    stationId: activeSh.station_id,
                    pumpId: activeSh.pump_id,
                    nozzleCode: rttNozzle,
                    fuelTypeId: activeSh.pump?.fuel_type_id || activeSh.pump?.fuel_type?.fuel_type_id || null,
                    pumpShiftId: activeSh.pump_shift_id,
                    attendantId: activeSh.attendant_id,
                    litersReturned: ltrs,
                    pricePerLiter: unitPrice,
                    reason: rttReason,
                    returnedToTank: rttBackToTank,
                    notes: rttNotes.trim() || null,
                  })
                  toast.success(
                    "Return Fuel Recorded",
                    `${created.return_code}: ${ltrs} L (${formatCurrency(ltrs * unitPrice)}) linked to Shift #${activeSh.pump_shift_id}`
                  )
                  setRttLitersInput("")
                  setRttNotes("")
                  await fetchData()
                } catch (err) {
                  toast.error("Save Failed", getErrorMessage(err))
                } finally {
                  setSavingRtt(false)
                }
              }}
              className="space-y-3 bg-white p-4 rounded-2xl border border-orange-200"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">
                    Active Pump Shift *
                  </label>
                  <select
                    value={rttShiftId}
                    onChange={(e) => setRttShiftId(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-[#f8faff] border border-slate-200 rounded-xl text-xs font-bold"
                  >
                    {pumpShifts
                      .filter((s) => !s.is_closed)
                      .map((s) => (
                        <option key={s.pump_shift_id} value={s.pump_shift_id}>
                          #{s.pump_shift_id} · {s.attendant?.full_name || "Staff"} ({s.pump?.pump_name || "Pump"})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">Nozzle &amp; Reason</label>
                  <div className="flex gap-1.5">
                    <select
                      value={rttNozzle}
                      onChange={(e) => setRttNozzle(e.target.value as "A" | "B")}
                      className="w-24 px-2 py-2 bg-[#f8faff] border border-slate-200 rounded-xl text-xs font-bold"
                    >
                      <option value="A">Nozzle A</option>
                      <option value="B">Nozzle B</option>
                    </select>
                    <select
                      value={rttReason}
                      onChange={(e) => setRttReason(e.target.value)}
                      className="flex-1 px-2.5 py-2 bg-[#f8faff] border border-slate-200 rounded-xl text-xs font-bold"
                    >
                      <option value="pump_testing">Pump Test (20L Can)</option>
                      <option value="excess_fueling">Excess Fueling</option>
                      <option value="customer_cancelled">Customer Cancelled</option>
                      <option value="nozzle_flush">Nozzle / Air Flush</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-black uppercase text-orange-800 mb-1">
                    Returned Liters (L) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.1"
                    value={rttLitersInput}
                    onChange={(e) => setRttLitersInput(e.target.value)}
                    placeholder="e.g. 20"
                    className="w-full px-3 py-2 border border-orange-200 rounded-xl text-sm font-black font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">
                    Supervisor / Test Notes
                  </label>
                  <input
                    type="text"
                    value={rttNotes}
                    onChange={(e) => setRttNotes(e.target.value)}
                    placeholder="e.g. 20L calibration test poured back"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rttBackToTank}
                    onChange={(e) => setRttBackToTank(e.target.checked)}
                    className="rounded border-emerald-400"
                  />
                  Poured back into underground tank (+Close Dip stock)
                </label>
                <Button
                  type="submit"
                  disabled={savingRtt}
                  className="rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold"
                >
                  {savingRtt ? "Saving..." : "Record Return Fuel (RTT)"}
                </Button>
              </div>
            </form>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
              <p className="text-xs font-black text-slate-800">
                Recent Return Fuel Logs ({fuelReturns.length})
              </p>
              {fuelReturns.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">
                  No RTT events logged yet from Web or Attendant Mobile App.
                </p>
              ) : (
                <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 text-xs">
                  {fuelReturns.slice(0, 20).map((ret) => (
                    <div key={ret.return_code || ret.return_id} className="py-2 flex items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-slate-900">
                          {ret.return_code} · {ret.reason.replace(/_/g, " ")} (Nozzle {ret.nozzle_code})
                        </p>
                        <p className="text-[10.5px] text-slate-500">
                          Shift #{ret.pump_shift_id || "-"} · {formatDateTime(ret.return_time || ret.created_at)}
                          {ret.returned_to_tank ? " · Back to Tank" : ""}
                        </p>
                      </div>
                      <div className="text-right font-mono">
                        <p className="font-black text-orange-700">{Number(ret.liters_returned).toFixed(2)} L</p>
                        <p className="text-[10.5px] text-slate-600">{formatCurrency(ret.amount_value)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </UltraModalShell>
      )}
    </DashboardLayout>
  )
}
