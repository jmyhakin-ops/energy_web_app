import { supabase, isSupabaseConfigured, getActiveDbSchema } from "@/lib/supabase"

export interface FuelReturnRecord {
  return_id: number
  return_code: string
  station_id: number | null
  pump_id: number | null
  nozzle_code: string
  fuel_type_id: number | null
  pump_shift_id: number | null
  attendant_id: number
  liters_returned: number
  price_per_liter: number
  amount_value: number
  reason: string
  returned_to_tank: boolean
  deduct_from_pos_cash: boolean
  notes: string | null
  return_time: string
  created_at: string
  pump_name?: string | null
  fuel_name?: string | null
  attendant_name?: string | null
}

export interface CreateFuelReturnInput {
  stationId: number | null
  pumpId: number | null
  nozzleCode?: string
  fuelTypeId?: number | null
  pumpShiftId?: number | null
  attendantId: number
  litersReturned: number
  pricePerLiter: number
  reason: string
  returnedToTank?: boolean
  deductFromPosCash?: boolean
  notes?: string | null
  returnTime?: string
}

const RTT_TAG_OPEN = "[RTT_EVENTS]"
const RTT_TAG_CLOSE = "[/RTT_EVENTS]"

function isMissingFuelReturnsError(err: unknown): boolean {
  const msg = String((err as { message?: string; details?: string; code?: string })?.message || err || "").toLowerCase()
  const code = String((err as { code?: string })?.code || "")
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    code === "404" ||
    (msg.includes("fuel_returns") && (msg.includes("does not exist") || msg.includes("could not find the table") || msg.includes("schema cache") || msg.includes("404")))
  )
}

export function buildFuelReturnsSql(schema?: string | null, includeGrants = true): string {
  const s = (schema || getActiveDbSchema() || "public").replace(/[^a-zA-Z0-9_]/g, "") || "public"
  const grantBlock = includeGrants
    ? `
GRANT USAGE ON SCHEMA "${s}" TO anon, authenticated, service_role;
GRANT ALL ON "${s}".fuel_returns TO anon, authenticated, service_role;
GRANT ALL ON SEQUENCE "${s}".fuel_returns_return_id_seq TO anon, authenticated, service_role;

ALTER TABLE "${s}".fuel_returns ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "allow_all_fuel_returns_${s}_policy" ON "${s}".fuel_returns;
CREATE POLICY "allow_all_fuel_returns_${s}_policy" ON "${s}".fuel_returns FOR ALL USING (true) WITH CHECK (true);`
    : ""

  return `-- ============================================================================
-- ALPHA ENERGY POS — RETURN FUEL TO TANK (RTT / PUMP TESTING / EXCESS FUELING)
-- Target Schema: "${s}"
-- ============================================================================
CREATE TABLE IF NOT EXISTS "${s}".fuel_returns (
  return_id SERIAL PRIMARY KEY,
  return_code VARCHAR(50) UNIQUE,
  station_id INTEGER REFERENCES "${s}".stations(station_id),
  pump_id INTEGER REFERENCES "${s}".pumps(pump_id),
  nozzle_code VARCHAR(10) DEFAULT 'A',
  fuel_type_id INTEGER REFERENCES "${s}".fuel_types(fuel_type_id),
  pump_shift_id INTEGER REFERENCES "${s}".pump_shifts(pump_shift_id) ON DELETE SET NULL,
  attendant_id INTEGER NOT NULL REFERENCES "${s}".users_new(user_id),
  liters_returned NUMERIC(12,3) NOT NULL DEFAULT 0,
  price_per_liter NUMERIC(10,2) NOT NULL DEFAULT 0,
  amount_value NUMERIC(12,2) NOT NULL DEFAULT 0,
  reason VARCHAR(60) NOT NULL DEFAULT 'pump_testing',
  returned_to_tank BOOLEAN NOT NULL DEFAULT true,
  deduct_from_pos_cash BOOLEAN NOT NULL DEFAULT false,
  notes TEXT,
  return_time TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_${s}_fuel_returns_shift ON "${s}".fuel_returns (pump_shift_id, return_time DESC);
CREATE INDEX IF NOT EXISTS idx_${s}_fuel_returns_attendant ON "${s}".fuel_returns (attendant_id, return_time DESC);${grantBlock}`
}

export function generateFuelReturnCode(): string {
  const now = new Date()
  const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`
  const rand = Math.floor(1000 + Math.random() * 9000)
  return `RTT-${ymd}-${rand}`
}

/**
 * Parse [RTT_EVENTS][...json array...][/RTT_EVENTS] embedded inside pump_shifts.handover_notes
 * when fuel_returns table is not yet provisioned in Postgres.
 */
export function parseRttEventsFromHandoverNotes(
  notes: string | null | undefined,
  shiftMeta?: { pump_shift_id?: number; pump_id?: number | null; station_id?: number | null; attendant_id?: number }
): FuelReturnRecord[] {
  if (!notes) return []
  const sIdx = notes.indexOf(RTT_TAG_OPEN)
  const eIdx = notes.indexOf(RTT_TAG_CLOSE)
  if (sIdx === -1 || eIdx <= sIdx) return []
  try {
    const raw = notes.slice(sIdx + RTT_TAG_OPEN.length, eIdx).trim()
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.map((item, idx) => {
      const liters = Number(item.liters_returned ?? item.litersReturned ?? 0)
      const price = Number(item.price_per_liter ?? item.pricePerLiter ?? 0)
      const amt = Number(item.amount_value ?? item.amountValue ?? Number((liters * price).toFixed(2)))
      return {
        return_id: Number(item.return_id ?? item.returnId ?? -(idx + 1)),
        return_code: String(item.return_code ?? item.returnCode ?? `RTT-SH${shiftMeta?.pump_shift_id || 0}-${idx + 1}`),
        station_id: (item.station_id ?? item.stationId ?? shiftMeta?.station_id ?? null) as number | null,
        pump_id: (item.pump_id ?? item.pumpId ?? shiftMeta?.pump_id ?? null) as number | null,
        nozzle_code: String(item.nozzle_code ?? item.nozzleCode ?? "A"),
        fuel_type_id: (item.fuel_type_id ?? item.fuelTypeId ?? null) as number | null,
        pump_shift_id: (item.pump_shift_id ?? item.pumpShiftId ?? shiftMeta?.pump_shift_id ?? null) as number | null,
        attendant_id: Number(item.attendant_id ?? item.attendantId ?? shiftMeta?.attendant_id ?? 0),
        liters_returned: liters,
        price_per_liter: price,
        amount_value: amt,
        reason: String(item.reason ?? "pump_testing"),
        returned_to_tank: item.returned_to_tank !== false && item.returnedToTank !== false,
        deduct_from_pos_cash: Boolean(item.deduct_from_pos_cash ?? item.deductFromPosCash ?? false),
        notes: (item.notes ?? null) as string | null,
        return_time: String(item.return_time ?? item.returnTime ?? new Date().toISOString()),
        created_at: String(item.created_at ?? item.createdAt ?? item.return_time ?? new Date().toISOString()),
        pump_name: (item.pump_name ?? item.pumpName ?? null) as string | null,
        fuel_name: (item.fuel_name ?? item.fuelName ?? null) as string | null,
      }
    })
  } catch {
    return []
  }
}

export function upsertRttEventsTagInNotes(existingNotes: string | null | undefined, events: FuelReturnRecord[]): string {
  const withoutTag = (existingNotes || "").replace(/\[RTT_EVENTS\][\s\S]*?\[\/RTT_EVENTS\]\s*/g, "").trim()
  if (events.length === 0) return withoutTag
  const compact = events.map((ev) => ({
    return_id: ev.return_id,
    return_code: ev.return_code,
    station_id: ev.station_id,
    pump_id: ev.pump_id,
    nozzle_code: ev.nozzle_code,
    fuel_type_id: ev.fuel_type_id,
    pump_shift_id: ev.pump_shift_id,
    attendant_id: ev.attendant_id,
    liters_returned: ev.liters_returned,
    price_per_liter: ev.price_per_liter,
    amount_value: ev.amount_value,
    reason: ev.reason,
    returned_to_tank: ev.returned_to_tank,
    deduct_from_pos_cash: ev.deduct_from_pos_cash,
    notes: ev.notes,
    return_time: ev.return_time,
    created_at: ev.created_at,
  }))
  const tag = `${RTT_TAG_OPEN}${JSON.stringify(compact)}${RTT_TAG_CLOSE}`
  return withoutTag ? `${tag}\n${withoutTag}` : tag
}

export async function fetchFuelReturns(options?: {
  stationId?: number | null
  attendantId?: number | null
  pumpShiftIds?: number[]
  limit?: number
}): Promise<FuelReturnRecord[]> {
  if (!isSupabaseConfigured() || !supabase) return []
  const dedup = new Map<string, FuelReturnRecord>()

  // 1. Primary native fuel_returns table (if provisioned)
  try {
    let q = supabase
      .from("fuel_returns")
      .select("*")
      .order("return_time", { ascending: false })
      .limit(options?.limit ?? 500)
    if (options?.stationId) q = q.eq("station_id", options.stationId)
    if (options?.attendantId) q = q.eq("attendant_id", options.attendantId)
    if (options?.pumpShiftIds && options.pumpShiftIds.length > 0) {
      q = q.in("pump_shift_id", options.pumpShiftIds)
    }
    const res = await q
    if (!res.error && res.data) {
      ;(res.data as FuelReturnRecord[]).forEach((row) => {
        dedup.set(row.return_code || `id-${row.return_id}`, row)
      })
    } else if (res.error && !isMissingFuelReturnsError(res.error)) {
      console.warn("fuel_returns query warning:", res.error.message)
    }
  } catch {
    // Table may not exist yet; continue cleanly with pump_shifts embedded logs
  }

  // 2. Also read [RTT_EVENTS] persisted on pump_shifts.handover_notes (live cross-device fallback)
  try {
    let sq = supabase
      .from("pump_shifts")
      .select("pump_shift_id, pump_id, station_id, attendant_id, handover_notes")
      .ilike("handover_notes", "%[RTT_EVENTS]%")
      .order("opening_time", { ascending: false })
      .limit(300)
    if (options?.stationId) sq = sq.eq("station_id", options.stationId)
    if (options?.attendantId) sq = sq.eq("attendant_id", options.attendantId)
    if (options?.pumpShiftIds && options.pumpShiftIds.length > 0) {
      sq = sq.in("pump_shift_id", options.pumpShiftIds)
    }
    const sRes = await sq
    if (!sRes.error && sRes.data) {
      ;(sRes.data as Array<{
        pump_shift_id: number
        pump_id: number | null
        station_id: number | null
        attendant_id: number
        handover_notes: string | null
      }>).forEach((sh) => {
        const events = parseRttEventsFromHandoverNotes(sh.handover_notes, sh)
        events.forEach((ev) => {
          const key = ev.return_code || `sh-${sh.pump_shift_id}-${ev.return_time}`
          if (!dedup.has(key)) dedup.set(key, ev)
        })
      })
    }
  } catch {
    // Ignore fallback query error
  }

  return Array.from(dedup.values()).sort(
    (a, b) => new Date(b.return_time || b.created_at).getTime() - new Date(a.return_time || a.created_at).getTime()
  )
}

export async function insertFuelReturn(input: CreateFuelReturnInput): Promise<FuelReturnRecord> {
  const nowIso = input.returnTime || new Date().toISOString()
  const liters = Number(Number(input.litersReturned || 0).toFixed(3))
  const price = Number(Number(input.pricePerLiter || 0).toFixed(4))
  const amountValue = Number((liters * price).toFixed(2))
  const payload = {
    return_code: generateFuelReturnCode(),
    station_id: input.stationId || null,
    pump_id: input.pumpId || null,
    nozzle_code: (input.nozzleCode || "A").toUpperCase(),
    fuel_type_id: input.fuelTypeId || null,
    pump_shift_id: input.pumpShiftId || null,
    attendant_id: input.attendantId,
    liters_returned: liters,
    price_per_liter: price,
    amount_value: amountValue,
    reason: input.reason || "pump_testing",
    returned_to_tank: input.returnedToTank !== false,
    deduct_from_pos_cash: Boolean(input.deductFromPosCash),
    notes: input.notes?.trim() || null,
    return_time: nowIso,
  }

  if (isSupabaseConfigured() && supabase) {
    const res = await supabase.from("fuel_returns").insert(payload).select("*").single()
    if (!res.error && res.data) return res.data as FuelReturnRecord
    if (res.error && !isMissingFuelReturnsError(res.error)) throw res.error

    // Fallback: persist inside active/latest pump_shift.handover_notes in DB
    let targetShiftId = input.pumpShiftId || null
    let existingNotes: string | null = null
    if (targetShiftId) {
      const shRes = await supabase
        .from("pump_shifts")
        .select("pump_shift_id, handover_notes")
        .eq("pump_shift_id", targetShiftId)
        .maybeSingle()
      existingNotes = (shRes.data as { handover_notes?: string | null } | null)?.handover_notes ?? null
    } else {
      const shRes = await supabase
        .from("pump_shifts")
        .select("pump_shift_id, handover_notes")
        .eq("attendant_id", input.attendantId)
        .order("is_closed", { ascending: true })
        .order("opening_time", { ascending: false })
        .limit(1)
        .maybeSingle()
      if (shRes.data) {
        targetShiftId = Number((shRes.data as { pump_shift_id: number }).pump_shift_id)
        existingNotes = (shRes.data as { handover_notes?: string | null }).handover_notes ?? null
      }
    }

    if (targetShiftId) {
      const prevEvents = parseRttEventsFromHandoverNotes(existingNotes, {
        pump_shift_id: targetShiftId,
        pump_id: input.pumpId,
        station_id: input.stationId,
        attendant_id: input.attendantId,
      })
      const created: FuelReturnRecord = {
        return_id: -Date.now(),
        ...payload,
        pump_shift_id: targetShiftId,
        created_at: nowIso,
      }
      const nextNotes = upsertRttEventsTagInNotes(existingNotes, [created, ...prevEvents])
      const upd = await supabase
        .from("pump_shifts")
        .update({ handover_notes: nextNotes })
        .eq("pump_shift_id", targetShiftId)
      if (!upd.error) return created
      throw upd.error
    }
  }

  return {
    return_id: -Date.now(),
    ...payload,
    created_at: nowIso,
  }
}
