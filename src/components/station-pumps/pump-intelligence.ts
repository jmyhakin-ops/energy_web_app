"use client"

export interface StationRecord {
  station_id: number
  station_name: string
  station_code: string
  city: string | null
  is_online: boolean
  is_active: boolean
}

export interface FuelTypeRecord {
  fuel_type_id: number
  fuel_name: string
  color_code: string
  price_per_liter?: number | null
}

export interface PumpRecord {
  pump_id: number
  pump_name: string
  station_id: number
  fuel_type_id: number | null
  is_active: boolean
}

export interface RefillRecord {
  refill_id?: number
  refill_code?: string | null
  pump_id: number | null
  station_id: number
  fuel_type_id: number
  quantity_liters: number
  cost_per_liter?: number | null
  total_cost?: number | null
  delivery_date: string
  created_at?: string | null
  supplier_name?: string | null
  delivery_note_no?: string | null
  meter_reading_before?: number | null
  meter_reading_after?: number | null
}

export interface SaleRecord {
  sale_id: number
  sale_id_no?: string | null
  pump_shift_id?: number | null
  pump_id: number
  station_id?: number | null
  fuel_type_id?: number | null
  attendant_id?: number | null
  liters_sold: number | null
  amount: number
  total_amount: number | null
  price_per_liter?: number | null
  payment_method?: string | null
  transaction_status: string
  customer_mobile_no?: string | null
  mpesa_receipt_number?: string | null
  created_at: string
}

export interface PumpShiftRecord {
  pump_shift_id: number
  pump_id: number
  station_id: number
  attendant_id?: number | null
  opening_reading?: number | null
  closing_reading?: number | null
  opening_dipstick_reading?: number | null
  closing_dipstick_reading?: number | null
  opening_time?: string | null
  closing_time?: string | null
  total_liters?: number | null
  total_sales?: number | null
  cash_sales?: number | null
  mpesa_sales?: number | null
  credit_sales?: number | null
  is_closed: boolean
  fuel_price_per_liter?: number | null
  handover_notes?: string | null
  attendant?: { full_name?: string | null } | { full_name?: string | null }[] | null
}

export interface DipReadingRecord {
  dip_reading_id: number
  station_id: number
  fuel_type_id: number
  reading_liters: number
  reading_type?: string | null
  created_at: string
  notes?: string | null
}

export type PumpHealthStatus = "HEALTHY" | "REORDER" | "CRITICAL" | "VARIANCE"

export interface EnrichedPump {
  pump_id: number
  pump_name: string
  pump_code: string
  station_id: number
  stationName: string
  stationCode: string
  stationCity: string | null
  stationOnline: boolean
  fuel_type_id: number | null
  fuelName: string
  fuelColor: string
  pricePerLiter: number
  is_active: boolean

  // Stock & Refills
  directPurchasedLiters: number
  sharedPurchasedLiters: number
  purchasedLiters: number
  refillCount: number
  refillCostKes: number
  lastRefillDate: string | null
  lastRefillLiters: number
  lastRefillCode: string | null

  // Sales & Tenders
  soldLiters: number
  revenueKes: number
  validTxCount: number
  pendingOrFailedTxCount: number
  avgTicketLiters: number
  avgTicketKes: number
  mpesaKes: number
  cashKes: number
  creditKes: number
  mpesaSharePct: number
  cashSharePct: number
  creditSharePct: number
  estimatedMarginKes: number | null

  // Balance & Coverage
  availableLiters: number
  netBookBalanceLiters: number
  availablePct: number
  sellThroughPct: number
  avgDailyLiters: number
  daysCover: number | null

  // Tank Dip & Shift Meter Audit
  tankDipLiters: number | null
  tankDipAt: string | null
  tankDipType: string | null
  hasOpenShift: boolean
  openShiftCount: number
  shiftCount: number
  activeAttendantName: string | null
  lastAttendantName: string | null
  latestOpeningMeter: number | null
  latestClosingMeter: number | null
  meterDispensedLiters: number
  meterVsPosVarianceLiters: number

  healthStatus: PumpHealthStatus
  revenueSharePct: number
  dailySalesSeries: number[]
  dailyLitersSeries: number[]
  recentSales: SaleRecord[]
  recentRefills: RefillRecord[]
  recentShifts: PumpShiftRecord[]
}

export interface EnrichedStationBlock {
  station: StationRecord
  pumps: EnrichedPump[]
  totalPumps: number
  openShiftCount: number
  purchasedLiters: number
  soldLiters: number
  availableLiters: number
  revenueKes: number
  mpesaKes: number
  cashKes: number
  creditKes: number
  txCount: number
  meterVarianceLiters: number
  alertCount: number
  tankDipsByFuel: { fuelName: string; fuelColor: string; liters: number; recordedAt: string }[]
}

export interface DailyPumpFlowPoint {
  dateKey: string
  label: string
  refilledLiters: number
  soldLiters: number
  revenueKes: number
  txCount: number
}

export interface FuelGradeRollup {
  fuelTypeId: number | null
  fuelName: string
  fuelColor: string
  pricePerLiter: number
  pumpCount: number
  purchasedLiters: number
  soldLiters: number
  availableLiters: number
  revenueKes: number
  sharePct: number
}

function resolveAttendantName(att: PumpShiftRecord["attendant"]): string | null {
  if (!att) return null
  if (Array.isArray(att)) return att[0]?.full_name || null
  return att.full_name || null
}

function classifySaleChannel(sale: SaleRecord): "mpesa" | "cash" | "credit" | "ignore" {
  const status = (sale.transaction_status || "").toUpperCase()
  const method = (sale.payment_method || "").toLowerCase()
  if (status === "CANCELLED" || status === "FAILED" || status === "PENDING") return "ignore"
  if (status === "CREDIT" || method === "credit") return "credit"
  if (method === "cash") return "cash"
  if (method.includes("mpesa") || method.includes("stk") || method.includes("c2b") || Boolean(sale.mpesa_receipt_number)) {
    return "mpesa"
  }
  return "cash"
}

function getDateKey(iso?: string | null): string {
  if (!iso) return ""
  return iso.slice(0, 10)
}

/**
 * Enrich all pumps, stations, shifts, refills, sales, and dipstick baselines
 * into unified hardware, inventory, revenue, and calibration metrics.
 */
export function buildStationPumpIntelligence({
  stations,
  pumps,
  fuelTypes,
  refills,
  sales,
  pumpShifts,
  dipReadings,
  dateFrom,
  dateTo,
}: {
  stations: StationRecord[]
  pumps: PumpRecord[]
  fuelTypes: FuelTypeRecord[]
  refills: RefillRecord[]
  sales: SaleRecord[]
  pumpShifts: PumpShiftRecord[]
  dipReadings: DipReadingRecord[]
  dateFrom?: string
  dateTo?: string
}): {
  enrichedPumps: EnrichedPump[]
  dailyFlow: DailyPumpFlowPoint[]
  fuelRollups: FuelGradeRollup[]
  totals: {
    stationsOnline: number
    totalStations: number
    activePumps: number
    openShifts: number
    purchasedLiters: number
    soldLiters: number
    availableLiters: number
    revenueKes: number
    mpesaKes: number
    cashKes: number
    creditKes: number
    txCount: number
    meterVarianceLiters: number
    alertPumps: number
    refillCount: number
  }
} {
  const stationMap = new Map<number, StationRecord>()
  stations.forEach((s) => stationMap.set(s.station_id, s))

  const fuelMap = new Map<number, FuelTypeRecord>()
  fuelTypes.forEach((f) => fuelMap.set(f.fuel_type_id, f))

  // Sibling pump counts by (station_id, fuel_type_id) so shared tank refills allocate without double counting
  const siblingMap = new Map<string, number>()
  pumps.forEach((p) => {
    if (p.fuel_type_id !== null) {
      const k = `${p.station_id}:${p.fuel_type_id}`
      siblingMap.set(k, (siblingMap.get(k) || 0) + 1)
    }
  })

  // Latest dip reading per (station_id, fuel_type_id)
  const latestDipMap = new Map<string, DipReadingRecord>()
  const sortedDips = [...dipReadings].sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""))
  sortedDips.forEach((d) => {
    const k = `${d.station_id}:${d.fuel_type_id}`
    if (!latestDipMap.has(k)) latestDipMap.set(k, d)
  })

  // Date filter inputs cleanly
  const filteredRefills = refills.filter((r) => {
    const dk = getDateKey(r.delivery_date || r.created_at)
    if (dateFrom && dk && dk < dateFrom) return false
    if (dateTo && dk && dk > dateTo) return false
    return true
  })

  const filteredSales = sales.filter((s) => {
    const dk = getDateKey(s.created_at)
    if (dateFrom && dk && dk < dateFrom) return false
    if (dateTo && dk && dk > dateTo) return false
    return true
  })

  const filteredShifts = pumpShifts.filter((sh) => {
    const dk = getDateKey(sh.opening_time || sh.closing_time)
    if (dateFrom && dk && dk < dateFrom) return false
    if (dateTo && dk && dk > dateTo) return false
    return true
  })

  const activeDayKeys = new Set<string>()
  filteredSales.forEach((s) => {
    if (classifySaleChannel(s) !== "ignore") {
      const dk = getDateKey(s.created_at)
      if (dk) activeDayKeys.add(dk)
    }
  })
  const dayDenominator = Math.max(1, activeDayKeys.size)

  // Daily flow map for charts
  const dailyMap = new Map<string, DailyPumpFlowPoint>()
  const ensureDay = (dk: string) => {
    if (!dailyMap.has(dk)) {
      const parsed = new Date(`${dk}T00:00:00`)
      const label = Number.isNaN(parsed.getTime())
        ? dk
        : parsed.toLocaleDateString("en-KE", { day: "numeric", month: "short" })
      dailyMap.set(dk, {
        dateKey: dk,
        label,
        refilledLiters: 0,
        soldLiters: 0,
        revenueKes: 0,
        txCount: 0,
      })
    }
    return dailyMap.get(dk)!
  }

  filteredRefills.forEach((r) => {
    const dk = getDateKey(r.delivery_date || r.created_at)
    if (dk) ensureDay(dk).refilledLiters += Number(r.quantity_liters || 0)
  })
  filteredSales.forEach((s) => {
    if (classifySaleChannel(s) === "ignore") return
    const dk = getDateKey(s.created_at)
    if (!dk) return
    const pt = ensureDay(dk)
    pt.soldLiters += Number(s.liters_sold || 0)
    pt.revenueKes += Number(s.total_amount ?? s.amount ?? 0)
    pt.txCount += 1
  })

  const dailyFlow = Array.from(dailyMap.values())
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
    .slice(-18)

  const recent14Keys = Array.from(dailyMap.keys()).sort().slice(-14)

  // Enrich each pump
  const preliminary: EnrichedPump[] = pumps.map((p) => {
    const st = stationMap.get(p.station_id)
    const ft = p.fuel_type_id !== null ? fuelMap.get(p.fuel_type_id) : undefined
    const sibCount = p.fuel_type_id !== null ? Math.max(1, siblingMap.get(`${p.station_id}:${p.fuel_type_id}`) || 1) : 1

    let directPurchasedLiters = 0
    let sharedPurchasedLiters = 0
    let refillCostKes = 0
    const matchingRefills: RefillRecord[] = []

    filteredRefills.forEach((r) => {
      const qty = Number(r.quantity_liters || 0)
      const cost = Number(r.total_cost || (r.cost_per_liter ? r.cost_per_liter * qty : 0))
      if (r.pump_id === p.pump_id) {
        directPurchasedLiters += qty
        refillCostKes += cost
        matchingRefills.push(r)
      } else if (!r.pump_id && r.station_id === p.station_id && r.fuel_type_id === p.fuel_type_id) {
        sharedPurchasedLiters += qty / sibCount
        refillCostKes += cost / sibCount
        matchingRefills.push(r)
      }
    })

    matchingRefills.sort((a, b) => (b.delivery_date || "").localeCompare(a.delivery_date || ""))
    const latestRefill = matchingRefills[0] || null
    const purchasedLiters = directPurchasedLiters + sharedPurchasedLiters

    const pumpSalesAll = filteredSales
      .filter((s) => s.pump_id === p.pump_id)
      .sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""))

    let soldLiters = 0
    let revenueKes = 0
    let mpesaKes = 0
    let cashKes = 0
    let creditKes = 0
    let validTxCount = 0
    let pendingOrFailedTxCount = 0

    const perDayRev = new Map<string, number>()
    const perDayLiters = new Map<string, number>()

    pumpSalesAll.forEach((sale) => {
      const ch = classifySaleChannel(sale)
      if (ch === "ignore") {
        pendingOrFailedTxCount += 1
        return
      }
      const l = Number(sale.liters_sold || 0)
      const amt = Number(sale.total_amount ?? sale.amount ?? 0)
      soldLiters += l
      revenueKes += amt
      validTxCount += 1
      if (ch === "mpesa") mpesaKes += amt
      else if (ch === "credit") creditKes += amt
      else cashKes += amt

      const dk = getDateKey(sale.created_at)
      if (dk) {
        perDayRev.set(dk, (perDayRev.get(dk) || 0) + amt)
        perDayLiters.set(dk, (perDayLiters.get(dk) || 0) + l)
      }
    })

    const availableLiters = Math.max(0, purchasedLiters - soldLiters)
    const netBookBalanceLiters = purchasedLiters - soldLiters
    const availablePct =
      purchasedLiters > 0 ? Math.min(100, Math.max(0, (availableLiters / purchasedLiters) * 100)) : 0
    const sellThroughPct =
      purchasedLiters > 0 ? Math.min(100, Math.max(0, (soldLiters / purchasedLiters) * 100)) : 0

    const avgDailyLiters = soldLiters / dayDenominator
    const daysCover = availableLiters > 0 && avgDailyLiters > 0 ? availableLiters / avgDailyLiters : null

    // Shifts & Meter Telemetry
    const pShifts = filteredShifts
      .filter((sh) => sh.pump_id === p.pump_id)
      .sort((a, b) => (b.opening_time || "").localeCompare(a.opening_time || ""))

    const openShift = pShifts.find((sh) => !sh.is_closed)
    const latestShift = pShifts[0] || null
    let meterDispensedLiters = 0
    pShifts.forEach((sh) => {
      const openR = Number(sh.opening_reading || 0)
      const closeR = Number(sh.closing_reading || 0)
      if (sh.is_closed && closeR > openR) {
        meterDispensedLiters += closeR - openR
      } else if (sh.total_liters && sh.total_liters > 0) {
        meterDispensedLiters += Number(sh.total_liters)
      }
    })
    const meterVsPosVarianceLiters = meterDispensedLiters > 0 ? meterDispensedLiters - soldLiters : 0

    // Latest Dip
    const latestDip =
      p.fuel_type_id !== null ? latestDipMap.get(`${p.station_id}:${p.fuel_type_id}`) || null : null

    let healthStatus: PumpHealthStatus = "HEALTHY"
    if ((purchasedLiters > 0 && availablePct < 15) || (purchasedLiters === 0 && soldLiters > 0)) {
      healthStatus = "CRITICAL"
    } else if (Math.abs(meterVsPosVarianceLiters) > 25) {
      healthStatus = "VARIANCE"
    } else if (purchasedLiters > 0 && availablePct < 35) {
      healthStatus = "REORDER"
    }

    const avgCostPerLiter = purchasedLiters > 0 && refillCostKes > 0 ? refillCostKes / purchasedLiters : 0
    const estimatedMarginKes = avgCostPerLiter > 0 ? revenueKes - soldLiters * avgCostPerLiter : null

    return {
      pump_id: p.pump_id,
      pump_name: p.pump_name,
      pump_code: `PMP-${String(p.pump_id).padStart(3, "0")}`,
      station_id: p.station_id,
      stationName: st?.station_name || `Station #${p.station_id}`,
      stationCode: st?.station_code || `ST-${p.station_id}`,
      stationCity: st?.city || null,
      stationOnline: Boolean(st?.is_online),
      fuel_type_id: p.fuel_type_id,
      fuelName: ft?.fuel_name || "Unassigned Grade",
      fuelColor: ft?.color_code || "#3B82F6",
      pricePerLiter: Number(ft?.price_per_liter || latestShift?.fuel_price_per_liter || 0),
      is_active: p.is_active,
      directPurchasedLiters,
      sharedPurchasedLiters,
      purchasedLiters,
      refillCount: matchingRefills.length,
      refillCostKes,
      lastRefillDate: latestRefill?.delivery_date || latestRefill?.created_at || null,
      lastRefillLiters: Number(latestRefill?.quantity_liters || 0),
      lastRefillCode: latestRefill?.refill_code || null,
      soldLiters,
      revenueKes,
      validTxCount,
      pendingOrFailedTxCount,
      avgTicketLiters: validTxCount > 0 ? soldLiters / validTxCount : 0,
      avgTicketKes: validTxCount > 0 ? revenueKes / validTxCount : 0,
      mpesaKes,
      cashKes,
      creditKes,
      mpesaSharePct: revenueKes > 0 ? (mpesaKes / revenueKes) * 100 : 0,
      cashSharePct: revenueKes > 0 ? (cashKes / revenueKes) * 100 : 0,
      creditSharePct: revenueKes > 0 ? (creditKes / revenueKes) * 100 : 0,
      estimatedMarginKes,
      availableLiters,
      netBookBalanceLiters,
      availablePct,
      sellThroughPct,
      avgDailyLiters,
      daysCover,
      tankDipLiters: latestDip ? Number(latestDip.reading_liters || 0) : null,
      tankDipAt: latestDip?.created_at || null,
      tankDipType: latestDip?.reading_type || null,
      hasOpenShift: Boolean(openShift),
      openShiftCount: pShifts.filter((sh) => !sh.is_closed).length,
      shiftCount: pShifts.length,
      activeAttendantName: openShift ? resolveAttendantName(openShift.attendant) || `Attendant #${openShift.attendant_id}` : null,
      lastAttendantName: latestShift ? resolveAttendantName(latestShift.attendant) || `Attendant #${latestShift.attendant_id}` : null,
      latestOpeningMeter: latestShift?.opening_reading ?? null,
      latestClosingMeter: latestShift?.closing_reading ?? null,
      meterDispensedLiters,
      meterVsPosVarianceLiters,
      healthStatus,
      revenueSharePct: 0,
      dailySalesSeries: recent14Keys.map((dk) => perDayRev.get(dk) || 0),
      dailyLitersSeries: recent14Keys.map((dk) => perDayLiters.get(dk) || 0),
      recentSales: pumpSalesAll.slice(0, 40),
      recentRefills: matchingRefills.slice(0, 30),
      recentShifts: pShifts.slice(0, 25),
    }
  })

  const grandRevenue = preliminary.reduce((s, p) => s + p.revenueKes, 0)
  const enrichedPumps = preliminary.map((p) => ({
    ...p,
    revenueSharePct: grandRevenue > 0 ? (p.revenueKes / grandRevenue) * 100 : 0,
  }))

  // Fuel Grade Rollups
  const fuelAgg = new Map<string, FuelGradeRollup>()
  enrichedPumps.forEach((p) => {
    const key = String(p.fuel_type_id ?? "none")
    if (!fuelAgg.has(key)) {
      fuelAgg.set(key, {
        fuelTypeId: p.fuel_type_id,
        fuelName: p.fuelName,
        fuelColor: p.fuelColor,
        pricePerLiter: p.pricePerLiter,
        pumpCount: 0,
        purchasedLiters: 0,
        soldLiters: 0,
        availableLiters: 0,
        revenueKes: 0,
        sharePct: 0,
      })
    }
    const g = fuelAgg.get(key)!
    g.pumpCount += 1
    g.purchasedLiters += p.purchasedLiters
    g.soldLiters += p.soldLiters
    g.availableLiters += p.availableLiters
    g.revenueKes += p.revenueKes
  })

  const fuelRollups = Array.from(fuelAgg.values())
    .map((g) => ({
      ...g,
      sharePct: grandRevenue > 0 ? (g.revenueKes / grandRevenue) * 100 : 0,
    }))
    .sort((a, b) => b.revenueKes - a.revenueKes)

  const totals = {
    stationsOnline: stations.filter((s) => s.is_online).length,
    totalStations: stations.length,
    activePumps: enrichedPumps.length,
    openShifts: enrichedPumps.reduce((s, p) => s + p.openShiftCount, 0),
    purchasedLiters: enrichedPumps.reduce((s, p) => s + p.purchasedLiters, 0),
    soldLiters: enrichedPumps.reduce((s, p) => s + p.soldLiters, 0),
    availableLiters: enrichedPumps.reduce((s, p) => s + p.availableLiters, 0),
    revenueKes: grandRevenue,
    mpesaKes: enrichedPumps.reduce((s, p) => s + p.mpesaKes, 0),
    cashKes: enrichedPumps.reduce((s, p) => s + p.cashKes, 0),
    creditKes: enrichedPumps.reduce((s, p) => s + p.creditKes, 0),
    txCount: enrichedPumps.reduce((s, p) => s + p.validTxCount, 0),
    meterVarianceLiters: enrichedPumps.reduce((s, p) => s + p.meterVsPosVarianceLiters, 0),
    alertPumps: enrichedPumps.filter((p) => p.healthStatus !== "HEALTHY").length,
    refillCount: filteredRefills.length,
  }

  return { enrichedPumps, dailyFlow, fuelRollups, totals }
}

/**
 * Group enriched pumps under their station blocks with dipstick baselines.
 */
export function groupPumpsByStation(
  stations: StationRecord[],
  pumps: EnrichedPump[]
): EnrichedStationBlock[] {
  return stations.map((st) => {
    const stPumps = pumps.filter((p) => p.station_id === st.station_id)
    const dipMap = new Map<string, { fuelName: string; fuelColor: string; liters: number; recordedAt: string }>()
    stPumps.forEach((p) => {
      if (p.tankDipLiters !== null && p.tankDipAt && !dipMap.has(p.fuelName)) {
        dipMap.set(p.fuelName, {
          fuelName: p.fuelName,
          fuelColor: p.fuelColor,
          liters: p.tankDipLiters,
          recordedAt: p.tankDipAt,
        })
      }
    })

    return {
      station: st,
      pumps: stPumps,
      totalPumps: stPumps.length,
      openShiftCount: stPumps.reduce((s, p) => s + p.openShiftCount, 0),
      purchasedLiters: stPumps.reduce((s, p) => s + p.purchasedLiters, 0),
      soldLiters: stPumps.reduce((s, p) => s + p.soldLiters, 0),
      availableLiters: stPumps.reduce((s, p) => s + p.availableLiters, 0),
      revenueKes: stPumps.reduce((s, p) => s + p.revenueKes, 0),
      mpesaKes: stPumps.reduce((s, p) => s + p.mpesaKes, 0),
      cashKes: stPumps.reduce((s, p) => s + p.cashKes, 0),
      creditKes: stPumps.reduce((s, p) => s + p.creditKes, 0),
      txCount: stPumps.reduce((s, p) => s + p.validTxCount, 0),
      meterVarianceLiters: stPumps.reduce((s, p) => s + p.meterVsPosVarianceLiters, 0),
      alertCount: stPumps.filter((p) => p.healthStatus !== "HEALTHY").length,
      tankDipsByFuel: Array.from(dipMap.values()),
    }
  })
}
