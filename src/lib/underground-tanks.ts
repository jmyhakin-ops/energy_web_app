import { supabase, isSupabaseConfigured, getActiveDbSchema } from "@/lib/supabase"

export interface TankCalibrationPoint {
  dip_mm: number
  liters: number
}

export interface DipEngineeringMeta {
  dipMm?: number | null
  waterMm?: number | null
  waterLiters?: number | null
  netFuelLiters?: number | null
  temperatureC?: number | null
  epraVariancePct?: number | null
  epraAlert?: boolean
  waterAlert?: boolean
}

export interface UndergroundTank {
  tankId: number
  stationId: number
  tankCode: string
  tankName: string
  fuelTypeId: number | null
  fuelName?: string | null
  capacityLiters: number
  deadStockLiters?: number
  diameterMm?: number
  lengthMm?: number
  calibrationChart?: TankCalibrationPoint[]
  linkedPumpIds: number[]
  isActive: boolean
  notes?: string | null
  source?: "db" | "local"
}

export interface TankTagMeta {
  tankId: number
  tankCode?: string
  tankName?: string
  fuelTypeId?: number | null
}

export interface MinimalStationRef {
  station_id: number
  station_name: string
}

export interface MinimalPumpRef {
  pump_id: number
  pump_name: string
  station_id?: number | null
  fuel_type_id?: number | null
  is_active?: boolean
}

export interface MinimalFuelRef {
  fuel_type_id: number
  fuel_name: string
  fuel_code?: string | null
  price_per_liter?: number | null
  color_code?: string | null
}

export interface TankDipLike {
  dip_reading_id?: number
  station_id: number | null
  fuel_type_id: number | null
  reading_liters: number
  reading_type?: string | null
  notes?: string | null
  created_at?: string | null
  tank_id?: number | null
  dip_mm?: number | null
  water_mm?: number | null
  water_liters?: number | null
  net_fuel_liters?: number | null
  temperature_c?: number | null
  epra_variance_pct?: number | null
  epra_alert?: boolean | null
  water_alert?: boolean | null
}

export interface TankRefillLike {
  refill_id?: number
  station_id: number | null
  fuel_type_id: number | null
  pump_id?: number | null
  quantity_liters: number
  delivery_date?: string | null
  created_at?: string | null
  notes?: string | null
  tank_id?: number | null
}

export interface TankSaleLike {
  sale_id?: number
  station_id: number | null
  fuel_type_id?: number | null
  pump_id?: number | null
  liters_sold: number
  sale_time?: string | null
  created_at?: string | null
  transaction_status?: string | null
}

export interface TankStockSnapshot {
  tank: UndergroundTank
  linkedPumps: MinimalPumpRef[]
  anchorDip: TankDipLike | null
  anchorLiters: number
  refillsSinceAnchor: number
  salesSinceAnchor: number
  totalRefillsAllTime: number
  totalSalesAllTime: number
  currentBookLiters: number
  latestPhysicalDipLiters: number | null
  varianceLiters: number
  fillPercentage: number
}

const TANKS_STORAGE_PREFIX = "alpha_energy_underground_tanks_v1_"
const TANK_TAG_OPEN = "[TANK_META]"
const TANK_TAG_CLOSE = "[/TANK_META]"

function getTanksStorageKey(schema?: string | null): string {
  const clean = (schema || getActiveDbSchema() || "public").replace(/[^a-zA-Z0-9_]/g, "") || "public"
  return `${TANKS_STORAGE_PREFIX}${clean}`
}

export function isMissingTankTableError(err: unknown): boolean {
  const msg = String((err as { message?: string; details?: string; code?: string })?.message || err || "").toLowerCase()
  const code = String((err as { code?: string })?.code || "")
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    msg.includes("underground_tanks") && (msg.includes("does not exist") || msg.includes("could not find the table") || msg.includes("schema cache"))
  )
}

export function buildUndergroundTanksSql(schema = "stn_riva", includeGrants = true): string {
  const cleanSchema = (schema || "public").replace(/[^a-zA-Z0-9_]/g, "") || "public"
  const policyName = `allow_all_tanks_${cleanSchema}_policy`

  const grantBlock = includeGrants
    ? `
GRANT USAGE ON SCHEMA "${cleanSchema}" TO anon, authenticated, service_role;
GRANT ALL ON "${cleanSchema}".underground_tanks TO anon, authenticated, service_role;
GRANT ALL ON SEQUENCE "${cleanSchema}".underground_tanks_tank_id_seq TO anon, authenticated, service_role;

ALTER TABLE "${cleanSchema}".underground_tanks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "${policyName}" ON "${cleanSchema}".underground_tanks;
CREATE POLICY "${policyName}" ON "${cleanSchema}".underground_tanks FOR ALL USING (true) WITH CHECK (true);`
    : ""

  return `CREATE TABLE IF NOT EXISTS "${cleanSchema}".underground_tanks (
  tank_id SERIAL PRIMARY KEY,
  station_id INTEGER NOT NULL REFERENCES "${cleanSchema}".stations(station_id) ON DELETE CASCADE,
  tank_code VARCHAR(30) NOT NULL,
  tank_name VARCHAR(120) NOT NULL,
  fuel_type_id INTEGER REFERENCES "${cleanSchema}".fuel_types(fuel_type_id),
  capacity_liters NUMERIC(12,2) NOT NULL DEFAULT 20000,
  linked_pump_ids INTEGER[] NOT NULL DEFAULT '{}',
  is_active BOOLEAN NOT NULL DEFAULT true,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(station_id, tank_code)
);

ALTER TABLE "${cleanSchema}".pumps ADD COLUMN IF NOT EXISTS tank_id INTEGER REFERENCES "${cleanSchema}".underground_tanks(tank_id);
ALTER TABLE "${cleanSchema}".fuel_refills ADD COLUMN IF NOT EXISTS tank_id INTEGER REFERENCES "${cleanSchema}".underground_tanks(tank_id);
ALTER TABLE "${cleanSchema}".dip_readings ADD COLUMN IF NOT EXISTS tank_id INTEGER REFERENCES "${cleanSchema}".underground_tanks(tank_id);${grantBlock}`
}

export function parseTankTagFromNotes(notes?: string | null): TankTagMeta | null {
  if (!notes) return null
  const start = notes.indexOf(TANK_TAG_OPEN)
  const end = notes.indexOf(TANK_TAG_CLOSE)
  if (start === -1 || end === -1 || end <= start) return null
  try {
    const raw = notes.slice(start + TANK_TAG_OPEN.length, end).trim()
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === "object" && Number(parsed.tankId) > 0) {
      return {
        tankId: Number(parsed.tankId),
        tankCode: parsed.tankCode ? String(parsed.tankCode) : undefined,
        tankName: parsed.tankName ? String(parsed.tankName) : undefined,
        fuelTypeId: parsed.fuelTypeId != null ? Number(parsed.fuelTypeId) : null,
      }
    }
  } catch {
    return null
  }
  return null
}

export function stripTankTagFromNotes(notes?: string | null): string {
  if (!notes) return ""
  const start = notes.indexOf(TANK_TAG_OPEN)
  const end = notes.indexOf(TANK_TAG_CLOSE)
  if (start === -1 || end === -1 || end <= start) return notes.trim()
  const before = notes.slice(0, start)
  const after = notes.slice(end + TANK_TAG_CLOSE.length)
  return `${before} ${after}`.replace(/\s+/g, " ").trim()
}

export function appendTankTagToNotes(notes: string | null | undefined, tank: UndergroundTank): string {
  const cleanNotes = stripTankTagFromNotes(notes)
  const payload: TankTagMeta = {
    tankId: tank.tankId,
    tankCode: tank.tankCode,
    tankName: tank.tankName,
    fuelTypeId: tank.fuelTypeId,
  }
  const tag = `${TANK_TAG_OPEN}${JSON.stringify(payload)}${TANK_TAG_CLOSE}`
  return cleanNotes ? `${cleanNotes} ${tag}` : tag
}

const DIP_ENG_OPEN = "[DIP_ENG]"
const DIP_ENG_CLOSE = "[/DIP_ENG]"

export function parseDipEngineeringTag(notes?: string | null): DipEngineeringMeta | null {
  if (!notes) return null
  const start = notes.indexOf(DIP_ENG_OPEN)
  const end = notes.indexOf(DIP_ENG_CLOSE)
  if (start === -1 || end === -1 || end <= start) return null
  try {
    const parsed = JSON.parse(notes.slice(start + DIP_ENG_OPEN.length, end).trim())
    if (!parsed || typeof parsed !== "object") return null
    return {
      dipMm: parsed.dipMm != null ? Number(parsed.dipMm) : null,
      waterMm: parsed.waterMm != null ? Number(parsed.waterMm) : null,
      waterLiters: parsed.waterLiters != null ? Number(parsed.waterLiters) : null,
      netFuelLiters: parsed.netFuelLiters != null ? Number(parsed.netFuelLiters) : null,
      temperatureC: parsed.temperatureC != null ? Number(parsed.temperatureC) : null,
      epraVariancePct: parsed.epraVariancePct != null ? Number(parsed.epraVariancePct) : null,
      epraAlert: Boolean(parsed.epraAlert),
      waterAlert: Boolean(parsed.waterAlert),
    }
  } catch {
    return null
  }
}

export function stripDipEngineeringTag(notes?: string | null): string {
  if (!notes) return ""
  const start = notes.indexOf(DIP_ENG_OPEN)
  const end = notes.indexOf(DIP_ENG_CLOSE)
  if (start === -1 || end === -1 || end <= start) return notes.trim()
  return `${notes.slice(0, start)} ${notes.slice(end + DIP_ENG_CLOSE.length)}`.replace(/\s+/g, " ").trim()
}

export function appendDipEngineeringTag(notes: string | null | undefined, meta: DipEngineeringMeta): string {
  const clean = stripDipEngineeringTag(notes)
  const tag = `${DIP_ENG_OPEN}${JSON.stringify(meta)}${DIP_ENG_CLOSE}`
  return clean ? `${clean} ${tag}` : tag
}

function circularSegmentFraction(h: number, d: number): number {
  if (d <= 0) return 0
  const clamped = Math.max(0, Math.min(d, h))
  const r = d / 2
  const theta = Math.acos(Math.max(-1, Math.min(1, (r - clamped) / r)))
  const area = r * r * theta - (r - clamped) * Math.sqrt(Math.max(0, 2 * r * clamped - clamped * clamped))
  return Math.max(0, Math.min(1, area / (Math.PI * r * r)))
}

export function generateCylinderCalibrationChart(
  capacityLiters: number,
  diameterMm = 2200,
  stepCount = 22
): TankCalibrationPoint[] {
  const d = Math.max(400, diameterMm || 2200)
  const cap = Math.max(100, capacityLiters || 20000)
  const steps = Math.max(4, stepCount)
  const points: TankCalibrationPoint[] = []
  for (let i = 0; i <= steps; i++) {
    const mm = Math.round((d * i) / steps)
    const liters = Math.round(cap * circularSegmentFraction(mm, d) * 100) / 100
    points.push({ dip_mm: mm, liters })
  }
  return points
}

export function parseCalibrationChartCsv(raw: string): TankCalibrationPoint[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  const pts: TankCalibrationPoint[] = []
  for (const line of lines) {
    const parts = line.split(/[,\t;]+/).map((p) => Number(p.trim()))
    if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1]) && parts[0] >= 0 && parts[1] >= 0) {
      pts.push({ dip_mm: parts[0], liters: parts[1] })
    }
  }
  return pts.sort((a, b) => a.dip_mm - b.dip_mm)
}

export function interpolateLitersFromMm(dipMm: number, tank?: Partial<UndergroundTank> | null): number {
  if (!Number.isFinite(dipMm) || dipMm <= 0) return 0
  const chart = Array.isArray(tank?.calibrationChart)
    ? [...tank.calibrationChart].filter((p) => Number.isFinite(p.dip_mm) && Number.isFinite(p.liters)).sort((a, b) => a.dip_mm - b.dip_mm)
    : []
  if (chart.length >= 2) {
    if (dipMm <= chart[0].dip_mm) return chart[0].liters
    if (dipMm >= chart[chart.length - 1].dip_mm) return chart[chart.length - 1].liters
    for (let i = 1; i < chart.length; i++) {
      const p0 = chart[i - 1]
      const p1 = chart[i]
      if (dipMm <= p1.dip_mm && p1.dip_mm > p0.dip_mm) {
        const ratio = (dipMm - p0.dip_mm) / (p1.dip_mm - p0.dip_mm)
        return Math.round((p0.liters + ratio * (p1.liters - p0.liters)) * 100) / 100
      }
    }
  }
  const d = tank?.diameterMm && tank.diameterMm > 0 ? tank.diameterMm : 2200
  const cap = tank?.capacityLiters && tank.capacityLiters > 0 ? tank.capacityLiters : 20000
  return Math.round(cap * circularSegmentFraction(dipMm, d) * 100) / 100
}

export function interpolateMmFromLiters(liters: number, tank?: Partial<UndergroundTank> | null): number {
  if (!Number.isFinite(liters) || liters <= 0) return 0
  const d = tank?.diameterMm && tank.diameterMm > 0 ? tank.diameterMm : 2200
  const maxMm =
    Array.isArray(tank?.calibrationChart) && tank.calibrationChart.length >= 2
      ? Math.max(...tank.calibrationChart.map((p) => p.dip_mm))
      : d
  let lo = 0
  let hi = maxMm
  for (let i = 0; i < 28; i++) {
    const mid = (lo + hi) / 2
    if (interpolateLitersFromMm(mid, tank) < liters) lo = mid
    else hi = mid
  }
  return Math.round(((lo + hi) / 2) * 10) / 10
}

export interface EpraWetStockEvaluation {
  limitPct: number // PMS = 0.5%, AGO = 0.3%
  variancePct: number | null
  epraBreached: boolean
  waterAlert: boolean
  waterThresholdMm: number
}

export function evaluateEpraWetStockTolerance(params: {
  fuelName?: string | null
  expectedBookLiters?: number | null
  actualNetLiters: number
  waterMm?: number | null
  pmsLimitPct?: number
  agoLimitPct?: number
  waterThresholdMm?: number
}): EpraWetStockEvaluation {
  const name = (params.fuelName || "").toLowerCase()
  const isDiesel = name.includes("ago") || name.includes("diesel")
  const limitPct = isDiesel ? (params.agoLimitPct ?? 0.3) : (params.pmsLimitPct ?? 0.5)
  const waterThresholdMm = params.waterThresholdMm ?? 20
  const expected = params.expectedBookLiters ?? null
  let variancePct: number | null = null
  if (expected !== null && expected > 0) {
    variancePct = Math.round((((params.actualNetLiters - expected) / expected) * 100) * 1000) / 1000
  }
  const epraBreached = variancePct !== null && Math.abs(variancePct) > limitPct
  const waterAlert = (params.waterMm ?? 0) > waterThresholdMm
  return {
    limitPct,
    variancePct,
    epraBreached,
    waterAlert,
    waterThresholdMm,
  }
}

function readLocalTanks(schema?: string | null): UndergroundTank[] {
  if (typeof window === "undefined") return []
  try {
    const raw = window.localStorage.getItem(getTanksStorageKey(schema))
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((t) => t && typeof t === "object" && Number(t.tankId) > 0)
      .map((t) => ({
        tankId: Number(t.tankId),
        stationId: Number(t.stationId || 1),
        tankCode: String(t.tankCode || `TANK-${t.tankId}`),
        tankName: String(t.tankName || `Tank ${t.tankId}`),
        fuelTypeId: t.fuelTypeId != null ? Number(t.fuelTypeId) : null,
        fuelName: t.fuelName ? String(t.fuelName) : null,
        capacityLiters: Number(t.capacityLiters || 20000),
        deadStockLiters: t.deadStockLiters != null ? Number(t.deadStockLiters) : 0,
        diameterMm: t.diameterMm != null ? Number(t.diameterMm) : 2200,
        lengthMm: t.lengthMm != null ? Number(t.lengthMm) : 5300,
        calibrationChart: Array.isArray(t.calibrationChart) ? t.calibrationChart : [],
        linkedPumpIds: Array.isArray(t.linkedPumpIds)
          ? t.linkedPumpIds.map((p: unknown) => Number(p)).filter((p: number) => p > 0)
          : [],
        isActive: t.isActive !== false,
        notes: t.notes ? String(t.notes) : null,
        source: "local",
      }))
  } catch {
    return []
  }
}

export function writeLocalTanks(tanks: UndergroundTank[], schema?: string | null): void {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(getTanksStorageKey(schema), JSON.stringify(tanks))
  } catch {
    // Ignore storage quota issues
  }
}

function normalizeDbTankRow(row: Record<string, unknown>, fuelTypes: MinimalFuelRef[]): UndergroundTank {
  const fuelId = row.fuel_type_id != null ? Number(row.fuel_type_id) : null
  const fuel = fuelTypes.find((f) => f.fuel_type_id === fuelId)
  const rawLinked = row.linked_pump_ids
  const linkedPumpIds = Array.isArray(rawLinked)
    ? rawLinked.map((id) => Number(id)).filter((n) => Number.isFinite(n) && n > 0)
    : []
  const rawChart = row.calibration_chart
  const calibrationChart: TankCalibrationPoint[] = Array.isArray(rawChart)
    ? rawChart
        .filter((pt) => pt && typeof pt === "object")
        .map((pt) => ({
          dip_mm: Number((pt as Record<string, unknown>).dip_mm ?? 0),
          liters: Number((pt as Record<string, unknown>).liters ?? 0),
        }))
        .sort((a, b) => a.dip_mm - b.dip_mm)
    : []
  return {
    tankId: Number(row.tank_id),
    stationId: Number(row.station_id || 1),
    tankCode: String(row.tank_code || `TANK-${row.tank_id}`),
    tankName: String(row.tank_name || `Tank ${row.tank_id}`),
    fuelTypeId: fuelId,
    fuelName: fuel?.fuel_name || null,
    capacityLiters: Number(row.capacity_liters || 20000),
    deadStockLiters: row.dead_stock_liters != null ? Number(row.dead_stock_liters) : 0,
    diameterMm: row.diameter_mm != null ? Number(row.diameter_mm) : 2200,
    lengthMm: row.length_mm != null ? Number(row.length_mm) : 5300,
    calibrationChart,
    linkedPumpIds,
    isActive: row.is_active !== false,
    notes: row.notes ? String(row.notes) : null,
    source: "db",
  }
}

function isPetrolFuel(fuel?: MinimalFuelRef | null): boolean {
  const label = `${fuel?.fuel_name || ""} ${fuel?.fuel_code || ""}`.toLowerCase()
  return label.includes("pms") || label.includes("petrol") || label.includes("super")
}

function isDieselFuel(fuel?: MinimalFuelRef | null): boolean {
  const label = `${fuel?.fuel_name || ""} ${fuel?.fuel_code || ""}`.toLowerCase()
  return label.includes("ago") || label.includes("diesel")
}

function extractTrailingNumber(name: string): number {
  const match = name.match(/(\d+)\s*$/)
  return match ? Number(match[1]) : 999
}

/**
 * Builds the standard 4 Underground Tanks diagram preset for a station:
 * 1) Tank 1 PMS 1 -> Super Petrol Pump 1 & Pump 2
 * 2) Tank 2 PMS 2 -> Super Petrol Pump 3
 * 3) Tank 3 AGO 1 -> Diesel Pump 1
 * 4) Tank 4 AGO 2 -> Diesel Pump 2
 */
export function buildFourTankPresetForStation(
  stationId: number,
  pumps: MinimalPumpRef[],
  fuelTypes: MinimalFuelRef[],
  existingTanks: UndergroundTank[] = []
): UndergroundTank[] {
  const pmsFuel = fuelTypes.find((f) => isPetrolFuel(f)) || fuelTypes[0] || null
  const agoFuel = fuelTypes.find((f) => isDieselFuel(f)) || fuelTypes[1] || fuelTypes[0] || null

  const stationPumps = pumps
    .filter((p) => (p.station_id == null || p.station_id === stationId) && p.is_active !== false)
    .slice()
    .sort((a, b) => {
      const nDiff = extractTrailingNumber(a.pump_name) - extractTrailingNumber(b.pump_name)
      return nDiff !== 0 ? nDiff : a.pump_id - b.pump_id
    })

  const pmsPumps = stationPumps.filter((p) => {
    const f = fuelTypes.find((ft) => ft.fuel_type_id === p.fuel_type_id)
    if (f) return isPetrolFuel(f)
    const n = p.pump_name.toLowerCase()
    return n.includes("petrol") || n.includes("pms") || n.includes("super")
  })

  const agoPumps = stationPumps.filter((p) => {
    const f = fuelTypes.find((ft) => ft.fuel_type_id === p.fuel_type_id)
    if (f) return isDieselFuel(f)
    const n = p.pump_name.toLowerCase()
    return n.includes("diesel") || n.includes("ago")
  })

  // Fallback for legacy un-typed stations named Pump 1, Pump 2, Pump 3...
  const effectivePmsPumps = pmsPumps.length > 0 ? pmsPumps : stationPumps.slice(0, 3)
  const effectiveAgoPumps = agoPumps.length > 0 ? agoPumps : []

  const maxExistingId = existingTanks.reduce((max, t) => Math.max(max, t.tankId), 0)
  const nextIdStart = maxExistingId + 1

  const otherStationTanks = existingTanks.filter((t) => t.stationId !== stationId)
  const existingForStation = existingTanks.filter((t) => t.stationId === stationId)

  const resolveOrId = (code: string, offset: number): number => {
    const found = existingForStation.find((t) => t.tankCode.toUpperCase() === code.toUpperCase())
    return found ? found.tankId : nextIdStart + offset
  }

  const presetForStation: UndergroundTank[] = [
    {
      tankId: resolveOrId("TANK-1", 0),
      stationId,
      tankCode: "TANK-1",
      tankName: "Tank 1 PMS 1",
      fuelTypeId: pmsFuel?.fuel_type_id ?? null,
      fuelName: pmsFuel?.fuel_name || "Super Petrol",
      capacityLiters: 20000,
      linkedPumpIds: effectivePmsPumps.slice(0, 2).map((p) => p.pump_id),
      isActive: true,
      notes: "Feeds Super Petrol Pump 1 & Pump 2 (2 nozzles each)",
      source: "local",
    },
    {
      tankId: resolveOrId("TANK-2", 1),
      stationId,
      tankCode: "TANK-2",
      tankName: "Tank 2 PMS 2",
      fuelTypeId: pmsFuel?.fuel_type_id ?? null,
      fuelName: pmsFuel?.fuel_name || "Super Petrol",
      capacityLiters: 20000,
      linkedPumpIds: effectivePmsPumps.slice(2, 3).map((p) => p.pump_id),
      isActive: true,
      notes: "Feeds Super Petrol Pump 3 (2 nozzles)",
      source: "local",
    },
    {
      tankId: resolveOrId("TANK-3", 2),
      stationId,
      tankCode: "TANK-3",
      tankName: "Tank 3 AGO 1",
      fuelTypeId: agoFuel?.fuel_type_id ?? null,
      fuelName: agoFuel?.fuel_name || "Diesel",
      capacityLiters: 20000,
      linkedPumpIds: effectiveAgoPumps.slice(0, 1).map((p) => p.pump_id),
      isActive: true,
      notes: "Feeds Diesel Pump 1 (2 nozzles)",
      source: "local",
    },
    {
      tankId: resolveOrId("TANK-4", 3),
      stationId,
      tankCode: "TANK-4",
      tankName: "Tank 4 AGO 2",
      fuelTypeId: agoFuel?.fuel_type_id ?? null,
      fuelName: agoFuel?.fuel_name || "Diesel",
      capacityLiters: 20000,
      linkedPumpIds: effectiveAgoPumps.slice(1, 2).map((p) => p.pump_id),
      isActive: true,
      notes: "Feeds Diesel Pump 2 (2 nozzles)",
      source: "local",
    },
  ]

  return [...otherStationTanks, ...presetForStation].sort((a, b) => a.tankId - b.tankId)
}

export async function loadUndergroundTanks(params: {
  stations: MinimalStationRef[]
  pumps: MinimalPumpRef[]
  fuelTypes: MinimalFuelRef[]
}): Promise<{ tanks: UndergroundTank[]; dbTableReady: boolean }> {
  const { stations, pumps, fuelTypes } = params
  let dbTableReady = false
  let resolvedTanks: UndergroundTank[] = []

  if (isSupabaseConfigured() && supabase) {
    try {
      const { data, error } = await supabase
        .from("underground_tanks")
        .select("*")
        .order("tank_id", { ascending: true })

      if (!error && Array.isArray(data)) {
        dbTableReady = true
        resolvedTanks = data.map((row) => normalizeDbTankRow(row as Record<string, unknown>, fuelTypes))
        writeLocalTanks(resolvedTanks)
      } else if (error && !isMissingTankTableError(error)) {
        console.warn("underground_tanks query note:", error.message)
      }
    } catch {
      // Fallback cleanly to local registry
    }
  }

  if (resolvedTanks.length === 0) {
    resolvedTanks = readLocalTanks()
  }

  // Enrich fuelName if missing
  resolvedTanks = resolvedTanks.map((tank) => {
    const fuel = fuelTypes.find((f) => f.fuel_type_id === tank.fuelTypeId)
    return {
      ...tank,
      fuelName: fuel?.fuel_name || tank.fuelName || "Fuel",
    }
  })

  // Auto-seed clean 4-tank layout locally if zero tanks exist yet for a station
  if (resolvedTanks.length === 0 && stations.length > 0 && fuelTypes.length > 0) {
    let seeded: UndergroundTank[] = []
    for (const st of stations) {
      seeded = buildFourTankPresetForStation(st.station_id, pumps, fuelTypes, seeded)
    }
    writeLocalTanks(seeded)
    resolvedTanks = seeded
  }

  return { tanks: resolvedTanks, dbTableReady }
}

export async function upsertUndergroundTank(
  draft: Omit<UndergroundTank, "tankId" | "source"> & { tankId?: number },
  currentTanks: UndergroundTank[],
  fuelTypes: MinimalFuelRef[],
  dbTableReady: boolean
): Promise<{ tanks: UndergroundTank[]; saved: UndergroundTank; syncedToDb: boolean }> {
  const fuel = fuelTypes.find((f) => f.fuel_type_id === draft.fuelTypeId)
  // Ensure each pump is linked to at most ONE tank (remove from any other tank in same station)
  const cleanPumps = Array.from(new Set(draft.linkedPumpIds.filter((id) => id > 0)))

  let savedTank: UndergroundTank = {
    tankId: draft.tankId && draft.tankId > 0 ? draft.tankId : currentTanks.reduce((m, t) => Math.max(m, t.tankId), 0) + 1,
    stationId: draft.stationId,
    tankCode: draft.tankCode.trim() || `TANK-${currentTanks.length + 1}`,
    tankName: draft.tankName.trim() || "Underground Tank",
    fuelTypeId: draft.fuelTypeId,
    fuelName: fuel?.fuel_name || draft.fuelName || "Fuel",
    capacityLiters: Number(draft.capacityLiters || 20000),
    deadStockLiters: Number(draft.deadStockLiters || 0),
    diameterMm: Number(draft.diameterMm || 2200),
    lengthMm: Number(draft.lengthMm || 5300),
    calibrationChart:
      Array.isArray(draft.calibrationChart) && draft.calibrationChart.length >= 2
        ? draft.calibrationChart
        : generateCylinderCalibrationChart(Number(draft.capacityLiters || 20000), Number(draft.diameterMm || 2200)),
    linkedPumpIds: cleanPumps,
    isActive: draft.isActive !== false,
    notes: draft.notes || null,
    source: dbTableReady ? "db" : "local",
  }

  let syncedToDb = false
  if (dbTableReady && isSupabaseConfigured() && supabase) {
    try {
      const payloadWithEngineering = {
        station_id: savedTank.stationId,
        tank_code: savedTank.tankCode,
        tank_name: savedTank.tankName,
        fuel_type_id: savedTank.fuelTypeId,
        capacity_liters: savedTank.capacityLiters,
        dead_stock_liters: savedTank.deadStockLiters ?? 0,
        diameter_mm: savedTank.diameterMm ?? 2200,
        length_mm: savedTank.lengthMm ?? 5300,
        calibration_chart: savedTank.calibrationChart ?? [],
        linked_pump_ids: savedTank.linkedPumpIds,
        is_active: savedTank.isActive,
        notes: savedTank.notes,
        updated_at: new Date().toISOString(),
      }
      const basePayload = {
        station_id: savedTank.stationId,
        tank_code: savedTank.tankCode,
        tank_name: savedTank.tankName,
        fuel_type_id: savedTank.fuelTypeId,
        capacity_liters: savedTank.capacityLiters,
        linked_pump_ids: savedTank.linkedPumpIds,
        is_active: savedTank.isActive,
        notes: savedTank.notes,
        updated_at: new Date().toISOString(),
      }
      if (draft.tankId && draft.tankId > 0) {
        let res = await supabase
          .from("underground_tanks")
          .update(payloadWithEngineering)
          .eq("tank_id", draft.tankId)
          .select("*")
          .single()
        if (res.error) {
          res = await supabase
            .from("underground_tanks")
            .update(basePayload)
            .eq("tank_id", draft.tankId)
            .select("*")
            .single()
        }
        if (!res.error && res.data) {
          savedTank = {
            ...normalizeDbTankRow(res.data as Record<string, unknown>, fuelTypes),
            calibrationChart: savedTank.calibrationChart,
            diameterMm: savedTank.diameterMm,
            lengthMm: savedTank.lengthMm,
            deadStockLiters: savedTank.deadStockLiters,
          }
          syncedToDb = true
        }
      } else {
        let res = await supabase
          .from("underground_tanks")
          .upsert(payloadWithEngineering, { onConflict: "station_id,tank_code" })
          .select("*")
          .single()
        if (res.error) {
          res = await supabase
            .from("underground_tanks")
            .upsert(basePayload, { onConflict: "station_id,tank_code" })
            .select("*")
            .single()
        }
        if (!res.error && res.data) {
          savedTank = {
            ...normalizeDbTankRow(res.data as Record<string, unknown>, fuelTypes),
            calibrationChart: savedTank.calibrationChart,
            diameterMm: savedTank.diameterMm,
            lengthMm: savedTank.lengthMm,
            deadStockLiters: savedTank.deadStockLiters,
          }
          syncedToDb = true
        }
      }

      // Sync normalized strapping points into `tank_calibration_charts` when table exists
      if (syncedToDb && savedTank.tankId > 0 && savedTank.calibrationChart && savedTank.calibrationChart.length > 0) {
        await supabase.from("tank_calibration_charts").upsert(
          savedTank.calibrationChart.map((pt) => ({
            tank_id: savedTank.tankId,
            dip_mm: pt.dip_mm,
            liters: pt.liters,
          })),
          { onConflict: "tank_id,dip_mm" }
        )
      }

      // Also keep pumps.tank_id column synced when DB supports it
      if (syncedToDb && savedTank.linkedPumpIds.length > 0) {
        await supabase
          .from("pumps")
          .update({ tank_id: savedTank.tankId })
          .in("pump_id", savedTank.linkedPumpIds)
      }
    } catch {
      // Keep local update if DB sync fails
    }
  }

  const nextTanks = currentTanks
    .filter((t) => t.tankId !== savedTank.tankId)
    .map((t) =>
      t.stationId === savedTank.stationId
        ? {
            ...t,
            linkedPumpIds: t.linkedPumpIds.filter((pid) => !savedTank.linkedPumpIds.includes(pid)),
          }
        : t
    )

  nextTanks.push(savedTank)
  nextTanks.sort((a, b) => a.tankId - b.tankId)

  // If DB is ready, persist deduplicated linked_pump_ids back to sibling tanks that changed
  if (syncedToDb && isSupabaseConfigured() && supabase) {
    for (const sibling of nextTanks) {
      if (sibling.tankId !== savedTank.tankId && sibling.stationId === savedTank.stationId) {
        const prev = currentTanks.find((c) => c.tankId === sibling.tankId)
        if (prev && prev.linkedPumpIds.length !== sibling.linkedPumpIds.length) {
          await supabase
            .from("underground_tanks")
            .update({ linked_pump_ids: sibling.linkedPumpIds, updated_at: new Date().toISOString() })
            .eq("tank_id", sibling.tankId)
        }
      }
    }
  }

  writeLocalTanks(nextTanks)
  return { tanks: nextTanks, saved: savedTank, syncedToDb }
}

export async function removeUndergroundTank(
  tankId: number,
  currentTanks: UndergroundTank[],
  dbTableReady: boolean
): Promise<UndergroundTank[]> {
  if (dbTableReady && isSupabaseConfigured() && supabase) {
    try {
      await supabase.from("pumps").update({ tank_id: null }).eq("tank_id", tankId)
      await supabase.from("underground_tanks").delete().eq("tank_id", tankId)
    } catch {
      // Ignore optional DB error
    }
  }
  const next = currentTanks.filter((t) => t.tankId !== tankId)
  writeLocalTanks(next)
  return next
}

/**
 * Resolves the Underground Tank connected to a given pump_id (or falls back gracefully by station+fuel if unlinked).
 */
export function resolveTankForPump(
  tanks: UndergroundTank[],
  pumpId: number | null | undefined,
  stationId?: number | null,
  fuelTypeId?: number | null
): UndergroundTank | null {
  if (pumpId && pumpId > 0) {
    const direct = tanks.find((t) => t.isActive && t.linkedPumpIds.includes(pumpId))
    if (direct) return direct
  }
  if (stationId != null && fuelTypeId != null) {
    const sameStationFuel = tanks.filter(
      (t) => t.isActive && t.stationId === stationId && t.fuelTypeId === fuelTypeId
    )
    if (sameStationFuel.length === 1) return sameStationFuel[0]
  }
  return null
}

/**
 * Resolves which Underground Tank a dip reading belongs to.
 */
export function resolveTankForDip(
  dip: TankDipLike,
  tanks: UndergroundTank[],
  pumps: MinimalPumpRef[]
): UndergroundTank | null {
  if (dip.tank_id && dip.tank_id > 0) {
    const byCol = tanks.find((t) => t.tankId === dip.tank_id)
    if (byCol) return byCol
  }
  const tag = parseTankTagFromNotes(dip.notes)
  if (tag) {
    const byId = tanks.find((t) => t.tankId === tag.tankId)
    if (byId) return byId
    if (tag.tankCode) {
      const byCode = tanks.find(
        (t) =>
          t.stationId === (dip.station_id ?? t.stationId) &&
          t.tankCode.toLowerCase() === tag.tankCode!.toLowerCase()
      )
      if (byCode) return byCode
    }
  }
  // Check notes mention of tank name or code (e.g. "Tank 1 PMS 1")
  const notesLower = (dip.notes || "").toLowerCase()
  if (notesLower) {
    const byName = tanks.find(
      (t) =>
        (dip.station_id == null || t.stationId === dip.station_id) &&
        (notesLower.includes(t.tankName.toLowerCase()) || notesLower.includes(t.tankCode.toLowerCase()))
    )
    if (byName) return byName
  }
  // Legacy fallback: only auto-map if there is exactly ONE tank of that station+fuel_type_id
  // OR if notes came from a shift dip mentioning a linked pump
  for (const t of tanks) {
    if (dip.station_id != null && t.stationId !== dip.station_id) continue
    if (t.linkedPumpIds.some((pid) => {
      const p = pumps.find((px) => px.pump_id === pid)
      return p && notesLower.includes(p.pump_name.toLowerCase())
    })) {
      return t
    }
  }
  const candidates = tanks.filter(
    (t) =>
      (dip.station_id == null || t.stationId === dip.station_id) &&
      t.fuelTypeId === dip.fuel_type_id
  )
  return candidates.length === 1 ? candidates[0] : candidates[0] || null
}

/**
 * Resolves which Underground Tank a fuel refill delivery belongs to.
 */
export function resolveTankForRefill(
  refill: TankRefillLike,
  tanks: UndergroundTank[]
): UndergroundTank | null {
  if (refill.tank_id && refill.tank_id > 0) {
    const byCol = tanks.find((t) => t.tankId === refill.tank_id)
    if (byCol) return byCol
  }
  const tag = parseTankTagFromNotes(refill.notes)
  if (tag) {
    const byId = tanks.find((t) => t.tankId === tag.tankId)
    if (byId) return byId
  }
  if (refill.pump_id && refill.pump_id > 0) {
    const byPump = tanks.find((t) => t.linkedPumpIds.includes(refill.pump_id!))
    if (byPump) return byPump
  }
  const notesLower = (refill.notes || "").toLowerCase()
  if (notesLower) {
    const byName = tanks.find(
      (t) =>
        (refill.station_id == null || t.stationId === refill.station_id) &&
        (notesLower.includes(t.tankName.toLowerCase()) || notesLower.includes(t.tankCode.toLowerCase()))
    )
    if (byName) return byName
  }
  const candidates = tanks.filter(
    (t) =>
      (refill.station_id == null || t.stationId === refill.station_id) &&
      t.fuelTypeId === refill.fuel_type_id
  )
  return candidates[0] || null
}

/**
 * Computes exact live stock balance for a single Underground Tank:
 * Anchor Dip on THIS tank + Refills delivered into THIS tank - Completed Sales from Pumps linked to THIS tank.
 */
export function computeTankStockSnapshot(params: {
  tank: UndergroundTank
  pumps: MinimalPumpRef[]
  allTanks: UndergroundTank[]
  dips: TankDipLike[]
  refills: TankRefillLike[]
  sales: TankSaleLike[]
  asOfTimeMs?: number
}): TankStockSnapshot {
  const { tank, pumps, allTanks, dips, refills, sales } = params
  const asOfMs = params.asOfTimeMs ?? Date.now()
  const linkedPumps = pumps.filter((p) => tank.linkedPumpIds.includes(p.pump_id))
  const linkedPumpSet = new Set(tank.linkedPumpIds)
  const sameGradeTanksAtStation = allTanks.filter(
    (t) => t.stationId === tank.stationId && t.fuelTypeId === tank.fuelTypeId
  )
  const isOnlyTankOfGrade = sameGradeTanksAtStation.length <= 1

  const tankDips = dips
    .filter((d) => {
      const ts = d.created_at ? new Date(d.created_at).getTime() : 0
      if (ts > asOfMs) return false
      const resolved = resolveTankForDip(d, allTanks, pumps)
      return resolved?.tankId === tank.tankId
    })
    .sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime())

  const anchorDip = tankDips[0] || null
  const anchorMs = anchorDip?.created_at ? new Date(anchorDip.created_at).getTime() : 0
  const anchorLiters = Number(anchorDip?.reading_liters || 0)

  const tankRefills = refills.filter((r) => {
    const resolved = resolveTankForRefill(r, allTanks)
    return resolved?.tankId === tank.tankId
  })

  const totalRefillsAllTime = tankRefills.reduce((sum, r) => sum + Number(r.quantity_liters || 0), 0)
  const refillsSinceAnchor = tankRefills
    .filter((r) => {
      const ts = new Date(r.delivery_date || r.created_at || 0).getTime()
      return ts > anchorMs && ts <= asOfMs
    })
    .reduce((sum, r) => sum + Number(r.quantity_liters || 0), 0)

  const validSales = sales.filter((s) => {
    if (String(s.transaction_status || "").toUpperCase() === "FAILED") return false
    if (s.station_id != null && s.station_id !== tank.stationId) return false
    if (s.pump_id && linkedPumpSet.has(s.pump_id)) return true
    // If a sale has no pump_id or unmapped pump_id, only fall back by fuel_type_id if this is the ONLY tank of that grade at the station
    if (isOnlyTankOfGrade && s.fuel_type_id === tank.fuelTypeId) {
      const resolvedByPump = s.pump_id ? resolveTankForPump(allTanks, s.pump_id, s.station_id, s.fuel_type_id) : null
      return !resolvedByPump || resolvedByPump.tankId === tank.tankId
    }
    return false
  })

  const totalSalesAllTime = validSales.reduce((sum, s) => sum + Number(s.liters_sold || 0), 0)
  const salesSinceAnchor = validSales
    .filter((s) => {
      const ts = new Date(s.sale_time || s.created_at || 0).getTime()
      return ts > anchorMs && ts <= asOfMs
    })
    .reduce((sum, s) => sum + Number(s.liters_sold || 0), 0)

  const rawBook = anchorDip
    ? anchorLiters + refillsSinceAnchor - salesSinceAnchor
    : totalRefillsAllTime - totalSalesAllTime
  const currentBookLiters = Math.max(0, Math.round(rawBook * 100) / 100)

  const latestPhysicalDipLiters = anchorDip ? Number(anchorDip.reading_liters || 0) : null
  const varianceLiters =
    latestPhysicalDipLiters != null ? Math.round((latestPhysicalDipLiters - currentBookLiters) * 100) / 100 : 0
  const fillPercentage =
    tank.capacityLiters > 0 ? Math.min(100, Math.max(0, (currentBookLiters / tank.capacityLiters) * 100)) : 0

  return {
    tank,
    linkedPumps,
    anchorDip,
    anchorLiters,
    refillsSinceAnchor: Math.round(refillsSinceAnchor * 100) / 100,
    salesSinceAnchor: Math.round(salesSinceAnchor * 100) / 100,
    totalRefillsAllTime: Math.round(totalRefillsAllTime * 100) / 100,
    totalSalesAllTime: Math.round(totalSalesAllTime * 100) / 100,
    currentBookLiters,
    latestPhysicalDipLiters,
    varianceLiters,
    fillPercentage,
  }
}
