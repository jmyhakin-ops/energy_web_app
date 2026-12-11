"use client"

import React, { useState, useEffect, useMemo } from "react"
import {
  Play,
  Pause,
  Sun,
  Moon,
  Building2,
  Fuel,
  Droplet,
  UserCheck,
  Timer,
  Gauge,
  DollarSign,
  Loader2,
  Smartphone,
  CreditCard,
  AlertCircle,
  Banknote,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle,
  Printer,
  FileText,
  Sparkles,
  CheckCircle2,
  ShieldCheck,
  Truck,
  Scale,
  RotateCcw,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { UltraModalShell } from "@/components/ui/ultra-modal-shell"
import { toast } from "@/components/ui/toast"
import {
  formatCurrency,
  formatExactPrice,
  exactDecimalDiff,
  formatDateTime,
  getErrorMessage,
} from "@/lib/utils"
import {
  DipReadingRow,
  TankRefillRow,
  TankSaleRow,
  computeStartShiftBaseline,
  serializeOpeningAuditNotes,
  mergeClosingHandoverNotes,
  parseOpeningAuditNotes,
  parseClosingAuditNotes,
  stripOpeningAuditTag,
  ComputedStartShiftBaseline,
} from "@/lib/shift-intelligence"
import { supabase } from "@/lib/supabase"
import {
  openPrintableCloseShiftReport,
  printShiftAuditFromRecord,
  type PrintableShiftSaleItem,
} from "./close-shift-report-printer"

export interface Station {
  station_id: number
  station_code: string
  station_name: string
  city: string | null
  is_online: boolean
}

export interface Pump {
  pump_id: number
  pump_name: string
  station_id: number
  fuel_type_id?: number | null
  fuel_type?: { fuel_type_id?: number; fuel_name: string; color_code: string; price_per_liter: number }
}

export interface Shift {
  shift_id: number
  shift_name: string
  start_time: string
  end_time: string
}

export interface AttendantUser {
  user_id: number
  full_name: string
  is_active?: boolean
  role_id?: number
}

export interface PumpShift {
  pump_shift_id: number
  pump_id: number
  shift_id: number
  attendant_id: number
  station_id: number
  opening_reading: number
  closing_reading: number | null
  opening_time: string
  closing_time: string | null
  amount_received: number
  is_closed: boolean
  total_liters?: number
  total_sales?: number
  cash_sales?: number
  mpesa_sales?: number
  credit_sales?: number
  shift_expenses?: number
  opening_cash_float?: number
  opening_dipstick_reading?: number
  fuel_price_per_liter?: number
  opening_sales_amount?: number
  closing_dipstick_reading?: number
  closing_cash_float?: number
  actual_cash_collected?: number
  cash_variance?: number
  handover_notes?: string
  pump?: { pump_name: string; fuel_type_id?: number | null; fuel_type?: { fuel_type_id?: number; fuel_name: string; color_code: string; price_per_liter: number } }
  shift?: { shift_name: string }
  attendant?: { full_name: string }
  station?: { station_name: string; station_code: string }
}

/**
 * Robust Start Shift Modal with Automatic Baseline Telemetry vs Physical Inspection Readings + Live Variance.
 * Automatically computes opening meter, tank dipstick (from last dip + refills - sales), float, and unrounded price.
 */
export function StartShiftModal({
  stations,
  pumps,
  shifts,
  users,
  pumpShifts,
  selectedStationId,
  dipReadings: initialDipReadings,
  refills: initialRefills,
  sales: initialSales,
  onSave,
  onClose,
}: {
  stations: Station[]
  pumps: Pump[]
  shifts: Shift[]
  users: AttendantUser[]
  pumpShifts: PumpShift[]
  selectedStationId: number | null
  dipReadings?: DipReadingRow[]
  refills?: TankRefillRow[]
  sales?: TankSaleRow[]
  onSave: (data: Record<string, unknown>) => Promise<void>
  onClose: () => void
}) {
  const [loading, setLoading] = useState(false)
  const [syncingTelemetry, setSyncingTelemetry] = useState(false)

  const [dipReadings, setDipReadings] = useState<DipReadingRow[]>(initialDipReadings || [])
  const [refills, setRefills] = useState<TankRefillRow[]>(initialRefills || [])
  const [sales, setSales] = useState<TankSaleRow[]>(initialSales || [])

  const [stationId, setStationId] = useState<number>(selectedStationId || stations[0]?.station_id || 0)
  const [pumpId, setPumpId] = useState<number>(0)
  const [shiftId, setShiftId] = useState<number>(shifts[0]?.shift_id || 0)
  const [attendantId, setAttendantId] = useState<number>(0)

  // Editable Physical Inspection Inputs
  const [physicalMeterText, setPhysicalMeterText] = useState("")
  const [physicalDipText, setPhysicalDipText] = useState("")
  const [physicalFloatText, setPhysicalFloatText] = useState("0")
  const [physicalSalesDisplayText, setPhysicalSalesDisplayText] = useState("0")
  const [exactPriceText, setExactPriceText] = useState("")
  const [openRemark, setOpenRemark] = useState("")

  const [baseline, setBaseline] = useState<ComputedStartShiftBaseline | null>(null)

  // Always fetch latest dip_readings, fuel_refills, and sales on mount/refresh so tank stock stays 100% live
  const refreshTankTelemetry = React.useCallback(async () => {
    if (!supabase) return
    setSyncingTelemetry(true)
    try {
      const [dipRes, refRes, salesRes] = await Promise.all([
        supabase
          .from("dip_readings")
          .select("dip_reading_id, station_id, fuel_type_id, reading_liters, reading_type, created_at, notes")
          .order("created_at", { ascending: false })
          .limit(300),
        supabase
          .from("fuel_refills")
          .select("refill_id, refill_code, station_id, fuel_type_id, pump_id, quantity_liters, delivery_date, created_at, supplier_name")
          .order("delivery_date", { ascending: false })
          .limit(500),
        supabase
          .from("sales")
          .select("sale_id, station_id, fuel_type_id, pump_id, liters_sold, amount, total_amount, price_per_liter, transaction_status, created_at")
          .order("created_at", { ascending: false })
          .limit(2000),
      ])
      if (dipRes.data) setDipReadings(dipRes.data as DipReadingRow[])
      if (refRes.data) setRefills(refRes.data as TankRefillRow[])
      if (salesRes.data) setSales(salesRes.data as TankSaleRow[])
    } catch (err) {
      console.error("Telemetry sync warning:", err)
    } finally {
      setSyncingTelemetry(false)
    }
  }, [])

  useEffect(() => {
    refreshTankTelemetry()
  }, [refreshTankTelemetry])

  const stationPumps = pumps.filter((p) => p.station_id === stationId)
  const selectedPump = pumps.find((p) => p.pump_id === pumpId) || null
  const selectedShift = shifts.find((s) => s.shift_id === shiftId)
  const isNightShift = selectedShift?.shift_name?.toLowerCase().includes("night")
  const activePumpIds = new Set(pumpShifts.filter((ps) => !ps.is_closed).map((ps) => ps.pump_id))

  // Compute Auto Baseline whenever pump or fresh telemetry changes
  const computeAndApplyPump = React.useCallback(
    (pump: Pump, prefillPhysical: boolean) => {
      const exactPrice = Number(pump.fuel_type?.price_per_liter || 0)
      const ftId = pump.fuel_type_id || pump.fuel_type?.fuel_type_id || null
      const b = computeStartShiftBaseline({
        stationId: pump.station_id || stationId,
        pumpId: pump.pump_id,
        fuelTypeId: ftId,
        exactFuelPrice: exactPrice,
        pumpShifts,
        dipReadings,
        refills,
        sales,
      })
      setBaseline(b)
      setExactPriceText(exactPrice > 0 ? String(Number(exactPrice.toPrecision(12))) : "")
      if (prefillPhysical) {
        setPhysicalMeterText(String(b.autoOpeningMeter))
        setPhysicalDipText(String(b.autoOpeningDipLiters))
        setPhysicalFloatText(String(b.autoCashFloat))
        setPhysicalSalesDisplayText(String(b.autoSalesDisplay))
      }
    },
    [stationId, pumpShifts, dipReadings, refills, sales]
  )

  useEffect(() => {
    if (selectedPump) {
      computeAndApplyPump(selectedPump, false)
    }
  }, [dipReadings, refills, sales, selectedPump, computeAndApplyPump])

  const handleSelectPump = (pump: Pump) => {
    setPumpId(pump.pump_id)
    computeAndApplyPump(pump, true)
  }

  // Parse physical values & compute live diffs (Physical - Auto)
  const physicalMeter = parseFloat(physicalMeterText) || 0
  const physicalDip = parseFloat(physicalDipText) || 0
  const physicalFloat = parseFloat(physicalFloatText) || 0
  const physicalSalesDisplay = parseFloat(physicalSalesDisplayText) || 0
  const exactFuelPrice = parseFloat(exactPriceText) || baseline?.exactFuelPrice || 0

  const autoMeter = baseline?.autoOpeningMeter || 0
  const autoDip = baseline?.autoOpeningDipLiters || 0
  const autoFloat = baseline?.autoCashFloat || 0
  const autoSales = baseline?.autoSalesDisplay || 0

  const meterDiff = baseline ? exactDecimalDiff(physicalMeter, autoMeter) : 0
  const dipDiff = baseline ? exactDecimalDiff(physicalDip, autoDip) : 0
  const floatDiff = baseline ? exactDecimalDiff(physicalFloat, autoFloat) : 0
  const salesDisplayDiff = baseline ? exactDecimalDiff(physicalSalesDisplay, autoSales) : 0

  const meterDiffKes = exactFuelPrice > 0 ? meterDiff * exactFuelPrice : 0
  const dipDiffKes = exactFuelPrice > 0 ? dipDiff * exactFuelPrice : 0
  const hasAnyVariance = Math.abs(meterDiff) >= 0.01 || Math.abs(dipDiff) >= 1 || Math.abs(floatDiff) >= 1

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pumpId || !attendantId) {
      toast.error("Required Fields", "Select both a fuel pump and an attendant")
      return
    }
    if (activePumpIds.has(pumpId)) {
      toast.error("Pump Already Active", "Close the active shift on this pump before starting a new one")
      return
    }
    setLoading(true)
    try {
      const handoverAudit = serializeOpeningAuditNotes(
        {
          version: 1,
          autoMeter,
          physicalMeter,
          meterDiff,
          autoDipLiters: autoDip,
          physicalDipLiters: physicalDip,
          dipDiffLiters: dipDiff,
          autoCashFloat: autoFloat,
          physicalCashFloat: physicalFloat,
          floatDiff,
          autoSalesDisplay: autoSales,
          physicalSalesDisplay,
          salesDisplayDiff,
          exactFuelPrice,
          baselineSource: baseline
            ? `${baseline.dipAnchorLabel} (${baseline.dipAnchorLiters} L) + Refills (${baseline.refillsSinceAnchor} L) - Sales (${baseline.salesSinceAnchor} L)`
            : "Manual Start",
          latestRefillCode: baseline?.latestRefillCode || null,
          recordedAt: new Date().toISOString(),
        },
        openRemark
      )

      await onSave({
        station_id: stationId,
        pump_id: pumpId,
        shift_id: shiftId,
        attendant_id: attendantId,
        opening_reading: physicalMeter,
        opening_dipstick_reading: physicalDip,
        opening_cash_float: physicalFloat,
        opening_sales_amount: physicalSalesDisplay,
        fuel_price_per_liter: exactFuelPrice,
        handover_notes: handoverAudit,
        opening_time: new Date().toISOString(),
        is_closed: false,
        amount_received: 0,
      })

      // Also sync opening physical dip reading to dip_readings table seamlessly
      if (supabase && selectedPump && (physicalDip > 0 || autoDip > 0)) {
        const ftId = selectedPump.fuel_type_id || selectedPump.fuel_type?.fuel_type_id
        if (ftId) {
          await supabase.from("dip_readings").insert([
            {
              station_id: stationId,
              fuel_type_id: ftId,
              reading_liters: physicalDip,
              reading_type: "shift_open",
              recorded_by: attendantId,
              notes: `Shift open ${selectedPump.pump_name}: Physical ${physicalDip} L vs Auto ${autoDip} L (Diff ${dipDiff >= 0 ? "+" : ""}${dipDiff} L)`,
            },
          ])
        }
      }

      onClose()
    } catch (error: unknown) {
      toast.error("Error", getErrorMessage(error, "Failed to start shift"))
    } finally {
      setLoading(false)
    }
  }

  return (
    <UltraModalShell
      open={true}
      onClose={onClose}
      maxWidth="max-w-3xl"
      gradient={
        isNightShift
          ? "linear-gradient(135deg, #1e1b4b 0%, #3730a3 55%, #0284c7 100%)"
          : "linear-gradient(135deg, #041d29 0%, #071b45 50%, #059669 100%)"
      }
      icon={isNightShift ? <Moon className="w-5 h-5 text-amber-300" /> : <Sun className="w-5 h-5 text-amber-300" />}
      title="Start Forecourt Shift · Auto & Physical Audit"
      subtitle="Auto-reads meter, tank dipstick (Refills − Sales) & float, then reconciles physical inspection variance"
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-[10px] font-black uppercase tracking-wider">
          {selectedShift?.shift_name || "Select Shift"}
        </span>
      }
      footer={
        <>
          <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-600">
            <ShieldCheck className={`w-4 h-4 ${hasAnyVariance ? "text-amber-600" : "text-emerald-600"}`} />
            {baseline
              ? hasAnyVariance
                ? "Opening variance detected & will be audit-logged cleanly"
                : "Auto & Physical baseline reconciled cleanly"
              : "Select a pump to auto-fetch tank refills & previous shift close"}
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" form="start-shift-form" loading={loading} variant="aurora" size="sm">
              <Play className="w-3.5 h-3.5" /> Start Shift &amp; Log Dip
            </Button>
          </div>
        </>
      }
    >
      <form id="start-shift-form" onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
        {/* Shift Type Selector */}
        <div>
          <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-2">
            Shift Window *
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {shifts.map((shift) => {
              const isNight = shift.shift_name.toLowerCase().includes("night")
              const isSelected = shiftId === shift.shift_id
              return (
                <button
                  key={shift.shift_id}
                  type="button"
                  onClick={() => setShiftId(shift.shift_id)}
                  className={`p-3 rounded-2xl border-2 transition-all flex items-center gap-3 text-left ${
                    isSelected
                      ? isNight
                        ? "border-indigo-500 bg-indigo-50/90 shadow-sm"
                        : "border-amber-500 bg-amber-50/90 shadow-sm"
                      : "border-slate-200/80 bg-white hover:border-slate-300"
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${
                      isSelected
                        ? isNight
                          ? "bg-indigo-600 text-white"
                          : "bg-amber-500 text-white"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {isNight ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                  </div>
                  <div>
                    <p className="font-black text-xs text-slate-800">{shift.shift_name}</p>
                    <p className="text-[11px] font-semibold text-slate-500">
                      {shift.start_time} - {shift.end_time}
                    </p>
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        {/* Station & Attendant */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
              Station *
            </label>
            <select
              value={stationId}
              onChange={(e) => {
                setStationId(parseInt(e.target.value, 10))
                setPumpId(0)
                setBaseline(null)
              }}
              className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
            >
              {stations.map((s) => (
                <option key={s.station_id} value={s.station_id}>
                  {s.station_name} ({s.station_code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
              Assigned Attendant *
            </label>
            <select
              value={attendantId}
              onChange={(e) => setAttendantId(parseInt(e.target.value, 10) || 0)}
              className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
              required
            >
              <option value="">Select attendant</option>
              {users.map((u) => (
                <option key={u.user_id} value={u.user_id}>
                  {u.full_name}
                  {u.is_active === false ? " [Locked · Auto-Unlocks on Start]" : ""}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Pump Selection Grid */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500">
              Fuel Dispenser / Pump *
            </label>
            {syncingTelemetry && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-600">
                <Loader2 className="w-3 h-3 animate-spin" /> Syncing Refills &amp; Dip Readings...
              </span>
            )}
          </div>
          {stationPumps.length === 0 ? (
            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-2xl text-xs font-bold text-amber-800">
              No active pumps configured for this station
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {stationPumps.map((pump) => {
                const isOccupied = activePumpIds.has(pump.pump_id)
                const isSelected = pumpId === pump.pump_id
                return (
                  <button
                    key={pump.pump_id}
                    type="button"
                    disabled={isOccupied}
                    onClick={() => handleSelectPump(pump)}
                    className={`p-3 rounded-2xl border-2 text-left transition-all relative ${
                      isOccupied
                        ? "border-slate-200 bg-slate-100/80 opacity-60 cursor-not-allowed"
                        : isSelected
                        ? "border-emerald-500 bg-emerald-50/90 shadow-sm"
                        : "border-slate-200/80 bg-white hover:border-blue-300"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <Fuel className={`w-4 h-4 ${isSelected ? "text-emerald-600" : "text-slate-400"}`} />
                      {isOccupied && (
                        <span className="text-[8.5px] font-black px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700">
                          IN SHIFT
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-black text-slate-800">{pump.pump_name}</p>
                    {pump.fuel_type && (
                      <p className="text-[10px] font-bold mt-0.5" style={{ color: pump.fuel_type.color_code }}>
                        {pump.fuel_type.fuel_name} · {formatExactPrice(pump.fuel_type.price_per_liter)}/L
                      </p>
                    )}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Live Tank & Refill Supply Intelligence Banner */}
        {baseline && selectedPump && (
          <div className="rounded-2xl bg-gradient-to-r from-[#071b45] via-[#0c265c] to-[#065f46] text-white p-3.5 shadow-sm space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Truck className="w-4 h-4 text-emerald-300" />
                <span className="text-xs font-black tracking-tight">
                  Auto Tank Stock Telemetry · {selectedPump.fuel_type?.fuel_name || "Fuel Tank"}
                </span>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-[10px] font-bold">
                {baseline.latestRefillCode
                  ? `Latest Refill: ${baseline.latestRefillCode} (+${baseline.latestRefillLiters.toLocaleString()} L)`
                  : "Synced to Live Tank Balance"}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <div className="bg-white/10 rounded-xl px-2.5 py-1.5">
                <p className="text-sky-200 text-[9.5px] uppercase font-bold">{baseline.dipAnchorLabel}</p>
                <p className="font-mono font-black">{baseline.dipAnchorLiters.toLocaleString()} L</p>
              </div>
              <div className="bg-white/10 rounded-xl px-2.5 py-1.5">
                <p className="text-emerald-200 text-[9.5px] uppercase font-bold">+ Refills Added</p>
                <p className="font-mono font-black text-emerald-300">+{baseline.refillsSinceAnchor.toLocaleString()} L</p>
              </div>
              <div className="bg-white/10 rounded-xl px-2.5 py-1.5">
                <p className="text-amber-200 text-[9.5px] uppercase font-bold">− POS Sales</p>
                <p className="font-mono font-black text-amber-200">−{baseline.salesSinceAnchor.toLocaleString()} L</p>
              </div>
              <div className="bg-emerald-500/30 border border-emerald-300/40 rounded-xl px-2.5 py-1.5">
                <p className="text-emerald-100 text-[9.5px] uppercase font-bold">= Expected Tank</p>
                <p className="font-mono font-black text-white">{baseline.autoOpeningDipLiters.toLocaleString()} L</p>
              </div>
            </div>
          </div>
        )}

        {/* Dual Readings Panel: Automatic System Baseline vs Physical Forecourt Reading */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
              <Scale className="w-4 h-4 text-blue-600" /> Automatic System vs Physical Readings &amp; Variance
            </h3>
            {baseline && (
              <button
                type="button"
                onClick={() => selectedPump && computeAndApplyPump(selectedPump, true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 text-[10px] font-bold transition"
              >
                <RotateCcw className="w-3 h-3" /> Sync All Physical = Auto
              </button>
            )}
          </div>

          {/* 1. PUMP METER COMPARISON */}
          <div className="p-3.5 rounded-2xl bg-[#f8fbff] border border-blue-100 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-black text-slate-800 flex items-center gap-1.5">
                <Gauge className="w-3.5 h-3.5 text-blue-600" /> 1. Dispenser Meter Reading (Litres)
              </span>
              {baseline && (
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-black font-mono ${
                    Math.abs(meterDiff) < 0.01
                      ? "bg-emerald-100 text-emerald-800"
                      : Math.abs(meterDiff) < 5
                      ? "bg-amber-100 text-amber-800"
                      : "bg-rose-100 text-rose-700"
                  }`}
                >
                  Diff: {meterDiff >= 0 ? "+" : ""}
                  {meterDiff.toFixed(2)} L ({exactFuelPrice > 0 ? formatExactPrice(meterDiffKes, { signed: true }) : "—"})
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-2.5 rounded-xl bg-slate-100/90 border border-slate-200">
                <p className="text-[10px] font-bold text-slate-500">Automatic System Meter (Auto)</p>
                <p className="text-sm font-black font-mono text-slate-800 mt-0.5">{autoMeter.toLocaleString()} L</p>
                <p className="text-[10px] text-slate-400 truncate">{baseline?.meterSourceLabel || "Select pump"}</p>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-blue-700 mb-1">
                  Physical Pump Meter Reading *
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={physicalMeterText}
                  onChange={(e) => {
                    if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) setPhysicalMeterText(e.target.value)
                  }}
                  className="w-full px-3.5 py-2 bg-white border-2 border-blue-200 focus:border-blue-500 rounded-xl text-sm font-black font-mono text-slate-900 outline-none"
                  placeholder="Enter physical dispenser meter"
                />
              </div>
            </div>
          </div>

          {/* 2. TANK DIPSTICK COMPARISON */}
          <div className="p-3.5 rounded-2xl bg-[#f6fffb] border border-emerald-100 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-black text-slate-800 flex items-center gap-1.5">
                <Droplet className="w-3.5 h-3.5 text-emerald-600" /> 2. Underground Tank Dipstick Reading (Litres)
              </span>
              {baseline && (
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-black font-mono ${
                    Math.abs(dipDiff) < 1
                      ? "bg-emerald-100 text-emerald-800"
                      : dipDiff > 0
                      ? "bg-blue-100 text-blue-800"
                      : "bg-rose-100 text-rose-700"
                  }`}
                >
                  {Math.abs(dipDiff) < 1
                    ? "0.00 L BALANCED"
                    : `${dipDiff > 0 ? "SURPLUS +" : "SHORTAGE "}${dipDiff.toFixed(2)} L (${formatExactPrice(dipDiffKes, { signed: true })})`}
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-2.5 rounded-xl bg-slate-100/90 border border-slate-200">
                <p className="text-[10px] font-bold text-slate-500">Automatic Book Tank Level (Auto)</p>
                <p className="text-sm font-black font-mono text-emerald-800 mt-0.5">{autoDip.toLocaleString()} L</p>
                <p className="text-[10px] text-slate-400">Refills added minus recorded sales</p>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-emerald-700 mb-1">
                  Physical Dipstick Stick Reading (L)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={physicalDipText}
                  onChange={(e) => {
                    if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) setPhysicalDipText(e.target.value)
                  }}
                  className="w-full px-3.5 py-2 bg-white border-2 border-emerald-200 focus:border-emerald-500 rounded-xl text-sm font-black font-mono text-slate-900 outline-none"
                  placeholder="Measure physical tank dipstick"
                />
              </div>
            </div>
          </div>

          {/* 3. CASH FLOAT, SALES DISPLAY & UNROUNDED FUEL RATE */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 rounded-xl bg-[#f8faff] border border-slate-200/80 space-y-1.5">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-bold text-slate-500">Cash Float (Auto: {formatCurrency(autoFloat)})</span>
                {floatDiff !== 0 && (
                  <span className={`font-black font-mono ${floatDiff > 0 ? "text-blue-700" : "text-rose-600"}`}>
                    {floatDiff > 0 ? "+" : ""}
                    {floatDiff.toFixed(0)}
                  </span>
                )}
              </div>
              <input
                type="text"
                inputMode="decimal"
                value={physicalFloatText}
                onChange={(e) => {
                  if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) setPhysicalFloatText(e.target.value)
                }}
                className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-black font-mono text-slate-900 outline-none focus:border-blue-500"
                placeholder="Physical float KES"
              />
            </div>

            <div className="p-3 rounded-xl bg-[#f8faff] border border-slate-200/80 space-y-1.5">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-bold text-slate-500">Display Sales (Auto: {formatCurrency(autoSales)})</span>
                {salesDisplayDiff !== 0 && (
                  <span className="font-black font-mono text-amber-700">
                    {salesDisplayDiff > 0 ? "+" : ""}
                    {salesDisplayDiff.toFixed(0)}
                  </span>
                )}
              </div>
              <input
                type="text"
                inputMode="decimal"
                value={physicalSalesDisplayText}
                onChange={(e) => {
                  if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value))
                    setPhysicalSalesDisplayText(e.target.value)
                }}
                className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-black font-mono text-slate-900 outline-none focus:border-blue-500"
                placeholder="KES display"
              />
            </div>

            <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-1.5">
              <span className="block text-[10px] font-bold text-emerald-700">Locked Tariff KES/L (No Rounding)</span>
              <input
                type="text"
                inputMode="decimal"
                value={exactPriceText}
                onChange={(e) => {
                  if (e.target.value === "" || /^\d*\.?\d{0,6}$/.test(e.target.value)) setExactPriceText(e.target.value)
                }}
                className="w-full px-3 py-1.5 bg-white border border-emerald-300 rounded-lg text-xs font-black font-mono text-emerald-900 outline-none focus:border-emerald-500"
                placeholder="Exact rate/L"
              />
            </div>
          </div>

          {/* Audit Observation Note */}
          <input
            type="text"
            value={openRemark}
            onChange={(e) => setOpenRemark(e.target.value)}
            placeholder="Optional opening note (e.g., explained tank dipstick variance, meter seal checked)..."
            className="w-full px-3.5 py-2 bg-[#f8faff] border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder-slate-400 focus:border-blue-500 outline-none"
          />
        </div>
      </form>
    </UltraModalShell>
  )
}

/**
 * Super-Ultra Close Shift & Handover Reconciliation Modal matching StartShiftModal's
 * dual Automatic Baseline vs Physical Readings + Variance Engine.
 * Fetches shift-scoped sales (M-Pesa / Credit / Cash / Liters) & mid-shift tank refills.
 */
export function EndShiftModal({
  shift,
  onSave,
  onClose,
}: {
  shift: PumpShift
  onSave: (data: Record<string, unknown>) => Promise<void>
  onClose: () => void
}) {
  const [loading, setLoading] = useState(false)
  const [loadingTelemetry, setLoadingTelemetry] = useState(true)

  // Physical inputs (decimal text strings to avoid browser rounding/wheel drift)
  const [closingMeterText, setClosingMeterText] = useState(String(shift.opening_reading || 0))
  const [closingDipText, setClosingDipText] = useState("")
  const [totalSalesText, setTotalSalesText] = useState("")
  const [amountReceivedText, setAmountReceivedText] = useState("")
  const [closingFloatText, setClosingFloatText] = useState(String(shift.opening_cash_float || 0))
  const [shiftExpensesText, setShiftExpensesText] = useState("0")
  const [handoverNotes, setHandoverNotes] = useState("")
  const [showConfirm, setShowConfirm] = useState(false)

  // Auto-fetched shift telemetry scoped to THIS shift & tank
  const [posSalesCount, setPosSalesCount] = useState(0)
  const [posRecordedLiters, setPosRecordedLiters] = useState(0)
  const [posTotalAmount, setPosTotalAmount] = useState(0)
  const [mpesaSales, setMpesaSales] = useState(0)
  const [creditSales, setCreditSales] = useState(0)
  const [posCashSales, setPosCashSales] = useState(0)
  const [midShiftRefillsLiters, setMidShiftRefillsLiters] = useState(0)
  const [midShiftRefillCodes, setMidShiftRefillCodes] = useState<string[]>([])
  const [salesAnnex, setSalesAnnex] = useState<PrintableShiftSaleItem[]>([])
  const [autoPrintOnClose, setAutoPrintOnClose] = useState(true)

  const exactPrice = Number(shift.fuel_price_per_liter || shift.pump?.fuel_type?.price_per_liter || 0)
  const openAudit = useMemo(() => parseOpeningAuditNotes(shift.handover_notes), [shift.handover_notes])

  const loadShiftTelemetry = React.useCallback(async () => {
    if (!supabase) return
    setLoadingTelemetry(true)
    try {
      const shiftStart = shift.opening_time
      const fuelTypeId = shift.pump?.fuel_type_id || shift.pump?.fuel_type?.fuel_type_id || null

      const [salesRes, refillsRes] = await Promise.all([
        supabase
          .from("sales")
          .select(
            "sale_id, sale_id_no, created_at, sale_time, mpesa_receipt_number, customer_mobile_no, amount, total_amount, liters_sold, price_per_liter, payment_method, transaction_status"
          )
          .eq("pump_shift_id", shift.pump_shift_id)
          .order("created_at", { ascending: true }),
        supabase
          .from("fuel_refills")
          .select("refill_code, quantity_liters, fuel_type_id, delivery_date, created_at")
          .eq("station_id", shift.station_id)
          .gte("delivery_date", shiftStart),
      ])

      const validSales = (salesRes.data || []).filter((s) => {
        const st = (s.transaction_status || "").toUpperCase()
        return st !== "FAILED" && st !== "CANCELLED" && st !== "PENDING"
      })
      setSalesAnnex(validSales as PrintableShiftSaleItem[])

      let mpesa = 0
      let credit = 0
      let cash = 0
      let liters = 0
      let totalAmt = 0

      for (const s of validSales) {
        const amt = Number(s.amount || s.total_amount || 0)
        const rate = Number(s.price_per_liter || exactPrice || 0)
        const ltrs =
          s.liters_sold && Number(s.liters_sold) > 0
            ? Number(s.liters_sold)
            : amt > 0 && rate > 0
            ? amt / rate
            : 0
        totalAmt += amt
        liters += ltrs
        const method = (s.payment_method || "").toLowerCase()
        if (method === "mpesa") mpesa += amt
        else if (method === "credit") credit += amt
        else cash += amt
      }

      const midRefills = (refillsRes.data || []).filter(
        (r) => !fuelTypeId || !r.fuel_type_id || r.fuel_type_id === fuelTypeId
      )
      const refillSum = midRefills.reduce((sum, r) => sum + Number(r.quantity_liters || 0), 0)
      const refillCodes = midRefills
        .map((r) => r.refill_code)
        .filter((c): c is string => Boolean(c))

      const cleanPosLiters = Number(liters.toFixed(2))
      const expectedMeter = Number((shift.opening_reading + cleanPosLiters).toFixed(2))

      setPosSalesCount(validSales.length)
      setPosRecordedLiters(cleanPosLiters)
      setPosTotalAmount(Number(totalAmt.toFixed(2)))
      setMpesaSales(Number(mpesa.toFixed(2)))
      setCreditSales(Number(credit.toFixed(2)))
      setPosCashSales(Number(cash.toFixed(2)))
      setMidShiftRefillsLiters(Number(refillSum.toFixed(2)))
      setMidShiftRefillCodes(refillCodes)

      // Auto-populate suggested closing inputs on first load if still untouched
      setClosingMeterText((prev) =>
        prev === String(shift.opening_reading || 0) && cleanPosLiters > 0 ? String(expectedMeter) : prev
      )
      if ((shift.opening_dipstick_reading || 0) > 0) {
        const expectedDip = Math.max(0, (shift.opening_dipstick_reading || 0) + refillSum - cleanPosLiters)
        setClosingDipText((prev) => (prev === "" ? String(Number(expectedDip.toFixed(2))) : prev))
      }
      if (totalAmt > 0) {
        setTotalSalesText((prev) => (prev === "" ? String(Number(totalAmt.toFixed(2))) : prev))
      }
    } catch (err) {
      console.error("Error syncing closing shift telemetry:", err)
    } finally {
      setLoadingTelemetry(false)
    }
  }, [shift.pump_shift_id, shift.opening_time, shift.opening_reading, shift.opening_dipstick_reading, shift.station_id, shift.pump, exactPrice])

  useEffect(() => {
    loadShiftTelemetry()
  }, [loadShiftTelemetry])

  // Parse physical values
  const physicalClosingMeter = parseFloat(closingMeterText) || 0
  const physicalClosingDip = parseFloat(closingDipText) || 0
  const declaredTotalSales = parseFloat(totalSalesText) || 0
  const amountReceived = parseFloat(amountReceivedText) || 0
  const closingCashFloat = parseFloat(closingFloatText) || 0
  const shiftExpenses = parseFloat(shiftExpensesText) || 0

  // Computed Auto vs Physical Reconciliation Metrics (strictly unrounded unit rates)
  const autoExpectedClosingMeter = Number((shift.opening_reading + posRecordedLiters).toFixed(2))
  const totalLiters = Math.max(0, exactDecimalDiff(physicalClosingMeter, shift.opening_reading))
  const unrecordedMeterDiffLiters = exactDecimalDiff(totalLiters, posRecordedLiters)
  const estimatedMeterValue =
    totalLiters > 0 && exactPrice > 0 ? Number((totalLiters * exactPrice).toFixed(2)) : 0

  const expectedClosingDip =
    (shift.opening_dipstick_reading || 0) > 0 || midShiftRefillsLiters > 0
      ? Math.max(0, Number(((shift.opening_dipstick_reading || 0) + midShiftRefillsLiters - totalLiters).toFixed(2)))
      : 0
  const hasDipComparison =
    physicalClosingDip > 0 && ((shift.opening_dipstick_reading || 0) > 0 || midShiftRefillsLiters > 0)
  const tankVarianceLiters = hasDipComparison ? exactDecimalDiff(physicalClosingDip, expectedClosingDip) : 0
  const tankVarianceKes = exactPrice > 0 ? tankVarianceLiters * exactPrice : 0

  const expectedCashSales = Math.max(0, Number((declaredTotalSales - mpesaSales - creditSales - shiftExpenses).toFixed(2)))
  const cashVariance = exactDecimalDiff(amountReceived, expectedCashSales)
  const isCashShortage = cashVariance < -0.5
  const isCashSurplus = cashVariance > 0.5
  const floatDiff = exactDecimalDiff(closingCashFloat, shift.opening_cash_float || 0)
  const meterCloseDiff = exactDecimalDiff(physicalClosingMeter, autoExpectedClosingMeter)
  const declaredVsPosDiff = exactDecimalDiff(declaredTotalSales, posTotalAmount)

  const durationMs = Date.now() - new Date(shift.opening_time).getTime()
  const durationHrs = Math.floor(durationMs / (1000 * 60 * 60))
  const durationMins = Math.floor((durationMs % (1000 * 60 * 60)) / (1000 * 60))
  const startTimeStr = new Date(shift.opening_time).toLocaleTimeString("en-KE", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  })

  const syncAllPhysicalToExpected = () => {
    setClosingMeterText(String(autoExpectedClosingMeter))
    if ((shift.opening_dipstick_reading || 0) > 0 || midShiftRefillsLiters > 0) {
      const expDip = Math.max(0, (shift.opening_dipstick_reading || 0) + midShiftRefillsLiters - posRecordedLiters)
      setClosingDipText(String(Number(expDip.toFixed(2))))
    }
    const bestSales = estimatedMeterValue > 0 ? estimatedMeterValue : posTotalAmount
    if (bestSales > 0) setTotalSalesText(String(bestSales))
    setClosingFloatText(String(shift.opening_cash_float || 0))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (physicalClosingMeter < shift.opening_reading) {
      toast.error("Invalid Meter Reading", "Closing meter reading cannot be less than opening reading")
      return
    }
    if (!showConfirm) {
      setShowConfirm(true)
      return
    }
    setLoading(true)
    try {
      const closeAuditPayload = {
        version: 1 as const,
        autoClosingMeter: autoExpectedClosingMeter,
        physicalClosingMeter,
        meterSoldLiters: totalLiters,
        posRecordedLiters,
        meterVsPosDiffLiters: unrecordedMeterDiffLiters,
        expectedClosingDipLiters: expectedClosingDip,
        physicalClosingDipLiters: physicalClosingDip,
        tankVarianceLiters,
        midShiftRefillsLiters,
        posSalesCount,
        posTotalAmount,
        declaredTotalSales,
        expectedCashSales,
        physicalCashCollected: amountReceived,
        cashVariance,
        exactFuelPrice: exactPrice,
        recordedAt: new Date().toISOString(),
      }

      await onSave({
        closing_reading: physicalClosingMeter,
        closing_time: new Date().toISOString(),
        amount_received: amountReceived,
        total_liters: totalLiters,
        total_sales: declaredTotalSales,
        cash_sales: expectedCashSales,
        mpesa_sales: mpesaSales,
        credit_sales: creditSales,
        shift_expenses: shiftExpenses,
        closing_dipstick_reading: physicalClosingDip || null,
        closing_cash_float: closingCashFloat || null,
        actual_cash_collected: amountReceived,
        cash_variance: cashVariance,
        handover_notes: mergeClosingHandoverNotes(shift.handover_notes, handoverNotes, closeAuditPayload),
        is_closed: true,
      })
      if (autoPrintOnClose) {
        openPrintableCloseShiftReport(buildCloseReportData(true, new Date().toISOString()))
      }
      onClose()
    } catch (error: unknown) {
      toast.error("Error", getErrorMessage(error, "Failed to close shift"))
      setShowConfirm(false)
    } finally {
      setLoading(false)
    }
  }

  const buildCloseReportData = (closedFlag: boolean, closingIso?: string | null) => ({
    pumpShiftId: shift.pump_shift_id,
    isClosed: closedFlag,
    stationName: shift.station?.station_name || "Station",
    stationCode: shift.station?.station_code,
    pumpName: shift.pump?.pump_name || "Pump",
    fuelName: shift.pump?.fuel_type?.fuel_name || "Fuel",
    fuelColor: shift.pump?.fuel_type?.color_code,
    shiftWindow: shift.shift?.shift_name || "Shift",
    attendantName: shift.attendant?.full_name || "Attendant",
    openingTime: shift.opening_time,
    closingTime: closingIso || null,
    openingMeter: Number(shift.opening_reading || 0),
    closingMeter: physicalClosingMeter,
    autoExpectedClosingMeter,
    meterSoldLiters: totalLiters,
    posRecordedLiters,
    posSalesCount,
    exactFuelPrice: exactPrice,
    openingDipstick: Number(shift.opening_dipstick_reading || 0),
    closingDipstick: physicalClosingDip,
    midShiftRefillsLiters,
    midShiftRefillCodes,
    expectedClosingDipstick: expectedClosingDip,
    tankVarianceLiters,
    tankVarianceKes,
    openMeterAuditDiff: openAudit?.meterDiff,
    openDipAuditDiff: openAudit?.dipDiffLiters,
    declaredTotalSales,
    posTotalAmount,
    mpesaSales,
    creditSales,
    posCashSales,
    shiftExpenses,
    expectedCashSales,
    actualCashCollected: amountReceived,
    cashVariance,
    openingCashFloat: Number(shift.opening_cash_float || 0),
    closingCashFloat,
    handoverNotes,
    salesAnnex,
  })

  const isNight = shift.shift?.shift_name?.toLowerCase().includes("night")

  return (
    <UltraModalShell
      open={true}
      onClose={onClose}
      maxWidth="max-w-3xl"
      gradient="linear-gradient(135deg, #450a0a 0%, #991b1b 45%, #071b45 100%)"
      icon={<Pause className="w-5 h-5 text-white" />}
      title={`Close & Reconcile · ${shift.pump?.pump_name || "Pump"}`}
      subtitle={`${shift.station?.station_name || "Station"} · ${shift.pump?.fuel_type?.fuel_name || "Fuel"} · Started ${startTimeStr}`}
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-[10px] font-black uppercase">
          {durationHrs}h {durationMins}m
        </span>
      }
      footer={
        <>
          <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-slate-600">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className={`w-4 h-4 ${isCashShortage ? "text-rose-600" : "text-emerald-600"}`} />
              Expected Cash: <span className="font-black text-amber-700 font-mono">{formatExactPrice(expectedCashSales)}</span>
            </span>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-indigo-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoPrintOnClose}
                onChange={(e) => setAutoPrintOnClose(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600"
              />
              Print Report on Close
            </label>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                const ok = openPrintableCloseShiftReport(buildCloseReportData(false, null))
                if (!ok) toast.error("Popup Blocked", "Please allow popups to preview Printable Close Shift Report")
              }}
              className="border-indigo-200 text-indigo-700 hover:bg-indigo-50"
            >
              <Printer className="w-3.5 h-3.5" /> Print Preview Report
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                if (showConfirm) setShowConfirm(false)
                else onClose()
              }}
            >
              {showConfirm ? "Go Back" : "Cancel"}
            </Button>
            <Button type="submit" form="end-shift-form" loading={loading} variant="destructive" size="sm">
              <Pause className="w-3.5 h-3.5" /> {showConfirm ? "Confirm Final Closure" : "Review & Close Shift"}
            </Button>
          </div>
        </>
      }
    >
      <form id="end-shift-form" onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
        {/* Top Context Strip + Live Rate */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="p-3 bg-white rounded-2xl border border-slate-200/80">
            <p className="text-[9.5px] font-bold text-slate-400 uppercase flex items-center gap-1">
              <Building2 size={11} /> Station
            </p>
            <p className="font-black text-xs text-slate-800 mt-1 truncate">{shift.station?.station_name}</p>
          </div>
          <div className="p-3 bg-white rounded-2xl border border-slate-200/80">
            <p className="text-[9.5px] font-bold text-slate-400 uppercase flex items-center gap-1">
              <UserCheck size={11} /> Attendant
            </p>
            <p className="font-black text-xs text-slate-800 mt-1 truncate">{shift.attendant?.full_name}</p>
          </div>
          <div className="p-3 bg-white rounded-2xl border border-slate-200/80">
            <p className="text-[9.5px] font-bold text-slate-400 uppercase flex items-center gap-1">
              {isNight ? <Moon size={11} className="text-indigo-500" /> : <Sun size={11} className="text-amber-500" />} Rate (No Rounding)
            </p>
            <p className="font-black font-mono text-xs text-emerald-700 mt-1">
              {exactPrice > 0 ? `${formatExactPrice(exactPrice)}/L` : "—"}
            </p>
          </div>
          <div className="p-3 bg-blue-50 rounded-2xl border border-blue-200/80">
            <p className="text-[9.5px] font-bold text-blue-600 uppercase flex items-center gap-1">
              <Timer size={11} /> POS Activity
            </p>
            <p className="font-black text-xs text-blue-800 mt-1">
              {posSalesCount} tx · {posRecordedLiters.toLocaleString()} L
            </p>
          </div>
        </div>

        {/* Tank Flow & Mid-Shift Refills Telemetry Banner */}
        <div className="rounded-2xl bg-gradient-to-r from-[#071b45] via-[#0c265c] to-[#065f46] text-white p-3.5 shadow-sm space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-emerald-300" />
              <span className="text-xs font-black tracking-tight">
                Live Closing Tank Flow · {shift.pump?.fuel_type?.fuel_name || "Fuel Tank"}
              </span>
            </div>
            <button
              type="button"
              onClick={syncAllPhysicalToExpected}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-[10px] font-bold transition"
            >
              <RotateCcw className="w-3 h-3" /> Sync Physical = Expected
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
            <div className="bg-white/10 rounded-xl px-2.5 py-1.5">
              <p className="text-sky-200 text-[9.5px] uppercase font-bold">Open Dip</p>
              <p className="font-mono font-black">{(shift.opening_dipstick_reading || 0).toLocaleString()} L</p>
            </div>
            <div className="bg-white/10 rounded-xl px-2.5 py-1.5">
              <p className="text-emerald-200 text-[9.5px] uppercase font-bold">+ Mid-Shift Refills</p>
              <p className="font-mono font-black text-emerald-300">
                +{midShiftRefillsLiters.toLocaleString()} L {midShiftRefillCodes.length > 0 ? `(${midShiftRefillCodes[0]})` : ""}
              </p>
            </div>
            <div className="bg-white/10 rounded-xl px-2.5 py-1.5">
              <p className="text-amber-200 text-[9.5px] uppercase font-bold">− Meter Dispensed</p>
              <p className="font-mono font-black text-amber-200">−{totalLiters.toLocaleString()} L</p>
            </div>
            <div className="bg-emerald-500/30 border border-emerald-300/40 rounded-xl px-2.5 py-1.5">
              <p className="text-emerald-100 text-[9.5px] uppercase font-bold">= Expected Close Dip</p>
              <p className="font-mono font-black text-white">{expectedClosingDip.toLocaleString()} L</p>
            </div>
          </div>
          {openAudit && (
            <p className="text-[10px] text-sky-200/90">
              Opening Audit: Meter Diff {openAudit.meterDiff >= 0 ? "+" : ""}{openAudit.meterDiff.toFixed(2)} L · Dip Diff{" "}
              {openAudit.dipDiffLiters >= 0 ? "+" : ""}{openAudit.dipDiffLiters.toFixed(2)} L
            </p>
          )}
        </div>

        {/* Dual Readings Panel: Meter & Dipstick Auto vs Physical */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {/* 1. Closing Meter Auto vs Physical */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                <Gauge className="w-4 h-4 text-blue-600" /> 1. Closing Meter (Auto vs Physical)
              </h3>
              <div className="flex items-center gap-1.5">
                <span
                  className={`px-2 py-0.5 rounded-full text-[9.5px] font-black font-mono ${
                    Math.abs(meterCloseDiff) < 0.01
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-blue-100 text-blue-700"
                  }`}
                >
                  Auto Diff: {meterCloseDiff >= 0 ? "+" : ""}
                  {meterCloseDiff.toFixed(2)} L
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[9.5px] font-black font-mono ${
                    Math.abs(unrecordedMeterDiffLiters) < 0.5
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  vs POS: {unrecordedMeterDiffLiters >= 0 ? "+" : ""}
                  {unrecordedMeterDiffLiters.toFixed(2)} L
                </span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-2.5 bg-slate-100 rounded-xl border border-slate-200">
                <p className="text-[9.5px] font-bold text-slate-500">Opening Meter</p>
                <p className="font-black font-mono text-xs text-slate-800 mt-0.5">
                  {shift.opening_reading.toLocaleString("en-KE", { minimumFractionDigits: 2 })} L
                </p>
                <p className="text-[9.5px] text-blue-700 font-semibold mt-0.5">
                  Auto Close: {autoExpectedClosingMeter.toLocaleString()} L
                </p>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-blue-700 mb-1">Physical Close Meter *</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={closingMeterText}
                  onChange={(e) => {
                    if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) setClosingMeterText(e.target.value)
                  }}
                  className="w-full px-3 py-2 bg-[#f8faff] border-2 border-blue-200 rounded-xl text-xs font-black font-mono text-slate-900 focus:border-blue-500 outline-none"
                  placeholder="Enter physical meter"
                />
              </div>
            </div>
            <div className="p-3 bg-blue-50 rounded-xl border border-blue-100 flex items-center justify-between gap-2">
              <div>
                <p className="text-[10px] font-bold text-blue-600">Physical Volume Sold</p>
                <p className="text-base font-black text-blue-900 font-mono">
                  {totalLiters.toLocaleString("en-KE", { minimumFractionDigits: 2 })} L
                </p>
              </div>
              {estimatedMeterValue > 0 && (
                <button
                  type="button"
                  onClick={() => setTotalSalesText(String(estimatedMeterValue))}
                  className="px-2.5 py-1 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-black shadow-sm transition shrink-0"
                  title="Fill Total Sales from Meter x Unrounded Price"
                >
                  Apply {formatExactPrice(estimatedMeterValue)}
                </button>
              )}
            </div>
          </div>

          {/* 2. Closing Tank Dipstick & Cash Float */}
          <div className="bg-white rounded-2xl border border-purple-200/80 p-4 space-y-3 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                <Droplet className="w-4 h-4 text-emerald-600" /> 2. Closing Dipstick &amp; Float
              </h3>
              {hasDipComparison && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[9.5px] font-black font-mono ${
                    Math.abs(tankVarianceLiters) < 5
                      ? "bg-emerald-100 text-emerald-700"
                      : Math.abs(tankVarianceLiters) < 20
                      ? "bg-amber-100 text-amber-800"
                      : "bg-rose-100 text-rose-700"
                  }`}
                >
                  {tankVarianceLiters >= 0 ? "SURPLUS +" : "SHORTAGE "}
                  {tankVarianceLiters.toFixed(2)} L
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-2.5 bg-slate-100 rounded-xl border border-slate-200">
                <p className="text-[9.5px] font-bold text-slate-500">Auto Expected Close Dip</p>
                <p className="font-black font-mono text-xs text-emerald-800 mt-0.5">
                  {expectedClosingDip > 0 ? `${expectedClosingDip.toLocaleString()} L` : "No Open Dip"}
                </p>
                <p className="text-[9.5px] text-slate-400">Open + Refills − Meter L</p>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-emerald-700 mb-1">Physical Close Dip (L)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={closingDipText}
                  onChange={(e) => {
                    if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) setClosingDipText(e.target.value)
                  }}
                  className="w-full px-3 py-2 bg-[#f8faff] border-2 border-emerald-200 rounded-xl text-xs font-black font-mono text-slate-900 focus:border-emerald-500 outline-none"
                  placeholder="Physical stick L"
                />
              </div>
              <div className="p-2 bg-slate-100 rounded-xl border border-slate-200">
                <p className="text-[9.5px] font-bold text-slate-500">Open Cash Float</p>
                <p className="font-black font-mono text-xs text-slate-700 mt-0.5">
                  {formatCurrency(shift.opening_cash_float || 0)}
                </p>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-teal-700 mb-1">
                  Closing Float {floatDiff !== 0 ? `(${floatDiff > 0 ? "+" : ""}${floatDiff.toFixed(0)})` : ""}
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={closingFloatText}
                  onChange={(e) => {
                    if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) setClosingFloatText(e.target.value)
                  }}
                  className="w-full px-3 py-2 bg-[#f8faff] border border-teal-200 rounded-xl text-xs font-black font-mono text-slate-900 focus:border-teal-500 outline-none"
                  placeholder="KES float"
                />
              </div>
            </div>
            {hasDipComparison && exactPrice > 0 && (
              <p className="text-[10.5px] font-semibold text-slate-600">
                Tank Variance Monetary Value:{" "}
                <strong className={tankVarianceLiters < 0 ? "text-rose-600" : "text-emerald-700"}>
                  {formatExactPrice(tankVarianceKes, { signed: true })}
                </strong>
              </p>
            )}
          </div>
        </div>

        {/* 3. Financial Tender Reconciliation & Cash Handover */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3.5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
              <DollarSign className="w-4 h-4 text-emerald-600" /> 3. Sales Channels, Expenses &amp; Cash Handover
            </h3>
            {posTotalAmount > 0 && (
              <button
                type="button"
                onClick={() => setTotalSalesText(String(posTotalAmount))}
                className="text-[10px] font-bold text-blue-600 hover:underline"
              >
                Use POS Recorded ({formatExactPrice(posTotalAmount)})
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-[10px] font-black uppercase tracking-wider text-emerald-700">
                  Declared Total Pump Sales (KES) *
                </label>
                {posTotalAmount > 0 && (
                  <span
                    className={`text-[9.5px] font-black font-mono ${
                      Math.abs(declaredVsPosDiff) < 1
                        ? "text-emerald-700"
                        : "text-amber-700"
                    }`}
                  >
                    vs POS: {formatExactPrice(declaredVsPosDiff, { signed: true })}
                  </span>
                )}
              </div>
              <input
                type="text"
                inputMode="decimal"
                value={totalSalesText}
                onChange={(e) => {
                  if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) setTotalSalesText(e.target.value)
                }}
                placeholder="Enter total pump revenue"
                className="w-full px-4 py-2.5 border-2 border-emerald-200 rounded-xl focus:border-emerald-500 outline-none text-base font-black font-mono text-emerald-800 bg-emerald-50/40"
              />
            </div>

            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider text-rose-700 mb-1">
                Shift Expenses Deducted (KES)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={shiftExpensesText}
                onChange={(e) => {
                  if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) setShiftExpensesText(e.target.value)
                }}
                placeholder="0"
                className="w-full px-4 py-2.5 border border-rose-200 rounded-xl focus:border-rose-400 outline-none text-base font-black font-mono text-rose-800 bg-rose-50/30"
              />
            </div>
          </div>

          {loadingTelemetry ? (
            <div className="flex items-center justify-center py-3 text-xs font-semibold text-slate-500">
              <Loader2 className="w-4 h-4 text-blue-500 animate-spin mr-2" /> Syncing shift M-Pesa, Credit &amp; Cash records...
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-2.5 bg-emerald-50/90 rounded-xl border border-emerald-200/80">
                <p className="flex items-center gap-1 text-[10px] font-bold text-emerald-700">
                  <Smartphone size={12} /> M-Pesa
                </p>
                <p className="text-xs font-black text-emerald-800 font-mono mt-0.5">{formatExactPrice(mpesaSales)}</p>
              </div>
              <div className="p-2.5 bg-purple-50/90 rounded-xl border border-purple-200/80">
                <p className="flex items-center gap-1 text-[10px] font-bold text-purple-700">
                  <CreditCard size={12} /> Credit / Fleet
                </p>
                <p className="text-xs font-black text-purple-800 font-mono mt-0.5">{formatExactPrice(creditSales)}</p>
              </div>
              <div className="p-2.5 bg-blue-50/90 rounded-xl border border-blue-200/80">
                <p className="flex items-center gap-1 text-[10px] font-bold text-blue-700">
                  <Banknote size={12} /> POS Cash
                </p>
                <p className="text-xs font-black text-blue-800 font-mono mt-0.5">{formatExactPrice(posCashSales)}</p>
              </div>
              <div className="p-2.5 bg-amber-50/90 rounded-xl border border-amber-200/80">
                <p className="flex items-center gap-1 text-[10px] font-bold text-amber-800">
                  <Scale size={12} /> Expected Cash
                </p>
                <p className="text-xs font-black text-amber-900 font-mono mt-0.5">{formatExactPrice(expectedCashSales)}</p>
              </div>
            </div>
          )}

          {/* Actual Cash Handed In + Variance Pill */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 items-end">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-600">
                  Actual Physical Cash Handed In (KES) *
                </label>
                {expectedCashSales > 0 && (
                  <button
                    type="button"
                    onClick={() => setAmountReceivedText(String(expectedCashSales))}
                    className="text-[10px] font-bold text-emerald-700 hover:underline"
                  >
                    Match Expected
                  </button>
                )}
              </div>
              <input
                type="text"
                inputMode="decimal"
                value={amountReceivedText}
                onChange={(e) => {
                  if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) setAmountReceivedText(e.target.value)
                }}
                placeholder="Cash counted & handed over"
                className="w-full px-4 py-2.5 border border-slate-300 rounded-xl focus:border-blue-500 outline-none text-base font-black font-mono text-slate-900 bg-[#f8faff]"
              />
            </div>

            {amountReceived > 0 ? (
              <div
                className={`p-3 rounded-xl flex items-center justify-between border ${
                  isCashShortage
                    ? "bg-rose-50 border-rose-200 text-rose-700"
                    : isCashSurplus
                    ? "bg-blue-50 border-blue-200 text-blue-700"
                    : "bg-emerald-50 border-emerald-200 text-emerald-700"
                }`}
              >
                <span className="flex items-center gap-1.5 text-xs font-black">
                  {isCashShortage ? (
                    <ArrowDownRight size={15} />
                  ) : isCashSurplus ? (
                    <ArrowUpRight size={15} />
                  ) : (
                    <CheckCircle size={15} />
                  )}
                  {isCashShortage ? "Cash Shortage" : isCashSurplus ? "Cash Surplus" : "Exact Match"}
                </span>
                <span className="text-sm font-black font-mono">
                  {formatExactPrice(cashVariance, { signed: true })}
                </span>
              </div>
            ) : (
              <p className="text-[11px] text-slate-400 font-medium pb-2">
                Expected Cash = Declared Sales − M-Pesa − Credit − Expenses
              </p>
            )}
          </div>
        </div>

        {/* Handover Notes */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2 shadow-sm">
          <label className="block text-xs font-black text-slate-800 flex items-center gap-1.5">
            <FileText className="w-4 h-4 text-slate-500" /> Handover Observations &amp; Variance Remarks
          </label>
          <textarea
            value={handoverNotes}
            onChange={(e) => setHandoverNotes(e.target.value)}
            rows={2}
            className="w-full px-3.5 py-2 bg-[#f8faff] border border-slate-200 rounded-xl focus:border-blue-500 outline-none text-xs font-medium resize-none"
            placeholder="Record nozzle checks, tanker delivery overlap, voucher references, or variance reasons..."
          />
        </div>

        {showConfirm && (
          <div className="p-4 bg-rose-50 border-2 border-rose-200 rounded-2xl flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-black text-rose-800">Confirm Final Shift Closure?</p>
              <p className="text-[11px] text-rose-700 mt-0.5">
                Marks shift #{shift.pump_shift_id} permanently closed: <strong>{totalLiters.toFixed(2)} L</strong> dispensed,{" "}
                <strong>{formatExactPrice(amountReceived)}</strong> cash collected, Cash Var{" "}
                <strong>{formatExactPrice(cashVariance, { signed: true })}</strong>
                {hasDipComparison ? `, Tank Var ${tankVarianceLiters >= 0 ? "+" : ""}${tankVarianceLiters.toFixed(2)} L` : ""}.
              </p>
            </div>
          </div>
        )}
      </form>
    </UltraModalShell>
  )
}

/**
 * Completed or Active Shift Audit Slip & Handover Inspector Modal.
 */
export function ShiftDetailsModal({
  shift,
  onClose,
}: {
  shift: PumpShift
  onClose: () => void
}) {
  const liters = Math.max(0, (shift.closing_reading || shift.opening_reading) - shift.opening_reading)
  const variance = shift.cash_variance ?? (shift.amount_received || 0) - (shift.cash_sales || 0)
  const openAudit = parseOpeningAuditNotes(shift.handover_notes)
  const closeAudit = parseClosingAuditNotes(shift.handover_notes)
  const cleanNote = stripOpeningAuditTag(shift.handover_notes)

  return (
    <UltraModalShell
      open={true}
      onClose={onClose}
      maxWidth="max-w-2xl"
      gradient="linear-gradient(135deg, #071b45 0%, #1d4ed8 60%, #059669 100%)"
      icon={<Sparkles className="w-5 h-5 text-emerald-300" />}
      title={`Shift Audit Slip · #${shift.pump_shift_id}`}
      subtitle={`${shift.station?.station_name || "Station"} · ${shift.pump?.pump_name || "Pump"} · ${
        shift.attendant?.full_name || "Attendant"
      }`}
      badge={
        <span
          className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
            shift.is_closed ? "bg-emerald-500 text-white" : "bg-amber-400 text-slate-900"
          }`}
        >
          {shift.is_closed ? "CLOSED" : "ACTIVE"}
        </span>
      }
      footer={
        <>
          <span className="text-[11px] font-semibold text-slate-500">
            Opened {formatDateTime(shift.opening_time)}
            {shift.closing_time ? ` · Closed ${formatDateTime(shift.closing_time)}` : ""}
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="border-indigo-200 text-indigo-700 hover:bg-indigo-50 font-bold"
              onClick={async () => {
                const ok = await printShiftAuditFromRecord(supabase, shift)
                if (!ok) toast.error("Popup Blocked", "Allow browser popups to print Close Shift Report")
              }}
            >
              <Printer className="w-3.5 h-3.5" /> Print Intelligent Report
            </Button>
            <Button type="button" variant="default" size="sm" onClick={onClose}>
              Done
            </Button>
          </div>
        </>
      }
    >
      <div className="p-5 sm:p-6 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 bg-white rounded-2xl border border-slate-200/80">
            <p className="text-[9.5px] font-bold text-slate-400 uppercase">Opening Meter</p>
            <p className="text-sm font-black font-mono text-slate-800 mt-1">{shift.opening_reading.toFixed(2)}</p>
          </div>
          <div className="p-3 bg-white rounded-2xl border border-slate-200/80">
            <p className="text-[9.5px] font-bold text-slate-400 uppercase">Closing Meter</p>
            <p className="text-sm font-black font-mono text-slate-800 mt-1">
              {shift.closing_reading != null ? shift.closing_reading.toFixed(2) : "In Progress"}
            </p>
          </div>
          <div className="p-3 bg-blue-50 rounded-2xl border border-blue-200/80">
            <p className="text-[9.5px] font-bold text-blue-600 uppercase">Liters Sold</p>
            <p className="text-sm font-black font-mono text-blue-800 mt-1">
              {(shift.total_liters ?? liters).toFixed(2)} L
            </p>
          </div>
          <div className="p-3 bg-emerald-50 rounded-2xl border border-emerald-200/80">
            <p className="text-[9.5px] font-bold text-emerald-600 uppercase">Cash Collected</p>
            <p className="text-sm font-black font-mono text-emerald-800 mt-1">
              {formatCurrency(shift.amount_received || 0)}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2.5 text-xs">
          <div className="flex justify-between py-1.5 border-b border-slate-100">
            <span className="font-semibold text-slate-500">Total Pump Sales Reported</span>
            <span className="font-black font-mono text-slate-900">{formatCurrency(shift.total_sales || 0)}</span>
          </div>
          <div className="flex justify-between py-1.5 border-b border-slate-100">
            <span className="font-semibold text-emerald-600">M-Pesa Collections</span>
            <span className="font-black font-mono text-emerald-700">{formatCurrency(shift.mpesa_sales || 0)}</span>
          </div>
          <div className="flex justify-between py-1.5 border-b border-slate-100">
            <span className="font-semibold text-purple-600">Fleet / Credit Sales</span>
            <span className="font-black font-mono text-purple-700">{formatCurrency(shift.credit_sales || 0)}</span>
          </div>
          <div className="flex justify-between py-1.5 border-b border-slate-100">
            <span className="font-semibold text-rose-600">Shift Expenses Deducted</span>
            <span className="font-black font-mono text-rose-700">-{formatCurrency(shift.shift_expenses || 0)}</span>
          </div>
          <div className="flex justify-between py-1.5 border-b border-slate-100">
            <span className="font-semibold text-amber-700">Expected Cash Sales</span>
            <span className="font-black font-mono text-amber-800">{formatCurrency(shift.cash_sales || 0)}</span>
          </div>
          <div className="flex justify-between items-center pt-1">
            <span className="font-black text-slate-700 flex items-center gap-1">
              <CheckCircle2 size={14} className="text-blue-600" /> Handover Variance
            </span>
            <span
              className={`font-black font-mono px-2.5 py-0.5 rounded-full text-xs ${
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
        </div>

        {openAudit && (
          <div className="bg-gradient-to-br from-[#f8fbff] to-[#f0fdf4] rounded-2xl border border-emerald-200/80 p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-black text-slate-800 flex items-center gap-1.5">
                <Scale className="w-4 h-4 text-emerald-600" /> Shift Open Audit (Automatic vs Physical)
              </span>
              {openAudit.latestRefillCode && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                  {openAudit.latestRefillCode}
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="p-2.5 rounded-xl bg-white border border-slate-200/80">
                <p className="text-[10px] font-bold text-slate-400 uppercase">Opening Meter</p>
                <p className="font-mono text-slate-700 mt-0.5">
                  Auto <strong>{openAudit.autoMeter.toLocaleString()}</strong> vs Phys{" "}
                  <strong>{openAudit.physicalMeter.toLocaleString()}</strong>
                </p>
                <p className={`font-mono font-bold mt-0.5 ${Math.abs(openAudit.meterDiff) < 0.01 ? "text-emerald-700" : "text-amber-700"}`}>
                  Diff: {openAudit.meterDiff >= 0 ? "+" : ""}{openAudit.meterDiff.toFixed(2)} L
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-white border border-slate-200/80">
                <p className="text-[10px] font-bold text-slate-400 uppercase">Opening Tank Dipstick</p>
                <p className="font-mono text-slate-700 mt-0.5">
                  Auto <strong>{openAudit.autoDipLiters.toLocaleString()}</strong> vs Phys{" "}
                  <strong>{openAudit.physicalDipLiters.toLocaleString()}</strong>
                </p>
                <p className={`font-mono font-bold mt-0.5 ${Math.abs(openAudit.dipDiffLiters) < 1 ? "text-emerald-700" : openAudit.dipDiffLiters < 0 ? "text-rose-600" : "text-blue-700"}`}>
                  Diff: {openAudit.dipDiffLiters >= 0 ? "+" : ""}{openAudit.dipDiffLiters.toFixed(2)} L
                </p>
              </div>
            </div>
            <p className="text-[10.5px] text-slate-500">Baseline: {openAudit.baselineSource}</p>
          </div>
        )}

        {closeAudit && (
          <div className="bg-gradient-to-br from-[#fff5f5] to-[#f8faff] rounded-2xl border border-rose-200/80 p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-black text-slate-800 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-rose-600" /> Shift Close Audit (POS vs Physical)
              </span>
              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold">
                {closeAudit.posSalesCount} POS tx ({closeAudit.posRecordedLiters.toFixed(2)} L)
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="p-2.5 rounded-xl bg-white border border-slate-200/80">
                <p className="text-[10px] font-bold text-slate-400 uppercase">Closing Meter vs POS</p>
                <p className="font-mono text-slate-700 mt-0.5">
                  Auto <strong>{closeAudit.autoClosingMeter.toLocaleString()}</strong> vs Phys{" "}
                  <strong>{closeAudit.physicalClosingMeter.toLocaleString()}</strong>
                </p>
                <p className={`font-mono font-bold mt-0.5 ${Math.abs(closeAudit.meterVsPosDiffLiters) < 0.5 ? "text-emerald-700" : "text-amber-700"}`}>
                  Diff vs POS: {closeAudit.meterVsPosDiffLiters >= 0 ? "+" : ""}{closeAudit.meterVsPosDiffLiters.toFixed(2)} L
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-white border border-slate-200/80">
                <p className="text-[10px] font-bold text-slate-400 uppercase">Closing Tank Dip (incl. +{closeAudit.midShiftRefillsLiters} L refill)</p>
                <p className="font-mono text-slate-700 mt-0.5">
                  Expected <strong>{closeAudit.expectedClosingDipLiters.toLocaleString()}</strong> vs Phys{" "}
                  <strong>{closeAudit.physicalClosingDipLiters.toLocaleString()}</strong>
                </p>
                <p className={`font-mono font-bold mt-0.5 ${Math.abs(closeAudit.tankVarianceLiters) < 5 ? "text-emerald-700" : "text-rose-600"}`}>
                  Tank Var: {closeAudit.tankVarianceLiters >= 0 ? "+" : ""}{closeAudit.tankVarianceLiters.toFixed(2)} L
                </p>
              </div>
            </div>
          </div>
        )}

        {(shift.opening_dipstick_reading || shift.closing_dipstick_reading || cleanNote) && (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2 text-xs">
            <div className="flex flex-wrap gap-4 text-slate-600">
              <span>
                Open Dip: <strong>{shift.opening_dipstick_reading ?? "—"} L</strong>
              </span>
              <span>
                Close Dip: <strong>{shift.closing_dipstick_reading ?? "—"} L</strong>
              </span>
              <span>
                Open Float: <strong>{formatCurrency(shift.opening_cash_float || 0)}</strong>
              </span>
              <span>
                Close Float: <strong>{formatCurrency(shift.closing_cash_float || 0)}</strong>
              </span>
            </div>
            {cleanNote && (
              <p className="p-2.5 bg-[#f8faff] rounded-xl border border-slate-100 text-slate-700 italic">
                &ldquo;{cleanNote}&rdquo;
              </p>
            )}
          </div>
        )}
      </div>
    </UltraModalShell>
  )
}
