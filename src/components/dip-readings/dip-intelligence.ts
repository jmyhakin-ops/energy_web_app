import {
  computeStartShiftBaseline,
  type ClosedShiftBaselineSource,
  type DipReadingRow,
  type TankRefillRow,
  type TankSaleRow,
} from "@/lib/shift-intelligence"
import {
  UndergroundTank,
  evaluateEpraWetStockTolerance,
  parseDipEngineeringTag,
  resolveTankForDip,
  resolveTankForRefill,
  resolveTankForPump,
  stripDipEngineeringTag,
  stripTankTagFromNotes,
} from "@/lib/underground-tanks"
import { exactDecimalDiff } from "@/lib/utils"

// ==================== DOMAIN INTERFACES ====================

export interface DipStation {
  station_id: number
  station_name: string
  station_code?: string | null
  is_active?: boolean
}

export interface DipFuelType {
  fuel_type_id: number
  fuel_name: string
  color_code: string
  price_per_liter: number
  is_active?: boolean
}

export interface DipFuelPriceRow {
  fuel_type: string
  price: number
  effective_date: string
  station_id?: number | null
}

export interface DipPumpRow {
  pump_id: number
  pump_name: string
  station_id: number
  fuel_type_id: number | null
  is_active: boolean
}

export interface DipUserRow {
  user_id: number
  full_name: string
  username: string
}

export interface DipRefillRow extends TankRefillRow {
  refill_id: number
  refill_code?: string | null
  supplier_name?: string | null
  cost_per_liter?: number | null
  total_cost?: number | null
}

export interface DipRawRow {
  dip_reading_id: number
  station_id: number
  fuel_type_id: number
  reading_liters: number
  reading_type: string | null
  recorded_by: number | null
  notes: string | null
  created_at: string
  tank_id?: number | null
  dip_mm?: number | null
  water_mm?: number | null
  water_liters?: number | null
  net_fuel_liters?: number | null
  temperature_c?: number | null
  epra_variance_pct?: number | null
  epra_alert?: boolean | null
  water_alert?: boolean | null
  station?: { station_name: string; station_code?: string | null } | null
  fuel_type?: { fuel_name: string; color_code: string; price_per_liter?: number } | null
}

export type DipHealthStatus = "ok" | "warning" | "alert" | "baseline"
export type DipNormalizedType = "manual" | "delivery" | "shift_open" | "shift_close" | "adjustment"

export interface DipAuditTagData {
  autoExpected: number
  physical: number
  diff: number
}

export interface EnrichedDipRecord {
  dip_reading_id: number
  station_id: number
  fuel_type_id: number
  stationName: string
  stationCode: string
  fuelName: string
  colorCode: string
  reading_liters: number
  reading_type: string
  normalizedType: DipNormalizedType
  recorded_by: number | null
  recordedByName: string
  notes: string | null
  cleanNotes: string
  created_at: string
  livePricePerLiter: number
  valuationKes: number
  auditMeta: DipAuditTagData | null
  expectedBookBeforeDip: number | null
  refillsInPeriod: number
  salesInPeriod: number
  varianceLiters: number | null
  varianceKes: number | null
  varianceStatus: DipHealthStatus
  tankId?: number | null
  tankCode?: string | null
  tankName?: string | null
  tankKey?: string
  dipMm?: number | null
  waterMm?: number | null
  waterLiters?: number | null
  netFuelLiters?: number | null
  temperatureC?: number | null
  epraLimitPct?: number
  epraVariancePct?: number | null
  epraBreached?: boolean
  waterAlert?: boolean
}

export interface TankDipSummary {
  key: string
  tankId?: number | null
  tankCode?: string | null
  tankName?: string | null
  linkedPumpNames?: string[]
  stationId: number
  stationName: string
  stationCode: string
  fuelTypeId: number
  fuelName: string
  colorCode: string
  liveSellPrice: number
  dipAnchorLiters: number
  dipAnchorLabel: string
  dipAnchorDate: string | null
  latestDipLiters: number
  latestDipDate: string | null
  latestDipType: string | null
  refillsSinceAnchor: number
  salesSinceAnchor: number
  currentBookStock: number
  stockValueKes: number
  capacityLiters: number
  fillPct: number
  lastCalibrationDiffLiters: number | null
  lastCalibrationDiffKes: number | null
  calibrationStatus: DipHealthStatus
  linkedPumpsCount: number
  openShiftsCount: number
  latestRefillCode: string | null
  latestRefillLiters: number
  dailyAvgBurnLiters: number
  daysCoverEst: number | null
  healthTier: "healthy" | "low" | "critical"
  recentDipsSeries: number[]
  latestDipMm?: number | null
  latestWaterMm?: number | null
  epraBreached?: boolean
  waterAlert?: boolean
}

export interface DailyDipChartPoint {
  dateKey: string
  label: string
  avgDipLiters: number
  latestDipLiters: number
  dipCount: number
  refillsLiters: number
  salesLiters: number
  netVarianceLiters: number
  absVarianceLiters: number
}

// ==================== BADGES & PARSERS ====================

export const DIP_TYPE_META: Record<
  DipNormalizedType,
  { label: string; shortLabel: string; badgeCls: string; dotColor: string }
> = {
  manual: {
    label: "Manual Tank Dip",
    shortLabel: "Manual Check",
    badgeCls: "bg-blue-50 text-blue-700 border-blue-200",
    dotColor: "#2563eb",
  },
  delivery: {
    label: "Post-Delivery Dip",
    shortLabel: "Delivery",
    badgeCls: "bg-teal-50 text-teal-700 border-teal-200",
    dotColor: "#0d9488",
  },
  shift_open: {
    label: "Shift Open Baseline",
    shortLabel: "Shift Open",
    badgeCls: "bg-indigo-50 text-indigo-700 border-indigo-200",
    dotColor: "#4f46e5",
  },
  shift_close: {
    label: "Shift Close Calibration",
    shortLabel: "Shift Close",
    badgeCls: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dotColor: "#059669",
  },
  adjustment: {
    label: "Stock / Evap Audit",
    shortLabel: "Adjustment",
    badgeCls: "bg-amber-50 text-amber-800 border-amber-200",
    dotColor: "#d97706",
  },
}

export const VARIANCE_STATUS_STYLES: Record<
  DipHealthStatus,
  { label: string; badgeCls: string; textCls: string; rowCls: string }
> = {
  ok: {
    label: "Exact / Calibrated",
    badgeCls: "bg-emerald-50 text-emerald-700 border-emerald-200",
    textCls: "text-emerald-700",
    rowCls: "hover:bg-blue-50/35",
  },
  warning: {
    label: "Minor Drift",
    badgeCls: "bg-amber-50 text-amber-800 border-amber-200",
    textCls: "text-amber-700",
    rowCls: "bg-amber-50/20 hover:bg-amber-50/45",
  },
  alert: {
    label: "Variance Alert",
    badgeCls: "bg-rose-50 text-rose-700 border-rose-200",
    textCls: "text-rose-700",
    rowCls: "bg-rose-50/25 hover:bg-rose-50/50",
  },
  baseline: {
    label: "Initial Baseline",
    badgeCls: "bg-slate-100 text-slate-600 border-slate-200",
    textCls: "text-slate-600",
    rowCls: "hover:bg-slate-50/70",
  },
}

export function normalizeDipType(raw?: string | null): DipNormalizedType {
  const s = (raw || "manual").trim().toLowerCase()
  if (s.includes("deliv") || s.includes("refill")) return "delivery"
  if (s.includes("open")) return "shift_open"
  if (s.includes("close") || s.includes("shift")) return "shift_close"
  if (s.includes("adjust") || s.includes("evap")) return "adjustment"
  return "manual"
}

export function getDipVarianceStatus(varianceLiters: number | null): DipHealthStatus {
  if (varianceLiters === null || !Number.isFinite(varianceLiters)) return "baseline"
  const abs = Math.abs(varianceLiters)
  if (abs <= 10) return "ok"
  if (abs <= 35) return "warning"
  return "alert"
}

export function parseAuditDipTag(notes?: string | null): DipAuditTagData | null {
  if (!notes) return null
  const m = notes.match(/\[AUDIT_DIP\s+Auto=([+-]?[\d.]+)L\s+Phys=([+-]?[\d.]+)L\s+Diff=([+-]?[\d.]+)L\]/i)
  if (!m) return null
  const autoExpected = parseFloat(m[1])
  const physical = parseFloat(m[2])
  const diff = parseFloat(m[3])
  if (!Number.isFinite(autoExpected) || !Number.isFinite(physical) || !Number.isFinite(diff)) return null
  return { autoExpected, physical, diff }
}

export function stripAuditDipTags(notes?: string | null): string {
  if (!notes) return ""
  return stripDipEngineeringTag(
    stripTankTagFromNotes(
      notes
        .replace(/\[AUDIT_DIP[^\]]*\]\s*/gi, "")
        .replace(/\[OPEN_AUDIT\][\s\S]*?\[\/OPEN_AUDIT\]\s*/gi, "")
        .replace(/\[CLOSE_AUDIT\][\s\S]*?\[\/CLOSE_AUDIT\]\s*/gi, "")
    )
  ).trim()
}

export function resolveLiveFuelPrice(
  stationId: number,
  fuelType: DipFuelType | undefined,
  fuelPrices: DipFuelPriceRow[]
): number {
  if (!fuelType) return 0
  const nameLower = fuelType.fuel_name.trim().toLowerCase()
  const sorted = [...fuelPrices].sort(
    (a, b) => new Date(b.effective_date).getTime() - new Date(a.effective_date).getTime()
  )
  const stationOverride = sorted.find(
    (fp) => fp.station_id === stationId && fp.fuel_type?.trim().toLowerCase() === nameLower
  )
  if (stationOverride && Number(stationOverride.price) > 0) return Number(stationOverride.price)

  const globalOverride = sorted.find(
    (fp) => !fp.station_id && fp.fuel_type?.trim().toLowerCase() === nameLower
  )
  if (globalOverride && Number(globalOverride.price) > 0) return Number(globalOverride.price)

  return Number(fuelType.price_per_liter || 0)
}

function resolveSaleLiters(s: TankSaleRow, fallbackPrice: number): number {
  if (s.liters_sold && Number(s.liters_sold) > 0) return Number(s.liters_sold)
  const amt = Number(s.amount || s.total_amount || 0)
  const rate = Number(s.price_per_liter || fallbackPrice || 0)
  return amt > 0 && rate > 0 ? amt / rate : 0
}

// ==================== CORE LIVE DB ENRICHMENT ENGINE ====================

export function buildEnrichedDipRecords(params: {
  dipReadings: DipRawRow[]
  stations: DipStation[]
  fuelTypes: DipFuelType[]
  fuelPrices: DipFuelPriceRow[]
  refills: DipRefillRow[]
  sales: TankSaleRow[]
  users: DipUserRow[]
  undergroundTanks?: UndergroundTank[]
  pumps?: DipPumpRow[]
}): EnrichedDipRecord[] {
  const {
    dipReadings,
    stations,
    fuelTypes,
    fuelPrices,
    refills,
    sales,
    users,
    undergroundTanks = [],
    pumps = [],
  } = params

  const stationMap = new Map(stations.map((s) => [s.station_id, s]))
  const fuelMap = new Map(fuelTypes.map((f) => [f.fuel_type_id, f]))
  const userMap = new Map(users.map((u) => [u.user_id, u.full_name || u.username]))

  // Group dip readings by resolved Underground Tank (or station-fuel fallback) ascending
  const groupedAsc = new Map<string, DipRawRow[]>()
  for (const row of dipReadings) {
    const resolvedTank =
      undergroundTanks.length > 0
        ? resolveTankForDip(
            {
              dip_reading_id: row.dip_reading_id,
              station_id: row.station_id,
              fuel_type_id: row.fuel_type_id,
              reading_liters: row.reading_liters,
              reading_type: row.reading_type,
              notes: row.notes,
              created_at: row.created_at,
            },
            undergroundTanks,
            pumps
          )
        : null
    const key = resolvedTank ? `tank-${resolvedTank.tankId}` : `${row.station_id}-${row.fuel_type_id}`
    const list = groupedAsc.get(key) || []
    list.push(row)
    groupedAsc.set(key, list)
  }
  for (const list of groupedAsc.values()) {
    list.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
  }

  const validSales = sales.filter((s) => {
    const st = (s.transaction_status || "").toUpperCase()
    return st !== "PENDING" && st !== "CANCELLED" && st !== "FAILED"
  })

  const enriched: EnrichedDipRecord[] = []

  for (const [groupKey, list] of groupedAsc.entries()) {
    const groupTank = groupKey.startsWith("tank-")
      ? undergroundTanks.find((t) => `tank-${t.tankId}` === groupKey) || null
      : null
    const groupPumpSet = groupTank ? new Set(groupTank.linkedPumpIds) : null
    const sameGradeTanks = groupTank
      ? undergroundTanks.filter(
          (t) => t.stationId === groupTank.stationId && t.fuelTypeId === groupTank.fuelTypeId
        )
      : []
    const isOnlyTankOfGrade = sameGradeTanks.length <= 1

    for (let idx = 0; idx < list.length; idx++) {
      const row = list[idx]
      const prevRow = idx > 0 ? list[idx - 1] : null
      const st = stationMap.get(row.station_id)
      const ft = fuelMap.get(row.fuel_type_id)
      const fallbackRate = ft?.price_per_liter || row.fuel_type?.price_per_liter || 0
      const livePrice = resolveLiveFuelPrice(row.station_id, ft, fuelPrices) || fallbackRate

      const prevMs = prevRow ? new Date(prevRow.created_at).getTime() : 0
      const curMs = new Date(row.created_at).getTime()

      const refillsInPeriod = prevRow
        ? refills
            .filter((r) => {
              if (groupTank) {
                const rt = resolveTankForRefill(r, undergroundTanks)
                if (rt?.tankId !== groupTank.tankId) return false
              } else if (r.station_id !== row.station_id || r.fuel_type_id !== row.fuel_type_id) {
                return false
              }
              const rMs = new Date(r.delivery_date || r.created_at || 0).getTime()
              return rMs > prevMs && rMs <= curMs
            })
            .reduce((sum, r) => sum + Number(r.quantity_liters || 0), 0)
        : 0

      const salesInPeriod = prevRow
        ? validSales
            .filter((s) => {
              if (groupTank && groupPumpSet) {
                if (s.station_id !== groupTank.stationId) return false
                const matchPump = s.pump_id ? groupPumpSet.has(s.pump_id) : false
                if (!matchPump && !(isOnlyTankOfGrade && !s.pump_id && s.fuel_type_id === groupTank.fuelTypeId)) {
                  return false
                }
              } else if (s.station_id !== row.station_id || s.fuel_type_id !== row.fuel_type_id) {
                return false
              }
              const sMs = new Date(s.created_at).getTime()
              return sMs > prevMs && sMs <= curMs
            })
            .reduce((sum, s) => sum + resolveSaleLiters(s, livePrice), 0)
        : 0

      const auditMeta = parseAuditDipTag(row.notes)
      let expectedBookBeforeDip: number | null = null
      let varianceLiters: number | null = null

      if (auditMeta) {
        expectedBookBeforeDip = Number(auditMeta.autoExpected.toFixed(2))
        varianceLiters = Number(auditMeta.diff.toFixed(2))
      } else if (prevRow) {
        const expected = Math.max(0, Number(prevRow.reading_liters || 0) + refillsInPeriod - salesInPeriod)
        expectedBookBeforeDip = Number(expected.toFixed(2))
        varianceLiters = exactDecimalDiff(Number(row.reading_liters || 0), expectedBookBeforeDip)
      }

      const normType = normalizeDipType(row.reading_type)
      const recordedByName =
        (row.recorded_by && userMap.get(row.recorded_by)) ||
        (normType === "shift_close"
          ? "Shift Close Sync"
          : normType === "delivery"
          ? "Tanker Delivery"
          : "Station Console")

      const readingLiters = Number(row.reading_liters || 0)
      const varianceKes = varianceLiters !== null && livePrice > 0 ? varianceLiters * livePrice : null
      const engTag = parseDipEngineeringTag(row.notes)
      const dipMm = row.dip_mm ?? engTag?.dipMm ?? null
      const waterMm = row.water_mm ?? engTag?.waterMm ?? null
      const waterLiters = row.water_liters ?? engTag?.waterLiters ?? null
      const netFuelLiters = row.net_fuel_liters ?? engTag?.netFuelLiters ?? readingLiters
      const temperatureC = row.temperature_c ?? engTag?.temperatureC ?? null
      const fuelDisplayName = row.fuel_type?.fuel_name || ft?.fuel_name || `Fuel #${row.fuel_type_id}`
      const epraEval = evaluateEpraWetStockTolerance({
        fuelName: fuelDisplayName,
        expectedBookLiters: expectedBookBeforeDip,
        actualNetLiters: netFuelLiters,
        waterMm,
      })
      const baseStatus = getDipVarianceStatus(varianceLiters)
      const finalStatus: DipHealthStatus =
        epraEval.epraBreached || epraEval.waterAlert || row.epra_alert || row.water_alert
          ? "alert"
          : baseStatus

      enriched.push({
        dip_reading_id: row.dip_reading_id,
        station_id: row.station_id,
        fuel_type_id: row.fuel_type_id,
        stationName: row.station?.station_name || st?.station_name || `Station #${row.station_id}`,
        stationCode: row.station?.station_code || st?.station_code || "",
        fuelName: fuelDisplayName,
        colorCode: row.fuel_type?.color_code || ft?.color_code || "#059669",
        reading_liters: readingLiters,
        reading_type: row.reading_type || "manual",
        normalizedType: normType,
        recorded_by: row.recorded_by,
        recordedByName,
        notes: row.notes,
        cleanNotes: stripAuditDipTags(row.notes),
        created_at: row.created_at,
        livePricePerLiter: livePrice,
        valuationKes: readingLiters * livePrice,
        auditMeta,
        expectedBookBeforeDip,
        refillsInPeriod: Number(refillsInPeriod.toFixed(2)),
        salesInPeriod: Number(salesInPeriod.toFixed(2)),
        varianceLiters,
        varianceKes,
        varianceStatus: finalStatus,
        tankId: groupTank?.tankId ?? null,
        tankCode: groupTank?.tankCode ?? null,
        tankName: groupTank?.tankName ?? null,
        tankKey: groupKey,
        dipMm,
        waterMm,
        waterLiters,
        netFuelLiters,
        temperatureC,
        epraLimitPct: epraEval.limitPct,
        epraVariancePct: row.epra_variance_pct ?? epraEval.variancePct,
        epraBreached: Boolean(row.epra_alert || engTag?.epraAlert || epraEval.epraBreached),
        waterAlert: Boolean(row.water_alert || engTag?.waterAlert || epraEval.waterAlert),
      })
    }
  }

  return enriched.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
}

export function buildLiveTankSummaries(params: {
  stations: DipStation[]
  fuelTypes: DipFuelType[]
  fuelPrices: DipFuelPriceRow[]
  pumps: DipPumpRow[]
  pumpShifts: ClosedShiftBaselineSource[]
  dipReadings: DipRawRow[]
  enrichedDips: EnrichedDipRecord[]
  refills: DipRefillRow[]
  sales: TankSaleRow[]
  undergroundTanks?: UndergroundTank[]
}): TankDipSummary[] {
  const {
    stations,
    fuelTypes,
    fuelPrices,
    pumps,
    pumpShifts,
    dipReadings,
    enrichedDips,
    refills,
    sales,
    undergroundTanks = [],
  } = params

  const nowMs = Date.now()
  const sevenDaysAgoMs = nowMs - 7 * 24 * 60 * 60 * 1000
  const validSales = sales.filter((s) => {
    const st = (s.transaction_status || "").toUpperCase()
    return st !== "PENDING" && st !== "CANCELLED" && st !== "FAILED"
  })

  const dipRowsAsBaseline: DipReadingRow[] = dipReadings.map((d) => ({
    dip_reading_id: d.dip_reading_id,
    station_id: d.station_id,
    fuel_type_id: d.fuel_type_id,
    reading_liters: Number(d.reading_liters || 0),
    reading_type: d.reading_type,
    created_at: d.created_at,
    notes: d.notes,
  }))

  const summaries: TankDipSummary[] = []

  // When physical Underground Tanks are configured (e.g. Tank 1 PMS 1, Tank 2 PMS 2, Tank 3 AGO 1, Tank 4 AGO 2),
  // render & calculate EACH underground tank independently instead of collapsing same-grade tanks together.
  if (undergroundTanks.length > 0) {
    for (const ut of undergroundTanks.filter((t) => t.isActive)) {
      const station = stations.find((s) => s.station_id === ut.stationId)
      const fuel = fuelTypes.find((f) => f.fuel_type_id === ut.fuelTypeId)
      if (!station || !fuel) continue

      const tankPumpSet = new Set(ut.linkedPumpIds)
      const tankPumps = pumps.filter((p) => tankPumpSet.has(p.pump_id))
      const liveSellPrice = resolveLiveFuelPrice(station.station_id, fuel, fuelPrices)
      const anchorPumpId = tankPumps[0]?.pump_id || 0

      const baseline = computeStartShiftBaseline({
        stationId: station.station_id,
        pumpId: anchorPumpId,
        fuelTypeId: fuel.fuel_type_id,
        exactFuelPrice: liveSellPrice,
        pumpShifts,
        dipReadings: dipRowsAsBaseline,
        refills,
        sales: validSales,
        tank: ut,
        allTanks: undergroundTanks,
        pumps,
      })

      const tankDips = enrichedDips.filter((d) => d.tankId === ut.tankId)
      const openShiftsCount = pumpShifts.filter(
        (s) => !s.is_closed && s.station_id === station.station_id && tankPumpSet.has(s.pump_id)
      ).length

      const latestDip = tankDips[0] || null
      const currentBookStock = baseline.autoOpeningDipLiters
      const capacityLiters = Math.max(
        10000,
        ut.capacityLiters || 20000,
        Math.ceil(Math.max(baseline.dipAnchorLiters + baseline.refillsSinceAnchor, currentBookStock) / 5000) * 5000
      )
      const fillPct = Math.min(100, Math.max(0, (currentBookStock / capacityLiters) * 100))

      const sameGradeCount = undergroundTanks.filter(
        (t) => t.stationId === ut.stationId && t.fuelTypeId === ut.fuelTypeId
      ).length

      const recentBurnLiters = validSales
        .filter((s) => {
          if (s.station_id !== station.station_id) return false
          if (new Date(s.created_at).getTime() < sevenDaysAgoMs) return false
          if (s.pump_id && tankPumpSet.has(s.pump_id)) return true
          if (sameGradeCount <= 1 && !s.pump_id && s.fuel_type_id === fuel.fuel_type_id) return true
          if (s.pump_id) {
            const rt = resolveTankForPump(undergroundTanks, s.pump_id, s.station_id, s.fuel_type_id)
            return rt?.tankId === ut.tankId
          }
          return false
        })
        .reduce((sum, s) => sum + resolveSaleLiters(s, liveSellPrice), 0)

      const dailyAvgBurnLiters = recentBurnLiters > 0 ? recentBurnLiters / 7 : 0
      const daysCoverEst =
        dailyAvgBurnLiters > 0 && currentBookStock > 0
          ? Number((currentBookStock / dailyAvgBurnLiters).toFixed(1))
          : null

      const healthTier: "healthy" | "low" | "critical" =
        currentBookStock < 1500 || fillPct < 12
          ? "critical"
          : currentBookStock < 3500 || fillPct < 25
          ? "low"
          : "healthy"

      const recentDipsSeries = [...tankDips].slice(0, 10).reverse().map((d) => d.reading_liters)

      summaries.push({
        key: `tank-${ut.tankId}`,
        tankId: ut.tankId,
        tankCode: ut.tankCode,
        tankName: ut.tankName,
        linkedPumpNames: tankPumps.map((p) => p.pump_name),
        stationId: station.station_id,
        stationName: station.station_name,
        stationCode: station.station_code || "",
        fuelTypeId: fuel.fuel_type_id,
        fuelName: fuel.fuel_name,
        colorCode: fuel.color_code || "#059669",
        liveSellPrice,
        dipAnchorLiters: baseline.dipAnchorLiters,
        dipAnchorLabel: baseline.dipAnchorLabel,
        dipAnchorDate: latestDip?.created_at || null,
        latestDipLiters: latestDip?.reading_liters || 0,
        latestDipDate: latestDip?.created_at || null,
        latestDipType: latestDip?.reading_type || null,
        refillsSinceAnchor: baseline.refillsSinceAnchor,
        salesSinceAnchor: baseline.salesSinceAnchor,
        currentBookStock,
        stockValueKes: currentBookStock * liveSellPrice,
        capacityLiters,
        fillPct,
        lastCalibrationDiffLiters: latestDip?.varianceLiters ?? null,
        lastCalibrationDiffKes: latestDip?.varianceKes ?? null,
        calibrationStatus: latestDip?.varianceStatus ?? "baseline",
        linkedPumpsCount: tankPumps.length,
        openShiftsCount,
        latestRefillCode: baseline.latestRefillCode,
        latestRefillLiters: baseline.latestRefillLiters,
        dailyAvgBurnLiters: Number(dailyAvgBurnLiters.toFixed(1)),
        daysCoverEst,
        healthTier,
        recentDipsSeries,
        latestDipMm: latestDip?.dipMm ?? null,
        latestWaterMm: latestDip?.waterMm ?? null,
        epraBreached: latestDip?.epraBreached ?? false,
        waterAlert: latestDip?.waterAlert ?? false,
      })
    }

    return summaries.sort((a, b) => (a.tankId || 0) - (b.tankId || 0))
  }

  for (const station of stations) {
    for (const fuel of fuelTypes) {
      const tankPumps = pumps.filter(
        (p) => p.station_id === station.station_id && p.fuel_type_id === fuel.fuel_type_id
      )
      const tankDips = enrichedDips.filter(
        (d) => d.station_id === station.station_id && d.fuel_type_id === fuel.fuel_type_id
      )
      const hasRefill = refills.some(
        (r) => r.station_id === station.station_id && r.fuel_type_id === fuel.fuel_type_id
      )
      const hasSale = validSales.some(
        (s) => s.station_id === station.station_id && s.fuel_type_id === fuel.fuel_type_id
      )

      if (tankDips.length === 0 && tankPumps.length === 0 && !hasRefill && !hasSale) {
        continue
      }

      const liveSellPrice = resolveLiveFuelPrice(station.station_id, fuel, fuelPrices)
      const anchorPumpId = tankPumps[0]?.pump_id || 0

      const baseline = computeStartShiftBaseline({
        stationId: station.station_id,
        pumpId: anchorPumpId,
        fuelTypeId: fuel.fuel_type_id,
        exactFuelPrice: liveSellPrice,
        pumpShifts,
        dipReadings: dipRowsAsBaseline,
        refills,
        sales: validSales,
      })

      const openShiftsCount = pumpShifts.filter(
        (s) =>
          !s.is_closed &&
          s.station_id === station.station_id &&
          (tankPumps.some((p) => p.pump_id === s.pump_id) ||
            s.pump?.fuel_type_id === fuel.fuel_type_id ||
            s.pump?.fuel_type?.fuel_type_id === fuel.fuel_type_id)
      ).length

      const latestDip = tankDips[0] || null
      const maxObservedDip = tankDips.reduce((m, d) => Math.max(m, d.reading_liters), 0)
      const currentBookStock = baseline.autoOpeningDipLiters
      const capacityLiters = Math.max(
        10000,
        Math.ceil(Math.max(maxObservedDip, baseline.dipAnchorLiters + baseline.refillsSinceAnchor, currentBookStock) / 5000) * 5000
      )
      const fillPct = Math.min(100, Math.max(0, (currentBookStock / capacityLiters) * 100))

      // Calculate 7-day average burn rate for days-of-cover estimation (real DB sales)
      const recentBurnLiters = validSales
        .filter(
          (s) =>
            s.station_id === station.station_id &&
            s.fuel_type_id === fuel.fuel_type_id &&
            new Date(s.created_at).getTime() >= sevenDaysAgoMs
        )
        .reduce((sum, s) => sum + resolveSaleLiters(s, liveSellPrice), 0)

      const dailyAvgBurnLiters = recentBurnLiters > 0 ? recentBurnLiters / 7 : 0
      const daysCoverEst =
        dailyAvgBurnLiters > 0 && currentBookStock > 0
          ? Number((currentBookStock / dailyAvgBurnLiters).toFixed(1))
          : null

      const healthTier: "healthy" | "low" | "critical" =
        currentBookStock < 1500 || fillPct < 12
          ? "critical"
          : currentBookStock < 3500 || fillPct < 25
          ? "low"
          : "healthy"

      const recentDipsSeries = [...tankDips]
        .slice(0, 10)
        .reverse()
        .map((d) => d.reading_liters)

      summaries.push({
        key: `${station.station_id}-${fuel.fuel_type_id}`,
        stationId: station.station_id,
        stationName: station.station_name,
        stationCode: station.station_code || "",
        fuelTypeId: fuel.fuel_type_id,
        fuelName: fuel.fuel_name,
        colorCode: fuel.color_code || "#059669",
        liveSellPrice,
        dipAnchorLiters: baseline.dipAnchorLiters,
        dipAnchorLabel: baseline.dipAnchorLabel,
        dipAnchorDate: latestDip?.created_at || null,
        latestDipLiters: latestDip?.reading_liters || 0,
        latestDipDate: latestDip?.created_at || null,
        latestDipType: latestDip?.reading_type || null,
        refillsSinceAnchor: baseline.refillsSinceAnchor,
        salesSinceAnchor: baseline.salesSinceAnchor,
        currentBookStock,
        stockValueKes: currentBookStock * liveSellPrice,
        capacityLiters,
        fillPct,
        lastCalibrationDiffLiters: latestDip?.varianceLiters ?? null,
        lastCalibrationDiffKes: latestDip?.varianceKes ?? null,
        calibrationStatus: latestDip?.varianceStatus ?? "baseline",
        linkedPumpsCount: tankPumps.length,
        openShiftsCount,
        latestRefillCode: baseline.latestRefillCode,
        latestRefillLiters: baseline.latestRefillLiters,
        dailyAvgBurnLiters: Number(dailyAvgBurnLiters.toFixed(1)),
        daysCoverEst,
        healthTier,
        recentDipsSeries,
        latestDipMm: latestDip?.dipMm ?? null,
        latestWaterMm: latestDip?.waterMm ?? null,
        epraBreached: latestDip?.epraBreached ?? false,
        waterAlert: latestDip?.waterAlert ?? false,
      })
    }
  }

  return summaries.sort((a, b) => a.stationName.localeCompare(b.stationName) || a.fuelName.localeCompare(b.fuelName))
}

export function buildDailyDipChartSeries(params: {
  dips: EnrichedDipRecord[]
  refills: DipRefillRow[]
  sales: TankSaleRow[]
  daysLimit?: number
}): DailyDipChartPoint[] {
  const { dips, refills, sales, daysLimit = 14 } = params
  const map = new Map<
    string,
    {
      dateKey: string
      label: string
      dipSum: number
      dipCount: number
      latestDipLiters: number
      latestMs: number
      refillsLiters: number
      salesLiters: number
      netVarianceLiters: number
      absVarianceLiters: number
    }
  >()

  const getBucket = (iso: string) => {
    const dt = new Date(iso)
    const dateKey = dt.toISOString().slice(0, 10)
    let entry = map.get(dateKey)
    if (!entry) {
      entry = {
        dateKey,
        label: dt.toLocaleDateString("en-KE", { month: "short", day: "numeric" }),
        dipSum: 0,
        dipCount: 0,
        latestDipLiters: 0,
        latestMs: 0,
        refillsLiters: 0,
        salesLiters: 0,
        netVarianceLiters: 0,
        absVarianceLiters: 0,
      }
      map.set(dateKey, entry)
    }
    return entry
  }

  for (const d of dips) {
    if (!d.created_at) continue
    const b = getBucket(d.created_at)
    const ms = new Date(d.created_at).getTime()
    b.dipSum += d.reading_liters
    b.dipCount += 1
    if (ms >= b.latestMs) {
      b.latestMs = ms
      b.latestDipLiters = d.reading_liters
    }
    if (d.varianceLiters !== null) {
      b.netVarianceLiters += d.varianceLiters
      b.absVarianceLiters += Math.abs(d.varianceLiters)
    }
  }

  for (const r of refills) {
    const dStr = r.delivery_date || r.created_at
    if (!dStr) continue
    const b = getBucket(dStr)
    b.refillsLiters += Number(r.quantity_liters || 0)
  }

  for (const s of sales) {
    const st = (s.transaction_status || "").toUpperCase()
    if (st === "PENDING" || st === "CANCELLED" || st === "FAILED") continue
    if (!s.created_at) continue
    const b = getBucket(s.created_at)
    b.salesLiters += resolveSaleLiters(s, 0)
  }

  return Array.from(map.values())
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
    .slice(-daysLimit)
    .map((b) => ({
      dateKey: b.dateKey,
      label: b.label,
      avgDipLiters: b.dipCount > 0 ? Math.round(b.dipSum / b.dipCount) : 0,
      latestDipLiters: Math.round(b.latestDipLiters),
      dipCount: b.dipCount,
      refillsLiters: Math.round(b.refillsLiters),
      salesLiters: Math.round(b.salesLiters),
      netVarianceLiters: Number(b.netVarianceLiters.toFixed(2)),
      absVarianceLiters: Number(b.absVarianceLiters.toFixed(2)),
    }))
}
