"use client"

import React, { useState, useEffect } from "react"
import {
  Play,
  Pause,
  Sun,
  Moon,
  Building2,
  Fuel,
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
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { UltraModalShell } from "@/components/ui/ultra-modal-shell"
import { toast } from "@/components/ui/toast"
import { formatCurrency, formatDateTime } from "@/lib/utils"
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
  fuel_type?: { fuel_name: string; color_code: string; price_per_liter: number }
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
 * Start Shift Modal built with UltraModalShell.
 * Auto-suggests previous pump closing reading, detects occupied pumps, and populates fuel retail rate.
 */
export function StartShiftModal({
  stations,
  pumps,
  shifts,
  users,
  pumpShifts,
  selectedStationId,
  onSave,
  onClose,
}: {
  stations: Station[]
  pumps: Pump[]
  shifts: Shift[]
  users: AttendantUser[]
  pumpShifts: PumpShift[]
  selectedStationId: number | null
  onSave: (data: Record<string, unknown>) => Promise<void>
  onClose: () => void
}) {
  const [loading, setLoading] = useState(false)
  const [formData, setFormData] = useState({
    station_id: selectedStationId || stations[0]?.station_id || 0,
    pump_id: 0,
    shift_id: shifts[0]?.shift_id || 0,
    attendant_id: 0,
    opening_reading: 0,
    opening_dipstick_reading: 0,
    opening_cash_float: 0,
    opening_sales_amount: 0,
    fuel_price_per_liter: 0,
  })

  const stationPumps = pumps.filter((p) => p.station_id === formData.station_id)
  const selectedShift = shifts.find((s) => s.shift_id === formData.shift_id)
  const isNightShift = selectedShift?.shift_name?.toLowerCase().includes("night")
  const activePumpIds = new Set(pumpShifts.filter((ps) => !ps.is_closed).map((ps) => ps.pump_id))

  // When a pump is clicked, auto-populate fuel price AND last closed meter reading cleanly
  const handleSelectPump = (pump: Pump) => {
    const lastClosed = pumpShifts.find((ps) => ps.is_closed && ps.pump_id === pump.pump_id)
    setFormData((prev) => ({
      ...prev,
      pump_id: pump.pump_id,
      fuel_price_per_liter: pump.fuel_type?.price_per_liter || prev.fuel_price_per_liter,
      opening_reading:
        lastClosed?.closing_reading && lastClosed.closing_reading > 0
          ? lastClosed.closing_reading
          : prev.opening_reading,
      opening_dipstick_reading:
        lastClosed?.closing_dipstick_reading && lastClosed.closing_dipstick_reading > 0
          ? lastClosed.closing_dipstick_reading
          : prev.opening_dipstick_reading,
    }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.pump_id || !formData.attendant_id) {
      toast.error("Required Fields", "Select both a fuel pump and an attendant")
      return
    }
    if (activePumpIds.has(formData.pump_id)) {
      toast.error("Pump Already Active", "Close the active shift on this pump before starting a new one")
      return
    }
    setLoading(true)
    try {
      await onSave({
        ...formData,
        opening_time: new Date().toISOString(),
        is_closed: false,
        amount_received: 0,
      })
      onClose()
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : "Failed to start shift"
      toast.error("Error", msg)
    }
    setLoading(false)
  }

  return (
    <UltraModalShell
      open={true}
      onClose={onClose}
      maxWidth="max-w-2xl"
      gradient={
        isNightShift
          ? "linear-gradient(135deg, #1e1b4b 0%, #3730a3 55%, #0284c7 100%)"
          : "linear-gradient(135deg, #071b45 0%, #1d4ed8 55%, #059669 100%)"
      }
      icon={isNightShift ? <Moon className="w-5 h-5 text-amber-300" /> : <Sun className="w-5 h-5 text-amber-300" />}
      title="Start New Forecourt Shift"
      subtitle="Assign attendant, verify opening meter & tank dipstick levels"
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-[10px] font-black uppercase tracking-wider">
          {selectedShift?.shift_name || "Select Shift"}
        </span>
      }
      footer={
        <>
          <p className="text-[11px] font-semibold text-slate-500">
            Meter &amp; dip readings auto-suggested from previous shift close when available
          </p>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" form="start-shift-form" loading={loading} variant="aurora" size="sm">
              <Play className="w-3.5 h-3.5" /> Start Shift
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
              const isSelected = formData.shift_id === shift.shift_id
              return (
                <button
                  key={shift.shift_id}
                  type="button"
                  onClick={() => setFormData({ ...formData, shift_id: shift.shift_id })}
                  className={`p-3.5 rounded-2xl border-2 transition-all flex items-center gap-3 text-left ${
                    isSelected
                      ? isNight
                        ? "border-indigo-500 bg-indigo-50/90 shadow-sm"
                        : "border-amber-500 bg-amber-50/90 shadow-sm"
                      : "border-slate-200/80 bg-white hover:border-slate-300"
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                      isSelected ? (isNight ? "bg-indigo-600 text-white" : "bg-amber-500 text-white") : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {isNight ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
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
              value={formData.station_id}
              onChange={(e) => setFormData({ ...formData, station_id: parseInt(e.target.value, 10), pump_id: 0 })}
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
              value={formData.attendant_id}
              onChange={(e) => setFormData({ ...formData, attendant_id: parseInt(e.target.value, 10) || 0 })}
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
          <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-2">
            Fuel Dispenser / Pump *
          </label>
          {stationPumps.length === 0 ? (
            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-2xl text-xs font-bold text-amber-800">
              No active pumps configured for this station
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {stationPumps.map((pump) => {
                const isOccupied = activePumpIds.has(pump.pump_id)
                const isSelected = formData.pump_id === pump.pump_id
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
                        {pump.fuel_type.fuel_name}
                      </p>
                    )}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Readings & Float Panel */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3 shadow-sm">
          <h3 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
            <Gauge className="w-4 h-4 text-blue-600" /> Opening Meter, Dipstick &amp; Float
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-bold text-slate-500 mb-1">📊 Opening Meter Reading</label>
              <input
                type="number"
                step="0.01"
                value={formData.opening_reading}
                onChange={(e) => setFormData({ ...formData, opening_reading: parseFloat(e.target.value) || 0 })}
                className="w-full px-3.5 py-2 bg-[#f8faff] border border-slate-200 rounded-xl text-sm font-black font-mono text-slate-800 focus:border-blue-500 outline-none"
                placeholder="0.00"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 mb-1">🪣 Opening Dipstick (Liters)</label>
              <input
                type="number"
                step="1"
                value={formData.opening_dipstick_reading || ""}
                onChange={(e) =>
                  setFormData({ ...formData, opening_dipstick_reading: parseFloat(e.target.value) || 0 })
                }
                className="w-full px-3.5 py-2 bg-[#f8faff] border border-slate-200 rounded-xl text-sm font-black font-mono text-slate-800 focus:border-blue-500 outline-none"
                placeholder="Tank level in liters"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 mb-1">💰 Opening Cash Float (KES)</label>
              <input
                type="number"
                step="1"
                value={formData.opening_cash_float || ""}
                onChange={(e) => setFormData({ ...formData, opening_cash_float: parseFloat(e.target.value) || 0 })}
                className="w-full px-3.5 py-2 bg-[#f8faff] border border-slate-200 rounded-xl text-sm font-black font-mono text-slate-800 focus:border-blue-500 outline-none"
                placeholder="KES 0"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 mb-1">⛽ Fuel Price / Liter (KES)</label>
              <input
                type="number"
                step="0.01"
                value={formData.fuel_price_per_liter || ""}
                onChange={(e) => setFormData({ ...formData, fuel_price_per_liter: parseFloat(e.target.value) || 0 })}
                className="w-full px-3.5 py-2 bg-[#f8faff] border border-slate-200 rounded-xl text-sm font-black font-mono text-slate-800 focus:border-blue-500 outline-none"
                placeholder="Auto from pump"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 mb-1">
              📱 Opening Sales Amount (Optional Carry-Over)
            </label>
            <input
              type="number"
              step="1"
              value={formData.opening_sales_amount || ""}
              onChange={(e) => setFormData({ ...formData, opening_sales_amount: parseFloat(e.target.value) || 0 })}
              className="w-full px-3.5 py-2 bg-[#f8faff] border border-slate-200 rounded-xl text-sm font-black font-mono text-slate-800 focus:border-blue-500 outline-none"
              placeholder="KES 0"
            />
          </div>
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
        handover_notes: handoverNotes || null,
        is_closed: true,
      })
      onClose()
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : "Failed to close shift"
      toast.error("Error", msg)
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
                Rate: <strong className="text-slate-800">{formatCurrency(effectivePrice)}/L</strong>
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

        {(shift.opening_dipstick_reading || shift.closing_dipstick_reading || shift.handover_notes) && (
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
            {shift.handover_notes && (
              <p className="p-2.5 bg-[#f8faff] rounded-xl border border-slate-100 text-slate-700 italic">
                &ldquo;{shift.handover_notes}&rdquo;
              </p>
            )}
          </div>
        )}
      </div>
    </UltraModalShell>
  )
}
