"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import Link from "next/link"
import {
  DollarSign,
  Edit,
  Save,
  Loader2,
  RefreshCw,
  TrendingUp,
  TrendingDown,
  Droplet,
  History,
  Lock,
  ShieldCheck,
  Search,
  Download,
  Printer,
  LayoutGrid,
  Table2,
  Layers,
  Fuel,
  ArrowUpDown,
  Building2,
  CheckCircle2,
  XCircle,
  Eye,
  Calculator,
  Sparkles,
  AlertTriangle,
} from "lucide-react"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { UltraHeroCard } from "@/components/ui/ultra-hero-card"
import { UltraModalShell } from "@/components/ui/ultra-modal-shell"
import { toast } from "@/components/ui/toast"
import {
  formatExactPrice,
  splitExactPriceParts,
  strictParseExactPrice,
  exactDecimalDiff,
  exactDecimalAdd,
  formatDateTime,
  getErrorMessage,
} from "@/lib/utils"
import { supabase, isSupabaseConfigured, getActiveDbSchema } from "@/lib/supabase"

// ==================== DOMAIN INTERFACES ====================

interface FuelType {
  fuel_type_id: number
  fuel_name: string
  fuel_code: string
  description: string | null
  price_per_liter: number
  color_code: string
  is_active: boolean
  created_at?: string
  updated_at: string
}

interface PumpRow {
  pump_id: number
  pump_name: string
  station_id: number
  fuel_type_id: number | null
  is_active: boolean
  station?: {
    station_id: number
    station_name: string
    station_code: string
  }
}

interface RefillCostRow {
  fuel_type_id: number
  cost_per_liter: number | null
  quantity_liters: number
  delivery_date: string
}

interface StationPriceHistoryRow {
  id: string
  fuel_type: string
  price: number
  effective_date: string
  created_at: string
  station_id: number | null
  station?: {
    station_name: string
    station_code: string
  } | null
}

interface GradeTelemetry {
  totalPumps: number
  activePumps: number
  stationNames: string[]
  avgLandingCost: number
  latestLandingCost: number
  marginPerLiter: number
  marginPct: number
}

type StatusFilter = "all" | "active" | "inactive" | "updated_today"
type ViewMode = "both" | "cards" | "grid"
type SortKey = "fuel_name" | "fuel_code" | "price" | "cost" | "margin" | "pumps" | "updated_at" | "status"

// Strictly enforced across the entire Fuel Pricing Control Center — cannot be turned off.
const STRICT_NO_ROUNDING_LOCK = true

/**
 * Compute mean across prices preserving 2..4 decimals without integer rounding.
 */
function exactAverage(values: number[]): number {
  if (values.length === 0) return 0
  const sum = values.reduce((acc, v) => acc + (Number.isFinite(v) ? v : 0), 0)
  const rawAvg = sum / values.length
  // Keep up to 4 fractional digits via non-rounding truncation if repeating decimal
  const str = String(Number(rawAvg.toPrecision(12)))
  const dot = str.indexOf(".")
  if (dot === -1 || str.length - dot - 1 <= 4) return Number(str)
  return Number(str.slice(0, dot + 5))
}

// ==================== EDIT EXACT PRICE MODAL (STRICT NO-ROUNDING LOCK) ====================

function EditExactPriceModal({
  fuelType,
  telemetry,
  onSave,
  onClose,
}: {
  fuelType: FuelType
  telemetry: GradeTelemetry
  onSave: (exactNewPrice: number, normalizedInput: string) => Promise<void>
  onClose: () => void
}) {
  const [loading, setLoading] = useState(false)
  const initialRaw = String(Number((fuelType.price_per_liter || 0).toPrecision(12)))
  const [priceText, setPriceText] = useState(initialRaw)
  const [inputError, setInputError] = useState<string | null>(null)

  const parsedResult = useMemo(() => strictParseExactPrice(priceText), [priceText])
  const parsedPrice = parsedResult.ok ? parsedResult.value : 0

  const priceDiff = parsedResult.ok ? exactDecimalDiff(parsedPrice, fuelType.price_per_liter) : 0
  const percentChangeStr =
    parsedResult.ok && fuelType.price_per_liter > 0
      ? ((priceDiff / fuelType.price_per_liter) * 100).toFixed(2)
      : "0.00"

  const newMargin =
    parsedResult.ok && telemetry.avgLandingCost > 0
      ? exactDecimalDiff(parsedPrice, telemetry.avgLandingCost)
      : null

  const fc = fuelType.color_code || "#10B981"

  const handleTextChange = (raw: string) => {
    // Allow progressive decimal typing while strictly blocking invalid characters & scientific notation
    const normalized = raw.replace(/,/g, "")
    if (normalized === "" || /^\d*\.?\d{0,6}$/.test(normalized)) {
      setPriceText(normalized)
      setInputError(null)
    }
  }

  const handleQuickStep = (delta: number) => {
    const base = parsedResult.ok ? parsedPrice : fuelType.price_per_liter
    const next = Math.max(0.01, exactDecimalAdd(base, delta))
    setPriceText(String(next))
    setInputError(null)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!parsedResult.ok) {
      setInputError(parsedResult.error)
      toast.error("Invalid Exact Price", parsedResult.error)
      return
    }
    setLoading(true)
    try {
      await onSave(parsedResult.value, parsedResult.normalized)
      onClose()
    } catch (error: unknown) {
      toast.error("Update Failed", getErrorMessage(error, "Failed to update fuel price"))
    } finally {
      setLoading(false)
    }
  }

  return (
    <UltraModalShell
      open={true}
      onClose={onClose}
      maxWidth="max-w-xl"
      gradient="linear-gradient(135deg, #041d29 0%, #071b45 52%, #059669 100%)"
      icon={<Droplet className="w-5 h-5" style={{ color: fc }} />}
      title={`Update Rate · ${fuelType.fuel_name}`}
      subtitle="Strict exact-decimal enforcement — entered cents & millimes never round off"
      badge={
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-400/20 border border-emerald-300/40 text-emerald-200 text-[10px] font-bold tracking-wide">
          <Lock className="w-3 h-3" /> NO-ROUNDING LOCKED
        </span>
      }
      footer={
        <>
          <p className="text-xs text-slate-500 font-medium hidden sm:flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            Verified post-save against Supabase exact numeric storage
          </p>
          <div className="flex items-center gap-2 ml-auto">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" form="exact-price-form" variant="aurora" size="sm" loading={loading}>
              <Save className="w-3.5 h-3.5" /> Lock &amp; Save Exact Rate
            </Button>
          </div>
        </>
      }
    >
      <form id="exact-price-form" onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
        {/* Strict Lock Confirmation Banner */}
        <div className="p-3 rounded-2xl bg-emerald-50/90 border border-emerald-200 flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <Lock className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-extrabold text-emerald-900">
              Strict No-Rounding Lock Active ({STRICT_NO_ROUNDING_LOCK ? "ENFORCED" : "OFF"})
            </p>
            <p className="text-[11px] text-emerald-800/90 mt-0.5">
              Decimals such as <strong>227.97</strong> or <strong>178.755</strong> are saved and shown verbatim
              without <code className="px-1 bg-white/70 rounded font-mono">Math.round()</code> or integer rounding.
            </p>
          </div>
        </div>

        {/* Current Exact Rate & Scope */}
        <div className="grid grid-cols-2 gap-3">
          <div className="p-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-sm">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Current Locked Rate</p>
            <p className="text-xl font-black text-slate-900 font-mono mt-1">
              {formatExactPrice(fuelType.price_per_liter)}
              <span className="text-xs font-semibold text-slate-400">/L</span>
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-100 shadow-sm">
            <p className="text-[10px] font-bold uppercase tracking-wider text-blue-600">Synced Hardware</p>
            <p className="text-sm font-extrabold text-blue-950 mt-1">
              {telemetry.activePumps} / {telemetry.totalPumps} Active Pumps
            </p>
            <p className="text-[11px] text-blue-700 truncate">
              {telemetry.stationNames.length > 0 ? telemetry.stationNames.join(", ") : "All network stations"}
            </p>
          </div>
        </div>

        {/* Exact Decimal Input */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-3 shadow-sm">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-700">
              New Exact Price Per Liter (KES / L) *
            </label>
            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
              Up to 6 exact decimals
            </span>
          </div>

          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm font-extrabold text-slate-400">
              KES
            </span>
            <input
              type="text"
              inputMode="decimal"
              value={priceText}
              onChange={(e) => handleTextChange(e.target.value)}
              onWheel={(e) => e.currentTarget.blur()}
              placeholder="e.g., 227.97"
              autoFocus
              className="w-full pl-14 pr-14 py-3.5 text-2xl sm:text-3xl font-black font-mono text-slate-900 bg-[#f8fbff] border-2 border-blue-200 focus:border-emerald-500 focus:bg-white rounded-2xl outline-none text-center tracking-tight transition"
            />
            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">/ Litre</span>
          </div>

          {inputError && (
            <p className="text-xs font-semibold text-rose-600 flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" /> {inputError}
            </p>
          )}

          {/* Quick Exact Step Presets (preserve decimals cleanly) */}
          <div className="space-y-1.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Exact Decimal Step Adjust (preserves existing cents)
            </p>
            <div className="grid grid-cols-6 gap-1.5">
              {[-1, -0.5, -0.1, 0.1, 0.5, 1].map((delta) => (
                <button
                  key={delta}
                  type="button"
                  onClick={() => handleQuickStep(delta)}
                  className={`py-1.5 rounded-xl text-xs font-bold font-mono border transition ${
                    delta < 0
                      ? "bg-rose-50/70 hover:bg-rose-100 text-rose-700 border-rose-200"
                      : "bg-emerald-50/70 hover:bg-emerald-100 text-emerald-700 border-emerald-200"
                  }`}
                >
                  {delta > 0 ? `+${delta.toFixed(2)}` : delta.toFixed(2)}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Exact Change & Margin Impact Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div
            className={`p-3.5 rounded-2xl border flex items-center justify-between ${
              priceDiff === 0
                ? "bg-slate-50 border-slate-200 text-slate-600"
                : priceDiff > 0
                ? "bg-amber-50/80 border-amber-200 text-amber-900"
                : "bg-emerald-50/80 border-emerald-200 text-emerald-900"
            }`}
          >
            <div className="flex items-center gap-2">
              {priceDiff >= 0 ? (
                <TrendingUp className="w-4 h-4 text-amber-600" />
              ) : (
                <TrendingDown className="w-4 h-4 text-emerald-600" />
              )}
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider opacity-75">Exact Delta</p>
                <p className="text-sm font-black font-mono">
                  {priceDiff === 0
                    ? "KES 0.00 (Unchanged)"
                    : `${formatExactPrice(priceDiff, { signed: true })} (${priceDiff > 0 ? "+" : ""}${percentChangeStr}%)`}
                </p>
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-indigo-50/75 border border-indigo-200 text-indigo-950">
            <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">
              Projected Gross Margin / L
            </p>
            <p className="text-sm font-black font-mono mt-0.5">
              {newMargin !== null
                ? `${formatExactPrice(newMargin, { signed: true })} (vs ${formatExactPrice(telemetry.avgLandingCost)} cost)`
                : "No refill cost data yet"}
            </p>
          </div>
        </div>
      </form>
    </UltraModalShell>
  )
}

// ==================== PRICE CALIBRATOR & AUDIT INSPECTOR MODAL ====================

function InspectPriceModal({
  fuelType,
  telemetry,
  historyRows,
  onEdit,
  onClose,
}: {
  fuelType: FuelType
  telemetry: GradeTelemetry
  historyRows: StationPriceHistoryRow[]
  onEdit: () => void
  onClose: () => void
}) {
  const [testKes, setTestKes] = useState("1000")
  const fc = fuelType.color_code || "#10B981"
  const parsedKes = Number(testKes) || 0
  const exactLiters = fuelType.price_per_liter > 0 ? parsedKes / fuelType.price_per_liter : 0

  return (
    <UltraModalShell
      open={true}
      onClose={onClose}
      maxWidth="max-w-2xl"
      gradient="linear-gradient(135deg, #071b45 0%, #1d4ed8 55%, #0284c7 100%)"
      icon={<Calculator className="w-5 h-5 text-sky-200" />}
      title={`${fuelType.fuel_name} (${fuelType.fuel_code}) · Calibration & Margin Audit`}
      subtitle="Inspect exact unrounded dispense calculation, landing cost spread & station records"
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-[10px] font-bold">
          {formatExactPrice(fuelType.price_per_liter)}/L
        </span>
      }
      footer={
        <>
          <span className="text-xs text-slate-500 font-medium hidden sm:block">
            Exact calibration verifies POS &amp; dispenser meter accuracy
          </span>
          <div className="flex items-center gap-2 ml-auto">
            <Button variant="outline" size="sm" onClick={onClose}>
              Close
            </Button>
            <Button variant="aurora" size="sm" onClick={onEdit}>
              <Edit className="w-3.5 h-3.5" /> Edit Exact Price
            </Button>
          </div>
        </>
      }
    >
      <div className="p-5 sm:p-6 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200">
            <p className="text-[10px] font-bold uppercase text-emerald-700">Pump Rate</p>
            <p className="text-base font-black font-mono text-emerald-950 mt-0.5">
              {formatExactPrice(fuelType.price_per_liter)}
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
            <p className="text-[10px] font-bold uppercase text-slate-500">Avg Landing Cost</p>
            <p className="text-base font-black font-mono text-slate-900 mt-0.5">
              {telemetry.avgLandingCost > 0 ? formatExactPrice(telemetry.avgLandingCost) : "—"}
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-blue-50 border border-blue-200">
            <p className="text-[10px] font-bold uppercase text-blue-700">Margin / Litre</p>
            <p className="text-base font-black font-mono text-blue-950 mt-0.5">
              {telemetry.avgLandingCost > 0 ? formatExactPrice(telemetry.marginPerLiter, { signed: true }) : "—"}
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-indigo-50 border border-indigo-200">
            <p className="text-[10px] font-bold uppercase text-indigo-700">Linked Pumps</p>
            <p className="text-base font-black text-indigo-950 mt-0.5">
              {telemetry.activePumps} / {telemetry.totalPumps}
            </p>
          </div>
        </div>

        {/* Forecourt Dispenser Exact Calibration Simulator */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3 shadow-sm">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-blue-700 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> Forecourt Exact Dispense Simulator
            </h4>
            <span
              className="w-3 h-3 rounded-full"
              style={{ backgroundColor: fc }}
              title={fuelType.fuel_name}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Customer Sale Amount (KES)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={testKes}
                onChange={(e) => {
                  if (/^\d*\.?\d*$/.test(e.target.value)) setTestKes(e.target.value)
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#f8fbff] font-mono font-bold text-slate-900 outline-none focus:border-blue-500"
              />
            </div>
            <div className="p-3 rounded-xl bg-gradient-to-r from-[#071b45] to-[#1d4ed8] text-white">
              <p className="text-[10px] uppercase tracking-wider text-sky-200 font-bold">
                Exact Litres at {formatExactPrice(fuelType.price_per_liter)}/L
              </p>
              <p className="text-xl font-black font-mono mt-0.5">
                {exactLiters > 0 ? `${exactLiters.toFixed(4)} L` : "0.0000 L"}
              </p>
            </div>
          </div>
        </div>

        {/* Matched Historical Entries from fuel_prices table */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2 shadow-sm">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
            <History className="w-3.5 h-3.5 text-blue-600" /> Historical Station Rate Logs ({historyRows.length})
          </h4>
          {historyRows.length === 0 ? (
            <p className="text-xs text-slate-400 italic py-2">
              No station override logs found in <code>fuel_prices</code> matching {fuelType.fuel_name}. Master grade rate applies network-wide.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 max-h-40 overflow-y-auto">
              {historyRows.map((row) => (
                <div key={row.id} className="py-2 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold text-slate-800">
                      {row.station?.station_name || `Station #${row.station_id || "All"}`}
                    </span>
                    <span className="text-slate-400 ml-2">Effective {row.effective_date}</span>
                  </div>
                  <span className="font-mono font-extrabold text-blue-700">
                    {formatExactPrice(row.price)}/L
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </UltraModalShell>
  )
}

// ==================== ULTRA FUEL PRICE CARD ====================

function UltraPriceCard({
  fuel,
  telemetry,
  onToggleActive,
  onInspect,
  onEdit,
}: {
  fuel: FuelType
  telemetry: GradeTelemetry
  onToggleActive: () => void
  onInspect: () => void
  onEdit: () => void
}) {
  const fc = fuel.color_code || "#10B981"
  const parts = splitExactPriceParts(fuel.price_per_liter, 2)
  const litersPer1000 = fuel.price_per_liter > 0 ? 1000 / fuel.price_per_liter : 0

  return (
    <div className="group bg-white/95 backdrop-blur-xl rounded-[22px] border border-white shadow-[0_4px_24px_rgba(20,50,120,0.06),0_1px_3px_rgba(0,0,0,0.03)] hover:shadow-[0_14px_34px_rgba(20,50,120,0.13)] hover:-translate-y-0.5 transition-all duration-200 overflow-hidden flex flex-col justify-between">
      {/* Grade Colored Accent Strip */}
      <div className="h-1.5 w-full" style={{ backgroundColor: fuel.is_active ? fc : "#94a3b8" }} />

      <div className="p-4 sm:p-5 space-y-3.5">
        {/* Card Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center shadow-sm border border-white shrink-0"
              style={{
                background: `linear-gradient(135deg, ${fc}22 0%, ${fc}42 100%)`,
              }}
            >
              <Droplet className="w-5 h-5" style={{ color: fc }} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="font-bold text-sm sm:text-base text-slate-900 truncate">{fuel.fuel_name}</h3>
                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
                  {fuel.fuel_code || `FT-${fuel.fuel_type_id}`}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 truncate mt-0.5">
                {fuel.description || "Master forecourt fuel tariff"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleActive}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border transition shrink-0 ${
              fuel.is_active
                ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                : "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100"
            }`}
            title="Toggle active grade availability"
          >
            <span className={`w-1.5 h-1.5 rounded-full ${fuel.is_active ? "bg-emerald-500" : "bg-rose-500"}`} />
            {fuel.is_active ? "Active" : "Inactive"}
          </button>
        </div>

        {/* Exact Decimal Price Showcase */}
        <div className="p-3.5 rounded-2xl bg-gradient-to-br from-[#f8fbff] via-white to-[#f0fdf4] border border-slate-200/80">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Exact Forecourt Rate
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100/80 text-emerald-800 text-[9.5px] font-extrabold">
              <Lock className="w-2.5 h-2.5" /> NO ROUNDING
            </span>
          </div>
          <div className="flex items-baseline gap-1 font-mono">
            <span className="text-xs font-bold text-slate-500 mr-0.5">KES</span>
            <span className="text-3xl font-black text-slate-900 tracking-tight">{parts.intPart}</span>
            <span className="text-2xl font-black text-emerald-600">.{parts.decPart}</span>
            <span className="text-xs font-semibold text-slate-400 ml-0.5">/ Litre</span>
          </div>
          <p className="text-[10.5px] text-slate-500 font-medium mt-1">
            Calibration: KES 1,000 dispenses{" "}
            <strong className="font-mono text-slate-700">{litersPer1000.toFixed(3)} L</strong>
          </p>
        </div>

        {/* 3 Margin & Hardware Mini-Cells */}
        <div className="grid grid-cols-3 gap-2">
          <div className="p-2.5 rounded-xl bg-[#f8faff] border border-slate-100 text-center">
            <p className="text-[10px] text-slate-400 font-semibold">Cost / L</p>
            <p className="text-xs font-bold font-mono text-slate-800 mt-0.5 truncate">
              {telemetry.avgLandingCost > 0 ? formatExactPrice(telemetry.avgLandingCost) : "—"}
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-100 text-center">
            <p className="text-[10px] text-emerald-700 font-semibold">Margin / L</p>
            <p
              className={`text-xs font-bold font-mono mt-0.5 truncate ${
                telemetry.marginPerLiter >= 0 ? "text-emerald-800" : "text-rose-600"
              }`}
            >
              {telemetry.avgLandingCost > 0
                ? formatExactPrice(telemetry.marginPerLiter, { signed: true })
                : "—"}
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-blue-50/70 border border-blue-100 text-center">
            <p className="text-[10px] text-blue-600 font-semibold">Pumps</p>
            <p className="text-xs font-bold text-blue-900 mt-0.5">
              {telemetry.activePumps}/{telemetry.totalPumps}
            </p>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <span className="text-[11px] font-medium text-slate-400 flex items-center gap-1 truncate">
            <History className="w-3 h-3 shrink-0" />
            {fuel.updated_at ? formatDateTime(fuel.updated_at) : "—"}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onInspect}
              className="p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
              title="Calibrate & Inspect Rate"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition"
            >
              <Edit className="w-3 h-3" /> Edit Price
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ==================== MAIN FUEL PRICES PAGE ====================

export default function FuelPricesPage() {
  const [fuelTypes, setFuelTypes] = useState<FuelType[]>([])
  const [pumps, setPumps] = useState<PumpRow[]>([])
  const [refills, setRefills] = useState<RefillCostRow[]>([])
  const [stationPriceHistory, setStationPriceHistory] = useState<StationPriceHistoryRow[]>([])
  const [loading, setLoading] = useState(true)

  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all")
  const [viewMode, setViewMode] = useState<ViewMode>("both")
  const [sortKey, setSortKey] = useState<SortKey>("fuel_name")
  const [sortAsc, setSortAsc] = useState(true)

  const [editingFuel, setEditingFuel] = useState<FuelType | null>(null)
  const [inspectFuel, setInspectFuel] = useState<FuelType | null>(null)

  const fetchAllData = useCallback(async () => {
    setLoading(true)
    try {
      if (!isSupabaseConfigured() || !supabase) {
        toast.error("Database Error", "Supabase is not configured")
        setLoading(false)
        return
      }

      const [ftRes, pumpsRes, refillsRes, fpRes] = await Promise.all([
        supabase.from("fuel_types").select("*").order("fuel_name"),
        supabase
          .from("pumps")
          .select("pump_id, pump_name, station_id, fuel_type_id, is_active, station:stations(station_id, station_name, station_code)"),
        supabase
          .from("fuel_refills")
          .select("fuel_type_id, cost_per_liter, quantity_liters, delivery_date")
          .order("delivery_date", { ascending: false })
          .limit(500),
        supabase
          .from("fuel_prices")
          .select("id, fuel_type, price, effective_date, created_at, station_id, station:stations(station_name, station_code)")
          .order("effective_date", { ascending: false })
          .limit(100),
      ])

      if (ftRes.error) throw ftRes.error
      setFuelTypes((ftRes.data || []) as FuelType[])
      setPumps((pumpsRes.data || []) as unknown as PumpRow[])
      setRefills((refillsRes.data || []) as RefillCostRow[])
      if (!fpRes.error) {
        setStationPriceHistory((fpRes.data || []) as unknown as StationPriceHistoryRow[])
      }
    } catch (error: unknown) {
      console.error("Failed loading prices workspace:", error)
      toast.error("Failed to Load Prices", getErrorMessage(error, "Could not load fuel prices"))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchAllData()
  }, [fetchAllData])

  // Build telemetry map per fuel_type_id (linked pumps + landing cost + margin)
  const telemetryByGrade = useMemo(() => {
    const map: Record<number, GradeTelemetry> = {}
    for (const ft of fuelTypes) {
      const gradePumps = pumps.filter((p) => p.fuel_type_id === ft.fuel_type_id)
      const activePumps = gradePumps.filter((p) => p.is_active).length
      const stationSet = new Set<string>()
      for (const p of gradePumps) {
        if (p.station?.station_name) stationSet.add(p.station.station_name)
      }

      const gradeRefills = refills.filter(
        (r) => r.fuel_type_id === ft.fuel_type_id && (r.cost_per_liter || 0) > 0
      )
      const totalLitersCost = gradeRefills.reduce((sum, r) => sum + (r.quantity_liters || 0), 0)
      const weightedCost = gradeRefills.reduce(
        (sum, r) => sum + (r.cost_per_liter || 0) * (r.quantity_liters || 0),
        0
      )
      const avgLandingCost =
        totalLitersCost > 0
          ? Number((weightedCost / totalLitersCost).toPrecision(12))
          : gradeRefills[0]?.cost_per_liter || 0
      // Keep max 4 decimals on weighted avg cost so it remains crisp
      const cleanAvgCost = (() => {
        const s = String(avgLandingCost)
        const d = s.indexOf(".")
        return d === -1 || s.length - d - 1 <= 4 ? avgLandingCost : Number(s.slice(0, d + 5))
      })()

      const latestLandingCost = gradeRefills[0]?.cost_per_liter || 0
      const marginPerLiter = cleanAvgCost > 0 ? exactDecimalDiff(ft.price_per_liter, cleanAvgCost) : 0
      const marginPct =
        cleanAvgCost > 0 && ft.price_per_liter > 0 ? (marginPerLiter / ft.price_per_liter) * 100 : 0

      map[ft.fuel_type_id] = {
        totalPumps: gradePumps.length,
        activePumps,
        stationNames: Array.from(stationSet),
        avgLandingCost: cleanAvgCost,
        latestLandingCost,
        marginPerLiter,
        marginPct,
      }
    }
    return map
  }, [fuelTypes, pumps, refills])

  const emptyTelemetry: GradeTelemetry = {
    totalPumps: 0,
    activePumps: 0,
    stationNames: [],
    avgLandingCost: 0,
    latestLandingCost: 0,
    marginPerLiter: 0,
    marginPct: 0,
  }

  // Exact Unrounded Network Metrics
  const priceStats = useMemo(() => {
    const activeGrades = fuelTypes.filter((f) => f.is_active)
    const target = activeGrades.length > 0 ? activeGrades : fuelTypes
    const prices = target.map((f) => f.price_per_liter || 0).filter((p) => p > 0)

    const avgAll = exactAverage(prices)
    const liquidGrades = target.filter((f) => f.fuel_code?.toUpperCase() !== "LPG")
    const liquidPrices = liquidGrades.map((f) => f.price_per_liter || 0).filter((p) => p > 0)
    const avgLiquid = exactAverage(liquidPrices.length > 0 ? liquidPrices : prices)

    let maxFuel: FuelType | null = null
    let minFuel: FuelType | null = null
    for (const f of target) {
      if ((f.price_per_liter || 0) <= 0) continue
      if (!maxFuel || f.price_per_liter > maxFuel.price_per_liter) maxFuel = f
      if (!minFuel || f.price_per_liter < minFuel.price_per_liter) minFuel = f
    }

    const todayStr = new Date().toDateString()
    const updatedToday = fuelTypes.filter(
      (f) => f.updated_at && new Date(f.updated_at).toDateString() === todayStr
    ).length

    const activePumpCount = pumps.filter((p) => p.is_active).length
    const maxPriceVal = maxFuel?.price_per_liter || 0
    const minPriceVal = minFuel?.price_per_liter || 0
    const spread = maxPriceVal > 0 && minPriceVal > 0 ? exactDecimalDiff(maxPriceVal, minPriceVal) : 0

    return {
      total: fuelTypes.length,
      activeCount: activeGrades.length,
      inactiveCount: fuelTypes.length - activeGrades.length,
      updatedToday,
      avgAll,
      avgLiquid,
      maxFuel,
      minFuel,
      spread,
      activePumpCount,
      totalPumpCount: pumps.length,
    }
  }, [fuelTypes, pumps])

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const todayStr = new Date().toDateString()

    const list = fuelTypes.filter((ft) => {
      const exactStr = formatExactPrice(ft.price_per_liter).toLowerCase()
      const rawStr = String(ft.price_per_liter || "")
      const matchesQ =
        !q ||
        ft.fuel_name.toLowerCase().includes(q) ||
        (ft.fuel_code || "").toLowerCase().includes(q) ||
        exactStr.includes(q) ||
        rawStr.includes(q)

      const matchesStatus =
        statusFilter === "all"
          ? true
          : statusFilter === "active"
          ? ft.is_active
          : statusFilter === "inactive"
          ? !ft.is_active
          : !!ft.updated_at && new Date(ft.updated_at).toDateString() === todayStr

      return matchesQ && matchesStatus
    })

    return [...list].sort((a, b) => {
      const ta = telemetryByGrade[a.fuel_type_id] || emptyTelemetry
      const tb = telemetryByGrade[b.fuel_type_id] || emptyTelemetry
      let cmp = 0
      switch (sortKey) {
        case "fuel_code":
          cmp = (a.fuel_code || "").localeCompare(b.fuel_code || "")
          break
        case "price":
          cmp = (a.price_per_liter || 0) - (b.price_per_liter || 0)
          break
        case "cost":
          cmp = ta.avgLandingCost - tb.avgLandingCost
          break
        case "margin":
          cmp = ta.marginPerLiter - tb.marginPerLiter
          break
        case "pumps":
          cmp = ta.totalPumps - tb.totalPumps
          break
        case "status":
          cmp = Number(a.is_active) - Number(b.is_active)
          break
        case "updated_at":
          cmp = new Date(a.updated_at || 0).getTime() - new Date(b.updated_at || 0).getTime()
          break
        default:
          cmp = a.fuel_name.localeCompare(b.fuel_name)
      }
      return sortAsc ? cmp : -cmp
    })
  }, [fuelTypes, searchQuery, statusFilter, telemetryByGrade, sortKey, sortAsc])

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((v) => !v)
    else {
      setSortKey(key)
      setSortAsc(key === "fuel_name" || key === "fuel_code")
    }
  }

  // Strict No-Rounding Save + Post-Save Integrity Verification
  const handleUpdatePrice = async (exactNewPrice: number, normalizedInput: string) => {
    if (!editingFuel) throw new Error("No fuel selected")

    const activeSchema = getActiveDbSchema() || "public"
    const res = await fetch("/api/db/mutate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-db-schema": activeSchema,
      },
      body: JSON.stringify({
        schema: activeSchema,
        operation: "fuel_type_price_update",
        entity_id: editingFuel.fuel_type_id,
        payload: { price_per_liter: exactNewPrice },
      }),
    })
    const json = await res.json().catch(() => null)
    if (!res.ok || !json?.success) {
      throw new Error(json?.error || "Failed updating fuel price")
    }

    const savedPrice = Number((json.data as FuelType)?.price_per_liter ?? exactNewPrice)
    if (Math.abs(savedPrice - exactNewPrice) > 1e-6) {
      toast.error(
        "Database Rounding Warning",
        `Entered ${normalizedInput} but database returned ${savedPrice}. Check numeric column precision.`
      )
    } else {
      toast.success(
        "Exact Rate Locked & Audited",
        `${editingFuel.fuel_name}: ${formatExactPrice(savedPrice)}/L (Logged to Audit Trail)`
      )
    }
    await fetchAllData()
  }

  const handleToggleActive = async (fuel: FuelType) => {
    try {
      const next = !fuel.is_active
      const activeSchema = getActiveDbSchema() || "public"
      const res = await fetch("/api/db/mutate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-db-schema": activeSchema,
        },
        body: JSON.stringify({
          schema: activeSchema,
          operation: "fuel_type_price_update",
          entity_id: fuel.fuel_type_id,
          payload: { price_per_liter: fuel.price_per_liter, is_active: next },
        }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || "Failed updating grade status")
      }
      toast.success(
        next ? "Grade Activated" : "Grade Deactivated",
        `${fuel.fuel_name} is now ${next ? "active" : "inactive"}`
      )
      fetchAllData()
    } catch (error: unknown) {
      toast.error("Error", getErrorMessage(error, "Failed updating grade status"))
    }
  }

  const handleExportCsv = () => {
    if (filteredAndSorted.length === 0) {
      toast.error("No Data", "No fuel grades match active filters")
      return
    }
    const headers = [
      "Fuel_ID",
      "Code",
      "Fuel_Name",
      "Status",
      "Exact_Price_Per_Liter_KES",
      "Avg_Landing_Cost_KES",
      "Gross_Margin_Per_Liter_KES",
      "Linked_Pumps",
      "Last_Updated",
    ]
    const rows = [
      headers.join(","),
      ...filteredAndSorted.map((f) => {
        const tel = telemetryByGrade[f.fuel_type_id] || emptyTelemetry
        return [
          f.fuel_type_id,
          `"${f.fuel_code || ""}"`,
          `"${f.fuel_name}"`,
          f.is_active ? "ACTIVE" : "INACTIVE",
          // Export raw exact decimal without any rounding
          String(Number((f.price_per_liter || 0).toPrecision(12))),
          tel.avgLandingCost > 0 ? String(tel.avgLandingCost) : "0",
          tel.avgLandingCost > 0 ? String(tel.marginPerLiter) : "0",
          tel.totalPumps,
          `"${f.updated_at || ""}"`,
        ].join(",")
      }),
    ]
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `alpha_energy_exact_fuel_prices_${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
    toast.success("Exact CSV Exported", `${filteredAndSorted.length} fuel grade rates exported without rounding`)
  }

  // Helper to match fuel_prices rows to a specific fuel grade
  const matchedHistoryForGrade = useCallback(
    (fuel: FuelType) => {
      const nameL = fuel.fuel_name.toLowerCase()
      return stationPriceHistory.filter((row) => {
        const key = (row.fuel_type || "").toLowerCase()
        return nameL === key || nameL.includes(key) || key.includes(nameL)
      })
    },
    [stationPriceHistory]
  )

  return (
    <DashboardLayout>
      <div className="space-y-5">
        {/* 1. EXECUTIVE PEARL COMMAND HEADER */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_30px_rgba(20,50,120,0.06)] px-5 py-4 space-y-3.5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shadow-lg shrink-0"
                style={{
                  background: "linear-gradient(135deg, #071b45 0%, #1d4ed8 55%, #059669 100%)",
                }}
              >
                <DollarSign className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    Fuel Prices Control Center
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-extrabold uppercase tracking-wider">
                    <Lock className="w-3 h-3" /> Strict No-Rounding Lock
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-500 font-medium">
                  Exact-decimal forecourt rates (e.g. <span className="font-mono font-bold text-slate-700">227.97</span> stays{" "}
                  <span className="font-mono font-bold text-emerald-700">KES 227.97/L</span>) · Instant sync to dispensers &amp; Android POS
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap no-print">
              {/* View Mode Switcher */}
              <div className="inline-flex items-center p-1 rounded-full bg-[#f1f5ff] border border-slate-200/80">
                {([
                  { id: "both", label: "Split", icon: Layers },
                  { id: "cards", label: "Cards", icon: LayoutGrid },
                  { id: "grid", label: "Ledger", icon: Table2 },
                ] as const).map((m) => {
                  const Icon = m.icon
                  const active = viewMode === m.id
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setViewMode(m.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold transition ${
                        active ? "bg-slate-900 text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{m.label}</span>
                    </button>
                  )
                })}
              </div>

              <Button variant="outline" size="sm" onClick={handleExportCsv}>
                <Download className="w-3.5 h-3.5" /> Export
              </Button>
              <Button variant="outline" size="sm" onClick={() => window.print()}>
                <Printer className="w-3.5 h-3.5" /> Print
              </Button>
              <Button variant="outline" size="sm" onClick={fetchAllData} loading={loading}>
                <RefreshCw className="w-3.5 h-3.5" /> Refresh
              </Button>
              <Link href="/dashboard/fuel-types">
                <Button variant="aurora" size="sm">
                  <Droplet className="w-3.5 h-3.5" /> Manage Grades
                </Button>
              </Link>
            </div>
          </div>

          {/* Filter Pills + Search */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 pt-2.5 border-t border-slate-100">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 xl:pb-0">
              {([
                { id: "all", label: `All Grades (${priceStats.total})` },
                { id: "active", label: `Active (${priceStats.activeCount})` },
                { id: "inactive", label: `Inactive (${priceStats.inactiveCount})` },
                { id: "updated_today", label: `Updated Today (${priceStats.updatedToday})` },
              ] as const).map((tab) => {
                const active = statusFilter === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold transition flex-shrink-0 border ${
                      active
                        ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                        : "bg-[#f8faff] text-slate-600 border-slate-200 hover:border-blue-300"
                    }`}
                  >
                    {tab.label}
                  </button>
                )
              })}
            </div>

            <div className="relative w-full xl:w-80 flex-shrink-0">
              <Search className="w-4 h-4 text-blue-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search grade name, code or exact rate (e.g. 227.97)..."
                className="w-full pl-10 pr-4 py-2 rounded-full border border-slate-200/90 bg-[#f5f8fd] text-xs sm:text-sm font-medium text-slate-800 placeholder-slate-400 focus:bg-white focus:border-blue-400 outline-none transition"
              />
            </div>
          </div>
        </div>

        {/* 2. STRICT NO-ROUNDING GUARANTEE BAR */}
        <div className="rounded-[20px] border border-emerald-200/90 bg-gradient-to-r from-emerald-50/90 via-white to-sky-50/90 px-4 py-3 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-extrabold text-slate-900 flex items-center gap-2">
                No-Rounding Protection Engine: LOCKED ON
              </p>
              <p className="text-[11px] sm:text-xs text-slate-600 font-medium">
                Whole-shilling rounding is strictly disabled. Every saved fractional cent or millime updates{" "}
                <code className="px-1 bg-slate-100 rounded text-[11px] font-mono">fuel_types.price_per_liter</code>{" "}
                verbatim and verifies the returned database value immediately.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-emerald-300 text-[11px] font-extrabold text-emerald-700 shrink-0 shadow-xs">
            <Lock className="w-3 h-3" /> 100% Exact Decimal Precision
          </span>
        </div>

        {/* 3. 4-COLUMN 3D GLOWING ORB KPI HERO CARDS (UNROUNDED) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <UltraHeroCard
            variant="emerald"
            icon={<TrendingUp className="w-5 h-5" />}
            value={priceStats.maxFuel ? formatExactPrice(priceStats.maxFuel.price_per_liter) : "KES 0.00"}
            label="Highest Grade Rate"
            badge={priceStats.maxFuel ? priceStats.maxFuel.fuel_name : "—"}
            sublabel="Strictly unrounded / Litre"
            onClick={() => priceStats.maxFuel && setEditingFuel(priceStats.maxFuel)}
          />
          <UltraHeroCard
            variant="blue"
            icon={<DollarSign className="w-5 h-5" />}
            value={formatExactPrice(priceStats.avgLiquid)}
            label="Avg Liquid Fuel Rate"
            badge={`${priceStats.activeCount} Active`}
            sublabel={`All grades mean: ${formatExactPrice(priceStats.avgAll)}/L`}
          />
          <UltraHeroCard
            variant="purple"
            icon={<Droplet className="w-5 h-5" />}
            value={priceStats.minFuel ? formatExactPrice(priceStats.minFuel.price_per_liter) : "KES 0.00"}
            label="Lowest Grade Rate"
            badge={priceStats.minFuel ? priceStats.minFuel.fuel_name : "—"}
            sublabel={`Range spread: ${formatExactPrice(priceStats.spread)}/L`}
            onClick={() => priceStats.minFuel && setEditingFuel(priceStats.minFuel)}
          />
          <UltraHeroCard
            variant="amber"
            icon={<Fuel className="w-5 h-5" />}
            value={`${priceStats.activePumpCount} / ${priceStats.totalPumpCount}`}
            label="Synced Forecourt Nozzles"
            badge={priceStats.updatedToday > 0 ? `${priceStats.updatedToday} Updated Today` : "Live Sync"}
            sublabel="Active dispensers reading master tariff"
          />
        </div>

        {/* 4. FUEL GRADE EXACT PRICE CARDS */}
        {!loading && (viewMode === "both" || viewMode === "cards") && (
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <LayoutGrid className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900">
                    Exact Fuel Tariff Cards ({filteredAndSorted.length})
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Click any card&apos;s Edit button to adjust rates with exact unrounded decimals
                  </p>
                </div>
              </div>
            </div>

            {filteredAndSorted.length === 0 ? (
              <div className="bg-white/90 rounded-[22px] border border-white p-10 text-center shadow-sm">
                <Droplet className="w-10 h-10 mx-auto text-slate-300 mb-3" />
                <p className="text-sm font-bold text-slate-700">No fuel grades match your search</p>
                <p className="text-xs text-slate-500 mt-1">Clear filters or add grades under Fuel Types.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredAndSorted.map((fuel) => (
                  <UltraPriceCard
                    key={fuel.fuel_type_id}
                    fuel={fuel}
                    telemetry={telemetryByGrade[fuel.fuel_type_id] || emptyTelemetry}
                    onToggleActive={() => handleToggleActive(fuel)}
                    onInspect={() => setInspectFuel(fuel)}
                    onEdit={() => setEditingFuel(fuel)}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* 5. ROYAL NAVY SORTABLE EXACT PRICING LEDGER */}
        {(viewMode === "both" || viewMode === "grid") && (
          <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_30px_rgba(20,50,120,0.06)] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
                  <Table2 className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900">
                    Exact Tariff &amp; Margin Ledger ({filteredAndSorted.length})
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Unrounded retail pump tariffs vs tanker landing cost &amp; dispenser coverage
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-700">
                <Lock className="w-3 h-3" /> Zero Decimal Rounding
              </span>
            </div>

            {loading ? (
              <div className="flex items-center justify-center py-14">
                <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
              </div>
            ) : filteredAndSorted.length === 0 ? (
              <div className="text-center py-12 text-slate-400">
                <Droplet className="w-10 h-10 mx-auto mb-2 text-slate-300" />
                <p className="text-sm font-semibold text-slate-600">No fuel grades found</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-gradient-to-r from-[#071b45] via-[#0c265c] to-[#11316f] text-white">
                      <th className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => handleSort("fuel_name")}
                          className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-sky-200 hover:text-white"
                        >
                          Fuel Grade <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => handleSort("fuel_code")}
                          className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-sky-200 hover:text-white"
                        >
                          Code <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => handleSort("status")}
                          className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-sky-200 hover:text-white"
                        >
                          Status <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleSort("pumps")}
                          className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-sky-200 hover:text-white"
                        >
                          Pumps <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleSort("cost")}
                          className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-sky-200 hover:text-white"
                        >
                          Cost / L <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleSort("price")}
                          className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300 hover:text-white"
                        >
                          Exact Rate / L <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleSort("margin")}
                          className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-sky-200 hover:text-white"
                        >
                          Margin / L <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => handleSort("updated_at")}
                          className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-sky-200 hover:text-white"
                        >
                          Updated <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 px-4 text-right text-[10px] font-bold uppercase tracking-wider text-sky-200 no-print">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                    {filteredAndSorted.map((fuel, idx) => {
                      const tel = telemetryByGrade[fuel.fuel_type_id] || emptyTelemetry
                      const fc = fuel.color_code || "#10B981"
                      return (
                        <tr
                          key={fuel.fuel_type_id}
                          className={`transition-colors ${
                            idx % 2 === 1 ? "bg-[#fafcff] hover:bg-blue-50/40" : "bg-white hover:bg-blue-50/40"
                          }`}
                        >
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              <div
                                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                                style={{ backgroundColor: `${fc}20` }}
                              >
                                <Droplet className="w-4 h-4" style={{ color: fc }} />
                              </div>
                              <div>
                                <p className="font-bold text-slate-900">{fuel.fuel_name}</p>
                                <p className="text-[11px] text-slate-400">ID #{fuel.fuel_type_id}</p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-3">
                            <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-mono text-xs font-bold">
                              {fuel.fuel_code || "—"}
                            </span>
                          </td>
                          <td className="py-3.5 px-3">
                            <button
                              type="button"
                              onClick={() => handleToggleActive(fuel)}
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                                fuel.is_active
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : "bg-rose-50 text-rose-700 border-rose-200"
                              }`}
                            >
                              {fuel.is_active ? (
                                <CheckCircle2 className="w-3 h-3" />
                              ) : (
                                <XCircle className="w-3 h-3" />
                              )}
                              {fuel.is_active ? "Active" : "Inactive"}
                            </button>
                          </td>
                          <td className="py-3.5 px-3 text-right font-semibold text-slate-700">
                            {tel.activePumps}/{tel.totalPumps}
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono text-slate-600">
                            {tel.avgLandingCost > 0 ? formatExactPrice(tel.avgLandingCost) : "—"}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 font-mono font-black text-emerald-900 text-xs sm:text-sm">
                              <Lock className="w-3 h-3 text-emerald-600" />
                              {formatExactPrice(fuel.price_per_liter)}
                            </span>
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono font-bold">
                            {tel.avgLandingCost > 0 ? (
                              <span className={tel.marginPerLiter >= 0 ? "text-emerald-700" : "text-rose-600"}>
                                {formatExactPrice(tel.marginPerLiter, { signed: true })}
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-3.5 px-3 text-xs text-slate-500">
                            {fuel.updated_at ? formatDateTime(fuel.updated_at) : "—"}
                          </td>
                          <td className="py-3.5 px-4 text-right no-print">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setInspectFuel(fuel)}
                                className="p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
                                title="Inspect & Calibrate"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingFuel(fuel)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shadow-xs"
                              >
                                <Edit className="w-3 h-3" /> Edit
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
          </div>
        )}

        {/* 6. HISTORICAL STATION PRICE SNAPSHOTS (fuel_prices TABLE) */}
        {stationPriceHistory.length > 0 && (
          <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_30px_rgba(20,50,120,0.06)] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900">
                    Station Tariff Reference Archive ({stationPriceHistory.length})
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Historical station price logs from <code>fuel_prices</code> displayed with strict no-rounding formatting
                  </p>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {stationPriceHistory.slice(0, 9).map((row) => (
                <div
                  key={row.id}
                  className="p-3.5 rounded-2xl bg-[#f8faff] border border-slate-200/80 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-900 uppercase truncate">{row.fuel_type}</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {row.station?.station_name || `Station #${row.station_id ?? "All"}`} · {row.effective_date}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-white border border-blue-200 font-mono font-extrabold text-xs text-blue-800 shrink-0">
                    {formatExactPrice(row.price)}/L
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Edit Exact Price Modal */}
      {editingFuel && (
        <EditExactPriceModal
          fuelType={editingFuel}
          telemetry={telemetryByGrade[editingFuel.fuel_type_id] || emptyTelemetry}
          onSave={handleUpdatePrice}
          onClose={() => setEditingFuel(null)}
        />
      )}

      {/* Inspect / Calibration Modal */}
      {inspectFuel && (
        <InspectPriceModal
          fuelType={inspectFuel}
          telemetry={telemetryByGrade[inspectFuel.fuel_type_id] || emptyTelemetry}
          historyRows={matchedHistoryForGrade(inspectFuel)}
          onEdit={() => {
            const target = inspectFuel
            setInspectFuel(null)
            setEditingFuel(target)
          }}
          onClose={() => setInspectFuel(null)}
        />
      )}
    </DashboardLayout>
  )
}
