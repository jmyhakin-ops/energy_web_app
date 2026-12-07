import {
  computeStartShiftBaseline,
  parseOpeningAuditNotes,
  parseClosingAuditNotes,
  stripOpeningAuditTag,
  type OpeningAuditRecord,
  type ClosingAuditRecord,
  type DipReadingRow,
  type TankRefillRow,
  type TankSaleRow,
  type ClosedShiftBaselineSource,
} from "@/lib/shift-intelligence"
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
  estimatedStockLiters: number
  estimatedStockValue: number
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

export function normalizeJoin<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null
  return Array.isArray(val) ? val[0] ?? null : val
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

    return {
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
}): LiveTankSnapshot[] {
  const { stations, fuelTypes, pumps, closedShifts, openShifts, dipReadings, refills, sales } = params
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
        estimatedStockLiters: liters,
        estimatedStockValue: liters * (ft.price_per_liter || 0),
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
