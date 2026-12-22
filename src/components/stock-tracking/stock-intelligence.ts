import {
  computeStartShiftBaseline,
  parseOpeningAuditNotes,
  parseClosingAuditNotes,
  parseShiftSummaryNotes,
  resolvePumpDualNozzles,
  stripOpeningAuditTag,
  type OpeningAuditRecord,
  type ClosingAuditRecord,
  type AttendantShiftSummaryRecord,
  type DipReadingRow,
  type TankRefillRow,
  type TankSaleRow,
  type ClosedShiftBaselineSource,
} from "@/lib/shift-intelligence"
import { getNozzlesForPump, formatPumpNozzleName, getNozzleLetter } from "@/lib/pump-nozzles"
import { exactDecimalDiff } from "@/lib/utils"

// ==================== DOMAIN MODELS ====================

export type VarStatus = "ok" | "warning" | "alert"

export interface StationInfo {
  station_id: number
  station_name: string
  station_code: string
}

export interface FuelTypeInfo {
  fuel_type_id: number
  fuel_name: string
  color_code: string
  price_per_liter: number
}

export interface PumpInfo {
  pump_id: number
  pump_name: string
  station_id: number
  fuel_type_id: number | null
}

export interface ShiftRawRow extends ClosedShiftBaselineSource {
  attendant_id: number
  opening_dipstick_reading: number | null
  opening_cash_float: number | null
  closing_cash_float: number | null
  opening_sales_amount: number | null
  cash_sales?: number | null
  mpesa_sales?: number | null
  credit_sales?: number | null
  shift_expenses?: number | null
  amount_received?: number | null
  actual_cash_collected?: number | null
  cash_variance?: number | null
  handover_notes?: string | null
  pump?: {
    pump_name: string
    fuel_type_id?: number | null
    fuel_type?: { fuel_name: string; color_code: string; fuel_type_id: number; price_per_liter?: number }
  }
  attendant?: { full_name: string }
  station?: { station_name: string; station_code: string }
}

export interface RefillFullRow extends TankRefillRow {
  refill_id: number
  refill_code: string
  delivery_note_no?: string | null
  cost_per_liter?: number | null
  total_cost?: number | null
  delivery_date: string
  fuel_type?: { fuel_name: string; color_code?: string } | null
  station?: { station_name: string; station_code?: string } | null
}

export interface DipFullRow extends DipReadingRow {
  dip_reading_id: number
  station?: { station_name: string } | null
  fuel_type?: { fuel_name: string; color_code: string; price_per_liter?: number } | null
}

export interface ShiftSalesAggregate {
  liters: number
  amount: number
  count: number
  mpesa: number
  credit: number
  cash: number
}

export interface NozzleMovementRow {
  key: string
  pumpShiftId: number
  isClosed: boolean
  timestamp: string
  openingTime: string
  closingTime: string | null
  stationId: number
  stationName: string
  pumpId: number
  pumpName: string
  nozzleNumber: 1 | 2
  nozzleLetter: "A" | "B"
  nozzleLabel: string
  fuelTypeId: number | null
  fuelName: string
  fuelColor: string
  exactFuelPrice: number
  attendantId: number
  attendantName: string
  openingMeter: number
  autoClosingMeter: number
  actualClosingMeter: number
  dispensedLiters: number
  posLiters: number | null
  meterVarianceLiters: number
  meterVarianceKes: number
  totalAmountKes: number
  runningBalanceAfter: number
  source: "live_meter" | "close_audit" | "shift_summary" | "legacy_pump"
  parentAudit: EnrichedShiftAudit | null
}

export interface NozzleBalanceSnapshot {
  key: string
  pumpId: number
  pumpName: string
  nozzleNumber: 1 | 2
  nozzleLetter: "A" | "B"
  nozzleLabel: string
  stationId: number
  stationName: string
  stationCode: string
  fuelTypeId: number | null
  fuelName: string
  fuelColor: string
  exactFuelPrice: number
  exactCostPerLiter: number
  costSource: "override" | "refill_station" | "refill_grade" | "none"
  status: "live" | "closed" | "idle"
  activeShiftId: number | null
  lastShiftId: number | null
  lastAttendantName: string
  lastUpdatedAt: string | null
  openingMeter: number
  currentBalanceMeter: number
  liveDispensedLiters: number
  liveSalesKes: number
  windowDispensedLiters: number
  windowVarianceLiters: number
  windowCostKes: number
  windowSalesKes: number
  windowProfitKes: number
  shiftCount: number
  openMeterDiff: number
  hasMeterDrift: boolean
}

export interface PumpStockSnapshot {
  pumpId: number
  pumpName: string
  stationId: number
  stationName: string
  stationCode: string
  fuelTypeId: number | null
  fuelName: string
  fuelColor: string
  exactFuelPrice: number
  exactCostPerLiter: number
  status: "live" | "closed" | "idle"
  combinedBalanceMeterLiters: number
  totalDispensedLiters: number
  totalCostKes: number
  totalSalesKes: number
  totalProfitKes: number
  liveDispensedLiters: number
  liveSalesKes: number
  posLiters: number
  meterVsPosGapLiters: number
  netVarianceLiters: number
  netVarianceKes: number
  shiftCount: number
  nozzleA: NozzleBalanceSnapshot | null
  nozzleB: NozzleBalanceSnapshot | null
}

export interface FuelGradeValuationRow {
  fuelTypeId: number
  fuelName: string
  colorCode: string
  pricePerLiter: number
  costPerLiter: number
  costSource: "override" | "refill_station" | "refill_grade" | "none"
  tankLiters: number
  tankCostKes: number
  tankSalesKes: number
  tankProfitKes: number
  pumpLiters: number
  pumpCostKes: number
  pumpSalesKes: number
  pumpProfitKes: number
}

export interface StockGrandTotals {
  tankCount: number
  totalTankVolumeLiters: number
  totalTankCostValueKes: number
  totalTankValueKes: number
  totalTankProfitKes: number
  totalAnchorVolumeLiters: number
  totalRefillsSinceAnchorLiters: number
  totalSalesSinceAnchorLiters: number
  pumpCount: number
  activePumpCount: number
  totalPumpBalanceMeterLiters: number
  totalPumpVolumeLiters: number
  totalPumpCostValueKes: number
  totalPumpValueKes: number
  totalPumpProfitKes: number
  nozzleCount: number
  activeNozzleCount: number
  totalNozzleBalanceMeterLiters: number
  totalNozzleVolumeLiters: number
  totalNozzleCostValueKes: number
  totalNozzleValueKes: number
  totalNozzleProfitKes: number
  nozzleAVolumeLiters: number
  nozzleACostKes: number
  nozzleAValueKes: number
  nozzleBVolumeLiters: number
  nozzleBCostKes: number
  nozzleBValueKes: number
  refillCount: number
  totalRefillVolumeLiters: number
  totalRefillValueKes: number
  netTankVarianceLiters: number
  netTankVarianceKes: number
  netPosGapLiters: number
  fuelGradeValuations: FuelGradeValuationRow[]
}

export interface EnrichedShiftAudit {
  raw: ShiftRawRow
  pumpName: string
  stationName: string
  stationCode: string
  fuelTypeId: number | null
  fuelName: string
  fuelColor: string
  attendantName: string
  exactFuelPrice: number
  openAudit: OpeningAuditRecord | null
  closeAudit: ClosingAuditRecord | null
  shiftSummary: AttendantShiftSummaryRecord | null
  nozzles: NozzleMovementRow[]
  humanNotes: string
  meterLiters: number
  posLiters: number
  posSalesCount: number
  posTotalAmount: number
  mpesaSales: number
  creditSales: number
  cashSales: number
  declaredTotalSales: number
  meterVsPosDiff: number
  openDip: number
  closeDip: number
  midShiftRefills: number
  expectedCloseDip: number
  dipDrop: number
  tankVariance: number
  tankVarianceKes: number
  cashVariance: number
  openDipDiff: number
  openMeterDiff: number
  status: VarStatus
  rootCauses: string[]
}

export interface LiveTankSnapshot {
  key: string
  stationId: number
  stationName: string
  stationCode: string
  fuelTypeId: number
  fuelName: string
  colorCode: string
  exactFuelPrice: number
  exactCostPerLiter: number
  costSource: "override" | "refill_station" | "refill_grade" | "none"
  estimatedStockLiters: number
  estimatedCostValue: number
  estimatedStockValue: number
  estimatedProfitValue: number
  dipAnchorLiters: number
  dipAnchorLabel: string
  refillsSinceAnchor: number
  salesSinceAnchor: number
  latestRefillCode: string | null
  latestRefillLiters: number
  latestDipAt: string | null
  linkedPumps: number
  activeShiftCount: number
  healthTier: "healthy" | "low" | "critical"
}

export interface DailyVariancePoint {
  dateKey: string
  label: string
  meterLiters: number
  refillLiters: number
  netVarianceLiters: number
  absVarianceLiters: number
  varianceKes: number
  shiftCount: number
}

export interface RiskEntitySummary {
  id: number | string
  name: string
  sublabel: string
  shiftCount: number
  totalMeterLiters: number
  netVarianceLiters: number
  absVarianceLiters: number
  financialImpactKes: number
  alertCount: number
  warningCount: number
}

// ==================== CLASSIFICATION HELPERS ====================

export function getVarianceStatus(v: number): VarStatus {
  const abs = Math.abs(v)
  if (abs < 5) return "ok"
  if (abs < 20) return "warning"
  return "alert"
}

export const STATUS_STYLES: Record<
  VarStatus,
  { badgeCls: string; rowTint: string; textCls: string; label: string; dotCls: string }
> = {
  ok: {
    badgeCls: "bg-emerald-50 text-emerald-700 border-emerald-200",
    rowTint: "hover:bg-blue-50/40",
    textCls: "text-emerald-700",
    label: "Exact / OK",
    dotCls: "bg-emerald-500",
  },
  warning: {
    badgeCls: "bg-amber-50 text-amber-800 border-amber-200",
    rowTint: "bg-amber-50/25 hover:bg-amber-50/50",
    textCls: "text-amber-700",
    label: "Warning",
    dotCls: "bg-amber-500",
  },
  alert: {
    badgeCls: "bg-rose-50 text-rose-700 border-rose-200",
    rowTint: "bg-rose-50/30 hover:bg-rose-50/55",
    textCls: "text-rose-700",
    label: "Alert",
    dotCls: "bg-rose-600",
  },
}

// ==================== SELECTORS ====================

/**
 * Resolve Buying Cost / L for a station + fuel grade from:
 * 1) User's saved cost override on Stock Tracking, OR
 * 2) Weighted average cost_per_liter from tanker refills at that station, OR
 * 3) Weighted average cost_per_liter across all refills for that fuel grade.
 */
export function resolveFuelLandingCostPerLiter(params: {
  stationId?: number | null
  fuelTypeId?: number | null
  refills: RefillFullRow[]
  costOverrides?: Record<number, number>
}): { costPerLiter: number; costSource: "override" | "refill_station" | "refill_grade" | "none" } {
  const { stationId, fuelTypeId, refills, costOverrides } = params
  if (!fuelTypeId) return { costPerLiter: 0, costSource: "none" }

  const overrideVal = Number(costOverrides?.[fuelTypeId] || 0)
  if (Number.isFinite(overrideVal) && overrideVal > 0) {
    return { costPerLiter: overrideVal, costSource: "override" }
  }

  const computeWeighted = (rows: RefillFullRow[]) => {
    let qtySum = 0
    let costSum = 0
    for (const r of rows) {
      const c = Number(r.cost_per_liter || 0)
      if (c <= 0) continue
      const q = Number(r.quantity_liters || 0)
      if (q > 0) {
        qtySum += q
        costSum += c * q
      } else {
        qtySum += 1
        costSum += c
      }
    }
    if (qtySum <= 0) return 0
    const raw = costSum / qtySum
    return Number(raw.toFixed(4))
  }

  if (stationId) {
    const stationCost = computeWeighted(
      refills.filter((r) => r.station_id === stationId && r.fuel_type_id === fuelTypeId && Number(r.cost_per_liter || 0) > 0)
    )
    if (stationCost > 0) return { costPerLiter: stationCost, costSource: "refill_station" }
  }

  const gradeCost = computeWeighted(
    refills.filter((r) => r.fuel_type_id === fuelTypeId && Number(r.cost_per_liter || 0) > 0)
  )
  if (gradeCost > 0) return { costPerLiter: gradeCost, costSource: "refill_grade" }

  return { costPerLiter: 0, costSource: "none" }
}

export function normalizeJoin<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null
  return Array.isArray(val) ? val[0] ?? null : val
}

export function parseNozzleLiveNotes(notes: string | null | undefined): { a: number; b: number } | null {
  if (!notes) return null
  const startTag = "[NOZZLE_LIVE]"
  const endTag = "[/NOZZLE_LIVE]"
  const startIdx = notes.indexOf(startTag)
  const endIdx = notes.indexOf(endTag)
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) return null
  try {
    const parsed = JSON.parse(notes.slice(startIdx + startTag.length, endIdx).trim()) as {
      a?: number
      b?: number
      nozzleA?: number
      nozzleB?: number
    }
    const a = Number(parsed.a ?? parsed.nozzleA ?? 0)
    const b = Number(parsed.b ?? parsed.nozzleB ?? 0)
    return {
      a: Number.isFinite(a) && a >= 0 ? a : 0,
      b: Number.isFinite(b) && b >= 0 ? b : 0,
    }
  } catch {
    return null
  }
}

export function extractShiftNozzleRows(params: {
  shift: ShiftRawRow
  pumpMap: Map<number, PumpInfo>
  fuelMap: Map<number, FuelTypeInfo>
  salesAgg?: ShiftSalesAggregate | null
  parentAudit?: EnrichedShiftAudit | null
}): NozzleMovementRow[] {
  const { shift: s, pumpMap, fuelMap, salesAgg, parentAudit = null } = params
  const pump = normalizeJoin(s.pump)
  const station = normalizeJoin(s.station)
  const attendant = normalizeJoin(s.attendant)
  const fuelNested = normalizeJoin(pump?.fuel_type)
  const fallbackPump = pumpMap.get(s.pump_id)
  const fuelTypeId = fuelNested?.fuel_type_id ?? pump?.fuel_type_id ?? fallbackPump?.fuel_type_id ?? null
  const fuelMeta = fuelTypeId ? fuelMap.get(fuelTypeId) : undefined

  const pumpName = pump?.pump_name || fallbackPump?.pump_name || `Pump #${s.pump_id}`
  const stationName = station?.station_name || "Station"
  const attendantName = attendant?.full_name || "Attendant"
  const fallbackFuelName = fuelNested?.fuel_name || fuelMeta?.fuel_name || "Fuel"
  const fallbackFuelColor = fuelNested?.color_code || fuelMeta?.color_code || "#2563eb"
  const fallbackPrice = Number(s.fuel_price_per_liter || fuelNested?.price_per_liter || fuelMeta?.price_per_liter || 0)

  const configured = getNozzlesForPump(s.pump_id, {
    fuel_type_id: fuelTypeId,
    fuel_name: fallbackFuelName,
    price_per_liter: fallbackPrice,
    color_code: fallbackFuelColor,
  })

  const openDual = resolvePumpDualNozzles({
    pumpShiftId: s.pump_shift_id,
    pumpId: s.pump_id,
    openingReading: Number(s.opening_reading || 0),
    closingReading: s.closing_reading,
    fuelPrice: fallbackPrice,
    fuelName: fallbackFuelName,
    handoverNotes: s.handover_notes,
    configuredLabels: [configured[0].nozzleLabel, configured[1].nozzleLabel],
    configuredFuelNames: [configured[0].fuelName, configured[1].fuelName],
    configuredPrices: [configured[0].pricePerLiter, configured[1].pricePerLiter],
  })

  const closeAudit = parseClosingAuditNotes(s.handover_notes)
  const shiftSummary = parseShiftSummaryNotes(s.handover_notes)
  const liveNozzles = parseNozzleLiveNotes(s.handover_notes)
  const timestamp = s.closing_time || s.opening_time

  const matchSummaryLine = (num: 1 | 2) => {
    const lines = (shiftSummary?.nozzles || []).filter((n) => Number(n.pumpShiftId) === Number(s.pump_shift_id))
    if (lines.length === 0) return null
    return (
      lines.find((n) => Number(n.nozzleNumber) === num) ||
      (num === 2 ? lines.find((n) => /nozzle\s*b|\b2\b/i.test(n.nozzleLabel || "")) : lines[0]) ||
      null
    )
  }

  const stationId = s.station_id ?? fallbackPump?.station_id ?? 0

  return ([1, 2] as const).map((num) => {
    const idx = num === 1 ? 0 : 1
    const letter = getNozzleLetter(num)
    const cfg = configured[idx]
    const openMeta = openDual[idx]
    const baseLabel = formatPumpNozzleName(pumpName, num, openMeta?.nozzleLabel || cfg.nozzleLabel)
    const fuelName = cfg.fuelName || openMeta?.fuelName || fallbackFuelName
    const fuelColor = cfg.colorCode || fallbackFuelColor
    const price = Number(openMeta?.pricePerLiter || cfg.pricePerLiter || fallbackPrice)
    const openMeter = Number(openMeta?.physicalMeter ?? (num === 1 ? s.opening_reading || 0 : 0))

    if (!s.is_closed) {
      const liveDisp = liveNozzles
        ? num === 1
          ? liveNozzles.a
          : liveNozzles.b
        : num === 1
        ? Number(salesAgg?.liters || 0)
        : 0
      const runningBal = Number((openMeter + liveDisp).toFixed(3))
      const liveAmt =
        liveNozzles && price > 0
          ? Number((liveDisp * price).toFixed(2))
          : num === 1
          ? Number(salesAgg?.amount || (liveDisp * price))
          : Number((liveDisp * price).toFixed(2))

      return {
        key: `${s.pump_shift_id}_N${num}`,
        pumpShiftId: s.pump_shift_id,
        isClosed: false,
        timestamp,
        openingTime: s.opening_time,
        closingTime: null,
        stationId,
        stationName,
        pumpId: s.pump_id,
        pumpName,
        nozzleNumber: num,
        nozzleLetter: letter,
        nozzleLabel: baseLabel,
        fuelTypeId: cfg.fuelTypeId ?? fuelTypeId,
        fuelName,
        fuelColor,
        exactFuelPrice: price,
        attendantId: s.attendant_id,
        attendantName,
        openingMeter: openMeter,
        autoClosingMeter: runningBal,
        actualClosingMeter: runningBal,
        dispensedLiters: Number(liveDisp.toFixed(3)),
        posLiters: num === 1 && !liveNozzles ? Number((salesAgg?.liters || 0).toFixed(3)) : null,
        meterVarianceLiters: 0,
        meterVarianceKes: 0,
        totalAmountKes: liveAmt,
        runningBalanceAfter: runningBal,
        source: "live_meter" as const,
        parentAudit,
      }
    }

    const closeLine = closeAudit?.nozzles?.find((n) => Number(n.nozzleNumber) === num)
    if (closeLine) {
      const startM = Number(closeLine.startMeter ?? openMeter)
      const stopM = Number(closeLine.stopMeter ?? startM)
      const dispensed = Number(
        closeLine.soldLiters ?? Math.max(0, exactDecimalDiff(stopM, startM))
      )
      const autoStop = Number(
        closeLine.autoStopMeter ?? (closeLine.posLiters != null ? startM + Number(closeLine.posLiters) : stopM)
      )
      const varL = Number(
        closeLine.meterVarianceLiters ?? exactDecimalDiff(stopM, autoStop)
      )
      const unitRate = Number(closeLine.pricePerLiter || price)
      const varKes = Number(closeLine.meterVarianceKes ?? (unitRate > 0 ? varL * unitRate : 0))
      const amt = Number(closeLine.totalAmount || (unitRate > 0 ? dispensed * unitRate : 0))
      return {
        key: `${s.pump_shift_id}_N${num}`,
        pumpShiftId: s.pump_shift_id,
        isClosed: true,
        timestamp,
        openingTime: s.opening_time,
        closingTime: s.closing_time ?? null,
        stationId,
        stationName,
        pumpId: s.pump_id,
        pumpName,
        nozzleNumber: num,
        nozzleLetter: letter,
        nozzleLabel: formatPumpNozzleName(pumpName, num, closeLine.nozzleLabel || cfg.nozzleLabel),
        fuelTypeId: cfg.fuelTypeId ?? fuelTypeId,
        fuelName: closeLine.fuelName || fuelName,
        fuelColor,
        exactFuelPrice: unitRate,
        attendantId: s.attendant_id,
        attendantName,
        openingMeter: startM,
        autoClosingMeter: Number(autoStop.toFixed(3)),
        actualClosingMeter: Number(stopM.toFixed(3)),
        dispensedLiters: Number(dispensed.toFixed(3)),
        posLiters: closeLine.posLiters != null ? Number(closeLine.posLiters) : null,
        meterVarianceLiters: Number(varL.toFixed(3)),
        meterVarianceKes: Number(varKes.toFixed(2)),
        totalAmountKes: Number(amt.toFixed(2)),
        runningBalanceAfter: Number(stopM.toFixed(3)),
        source: "close_audit" as const,
        parentAudit,
      }
    }

    const sumLine = matchSummaryLine(num)
    if (sumLine) {
      const startM = Number(sumLine.startMeter ?? openMeter)
      const stopM = Number(sumLine.manualStopMeter ?? sumLine.stopMeter ?? startM)
      const dispensed = Number(
        sumLine.totalLiters ?? Math.max(0, exactDecimalDiff(stopM, startM))
      )
      const autoStop = Number(
        sumLine.autoCloseMeter ?? (sumLine.posLiters != null ? startM + Number(sumLine.posLiters) : stopM)
      )
      const varL = Number(
        sumLine.meterVarianceLiters ?? exactDecimalDiff(stopM, autoStop)
      )
      const unitRate = Number(sumLine.pricePerLiter || price)
      const varKes = Number(sumLine.meterVarianceKes ?? (unitRate > 0 ? varL * unitRate : 0))
      const sumAmt = Number(sumLine.totalAmount || (unitRate > 0 ? dispensed * unitRate : 0))
      return {
        key: `${s.pump_shift_id}_N${num}`,
        pumpShiftId: s.pump_shift_id,
        isClosed: true,
        timestamp,
        openingTime: s.opening_time,
        closingTime: s.closing_time ?? null,
        stationId,
        stationName,
        pumpId: s.pump_id,
        pumpName,
        nozzleNumber: num,
        nozzleLetter: letter,
        nozzleLabel: formatPumpNozzleName(pumpName, num, sumLine.nozzleLabel || cfg.nozzleLabel),
        fuelTypeId: sumLine.fuelTypeId ?? cfg.fuelTypeId ?? fuelTypeId,
        fuelName: sumLine.fuelName || fuelName,
        fuelColor: sumLine.fuelColor || fuelColor,
        exactFuelPrice: unitRate,
        attendantId: s.attendant_id,
        attendantName,
        openingMeter: startM,
        autoClosingMeter: Number(autoStop.toFixed(3)),
        actualClosingMeter: Number(stopM.toFixed(3)),
        dispensedLiters: Number(dispensed.toFixed(3)),
        posLiters: sumLine.posLiters != null ? Number(sumLine.posLiters) : null,
        meterVarianceLiters: Number(varL.toFixed(3)),
        meterVarianceKes: Number(varKes.toFixed(2)),
        totalAmountKes: Number(sumAmt.toFixed(2)),
        runningBalanceAfter: Number(stopM.toFixed(3)),
        source: "shift_summary" as const,
        parentAudit,
      }
    }

    // Legacy single-meter fallback (attributes reading & movement to Nozzle A, Nozzle B stands at 0)
    const legacyStop = num === 1 ? Number(s.closing_reading ?? openMeter) : openMeter
    const legacyDisp =
      num === 1
        ? s.total_liters != null && s.total_liters > 0
          ? Number(s.total_liters)
          : Math.max(0, exactDecimalDiff(legacyStop, openMeter))
        : 0
    const posL = num === 1 && salesAgg ? Number(salesAgg.liters.toFixed(3)) : null
    const autoStop = posL != null ? openMeter + posL : legacyStop
    const varL = posL != null ? exactDecimalDiff(legacyStop, autoStop) : 0
    return {
      key: `${s.pump_shift_id}_N${num}`,
      pumpShiftId: s.pump_shift_id,
      isClosed: true,
      timestamp,
      openingTime: s.opening_time,
      closingTime: s.closing_time ?? null,
      stationId,
      stationName,
      pumpId: s.pump_id,
      pumpName,
      nozzleNumber: num,
      nozzleLetter: letter,
      nozzleLabel: baseLabel,
      fuelTypeId: cfg.fuelTypeId ?? fuelTypeId,
      fuelName,
      fuelColor,
      exactFuelPrice: price,
      attendantId: s.attendant_id,
      attendantName,
      openingMeter: openMeter,
      autoClosingMeter: Number(autoStop.toFixed(3)),
      actualClosingMeter: Number(legacyStop.toFixed(3)),
      dispensedLiters: Number(legacyDisp.toFixed(3)),
      posLiters: posL,
      meterVarianceLiters: Number(varL.toFixed(3)),
      meterVarianceKes: Number((price > 0 ? varL * price : 0).toFixed(2)),
      totalAmountKes: Number((num === 1 ? s.total_sales || legacyDisp * price : 0).toFixed(2)),
      runningBalanceAfter: Number(legacyStop.toFixed(3)),
      source: "legacy_pump" as const,
      parentAudit,
    }
  })
}

export function buildNozzleSnapshotsAndHistory(params: {
  stations: StationInfo[]
  pumps: PumpInfo[]
  fuelTypes: FuelTypeInfo[]
  allClosedShifts: ShiftRawRow[]
  allOpenShifts: ShiftRawRow[]
  filteredClosedAudits: EnrichedShiftAudit[]
  filteredActiveShifts: ShiftRawRow[]
  salesByShiftId: Map<number, ShiftSalesAggregate>
  refills?: RefillFullRow[]
  costOverrides?: Record<number, number>
}): { snapshots: NozzleBalanceSnapshot[]; history: NozzleMovementRow[] } {
  const {
    stations,
    pumps,
    fuelTypes,
    allClosedShifts,
    allOpenShifts,
    filteredClosedAudits,
    filteredActiveShifts,
    salesByShiftId,
    refills = [],
    costOverrides,
  } = params

  const pumpMap = new Map(pumps.map((p) => [p.pump_id, p]))
  const fuelMap = new Map(fuelTypes.map((f) => [f.fuel_type_id, f]))
  const stationMap = new Map(stations.map((st) => [st.station_id, st]))

  // 1. Chronological nozzle movement history across filtered open + closed shifts
  const historyRows: NozzleMovementRow[] = []
  for (const sh of filteredActiveShifts) {
    historyRows.push(
      ...extractShiftNozzleRows({
        shift: sh,
        pumpMap,
        fuelMap,
        salesAgg: salesByShiftId.get(sh.pump_shift_id) ?? null,
        parentAudit: null,
      })
    )
  }
  for (const audit of filteredClosedAudits) {
    historyRows.push(...audit.nozzles)
  }
  historyRows.sort((a, b) => {
    if (a.isClosed !== b.isClosed) return a.isClosed ? 1 : -1
    return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  })

  // 2. Latest true balance anchors across ALL shifts (so Current Balance never falls to 0 on "Today" view)
  const latestOpenByNozzle = new Map<string, NozzleMovementRow>()
  const latestClosedByNozzle = new Map<string, NozzleMovementRow>()

  const sortedOpenAll = [...allOpenShifts].sort(
    (a, b) => new Date(b.opening_time).getTime() - new Date(a.opening_time).getTime()
  )
  for (const sh of sortedOpenAll) {
    const rows = extractShiftNozzleRows({
      shift: sh,
      pumpMap,
      fuelMap,
      salesAgg: salesByShiftId.get(sh.pump_shift_id) ?? null,
    })
    for (const r of rows) {
      const k = `${r.pumpId}_N${r.nozzleNumber}`
      if (!latestOpenByNozzle.has(k)) latestOpenByNozzle.set(k, r)
    }
  }

  const sortedClosedAll = [...allClosedShifts].sort(
    (a, b) =>
      new Date(b.closing_time || b.opening_time).getTime() -
      new Date(a.closing_time || a.opening_time).getTime()
  )
  for (const sh of sortedClosedAll) {
    const rows = extractShiftNozzleRows({
      shift: sh,
      pumpMap,
      fuelMap,
      salesAgg: salesByShiftId.get(sh.pump_shift_id) ?? null,
    })
    for (const r of rows) {
      const k = `${r.pumpId}_N${r.nozzleNumber}`
      const prev = latestClosedByNozzle.get(k)
      // Prefer first shift that actually has a reading (>0) if most recent was an unused 0 nozzle
      if (!prev || (prev.actualClosingMeter <= 0 && r.actualClosingMeter > 0)) {
        latestClosedByNozzle.set(k, r)
      }
    }
  }

  // 3. Filtered window movement sums per nozzle
  const windowStats = new Map<
    string,
    { dispensed: number; variance: number; sales: number; count: number; openMeterDiff: number }
  >()
  for (const row of historyRows) {
    const k = `${row.pumpId}_N${row.nozzleNumber}`
    let st = windowStats.get(k)
    if (!st) {
      st = { dispensed: 0, variance: 0, sales: 0, count: 0, openMeterDiff: 0 }
      windowStats.set(k, st)
    }
    st.dispensed += row.dispensedLiters
    st.variance += row.meterVarianceLiters
    const rowValueKes =
      row.totalAmountKes > 0
        ? row.totalAmountKes
        : row.dispensedLiters > 0 && row.exactFuelPrice > 0
        ? row.dispensedLiters * row.exactFuelPrice
        : 0
    st.sales += rowValueKes
    if (row.dispensedLiters > 0 || row.openingMeter > 0 || !row.isClosed) {
      st.count += 1
    }
    if (row.parentAudit?.openAudit?.nozzles) {
      const nOpen = row.parentAudit.openAudit.nozzles.find((n) => n.nozzleNumber === row.nozzleNumber)
      if (nOpen && Math.abs(nOpen.meterDiff || 0) > Math.abs(st.openMeterDiff)) {
        st.openMeterDiff = Number(nOpen.meterDiff || 0)
      }
    }
  }

  const snapshots: NozzleBalanceSnapshot[] = []
  for (const p of pumps) {
    const fuelMeta = p.fuel_type_id ? fuelMap.get(p.fuel_type_id) : undefined
    const stMeta = stationMap.get(p.station_id)
    const configured = getNozzlesForPump(p.pump_id, {
      fuel_type_id: p.fuel_type_id,
      fuel_name: fuelMeta?.fuel_name,
      price_per_liter: fuelMeta?.price_per_liter,
      color_code: fuelMeta?.color_code,
    })

    for (const num of [1, 2] as const) {
      const cfg = configured[num === 1 ? 0 : 1]
      const k = `${p.pump_id}_N${num}`
      const openRow = latestOpenByNozzle.get(k)
      const closedRow = latestClosedByNozzle.get(k)
      const agg = windowStats.get(k)
      const anchor = openRow || closedRow
      const status: NozzleBalanceSnapshot["status"] = openRow ? "live" : closedRow ? "closed" : "idle"
      const unitRate = Number(anchor?.exactFuelPrice || cfg.pricePerLiter || fuelMeta?.price_per_liter || 0)
      const resolvedFuelId = cfg.fuelTypeId ?? p.fuel_type_id ?? null
      const costInfo = resolveFuelLandingCostPerLiter({
        stationId: p.station_id,
        fuelTypeId: resolvedFuelId,
        refills,
        costOverrides,
      })
      const liveDisp = openRow?.dispensedLiters ?? 0
      const liveKes =
        openRow && openRow.totalAmountKes > 0
          ? openRow.totalAmountKes
          : unitRate > 0
          ? Number((liveDisp * unitRate).toFixed(2))
          : 0
      const windowDisp = Number((agg?.dispensed ?? 0).toFixed(3))
      const windowSales = Number((agg?.sales ?? 0).toFixed(2))
      const windowCost =
        costInfo.costPerLiter > 0 ? Number((windowDisp * costInfo.costPerLiter).toFixed(2)) : 0
      const windowProfit =
        costInfo.costPerLiter > 0 ? Number((windowSales - windowCost).toFixed(2)) : 0

      snapshots.push({
        key: k,
        pumpId: p.pump_id,
        pumpName: p.pump_name,
        nozzleNumber: num,
        nozzleLetter: getNozzleLetter(num),
        nozzleLabel: formatPumpNozzleName(p.pump_name, num, anchor?.nozzleLabel || cfg.nozzleLabel),
        stationId: p.station_id,
        stationName: stMeta?.station_name || anchor?.stationName || "Station",
        stationCode: stMeta?.station_code || "",
        fuelTypeId: resolvedFuelId,
        fuelName: anchor?.fuelName || cfg.fuelName || fuelMeta?.fuel_name || "Fuel",
        fuelColor: anchor?.fuelColor || cfg.colorCode || fuelMeta?.color_code || "#2563eb",
        exactFuelPrice: unitRate,
        exactCostPerLiter: costInfo.costPerLiter,
        costSource: costInfo.costSource,
        status,
        activeShiftId: openRow?.pumpShiftId ?? null,
        lastShiftId: anchor?.pumpShiftId ?? null,
        lastAttendantName: anchor?.attendantName || "—",
        lastUpdatedAt: anchor?.timestamp || null,
        openingMeter: openRow ? openRow.openingMeter : closedRow?.openingMeter ?? 0,
        currentBalanceMeter: openRow ? openRow.actualClosingMeter : closedRow?.actualClosingMeter ?? 0,
        liveDispensedLiters: liveDisp,
        liveSalesKes: liveKes,
        windowDispensedLiters: windowDisp,
        windowVarianceLiters: Number((agg?.variance ?? 0).toFixed(3)),
        windowCostKes: windowCost,
        windowSalesKes: windowSales,
        windowProfitKes: windowProfit,
        shiftCount: agg?.count ?? 0,
        openMeterDiff: agg?.openMeterDiff ?? 0,
        hasMeterDrift:
          Math.abs(agg?.openMeterDiff ?? 0) >= 0.01 || Math.abs(agg?.variance ?? 0) >= 0.05,
      })
    }
  }

  return { snapshots, history: historyRows }
}

/**
 * Build Pump-level stock & revenue rollups from individual Nozzle snapshots + filtered shifts.
 */
export function buildPumpSnapshots(params: {
  pumps: PumpInfo[]
  stations: StationInfo[]
  fuelTypes: FuelTypeInfo[]
  nozzleSnapshots: NozzleBalanceSnapshot[]
  filteredClosedAudits: EnrichedShiftAudit[]
  filteredActiveShifts: ShiftRawRow[]
  salesByShiftId: Map<number, ShiftSalesAggregate>
}): PumpStockSnapshot[] {
  const {
    pumps,
    stations,
    fuelTypes,
    nozzleSnapshots,
    filteredClosedAudits,
    filteredActiveShifts,
    salesByShiftId,
  } = params

  const stationMap = new Map(stations.map((s) => [s.station_id, s]))
  const fuelMap = new Map(fuelTypes.map((f) => [f.fuel_type_id, f]))

  return pumps.map((p) => {
    const st = stationMap.get(p.station_id)
    const ft = p.fuel_type_id ? fuelMap.get(p.fuel_type_id) : undefined
    const nA = nozzleSnapshots.find((n) => n.pumpId === p.pump_id && n.nozzleNumber === 1) || null
    const nB = nozzleSnapshots.find((n) => n.pumpId === p.pump_id && n.nozzleNumber === 2) || null

    const closedForPump = filteredClosedAudits.filter((a) => a.raw.pump_id === p.pump_id)
    const openForPump = filteredActiveShifts.filter((s) => s.pump_id === p.pump_id)

    const closedPosL = closedForPump.reduce((s, a) => s + a.posLiters, 0)
    const openPosL = openForPump.reduce((s, sh) => s + (salesByShiftId.get(sh.pump_shift_id)?.liters ?? 0), 0)
    const posLiters = Number((closedPosL + openPosL).toFixed(3))

    const totalDispensedLiters = Number(
      ((nA?.windowDispensedLiters ?? 0) + (nB?.windowDispensedLiters ?? 0)).toFixed(3)
    )
    const totalSalesKes = Number(
      ((nA?.windowSalesKes ?? 0) + (nB?.windowSalesKes ?? 0)).toFixed(2)
    )
    const exactCostPerLiter = Number(nA?.exactCostPerLiter || nB?.exactCostPerLiter || 0)
    const totalCostKes = Number(
      ((nA?.windowCostKes ?? 0) + (nB?.windowCostKes ?? 0)).toFixed(2)
    )
    const totalProfitKes =
      totalCostKes > 0 ? Number((totalSalesKes - totalCostKes).toFixed(2)) : 0
    const liveDispensedLiters = Number(
      ((nA?.liveDispensedLiters ?? 0) + (nB?.liveDispensedLiters ?? 0)).toFixed(3)
    )
    const liveSalesKes = Number(((nA?.liveSalesKes ?? 0) + (nB?.liveSalesKes ?? 0)).toFixed(2))
    const combinedBalanceMeterLiters = Number(
      ((nA?.currentBalanceMeter ?? 0) + (nB?.currentBalanceMeter ?? 0)).toFixed(3)
    )
    const netVarianceLiters = Number(
      closedForPump.reduce((s, a) => s + a.tankVariance, 0).toFixed(3)
    )
    const netVarianceKes = Number(
      closedForPump.reduce((s, a) => s + a.tankVarianceKes, 0).toFixed(2)
    )

    const status: PumpStockSnapshot["status"] =
      nA?.status === "live" || nB?.status === "live" || openForPump.length > 0
        ? "live"
        : closedForPump.length > 0 || nA?.status === "closed" || nB?.status === "closed"
        ? "closed"
        : "idle"

    return {
      pumpId: p.pump_id,
      pumpName: p.pump_name,
      stationId: p.station_id,
      stationName: st?.station_name || nA?.stationName || "Station",
      stationCode: st?.station_code || nA?.stationCode || "",
      fuelTypeId: p.fuel_type_id ?? nA?.fuelTypeId ?? null,
      fuelName: ft?.fuel_name || nA?.fuelName || "Fuel",
      fuelColor: ft?.color_code || nA?.fuelColor || "#2563eb",
      exactFuelPrice: Number(ft?.price_per_liter || nA?.exactFuelPrice || nB?.exactFuelPrice || 0),
      exactCostPerLiter,
      status,
      combinedBalanceMeterLiters,
      totalDispensedLiters,
      totalCostKes,
      totalSalesKes,
      totalProfitKes,
      liveDispensedLiters,
      liveSalesKes,
      posLiters,
      meterVsPosGapLiters: Number((totalDispensedLiters - posLiters).toFixed(3)),
      netVarianceLiters,
      netVarianceKes,
      shiftCount: closedForPump.length + openForPump.length,
      nozzleA: nA,
      nozzleB: nB,
    }
  })
}

/**
 * Compute authoritative Grand Totals across Tanks, Pumps, Nozzles (A & B), Deliveries & Variances,
 * including both Cost-Price Valuation (Cost/L x Total Liters) and Sales-Price Valuation (Sell/L x Total Liters).
 */
export function buildStockGrandTotals(params: {
  liveTanks: LiveTankSnapshot[]
  pumpSnapshots: PumpStockSnapshot[]
  nozzleSnapshots: NozzleBalanceSnapshot[]
  filteredRefills: RefillFullRow[]
  enrichedAudits: EnrichedShiftAudit[]
  fuelTypes?: FuelTypeInfo[]
  allRefills?: RefillFullRow[]
  costOverrides?: Record<number, number>
}): StockGrandTotals {
  const {
    liveTanks,
    pumpSnapshots,
    nozzleSnapshots,
    filteredRefills,
    enrichedAudits,
    fuelTypes = [],
    allRefills = [],
    costOverrides,
  } = params

  const nozzleARows = nozzleSnapshots.filter((n) => n.nozzleNumber === 1)
  const nozzleBRows = nozzleSnapshots.filter((n) => n.nozzleNumber === 2)

  const totalTankCostValueKes = liveTanks.reduce((s, t) => s + t.estimatedCostValue, 0)
  const totalTankValueKes = liveTanks.reduce((s, t) => s + t.estimatedStockValue, 0)
  const totalPumpCostValueKes = pumpSnapshots.reduce((s, p) => s + p.totalCostKes, 0)
  const totalPumpValueKes = pumpSnapshots.reduce((s, p) => s + p.totalSalesKes, 0)
  const totalNozzleCostValueKes = nozzleSnapshots.reduce((s, n) => s + n.windowCostKes, 0)
  const totalNozzleValueKes = nozzleSnapshots.reduce((s, n) => s + n.windowSalesKes, 0)

  const fuelGradeValuations: FuelGradeValuationRow[] = fuelTypes
    .map((ft) => {
      const gradeTanks = liveTanks.filter((t) => t.fuelTypeId === ft.fuel_type_id)
      const gradePumps = pumpSnapshots.filter((p) => p.fuelTypeId === ft.fuel_type_id)
      const costInfo = resolveFuelLandingCostPerLiter({
        fuelTypeId: ft.fuel_type_id,
        refills: allRefills,
        costOverrides,
      })
      const tL = gradeTanks.reduce((s, t) => s + t.estimatedStockLiters, 0)
      const tCost = gradeTanks.reduce((s, t) => s + t.estimatedCostValue, 0)
      const tSales = gradeTanks.reduce((s, t) => s + t.estimatedStockValue, 0)
      const pL = gradePumps.reduce((s, p) => s + p.totalDispensedLiters, 0)
      const pCost = gradePumps.reduce((s, p) => s + p.totalCostKes, 0)
      const pSales = gradePumps.reduce((s, p) => s + p.totalSalesKes, 0)
      return {
        fuelTypeId: ft.fuel_type_id,
        fuelName: ft.fuel_name,
        colorCode: ft.color_code || "#2563eb",
        pricePerLiter: Number(ft.price_per_liter || 0),
        costPerLiter: gradeTanks[0]?.exactCostPerLiter || costInfo.costPerLiter,
        costSource: gradeTanks[0]?.costSource || costInfo.costSource,
        tankLiters: tL,
        tankCostKes: tCost,
        tankSalesKes: tSales,
        tankProfitKes: tCost > 0 ? tSales - tCost : 0,
        pumpLiters: pL,
        pumpCostKes: pCost,
        pumpSalesKes: pSales,
        pumpProfitKes: pCost > 0 ? pSales - pCost : 0,
      }
    })
    .filter((g) => g.tankLiters > 0 || g.pumpLiters > 0 || liveTanks.some((t) => t.fuelTypeId === g.fuelTypeId))

  return {
    tankCount: liveTanks.length,
    totalTankVolumeLiters: liveTanks.reduce((s, t) => s + t.estimatedStockLiters, 0),
    totalTankCostValueKes,
    totalTankValueKes,
    totalTankProfitKes: totalTankCostValueKes > 0 ? totalTankValueKes - totalTankCostValueKes : 0,
    totalAnchorVolumeLiters: liveTanks.reduce((s, t) => s + t.dipAnchorLiters, 0),
    totalRefillsSinceAnchorLiters: liveTanks.reduce((s, t) => s + t.refillsSinceAnchor, 0),
    totalSalesSinceAnchorLiters: liveTanks.reduce((s, t) => s + t.salesSinceAnchor, 0),
    pumpCount: pumpSnapshots.length,
    activePumpCount: pumpSnapshots.filter((p) => p.status === "live").length,
    totalPumpBalanceMeterLiters: pumpSnapshots.reduce((s, p) => s + p.combinedBalanceMeterLiters, 0),
    totalPumpVolumeLiters: pumpSnapshots.reduce((s, p) => s + p.totalDispensedLiters, 0),
    totalPumpCostValueKes,
    totalPumpValueKes,
    totalPumpProfitKes: totalPumpCostValueKes > 0 ? totalPumpValueKes - totalPumpCostValueKes : 0,
    nozzleCount: nozzleSnapshots.length,
    activeNozzleCount: nozzleSnapshots.filter((n) => n.status === "live").length,
    totalNozzleBalanceMeterLiters: nozzleSnapshots.reduce((s, n) => s + n.currentBalanceMeter, 0),
    totalNozzleVolumeLiters: nozzleSnapshots.reduce((s, n) => s + n.windowDispensedLiters, 0),
    totalNozzleCostValueKes,
    totalNozzleValueKes,
    totalNozzleProfitKes: totalNozzleCostValueKes > 0 ? totalNozzleValueKes - totalNozzleCostValueKes : 0,
    nozzleAVolumeLiters: nozzleARows.reduce((s, n) => s + n.windowDispensedLiters, 0),
    nozzleACostKes: nozzleARows.reduce((s, n) => s + n.windowCostKes, 0),
    nozzleAValueKes: nozzleARows.reduce((s, n) => s + n.windowSalesKes, 0),
    nozzleBVolumeLiters: nozzleBRows.reduce((s, n) => s + n.windowDispensedLiters, 0),
    nozzleBCostKes: nozzleBRows.reduce((s, n) => s + n.windowCostKes, 0),
    nozzleBValueKes: nozzleBRows.reduce((s, n) => s + n.windowSalesKes, 0),
    refillCount: filteredRefills.length,
    totalRefillVolumeLiters: filteredRefills.reduce((s, r) => s + Number(r.quantity_liters || 0), 0),
    totalRefillValueKes: filteredRefills.reduce((s, r) => s + Number(r.total_cost || 0), 0),
    netTankVarianceLiters: enrichedAudits.reduce((s, r) => s + r.tankVariance, 0),
    netTankVarianceKes: enrichedAudits.reduce((s, r) => s + r.tankVarianceKes, 0),
    netPosGapLiters: enrichedAudits.reduce((s, r) => s + r.meterVsPosDiff, 0),
    fuelGradeValuations,
  }
}

/**
 * Enrich closed pump shifts with structured Open & Close audit metrics,
 * mid-shift tanker refill offsets, POS discrepancies, and unrounded KES impacts.
 */
export function enrichClosedShiftAudits(
  closedShifts: ShiftRawRow[],
  refills: RefillFullRow[],
  pumps: PumpInfo[],
  fuelTypes: FuelTypeInfo[],
  salesByShiftId?: Map<number, ShiftSalesAggregate>
): EnrichedShiftAudit[] {
  const pumpMap = new Map(pumps.map((p) => [p.pump_id, p]))
  const fuelMap = new Map(fuelTypes.map((f) => [f.fuel_type_id, f]))

  return closedShifts.map((s) => {
    const pump = normalizeJoin(s.pump)
    const station = normalizeJoin(s.station)
    const attendant = normalizeJoin(s.attendant)
    const fuelTypeNested = normalizeJoin(pump?.fuel_type)
    const fallbackPump = pumpMap.get(s.pump_id)
    const fuelTypeId = fuelTypeNested?.fuel_type_id ?? pump?.fuel_type_id ?? fallbackPump?.fuel_type_id ?? null
    const fuelMeta = fuelTypeId ? fuelMap.get(fuelTypeId) : undefined

    const exactFuelPrice = Number(
      s.fuel_price_per_liter || fuelTypeNested?.price_per_liter || fuelMeta?.price_per_liter || 0
    )

    const openAudit = parseOpeningAuditNotes(s.handover_notes)
    const closeAudit = parseClosingAuditNotes(s.handover_notes)
    const shiftSummary = parseShiftSummaryNotes(s.handover_notes)
    const humanNotes = stripOpeningAuditTag(s.handover_notes)
    const shiftSalesAgg = salesByShiftId?.get(s.pump_shift_id)

    const meterLiters =
      s.total_liters != null && s.total_liters > 0
        ? Number(s.total_liters)
        : Math.max(0, exactDecimalDiff(s.closing_reading ?? s.opening_reading, s.opening_reading))

    const openDip = Number(s.opening_dipstick_reading ?? 0)
    const closeDip = Number(s.closing_dipstick_reading ?? 0)
    const dipDrop = openDip > 0 && closeDip > 0 ? exactDecimalDiff(openDip, closeDip) : 0

    // Calculate mid-shift refills from audit or fall back to live refill window match
    let midShiftRefills = closeAudit?.midShiftRefillsLiters ?? 0
    if (!closeAudit && s.station_id && fuelTypeId && s.closing_time) {
      const openMs = new Date(s.opening_time).getTime()
      const closeMs = new Date(s.closing_time).getTime()
      midShiftRefills = refills
        .filter((r) => {
          if (r.station_id !== s.station_id || r.fuel_type_id !== fuelTypeId) return false
          const rMs = new Date(r.delivery_date || r.created_at || 0).getTime()
          return rMs >= openMs && rMs <= closeMs
        })
        .reduce((sum, r) => sum + Number(r.quantity_liters || 0), 0)
    }

    const expectedCloseDip =
      closeAudit?.expectedClosingDipLiters && closeAudit.expectedClosingDipLiters > 0
        ? closeAudit.expectedClosingDipLiters
        : openDip > 0 || midShiftRefills > 0
        ? Math.max(0, Number((openDip + midShiftRefills - meterLiters).toFixed(2)))
        : 0

    const tankVariance =
      closeAudit && closeDip > 0
        ? closeAudit.tankVarianceLiters
        : closeDip > 0 && (openDip > 0 || midShiftRefills > 0)
        ? exactDecimalDiff(closeDip, expectedCloseDip)
        : 0

    const posLiters = closeAudit?.posRecordedLiters ?? shiftSalesAgg?.liters ?? 0
    const posSalesCount = closeAudit?.posSalesCount ?? shiftSalesAgg?.count ?? 0
    const posTotalAmount = closeAudit?.posTotalAmount ?? shiftSalesAgg?.amount ?? 0
    const hasPosSource = Boolean(closeAudit) || (shiftSalesAgg?.count ?? 0) > 0
    const meterVsPosDiff = hasPosSource ? exactDecimalDiff(meterLiters, posLiters) : 0
    const mpesaSales = Number(s.mpesa_sales ?? shiftSalesAgg?.mpesa ?? 0)
    const creditSales = Number(s.credit_sales ?? shiftSalesAgg?.credit ?? 0)
    const cashSales = Number(s.cash_sales ?? shiftSalesAgg?.cash ?? 0)
    const declaredTotalSales = Number(s.total_sales || closeAudit?.declaredTotalSales || posTotalAmount || 0)
    const cashVariance =
      closeAudit?.cashVariance ?? (s.cash_variance != null ? Number(s.cash_variance) : 0)

    const openDipDiff = openAudit?.dipDiffLiters ?? 0
    const openMeterDiff = openAudit?.meterDiff ?? 0
    const tankVarianceKes = exactFuelPrice > 0 ? tankVariance * exactFuelPrice : 0

    const rootCauses: string[] = []
    if (midShiftRefills > 0) rootCauses.push("Mid-Shift Refill")
    if (Math.abs(openDipDiff) >= 5) rootCauses.push("Open Dip Drift")
    if (Math.abs(openMeterDiff) >= 1) rootCauses.push("Open Meter Drift")
    if (hasPosSource && Math.abs(meterVsPosDiff) >= 1) rootCauses.push("POS vs Meter Gap")
    if (closeDip > 0 && tankVariance <= -5) rootCauses.push("Tank Shortage")
    if (closeDip > 0 && tankVariance >= 5) rootCauses.push("Tank Gain")
    if (Math.abs(cashVariance) >= 50) rootCauses.push(cashVariance < 0 ? "Cash Short" : "Cash Surplus")

    const hasOpenAlert = Math.abs(openDipDiff) >= 20 || Math.abs(openMeterDiff) >= 20
    const hasCloseComparison = closeDip > 0 && (openDip > 0 || midShiftRefills > 0 || Boolean(closeAudit))
    const dipStatus = hasCloseComparison ? getVarianceStatus(tankVariance) : "ok"
    const posStatus =
      hasPosSource && Math.abs(meterVsPosDiff) >= 20
        ? "alert"
        : hasPosSource && Math.abs(meterVsPosDiff) >= 5
        ? "warning"
        : "ok"

    const status: VarStatus =
      hasOpenAlert || dipStatus === "alert" || posStatus === "alert"
        ? "alert"
        : dipStatus === "warning" || posStatus === "warning" || Math.abs(openDipDiff) >= 5
        ? "warning"
        : "ok"

    const audit: EnrichedShiftAudit = {
      raw: s,
      pumpName: pump?.pump_name || fallbackPump?.pump_name || `Pump #${s.pump_id}`,
      stationName: station?.station_name || "Station",
      stationCode: station?.station_code || "",
      fuelTypeId,
      fuelName: fuelTypeNested?.fuel_name || fuelMeta?.fuel_name || "Fuel",
      fuelColor: fuelTypeNested?.color_code || fuelMeta?.color_code || "#3b82f6",
      attendantName: attendant?.full_name || "Attendant",
      exactFuelPrice,
      openAudit,
      closeAudit,
      shiftSummary,
      nozzles: [],
      humanNotes,
      meterLiters,
      posLiters,
      posSalesCount,
      posTotalAmount,
      mpesaSales,
      creditSales,
      cashSales,
      declaredTotalSales,
      meterVsPosDiff,
      openDip,
      closeDip,
      midShiftRefills,
      expectedCloseDip,
      dipDrop,
      tankVariance,
      tankVarianceKes,
      cashVariance,
      openDipDiff,
      openMeterDiff,
      status,
      rootCauses,
    }
    audit.nozzles = extractShiftNozzleRows({
      shift: s,
      pumpMap,
      fuelMap,
      salesAgg: shiftSalesAgg ?? null,
      parentAudit: audit,
    })
    return audit
  })
}

/**
 * Compute live real-time estimated underground stock per (Station x Fuel Grade)
 * using computeStartShiftBaseline so Stock Tracking matches Start Shift & Refills 1:1.
 */
export function computeLiveTankSnapshots(params: {
  stations: StationInfo[]
  fuelTypes: FuelTypeInfo[]
  pumps: PumpInfo[]
  closedShifts: ShiftRawRow[]
  openShifts: ShiftRawRow[]
  dipReadings: DipFullRow[]
  refills: RefillFullRow[]
  sales: TankSaleRow[]
  costOverrides?: Record<number, number>
}): LiveTankSnapshot[] {
  const { stations, fuelTypes, pumps, closedShifts, openShifts, dipReadings, refills, sales, costOverrides } = params
  const snapshots: LiveTankSnapshot[] = []

  for (const st of stations) {
    for (const ft of fuelTypes) {
      const tankPumps = pumps.filter((p) => p.station_id === st.station_id && p.fuel_type_id === ft.fuel_type_id)
      const hasActivity =
        tankPumps.length > 0 ||
        dipReadings.some((d) => d.station_id === st.station_id && d.fuel_type_id === ft.fuel_type_id) ||
        refills.some((r) => r.station_id === st.station_id && r.fuel_type_id === ft.fuel_type_id)

      if (!hasActivity) continue

      const baseline = computeStartShiftBaseline({
        stationId: st.station_id,
        pumpId: tankPumps[0]?.pump_id ?? 0,
        fuelTypeId: ft.fuel_type_id,
        exactFuelPrice: ft.price_per_liter,
        pumpShifts: closedShifts,
        dipReadings,
        refills,
        sales,
      })

      const latestDip = dipReadings
        .filter((d) => d.station_id === st.station_id && d.fuel_type_id === ft.fuel_type_id)
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0]

      const pumpIds = new Set(tankPumps.map((p) => p.pump_id))
      const activeShiftCount = openShifts.filter(
        (sh) => !sh.is_closed && (sh.station_id === st.station_id || pumpIds.has(sh.pump_id)) && pumpIds.has(sh.pump_id)
      ).length

      const liters = baseline.autoOpeningDipLiters
      const costInfo = resolveFuelLandingCostPerLiter({
        stationId: st.station_id,
        fuelTypeId: ft.fuel_type_id,
        refills,
        costOverrides,
      })
      const sellVal = liters * (ft.price_per_liter || 0)
      const costVal = costInfo.costPerLiter > 0 ? liters * costInfo.costPerLiter : 0
      const profitVal = costInfo.costPerLiter > 0 ? sellVal - costVal : 0
      const healthTier: LiveTankSnapshot["healthTier"] =
        liters <= 500 ? "critical" : liters <= 2500 ? "low" : "healthy"

      snapshots.push({
        key: `${st.station_id}_${ft.fuel_type_id}`,
        stationId: st.station_id,
        stationName: st.station_name,
        stationCode: st.station_code,
        fuelTypeId: ft.fuel_type_id,
        fuelName: ft.fuel_name,
        colorCode: ft.color_code || "#2563eb",
        exactFuelPrice: ft.price_per_liter || 0,
        exactCostPerLiter: costInfo.costPerLiter,
        costSource: costInfo.costSource,
        estimatedStockLiters: liters,
        estimatedCostValue: costVal,
        estimatedStockValue: sellVal,
        estimatedProfitValue: profitVal,
        dipAnchorLiters: baseline.dipAnchorLiters,
        dipAnchorLabel: baseline.dipAnchorLabel,
        refillsSinceAnchor: baseline.refillsSinceAnchor,
        salesSinceAnchor: baseline.salesSinceAnchor,
        latestRefillCode: baseline.latestRefillCode,
        latestRefillLiters: baseline.latestRefillLiters,
        latestDipAt: latestDip?.created_at || null,
        linkedPumps: tankPumps.length,
        activeShiftCount,
        healthTier,
      })
    }
  }

  return snapshots.sort((a, b) => a.estimatedStockLiters - b.estimatedStockLiters)
}

/**
 * Aggregate daily Meter Volume, Refills Inflow, and Tank Variance trend points.
 */
export function buildDailyVarianceTrend(
  rows: EnrichedShiftAudit[],
  refills: RefillFullRow[]
): DailyVariancePoint[] {
  const map = new Map<string, DailyVariancePoint>()

  const getOrInit = (dateKey: string) => {
    let entry = map.get(dateKey)
    if (!entry) {
      const dt = new Date(dateKey + "T00:00:00")
      entry = {
        dateKey,
        label: dt.toLocaleDateString("en-KE", { month: "short", day: "numeric" }),
        meterLiters: 0,
        refillLiters: 0,
        netVarianceLiters: 0,
        absVarianceLiters: 0,
        varianceKes: 0,
        shiftCount: 0,
      }
      map.set(dateKey, entry)
    }
    return entry
  }

  for (const r of rows) {
    const rawDate = r.raw.closing_time || r.raw.opening_time
    if (!rawDate) continue
    const key = new Date(rawDate).toISOString().slice(0, 10)
    const pt = getOrInit(key)
    pt.meterLiters += r.meterLiters
    pt.netVarianceLiters += r.tankVariance
    pt.absVarianceLiters += Math.abs(r.tankVariance)
    pt.varianceKes += r.tankVarianceKes
    pt.shiftCount += 1
  }

  for (const rf of refills) {
    if (!rf.delivery_date) continue
    const key = new Date(rf.delivery_date).toISOString().slice(0, 10)
    const pt = getOrInit(key)
    pt.refillLiters += Number(rf.quantity_liters || 0)
  }

  return Array.from(map.values())
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
    .slice(-14)
}

/**
 * Rank attendants or pumps by cumulative absolute tank/audit variance.
 */
export function buildRiskLeaderboard(
  rows: EnrichedShiftAudit[],
  mode: "pump" | "attendant"
): RiskEntitySummary[] {
  const map = new Map<string, RiskEntitySummary>()

  for (const r of rows) {
    const id = mode === "pump" ? r.raw.pump_id : r.raw.attendant_id
    const name = mode === "pump" ? r.pumpName : r.attendantName
    const sublabel = mode === "pump" ? `${r.stationName} · ${r.fuelName}` : r.stationName
    const k = `${id}`

    let item = map.get(k)
    if (!item) {
      item = {
        id,
        name,
        sublabel,
        shiftCount: 0,
        totalMeterLiters: 0,
        netVarianceLiters: 0,
        absVarianceLiters: 0,
        financialImpactKes: 0,
        alertCount: 0,
        warningCount: 0,
      }
      map.set(k, item)
    }

    item.shiftCount += 1
    item.totalMeterLiters += r.meterLiters
    item.netVarianceLiters += r.tankVariance
    item.absVarianceLiters += Math.abs(r.tankVariance)
    item.financialImpactKes += r.tankVarianceKes
    if (r.status === "alert") item.alertCount += 1
    if (r.status === "warning") item.warningCount += 1
  }

  return Array.from(map.values())
    .sort((a, b) => b.absVarianceLiters - a.absVarianceLiters || b.alertCount - a.alertCount)
    .slice(0, 8)
}
