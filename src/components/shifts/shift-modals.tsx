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
  Plus,
  Trash2,
  Coins,
  Receipt,
  Flame,
  Layers,
  TrendingUp,
  Palette,
  Copy,
  Eraser,
  X,
  Clock,
  AlertTriangle,
  Save,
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
  parseShiftSummaryNotes,
  parseShiftDraftNotes,
  stripOpeningAuditTag,
  resolvePumpDualNozzles,
  sumPlusExpression,
  allocateAmountAcrossShares,
  ComputedStartShiftBaseline,
  type AttendantShiftSummaryRecord,
  type ShiftDraftRecord,
  type NozzleSummaryLine,
  type NozzleOpeningReading,
  type NozzleClosingReading,
  type NonFuelLineItem,
} from "@/lib/shift-intelligence"
import {
  buildNozzleReadingDbRows,
  fetchShiftNozzleReadingsFromDb,
  persistShiftDraftToDb,
  saveExtendedPumpShiftFields,
  saveShiftNozzleReadingsToDb,
} from "@/lib/shift-manual-readings"
import { formatPumpNozzleName, getNozzlesForPump } from "@/lib/pump-nozzles"
import {
  UndergroundTank,
  loadUndergroundTanks,
  resolveTankForPump,
  resolveTankForRefill,
  appendTankTagToNotes,
} from "@/lib/underground-tanks"
import { supabase } from "@/lib/supabase"
import { fetchFuelReturns } from "@/lib/fuel-returns"
import {
  openPrintableCloseShiftReport,
  printShiftAuditFromRecord,
  type PrintableShiftSaleItem,
} from "./close-shift-report-printer"

export interface ShiftBatchCloseItem {
  pumpShiftId: number
  stationId: number
  pumpId: number
  fuelTypeId: number | null
  pumpName: string
  attendantId: number
  closingDip: number | null
  payload: Record<string, unknown>
}

interface NozzleEditableDraft {
  lineKey: string
  pumpShiftId: number
  pumpId: number
  nozzleNumber: 1 | 2
  nozzleLabel: string
  pumpName: string
  fuelName: string
  fuelTypeId: number | null
  fuelColor?: string | null
  openingTime: string
  startMeterText: string
  stopMeterText: string
  priceText: string
  isSplit?: boolean
}

function buildDualNozzleDraftsForShift(s: PumpShift): NozzleEditableDraft[] {
  const defaultPrice = Number(s.fuel_price_per_liter || s.pump?.fuel_type?.price_per_liter || 0)
  const configured = getNozzlesForPump(s.pump_id, {
    fuel_type_id: s.pump?.fuel_type_id,
    fuel_name: s.pump?.fuel_type?.fuel_name,
    price_per_liter: defaultPrice,
    color_code: s.pump?.fuel_type?.color_code,
  })
  const [n1, n2] = resolvePumpDualNozzles({
    pumpShiftId: s.pump_shift_id,
    pumpId: s.pump_id,
    openingReading: Number(s.opening_reading || 0),
    closingReading: s.closing_reading,
    fuelPrice: defaultPrice,
    fuelName: s.pump?.fuel_type?.fuel_name,
    handoverNotes: s.handover_notes,
    configuredLabels: [configured[0].nozzleLabel, configured[1].nozzleLabel],
    configuredFuelNames: [configured[0].fuelName, configured[1].fuelName],
    configuredPrices: [configured[0].pricePerLiter, configured[1].pricePerLiter],
  })
  const buildEntry = (nz: NozzleOpeningReading): NozzleEditableDraft => ({
    lineKey: `${s.pump_shift_id}-n${nz.nozzleNumber}`,
    pumpShiftId: s.pump_shift_id,
    pumpId: s.pump_id,
    nozzleNumber: nz.nozzleNumber,
    nozzleLabel: nz.nozzleLabel,
    pumpName: s.pump?.pump_name || `Pump #${s.pump_id}`,
    fuelName: nz.fuelName || s.pump?.fuel_type?.fuel_name || "Fuel",
    fuelTypeId: nz.fuelTypeId ?? s.pump?.fuel_type_id ?? s.pump?.fuel_type?.fuel_type_id ?? null,
    fuelColor: s.pump?.fuel_type?.color_code,
    openingTime: s.opening_time,
    startMeterText: String(nz.physicalMeter || 0),
    stopMeterText: String(nz.physicalMeter || 0),
    priceText: String(Number((nz.pricePerLiter || defaultPrice || 0).toPrecision(12))),
  })
  return [buildEntry(n1), buildEntry(n2)]
}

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
  is_active?: boolean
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

interface StartPumpDraft {
  pumpId: number
  baseline: ComputedStartShiftBaseline
  tank: UndergroundTank | null
  physicalNozzle1Text: string
  physicalNozzle2Text: string
  physicalDipText: string
  physicalFloatText: string
  physicalSalesDisplayText: string
  exactPriceText: string
}

/**
 * Robust Multi-Pump Start Shift Modal with Dual-Nozzle Readings (Nozzle 1 & Nozzle 2),
 * Linked Underground Tank Telemetry (Auto Book vs Manual Physical Dipstick), and Live Variance.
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
  onSaveBatch,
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
  onSaveBatch?: (
    shiftPayloads: Array<Record<string, unknown>>,
    dipPayloads: Array<Record<string, unknown>>
  ) => Promise<void>
  onClose: () => void
}) {
  const [loading, setLoading] = useState(false)
  const [syncingTelemetry, setSyncingTelemetry] = useState(false)

  const [dipReadings, setDipReadings] = useState<DipReadingRow[]>(initialDipReadings || [])
  const [refills, setRefills] = useState<TankRefillRow[]>(initialRefills || [])
  const [sales, setSales] = useState<TankSaleRow[]>(initialSales || [])
  const [undergroundTanks, setUndergroundTanks] = useState<UndergroundTank[]>([])

  const [stationId, setStationId] = useState<number>(selectedStationId || stations[0]?.station_id || 0)
  const [selectedPumpIds, setSelectedPumpIds] = useState<number[]>([])
  const [pumpDrafts, setPumpDrafts] = useState<Record<number, StartPumpDraft>>({})
  const [shiftId, setShiftId] = useState<number>(shifts[0]?.shift_id || 0)
  const [attendantId, setAttendantId] = useState<number>(0)
  const [openRemark, setOpenRemark] = useState("")

  // Fetch latest dip_readings, refills, sales & underground tanks
  const refreshTankTelemetry = React.useCallback(async () => {
    setSyncingTelemetry(true)
    try {
      const tankPromise = loadUndergroundTanks({
        stations: stations.map((s) => ({ station_id: s.station_id, station_name: s.station_name })),
        pumps: pumps.map((p) => ({
          pump_id: p.pump_id,
          pump_name: p.pump_name,
          station_id: p.station_id,
          fuel_type_id: p.fuel_type_id,
          is_active: p.is_active,
        })),
        fuelTypes: pumps
          .filter((p) => p.fuel_type)
          .map((p) => ({
            fuel_type_id: p.fuel_type_id || p.fuel_type?.fuel_type_id || 0,
            fuel_name: p.fuel_type?.fuel_name || "Fuel",
            price_per_liter: p.fuel_type?.price_per_liter,
            color_code: p.fuel_type?.color_code,
          }))
          .filter((f) => f.fuel_type_id > 0),
      })

      if (!supabase) {
        const tankRes = await tankPromise
        setUndergroundTanks(tankRes.tanks)
        return
      }

      const [dipRes, refRes, salesRes, tankRes] = await Promise.all([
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
        tankPromise,
      ])
      if (dipRes.data) setDipReadings(dipRes.data as DipReadingRow[])
      if (refRes.data) setRefills(refRes.data as TankRefillRow[])
      if (salesRes.data) setSales(salesRes.data as TankSaleRow[])
      setUndergroundTanks(tankRes.tanks)
    } catch (err) {
      console.error("Telemetry sync warning:", err)
    } finally {
      setSyncingTelemetry(false)
    }
  }, [stations, pumps])

  useEffect(() => {
    refreshTankTelemetry()
  }, [refreshTankTelemetry])

  const stationPumps = pumps.filter((p) => p.station_id === stationId)
  const selectedShift = shifts.find((s) => s.shift_id === shiftId)
  const isNightShift = selectedShift?.shift_name?.toLowerCase().includes("night")
  const activePumpIds = useMemo(
    () => new Set(pumpShifts.filter((ps) => !ps.is_closed).map((ps) => ps.pump_id)),
    [pumpShifts]
  )

  const buildDraftForPump = React.useCallback(
    (pump: Pump, existing?: StartPumpDraft, prefillPhysical = true): StartPumpDraft => {
      const exactPrice = Number(pump.fuel_type?.price_per_liter || 0)
      const ftId = pump.fuel_type_id || pump.fuel_type?.fuel_type_id || null
      const stId = pump.station_id || stationId
      const linkedTank = resolveTankForPump(undergroundTanks, pump.pump_id, stId, ftId)
      const b = computeStartShiftBaseline({
        stationId: stId,
        pumpId: pump.pump_id,
        fuelTypeId: ftId,
        exactFuelPrice: exactPrice,
        pumpShifts,
        dipReadings,
        refills,
        sales,
        tank: linkedTank,
        allTanks: undergroundTanks,
        pumps: pumps.map((p) => ({
          pump_id: p.pump_id,
          pump_name: p.pump_name,
          station_id: p.station_id,
          fuel_type_id: p.fuel_type_id,
          is_active: p.is_active,
        })),
      })

      if (!prefillPhysical && existing) {
        return {
          ...existing,
          baseline: b,
          tank: linkedTank,
        }
      }

      return {
        pumpId: pump.pump_id,
        baseline: b,
        tank: linkedTank,
        physicalNozzle1Text: String(b.autoOpeningNozzle1),
        physicalNozzle2Text: String(b.autoOpeningNozzle2),
        physicalDipText: String(b.autoOpeningDipLiters),
        physicalFloatText: String(b.autoCashFloat),
        physicalSalesDisplayText: String(b.autoSalesDisplay),
        exactPriceText: exactPrice > 0 ? String(Number(exactPrice.toPrecision(12))) : "",
      }
    },
    [stationId, pumpShifts, dipReadings, refills, sales, undergroundTanks, pumps]
  )

  // Keep baselines fresh for currently selected pumps without overwriting manual edits
  useEffect(() => {
    if (selectedPumpIds.length === 0) return
    setPumpDrafts((prev) => {
      const next: Record<number, StartPumpDraft> = { ...prev }
      for (const pid of selectedPumpIds) {
        const pm = pumps.find((p) => p.pump_id === pid)
        if (!pm) continue
        next[pid] = buildDraftForPump(pm, prev[pid], !prev[pid])
      }
      return next
    })
  }, [dipReadings, refills, sales, undergroundTanks, selectedPumpIds, pumps, buildDraftForPump])

  const handleTogglePump = (pump: Pump) => {
    const alreadySelected = selectedPumpIds.includes(pump.pump_id)
    if (alreadySelected) {
      setSelectedPumpIds((prev) => prev.filter((id) => id !== pump.pump_id))
      return
    }
    setSelectedPumpIds((prev) => [...prev, pump.pump_id])
    setPumpDrafts((prev) => ({
      ...prev,
      [pump.pump_id]: buildDraftForPump(pump, prev[pump.pump_id], true),
    }))
  }

  const handleSelectAllAvailable = () => {
    const available = stationPumps.filter((p) => !activePumpIds.has(p.pump_id))
    if (available.length === 0) return
    if (selectedPumpIds.length === available.length) {
      setSelectedPumpIds([])
      return
    }
    const nextIds = available.map((p) => p.pump_id)
    setSelectedPumpIds(nextIds)
    setPumpDrafts((prev) => {
      const next = { ...prev }
      for (const p of available) {
        next[p.pump_id] = buildDraftForPump(p, prev[p.pump_id], true)
      }
      return next
    })
  }

  const updateDraftField = (pumpIdVal: number, field: keyof StartPumpDraft, val: string) => {
    setPumpDrafts((prev) => {
      const current = prev[pumpIdVal]
      if (!current) return prev
      return {
        ...prev,
        [pumpIdVal]: {
          ...current,
          [field]: val,
        },
      }
    })
  }

  const syncAllSelectedToAuto = () => {
    setPumpDrafts((prev) => {
      const next = { ...prev }
      for (const pid of selectedPumpIds) {
        const pm = pumps.find((p) => p.pump_id === pid)
        if (pm) next[pid] = buildDraftForPump(pm, prev[pid], true)
      }
      return next
    })
    toast.success("Synced Physical = Auto", "All selected pumps & nozzles updated to latest auto baseline")
  }

  const selectedPumpsList = selectedPumpIds
    .map((pid) => pumps.find((p) => p.pump_id === pid))
    .filter((p): p is Pump => Boolean(p))

  const hasAnyVariance = selectedPumpIds.some((pid) => {
    const d = pumpDrafts[pid]
    if (!d) return false
    const pMeter = (parseFloat(d.physicalNozzle1Text) || 0) + (parseFloat(d.physicalNozzle2Text) || 0)
    const mDiff = exactDecimalDiff(pMeter, d.baseline.autoOpeningMeter)
    const dDiff = exactDecimalDiff(parseFloat(d.physicalDipText) || 0, d.baseline.autoOpeningDipLiters)
    const fDiff = exactDecimalDiff(parseFloat(d.physicalFloatText) || 0, d.baseline.autoCashFloat)
    return Math.abs(mDiff) >= 0.01 || Math.abs(dDiff) >= 1 || Math.abs(fDiff) >= 1
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (selectedPumpsList.length === 0 || !attendantId) {
      toast.error("Required Fields", "Select at least one fuel pump and an attendant")
      return
    }
    const occupied = selectedPumpsList.find((p) => activePumpIds.has(p.pump_id))
    if (occupied) {
      toast.error("Pump Already Active", `${occupied.pump_name} already has an open shift`)
      return
    }

    setLoading(true)
    try {
      const nowIso = new Date().toISOString()
      const shiftPayloads: Array<Record<string, unknown>> = []
      const dipPayloads: Array<Record<string, unknown>> = []
      const loggedTankKeys = new Set<string>()

      for (const pump of selectedPumpsList) {
        const draft = pumpDrafts[pump.pump_id] || buildDraftForPump(pump, undefined, true)
        const b = draft.baseline
        const nozzlesCfg = getNozzlesForPump(pump.pump_id, {
          fuel_type_id: pump.fuel_type_id,
          fuel_name: pump.fuel_type?.fuel_name,
          price_per_liter: pump.fuel_type?.price_per_liter,
          color_code: pump.fuel_type?.color_code,
        })

        const physicalN1 = parseFloat(draft.physicalNozzle1Text) || 0
        const physicalN2 = parseFloat(draft.physicalNozzle2Text) || 0
        const physicalMeter = Number((physicalN1 + physicalN2).toFixed(3))
        const physicalDip = parseFloat(draft.physicalDipText) || 0
        const physicalFloat = parseFloat(draft.physicalFloatText) || 0
        const physicalSalesDisplay = parseFloat(draft.physicalSalesDisplayText) || 0
        const exactRate = parseFloat(draft.exactPriceText) || b.exactFuelPrice || 0

        const diffN1 = exactDecimalDiff(physicalN1, b.autoOpeningNozzle1)
        const diffN2 = exactDecimalDiff(physicalN2, b.autoOpeningNozzle2)
        const meterDiff = exactDecimalDiff(physicalMeter, b.autoOpeningMeter)
        const dipDiff = exactDecimalDiff(physicalDip, b.autoOpeningDipLiters)
        const floatDiff = exactDecimalDiff(physicalFloat, b.autoCashFloat)
        const salesDiff = exactDecimalDiff(physicalSalesDisplay, b.autoSalesDisplay)

        const nozzlesAudit: NozzleOpeningReading[] = [
          {
            nozzleNumber: 1,
            nozzleLabel: formatPumpNozzleName(pump.pump_name, 1, nozzlesCfg[0]?.nozzleLabel),
            fuelTypeId: nozzlesCfg[0]?.fuelTypeId ?? pump.fuel_type_id ?? null,
            fuelName: nozzlesCfg[0]?.fuelName || pump.fuel_type?.fuel_name || "Fuel",
            pricePerLiter: Number(nozzlesCfg[0]?.pricePerLiter || exactRate),
            autoMeter: b.autoOpeningNozzle1,
            physicalMeter: physicalN1,
            meterDiff: diffN1,
          },
          {
            nozzleNumber: 2,
            nozzleLabel: formatPumpNozzleName(pump.pump_name, 2, nozzlesCfg[1]?.nozzleLabel),
            fuelTypeId: nozzlesCfg[1]?.fuelTypeId ?? pump.fuel_type_id ?? null,
            fuelName: nozzlesCfg[1]?.fuelName || pump.fuel_type?.fuel_name || "Fuel",
            pricePerLiter: Number(nozzlesCfg[1]?.pricePerLiter || exactRate),
            autoMeter: b.autoOpeningNozzle2,
            physicalMeter: physicalN2,
            meterDiff: diffN2,
          },
        ]

        const handoverAudit = serializeOpeningAuditNotes(
          {
            version: 1,
            autoMeter: b.autoOpeningMeter,
            physicalMeter,
            meterDiff,
            autoDipLiters: b.autoOpeningDipLiters,
            physicalDipLiters: physicalDip,
            dipDiffLiters: dipDiff,
            autoCashFloat: b.autoCashFloat,
            physicalCashFloat: physicalFloat,
            floatDiff,
            autoSalesDisplay: b.autoSalesDisplay,
            physicalSalesDisplay,
            salesDisplayDiff: salesDiff,
            exactFuelPrice: exactRate,
            baselineSource: `${b.dipAnchorLabel} (${b.dipAnchorLiters} L) + Refills (${b.refillsSinceAnchor} L) - Sales (${b.salesSinceAnchor} L)`,
            latestRefillCode: b.latestRefillCode || null,
            nozzles: nozzlesAudit,
            recordedAt: nowIso,
          },
          openRemark
        )

        shiftPayloads.push({
          station_id: stationId,
          pump_id: pump.pump_id,
          shift_id: shiftId,
          attendant_id: attendantId,
          opening_reading: physicalMeter,
          opening_dipstick_reading: physicalDip,
          opening_cash_float: physicalFloat,
          opening_sales_amount: physicalSalesDisplay,
          fuel_price_per_liter: exactRate,
          handover_notes: handoverAudit,
          opening_time: nowIso,
          is_closed: false,
          amount_received: 0,
        })

        const ftId = pump.fuel_type_id || pump.fuel_type?.fuel_type_id
        if (ftId && (physicalDip > 0 || b.autoOpeningDipLiters > 0)) {
          const tankDedupeKey = draft.tank ? `tank-${draft.tank.tankId}` : `pump-${pump.pump_id}`
          if (!loggedTankKeys.has(tankDedupeKey)) {
            loggedTankKeys.add(tankDedupeKey)
            const rawDipNote = `Shift open ${draft.tank ? draft.tank.tankName : pump.pump_name}: Physical ${physicalDip} L vs Auto ${b.autoOpeningDipLiters} L (Diff ${dipDiff >= 0 ? "+" : ""}${dipDiff} L)`
            const dipNote = draft.tank ? appendTankTagToNotes(rawDipNote, draft.tank) : rawDipNote
            dipPayloads.push({
              station_id: stationId,
              fuel_type_id: ftId,
              reading_liters: physicalDip,
              reading_type: "shift_open",
              recorded_by: attendantId,
              notes: dipNote,
            })
          }
        }
      }

      if (onSaveBatch) {
        await onSaveBatch(shiftPayloads, dipPayloads)
      } else {
        for (const payload of shiftPayloads) {
          await onSave(payload)
        }
        if (supabase && dipPayloads.length > 0) {
          await supabase.from("dip_readings").insert(dipPayloads)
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
            {selectedPumpsList.length > 0
              ? hasAnyVariance
                ? `${selectedPumpsList.length} pump(s) ready · variance audit-logged cleanly`
                : `${selectedPumpsList.length} pump(s) reconciled cleanly (${selectedPumpsList.length * 2} nozzles)`
              : "Check 1 or more pumps assigned to this attendant"}
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" form="start-shift-form" loading={loading} variant="aurora" size="sm">
              <Play className="w-3.5 h-3.5" /> Start{" "}
              {selectedPumpsList.length > 1 ? `${selectedPumpsList.length} Pumps` : "Shift"} &amp; Log Dips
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
                setSelectedPumpIds([])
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

        {/* Multi-Pump Assignment Grid (An attendant can operate 1 or multiple pumps) */}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500">
              Assign Fuel Dispensers / Pumps * ({selectedPumpsList.length} selected · {selectedPumpsList.length * 2} nozzles)
            </label>
            <div className="flex items-center gap-2">
              {syncingTelemetry && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-600">
                  <Loader2 className="w-3 h-3 animate-spin" /> Syncing Tanks &amp; Dips...
                </span>
              )}
              <button
                type="button"
                onClick={handleSelectAllAvailable}
                className="px-2.5 py-0.5 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 text-[10px] font-bold border border-blue-200 transition"
              >
                {selectedPumpIds.length > 0 &&
                selectedPumpIds.length === stationPumps.filter((p) => !activePumpIds.has(p.pump_id)).length
                  ? "Clear Selection"
                  : "Select All Available"}
              </button>
            </div>
          </div>

          {stationPumps.length === 0 ? (
            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-2xl text-xs font-bold text-amber-800">
              No active pumps configured for this station
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {stationPumps.map((pump) => {
                const isOccupied = activePumpIds.has(pump.pump_id)
                const isSelected = selectedPumpIds.includes(pump.pump_id)
                const linkedTk = resolveTankForPump(
                  undergroundTanks,
                  pump.pump_id,
                  pump.station_id || stationId,
                  pump.fuel_type_id
                )
                return (
                  <button
                    key={pump.pump_id}
                    type="button"
                    disabled={isOccupied}
                    onClick={() => handleTogglePump(pump)}
                    className={`p-3 rounded-2xl border-2 text-left transition-all relative ${
                      isOccupied
                        ? "border-slate-200 bg-slate-100/80 opacity-60 cursor-not-allowed"
                        : isSelected
                        ? "border-emerald-500 bg-emerald-50/90 shadow-sm ring-2 ring-emerald-500/15"
                        : "border-slate-200/80 bg-white hover:border-blue-300"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <Fuel className={`w-4 h-4 ${isSelected ? "text-emerald-600" : "text-slate-400"}`} />
                      {isOccupied ? (
                        <span className="text-[8.5px] font-black px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700">
                          IN SHIFT
                        </span>
                      ) : isSelected ? (
                        <span className="text-[8.5px] font-black px-1.5 py-0.5 rounded-full bg-emerald-600 text-white">
                          ASSIGNED
                        </span>
                      ) : (
                        <span className="text-[8.5px] font-bold px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-500">
                          2 NOZZLES
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-black text-slate-800">{pump.pump_name}</p>
                    {pump.fuel_type && (
                      <p className="text-[10px] font-bold mt-0.5" style={{ color: pump.fuel_type.color_code }}>
                        {pump.fuel_type.fuel_name} · {formatExactPrice(pump.fuel_type.price_per_liter)}/L
                      </p>
                    )}
                    {linkedTk && (
                      <p className="text-[9.5px] font-bold text-slate-500 mt-0.5 truncate">
                        {linkedTk.tankName}
                      </p>
                    )}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Per-Pump Detailed Dual-Nozzle Meters + Underground Tank Auto & Manual Dips */}
        {selectedPumpsList.length > 0 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3.5 py-2 rounded-2xl border border-slate-200/80">
              <h3 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                <Scale className="w-4 h-4 text-blue-600" />
                Detailed Nozzle Meters (N1 &amp; N2) &amp; Tank Dips ({selectedPumpsList.length} Pump{selectedPumpsList.length > 1 ? "s" : ""})
              </h3>
              <button
                type="button"
                onClick={syncAllSelectedToAuto}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 text-[10px] font-bold border border-blue-200 transition"
              >
                <RotateCcw className="w-3 h-3" /> Sync All Physical = Auto
              </button>
            </div>

            {selectedPumpsList.map((pump) => {
              const draft = pumpDrafts[pump.pump_id] || buildDraftForPump(pump, undefined, true)
              const b = draft.baseline
              const nozzlesCfg = getNozzlesForPump(pump.pump_id, {
                fuel_type_id: pump.fuel_type_id,
                fuel_name: pump.fuel_type?.fuel_name,
                price_per_liter: pump.fuel_type?.price_per_liter,
                color_code: pump.fuel_type?.color_code,
              })

              const physicalN1 = parseFloat(draft.physicalNozzle1Text) || 0
              const physicalN2 = parseFloat(draft.physicalNozzle2Text) || 0
              const physicalMeter = Number((physicalN1 + physicalN2).toFixed(3))
              const physicalDip = parseFloat(draft.physicalDipText) || 0
              const physicalFloat = parseFloat(draft.physicalFloatText) || 0
              const physicalSalesDisplay = parseFloat(draft.physicalSalesDisplayText) || 0
              const exactRate = parseFloat(draft.exactPriceText) || b.exactFuelPrice || 0

              const diffN1 = exactDecimalDiff(physicalN1, b.autoOpeningNozzle1)
              const diffN2 = exactDecimalDiff(physicalN2, b.autoOpeningNozzle2)
              const meterDiff = exactDecimalDiff(physicalMeter, b.autoOpeningMeter)
              const dipDiff = exactDecimalDiff(physicalDip, b.autoOpeningDipLiters)
              const floatDiff = exactDecimalDiff(physicalFloat, b.autoCashFloat)
              const salesDisplayDiff = exactDecimalDiff(physicalSalesDisplay, b.autoSalesDisplay)
              const meterDiffKes = exactRate > 0 ? meterDiff * exactRate : 0
              const dipDiffKes = exactRate > 0 ? dipDiff * exactRate : 0

              return (
                <div
                  key={pump.pump_id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3.5 shadow-sm"
                >
                  {/* Pump & Underground Tank Telemetry Strip */}
                  <div className="rounded-xl bg-gradient-to-r from-[#071b45] via-[#0c265c] to-[#065f46] text-white p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Fuel className="w-4 h-4 text-emerald-300" />
                        <span className="text-xs font-black">
                          {pump.pump_name} · {pump.fuel_type?.fuel_name || "Fuel"}
                          {draft.tank ? ` (${draft.tank.tankName})` : ""}
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-white/15 border border-white/25 text-[10px] font-bold">
                        {b.latestRefillCode
                          ? `Latest Refill: ${b.latestRefillCode} (+${b.latestRefillLiters.toLocaleString()} L)`
                          : b.dipAnchorLabel}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10.5px]">
                      <div className="bg-white/10 rounded-lg px-2 py-1">
                        <p className="text-sky-200 text-[9px] uppercase font-bold">{b.dipAnchorLabel}</p>
                        <p className="font-mono font-black">{b.dipAnchorLiters.toLocaleString()} L</p>
                      </div>
                      <div className="bg-white/10 rounded-lg px-2 py-1">
                        <p className="text-emerald-200 text-[9px] uppercase font-bold">+ Refills</p>
                        <p className="font-mono font-black text-emerald-300">+{b.refillsSinceAnchor.toLocaleString()} L</p>
                      </div>
                      <div className="bg-white/10 rounded-lg px-2 py-1">
                        <p className="text-amber-200 text-[9px] uppercase font-bold">− Tank Sales</p>
                        <p className="font-mono font-black text-amber-200">−{b.salesSinceAnchor.toLocaleString()} L</p>
                      </div>
                      <div className="bg-emerald-500/30 border border-emerald-300/40 rounded-lg px-2 py-1">
                        <p className="text-emerald-100 text-[9px] uppercase font-bold">= Auto Open Dip</p>
                        <p className="font-mono font-black text-white">{b.autoOpeningDipLiters.toLocaleString()} L</p>
                      </div>
                    </div>
                  </div>

                  {/* Dual Nozzles: Nozzle A & Nozzle B */}
                  <div className="p-3 rounded-xl bg-[#f8fbff] border border-blue-100 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-black text-slate-800 flex items-center gap-1.5">
                        <Gauge className="w-3.5 h-3.5 text-blue-600" /> {pump.pump_name} Dual-Nozzle Start Meters (Nozzle A &amp; B)
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black font-mono ${
                          Math.abs(meterDiff) < 0.01
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        Combined Diff: {meterDiff >= 0 ? "+" : ""}
                        {meterDiff.toFixed(2)} L ({exactRate > 0 ? formatExactPrice(meterDiffKes, { signed: true }) : "—"})
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      <div className="p-2.5 rounded-xl bg-white border border-blue-200/80 space-y-1.5">
                        <div className="flex items-center justify-between text-[10.5px]">
                          <span className="font-black text-blue-800">• {formatPumpNozzleName(pump.pump_name, 1, nozzlesCfg[0]?.nozzleLabel)}</span>
                          <span className="font-mono font-bold text-slate-600">
                            Auto {b.autoOpeningNozzle1.toLocaleString()} · Diff {diffN1 >= 0 ? "+" : ""}
                            {diffN1.toFixed(2)}
                          </span>
                        </div>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={draft.physicalNozzle1Text}
                          onChange={(e) => {
                            if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) {
                              updateDraftField(pump.pump_id, "physicalNozzle1Text", e.target.value)
                            }
                          }}
                          className="w-full px-3 py-1.5 bg-[#f8faff] border-2 border-blue-200 focus:border-blue-500 rounded-lg text-sm font-black font-mono text-slate-900 outline-none"
                          placeholder={`${pump.pump_name} Nozzle A START meter`}
                        />
                      </div>

                      <div className="p-2.5 rounded-xl bg-white border border-indigo-200/80 space-y-1.5">
                        <div className="flex items-center justify-between text-[10.5px]">
                          <span className="font-black text-indigo-800">• {formatPumpNozzleName(pump.pump_name, 2, nozzlesCfg[1]?.nozzleLabel)}</span>
                          <span className="font-mono font-bold text-slate-600">
                            Auto {b.autoOpeningNozzle2.toLocaleString()} · Diff {diffN2 >= 0 ? "+" : ""}
                            {diffN2.toFixed(2)}
                          </span>
                        </div>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={draft.physicalNozzle2Text}
                          onChange={(e) => {
                            if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) {
                              updateDraftField(pump.pump_id, "physicalNozzle2Text", e.target.value)
                            }
                          }}
                          className="w-full px-3 py-1.5 bg-[#f8faff] border-2 border-indigo-200 focus:border-indigo-500 rounded-lg text-sm font-black font-mono text-slate-900 outline-none"
                          placeholder={`${pump.pump_name} Nozzle B START meter (0 if unused)`}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Underground Tank Opening Dip (Auto Figure + Manual Entry) */}
                  <div className="p-3 rounded-xl bg-[#f6fffb] border border-emerald-100 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-black text-slate-800 flex items-center gap-1.5">
                        <Droplet className="w-3.5 h-3.5 text-emerald-600" />
                        Opening Tank Dipstick · {draft.tank ? draft.tank.tankName : pump.fuel_type?.fuel_name || "Tank"}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black font-mono ${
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
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="p-2 rounded-lg bg-white border border-slate-200">
                        <p className="text-[9.5px] font-bold text-slate-500 uppercase">Auto Opening Book Dip</p>
                        <p className="text-sm font-black font-mono text-emerald-800">{b.autoOpeningDipLiters.toLocaleString()} L</p>
                      </div>
                      <div>
                        <label className="block text-[9.5px] font-bold text-emerald-700 uppercase mb-1">
                          Manual Physical Opening Dip (L)
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={draft.physicalDipText}
                          onChange={(e) => {
                            if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) {
                              updateDraftField(pump.pump_id, "physicalDipText", e.target.value)
                            }
                          }}
                          className="w-full px-3 py-1.5 bg-white border-2 border-emerald-200 focus:border-emerald-500 rounded-lg text-sm font-black font-mono text-slate-900 outline-none"
                          placeholder="Physical opening stick dip L"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Float, Display Sales & Price */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="p-2.5 rounded-xl bg-[#f8faff] border border-slate-200/80 space-y-1">
                      <span className="block text-[9.5px] font-bold text-slate-500">
                        Cash Float (Auto: {formatCurrency(b.autoCashFloat)})
                        {floatDiff !== 0 ? ` · Diff ${floatDiff > 0 ? "+" : ""}${floatDiff.toFixed(0)}` : ""}
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={draft.physicalFloatText}
                        onChange={(e) => {
                          if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) {
                            updateDraftField(pump.pump_id, "physicalFloatText", e.target.value)
                          }
                        }}
                        className="w-full px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-black font-mono text-slate-900 outline-none focus:border-blue-500"
                      />
                    </div>
                    <div className="p-2.5 rounded-xl bg-[#f8faff] border border-slate-200/80 space-y-1">
                      <span className="block text-[9.5px] font-bold text-slate-500">
                        Display Sales (Auto: {formatCurrency(b.autoSalesDisplay)})
                        {salesDisplayDiff !== 0 ? ` · Diff ${salesDisplayDiff > 0 ? "+" : ""}${salesDisplayDiff.toFixed(0)}` : ""}
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={draft.physicalSalesDisplayText}
                        onChange={(e) => {
                          if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) {
                            updateDraftField(pump.pump_id, "physicalSalesDisplayText", e.target.value)
                          }
                        }}
                        className="w-full px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-black font-mono text-slate-900 outline-none focus:border-blue-500"
                      />
                    </div>
                    <div className="p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-1">
                      <span className="block text-[9.5px] font-bold text-emerald-700">Locked Tariff KES/L</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={draft.exactPriceText}
                        onChange={(e) => {
                          if (e.target.value === "" || /^\d*\.?\d{0,6}$/.test(e.target.value)) {
                            updateDraftField(pump.pump_id, "exactPriceText", e.target.value)
                          }
                        }}
                        className="w-full px-2.5 py-1 bg-white border border-emerald-300 rounded-lg text-xs font-black font-mono text-emerald-900 outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* Audit Observation Note */}
        <input
          type="text"
          value={openRemark}
          onChange={(e) => setOpenRemark(e.target.value)}
          placeholder="Optional opening remark (e.g., meter seals & underground tank dipsticks verified)..."
          className="w-full px-3.5 py-2 bg-[#f8faff] border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder-slate-400 focus:border-blue-500 outline-none"
        />
      </form>
    </UltraModalShell>
  )
}

/**
 * Small inline adder sub-component for LUBES & GASES tables inside EndShiftModal.
 */
function NonFuelWorksheetCard({
  title,
  accent,
  icon,
  items,
  total,
  itemPlaceholder,
  onAdd,
  onRemove,
}: {
  title: string
  accent: "amber" | "sky"
  icon: React.ReactNode
  items: NonFuelLineItem[]
  total: number
  itemPlaceholder: string
  onAdd: (item: NonFuelLineItem) => void
  onRemove: (idx: number) => void
}) {
  const [qtyText, setQtyText] = useState("1")
  const [nameText, setNameText] = useState("")
  const [amtText, setAmtText] = useState("")

  const borderCls = accent === "amber" ? "border-amber-200/80" : "border-sky-200/80"
  const badgeCls = accent === "amber" ? "bg-amber-100 text-amber-800" : "bg-sky-100 text-sky-800"

  const handleQuickAdd = () => {
    const q = Math.max(1, parseFloat(qtyText) || 1)
    const cleanName = nameText.trim()
    const amt = parseFloat(amtText) || 0
    if (!cleanName || amt <= 0) {
      toast.error("Incomplete Item", `Enter ${title.toLowerCase()} item name and amount`)
      return
    }
    onAdd({
      id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      qty: q,
      item: cleanName,
      amount: Number(amt.toFixed(2)),
      source: "manual",
    })
    setQtyText("1")
    setNameText("")
    setAmtText("")
  }

  return (
    <div className={`bg-white rounded-2xl border ${borderCls} p-3.5 space-y-2.5 shadow-sm`}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
          {icon} {title}
        </h3>
        <span className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-black font-mono ${badgeCls}`}>
          Total: {formatExactPrice(total)}
        </span>
      </div>

      {items.length > 0 ? (
        <div className="rounded-xl border border-slate-200/80 overflow-hidden">
          <table className="w-full text-[11px]">
            <thead className="bg-slate-50 text-[9.5px] font-extrabold text-slate-500 uppercase">
              <tr>
                <th className="py-1.5 px-2 text-center w-12">QTY</th>
                <th className="py-1.5 px-2 text-left">ITEM</th>
                <th className="py-1.5 px-2 text-right w-24">AMOUNT</th>
                <th className="py-1.5 px-1 w-7" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((row, idx) => (
                <tr key={row.id || `${idx}-${row.item}`} className="hover:bg-slate-50/70">
                  <td className="py-1.5 px-2 text-center font-mono font-bold text-slate-700">{row.qty}</td>
                  <td className="py-1.5 px-2 font-semibold text-slate-800">
                    {row.item}
                    {row.source === "db" && (
                      <span className="ml-1.5 text-[9px] font-bold px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                        POS
                      </span>
                    )}
                  </td>
                  <td className="py-1.5 px-2 text-right font-mono font-black text-slate-900">
                    {row.amount.toLocaleString("en-KE", { maximumFractionDigits: 2 })}
                  </td>
                  <td className="py-1.5 px-1 text-right">
                    <button
                      type="button"
                      onClick={() => onRemove(idx)}
                      className="p-1 text-slate-400 hover:text-rose-600 transition"
                      title="Remove line"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-[11px] text-slate-400 italic py-1.5 px-2 bg-slate-50/80 rounded-xl border border-dashed border-slate-200">
          No {title.toLowerCase()} POS sales recorded in this shift window — add manual item below if any.
        </p>
      )}

      {/* Quick Inline Adder */}
      <div className="grid grid-cols-12 gap-1.5 pt-0.5">
        <input
          type="text"
          inputMode="decimal"
          value={qtyText}
          onChange={(e) => {
            if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) setQtyText(e.target.value)
          }}
          placeholder="Qty"
          className="col-span-2 px-2 py-1.5 bg-[#f8faff] border border-slate-200 rounded-lg text-[11px] font-bold text-center font-mono outline-none focus:border-blue-500"
        />
        <input
          type="text"
          value={nameText}
          onChange={(e) => setNameText(e.target.value)}
          placeholder={itemPlaceholder}
          className="col-span-5 px-2.5 py-1.5 bg-[#f8faff] border border-slate-200 rounded-lg text-[11px] font-semibold outline-none focus:border-blue-500"
        />
        <input
          type="text"
          inputMode="decimal"
          value={amtText}
          onChange={(e) => {
            if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) setAmtText(e.target.value)
          }}
          placeholder="Amount"
          className="col-span-3 px-2 py-1.5 bg-[#f8faff] border border-slate-200 rounded-lg text-[11px] font-bold text-right font-mono outline-none focus:border-blue-500"
        />
        <button
          type="button"
          onClick={handleQuickAdd}
          className="col-span-2 inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 hover:bg-blue-700 text-white text-[10.5px] font-bold transition"
          title={`Add ${title} item`}
        >
          <Plus className="w-3 h-3" /> Add
        </button>
      </div>
    </div>
  )
}

/**
 * Super-Ultra Multi-Nozzle Attendant Close Shift & Shift Summary Report Reconciliation Modal.
 * Supports closing 1 or ALL open nozzles worked by a pump attendant in a shift window,
 * automatically pulling POS Fuel sales, Lubes (`lubricant_sales`), Gases (`gas_sales`),
 * RTT deduction, Tank Dipstick flow, Invoices, M-Pesa, Visa, Expenses, and Cash Coins + Notes,
 * and printing the exact A4 SHIFT SUMMARY REPORT for every pump attendant.
 */
export function EndShiftModal({
  shift,
  allShifts,
  onSave,
  onSaveBatch,
  onDraftSaved,
  onClose,
}: {
  shift: PumpShift
  allShifts?: PumpShift[]
  onSave: (data: Record<string, unknown>) => Promise<void>
  onSaveBatch?: (items: ShiftBatchCloseItem[]) => Promise<void>
  onDraftSaved?: (updatedShifts: Array<{ pump_shift_id: number; handover_notes: string }>) => void
  onClose: () => void
}) {
  const [loading, setLoading] = useState(false)
  const [savingDraft, setSavingDraft] = useState(false)
  const [loadingTelemetry, setLoadingTelemetry] = useState(true)

  // Candidate open shifts for this same attendant & station
  const [discoveredSiblings, setDiscoveredSiblings] = useState<PumpShift[]>(() => {
    const provided = (allShifts || []).filter(
      (s) =>
        !s.is_closed &&
        s.attendant_id === shift.attendant_id &&
        s.station_id === shift.station_id &&
        s.shift_id === shift.shift_id
    )
    if (provided.some((s) => s.pump_shift_id === shift.pump_shift_id)) {
      return provided
    }
    return [shift]
  })

  // Restore any saved [SHIFT_DRAFT] across this attendant's open shifts so work resumes seamlessly
  const initialDraft = useMemo<ShiftDraftRecord | null>(() => {
    const candidates = discoveredSiblings
      .map((s) => parseShiftDraftNotes(s.handover_notes))
      .filter((d): d is ShiftDraftRecord => Boolean(d && d.savedAt))
    if (candidates.length === 0) return null
    return candidates.sort((a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime())[0]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const [lastDraftSavedAt, setLastDraftSavedAt] = useState<string | null>(() => initialDraft?.savedAt || null)
  const [restoredFromDraft, setRestoredFromDraft] = useState<boolean>(() => Boolean(initialDraft))

  const [selectedShiftIds, setSelectedShiftIds] = useState<number[]>(() => {
    if (initialDraft?.selectedShiftIds?.length) {
      const valid = initialDraft.selectedShiftIds.filter((id) =>
        discoveredSiblings.some((s) => s.pump_shift_id === id)
      )
      if (valid.length > 0) return valid
    }
    return discoveredSiblings.map((s) => s.pump_shift_id)
  })

  const includedShifts = useMemo(
    () => discoveredSiblings.filter((s) => selectedShiftIds.includes(s.pump_shift_id)),
    [discoveredSiblings, selectedShiftIds]
  )

  // Dual-Nozzle lines (Nozzle 1 & Nozzle 2 per Pump, plus optional price-split rows)
  const [nozzleDrafts, setNozzleDrafts] = useState<NozzleEditableDraft[]>(() => {
    if (initialDraft?.nozzleDrafts?.length) {
      const baseRows = discoveredSiblings.flatMap((s) => buildDualNozzleDraftsForShift(s))
      const savedByKey = new Map(initialDraft.nozzleDrafts.map((d) => [d.lineKey, d]))
      const merged = baseRows.map((b) => savedByKey.get(b.lineKey) || b)
      const splitRows = initialDraft.nozzleDrafts.filter(
        (d) => d.isSplit && discoveredSiblings.some((s) => s.pump_shift_id === d.pumpShiftId)
      )
      return [...merged, ...splitRows]
    }
    return discoveredSiblings.flatMap((s) => buildDualNozzleDraftsForShift(s))
  })

  // Lubes & Gases lines
  const [lubesLines, setLubesLines] = useState<NonFuelLineItem[]>(() => initialDraft?.lubesLines || [])
  const [gasesLines, setGasesLines] = useState<NonFuelLineItem[]>(() => initialDraft?.gasesLines || [])

  // RTT (Return to Tank) + Tank Dipstick + Float
  const [rttLitersText, setRttLitersText] = useState(() => initialDraft?.rttLitersText ?? "0")
  const [rttPriceText, setRttPriceText] = useState(
    () => initialDraft?.rttPriceText ?? String(shift.fuel_price_per_liter || shift.pump?.fuel_type?.price_per_liter || 0)
  )
  const [rttTankReturnLiters, setRttTankReturnLiters] = useState(() => initialDraft?.rttTankReturnLiters ?? 0)
  const [rttEventsCount, setRttEventsCount] = useState(0)
  const [closingDipText, setClosingDipText] = useState(() => initialDraft?.closingDipText ?? "")
  const [closingFloatText, setClosingFloatText] = useState(
    () => initialDraft?.closingFloatText ?? String(shift.opening_cash_float || 0)
  )

  // Payments Section (exact sheet breakdown)
  const [invoicesText, setInvoicesText] = useState(() => initialDraft?.invoicesText ?? "0")
  const [mpesaText, setMpesaText] = useState(() => initialDraft?.mpesaText ?? "0")
  const [visaDetailText, setVisaDetailText] = useState(() => initialDraft?.visaDetailText ?? "")
  const [visaTotalText, setVisaTotalText] = useState(() => initialDraft?.visaTotalText ?? "0")
  const [expensesDetailText, setExpensesDetailText] = useState(() => initialDraft?.expensesDetailText ?? "")
  const [expensesTotalText, setExpensesTotalText] = useState(() => initialDraft?.expensesTotalText ?? "0")
  const [cashCoinsText, setCashCoinsText] = useState(() => initialDraft?.cashCoinsText ?? "0")
  const [cashNotesText, setCashNotesText] = useState(() => initialDraft?.cashNotesText ?? "0")

  // Sign-off fields
  const [timeOutText, setTimeOutText] = useState(
    () =>
      initialDraft?.timeOutText ||
      new Date().toLocaleTimeString("en-US", {
        timeZone: "Africa/Nairobi",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      })
  )
  const [checkedByText, setCheckedByText] = useState(() => initialDraft?.checkedByText ?? "")
  const [handoverNotes, setHandoverNotes] = useState(() => initialDraft?.remarks ?? "")
  const [showConfirm, setShowConfirm] = useState(false)
  const [autoPrintOnClose, setAutoPrintOnClose] = useState(true)
  const [modalTheme, setModalTheme] = useState<"theme2" | "theme1">("theme2")

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("alphaplus_close_shift_theme")
      if (saved === "theme1" || saved === "theme2") {
        setModalTheme(saved)
      }
    } catch {
      // Ignore storage access restrictions
    }
  }, [])

  const toggleModalTheme = () => {
    setModalTheme((prev) => {
      const next = prev === "theme2" ? "theme1" : "theme2"
      try {
        window.localStorage.setItem("alphaplus_close_shift_theme", next)
      } catch {
        // Ignore storage access restrictions
      }
      return next
    })
  }

  useEffect(() => {
    if (modalTheme !== "theme2") return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [modalTheme, onClose])

  // Live DB telemetry cache per pump_shift_id + station expenses
  const [posByShiftMap, setPosByShiftMap] = useState<
    Record<
      number,
      {
        count: number
        liters: number
        amount: number
        mpesa: number
        credit: number
        visa: number
        cash: number
      }
    >
  >({})
  const [midShiftRefillsLiters, setMidShiftRefillsLiters] = useState(0)
  const [midShiftRefillCodes, setMidShiftRefillCodes] = useState<string[]>([])
  const [salesAnnex, setSalesAnnex] = useState<PrintableShiftSaleItem[]>([])
  const [stationExpenseHint, setStationExpenseHint] = useState<{ total: number; detail: string }>({
    total: 0,
    detail: "",
  })
  const [c2bStationUnlinkedHint, setC2bStationUnlinkedHint] = useState<{ count: number; total: number }>({
    count: 0,
    total: 0,
  })
  const [telemetrySeeded, setTelemetrySeeded] = useState(false)

  const openAudit = useMemo(() => parseOpeningAuditNotes(shift.handover_notes), [shift.handover_notes])

  // Discover open sibling shifts if caller didn't pass `allShifts`
  useEffect(() => {
    let mounted = true
    const loadSiblingsIfNeeded = async () => {
      if (!supabase || (allShifts && allShifts.length > 0)) return
      const { data } = await supabase
        .from("pump_shifts")
        .select(
          "*, pump:pumps(pump_name, fuel_type_id, fuel_type:fuel_types(fuel_type_id, fuel_name, color_code, price_per_liter)), shift:shifts(*), attendant:users_new(full_name), station:stations(station_name, station_code)"
        )
        .eq("attendant_id", shift.attendant_id)
        .eq("station_id", shift.station_id)
        .eq("shift_id", shift.shift_id)
        .eq("is_closed", false)
      if (!mounted || !data || data.length === 0) return
      const list = data as PumpShift[]
      setDiscoveredSiblings(list)
      setSelectedShiftIds(list.map((s) => s.pump_shift_id))
      setNozzleDrafts((prev) => {
        const existingShiftIds = new Set(prev.map((d) => d.pumpShiftId))
        const missing = list.filter((s) => !existingShiftIds.has(s.pump_shift_id))
        return missing.length > 0 ? [...prev, ...missing.flatMap((s) => buildDualNozzleDraftsForShift(s))] : prev
      })
    }
    loadSiblingsIfNeeded()
    return () => {
      mounted = false
    }
  }, [allShifts, shift.attendant_id, shift.station_id, shift.shift_id])

  const loadShiftTelemetry = React.useCallback(
    async (forceReseed = false) => {
      if (!supabase || discoveredSiblings.length === 0) return
      setLoadingTelemetry(true)
      try {
        const siblingIds = discoveredSiblings.map((s) => s.pump_shift_id)
        const earliestStart = discoveredSiblings.reduce(
          (min, s) => (new Date(s.opening_time).getTime() < new Date(min).getTime() ? s.opening_time : min),
          shift.opening_time
        )
        const primaryFuelTypeId = shift.pump?.fuel_type_id || shift.pump?.fuel_type?.fuel_type_id || null

        const [salesByShiftRes, orphanSalesRes, refillsRes, lubesRes, gasesRes, expensesRes, c2bRes, rawFuelReturns] = await Promise.all([
          supabase
            .from("sales")
            .select(
              "sale_id, pump_shift_id, sale_id_no, created_at, sale_time, mpesa_receipt_number, customer_mobile_no, amount, total_amount, liters_sold, price_per_liter, payment_method, transaction_status"
            )
            .in("pump_shift_id", siblingIds)
            .order("created_at", { ascending: true }),
          supabase
            .from("sales")
            .select(
              "sale_id, pump_shift_id, sale_id_no, created_at, sale_time, mpesa_receipt_number, customer_mobile_no, amount, total_amount, liters_sold, price_per_liter, payment_method, transaction_status"
            )
            .eq("attendant_id", shift.attendant_id)
            .eq("station_id", shift.station_id)
            .is("pump_shift_id", null)
            .gte("created_at", earliestStart)
            .order("created_at", { ascending: true }),
          supabase
            .from("fuel_refills")
            .select("refill_code, quantity_liters, fuel_type_id, delivery_date, created_at")
            .eq("station_id", shift.station_id)
            .gte("delivery_date", earliestStart),
          supabase
            .from("lubricant_sales")
            .select("sale_id, quantity, total_amount, payment_method, created_at, lubricant:lubricants(lubricant_name)")
            .eq("attendant_id", shift.attendant_id)
            .gte("created_at", earliestStart),
          supabase
            .from("gas_sales")
            .select("sale_id, quantity, total_amount, payment_method, created_at, gas:gases(gas_name)")
            .eq("attendant_id", shift.attendant_id)
            .gte("created_at", earliestStart),
          supabase
            .from("expenses")
            .select("expense_id, amount, description, category, created_by, status, created_at")
            .or(`station_id.eq.${shift.station_id},created_by.eq.${shift.attendant_id}`)
            .gte("created_at", earliestStart),
          supabase
            .from("c2b_transactions")
            .select("amount, is_linked, station_id, transaction_time")
            .eq("is_linked", false)
            .gte("transaction_time", earliestStart),
          fetchFuelReturns({
            stationId: shift.station_id,
            attendantId: shift.attendant_id,
            limit: 200,
          }),
        ])

        const seenSaleIds = new Set<number>()
        const mergedSales = [...(salesByShiftRes.data || []), ...(orphanSalesRes.data || [])].filter((row) => {
          if (row.sale_id && seenSaleIds.has(row.sale_id)) return false
          if (row.sale_id) seenSaleIds.add(row.sale_id)
          const st = (row.transaction_status || "").toUpperCase()
          return st !== "FAILED" && st !== "CANCELLED" && st !== "PENDING"
        })
        setSalesAnnex(mergedSales as PrintableShiftSaleItem[])

        const byShift: Record<
          number,
          { count: number; liters: number; amount: number; mpesa: number; credit: number; visa: number; cash: number }
        > = {}
        for (const sh of discoveredSiblings) {
          byShift[sh.pump_shift_id] = { count: 0, liters: 0, amount: 0, mpesa: 0, credit: 0, visa: 0, cash: 0 }
        }

        let totalMpesaFuel = 0
        let totalCreditFuel = 0
        let totalVisaFuel = 0
        let totalCashFuel = 0

        for (const s of mergedSales) {
          const psId = Number(s.pump_shift_id || shift.pump_shift_id)
          const target = byShift[psId] || {
            count: 0,
            liters: 0,
            amount: 0,
            mpesa: 0,
            credit: 0,
            visa: 0,
            cash: 0,
          }
          const shObj = discoveredSiblings.find((d) => d.pump_shift_id === psId) || shift
          const fallbackRate = Number(shObj.fuel_price_per_liter || shObj.pump?.fuel_type?.price_per_liter || 0)
          const amt = Number(s.total_amount ?? s.amount ?? 0)
          const rate = Number(s.price_per_liter || fallbackRate || 0)
          const ltrs =
            s.liters_sold && Number(s.liters_sold) > 0
              ? Number(s.liters_sold)
              : amt > 0 && rate > 0
              ? amt / rate
              : 0

          target.count += 1
          target.amount += amt
          target.liters += ltrs

          const method = (s.payment_method || "").toLowerCase()
          if (method === "mpesa") {
            target.mpesa += amt
            totalMpesaFuel += amt
          } else if (method === "credit") {
            target.credit += amt
            totalCreditFuel += amt
          } else if (method === "visa" || method === "card") {
            target.visa += amt
            totalVisaFuel += amt
          } else {
            target.cash += amt
            totalCashFuel += amt
          }
          byShift[psId] = target
        }
        setPosByShiftMap(byShift)

        const midRefills = (refillsRes.data || []).filter(
          (r) => !primaryFuelTypeId || !r.fuel_type_id || r.fuel_type_id === primaryFuelTypeId
        )
        const refillSum = midRefills.reduce((sum, r) => sum + Number(r.quantity_liters || 0), 0)
        setMidShiftRefillsLiters(Number(refillSum.toFixed(2)))
        setMidShiftRefillCodes(midRefills.map((r) => r.refill_code).filter((c): c is string => Boolean(c)))

        const dbLubes: NonFuelLineItem[] = ((lubesRes.data || []) as Array<Record<string, unknown>>).map((row, idx) => {
          const lubObj = row.lubricant as { lubricant_name?: string } | Array<{ lubricant_name?: string }> | null
          const lubName = Array.isArray(lubObj) ? lubObj[0]?.lubricant_name : lubObj?.lubricant_name
          return {
            id: `db-lube-${row.sale_id || idx}`,
            qty: Number(row.quantity || 1),
            item: lubName || "Lubricant Item",
            amount: Number(row.total_amount || 0),
            paymentMethod: String(row.payment_method || "cash"),
            source: "db",
          }
        })

        const dbGases: NonFuelLineItem[] = ((gasesRes.data || []) as Array<Record<string, unknown>>).map((row, idx) => {
          const gasObj = row.gas as { gas_name?: string } | Array<{ gas_name?: string }> | null
          const gasName = Array.isArray(gasObj) ? gasObj[0]?.gas_name : gasObj?.gas_name
          return {
            id: `db-gas-${row.sale_id || idx}`,
            qty: Number(row.quantity || 1),
            item: gasName || "LPG Cylinder",
            amount: Number(row.total_amount || 0),
            paymentMethod: String(row.payment_method || "mpesa"),
            source: "db",
          }
        })

        const lubesMpesa = dbLubes
          .filter((l) => (l.paymentMethod || "").toLowerCase() === "mpesa")
          .reduce((sum, l) => sum + l.amount, 0)
        const gasesMpesa = dbGases
          .filter((g) => (g.paymentMethod || "").toLowerCase() === "mpesa")
          .reduce((sum, g) => sum + g.amount, 0)
        const lubesVisa = dbLubes
          .filter((l) => {
            const m = (l.paymentMethod || "").toLowerCase()
            return m === "visa" || m === "card"
          })
          .reduce((sum, l) => sum + l.amount, 0)
        const gasesVisa = dbGases
          .filter((g) => {
            const m = (g.paymentMethod || "").toLowerCase()
            return m === "visa" || m === "card"
          })
          .reduce((sum, g) => sum + g.amount, 0)
        const lubesCash = dbLubes
          .filter((l) => {
            const m = (l.paymentMethod || "").toLowerCase()
            return m !== "mpesa" && m !== "credit" && m !== "visa" && m !== "card"
          })
          .reduce((sum, l) => sum + l.amount, 0)
        const gasesCash = dbGases
          .filter((g) => {
            const m = (g.paymentMethod || "").toLowerCase()
            return m !== "mpesa" && m !== "credit" && m !== "visa" && m !== "card"
          })
          .reduce((sum, g) => sum + g.amount, 0)

        const allExpRows = ((expensesRes.data || []) as Array<Record<string, unknown>>).filter(
          (e) => String(e.status || "").toLowerCase() !== "rejected"
        )
        const attExpRows = allExpRows.filter((e) => Number(e.created_by || 0) === shift.attendant_id)
        const otherStationExp = allExpRows.filter((e) => Number(e.created_by || 0) !== shift.attendant_id)
        const attExpTotal = attExpRows.reduce((s, e) => s + Number(e.amount || 0), 0)
        const attExpDetail = attExpRows
          .filter((e) => Number(e.amount || 0) > 0)
          .map((e) => String(Number(e.amount || 0)))
          .join(" + ")
        const otherExpTotal = otherStationExp.reduce((s, e) => s + Number(e.amount || 0), 0)
        const otherExpDetail = otherStationExp
          .filter((e) => Number(e.amount || 0) > 0)
          .map((e) => String(Number(e.amount || 0)))
          .join(" + ")
        setStationExpenseHint({ total: otherExpTotal, detail: otherExpDetail })

        const earliestMs = new Date(earliestStart).getTime()
        const siblingSet = new Set(siblingIds)
        const shiftRttEvents = rawFuelReturns.filter((r) => {
          if (r.pump_shift_id && siblingSet.has(Number(r.pump_shift_id))) return true
          if (!r.pump_shift_id && Number(r.attendant_id) === shift.attendant_id) {
            const retMs = new Date(r.return_time || r.created_at).getTime()
            return Number.isFinite(retMs) && retMs >= earliestMs
          }
          return false
        })
        const rttSumLiters = shiftRttEvents.reduce((s, r) => s + Number(r.liters_returned || 0), 0)
        const rttBackTankLiters = shiftRttEvents
          .filter((r) => r.returned_to_tank !== false)
          .reduce((s, r) => s + Number(r.liters_returned || 0), 0)
        const rttWeightedPrice =
          rttSumLiters > 0
            ? shiftRttEvents.reduce((s, r) => s + Number(r.amount_value || r.liters_returned * r.price_per_liter || 0), 0) /
              rttSumLiters
            : 0
        setRttEventsCount(shiftRttEvents.length)

        const unlinkedStationC2b = (c2bRes.data || []).filter(
          (c) => !c.station_id || c.station_id === shift.station_id
        )
        setC2bStationUnlinkedHint({
          count: unlinkedStationC2b.length,
          total: unlinkedStationC2b.reduce((sum, c) => sum + Number(c.amount || 0), 0),
        })

        // Autofill all database-derived fields on initial open (unless a saved draft exists!) or explicit Re-Sync
        if ((!telemetrySeeded && !restoredFromDraft) || forceReseed) {
          const tableRows = !forceReseed
            ? await fetchShiftNozzleReadingsFromDb(supabase, siblingIds)
            : []
          const savedTableByKey = new Map(tableRows.map((r) => [r.line_key, r]))

          setLubesLines(dbLubes)
          setGasesLines(dbGases)
          if (rttSumLiters > 0 || forceReseed) {
            setRttLitersText(String(Number(rttSumLiters.toFixed(3))))
            setRttTankReturnLiters(Number(rttBackTankLiters.toFixed(3)))
            if (rttWeightedPrice > 0) {
              setRttPriceText(String(Number(rttWeightedPrice.toFixed(2))))
            }
          }
          setNozzleDrafts((prev) =>
            prev.map((row) => {
              const savedTableRow = savedTableByKey.get(row.lineKey)
              if (savedTableRow && !forceReseed) {
                return {
                  ...row,
                  startMeterText: String(savedTableRow.start_meter),
                  stopMeterText: String(savedTableRow.manual_stop_meter),
                  priceText: String(savedTableRow.price_per_liter),
                }
              }
              if (row.nozzleNumber !== 1 || row.isSplit) return row
              const pLiters = byShift[row.pumpShiftId]?.liters || 0
              const rttHere = row.pumpShiftId === shift.pump_shift_id ? rttSumLiters : 0
              const totalAutoLiters = pLiters + rttHere
              if (totalAutoLiters <= 0) return row
              const startVal = parseFloat(row.startMeterText) || 0
              const currentStop = parseFloat(row.stopMeterText) || 0
              if (forceReseed || Math.abs(currentStop - startVal) < 0.0001) {
                return { ...row, stopMeterText: String(Number((startVal + totalAutoLiters).toFixed(3))) }
              }
              return row
            })
          )
          if ((shift.opening_dipstick_reading || 0) > 0) {
            const primaryPosLiters = byShift[shift.pump_shift_id]?.liters || 0
            const expectedDip = Math.max(
              0,
              (shift.opening_dipstick_reading || 0) + refillSum - primaryPosLiters + rttBackTankLiters
            )
            setClosingDipText((prev) =>
              forceReseed || prev === "" ? String(Number(expectedDip.toFixed(2))) : prev
            )
          }
          setInvoicesText(String(Number(totalCreditFuel.toFixed(2))))
          setMpesaText(String(Number((totalMpesaFuel + lubesMpesa + gasesMpesa).toFixed(2))))
          const totalVisaAll = Number((totalVisaFuel + lubesVisa + gasesVisa).toFixed(2))
          if (totalVisaAll > 0 || forceReseed) {
            setVisaDetailText(totalVisaAll > 0 ? String(totalVisaAll) : "")
            setVisaTotalText(String(totalVisaAll))
          }
          if (attExpTotal > 0 || forceReseed) {
            setExpensesDetailText(attExpDetail)
            setExpensesTotalText(String(Number(attExpTotal.toFixed(2))))
          }
          const totalCashAll = Number((totalCashFuel + lubesCash + gasesCash).toFixed(2))
          if (totalCashAll > 0 || forceReseed) {
            setCashCoinsText("0")
            setCashNotesText(String(totalCashAll))
          }
          if (tableRows.length > 0 && !forceReseed) {
            setLastDraftSavedAt(tableRows[0].recorded_at)
            setRestoredFromDraft(true)
          }
          setTelemetrySeeded(true)
          if (forceReseed) {
            setRestoredFromDraft(false)
            toast.success("Synced From DB", "All nozzle meters, Lubes, Gases & Payment channels refreshed from live POS")
          }
        } else if (!telemetrySeeded && restoredFromDraft) {
          setTelemetrySeeded(true)
        }
      } catch (err) {
        console.error("Error syncing closing shift telemetry:", err)
      } finally {
        setLoadingTelemetry(false)
      }
    },
    [discoveredSiblings, shift, telemetrySeeded, restoredFromDraft]
  )

  useEffect(() => {
    loadShiftTelemetry(false)
  }, [loadShiftTelemetry])

  // Compute active dual-nozzle summary lines & totals (Manual physical meter vs Auto POS + RTT)
  const nozzleLines: NozzleSummaryLine[] = useMemo(() => {
    const rttLitersVal = parseFloat(rttLitersText) || 0
    return nozzleDrafts
      .filter((row) => selectedShiftIds.includes(row.pumpShiftId))
      .map((row) => {
        const startMeter = parseFloat(row.startMeterText) || 0
        const hasManualEntry = row.stopMeterText.trim() !== ""
        const parsedStop = hasManualEntry ? parseFloat(row.stopMeterText) || 0 : startMeter
        const stopMeter = parsedStop
        const totalLiters = hasManualEntry ? Math.max(0, Number((stopMeter - startMeter).toFixed(3))) : 0
        const pricePerLiter = parseFloat(row.priceText) || 0
        const totalAmount = Number((totalLiters * pricePerLiter).toFixed(2))
        const pos = posByShiftMap[row.pumpShiftId]
        const isPrimaryNozzle = row.nozzleNumber === 1 && !row.isSplit
        const posLitersOnly = isPrimaryNozzle ? Number((pos?.liters || 0).toFixed(3)) : 0
        const rttHere = isPrimaryNozzle && row.pumpShiftId === shift.pump_shift_id ? rttLitersVal : 0
        const autoStopLiters = Number((posLitersOnly + rttHere).toFixed(3))
        const autoCloseMeter = Number((startMeter + autoStopLiters).toFixed(3))
        const meterVarianceLiters = hasManualEntry ? Number((totalLiters - autoStopLiters).toFixed(3)) : 0
        const meterVarianceKes = hasManualEntry ? Number((meterVarianceLiters * pricePerLiter).toFixed(2)) : 0
        const isIdle = startMeter === 0 && (!hasManualEntry || stopMeter === 0) && autoStopLiters === 0
        const meterStatus: "OK" | "VAR" | "N/A" = isIdle
          ? "N/A"
          : !hasManualEntry
            ? "VAR"
            : Math.abs(meterVarianceLiters) <= 0.1
              ? "OK"
              : "VAR"
        return {
          lineKey: row.lineKey,
          pumpShiftId: row.pumpShiftId,
          pumpId: row.pumpId,
          nozzleNumber: row.nozzleNumber,
          nozzleLabel: row.nozzleLabel,
          pumpName: row.pumpName,
          fuelName: row.fuelName,
          fuelTypeId: row.fuelTypeId,
          fuelColor: row.fuelColor,
          startMeter,
          stopMeter,
          manualStopMeter: stopMeter,
          totalLiters,
          pricePerLiter,
          totalAmount,
          openingTime: row.openingTime,
          autoCloseMeter,
          autoStopLiters,
          meterVarianceLiters,
          meterVarianceKes,
          meterStatus,
          posLiters: posLitersOnly,
          posAmount: isPrimaryNozzle ? pos?.amount || 0 : 0,
          mpesaAmount: isPrimaryNozzle ? pos?.mpesa || 0 : 0,
          creditAmount: isPrimaryNozzle ? pos?.credit || 0 : 0,
          visaAmount: isPrimaryNozzle ? pos?.visa || 0 : 0,
          cashAmount: isPrimaryNozzle ? pos?.cash || 0 : 0,
        }
      })
  }, [nozzleDrafts, selectedShiftIds, posByShiftMap, rttLitersText, shift.pump_shift_id])

  const groupedProductNozzles = useMemo(() => {
    const map = new Map<string, NozzleSummaryLine[]>()
    for (const nz of nozzleLines) {
      const key = nz.fuelName || "Fuel"
      const list = map.get(key) || []
      list.push(nz)
      map.set(key, list)
    }
    return Array.from(map.entries())
  }, [nozzleLines])

  const combinedFuelLiters = useMemo(
    () => Number(nozzleLines.reduce((sum, n) => sum + n.totalLiters, 0).toFixed(3)),
    [nozzleLines]
  )
  const totalAutoLiters = useMemo(
    () => Number(nozzleLines.reduce((sum, n) => sum + (n.autoStopLiters ?? 0), 0).toFixed(3)),
    [nozzleLines]
  )
  const totalMeterVarianceLiters = useMemo(
    () => Number((combinedFuelLiters - totalAutoLiters).toFixed(3)),
    [combinedFuelLiters, totalAutoLiters]
  )
  const totalMeterVarianceKes = useMemo(
    () => Number(nozzleLines.reduce((sum, n) => sum + (n.meterVarianceKes ?? 0), 0).toFixed(2)),
    [nozzleLines]
  )
  const fuelTotal = useMemo(
    () => Number(nozzleLines.reduce((sum, n) => sum + n.totalAmount, 0).toFixed(2)),
    [nozzleLines]
  )
  const weightedAvgPrice = useMemo(() => {
    if (combinedFuelLiters > 0 && fuelTotal > 0) {
      return Number((fuelTotal / combinedFuelLiters).toFixed(2))
    }
    return Number((nozzleLines[0]?.pricePerLiter || shift.fuel_price_per_liter || 0).toFixed(2))
  }, [combinedFuelLiters, fuelTotal, nozzleLines, shift.fuel_price_per_liter])

  const pumpReconciliationSummary = useMemo(() => {
    return includedShifts.map((sh) => {
      const rows = nozzleLines.filter((n) => n.pumpShiftId === sh.pump_shift_id)
      const manualL = Number(rows.reduce((s, r) => s + r.totalLiters, 0).toFixed(3))
      const autoL = Number(rows.reduce((s, r) => s + (r.autoStopLiters ?? 0), 0).toFixed(3))
      const diffL = Number((manualL - autoL).toFixed(3))
      const rate = rows[0]?.pricePerLiter || Number(sh.fuel_price_per_liter || 0)
      return {
        pumpShiftId: sh.pump_shift_id,
        pumpName: sh.pump?.pump_name || `Pump #${sh.pump_id}`,
        manualL,
        autoL,
        diffL,
        diffKes: Number((diffL * rate).toFixed(2)),
      }
    })
  }, [includedShifts, nozzleLines])
  const lubesTotal = useMemo(
    () => Number(lubesLines.reduce((sum, l) => sum + Number(l.amount || 0), 0).toFixed(2)),
    [lubesLines]
  )
  const gasesTotal = useMemo(
    () => Number(gasesLines.reduce((sum, g) => sum + Number(g.amount || 0), 0).toFixed(2)),
    [gasesLines]
  )

  const rttLiters = parseFloat(rttLitersText) || 0
  const rttPrice = parseFloat(rttPriceText) || 0
  const rttAmount = Number((rttLiters * rttPrice).toFixed(2))
  const effectiveRttTankReturn = rttTankReturnLiters > 0 ? Math.min(rttLiters, rttTankReturnLiters) : rttLiters

  const grossTotalSales = Number((fuelTotal + lubesTotal + gasesTotal).toFixed(2))
  const expectedTotalSales = Math.max(0, Number((grossTotalSales - rttAmount).toFixed(2)))

  const invoicesTotal = parseFloat(invoicesText) || 0
  const mpesaTotal = parseFloat(mpesaText) || 0
  const visaTotal = parseFloat(visaTotalText) || 0
  const expensesTotal = parseFloat(expensesTotalText) || 0
  const cashCoins = parseFloat(cashCoinsText) || 0
  const cashNotes = parseFloat(cashNotesText) || 0
  const cashTotal = Number((cashCoins + cashNotes).toFixed(2))

  const expectedCashAfterNonCash = Math.max(
    0,
    Number((expectedTotalSales - invoicesTotal - mpesaTotal - visaTotal - expensesTotal).toFixed(2))
  )
  const actualTotalSales = Number((invoicesTotal + mpesaTotal + visaTotal + expensesTotal + cashTotal).toFixed(2))
  const rawCashVariance = Number((actualTotalSales - expectedTotalSales).toFixed(2))
  const variance = Object.is(rawCashVariance, -0) ? 0 : rawCashVariance
  const isCashShortage = variance < -0.5
  const isCashSurplus = variance > 0.5

  // Primary nozzle tank dipstick metrics
  const primaryNozzle = nozzleLines.find((n) => n.pumpShiftId === shift.pump_shift_id) || nozzleLines[0]
  const physicalClosingDip = parseFloat(closingDipText) || 0
  const closingCashFloat = parseFloat(closingFloatText) || 0
  const primaryLitersSold = primaryNozzle?.totalLiters || 0
  const expectedClosingDip =
    (shift.opening_dipstick_reading || 0) > 0 || midShiftRefillsLiters > 0
      ? Math.max(
          0,
          Number(((shift.opening_dipstick_reading || 0) + midShiftRefillsLiters - primaryLitersSold + effectiveRttTankReturn).toFixed(2))
        )
      : 0
  const hasDipComparison =
    physicalClosingDip > 0 && ((shift.opening_dipstick_reading || 0) > 0 || midShiftRefillsLiters > 0)
  const tankVarianceLiters = hasDipComparison ? exactDecimalDiff(physicalClosingDip, expectedClosingDip) : 0
  const primaryExactPrice = primaryNozzle?.pricePerLiter || 0
  const tankVarianceKes = primaryExactPrice > 0 ? tankVarianceLiters * primaryExactPrice : 0

  const combinedPosSalesCount = includedShifts.reduce(
    (sum, s) => sum + (posByShiftMap[s.pump_shift_id]?.count || 0),
    0
  )
  const combinedPosLiters = includedShifts.reduce(
    (sum, s) => sum + (posByShiftMap[s.pump_shift_id]?.liters || 0),
    0
  )
  const combinedPosAmount = includedShifts.reduce(
    (sum, s) => sum + (posByShiftMap[s.pump_shift_id]?.amount || 0),
    0
  )

  const durationMs = Date.now() - new Date(shift.opening_time).getTime()
  const durationHrs = Math.floor(durationMs / (1000 * 60 * 60))
  const durationMins = Math.floor((durationMs % (1000 * 60 * 60)) / (1000 * 60))
  const startTimeStr = new Date(shift.opening_time).toLocaleTimeString("en-US", {
    timeZone: "Africa/Nairobi",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  })
  const shiftDateFormatted = new Date(shift.opening_time).toLocaleDateString("en-GB", {
    timeZone: "Africa/Nairobi",
  })
  const shiftWindowUpper =
    (shift.shift?.shift_name || "SHIFT").replace(/\s*shift\s*/i, "").trim().toUpperCase() || "SHIFT"

  const toggleShiftIncluded = (psId: number) => {
    setSelectedShiftIds((prev) => {
      if (prev.includes(psId)) {
        if (prev.length === 1) {
          toast.info("At Least One Nozzle Required", "Keep at least one nozzle selected to close this shift")
          return prev
        }
        return prev.filter((id) => id !== psId)
      }
      return [...prev, psId]
    })
  }

  const syncAllMetersToPos = () => {
    const rttL = parseFloat(rttLitersText) || 0
    setNozzleDrafts((prev) =>
      prev.map((row) => {
        if (!selectedShiftIds.includes(row.pumpShiftId) || row.isSplit) return row
        const posL = row.nozzleNumber === 1 ? posByShiftMap[row.pumpShiftId]?.liters || 0 : 0
        const rttHere = row.nozzleNumber === 1 && row.pumpShiftId === shift.pump_shift_id ? rttL : 0
        const startVal = parseFloat(row.startMeterText) || 0
        return {
          ...row,
          stopMeterText: String(Number((startVal + posL + rttHere).toFixed(3))),
        }
      })
    )
    if ((shift.opening_dipstick_reading || 0) > 0 || midShiftRefillsLiters > 0) {
      const primaryPosL = posByShiftMap[shift.pump_shift_id]?.liters || 0
      const expDip = Math.max(0, (shift.opening_dipstick_reading || 0) + midShiftRefillsLiters - primaryPosL + effectiveRttTankReturn)
      setClosingDipText(String(Number(expDip.toFixed(2))))
    }
    setClosingFloatText(String(shift.opening_cash_float || 0))
    toast.success("Synced", "Manual nozzle stop meters synced with live Auto POS + RTT readings")
  }

  const clearManualStopMeters = () => {
    setNozzleDrafts((prev) =>
      prev.map((row) => {
        if (!selectedShiftIds.includes(row.pumpShiftId)) return row
        return { ...row, stopMeterText: "" }
      })
    )
    toast.info("Cleared Manual Stops", "Key in physical pump nozzle meter readings to compare against Auto (POS) Stop")
  }

  const copyAutoStopToNozzle = (lineKey: string, autoStopValue: number) => {
    setNozzleDrafts((prev) =>
      prev.map((d) => (d.lineKey === lineKey ? { ...d, stopMeterText: String(Number(autoStopValue.toFixed(3))) } : d))
    )
  }

  const updateNozzleDraft = (
    lineKey: string,
    field: "startMeterText" | "stopMeterText" | "priceText",
    raw: string
  ) => {
    if (raw !== "" && !/^\d*\.?\d*$/.test(raw)) return
    setNozzleDrafts((prev) => prev.map((d) => (d.lineKey === lineKey ? { ...d, [field]: raw } : d)))
  }

  const addPriceSplitForNozzle = (nz: NozzleSummaryLine) => {
    const srcKey = nz.lineKey
    setNozzleDrafts((prev) => {
      const idx = prev.findIndex((d) => d.lineKey === srcKey)
      if (idx === -1) return prev
      const base = prev[idx]
      const splitRow: NozzleEditableDraft = {
        ...base,
        lineKey: `${base.pumpShiftId}-n${base.nozzleNumber}-split-${Date.now().toString(36)}`,
        startMeterText: base.stopMeterText,
        stopMeterText: base.stopMeterText,
        isSplit: true,
      }
      const next = [...prev]
      next.splice(idx + 1, 0, splitRow)
      return next
    })
  }

  const removeNozzleSplit = (lineKey: string) => {
    setNozzleDrafts((prev) => prev.filter((d) => d.lineKey !== lineKey))
  }

  const buildAttendantSummaryRecord = (closingIso: string): AttendantShiftSummaryRecord => ({
    version: 1,
    attendantId: shift.attendant_id,
    attendantName: shift.attendant?.full_name || "Attendant",
    stationId: shift.station_id,
    stationName: shift.station?.station_name || "Station",
    stationCode: shift.station?.station_code,
    shiftId: shift.shift_id,
    shiftWindow: shiftWindowUpper,
    shiftDate: shiftDateFormatted,
    timeIn: startTimeStr,
    timeOut: timeOutText || startTimeStr,
    pumpShiftIds: includedShifts.map((s) => s.pump_shift_id),
    nozzles: nozzleLines,
    fuelTotal,
    totalAutoLiters,
    totalManualLiters: combinedFuelLiters,
    meterVarianceLiters: totalMeterVarianceLiters,
    meterVarianceKes: totalMeterVarianceKes,
    lubesLines,
    lubesTotal,
    gasesLines,
    gasesTotal,
    rttLiters,
    rttPricePerLiter: rttPrice,
    rttAmount,
    grossTotalSales,
    expectedTotalSales,
    invoicesTotal,
    mpesaTotal,
    visaDetail: visaDetailText.trim(),
    visaTotal,
    expensesDetail: expensesDetailText.trim(),
    expensesTotal,
    cashCoins,
    cashNotes,
    cashTotal,
    actualTotalSales,
    variance,
    checkedBy: checkedByText.trim(),
    remarks: handoverNotes.trim(),
    recordedAt: closingIso,
  })

  const buildCloseReportData = (closedFlag: boolean, closingIso?: string | null) => {
    const iso = closingIso || new Date().toISOString()
    const summaryRecord = buildAttendantSummaryRecord(iso)
    return {
      pumpShiftId: shift.pump_shift_id,
      isClosed: closedFlag,
      stationName: shift.station?.station_name || "Station",
      stationCode: shift.station?.station_code,
      pumpName: nozzleLines.length > 1 ? `${nozzleLines.length} Nozzles` : primaryNozzle?.pumpName || "Pump",
      fuelName: primaryNozzle?.fuelName || "Fuel",
      fuelColor: primaryNozzle?.fuelColor,
      shiftWindow: shift.shift?.shift_name || "Shift",
      attendantName: shift.attendant?.full_name || "Attendant",
      openingTime: shift.opening_time,
      closingTime: closingIso || null,
      openingMeter: Number(shift.opening_reading || 0),
      closingMeter: primaryNozzle?.stopMeter || Number(shift.opening_reading || 0),
      autoExpectedClosingMeter: primaryNozzle?.autoCloseMeter,
      meterSoldLiters: combinedFuelLiters,
      posRecordedLiters: combinedPosLiters,
      posSalesCount: combinedPosSalesCount,
      exactFuelPrice: primaryExactPrice,
      openingDipstick: Number(shift.opening_dipstick_reading || 0),
      closingDipstick: physicalClosingDip,
      midShiftRefillsLiters,
      midShiftRefillCodes,
      expectedClosingDipstick: expectedClosingDip,
      tankVarianceLiters,
      tankVarianceKes,
      openMeterAuditDiff: openAudit?.meterDiff,
      openDipAuditDiff: openAudit?.dipDiffLiters,
      declaredTotalSales: expectedTotalSales,
      posTotalAmount: combinedPosAmount,
      mpesaSales: mpesaTotal,
      creditSales: invoicesTotal,
      posCashSales: nozzleLines.reduce((s, n) => s + (n.cashAmount || 0), 0),
      shiftExpenses: expensesTotal,
      expectedCashSales: expectedCashAfterNonCash,
      actualCashCollected: cashTotal,
      cashVariance: variance,
      openingCashFloat: Number(shift.opening_cash_float || 0),
      closingCashFloat,
      attendantSummary: summaryRecord,
      handoverNotes,
      salesAnnex: salesAnnex.filter((s) =>
        nozzleLines.some(() => true)
      ),
    }
  }

  const handleSaveDraft = async (openPreviewAfter = false) => {
    if (!supabase) {
      toast.error("Database Offline", "Supabase client is not configured")
      return
    }
    setSavingDraft(true)
    try {
      const savedIso = new Date().toISOString()
      const draftRecord: ShiftDraftRecord = {
        version: 1,
        savedAt: savedIso,
        savedBy: checkedByText.trim() || shift.attendant?.full_name || "Supervisor",
        pumpShiftIds: discoveredSiblings.map((s) => s.pump_shift_id),
        selectedShiftIds,
        nozzleDrafts,
        lubesLines,
        gasesLines,
        rttLitersText,
        rttPriceText,
        rttTankReturnLiters,
        closingDipText,
        closingFloatText,
        invoicesText,
        mpesaText,
        visaDetailText,
        visaTotalText,
        expensesDetailText,
        expensesTotalText,
        cashCoinsText,
        cashNotesText,
        timeOutText,
        checkedByText,
        remarks: handoverNotes,
        totalAutoLiters,
        totalManualLiters: combinedFuelLiters,
        meterVarianceLiters: totalMeterVarianceLiters,
        meterVarianceKes: totalMeterVarianceKes,
        expectedTotalSales,
        actualTotalSales,
        cashVariance: variance,
      }

      const dbNozzleRows = buildNozzleReadingDbRows({
        nozzleLines,
        stationId: shift.station_id,
        isDraft: true,
        recordedBy: checkedByText.trim() || shift.attendant?.full_name || null,
        recordedAt: savedIso,
      })

      const res = await persistShiftDraftToDb({
        client: supabase,
        targetShifts: includedShifts.map((s) => ({
          pump_shift_id: s.pump_shift_id,
          handover_notes: s.handover_notes,
        })),
        draftRecord,
        nozzleRows: dbNozzleRows,
        extendedFields: {
          total_auto_liters: totalAutoLiters,
          meter_variance_liters: totalMeterVarianceLiters,
          meter_variance_kes: totalMeterVarianceKes,
          rtt_liters: rttLiters,
          rtt_amount: rttAmount,
          lubes_total: lubesTotal,
          gases_total: gasesTotal,
          visa_total: visaTotal,
          cash_coins: cashCoins,
          cash_notes: cashNotes,
          time_out_label: timeOutText || null,
          checked_by: checkedByText.trim() || null,
          draft_saved_at: savedIso,
        },
      })

      // Update local sibling shift handover_notes immediately so repeated saves preserve clean tags
      setDiscoveredSiblings((prev) =>
        prev.map((s) => {
          const hit = res.updatedShifts.find((u) => u.pump_shift_id === s.pump_shift_id)
          return hit ? { ...s, handover_notes: hit.handover_notes } : s
        })
      )
      setLastDraftSavedAt(savedIso)
      setRestoredFromDraft(true)
      onDraftSaved?.(res.updatedShifts)

      toast.success(
        openPreviewAfter ? "Saved & Opening Preview" : "Draft & Readings Saved",
        `Saved ${nozzleLines.length} manual nozzle reading${nozzleLines.length === 1 ? "" : "s"} & all payments to DB${res.savedNozzleTable ? " (+ nozzle ledger)" : ""}. Shift remains OPEN until you close it.`
      )

      if (openPreviewAfter) {
        const ok = openPrintableCloseShiftReport(buildCloseReportData(false, null), false)
        if (!ok) toast.error("Popup Blocked", "Please allow popups to preview Printable Shift Summary Report")
      }
    } catch (error: unknown) {
      toast.error("Save Failed", getErrorMessage(error, "Could not save shift draft to database"))
    } finally {
      setSavingDraft(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    for (const nz of nozzleLines) {
      if (nz.stopMeter < nz.startMeter) {
        toast.error(
          "Invalid Meter Reading",
          `${formatPumpNozzleName(nz.pumpName, nz.nozzleNumber || 1, nz.nozzleLabel)}: Stop (${nz.stopMeter}) cannot be less than Start (${nz.startMeter})`
        )
        return
      }
    }
    if (!showConfirm) {
      setShowConfirm(true)
      return
    }
    setLoading(true)
    try {
      const closingIso = new Date().toISOString()
      const summaryRecord = buildAttendantSummaryRecord(closingIso)

      // Aggregate nozzle lines per pump_shift_id for accurate DB columns & next-shift continuity
      const pumpMetrics = includedShifts.map((sh) => {
        const pumpNozzleLines = nozzleLines.filter((n) => n.pumpShiftId === sh.pump_shift_id)
        const n1Lines = pumpNozzleLines.filter((n) => (n.nozzleNumber || 1) === 1)
        const n2Lines = pumpNozzleLines.filter((n) => n.nozzleNumber === 2)
        const posInfo = posByShiftMap[sh.pump_shift_id]

        const n1Start = n1Lines[0]?.startMeter ?? Number(sh.opening_reading || 0)
        const n1Stop = n1Lines.length > 0 ? Math.max(...n1Lines.map((l) => l.stopMeter)) : n1Start
        const n1Liters = Number(n1Lines.reduce((s, l) => s + l.totalLiters, 0).toFixed(3))
        const n1Amt = Number(n1Lines.reduce((s, l) => s + l.totalAmount, 0).toFixed(2))
        const n1Price = n1Lines.slice(-1)[0]?.pricePerLiter ?? Number(sh.fuel_price_per_liter || 0)
        const n1AutoStop = n1Lines[0]?.autoCloseMeter ?? Number((n1Start + (posInfo?.liters || 0)).toFixed(3))
        const n1VarLiters = Number(n1Lines.reduce((s, l) => s + (l.meterVarianceLiters ?? 0), 0).toFixed(3))
        const n1VarKes = Number(n1Lines.reduce((s, l) => s + (l.meterVarianceKes ?? 0), 0).toFixed(2))

        const n2Start = n2Lines[0]?.startMeter ?? 0
        const n2Stop = n2Lines.length > 0 ? Math.max(...n2Lines.map((l) => l.stopMeter)) : n2Start
        const n2Liters = Number(n2Lines.reduce((s, l) => s + l.totalLiters, 0).toFixed(3))
        const n2Amt = Number(n2Lines.reduce((s, l) => s + l.totalAmount, 0).toFixed(2))
        const n2Price = n2Lines.slice(-1)[0]?.pricePerLiter ?? Number(sh.fuel_price_per_liter || 0)
        const n2AutoStop = n2Lines[0]?.autoCloseMeter ?? n2Start
        const n2VarLiters = Number(n2Lines.reduce((s, l) => s + (l.meterVarianceLiters ?? 0), 0).toFixed(3))
        const n2VarKes = Number(n2Lines.reduce((s, l) => s + (l.meterVarianceKes ?? 0), 0).toFixed(2))

        const combinedPumpStop = Number((n1Stop + n2Stop).toFixed(3))
        const combinedPumpLiters = Number((n1Liters + n2Liters).toFixed(3))
        const combinedPumpSales = Number((n1Amt + n2Amt).toFixed(2))

        const closingNozzles: NozzleClosingReading[] = [
          {
            nozzleNumber: 1,
            nozzleLabel: formatPumpNozzleName(sh.pump?.pump_name || "Pump", 1, n1Lines[0]?.nozzleLabel),
            fuelName: n1Lines[0]?.fuelName || sh.pump?.fuel_type?.fuel_name || "Fuel",
            startMeter: n1Start,
            stopMeter: n1Stop,
            autoStopMeter: n1AutoStop,
            posLiters: n1Lines[0]?.autoStopLiters ?? (posInfo?.liters || 0),
            soldLiters: n1Liters,
            meterVarianceLiters: n1VarLiters,
            meterVarianceKes: n1VarKes,
            pricePerLiter: n1Price,
            totalAmount: n1Amt,
          },
          {
            nozzleNumber: 2,
            nozzleLabel: formatPumpNozzleName(sh.pump?.pump_name || "Pump", 2, n2Lines[0]?.nozzleLabel),
            fuelName: n2Lines[0]?.fuelName || sh.pump?.fuel_type?.fuel_name || "Fuel",
            startMeter: n2Start,
            stopMeter: n2Stop,
            autoStopMeter: n2AutoStop,
            posLiters: n2Lines[0]?.autoStopLiters ?? 0,
            soldLiters: n2Liters,
            meterVarianceLiters: n2VarLiters,
            meterVarianceKes: n2VarKes,
            pricePerLiter: n2Price,
            totalAmount: n2Amt,
          },
        ]

        return {
          sh,
          combinedPumpStop,
          combinedPumpLiters,
          combinedPumpSales,
          posLiters: posInfo?.liters || 0,
          posAmount: posInfo?.amount || 0,
          posCount: posInfo?.count || 0,
          pricePerLiter: n1Price || n2Price,
          fuelTypeId: n1Lines[0]?.fuelTypeId ?? sh.pump?.fuel_type_id ?? null,
          closingNozzles,
        }
      })

      const weights = pumpMetrics.map((m) => (m.combinedPumpSales > 0 ? m.combinedPumpSales : 1))
      const mpesaShares = allocateAmountAcrossShares(mpesaTotal, weights)
      const creditShares = allocateAmountAcrossShares(invoicesTotal, weights)
      const expenseShares = allocateAmountAcrossShares(expensesTotal + visaTotal, weights)
      const expectedCashShares = allocateAmountAcrossShares(expectedCashAfterNonCash, weights)
      const cashCollectedShares = allocateAmountAcrossShares(cashTotal, weights)
      const varianceShares = allocateAmountAcrossShares(variance, weights)

      const nonFuelNet = lubesTotal + gasesTotal - rttAmount
      const nonFuelShares = allocateAmountAcrossShares(nonFuelNet, weights)

      const batchItems: ShiftBatchCloseItem[] = pumpMetrics.map((pm, idx) => {
        const isPrimary = pm.sh.pump_shift_id === shift.pump_shift_id
        const rowTotalSales = Number((pm.combinedPumpSales + nonFuelShares[idx]).toFixed(2))
        const rowCloseAudit = {
          version: 1 as const,
          autoClosingMeter: Number((Number(pm.sh.opening_reading || 0) + pm.posLiters).toFixed(3)),
          physicalClosingMeter: pm.combinedPumpStop,
          meterSoldLiters: pm.combinedPumpLiters,
          posRecordedLiters: pm.posLiters,
          meterVsPosDiffLiters: exactDecimalDiff(pm.combinedPumpLiters, pm.posLiters),
          expectedClosingDipLiters: isPrimary ? expectedClosingDip : 0,
          physicalClosingDipLiters: isPrimary ? physicalClosingDip : 0,
          tankVarianceLiters: isPrimary ? tankVarianceLiters : 0,
          midShiftRefillsLiters: isPrimary ? midShiftRefillsLiters : 0,
          posSalesCount: pm.posCount,
          posTotalAmount: pm.posAmount,
          declaredTotalSales: rowTotalSales,
          expectedCashSales: expectedCashShares[idx],
          physicalCashCollected: cashCollectedShares[idx],
          cashVariance: varianceShares[idx],
          exactFuelPrice: pm.pricePerLiter,
          nozzles: pm.closingNozzles,
          recordedAt: closingIso,
        }
        return {
          pumpShiftId: pm.sh.pump_shift_id,
          stationId: pm.sh.station_id,
          pumpId: pm.sh.pump_id,
          fuelTypeId: pm.fuelTypeId,
          pumpName: pm.sh.pump?.pump_name || `Pump #${pm.sh.pump_id}`,
          attendantId: pm.sh.attendant_id,
          closingDip: isPrimary && physicalClosingDip > 0 ? physicalClosingDip : null,
          payload: {
            closing_reading: pm.combinedPumpStop,
            closing_time: closingIso,
            amount_received: cashCollectedShares[idx],
            total_liters: pm.combinedPumpLiters,
            total_sales: rowTotalSales,
            cash_sales: expectedCashShares[idx],
            mpesa_sales: mpesaShares[idx],
            credit_sales: creditShares[idx],
            shift_expenses: expenseShares[idx],
            closing_dipstick_reading: isPrimary ? physicalClosingDip || null : null,
            closing_cash_float: isPrimary ? closingCashFloat || null : null,
            actual_cash_collected: cashCollectedShares[idx],
            cash_variance: varianceShares[idx],
            handover_notes: mergeClosingHandoverNotes(pm.sh.handover_notes, handoverNotes, rowCloseAudit, summaryRecord),
            is_closed: true,
          },
        }
      })

      if (onSaveBatch) {
        await onSaveBatch(batchItems)
      } else if (batchItems.length === 1) {
        await onSave(batchItems[0].payload)
      } else {
        // Fallback if caller didn't pass onSaveBatch: update sibling rows via supabase & trigger primary onSave
        const primaryItem = batchItems.find((b) => b.pumpShiftId === shift.pump_shift_id) || batchItems[0]
        for (const item of batchItems) {
          if (item.pumpShiftId !== primaryItem.pumpShiftId && supabase) {
            const { error } = await supabase.from("pump_shifts").update(item.payload).eq("pump_shift_id", item.pumpShiftId)
            if (error) throw error
          }
        }
        await onSave(primaryItem.payload)
      }

      // Persist final manual vs auto nozzle readings & extended summary columns cleanly (non-blocking fallback)
      if (supabase) {
        const finalNozzleRows = buildNozzleReadingDbRows({
          nozzleLines,
          stationId: shift.station_id,
          isDraft: false,
          recordedBy: checkedByText.trim() || shift.attendant?.full_name || null,
          recordedAt: closingIso,
        })
        await Promise.all([
          saveShiftNozzleReadingsToDb(supabase, finalNozzleRows),
          saveExtendedPumpShiftFields(supabase, shift.pump_shift_id, {
            total_auto_liters: totalAutoLiters,
            meter_variance_liters: totalMeterVarianceLiters,
            meter_variance_kes: totalMeterVarianceKes,
            rtt_liters: rttLiters,
            rtt_amount: rttAmount,
            lubes_total: lubesTotal,
            gases_total: gasesTotal,
            visa_total: visaTotal,
            cash_coins: cashCoins,
            cash_notes: cashNotes,
            time_out_label: timeOutText || null,
            checked_by: checkedByText.trim() || null,
            draft_saved_at: null,
          }),
        ])
      }

      if (autoPrintOnClose) {
        openPrintableCloseShiftReport(buildCloseReportData(true, closingIso))
      }
      onClose()
    } catch (error: unknown) {
      toast.error("Error", getErrorMessage(error, "Failed to close attendant shift"))
      setShowConfirm(false)
    } finally {
      setLoading(false)
    }
  }

  const isNight = shift.shift?.shift_name?.toLowerCase().includes("night")
  const isTheme2 = modalTheme === "theme2"
  const isMeterBalanced = Math.abs(totalMeterVarianceLiters) <= 0.1
  const isMeterGain = totalMeterVarianceLiters > 0.1
  const activePumpBadges = includedShifts.map((s) => s.pump?.pump_name || `Pump #${s.pump_id}`).join(" & ")

  const themeToggleBtn = (
    <button
      type="button"
      onClick={toggleModalTheme}
      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 hover:bg-white/30 border border-white/35 text-[10.5px] font-extrabold text-white shadow-sm backdrop-blur-sm transition shrink-0"
      title={isTheme2 ? "Switch to Theme 1 (Classic Executive)" : "Switch to Theme 2 (Vibrant Canopy Light)"}
    >
      <Palette className="w-3.5 h-3.5 text-yellow-300" />
      <span>{isTheme2 ? "Theme 2 · Canopy" : "Theme 1 · Classic"}</span>
    </button>
  )

  const renderFormBody = () => (
      <form id="end-shift-form" onSubmit={handleSubmit} className={isTheme2 ? "p-4 sm:p-5 space-y-4 bg-[#f4f8ff]" : "p-5 sm:p-6 space-y-4"}>
        {lastDraftSavedAt && (
          <div className="rounded-xl bg-indigo-50/95 border border-indigo-200 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-indigo-900 font-bold">
              <Save className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>
                Saved Shift Draft Active ({new Date(lastDraftSavedAt).toLocaleString("en-KE", {
                  timeZone: "Africa/Nairobi",
                  day: "2-digit",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })}{" "}
                EAT) — all manual nozzle readings &amp; payments restored from DB. Shift is still <strong>OPEN</strong>.
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                const ok = openPrintableCloseShiftReport(buildCloseReportData(false, null), false)
                if (!ok) toast.error("Popup Blocked", "Allow browser popups to preview Printable Shift Summary Report")
              }}
              className="px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-100 border border-indigo-300 text-indigo-800 text-[10.5px] font-extrabold shrink-0 transition"
            >
              Preview Draft Report
            </button>
          </div>
        )}
        {/* THEME 2: 4 GLOSSY VIBRANT 3D KPI CARDS (PUMPS, FUEL DISPENSED, TOTAL SALES, AVG PER LITRE) */}
        {isTheme2 && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative overflow-hidden rounded-2xl p-3.5 text-white shadow-[0_10px_24px_rgba(29,78,216,0.28)] border border-blue-300/40 bg-gradient-to-br from-[#0d47d9] via-[#1d63eb] to-[#0ea5e9]">
              <div className="absolute -right-4 -top-4 w-20 h-20 rounded-full bg-white/15 blur-xl pointer-events-none" />
              <div className="flex items-center gap-3 relative z-10">
                <div className="w-10 h-10 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
                  <Fuel className="w-5 h-5 text-white" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-blue-100 leading-tight">Total Pumps</p>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="text-2xl font-black leading-none">{includedShifts.length}</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-400/25 border border-emerald-200/50 text-[10px] font-black text-emerald-100">
                      Active
                    </span>
                  </div>
                  <p className="text-[10px] text-sky-100/90 font-semibold mt-0.5">{nozzleLines.length} Nozzles Assigned</p>
                </div>
              </div>
            </div>

            <div className="relative overflow-hidden rounded-2xl p-3.5 text-white shadow-[0_10px_24px_rgba(22,163,74,0.28)] border border-emerald-300/40 bg-gradient-to-br from-[#15803d] via-[#16a34a] to-[#22c55e]">
              <div className="absolute -right-4 -top-4 w-20 h-20 rounded-full bg-white/15 blur-xl pointer-events-none" />
              <div className="flex items-center gap-3 relative z-10">
                <div className="w-10 h-10 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
                  <Droplet className="w-5 h-5 text-yellow-200" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-emerald-100 leading-tight">Total Fuel Dispensed</p>
                  <p className="text-xl font-black font-mono leading-tight mt-0.5 truncate">
                    {combinedFuelLiters.toLocaleString("en-KE", { maximumFractionDigits: 2 })} Ltrs
                  </p>
                  <p className="text-[10px] text-emerald-100/95 font-mono font-semibold mt-0.5">
                    Auto POS+RTT: {totalAutoLiters.toLocaleString("en-KE", { maximumFractionDigits: 2 })} L
                  </p>
                </div>
              </div>
            </div>

            <div className="relative overflow-hidden rounded-2xl p-3.5 text-white shadow-[0_10px_24px_rgba(217,119,6,0.28)] border border-amber-200/50 bg-gradient-to-br from-[#d97706] via-[#f59e0b] to-[#eab308]">
              <div className="absolute -right-4 -top-4 w-20 h-20 rounded-full bg-white/20 blur-xl pointer-events-none" />
              <div className="flex items-center gap-3 relative z-10">
                <div className="w-10 h-10 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
                  <Banknote className="w-5 h-5 text-yellow-100" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-amber-50 leading-tight">Total Sales</p>
                  <p className="text-xl font-black font-mono leading-tight mt-0.5 truncate">
                    {formatExactPrice(expectedTotalSales)}
                  </p>
                  <p className="text-[10px] text-amber-50/95 font-mono font-semibold mt-0.5">
                    Cash Var: {formatExactPrice(variance, { signed: true })}
                  </p>
                </div>
              </div>
            </div>

            <div className="relative overflow-hidden rounded-2xl p-3.5 text-white shadow-[0_10px_24px_rgba(124,58,237,0.28)] border border-purple-300/40 bg-gradient-to-br from-[#5b21b6] via-[#7c3aed] to-[#9333ea]">
              <div className="absolute -right-4 -top-4 w-20 h-20 rounded-full bg-white/15 blur-xl pointer-events-none" />
              <div className="flex items-center gap-3 relative z-10">
                <div className="w-10 h-10 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
                  <TrendingUp className="w-5 h-5 text-purple-100" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-purple-100 leading-tight">Avg. Per Litre</p>
                  <p className="text-xl font-black font-mono leading-tight mt-0.5 truncate">
                    {formatExactPrice(weightedAvgPrice)}
                  </p>
                  <p className="text-[10px] text-purple-100/95 font-mono font-semibold mt-0.5">
                    Meter Var: {totalMeterVarianceLiters >= 0 ? "+" : ""}{totalMeterVarianceLiters.toFixed(2)} L
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TOP SHIFT TOOLBAR + MULTI-PUMP SELECTOR */}
        <div
          className={
            isTheme2
              ? "rounded-2xl bg-white border border-blue-200/90 text-slate-800 p-3.5 shadow-sm space-y-2.5"
              : "rounded-2xl bg-gradient-to-r from-[#071b45] via-[#0c265c] to-[#065f46] text-white p-4 shadow-sm space-y-3"
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={
                  isTheme2
                    ? "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-[10px] font-black uppercase"
                    : "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-[10px] font-black uppercase"
                }
              >
                {isNight ? <Moon className={`w-3 h-3 ${isTheme2 ? "text-indigo-600" : "text-indigo-200"}`} /> : <Sun className="w-3 h-3 text-amber-500" />}
                {shiftWindowUpper} SHIFT
              </span>
              <span className="text-xs font-black">{shift.attendant?.full_name}</span>
              <span className={`text-[11px] ${isTheme2 ? "text-slate-500 font-semibold" : "text-sky-200"}`}>
                · Time In: {startTimeStr} · Date: {shiftDateFormatted}
              </span>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => loadShiftTelemetry(true)}
                className={
                  isTheme2
                    ? "inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-[10.5px] font-extrabold transition"
                    : "inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/30 hover:bg-emerald-500/45 border border-emerald-300/40 text-[10px] font-bold transition"
                }
                title="Re-fetch fuel sales, Lubes, Gases, Credit invoices, Expenses & M-Pesa from Supabase"
              >
                <RotateCcw className="w-3 h-3" /> Re-Sync All From DB
              </button>
              <button
                type="button"
                onClick={syncAllMetersToPos}
                className={
                  isTheme2
                    ? "inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 text-[10.5px] font-extrabold transition"
                    : "inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-[10px] font-bold transition"
                }
                title="Copy Automatic (POS + RTT) Stop Meter values into Manual Nozzle Stop fields"
              >
                <Gauge className="w-3 h-3" /> Sync Manual = Auto (POS)
              </button>
              <button
                type="button"
                onClick={clearManualStopMeters}
                className={
                  isTheme2
                    ? "inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-[10.5px] font-extrabold transition"
                    : "inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/20 hover:bg-amber-500/35 border border-amber-300/40 text-[10px] font-bold transition"
                }
                title="Clear manual stop inputs so supervisor can type physical nozzle readings fresh"
              >
                <Eraser className="w-3 h-3" /> Clear Manual Stops
              </button>
            </div>
          </div>

          {discoveredSiblings.length > 1 && (
            <div className={`pt-2 border-t ${isTheme2 ? "border-slate-100" : "border-white/15"}`}>
              <p className={`text-[10px] font-extrabold uppercase tracking-wider mb-1.5 ${isTheme2 ? "text-blue-700" : "text-emerald-200"}`}>
                Attendant Active Pumps Included ({includedShifts.length}/{discoveredSiblings.length} Pumps · {nozzleLines.length} Nozzles):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {discoveredSiblings.map((sib) => {
                  const checked = selectedShiftIds.includes(sib.pump_shift_id)
                  return (
                    <button
                      key={sib.pump_shift_id}
                      type="button"
                      onClick={() => toggleShiftIncluded(sib.pump_shift_id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10.5px] font-bold border transition ${
                        checked
                          ? isTheme2
                            ? "bg-emerald-600 text-white border-emerald-500 shadow-sm"
                            : "bg-emerald-500 text-white border-emerald-300 shadow-sm"
                          : isTheme2
                            ? "bg-slate-50 text-slate-600 border-slate-200 hover:bg-blue-50"
                            : "bg-white/10 text-sky-100 border-white/20 hover:bg-white/20"
                      }`}
                    >
                      <span>{checked ? "✓" : "+"}</span>
                      <span>{sib.pump?.pump_name || `Pump #${sib.pump_id}`}</span>
                      <span className="opacity-80 text-[9.5px]">(2 Nozzles · {sib.pump?.fuel_type?.fuel_name || "Fuel"})</span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        {/* 1. PRODUCT, PUMPS & DUAL-NOZZLE READING SHEET (SEPARATE AUTO POS VS MANUAL NOZZLE READING + LIVE VARIANCE INTEL) */}
        <div
          className={
            isTheme2
              ? "bg-white rounded-2xl border border-blue-200/90 overflow-hidden shadow-[0_8px_28px_rgba(15,35,95,0.08)]"
              : "bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3 shadow-sm"
          }
        >
          <div
            className={
              isTheme2
                ? "px-4 py-2.5 text-white flex flex-wrap items-center justify-between gap-2"
                : "flex flex-wrap items-center justify-between gap-2"
            }
            style={isTheme2 ? { background: "linear-gradient(90deg, #0b225f 0%, #1d4ed8 65%, #0284c7 100%)" } : undefined}
          >
            <h3 className={`text-xs font-black flex items-center gap-2 uppercase tracking-wide ${isTheme2 ? "text-white" : "text-slate-900"}`}>
              <span className={isTheme2 ? "w-6 h-6 rounded-lg bg-amber-400/20 border border-amber-300/40 flex items-center justify-center" : ""}>
                <Fuel className={`w-4 h-4 ${isTheme2 ? "text-amber-300" : "text-emerald-600"}`} />
              </span>
              1. Product, Pumps &amp; Dual-Nozzle Reading Sheet
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              {isTheme2 && (
                <span className="px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-white text-[10px] font-extrabold">
                  {activePumpBadges}
                </span>
              )}
              <span
                className={
                  isTheme2
                    ? "px-2.5 py-0.5 rounded-full bg-sky-400/25 border border-sky-200/40 text-sky-50 text-[10.5px] font-black font-mono"
                    : "px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[10.5px] font-black font-mono"
                }
              >
                {combinedFuelLiters.toLocaleString("en-KE", { maximumFractionDigits: 3 })} LTRS
              </span>
              <span
                className={
                  isTheme2
                    ? "px-2.5 py-0.5 rounded-full bg-emerald-400/30 border border-emerald-200/50 text-white text-[10.5px] font-black font-mono"
                    : "px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10.5px] font-black font-mono"
                }
              >
                FUEL TOTAL: {formatExactPrice(fuelTotal)}
              </span>
            </div>
          </div>

          <div className={isTheme2 ? "p-3.5 space-y-3" : "space-y-2.5"}>
            {groupedProductNozzles.map(([productName, lines]) => {
              const prodLiters = lines.reduce((s, l) => s + l.totalLiters, 0)
              const prodAutoLiters = lines.reduce((s, l) => s + (l.autoStopLiters ?? 0), 0)
              const prodVarLiters = Number((prodLiters - prodAutoLiters).toFixed(3))
              const prodAmt = lines.reduce((s, l) => s + l.totalAmount, 0)
              const prodColor = lines[0]?.fuelColor || "#2563eb"
              return (
                <div key={productName} className={`rounded-xl overflow-hidden border ${isTheme2 ? "border-blue-200/80 shadow-sm" : "border-slate-200"}`}>
                  <div
                    className={`px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] ${
                      isTheme2 ? "bg-[#0d286b] text-white" : "bg-slate-900 text-white"
                    }`}
                  >
                    <span className="font-black tracking-wide flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full ring-2 ring-white/50" style={{ backgroundColor: prodColor }} />
                      PRODUCT: {productName.toUpperCase()}
                    </span>
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px]">
                      <span className="text-sky-200">Manual: <strong>{prodLiters.toFixed(2)} L</strong></span>
                      <span className="text-white/40">|</span>
                      <span className="text-amber-200">Auto: <strong>{prodAutoLiters.toFixed(2)} L</strong></span>
                      <span className="text-white/40">|</span>
                      <span
                        className={`px-1.5 py-0.5 rounded font-black ${
                          Math.abs(prodVarLiters) <= 0.1
                            ? "bg-emerald-500/30 text-emerald-200"
                            : prodVarLiters > 0
                              ? "bg-sky-500/35 text-sky-100"
                              : "bg-rose-500/40 text-rose-100"
                        }`}
                      >
                        Var: {prodVarLiters >= 0 ? "+" : ""}{prodVarLiters.toFixed(2)} L
                      </span>
                      <span className="text-emerald-300 font-black">· {formatExactPrice(prodAmt)}</span>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[960px] text-xs">
                      <thead
                        className={
                          isTheme2
                            ? "bg-[#11317e] text-[9.5px] font-extrabold text-sky-100 uppercase border-b border-blue-800/40"
                            : "bg-slate-50 text-[9.5px] font-extrabold text-slate-500 uppercase border-b border-slate-200"
                        }
                      >
                        <tr>
                          <th className="py-2 px-2.5 text-left">PUMP / NOZZLE</th>
                          <th className="py-2 px-2 text-left w-28">START *</th>
                          <th className="py-2 px-2 text-left w-36">AUTO (POS) STOP</th>
                          <th className="py-2 px-2 text-left w-32">MANUAL STOP *</th>
                          <th className="py-2 px-2 text-right">DISPENSED (L)</th>
                          <th className="py-2 px-2 text-center">VAR (MANUAL−AUTO)</th>
                          <th className="py-2 px-2 text-left w-24">PRICE / L</th>
                          <th className="py-2 px-2.5 text-right">TOTAL (KES)</th>
                          <th className="py-2 px-2 text-center">STATUS</th>
                          <th className="py-2 px-2 text-right w-14">SPLIT</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-blue-100/70">
                        {lines.map((nz, lineIdx) => {
                          const rowKey = nz.lineKey || `${nz.pumpShiftId}-n${nz.nozzleNumber || 1}`
                          const draftRow = nozzleDrafts.find((d) => d.lineKey === rowKey)
                          const hasManualInput = (draftRow?.stopMeterText ?? "").trim() !== ""
                          const autoClose = nz.autoCloseMeter ?? nz.startMeter
                          const autoL = nz.autoStopLiters ?? 0
                          const varL = nz.meterVarianceLiters ?? 0
                          const varKes = nz.meterVarianceKes ?? 0
                          const rowStatus = nz.meterStatus || "N/A"
                          const stripeClass = isTheme2 && lineIdx % 2 === 1 ? "bg-[#f3f7ff]" : "bg-white"
                          return (
                            <tr key={rowKey} className={`${stripeClass} hover:bg-blue-50/60 transition-colors`}>
                              <td className="py-2 px-2.5">
                                <p className="font-black text-slate-800">
                                  <span className="text-blue-700">{formatPumpNozzleName(nz.pumpName, nz.nozzleNumber || (lineIdx % 2 === 0 ? 1 : 2), nz.nozzleLabel)}</span>
                                </p>
                                {nz.nozzleNumber === 1 && !draftRow?.isSplit && (
                                  <p className="text-[10px] text-slate-500 font-mono">
                                    POS: {(posByShiftMap[nz.pumpShiftId]?.liters || 0).toFixed(2)} L ({posByShiftMap[nz.pumpShiftId]?.count || 0} tx)
                                  </p>
                                )}
                              </td>
                              <td className="py-2 px-2">
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={draftRow?.startMeterText ?? String(nz.startMeter)}
                                  onChange={(e) => updateNozzleDraft(rowKey, "startMeterText", e.target.value)}
                                  className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-mono font-bold text-xs text-slate-700 focus:border-blue-500 outline-none"
                                />
                              </td>
                              <td className="py-2 px-2">
                                <div className="flex items-center justify-between gap-1 px-2 py-1 rounded-lg bg-indigo-50/85 border border-indigo-200/80">
                                  <div className="min-w-0">
                                    <p className="font-mono font-black text-xs text-indigo-900 truncate">{autoClose.toLocaleString("en-KE", { maximumFractionDigits: 3 })}</p>
                                    <p className="font-mono text-[9.5px] font-bold text-indigo-600">
                                      Auto: {autoL.toLocaleString("en-KE", { maximumFractionDigits: 2 })} L
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => copyAutoStopToNozzle(rowKey, autoClose)}
                                    className="p-1 rounded bg-white hover:bg-indigo-600 text-indigo-600 hover:text-white border border-indigo-200 transition shrink-0"
                                    title="Copy Auto (POS) Stop into Manual Nozzle Stop"
                                  >
                                    <Copy className="w-3 h-3" />
                                  </button>
                                </div>
                              </td>
                              <td className="py-2 px-2">
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={draftRow?.stopMeterText ?? String(nz.stopMeter)}
                                  onChange={(e) => updateNozzleDraft(rowKey, "stopMeterText", e.target.value)}
                                  className={`w-full px-2 py-1.5 rounded-lg font-mono font-black text-xs outline-none transition ${
                                    !hasManualInput
                                      ? "bg-amber-50 border-2 border-amber-400 text-slate-900 focus:border-blue-600"
                                      : Math.abs(varL) > 0.1
                                        ? "bg-white border-2 border-amber-400 text-slate-900 focus:border-blue-600"
                                        : "bg-[#f8faff] border-2 border-blue-400 text-slate-900 focus:border-emerald-500"
                                  }`}
                                  placeholder="Enter manual stop"
                                />
                              </td>
                              <td className="py-2 px-2 text-right">
                                <span className="inline-block px-2 py-1 rounded-lg bg-blue-50/90 font-mono font-black text-blue-700">
                                  {hasManualInput ? nz.totalLiters.toLocaleString("en-KE", { maximumFractionDigits: 3 }) : "—"}
                                </span>
                              </td>
                              <td className="py-2 px-2 text-center font-mono">
                                {!hasManualInput ? (
                                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">Pending</span>
                                ) : (
                                  <div className="inline-flex flex-col items-center">
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                                        rowStatus === "OK" || rowStatus === "N/A"
                                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                          : varL > 0
                                            ? "bg-blue-50 text-blue-700 border-blue-200"
                                            : "bg-rose-50 text-rose-700 border-rose-200"
                                      }`}
                                    >
                                      {varL >= 0 ? "+" : ""}{varL.toFixed(2)} L
                                    </span>
                                    {Math.abs(varKes) >= 0.5 && (
                                      <span className={`text-[9.5px] font-extrabold mt-0.5 ${varL >= 0 ? "text-blue-700" : "text-rose-600"}`}>
                                        {varKes >= 0 ? "+" : "−"}KES {Math.abs(varKes).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </td>
                              <td className="py-2 px-2">
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={draftRow?.priceText ?? String(nz.pricePerLiter)}
                                  onChange={(e) => updateNozzleDraft(rowKey, "priceText", e.target.value)}
                                  className="w-full px-2 py-1.5 bg-[#f8faff] border border-slate-200 rounded-lg font-mono font-bold text-xs text-slate-800 focus:border-emerald-500 outline-none"
                                />
                              </td>
                              <td className="py-2 px-2.5 text-right font-mono font-black text-emerald-600">
                                {nz.totalAmount.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </td>
                              <td className="py-2 px-2 text-center">
                                {rowStatus === "OK" ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-black shadow-sm">
                                    <CheckCircle className="w-3 h-3" /> OK
                                  </span>
                                ) : rowStatus === "N/A" ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 text-[10px] font-black">
                                    N/A
                                  </span>
                                ) : (
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-white text-[10px] font-black shadow-sm ${
                                      varL > 0 ? "bg-amber-500" : "bg-rose-600"
                                    }`}
                                  >
                                    <AlertTriangle className="w-3 h-3" /> VAR
                                  </span>
                                )}
                              </td>
                              <td className="py-2 px-2 text-right">
                                {draftRow?.isSplit ? (
                                  <button
                                    type="button"
                                    onClick={() => removeNozzleSplit(rowKey)}
                                    className="p-1 text-rose-500 hover:text-rose-700"
                                    title="Remove price split row"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => addPriceSplitForNozzle(nz)}
                                    className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-blue-100 text-[9.5px] font-bold text-slate-700 hover:text-blue-700"
                                    title="Split meter reading for mid-shift price change"
                                  >
                                    +Split
                                  </button>
                                )}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )
            })}

            {/* HANDY METER VARIANCE INTELLIGENCE BAR (MANUAL PHYSICAL METER VS AUTO POS) */}
            <div
              className={`rounded-xl p-3 border flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                isMeterBalanced
                  ? "bg-emerald-50/90 border-emerald-200"
                  : isMeterGain
                    ? "bg-blue-50/90 border-blue-200"
                    : "bg-rose-50/90 border-rose-200"
              }`}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                      isMeterBalanced
                        ? "bg-emerald-600 text-white"
                        : isMeterGain
                          ? "bg-blue-600 text-white"
                          : "bg-rose-600 text-white"
                    }`}
                  >
                    {isMeterBalanced ? <CheckCircle className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                    {isMeterBalanced
                      ? "Meter Variance Intelligence · Synchronized"
                      : isMeterGain
                        ? "Meter Gain · Manual Exceeds Auto POS"
                        : "Meter Short · Auto POS Exceeds Manual"}
                  </span>
                  <span className="text-[11px] font-mono font-black text-slate-800">
                    Manual {combinedFuelLiters.toFixed(2)} L vs Auto {totalAutoLiters.toFixed(2)} L ={" "}
                    <span className={isMeterBalanced ? "text-emerald-700" : isMeterGain ? "text-blue-700" : "text-rose-700"}>
                      {totalMeterVarianceLiters >= 0 ? "+" : ""}{totalMeterVarianceLiters.toFixed(2)} L (
                      {totalMeterVarianceKes >= 0 ? "+" : "−"}KES {Math.abs(totalMeterVarianceKes).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })})
                    </span>
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 leading-snug">
                  {isMeterBalanced
                    ? "Physical manual pump nozzle totals match live POS fuel sales (+ RTT) within ±0.10 L calibration tolerance."
                    : isMeterGain
                      ? `Physical dispenser totalizer recorded +${totalMeterVarianceLiters.toFixed(2)} L more than POS tickets — check unrecorded cash/credit dockets${c2bStationUnlinkedHint.count > 0 ? `, ${c2bStationUnlinkedHint.count} unlinked C2B M-Pesa receipt(s) (${formatCurrency(c2bStationUnlinkedHint.total)})` : ""}, or unlogged RTT test draws.`
                      : `POS tickets exceed physical nozzle totalizers by ${Math.abs(totalMeterVarianceLiters).toFixed(2)} L — verify Start/Stop digits on manual nozzles or check for duplicate/wrong-pump POS entries.`}
                </p>
                {pumpReconciliationSummary.length > 1 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {pumpReconciliationSummary.map((pr) => (
                      <span
                        key={pr.pumpShiftId}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                          Math.abs(pr.diffL) <= 0.1
                            ? "bg-emerald-100/80 border-emerald-200 text-emerald-800"
                            : "bg-white border-amber-300 text-amber-900"
                        }`}
                      >
                        {pr.pumpName}: {pr.manualL.toFixed(1)}L vs {pr.autoL.toFixed(1)}L ({pr.diffL >= 0 ? "+" : ""}{pr.diffL.toFixed(2)}L)
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const note = `Meter Var: ${totalMeterVarianceLiters >= 0 ? "+" : ""}${totalMeterVarianceLiters.toFixed(2)} L (${totalMeterVarianceKes >= 0 ? "+" : "-"}KES ${Math.abs(totalMeterVarianceKes).toFixed(2)}) | Cash Var: ${formatExactPrice(variance, { signed: true })}`
                    setHandoverNotes((prev) => (prev.trim() ? `${prev.trim()} | ${note}` : note))
                    toast.success("Added to Remarks", "Meter & cash variance breakdown attached to Remarks")
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-[10.5px] font-extrabold text-slate-700 shadow-xs transition"
                >
                  + Add Variance Note
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* 2. LUBES & GASES TABLES (SIDE-BY-SIDE LIVE + EDITABLE) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          <NonFuelWorksheetCard
            title="LUBES"
            accent="amber"
            icon={<Layers className="w-4 h-4 text-amber-600" />}
            items={lubesLines}
            total={lubesTotal}
            itemPlaceholder="e.g. 2T x2, Coolant"
            onAdd={(item) => setLubesLines((prev) => [...prev, item])}
            onRemove={(idx) => setLubesLines((prev) => prev.filter((_, i) => i !== idx))}
          />
          <NonFuelWorksheetCard
            title="GASES"
            accent="sky"
            icon={<Flame className="w-4 h-4 text-sky-600" />}
            items={gasesLines}
            total={gasesTotal}
            itemPlaceholder="e.g. ProGas 13kg Refill"
            onAdd={(item) => setGasesLines((prev) => [...prev, item])}
            onRemove={(idx) => setGasesLines((prev) => prev.filter((_, i) => i !== idx))}
          />
        </div>

        {/* 3. RTT (RETURN TO TANK) & EXPECTED TOTAL SALES + DIPSTICK ROW */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          <div className="lg:col-span-7 bg-white rounded-2xl border border-orange-200/80 p-4 space-y-2.5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                <Truck className="w-4 h-4 text-orange-600" /> 3. RTT (Return To Tank) &amp; Tank Dipstick
                {rttEventsCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-orange-100 text-orange-800 border border-orange-200 text-[9.5px] font-extrabold">
                    {rttEventsCount} Mobile RTT Loaded
                  </span>
                )}
              </h3>
              {hasDipComparison && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[9.5px] font-black font-mono ${
                    Math.abs(tankVarianceLiters) < 5 ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"
                  }`}
                >
                  Dip Var: {tankVarianceLiters >= 0 ? "+" : ""}{tankVarianceLiters.toFixed(1)} L
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div>
                <label className="block text-[9.5px] font-bold text-orange-700 mb-1">RTT Liters</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={rttLitersText}
                  onChange={(e) => {
                    if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) setRttLitersText(e.target.value)
                  }}
                  className="w-full px-2.5 py-1.5 bg-orange-50/40 border border-orange-200 rounded-xl text-xs font-black font-mono outline-none focus:border-orange-500"
                  placeholder="0"
                />
              </div>
              <div>
                <label className="block text-[9.5px] font-bold text-orange-700 mb-1">RTT Price/L</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={rttPriceText}
                  onChange={(e) => {
                    if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) setRttPriceText(e.target.value)
                  }}
                  className="w-full px-2.5 py-1.5 bg-[#f8faff] border border-slate-200 rounded-xl text-xs font-bold font-mono outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-[9.5px] font-bold text-emerald-700 mb-1">Close Dip (L)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={closingDipText}
                  onChange={(e) => {
                    if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) setClosingDipText(e.target.value)
                  }}
                  placeholder={expectedClosingDip > 0 ? String(expectedClosingDip) : "Optional"}
                  className="w-full px-2.5 py-1.5 bg-[#f8faff] border border-emerald-200 rounded-xl text-xs font-bold font-mono outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[9.5px] font-bold text-teal-700 mb-1">Close Float</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={closingFloatText}
                  onChange={(e) => {
                    if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) setClosingFloatText(e.target.value)
                  }}
                  className="w-full px-2.5 py-1.5 bg-[#f8faff] border border-teal-200 rounded-xl text-xs font-bold font-mono outline-none focus:border-teal-500"
                />
              </div>
            </div>
            <p className="text-[10.5px] text-slate-500">
              RTT Deduction: <strong className="text-orange-700 font-mono">−{formatExactPrice(rttAmount)}</strong>
              {(shift.opening_dipstick_reading || 0) > 0 && (
                <> · Open Dip: <strong>{shift.opening_dipstick_reading} L</strong> (+{midShiftRefillsLiters} L refills) → Expected Close: <strong>{expectedClosingDip} L</strong></>
              )}
            </p>
          </div>

          <div className="lg:col-span-5 rounded-2xl bg-gradient-to-br from-blue-600 via-indigo-700 to-emerald-700 text-white p-4 shadow-md flex flex-col justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-sky-200">
                Expected Total Sales (Fuel + Lubes + Gases − RTT)
              </p>
              <p className="text-2xl font-black font-mono mt-1">{formatExactPrice(expectedTotalSales)}</p>
            </div>
            <div className="grid grid-cols-4 gap-1.5 pt-2.5 mt-2 border-t border-white/20 text-[10px] font-mono">
              <div><span className="block text-sky-200 text-[9px]">FUEL</span>{fuelTotal.toLocaleString()}</div>
              <div><span className="block text-sky-200 text-[9px]">+LUBES</span>{lubesTotal.toLocaleString()}</div>
              <div><span className="block text-sky-200 text-[9px]">+GASES</span>{gasesTotal.toLocaleString()}</div>
              <div><span className="block text-amber-200 text-[9px]">−RTT</span>{rttAmount.toLocaleString()}</div>
            </div>
          </div>
        </div>

        {/* 4. PAYMENTS RECONCILIATION (INVOICES, M-PESA, VISA, EXPENSES, CASH COINS + NOTES) */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-black text-slate-900 flex items-center gap-1.5 uppercase tracking-wide">
              <DollarSign className="w-4 h-4 text-emerald-600" /> 4. Payments Reconciliation &amp; Cash Drawer Count
            </h3>
            {loadingTelemetry ? (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-blue-600">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Syncing POS, Lubes, Gases &amp; C2B...
              </span>
            ) : c2bStationUnlinkedHint.count > 0 ? (
              <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[10px] font-bold text-amber-800">
                Notice: {c2bStationUnlinkedHint.count} unlinked C2B receipt(s) ({formatCurrency(c2bStationUnlinkedHint.total)}) on station
              </span>
            ) : null}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {/* Invoices Total (Credit) */}
            <div className="p-3 rounded-xl bg-purple-50/50 border border-purple-200/80 space-y-1">
              <label className="flex items-center gap-1 text-[10px] font-black uppercase text-purple-800">
                <Receipt className="w-3.5 h-3.5" /> Invoices Total (Credit)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={invoicesText}
                onChange={(e) => {
                  if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) setInvoicesText(e.target.value)
                }}
                className="w-full px-3 py-2 bg-white border border-purple-200 rounded-lg font-mono font-black text-sm text-purple-900 outline-none focus:border-purple-500"
              />
            </div>

            {/* M-Pesa Total */}
            <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200/80 space-y-1">
              <label className="flex items-center gap-1 text-[10px] font-black uppercase text-emerald-800">
                <Smartphone className="w-3.5 h-3.5" /> M-Pesa Total
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={mpesaText}
                onChange={(e) => {
                  if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) setMpesaText(e.target.value)
                }}
                className="w-full px-3 py-2 bg-white border border-emerald-200 rounded-lg font-mono font-black text-sm text-emerald-900 outline-none focus:border-emerald-500"
              />
            </div>

            {/* Visa Card */}
            <div className="p-3 rounded-xl bg-blue-50/50 border border-blue-200/80 space-y-1">
              <label className="flex items-center gap-1 text-[10px] font-black uppercase text-blue-800">
                <CreditCard className="w-3.5 h-3.5" /> Visa (Detail &amp; Total)
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={visaDetailText}
                  onChange={(e) => {
                    const v = e.target.value
                    setVisaDetailText(v)
                    const sum = sumPlusExpression(v)
                    if (sum > 0) setVisaTotalText(String(sum))
                  }}
                  placeholder="e.g. 800"
                  className="px-2.5 py-2 bg-white border border-blue-200 rounded-lg font-mono text-xs outline-none focus:border-blue-500"
                />
                <input
                  type="text"
                  inputMode="decimal"
                  value={visaTotalText}
                  onChange={(e) => {
                    if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) setVisaTotalText(e.target.value)
                  }}
                  className="px-2.5 py-2 bg-white border border-blue-200 rounded-lg font-mono font-black text-sm text-blue-900 outline-none focus:border-blue-500"
                />
              </div>
            </div>

            {/* Expenses */}
            <div className="p-3 rounded-xl bg-rose-50/50 border border-rose-200/80 space-y-1">
              <div className="flex items-center justify-between gap-1">
                <label className="flex items-center gap-1 text-[10px] font-black uppercase text-rose-800">
                  <ArrowDownRight className="w-3.5 h-3.5" /> Expenses (e.g. 100 + 60)
                </label>
                {stationExpenseHint.total > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const prevDetail = expensesDetailText.trim()
                      const combinedDetail = prevDetail ? `${prevDetail} + ${stationExpenseHint.detail}` : stationExpenseHint.detail
                      const combinedTotal = Number(((parseFloat(expensesTotalText) || 0) + stationExpenseHint.total).toFixed(2))
                      setExpensesDetailText(combinedDetail)
                      setExpensesTotalText(String(combinedTotal))
                    }}
                    className="text-[9.5px] font-black text-rose-700 hover:underline"
                    title="Import station petty cash expenses logged during this shift window"
                  >
                    +Import DB ({formatCurrency(stationExpenseHint.total)})
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={expensesDetailText}
                  onChange={(e) => {
                    const v = e.target.value
                    setExpensesDetailText(v)
                    const sum = sumPlusExpression(v)
                    if (sum > 0 || v.trim() === "") setExpensesTotalText(String(sum))
                  }}
                  placeholder="100 + 60"
                  className="px-2.5 py-2 bg-white border border-rose-200 rounded-lg font-mono text-xs outline-none focus:border-rose-500"
                />
                <input
                  type="text"
                  inputMode="decimal"
                  value={expensesTotalText}
                  onChange={(e) => {
                    if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) setExpensesTotalText(e.target.value)
                  }}
                  className="px-2.5 py-2 bg-white border border-rose-200 rounded-lg font-mono font-black text-sm text-rose-900 outline-none focus:border-rose-500"
                />
              </div>
            </div>

            {/* Cash Coins + Notes = Cash Total */}
            <div className="md:col-span-2 p-3 rounded-xl bg-amber-50/60 border border-amber-200/90 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1 text-[10px] font-black uppercase text-amber-900">
                  <Coins className="w-3.5 h-3.5" /> Cash Count: Coins + Notes = Total ({formatExactPrice(cashTotal)})
                </label>
                {expectedCashAfterNonCash > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const coins = parseFloat(cashCoinsText) || 0
                      setCashNotesText(String(Math.max(0, Number((expectedCashAfterNonCash - coins).toFixed(2)))))
                    }}
                    className="text-[10px] font-black text-emerald-700 hover:underline"
                  >
                    Fill Expected Cash ({formatExactPrice(expectedCashAfterNonCash)})
                  </button>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <span className="text-[9.5px] font-bold text-slate-500 block">Cash - Coins</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={cashCoinsText}
                    onChange={(e) => {
                      if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) setCashCoinsText(e.target.value)
                    }}
                    placeholder="e.g. 275"
                    className="w-full px-2.5 py-1.5 bg-white border border-amber-200 rounded-lg font-mono font-black text-sm text-slate-900 outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <span className="text-[9.5px] font-bold text-slate-500 block">Cash - Notes</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={cashNotesText}
                    onChange={(e) => {
                      if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) setCashNotesText(e.target.value)
                    }}
                    placeholder="e.g. 18350"
                    className="w-full px-2.5 py-1.5 bg-white border border-amber-200 rounded-lg font-mono font-black text-sm text-slate-900 outline-none focus:border-amber-500"
                  />
                </div>
                <div className="bg-white rounded-lg border border-amber-300 px-2.5 py-1.5 flex flex-col justify-center">
                  <span className="text-[9.5px] font-bold text-amber-800 uppercase">Cash Total</span>
                  <span className="font-mono font-black text-sm text-slate-900">{formatExactPrice(cashTotal)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* ACTUAL VS EXPECTED BAR */}
          <div className="rounded-xl p-3 bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Expected Total Sales</span>
                <span className="font-mono font-black text-slate-900 text-sm">{formatExactPrice(expectedTotalSales)}</span>
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Actual Total Sales</span>
                <span className="font-mono font-black text-blue-700 text-sm">{formatExactPrice(actualTotalSales)}</span>
              </div>
            </div>

            <div
              className={`px-3.5 py-1.5 rounded-full flex items-center gap-2 border text-xs font-black font-mono ${
                isCashShortage
                  ? "bg-rose-50 border-rose-200 text-rose-700"
                  : isCashSurplus
                  ? "bg-blue-50 border-blue-200 text-blue-700"
                  : "bg-emerald-50 border-emerald-200 text-emerald-700"
              }`}
            >
              {isCashShortage ? (
                <ArrowDownRight size={15} />
              ) : isCashSurplus ? (
                <ArrowUpRight size={15} />
              ) : (
                <CheckCircle size={15} />
              )}
              <span>
                {isCashShortage ? "SHORTAGE" : isCashSurplus ? "SURPLUS" : "BALANCED"}:{" "}
                {formatExactPrice(variance, { signed: true })}
              </span>
            </div>
          </div>
        </div>

        {/* 5. SIGN-OFF METADATA & REMARKS */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3 shadow-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">Time Out (Printed on Sheet)</label>
              <input
                type="text"
                value={timeOutText}
                onChange={(e) => setTimeOutText(e.target.value)}
                placeholder="e.g. 7:30 AM"
                className="w-full px-3 py-2 bg-[#f8faff] border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">Checked By (Supervisor / Manager)</label>
              <input
                type="text"
                value={checkedByText}
                onChange={(e) => setCheckedByText(e.target.value)}
                placeholder="Supervisor name (optional)"
                className="w-full px-3 py-2 bg-[#f8faff] border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-blue-500"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-black text-slate-800 flex items-center gap-1.5 mb-1">
              <FileText className="w-4 h-4 text-slate-500" /> Remarks / Variance Notes
            </label>
            <textarea
              value={handoverNotes}
              onChange={(e) => setHandoverNotes(e.target.value)}
              rows={2}
              className="w-full px-3.5 py-2 bg-[#f8faff] border border-slate-200 rounded-xl focus:border-blue-500 outline-none text-xs font-medium resize-none"
              placeholder="Record nozzle observations, voucher details, or variance explanation..."
            />
          </div>
        </div>

        {showConfirm && (
          <div className="p-4 bg-rose-50 border-2 border-rose-200 rounded-2xl flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-black text-rose-800">Confirm Attendant Shift Closure?</p>
              <p className="text-[11px] text-rose-700 mt-0.5">
                Closes <strong>{nozzleLines.length} nozzle{nozzleLines.length === 1 ? "" : "s"}</strong> for{" "}
                <strong>{shift.attendant?.full_name}</strong>: <strong>{combinedFuelLiters.toFixed(2)} L</strong> fuel
                (Auto {totalAutoLiters.toFixed(2)} L, Meter Var {totalMeterVarianceLiters >= 0 ? "+" : ""}{totalMeterVarianceLiters.toFixed(2)} L),{" "}
                Lubes {formatExactPrice(lubesTotal)}, Gases {formatExactPrice(gasesTotal)}, RTT −{rttLiters} L,{" "}
                Expected {formatExactPrice(expectedTotalSales)}, Actual {formatExactPrice(actualTotalSales)}, Cash Variance{" "}
                <strong>{formatExactPrice(variance, { signed: true })}</strong>.
              </p>
            </div>
          </div>
        )}
      </form>
  )

  if (isTheme2) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose()
        }}
        className="fixed inset-0 z-[120] bg-slate-950/55 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-5 transition-opacity duration-150"
      >
        <div className="bg-[#f4f8ff] rounded-[28px] border-2 border-white shadow-[0_32px_90px_rgba(3,30,105,0.42)] w-full max-w-6xl overflow-hidden max-h-[94vh] flex flex-col">
          {/* THEME 2: VIBRANT CANOPY HEADER WITH STATION ARTWORK & SPEED RIBBON */}
          <div
            className="relative overflow-hidden shrink-0 text-white no-print"
            style={{ background: "linear-gradient(120deg, #003399 0%, #0066eb 48%, #0ea5e9 100%)" }}
          >
            {/* Blended Petrol Station Canopy Artwork */}
            <div className="pointer-events-none absolute inset-y-0 right-0 w-[48%] hidden sm:block">
              <img
                src="/images/alphaplus-canopy.png"
                alt="Station Canopy"
                className="w-full h-full object-cover object-center opacity-75 mix-blend-lighten"
              />
              <div
                className="absolute inset-0"
                style={{
                  background:
                    "linear-gradient(90deg, rgba(0,75,212,0.96) 0%, rgba(0,96,228,0.65) 38%, rgba(14,165,233,0.12) 100%)",
                }}
              />
            </div>

            <div className="relative z-10 px-5 sm:px-7 py-4 sm:py-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-full bg-white/15 border-2 border-cyan-300/70 shadow-[0_0_24px_rgba(56,189,248,0.55)] flex items-center justify-center shrink-0">
                  <Fuel className="w-6 h-6 text-white" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg sm:text-2xl font-black tracking-tight text-white">
                      Close Shift &amp; <span className="text-yellow-300">Summary</span>
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full bg-white/20 border border-white/30 text-[10px] font-black uppercase">
                      {nozzleLines.length} Nozzle{nozzleLines.length === 1 ? "" : "s"} · {durationHrs}h {durationMins}m
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm font-bold text-blue-50 mt-0.5 truncate uppercase tracking-wide">
                    {shift.station?.station_name || "Station"} — {shiftWindowUpper} SHIFT · {shift.attendant?.full_name || "Attendant"}
                  </p>
                  <p className="text-[11px] text-cyan-100 font-semibold flex items-center gap-1.5 mt-0.5">
                    <Clock className="w-3.5 h-3.5 text-yellow-300 shrink-0" />
                    <span>
                      Shift Time: {startTimeStr} – {timeOutText} &nbsp;|&nbsp; Date: {shiftDateFormatted}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                {themeToggleBtn}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close modal"
                  className="w-9 h-9 rounded-full bg-[#062266]/75 hover:bg-[#062266] border border-white/40 flex items-center justify-center text-white shadow-md transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Signature Canopy Speed Stripe Ribbon */}
            <div className="h-1.5 w-full bg-gradient-to-r from-[#e11d48] via-[#ffffff] to-[#16a34a]" />
          </div>

          {/* Scrollable Body */}
          <div className="min-h-0 flex-1 overflow-y-auto">{renderFormBody()}</div>

          {/* Sticky Bright Footer matching Theme 2 */}
          <div className="px-4 sm:px-6 py-3 bg-white border-t border-blue-100 space-y-2.5 shrink-0 no-print relative">
            <div className="rounded-2xl bg-emerald-50/90 border border-emerald-200 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-3 font-bold text-slate-700">
                <span className="flex items-center gap-1.5">
                  <CheckCircle className="w-4 h-4 text-emerald-600" />
                  Expected Sales: <span className="font-black text-slate-900 font-mono">{formatExactPrice(expectedTotalSales)}</span>
                  <span className="text-emerald-600 font-black">✓</span>
                </span>
                <span className="text-emerald-300">|</span>
                <span className="flex items-center gap-1">
                  Variance:{" "}
                  <span className={`font-black font-mono ${isCashShortage ? "text-rose-600" : isCashSurplus ? "text-blue-700" : "text-emerald-700"}`}>
                    {formatExactPrice(variance, { signed: true })}
                  </span>
                  {!isCashShortage && !isCashSurplus && <span className="text-emerald-600 font-black">✓</span>}
                </span>
                <span className="text-emerald-300">|</span>
                <span className="flex items-center gap-1">
                  Meter Var:{" "}
                  <span className={`font-black font-mono ${isMeterBalanced ? "text-emerald-700" : isMeterGain ? "text-blue-700" : "text-rose-600"}`}>
                    {totalMeterVarianceLiters >= 0 ? "+" : ""}{totalMeterVarianceLiters.toFixed(2)} L
                  </span>
                </span>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={autoPrintOnClose}
                onClick={() => setAutoPrintOnClose((prev) => !prev)}
                className="inline-flex items-center gap-2 text-[11.5px] font-black text-slate-800 cursor-pointer select-none"
              >
                <Printer className="w-3.5 h-3.5 text-slate-600" />
                <span>Print Shift Summary on Close</span>
                <span
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                    autoPrintOnClose ? "bg-emerald-500" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                      autoPrintOnClose ? "translate-x-4.5" : "translate-x-1"
                    }`}
                  />
                </span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {lastDraftSavedAt && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10.5px] font-extrabold">
                    <Save className="w-3 h-3" />
                    Draft Saved{" "}
                    {new Date(lastDraftSavedAt).toLocaleTimeString("en-KE", {
                      timeZone: "Africa/Nairobi",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}{" "}
                    EAT · Shift Still Open
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 ml-auto">
                <button
                  type="button"
                  disabled={savingDraft || loading}
                  onClick={() => handleSaveDraft(false)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-indigo-50 hover:bg-indigo-100 border border-indigo-300 text-indigo-800 text-xs font-extrabold shadow-xs disabled:opacity-60 transition"
                  title="Save all manual nozzle readings, splits, payments, RTT, dipstick & remarks to DB without closing the shift"
                >
                  {savingDraft ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  Save Draft
                </button>
                <button
                  type="button"
                  disabled={savingDraft || loading}
                  onClick={() => handleSaveDraft(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white hover:bg-blue-50 border border-blue-200 text-blue-700 text-xs font-extrabold shadow-xs disabled:opacity-60 transition"
                  title="Save all fields & manual readings to DB, then open Shift Summary Report preview before closing"
                >
                  <Printer className="w-3.5 h-3.5" /> Save &amp; Preview
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (showConfirm) setShowConfirm(false)
                    else onClose()
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold shadow-xs transition"
                >
                  <X className="w-3.5 h-3.5" /> {showConfirm ? "Go Back" : "Cancel"}
                </button>
                <button
                  type="submit"
                  form="end-shift-form"
                  disabled={loading || savingDraft}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-full text-white text-xs font-black shadow-[0_6px_22px_rgba(22,163,74,0.42)] hover:brightness-105 disabled:opacity-60 transition"
                  style={{
                    background: showConfirm
                      ? "linear-gradient(135deg, #dc2626 0%, #e11d48 100%)"
                      : "linear-gradient(135deg, #16a34a 0%, #22c55e 100%)",
                  }}
                >
                  {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle className="w-3.5 h-3.5" />}
                  <span>
                    {showConfirm
                      ? `Confirm Close (${nozzleLines.length} Nozzle${nozzleLines.length === 1 ? "" : "s"})`
                      : "Review & Close Shift"}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <UltraModalShell
      open={true}
      onClose={onClose}
      maxWidth="max-w-6xl"
      gradient="linear-gradient(135deg, #071b45 0%, #1d4ed8 50%, #059669 100%)"
      icon={<Pause className="w-5 h-5 text-white" />}
      title={`Close Shift & Summary · ${shift.attendant?.full_name || "Attendant"}`}
      subtitle={`${shift.station?.station_name || "Station"} · ${shiftWindowUpper} SHIFT · Time In ${startTimeStr} · Date ${shiftDateFormatted}`}
      badge={
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-[10px] font-black uppercase">
            {nozzleLines.length} Nozzle{nozzleLines.length === 1 ? "" : "s"} · {durationHrs}h {durationMins}m
          </span>
          {themeToggleBtn}
        </div>
      }
      footer={
        <>
          <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-slate-600">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className={`w-4 h-4 ${isCashShortage ? "text-rose-600" : "text-emerald-600"}`} />
              Expected Sales: <span className="font-black text-slate-900 font-mono">{formatExactPrice(expectedTotalSales)}</span>
            </span>
            <span className="text-slate-300">|</span>
            <span>
              Variance:{" "}
              <span className={`font-black font-mono ${isCashShortage ? "text-rose-600" : isCashSurplus ? "text-blue-600" : "text-emerald-700"}`}>
                {formatExactPrice(variance, { signed: true })}
              </span>
            </span>
            <span className="text-slate-300">|</span>
            <span>
              Meter Var:{" "}
              <span className={`font-black font-mono ${isMeterBalanced ? "text-emerald-700" : isMeterGain ? "text-blue-600" : "text-rose-600"}`}>
                {totalMeterVarianceLiters >= 0 ? "+" : ""}{totalMeterVarianceLiters.toFixed(2)} L
              </span>
            </span>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-indigo-700 cursor-pointer select-none ml-1">
              <input
                type="checkbox"
                checked={autoPrintOnClose}
                onChange={(e) => setAutoPrintOnClose(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600"
              />
              Print Shift Summary on Close
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={savingDraft}
              onClick={() => handleSaveDraft(false)}
              className="border-indigo-300 bg-indigo-50 text-indigo-800 hover:bg-indigo-100 font-bold"
            >
              <Save className="w-3.5 h-3.5" /> Save Draft
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={savingDraft}
              onClick={() => handleSaveDraft(true)}
              className="border-indigo-200 text-indigo-700 hover:bg-indigo-50 font-bold"
            >
              <Printer className="w-3.5 h-3.5" /> Save &amp; Preview Summary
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
              <Pause className="w-3.5 h-3.5" />
              {showConfirm
                ? `Confirm Close (${nozzleLines.length} Nozzle${nozzleLines.length === 1 ? "" : "s"})`
                : "Review & Close Shift"}
            </Button>
          </div>
        </>
      }
    >
      {renderFormBody()}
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
  const shiftSummary = parseShiftSummaryNotes(shift.handover_notes)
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
                if (!ok) toast.error("Popup Blocked", "Allow browser popups to print Shift Summary Report")
              }}
            >
              <Printer className="w-3.5 h-3.5" /> Print Shift Summary Report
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

        {shiftSummary && (
          <div className="bg-gradient-to-br from-blue-50/80 via-white to-emerald-50/80 rounded-2xl border border-blue-200/80 p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-black text-slate-900 flex items-center gap-1.5">
                <Banknote className="w-4 h-4 text-blue-600" /> Attendant Shift Summary ({shiftSummary.nozzles.length} Nozzle{shiftSummary.nozzles.length === 1 ? "" : "s"})
              </span>
              <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-bold font-mono">
                Expected {formatExactPrice(shiftSummary.expectedTotalSales)} · Actual {formatExactPrice(shiftSummary.actualTotalSales)}
              </span>
            </div>
            {shiftSummary.nozzles.length > 0 && (
              <div className="space-y-1">
                {shiftSummary.nozzles.map((nz, idx) => (
                  <div key={nz.lineKey || idx} className="px-2.5 py-1.5 bg-white rounded-xl border border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                    <span className="font-sans font-bold text-blue-700">
                      {formatPumpNozzleName(nz.pumpName, nz.nozzleNumber || (idx % 2 === 0 ? 1 : 2), nz.nozzleLabel)}
                    </span>
                    <span className="text-slate-600">
                      {nz.startMeter} → <strong>{nz.stopMeter}</strong> ({nz.totalLiters.toFixed(2)} L @ {nz.pricePerLiter}) = <strong className="text-emerald-700">{formatCurrency(nz.totalAmount)}</strong>
                    </span>
                  </div>
                ))}
              </div>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono">
              <div className="p-2 bg-white rounded-xl border border-slate-200">
                <span className="text-[9.5px] text-slate-400 font-sans font-bold uppercase block">Fuel Total</span>
                <strong>{formatExactPrice(shiftSummary.fuelTotal)}</strong>
              </div>
              <div className="p-2 bg-white rounded-xl border border-slate-200">
                <span className="text-[9.5px] text-slate-400 font-sans font-bold uppercase block">Lubes / Gases</span>
                <strong>{formatExactPrice(shiftSummary.lubesTotal)} / {formatExactPrice(shiftSummary.gasesTotal)}</strong>
              </div>
              <div className="p-2 bg-white rounded-xl border border-slate-200">
                <span className="text-[9.5px] text-slate-400 font-sans font-bold uppercase block">RTT / Visa</span>
                <strong>−{shiftSummary.rttLiters}L / {formatExactPrice(shiftSummary.visaTotal)}</strong>
              </div>
              <div className="p-2 bg-white rounded-xl border border-slate-200">
                <span className="text-[9.5px] text-slate-400 font-sans font-bold uppercase block">Coins + Notes</span>
                <strong>{shiftSummary.cashCoins} + {shiftSummary.cashNotes}</strong>
              </div>
            </div>
          </div>
        )}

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
