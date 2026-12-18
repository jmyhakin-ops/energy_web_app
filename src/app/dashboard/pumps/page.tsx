"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import Link from "next/link"
import {
  Fuel,
  Plus,
  Building2,
  Droplet,
  Eye,
  CheckCircle2,
  XCircle,
  Loader2,
  RefreshCw,
  Save,
  Edit,
  Trash2,
  Search,
  Download,
  Printer,
  LayoutGrid,
  Table2,
  Layers,
  ArrowUpDown,
  TrendingUp,
  ChevronLeft,
  ChevronRight,
  Clock,
  UserCheck,
  Gauge,
  ShieldCheck,
  Sparkles,
  Power,
  ArrowRight,
} from "lucide-react"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { UltraHeroCard } from "@/components/ui/ultra-hero-card"
import { UltraModalShell } from "@/components/ui/ultra-modal-shell"
import { toast } from "@/components/ui/toast"
import { formatCurrency, formatExactPrice, getErrorMessage } from "@/lib/utils"
import { supabase, isSupabaseConfigured } from "@/lib/supabase"
import { formatPumpNozzleName, getNozzleLetter, getNozzlesForPump, saveNozzlesForPump, type PumpNozzleConfig } from "@/lib/pump-nozzles"

// ==================== DOMAIN INTERFACES ====================

interface Pump {
  pump_id: number
  pump_name: string
  is_active: boolean
  station_id: number
  fuel_type_id: number | null
  created_at: string
  station?: {
    station_id: number
    station_name: string
    station_code: string
  }
  fuel_type?: {
    fuel_type_id: number
    fuel_name: string
    color_code: string
    price_per_liter?: number
  }
}

interface Station {
  station_id: number
  station_name: string
  station_code: string
}

interface FuelType {
  fuel_type_id: number
  fuel_name: string
  color_code: string
  price_per_liter?: number
}

interface OpenShiftRow {
  pump_shift_id: number
  pump_id: number
  opening_time: string
  opening_reading: number
  is_closed: boolean
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  attendant?: any
}

interface PumpSaleRow {
  pump_id: number
  liters_sold: number | null
  amount: number
  total_amount: number
  created_at?: string
}

interface PumpTelemetry {
  openShift: OpenShiftRow | null
  attendantName: string | null
  totalRevenue: number
  todayRevenue: number
  totalLiters: number
  txCount: number
}

type StatusFilter = "all" | "active" | "inactive" | "on_shift"
type ViewMode = "both" | "cards" | "grid"
type SortKey = "pump_name" | "station" | "fuel" | "shift" | "liters" | "revenue" | "status"

type PumpNameStyle = "fuel_short" | "fuel_pump"

function getFuelShortLabel(fuel: FuelType | null | undefined, allFuelTypes: FuelType[]): string {
  const raw = (fuel?.fuel_name || "").trim()
  if (!raw) return "Pump"
  const lower = raw.toLowerCase()

  if (lower.includes("diesel") || lower === "ago") {
    const dieselVariants = allFuelTypes.filter((f) => f.fuel_name.toLowerCase().includes("diesel"))
    return dieselVariants.length > 1 ? raw : "Diesel"
  }
  if (lower.includes("petrol") || lower.includes("super") || lower.includes("unleaded") || lower === "pms") {
    const petrolVariants = allFuelTypes.filter((f) => {
      const n = f.fuel_name.toLowerCase()
      return n.includes("petrol") || n.includes("super") || n.includes("unleaded")
    })
    return petrolVariants.length > 1 ? raw : "Petrol"
  }
  if (lower.includes("kerosene") || lower.includes("paraffin") || lower === "dpk") {
    return "Kerosene"
  }
  if (lower.includes("lpg") || lower.includes("gas")) {
    return "LPG"
  }
  return raw
}

function formatFuelPumpName(label: string, num: number, style: PumpNameStyle = "fuel_short"): string {
  const safeLabel = (label || "Pump").trim()
  if (safeLabel === "Pump") return `Pump ${num}`
  return style === "fuel_pump" ? `${safeLabel} Pump ${num}` : `${safeLabel} ${num}`
}

function getNextFuelPumpNumber(
  allPumps: Pump[],
  stationId: number,
  fuelTypeId: number | null,
  fuelLabel: string,
  excludePumpId?: number
): number {
  const stationFuelPumps = allPumps.filter(
    (p) =>
      p.station_id === stationId &&
      (fuelTypeId ? p.fuel_type_id === fuelTypeId : true) &&
      p.pump_id !== excludePumpId
  )
  const escapedLabel = fuelLabel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  const fuelNumberRegex = new RegExp(`^${escapedLabel}(?:\\s+Pump)?\\s+(\\d+)$`, "i")

  const maxNamedNum = stationFuelPumps.reduce((max, p) => {
    const name = (p.pump_name || "").trim()
    const fuelMatch = name.match(fuelNumberRegex)
    if (fuelMatch) return Math.max(max, parseInt(fuelMatch[1], 10))
    return max
  }, 0)

  const usedStationNames = new Set(
    allPumps
      .filter((p) => p.station_id === stationId && p.pump_id !== excludePumpId)
      .map((p) => (p.pump_name || "").trim().toLowerCase())
  )

  let candidate = Math.max(stationFuelPumps.length, maxNamedNum) + 1
  while (
    usedStationNames.has(formatFuelPumpName(fuelLabel, candidate, "fuel_short").toLowerCase()) ||
    usedStationNames.has(formatFuelPumpName(fuelLabel, candidate, "fuel_pump").toLowerCase())
  ) {
    candidate += 1
  }
  return candidate
}

function fmtCompact(n: number): string {
  if (n >= 1_000_000) return `KES ${(n / 1_000_000).toFixed(2)}M`
  if (n >= 1_000) return `KES ${(n / 1_000).toFixed(1)}K`
  return `KES ${Math.round(n || 0)}`
}

// ==================== ADD / EDIT PUMP MODAL (ULTRA MODAL SHELL) ====================

function PumpFormModal({
  pump,
  stations,
  fuelTypes,
  allPumps,
  onSave,
  onClose,
}: {
  pump: Pump | null
  stations: Station[]
  fuelTypes: FuelType[]
  allPumps: Pump[]
  onSave: (data: Partial<Pump>, nozzles: PumpNozzleConfig[]) => Promise<void>
  onClose: () => void
}) {
  const isEditing = !!pump
  const [loading, setLoading] = useState(false)
  const defaultStationId = pump?.station_id || stations[0]?.station_id || 0
  const defaultFuelTypeId = pump?.fuel_type_id || fuelTypes[0]?.fuel_type_id || null

  const initialFuel = fuelTypes.find((f) => f.fuel_type_id === defaultFuelTypeId)
  const initialLabel = getFuelShortLabel(initialFuel, fuelTypes)
  const initialStyle: PumpNameStyle =
    pump?.pump_name && /\bpump\s+\d+$/i.test(pump.pump_name) ? "fuel_pump" : "fuel_short"

  const initialNextNum = getNextFuelPumpNumber(
    allPumps,
    defaultStationId,
    defaultFuelTypeId,
    initialLabel,
    pump?.pump_id
  )
  const initialPumpName = isEditing
    ? pump.pump_name
    : formatFuelPumpName(initialLabel, initialNextNum, initialStyle)

  const [nameStyle, setNameStyle] = useState<PumpNameStyle>(initialStyle)
  const [hasCustomName, setHasCustomName] = useState<boolean>(isEditing)
  const [formData, setFormData] = useState({
    pump_name: initialPumpName,
    station_id: defaultStationId,
    fuel_type_id: defaultFuelTypeId,
    is_active: pump?.is_active ?? true,
  })
  const [nozzlesConfig, setNozzlesConfig] = useState<[PumpNozzleConfig, PumpNozzleConfig]>(() =>
    getNozzlesForPump(pump?.pump_id || 0, {
      fuel_type_id: defaultFuelTypeId,
      fuel_name: initialFuel?.fuel_name,
      price_per_liter: initialFuel?.price_per_liter,
      color_code: initialFuel?.color_code,
    })
  )

  const buildSuggestedFor = (
    stationId: number,
    fuelTypeId: number | null,
    style: PumpNameStyle
  ) => {
    const fuelObj = fuelTypes.find((f) => f.fuel_type_id === fuelTypeId)
    const label = getFuelShortLabel(fuelObj, fuelTypes)
    const nextNum = getNextFuelPumpNumber(allPumps, stationId, fuelTypeId, label, pump?.pump_id)
    return {
      label,
      nextNum,
      suggestedName: formatFuelPumpName(label, nextNum, style),
    }
  }

  const { label: currentFuelLabel, nextNum: suggestedNextNum, suggestedName } = buildSuggestedFor(
    formData.station_id,
    formData.fuel_type_id,
    nameStyle
  )

  const handleStationChange = (newStationId: number) => {
    if (!hasCustomName) {
      const { suggestedName: nextAuto } = buildSuggestedFor(
        newStationId,
        formData.fuel_type_id,
        nameStyle
      )
      setFormData({ ...formData, station_id: newStationId, pump_name: nextAuto })
    } else {
      setFormData({ ...formData, station_id: newStationId })
    }
  }

  const handleFuelChange = (newFuelTypeId: number | null) => {
    const newFuelObj = fuelTypes.find((f) => f.fuel_type_id === newFuelTypeId)
    if (!hasCustomName) {
      const { suggestedName: nextAuto } = buildSuggestedFor(
        formData.station_id,
        newFuelTypeId,
        nameStyle
      )
      setFormData({ ...formData, fuel_type_id: newFuelTypeId, pump_name: nextAuto })
    } else {
      setFormData({ ...formData, fuel_type_id: newFuelTypeId })
    }
    setNozzlesConfig(([n1, n2]) => [
      {
        ...n1,
        fuelTypeId: newFuelTypeId,
        fuelName: newFuelObj?.fuel_name || n1.fuelName,
        pricePerLiter: newFuelObj?.price_per_liter ?? n1.pricePerLiter,
        colorCode: newFuelObj?.color_code || n1.colorCode,
      },
      {
        ...n2,
        fuelTypeId: newFuelTypeId,
        fuelName: newFuelObj?.fuel_name || n2.fuelName,
        pricePerLiter: newFuelObj?.price_per_liter ?? n2.pricePerLiter,
        colorCode: newFuelObj?.color_code || n2.colorCode,
      },
    ])
  }

  const handleStyleChange = (nextStyle: PumpNameStyle) => {
    setNameStyle(nextStyle)
    if (!hasCustomName) {
      const { suggestedName: nextAuto } = buildSuggestedFor(
        formData.station_id,
        formData.fuel_type_id,
        nextStyle
      )
      setFormData((prev) => ({ ...prev, pump_name: nextAuto }))
    } else {
      // Preserve number currently typed if any, otherwise use suggested nextNum
      const match = formData.pump_name.trim().match(/(\d+)$/)
      const num = match ? parseInt(match[1], 10) : suggestedNextNum
      setFormData((prev) => ({
        ...prev,
        pump_name: formatFuelPumpName(currentFuelLabel, num, nextStyle),
      }))
    }
  }

  const applyNumberedFuelName = (num: number) => {
    setHasCustomName(false)
    setFormData((prev) => ({
      ...prev,
      pump_name: formatFuelPumpName(currentFuelLabel, num, nameStyle),
    }))
  }

  const sameStationPumps = allPumps.filter(
    (p) => p.station_id === formData.station_id && p.pump_id !== pump?.pump_id
  )
  const sameFuelPumps = sameStationPumps.filter((p) =>
    formData.fuel_type_id ? p.fuel_type_id === formData.fuel_type_id : true
  )
  const takenNumbersForFuel = new Set<number>(
    sameFuelPumps
      .map((p) => {
        const m = (p.pump_name || "").trim().match(/(\d+)\s*$/)
        return m ? parseInt(m[1], 10) : null
      })
      .filter((n): n is number => n !== null)
  )

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanName = formData.pump_name.trim()
    if (!cleanName || !formData.station_id || !formData.fuel_type_id) {
      toast.error("Validation Error", "Pump name, station, and fuel grade are required")
      return
    }
    const duplicate = sameStationPumps.find(
      (p) => (p.pump_name || "").trim().toLowerCase() === cleanName.toLowerCase()
    )
    if (duplicate) {
      toast.error(
        "Duplicate Pump Name",
        `"${cleanName}" already exists at this station. Choose another number (e.g. ${suggestedName}).`
      )
      return
    }
    setLoading(true)
    try {
      await onSave({ ...formData, pump_name: cleanName }, nozzlesConfig)
      onClose()
    } catch (error: unknown) {
      toast.error("Error", getErrorMessage(error, "Failed to save pump"))
    } finally {
      setLoading(false)
    }
  }

  const selectedFuel = fuelTypes.find((f) => f.fuel_type_id === formData.fuel_type_id)

  return (
    <UltraModalShell
      open={true}
      onClose={onClose}
      maxWidth="max-w-lg"
      gradient={
        isEditing
          ? "linear-gradient(135deg, #071b45 0%, #1d4ed8 55%, #0284c7 100%)"
          : "linear-gradient(135deg, #041d29 0%, #059669 55%, #2563eb 100%)"
      }
      icon={<Fuel className="w-5 h-5 text-emerald-300" />}
      title={isEditing ? `Configure ${pump.pump_name}` : "Provision New Dispenser Pump"}
      subtitle={
        isEditing
          ? "Rename nozzle label, update fuel grade allocation & station binding"
          : "Independent numbering per fuel grade (e.g. Diesel 1, 2 · Petrol 1, 2, 3, 4)"
      }
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-[11px] font-bold">
          {formData.pump_name || "New Pump"}
        </span>
      }
      footer={
        <>
          <span className="text-xs text-slate-500 font-medium hidden sm:inline">
            Numbered per fuel grade (Diesel 1..N, Petrol 1..N)
          </span>
          <div className="flex items-center gap-2 ml-auto">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" form="pump-form" variant="aurora" size="sm" loading={loading}>
              <Save className="w-3.5 h-3.5" />
              {isEditing ? "Update Pump" : "Create Pump"}
            </Button>
          </div>
        </>
      }
    >
      <form id="pump-form" onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-4 shadow-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Station Branch *</label>
            <div className="relative">
              <Building2 className="w-4 h-4 text-blue-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <select
                value={formData.station_id}
                onChange={(e) => handleStationChange(parseInt(e.target.value) || 0)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200/90 bg-[#f8fbff] text-sm font-semibold text-slate-800 focus:bg-white focus:border-blue-500 outline-none"
                required
              >
                <option value="">Select a station</option>
                {stations.map((station) => (
                  <option key={station.station_id} value={station.station_id}>
                    {station.station_name} ({station.station_code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Assigned Fuel Grade *</label>
            <div className="relative">
              <Droplet
                className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2"
                style={{ color: selectedFuel?.color_code || "#10B981" }}
              />
              <select
                value={formData.fuel_type_id || ""}
                onChange={(e) => handleFuelChange(parseInt(e.target.value) || null)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200/90 bg-[#f8fbff] text-sm font-semibold text-slate-800 focus:bg-white focus:border-blue-500 outline-none"
                required
              >
                <option value="">Select fuel type</option>
                {fuelTypes.map((ft) => (
                  <option key={ft.fuel_type_id} value={ft.fuel_type_id}>
                    {ft.fuel_name}
                    {ft.price_per_liter ? ` — KES ${ft.price_per_liter}/L` : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="text-xs font-semibold text-slate-600">
                Dispenser Name (Per Fuel Grade) *
              </label>
              <button
                type="button"
                onClick={() => applyNumberedFuelName(suggestedNextNum)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-bold transition"
                title="Apply next sequential number for this fuel type"
              >
                <Sparkles className="w-3 h-3" />
                Auto: {suggestedName}
              </button>
            </div>

            <div className="relative">
              <Gauge className="w-4 h-4 text-blue-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={formData.pump_name}
                onChange={(e) => {
                  setHasCustomName(true)
                  setFormData({ ...formData, pump_name: e.target.value })
                }}
                placeholder={`e.g. ${suggestedName}`}
                className="w-full pl-10 pr-24 py-2.5 rounded-xl border border-slate-200/90 bg-[#f8fbff] text-sm font-bold text-slate-900 focus:bg-white focus:border-blue-500 outline-none"
                required
              />
              <span
                className="absolute right-2.5 top-1/2 -translate-y-1/2 px-2 py-0.5 rounded-md text-[10px] font-bold border"
                style={{
                  backgroundColor: `${selectedFuel?.color_code || "#10B981"}14`,
                  borderColor: `${selectedFuel?.color_code || "#10B981"}40`,
                  color: selectedFuel?.color_code || "#047857",
                }}
              >
                {currentFuelLabel}
              </span>
            </div>

            {/* Naming format & quick number selector */}
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                <button
                  type="button"
                  onClick={() => handleStyleChange("fuel_short")}
                  className={`px-2 py-1 rounded-md text-[11px] font-bold transition ${
                    nameStyle === "fuel_short"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  {currentFuelLabel} {suggestedNextNum}
                </button>
                <button
                  type="button"
                  onClick={() => handleStyleChange("fuel_pump")}
                  className={`px-2 py-1 rounded-md text-[11px] font-bold transition ${
                    nameStyle === "fuel_pump"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  {currentFuelLabel} Pump {suggestedNextNum}
                </button>
              </div>

              <div className="flex items-center gap-1 flex-wrap">
                {[1, 2, 3, 4, 5, 6].map((n) => {
                  const candidate = formatFuelPumpName(currentFuelLabel, n, nameStyle)
                  const isSelected =
                    formData.pump_name.trim().toLowerCase() === candidate.toLowerCase()
                  const isTaken = takenNumbersForFuel.has(n)
                  return (
                    <button
                      key={n}
                      type="button"
                      onClick={() => applyNumberedFuelName(n)}
                      title={isTaken ? `${candidate} already exists for ${currentFuelLabel}` : `Use ${candidate}`}
                      className={`w-7 h-7 rounded-lg text-[11px] font-extrabold border transition ${
                        isSelected
                          ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                          : isTaken
                          ? "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:border-blue-400 hover:bg-blue-50"
                      }`}
                    >
                      #{n}
                    </button>
                  )
                })}
              </div>
            </div>

            {sameFuelPumps.length > 0 ? (
              <p className="text-[11px] text-slate-500 mt-2 leading-relaxed">
                Existing <span className="font-semibold text-slate-700">{currentFuelLabel}</span> pumps at
                this station:{" "}
                <span className="font-semibold text-slate-700">
                  {sameFuelPumps.map((p) => p.pump_name).join(", ")}
                </span>
              </p>
            ) : (
              <p className="text-[11px] text-emerald-600 font-medium mt-2">
                First {currentFuelLabel} pump at this station — starts cleanly at #1 ({suggestedName}).
              </p>
            )}
          </div>

          {/* Dual Nozzles Setup (Each Pump Has 2 Nozzles: Nozzle A & Nozzle B) */}
          <div className="p-3.5 rounded-2xl bg-[#f8fbff] border border-blue-200/80 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                <Gauge className="w-3.5 h-3.5 text-blue-600" /> Dual Dispenser Nozzles (Nozzle A &amp; Nozzle B)
              </span>
              <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-bold">
                Start &amp; Close A/B Split Enabled
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {nozzlesConfig.map((nz, idx) => (
                <div key={nz.nozzleNumber} className="p-2.5 rounded-xl bg-white border border-slate-200 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-bold text-slate-500">
                    <span>{formatPumpNozzleName(formData.pump_name, nz.nozzleNumber, `Nozzle ${getNozzleLetter(nz.nozzleNumber)}`)}</span>
                    <span className="text-blue-700">{nz.fuelName || currentFuelLabel}</span>
                  </div>
                  <input
                    type="text"
                    value={nz.nozzleLabel}
                    onChange={(e) => {
                      const val = e.target.value
                      setNozzlesConfig((prev) => {
                        const copy = [...prev] as [PumpNozzleConfig, PumpNozzleConfig]
                        copy[idx] = { ...copy[idx], nozzleLabel: val }
                        return copy
                      })
                    }}
                    placeholder={`Nozzle ${getNozzleLetter(nz.nozzleNumber)}`}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-[#f8faff] text-xs font-bold text-slate-800 focus:border-blue-500 outline-none"
                  />
                  <select
                    value={nz.fuelTypeId || formData.fuel_type_id || ""}
                    onChange={(e) => {
                      const ftId = parseInt(e.target.value, 10) || null
                      const ftObj = fuelTypes.find((f) => f.fuel_type_id === ftId)
                      setNozzlesConfig((prev) => {
                        const copy = [...prev] as [PumpNozzleConfig, PumpNozzleConfig]
                        copy[idx] = {
                          ...copy[idx],
                          fuelTypeId: ftId,
                          fuelName: ftObj?.fuel_name || copy[idx].fuelName,
                          pricePerLiter: ftObj?.price_per_liter ?? copy[idx].pricePerLiter,
                          colorCode: ftObj?.color_code || copy[idx].colorCode,
                        }
                        return copy
                      })
                    }}
                    className="w-full px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 outline-none"
                  >
                    {fuelTypes.map((ft) => (
                      <option key={ft.fuel_type_id} value={ft.fuel_type_id}>
                        {ft.fuel_name} {ft.price_per_liter ? `(KES ${ft.price_per_liter}/L)` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Active Hardware Switch Card */}
        <div
          className={`p-4 rounded-2xl border transition flex items-center justify-between ${
            formData.is_active
              ? "bg-emerald-50/70 border-emerald-200"
              : "bg-white border-slate-200"
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                formData.is_active ? "bg-emerald-100 text-emerald-600" : "bg-slate-100 text-slate-500"
              }`}
            >
              <Power className="w-5 h-5" />
            </div>
            <div>
              <p className="font-bold text-sm text-slate-900">Dispenser Active State</p>
              <p className="text-xs text-slate-500">Allow attendants to open shifts &amp; record sales on this pump</p>
            </div>
          </div>
          <label className="relative inline-flex items-center cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={formData.is_active}
              onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
              className="sr-only peer"
            />
            <div className="w-12 h-6 bg-slate-300 peer-focus:ring-2 peer-focus:ring-emerald-300 rounded-full peer peer-checked:bg-emerald-500 after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-6" />
          </label>
        </div>
      </form>
    </UltraModalShell>
  )
}

// ==================== PUMP INSPECTOR MODAL (ULTRA MODAL SHELL) ====================

function ViewPumpModal({
  pump,
  telemetry,
  onEdit,
  onClose,
}: {
  pump: Pump
  telemetry: PumpTelemetry
  onEdit: () => void
  onClose: () => void
}) {
  const fuelColor = pump.fuel_type?.color_code || "#10B981"
  const pricePerL = pump.fuel_type?.price_per_liter || 0

  return (
    <UltraModalShell
      open={true}
      onClose={onClose}
      maxWidth="max-w-2xl"
      gradient="linear-gradient(135deg, #041d29 0%, #071b45 55%, #1d4ed8 100%)"
      icon={<Fuel className="w-5 h-5 text-emerald-300" />}
      title={`${pump.pump_name} · ${pump.station?.station_name || "Station"}`}
      subtitle={`Fuel Line: ${pump.fuel_type?.fuel_name || "Unassigned"} · Hardware ID #${pump.pump_id}`}
      badge={
        <span
          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
            pump.is_active
              ? "bg-emerald-400/20 text-emerald-200 border-emerald-300/40"
              : "bg-rose-400/20 text-rose-200 border-rose-300/40"
          }`}
        >
          {pump.is_active ? "ACTIVE" : "INACTIVE"}
        </span>
      }
      footer={
        <>
          <Link
            href="/dashboard/shifts"
            className="text-xs font-bold text-blue-600 hover:underline inline-flex items-center gap-1"
          >
            Manage Shifts <ArrowRight className="w-3 h-3" />
          </Link>
          <div className="flex items-center gap-2 ml-auto">
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="w-3.5 h-3.5" /> Print
            </Button>
            <Button variant="aurora" size="sm" onClick={onEdit}>
              <Edit className="w-3.5 h-3.5" /> Edit Pump
            </Button>
            <Button variant="outline" size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
        </>
      }
    >
      <div className="p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-2xl bg-blue-50 border border-blue-100">
            <p className="text-[10px] font-bold uppercase text-blue-600">Fuel Rate</p>
            <p className="text-base font-black text-blue-900 mt-0.5">
              {pricePerL > 0 ? `${formatExactPrice(pricePerL)}/L` : "—"}
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-100">
            <p className="text-[10px] font-bold uppercase text-emerald-600">Total Revenue</p>
            <p className="text-base font-black text-emerald-900 mt-0.5">{fmtCompact(telemetry.totalRevenue)}</p>
          </div>
          <div className="p-3.5 rounded-2xl bg-indigo-50 border border-indigo-100">
            <p className="text-[10px] font-bold uppercase text-indigo-600">Litres Sold</p>
            <p className="text-base font-black text-indigo-900 mt-0.5">
              {Math.round(telemetry.totalLiters).toLocaleString()} L
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-100">
            <p className="text-[10px] font-bold uppercase text-amber-700">Today Sales</p>
            <p className="text-base font-black text-amber-900 mt-0.5">{fmtCompact(telemetry.todayRevenue)}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Hardware &amp; Current Shift Binding
            </span>
            <span
              className="px-2.5 py-0.5 rounded-full text-[11px] font-bold"
              style={{ backgroundColor: `${fuelColor}20`, color: fuelColor }}
            >
              {pump.fuel_type?.fuel_name || "No Fuel"}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[#f8fbff] border border-slate-100 space-y-1">
              <p className="font-semibold text-slate-500">Assigned Station</p>
              <p className="font-bold text-slate-900 text-sm">
                {pump.station?.station_name || "Unassigned"}{" "}
                {pump.station?.station_code ? `(${pump.station.station_code})` : ""}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[#f8fbff] border border-slate-100 space-y-1">
              <p className="font-semibold text-slate-500">Live Shift Attendant</p>
              <p className="font-bold text-slate-900 text-sm">
                {telemetry.openShift
                  ? `${telemetry.attendantName || "On Duty"} (Open Meter: ${telemetry.openShift.opening_reading.toLocaleString()})`
                  : "Idle — No Open Shift"}
              </p>
            </div>
          </div>
        </div>
      </div>
    </UltraModalShell>
  )
}

// ==================== ULTRA DISPENSER PUMP CARD ====================

function UltraPumpCard({
  pump,
  telemetry,
  onToggleActive,
  onView,
  onEdit,
  onDelete,
}: {
  pump: Pump
  telemetry: PumpTelemetry
  onToggleActive: () => void
  onView: () => void
  onEdit: () => void
  onDelete: () => void
}) {
  const fuelColor = pump.fuel_type?.color_code || "#10B981"
  const pricePerL = pump.fuel_type?.price_per_liter || 0
  const isDispensing = !!telemetry.openShift

  return (
    <div className="group bg-white/95 backdrop-blur-xl rounded-[22px] border border-white shadow-[0_4px_24px_rgba(20,50,120,0.06),0_1px_3px_rgba(0,0,0,0.03)] hover:shadow-[0_14px_34px_rgba(20,50,120,0.13)] hover:-translate-y-0.5 transition-all duration-200 overflow-hidden flex flex-col justify-between">
      {/* Fuel Grade Colored Ribbon Top */}
      <div className="h-1.5 w-full" style={{ backgroundColor: pump.is_active ? fuelColor : "#94a3b8" }} />

      <div className="p-4 space-y-3.5">
        {/* Card Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center shadow-sm border border-white shrink-0"
              style={{
                background: `linear-gradient(135deg, ${fuelColor}22 0%, ${fuelColor}40 100%)`,
              }}
            >
              <Fuel className="w-5 h-5" style={{ color: fuelColor }} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="font-bold text-sm sm:text-base text-slate-900 truncate">{pump.pump_name}</h3>
                {pump.fuel_type && (
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-bold border"
                    style={{
                      backgroundColor: `${fuelColor}16`,
                      color: fuelColor,
                      borderColor: `${fuelColor}35`,
                    }}
                  >
                    {pump.fuel_type.fuel_name}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 flex items-center gap-1 truncate mt-0.5">
                <Building2 className="w-3 h-3 text-blue-500 shrink-0" />
                {pump.station?.station_name || "Unassigned"}{" "}
                {pump.station?.station_code ? `(${pump.station.station_code})` : ""} · {pump.pump_name} Nozzle A &amp; B
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleActive}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border transition shrink-0 ${
              pump.is_active
                ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                : "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100"
            }`}
            title="Click to toggle pump availability"
          >
            <span className={`w-1.5 h-1.5 rounded-full ${pump.is_active ? "bg-emerald-500" : "bg-rose-500"}`} />
            {pump.is_active ? "Active" : "Inactive"}
          </button>
        </div>

        {/* 3 Telemetry Mini-Cards */}
        <div className="grid grid-cols-3 gap-2">
          <div className="p-2.5 rounded-xl bg-[#f8faff] border border-slate-100 text-center">
            <p className="text-[10px] text-slate-400 font-semibold">Rate / Litre</p>
            <p className="text-xs font-bold text-slate-800 mt-0.5">
              {pricePerL > 0 ? formatExactPrice(pricePerL) : "—"}
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-blue-50/70 border border-blue-100 text-center">
            <p className="text-[10px] text-blue-600 font-semibold">Dispensed</p>
            <p className="text-xs font-bold text-blue-900 mt-0.5 truncate">
              {Math.round(telemetry.totalLiters).toLocaleString()} L
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-100 text-center">
            <p className="text-[10px] text-emerald-700 font-semibold">Revenue</p>
            <p className="text-xs font-bold text-emerald-900 mt-0.5 truncate">
              {fmtCompact(telemetry.totalRevenue)}
            </p>
          </div>
        </div>

        {/* Current Shift Pill + Action Controls */}
        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
          {isDispensing ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
              On Shift: {telemetry.attendantName || "Attendant"}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-500 text-[11px] font-semibold">
              <Clock className="w-3 h-3" /> Nozzle Idle
            </span>
          )}

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onView}
              className="p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
              title="Inspect Telemetry"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onEdit}
              className="p-1.5 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-600 transition"
              title="Edit Pump"
            >
              <Edit className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              className="p-1.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 transition"
              title="Delete Pump"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ==================== MAIN EXECUTIVE PUMPS PAGE ====================

export default function PumpsPage() {
  const [pumps, setPumps] = useState<Pump[]>([])
  const [stations, setStations] = useState<Station[]>([])
  const [fuelTypes, setFuelTypes] = useState<FuelType[]>([])
  const [openShifts, setOpenShifts] = useState<OpenShiftRow[]>([])
  const [sales, setSales] = useState<PumpSaleRow[]>([])

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedStationId, setSelectedStationId] = useState<number | null>(null)
  const [selectedFuelTypeId, setSelectedFuelTypeId] = useState<number | null>(null)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all")
  const [viewMode, setViewMode] = useState<ViewMode>("both")
  const [sortKey, setSortKey] = useState<SortKey>("pump_name")
  const [sortAsc, setSortAsc] = useState(true)
  const [currentPage, setCurrentPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(10)

  const [showFormModal, setShowFormModal] = useState(false)
  const [showViewModal, setShowViewModal] = useState(false)
  const [selectedPump, setSelectedPump] = useState<Pump | null>(null)

  const fetchData = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true)
    else setLoading(true)

    try {
      if (isSupabaseConfigured() && supabase) {
        const [stationsRes, fuelTypesRes, pumpsRes, shiftsRes, salesRes] = await Promise.all([
          supabase.from("stations").select("station_id, station_name, station_code").eq("is_active", true).order("station_name"),
          supabase.from("fuel_types").select("fuel_type_id, fuel_name, color_code, price_per_liter").eq("is_active", true).order("fuel_name"),
          supabase
            .from("pumps")
            .select("*, station:stations(station_id, station_name, station_code), fuel_type:fuel_types(fuel_type_id, fuel_name, color_code, price_per_liter)")
            .order("pump_name"),
          supabase
            .from("pump_shifts")
            .select("pump_shift_id, pump_id, opening_time, opening_reading, is_closed, attendant:users_new(full_name)")
            .eq("is_closed", false),
          supabase.from("sales").select("pump_id, liters_sold, amount, total_amount, created_at"),
        ])

        if (pumpsRes.error) throw pumpsRes.error

        setStations(stationsRes.data || [])
        setFuelTypes(fuelTypesRes.data || [])
        const normalizedPumps = ((pumpsRes.data || []) as Array<
          Pump & {
            station?: Pump["station"] | Array<Pump["station"]>
            fuel_type?: Pump["fuel_type"] | Array<Pump["fuel_type"]>
          }
        >).map((p) => ({
          ...p,
          station: Array.isArray(p.station) ? p.station[0] : p.station,
          fuel_type: Array.isArray(p.fuel_type) ? p.fuel_type[0] : p.fuel_type,
        }))
        setPumps(normalizedPumps)
        setOpenShifts((shiftsRes.data || []) as OpenShiftRow[])
        setSales((salesRes.data || []) as PumpSaleRow[])
      } else {
        toast.error("Database not configured", "Please configure Supabase")
        setPumps([])
      }
    } catch (error) {
      console.error("Error fetching pumps data:", error)
      toast.error("Error", "Failed to load pumps data")
      setPumps([])
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    fetchData(false)
  }, [fetchData])

  const handleSavePump = async (data: Partial<Pump>, nozzles: PumpNozzleConfig[]) => {
    if (!supabase) throw new Error("Database not configured")

    if (selectedPump) {
      const { error } = await supabase.from("pumps").update(data).eq("pump_id", selectedPump.pump_id)
      if (error) throw error
      saveNozzlesForPump(selectedPump.pump_id, nozzles)
      toast.success("Pump & 2 Nozzles Updated", `${data.pump_name} updated cleanly`)
    } else {
      const { data: createdRow, error } = await supabase
        .from("pumps")
        .insert([data])
        .select("pump_id")
        .single()
      if (error) throw error
      if (createdRow?.pump_id) {
        saveNozzlesForPump(Number(createdRow.pump_id), nozzles)
      }
      toast.success("Pump & 2 Nozzles Created", `${data.pump_name} (${nozzles[0]?.nozzleLabel} & ${nozzles[1]?.nozzleLabel}) added cleanly`)
    }
    fetchData(true)
  }

  const handleDeletePump = async (pump: Pump) => {
    if (!confirm(`Are you sure you want to delete "${pump.pump_name}"?`)) return
    try {
      if (!supabase) throw new Error("Database not configured")
      const { error } = await supabase.from("pumps").delete().eq("pump_id", pump.pump_id)
      if (error) throw error
      toast.success("Pump Deleted", pump.pump_name)
      fetchData(true)
    } catch (error: unknown) {
      toast.error("Error", getErrorMessage(error, "Failed to delete pump"))
    }
  }

  const handleToggleActive = async (pump: Pump) => {
    try {
      if (!supabase) throw new Error("Database not configured")
      const newStatus = !pump.is_active
      const { error } = await supabase
        .from("pumps")
        .update({ is_active: newStatus })
        .eq("pump_id", pump.pump_id)
      if (error) throw error
      toast.success(newStatus ? "Pump Activated" : "Pump Deactivated", pump.pump_name)
      fetchData(true)
    } catch (error: unknown) {
      toast.error("Error", getErrorMessage(error, "Failed to update pump"))
    }
  }

  const telemetryByPump = useMemo(() => {
    const todayStr = new Date().toISOString().split("T")[0]
    const map: Record<number, PumpTelemetry> = {}

    for (const p of pumps) {
      const pid = p.pump_id
      const openShift = openShifts.find((s) => s.pump_id === pid && !s.is_closed) || null
      const attObj = openShift?.attendant
      const attendantName = Array.isArray(attObj)
        ? attObj[0]?.full_name || null
        : attObj?.full_name || null

      const pumpSales = sales.filter((s) => s.pump_id === pid)
      let totalRevenue = 0
      let todayRevenue = 0
      let totalLiters = 0
      for (const s of pumpSales) {
        const amt = s.amount || s.total_amount || 0
        totalRevenue += amt
        totalLiters += s.liters_sold || 0
        if (s.created_at && s.created_at.startsWith(todayStr)) todayRevenue += amt
      }

      map[pid] = {
        openShift,
        attendantName,
        totalRevenue,
        todayRevenue,
        totalLiters,
        txCount: pumpSales.length,
      }
    }
    return map
  }, [pumps, openShifts, sales])

  const metrics = useMemo(() => {
    const total = pumps.length
    const active = pumps.filter((p) => p.is_active).length
    const inactive = total - active
    const onShiftCount = pumps.filter((p) => telemetryByPump[p.pump_id]?.openShift).length
    const totalRevenue = Object.values(telemetryByPump).reduce((acc, t) => acc + t.totalRevenue, 0)
    const totalLiters = Object.values(telemetryByPump).reduce((acc, t) => acc + t.totalLiters, 0)
    return { total, active, inactive, onShiftCount, totalRevenue, totalLiters }
  }, [pumps, telemetryByPump])

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const filtered = pumps.filter((pump) => {
      const tel = telemetryByPump[pump.pump_id]
      const matchesQ =
        !q ||
        pump.pump_name.toLowerCase().includes(q) ||
        (pump.station?.station_name || "").toLowerCase().includes(q) ||
        (pump.station?.station_code || "").toLowerCase().includes(q) ||
        (pump.fuel_type?.fuel_name || "").toLowerCase().includes(q) ||
        (tel?.attendantName || "").toLowerCase().includes(q)

      const matchesStation = !selectedStationId || pump.station_id === selectedStationId
      const matchesFuel = !selectedFuelTypeId || pump.fuel_type_id === selectedFuelTypeId
      const matchesStatus =
        statusFilter === "all"
          ? true
          : statusFilter === "active"
          ? pump.is_active
          : statusFilter === "inactive"
          ? !pump.is_active
          : !!tel?.openShift

      return matchesQ && matchesStation && matchesFuel && matchesStatus
    })

    return [...filtered].sort((a, b) => {
      const ta = telemetryByPump[a.pump_id]
      const tb = telemetryByPump[b.pump_id]
      let cmp = 0
      switch (sortKey) {
        case "station":
          cmp = (a.station?.station_name || "").localeCompare(b.station?.station_name || "")
          break
        case "fuel":
          cmp = (a.fuel_type?.fuel_name || "").localeCompare(b.fuel_type?.fuel_name || "")
          break
        case "shift":
          cmp = Number(!!ta?.openShift) - Number(!!tb?.openShift)
          break
        case "liters":
          cmp = (ta?.totalLiters || 0) - (tb?.totalLiters || 0)
          break
        case "revenue":
          cmp = (ta?.totalRevenue || 0) - (tb?.totalRevenue || 0)
          break
        case "status":
          cmp = Number(a.is_active) - Number(b.is_active)
          break
        default:
          cmp = a.pump_name.localeCompare(b.pump_name, undefined, { numeric: true })
      }
      return sortAsc ? cmp : -cmp
    })
  }, [pumps, searchQuery, selectedStationId, selectedFuelTypeId, statusFilter, telemetryByPump, sortKey, sortAsc])

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / rowsPerPage))
  const paginatedPumps = useMemo(() => {
    const start = (currentPage - 1) * rowsPerPage
    return filteredAndSorted.slice(start, start + rowsPerPage)
  }, [filteredAndSorted, currentPage, rowsPerPage])

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((v) => !v)
    else {
      setSortKey(key)
      setSortAsc(key === "pump_name")
    }
  }

  const handleExportCsv = () => {
    if (filteredAndSorted.length === 0) {
      toast.error("No Data", "No pumps match your current filter")
      return
    }
    const headers = [
      "Pump_ID",
      "Pump_Name",
      "Station",
      "Station_Code",
      "Fuel_Grade",
      "Price_Per_Liter",
      "Hardware_Status",
      "Shift_State",
      "Current_Attendant",
      "Liters_Sold",
      "Revenue_KES",
    ]
    const rows = [
      headers.join(","),
      ...filteredAndSorted.map((p) => {
        const tel = telemetryByPump[p.pump_id]
        return [
          p.pump_id,
          `"${p.pump_name}"`,
          `"${p.station?.station_name || ""}"`,
          `"${p.station?.station_code || ""}"`,
          `"${p.fuel_type?.fuel_name || ""}"`,
          p.fuel_type?.price_per_liter || 0,
          p.is_active ? "ACTIVE" : "INACTIVE",
          tel?.openShift ? "ON_SHIFT" : "IDLE",
          `"${tel?.attendantName || ""}"`,
          (tel?.totalLiters || 0).toFixed(2),
          tel?.totalRevenue || 0,
        ].join(",")
      }),
    ]
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `alpha-energy-pumps-${new Date().toISOString().split("T")[0]}.csv`
    link.click()
    URL.revokeObjectURL(url)
    toast.success("Export Ready", `${filteredAndSorted.length} dispenser lines exported`)
  }

  const emptyTelemetry: PumpTelemetry = {
    openShift: null,
    attendantName: null,
    totalRevenue: 0,
    todayRevenue: 0,
    totalLiters: 0,
    txCount: 0,
  }

  return (
    <DashboardLayout>
      <div className="space-y-4 sm:space-y-5">
        {/* 1. EXECUTIVE FORECOURT DISPENSER COMMAND HEADER */}
        <div className="bg-white/95 backdrop-blur-xl border border-white rounded-[24px] p-4 sm:p-5 shadow-[0_6px_28px_rgba(15,40,90,0.07)] space-y-3.5 no-print">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className="w-12 h-12 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-[0_8px_22px_rgba(16,185,129,0.28)]"
                style={{ background: "linear-gradient(135deg, #041d29 0%, #071b45 48%, #059669 100%)" }}
              >
                <Fuel className="w-6 h-6 text-emerald-300" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                    Pump &amp; Nozzle Command Center
                  </h1>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    {metrics.onShiftCount} On Shift Now
                  </span>
                </div>
                <p className="text-xs text-slate-500 truncate mt-0.5">
                  Configure station dispensers, track fuel line rates, live shift activity &amp; sales throughput
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="bg-[#f1f6fd] p-1 rounded-2xl border border-slate-200/80 flex items-center gap-1">
                {([
                  { id: "both", label: "Split", icon: Layers },
                  { id: "cards", label: "Cards", icon: LayoutGrid },
                  { id: "grid", label: "DataGrid", icon: Table2 },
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
                          ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm"
                          : "text-slate-600 hover:text-slate-900 hover:bg-white/75"
                      }`}
                    >
                      <VIcon className="w-3.5 h-3.5" />
                      <span>{opt.label}</span>
                    </button>
                  )
                })}
              </div>

              <Button variant="outline" size="sm" onClick={handleExportCsv}>
                <Download className="w-3.5 h-3.5 text-slate-600" /> Export
              </Button>
              <Button variant="outline" size="sm" onClick={() => window.print()} className="hidden sm:inline-flex">
                <Printer className="w-3.5 h-3.5 text-slate-600" /> Print
              </Button>
              <Button variant="outline" size="sm" onClick={() => fetchData(true)} loading={refreshing}>
                <RefreshCw className="w-3.5 h-3.5" />
              </Button>
              <Link
                href="/dashboard/tanks"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-800 hover:bg-sky-100 text-xs font-bold transition"
              >
                Underground Tanks
              </Link>
              <Button
                variant="aurora"
                size="sm"
                onClick={() => {
                  setSelectedPump(null)
                  setShowFormModal(true)
                }}
              >
                <Plus className="w-4 h-4" /> Add Pump
              </Button>
            </div>
          </div>

          {/* Filter Bar: Station Pills + Fuel Grade + Status + Search */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 pt-2.5 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-1.5">
              {([
                { id: "all", label: `All (${metrics.total})` },
                { id: "active", label: `Active (${metrics.active})` },
                { id: "inactive", label: `Inactive (${metrics.inactive})` },
                { id: "on_shift", label: `Live On Shift (${metrics.onShiftCount})` },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab.id)
                    setCurrentPage(1)
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition border ${
                    statusFilter === tab.id
                      ? tab.id === "on_shift"
                        ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                        : "bg-slate-900 text-white border-slate-900 shadow-sm"
                      : "bg-[#f8faff] text-slate-600 border-slate-200 hover:border-blue-300"
                  }`}
                >
                  {tab.label}
                </button>
              ))}

              <select
                value={selectedStationId ?? ""}
                onChange={(e) => {
                  setSelectedStationId(e.target.value ? parseInt(e.target.value) : null)
                  setCurrentPage(1)
                }}
                className="px-3 py-1.5 rounded-full text-xs font-semibold bg-[#f5f8fd] text-slate-700 border border-slate-200 outline-none focus:border-blue-400 cursor-pointer"
              >
                <option value="">All Stations</option>
                {stations.map((s) => (
                  <option key={s.station_id} value={s.station_id}>
                    {s.station_name} ({s.station_code})
                  </option>
                ))}
              </select>

              <select
                value={selectedFuelTypeId ?? ""}
                onChange={(e) => {
                  setSelectedFuelTypeId(e.target.value ? parseInt(e.target.value) : null)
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
            </div>

            <div className="relative w-full xl:w-72 flex-shrink-0">
              <Search className="w-4 h-4 text-blue-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setCurrentPage(1)
                }}
                placeholder="Search pump, station, fuel or attendant..."
                className="w-full pl-10 pr-4 py-2 rounded-full border border-slate-200/90 bg-[#f5f8fd] text-xs sm:text-sm font-medium text-slate-800 placeholder-slate-400 focus:bg-white focus:border-blue-400 outline-none transition"
              />
            </div>
          </div>
        </div>

        {/* 2. 4x 3D GLOWING ORB KPI HERO CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <UltraHeroCard
            variant="blue"
            icon={<Fuel className="w-5 h-5" />}
            value={metrics.total}
            label="Total Dispensers"
            badge={`${stations.length} Stations`}
            sublabel="Registered forecourt lines"
            onClick={() => setStatusFilter("all")}
          />
          <UltraHeroCard
            variant="emerald"
            icon={<CheckCircle2 className="w-5 h-5" />}
            value={`${metrics.active} / ${metrics.total}`}
            label="Active Hardware"
            badge={`${metrics.inactive} Inactive`}
            sublabel="Click to view active pumps"
            onClick={() => setStatusFilter("active")}
          />
          <UltraHeroCard
            variant="amber"
            icon={<Clock className="w-5 h-5" />}
            value={metrics.onShiftCount}
            label="Live Shift Dispensers"
            badge="IN OPERATION"
            sublabel="Pumps with open shift"
            onClick={() => setStatusFilter("on_shift")}
          />
          <UltraHeroCard
            variant="purple"
            icon={<TrendingUp className="w-5 h-5" />}
            value={fmtCompact(metrics.totalRevenue)}
            label="Pump Sales Throughput"
            badge={`${Math.round(metrics.totalLiters).toLocaleString()} L`}
            sublabel="Across all dispenser meters"
          />
        </div>

        {/* 3. SUPER-ULTRA DISPENSER CARDS SECTION */}
        {!loading && (viewMode === "both" || viewMode === "cards") && (
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <LayoutGrid className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900">
                    Forecourt Nozzle Cards ({filteredAndSorted.length})
                  </h2>
                  <p className="text-[11px] text-slate-500">Color-coded by fuel grade with live attendant shift binding</p>
                </div>
              </div>
            </div>

            {filteredAndSorted.length === 0 ? (
              <div className="bg-white/90 rounded-[22px] border border-white p-10 text-center shadow-sm">
                <Fuel className="w-10 h-10 mx-auto text-slate-300 mb-3" />
                <p className="text-sm font-bold text-slate-700">No pumps match your filter</p>
                <p className="text-xs text-slate-500 mt-1">Adjust station/status filters or provision a new pump.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {paginatedPumps.map((pump) => (
                  <UltraPumpCard
                    key={pump.pump_id}
                    pump={pump}
                    telemetry={telemetryByPump[pump.pump_id] || emptyTelemetry}
                    onToggleActive={() => handleToggleActive(pump)}
                    onView={() => {
                      setSelectedPump(pump)
                      setShowViewModal(true)
                    }}
                    onEdit={() => {
                      setSelectedPump(pump)
                      setShowFormModal(true)
                    }}
                    onDelete={() => handleDeletePump(pump)}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* 4. SUPER-ULTRA SORTABLE DISPENSER DATAGRID */}
        {(viewMode === "both" || viewMode === "grid") && (
          <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_28px_rgba(15,40,90,0.07)] overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div
                  className="w-9 h-9 rounded-xl text-white flex items-center justify-center shadow-sm"
                  style={{ background: "linear-gradient(135deg, #071b45 0%, #2563eb 100%)" }}
                >
                  <Table2 className="w-4 h-4 text-emerald-300" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">
                    Dispensers Telemetry DataGrid ({filteredAndSorted.length})
                  </h3>
                  <p className="text-xs text-slate-500">Click column headers to sort or toggle hardware status inline</p>
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                <span>Rows:</span>
                <select
                  value={rowsPerPage}
                  onChange={(e) => {
                    setRowsPerPage(Number(e.target.value))
                    setCurrentPage(1)
                  }}
                  className="px-2.5 py-1 rounded-full border border-slate-200 bg-[#f8faff] font-bold text-slate-700 outline-none"
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={100}>All</option>
                </select>
              </div>
            </div>

            {loading ? (
              <div className="flex flex-col items-center justify-center py-16 gap-3">
                <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
                <p className="text-xs font-semibold text-slate-500">Loading pump lines &amp; meters...</p>
              </div>
            ) : paginatedPumps.length === 0 ? (
              <div className="text-center py-14 text-slate-500">
                <Fuel className="w-12 h-12 mx-auto mb-3 text-slate-300" />
                <p className="font-semibold text-sm">
                  {pumps.length === 0 ? "No pumps found. Add your first pump!" : "No pumps match your filter"}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[880px]">
                  <thead
                    className="text-white"
                    style={{ background: "linear-gradient(90deg, #041d29 0%, #071b45 55%, #0f294a 100%)" }}
                  >
                    <tr>
                      <th className="py-3 px-4 text-left text-[10px] font-bold uppercase tracking-wider text-sky-200">
                        <button type="button" onClick={() => handleSort("pump_name")} className="inline-flex items-center gap-1 hover:text-white">
                          Pump Dispenser <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 px-3.5 text-left text-[10px] font-bold uppercase tracking-wider text-sky-200">
                        <button type="button" onClick={() => handleSort("station")} className="inline-flex items-center gap-1 hover:text-white">
                          Station <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 px-3.5 text-left text-[10px] font-bold uppercase tracking-wider text-sky-200">
                        <button type="button" onClick={() => handleSort("fuel")} className="inline-flex items-center gap-1 hover:text-white">
                          Fuel Grade &amp; Price <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 px-3.5 text-left text-[10px] font-bold uppercase tracking-wider text-sky-200">
                        <button type="button" onClick={() => handleSort("shift")} className="inline-flex items-center gap-1 hover:text-white">
                          Shift Attendant <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 px-3.5 text-right text-[10px] font-bold uppercase tracking-wider text-sky-200">
                        <button type="button" onClick={() => handleSort("liters")} className="inline-flex items-center gap-1 hover:text-white">
                          Litres Sold <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 px-3.5 text-right text-[10px] font-bold uppercase tracking-wider text-sky-200">
                        <button type="button" onClick={() => handleSort("revenue")} className="inline-flex items-center gap-1 hover:text-white">
                          Total Revenue <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 px-3.5 text-center text-[10px] font-bold uppercase tracking-wider text-sky-200">
                        <button type="button" onClick={() => handleSort("status")} className="inline-flex items-center gap-1 hover:text-white">
                          Status <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 px-4 text-right text-[10px] font-bold uppercase tracking-wider text-sky-200">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedPumps.map((pump, idx) => {
                      const tel = telemetryByPump[pump.pump_id] || emptyTelemetry
                      const fc = pump.fuel_type?.color_code || "#10B981"
                      const pricePerL = pump.fuel_type?.price_per_liter || 0
                      return (
                        <tr
                          key={pump.pump_id}
                          className={`transition-colors ${
                            idx % 2 === 1 ? "bg-[#fafcff] hover:bg-blue-50/35" : "bg-white hover:bg-blue-50/35"
                          }`}
                        >
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              <div
                                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                                style={{ backgroundColor: `${fc}20` }}
                              >
                                <Fuel className="w-4 h-4" style={{ color: fc }} />
                              </div>
                              <div>
                                <p className="font-bold text-sm text-slate-900">{pump.pump_name}</p>
                                <p className="text-[11px] text-slate-400 font-medium">ID #{pump.pump_id}</p>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-3.5">
                            <div className="flex items-center gap-2">
                              <Building2 className="w-4 h-4 text-blue-600 shrink-0" />
                              <div>
                                <p className="text-xs sm:text-sm font-semibold text-slate-800">
                                  {pump.station?.station_name || "Unassigned"}
                                </p>
                                {pump.station?.station_code && (
                                  <span className="text-[10px] font-bold text-slate-400">
                                    {pump.station.station_code}
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-3.5">
                            {pump.fuel_type ? (
                              <div className="inline-flex flex-col gap-0.5">
                                <span
                                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border w-fit"
                                  style={{
                                    backgroundColor: `${fc}16`,
                                    color: fc,
                                    borderColor: `${fc}35`,
                                  }}
                                >
                                  <Droplet className="w-3 h-3" />
                                  {pump.fuel_type.fuel_name}
                                </span>
                                {pricePerL > 0 && (
                                  <span className="text-[10px] font-semibold text-slate-500 pl-1">
                                    {formatExactPrice(pricePerL)} / L
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400 italic">Not assigned</span>
                            )}
                          </td>

                          <td className="py-3.5 px-3.5">
                            {tel.openShift ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                {tel.attendantName || "On Duty"}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-500 text-xs font-medium">
                                Idle
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-3.5 text-right font-semibold text-xs sm:text-sm text-slate-800">
                            {Math.round(tel.totalLiters).toLocaleString()} L
                          </td>

                          <td className="py-3.5 px-3.5 text-right">
                            <p className="text-xs sm:text-sm font-bold text-slate-900">
                              {formatCurrency(tel.totalRevenue)}
                            </p>
                            <p className="text-[10px] font-semibold text-emerald-600">
                              Today {fmtCompact(tel.todayRevenue)}
                            </p>
                          </td>

                          <td className="py-3.5 px-3.5 text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleActive(pump)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border transition ${
                                pump.is_active
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                                  : "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100"
                              }`}
                            >
                              {pump.is_active ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                              {pump.is_active ? "Active" : "Inactive"}
                            </button>
                          </td>

                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedPump(pump)
                                  setShowViewModal(true)
                                }}
                                className="p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
                                title="Inspect Pump"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedPump(pump)
                                  setShowFormModal(true)
                                }}
                                className="p-2 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-600 transition"
                                title="Edit Pump"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeletePump(pump)}
                                className="p-2 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 transition"
                                title="Delete Pump"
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

            {/* Pill Pagination Bar */}
            {filteredAndSorted.length > 0 && (
              <div className="px-4 sm:px-5 py-3.5 border-t border-slate-100 bg-[#fbfdff] flex flex-wrap items-center justify-between gap-3 no-print">
                <p className="text-xs font-semibold text-slate-500">
                  Page <span className="text-slate-800 font-bold">{currentPage}</span> of{" "}
                  <span className="text-slate-800 font-bold">{totalPages}</span> • Showing{" "}
                  <span className="text-slate-800 font-bold">{paginatedPumps.length}</span> of{" "}
                  <span className="text-slate-800 font-bold">{filteredAndSorted.length}</span> dispensers
                </p>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage <= 1}
                  >
                    <ChevronLeft className="w-3.5 h-3.5" /> Prev
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage >= totalPages}
                  >
                    Next <ChevronRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Super-Ultra Modals */}
      {showFormModal && (
        <PumpFormModal
          pump={selectedPump}
          stations={stations}
          fuelTypes={fuelTypes}
          allPumps={pumps}
          onSave={handleSavePump}
          onClose={() => {
            setShowFormModal(false)
            setSelectedPump(null)
          }}
        />
      )}

      {showViewModal && selectedPump && (
        <ViewPumpModal
          pump={selectedPump}
          telemetry={telemetryByPump[selectedPump.pump_id] || emptyTelemetry}
          onEdit={() => {
            setShowViewModal(false)
            setShowFormModal(true)
          }}
          onClose={() => {
            setShowViewModal(false)
            setSelectedPump(null)
          }}
        />
      )}
    </DashboardLayout>
  )
}
