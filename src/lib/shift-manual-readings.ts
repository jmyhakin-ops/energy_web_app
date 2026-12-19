import type { SupabaseClient } from "@supabase/supabase-js"
import {
  mergeDraftHandoverNotes,
  type NozzleSummaryLine,
  type ShiftDraftRecord,
} from "@/lib/shift-intelligence"

export interface ShiftNozzleReadingDbRow {
  pump_shift_id: number
  station_id: number | null
  pump_id: number
  nozzle_number: number
  nozzle_label: string
  line_key: string
  fuel_type_id: number | null
  fuel_name: string
  start_meter: number
  auto_stop_meter: number
  manual_stop_meter: number
  dispensed_liters: number
  auto_liters: number
  meter_variance_liters: number
  meter_variance_kes: number
  price_per_liter: number
  line_total: number
  status: "OK" | "VAR" | "N/A"
  is_split: boolean
  is_draft: boolean
  recorded_by: string | null
  recorded_at: string
  updated_at: string
}

export interface ExtendedPumpShiftAuditFields {
  total_auto_liters?: number
  meter_variance_liters?: number
  meter_variance_kes?: number
  rtt_liters?: number
  rtt_amount?: number
  lubes_total?: number
  gases_total?: number
  visa_total?: number
  cash_coins?: number
  cash_notes?: number
  time_out_label?: string | null
  checked_by?: string | null
  draft_saved_at?: string | null
}

function isMissingSchemaObjectError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false
  const msg = String(err.message || "").toLowerCase()
  return (
    err.code === "42P01" ||
    err.code === "42703" ||
    err.code === "PGRST204" ||
    err.code === "PGRST205" ||
    msg.includes("does not exist") ||
    msg.includes("schema cache") ||
    msg.includes("could not find the table") ||
    msg.includes("could not find the")
  )
}

export function buildNozzleReadingDbRows(params: {
  nozzleLines: NozzleSummaryLine[]
  stationId: number | null
  isDraft: boolean
  recordedBy: string | null
  recordedAt: string
}): ShiftNozzleReadingDbRow[] {
  const { nozzleLines, stationId, isDraft, recordedBy, recordedAt } = params
  return nozzleLines.map((nz, idx) => {
    const lineKey = nz.lineKey || `${nz.pumpShiftId}-n${nz.nozzleNumber || (idx % 2 === 0 ? 1 : 2)}`
    const startMeter = Number(nz.startMeter || 0)
    const manualStop = Number(nz.manualStopMeter ?? nz.stopMeter ?? 0)
    const autoLiters = Number(nz.autoStopLiters ?? nz.posLiters ?? 0)
    const autoStop = Number(nz.autoCloseMeter ?? Number((startMeter + autoLiters).toFixed(3)))
    const dispensedLiters = Number(nz.totalLiters || 0)
    const varLiters = Number((nz.meterVarianceLiters ?? Number((dispensedLiters - autoLiters).toFixed(3))).toFixed(3))
    const varKes = Number((nz.meterVarianceKes ?? Number((varLiters * (nz.pricePerLiter || 0)).toFixed(2))).toFixed(2))
    const status: "OK" | "VAR" | "N/A" =
      nz.meterStatus ||
      (startMeter === 0 && manualStop === 0 && autoLiters === 0
        ? "N/A"
        : Math.abs(varLiters) <= 0.1
          ? "OK"
          : "VAR")
    return {
      pump_shift_id: nz.pumpShiftId,
      station_id: stationId,
      pump_id: nz.pumpId,
      nozzle_number: nz.nozzleNumber || 1,
      nozzle_label: nz.nozzleLabel || (nz.nozzleNumber === 2 ? "Nozzle B" : "Nozzle A"),
      line_key: lineKey,
      fuel_type_id: nz.fuelTypeId ?? null,
      fuel_name: nz.fuelName || "Fuel",
      start_meter: startMeter,
      auto_stop_meter: autoStop,
      manual_stop_meter: manualStop,
      dispensed_liters: dispensedLiters,
      auto_liters: autoLiters,
      meter_variance_liters: varLiters,
      meter_variance_kes: varKes,
      price_per_liter: Number(nz.pricePerLiter || 0),
      line_total: Number(nz.totalAmount || 0),
      status,
      is_split: lineKey.includes("-split-"),
      is_draft: isDraft,
      recorded_by: recordedBy,
      recorded_at: recordedAt,
      updated_at: recordedAt,
    }
  })
}

/**
 * Save/upsert structured manual vs auto nozzle reading rows into `shift_nozzle_readings`.
 * Gracefully degrades without error if the optional migration table hasn't been created yet.
 */
export async function saveShiftNozzleReadingsToDb(
  client: SupabaseClient | null,
  rows: ShiftNozzleReadingDbRow[]
): Promise<{ savedToTable: boolean; tableMissing: boolean }> {
  if (!client || rows.length === 0) return { savedToTable: false, tableMissing: false }
  try {
    const { error } = await client
      .from("shift_nozzle_readings")
      .upsert(rows, { onConflict: "pump_shift_id,line_key" })
    if (error) {
      if (isMissingSchemaObjectError(error)) {
        return { savedToTable: false, tableMissing: true }
      }
      console.warn("shift_nozzle_readings upsert warning:", error.message)
      return { savedToTable: false, tableMissing: false }
    }
    return { savedToTable: true, tableMissing: false }
  } catch {
    return { savedToTable: false, tableMissing: false }
  }
}

/**
 * Load saved draft/final nozzle readings from `shift_nozzle_readings` when available.
 */
export async function fetchShiftNozzleReadingsFromDb(
  client: SupabaseClient | null,
  pumpShiftIds: number[]
): Promise<ShiftNozzleReadingDbRow[]> {
  if (!client || pumpShiftIds.length === 0) return []
  try {
    const { data, error } = await client
      .from("shift_nozzle_readings")
      .select("*")
      .in("pump_shift_id", pumpShiftIds)
      .order("nozzle_number", { ascending: true })
    if (error) {
      if (!isMissingSchemaObjectError(error)) {
        console.warn("shift_nozzle_readings fetch warning:", error.message)
      }
      return []
    }
    return (data || []) as ShiftNozzleReadingDbRow[]
  } catch {
    return []
  }
}

/**
 * Best-effort write of extended shift close/draft columns on `pump_shifts`.
 * Never throws when older schemas haven't run `add_shift_close_manual_readings.sql`.
 */
export async function saveExtendedPumpShiftFields(
  client: SupabaseClient | null,
  pumpShiftId: number,
  fields: ExtendedPumpShiftAuditFields
): Promise<boolean> {
  if (!client || !pumpShiftId) return false
  try {
    const { error } = await client.from("pump_shifts").update(fields).eq("pump_shift_id", pumpShiftId)
    if (error) {
      if (!isMissingSchemaObjectError(error)) {
        console.warn("Extended pump_shifts columns update warning:", error.message)
      }
      return false
    }
    return true
  } catch {
    return false
  }
}

/**
 * Persist an OPEN-shift Close Shift Draft (manual nozzle stops, splits, payments, RTT, dipstick, variance, remarks)
 * directly to Supabase WITHOUT closing the shift (`is_closed` remains `false` and `closing_reading` stays untouched).
 */
export async function persistShiftDraftToDb(params: {
  client: SupabaseClient | null
  targetShifts: Array<{ pump_shift_id: number; handover_notes?: string | null }>
  draftRecord: ShiftDraftRecord
  nozzleRows: ShiftNozzleReadingDbRow[]
  extendedFields: ExtendedPumpShiftAuditFields
}): Promise<{
  updatedShifts: Array<{ pump_shift_id: number; handover_notes: string }>
  savedNozzleTable: boolean
  savedExtendedCols: boolean
}> {
  const { client, targetShifts, draftRecord, nozzleRows, extendedFields } = params
  if (!client) throw new Error("Database connection is not configured")

  const updatedShifts: Array<{ pump_shift_id: number; handover_notes: string }> = []
  for (const sh of targetShifts) {
    const mergedNotes = mergeDraftHandoverNotes(sh.handover_notes, draftRecord)
    const { error } = await client
      .from("pump_shifts")
      .update({ handover_notes: mergedNotes })
      .eq("pump_shift_id", sh.pump_shift_id)
    if (error) throw error
    updatedShifts.push({ pump_shift_id: sh.pump_shift_id, handover_notes: mergedNotes })
  }

  const [nozzleRes, extUpdated] = await Promise.all([
    saveShiftNozzleReadingsToDb(client, nozzleRows),
    targetShifts[0]
      ? saveExtendedPumpShiftFields(client, targetShifts[0].pump_shift_id, extendedFields)
      : Promise.resolve(false),
  ])

  return {
    updatedShifts,
    savedNozzleTable: nozzleRes.savedToTable,
    savedExtendedCols: extUpdated,
  }
}
