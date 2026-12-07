"use client"

import React, { useState, useEffect } from "react"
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
  stripOpeningAuditTag,
  ComputedStartShiftBaseline,
} from "@/lib/shift-intelligence"
import { supabase } from "@/lib/supabase"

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
  pump?: { pump_name: string; fuel_type?: { fuel_name: string; color_code: string; price_per_liter: number } }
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
 * Robust Shift Closure & Handover Reconciliation Modal built with UltraModalShell.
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
  const [loadingSales, setLoadingSales] = useState(true)
  const [closingReading, setClosingReading] = useState(shift.opening_reading)
  const [totalSalesAmount, setTotalSalesAmount] = useState(0)
  const [amountReceived, setAmountReceived] = useState(0)
  const [mpesaSales, setMpesaSales] = useState(0)
  const [creditSales, setCreditSales] = useState(0)
  const [shiftExpenses, setShiftExpenses] = useState(0)
  const [closingDipstick, setClosingDipstick] = useState(0)
  const [closingCashFloat, setClosingCashFloat] = useState(0)
  const [handoverNotes, setHandoverNotes] = useState("")
  const [showConfirm, setShowConfirm] = useState(false)

  const totalLiters = Math.max(0, closingReading - shift.opening_reading)
  const effectivePrice = shift.fuel_price_per_liter || shift.pump?.fuel_type?.price_per_liter || 0
  const estimatedMeterValue = totalLiters > 0 && effectivePrice > 0 ? Math.round(totalLiters * effectivePrice) : 0
  const cashSales = Math.max(0, totalSalesAmount - mpesaSales - creditSales - shiftExpenses)

  const durationMs = Date.now() - new Date(shift.opening_time).getTime()
  const durationHrs = Math.floor(durationMs / (1000 * 60 * 60))
  const durationMins = Math.floor((durationMs % (1000 * 60 * 60)) / (1000 * 60))
  const startTimeStr = new Date(shift.opening_time).toLocaleTimeString("en-KE", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  })

  useEffect(() => {
    const fetchSalesData = async () => {
      if (!supabase) return
      setLoadingSales(true)
      try {
        const shiftStart = shift.opening_time
        const now = new Date().toISOString()

        const { data: c2bData } = await supabase
          .from("c2b_transactions")
          .select("amount")
          .gte("transaction_time", shiftStart)
          .lte("transaction_time", now)
          .eq("is_linked", true)

        const mpesaTotal = (c2bData || []).reduce((sum: number, t: { amount?: number }) => sum + (t.amount || 0), 0)
        setMpesaSales(mpesaTotal)

        const { data: creditData } = await supabase
          .from("sales")
          .select("amount")
          .eq("pump_shift_id", shift.pump_shift_id)
          .ilike("payment_method", "credit")

        const creditTotal = (creditData || []).reduce((sum: number, s: { amount?: number }) => sum + (s.amount || 0), 0)
        setCreditSales(creditTotal)
      } catch (err) {
        console.error("Error fetching sales data:", err)
      }
      setLoadingSales(false)
    }
    fetchSalesData()
  }, [shift.pump_shift_id, shift.opening_time])

  const variance = amountReceived - cashSales
  const isShortage = variance < 0
  const isSurplus = variance > 0

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (closingReading < shift.opening_reading) {
      toast.error("Invalid Meter Reading", "Closing reading cannot be less than opening reading")
      return
    }
    if (!showConfirm) {
      setShowConfirm(true)
      return
    }
    setLoading(true)
    try {
      await onSave({
        closing_reading: closingReading,
        closing_time: new Date().toISOString(),
        amount_received: amountReceived,
        total_liters: totalLiters,
        total_sales: totalSalesAmount,
        cash_sales: cashSales,
        mpesa_sales: mpesaSales,
        credit_sales: creditSales,
        shift_expenses: shiftExpenses,
        closing_dipstick_reading: closingDipstick || null,
        closing_cash_float: closingCashFloat || null,
        actual_cash_collected: amountReceived,
        cash_variance: variance,
        handover_notes: mergeClosingHandoverNotes(shift.handover_notes, handoverNotes),
        is_closed: true,
      })
      onClose()
    } catch (error: unknown) {
      toast.error("Error", getErrorMessage(error, "Failed to close shift"))
      setShowConfirm(false)
    }
    setLoading(false)
  }

  const isNight = shift.shift?.shift_name?.toLowerCase().includes("night")

  return (
    <UltraModalShell
      open={true}
      onClose={onClose}
      maxWidth="max-w-3xl"
      gradient="linear-gradient(135deg, #450a0a 0%, #dc2626 55%, #ea580c 100%)"
      icon={<Pause className="w-5 h-5 text-white" />}
      title={`Close & Reconcile · ${shift.pump?.pump_name || "Pump"}`}
      subtitle={`${shift.station?.station_name || "Station"} · ${shift.pump?.fuel_type?.fuel_name || "Fuel"} · Started ${startTimeStr}`}
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-[10px] font-black">
          {durationHrs}h {durationMins}m
        </span>
      }
      footer={
        <>
          <div className="text-xs font-bold text-slate-600">
            Expected Cash: <span className="font-black text-amber-700 font-mono">{formatCurrency(cashSales)}</span>
          </div>
          <div className="flex items-center gap-2">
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
        {/* Top Context Strip */}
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
              {isNight ? <Moon size={11} className="text-indigo-500" /> : <Sun size={11} className="text-amber-500" />} Shift
            </p>
            <p className="font-black text-xs text-slate-800 mt-1 truncate">{shift.shift?.shift_name}</p>
          </div>
          <div className="p-3 bg-blue-50 rounded-2xl border border-blue-200/80">
            <p className="text-[9.5px] font-bold text-blue-600 uppercase flex items-center gap-1">
              <Timer size={11} /> Elapsed
            </p>
            <p className="font-black text-xs text-blue-800 mt-1">
              {durationHrs}h {durationMins}m
            </p>
          </div>
        </div>

        {/* Meter & Dipstick Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {/* Meter Readings */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3">
            <h3 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
              <Gauge className="w-4 h-4 text-blue-600" /> Meter Readings
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">Opening</label>
                <div className="px-3 py-2 bg-slate-100 rounded-xl font-black font-mono text-xs text-slate-700">
                  {shift.opening_reading.toLocaleString("en-KE", { minimumFractionDigits: 2 })}
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">Closing *</label>
                <input
                  type="number"
                  step="0.01"
                  value={closingReading}
                  onChange={(e) => setClosingReading(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 bg-[#f8faff] border border-slate-200 rounded-xl text-xs font-black font-mono text-slate-800 focus:border-blue-500 outline-none"
                />
              </div>
            </div>
            <div className="p-3 bg-blue-50 rounded-xl border border-blue-100 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold text-blue-600">Total Liters Sold</p>
                <p className="text-base font-black text-blue-800 font-mono">
                  {totalLiters.toLocaleString("en-KE", { minimumFractionDigits: 2 })} L
                </p>
              </div>
              {estimatedMeterValue > 0 && (
                <button
                  type="button"
                  onClick={() => setTotalSalesAmount(estimatedMeterValue)}
                  className="px-2.5 py-1 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-black shadow-sm transition"
                  title="Fill Total Sales from Meter x Price"
                >
                  Apply {formatCurrency(estimatedMeterValue)}
                </button>
              )}
            </div>
          </div>

          {/* Dipstick & Float */}
          <div className="bg-white rounded-2xl border border-purple-200/80 p-4 space-y-3">
            <h3 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
              🪣 Dipstick &amp; Cash Float
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">Opening Dip</label>
                <div className="px-3 py-2 bg-slate-100 rounded-xl font-black font-mono text-xs text-slate-700">
                  {(shift.opening_dipstick_reading || 0).toLocaleString()} L
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">Closing Dip (L)</label>
                <input
                  type="number"
                  step="1"
                  value={closingDipstick || ""}
                  onChange={(e) => setClosingDipstick(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 bg-[#f8faff] border border-purple-200 rounded-xl text-xs font-black font-mono text-slate-800 focus:border-purple-500 outline-none"
                  placeholder="Tank liters"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">Open Float</label>
                <div className="px-3 py-2 bg-slate-100 rounded-xl font-black font-mono text-xs text-slate-700">
                  KES {(shift.opening_cash_float || 0).toLocaleString()}
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">Closing Float</label>
                <input
                  type="number"
                  step="1"
                  value={closingCashFloat || ""}
                  onChange={(e) => setClosingCashFloat(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 bg-[#f8faff] border border-teal-200 rounded-xl text-xs font-black font-mono text-slate-800 focus:border-teal-500 outline-none"
                  placeholder="KES float"
                />
              </div>
            </div>

            {closingDipstick > 0 && shift.opening_dipstick_reading && shift.opening_dipstick_reading > 0 && (() => {
              const dipDrop = (shift.opening_dipstick_reading || 0) - closingDipstick
              const tankVariance = dipDrop - totalLiters
              const absVar = Math.abs(tankVariance)
              const varTone = absVar < 5 ? "emerald" : absVar < 20 ? "amber" : "rose"
              return (
                <div className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="font-bold text-purple-700">Dip Drop: {dipDrop.toFixed(0)} L</span>
                  <span
                    className={`font-black px-2 py-0.5 rounded-full ${
                      varTone === "emerald"
                        ? "bg-emerald-100 text-emerald-700"
                        : varTone === "amber"
                          ? "bg-amber-100 text-amber-700"
                          : "bg-rose-100 text-rose-700"
                    }`}
                  >
                    Tank Var: {tankVariance >= 0 ? "+" : ""}
                    {tankVariance.toFixed(1)} L
                  </span>
                </div>
              )
            })()}
          </div>
        </div>

        {/* Financial Reconciliation */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
              <DollarSign className="w-4 h-4 text-emerald-600" /> Financial Sales &amp; Cash Handover
            </h3>
            {effectivePrice > 0 && (
              <span className="text-[10px] font-bold text-slate-500">
                Rate: <strong className="text-slate-800">{formatExactPrice(effectivePrice)}/L</strong>
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider text-emerald-700 mb-1">
                Total Pump Sales Amount (KES) *
              </label>
              <input
                type="number"
                step="0.01"
                value={totalSalesAmount || ""}
                onChange={(e) => setTotalSalesAmount(parseFloat(e.target.value) || 0)}
                placeholder="Enter total pump revenue"
                className="w-full px-4 py-2.5 border-2 border-emerald-200 rounded-xl focus:border-emerald-500 outline-none text-base font-black font-mono text-emerald-700 bg-emerald-50/40"
              />
            </div>

            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider text-rose-700 mb-1">
                Shift Expenses Deducted (KES)
              </label>
              <input
                type="number"
                step="0.01"
                value={shiftExpenses || ""}
                onChange={(e) => setShiftExpenses(parseFloat(e.target.value) || 0)}
                placeholder="0"
                className="w-full px-4 py-2.5 border border-rose-200 rounded-xl focus:border-rose-400 outline-none text-base font-black font-mono text-rose-800 bg-rose-50/30"
              />
            </div>
          </div>

          {loadingSales ? (
            <div className="flex items-center justify-center py-3 text-xs font-semibold text-slate-500">
              <Loader2 className="w-4 h-4 text-blue-500 animate-spin mr-2" /> Syncing linked M-Pesa &amp; Credit records...
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="flex items-center justify-between p-3 bg-emerald-50/90 rounded-xl border border-emerald-200/80">
                <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                  <Smartphone size={14} /> M-Pesa
                </span>
                <span className="text-xs font-black text-emerald-800 font-mono">{formatCurrency(mpesaSales)}</span>
              </div>
              <div className="flex items-center justify-between p-3 bg-purple-50/90 rounded-xl border border-purple-200/80">
                <span className="flex items-center gap-1.5 text-xs font-bold text-purple-700">
                  <CreditCard size={14} /> Credit
                </span>
                <span className="text-xs font-black text-purple-800 font-mono">{formatCurrency(creditSales)}</span>
              </div>
              <div className="flex items-center justify-between p-3 bg-amber-50/90 rounded-xl border border-amber-200/80">
                <span className="flex items-center gap-1.5 text-xs font-bold text-amber-800">
                  <Banknote size={14} /> Expected Cash
                </span>
                <span className="text-xs font-black text-amber-900 font-mono">{formatCurrency(cashSales)}</span>
              </div>
            </div>
          )}

          {/* Cash Collected + Variance Pill */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 items-end">
            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-600 mb-1">
                Actual Cash Collected (KES) *
              </label>
              <input
                type="number"
                step="0.01"
                value={amountReceived}
                onChange={(e) => setAmountReceived(parseFloat(e.target.value) || 0)}
                placeholder="Cash handed over by attendant"
                className="w-full px-4 py-2.5 border border-slate-300 rounded-xl focus:border-blue-500 outline-none text-base font-black font-mono text-slate-900 bg-[#f8faff]"
              />
            </div>

            {amountReceived > 0 ? (
              <div
                className={`p-3 rounded-xl flex items-center justify-between border ${
                  isShortage
                    ? "bg-rose-50 border-rose-200 text-rose-700"
                    : isSurplus
                      ? "bg-blue-50 border-blue-200 text-blue-700"
                      : "bg-emerald-50 border-emerald-200 text-emerald-700"
                }`}
              >
                <span className="flex items-center gap-1.5 text-xs font-black">
                  {isShortage ? (
                    <ArrowDownRight size={15} />
                  ) : isSurplus ? (
                    <ArrowUpRight size={15} />
                  ) : (
                    <CheckCircle size={15} />
                  )}
                  {isShortage ? "Cash Shortage" : isSurplus ? "Cash Surplus" : "Exact Match"}
                </span>
                <span className="text-sm font-black font-mono">
                  {isShortage ? "" : "+"}
                  {formatCurrency(variance)}
                </span>
              </div>
            ) : (
              <p className="text-[11px] text-slate-400 font-medium pb-2">
                Expected Cash = Total Sales − M-Pesa − Credit − Expenses
              </p>
            )}
          </div>
        </div>

        {/* Handover Notes */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2">
          <label className="block text-xs font-black text-slate-800 flex items-center gap-1.5">
            <FileText className="w-4 h-4 text-slate-500" /> Handover Notes
          </label>
          <textarea
            value={handoverNotes}
            onChange={(e) => setHandoverNotes(e.target.value)}
            rows={2}
            className="w-full px-3.5 py-2 bg-[#f8faff] border border-slate-200 rounded-xl focus:border-blue-500 outline-none text-xs font-medium resize-none"
            placeholder="Record nozzle observations, voucher justifications, or handover notes..."
          />
        </div>

        {showConfirm && (
          <div className="p-4 bg-rose-50 border-2 border-rose-200 rounded-2xl flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-black text-rose-800">Confirm Final Shift Closure?</p>
              <p className="text-[11px] text-rose-700 mt-0.5">
                This will mark shift #{shift.pump_shift_id} permanently closed and commit {formatCurrency(amountReceived)}{" "}
                collected across {totalLiters.toFixed(1)} L dispensed.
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
            <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="w-3.5 h-3.5" /> Print Slip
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
