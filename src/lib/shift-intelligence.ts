import { exactDecimalDiff } from "@/lib/utils"

import {
  UndergroundTank,
  MinimalPumpRef,
  resolveTankForDip,
  resolveTankForRefill,
  resolveTankForPump,
} from "@/lib/underground-tanks"

export interface DipReadingRow {
  dip_reading_id?: number
  station_id: number
  fuel_type_id: number
  reading_liters: number
  reading_type?: string | null
  created_at: string
  notes?: string | null
  tank_id?: number | null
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
  notes?: string | null
  tank_id?: number | null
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
  handover_notes?: string | null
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

export interface NozzleOpeningReading {
  nozzleNumber: 1 | 2
  nozzleLabel: string
  fuelTypeId?: number | null
  fuelName?: string | null
  pricePerLiter?: number
  autoMeter: number
  physicalMeter: number
  meterDiff: number
}

export interface NozzleClosingReading {
  nozzleNumber: 1 | 2
  nozzleLabel: string
  fuelName?: string | null
  startMeter: number
  stopMeter: number
  autoStopMeter?: number
  posLiters?: number
  soldLiters: number
  meterVarianceLiters?: number
  meterVarianceKes?: number
  pricePerLiter: number
  totalAmount: number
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
  nozzles?: NozzleOpeningReading[]
  recordedAt: string
}

export interface ComputedStartShiftBaseline {
  autoOpeningMeter: number
  autoOpeningNozzle1: number
  autoOpeningNozzle2: number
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
  tankId?: number | null
  tankCode?: string | null
  tankName?: string | null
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
  nozzles?: NozzleClosingReading[]
  recordedAt: string
}

export interface NozzleSummaryLine {
  lineKey?: string
  pumpShiftId: number
  pumpId: number
  nozzleNumber?: 1 | 2
  nozzleLabel?: string
  pumpName: string
  fuelName: string
  fuelTypeId?: number | null
  fuelColor?: string | null
  startMeter: number
  stopMeter: number
  manualStopMeter?: number
  totalLiters: number
  pricePerLiter: number
  totalAmount: number
  openingTime?: string | null
  autoCloseMeter?: number
  autoStopLiters?: number
  meterVarianceLiters?: number
  meterVarianceKes?: number
  meterStatus?: "OK" | "VAR" | "N/A"
  posLiters?: number
  posAmount?: number
  mpesaAmount?: number
  creditAmount?: number
  visaAmount?: number
  cashAmount?: number
}

export interface NonFuelLineItem {
  id?: string
  qty: number
  item: string
  amount: number
  paymentMethod?: string
  source?: "db" | "manual"
}

export interface AttendantShiftSummaryRecord {
  version: 1
  attendantId: number
  attendantName: string
  stationId: number
  stationName: string
  stationCode?: string | null
  shiftId?: number | null
  shiftWindow: string
  shiftDate: string
  timeIn: string
  timeOut: string
  pumpShiftIds: number[]
  nozzles: NozzleSummaryLine[]
  fuelTotal: number
  totalAutoLiters?: number
  totalManualLiters?: number
  meterVarianceLiters?: number
  meterVarianceKes?: number
  lubesLines: NonFuelLineItem[]
  lubesTotal: number
  gasesLines: NonFuelLineItem[]
  gasesTotal: number
  rttLiters: number
  rttPricePerLiter: number
  rttAmount: number
  grossTotalSales: number
  expectedTotalSales: number
  invoicesDetail?: string
  invoicesTotal: number
  mpesaTotal: number
  visaDetail: string
  visaTotal: number
  expensesDetail: string
  expensesTotal: number
  cashCoins: number
  cashNotes: number
  cashTotal: number
  cashDropsTotal?: number
  cashDropsCount?: number
  cashDropsDetail?: string
  actualTotalSales: number
  variance: number
  checkedBy?: string
  remarks?: string
  recordedAt: string
}

export interface ShiftDraftNozzleRow {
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

export interface ShiftDraftRecord {
  version: 1
  savedAt: string
  savedBy?: string
  pumpShiftIds: number[]
  selectedShiftIds: number[]
  nozzleDrafts: ShiftDraftNozzleRow[]
  lubesLines: NonFuelLineItem[]
  gasesLines: NonFuelLineItem[]
  rttLitersText: string
  rttPriceText: string
  rttTankReturnLiters: number
  closingDipText: string
  closingFloatText: string
  invoicesText: string
  mpesaText: string
  visaDetailText: string
  visaTotalText: string
  expensesDetailText: string
  expensesTotalText: string
  cashCoinsText: string
  cashNotesText: string
  timeOutText: string
  checkedByText: string
  remarks: string
  totalAutoLiters?: number
  totalManualLiters?: number
  meterVarianceLiters?: number
  meterVarianceKes?: number
  expectedTotalSales?: number
  actualTotalSales?: number
  cashVariance?: number
}

export interface TempClosedRecord {
  version: 1
  status: "TEMP_CLOSED"
  tempClosedAt: string
  tempClosedBy: string
  note?: string
}

export interface AttendantCoinsRecord {
  coins: number
  notesInHand?: number
  pumpShiftId?: number | null
  submittedAt: string
  submittedBy?: string
}

const AUDIT_START = "[OPEN_AUDIT]"
const AUDIT_END = "[/OPEN_AUDIT]"
const CLOSE_AUDIT_START = "[CLOSE_AUDIT]"
const CLOSE_AUDIT_END = "[/CLOSE_AUDIT]"
const SHIFT_SUMMARY_START = "[SHIFT_SUMMARY]"
const SHIFT_SUMMARY_END = "[/SHIFT_SUMMARY]"
const SHIFT_DRAFT_START = "[SHIFT_DRAFT]"
const SHIFT_DRAFT_END = "[/SHIFT_DRAFT]"
const TEMP_CLOSED_START = "[TEMP_CLOSED]"
const TEMP_CLOSED_END = "[/TEMP_CLOSED]"
const ATTENDANT_COINS_START = "[ATTENDANT_COINS]"
const ATTENDANT_COINS_END = "[/ATTENDANT_COINS]"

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
  tank?: UndergroundTank | null
  allTanks?: UndergroundTank[]
  pumps?: MinimalPumpRef[]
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
    allTanks = [],
    pumps = [],
  } = params

  const resolvedTank =
    params.tank ??
    (allTanks.length > 0 ? resolveTankForPump(allTanks, pumpId, stationId, fuelTypeId) : null)
  const sameGradeTanksAtStation = resolvedTank
    ? allTanks.filter((t) => t.stationId === resolvedTank.stationId && t.fuelTypeId === resolvedTank.fuelTypeId)
    : []
  const isOnlyTankOfGrade = sameGradeTanksAtStation.length <= 1
  const tankPumpSet = resolvedTank ? new Set(resolvedTank.linkedPumpIds) : null

  const closedForPump = pumpShifts
    .filter((s) => s.is_closed && s.pump_id === pumpId)
    .sort((a, b) => new Date(b.closing_time || b.opening_time).getTime() - new Date(a.closing_time || a.opening_time).getTime())

  const lastPumpShift = closedForPump[0] || null
  const legacyClosing =
    lastPumpShift?.closing_reading && lastPumpShift.closing_reading > 0
      ? lastPumpShift.closing_reading
      : 0

  const lastCloseAudit = lastPumpShift ? parseClosingAuditNotes(lastPumpShift.handover_notes) : null
  const lastSummary = lastPumpShift ? parseShiftSummaryNotes(lastPumpShift.handover_notes) : null
  const lastSummaryNozzlesForPump =
    lastSummary?.nozzles?.filter((n) => n.pumpId === pumpId || n.pumpShiftId === lastPumpShift?.pump_shift_id) || []

  let autoOpeningNozzle1 = legacyClosing
  let autoOpeningNozzle2 = 0

  if (lastCloseAudit?.nozzles && lastCloseAudit.nozzles.length > 0) {
    const n1 = lastCloseAudit.nozzles.find((n) => n.nozzleNumber === 1) || lastCloseAudit.nozzles[0]
    const n2 = lastCloseAudit.nozzles.find((n) => n.nozzleNumber === 2) || lastCloseAudit.nozzles[1]
    autoOpeningNozzle1 = Number(n1?.stopMeter ?? 0)
    autoOpeningNozzle2 = Number(n2?.stopMeter ?? 0)
  } else if (lastSummaryNozzlesForPump.length > 0) {
    const n1 =
      lastSummaryNozzlesForPump.filter((n) => (n.nozzleNumber || 1) === 1).slice(-1)[0] ||
      lastSummaryNozzlesForPump[0]
    const n2 = lastSummaryNozzlesForPump.filter((n) => n.nozzleNumber === 2).slice(-1)[0]
    autoOpeningNozzle1 = Number(n1?.stopMeter ?? 0)
    autoOpeningNozzle2 = Number(n2?.stopMeter ?? 0)
  }

  const autoOpeningMeter = Number((autoOpeningNozzle1 + autoOpeningNozzle2).toFixed(3)) || legacyClosing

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
    .filter((d) => {
      if (resolvedTank && allTanks.length > 0) {
        const tankMatch = resolveTankForDip(d, allTanks, pumps)
        return tankMatch?.tankId === resolvedTank.tankId
      }
      return (
        (!stationId || d.station_id === stationId) &&
        (!fuelTypeId || d.fuel_type_id === fuelTypeId)
      )
    })
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0]

  if (latestDip) {
    anchorTimeMs = new Date(latestDip.created_at).getTime()
    dipAnchorLiters = Number(latestDip.reading_liters || 0)
    dipAnchorLabel = resolvedTank
      ? `${resolvedTank.tankName} Dip (${latestDip.reading_type || "dip"})`
      : `Last Dip (${latestDip.reading_type || "dip"})`
  }

  const latestShiftDip = pumpShifts
    .filter((s) => {
      if (!s.is_closed || (s.closing_dipstick_reading || 0) <= 0) return false
      if (resolvedTank && tankPumpSet && tankPumpSet.size > 0) {
        return tankPumpSet.has(s.pump_id)
      }
      return (
        (!stationId || s.station_id === stationId) &&
        (!fuelTypeId ||
          s.pump?.fuel_type_id === fuelTypeId ||
          s.pump?.fuel_type?.fuel_type_id === fuelTypeId)
      )
    })
    .sort((a, b) => new Date(b.closing_time || b.opening_time).getTime() - new Date(a.closing_time || a.opening_time).getTime())[0]

  if (latestShiftDip) {
    const shiftCloseMs = new Date(latestShiftDip.closing_time || latestShiftDip.opening_time).getTime()
    if (shiftCloseMs > anchorTimeMs) {
      anchorTimeMs = shiftCloseMs
      dipAnchorLiters = Number(latestShiftDip.closing_dipstick_reading || 0)
      dipAnchorLabel = resolvedTank
        ? `${resolvedTank.tankName} Shift #${latestShiftDip.pump_shift_id} Close Dip`
        : `Prev Shift #${latestShiftDip.pump_shift_id} Close Dip`
    }
  }

  const scopedRefills = refills
    .filter((r) => {
      if (resolvedTank && allTanks.length > 0) {
        const tankMatch = resolveTankForRefill(r, allTanks)
        return tankMatch?.tankId === resolvedTank.tankId
      }
      return (
        (!stationId || r.station_id === stationId) &&
        (!fuelTypeId || r.fuel_type_id === fuelTypeId)
      )
    })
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
      if (resolvedTank && tankPumpSet) {
        if (s.station_id && s.station_id !== resolvedTank.stationId) return false
        const matchPump = s.pump_id ? tankPumpSet.has(s.pump_id) : false
        if (!matchPump) {
          if (!(isOnlyTankOfGrade && !s.pump_id && s.fuel_type_id === resolvedTank.fuelTypeId)) {
            return false
          }
        }
      } else {
        if (stationId && s.station_id && s.station_id !== stationId) return false
        if (fuelTypeId && s.fuel_type_id && s.fuel_type_id !== fuelTypeId) return false
      }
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
    autoOpeningNozzle1,
    autoOpeningNozzle2,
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
    tankId: resolvedTank?.tankId ?? null,
    tankCode: resolvedTank?.tankCode ?? null,
    tankName: resolvedTank?.tankName ?? null,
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
 * Extract structured TempClosedRecord if shift was temporarily closed for reconciliation.
 */
export function parseTempClosedNotes(notes: string | null | undefined): TempClosedRecord | null {
  if (!notes) return null
  const startIdx = notes.indexOf(TEMP_CLOSED_START)
  const endIdx = notes.indexOf(TEMP_CLOSED_END)
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) return null
  try {
    const jsonStr = notes.slice(startIdx + TEMP_CLOSED_START.length, endIdx).trim()
    return JSON.parse(jsonStr) as TempClosedRecord
  } catch {
    return null
  }
}

export function isShiftTempClosed(notes: string | null | undefined): boolean {
  return Boolean(parseTempClosedNotes(notes))
}

export function stripTempClosedTag(notes: string | null | undefined): string {
  if (!notes) return ""
  return notes.replace(/\[TEMP_CLOSED\][\s\S]*?\[\/TEMP_CLOSED\]\s*/g, "").trim()
}

export function parseAttendantCoinsNotes(notes: string | null | undefined): AttendantCoinsRecord | null {
  if (!notes) return null
  const startIdx = notes.indexOf(ATTENDANT_COINS_START)
  const endIdx = notes.indexOf(ATTENDANT_COINS_END)
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) return null
  try {
    const jsonStr = notes.slice(startIdx + ATTENDANT_COINS_START.length, endIdx).trim()
    const parsed = JSON.parse(jsonStr) as AttendantCoinsRecord
    if (!parsed || typeof parsed !== "object") return null
    return {
      coins: Number(parsed.coins || 0),
      notesInHand: parsed.notesInHand !== undefined ? Number(parsed.notesInHand || 0) : 0,
      pumpShiftId: parsed.pumpShiftId ?? null,
      submittedAt: String(parsed.submittedAt || ""),
      submittedBy: parsed.submittedBy,
    }
  } catch {
    return null
  }
}

/**
 * Preserve any existing [OPEN_AUDIT] block and embed [CLOSE_AUDIT] and [SHIFT_SUMMARY] when closing a shift.
 * When tempClosed is passed, keeps [SHIFT_DRAFT] and attaches [TEMP_CLOSED] for reconciliation; when omitted/null, finalizes cleanly.
 */
export function mergeClosingHandoverNotes(
  existingNotes: string | null | undefined,
  closingNotes: string,
  closeAudit?: ClosingAuditRecord | null,
  shiftSummary?: AttendantShiftSummaryRecord | null,
  tempClosed?: TempClosedRecord | null
): string | null {
  const openBlockMatch = existingNotes?.match(/\[OPEN_AUDIT\][\s\S]*?\[\/OPEN_AUDIT\]/)
  const draftBlockMatch = tempClosed ? existingNotes?.match(/\[SHIFT_DRAFT\][\s\S]*?\[\/SHIFT_DRAFT\]/) : null
  const cashDropsMatch = existingNotes?.match(/\[CASH_DROPS\][\s\S]*?\[\/CASH_DROPS\]/)
  const attendantCoinsMatch = existingNotes?.match(/\[ATTENDANT_COINS\][\s\S]*?\[\/ATTENDANT_COINS\]/)
  const rttEventsMatch = existingNotes?.match(/\[RTT_EVENTS\][\s\S]*?\[\/RTT_EVENTS\]/)
  const closeBlock = closeAudit ? `${CLOSE_AUDIT_START}${JSON.stringify(closeAudit)}${CLOSE_AUDIT_END}` : null
  const summaryBlock = shiftSummary
    ? `${SHIFT_SUMMARY_START}${JSON.stringify(shiftSummary)}${SHIFT_SUMMARY_END}`
    : null
  const tempBlock = tempClosed ? `${TEMP_CLOSED_START}${JSON.stringify(tempClosed)}${TEMP_CLOSED_END}` : null
  const cleanClosing = closingNotes.trim()
  const parts = [
    openBlockMatch?.[0],
    tempBlock,
    draftBlockMatch?.[0],
    closeBlock,
    summaryBlock,
    cashDropsMatch?.[0],
    attendantCoinsMatch?.[0],
    rttEventsMatch?.[0],
    cleanClosing,
  ].filter(Boolean) as string[]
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

/**
 * Extract structured AttendantShiftSummaryRecord from pump_shifts.handover_notes if present.
 */
export function parseShiftSummaryNotes(notes: string | null | undefined): AttendantShiftSummaryRecord | null {
  if (!notes) return null
  const startIdx = notes.indexOf(SHIFT_SUMMARY_START)
  const endIdx = notes.indexOf(SHIFT_SUMMARY_END)
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) return null
  try {
    const jsonStr = notes.slice(startIdx + SHIFT_SUMMARY_START.length, endIdx).trim()
    return JSON.parse(jsonStr) as AttendantShiftSummaryRecord
  } catch {
    return null
  }
}

/**
 * Preserve existing [OPEN_AUDIT], [CASH_DROPS], [RTT_EVENTS], and plain notes while saving/replacing [SHIFT_DRAFT]
 * on an OPEN pump_shift row so supervisors can save manual nozzle readings & preview before closing.
 */
export function mergeDraftHandoverNotes(
  existingNotes: string | null | undefined,
  draftRecord: ShiftDraftRecord
): string {
  const openBlockMatch = existingNotes?.match(/\[OPEN_AUDIT\][\s\S]*?\[\/OPEN_AUDIT\]/)
  const tempBlockMatch = existingNotes?.match(/\[TEMP_CLOSED\][\s\S]*?\[\/TEMP_CLOSED\]/)
  const closeBlockMatch = existingNotes?.match(/\[CLOSE_AUDIT\][\s\S]*?\[\/CLOSE_AUDIT\]/)
  const summaryBlockMatch = existingNotes?.match(/\[SHIFT_SUMMARY\][\s\S]*?\[\/SHIFT_SUMMARY\]/)
  const cashDropsMatch = existingNotes?.match(/\[CASH_DROPS\][\s\S]*?\[\/CASH_DROPS\]/)
  const attendantCoinsMatch = existingNotes?.match(/\[ATTENDANT_COINS\][\s\S]*?\[\/ATTENDANT_COINS\]/)
  const rttEventsMatch = existingNotes?.match(/\[RTT_EVENTS\][\s\S]*?\[\/RTT_EVENTS\]/)
  const draftBlock = `${SHIFT_DRAFT_START}${JSON.stringify(draftRecord)}${SHIFT_DRAFT_END}`
  const cleanPlain = draftRecord.remarks?.trim() || stripOpeningAuditTag(existingNotes)
  const parts = [
    openBlockMatch?.[0],
    tempBlockMatch?.[0],
    closeBlockMatch?.[0],
    summaryBlockMatch?.[0],
    draftBlock,
    cashDropsMatch?.[0],
    attendantCoinsMatch?.[0],
    rttEventsMatch?.[0],
    cleanPlain,
  ].filter(Boolean) as string[]
  return parts.join("\n")
}

/**
 * Extract saved ShiftDraftRecord from pump_shifts.handover_notes if present.
 */
export function parseShiftDraftNotes(notes: string | null | undefined): ShiftDraftRecord | null {
  if (!notes) return null
  const startIdx = notes.indexOf(SHIFT_DRAFT_START)
  const endIdx = notes.indexOf(SHIFT_DRAFT_END)
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) return null
  try {
    const jsonStr = notes.slice(startIdx + SHIFT_DRAFT_START.length, endIdx).trim()
    return JSON.parse(jsonStr) as ShiftDraftRecord
  } catch {
    return null
  }
}

export function stripOpeningAuditTag(notes: string | null | undefined): string {
  if (!notes) return ""
  return notes
    .replace(/\[OPEN_AUDIT\][\s\S]*?\[\/OPEN_AUDIT\]\s*/g, "")
    .replace(/\[CLOSE_AUDIT\][\s\S]*?\[\/CLOSE_AUDIT\]\s*/g, "")
    .replace(/\[SHIFT_SUMMARY\][\s\S]*?\[\/SHIFT_SUMMARY\]\s*/g, "")
    .replace(/\[SHIFT_DRAFT\][\s\S]*?\[\/SHIFT_DRAFT\]\s*/g, "")
    .replace(/\[TEMP_CLOSED\][\s\S]*?\[\/TEMP_CLOSED\]\s*/g, "")
    .replace(/\[NOZZLE_LIVE\][\s\S]*?\[\/NOZZLE_LIVE\]\s*/g, "")
    .replace(/\[CASH_DROPS\][\s\S]*?\[\/CASH_DROPS\]\s*/g, "")
    .replace(/\[ATTENDANT_COINS\][\s\S]*?\[\/ATTENDANT_COINS\]\s*/g, "")
    .replace(/\[RTT_EVENTS\][\s\S]*?\[\/RTT_EVENTS\]\s*/g, "")
    .trim()
}

/**
 * Safely evaluate additive numeric expressions such as "100 + 60" or "500 + 300" without eval().
 */
export function sumPlusExpression(raw: string): number {
  const cleaned = String(raw || "").replace(/,/g, "").trim()
  if (!cleaned) return 0
  const parts = cleaned.split("+").map((p) => p.trim()).filter(Boolean)
  if (parts.length === 0) return 0
  let total = 0
  for (const part of parts) {
    if (!/^\d+(\.\d+)?$/.test(part)) return 0
    total += Number(part)
  }
  return Number(total.toFixed(2))
}

/**
 * Allocate an attendant-level batch total proportionally across nozzles so DB sums stay exact with zero double-counting.
 */
export function allocateAmountAcrossShares(total: number, weights: number[]): number[] {
  if (weights.length === 0) return []
  if (weights.length === 1) return [Number(total.toFixed(2))]
  const sumW = weights.reduce((acc, w) => acc + Math.max(0, w), 0)
  const safeWeights = sumW > 0 ? weights.map((w) => Math.max(0, w)) : weights.map(() => 1)
  const totalW = safeWeights.reduce((acc, w) => acc + w, 0)
  const result: number[] = []
  let running = 0
  for (let i = 0; i < safeWeights.length; i++) {
    if (i === safeWeights.length - 1) {
      result.push(Number((total - running).toFixed(2)))
    } else {
      const share = Number(((total * safeWeights[i]) / totalW).toFixed(2))
      result.push(share)
      running += share
    }
  }
  return result
}

/**
 * Resolve Nozzle A (#1) & Nozzle B (#2) opening meters for an active/closed pump_shift row cleanly
 * (with seamless backwards compatibility for legacy single-meter and Nozzle 1/2 shifts).
 */
export function resolvePumpDualNozzles(params: {
  pumpShiftId: number
  pumpId: number
  openingReading: number
  closingReading?: number | null
  fuelPrice?: number
  fuelName?: string | null
  handoverNotes?: string | null
  configuredLabels?: [string, string]
  configuredFuelNames?: [string | null | undefined, string | null | undefined]
  configuredPrices?: [number | null | undefined, number | null | undefined]
}): [NozzleOpeningReading, NozzleOpeningReading] {
  const openAudit = parseOpeningAuditNotes(params.handoverNotes)
  const fallbackPrice = Number(params.fuelPrice || 0)
  const fallbackFuel = params.fuelName || "Fuel"

  const openN1 = openAudit?.nozzles?.find((n) => n.nozzleNumber === 1) || openAudit?.nozzles?.[0]
  const openN2 = openAudit?.nozzles?.find((n) => n.nozzleNumber === 2) || openAudit?.nozzles?.[1]

  const n1Start = openN1 ? Number(openN1.physicalMeter || 0) : Number(params.openingReading || 0)
  const n2Start = openN2 ? Number(openN2.physicalMeter || 0) : 0

  const normLabel = (lbl: string | undefined, fallback: string) => {
    const clean = lbl?.trim() || ""
    if (!clean) return fallback
    if (/^nozzle\s*1$/i.test(clean)) return "Nozzle A"
    if (/^nozzle\s*2$/i.test(clean)) return "Nozzle B"
    return clean
  }

  return [
    {
      nozzleNumber: 1,
      nozzleLabel: normLabel(openN1?.nozzleLabel, params.configuredLabels?.[0] || "Nozzle A"),
      fuelName: openN1?.fuelName || params.configuredFuelNames?.[0] || fallbackFuel,
      pricePerLiter: Number(openN1?.pricePerLiter || params.configuredPrices?.[0] || fallbackPrice),
      autoMeter: openN1 ? Number(openN1.autoMeter || 0) : n1Start,
      physicalMeter: n1Start,
      meterDiff: openN1 ? Number(openN1.meterDiff || 0) : 0,
    },
    {
      nozzleNumber: 2,
      nozzleLabel: normLabel(openN2?.nozzleLabel, params.configuredLabels?.[1] || "Nozzle B"),
      fuelName: openN2?.fuelName || params.configuredFuelNames?.[1] || fallbackFuel,
      pricePerLiter: Number(openN2?.pricePerLiter || params.configuredPrices?.[1] || fallbackPrice),
      autoMeter: openN2 ? Number(openN2.autoMeter || 0) : n2Start,
      physicalMeter: n2Start,
      meterDiff: openN2 ? Number(openN2.meterDiff || 0) : 0,
    },
  ]
}

export interface HandoverLockedRecord {
  lockedAt: string
  lockedBy?: string
  nextShiftPumpShiftId?: number | null
  note?: string
}

export const HANDOVER_LOCKED_START = "[HANDOVER_LOCKED]"
export const HANDOVER_LOCKED_END = "[/HANDOVER_LOCKED]"

/**
 * Parse [HANDOVER_LOCKED]...[/HANDOVER_LOCKED] tag from handover_notes.
 * A handover-locked shift keeps is_closed = false so >3m C2B & pending sales can still be
 * reconciled onto it, while blocking ALL new POS / Android APK fuel sales on that shift.
 */
export function parseHandoverLockedNotes(notes?: string | null): HandoverLockedRecord | null {
  if (!notes) return null
  const start = notes.indexOf(HANDOVER_LOCKED_START)
  const end = notes.indexOf(HANDOVER_LOCKED_END)
  if (start === -1 || end === -1 || end <= start) return null
  try {
    const raw = notes.slice(start + HANDOVER_LOCKED_START.length, end).trim()
    const parsed = JSON.parse(raw) as HandoverLockedRecord
    return parsed && typeof parsed === "object" && parsed.lockedAt ? parsed : null
  } catch {
    return null
  }
}

export function isShiftHandoverLocked(notes?: string | null): boolean {
  return parseHandoverLockedNotes(notes) !== null
}

export function buildHandoverLockedTag(record: HandoverLockedRecord): string {
  return `${HANDOVER_LOCKED_START}${JSON.stringify(record)}${HANDOVER_LOCKED_END}`
}

export function stripHandoverLockedTag(notes?: string | null): string {
  if (!notes) return ""
  const start = notes.indexOf(HANDOVER_LOCKED_START)
  const end = notes.indexOf(HANDOVER_LOCKED_END)
  if (start === -1 || end === -1 || end <= start) return notes.trim()
  return `${notes.slice(0, start)} ${notes.slice(end + HANDOVER_LOCKED_END.length)}`
    .replace(/\s{2,}/g, " ")
    .trim()
}

export function mergeHandoverLockedIntoNotes(
  existingNotes: string | null | undefined,
  record: HandoverLockedRecord
): string {
  const cleaned = stripHandoverLockedTag(existingNotes)
  const tag = buildHandoverLockedTag(record)
  return cleaned ? `${cleaned}\n${tag}` : tag
}
