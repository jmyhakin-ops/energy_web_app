import { exactDecimalDiff } from "@/lib/utils"

export interface DipReadingRow {
  dip_reading_id?: number
  station_id: number
  fuel_type_id: number
  reading_liters: number
  reading_type?: string | null
  created_at: string
  notes?: string | null
}

export interface TankRefillRow {
  refill_id?: number
  refill_code?: string | null
  station_id: number | null
  fuel_type_id: number | null
  pump_id?: number | null
  quantity_liters: number
  delivery_date?: string | null
  created_at?: string | null
  supplier_name?: string | null
}

export interface TankSaleRow {
  sale_id?: number
  station_id: number | null
  fuel_type_id: number | null
  pump_id?: number | null
  liters_sold: number | null
  amount?: number | null
  total_amount?: number | null
  price_per_liter?: number | null
  transaction_status?: string | null
  created_at: string
}

export interface ClosedShiftBaselineSource {
  pump_shift_id: number
  pump_id: number
  station_id: number | null
  opening_reading: number
  closing_reading: number | null
  closing_time: string | null
  opening_time: string
  closing_dipstick_reading?: number | null
  closing_cash_float?: number | null
  opening_sales_amount?: number | null
  total_sales?: number | null
  total_liters?: number | null
  fuel_price_per_liter?: number | null
  is_closed: boolean
  pump?: {
    fuel_type_id?: number | null
    fuel_type?: {
      fuel_type_id?: number
      fuel_name?: string
      price_per_liter?: number
    }
  }
}

export interface OpeningAuditRecord {
  version: 1
  autoMeter: number
  physicalMeter: number
  meterDiff: number
  autoDipLiters: number
  physicalDipLiters: number
  dipDiffLiters: number
  autoCashFloat: number
  physicalCashFloat: number
  floatDiff: number
  autoSalesDisplay: number
  physicalSalesDisplay: number
  salesDisplayDiff: number
  exactFuelPrice: number
  baselineSource: string
  latestRefillCode?: string | null
  recordedAt: string
}

export interface ComputedStartShiftBaseline {
  autoOpeningMeter: number
  meterSourceLabel: string
  autoOpeningDipLiters: number
  dipAnchorLiters: number
  dipAnchorLabel: string
  refillsSinceAnchor: number
  salesSinceAnchor: number
  latestRefillCode: string | null
  latestRefillLiters: number
  autoCashFloat: number
  autoSalesDisplay: number
  exactFuelPrice: number
}

export interface ClosingAuditRecord {
  version: 1
  autoClosingMeter: number
  physicalClosingMeter: number
  meterSoldLiters: number
  posRecordedLiters: number
  meterVsPosDiffLiters: number
  expectedClosingDipLiters: number
  physicalClosingDipLiters: number
  tankVarianceLiters: number
  midShiftRefillsLiters: number
  posSalesCount: number
  posTotalAmount: number
  declaredTotalSales: number
  expectedCashSales: number
  physicalCashCollected: number
  cashVariance: number
  exactFuelPrice: number
  recordedAt: string
}

const AUDIT_START = "[OPEN_AUDIT]"
const AUDIT_END = "[/OPEN_AUDIT]"
const CLOSE_AUDIT_START = "[CLOSE_AUDIT]"
const CLOSE_AUDIT_END = "[/CLOSE_AUDIT]"

/**
 * Compute authoritative expected underground tank stock & automatic shift opening readings
 * for a specific pump using previous closed shifts, dip_readings, fuel_refills, and sales.
 */
export function computeStartShiftBaseline(params: {
  stationId: number
  pumpId: number
  fuelTypeId: number | null | undefined
  exactFuelPrice: number
  pumpShifts: ClosedShiftBaselineSource[]
  dipReadings: DipReadingRow[]
  refills: TankRefillRow[]
  sales: TankSaleRow[]
}): ComputedStartShiftBaseline {
  const {
    stationId,
    pumpId,
    fuelTypeId,
    exactFuelPrice,
    pumpShifts,
    dipReadings,
    refills,
    sales,
  } = params

  const closedForPump = pumpShifts
    .filter((s) => s.is_closed && s.pump_id === pumpId)
    .sort((a, b) => new Date(b.closing_time || b.opening_time).getTime() - new Date(a.closing_time || a.opening_time).getTime())

  const lastPumpShift = closedForPump[0] || null
  const autoOpeningMeter =
    lastPumpShift?.closing_reading && lastPumpShift.closing_reading > 0
      ? lastPumpShift.closing_reading
      : 0

  const meterSourceLabel = lastPumpShift
    ? `Shift #${lastPumpShift.pump_shift_id} closed ${new Date(
        lastPumpShift.closing_time || lastPumpShift.opening_time
      ).toLocaleDateString("en-KE", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}`
    : "No closed shift yet (initial meter)"

  const closedForStation = pumpShifts
    .filter((s) => s.is_closed && (!stationId || s.station_id === stationId))
    .sort((a, b) => new Date(b.closing_time || b.opening_time).getTime() - new Date(a.closing_time || a.opening_time).getTime())

  const autoCashFloat =
    (lastPumpShift?.closing_cash_float && lastPumpShift.closing_cash_float > 0
      ? lastPumpShift.closing_cash_float
      : closedForStation.find((s) => (s.closing_cash_float || 0) > 0)?.closing_cash_float) || 0

  const autoSalesDisplay =
    lastPumpShift && (lastPumpShift.opening_sales_amount || 0) + (lastPumpShift.total_sales || 0) > 0
      ? Number(((lastPumpShift.opening_sales_amount || 0) + (lastPumpShift.total_sales || 0)).toFixed(2))
      : 0

  // Resolve latest underground tank anchor (most recent between dip_readings & closed pump_shifts)
  let anchorTimeMs = 0
  let dipAnchorLiters = 0
  let dipAnchorLabel = "Initial Book Stock (Refills - Sales)"

  const latestDip = dipReadings
    .filter(
      (d) =>
        (!stationId || d.station_id === stationId) &&
        (!fuelTypeId || d.fuel_type_id === fuelTypeId)
    )
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0]

  if (latestDip) {
    anchorTimeMs = new Date(latestDip.created_at).getTime()
    dipAnchorLiters = Number(latestDip.reading_liters || 0)
    dipAnchorLabel = `Last Dip (${latestDip.reading_type || "dip"})`
  }

  const latestShiftDip = pumpShifts
    .filter(
      (s) =>
        s.is_closed &&
        (!stationId || s.station_id === stationId) &&
        (!fuelTypeId ||
          s.pump?.fuel_type_id === fuelTypeId ||
          s.pump?.fuel_type?.fuel_type_id === fuelTypeId) &&
        (s.closing_dipstick_reading || 0) > 0
    )
    .sort((a, b) => new Date(b.closing_time || b.opening_time).getTime() - new Date(a.closing_time || a.opening_time).getTime())[0]

  if (latestShiftDip) {
    const shiftCloseMs = new Date(latestShiftDip.closing_time || latestShiftDip.opening_time).getTime()
    if (shiftCloseMs > anchorTimeMs) {
      anchorTimeMs = shiftCloseMs
      dipAnchorLiters = Number(latestShiftDip.closing_dipstick_reading || 0)
      dipAnchorLabel = `Prev Shift #${latestShiftDip.pump_shift_id} Close Dip`
    }
  }

  const scopedRefills = refills
    .filter(
      (r) =>
        (!stationId || r.station_id === stationId) &&
        (!fuelTypeId || r.fuel_type_id === fuelTypeId)
    )
    .sort(
      (a, b) =>
        new Date(b.delivery_date || b.created_at || 0).getTime() -
        new Date(a.delivery_date || a.created_at || 0).getTime()
    )

  const latestRefill = scopedRefills[0] || null
  const refillsSinceAnchor = scopedRefills
    .filter((r) => {
      if (anchorTimeMs <= 0) return true
      const ts = new Date(r.delivery_date || r.created_at || 0).getTime()
      return ts > anchorTimeMs
    })
    .reduce((sum, r) => sum + Number(r.quantity_liters || 0), 0)

  const salesSinceAnchor = sales
    .filter((s) => {
      const status = (s.transaction_status || "").toUpperCase()
      if (status === "FAILED" || status === "CANCELLED" || status === "PENDING") return false
      if (stationId && s.station_id && s.station_id !== stationId) return false
      if (fuelTypeId && s.fuel_type_id && s.fuel_type_id !== fuelTypeId) return false
      if (anchorTimeMs <= 0) return true
      return new Date(s.created_at).getTime() > anchorTimeMs
    })
    .reduce((sum, s) => {
      if (s.liters_sold && s.liters_sold > 0) return sum + Number(s.liters_sold)
      const amt = Number(s.amount || s.total_amount || 0)
      const rate = Number(s.price_per_liter || exactFuelPrice || 0)
      return sum + (amt > 0 && rate > 0 ? amt / rate : 0)
    }, 0)

  const rawExpected = dipAnchorLiters + refillsSinceAnchor - salesSinceAnchor
  const autoOpeningDipLiters = Number(Math.max(0, rawExpected).toFixed(2))

  return {
    autoOpeningMeter,
    meterSourceLabel,
    autoOpeningDipLiters,
    dipAnchorLiters,
    dipAnchorLabel,
    refillsSinceAnchor: Number(refillsSinceAnchor.toFixed(2)),
    salesSinceAnchor: Number(salesSinceAnchor.toFixed(2)),
    latestRefillCode: latestRefill?.refill_code || null,
    latestRefillLiters: Number(latestRefill?.quantity_liters || 0),
    autoCashFloat,
    autoSalesDisplay,
    exactFuelPrice,
  }
}

/**
 * Serialize opening automatic vs physical reconciliation audit inside handover_notes
 * without requiring schema migrations or breaking existing handover notes.
 */
export function serializeOpeningAuditNotes(audit: OpeningAuditRecord, extraNote?: string): string {
  const payload: OpeningAuditRecord = {
    ...audit,
    meterDiff: exactDecimalDiff(audit.physicalMeter, audit.autoMeter),
    dipDiffLiters: exactDecimalDiff(audit.physicalDipLiters, audit.autoDipLiters),
    floatDiff: exactDecimalDiff(audit.physicalCashFloat, audit.autoCashFloat),
    salesDisplayDiff: exactDecimalDiff(audit.physicalSalesDisplay, audit.autoSalesDisplay),
  }
  const tag = `${AUDIT_START}${JSON.stringify(payload)}${AUDIT_END}`
  return extraNote?.trim() ? `${tag}\n${extraNote.trim()}` : tag
}

/**
 * Preserve any existing [OPEN_AUDIT] block and embed [CLOSE_AUDIT] when closing a shift.
 */
export function mergeClosingHandoverNotes(
  existingNotes: string | null | undefined,
  closingNotes: string,
  closeAudit?: ClosingAuditRecord | null
): string | null {
  const openBlockMatch = existingNotes?.match(/\[OPEN_AUDIT\][\s\S]*?\[\/OPEN_AUDIT\]/)
  const closeBlock = closeAudit ? `${CLOSE_AUDIT_START}${JSON.stringify(closeAudit)}${CLOSE_AUDIT_END}` : null
  const cleanClosing = closingNotes.trim()
  const parts = [openBlockMatch?.[0], closeBlock, cleanClosing].filter(Boolean) as string[]
  return parts.length > 0 ? parts.join("\n") : null
}

/**
 * Extract structured OpeningAuditRecord from pump_shifts.handover_notes if present.
 */
export function parseOpeningAuditNotes(notes: string | null | undefined): OpeningAuditRecord | null {
  if (!notes) return null
  const startIdx = notes.indexOf(AUDIT_START)
  const endIdx = notes.indexOf(AUDIT_END)
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) return null
  try {
    const jsonStr = notes.slice(startIdx + AUDIT_START.length, endIdx).trim()
    return JSON.parse(jsonStr) as OpeningAuditRecord
  } catch {
    return null
  }
}

/**
 * Extract structured ClosingAuditRecord from pump_shifts.handover_notes if present.
 */
export function parseClosingAuditNotes(notes: string | null | undefined): ClosingAuditRecord | null {
  if (!notes) return null
  const startIdx = notes.indexOf(CLOSE_AUDIT_START)
  const endIdx = notes.indexOf(CLOSE_AUDIT_END)
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) return null
  try {
    const jsonStr = notes.slice(startIdx + CLOSE_AUDIT_START.length, endIdx).trim()
    return JSON.parse(jsonStr) as ClosingAuditRecord
  } catch {
    return null
  }
}

export function stripOpeningAuditTag(notes: string | null | undefined): string {
  if (!notes) return ""
  return notes
    .replace(/\[OPEN_AUDIT\][\s\S]*?\[\/OPEN_AUDIT\]\s*/g, "")
    .replace(/\[CLOSE_AUDIT\][\s\S]*?\[\/CLOSE_AUDIT\]\s*/g, "")
    .trim()
}
