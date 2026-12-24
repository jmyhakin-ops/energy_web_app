"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import Link from "next/link"
import {
  Truck,
  Plus,
  Save,
  X,
  Loader2,
  RefreshCw,
  Droplet,
  Building2,
  Calendar,
  TrendingUp,
  Fuel,
  Search,
  DollarSign,
  Activity,
  Package,
  AlertTriangle,
  Download,
  Printer,
  LayoutGrid,
  Table2,
  Layers,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  Trash2,
  Sparkles,
  FileText,
  Gauge,
  CheckCircle2,
  Database,
  GitBranch,
  HandCoins,
  CreditCard,
  Scissors,
} from "lucide-react"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { UltraHeroCard } from "@/components/ui/ultra-hero-card"
import { UltraModalShell } from "@/components/ui/ultra-modal-shell"
import { toast } from "@/components/ui/toast"
import { formatCurrency, formatExactPrice, formatDateTime, getErrorMessage } from "@/lib/utils"
import { computeStartShiftBaseline, DipReadingRow, TankSaleRow } from "@/lib/shift-intelligence"
import {
  type SupplierRecord,
  type SupplierInvoiceRecord,
  type SupplierPaymentRecord,
  type RefillInputRow,
  type EnrichedSupplierAccount,
  type PayableBillItem,
  type CreateSupplierPaymentInput,
  fetchSupplierLedgerState,
  upsertSupplier,
  splitRefillIntoInvoices,
  recordSupplierPayments,
  buildSupplierAccountsLedger,
} from "@/lib/suppliers-ap"
import {
  SupplierFormModal,
  SplitRefillInvoicesModal,
  MakeSupplierPaymentModal,
} from "@/components/suppliers/supplier-modals"
import { printSupplierPaymentVoucherA4 } from "@/lib/suppliers-ap-export"
import {
  UndergroundTank,
  loadUndergroundTanks,
  resolveTankForPump,
  resolveTankForRefill,
  appendTankTagToNotes,
  stripTankTagFromNotes,
} from "@/lib/underground-tanks"
import { getNozzleLetter, getNozzlesForPump } from "@/lib/pump-nozzles"
import { supabase, isSupabaseConfigured } from "@/lib/supabase"

// ==================== DOMAIN INTERFACES ====================

interface Refill {
  refill_id: number
  refill_code: string
  station_id: number
  fuel_type_id: number
  pump_id: number | null
  supplier_name: string | null
  delivery_note_no: string | null
  quantity_liters: number
  cost_per_liter: number | null
  total_cost: number | null
  notes?: string | null
  delivery_date: string
  station?: { station_name: string; station_code?: string } | null
  fuel_type?: { fuel_name: string; color_code: string } | null
}

interface EnrichedRefill extends Refill {
  sold: number
  available: number
  sellingPrice: number
  profitPerLiter: number
  expectedProfit: number
  actualProfit: number
  availPct: number
  pumpName: string | null
  tankId: number | null
  tankCode: string | null
  tankName: string | null
  linkedPumpNames: string[]
}

interface Station {
  station_id: number
  station_name: string
  station_code?: string
}

interface FuelType {
  fuel_type_id: number
  fuel_name: string
  color_code: string
  price_per_liter: number
}

interface Pump {
  pump_id: number
  pump_name: string
  station_id: number
  fuel_type_id: number | null
}

interface FuelPrice {
  fuel_type: string
  price: number
  effective_date: string
  station_id?: number
}

type StockFilter = "all" | "healthy" | "low" | "depleted" | "today"
type ViewMode = "both" | "cards" | "grid"
type SortKey = "delivery_date" | "refill_code" | "station" | "fuel" | "quantity" | "sold" | "available" | "profit" | "cost"

function generateNextRefillCode(refills: Refill[]): string {
  const maxNum = refills.reduce((max, r) => {
    const m = r.refill_code?.match(/^RF-(\d+)$/i)
    return m ? Math.max(max, parseInt(m[1], 10)) : max
  }, 0)
  const nextNum = Math.max(refills.length, maxNum) + 1
  return `RF-${nextNum.toString().padStart(5, "0")}`
}

function fmtCompact(n: number): string {
  if (n >= 1_000_000) return `KES ${(n / 1_000_000).toFixed(2)}M`
  if (n >= 1_000) return `KES ${(n / 1_000).toFixed(1)}K`
  return `KES ${Math.round(n || 0)}`
}

// ==================== ADD DELIVERY MODAL (ULTRA MODAL SHELL) ====================

function AddRefillModal({
  stations,
  pumps,
  fuelTypes,
  tanks,
  registeredSuppliers = [],
  supplierAccounts = [],
  onOpenNewSupplier,
  refillCode,
  getSellingPrice,
  getTankBeforeLiters,
  onSave,
  onClose,
}: {
  stations: Station[]
  pumps: Pump[]
  fuelTypes: FuelType[]
  tanks: UndergroundTank[]
  registeredSuppliers?: string[]
  supplierAccounts?: EnrichedSupplierAccount[]
  onOpenNewSupplier?: () => void
  refillCode: string
  getSellingPrice: (fuelTypeId: number) => number
  getTankBeforeLiters: (stationId: number, fuelTypeId: number, tank?: UndergroundTank | null) => number
  onSave: (
    data: Record<string, unknown>,
    physicalAfterDip?: number | null,
    selectedTank?: UndergroundTank | null
  ) => Promise<void>
  onClose: () => void
}) {
  const [loading, setLoading] = useState(false)
  const [manualSupplierMode, setManualSupplierMode] = useState(false)
  const initialStationId = stations[0]?.station_id || 0
  const initialTanks = tanks.filter((t) => t.stationId === initialStationId && t.isActive)
  const [selectedTankId, setSelectedTankId] = useState<number>(initialTanks[0]?.tankId || 0)
  const [formData, setFormData] = useState({
    refill_code: refillCode,
    station_id: initialStationId,
    pump_id: (initialTanks[0]?.linkedPumpIds[0] || null) as number | null,
    fuel_type_id: initialTanks[0]?.fuelTypeId || fuelTypes[0]?.fuel_type_id || 0,
    supplier_name: "",
    delivery_note_no: "",
    quantity_liters: 0,
    cost_per_liter: 0,
    notes: "",
  })
  const [syncPostDip, setSyncPostDip] = useState(false)
  const [physicalPostDipText, setPhysicalPostDipText] = useState("")

  const stationTanks = tanks.filter((t) => t.stationId === formData.station_id && t.isActive)
  const activeTank = stationTanks.find((t) => t.tankId === selectedTankId) || null
  const tankLinkedPumps = activeTank
    ? pumps.filter((p) => activeTank.linkedPumpIds.includes(p.pump_id))
    : []
  const filteredPumps =
    tankLinkedPumps.length > 0
      ? tankLinkedPumps
      : pumps.filter((p) => p.station_id === formData.station_id)
  const totalCost = formData.quantity_liters * formData.cost_per_liter
  const liveSellPrice = getSellingPrice(formData.fuel_type_id)
  const marginPerLiter = formData.cost_per_liter > 0 ? liveSellPrice - formData.cost_per_liter : 0
  const expectedProfit = formData.quantity_liters * marginPerLiter
  const tankBeforeLiters =
    formData.station_id && formData.fuel_type_id
      ? getTankBeforeLiters(formData.station_id, formData.fuel_type_id, activeTank)
      : 0
  const projectedTankAfter = tankBeforeLiters + (formData.quantity_liters || 0)

  const handleSelectTank = (nextTankId: number) => {
    setSelectedTankId(nextTankId)
    const found = stationTanks.find((t) => t.tankId === nextTankId)
    if (found) {
      setFormData((prev) => ({
        ...prev,
        fuel_type_id: found.fuelTypeId || prev.fuel_type_id,
        pump_id: found.linkedPumpIds[0] || null,
      }))
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.station_id) {
      toast.error("Validation Error", "Please select a station")
      return
    }
    if (!formData.fuel_type_id) {
      toast.error("Validation Error", "Please select a fuel grade")
      return
    }
    if (!formData.quantity_liters || formData.quantity_liters <= 0) {
      toast.error("Validation Error", "Enter a valid quantity in liters (> 0)")
      return
    }

    const physicalDipVal = syncPostDip && physicalPostDipText ? parseFloat(physicalPostDipText) : null
    const taggedNotes = activeTank
      ? appendTankTagToNotes(formData.notes.trim(), activeTank)
      : formData.notes.trim() || null

    setLoading(true)
    try {
      await onSave(
        {
          refill_code: formData.refill_code,
          station_id: formData.station_id,
          pump_id: formData.pump_id || activeTank?.linkedPumpIds[0] || null,
          fuel_type_id: formData.fuel_type_id,
          supplier_name: formData.supplier_name.trim() || null,
          delivery_note_no: formData.delivery_note_no.trim() || null,
          quantity_liters: formData.quantity_liters,
          cost_per_liter: formData.cost_per_liter || 0,
          total_cost: totalCost || 0,
          meter_reading_before: tankBeforeLiters,
          meter_reading_after: projectedTankAfter,
          notes: taggedNotes,
          delivery_date: new Date().toISOString(),
        },
        physicalDipVal,
        activeTank
      )
      onClose()
    } catch (error: unknown) {
      toast.error("Save Failed", getErrorMessage(error, "Failed to record fuel delivery"))
    } finally {
      setLoading(false)
    }
  }

  const inputCls =
    "w-full px-3.5 py-2.5 rounded-xl border border-slate-200/90 bg-[#f8fbff] text-sm font-medium text-slate-800 placeholder-slate-400 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 outline-none transition"

  return (
    <UltraModalShell
      open={true}
      onClose={onClose}
      maxWidth="max-w-2xl"
      gradient="linear-gradient(135deg, #041d29 0%, #059669 52%, #1d4ed8 100%)"
      icon={<Truck className="w-5 h-5 text-emerald-300" />}
      title="Record Tanker Fuel Delivery"
      subtitle="Log underground tank restock, supplier waybill & expected retail margin"
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-[11px] font-bold">
          {refillCode}
        </span>
      }
      footer={
        <>
          <p className="text-xs text-slate-500 font-medium hidden sm:block">
            Updates live station tank availability &amp; margin analytics immediately
          </p>
          <div className="flex items-center gap-2 ml-auto">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" form="refill-form" variant="aurora" size="sm" loading={loading}>
              <Save className="w-3.5 h-3.5" /> Record Delivery
            </Button>
          </div>
        </>
      }
    >
      <form id="refill-form" onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5">
        {/* Destination & Grade */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-4 shadow-sm">
          <div className="flex items-center justify-between gap-2 text-xs font-bold uppercase tracking-wider text-blue-700">
            <span className="inline-flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-emerald-500" /> Destination Underground Tank &amp; Linked Pumps
            </span>
            <Link href="/dashboard/tanks" className="text-[11px] font-bold text-emerald-700 hover:underline normal-case">
              Configure Tanks &rarr;
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Station Branch *</label>
              <select
                value={formData.station_id}
                onChange={(e) => {
                  const nextSt = parseInt(e.target.value, 10)
                  const stTanks = tanks.filter((t) => t.stationId === nextSt && t.isActive)
                  const firstTank = stTanks[0] || null
                  setSelectedTankId(firstTank?.tankId || 0)
                  setFormData({
                    ...formData,
                    station_id: nextSt,
                    fuel_type_id: firstTank?.fuelTypeId || formData.fuel_type_id,
                    pump_id: firstTank?.linkedPumpIds[0] || null,
                  })
                }}
                className={inputCls}
                required
              >
                <option value={0}>Select Station</option>
                {stations.map((s) => (
                  <option key={s.station_id} value={s.station_id}>
                    {s.station_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Target Underground Tank *
              </label>
              <select
                value={selectedTankId || ""}
                onChange={(e) => handleSelectTank(Number(e.target.value || 0))}
                className={inputCls}
              >
                {stationTanks.length === 0 ? (
                  <option value="">No configured tanks — select fuel grade below</option>
                ) : (
                  stationTanks.map((tk) => {
                    const pNames = pumps
                      .filter((px) => tk.linkedPumpIds.includes(px.pump_id))
                      .map((px) => px.pump_name)
                      .join(", ")
                    return (
                      <option key={tk.tankId} value={tk.tankId}>
                        {tk.tankName} ({tk.tankCode}){pNames ? ` · ${pNames}` : ""}
                      </option>
                    )
                  })
                )}
              </select>
            </div>
          </div>

          {activeTank && (
            <div className="p-3 rounded-xl bg-emerald-50/80 border border-emerald-200/90 text-xs space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-black text-emerald-900 inline-flex items-center gap-1.5">
                  <Database className="w-3.5 h-3.5 text-emerald-700" />
                  {activeTank.tankName} ({activeTank.fuelName || "Fuel"}) · Cap {activeTank.capacityLiters.toLocaleString()} L
                </span>
                <span className="px-2 py-0.5 rounded-full bg-white border border-emerald-200 text-[10px] font-bold text-emerald-800">
                  {tankLinkedPumps.length} Linked Pump(s) · {tankLinkedPumps.length * 2} Nozzles
                </span>
              </div>
              {tankLinkedPumps.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {tankLinkedPumps.map((p) => {
                    const nz = getNozzlesForPump(p.pump_id, null)
                    return (
                      <span
                        key={p.pump_id}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-emerald-200 text-[10.5px] font-bold text-slate-800"
                      >
                        <GitBranch className="w-3 h-3 text-blue-600" />
                        {p.pump_name} ({nz.map((n) => `Nozzle ${getNozzleLetter(n.nozzleNumber)}`).join(" & ")})
                      </span>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Primary Linked Pump (Audit Ref)</label>
              <select
                value={formData.pump_id || ""}
                onChange={(e) => {
                  const pumpId = e.target.value ? parseInt(e.target.value, 10) : null
                  const selectedPump = pumps.find((p) => p.pump_id === pumpId)
                  setFormData({
                    ...formData,
                    pump_id: pumpId,
                    fuel_type_id: selectedPump?.fuel_type_id || formData.fuel_type_id,
                  })
                }}
                className={inputCls}
              >
                <option value="">All Linked Tank Pumps</option>
                {filteredPumps.map((p) => (
                  <option key={p.pump_id} value={p.pump_id}>
                    {p.pump_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Fuel Grade *</label>
              <select
                value={formData.fuel_type_id}
                onChange={(e) => setFormData({ ...formData, fuel_type_id: parseInt(e.target.value, 10) })}
                className={inputCls}
                required
              >
                {fuelTypes.map((ft) => (
                  <option key={ft.fuel_type_id} value={ft.fuel_type_id}>
                    {ft.fuel_name} ({formatExactPrice(ft.price_per_liter)}/L)
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Supplier & Volume */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-700">
            <Truck className="w-3.5 h-3.5" /> Supplier Invoice &amp; Volume
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="block text-xs font-semibold text-slate-600">Supplier Name</label>
                {onOpenNewSupplier && (
                  <button
                    type="button"
                    onClick={onOpenNewSupplier}
                    className="text-[11px] font-bold text-blue-600 hover:text-blue-700 hover:underline"
                  >
                    + Register Supplier
                  </button>
                )}
              </div>
              {!manualSupplierMode && registeredSuppliers.length > 0 ? (
                <div className="space-y-1.5">
                  <select
                    value={formData.supplier_name}
                    onChange={(e) => {
                      if (e.target.value === "__custom__") {
                        setManualSupplierMode(true)
                        setFormData({ ...formData, supplier_name: "" })
                      } else {
                        setFormData({ ...formData, supplier_name: e.target.value })
                      }
                    }}
                    className={inputCls}
                  >
                    <option value="">-- Select Registered Supplier --</option>
                    {registeredSuppliers.map((supName) => {
                      const matchedAcc = supplierAccounts.find(
                        (a) => a.supplier.supplier_name.toLowerCase() === supName.toLowerCase()
                      )
                      return (
                        <option key={supName} value={supName}>
                          {supName}
                          {matchedAcc && matchedAcc.outstandingBalance > 0.01
                            ? ` (Bal: ${formatExactPrice(matchedAcc.outstandingBalance)})`
                            : ""}
                        </option>
                      )
                    })}
                    <option value="__custom__">Other / Type New Supplier Name...</option>
                  </select>
                  {formData.supplier_name && (() => {
                    const matched = supplierAccounts.find(
                      (a) => a.supplier.supplier_name.toLowerCase() === formData.supplier_name.toLowerCase()
                    )
                    if (!matched) return null
                    return (
                      <p className="text-[10.5px] text-slate-500 flex flex-wrap items-center gap-2">
                        {matched.supplier.kra_pin && <span>KRA PIN: {matched.supplier.kra_pin}</span>}
                        <span>Terms: {matched.supplier.payment_terms_days || 14}d</span>
                        <span className="font-semibold text-blue-700">
                          Current Bal: {formatExactPrice(matched.outstandingBalance)}
                        </span>
                      </p>
                    )
                  })()}
                </div>
              ) : (
                <div className="space-y-1.5">
                  <input
                    type="text"
                    value={formData.supplier_name}
                    onChange={(e) => setFormData({ ...formData, supplier_name: e.target.value })}
                    placeholder="e.g., TotalEnergies / Rubis / Vivo"
                    className={inputCls}
                  />
                  {registeredSuppliers.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setManualSupplierMode(false)}
                      className="text-[10.5px] font-bold text-slate-500 hover:text-blue-600"
                    >
                      Back to Suppliers Dropdown ({registeredSuppliers.length})
                    </button>
                  )}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Delivery Note / Waybill No.</label>
              <input
                type="text"
                value={formData.delivery_note_no}
                onChange={(e) => setFormData({ ...formData, delivery_note_no: e.target.value })}
                placeholder="e.g., DN-2026-0412"
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Quantity Delivered (Liters) *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={formData.quantity_liters || ""}
                onChange={(e) =>
                  setFormData({ ...formData, quantity_liters: parseFloat(e.target.value) || 0 })
                }
                placeholder="e.g. 10000"
                className={`${inputCls} font-bold text-base`}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Landing Cost per Liter (KES)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={formData.cost_per_liter || ""}
                onChange={(e) =>
                  setFormData({ ...formData, cost_per_liter: parseFloat(e.target.value) || 0 })
                }
                placeholder="e.g. 165.50"
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Delivery Notes</label>
            <input
              type="text"
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              placeholder="Optional driver name, tanker registration, or dip observation"
              className={inputCls}
            />
          </div>

          {/* Seamless Tank Stock Before -> After & Optional Dip Reading Sync */}
          <div className="p-3.5 rounded-2xl bg-[#f4f8ff] border border-blue-200/80 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-700">
                Before Offload Tank: <strong className="font-mono text-blue-700">{tankBeforeLiters.toLocaleString()} L</strong>
              </span>
              <span className="font-bold text-emerald-700">
                Projected After Delivery: <strong className="font-mono">{projectedTankAfter.toLocaleString()} L</strong>
              </span>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1.5 border-t border-blue-100">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncPostDip}
                  onChange={(e) => {
                    setSyncPostDip(e.target.checked)
                    if (e.target.checked && !physicalPostDipText) {
                      setPhysicalPostDipText(String(projectedTankAfter))
                    }
                  }}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                Also record physical post-delivery tank dipstick reading
              </label>
              {syncPostDip && (
                <input
                  type="text"
                  inputMode="decimal"
                  value={physicalPostDipText}
                  onChange={(e) => {
                    if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) setPhysicalPostDipText(e.target.value)
                  }}
                  placeholder="Physical tank L"
                  className="w-full sm:w-40 px-3 py-1.5 rounded-xl border border-emerald-300 bg-white text-xs font-mono font-bold text-slate-900 outline-none focus:border-emerald-500"
                />
              )}
            </div>
          </div>
        </div>

        {/* Live Cost & Margin Calculation Strip */}
        {(formData.quantity_liters > 0 || formData.cost_per_liter > 0) && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-gradient-to-r from-[#eff6ff] via-[#f0fdf4] to-[#fffbeb] p-4 rounded-2xl border border-blue-200/70">
            <div className="text-center">
              <p className="text-[10px] font-semibold text-slate-500 uppercase">Total Invoice</p>
              <p className="text-sm sm:text-base font-extrabold text-blue-800 mt-0.5">{formatCurrency(totalCost)}</p>
            </div>
            <div className="text-center">
              <p className="text-[10px] font-semibold text-slate-500 uppercase">Current Retail/L</p>
              <p className="text-sm sm:text-base font-extrabold text-slate-800 mt-0.5">
                {liveSellPrice > 0 ? formatExactPrice(liveSellPrice) : "—"}
              </p>
            </div>
            <div className="text-center">
              <p className="text-[10px] font-semibold text-slate-500 uppercase">Margin / L</p>
              <p className={`text-sm sm:text-base font-extrabold mt-0.5 ${marginPerLiter >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                {formData.cost_per_liter > 0 && liveSellPrice > 0 ? formatExactPrice(marginPerLiter) : "—"}
              </p>
            </div>
            <div className="text-center">
              <p className="text-[10px] font-semibold text-slate-500 uppercase">Expected Profit</p>
              <p className={`text-sm sm:text-base font-extrabold mt-0.5 ${expectedProfit >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                {formData.cost_per_liter > 0 && liveSellPrice > 0 ? formatCurrency(expectedProfit) : "—"}
              </p>
            </div>
          </div>
        )}
      </form>
    </UltraModalShell>
  )
}

// ==================== INSPECT REFILL MODAL (ULTRA MODAL SHELL) ====================

function ViewRefillModal({
  refill,
  onPay,
  onSplit,
  onDelete,
  onClose,
}: {
  refill: EnrichedRefill
  onPay?: () => void
  onSplit?: () => void
  onDelete: () => void
  onClose: () => void
}) {
  const fc = refill.fuel_type?.color_code || "#3B82F6"

  return (
    <UltraModalShell
      open={true}
      onClose={onClose}
      maxWidth="max-w-2xl"
      gradient="linear-gradient(135deg, #071b45 0%, #1d4ed8 52%, #059669 100%)"
      icon={<Truck className="w-5 h-5 text-emerald-300" />}
      title={`${refill.refill_code} · ${refill.station?.station_name || "Station"}`}
      subtitle={`${refill.fuel_type?.fuel_name || "Fuel"} · Delivered ${formatDateTime(refill.delivery_date)}`}
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-[11px] font-bold">
          {refill.availPct.toFixed(0)}% Remaining
        </span>
      }
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onDelete} className="text-rose-600 border-rose-200 hover:bg-rose-50">
            <Trash2 className="w-3.5 h-3.5" /> Delete Refill
          </Button>
          {onSplit && (
            <Button variant="outline" size="sm" onClick={onSplit} className="text-blue-700 border-blue-200 hover:bg-blue-50">
              <Scissors className="w-3.5 h-3.5 mr-1" /> Split Invoices
            </Button>
          )}
          {onPay && (
            <Button variant="outline" size="sm" onClick={onPay} className="text-emerald-700 border-emerald-200 hover:bg-emerald-50">
              <CreditCard className="w-3.5 h-3.5 mr-1" /> Pay / Cheque
            </Button>
          )}
          <div className="ml-auto">
            <Button variant="aurora" size="sm" onClick={onClose}>
              Done
            </Button>
          </div>
        </>
      }
    >
      <div className="p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-blue-50/80 border border-blue-200/70 p-3.5 text-center">
            <p className="text-[11px] font-semibold text-blue-700">Purchased</p>
            <p className="text-base sm:text-lg font-extrabold text-slate-900 mt-0.5">
              {refill.quantity_liters.toLocaleString()} L
            </p>
          </div>
          <div className="rounded-2xl bg-amber-50/80 border border-amber-200/70 p-3.5 text-center">
            <p className="text-[11px] font-semibold text-amber-800">Sold Since Refill</p>
            <p className="text-base sm:text-lg font-extrabold text-slate-900 mt-0.5">
              {refill.sold.toLocaleString(undefined, { maximumFractionDigits: 1 })} L
            </p>
          </div>
          <div className="rounded-2xl bg-emerald-50/80 border border-emerald-200/70 p-3.5 text-center">
            <p className="text-[11px] font-semibold text-emerald-700">Available</p>
            <p className="text-base sm:text-lg font-extrabold text-slate-900 mt-0.5">
              {refill.available.toLocaleString(undefined, { maximumFractionDigits: 1 })} L
            </p>
          </div>
          <div className="rounded-2xl bg-purple-50/80 border border-purple-200/70 p-3.5 text-center">
            <p className="text-[11px] font-semibold text-purple-700">Exp. Profit</p>
            <p className="text-base sm:text-lg font-extrabold text-slate-900 mt-0.5">
              {formatCurrency(refill.expectedProfit)}
            </p>
          </div>
        </div>

        {/* Depletion Progress */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-slate-600 flex items-center gap-1.5">
              <Gauge className="w-4 h-4 text-blue-600" /> Stock Drawdown Ratio
            </span>
            <span style={{ color: fc }}>{refill.availPct.toFixed(1)}% Available</span>
          </div>
          <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${Math.max(0, Math.min(100, refill.availPct))}%`, backgroundColor: fc }}
            />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 text-xs">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2 shadow-sm">
            <h4 className="font-bold uppercase tracking-wider text-slate-400">Logistics &amp; Origin</h4>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Station</span>
              <span className="font-bold text-slate-800">{refill.station?.station_name || "—"}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Pump Line</span>
              <span className="font-bold text-slate-800">{refill.pumpName || "All Station Tanks"}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Supplier</span>
              <span className="font-bold text-slate-800">{refill.supplier_name || "—"}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-500">Delivery Note</span>
              <span className="font-bold text-slate-800">{refill.delivery_note_no || "—"}</span>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2 shadow-sm">
            <h4 className="font-bold uppercase tracking-wider text-slate-400">Financial Economics</h4>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Landing Cost / L</span>
              <span className="font-bold text-slate-800">
                {refill.cost_per_liter ? formatExactPrice(refill.cost_per_liter) : "—"}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Retail Price / L</span>
              <span className="font-bold text-blue-700">
                {refill.sellingPrice ? formatExactPrice(refill.sellingPrice) : "—"}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Margin / L</span>
              <span className={`font-bold ${refill.profitPerLiter >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                {formatExactPrice(refill.profitPerLiter)}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Total Cost Paid</span>
              <span className="font-bold text-slate-800">{formatCurrency(refill.total_cost || 0)}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-500">Realized Profit (Sold)</span>
              <span className="font-bold text-emerald-700">{formatCurrency(refill.actualProfit)}</span>
            </div>
          </div>
        </div>
      </div>
    </UltraModalShell>
  )
}

// ==================== ULTRA REFILL CARD ====================

function UltraRefillCard({
  refill,
  onView,
  onPay,
  onSplit,
  onDelete,
}: {
  refill: EnrichedRefill
  onView: () => void
  onPay?: () => void
  onSplit?: () => void
  onDelete: () => void
}) {
  const fc = refill.fuel_type?.color_code || "#3B82F6"
  const isLow = refill.availPct <= 30 && refill.availPct > 0
  const isDepleted = refill.available <= 0

  return (
    <div className="group bg-white/95 backdrop-blur-xl rounded-[22px] border border-white shadow-[0_4px_24px_rgba(20,50,120,0.06),0_1px_3px_rgba(0,0,0,0.03)] hover:shadow-[0_14px_36px_rgba(20,50,120,0.13)] hover:-translate-y-0.5 transition-all duration-200 overflow-hidden flex flex-col justify-between">
      <div className="h-1.5 w-full" style={{ backgroundColor: fc }} />

      <div className="p-4 sm:p-5 space-y-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-bold">
                {refill.refill_code}
              </span>
              <span
                className="px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                style={{ backgroundColor: `${fc}1a`, color: fc }}
              >
                {refill.fuel_type?.fuel_name || "Fuel"}
              </span>
            </div>
            <h3 className="font-bold text-sm sm:text-base text-slate-900 mt-1.5 truncate flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-blue-600 shrink-0" />
              {refill.station?.station_name || "Station"}
            </h3>
            <p className="text-xs text-slate-500 truncate mt-0.5">
              {refill.supplier_name || "Supplier N/A"}
              {refill.delivery_note_no ? ` · DN ${refill.delivery_note_no}` : ""}
            </p>
          </div>

          <span
            className={`px-2.5 py-1 rounded-full text-[10px] font-bold border shrink-0 ${
              isDepleted
                ? "bg-slate-100 text-slate-600 border-slate-200"
                : isLow
                ? "bg-rose-50 text-rose-700 border-rose-200"
                : "bg-emerald-50 text-emerald-700 border-emerald-200"
            }`}
          >
            {isDepleted ? "Depleted" : isLow ? "Low Stock" : `${refill.availPct.toFixed(0)}% Avail`}
          </span>
        </div>

        {/* 4 Telemetry Micro Tiles */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="p-2.5 rounded-xl bg-blue-50/70 border border-blue-100 text-center">
            <p className="text-[10px] text-blue-600 font-semibold">Purchased</p>
            <p className="text-xs font-bold text-blue-900 mt-0.5">{refill.quantity_liters.toLocaleString()} L</p>
          </div>
          <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-100 text-center">
            <p className="text-[10px] text-amber-700 font-semibold">Sold</p>
            <p className="text-xs font-bold text-amber-900 mt-0.5">{refill.sold.toFixed(0)} L</p>
          </div>
          <div className="p-2.5 rounded-xl bg-[#f8faff] border border-slate-100 text-center">
            <p className="text-[10px] text-slate-500 font-semibold">Available</p>
            <p className="text-xs font-bold text-slate-900 mt-0.5">{refill.available.toFixed(0)} L</p>
          </div>
          <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-100 text-center">
            <p className="text-[10px] text-emerald-700 font-semibold">Exp. Profit</p>
            <p className="text-xs font-bold text-emerald-900 mt-0.5 truncate">{fmtCompact(refill.expectedProfit)}</p>
          </div>
        </div>

        {/* Depletion Bar */}
        <div className="space-y-1">
          <div className="flex justify-between text-[10.5px] font-semibold text-slate-500">
            <span>
              Cost {refill.cost_per_liter ? formatExactPrice(refill.cost_per_liter) : "—"} → Sell{" "}
              {refill.sellingPrice ? formatExactPrice(refill.sellingPrice) : "—"}
            </span>
            <span className="text-emerald-700 font-bold">
              {refill.profitPerLiter > 0 ? `${formatExactPrice(refill.profitPerLiter, { signed: true })}/L` : "—"}
            </span>
          </div>
          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${Math.max(0, Math.min(100, refill.availPct))}%`, backgroundColor: fc }}
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <span className="text-[11px] font-medium text-slate-500 flex items-center gap-1">
            <Calendar className="w-3 h-3 text-slate-400" />
            {new Date(refill.delivery_date).toLocaleDateString("en-KE", { dateStyle: "medium" })}
          </span>

          <div className="flex items-center gap-1.5">
            {onSplit && (
              <button
                type="button"
                onClick={onSplit}
                className="p-1.5 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 transition"
                title="Split into Invoices"
              >
                <Scissors className="w-3.5 h-3.5" />
              </button>
            )}
            {onPay && (
              <button
                type="button"
                onClick={onPay}
                className="p-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 transition"
                title="Pay Supplier / Cheque / WHT"
              >
                <CreditCard className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onView}
              className="p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
              title="Inspect Delivery"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              className="p-1.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 transition"
              title="Delete Refill"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ==================== MAIN EXECUTIVE REFILLS PAGE ====================

export default function RefillsPage() {
  const [refills, setRefills] = useState<Refill[]>([])
  const [stations, setStations] = useState<Station[]>([])
  const [pumps, setPumps] = useState<Pump[]>([])
  const [fuelTypes, setFuelTypes] = useState<FuelType[]>([])
  const [fuelPrices, setFuelPrices] = useState<FuelPrice[]>([])
  const [dipReadingsList, setDipReadingsList] = useState<DipReadingRow[]>([])
  const [rawSalesList, setRawSalesList] = useState<TankSaleRow[]>([])
  const [tanks, setTanks] = useState<UndergroundTank[]>([])
  const [salesByFuelStation, setSalesByFuelStation] = useState<Record<string, number>>({})
  const [salesByTank, setSalesByTank] = useState<Record<string, number>>({})
  const [suppliersList, setSuppliersList] = useState<SupplierRecord[]>([])
  const [supplierInvoices, setSupplierInvoices] = useState<SupplierInvoiceRecord[]>([])
  const [supplierPayments, setSupplierPayments] = useState<SupplierPaymentRecord[]>([])
  const [quickSupplierModalOpen, setQuickSupplierModalOpen] = useState(false)
  const [splitTargetRefill, setSplitTargetRefill] = useState<RefillInputRow | null>(null)
  const [payModalOpen, setPayModalOpen] = useState(false)
  const [payInitialSupplier, setPayInitialSupplier] = useState<string | null>(null)
  const [payInitialBill, setPayInitialBill] = useState<PayableBillItem | null>(null)
  const [currentUserName, setCurrentUserName] = useState("Finance Manager")

  useEffect(() => {
    try {
      const raw = localStorage.getItem("currentUser") || localStorage.getItem("user_session")
      if (raw) {
        const parsed = JSON.parse(raw)
        const name = parsed?.fullName || parsed?.full_name || parsed?.username
        if (name) setCurrentUserName(String(name))
      }
    } catch {
      // ignore storage errors
    }
  }, [])

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [showAddModal, setShowAddModal] = useState(false)
  const [inspectRefill, setInspectRefill] = useState<EnrichedRefill | null>(null)

  const [stockFilter, setStockFilter] = useState<StockFilter>("all")
  const [filterStation, setFilterStation] = useState<string>("all")
  const [filterFuel, setFilterFuel] = useState<string>("all")
  const [filterDateFrom, setFilterDateFrom] = useState("")
  const [filterDateTo, setFilterDateTo] = useState("")
  const [searchQuery, setSearchQuery] = useState("")
  const [viewMode, setViewMode] = useState<ViewMode>("both")
  const [sortKey, setSortKey] = useState<SortKey>("delivery_date")
  const [sortAsc, setSortAsc] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(10)

  const fetchData = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true)
    else setLoading(true)

    try {
      if (!isSupabaseConfigured() || !supabase) {
        toast.error("Database not configured", "Please configure Supabase")
        setRefills([])
        return
      }

      const [refRes, stRes, pmpRes, ftRes, priceRes, salesRes, dipRes] = await Promise.all([
        supabase
          .from("fuel_refills")
          .select("*, station:stations(station_name, station_code), fuel_type:fuel_types(fuel_name, color_code)")
          .order("delivery_date", { ascending: false })
          .limit(1000),
        supabase.from("stations").select("station_id, station_name, station_code").eq("is_active", true).order("station_name"),
        supabase.from("pumps").select("pump_id, pump_name, station_id, fuel_type_id").eq("is_active", true).order("pump_name"),
        supabase.from("fuel_types").select("fuel_type_id, fuel_name, color_code, price_per_liter").eq("is_active", true).order("fuel_name"),
        supabase.from("fuel_prices").select("fuel_type, price, effective_date, station_id").order("effective_date", { ascending: false }),
        supabase
          .from("sales")
          .select("sale_id, pump_id, liters_sold, amount, total_amount, price_per_liter, fuel_type_id, station_id, transaction_status, created_at")
          .neq("transaction_status", "PENDING")
          .limit(10000),
        supabase
          .from("dip_readings")
          .select("dip_reading_id, station_id, fuel_type_id, reading_liters, reading_type, created_at, notes")
          .order("created_at", { ascending: false })
          .limit(300),
      ])

      if (refRes.error) throw refRes.error

      const normalizedRefills = ((refRes.data || []) as Array<
        Refill & {
          station?: Refill["station"] | Array<Refill["station"]>
          fuel_type?: Refill["fuel_type"] | Array<Refill["fuel_type"]>
        }
      >).map((r) => ({
        ...r,
        station: Array.isArray(r.station) ? r.station[0] : r.station,
        fuel_type: Array.isArray(r.fuel_type) ? r.fuel_type[0] : r.fuel_type,
      })) as Refill[]

      setRefills(normalizedRefills)
      setStations((stRes.data || []) as Station[])
      setPumps((pmpRes.data || []) as Pump[])
      setFuelTypes((ftRes.data || []) as FuelType[])
      setFuelPrices((priceRes.data || []) as FuelPrice[])
      setDipReadingsList((dipRes.data || []) as DipReadingRow[])
      setRawSalesList((salesRes.data || []) as TankSaleRow[])

      const stList = (stRes.data || []) as Station[]
      const pumpList = (pmpRes.data || []) as Pump[]
      const ftList = (ftRes.data || []) as FuelType[]
      const loadedTanks = await loadUndergroundTanks({
        stations: stList,
        pumps: pumpList,
        fuelTypes: ftList,
      })
      setTanks(loadedTanks.tanks)

      try {
        const supLedgerState = await fetchSupplierLedgerState()
        setSuppliersList(supLedgerState.suppliers)
        setSupplierInvoices(supLedgerState.invoices)
        setSupplierPayments(supLedgerState.payments)
      } catch {
        // non-blocking supplier ledger fallback
      }

      const soldMap: Record<string, number> = {}
      const tankSoldMap: Record<string, number> = {}
      for (const s of salesRes.data || []) {
        const pump = pumpList.find((p) => p.pump_id === s.pump_id)
        const fuelId = s.fuel_type_id || pump?.fuel_type_id
        const stId = s.station_id || pump?.station_id
        if (!fuelId || !stId) continue
        const key = `${stId}_${fuelId}`
        const liters = Number(s.liters_sold) || 0
        soldMap[key] = (soldMap[key] || 0) + liters
        const resolvedTk = resolveTankForPump(loadedTanks.tanks, s.pump_id, stId, fuelId)
        if (resolvedTk) {
          const tKey = `tank_${resolvedTk.tankId}`
          tankSoldMap[tKey] = (tankSoldMap[tKey] || 0) + liters
        }
      }
      setSalesByFuelStation(soldMap)
      setSalesByTank(tankSoldMap)
    } catch (error: unknown) {
      console.error("Failed loading fuel refills:", error)
      toast.error("Failed to load refills", getErrorMessage(error, "Database read failed"))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    fetchData(false)
  }, [fetchData])

  const handleSaveRefill = async (
    data: Record<string, unknown>,
    physicalAfterDip?: number | null,
    selectedTank?: UndergroundTank | null
  ) => {
    if (!supabase) throw new Error("Database not configured")
    const { error } = await supabase.from("fuel_refills").insert([data])
    if (error) throw error

    if (physicalAfterDip && physicalAfterDip > 0) {
      const baseDipNote = `After delivery ${data.refill_code}: Expected ${Number(data.meter_reading_after || 0).toLocaleString()} L vs Physical ${physicalAfterDip.toLocaleString()} L`
      const dipNote = selectedTank ? appendTankTagToNotes(baseDipNote, selectedTank) : baseDipNote
      await supabase.from("dip_readings").insert([
        {
          station_id: data.station_id,
          fuel_type_id: data.fuel_type_id,
          reading_liters: physicalAfterDip,
          reading_type: "refill_after",
          notes: dipNote,
        },
      ])
    }

    toast.success(
      "Delivery Recorded",
      `${Number(data.quantity_liters || 0).toLocaleString()} L added to ${selectedTank?.tankName || "tank"}`
    )
    fetchData(true)
  }

  const handleDeleteRefill = async (refill: Refill) => {
    if (!confirm(`Delete fuel refill "${refill.refill_code}" (${refill.quantity_liters.toLocaleString()} L)?`)) return
    try {
      if (!supabase) throw new Error("Database not configured")
      const { error } = await supabase.from("fuel_refills").delete().eq("refill_id", refill.refill_id)
      if (error) throw error
      toast.success("Refill Deleted", refill.refill_code)
      if (inspectRefill?.refill_id === refill.refill_id) setInspectRefill(null)
      fetchData(true)
    } catch (error: unknown) {
      toast.error("Error", getErrorMessage(error, "Failed to delete refill"))
    }
  }

  const supplierLedger = useMemo(() => {
    return buildSupplierAccountsLedger({
      suppliers: suppliersList,
      invoices: supplierInvoices,
      payments: supplierPayments,
      refills: refills as RefillInputRow[],
      stations: stations.map((s) => ({
        station_id: s.station_id,
        station_name: s.station_name,
        station_code: s.station_code,
      })),
    })
  }, [suppliersList, supplierInvoices, supplierPayments, refills, stations])

  const handleOpenSplitForRefill = (r: Refill) => {
    setSplitTargetRefill(r as RefillInputRow)
  }

  const handleOpenPayForRefill = (r: Refill) => {
    const matchedBill =
      supplierLedger.allBills.find((b) => b.refillId === r.refill_id && b.remainingBalance > 0.01) ||
      supplierLedger.allBills.find((b) => b.refillId === r.refill_id) ||
      null
    setPayInitialSupplier(r.supplier_name || matchedBill?.supplierName || null)
    setPayInitialBill(matchedBill)
    setPayModalOpen(true)
  }

  const handleSaveQuickSupplier = async (
    data: Omit<SupplierRecord, "supplier_id" | "created_at" | "supplier_code"> & {
      supplier_id?: number
      supplier_code?: string
    }
  ) => {
    await upsertSupplier(data)
    toast.success("Supplier Registered", `${data.supplier_name} is now available in your Suppliers dropdown.`)
    setQuickSupplierModalOpen(false)
    await fetchData(true)
  }

  const handleSaveSplitInvoices = async (params: {
    refill: RefillInputRow
    supplierId: number | null
    supplierName: string
    invoiceDate: string
    lines: Parameters<typeof splitRefillIntoInvoices>[0]["lines"]
    replaceExistingForRefill: boolean
  }) => {
    const res = await splitRefillIntoInvoices(params)
    toast.success(
      "Refill Split into Invoices",
      `${res.created.length} invoice tranche(s) created for ${params.refill.refill_code}.`
    )
    setSplitTargetRefill(null)
    await fetchData(true)
  }

  const handleSaveSupplierPayments = async (inputs: CreateSupplierPaymentInput[], printVoucher: boolean) => {
    const res = await recordSupplierPayments(inputs)
    toast.success(
      `${res.created.length} Payment Tranche(s) Recorded`,
      `Settled ${formatExactPrice(res.created.reduce((s, p) => s + p.gross_settled, 0))} for ${inputs[0]?.supplierName}.`
    )
    setPayModalOpen(false)
    setPayInitialBill(null)
    if (printVoucher && res.created[0]) {
      printSupplierPaymentVoucherA4(res.created[0])
    }
    await fetchData(true)
    return res.created
  }

  const getSellingPrice = useCallback(
    (fuelTypeId: number): number => {
      const ft = fuelTypes.find((f) => f.fuel_type_id === fuelTypeId)
      if (ft?.price_per_liter && ft.price_per_liter > 0) return ft.price_per_liter
      if (ft?.fuel_name) {
        const nameLower = ft.fuel_name.toLowerCase()
        const matched = fuelPrices.find(
          (p) => p.fuel_type && (nameLower === p.fuel_type.toLowerCase() || nameLower.includes(p.fuel_type.toLowerCase()))
        )
        if (matched?.price) return matched.price
      }
      return 0
    },
    [fuelTypes, fuelPrices]
  )

  const getTankBeforeLiters = useCallback(
    (stationId: number, fuelTypeId: number, tank?: UndergroundTank | null): number => {
      const b = computeStartShiftBaseline({
        stationId,
        pumpId: tank?.linkedPumpIds[0] || 0,
        fuelTypeId,
        exactFuelPrice: getSellingPrice(fuelTypeId),
        pumpShifts: [],
        dipReadings: dipReadingsList,
        refills,
        sales: rawSalesList,
        tank: tank || null,
        allTanks: tanks,
        pumps,
      })
      return b.autoOpeningDipLiters
    },
    [dipReadingsList, refills, rawSalesList, getSellingPrice, tanks, pumps]
  )

  // Compute complete tank depletion & margin telemetry per refill (isolated per Underground Tank)
  const enrichedRefills = useMemo<EnrichedRefill[]>(() => {
    const totalsByBucket: Record<string, number> = {}
    for (const r of refills) {
      const resolvedTk = tanks.length > 0 ? resolveTankForRefill(r, tanks) : null
      const k = resolvedTk ? `tank_${resolvedTk.tankId}` : `${r.station_id}_${r.fuel_type_id}`
      totalsByBucket[k] = (totalsByBucket[k] || 0) + (r.quantity_liters || 0)
    }

    return refills.map((r) => {
      const resolvedTk = tanks.length > 0 ? resolveTankForRefill(r, tanks) : null
      const tankBucketKey = resolvedTk ? `tank_${resolvedTk.tankId}` : null
      const fallbackKey = `${r.station_id}_${r.fuel_type_id}`
      const totalRefillLiters = totalsByBucket[tankBucketKey || fallbackKey] || 0
      const totalSold =
        tankBucketKey != null ? salesByTank[tankBucketKey] || 0 : salesByFuelStation[fallbackKey] || 0
      const proportion = totalRefillLiters > 0 ? r.quantity_liters / totalRefillLiters : 0
      const sold = Math.min(r.quantity_liters, totalSold * proportion)
      const available = Math.max(0, r.quantity_liters - sold)
      const availPct = r.quantity_liters > 0 ? (available / r.quantity_liters) * 100 : 0
      const sellingPrice = getSellingPrice(r.fuel_type_id)
      const costPrice = r.cost_per_liter || 0
      const profitPerLiter = costPrice > 0 ? sellingPrice - costPrice : 0
      const expectedProfit = r.quantity_liters * profitPerLiter
      const actualProfit = sold * profitPerLiter
      const pumpName = r.pump_id ? pumps.find((p) => p.pump_id === r.pump_id)?.pump_name || null : null
      const linkedPumpNames = resolvedTk
        ? pumps.filter((p) => resolvedTk.linkedPumpIds.includes(p.pump_id)).map((p) => p.pump_name)
        : []

      return {
        ...r,
        notes: stripTankTagFromNotes(r.notes) || null,
        sold,
        available,
        availPct,
        sellingPrice,
        profitPerLiter,
        expectedProfit,
        actualProfit,
        pumpName,
        tankId: resolvedTk?.tankId ?? null,
        tankCode: resolvedTk?.tankCode ?? null,
        tankName: resolvedTk?.tankName ?? null,
        linkedPumpNames,
      }
    })
  }, [refills, salesByFuelStation, salesByTank, getSellingPrice, pumps, tanks])

  // Filter & Sort
  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const todayStr = new Date().toDateString()

    const filtered = enrichedRefills.filter((r) => {
      const matchesQ =
        !q ||
        r.refill_code?.toLowerCase().includes(q) ||
        (r.supplier_name || "").toLowerCase().includes(q) ||
        (r.delivery_note_no || "").toLowerCase().includes(q) ||
        (r.station?.station_name || "").toLowerCase().includes(q) ||
        (r.fuel_type?.fuel_name || "").toLowerCase().includes(q)

      const matchesStation = filterStation === "all" || String(r.station_id) === filterStation
      const matchesFuel = filterFuel === "all" || String(r.fuel_type_id) === filterFuel
      const matchesFrom = !filterDateFrom || new Date(r.delivery_date) >= new Date(filterDateFrom)
      const matchesTo = !filterDateTo || new Date(r.delivery_date) <= new Date(filterDateTo + "T23:59:59")

      const matchesStock =
        stockFilter === "all"
          ? true
          : stockFilter === "healthy"
          ? r.availPct > 30
          : stockFilter === "low"
          ? r.available > 0 && r.availPct <= 30
          : stockFilter === "depleted"
          ? r.available <= 0
          : new Date(r.delivery_date).toDateString() === todayStr

      return matchesQ && matchesStation && matchesFuel && matchesFrom && matchesTo && matchesStock
    })

    return [...filtered].sort((a, b) => {
      let cmp = 0
      switch (sortKey) {
        case "refill_code":
          cmp = (a.refill_code || "").localeCompare(b.refill_code || "")
          break
        case "station":
          cmp = (a.station?.station_name || "").localeCompare(b.station?.station_name || "")
          break
        case "fuel":
          cmp = (a.fuel_type?.fuel_name || "").localeCompare(b.fuel_type?.fuel_name || "")
          break
        case "quantity":
          cmp = a.quantity_liters - b.quantity_liters
          break
        case "sold":
          cmp = a.sold - b.sold
          break
        case "available":
          cmp = a.available - b.available
          break
        case "profit":
          cmp = a.expectedProfit - b.expectedProfit
          break
        case "cost":
          cmp = (a.total_cost || 0) - (b.total_cost || 0)
          break
        default:
          cmp = new Date(a.delivery_date).getTime() - new Date(b.delivery_date).getTime()
      }
      return sortAsc ? cmp : -cmp
    })
  }, [enrichedRefills, searchQuery, filterStation, filterFuel, filterDateFrom, filterDateTo, stockFilter, sortKey, sortAsc])

  // Network/filtered metrics
  const stats = useMemo(() => {
    const todayStr = new Date().toDateString()
    const totalDeliveries = filteredAndSorted.length
    const totalLiters = filteredAndSorted.reduce((s, r) => s + r.quantity_liters, 0)
    const totalSold = filteredAndSorted.reduce((s, r) => s + r.sold, 0)
    const totalAvailable = filteredAndSorted.reduce((s, r) => s + r.available, 0)
    const totalCost = filteredAndSorted.reduce((s, r) => s + (r.total_cost || 0), 0)
    const totalExpectedProfit = filteredAndSorted.reduce((s, r) => s + r.expectedProfit, 0)
    const todayProfit = filteredAndSorted
      .filter((r) => new Date(r.delivery_date).toDateString() === todayStr)
      .reduce((s, r) => s + r.actualProfit, 0)
    const lowCount = enrichedRefills.filter((r) => r.available > 0 && r.availPct <= 30).length
    const healthyCount = enrichedRefills.filter((r) => r.availPct > 30).length
    const depletedCount = enrichedRefills.filter((r) => r.available <= 0).length
    const todayCount = enrichedRefills.filter((r) => new Date(r.delivery_date).toDateString() === todayStr).length

    return {
      totalDeliveries,
      totalLiters,
      totalSold,
      totalAvailable,
      totalCost,
      totalExpectedProfit,
      todayProfit,
      lowCount,
      healthyCount,
      depletedCount,
      todayCount,
    }
  }, [filteredAndSorted, enrichedRefills])

  const effectiveRowsPerPage = rowsPerPage <= 0 ? Math.max(1, filteredAndSorted.length) : rowsPerPage
  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / effectiveRowsPerPage))
  const paginatedRefills = useMemo(() => {
    const start = (currentPage - 1) * effectiveRowsPerPage
    return filteredAndSorted.slice(start, start + effectiveRowsPerPage)
  }, [filteredAndSorted, currentPage, effectiveRowsPerPage])

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((v) => !v)
    else {
      setSortKey(key)
      setSortAsc(key === "station" || key === "fuel" || key === "refill_code")
    }
  }

  const handleExportCsv = () => {
    if (filteredAndSorted.length === 0) {
      toast.error("No Data", "No refills match active filters")
      return
    }
    const headers = [
      "Date",
      "Refill_Code",
      "Station",
      "Fuel",
      "Supplier",
      "Delivery_Note",
      "Purchased_Liters",
      "Sold_Liters",
      "Available_Liters",
      "Cost_Per_Liter",
      "Sell_Per_Liter",
      "Expected_Profit_KES",
      "Total_Cost_KES",
    ]
    const rows = [
      headers.join(","),
      ...filteredAndSorted.map((r) =>
        [
          `"${new Date(r.delivery_date).toISOString().split("T")[0]}"`,
          `"${r.refill_code}"`,
          `"${r.station?.station_name || ""}"`,
          `"${r.fuel_type?.fuel_name || ""}"`,
          `"${r.supplier_name || ""}"`,
          `"${r.delivery_note_no || ""}"`,
          r.quantity_liters,
          r.sold.toFixed(2),
          r.available.toFixed(2),
          r.cost_per_liter || 0,
          r.sellingPrice || 0,
          r.expectedProfit.toFixed(2),
          r.total_cost || 0,
        ].join(",")
      ),
    ]
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `alpha-energy-refills-${new Date().toISOString().split("T")[0]}.csv`
    link.click()
    URL.revokeObjectURL(url)
    toast.success("CSV Exported", `${filteredAndSorted.length} refill records exported`)
  }

  const hasFilters =
    filterStation !== "all" ||
    filterFuel !== "all" ||
    filterDateFrom !== "" ||
    filterDateTo !== "" ||
    searchQuery.trim() !== "" ||
    stockFilter !== "all"

  const nextRefillCode = useMemo(() => generateNextRefillCode(refills), [refills])

  return (
    <DashboardLayout>
      <div className="space-y-4 sm:space-y-5">
        {/* 1. EXECUTIVE PEARL COMMAND HEADER */}
        <div className="bg-white/95 backdrop-blur-xl border border-white rounded-[24px] p-4 sm:p-5 shadow-[0_6px_28px_rgba(15,40,90,0.07)] space-y-3.5 no-print">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className="w-12 h-12 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-[0_8px_22px_rgba(37,99,235,0.28)] ring-1 ring-white/40"
                style={{ background: "linear-gradient(135deg, #041d29 0%, #0d9488 48%, #2563eb 100%)" }}
              >
                <Truck className="w-6 h-6 text-emerald-300" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight truncate">
                    Fuel Deliveries &amp; Tank Refills
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-bold">
                    <Droplet className="w-3 h-3 text-blue-500" />
                    {refills.length} Deliveries Logged
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  Track underground tank inflows, sold vs remaining stock, landing cost &amp; retail margins
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="hidden lg:flex items-center gap-1.5 mr-1">
                <Link
                  href="/dashboard/suppliers"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200/90 text-xs font-semibold transition"
                >
                  <Building2 className="w-3.5 h-3.5" /> Suppliers
                </Link>
                <Link
                  href="/dashboard/supplier-payments"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/90 text-xs font-semibold transition"
                >
                  <HandCoins className="w-3.5 h-3.5" /> Pay Suppliers
                </Link>
                <Link
                  href="/dashboard/tanks"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200/90 text-xs font-semibold transition"
                >
                  <Database className="w-3.5 h-3.5" /> Underground Tanks
                </Link>
                <Link
                  href="/dashboard/dip-readings"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#f4f8ff] hover:bg-blue-100 text-blue-700 border border-blue-200/80 text-xs font-semibold transition"
                >
                  <Gauge className="w-3.5 h-3.5" /> Dip Readings
                </Link>
              </div>

              <div className="inline-flex items-center p-1 rounded-full bg-slate-100 border border-slate-200/80">
                {(
                  [
                    { id: "both", label: "Split", icon: Layers },
                    { id: "cards", label: "Cards", icon: LayoutGrid },
                    { id: "grid", label: "DataGrid", icon: Table2 },
                  ] as const
                ).map((mode) => {
                  const Icon = mode.icon
                  const active = viewMode === mode.id
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setViewMode(mode.id)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                        active ? "bg-white text-blue-700 shadow-sm" : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{mode.label}</span>
                    </button>
                  )
                })}
              </div>

              <Button variant="outline" size="sm" onClick={handleExportCsv}>
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Export</span>
              </Button>
              <Button variant="outline" size="sm" onClick={() => window.print()}>
                <Printer className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Print</span>
              </Button>
              <Button variant="outline" size="sm" onClick={() => fetchData(true)} loading={refreshing}>
                <RefreshCw className="w-3.5 h-3.5" />
              </Button>
              <Button variant="aurora" size="sm" onClick={() => setShowAddModal(true)}>
                <Plus className="w-4 h-4" /> Record Delivery
              </Button>
            </div>
          </div>

          {/* Stock Pills & Filters Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "all", label: `All (${refills.length})` },
                  { id: "healthy", label: `Healthy (${stats.healthyCount})` },
                  { id: "low", label: `Low Stock (${stats.lowCount})` },
                  { id: "depleted", label: `Depleted (${stats.depletedCount})` },
                  { id: "today", label: `Today (${stats.todayCount})` },
                ] as const
              ).map((pill) => {
                const active = stockFilter === pill.id
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => {
                      setStockFilter(pill.id)
                      setCurrentPage(1)
                    }}
                    className={`px-3 py-1 rounded-full text-xs font-semibold transition border ${
                      active
                        ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                        : "bg-[#f8fbff] text-slate-600 border-slate-200/80 hover:border-blue-300"
                    }`}
                  >
                    {pill.label}
                  </button>
                )
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 ml-auto w-full lg:w-auto">
              <select
                value={filterStation}
                onChange={(e) => {
                  setFilterStation(e.target.value)
                  setCurrentPage(1)
                }}
                className="px-3 py-1.5 rounded-full border border-slate-200 bg-[#f8fbff] text-xs font-semibold text-slate-700 outline-none focus:border-blue-500"
              >
                <option value="all">All Stations</option>
                {stations.map((s) => (
                  <option key={s.station_id} value={String(s.station_id)}>
                    {s.station_name}
                  </option>
                ))}
              </select>

              <select
                value={filterFuel}
                onChange={(e) => {
                  setFilterFuel(e.target.value)
                  setCurrentPage(1)
                }}
                className="px-3 py-1.5 rounded-full border border-slate-200 bg-[#f8fbff] text-xs font-semibold text-slate-700 outline-none focus:border-blue-500"
              >
                <option value="all">All Fuel Grades</option>
                {fuelTypes.map((f) => (
                  <option key={f.fuel_type_id} value={String(f.fuel_type_id)}>
                    {f.fuel_name}
                  </option>
                ))}
              </select>

              <input
                type="date"
                value={filterDateFrom}
                onChange={(e) => {
                  setFilterDateFrom(e.target.value)
                  setCurrentPage(1)
                }}
                className="px-2.5 py-1.5 rounded-full border border-slate-200 bg-[#f8fbff] text-xs font-medium text-slate-700 outline-none"
                title="From Date"
              />
              <input
                type="date"
                value={filterDateTo}
                onChange={(e) => {
                  setFilterDateTo(e.target.value)
                  setCurrentPage(1)
                }}
                className="px-2.5 py-1.5 rounded-full border border-slate-200 bg-[#f8fbff] text-xs font-medium text-slate-700 outline-none"
                title="To Date"
              />

              <div className="relative flex-1 sm:w-52">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value)
                    setCurrentPage(1)
                  }}
                  placeholder="Search RF, supplier, DN..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-full border border-slate-200 bg-[#f8fbff] text-xs font-medium text-slate-800 placeholder-slate-400 focus:bg-white focus:border-blue-500 outline-none transition"
                />
              </div>

              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setStockFilter("all")
                    setFilterStation("all")
                    setFilterFuel("all")
                    setFilterDateFrom("")
                    setFilterDateTo("")
                    setSearchQuery("")
                    setCurrentPage(1)
                  }}
                  className="px-2.5 py-1.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1"
                >
                  <X className="w-3 h-3" /> Clear
                </button>
              )}
            </div>
          </div>
        </div>

        {/* 2. 4x ULTRA HERO METRICS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <UltraHeroCard
            variant="emerald"
            icon={<TrendingUp className="w-6 h-6" />}
            value={fmtCompact(stats.totalExpectedProfit)}
            label="Expected Delivery Profit"
            sublabel={`Today's realized: ${fmtCompact(stats.todayProfit)}`}
            badge="MARGIN"
          />
          <UltraHeroCard
            variant="blue"
            icon={<Droplet className="w-6 h-6" />}
            value={`${stats.totalLiters.toLocaleString()} L`}
            label="Fuel Volume Delivered"
            sublabel={`Across ${stats.totalDeliveries} delivery invoices`}
            badge="INFLOW"
          />
          <UltraHeroCard
            variant="purple"
            icon={<Fuel className="w-6 h-6" />}
            value={`${Math.round(stats.totalAvailable).toLocaleString()} L`}
            label="Remaining Tank Stock"
            sublabel={`${Math.round(stats.totalSold).toLocaleString()} L dispensed to customers`}
            badge="TANK POOL"
          />
          <UltraHeroCard
            variant="amber"
            icon={<DollarSign className="w-6 h-6" />}
            value={fmtCompact(stats.totalCost)}
            label="Total Stock Investment"
            sublabel={
              stats.totalLiters > 0 && stats.totalCost > 0
                ? `Avg cost KES ${(stats.totalCost / stats.totalLiters).toFixed(2)}/L`
                : "Wholesale purchase spend"
            }
            badge="CAPITAL"
          />
        </div>

        {/* 3. ULTRA DELIVERY CARDS */}
        {(viewMode === "both" || viewMode === "cards") && (
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <LayoutGrid className="w-3.5 h-3.5 text-blue-600" /> Delivery Cards ({filteredAndSorted.length})
              </h2>
            </div>

            {loading ? (
              <div className="bg-white/95 rounded-[24px] border border-white p-12 flex items-center justify-center shadow-sm">
                <Loader2 className="w-7 h-7 text-blue-600 animate-spin" />
              </div>
            ) : filteredAndSorted.length === 0 ? (
              <div className="bg-white/95 rounded-[24px] border border-white p-12 text-center shadow-sm">
                <Truck className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-bold text-slate-700">No fuel deliveries match your filters</p>
                <p className="text-xs text-slate-400 mt-1">Record a new tanker delivery or clear active filters</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {paginatedRefills.map((r) => (
                  <UltraRefillCard
                    key={r.refill_id}
                    refill={r}
                    onView={() => setInspectRefill(r)}
                    onSplit={() => handleOpenSplitForRefill(r)}
                    onPay={() => handleOpenPayForRefill(r)}
                    onDelete={() => handleDeleteRefill(r)}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* 4. SORTABLE DELIVERY TELEMETRY DATAGRID */}
        {(viewMode === "both" || viewMode === "grid") && (
          <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_8px_32px_rgba(15,40,90,0.08)] overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5 bg-[#fbfdff]">
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-blue-600" />
                <h2 className="text-sm font-bold text-slate-900">Delivery Ledger &amp; Depletion Matrix</h2>
                <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[11px] font-bold border border-blue-200">
                  {filteredAndSorted.length} records
                </span>
              </div>

              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                <span>Rows:</span>
                <select
                  value={rowsPerPage}
                  onChange={(e) => {
                    setRowsPerPage(parseInt(e.target.value, 10))
                    setCurrentPage(1)
                  }}
                  className="px-2.5 py-1 rounded-full border border-slate-200 bg-white text-xs font-bold text-slate-700 outline-none"
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={0}>All</option>
                </select>
              </div>
            </div>

            {loading ? (
              <div className="p-12 flex items-center justify-center">
                <Loader2 className="w-7 h-7 text-blue-600 animate-spin" />
              </div>
            ) : filteredAndSorted.length === 0 ? (
              <div className="p-12 text-center text-xs text-slate-400">No deliveries match your filters</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1120px] text-left border-collapse">
                  <thead>
                    <tr
                      className="text-white text-[11px] font-bold uppercase tracking-wider"
                      style={{ background: "linear-gradient(135deg, #071b45 0%, #0d2b6b 55%, #1d4ed8 100%)" }}
                    >
                      <th className="py-3.5 px-4 cursor-pointer select-none" onClick={() => handleSort("delivery_date")}>
                        <span className="inline-flex items-center gap-1">
                          Date <ArrowUpDown className="w-3 h-3 opacity-75" />
                        </span>
                      </th>
                      <th className="py-3.5 px-4 cursor-pointer select-none" onClick={() => handleSort("refill_code")}>
                        <span className="inline-flex items-center gap-1">
                          Code <ArrowUpDown className="w-3 h-3 opacity-75" />
                        </span>
                      </th>
                      <th className="py-3.5 px-4 cursor-pointer select-none" onClick={() => handleSort("station")}>
                        <span className="inline-flex items-center gap-1">
                          Station <ArrowUpDown className="w-3 h-3 opacity-75" />
                        </span>
                      </th>
                      <th className="py-3.5 px-4 cursor-pointer select-none" onClick={() => handleSort("fuel")}>
                        <span className="inline-flex items-center gap-1">
                          Fuel <ArrowUpDown className="w-3 h-3 opacity-75" />
                        </span>
                      </th>
                      <th className="py-3.5 px-4">Supplier / DN</th>
                      <th className="py-3.5 px-4 text-right cursor-pointer select-none" onClick={() => handleSort("quantity")}>
                        <span className="inline-flex items-center gap-1 justify-end">
                          Purchased <ArrowUpDown className="w-3 h-3 opacity-75" />
                        </span>
                      </th>
                      <th className="py-3.5 px-4 text-right cursor-pointer select-none" onClick={() => handleSort("sold")}>
                        <span className="inline-flex items-center gap-1 justify-end">
                          Sold <ArrowUpDown className="w-3 h-3 opacity-75" />
                        </span>
                      </th>
                      <th className="py-3.5 px-4 text-right cursor-pointer select-none" onClick={() => handleSort("available")}>
                        <span className="inline-flex items-center gap-1 justify-end">
                          Available <ArrowUpDown className="w-3 h-3 opacity-75" />
                        </span>
                      </th>
                      <th className="py-3.5 px-4 text-right">Cost / Sell</th>
                      <th className="py-3.5 px-4 text-right cursor-pointer select-none" onClick={() => handleSort("profit")}>
                        <span className="inline-flex items-center gap-1 justify-end">
                          Exp. Profit <ArrowUpDown className="w-3 h-3 opacity-75" />
                        </span>
                      </th>
                      <th className="py-3.5 px-4 text-right cursor-pointer select-none" onClick={() => handleSort("cost")}>
                        <span className="inline-flex items-center gap-1 justify-end">
                          Total Cost <ArrowUpDown className="w-3 h-3 opacity-75" />
                        </span>
                      </th>
                      <th className="py-3.5 px-4 text-right no-print">Actions</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100 text-xs">
                    {paginatedRefills.map((r) => {
                      const fc = r.fuel_type?.color_code || "#3B82F6"
                      return (
                        <tr key={r.refill_id} className="hover:bg-[#f4f8ff]/80 transition-colors">
                          <td className="py-3.5 px-4 font-medium text-slate-600">
                            {new Date(r.delivery_date).toLocaleDateString("en-KE", { dateStyle: "medium" })}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-blue-700">{r.refill_code}</td>
                          <td className="py-3.5 px-4 font-semibold text-slate-900">
                            {r.station?.station_name || "—"}
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className="px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                              style={{ backgroundColor: `${fc}1a`, color: fc }}
                            >
                              {r.fuel_type?.fuel_name || "Fuel"}
                            </span>
                            {r.tankName && (
                              <p className="text-[10px] font-bold text-slate-700 mt-1">
                                {r.tankName}
                                {r.linkedPumpNames.length > 0 ? ` · ${r.linkedPumpNames.join(", ")}` : ""}
                              </p>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-slate-600">
                            <p className="font-medium">{r.supplier_name || "—"}</p>
                            {r.delivery_note_no && (
                              <p className="text-[10px] text-slate-400">DN: {r.delivery_note_no}</p>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold text-blue-700">
                            {r.quantity_liters.toLocaleString()} L
                          </td>
                          <td className="py-3.5 px-4 text-right font-semibold text-amber-700">
                            {r.sold > 0 ? `${r.sold.toFixed(1)} L` : "—"}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <span
                              className={`font-bold ${
                                r.availPct > 30
                                  ? "text-emerald-700"
                                  : r.availPct > 10
                                  ? "text-amber-700"
                                  : "text-rose-600"
                              }`}
                            >
                              {r.available.toFixed(1)} L
                            </span>
                            <div className="w-20 ml-auto h-1.5 bg-slate-100 rounded-full mt-1 overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${Math.max(0, Math.min(100, r.availPct))}%`,
                                  backgroundColor: r.availPct > 30 ? "#10b981" : r.availPct > 10 ? "#f59e0b" : "#ef4444",
                                }}
                              />
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <p className="text-slate-500">
                              {r.cost_per_liter ? formatExactPrice(r.cost_per_liter) : "—"}
                            </p>
                            <p className="text-[10.5px] font-bold text-blue-700">
                              {r.sellingPrice ? formatExactPrice(r.sellingPrice) : "—"}
                            </p>
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold text-emerald-700">
                            {r.expectedProfit !== 0 ? formatCurrency(r.expectedProfit) : "—"}
                          </td>
                          <td className="py-3.5 px-4 text-right font-semibold text-slate-800">
                            {r.total_cost ? formatCurrency(r.total_cost) : "—"}
                          </td>
                          <td className="py-3.5 px-4 text-right no-print">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleOpenSplitForRefill(r)}
                                className="p-1.5 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 transition"
                                title="Split into Invoices"
                              >
                                <Scissors className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenPayForRefill(r)}
                                className="p-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 transition"
                                title="Pay Supplier / Cheque / WHT"
                              >
                                <CreditCard className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setInspectRefill(r)}
                                className="p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
                                title="Inspect"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteRefill(r)}
                                className="p-1.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 transition"
                                title="Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>

                  <tfoot>
                    <tr className="bg-gradient-to-r from-[#eff6ff] via-[#f0fdf4] to-[#fffbeb] border-t-2 border-blue-200/80 text-xs font-bold">
                      <td colSpan={5} className="py-3.5 px-4 text-slate-800">
                        FILTERED TOTALS ({filteredAndSorted.length} deliveries)
                      </td>
                      <td className="py-3.5 px-4 text-right text-blue-800">{stats.totalLiters.toLocaleString()} L</td>
                      <td className="py-3.5 px-4 text-right text-amber-800">{stats.totalSold.toFixed(1)} L</td>
                      <td className="py-3.5 px-4 text-right text-emerald-800">{stats.totalAvailable.toFixed(1)} L</td>
                      <td />
                      <td className="py-3.5 px-4 text-right text-emerald-800">{formatCurrency(stats.totalExpectedProfit)}</td>
                      <td className="py-3.5 px-4 text-right text-slate-900">{formatCurrency(stats.totalCost)}</td>
                      <td className="no-print" />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}

            {/* Pill Pagination Bar */}
            {filteredAndSorted.length > 0 && (
              <div className="px-4 sm:px-5 py-3.5 border-t border-slate-100 bg-[#fbfdff] flex flex-wrap items-center justify-between gap-3 no-print">
                <p className="text-xs font-semibold text-slate-500">
                  Page <span className="text-slate-800 font-bold">{currentPage}</span> of{" "}
                  <span className="text-slate-800 font-bold">{totalPages}</span> • Showing{" "}
                  <span className="text-slate-800 font-bold">{paginatedRefills.length}</span> of{" "}
                  <span className="text-slate-800 font-bold">{filteredAndSorted.length}</span> deliveries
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

      {/* Add Delivery Modal */}
      {showAddModal && (
        <AddRefillModal
          stations={stations}
          pumps={pumps}
          fuelTypes={fuelTypes}
          tanks={tanks}
          registeredSuppliers={supplierLedger.dropdownSupplierNames}
          supplierAccounts={supplierLedger.accounts}
          onOpenNewSupplier={() => setQuickSupplierModalOpen(true)}
          refillCode={nextRefillCode}
          getSellingPrice={getSellingPrice}
          getTankBeforeLiters={getTankBeforeLiters}
          onSave={handleSaveRefill}
          onClose={() => setShowAddModal(false)}
        />
      )}

      {/* Inspect Delivery Modal */}
      {inspectRefill && (
        <ViewRefillModal
          refill={inspectRefill}
          onSplit={() => {
            const rf = inspectRefill
            setInspectRefill(null)
            handleOpenSplitForRefill(rf)
          }}
          onPay={() => {
            const rf = inspectRefill
            setInspectRefill(null)
            handleOpenPayForRefill(rf)
          }}
          onDelete={() => handleDeleteRefill(inspectRefill)}
          onClose={() => setInspectRefill(null)}
        />
      )}

      {/* Quick Register Supplier Modal */}
      <SupplierFormModal
        open={quickSupplierModalOpen}
        onSave={handleSaveQuickSupplier}
        onClose={() => setQuickSupplierModalOpen(false)}
      />

      {/* Split Large Refill into Multiple Invoices Modal */}
      <SplitRefillInvoicesModal
        open={Boolean(splitTargetRefill)}
        refill={splitTargetRefill}
        existingSplitCount={
          splitTargetRefill
            ? supplierInvoices.filter((i) => i.refill_id === splitTargetRefill.refill_id && i.status !== "void").length
            : 0
        }
        onSave={handleSaveSplitInvoices}
        onClose={() => setSplitTargetRefill(null)}
      />

      {/* Pay Supplier / Cheque / KRA WHT Modal */}
      <MakeSupplierPaymentModal
        open={payModalOpen}
        accounts={supplierLedger.accounts}
        allBills={supplierLedger.allBills}
        initialSupplierName={payInitialSupplier}
        initialBill={payInitialBill}
        paidByName={currentUserName}
        onSavePayments={handleSaveSupplierPayments}
        onClose={() => {
          setPayModalOpen(false)
          setPayInitialBill(null)
        }}
      />
    </DashboardLayout>
  )
}
