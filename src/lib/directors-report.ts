"use client"

import type { SupabaseClient } from "@supabase/supabase-js"
import { formatCurrency, formatExactPrice, exactDecimalDiff } from "@/lib/utils"
import { loadTaxConfig } from "@/lib/tax-settings"
import { exportUltraMultiSheetExcel } from "@/lib/ultra-excel-export"
import {
  getActiveDbSchema,
} from "@/lib/supabase"
import {
  loadUndergroundTanks,
  resolveTankForDip,
  resolveTankForPump,
  resolveTankForRefill,
  type UndergroundTank,
} from "@/lib/underground-tanks"
import {
  computeStartShiftBaseline,
  parseClosingAuditNotes,
  parseOpeningAuditNotes,
  parseShiftSummaryNotes,
  resolvePumpDualNozzles,
  type ClosedShiftBaselineSource,
  type DipReadingRow,
  type TankRefillRow,
  type TankSaleRow,
} from "@/lib/shift-intelligence"
import {
  parseNozzleLiveNotes,
  resolveFuelLandingCostPerLiter,
  normalizeJoin,
  type FuelTypeInfo,
  type PumpInfo,
  type RefillFullRow,
  type DipFullRow,
  type ShiftRawRow,
} from "@/components/stock-tracking/stock-intelligence"
import { formatPumpNozzleName, getNozzleLetter, getNozzlesForPump } from "@/lib/pump-nozzles"
import { fetchCashDrops } from "@/lib/cash-drops-banking"

// ==================== DOMAIN TYPES ====================

export interface DirectorsStationRow {
  station_id: number
  station_name: string
  station_code?: string | null
  city?: string | null
  physical_address?: string | null
  station_phone?: string | null
  mpesa_till_number?: string | null
}

export interface DirectorsGasItem {
  gas_id: number
  gas_code?: string | null
  gas_name: string
  weight_kg: number
  buying_price: number
  selling_price: number
  stock_quantity: number
}

export interface DirectorsGasSaleRow {
  sale_id?: number
  id?: number
  gas_id: number
  station_id?: number | null
  quantity: number
  unit_price: number
  total_amount: number
  payment_method?: string | null
  created_at?: string | null
  sale_time?: string | null
}

export interface DirectorsLubricantItem {
  lubricant_id: number
  lubricant_code?: string | null
  lubricant_name: string
  size_ml?: number | null
  unit?: string | null
  buying_price: number
  selling_price: number
  stock_quantity: number
}

export interface DirectorsLubeSaleRow {
  sale_id?: number
  id?: number
  lubricant_id: number
  station_id?: number | null
  quantity: number
  unit_price: number
  total_amount: number
  payment_method?: string | null
  created_at?: string | null
  sale_time?: string | null
}

export interface DirectorsExpenseRow {
  expense_id?: number
  station_id?: number | null
  category?: string | null
  description?: string | null
  amount: number
  expense_date?: string | null
  created_at?: string | null
  status?: string | null
}

export interface DirectorsCashDropRow {
  drop_id?: number
  station_id?: number | null
  amount: number
  drop_time?: string | null
  created_at?: string | null
}

export interface DirectorsTankLine {
  tankId: number
  shortCode: string
  tankName: string
  stationId: number
  stationName: string
  fuelTypeId: number | null
  fuelName: string
  colorCode: string
  capacityLiters: number
  physicalDipLiters: number
  bookDipLiters: number
  dipDeltaLiters: number
  dipSource: "physical_dip" | "calculated_book" | "manual_override"
  dipTimestamp: string | null
  refillsLiters: number
  pricePerLiter: number
  costPerLiter: number
  stockValueCostKes: number
  stockValueSalesKes: number
  estMarginKes: number
  fillPct: number
  linkedPumpNames: string[]
}

export interface DirectorsNozzleDetail {
  nozzleNumber: 1 | 2
  nozzleLetter: "A" | "B"
  nozzleLabel: string
  openMeter: number
  closeMeter: number
  soldLiters: number
  salesKes: number
  isLive: boolean
}

export interface DirectorsMeterLine {
  key: string
  pumpId: number
  shortCode: string
  pumpName: string
  stationId: number
  stationName: string
  fuelTypeId: number | null
  fuelName: string
  colorCode: string
  tankId: number | null
  tankShortCode: string
  tankName: string
  pricePerLiter: number
  costPerLiter: number
  openMeter: number
  closeMeter: number
  meterSoldLiters: number
  posSoldLiters: number
  meterVsPosGapLiters: number
  salesValueKes: number
  costValueKes: number
  profitKes: number
  shiftCount: number
  liveCount: number
  attendants: string[]
  nozzles: DirectorsNozzleDetail[]
}

export interface DirectorsTankMeterGroup {
  key: string
  tankId: number | null
  tankShortCode: string
  tankName: string
  stationId: number
  stationName: string
  fuelTypeId: number | null
  fuelName: string
  colorCode: string
  pricePerLiter: number
  costPerLiter: number
  physicalDipLiters: number
  fillPct: number
  meterSoldLiters: number
  posSoldLiters: number
  meterVsPosGapLiters: number
  salesValueKes: number
  costValueKes: number
  profitKes: number
  pumpCount: number
  nozzleCount: number
  liveCount: number
  attendants: string[]
  pumps: DirectorsMeterLine[]
}

export interface DirectorsRetailProductLine {
  id: number
  code: string
  name: string
  qtyUnits: number
  volumeValue: number
  volumeUnit: "KG" | "L"
  unitPrice: number
  unitCost: number
  totalSalesKes: number
  totalCostKes: number
  profitKes: number
}

export interface DirectorsNozzleSummaryLine {
  pumpId: number
  pumpShortCode: string
  pumpName: string
  fuelName: string
  colorCode: string
  nozzleNumber: 1 | 2
  nozzleLetter: "A" | "B"
  nozzleLabel: string
  openMeter: number
  closeMeter: number
  soldLiters: number
  pricePerLiter: number
  costPerLiter: number
  salesKes: number
  costKes: number
  profitKes: number
  isLive: boolean
}

export interface DirectorsShiftLine {
  pumpShiftId: number
  dateKey: string
  dateDisplay: string
  shiftType: "day" | "night"
  openTimeDisplay: string
  closeTimeDisplay: string
  isClosed: boolean
  stationId: number
  stationName: string
  pumpId: number
  pumpShortCode: string
  pumpName: string
  fuelName: string
  colorCode: string
  attendantName: string
  nozzleAOpen: number
  nozzleAClose: number
  nozzleALiters: number
  nozzleBOpen: number
  nozzleBClose: number
  nozzleBLiters: number
  meterLiters: number
  posLiters: number
  meterPosGapLiters: number
  pricePerLiter: number
  costPerLiter: number
  salesKes: number
  costKes: number
  profitKes: number
  cashKes: number
  mpesaKes: number
  creditKes: number
  cardKes: number
  expensesKes: number
  cashVarianceKes: number
}

export interface DirectorsShiftWindowSubtotal {
  shiftType: "day" | "night"
  label: string
  shiftCount: number
  liveCount: number
  pmsLiters: number
  agoLiters: number
  meterLiters: number
  posLiters: number
  fuelSalesKes: number
  fuelCostKes: number
  fuelProfitKes: number
  lpgKg: number
  lpgSalesKes: number
  lubesLiters: number
  lubesSalesKes: number
  totalRevenueKes: number
  cashKes: number
  mpesaKes: number
  creditKes: number
  cardKes: number
  expensesKes: number
}

export interface DirectorsDateRow {
  dateKey: string
  dateDisplay: string
  shiftCount: number
  dayShiftCount: number
  nightShiftCount: number
  pmsLiters: number
  agoLiters: number
  meterLiters: number
  posLiters: number
  fuelSalesKes: number
  fuelCostKes: number
  fuelProfitKes: number
  lpgKg: number
  lpgSalesKes: number
  lubesLiters: number
  lubesSalesKes: number
  totalRevenueKes: number
  totalCostKes: number
  grossProfitKes: number
  cashKes: number
  mpesaKes: number
  creditKes: number
  cardKes: number
  expensesKes: number
  cashDropsKes: number
  netCashKes: number
  refillsLiters: number
  dipSummaryText: string
  totalDipLitersOnDate: number
}

export interface DirectorsDailyReport {
  companyName: string
  kraPin: string
  stationId: number | null
  stationLabel: string
  stationShortName: string
  stationAddress: string
  stationPhone: string
  stationTill: string
  dateFrom: string
  dateTo: string
  dateDisplay: string
  shiftWindow: "all" | "day" | "night"
  generatedAtIso: string
  generatedAtDisplay: string

  // Section 1: Tank Dips
  tanks: DirectorsTankLine[]
  totalDipLiters: number
  totalDipCapacityLiters: number
  totalDipCostValueKes: number
  totalDipSalesValueKes: number
  totalDipMarginKes: number

  // Section 2: Fuel Meter Sales
  meters: DirectorsMeterLine[]
  tankMeters: DirectorsTankMeterGroup[]
  nozzleRows: DirectorsNozzleSummaryLine[]
  totalMeterSalesLiters: number
  totalPosSalesLiters: number
  totalFuelSalesKes: number
  totalFuelCostKes: number
  totalFuelProfitKes: number
  pmsMeterLiters: number
  pmsSalesKes: number
  agoMeterLiters: number
  agoSalesKes: number

  // Section 3: Datewise & Shiftwise Breakdown
  dateRows: DirectorsDateRow[]
  shiftRows: DirectorsShiftLine[]
  shiftWindowSubtotals: DirectorsShiftWindowSubtotal[]

  // Section 4: LPG & Lubricants
  lpgTotalKg: number
  lpgTotalUnits: number
  lpgSalesKes: number
  lpgCostKes: number
  lpgProfitKes: number
  lpgLines: DirectorsRetailProductLine[]

  lubesTotalLiters: number
  lubesTotalUnits: number
  lubesSalesKes: number
  lubesCostKes: number
  lubesProfitKes: number
  lubesLines: DirectorsRetailProductLine[]

  // Section 5: Financials & Tenders
  grandTotalRevenueKes: number
  grandTotalCostKes: number
  grandTotalGrossProfitKes: number
  grossMarginPct: number

  cashSalesKes: number
  mpesaSalesKes: number
  creditSalesKes: number
  cardSalesKes: number
  expensesKes: number
  cashDropsKes: number
  netCashExpectedKes: number
  refillDeliveriesLiters: number
  refillDeliveriesCostKes: number
}

export interface DirectorsReportInputs {
  stations: DirectorsStationRow[]
  fuelTypes: FuelTypeInfo[]
  pumps: PumpInfo[]
  shifts: ShiftRawRow[]
  refills: RefillFullRow[]
  dipReadings: DipFullRow[]
  sales: Array<TankSaleRow & { pump_shift_id?: number | null; payment_method?: string | null; sale_time?: string | null }>
  gases: DirectorsGasItem[]
  gasSales: DirectorsGasSaleRow[]
  lubricants: DirectorsLubricantItem[]
  lubeSales: DirectorsLubeSaleRow[]
  expenses: DirectorsExpenseRow[]
  cashDrops: DirectorsCashDropRow[]
  undergroundTanks: UndergroundTank[]
}

// ==================== HELPERS ====================

const EAT_TZ = "Africa/Nairobi"

export function toNairobiDateKey(isoOrDate: string | Date | null | undefined): string {
  if (!isoOrDate) return ""
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate)
  if (Number.isNaN(d.getTime())) {
    const raw = String(isoOrDate).slice(0, 10)
    return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : ""
  }
  return d.toLocaleDateString("en-CA", { timeZone: EAT_TZ })
}

export function formatSlashDateDMY(isoDateKey: string): string {
  if (!isoDateKey || !/^\d{4}-\d{2}-\d{2}$/.test(isoDateKey)) {
    return new Date().toLocaleDateString("en-GB", { timeZone: EAT_TZ })
  }
  const [y, m, d] = isoDateKey.split("-")
  return `${d}/${m}/${y}`
}

export function getNairobiHour(iso: string | null | undefined): number | null {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  const hrStr = d.toLocaleString("en-US", {
    timeZone: EAT_TZ,
    hour: "2-digit",
    hour12: false,
  })
  const h = Number(hrStr)
  return Number.isFinite(h) ? h % 24 : null
}

export function formatEatTime(iso: string | null | undefined): string {
  if (!iso) return "—"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "—"
  return d.toLocaleTimeString("en-KE", {
    timeZone: EAT_TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
}

export function classifyShiftWindow(sh: ShiftRawRow): "day" | "night" {
  const sum = sh.handover_notes ? parseShiftSummaryNotes(sh.handover_notes) : null
  const sumWin = (sum?.shiftWindow || "").toLowerCase()
  if (sumWin.includes("day")) return "day"
  if (sumWin.includes("night")) return "night"
  if (sh.handover_notes) {
    if (/\bnight\s*shift\b/i.test(sh.handover_notes)) return "night"
    if (/\bday\s*shift\b/i.test(sh.handover_notes)) return "day"
  }
  const openHr = getNairobiHour(sh.opening_time)
  if (openHr !== null) {
    // Day shift starts 05:00–16:59 EAT; Night shift starts 17:00 (5:00 PM) and runs overnight until morning
    return openHr >= 5 && openHr < 17 ? "day" : "night"
  }
  return "day"
}

function matchesShiftWindow(
  iso: string | null | undefined,
  window: "all" | "day" | "night",
  explicitNotes?: string | null
): boolean {
  if (window === "all") return true
  const summary = explicitNotes ? parseShiftSummaryNotes(explicitNotes) : null
  const sumWin = (summary?.shiftWindow || "").toLowerCase()
  if (sumWin.includes("day")) return window === "day"
  if (sumWin.includes("night")) return window === "night"
  if (explicitNotes) {
    if (/\bnight\s*shift\b/i.test(explicitNotes)) return window === "night"
    if (/\bday\s*shift\b/i.test(explicitNotes)) return window === "day"
  }
  const hr = getNairobiHour(iso)
  if (hr === null) return true
  // Day shift: 06:00–16:59 EAT; Night shift starts 17:00 (5:00 PM) and runs until 05:59/07:30 AM next day
  const isDayHour = hr >= 6 && hr < 17
  return window === "day" ? isDayHour : !isDayHour
}

function isInDateRange(isoOrDate: string | null | undefined, dateFrom: string, dateTo: string): boolean {
  const key = toNairobiDateKey(isoOrDate)
  if (!key) return false
  if (dateFrom && key < dateFrom) return false
  if (dateTo && key > dateTo) return false
  return true
}

function deriveShortGradePrefix(fuelName: string): string {
  const upper = fuelName.toUpperCase()
  if (upper.includes("PMS") || upper.includes("PETROL") || upper.includes("SUPER")) return "PMS"
  if (upper.includes("AGO") || upper.includes("DIESEL")) return "AGO"
  if (upper.includes("IK") || upper.includes("KEROSENE") || upper.includes("PARAFFIN")) return "IK"
  return upper.replace(/[^A-Z0-9]/g, "").slice(0, 4) || "FUEL"
}

function deriveShortTankCode(tank: UndergroundTank, idxFallback: number): string {
  const raw = `${tank.tankCode} ${tank.tankName}`.toUpperCase()
  const pmsMatch = raw.match(/PMS\s*[-]?\s*(\d+)/)
  if (pmsMatch) return `PMS${pmsMatch[1]}`
  const agoMatch = raw.match(/AGO\s*[-]?\s*(\d+)/)
  if (agoMatch) return `AGO${agoMatch[1]}`
  const ikMatch = raw.match(/IK\s*[-]?\s*(\d+)/)
  if (ikMatch) return `IK${ikMatch[1]}`
  const prefix = deriveShortGradePrefix(tank.fuelName || "")
  const numMatch = tank.tankName.match(/(\d+)\s*$/) || tank.tankCode.match(/(\d+)\s*$/)
  return `${prefix}${numMatch ? numMatch[1] : idxFallback + 1}`
}

function deriveShortPumpCode(
  pump: PumpInfo,
  fuelName: string,
  linkedTank: UndergroundTank | null,
  idxFallback: number
): string {
  const rawTank = linkedTank ? deriveShortTankCode(linkedTank, idxFallback) : ""
  const pMatch = pump.pump_name.match(/(\d+)\s*$/)
  const pNum = pMatch ? pMatch[1] : String(idxFallback + 1)
  const prefix = deriveShortGradePrefix(fuelName)
  // If tank already has a distinct numbered code like PMS3/AGO3 or shares one with 1 pump, keep pump numbering crisp
  const compact = `${prefix}${pNum}`
  if (rawTank && rawTank.length <= 6 && !rawTank.startsWith("TANK")) {
    return compact === rawTank ? rawTank : compact
  }
  return compact
}

function computeLubricantLitersPerUnit(lub: DirectorsLubricantItem | undefined): number {
  if (!lub) return 1
  const unitLower = (lub.unit || "").toLowerCase()
  const sizeMl = Number(lub.size_ml || 0)
  if (sizeMl > 0) return Number((sizeMl / 1000).toFixed(4))
  if (unitLower.includes("500")) return 0.5
  if (unitLower.includes("250")) return 0.25
  return 1
}

function escapeHtml(val: unknown): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

function fmtNum(n: number, minDec = 0, maxDec = 3): string {
  if (!Number.isFinite(n)) return "0"
  return Number(n.toFixed(maxDec)).toLocaleString("en-KE", {
    minimumFractionDigits: minDec,
    maximumFractionDigits: maxDec,
  })
}

// ==================== SAFE SUPABASE LOADER ====================

async function safeSelectTable<T>(
  client: SupabaseClient,
  table: string,
  selectCols: string,
  orderCol: string,
  limitCount: number
): Promise<T[]> {
  try {
    const { data, error } = await client
      .from(table)
      .select(selectCols)
      .order(orderCol, { ascending: false })
      .limit(limitCount)
    if (error || !Array.isArray(data)) return []
    return data as T[]
  } catch {
    return []
  }
}

export async function fetchDirectorsReportInputs(client: SupabaseClient): Promise<DirectorsReportInputs> {
  const [
    stationsRes,
    pumpsRes,
    fuelTypesRes,
    shiftsRes,
    refillsRes,
    dipsRes,
    salesRes,
    gasesRes,
    gasSales,
    lubricantsRes,
    lubeSales,
    expenses,
    cashDrops,
  ] = await Promise.all([
    client
      .from("stations")
      .select("station_id, station_name, station_code, city, physical_address, station_phone, mpesa_till_number")
      .eq("is_active", true)
      .order("station_name"),
    client
      .from("pumps")
      .select("pump_id, pump_name, station_id, fuel_type_id, is_active")
      .eq("is_active", true)
      .order("pump_name"),
    client
      .from("fuel_types")
      .select("fuel_type_id, fuel_name, fuel_code, color_code, price_per_liter")
      .eq("is_active", true)
      .order("fuel_name"),
    client
      .from("pump_shifts")
      .select(
        "pump_shift_id, pump_id, station_id, attendant_id, opening_reading, closing_reading, opening_dipstick_reading, closing_dipstick_reading, opening_cash_float, closing_cash_float, opening_sales_amount, opening_time, closing_time, total_liters, total_sales, cash_sales, mpesa_sales, credit_sales, shift_expenses, amount_received, actual_cash_collected, cash_variance, fuel_price_per_liter, handover_notes, is_closed, pump:pumps(pump_name, fuel_type_id, fuel_type:fuel_types(fuel_name, color_code, fuel_type_id, price_per_liter)), attendant:users_new(full_name), station:stations(station_name, station_code)"
      )
      .order("opening_time", { ascending: false })
      .limit(1000),
    client
      .from("fuel_refills")
      .select(
        "refill_id, refill_code, station_id, fuel_type_id, pump_id, quantity_liters, cost_per_liter, total_cost, delivery_date, created_at, supplier_name, delivery_note_no, fuel_type:fuel_types(fuel_name, color_code), station:stations(station_name, station_code)"
      )
      .order("delivery_date", { ascending: false })
      .limit(600),
    client
      .from("dip_readings")
      .select(
        "dip_reading_id, station_id, fuel_type_id, reading_liters, reading_type, created_at, notes, station:stations(station_name), fuel_type:fuel_types(fuel_name, color_code, price_per_liter)"
      )
      .order("created_at", { ascending: false })
      .limit(600),
    client
      .from("sales")
      .select(
        "sale_id, pump_shift_id, pump_id, station_id, fuel_type_id, liters_sold, amount, total_amount, price_per_liter, payment_method, transaction_status, created_at, sale_time"
      )
      .neq("transaction_status", "CANCELLED")
      .neq("transaction_status", "FAILED")
      .order("created_at", { ascending: false })
      .limit(8000),
    safeSelectTable<DirectorsGasItem>(
      client,
      "gases",
      "gas_id, gas_code, gas_name, weight_kg, buying_price, selling_price, stock_quantity",
      "gas_id",
      500
    ),
    safeSelectTable<DirectorsGasSaleRow>(
      client,
      "gas_sales",
      "sale_id, gas_id, station_id, quantity, unit_price, total_amount, payment_method, created_at, sale_time",
      "created_at",
      3000
    ),
    safeSelectTable<DirectorsLubricantItem>(
      client,
      "lubricants",
      "lubricant_id, lubricant_code, lubricant_name, size_ml, unit, buying_price, selling_price, stock_quantity",
      "lubricant_id",
      500
    ),
    safeSelectTable<DirectorsLubeSaleRow>(
      client,
      "lubricant_sales",
      "sale_id, lubricant_id, station_id, quantity, unit_price, total_amount, payment_method, created_at, sale_time",
      "created_at",
      3000
    ),
    safeSelectTable<DirectorsExpenseRow>(
      client,
      "expenses",
      "expense_id, station_id, category, description, amount, expense_date, created_at, status",
      "created_at",
      1500
    ),
    fetchCashDrops({ limit: 1500 }).then((res) =>
      (res.drops || []).map((d) => ({
        drop_id: d.drop_id,
        station_id: d.station_id,
        amount: Number(d.drop_amount || 0),
        drop_time: d.drop_time,
        created_at: d.created_at,
      }))
    ),
  ])

  const stations = (stationsRes.data || []) as DirectorsStationRow[]
  const pumps = (pumpsRes.data || []) as PumpInfo[]
  const fuelTypes = (fuelTypesRes.data || []) as FuelTypeInfo[]

  const tankRes = await loadUndergroundTanks({
    stations,
    pumps,
    fuelTypes,
  })

  return {
    stations,
    fuelTypes,
    pumps,
    shifts: (shiftsRes.data || []) as unknown as ShiftRawRow[],
    refills: (refillsRes.data || []) as unknown as RefillFullRow[],
    dipReadings: (dipsRes.data || []) as unknown as DipFullRow[],
    sales: (salesRes.data || []) as unknown as Array<
      TankSaleRow & { pump_shift_id?: number | null; payment_method?: string | null; sale_time?: string | null }
    >,
    gases: gasesRes,
    gasSales,
    lubricants: lubricantsRes,
    lubeSales,
    expenses,
    cashDrops,
    undergroundTanks: tankRes.tanks,
  }
}

// ==================== CORE REPORT BUILDER ====================

export function buildDirectorsDailyReport(params: {
  inputs: DirectorsReportInputs
  stationId: number | null
  dateFrom: string
  dateTo: string
  shiftWindow: "all" | "day" | "night"
  costOverrides?: Record<number, number>
  manualDipOverrides?: Record<number, number>
  manualLpgKgOverride?: number | null
  manualLubesLitersOverride?: number | null
}): DirectorsDailyReport {
  const {
    inputs,
    stationId,
    dateFrom,
    dateTo,
    shiftWindow,
    costOverrides,
    manualDipOverrides,
    manualLpgKgOverride,
    manualLubesLitersOverride,
  } = params

  const taxCfg = loadTaxConfig()
  const schema = typeof window !== "undefined" ? getActiveDbSchema() : "public"

  const activeStations = stationId
    ? inputs.stations.filter((s) => s.station_id === stationId)
    : inputs.stations
  const primaryStation = activeStations[0] || inputs.stations[0] || null
  const companyName =
    taxCfg.companyDisplayName ||
    primaryStation?.station_name ||
    (schema && schema !== "public" ? schema.toUpperCase() : "ALPHA PLUS ENERGY")

  const stationLabel =
    stationId && primaryStation
      ? primaryStation.station_name
      : inputs.stations.length === 1 && primaryStation
      ? primaryStation.station_name
      : `All Stations (${activeStations.length})`

  const rawShortSource = (primaryStation?.station_name || "STATION")
    .replace(/service\s+station/gi, "")
    .replace(/petrol\s+station/gi, "")
    .trim()
  const stationShortName =
    stationId && primaryStation
      ? (rawShortSource.split(/\s+/)[0] || primaryStation.station_code || primaryStation.station_name).toUpperCase()
      : inputs.stations.length === 1 && primaryStation
      ? (rawShortSource.split(/\s+/)[0] || primaryStation.station_name).toUpperCase()
      : "ALL STATIONS"

  const effectiveDateFrom = dateFrom || toNairobiDateKey(new Date())
  const effectiveDateTo = dateTo || effectiveDateFrom
  const dateDisplay =
    effectiveDateFrom === effectiveDateTo
      ? formatSlashDateDMY(effectiveDateFrom)
      : `${formatSlashDateDMY(effectiveDateFrom)} - ${formatSlashDateDMY(effectiveDateTo)}`

  const fuelMap = new Map(inputs.fuelTypes.map((f) => [f.fuel_type_id, f]))
  const pumpMap = new Map(inputs.pumps.map((p) => [p.pump_id, p]))
  const stationMap = new Map(inputs.stations.map((s) => [s.station_id, s]))

  const todayKey = toNairobiDateKey(new Date())
  const allShiftMetaMap = new Map<number, { shiftType: "day" | "night"; dateKey: string }>()
  for (const sh of inputs.shifts) {
    // Operational date of EVERY shift (open or closed) is strictly its START date (opening_time EAT).
    // Example: Night Shift starting 23rd 17:00 and ending 24th 07:30 belongs strictly to the 23rd,
    // never to the 24th Day Shift or 24th full-day filter.
    const dk = toNairobiDateKey(sh.opening_time || sh.closing_time)
    allShiftMetaMap.set(sh.pump_shift_id, {
      shiftType: classifyShiftWindow(sh),
      dateKey: dk,
    })
  }

  const getSaleOperationalDateKey = (s: {
    pump_shift_id?: number | null
    sale_time?: string | null
    created_at?: string | null
  }): string => {
    if (s.pump_shift_id) {
      const shMeta = allShiftMetaMap.get(s.pump_shift_id)
      if (shMeta?.dateKey) return shMeta.dateKey
    }
    return toNairobiDateKey(s.sale_time || s.created_at)
  }

  // 1. Filter POS Fuel Sales in Range & Shift Window (bucketed by shift start date when linked to a shift)
  const filteredFuelSales = inputs.sales.filter((s) => {
    if (stationId && s.station_id !== stationId) return false
    const ts = s.sale_time || s.created_at
    const opDateKey = getSaleOperationalDateKey(s)
    if (!isInDateRange(opDateKey, effectiveDateFrom, effectiveDateTo)) return false
    if (shiftWindow !== "all") {
      const shMeta = s.pump_shift_id ? allShiftMetaMap.get(s.pump_shift_id) : undefined
      if (shMeta) {
        if (shMeta.shiftType !== shiftWindow) return false
      } else if (!matchesShiftWindow(ts, shiftWindow)) {
        return false
      }
    }
    const st = String(s.transaction_status || "").toUpperCase()
    return st !== "PENDING" && st !== "CANCELLED" && st !== "FAILED"
  })

  const salesByShiftId = new Map<
    number,
    { liters: number; amount: number; count: number; cash: number; mpesa: number; credit: number; card: number }
  >()
  for (const s of filteredFuelSales) {
    const shId = s.pump_shift_id
    if (!shId) continue
    let agg = salesByShiftId.get(shId)
    if (!agg) {
      agg = { liters: 0, amount: 0, count: 0, cash: 0, mpesa: 0, credit: 0, card: 0 }
      salesByShiftId.set(shId, agg)
    }
    const amt = Number(s.total_amount || s.amount || 0)
    const rate = Number(s.price_per_liter || 0)
    const lit = s.liters_sold && s.liters_sold > 0 ? Number(s.liters_sold) : amt > 0 && rate > 0 ? amt / rate : 0
    const pm = String(s.payment_method || "CASH").toUpperCase()
    const status = String(s.transaction_status || "").toUpperCase()

    agg.liters += lit
    agg.amount += amt
    agg.count += 1
    if (pm === "MPESA" || pm === "M-PESA") agg.mpesa += amt
    else if (pm === "CREDIT" || status === "CREDIT") agg.credit += amt
    else if (pm.includes("CARD") || pm.includes("VISA") || pm.includes("PDQ")) agg.card += amt
    else agg.cash += amt
  }

  // 2. Filter Shifts in Range strictly by shift start date (opening_time EAT)
  const relevantShifts = inputs.shifts.filter((sh) => {
    if (stationId && sh.station_id !== stationId) return false
    const meta = allShiftMetaMap.get(sh.pump_shift_id)
    const dk = meta?.dateKey || toNairobiDateKey(sh.opening_time || sh.closing_time)
    const stType = meta?.shiftType || classifyShiftWindow(sh)
    if (shiftWindow !== "all" && stType !== shiftWindow) return false
    return isInDateRange(dk, effectiveDateFrom, effectiveDateTo)
  })

  // 3. Build Per-Pump Meter Lines (with Dual-Nozzle A & B) & Resolve Underground Tanks
  const scopedPumps = stationId ? inputs.pumps.filter((p) => p.station_id === stationId) : inputs.pumps
  const scopedTanks = inputs.undergroundTanks.filter(
    (t) => t.isActive && (!stationId || t.stationId === stationId)
  )
  const effectiveTanks: UndergroundTank[] =
    scopedTanks.length > 0
      ? scopedTanks
      : inputs.fuelTypes.map((ft, idx) => ({
          tankId: -(idx + 1),
          stationId: primaryStation?.station_id || 1,
          tankCode: `${deriveShortGradePrefix(ft.fuel_name)}${idx + 1}`,
          tankName: `${ft.fuel_name} Tank`,
          fuelTypeId: ft.fuel_type_id,
          fuelName: ft.fuel_name,
          capacityLiters: 20000,
          linkedPumpIds: scopedPumps.filter((p) => p.fuel_type_id === ft.fuel_type_id).map((p) => p.pump_id),
          isActive: true,
        }))

  const tankShortCodeById = new Map<number, string>()
  effectiveTanks.forEach((tank, idx) => {
    tankShortCodeById.set(tank.tankId, deriveShortTankCode(tank, idx))
  })

  const meters: DirectorsMeterLine[] = scopedPumps.map((p, idx) => {
    const fuelMeta = p.fuel_type_id ? fuelMap.get(p.fuel_type_id) : undefined
    const stMeta = stationMap.get(p.station_id)
    const fuelName = fuelMeta?.fuel_name || "Fuel"
    const fuelColor = fuelMeta?.color_code || "#2563eb"
    const unitRate = Number(fuelMeta?.price_per_liter || 0)
    const costInfo = resolveFuelLandingCostPerLiter({
      stationId: p.station_id,
      fuelTypeId: p.fuel_type_id,
      refills: inputs.refills,
      costOverrides,
    })
    const linkedTank = resolveTankForPump(effectiveTanks, p.pump_id, p.station_id, p.fuel_type_id)
    const tankShortCode = linkedTank
      ? tankShortCodeById.get(linkedTank.tankId) || deriveShortTankCode(linkedTank, idx)
      : deriveShortGradePrefix(fuelName)
    const shortCode = deriveShortPumpCode(p, fuelName, linkedTank, idx)

    const pumpShiftsInRange = relevantShifts.filter((sh) => sh.pump_id === p.pump_id)
    const configured = getNozzlesForPump(p.pump_id, {
      fuel_type_id: p.fuel_type_id,
      fuel_name: fuelName,
      price_per_liter: unitRate,
      color_code: fuelColor,
    })

    let nozzleASold = 0
    let nozzleBSold = 0
    let nozzleASales = 0
    let nozzleBSales = 0
    let nozzleAOpen = 0
    let nozzleAClose = 0
    let nozzleBOpen = 0
    let nozzleBClose = 0
    let nozzleALive = false
    let nozzleBLive = false
    let posLitersSum = 0
    let liveCount = 0
    const attendantSet = new Set<string>()

    // Sort oldest -> newest so opening meter is from earliest and closing meter is latest
    const orderedShifts = [...pumpShiftsInRange].sort(
      (a, b) => new Date(a.opening_time).getTime() - new Date(b.opening_time).getTime()
    )

    for (const sh of orderedShifts) {
      const att = normalizeJoin(sh.attendant)
      if (att?.full_name) attendantSet.add(att.full_name)
      const shAgg = salesByShiftId.get(sh.pump_shift_id)
      posLitersSum += shAgg?.liters || 0

      const dual = resolvePumpDualNozzles({
        pumpShiftId: sh.pump_shift_id,
        pumpId: p.pump_id,
        openingReading: Number(sh.opening_reading || 0),
        closingReading: sh.closing_reading,
        fuelPrice: Number(sh.fuel_price_per_liter || unitRate),
        fuelName,
        handoverNotes: sh.handover_notes,
        configuredLabels: [configured[0].nozzleLabel, configured[1].nozzleLabel],
        configuredFuelNames: [configured[0].fuelName, configured[1].fuelName],
        configuredPrices: [configured[0].pricePerLiter, configured[1].pricePerLiter],
      })

      if (!sh.is_closed) {
        liveCount += 1
        nozzleALive = true
        nozzleBLive = true
        const liveN = parseNozzleLiveNotes(sh.handover_notes)
        const aDisp = liveN ? liveN.a : shAgg?.liters || 0
        const bDisp = liveN ? liveN.b : 0
        const aStart = Number(dual[0].physicalMeter || sh.opening_reading || 0)
        const bStart = Number(dual[1].physicalMeter || 0)

        if (nozzleAOpen === 0 || (aStart > 0 && aStart < nozzleAOpen)) nozzleAOpen = aStart
        if (nozzleBOpen === 0 || (bStart > 0 && bStart < nozzleBOpen)) nozzleBOpen = bStart
        nozzleAClose = Math.max(nozzleAClose, Number((aStart + aDisp).toFixed(3)))
        nozzleBClose = Math.max(nozzleBClose, Number((bStart + bDisp).toFixed(3)))
        nozzleASold += aDisp
        nozzleBSold += bDisp
        nozzleASales += aDisp * (dual[0].pricePerLiter || unitRate)
        nozzleBSales += bDisp * (dual[1].pricePerLiter || unitRate)
      } else {
        const closeAudit = parseClosingAuditNotes(sh.handover_notes)
        const summary = parseShiftSummaryNotes(sh.handover_notes)
        const c1 = closeAudit?.nozzles?.find((n) => Number(n.nozzleNumber) === 1)
        const c2 = closeAudit?.nozzles?.find((n) => Number(n.nozzleNumber) === 2)
        const sumLines = (summary?.nozzles || []).filter((n) => Number(n.pumpShiftId) === Number(sh.pump_shift_id))
        const s1 = sumLines.find((n) => Number(n.nozzleNumber) === 1) || sumLines[0]
        const s2 = sumLines.find((n) => Number(n.nozzleNumber) === 2) || sumLines.find((n) => /b|\b2\b/i.test(n.nozzleLabel || ""))

        if (c1 || c2) {
          const aS = Number(c1?.startMeter ?? dual[0].physicalMeter ?? sh.opening_reading ?? 0)
          const aE = Number(c1?.stopMeter ?? aS)
          const aL = Number(c1?.soldLiters ?? Math.max(0, exactDecimalDiff(aE, aS)))
          const bS = Number(c2?.startMeter ?? dual[1].physicalMeter ?? 0)
          const bE = Number(c2?.stopMeter ?? bS)
          const bL = Number(c2?.soldLiters ?? Math.max(0, exactDecimalDiff(bE, bS)))

          if (nozzleAOpen === 0 || (aS > 0 && aS < nozzleAOpen)) nozzleAOpen = aS
          if (nozzleBOpen === 0 || (bS > 0 && bS < nozzleBOpen)) nozzleBOpen = bS
          nozzleAClose = Math.max(nozzleAClose, aE)
          nozzleBClose = Math.max(nozzleBClose, bE)
          nozzleASold += aL
          nozzleBSold += bL
          nozzleASales += Number(c1?.totalAmount || aL * (c1?.pricePerLiter || unitRate))
          nozzleBSales += Number(c2?.totalAmount || bL * (c2?.pricePerLiter || unitRate))
        } else if (s1 || s2) {
          const aS = Number(s1?.startMeter ?? dual[0].physicalMeter ?? sh.opening_reading ?? 0)
          const aE = Number(s1?.manualStopMeter ?? s1?.stopMeter ?? aS)
          const aL = Number(s1?.totalLiters ?? Math.max(0, exactDecimalDiff(aE, aS)))
          const bS = Number(s2?.startMeter ?? dual[1].physicalMeter ?? 0)
          const bE = Number(s2?.manualStopMeter ?? s2?.stopMeter ?? bS)
          const bL = Number(s2?.totalLiters ?? Math.max(0, exactDecimalDiff(bE, bS)))

          if (nozzleAOpen === 0 || (aS > 0 && aS < nozzleAOpen)) nozzleAOpen = aS
          if (nozzleBOpen === 0 || (bS > 0 && bS < nozzleBOpen)) nozzleBOpen = bS
          nozzleAClose = Math.max(nozzleAClose, aE)
          nozzleBClose = Math.max(nozzleBClose, bE)
          nozzleASold += aL
          nozzleBSold += bL
          nozzleASales += Number(s1?.totalAmount || aL * (s1?.pricePerLiter || unitRate))
          nozzleBSales += Number(s2?.totalAmount || bL * (s2?.pricePerLiter || unitRate))
        } else {
          const aS = Number(sh.opening_reading || 0)
          const aE = Number(sh.closing_reading ?? aS)
          const aL =
            sh.total_liters != null && sh.total_liters > 0
              ? Number(sh.total_liters)
              : Math.max(0, exactDecimalDiff(aE, aS))
          if (nozzleAOpen === 0 || (aS > 0 && aS < nozzleAOpen)) nozzleAOpen = aS
          nozzleAClose = Math.max(nozzleAClose, aE)
          nozzleASold += aL
          nozzleASales += Number(sh.total_sales || aL * (sh.fuel_price_per_liter || unitRate))
        }
      }
    }

    // If no pump shifts exist for this pump in range, include direct POS sales attributed to pump_id
    const directPumpPosSales = filteredFuelSales.filter((s) => s.pump_id === p.pump_id)
    if (pumpShiftsInRange.length === 0 && directPumpPosSales.length > 0) {
      const lit = directPumpPosSales.reduce((sum, s) => {
        const l = Number(s.liters_sold || 0)
        if (l > 0) return sum + l
        const amt = Number(s.total_amount || s.amount || 0)
        const r = Number(s.price_per_liter || unitRate || 0)
        return sum + (amt > 0 && r > 0 ? amt / r : 0)
      }, 0)
      const amt = directPumpPosSales.reduce((sum, s) => sum + Number(s.total_amount || s.amount || 0), 0)
      nozzleASold += lit
      nozzleASales += amt
      posLitersSum += lit
    }

    const totalSold = Number((nozzleASold + nozzleBSold).toFixed(3))
    const totalSalesVal = Number((nozzleASales + nozzleBSales).toFixed(2)) || Number((totalSold * unitRate).toFixed(2))
    const totalCostVal = costInfo.costPerLiter > 0 ? Number((totalSold * costInfo.costPerLiter).toFixed(2)) : 0
    const profitVal = costInfo.costPerLiter > 0 ? Number((totalSalesVal - totalCostVal).toFixed(2)) : 0

    const nozzles: DirectorsNozzleDetail[] = [
      {
        nozzleNumber: 1,
        nozzleLetter: "A",
        nozzleLabel: formatPumpNozzleName(p.pump_name, 1, configured[0].nozzleLabel),
        openMeter: Number(nozzleAOpen.toFixed(3)),
        closeMeter: Number(nozzleAClose.toFixed(3)),
        soldLiters: Number(nozzleASold.toFixed(3)),
        salesKes: Number(nozzleASales.toFixed(2)),
        isLive: nozzleALive,
      },
      {
        nozzleNumber: 2,
        nozzleLetter: "B",
        nozzleLabel: formatPumpNozzleName(p.pump_name, 2, configured[1].nozzleLabel),
        openMeter: Number(nozzleBOpen.toFixed(3)),
        closeMeter: Number(nozzleBClose.toFixed(3)),
        soldLiters: Number(nozzleBSold.toFixed(3)),
        salesKes: Number(nozzleBSales.toFixed(2)),
        isLive: nozzleBLive,
      },
    ]

    return {
      key: `pump_${p.pump_id}`,
      pumpId: p.pump_id,
      shortCode,
      pumpName: p.pump_name,
      stationId: p.station_id,
      stationName: stMeta?.station_name || "Station",
      fuelTypeId: p.fuel_type_id,
      fuelName,
      colorCode: fuelColor,
      tankId: linkedTank ? linkedTank.tankId : null,
      tankShortCode,
      tankName: linkedTank ? linkedTank.tankName : `${fuelName} Tank`,
      pricePerLiter: unitRate,
      costPerLiter: costInfo.costPerLiter,
      openMeter: Number((nozzleAOpen + nozzleBOpen).toFixed(3)),
      closeMeter: Number((nozzleAClose + nozzleBClose).toFixed(3)),
      meterSoldLiters: totalSold,
      posSoldLiters: Number(posLitersSum.toFixed(3)),
      meterVsPosGapLiters: Number((totalSold - posLitersSum).toFixed(3)),
      salesValueKes: totalSalesVal,
      costValueKes: totalCostVal,
      profitKes: profitVal,
      shiftCount: pumpShiftsInRange.length,
      liveCount,
      attendants: Array.from(attendantSet),
      nozzles,
    }
  })

  // 4. Build Tank Dips & Stock Assets Section
  const asOfEndIso = `${effectiveDateTo}T23:59:59+03:00`
  const asOfEndMs = new Date(asOfEndIso).getTime()

  const tanks: DirectorsTankLine[] = effectiveTanks.map((tank, idx) => {
    const ft = tank.fuelTypeId ? fuelMap.get(tank.fuelTypeId) : undefined
    const st = stationMap.get(tank.stationId)
    const fuelName = tank.fuelName || ft?.fuel_name || "Fuel"
    const unitRate = Number(ft?.price_per_liter || 0)
    const costInfo = resolveFuelLandingCostPerLiter({
      stationId: tank.stationId,
      fuelTypeId: tank.fuelTypeId,
      refills: inputs.refills,
      costOverrides,
    })

    // Latest physical dip for this tank on target date (or latest overall up to end of dateTo)
    const tankDipsAll = inputs.dipReadings
      .filter((d) => {
        if (d.station_id !== tank.stationId) return false
        const ts = new Date(d.created_at).getTime()
        if (ts > asOfEndMs) return false
        const resolved = resolveTankForDip(
          d as unknown as Parameters<typeof resolveTankForDip>[0],
          effectiveTanks,
          inputs.pumps
        )
        return resolved ? resolved.tankId === tank.tankId : d.fuel_type_id === tank.fuelTypeId
      })
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())

    const sameDayDip = tankDipsAll.find((d) =>
      isInDateRange(d.created_at, effectiveDateFrom, effectiveDateTo)
    )

    // Book level using computeStartShiftBaseline or refills - sales anchor
    const baseline = computeStartShiftBaseline({
      stationId: tank.stationId,
      pumpId: tank.linkedPumpIds[0] || 0,
      fuelTypeId: tank.fuelTypeId || 0,
      exactFuelPrice: unitRate,
      pumpShifts: inputs.shifts as ClosedShiftBaselineSource[],
      dipReadings: inputs.dipReadings as DipReadingRow[],
      refills: inputs.refills as TankRefillRow[],
      sales: inputs.sales,
      allTanks: effectiveTanks,
      pumps: inputs.pumps,
    })

    const bookLiters = Math.max(0, Number(baseline.autoOpeningDipLiters.toFixed(2)))
    const latestDip = sameDayDip || tankDipsAll[0] || null
    const overrideDip = manualDipOverrides?.[tank.tankId]
    const physicalDipLiters =
      overrideDip != null && Number.isFinite(overrideDip) && overrideDip >= 0
        ? Number(overrideDip.toFixed(2))
        : sameDayDip
        ? Number(Number(sameDayDip.reading_liters || 0).toFixed(2))
        : bookLiters > 0
        ? bookLiters
        : latestDip
        ? Number(Number(latestDip.reading_liters || 0).toFixed(2))
        : 0

    const dipSource: DirectorsTankLine["dipSource"] =
      overrideDip != null && Number.isFinite(overrideDip)
        ? "manual_override"
        : sameDayDip
        ? "physical_dip"
        : "calculated_book"

    const refillsInWindow = inputs.refills
      .filter((r) => {
        if (stationId && r.station_id !== stationId) return false
        if (!isInDateRange(r.delivery_date || r.created_at, effectiveDateFrom, effectiveDateTo)) return false
        const resolved = resolveTankForRefill(r, effectiveTanks)
        return resolved ? resolved.tankId === tank.tankId : r.fuel_type_id === tank.fuelTypeId
      })
      .reduce((sum, r) => sum + Number(r.quantity_liters || 0), 0)

    const stockValueCostKes =
      costInfo.costPerLiter > 0 ? Number((physicalDipLiters * costInfo.costPerLiter).toFixed(2)) : 0
    const stockValueSalesKes = unitRate > 0 ? Number((physicalDipLiters * unitRate).toFixed(2)) : 0

    return {
      tankId: tank.tankId,
      shortCode: deriveShortTankCode(tank, idx),
      tankName: tank.tankName,
      stationId: tank.stationId,
      stationName: st?.station_name || "Station",
      fuelTypeId: tank.fuelTypeId,
      fuelName,
      colorCode: ft?.color_code || "#2563eb",
      capacityLiters: Number(tank.capacityLiters || 20000),
      physicalDipLiters,
      bookDipLiters: bookLiters,
      dipDeltaLiters: Number((physicalDipLiters - bookLiters).toFixed(2)),
      dipSource,
      dipTimestamp: latestDip?.created_at || null,
      refillsLiters: Number(refillsInWindow.toFixed(2)),
      pricePerLiter: unitRate,
      costPerLiter: costInfo.costPerLiter,
      stockValueCostKes,
      stockValueSalesKes,
      estMarginKes:
        costInfo.costPerLiter > 0 ? Number((stockValueSalesKes - stockValueCostKes).toFixed(2)) : 0,
      fillPct:
        tank.capacityLiters > 0
          ? Math.min(100, Math.round((physicalDipLiters / tank.capacityLiters) * 100))
          : 0,
      linkedPumpNames: tank.linkedPumpIds
        .map((pid) => pumpMap.get(pid)?.pump_name)
        .filter(Boolean) as string[],
    }
  })

  // 4B. Combine Pumps / Dispenser Meters Grouped by Underground Tank
  const tankLineById = new Map(tanks.map((t) => [t.tankId, t]))
  const tankMeterGroupMap = new Map<string, DirectorsTankMeterGroup>()

  for (const tLine of tanks) {
    const tMeters = meters.filter((m) => m.tankId === tLine.tankId)
    if (tMeters.length === 0) continue
    const sold = Number(tMeters.reduce((s, m) => s + m.meterSoldLiters, 0).toFixed(3))
    const pos = Number(tMeters.reduce((s, m) => s + m.posSoldLiters, 0).toFixed(3))
    const salesK = Number(tMeters.reduce((s, m) => s + m.salesValueKes, 0).toFixed(2))
    const costK = Number(tMeters.reduce((s, m) => s + m.costValueKes, 0).toFixed(2))
    const profitK = costK > 0 ? Number((salesK - costK).toFixed(2)) : 0
    const attSet = new Set<string>()
    tMeters.forEach((m) => m.attendants.forEach((a) => attSet.add(a)))
    const liveCnt = tMeters.reduce((s, m) => s + (m.liveCount > 0 ? 1 : 0), 0)
    const nzCnt = tMeters.reduce((s, m) => s + m.nozzles.filter((n) => n.soldLiters > 0 || n.openMeter > 0).length, 0)

    tankMeterGroupMap.set(`tank_${tLine.tankId}`, {
      key: `tank_${tLine.tankId}`,
      tankId: tLine.tankId,
      tankShortCode: tLine.shortCode,
      tankName: tLine.tankName,
      stationId: tLine.stationId,
      stationName: tLine.stationName,
      fuelTypeId: tLine.fuelTypeId,
      fuelName: tLine.fuelName,
      colorCode: tLine.colorCode,
      pricePerLiter: tLine.pricePerLiter || (sold > 0 ? Number((salesK / sold).toFixed(2)) : tMeters[0].pricePerLiter),
      costPerLiter: tLine.costPerLiter || tMeters[0].costPerLiter,
      physicalDipLiters: tLine.physicalDipLiters,
      fillPct: tLine.fillPct,
      meterSoldLiters: sold,
      posSoldLiters: pos,
      meterVsPosGapLiters: Number((sold - pos).toFixed(3)),
      salesValueKes: salesK,
      costValueKes: costK,
      profitKes: profitK,
      pumpCount: tMeters.length,
      nozzleCount: nzCnt || tMeters.length * 2,
      liveCount: liveCnt,
      attendants: Array.from(attSet),
      pumps: tMeters,
    })
  }

  for (const m of meters) {
    if (m.tankId != null && tankMeterGroupMap.has(`tank_${m.tankId}`)) continue
    const fallbackKey =
      m.tankId != null ? `tank_${m.tankId}` : `fuel_${m.stationId}_${m.fuelTypeId ?? m.tankShortCode}`
    let grp = tankMeterGroupMap.get(fallbackKey)
    const matchedTank = m.tankId != null ? tankLineById.get(m.tankId) : undefined
    if (!grp) {
      grp = {
        key: fallbackKey,
        tankId: m.tankId,
        tankShortCode: m.tankShortCode,
        tankName: m.tankName,
        stationId: m.stationId,
        stationName: m.stationName,
        fuelTypeId: m.fuelTypeId,
        fuelName: m.fuelName,
        colorCode: m.colorCode,
        pricePerLiter: m.pricePerLiter,
        costPerLiter: m.costPerLiter,
        physicalDipLiters: matchedTank?.physicalDipLiters ?? 0,
        fillPct: matchedTank?.fillPct ?? 0,
        meterSoldLiters: 0,
        posSoldLiters: 0,
        meterVsPosGapLiters: 0,
        salesValueKes: 0,
        costValueKes: 0,
        profitKes: 0,
        pumpCount: 0,
        nozzleCount: 0,
        liveCount: 0,
        attendants: [],
        pumps: [],
      }
      tankMeterGroupMap.set(fallbackKey, grp)
    }
    grp.pumps.push(m)
    grp.pumpCount = grp.pumps.length
    grp.nozzleCount = grp.pumps.reduce(
      (s, pm) => s + (pm.nozzles.filter((n) => n.soldLiters > 0 || n.openMeter > 0).length || 2),
      0
    )
    grp.meterSoldLiters = Number((grp.meterSoldLiters + m.meterSoldLiters).toFixed(3))
    grp.posSoldLiters = Number((grp.posSoldLiters + m.posSoldLiters).toFixed(3))
    grp.meterVsPosGapLiters = Number((grp.meterSoldLiters - grp.posSoldLiters).toFixed(3))
    grp.salesValueKes = Number((grp.salesValueKes + m.salesValueKes).toFixed(2))
    grp.costValueKes = Number((grp.costValueKes + m.costValueKes).toFixed(2))
    grp.profitKes = grp.costValueKes > 0 ? Number((grp.salesValueKes - grp.costValueKes).toFixed(2)) : 0
    if (m.liveCount > 0) grp.liveCount += 1
    for (const att of m.attendants) {
      if (!grp.attendants.includes(att)) grp.attendants.push(att)
    }
  }

  const tankMeters: DirectorsTankMeterGroup[] = Array.from(tankMeterGroupMap.values())

  // 5. LPG Gases (KG & Value)
  const gasMap = new Map(inputs.gases.map((g) => [g.gas_id, g]))
  const filteredGasSales = inputs.gasSales.filter((gs) => {
    if (stationId && gs.station_id != null && gs.station_id !== stationId) return false
    const ts = gs.sale_time || gs.created_at
    if (!isInDateRange(ts, effectiveDateFrom, effectiveDateTo)) return false
    return matchesShiftWindow(ts, shiftWindow)
  })

  const lpgAggMap = new Map<number, DirectorsRetailProductLine>()
  let lpgCash = 0
  let lpgMpesa = 0
  let lpgCredit = 0
  let lpgCard = 0

  for (const gs of filteredGasSales) {
    const item = gasMap.get(gs.gas_id)
    const qty = Number(gs.quantity || 1)
    const kgPerUnit = Number(item?.weight_kg || 0)
    const kg = Number((qty * kgPerUnit).toFixed(2))
    const rev = Number(gs.total_amount || qty * (gs.unit_price || item?.selling_price || 0))
    const unitCost = Number(item?.buying_price || 0)
    const cost = unitCost > 0 ? Number((qty * unitCost).toFixed(2)) : 0

    let line = lpgAggMap.get(gs.gas_id)
    if (!line) {
      line = {
        id: gs.gas_id,
        code: item?.gas_code || `GAS-${gs.gas_id}`,
        name: item?.gas_name || `Gas #${gs.gas_id}`,
        qtyUnits: 0,
        volumeValue: 0,
        volumeUnit: "KG",
        unitPrice: Number(gs.unit_price || item?.selling_price || 0),
        unitCost,
        totalSalesKes: 0,
        totalCostKes: 0,
        profitKes: 0,
      }
      lpgAggMap.set(gs.gas_id, line)
    }
    line.qtyUnits += qty
    line.volumeValue = Number((line.volumeValue + kg).toFixed(2))
    line.totalSalesKes = Number((line.totalSalesKes + rev).toFixed(2))
    line.totalCostKes = Number((line.totalCostKes + cost).toFixed(2))
    line.profitKes = unitCost > 0 ? Number((line.totalSalesKes - line.totalCostKes).toFixed(2)) : 0

    const pm = String(gs.payment_method || "MPESA").toUpperCase()
    if (pm === "MPESA" || pm === "M-PESA") lpgMpesa += rev
    else if (pm === "CREDIT") lpgCredit += rev
    else if (pm.includes("CARD") || pm.includes("VISA")) lpgCard += rev
    else lpgCash += rev
  }

  // Fallback check: if gas_sales table returned 0 rows, also check [SHIFT_SUMMARY] gasesLines on matching shifts
  let summaryLpgUnits = 0
  let summaryLpgKg = 0
  let summaryLpgKes = 0
  if (filteredGasSales.length === 0) {
    const seenSummaryKeys = new Set<string>()
    for (const sh of relevantShifts) {
      const sum = parseShiftSummaryNotes(sh.handover_notes)
      if (!sum || !sum.gasesLines || sum.gasesLines.length === 0) continue
      const key = `${sum.attendantId}_${sum.recordedAt}`
      if (seenSummaryKeys.has(key)) continue
      seenSummaryKeys.add(key)
      for (const gl of sum.gasesLines) {
        const kgMatch = gl.item.match(/(\d+(?:\.\d+)?)\s*kg/i)
        const kgEach = kgMatch ? Number(kgMatch[1]) : 13
        summaryLpgUnits += Number(gl.qty || 1)
        summaryLpgKg += Number((Number(gl.qty || 1) * kgEach).toFixed(2))
        summaryLpgKes += Number(gl.amount || 0)
      }
    }
  }

  const lpgLines = Array.from(lpgAggMap.values()).sort((a, b) => b.totalSalesKes - a.totalSalesKes)
  const lpgTotalKgComputed =
    lpgLines.length > 0 ? lpgLines.reduce((s, l) => s + l.volumeValue, 0) : summaryLpgKg
  const lpgTotalKg =
    manualLpgKgOverride != null && Number.isFinite(manualLpgKgOverride)
      ? Number(manualLpgKgOverride.toFixed(2))
      : Number(lpgTotalKgComputed.toFixed(2))
  const lpgTotalUnits = lpgLines.length > 0 ? lpgLines.reduce((s, l) => s + l.qtyUnits, 0) : summaryLpgUnits
  const lpgSalesKes = lpgLines.length > 0 ? lpgLines.reduce((s, l) => s + l.totalSalesKes, 0) : summaryLpgKes
  const lpgCostKes = lpgLines.reduce((s, l) => s + l.totalCostKes, 0)

  // 6. Lubricants (Liters & Value)
  const lubMap = new Map(inputs.lubricants.map((l) => [l.lubricant_id, l]))
  const filteredLubeSales = inputs.lubeSales.filter((ls) => {
    if (stationId && ls.station_id != null && ls.station_id !== stationId) return false
    const ts = ls.sale_time || ls.created_at
    if (!isInDateRange(ts, effectiveDateFrom, effectiveDateTo)) return false
    return matchesShiftWindow(ts, shiftWindow)
  })

  const lubAggMap = new Map<number, DirectorsRetailProductLine>()
  let lubCash = 0
  let lubMpesa = 0
  let lubCredit = 0
  let lubCard = 0

  for (const ls of filteredLubeSales) {
    const item = lubMap.get(ls.lubricant_id)
    const qty = Number(ls.quantity || 1)
    const litersEach = computeLubricantLitersPerUnit(item)
    const liters = Number((qty * litersEach).toFixed(3))
    const rev = Number(ls.total_amount || qty * (ls.unit_price || item?.selling_price || 0))
    const unitCost = Number(item?.buying_price || 0)
    const cost = unitCost > 0 ? Number((qty * unitCost).toFixed(2)) : 0

    let line = lubAggMap.get(ls.lubricant_id)
    if (!line) {
      line = {
        id: ls.lubricant_id,
        code: item?.lubricant_code || `LB-${ls.lubricant_id}`,
        name: item?.lubricant_name || `Lubricant #${ls.lubricant_id}`,
        qtyUnits: 0,
        volumeValue: 0,
        volumeUnit: "L",
        unitPrice: Number(ls.unit_price || item?.selling_price || 0),
        unitCost,
        totalSalesKes: 0,
        totalCostKes: 0,
        profitKes: 0,
      }
      lubAggMap.set(ls.lubricant_id, line)
    }
    line.qtyUnits += qty
    line.volumeValue = Number((line.volumeValue + liters).toFixed(3))
    line.totalSalesKes = Number((line.totalSalesKes + rev).toFixed(2))
    line.totalCostKes = Number((line.totalCostKes + cost).toFixed(2))
    line.profitKes = unitCost > 0 ? Number((line.totalSalesKes - line.totalCostKes).toFixed(2)) : 0

    const pm = String(ls.payment_method || "CASH").toUpperCase()
    if (pm === "MPESA" || pm === "M-PESA") lubMpesa += rev
    else if (pm === "CREDIT") lubCredit += rev
    else if (pm.includes("CARD") || pm.includes("VISA")) lubCard += rev
    else lubCash += rev
  }

  let summaryLubeUnits = 0
  let summaryLubeLiters = 0
  let summaryLubeKes = 0
  if (filteredLubeSales.length === 0) {
    const seenSummaryKeys = new Set<string>()
    for (const sh of relevantShifts) {
      const sum = parseShiftSummaryNotes(sh.handover_notes)
      if (!sum || !sum.lubesLines || sum.lubesLines.length === 0) continue
      const key = `${sum.attendantId}_${sum.recordedAt}`
      if (seenSummaryKeys.has(key)) continue
      seenSummaryKeys.add(key)
      for (const ll of sum.lubesLines) {
        const lMatch = ll.item.match(/(\d+(?:\.\d+)?)\s*(ml|l|ltr)/i)
        const eachL = lMatch
          ? lMatch[2].toLowerCase() === "ml"
            ? Number(lMatch[1]) / 1000
            : Number(lMatch[1])
          : 1
        summaryLubeUnits += Number(ll.qty || 1)
        summaryLubeLiters += Number((Number(ll.qty || 1) * eachL).toFixed(3))
        summaryLubeKes += Number(ll.amount || 0)
      }
    }
  }

  const lubesLines = Array.from(lubAggMap.values()).sort((a, b) => b.totalSalesKes - a.totalSalesKes)
  const lubesTotalLitersComputed =
    lubesLines.length > 0 ? lubesLines.reduce((s, l) => s + l.volumeValue, 0) : summaryLubeLiters
  const lubesTotalLiters =
    manualLubesLitersOverride != null && Number.isFinite(manualLubesLitersOverride)
      ? Number(manualLubesLitersOverride.toFixed(3))
      : Number(lubesTotalLitersComputed.toFixed(3))
  const lubesTotalUnits = lubesLines.length > 0 ? lubesLines.reduce((s, l) => s + l.qtyUnits, 0) : summaryLubeUnits
  const lubesSalesKes = lubesLines.length > 0 ? lubesLines.reduce((s, l) => s + l.totalSalesKes, 0) : summaryLubeKes
  const lubesCostKes = lubesLines.reduce((s, l) => s + l.totalCostKes, 0)

  // 7. Tender Breakdown (Cash / M-Pesa / Credit / Visa) + Expenses & Drops
  let fuelCash = 0
  let fuelMpesa = 0
  let fuelCredit = 0
  let fuelCard = 0

  for (const s of filteredFuelSales) {
    const amt = Number(s.total_amount || s.amount || 0)
    const pm = String(s.payment_method || "CASH").toUpperCase()
    const status = String(s.transaction_status || "").toUpperCase()
    if (pm === "MPESA" || pm === "M-PESA") fuelMpesa += amt
    else if (pm === "CREDIT" || status === "CREDIT") fuelCredit += amt
    else if (pm.includes("CARD") || pm.includes("VISA") || pm.includes("PDQ")) fuelCard += amt
    else fuelCash += amt
  }

  // If POS sales rows are partial vs meter readings, compute shift-level tender totals as fallback if higher
  const shiftReportedMpesa = relevantShifts.reduce((s, sh) => s + Number(sh.mpesa_sales || 0), 0)
  const shiftReportedCredit = relevantShifts.reduce((s, sh) => s + Number(sh.credit_sales || 0), 0)
  const shiftReportedCash = relevantShifts.reduce((s, sh) => s + Number(sh.cash_sales || 0), 0)

  const totalMeterSalesLiters = Number(meters.reduce((s, m) => s + m.meterSoldLiters, 0).toFixed(3))
  const totalPosSalesLiters = Number(meters.reduce((s, m) => s + m.posSoldLiters, 0).toFixed(3))
  const totalFuelSalesKes = Number(meters.reduce((s, m) => s + m.salesValueKes, 0).toFixed(2))
  const totalFuelCostKes = Number(meters.reduce((s, m) => s + m.costValueKes, 0).toFixed(2))
  const totalFuelProfitKes = totalFuelCostKes > 0 ? Number((totalFuelSalesKes - totalFuelCostKes).toFixed(2)) : 0

  const pmsMeters = meters.filter((m) => deriveShortGradePrefix(m.fuelName) === "PMS")
  const agoMeters = meters.filter((m) => deriveShortGradePrefix(m.fuelName) === "AGO")

  const cashSalesKes = Number(
    ((fuelCash > 0 ? fuelCash : shiftReportedCash) + lpgCash + lubCash).toFixed(2)
  )
  const mpesaSalesKes = Number(
    ((fuelMpesa > 0 ? fuelMpesa : shiftReportedMpesa) + lpgMpesa + lubMpesa).toFixed(2)
  )
  const creditSalesKes = Number(
    ((fuelCredit > 0 ? fuelCredit : shiftReportedCredit) + lpgCredit + lubCredit).toFixed(2)
  )
  const cardSalesKes = Number((fuelCard + lpgCard + lubCard).toFixed(2))

  const filteredExpensesList = inputs.expenses.filter((ex) => {
    if (stationId && ex.station_id != null && ex.station_id !== stationId) return false
    if (String(ex.status || "").toUpperCase() === "REJECTED") return false
    return isInDateRange(ex.expense_date || ex.created_at, effectiveDateFrom, effectiveDateTo)
  })
  const expensesKes = filteredExpensesList.reduce((s, ex) => s + Number(ex.amount || 0), 0)

  const filteredCashDropsList = inputs.cashDrops.filter((cd) => {
    if (stationId && cd.station_id != null && cd.station_id !== stationId) return false
    return isInDateRange(cd.drop_time || cd.created_at, effectiveDateFrom, effectiveDateTo)
  })
  const cashDropsKes = filteredCashDropsList.reduce((s, cd) => s + Number(cd.amount || 0), 0)

  const filteredRefillsInWindow = inputs.refills.filter((r) => {
    if (stationId && r.station_id !== stationId) return false
    return isInDateRange(r.delivery_date || r.created_at, effectiveDateFrom, effectiveDateTo)
  })

  const grandTotalRevenueKes = Number((totalFuelSalesKes + lpgSalesKes + lubesSalesKes).toFixed(2))
  const grandTotalCostKes = Number((totalFuelCostKes + lpgCostKes + lubesCostKes).toFixed(2))
  const grandTotalGrossProfitKes =
    grandTotalCostKes > 0 ? Number((grandTotalRevenueKes - grandTotalCostKes).toFixed(2)) : 0
  const grossMarginPct =
    grandTotalCostKes > 0 && grandTotalRevenueKes > 0
      ? Number(((grandTotalGrossProfitKes / grandTotalRevenueKes) * 100).toFixed(1))
      : 0

  const netCashExpectedKes = Math.max(0, Number((cashSalesKes - expensesKes - cashDropsKes).toFixed(2)))

  const totalDipLiters = Number(tanks.reduce((s, t) => s + t.physicalDipLiters, 0).toFixed(2))
  const totalDipCapacityLiters = tanks.reduce((s, t) => s + t.capacityLiters, 0)
  const totalDipCostValueKes = Number(tanks.reduce((s, t) => s + t.stockValueCostKes, 0).toFixed(2))
  const totalDipSalesValueKes = Number(tanks.reduce((s, t) => s + t.stockValueSalesKes, 0).toFixed(2))
  const totalDipMarginKes =
    totalDipCostValueKes > 0 ? Number((totalDipSalesValueKes - totalDipCostValueKes).toFixed(2)) : 0

  // 8. Build Nozzlewise Summary Ledger (Nozzle A & B across every dispenser)
  const nozzleRows: DirectorsNozzleSummaryLine[] = meters.flatMap((m) =>
    m.nozzles.map((nz) => {
      const salesK = nz.salesKes > 0 ? nz.salesKes : Number((nz.soldLiters * m.pricePerLiter).toFixed(2))
      const costK = m.costPerLiter > 0 ? Number((nz.soldLiters * m.costPerLiter).toFixed(2)) : 0
      const profitK = m.costPerLiter > 0 ? Number((salesK - costK).toFixed(2)) : 0
      return {
        pumpId: m.pumpId,
        pumpShortCode: m.shortCode,
        pumpName: m.pumpName,
        fuelName: m.fuelName,
        colorCode: m.colorCode,
        nozzleNumber: nz.nozzleNumber,
        nozzleLetter: nz.nozzleLetter,
        nozzleLabel: nz.nozzleLabel,
        openMeter: nz.openMeter,
        closeMeter: nz.closeMeter,
        soldLiters: nz.soldLiters,
        pricePerLiter: m.pricePerLiter,
        costPerLiter: m.costPerLiter,
        salesKes: salesK,
        costKes: costK,
        profitKes: profitK,
        isLive: nz.isLive,
      }
    })
  )

  // 9. Build Per-Shift Rows (Shiftwise & Attendant Accountability)
  const meterCodeByPumpId = new Map(meters.map((m) => [m.pumpId, m.shortCode]))
  const shiftRows: DirectorsShiftLine[] = [...relevantShifts]
    .sort((a, b) => new Date(b.opening_time).getTime() - new Date(a.opening_time).getTime())
    .map((sh) => {
      const p = pumpMap.get(sh.pump_id)
      const safeStationId = Number(sh.station_id ?? p?.station_id ?? primaryStation?.station_id ?? 1)
      const fuelMeta = p?.fuel_type_id ? fuelMap.get(p.fuel_type_id) : undefined
      const stMeta = stationMap.get(safeStationId)
      const shPumpFuel = normalizeJoin(sh.pump)?.fuel_type
      const fuelName = fuelMeta?.fuel_name || normalizeJoin(shPumpFuel)?.fuel_name || "Fuel"
      const colorCode = fuelMeta?.color_code || "#2563eb"
      const unitRate = Number(sh.fuel_price_per_liter || fuelMeta?.price_per_liter || 0)
      const costInfo = resolveFuelLandingCostPerLiter({
        stationId: safeStationId,
        fuelTypeId: p?.fuel_type_id ?? null,
        refills: inputs.refills,
        costOverrides,
      })
      const meta = allShiftMetaMap.get(sh.pump_shift_id)
      const shiftType = meta?.shiftType || classifyShiftWindow(sh)
      const dateKey = meta?.dateKey || toNairobiDateKey(sh.opening_time || sh.closing_time)
      const configured = p
        ? getNozzlesForPump(p.pump_id, {
            fuel_type_id: p.fuel_type_id,
            fuel_name: fuelName,
            price_per_liter: unitRate,
            color_code: colorCode,
          })
        : getNozzlesForPump(sh.pump_id)

      const dual = resolvePumpDualNozzles({
        pumpShiftId: sh.pump_shift_id,
        pumpId: sh.pump_id,
        openingReading: Number(sh.opening_reading || 0),
        closingReading: sh.closing_reading,
        fuelPrice: unitRate,
        fuelName,
        handoverNotes: sh.handover_notes,
        configuredLabels: [configured[0].nozzleLabel, configured[1].nozzleLabel],
        configuredFuelNames: [configured[0].fuelName, configured[1].fuelName],
        configuredPrices: [configured[0].pricePerLiter, configured[1].pricePerLiter],
      })

      const shAgg = salesByShiftId.get(sh.pump_shift_id)
      const posLiters = Number((shAgg?.liters || 0).toFixed(3))

      let aOpen = Number(dual[0].physicalMeter || sh.opening_reading || 0)
      let aClose = aOpen
      let aLiters = 0
      let bOpen = Number(dual[1].physicalMeter || 0)
      let bClose = bOpen
      let bLiters = 0

      if (!sh.is_closed) {
        const liveN = parseNozzleLiveNotes(sh.handover_notes)
        aLiters = liveN ? liveN.a : posLiters
        bLiters = liveN ? liveN.b : 0
        aClose = Number((aOpen + aLiters).toFixed(3))
        bClose = Number((bOpen + bLiters).toFixed(3))
      } else {
        const closeAudit = parseClosingAuditNotes(sh.handover_notes)
        const summary = parseShiftSummaryNotes(sh.handover_notes)
        const c1 = closeAudit?.nozzles?.find((n) => Number(n.nozzleNumber) === 1)
        const c2 = closeAudit?.nozzles?.find((n) => Number(n.nozzleNumber) === 2)
        const sumLines = (summary?.nozzles || []).filter((n) => Number(n.pumpShiftId) === Number(sh.pump_shift_id))
        const s1 = sumLines.find((n) => Number(n.nozzleNumber) === 1) || sumLines[0]
        const s2 = sumLines.find((n) => Number(n.nozzleNumber) === 2) || sumLines.find((n) => /b|\b2\b/i.test(n.nozzleLabel || ""))

        if (c1 || c2) {
          aOpen = Number(c1?.startMeter ?? aOpen)
          aClose = Number(c1?.stopMeter ?? aOpen)
          aLiters = Number(c1?.soldLiters ?? Math.max(0, exactDecimalDiff(aClose, aOpen)))
          bOpen = Number(c2?.startMeter ?? bOpen)
          bClose = Number(c2?.stopMeter ?? bOpen)
          bLiters = Number(c2?.soldLiters ?? Math.max(0, exactDecimalDiff(bClose, bOpen)))
        } else if (s1 || s2) {
          aOpen = Number(s1?.startMeter ?? aOpen)
          aClose = Number(s1?.manualStopMeter ?? s1?.stopMeter ?? aOpen)
          aLiters = Number(s1?.totalLiters ?? Math.max(0, exactDecimalDiff(aClose, aOpen)))
          bOpen = Number(s2?.startMeter ?? bOpen)
          bClose = Number(s2?.manualStopMeter ?? s2?.stopMeter ?? bOpen)
          bLiters = Number(s2?.totalLiters ?? Math.max(0, exactDecimalDiff(bClose, bOpen)))
        } else {
          aOpen = Number(sh.opening_reading || 0)
          aClose = Number(sh.closing_reading ?? aOpen)
          aLiters =
            sh.total_liters != null && sh.total_liters > 0
              ? Number(sh.total_liters)
              : Math.max(0, exactDecimalDiff(aClose, aOpen))
        }
      }

      const meterLiters = Number((aLiters + bLiters).toFixed(3))
      const salesKes =
        Number(sh.total_sales || 0) > 0 && sh.is_closed
          ? Number(Number(sh.total_sales).toFixed(2))
          : shAgg && shAgg.amount > 0 && Math.abs(meterLiters - posLiters) < 0.25
            ? Number(shAgg.amount.toFixed(2))
            : Number((meterLiters * unitRate).toFixed(2))
      const costKes = costInfo.costPerLiter > 0 ? Number((meterLiters * costInfo.costPerLiter).toFixed(2)) : 0
      const profitKes = costInfo.costPerLiter > 0 ? Number((salesKes - costKes).toFixed(2)) : 0

      const cashK = shAgg && shAgg.amount > 0 ? shAgg.cash : Number(sh.cash_sales || 0)
      const mpesaK = sh.is_closed
        ? Math.max(Number(sh.mpesa_sales || 0), shAgg?.mpesa || 0)
        : shAgg && shAgg.amount > 0
          ? shAgg.mpesa
          : Number(sh.mpesa_sales || 0)
      const creditK = shAgg && shAgg.amount > 0 ? shAgg.credit : Number(sh.credit_sales || 0)
      const cardK = shAgg ? shAgg.card : 0

      const att = normalizeJoin(sh.attendant)
      return {
        pumpShiftId: sh.pump_shift_id,
        dateKey,
        dateDisplay: formatSlashDateDMY(dateKey),
        shiftType,
        openTimeDisplay: formatEatTime(sh.opening_time),
        closeTimeDisplay: sh.is_closed ? formatEatTime(sh.closing_time) : "LIVE",
        isClosed: sh.is_closed,
        stationId: safeStationId,
        stationName: stMeta?.station_name || "Station",
        pumpId: sh.pump_id,
        pumpShortCode: meterCodeByPumpId.get(sh.pump_id) || `P${sh.pump_id}`,
        pumpName: p?.pump_name || normalizeJoin(sh.pump)?.pump_name || `Pump #${sh.pump_id}`,
        fuelName,
        colorCode,
        attendantName: att?.full_name || "Unassigned",
        nozzleAOpen: Number(aOpen.toFixed(3)),
        nozzleAClose: Number(aClose.toFixed(3)),
        nozzleALiters: Number(aLiters.toFixed(3)),
        nozzleBOpen: Number(bOpen.toFixed(3)),
        nozzleBClose: Number(bClose.toFixed(3)),
        nozzleBLiters: Number(bLiters.toFixed(3)),
        meterLiters,
        posLiters,
        meterPosGapLiters: Number((meterLiters - posLiters).toFixed(3)),
        pricePerLiter: unitRate,
        costPerLiter: costInfo.costPerLiter,
        salesKes,
        costKes,
        profitKes,
        cashKes: Number(cashK.toFixed(2)),
        mpesaKes: Number(mpesaK.toFixed(2)),
        creditKes: Number(creditK.toFixed(2)),
        cardKes: Number(cardK.toFixed(2)),
        expensesKes: Number(Number(sh.shift_expenses || 0).toFixed(2)),
        cashVarianceKes: Number(Number(sh.cash_variance || 0).toFixed(2)),
      }
    })

  // 10. Build Shiftwise Window Subtotals (DAY SHIFT vs NIGHT SHIFT)
  const buildShiftSubtotal = (type: "day" | "night"): DirectorsShiftWindowSubtotal => {
    const rowsForWin = shiftRows.filter((r) => r.shiftType === type)
    const pmsL = rowsForWin
      .filter((r) => deriveShortGradePrefix(r.fuelName) === "PMS")
      .reduce((s, r) => s + r.meterLiters, 0)
    const agoL = rowsForWin
      .filter((r) => deriveShortGradePrefix(r.fuelName) === "AGO")
      .reduce((s, r) => s + r.meterLiters, 0)
    const mL = rowsForWin.reduce((s, r) => s + r.meterLiters, 0)
    const pL = rowsForWin.reduce((s, r) => s + r.posLiters, 0)
    const fSales = rowsForWin.reduce((s, r) => s + r.salesKes, 0)
    const fCost = rowsForWin.reduce((s, r) => s + r.costKes, 0)
    const fProf = fCost > 0 ? fSales - fCost : 0

    let winLpgKg = 0
    let winLpgSales = 0
    let winLpgCash = 0
    let winLpgMpesa = 0
    let winLpgCredit = 0
    let winLpgCard = 0
    for (const gs of filteredGasSales) {
      const ts = gs.sale_time || gs.created_at
      if (!matchesShiftWindow(ts, type)) continue
      const item = gasMap.get(gs.gas_id)
      const qty = Number(gs.quantity || 1)
      winLpgKg += qty * Number(item?.weight_kg || 0)
      const rev = Number(gs.total_amount || qty * (gs.unit_price || item?.selling_price || 0))
      winLpgSales += rev
      const pm = String(gs.payment_method || "MPESA").toUpperCase()
      if (pm === "MPESA" || pm === "M-PESA") winLpgMpesa += rev
      else if (pm === "CREDIT") winLpgCredit += rev
      else if (pm.includes("CARD") || pm.includes("VISA")) winLpgCard += rev
      else winLpgCash += rev
    }

    let winLubL = 0
    let winLubSales = 0
    let winLubCash = 0
    let winLubMpesa = 0
    let winLubCredit = 0
    let winLubCard = 0
    for (const ls of filteredLubeSales) {
      const ts = ls.sale_time || ls.created_at
      if (!matchesShiftWindow(ts, type)) continue
      const item = lubMap.get(ls.lubricant_id)
      const qty = Number(ls.quantity || 1)
      winLubL += qty * computeLubricantLitersPerUnit(item)
      const rev = Number(ls.total_amount || qty * (ls.unit_price || item?.selling_price || 0))
      winLubSales += rev
      const pm = String(ls.payment_method || "CASH").toUpperCase()
      if (pm === "MPESA" || pm === "M-PESA") winLubMpesa += rev
      else if (pm === "CREDIT") winLubCredit += rev
      else if (pm.includes("CARD") || pm.includes("VISA")) winLubCard += rev
      else winLubCash += rev
    }

    const totalRev = Number((fSales + winLpgSales + winLubSales).toFixed(2))
    return {
      shiftType: type,
      label: type === "day" ? "DAY SHIFT TOTAL" : "NIGHT SHIFT TOTAL",
      shiftCount: rowsForWin.length,
      liveCount: rowsForWin.filter((r) => !r.isClosed).length,
      pmsLiters: Number(pmsL.toFixed(3)),
      agoLiters: Number(agoL.toFixed(3)),
      meterLiters: Number(mL.toFixed(3)),
      posLiters: Number(pL.toFixed(3)),
      fuelSalesKes: Number(fSales.toFixed(2)),
      fuelCostKes: Number(fCost.toFixed(2)),
      fuelProfitKes: Number(fProf.toFixed(2)),
      lpgKg: Number(winLpgKg.toFixed(2)),
      lpgSalesKes: Number(winLpgSales.toFixed(2)),
      lubesLiters: Number(winLubL.toFixed(3)),
      lubesSalesKes: Number(winLubSales.toFixed(2)),
      totalRevenueKes: totalRev,
      cashKes: Number((rowsForWin.reduce((s, r) => s + r.cashKes, 0) + winLpgCash + winLubCash).toFixed(2)),
      mpesaKes: Number((rowsForWin.reduce((s, r) => s + r.mpesaKes, 0) + winLpgMpesa + winLubMpesa).toFixed(2)),
      creditKes: Number((rowsForWin.reduce((s, r) => s + r.creditKes, 0) + winLpgCredit + winLubCredit).toFixed(2)),
      cardKes: Number((rowsForWin.reduce((s, r) => s + r.cardKes, 0) + winLpgCard + winLubCard).toFixed(2)),
      expensesKes: Number(rowsForWin.reduce((s, r) => s + r.expensesKes, 0).toFixed(2)),
    }
  }

  const shiftWindowSubtotals: DirectorsShiftWindowSubtotal[] = (
    shiftWindow === "all" ? (["day", "night"] as const) : ([shiftWindow] as const)
  ).map(buildShiftSubtotal)

  // 11. Build Datewise Daily Breakdown (every calendar date in range, newest first)
  const dateKeySet = new Set<string>()
  for (const sr of shiftRows) if (sr.dateKey) dateKeySet.add(sr.dateKey)
  for (const s of filteredFuelSales) {
    const dk = getSaleOperationalDateKey(s)
    if (dk) dateKeySet.add(dk)
  }
  for (const gs of filteredGasSales) {
    const dk = toNairobiDateKey(gs.sale_time || gs.created_at)
    if (dk) dateKeySet.add(dk)
  }
  for (const ls of filteredLubeSales) {
    const dk = toNairobiDateKey(ls.sale_time || ls.created_at)
    if (dk) dateKeySet.add(dk)
  }
  for (const ex of filteredExpensesList) {
    const dk = toNairobiDateKey(ex.expense_date || ex.created_at)
    if (dk) dateKeySet.add(dk)
  }
  for (const cd of filteredCashDropsList) {
    const dk = toNairobiDateKey(cd.drop_time || cd.created_at)
    if (dk) dateKeySet.add(dk)
  }
  if (effectiveDateFrom === effectiveDateTo) {
    dateKeySet.add(effectiveDateFrom)
  } else if (dateKeySet.size === 0) {
    dateKeySet.add(effectiveDateTo)
  }

  const dateRows: DirectorsDateRow[] = Array.from(dateKeySet)
    .filter((dk) => dk >= effectiveDateFrom && dk <= effectiveDateTo)
    .sort((a, b) => b.localeCompare(a))
    .map((dk) => {
      const dayShifts = shiftRows.filter((sr) => sr.dateKey === dk)
      const shiftIdsOnDate = new Set(dayShifts.map((sr) => sr.pumpShiftId))
      // Include unshifted fuel POS sales stamped on dk so cash/mpesa stays complete
      const unshiftedFuelOnDate = filteredFuelSales.filter((s) => {
        if (s.pump_shift_id && shiftIdsOnDate.has(s.pump_shift_id)) return false
        return getSaleOperationalDateKey(s) === dk
      })

      let unshiftedL = 0
      let unshiftedPmsL = 0
      let unshiftedAgoL = 0
      let unshiftedAmt = 0
      let unshiftedCash = 0
      let unshiftedMpesa = 0
      let unshiftedCredit = 0
      let unshiftedCard = 0
      for (const s of unshiftedFuelOnDate) {
        const amt = Number(s.total_amount || s.amount || 0)
        const rate = Number(s.price_per_liter || 0)
        const lit = s.liters_sold && s.liters_sold > 0 ? Number(s.liters_sold) : amt > 0 && rate > 0 ? amt / rate : 0
        const ft = s.fuel_type_id ? fuelMap.get(s.fuel_type_id) : undefined
        const prefix = deriveShortGradePrefix(ft?.fuel_name || "")
        if (prefix === "PMS") unshiftedPmsL += lit
        else if (prefix === "AGO") unshiftedAgoL += lit
        unshiftedL += lit
        unshiftedAmt += amt
        const pm = String(s.payment_method || "CASH").toUpperCase()
        if (pm === "MPESA" || pm === "M-PESA") unshiftedMpesa += amt
        else if (pm === "CREDIT") unshiftedCredit += amt
        else if (pm.includes("CARD") || pm.includes("VISA")) unshiftedCard += amt
        else unshiftedCash += amt
      }

      const pmsL =
        dayShifts
          .filter((r) => deriveShortGradePrefix(r.fuelName) === "PMS")
          .reduce((s, r) => s + r.meterLiters, 0) + unshiftedPmsL
      const agoL =
        dayShifts
          .filter((r) => deriveShortGradePrefix(r.fuelName) === "AGO")
          .reduce((s, r) => s + r.meterLiters, 0) + unshiftedAgoL
      const mL = dayShifts.reduce((s, r) => s + r.meterLiters, 0) + unshiftedL
      const pL = dayShifts.reduce((s, r) => s + r.posLiters, 0) + unshiftedL
      const fSales = dayShifts.reduce((s, r) => s + r.salesKes, 0) + unshiftedAmt
      const fCost = dayShifts.reduce((s, r) => s + r.costKes, 0)
      const fProf = fCost > 0 ? fSales - fCost : 0

      let dayLpgKg = 0
      let dayLpgSales = 0
      let dayLpgCost = 0
      let dayLpgCash = 0
      let dayLpgMpesa = 0
      let dayLpgCredit = 0
      let dayLpgCard = 0
      for (const gs of filteredGasSales) {
        if (toNairobiDateKey(gs.sale_time || gs.created_at) !== dk) continue
        const item = gasMap.get(gs.gas_id)
        const qty = Number(gs.quantity || 1)
        dayLpgKg += qty * Number(item?.weight_kg || 0)
        const rev = Number(gs.total_amount || qty * (gs.unit_price || item?.selling_price || 0))
        dayLpgSales += rev
        dayLpgCost += qty * Number(item?.buying_price || 0)
        const pm = String(gs.payment_method || "MPESA").toUpperCase()
        if (pm === "MPESA" || pm === "M-PESA") dayLpgMpesa += rev
        else if (pm === "CREDIT") dayLpgCredit += rev
        else if (pm.includes("CARD") || pm.includes("VISA")) dayLpgCard += rev
        else dayLpgCash += rev
      }

      let dayLubL = 0
      let dayLubSales = 0
      let dayLubCost = 0
      let dayLubCash = 0
      let dayLubMpesa = 0
      let dayLubCredit = 0
      let dayLubCard = 0
      for (const ls of filteredLubeSales) {
        if (toNairobiDateKey(ls.sale_time || ls.created_at) !== dk) continue
        const item = lubMap.get(ls.lubricant_id)
        const qty = Number(ls.quantity || 1)
        dayLubL += qty * computeLubricantLitersPerUnit(item)
        const rev = Number(ls.total_amount || qty * (ls.unit_price || item?.selling_price || 0))
        dayLubSales += rev
        dayLubCost += qty * Number(item?.buying_price || 0)
        const pm = String(ls.payment_method || "CASH").toUpperCase()
        if (pm === "MPESA" || pm === "M-PESA") dayLubMpesa += rev
        else if (pm === "CREDIT") dayLubCredit += rev
        else if (pm.includes("CARD") || pm.includes("VISA")) dayLubCard += rev
        else dayLubCash += rev
      }

      // Single-day manual overrides apply when dk is the target single date
      if (effectiveDateFrom === effectiveDateTo && dk === effectiveDateFrom) {
        if (manualLpgKgOverride != null && Number.isFinite(manualLpgKgOverride)) dayLpgKg = manualLpgKgOverride
        if (manualLubesLitersOverride != null && Number.isFinite(manualLubesLitersOverride)) {
          dayLubL = manualLubesLitersOverride
        }
        if (dayLpgSales === 0 && lpgSalesKes > 0) dayLpgSales = lpgSalesKes
        if (dayLubSales === 0 && lubesSalesKes > 0) dayLubSales = lubesSalesKes
      }

      const dayCash = dayShifts.reduce((s, r) => s + r.cashKes, 0) + unshiftedCash + dayLpgCash + dayLubCash
      const dayMpesa = dayShifts.reduce((s, r) => s + r.mpesaKes, 0) + unshiftedMpesa + dayLpgMpesa + dayLubMpesa
      const dayCredit = dayShifts.reduce((s, r) => s + r.creditKes, 0) + unshiftedCredit + dayLpgCredit + dayLubCredit
      const dayCard = dayShifts.reduce((s, r) => s + r.cardKes, 0) + unshiftedCard + dayLpgCard + dayLubCard

      const dayExpenses = filteredExpensesList
        .filter((ex) => toNairobiDateKey(ex.expense_date || ex.created_at) === dk)
        .reduce((s, ex) => s + Number(ex.amount || 0), 0)
      const dayDrops = filteredCashDropsList
        .filter((cd) => toNairobiDateKey(cd.drop_time || cd.created_at) === dk)
        .reduce((s, cd) => s + Number(cd.amount || 0), 0)
      const dayRefills = filteredRefillsInWindow
        .filter((r) => toNairobiDateKey(r.delivery_date || r.created_at) === dk)
        .reduce((s, r) => s + Number(r.quantity_liters || 0), 0)

      // Closing Dips snapshot for this specific date dk
      const dkEndMs = new Date(`${dk}T23:59:59+03:00`).getTime()
      let totalDipOnDate = 0
      const dipParts: string[] = []
      if (dk === effectiveDateTo) {
        totalDipOnDate = totalDipLiters
        for (const t of tanks) {
          dipParts.push(`${t.shortCode}:${fmtNum(t.physicalDipLiters, 0, 0)}`)
        }
      } else {
        for (const t of tanks) {
          const dMatch = inputs.dipReadings
            .filter((d) => {
              if (d.station_id !== t.stationId) return false
              const ts = new Date(d.created_at).getTime()
              if (ts > dkEndMs) return false
              const res = resolveTankForDip(
                d as unknown as Parameters<typeof resolveTankForDip>[0],
                effectiveTanks,
                inputs.pumps
              )
              return res ? res.tankId === t.tankId : d.fuel_type_id === t.fuelTypeId
            })
            .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0]
          const val = dMatch ? Number(dMatch.reading_liters || 0) : t.bookDipLiters
          totalDipOnDate += val
          dipParts.push(`${t.shortCode}:${fmtNum(val, 0, 0)}`)
        }
      }

      const totRev = Number((fSales + dayLpgSales + dayLubSales).toFixed(2))
      const totCost = Number((fCost + dayLpgCost + dayLubCost).toFixed(2))
      const gp = totCost > 0 ? Number((totRev - totCost).toFixed(2)) : 0

      return {
        dateKey: dk,
        dateDisplay: formatSlashDateDMY(dk),
        shiftCount: dayShifts.length,
        dayShiftCount: dayShifts.filter((r) => r.shiftType === "day").length,
        nightShiftCount: dayShifts.filter((r) => r.shiftType === "night").length,
        pmsLiters: Number(pmsL.toFixed(3)),
        agoLiters: Number(agoL.toFixed(3)),
        meterLiters: Number(mL.toFixed(3)),
        posLiters: Number(pL.toFixed(3)),
        fuelSalesKes: Number(fSales.toFixed(2)),
        fuelCostKes: Number(fCost.toFixed(2)),
        fuelProfitKes: Number(fProf.toFixed(2)),
        lpgKg: Number(dayLpgKg.toFixed(2)),
        lpgSalesKes: Number(dayLpgSales.toFixed(2)),
        lubesLiters: Number(dayLubL.toFixed(3)),
        lubesSalesKes: Number(dayLubSales.toFixed(2)),
        totalRevenueKes: totRev,
        totalCostKes: totCost,
        grossProfitKes: gp,
        cashKes: Number(dayCash.toFixed(2)),
        mpesaKes: Number(dayMpesa.toFixed(2)),
        creditKes: Number(dayCredit.toFixed(2)),
        cardKes: Number(dayCard.toFixed(2)),
        expensesKes: Number(dayExpenses.toFixed(2)),
        cashDropsKes: Number(dayDrops.toFixed(2)),
        netCashKes: Math.max(0, Number((dayCash - dayExpenses - dayDrops).toFixed(2))),
        refillsLiters: Number(dayRefills.toFixed(2)),
        dipSummaryText: dipParts.join(" · "),
        totalDipLitersOnDate: Number(totalDipOnDate.toFixed(2)),
      }
    })

  return {
    companyName,
    kraPin: taxCfg.kraPin,
    stationId,
    stationLabel,
    stationShortName,
    stationAddress: [primaryStation?.physical_address, primaryStation?.city].filter(Boolean).join(", "),
    stationPhone: primaryStation?.station_phone || "",
    stationTill: primaryStation?.mpesa_till_number || "",
    dateFrom: effectiveDateFrom,
    dateTo: effectiveDateTo,
    dateDisplay,
    shiftWindow,
    generatedAtIso: new Date().toISOString(),
    generatedAtDisplay: new Date().toLocaleString("en-KE", {
      timeZone: EAT_TZ,
      dateStyle: "medium",
      timeStyle: "short",
    }),
    tanks,
    totalDipLiters,
    totalDipCapacityLiters,
    totalDipCostValueKes,
    totalDipSalesValueKes,
    totalDipMarginKes,
    meters,
    tankMeters,
    nozzleRows,
    totalMeterSalesLiters,
    totalPosSalesLiters,
    totalFuelSalesKes,
    totalFuelCostKes,
    totalFuelProfitKes,
    pmsMeterLiters: Number(pmsMeters.reduce((s, m) => s + m.meterSoldLiters, 0).toFixed(3)),
    pmsSalesKes: Number(pmsMeters.reduce((s, m) => s + m.salesValueKes, 0).toFixed(2)),
    agoMeterLiters: Number(agoMeters.reduce((s, m) => s + m.meterSoldLiters, 0).toFixed(3)),
    agoSalesKes: Number(agoMeters.reduce((s, m) => s + m.salesValueKes, 0).toFixed(2)),
    dateRows,
    shiftRows,
    shiftWindowSubtotals,
    lpgTotalKg,
    lpgTotalUnits,
    lpgSalesKes: Number(lpgSalesKes.toFixed(2)),
    lpgCostKes: Number(lpgCostKes.toFixed(2)),
    lpgProfitKes: lpgCostKes > 0 ? Number((lpgSalesKes - lpgCostKes).toFixed(2)) : 0,
    lpgLines,
    lubesTotalLiters,
    lubesTotalUnits,
    lubesSalesKes: Number(lubesSalesKes.toFixed(2)),
    lubesCostKes: Number(lubesCostKes.toFixed(2)),
    lubesProfitKes: lubesCostKes > 0 ? Number((lubesSalesKes - lubesCostKes).toFixed(2)) : 0,
    lubesLines,
    grandTotalRevenueKes,
    grandTotalCostKes,
    grandTotalGrossProfitKes,
    grossMarginPct,
    cashSalesKes,
    mpesaSalesKes,
    creditSalesKes,
    cardSalesKes,
    expensesKes: Number(expensesKes.toFixed(2)),
    cashDropsKes: Number(cashDropsKes.toFixed(2)),
    netCashExpectedKes,
    refillDeliveriesLiters: Number(
      filteredRefillsInWindow.reduce((s, r) => s + Number(r.quantity_liters || 0), 0).toFixed(2)
    ),
    refillDeliveriesCostKes: Number(
      filteredRefillsInWindow.reduce((s, r) => s + Number(r.total_cost || 0), 0).toFixed(2)
    ),
  }
}

// ==================== 1. WHATSAPP SHARE MESSAGE BUILDER ====================

export function buildDirectorsWhatsAppText(
  report: DirectorsDailyReport,
  mode: "compact" | "detailed" = "detailed"
): string {
  const lines: string[] = []
  lines.push(`*DIPS & SALES BRIEF — ${report.stationShortName}* (${report.dateDisplay})`)
  if (report.shiftWindow !== "all") {
    lines.push(`Shift: *${report.shiftWindow.toUpperCase()} SHIFT*`)
  }
  lines.push("")
  lines.push(`*DIPS FOR ${report.stationShortName} ${report.dateDisplay}*`)
  for (const t of report.tanks) {
    lines.push(`${t.shortCode}-${fmtNum(t.physicalDipLiters, 0, 2)} L`)
  }
  if (mode === "detailed") {
    lines.push(`*TOTAL DIPS: ${fmtNum(report.totalDipLiters, 0, 2)} L*`)
    if (report.totalDipCostValueKes > 0) {
      lines.push(`Stock @ Cost: ${formatCurrency(report.totalDipCostValueKes)}`)
    }
    lines.push(`Stock @ Sales: *${formatCurrency(report.totalDipSalesValueKes)}*`)
  }

  lines.push("")
  lines.push(`*Meter sales (By Tank)*`)
  const waTankGroups =
    report.tankMeters && report.tankMeters.length > 0
      ? report.tankMeters
      : report.meters.map((m) => ({
          tankShortCode: m.tankShortCode || m.shortCode,
          tankName: m.pumpName,
          meterSoldLiters: m.meterSoldLiters,
          salesValueKes: m.salesValueKes,
          pumpCount: 1,
          pumps: [m],
        }))

  for (const tm of waTankGroups) {
    if (mode === "compact") {
      lines.push(`${tm.tankShortCode}-${fmtNum(tm.meterSoldLiters, 0, 3)}`)
    } else {
      lines.push(
        `${tm.tankShortCode}-${fmtNum(tm.meterSoldLiters, 0, 3)} L (${formatCurrency(tm.salesValueKes)})`
      )
      if (tm.pumps.length > 1) {
        for (const p of tm.pumps) {
          lines.push(`  • ${p.pumpName}: ${fmtNum(p.meterSoldLiters, 0, 3)} L (${formatCurrency(p.salesValueKes)})`)
        }
      }
    }
  }
  lines.push(`  *TOTAL SALES*`)
  lines.push(`  *${fmtNum(report.totalMeterSalesLiters, 0, 3)} L* (${formatCurrency(report.totalFuelSalesKes)})`)
  lines.push(`*LPG-${fmtNum(report.lpgTotalKg, 0, 2)}KG* (${formatCurrency(report.lpgSalesKes)})`)
  lines.push(`*LUBES-${fmtNum(report.lubesTotalLiters, 0, 2)}L* (${formatCurrency(report.lubesSalesKes)})`)

  if (mode === "detailed") {
    if (report.shiftWindowSubtotals.some((w) => w.shiftCount > 0)) {
      lines.push("")
      lines.push(`*SHIFTWISE SUMMARY*`)
      for (const w of report.shiftWindowSubtotals) {
        if (w.shiftCount === 0 && report.shiftWindowSubtotals.length > 1) continue
        lines.push(
          `• ${w.shiftType.toUpperCase()} (${w.shiftCount} sh): ${fmtNum(w.meterLiters, 0, 2)} L | ${formatCurrency(w.totalRevenueKes)}`
        )
      }
    }
    if (report.dateRows.length > 1) {
      lines.push("")
      lines.push(`*DATEWISE SUMMARY*`)
      for (const dr of report.dateRows.slice(0, 7)) {
        lines.push(
          `• ${dr.dateDisplay}: ${fmtNum(dr.meterLiters, 0, 2)} L | ${formatCurrency(dr.totalRevenueKes)} (Mpesa ${formatCurrency(dr.mpesaKes)})`
        )
      }
    }
    lines.push("")
    lines.push(`*GRAND TOTAL SALES: ${formatCurrency(report.grandTotalRevenueKes)}*`)
    if (report.grandTotalCostKes > 0) {
      lines.push(
        `Cost of Goods: ${formatCurrency(report.grandTotalCostKes)} | Profit: ${formatCurrency(report.grandTotalGrossProfitKes)} (${report.grossMarginPct}%)`
      )
    }
    lines.push(
      `Cash: ${formatCurrency(report.cashSalesKes)} | M-Pesa: ${formatCurrency(report.mpesaSalesKes)} | Credit: ${formatCurrency(report.creditSalesKes)}`
    )
    if (report.cardSalesKes > 0) lines.push(`Card/Visa: ${formatCurrency(report.cardSalesKes)}`)
    if (report.expensesKes > 0) lines.push(`OpEx: ${formatCurrency(report.expensesKes)}`)
    if (report.cashDropsKes > 0) lines.push(`Office Drops: ${formatCurrency(report.cashDropsKes)}`)
    lines.push(`Net Cash Balance: *${formatCurrency(report.netCashExpectedKes)}*`)
  }
  return lines.join("\n")
}

// ==================== 2. THERMAL SIZE DETAILED DIRECTORS REPORT (80mm / 58mm ROLL) ====================

export function printDirectorsThermalReport(
  report: DirectorsDailyReport,
  options?: {
    widthMm?: 80 | 58
    autoPrint?: boolean
    includeNozzleDetails?: boolean
    includeDatewise?: boolean
    includeShiftwise?: boolean
  }
): boolean {
  const win = window.open("", "_blank", "width=560,height=960")
  if (!win) return false

  const widthMm = options?.widthMm || 80
  const autoPrint = options?.autoPrint ?? false
  const includeNozzleDetails = options?.includeNozzleDetails ?? true
  const includeDatewise = options?.includeDatewise ?? true
  const includeShiftwise = options?.includeShiftwise ?? true

  const png80 = renderDirectorsThermalPngDataUrl(report, {
    widthMm: 80,
    includeNozzleDetails,
    includeDatewise,
    includeShiftwise,
  })
  const png58 = renderDirectorsThermalPngDataUrl(report, {
    widthMm: 58,
    includeNozzleDetails,
    includeDatewise,
    includeShiftwise,
  })

  win.document.open()
  win.document.write(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>DIRECTORS BRIEF · ${escapeHtml(report.stationShortName)} · ${escapeHtml(report.dateDisplay)}</title>
  <style id="page-size-style">
    @page { size: ${widthMm}mm auto; margin: 2mm; }
  </style>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: #e2e8f0;
      font-family: 'Courier New', Courier, 'Lucida Console', monospace;
      color: #09090b;
      padding: 14px 10px 30px;
      display: flex;
      flex-direction: column;
      align-items: center;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .toolbar {
      width: 100%;
      max-width: 500px;
      background: #0f172a;
      color: #fff;
      padding: 10px 12px;
      border-radius: 14px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 14px;
      font-family: 'Inter', 'Segoe UI', system-ui, sans-serif;
      box-shadow: 0 10px 26px rgba(15, 23, 42, 0.25);
    }
    .tb-group { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    .tb-btn {
      border: 1px solid rgba(255,255,255,0.22);
      background: rgba(255,255,255,0.1);
      color: #fff;
      padding: 5px 9px;
      border-radius: 9px;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
    }
    .tb-btn.active { background: #1d4ed8; border-color: #60a5fa; }
    .tb-wa { background: #16a34a; border-color: #4ade80; }
    .tb-toast {
      width: 100%;
      max-width: 540px;
      margin-bottom: 10px;
      padding: 8px 12px;
      border-radius: 10px;
      background: #065f46;
      color: #ecfdf5;
      font-family: 'Inter', 'Segoe UI', system-ui, sans-serif;
      font-size: 11.5px;
      font-weight: 700;
      display: none;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .tb-toast.show { display: flex; }
    .tb-print {
      background: linear-gradient(135deg, #10b981, #059669);
      border: none;
      color: #fff;
      padding: 7px 14px;
      border-radius: 9px;
      font-size: 12px;
      font-weight: 800;
      cursor: pointer;
    }
    .ticket {
      background: #ffffff;
      width: ${widthMm}mm;
      padding: 4.5mm 3.5mm 6mm;
      box-shadow: 0 16px 42px rgba(15, 23, 42, 0.2);
      border-top: 4px solid #09090b;
      transition: width 0.2s ease;
      font-size: 10.5px;
    }
    .ticket.w58 {
      width: 58mm;
      padding: 3mm 2.2mm 5mm;
      font-size: 9.2px;
    }
    .center { text-align: center; }
    .right { text-align: right; }
    .mono { font-variant-numeric: tabular-nums; }
    .brand-tag {
      display: inline-block;
      border: 2px solid #09090b;
      padding: 2px 8px;
      font-size: 9px;
      font-weight: 900;
      letter-spacing: 0.14em;
      margin-bottom: 4px;
    }
    .co-name { font-size: 13px; font-weight: 900; letter-spacing: 0.03em; text-transform: uppercase; line-height: 1.2; }
    .ticket.w58 .co-name { font-size: 11px; }
    .sub-meta { font-size: 9px; color: #27272a; margin-top: 2px; line-height: 1.35; }
    .banner {
      background: #09090b;
      color: #ffffff;
      text-align: center;
      padding: 6px 4px;
      margin: 7px 0 6px;
    }
    .banner .t1 { font-size: 12px; font-weight: 900; letter-spacing: 0.08em; }
    .banner .t2 { font-size: 9.2px; font-weight: 700; margin-top: 2px; opacity: 0.94; }
    .rule-dash { border-top: 1px dashed #3f3f46; margin: 5px 0; }
    .sec-hdr {
      background: #f4f4f5;
      border-top: 1.5px solid #09090b;
      border-bottom: 1.5px solid #09090b;
      padding: 3.5px 4px;
      margin: 7px 0 4px;
      font-size: 10px;
      font-weight: 900;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      display: flex;
      justify-content: space-between;
    }
    table.tbl { width: 100%; border-collapse: collapse; margin: 2px 0; font-size: inherit; }
    table.tbl th {
      font-size: 8.6px;
      font-weight: 900;
      text-transform: uppercase;
      border-bottom: 1px solid #09090b;
      padding: 2.5px 1px;
      text-align: left;
    }
    table.tbl td {
      padding: 3px 1px;
      border-bottom: 1px dashed #d4d4d8;
      vertical-align: top;
    }
    table.tbl th.r, table.tbl td.r { text-align: right; }
    table.tbl.tbl-dips th, table.tbl.tbl-dips td { padding: 3px 3.5px; }
    table.tbl.tbl-dips th + th, table.tbl.tbl-dips td + td {
      border-left: 0.75px solid #71717a;
      padding-left: 4px;
    }
    table.tbl.tbl-dips th { border-top: 1px solid #09090b; border-bottom: 1px solid #09090b; background: #f4f4f5; }
    .ticket.w58 table.tbl.tbl-dips th, .ticket.w58 table.tbl.tbl-dips td { padding: 2.5px 2px; font-size: 8.4px; }
    .ticket.w58 table.tbl.tbl-dips th + th, .ticket.w58 table.tbl.tbl-dips td + td { padding-left: 2.5px; }
    .nz-sub { font-size: 8.5px; color: #3f3f46; line-height: 1.3; padding-left: 6px; }
    .sh-card {
      border: 1px dashed #71717a;
      padding: 3.5px 4px;
      margin-bottom: 4px;
      background: #fafafa;
    }
    .sh-top {
      display: flex;
      justify-content: space-between;
      font-weight: 900;
      font-size: 9.4px;
    }
    .kv {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 4px;
      line-height: 1.45;
      padding: 1px 0;
    }
    .kv.bold { font-weight: 900; }
    .tot-box {
      border: 1.5px solid #09090b;
      padding: 4.5px 5px;
      margin: 5px 0;
      background: #fafafa;
    }
    .tot-box .kv.grand {
      font-size: 11.5px;
      font-weight: 900;
      border-top: 1.5px solid #09090b;
      margin-top: 3px;
      padding-top: 3px;
    }
    .ticket.w58 .tot-box .kv.grand { font-size: 10px; }
    .hidden-sec { display: none !important; }
    .sig-row { margin-top: 12px; }
    .sig-line { border-top: 1px dashed #09090b; margin-top: 16px; padding-top: 2px; font-size: 8.8px; text-align: center; }
    .barcode {
      margin: 8px auto 3px;
      height: 20px;
      width: 85%;
      background: repeating-linear-gradient(
        90deg,
        #09090b 0px, #09090b 2px,
        #fff 2px, #fff 4px,
        #09090b 4px, #09090b 5px,
        #fff 5px, #fff 8px
      );
    }
    .foot { text-align: center; font-size: 8.5px; line-height: 1.4; margin-top: 4px; color: #27272a; }
    @media print {
      body { background: #ffffff; padding: 0; }
      .toolbar, .tb-toast { display: none !important; }
      .ticket { box-shadow: none; border-top: none; margin: 0; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div class="tb-group">
      <button type="button" id="btn80" class="tb-btn ${widthMm === 80 ? "active" : ""}" onclick="setWidth(80)">80mm</button>
      <button type="button" id="btn58" class="tb-btn ${widthMm === 58 ? "active" : ""}" onclick="setWidth(58)">58mm</button>
      <button type="button" id="btnDatewise" class="tb-btn ${includeDatewise ? "active" : ""}" onclick="toggleSec('sec-datewise','btnDatewise')">Datewise</button>
      <button type="button" id="btnShiftwise" class="tb-btn ${includeShiftwise ? "active" : ""}" onclick="toggleSec('sec-shiftwise','btnShiftwise')">Shiftwise</button>
      <button type="button" id="btnNozzles" class="tb-btn ${includeNozzleDetails ? "active" : ""}" onclick="toggleSec('sec-nozzles','btnNozzles')">Nozzles</button>
      <a id="dlPng" class="tb-btn" href="${escapeHtml(widthMm === 58 ? png58.dataUrl : png80.dataUrl)}" download="${escapeHtml(widthMm === 58 ? png58.fileName : png80.fileName)}">Save PNG</a>
      <button type="button" class="tb-btn tb-wa" onclick="shareWhatsAppPng()">WhatsApp PNG</button>
    </div>
    <div class="tb-group">
      <button type="button" class="tb-print" onclick="window.print()">Print Thermal Brief</button>
      <button type="button" class="tb-btn" onclick="window.close()">Close</button>
    </div>
  </div>
  <div id="waToast" class="tb-toast">
    <span id="waToastMsg">Thermal PNG image copied!</span>
    <a class="tb-btn" href="whatsapp://" style="background:#059669;border-color:#6ee7b7;text-decoration:none;">Open WhatsApp App</a>
  </div>

  <div id="ticket" class="ticket ${widthMm === 58 ? "w58" : ""}">
    <div class="center">
      <div class="brand-tag">DIRECTORS EXECUTIVE AUDIT</div>
      <div class="co-name">${escapeHtml(report.companyName)}</div>
      <div class="sub-meta">
        ${escapeHtml(report.stationLabel)}<br/>
        ${report.stationAddress ? `${escapeHtml(report.stationAddress)}<br/>` : ""}
        ${report.stationPhone ? `TEL: ${escapeHtml(report.stationPhone)}` : ""}${report.stationTill ? ` · TILL: ${escapeHtml(report.stationTill)}` : ""}
        ${report.kraPin ? `<br/>PIN: <strong>${escapeHtml(report.kraPin)}</strong>` : ""}
      </div>
    </div>

    <div class="banner">
      <div class="t1">DIPS &amp; SALES · ${escapeHtml(report.stationShortName)}</div>
      <div class="t2">DATE: ${escapeHtml(report.dateDisplay)} · ${escapeHtml(report.shiftWindow.toUpperCase())} SHIFT</div>
    </div>

    <div class="kv"><span>Printed:</span><span class="mono">${escapeHtml(report.generatedAtDisplay)}</span></div>
    <div class="kv"><span>Scope:</span><span class="mono">${report.dateRows.length} Day(s) · ${report.shiftRows.length} Shift(s)</span></div>

    <!-- 1. UNDERGROUND TANK DIPS -->
    <div class="sec-hdr">
      <span>1. DIPS FOR ${escapeHtml(report.stationShortName)}</span>
      <span>${report.tanks.length} TANKS</span>
    </div>
    <table class="tbl tbl-dips mono">
      <thead>
        <tr>
          <th>TANK</th>
          <th class="r">DIP (L)</th>
          <th class="r">COST VAL</th>
          <th class="r">SELL VAL</th>
        </tr>
      </thead>
      <tbody>
        ${report.tanks
          .map(
            (t) => `
          <tr>
            <td>
              <strong>${escapeHtml(t.shortCode)}</strong><br/>
              <span style="font-size:8.3px;color:#3f3f46;">${escapeHtml(t.fuelName)} · ${t.fillPct}%</span>
            </td>
            <td class="r"><strong>${fmtNum(t.physicalDipLiters, 0, 2)}</strong></td>
            <td class="r">${t.stockValueCostKes > 0 ? fmtNum(t.stockValueCostKes, 0, 0) : "—"}</td>
            <td class="r"><strong>${fmtNum(t.stockValueSalesKes, 0, 0)}</strong></td>
          </tr>
        `
          )
          .join("")}
      </tbody>
    </table>

    <div class="tot-box mono">
      <div class="kv bold"><span>TOTAL TANK DIPS:</span><span>${fmtNum(report.totalDipLiters, 0, 2)} L</span></div>
      ${
        report.totalDipCostValueKes > 0
          ? `<div class="kv"><span>Stock @ Buying Cost:</span><span>${formatCurrency(report.totalDipCostValueKes)}</span></div>`
          : ""
      }
      <div class="kv bold"><span>Stock @ Sales Price:</span><span>${formatCurrency(report.totalDipSalesValueKes)}</span></div>
      ${
        report.totalDipMarginKes > 0
          ? `<div class="kv"><span>Unrealized Margin:</span><span>${formatCurrency(report.totalDipMarginKes)}</span></div>`
          : ""
      }
    </div>

    <!-- 2. METER SALES (GROUPED BY TANK) -->
    <div class="sec-hdr">
      <span>2. METER SALES (BY TANK)</span>
      <span>${report.tankMeters.length} TANKS · ${report.meters.length} PUMPS</span>
    </div>
    <table class="tbl mono">
      <thead>
        <tr>
          <th>TANK / PUMPS</th>
          <th class="r">LITERS</th>
          <th class="r">RATE</th>
          <th class="r">AMOUNT KES</th>
        </tr>
      </thead>
      <tbody>
        ${report.tankMeters
          .map(
            (tm) => `
          <tr>
            <td>
              <strong>${escapeHtml(tm.tankShortCode)}</strong> <span style="font-size:8.3px;">(${escapeHtml(tm.tankName)} · ${tm.pumpCount}P)</span>
              <div class="nz-sub sec-nozzles-inline">
                ${tm.pumps
                  .map(
                    (p) =>
                      `<div><strong>${escapeHtml(p.pumpName)}</strong>: ${fmtNum(p.meterSoldLiters, 0, 3)}L` +
                      (p.nozzles.some((n) => n.soldLiters > 0 || n.openMeter > 0)
                        ? ` [` +
                          p.nozzles
                            .filter((n) => n.soldLiters > 0 || n.openMeter > 0)
                            .map((n) => `N${n.nozzleLetter}:${fmtNum(n.openMeter, 0, 1)}->${fmtNum(n.closeMeter, 0, 1)} (${fmtNum(n.soldLiters, 0, 2)}L)`)
                            .join(" | ") +
                          `]`
                        : "") +
                      `</div>`
                  )
                  .join("")}
              </div>
            </td>
            <td class="r"><strong>${fmtNum(tm.meterSoldLiters, 0, 3)}</strong></td>
            <td class="r">${tm.pricePerLiter > 0 ? tm.pricePerLiter.toFixed(1) : "—"}</td>
            <td class="r"><strong>${fmtNum(tm.salesValueKes, 0, 0)}</strong></td>
          </tr>
        `
          )
          .join("")}
      </tbody>
    </table>

    <div class="tot-box mono">
      ${
        report.pmsMeterLiters > 0
          ? `<div class="kv"><span>PMS Subtotal:</span><span>${fmtNum(report.pmsMeterLiters, 0, 3)} L · ${formatCurrency(report.pmsSalesKes)}</span></div>`
          : ""
      }
      ${
        report.agoMeterLiters > 0
          ? `<div class="kv"><span>AGO Subtotal:</span><span>${fmtNum(report.agoMeterLiters, 0, 3)} L · ${formatCurrency(report.agoSalesKes)}</span></div>`
          : ""
      }
      <div class="kv grand"><span>TOTAL METER SALES:</span><span>${fmtNum(report.totalMeterSalesLiters, 0, 3)} L</span></div>
      <div class="kv bold"><span>FUEL REVENUE (KES):</span><span>${formatCurrency(report.totalFuelSalesKes)}</span></div>
      ${
        report.totalFuelCostKes > 0
          ? `<div class="kv"><span>Fuel Cost (COGS):</span><span>${formatCurrency(report.totalFuelCostKes)}</span></div>
             <div class="kv bold"><span>Fuel Gross Profit:</span><span>${formatCurrency(report.totalFuelProfitKes)}</span></div>`
          : ""
      }
    </div>

    <!-- 3. DATEWISE DAILY SUMMARY -->
    <div id="sec-datewise" class="${includeDatewise ? "" : "hidden-sec"}">
      <div class="sec-hdr">
        <span>3. DATEWISE BREAKDOWN</span>
        <span>${report.dateRows.length} DAY(S)</span>
      </div>
      <div class="mono">
        ${report.dateRows
          .map(
            (dr) => `
          <div class="sh-card">
            <div class="sh-top">
              <span>${escapeHtml(dr.dateDisplay)} (${dr.dayShiftCount}D/${dr.nightShiftCount}N)</span>
              <span>${fmtNum(dr.meterLiters, 0, 2)} L</span>
            </div>
            <div class="kv"><span>Rev / GP:</span><span>${formatCurrency(dr.totalRevenueKes)} / ${formatCurrency(dr.grossProfitKes)}</span></div>
            <div class="kv"><span>Cash / M-Pesa:</span><span>${fmtNum(dr.cashKes, 0, 0)} / ${fmtNum(dr.mpesaKes, 0, 0)}</span></div>
            ${dr.creditKes > 0 || dr.expensesKes > 0 ? `<div class="kv"><span>Credit / OpEx:</span><span>${fmtNum(dr.creditKes, 0, 0)} / -${fmtNum(dr.expensesKes, 0, 0)}</span></div>` : ""}
            <div class="nz-sub">Dips: ${escapeHtml(dr.dipSummaryText || "—")}</div>
          </div>
        `
          )
          .join("")}
      </div>
    </div>

    <!-- 4. SHIFTWISE SUMMARY (DAY vs NIGHT + ATTENDANTS) -->
    <div id="sec-shiftwise" class="${includeShiftwise ? "" : "hidden-sec"}">
      <div class="sec-hdr">
        <span>4. SHIFTWISE LOG (DAY/NIGHT)</span>
        <span>${report.shiftRows.length} SHIFTS</span>
      </div>
      <div class="tot-box mono">
        ${report.shiftWindowSubtotals
          .map(
            (w) => `
          <div class="kv bold">
            <span>${escapeHtml(w.shiftType.toUpperCase())} (${w.shiftCount}sh):</span>
            <span>${fmtNum(w.meterLiters, 0, 2)}L · ${formatCurrency(w.totalRevenueKes)}</span>
          </div>
          <div class="nz-sub">Cash ${fmtNum(w.cashKes, 0, 0)} | M-Pesa ${fmtNum(w.mpesaKes, 0, 0)} | Cred ${fmtNum(w.creditKes, 0, 0)}</div>
        `
          )
          .join("")}
      </div>
      <div class="mono">
        ${
          report.shiftRows.length === 0
            ? `<div class="nz-sub">No pump shifts logged in this window.</div>`
            : report.shiftRows
                .map(
                  (sr) => `
            <div class="sh-card">
              <div class="sh-top">
                <span>${escapeHtml(sr.dateDisplay)} [${sr.shiftType.toUpperCase()}] ${escapeHtml(sr.pumpShortCode)}</span>
                <span>${sr.isClosed ? "CLOSED" : "LIVE"}</span>
              </div>
              <div class="nz-sub">Att: ${escapeHtml(sr.attendantName)} (${escapeHtml(sr.openTimeDisplay)}-${escapeHtml(sr.closeTimeDisplay)})</div>
              <div class="kv">
                <span>A:${fmtNum(sr.nozzleALiters, 0, 2)}L | B:${fmtNum(sr.nozzleBLiters, 0, 2)}L</span>
                <span><strong>${fmtNum(sr.meterLiters, 0, 2)}L · ${formatCurrency(sr.salesKes)}</strong></span>
              </div>
              <div class="nz-sub">C:${fmtNum(sr.cashKes, 0, 0)} M:${fmtNum(sr.mpesaKes, 0, 0)} Cr:${fmtNum(sr.creditKes, 0, 0)}${sr.expensesKes > 0 ? ` Exp:${fmtNum(sr.expensesKes, 0, 0)}` : ""}</div>
            </div>
          `
                )
                .join("")
        }
      </div>
    </div>

    <!-- 5. NOZZLEWISE LEDGER -->
    <div id="sec-nozzles" class="${includeNozzleDetails ? "" : "hidden-sec"}">
      <div class="sec-hdr">
        <span>5. NOZZLEWISE LEDGER</span>
        <span>${report.nozzleRows.length} NOZZLES</span>
      </div>
      <table class="tbl mono">
        <thead>
          <tr>
            <th>NOZZLE</th>
            <th class="r">OPEN&rarr;CLOSE</th>
            <th class="r">LITERS</th>
            <th class="r">SALES</th>
          </tr>
        </thead>
        <tbody>
          ${report.nozzleRows
            .filter((nz) => nz.soldLiters > 0 || nz.openMeter > 0)
            .map(
              (nz) => `
            <tr>
              <td><strong>${escapeHtml(nz.pumpShortCode)}-${nz.nozzleLetter}</strong></td>
              <td class="r" style="font-size:8.4px;">${fmtNum(nz.openMeter, 0, 1)}&rarr;${fmtNum(nz.closeMeter, 0, 1)}</td>
              <td class="r"><strong>${fmtNum(nz.soldLiters, 0, 2)}</strong></td>
              <td class="r">${fmtNum(nz.salesKes, 0, 0)}</td>
            </tr>
          `
            )
            .join("")}
        </tbody>
      </table>
    </div>

    <!-- 6. LPG GASES (KG) & LUBRICANTS (L) -->
    <div class="sec-hdr">
      <span>6. LPG &amp; LUBES BRIEF</span>
      <span>NON-FUEL</span>
    </div>
    <div class="mono">
      <div class="kv bold">
        <span>LPG GAS (${report.lpgTotalUnits} cyl):</span>
        <span>${fmtNum(report.lpgTotalKg, 0, 2)} KG · ${formatCurrency(report.lpgSalesKes)}</span>
      </div>
      ${report.lpgLines
        .map(
          (l) =>
            `<div class="nz-sub">• ${l.qtyUnits}x ${escapeHtml(l.name)}: ${fmtNum(l.volumeValue, 0, 2)}KG (${formatCurrency(l.totalSalesKes)})</div>`
        )
        .join("")}

      <div class="rule-dash"></div>

      <div class="kv bold">
        <span>LUBRICANTS (${report.lubesTotalUnits} pcs):</span>
        <span>${fmtNum(report.lubesTotalLiters, 0, 2)} L · ${formatCurrency(report.lubesSalesKes)}</span>
      </div>
      ${report.lubesLines
        .map(
          (l) =>
            `<div class="nz-sub">• ${l.qtyUnits}x ${escapeHtml(l.name)}: ${fmtNum(l.volumeValue, 0, 2)}L (${formatCurrency(l.totalSalesKes)})</div>`
        )
        .join("")}
    </div>

    <!-- 7. GRAND FINANCIAL & TENDER SETTLEMENT -->
    <div class="sec-hdr">
      <span>7. GRAND FINAL TOTALS</span>
      <span>KES</span>
    </div>
    <div class="tot-box mono">
      <div class="kv"><span>Fuel Sales:</span><span>${formatCurrency(report.totalFuelSalesKes)}</span></div>
      <div class="kv"><span>LPG Sales (${fmtNum(report.lpgTotalKg, 0, 2)} KG):</span><span>${formatCurrency(report.lpgSalesKes)}</span></div>
      <div class="kv"><span>Lubes Sales (${fmtNum(report.lubesTotalLiters, 0, 2)} L):</span><span>${formatCurrency(report.lubesSalesKes)}</span></div>
      <div class="kv grand"><span>GRAND TOTAL REVENUE:</span><span>${formatCurrency(report.grandTotalRevenueKes)}</span></div>
      ${
        report.grandTotalCostKes > 0
          ? `<div class="kv"><span>Total Cost (COGS):</span><span>${formatCurrency(report.grandTotalCostKes)}</span></div>
             <div class="kv bold"><span>GROSS PROFIT (${report.grossMarginPct}%):</span><span>${formatCurrency(report.grandTotalGrossProfitKes)}</span></div>`
          : ""
      }
    </div>

    <div class="sec-hdr">
      <span>8. TENDERS &amp; CASH CONTROL</span>
      <span>HANDOVER</span>
    </div>
    <div class="mono">
      <div class="kv"><span>Cash Sales:</span><span>${formatCurrency(report.cashSalesKes)}</span></div>
      <div class="kv"><span>M-Pesa Till / C2B:</span><span>${formatCurrency(report.mpesaSalesKes)}</span></div>
      <div class="kv"><span>Credit Invoices:</span><span>${formatCurrency(report.creditSalesKes)}</span></div>
      ${report.cardSalesKes > 0 ? `<div class="kv"><span>Card / Visa:</span><span>${formatCurrency(report.cardSalesKes)}</span></div>` : ""}
      ${report.expensesKes > 0 ? `<div class="kv"><span>(-) Shift Expenses:</span><span>-${formatCurrency(report.expensesKes)}</span></div>` : ""}
      ${report.cashDropsKes > 0 ? `<div class="kv"><span>(-) Office Cash Drops:</span><span>-${formatCurrency(report.cashDropsKes)}</span></div>` : ""}
      <div class="rule-dash"></div>
      <div class="kv bold"><span>NET CASH IN HAND:</span><span>${formatCurrency(report.netCashExpectedKes)}</span></div>
      ${
        report.refillDeliveriesLiters > 0
          ? `<div class="kv"><span>Deliveries Received:</span><span>+${fmtNum(report.refillDeliveriesLiters, 0, 0)} L</span></div>`
          : ""
      }
    </div>

    <div class="sig-row">
      <div class="sig-line">Prepared By (Station Manager)</div>
      <div class="sig-line">Verified By (Managing Director)</div>
    </div>

    <div class="barcode"></div>
    <div class="foot">
      ALPHA ENERGY · DIRECTORS TELEMETRY<br/>
      Datewise · Shiftwise · Nozzlewise Synchronized Audit
    </div>
  </div>

  <script>
    var curWidth = ${widthMm};
    var png80Uri = ${JSON.stringify(png80.dataUrl)};
    var png80Name = ${JSON.stringify(png80.fileName)};
    var png58Uri = ${JSON.stringify(png58.dataUrl)};
    var png58Name = ${JSON.stringify(png58.fileName)};
    function setWidth(mm) {
      curWidth = mm;
      var ticket = document.getElementById('ticket');
      var btn80 = document.getElementById('btn80');
      var btn58 = document.getElementById('btn58');
      var ps = document.getElementById('page-size-style');
      var dlPng = document.getElementById('dlPng');
      if (mm === 58) {
        ticket.classList.add('w58');
        btn58.classList.add('active');
        btn80.classList.remove('active');
        if (ps) ps.textContent = '@page { size: 58mm auto; margin: 2mm; }';
        if (dlPng && png58Uri) { dlPng.href = png58Uri; dlPng.download = png58Name; }
      } else {
        ticket.classList.remove('w58');
        btn80.classList.add('active');
        btn58.classList.remove('active');
        if (ps) ps.textContent = '@page { size: 80mm auto; margin: 2mm; }';
        if (dlPng && png80Uri) { dlPng.href = png80Uri; dlPng.download = png80Name; }
      }
    }
    function dataUriToBlob(uri) {
      var parts = uri.split(',');
      var bin = atob(parts[1] || '');
      var u8 = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      return new Blob([u8], { type: 'image/png' });
    }
    function showToast(msg) {
      var box = document.getElementById('waToast');
      var txt = document.getElementById('waToastMsg');
      if (txt) txt.textContent = msg;
      if (box) box.classList.add('show');
    }
    function shareWhatsAppPng() {
      var uri = curWidth === 58 ? png58Uri : png80Uri;
      var fname = curWidth === 58 ? png58Name : png80Name;
      if (!uri) return;
      var blob = dataUriToBlob(uri);
      var isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
      var file = new File([blob], fname, { type: 'image/png' });
      if (isMobile && navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: fname }).catch(function(){});
        return;
      }
      if (navigator.clipboard && typeof ClipboardItem !== 'undefined') {
        navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).then(function() {
          showToast('Thermal PNG Image copied! Switch to WhatsApp & press Ctrl+V to send.');
        }).catch(function() {
          var a = document.getElementById('dlPng');
          if (a) a.click();
          showToast('PNG downloaded (' + fname + ') — drag/attach it in WhatsApp!');
        });
      } else {
        var a = document.getElementById('dlPng');
        if (a) a.click();
        showToast('PNG downloaded (' + fname + ') — attach it directly in WhatsApp!');
      }
    }
    function toggleSec(secId, btnId) {
      var el = document.getElementById(secId);
      var btn = document.getElementById(btnId);
      if (!el || !btn) return;
      el.classList.toggle('hidden-sec');
      btn.classList.toggle('active');
    }
    ${autoPrint ? "window.addEventListener('load', function(){ setTimeout(function(){ window.print(); }, 350); });" : ""}
  </script>
</body>
</html>`)
  win.document.close()
  return true
}

// ==================== 3. A4 BOARDROOM EXECUTIVE PRINT (SHAREABLE AS PDF) ====================

export function printDirectorsBoardA4Report(report: DirectorsDailyReport): boolean {
  const win = window.open("", "_blank", "width=1024,height=820")
  if (!win) return false

  win.document.open()
  win.document.write(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>DIRECTORS EXECUTIVE REPORT · ${escapeHtml(report.stationShortName)} · ${escapeHtml(report.dateDisplay)}</title>
  <style>
    @page { size: A4 portrait; margin: 10mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif;
      color: #0f172a;
      background: #f1f5f9;
      padding: 16px;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet {
      max-width: 840px;
      margin: 0 auto;
      background: #ffffff;
      border-radius: 16px;
      overflow: hidden;
      box-shadow: 0 12px 36px rgba(15, 23, 42, 0.12);
    }
    .toolbar {
      max-width: 840px;
      margin: 0 auto 12px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #0f172a;
      color: #fff;
      padding: 10px 14px;
      border-radius: 12px;
    }
    .btn {
      background: linear-gradient(135deg, #10b981, #059669);
      color: #fff;
      border: none;
      padding: 8px 16px;
      border-radius: 9px;
      font-weight: 800;
      font-size: 12px;
      cursor: pointer;
    }
    .hero {
      background: linear-gradient(135deg, #071b45 0%, #1d4ed8 55%, #059669 100%);
      color: #fff;
      padding: 16px 20px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
    }
    .hero h1 { font-size: 18px; font-weight: 900; letter-spacing: -0.02em; }
    .hero p { font-size: 11px; opacity: 0.9; margin-top: 3px; }
    .hero-badge {
      background: rgba(255,255,255,0.16);
      border: 1px solid rgba(255,255,255,0.3);
      padding: 8px 12px;
      border-radius: 10px;
      text-align: right;
      font-size: 11px;
    }
    .content { padding: 16px 20px; display: flex; flex-direction: column; gap: 15px; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
    .kpi {
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      padding: 9px 11px;
      background: #f8fafc;
    }
    .kpi .lbl { font-size: 9px; font-weight: 800; text-transform: uppercase; color: #475569; }
    .kpi .val { font-size: 14.5px; font-weight: 900; color: #0f172a; margin-top: 3px; font-variant-numeric: tabular-nums; }
    .kpi .sub { font-size: 9.5px; font-weight: 700; color: #059669; margin-top: 2px; }
    .sec-title {
      font-size: 11px;
      font-weight: 900;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #1e3a8a;
      border-bottom: 2px solid #dbeafe;
      padding-bottom: 4px;
      margin-bottom: 7px;
      display: flex;
      justify-content: space-between;
    }
    table { width: 100%; border-collapse: collapse; font-size: 10.2px; }
    th {
      background: #eff6ff;
      color: #1e3a8a;
      text-transform: uppercase;
      font-size: 9px;
      font-weight: 800;
      padding: 6px 7px;
      text-align: left;
      border-bottom: 2px solid #bfdbfe;
    }
    td { padding: 6px 7px; border-bottom: 1px solid #e2e8f0; }
    th.r, td.r { text-align: right; font-variant-numeric: tabular-nums; }
    tfoot td {
      background: #f1f5f9;
      font-weight: 900;
      border-top: 2px solid #0f172a;
      border-bottom: 2px solid #0f172a;
    }
    .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .box { border: 1px solid #cbd5e1; border-radius: 12px; padding: 11px; background: #fff; }
    .kv { display: flex; justify-content: space-between; font-size: 10.5px; padding: 3px 0; border-bottom: 1px dashed #e2e8f0; }
    .kv:last-child { border-bottom: none; }
    .kv.tot { font-weight: 900; font-size: 12px; color: #059669; border-top: 1.5px solid #0f172a; padding-top: 5px; margin-top: 4px; }
    .sigs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; margin-top: 12px; }
    .sig { border-top: 1.5px solid #334155; padding-top: 4px; text-align: center; font-size: 10px; font-weight: 700; color: #475569; margin-top: 22px; }
    @media print {
      body { background: #fff; padding: 0; }
      .toolbar { display: none !important; }
      .sheet { box-shadow: none; border-radius: 0; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span style="font-size:12px;font-weight:800;">DIRECTORS A4 BOARD BRIEF · DATEWISE &amp; SHIFTWISE AUDIT</span>
    <button type="button" class="btn" onclick="window.print()">Print / Save PDF for Directors</button>
  </div>
  <div class="sheet">
    <div class="hero">
      <div>
        <h1>${escapeHtml(report.companyName)}</h1>
        <p>${escapeHtml(report.stationLabel)} ${report.stationAddress ? `· ${escapeHtml(report.stationAddress)}` : ""}</p>
        ${report.kraPin ? `<p>KRA PIN: <strong>${escapeHtml(report.kraPin)}</strong></p>` : ""}
      </div>
      <div class="hero-badge">
        <div style="font-weight:900;font-size:12px;">DIRECTORS DAILY BRIEF</div>
        <div>Date: <strong>${escapeHtml(report.dateDisplay)}</strong></div>
        <div>Shift: <strong>${escapeHtml(report.shiftWindow.toUpperCase())}</strong> (${report.shiftRows.length} shifts)</div>
      </div>
    </div>

    <div class="content">
      <div class="kpi-grid">
        <div class="kpi">
          <div class="lbl">Grand Total Dips</div>
          <div class="val">${fmtNum(report.totalDipLiters, 0, 2)} L</div>
          <div class="sub">Sell Val: ${formatCurrency(report.totalDipSalesValueKes)}</div>
        </div>
        <div class="kpi">
          <div class="lbl">Total Meter Sales</div>
          <div class="val">${fmtNum(report.totalMeterSalesLiters, 0, 3)} L</div>
          <div class="sub">Fuel Rev: ${formatCurrency(report.totalFuelSalesKes)}</div>
        </div>
        <div class="kpi">
          <div class="lbl">LPG &amp; Lubricants</div>
          <div class="val">${fmtNum(report.lpgTotalKg, 0, 2)} KG / ${fmtNum(report.lubesTotalLiters, 0, 2)} L</div>
          <div class="sub">${formatCurrency(report.lpgSalesKes + report.lubesSalesKes)}</div>
        </div>
        <div class="kpi">
          <div class="lbl">Grand Total Revenue</div>
          <div class="val">${formatCurrency(report.grandTotalRevenueKes)}</div>
          <div class="sub">${report.grandTotalCostKes > 0 ? `Profit ${formatCurrency(report.grandTotalGrossProfitKes)} (${report.grossMarginPct}%)` : `Cash+Mpesa+Credit`}</div>
        </div>
      </div>

      <div>
        <div class="sec-title"><span>1. Underground Tank Dips &amp; Asset Valuation (${report.stationShortName})</span><span>${report.tanks.length} Tanks</span></div>
        <table>
          <thead>
            <tr>
              <th>Tank</th>
              <th>Fuel Grade</th>
              <th class="r">Dip Balance (L)</th>
              <th class="r">Fill %</th>
              <th class="r">Cost / L</th>
              <th class="r">Value @ Cost (KES)</th>
              <th class="r">Sell / L</th>
              <th class="r">Value @ Sales (KES)</th>
            </tr>
          </thead>
          <tbody>
            ${report.tanks
              .map(
                (t) => `
              <tr>
                <td><strong>${escapeHtml(t.shortCode)}</strong> <span style="color:#64748b;font-size:9.5px;">(${escapeHtml(t.tankName)})</span></td>
                <td>${escapeHtml(t.fuelName)}</td>
                <td class="r"><strong>${fmtNum(t.physicalDipLiters, 0, 2)} L</strong></td>
                <td class="r">${t.fillPct}%</td>
                <td class="r">${t.costPerLiter > 0 ? formatExactPrice(t.costPerLiter) : "—"}</td>
                <td class="r">${t.stockValueCostKes > 0 ? formatCurrency(t.stockValueCostKes) : "—"}</td>
                <td class="r">${formatExactPrice(t.pricePerLiter)}</td>
                <td class="r"><strong>${formatCurrency(t.stockValueSalesKes)}</strong></td>
              </tr>
            `
              )
              .join("")}
          </tbody>
          <tfoot>
            <tr>
              <td colspan="2">TANK DIPS GRAND TOTAL</td>
              <td class="r">${fmtNum(report.totalDipLiters, 0, 2)} L</td>
              <td class="r">${report.totalDipCapacityLiters > 0 ? Math.round((report.totalDipLiters / report.totalDipCapacityLiters) * 100) : 0}%</td>
              <td class="r">—</td>
              <td class="r">${report.totalDipCostValueKes > 0 ? formatCurrency(report.totalDipCostValueKes) : "—"}</td>
              <td class="r">—</td>
              <td class="r">${formatCurrency(report.totalDipSalesValueKes)}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div>
        <div class="sec-title"><span>2. Datewise Daily Breakdown</span><span>${report.dateRows.length} Day(s)</span></div>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th class="r">Shifts</th>
              <th class="r">Fuel (L)</th>
              <th class="r">LPG / Lubes</th>
              <th class="r">Total Rev (KES)</th>
              <th class="r">Gross Profit</th>
              <th class="r">M-Pesa / Cash</th>
              <th>Closing Tank Dips Snapshot</th>
            </tr>
          </thead>
          <tbody>
            ${report.dateRows
              .map(
                (dr) => `
              <tr>
                <td><strong>${escapeHtml(dr.dateDisplay)}</strong></td>
                <td class="r">${dr.dayShiftCount}D / ${dr.nightShiftCount}N</td>
                <td class="r"><strong>${fmtNum(dr.meterLiters, 0, 2)} L</strong></td>
                <td class="r">${fmtNum(dr.lpgKg, 0, 1)}KG / ${fmtNum(dr.lubesLiters, 0, 1)}L</td>
                <td class="r"><strong>${formatCurrency(dr.totalRevenueKes)}</strong></td>
                <td class="r">${formatCurrency(dr.grossProfitKes)}</td>
                <td class="r">${fmtNum(dr.mpesaKes, 0, 0)} / ${fmtNum(dr.cashKes, 0, 0)}</td>
                <td style="font-size:9px;color:#475569;">${escapeHtml(dr.dipSummaryText || "—")}</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </div>

      <div>
        <div class="sec-title"><span>3. Meter Sales &amp; Dual-Nozzle Summary (Combined by Underground Tank)</span><span>${report.tankMeters.length} Tanks · Total: ${fmtNum(report.totalMeterSalesLiters, 0, 3)} L</span></div>
        <table>
          <thead>
            <tr>
              <th>Underground Tank / Pumps</th>
              <th>Nozzle A &amp; B Meters</th>
              <th class="r">Sold (L)</th>
              <th class="r">POS (L)</th>
              <th class="r">Cost Val</th>
              <th class="r">Sell/L</th>
              <th class="r">Sales Value (KES)</th>
            </tr>
          </thead>
          <tbody>
            ${report.tankMeters
              .map((tm) => {
                const tankHdr = `
                <tr style="background:#eff6ff;border-top:1.5px solid #93c5fd;">
                  <td><strong>${escapeHtml(tm.tankShortCode)}</strong> · ${escapeHtml(tm.tankName)}</td>
                  <td style="font-size:9px;color:#1e40af;font-weight:700;">${tm.pumpCount} Linked Pump(s) (${escapeHtml(tm.fuelName)})</td>
                  <td class="r"><strong>${fmtNum(tm.meterSoldLiters, 0, 3)} L</strong></td>
                  <td class="r"><strong>${fmtNum(tm.posSoldLiters, 0, 2)} L</strong></td>
                  <td class="r"><strong>${tm.costValueKes > 0 ? formatCurrency(tm.costValueKes) : "—"}</strong></td>
                  <td class="r">${formatExactPrice(tm.pricePerLiter)}</td>
                  <td class="r"><strong>${formatCurrency(tm.salesValueKes)}</strong></td>
                </tr>`
                const pumpSubRows = tm.pumps
                  .map((m) => {
                    const nzStr = m.nozzles
                      .filter((n) => n.soldLiters > 0 || n.openMeter > 0)
                      .map((n) => `${n.nozzleLetter}: ${fmtNum(n.openMeter, 0, 2)}→${fmtNum(n.closeMeter, 0, 2)} (${fmtNum(n.soldLiters, 0, 3)}L)`)
                      .join(" | ")
                    return `
                <tr>
                  <td style="padding-left:16px;color:#334155;">↳ <strong>${escapeHtml(m.shortCode)}</strong> · ${escapeHtml(m.pumpName)}</td>
                  <td style="font-size:9px;color:#64748b;">${escapeHtml(nzStr || "—")}</td>
                  <td class="r">${fmtNum(m.meterSoldLiters, 0, 3)} L</td>
                  <td class="r">${fmtNum(m.posSoldLiters, 0, 2)} L</td>
                  <td class="r">${m.costValueKes > 0 ? formatCurrency(m.costValueKes) : "—"}</td>
                  <td class="r">${formatExactPrice(m.pricePerLiter)}</td>
                  <td class="r">${formatCurrency(m.salesValueKes)}</td>
                </tr>`
                  })
                  .join("")
                return tankHdr + pumpSubRows
              })
              .join("")}
          </tbody>
          <tfoot>
            <tr>
              <td colspan="2">TOTAL METER SALES (PMS: ${fmtNum(report.pmsMeterLiters, 0, 3)} L · AGO: ${fmtNum(report.agoMeterLiters, 0, 3)} L)</td>
              <td class="r">${fmtNum(report.totalMeterSalesLiters, 0, 3)} L</td>
              <td class="r">${fmtNum(report.totalPosSalesLiters, 0, 2)} L</td>
              <td class="r">${report.totalFuelCostKes > 0 ? formatCurrency(report.totalFuelCostKes) : "—"}</td>
              <td class="r">—</td>
              <td class="r">${formatCurrency(report.totalFuelSalesKes)}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div>
        <div class="sec-title"><span>4. Shiftwise &amp; Attendant Accountability (Day vs Night)</span><span>${report.shiftRows.length} Shifts</span></div>
        <table>
          <thead>
            <tr>
              <th>Date / Window</th>
              <th>Pump &amp; Attendant</th>
              <th>Nozzle A / B Liters</th>
              <th class="r">Meter L</th>
              <th class="r">Sales KES</th>
              <th class="r">Cash / M-Pesa / Credit</th>
              <th class="r">Status</th>
            </tr>
          </thead>
          <tbody>
            ${
              report.shiftRows.length === 0
                ? `<tr><td colspan="7" style="text-align:center;color:#64748b;">No pump shifts recorded in this window.</td></tr>`
                : report.shiftRows
                    .map(
                      (sr) => `
                <tr>
                  <td><strong>${escapeHtml(sr.dateDisplay)}</strong> · ${sr.shiftType.toUpperCase()}<br/><span style="font-size:9px;color:#64748b;">${escapeHtml(sr.openTimeDisplay)}→${escapeHtml(sr.closeTimeDisplay)}</span></td>
                  <td><strong>${escapeHtml(sr.pumpShortCode)}</strong> · ${escapeHtml(sr.attendantName)}</td>
                  <td style="font-size:9.5px;color:#475569;">A: ${fmtNum(sr.nozzleALiters, 0, 2)}L | B: ${fmtNum(sr.nozzleBLiters, 0, 2)}L</td>
                  <td class="r"><strong>${fmtNum(sr.meterLiters, 0, 2)} L</strong></td>
                  <td class="r"><strong>${formatCurrency(sr.salesKes)}</strong></td>
                  <td class="r" style="font-size:9.5px;">${fmtNum(sr.cashKes, 0, 0)} / ${fmtNum(sr.mpesaKes, 0, 0)} / ${fmtNum(sr.creditKes, 0, 0)}</td>
                  <td class="r">${sr.isClosed ? "CLOSED" : "LIVE"}</td>
                </tr>
              `
                    )
                    .join("")
            }
          </tbody>
        </table>
      </div>

      <div class="two-col">
        <div class="box">
          <div class="sec-title"><span>5. LPG (KG) &amp; Lubricants (L)</span><span>${formatCurrency(report.lpgSalesKes + report.lubesSalesKes)}</span></div>
          <div class="kv"><span><strong>LPG Cylinders Sold (${report.lpgTotalUnits} units)</strong></span><span><strong>${fmtNum(report.lpgTotalKg, 0, 2)} KG · ${formatCurrency(report.lpgSalesKes)}</strong></span></div>
          ${report.lpgLines.map((l) => `<div class="kv"><span style="color:#475569;">• ${l.qtyUnits}× ${escapeHtml(l.name)} (${fmtNum(l.volumeValue, 0, 2)} KG)</span><span>${formatCurrency(l.totalSalesKes)}</span></div>`).join("")}
          <div class="kv" style="margin-top:6px;"><span><strong>Lubricants Sold (${report.lubesTotalUnits} pcs)</strong></span><span><strong>${fmtNum(report.lubesTotalLiters, 0, 2)} L · ${formatCurrency(report.lubesSalesKes)}</strong></span></div>
          ${report.lubesLines.map((l) => `<div class="kv"><span style="color:#475569;">• ${l.qtyUnits}× ${escapeHtml(l.name)} (${fmtNum(l.volumeValue, 0, 2)} L)</span><span>${formatCurrency(l.totalSalesKes)}</span></div>`).join("")}
        </div>
        <div class="box">
          <div class="sec-title"><span>6. Tender Settlement &amp; Net Cash</span><span>Grand Totals</span></div>
          <div class="kv"><span>Cash Collected</span><span>${formatCurrency(report.cashSalesKes)}</span></div>
          <div class="kv"><span>M-Pesa Till / C2B</span><span>${formatCurrency(report.mpesaSalesKes)}</span></div>
          <div class="kv"><span>Credit Accounts</span><span>${formatCurrency(report.creditSalesKes)}</span></div>
          ${report.cardSalesKes > 0 ? `<div class="kv"><span>Visa / Card PDQ</span><span>${formatCurrency(report.cardSalesKes)}</span></div>` : ""}
          <div class="kv"><span>Less Shift Expenses</span><span>-${formatCurrency(report.expensesKes)}</span></div>
          <div class="kv"><span>Less Office Cash Drops</span><span>-${formatCurrency(report.cashDropsKes)}</span></div>
          <div class="kv tot"><span>NET CASH IN HAND</span><span>${formatCurrency(report.netCashExpectedKes)}</span></div>
        </div>
      </div>

      <div class="sigs">
        <div class="sig">Prepared By: Station Manager</div>
        <div class="sig">Audited By: Finance / Accountant</div>
        <div class="sig">Approved By: Board Director</div>
      </div>
    </div>
  </div>
</body>
</html>`)
  win.document.close()
  return true
}

// ==================== 4. DIRECTORS PREMIUM MULTI-SHEET EXCEL ====================

export async function exportDirectorsReportExcel(report: DirectorsDailyReport): Promise<void> {
  await exportUltraMultiSheetExcel({
    companyName: report.companyName,
    companyTagline: "Directors Executive Datewise, Shiftwise, Nozzlewise, Tank Dips & Financial Pack",
    stationLabel: report.stationLabel,
    dateRangeText: `${report.dateDisplay} (${report.shiftWindow.toUpperCase()} Shift)`,
    fileName: `directors-daily-brief-${report.stationShortName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${report.dateFrom}`,
    sheets: [
      {
        sheetName: "Executive Summary",
        title: `DIPS & SALES BRIEF — ${report.stationShortName}`,
        subtitle: report.dateDisplay,
        accentColorHex: "0F172A",
        tabColorHex: "1D4ED8",
        summaryItems: [
          { label: "Total Dips (L)", value: `${fmtNum(report.totalDipLiters, 0, 2)} L` },
          { label: "Total Meter Sales (L)", value: `${fmtNum(report.totalMeterSalesLiters, 0, 3)} L` },
          {
            label: "LPG (KG) / Lubes (L)",
            value: `${fmtNum(report.lpgTotalKg, 0, 2)} KG · ${fmtNum(report.lubesTotalLiters, 0, 2)} L`,
          },
          { label: "Grand Total Revenue", value: formatCurrency(report.grandTotalRevenueKes) },
        ],
        columns: [
          { header: "Category", key: "category", minWidth: 18 },
          { header: "Line Item / Code", key: "item", minWidth: 26 },
          { header: "Quantity / Volume", key: "volume", minWidth: 18, align: "right" },
          { header: "Cost Value (KES)", key: "costVal", type: "currency", minWidth: 18 },
          { header: "Sales Value (KES)", key: "salesVal", type: "currency", minWidth: 18 },
          { header: "Est. Profit (KES)", key: "profitVal", type: "currency", minWidth: 18 },
        ],
        rows: [
          ...report.tanks.map((t) => ({
            category: "1. TANK DIP",
            item: `${t.shortCode} (${t.fuelName})`,
            volume: `${fmtNum(t.physicalDipLiters, 0, 2)} L`,
            costVal: t.stockValueCostKes,
            salesVal: t.stockValueSalesKes,
            profitVal: t.estMarginKes,
          })),
          ...report.tankMeters.map((tm) => ({
            category: "2. TANK METER SALE",
            item: `${tm.tankShortCode} · ${tm.tankName} (${tm.pumpCount} Pumps)`,
            volume: `${fmtNum(tm.meterSoldLiters, 0, 3)} L`,
            costVal: tm.costValueKes,
            salesVal: tm.salesValueKes,
            profitVal: tm.profitKes,
          })),
          {
            category: "3. LPG GAS",
            item: `LPG (${report.lpgTotalUnits} units)`,
            volume: `${fmtNum(report.lpgTotalKg, 0, 2)} KG`,
            costVal: report.lpgCostKes,
            salesVal: report.lpgSalesKes,
            profitVal: report.lpgProfitKes,
          },
          {
            category: "4. LUBRICANTS",
            item: `LUBES (${report.lubesTotalUnits} pcs)`,
            volume: `${fmtNum(report.lubesTotalLiters, 0, 2)} L`,
            costVal: report.lubesCostKes,
            salesVal: report.lubesSalesKes,
            profitVal: report.lubesProfitKes,
          },
        ],
        totalsRow: {
          category: "GRAND FINAL TOTAL",
          item: `Fuel ${fmtNum(report.totalMeterSalesLiters, 0, 3)} L · LPG ${fmtNum(report.lpgTotalKg, 0, 2)} KG · Lubes ${fmtNum(report.lubesTotalLiters, 0, 2)} L`,
          volume: `${fmtNum(report.totalDipLiters, 0, 2)} L Dips`,
          costVal: report.grandTotalCostKes,
          salesVal: report.grandTotalRevenueKes,
          profitVal: report.grandTotalGrossProfitKes,
        },
      },
      {
        sheetName: "Datewise Breakdown",
        title: `DATEWISE DAILY PERFORMANCE — ${report.stationShortName}`,
        subtitle: report.dateDisplay,
        accentColorHex: "0F766E",
        tabColorHex: "14B8A6",
        columns: [
          { header: "Date", key: "dateDisplay", minWidth: 14 },
          { header: "Shifts (D/N)", key: "shiftsLabel", minWidth: 13 },
          { header: "PMS (L)", key: "pmsL", type: "liters", minWidth: 14 },
          { header: "AGO (L)", key: "agoL", type: "liters", minWidth: 14 },
          { header: "Total Fuel (L)", key: "meterL", type: "liters", minWidth: 15 },
          { header: "LPG (KG)", key: "lpgKg", type: "number", minWidth: 12 },
          { header: "Lubes (L)", key: "lubesL", type: "liters", minWidth: 12 },
          { header: "Total Revenue", key: "revKes", type: "currency", minWidth: 16 },
          { header: "Total Cost", key: "costKes", type: "currency", minWidth: 16 },
          { header: "Gross Profit", key: "gpKes", type: "currency", minWidth: 16 },
          { header: "Cash", key: "cashKes", type: "currency", minWidth: 15 },
          { header: "M-Pesa", key: "mpesaKes", type: "currency", minWidth: 15 },
          { header: "Credit", key: "creditKes", type: "currency", minWidth: 14 },
          { header: "OpEx", key: "expKes", type: "currency", minWidth: 14 },
          { header: "Net Cash", key: "netCashKes", type: "currency", minWidth: 15 },
          { header: "Closing Dips", key: "dips", minWidth: 32 },
        ],
        rows: report.dateRows.map((dr) => ({
          dateDisplay: dr.dateDisplay,
          shiftsLabel: `${dr.dayShiftCount}D / ${dr.nightShiftCount}N`,
          pmsL: dr.pmsLiters,
          agoL: dr.agoLiters,
          meterL: dr.meterLiters,
          lpgKg: dr.lpgKg,
          lubesL: dr.lubesLiters,
          revKes: dr.totalRevenueKes,
          costKes: dr.totalCostKes,
          gpKes: dr.grossProfitKes,
          cashKes: dr.cashKes,
          mpesaKes: dr.mpesaKes,
          creditKes: dr.creditKes,
          expKes: dr.expensesKes,
          netCashKes: dr.netCashKes,
          dips: dr.dipSummaryText,
        })),
        totalsRow: {
          dateDisplay: "TOTAL",
          shiftsLabel: `${report.shiftRows.length} shifts`,
          pmsL: report.pmsMeterLiters,
          agoL: report.agoMeterLiters,
          meterL: report.totalMeterSalesLiters,
          lpgKg: report.lpgTotalKg,
          lubesL: report.lubesTotalLiters,
          revKes: report.grandTotalRevenueKes,
          costKes: report.grandTotalCostKes,
          gpKes: report.grandTotalGrossProfitKes,
          cashKes: report.cashSalesKes,
          mpesaKes: report.mpesaSalesKes,
          creditKes: report.creditSalesKes,
          expKes: report.expensesKes,
          netCashKes: report.netCashExpectedKes,
          dips: `${fmtNum(report.totalDipLiters, 0, 2)} L`,
        },
      },
      {
        sheetName: "Shiftwise & Attendant Log",
        title: `SHIFTWISE & ATTENDANT RECONCILIATION — ${report.stationShortName}`,
        subtitle: report.dateDisplay,
        accentColorHex: "3730A3",
        tabColorHex: "4F46E5",
        columns: [
          { header: "Date", key: "date", minWidth: 13 },
          { header: "Window", key: "window", minWidth: 10 },
          { header: "Open->Close", key: "timeRange", minWidth: 14 },
          { header: "Code", key: "code", minWidth: 10 },
          { header: "Pump", key: "pump", minWidth: 16 },
          { header: "Attendant", key: "attendant", minWidth: 20 },
          { header: "NzA (L)", key: "nzAL", type: "liters", minWidth: 13 },
          { header: "NzB (L)", key: "nzBL", type: "liters", minWidth: 13 },
          { header: "Total Meter (L)", key: "meterL", type: "liters", minWidth: 15 },
          { header: "POS (L)", key: "posL", type: "liters", minWidth: 13 },
          { header: "Sales (KES)", key: "sales", type: "currency", minWidth: 16 },
          { header: "Cost (KES)", key: "cost", type: "currency", minWidth: 15 },
          { header: "Profit", key: "profit", type: "currency", minWidth: 15 },
          { header: "Cash", key: "cash", type: "currency", minWidth: 14 },
          { header: "M-Pesa", key: "mpesa", type: "currency", minWidth: 14 },
          { header: "Credit", key: "credit", type: "currency", minWidth: 14 },
          { header: "Status", key: "status", minWidth: 10 },
        ],
        rows: report.shiftRows.map((sr) => ({
          date: sr.dateDisplay,
          window: sr.shiftType.toUpperCase(),
          timeRange: `${sr.openTimeDisplay}-${sr.closeTimeDisplay}`,
          code: sr.pumpShortCode,
          pump: sr.pumpName,
          attendant: sr.attendantName,
          nzAL: sr.nozzleALiters,
          nzBL: sr.nozzleBLiters,
          meterL: sr.meterLiters,
          posL: sr.posLiters,
          sales: sr.salesKes,
          cost: sr.costKes,
          profit: sr.profitKes,
          cash: sr.cashKes,
          mpesa: sr.mpesaKes,
          credit: sr.creditKes,
          status: sr.isClosed ? "CLOSED" : "LIVE",
        })),
      },
      {
        sheetName: "Tank Dips & Stock Value",
        title: `UNDERGROUND TANK DIPS — ${report.stationShortName}`,
        subtitle: report.dateDisplay,
        accentColorHex: "1D4ED8",
        tabColorHex: "0284C7",
        columns: [
          { header: "Code", key: "code", minWidth: 10 },
          { header: "Tank Name", key: "tankName", minWidth: 22 },
          { header: "Fuel Grade", key: "fuelName", minWidth: 16 },
          { header: "Physical Dip (L)", key: "dipL", type: "liters", minWidth: 16 },
          { header: "Book Dip (L)", key: "bookL", type: "liters", minWidth: 16 },
          { header: "Fill %", key: "fillPct", type: "percent", minWidth: 10 },
          { header: "Cost / L", key: "costRate", type: "currency", minWidth: 14 },
          { header: "Value @ Cost", key: "costVal", type: "currency", minWidth: 18 },
          { header: "Sell / L", key: "sellRate", type: "currency", minWidth: 14 },
          { header: "Value @ Sales", key: "sellVal", type: "currency", minWidth: 18 },
        ],
        rows: report.tanks.map((t) => ({
          code: t.shortCode,
          tankName: t.tankName,
          fuelName: t.fuelName,
          dipL: t.physicalDipLiters,
          bookL: t.bookDipLiters,
          fillPct: t.fillPct,
          costRate: t.costPerLiter,
          costVal: t.stockValueCostKes,
          sellRate: t.pricePerLiter,
          sellVal: t.stockValueSalesKes,
        })),
        totalsRow: {
          code: "TOTAL",
          tankName: `${report.tanks.length} Underground Tanks`,
          fuelName: "",
          dipL: report.totalDipLiters,
          bookL: report.tanks.reduce((s, t) => s + t.bookDipLiters, 0),
          fillPct: report.totalDipCapacityLiters > 0 ? (report.totalDipLiters / report.totalDipCapacityLiters) * 100 : 0,
          costRate: 0,
          costVal: report.totalDipCostValueKes,
          sellRate: 0,
          sellVal: report.totalDipSalesValueKes,
        },
      },
      {
        sheetName: "Pump & Nozzle Meters",
        title: `PUMP & DUAL-NOZZLE LEDGER — ${report.stationShortName}`,
        subtitle: report.dateDisplay,
        accentColorHex: "059669",
        tabColorHex: "10B981",
        columns: [
          { header: "Code", key: "code", minWidth: 12 },
          { header: "Nozzle / Pump", key: "pump", minWidth: 24 },
          { header: "Fuel Grade", key: "fuel", minWidth: 15 },
          { header: "Open Meter", key: "openM", type: "liters", minWidth: 15 },
          { header: "Close Meter", key: "closeM", type: "liters", minWidth: 15 },
          { header: "Sold (L)", key: "soldL", type: "liters", minWidth: 15 },
          { header: "Cost Value", key: "costVal", type: "currency", minWidth: 17 },
          { header: "Sales Value", key: "salesVal", type: "currency", minWidth: 17 },
          { header: "Profit", key: "profitVal", type: "currency", minWidth: 16 },
        ],
        rows: report.nozzleRows.map((nz) => ({
          code: `${nz.pumpShortCode}-${nz.nozzleLetter}`,
          pump: nz.nozzleLabel,
          fuel: nz.fuelName,
          openM: nz.openMeter,
          closeM: nz.closeMeter,
          soldL: nz.soldLiters,
          costVal: nz.costKes,
          salesVal: nz.salesKes,
          profitVal: nz.profitKes,
        })),
        totalsRow: {
          code: "TOTAL",
          pump: `${report.meters.length} Pumps · ${report.nozzleRows.length} Nozzles`,
          fuel: `PMS: ${fmtNum(report.pmsMeterLiters, 0, 2)}L · AGO: ${fmtNum(report.agoMeterLiters, 0, 2)}L`,
          openM: 0,
          closeM: 0,
          soldL: report.totalMeterSalesLiters,
          costVal: report.totalFuelCostKes,
          salesVal: report.totalFuelSalesKes,
          profitVal: report.totalFuelProfitKes,
        },
      },
      {
        sheetName: "LPG & Lubricants",
        title: `LPG GASES (KG) & LUBRICANTS (L) — ${report.stationShortName}`,
        subtitle: report.dateDisplay,
        accentColorHex: "B45309",
        tabColorHex: "F59E0B",
        columns: [
          { header: "Category", key: "cat", minWidth: 14 },
          { header: "SKU Code", key: "code", minWidth: 14 },
          { header: "Product Name", key: "name", minWidth: 26 },
          { header: "Units Sold", key: "qty", type: "number", minWidth: 12 },
          { header: "Volume / Weight", key: "vol", minWidth: 16, align: "right" },
          { header: "Cost Value", key: "costVal", type: "currency", minWidth: 16 },
          { header: "Sales Value", key: "salesVal", type: "currency", minWidth: 16 },
          { header: "Profit", key: "profitVal", type: "currency", minWidth: 16 },
        ],
        rows: [
          ...report.lpgLines.map((l) => ({
            cat: "LPG GAS",
            code: l.code,
            name: l.name,
            qty: l.qtyUnits,
            vol: `${fmtNum(l.volumeValue, 0, 2)} KG`,
            costVal: l.totalCostKes,
            salesVal: l.totalSalesKes,
            profitVal: l.profitKes,
          })),
          ...report.lubesLines.map((l) => ({
            cat: "LUBRICANT",
            code: l.code,
            name: l.name,
            qty: l.qtyUnits,
            vol: `${fmtNum(l.volumeValue, 0, 3)} L`,
            costVal: l.totalCostKes,
            salesVal: l.totalSalesKes,
            profitVal: l.profitKes,
          })),
        ],
        totalsRow: {
          cat: "TOTAL",
          code: "LPG+LUBES",
          name: `${report.lpgTotalUnits} LPG · ${report.lubesTotalUnits} Lubes`,
          qty: report.lpgTotalUnits + report.lubesTotalUnits,
          vol: `${fmtNum(report.lpgTotalKg, 0, 2)} KG / ${fmtNum(report.lubesTotalLiters, 0, 2)} L`,
          costVal: report.lpgCostKes + report.lubesCostKes,
          salesVal: report.lpgSalesKes + report.lubesSalesKes,
          profitVal: report.lpgProfitKes + report.lubesProfitKes,
        },
      },
    ],
  })
}

// ==================== 5. DEDICATED TANK DIPS EXPORTS (WHATSAPP, THERMAL, REAL PDF) ====================

export function buildDirectorsDipsWhatsAppText(
  report: DirectorsDailyReport,
  mode: "compact" | "detailed" = "detailed"
): string {
  const lines: string[] = []
  lines.push(`*DIPS FOR ${report.stationShortName} ${report.dateDisplay}*`)
  if (report.shiftWindow !== "all") {
    lines.push(`Shift: *${report.shiftWindow.toUpperCase()} SHIFT*`)
  }
  lines.push("")
  for (const t of report.tanks) {
    if (mode === "compact") {
      lines.push(`${t.shortCode}-${fmtNum(t.physicalDipLiters, 0, 2)} L`)
    } else {
      const tankLabel = t.tankName && t.tankName !== t.shortCode ? ` (${t.tankName})` : ""
      lines.push(
        `*${t.shortCode}*${tankLabel}: *${fmtNum(t.physicalDipLiters, 0, 2)} L* (${t.fillPct.toFixed(0)}%)`
      )
      const valParts: string[] = []
      if (t.stockValueCostKes > 0) valParts.push(`Cost: ${formatCurrency(t.stockValueCostKes)}`)
      valParts.push(`Sales: ${formatCurrency(t.stockValueSalesKes)}`)
      if (t.bookDipLiters > 0 && Math.abs(t.dipDeltaLiters) >= 1) {
        valParts.push(`Var vs Book: ${t.dipDeltaLiters > 0 ? "+" : ""}${fmtNum(t.dipDeltaLiters, 0, 1)} L`)
      }
      lines.push(`  ${valParts.join(" | ")}`)
    }
  }
  lines.push("")
  lines.push(`*TOTAL DIPS: ${fmtNum(report.totalDipLiters, 0, 2)} L*`)
  const overallFill =
    report.totalDipCapacityLiters > 0
      ? Math.round((report.totalDipLiters / report.totalDipCapacityLiters) * 100)
      : 0
  if (overallFill > 0) {
    lines.push(`Tank Capacity Fill: ${overallFill}% (${fmtNum(report.totalDipCapacityLiters, 0, 0)} L Cap)`)
  }
  if (report.totalDipCostValueKes > 0) {
    lines.push(`Stock @ Buying Cost: ${formatCurrency(report.totalDipCostValueKes)}`)
  }
  lines.push(`Stock @ Sales Price: *${formatCurrency(report.totalDipSalesValueKes)}*`)
  if (mode === "detailed") {
    if (report.totalDipMarginKes > 0) {
      lines.push(`Unrealized Stock Margin: ${formatCurrency(report.totalDipMarginKes)}`)
    }
    if (report.refillDeliveriesLiters > 0) {
      lines.push(`Refills Received: +${fmtNum(report.refillDeliveriesLiters, 0, 2)} L`)
    }
    lines.push(`_Generated ${report.generatedAtDisplay} (EAT)_`)
  }
  return lines.join("\n")
}

function pdfAsciiSafe(input: string): string {
  return String(input || "")
    .replace(/[·•]/g, "-")
    .replace(/[→➔➜]/g, "->")
    .replace(/[—–]/g, "-")
    .replace(/[^\x20-\x7E]/g, " ")
}

function escapePdfLiteral(input: string): string {
  return pdfAsciiSafe(input)
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)")
}

function buildThermalDipsPdfUint8Array(
  report: DirectorsDailyReport,
  widthMm: 80 | 58 = 80
): Uint8Array {
  const is58 = widthMm === 58
  const pageWidthPt = is58 ? 164.41 : 226.77
  const marginX = is58 ? 6 : 8
  const rightEdge = pageWidthPt - marginX
  const maxCols = is58 ? 34 : 44
  const fontSize = is58 ? 6.6 : 7.6
  const lineH = is58 ? 9.4 : 10.8
  const tblFont = is58 ? 5.2 : 6.4
  const tblCharW = tblFont * 0.6

  // Vertical column divider X coordinates separating Tank | Dip (L) | Cost | Sales
  const x1 = is58 ? 44 : 62
  const x2 = is58 ? 80 : 108
  const x3 = is58 ? 119 : 159

  const padLR = (leftRaw: string, rightRaw: string): string => {
    const left = pdfAsciiSafe(leftRaw)
    const right = pdfAsciiSafe(rightRaw)
    const gap = Math.max(1, maxCols - left.length - right.length)
    if (left.length + 1 + right.length > maxCols) {
      const keepLeft = Math.max(4, maxCols - right.length - 2)
      return `${left.slice(0, keepLeft)}.. ${right}`.slice(0, maxCols)
    }
    return `${left}${" ".repeat(gap)}${right}`
  }

  const centerText = (raw: string): string => {
    const s = pdfAsciiSafe(raw).slice(0, maxCols)
    const leftPad = Math.max(0, Math.floor((maxCols - s.length) / 2))
    return `${" ".repeat(leftPad)}${s}`
  }

  const dashRule = "-".repeat(maxCols)
  const dblRule = "=".repeat(maxCols)

  type PdfLine =
    | { kind: "text"; text: string; bold?: boolean; banner?: boolean; spaceBefore?: number }
    | { kind: "table_start"; spaceBefore?: number }
    | { kind: "table_header" }
    | { kind: "table_row"; tankCode: string; subMeta: string; dipStr: string; costStr: string; salesStr: string }
    | { kind: "table_end" }

  const items: PdfLine[] = []

  items.push({ kind: "text", text: centerText(report.companyName.toUpperCase()), bold: true })
  if (report.kraPin) items.push({ kind: "text", text: centerText(`KRA PIN: ${report.kraPin}`) })
  items.push({ kind: "text", text: centerText(report.stationLabel) })
  items.push({
    kind: "text",
    text: centerText(`THERMAL DIPS - ${report.stationShortName}`),
    bold: true,
    banner: true,
    spaceBefore: 3,
  })
  items.push({
    kind: "text",
    text: centerText(`${report.dateDisplay} (${report.shiftWindow.toUpperCase()})`),
    bold: true,
  })
  items.push({ kind: "text", text: padLR("Printed:", report.generatedAtDisplay.slice(0, 22)) })

  // Tabular tank dips section with thin vertical rules
  items.push({ kind: "table_start", spaceBefore: 4 })
  items.push({ kind: "table_header" })
  for (const t of report.tanks) {
    const costFormatted = t.stockValueCostKes > 0 ? fmtNum(t.stockValueCostKes, 0, 0) : "-"
    const salesFormatted = fmtNum(t.stockValueSalesKes, 0, 0)
    const dipFormatted = fmtNum(t.physicalDipLiters, 0, 2)
    items.push({
      kind: "table_row",
      tankCode: t.shortCode,
      subMeta: `${deriveShortGradePrefix(t.fuelName)} ${t.fillPct.toFixed(0)}%`,
      dipStr: dipFormatted,
      costStr: costFormatted,
      salesStr: salesFormatted,
    })
  }
  items.push({ kind: "table_end" })

  items.push({
    kind: "text",
    text: padLR("TOTAL TANK DIPS:", `${fmtNum(report.totalDipLiters, 0, 2)} L`),
    bold: true,
    spaceBefore: 4,
  })
  const overallFill =
    report.totalDipCapacityLiters > 0
      ? Math.round((report.totalDipLiters / report.totalDipCapacityLiters) * 100)
      : 0
  items.push({
    kind: "text",
    text: padLR("TOTAL CAPACITY / FILL:", `${fmtNum(report.totalDipCapacityLiters, 0, 0)} L (${overallFill}%)`),
  })
  if (report.totalDipCostValueKes > 0) {
    items.push({ kind: "text", text: padLR("STOCK @ BUY COST:", formatCurrency(report.totalDipCostValueKes)), bold: true })
  }
  items.push({
    kind: "text",
    text: padLR("STOCK @ SALES PRICE:", formatCurrency(report.totalDipSalesValueKes)),
    bold: true,
  })
  if (report.totalDipMarginKes > 0) {
    items.push({ kind: "text", text: padLR("EST STOCK MARGIN:", formatCurrency(report.totalDipMarginKes)) })
  }
  if (report.refillDeliveriesLiters > 0) {
    items.push({
      kind: "text",
      text: padLR("REFILLS IN PERIOD:", `+${fmtNum(report.refillDeliveriesLiters, 0, 2)} L`),
    })
  }
  items.push({ kind: "text", text: dblRule, spaceBefore: 3 })
  items.push({ kind: "text", text: centerText(`Mgr Sign: ____________________`), spaceBefore: 6 })
  items.push({ kind: "text", text: centerText(`Dir Audit: ___________________`), spaceBefore: 4 })
  items.push({ kind: "text", text: centerText("AlphaPlus ERP - Thermal Dips Roll"), spaceBefore: 3 })

  // Compute exact page height dynamically
  const headerH = 12
  const rowH = is58 ? 16 : 19
  let calcHeight = 18
  for (const it of items) {
    if (it.kind === "text") calcHeight += (it.spaceBefore || 0) + lineH
    else if (it.kind === "table_start") calcHeight += it.spaceBefore || 0
    else if (it.kind === "table_header") calcHeight += headerH
    else if (it.kind === "table_row") calcHeight += rowH
    else if (it.kind === "table_end") calcHeight += 4
  }
  const pageHeightPt = Math.max(230, Math.ceil(calcHeight + 18))

  const streamOps: string[] = []
  let y = pageHeightPt - 18
  let tableTopY = 0

  const drawTextAt = (x: number, ty: number, txt: string, size: number, bold = false) => {
    const alias = bold ? "/F2" : "/F1"
    streamOps.push(`BT ${alias} ${size.toFixed(2)} Tf ${x.toFixed(2)} ${ty.toFixed(2)} Td (${escapePdfLiteral(txt)}) Tj ET`)
  }

  const drawRightInCol = (colRight: number, ty: number, txt: string, size: number, bold = false) => {
    const clean = pdfAsciiSafe(txt)
    const tx = Math.max(marginX, colRight - 2.5 - clean.length * (size * 0.6))
    drawTextAt(tx, ty, clean, size, bold)
  }

  for (const it of items) {
    if (it.kind === "text") {
      y -= it.spaceBefore || 0
      if (it.banner) {
        const boxH = lineH + 4
        streamOps.push(`0.05 0.05 0.06 rg`)
        streamOps.push(`${marginX.toFixed(2)} ${(y - 2.5).toFixed(2)} ${(pageWidthPt - marginX * 2).toFixed(2)} ${boxH.toFixed(2)} re f`)
        streamOps.push(`1 1 1 rg`)
        drawTextAt(marginX, y + 1, it.text, fontSize, true)
        streamOps.push(`0 0 0 rg`)
      } else {
        streamOps.push(`0.04 0.04 0.05 rg`)
        drawTextAt(marginX, y, it.text, fontSize, !!it.bold)
      }
      y -= lineH
    } else if (it.kind === "table_start") {
      y -= it.spaceBefore || 0
      tableTopY = y + 3
    } else if (it.kind === "table_header") {
      // Shaded header bar + top/bottom dark border
      streamOps.push(`0.94 0.94 0.96 rg`)
      streamOps.push(`${marginX.toFixed(2)} ${(tableTopY - headerH).toFixed(2)} ${(rightEdge - marginX).toFixed(2)} ${headerH.toFixed(2)} re f`)
      streamOps.push(`0.05 0.05 0.06 RG 0.75 w`)
      streamOps.push(`${marginX.toFixed(2)} ${tableTopY.toFixed(2)} m ${rightEdge.toFixed(2)} ${tableTopY.toFixed(2)} l S`)
      streamOps.push(`${marginX.toFixed(2)} ${(tableTopY - headerH).toFixed(2)} m ${rightEdge.toFixed(2)} ${(tableTopY - headerH).toFixed(2)} l S`)
      streamOps.push(`0.04 0.04 0.05 rg`)
      const hy = tableTopY - headerH + 3.5
      drawTextAt(marginX + 2, hy, "TANK", tblFont, true)
      drawRightInCol(x2, hy, "DIP (L)", tblFont, true)
      drawRightInCol(x3, hy, "COST KES", tblFont, true)
      drawRightInCol(rightEdge, hy, "SALE KES", tblFont, true)
      y = tableTopY - headerH
    } else if (it.kind === "table_row") {
      const rowBottom = y - rowH
      streamOps.push(`0.04 0.04 0.05 rg`)
      drawTextAt(marginX + 2, y - (is58 ? 6.5 : 7.5), it.tankCode.slice(0, Math.floor((x1 - marginX - 4) / tblCharW)), tblFont, true)
      streamOps.push(`0.35 0.35 0.38 rg`)
      drawTextAt(marginX + 2, y - (is58 ? 12.8 : 14.5), it.subMeta.slice(0, Math.floor((x1 - marginX - 4) / tblCharW)), Math.max(4.6, tblFont - 0.7), false)
      streamOps.push(`0.04 0.04 0.05 rg`)
      const midY = y - (is58 ? 9.5 : 10.8)
      drawRightInCol(x2, midY, it.dipStr, tblFont, true)
      drawRightInCol(x3, midY, it.costStr, tblFont, false)
      drawRightInCol(rightEdge, midY, it.salesStr, tblFont, true)
      // Thin dashed horizontal separator under each tank row
      streamOps.push(`0.70 0.70 0.75 RG 0.40 w [2 2] 0 d`)
      streamOps.push(`${marginX.toFixed(2)} ${rowBottom.toFixed(2)} m ${rightEdge.toFixed(2)} ${rowBottom.toFixed(2)} l S`)
      streamOps.push(`[] 0 d`)
      y = rowBottom
    } else if (it.kind === "table_end") {
      const tableBottomY = y
      // Solid bottom border
      streamOps.push(`0.05 0.05 0.06 RG 0.75 w`)
      streamOps.push(`${marginX.toFixed(2)} ${tableBottomY.toFixed(2)} m ${rightEdge.toFixed(2)} ${tableBottomY.toFixed(2)} l S`)
      // Continuous thin vertical lines separating TANK | DIP (L) | COST KES | SALE KES
      streamOps.push(`0.42 0.42 0.46 RG 0.45 w`)
      streamOps.push(`${x1.toFixed(2)} ${tableTopY.toFixed(2)} m ${x1.toFixed(2)} ${tableBottomY.toFixed(2)} l S`)
      streamOps.push(`${x2.toFixed(2)} ${tableTopY.toFixed(2)} m ${x2.toFixed(2)} ${tableBottomY.toFixed(2)} l S`)
      streamOps.push(`${x3.toFixed(2)} ${tableTopY.toFixed(2)} m ${x3.toFixed(2)} ${tableBottomY.toFixed(2)} l S`)
      y -= 4
    }
  }

  const streamStr = streamOps.join("\n") + "\n"
  const enc = new TextEncoder()
  const streamBytes = enc.encode(streamStr)

  const parts: Uint8Array[] = []
  const offsets: number[] = []
  let bytePos = 0

  const pushStr = (s: string) => {
    const b = enc.encode(s)
    parts.push(b)
    bytePos += b.length
  }

  const addObj = (id: number, body: string) => {
    offsets[id] = bytePos
    pushStr(`${id} 0 obj\n${body}\nendobj\n`)
  }

  pushStr("%PDF-1.4\n")
  addObj(1, "<< /Type /Catalog /Pages 2 0 R >>")
  addObj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>")
  addObj(
    3,
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidthPt.toFixed(2)} ${pageHeightPt.toFixed(
      2
    )}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>`
  )
  addObj(4, "<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>")
  addObj(5, "<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >>")

  offsets[6] = bytePos
  pushStr(`6 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`)
  parts.push(streamBytes)
  bytePos += streamBytes.length
  pushStr("endstream\nendobj\n")

  const xrefPos = bytePos
  pushStr(`xref\n0 7\n0000000000 65535 f \n`)
  for (let i = 1; i <= 6; i++) {
    const offStr = String(offsets[i]).padStart(10, "0")
    pushStr(`${offStr} 00000 n \n`)
  }
  pushStr(`trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`)

  const totalLen = parts.reduce((s, p) => s + p.length, 0)
  const output = new Uint8Array(totalLen)
  let cursor = 0
  for (const p of parts) {
    output.set(p, cursor)
    cursor += p.length
  }
  return output
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = ""
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

export function createDirectorsDipsThermalPdfFile(
  report: DirectorsDailyReport,
  widthMm: 80 | 58 = 80
): { fileName: string; blob: Blob; file: File; dataUri: string } {
  const bytes = buildThermalDipsPdfUint8Array(report, widthMm)
  const arrayCopy = new Uint8Array(bytes.length)
  arrayCopy.set(bytes)
  const slug = report.stationShortName.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "station"
  const fileName = `thermal-dips-${widthMm}mm-${slug}-${report.dateFrom}.pdf`
  const blob = new Blob([arrayCopy], { type: "application/pdf" })
  const file = new File([blob], fileName, { type: "application/pdf" })
  const dataUri = `data:application/pdf;base64,${uint8ToBase64(bytes)}`
  return { fileName, blob, file, dataUri }
}

export function downloadDirectorsDipsThermalPdf(
  report: DirectorsDailyReport,
  widthMm: 80 | 58 = 80
): { fileName: string; blob: Blob; file: File } {
  const { fileName, blob, file } = createDirectorsDipsThermalPdfFile(report, widthMm)
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 4000)
  return { fileName, blob, file }
}

export function printDirectorsDipsThermalReport(
  report: DirectorsDailyReport,
  options?: { widthMm?: 80 | 58; autoPrint?: boolean }
): boolean {
  const win = window.open("", "_blank", "width=560,height=860")
  if (!win) return false

  const widthMm = options?.widthMm || 80
  const autoPrint = options?.autoPrint ?? false
  const pdf80 = createDirectorsDipsThermalPdfFile(report, 80)
  const pdf58 = createDirectorsDipsThermalPdfFile(report, 58)
  const png80 = renderDirectorsDipsThermalPngDataUrl(report, 80)
  const png58 = renderDirectorsDipsThermalPngDataUrl(report, 58)
  const overallFill =
    report.totalDipCapacityLiters > 0
      ? Math.round((report.totalDipLiters / report.totalDipCapacityLiters) * 100)
      : 0

  win.document.open()
  win.document.write(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>THERMAL DIPS · ${escapeHtml(report.stationShortName)} · ${escapeHtml(report.dateDisplay)}</title>
  <style id="page-size-style">
    @page { size: ${widthMm}mm auto; margin: 2mm; }
  </style>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: #e2e8f0;
      font-family: 'Courier New', Courier, 'Lucida Console', monospace;
      color: #09090b;
      padding: 14px 10px 30px;
      display: flex;
      flex-direction: column;
      align-items: center;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .toolbar {
      width: 100%;
      max-width: 560px;
      background: #0f172a;
      color: #fff;
      padding: 10px 12px;
      border-radius: 14px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      margin-bottom: 10px;
      font-family: 'Inter', 'Segoe UI', system-ui, sans-serif;
    }
    .tb-group { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    .tb-btn {
      border: 1px solid rgba(255,255,255,0.22);
      background: rgba(255,255,255,0.1);
      color: #fff;
      padding: 5px 9px;
      border-radius: 9px;
      font-size: 11px;
      font-weight: 700;
      text-decoration: none;
      cursor: pointer;
    }
    .tb-btn.active { background: #1d4ed8; border-color: #60a5fa; }
    .tb-wa { background: #16a34a; border-color: #4ade80; }
    .tb-toast {
      width: 100%;
      max-width: 560px;
      margin-bottom: 10px;
      padding: 8px 12px;
      border-radius: 10px;
      background: #065f46;
      color: #ecfdf5;
      font-family: 'Inter', 'Segoe UI', system-ui, sans-serif;
      font-size: 11.5px;
      font-weight: 700;
      display: none;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .tb-toast.show { display: flex; }
    .tb-print {
      background: linear-gradient(135deg, #10b981, #059669);
      border: none;
      color: #fff;
      padding: 6px 12px;
      border-radius: 9px;
      font-size: 11px;
      font-weight: 800;
      cursor: pointer;
    }
    .ticket {
      background: #ffffff;
      width: ${widthMm}mm;
      padding: 4.5mm 3.5mm 6mm;
      box-shadow: 0 16px 42px rgba(15, 23, 42, 0.2);
      border-top: 4px solid #09090b;
      font-size: 10.5px;
    }
    .ticket.w58 { width: 58mm; padding: 3mm 2.2mm 5mm; font-size: 9.2px; }
    .center { text-align: center; }
    .mono { font-variant-numeric: tabular-nums; }
    .co-name { font-size: 12.5px; font-weight: 900; text-transform: uppercase; }
    .sub-meta { font-size: 9px; color: #27272a; margin-top: 2px; line-height: 1.35; }
    .banner { background: #09090b; color: #fff; text-align: center; padding: 6px 4px; margin: 7px 0 6px; }
    .banner .t1 { font-size: 11.5px; font-weight: 900; letter-spacing: 0.06em; }
    .banner .t2 { font-size: 9px; font-weight: 700; margin-top: 2px; }
    .kv { display: flex; justify-content: space-between; align-items: baseline; gap: 4px; padding: 1.5px 0; }
    .kv.bold { font-weight: 900; }
    .sec-hdr {
      background: #f4f4f5;
      border-top: 1.5px solid #09090b;
      border-bottom: 1.5px solid #09090b;
      padding: 3.5px 4px;
      margin: 7px 0 4px;
      font-size: 9.8px;
      font-weight: 900;
      display: flex;
      justify-content: space-between;
    }
    table.tbl { width: 100%; border-collapse: collapse; margin: 2px 0; }
    table.tbl th { font-size: 8.2px; font-weight: 900; border-top: 1px solid #09090b; border-bottom: 1px solid #09090b; padding: 3px 3.5px; text-align: left; background: #f4f4f5; }
    table.tbl td { padding: 3.5px 3.5px; border-bottom: 1px dashed #d4d4d8; vertical-align: top; }
    table.tbl th.r, table.tbl td.r { text-align: right; }
    table.tbl.tbl-dips th + th, table.tbl.tbl-dips td + td {
      border-left: 0.75px solid #71717a;
      padding-left: 4px;
    }
    .ticket.w58 table.tbl.tbl-dips th, .ticket.w58 table.tbl.tbl-dips td { padding: 2.5px 2px; font-size: 8.4px; }
    .ticket.w58 table.tbl.tbl-dips th + th, .ticket.w58 table.tbl.tbl-dips td + td { padding-left: 2.5px; }
    .tot-box { border: 1.5px solid #09090b; padding: 4.5px 5px; margin: 6px 0; background: #fafafa; }
    .tot-box .kv.grand { font-size: 11.2px; font-weight: 900; border-top: 1.5px solid #09090b; margin-top: 3px; padding-top: 3px; }
    .sig-line { border-top: 1px dashed #09090b; margin-top: 14px; padding-top: 2px; font-size: 8.8px; text-align: center; }
    @media print {
      body { background: #fff; padding: 0; }
      .toolbar, .tb-toast { display: none !important; }
      .ticket { box-shadow: none; border-top: none; margin: 0; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div class="tb-group">
      <button type="button" id="btn80" class="tb-btn ${widthMm === 80 ? "active" : ""}" onclick="setWidth(80)">80mm</button>
      <button type="button" id="btn58" class="tb-btn ${widthMm === 58 ? "active" : ""}" onclick="setWidth(58)">58mm</button>
      <a id="dlPng" class="tb-btn" href="${escapeHtml(widthMm === 58 ? png58.dataUrl : png80.dataUrl)}" download="${escapeHtml(widthMm === 58 ? png58.fileName : png80.fileName)}">Save PNG</a>
      <a id="dlPdf" class="tb-btn" href="${widthMm === 58 ? pdf58.dataUri : pdf80.dataUri}" download="${escapeHtml(widthMm === 58 ? pdf58.fileName : pdf80.fileName)}">Save PDF</a>
      <button type="button" class="tb-btn tb-wa" onclick="shareWhatsAppPng()">WhatsApp PNG</button>
    </div>
    <div class="tb-group">
      <button type="button" class="tb-print" onclick="window.print()">Print Thermal Dips</button>
      <button type="button" class="tb-btn" onclick="window.close()">Close</button>
    </div>
  </div>
  <div id="waToast" class="tb-toast">
    <span id="waToastMsg">Thermal Dips PNG image copied!</span>
    <a class="tb-btn" href="whatsapp://" style="background:#059669;border-color:#6ee7b7;text-decoration:none;">Open WhatsApp App</a>
  </div>

  <div id="ticket" class="ticket ${widthMm === 58 ? "w58" : ""}">
    <div class="center">
      <div class="co-name">${escapeHtml(report.companyName)}</div>
      <div class="sub-meta">
        ${escapeHtml(report.stationLabel)}
        ${report.kraPin ? `<br/>PIN: <strong>${escapeHtml(report.kraPin)}</strong>` : ""}
      </div>
    </div>
    <div class="banner">
      <div class="t1">UNDERGROUND TANK DIPS</div>
      <div class="t2">${escapeHtml(report.stationShortName)} · ${escapeHtml(report.dateDisplay)}</div>
    </div>
    <div class="kv"><span>Printed:</span><span class="mono">${escapeHtml(report.generatedAtDisplay)}</span></div>
    <div class="sec-hdr">
      <span>TANK DIPS &amp; VALUATION</span>
      <span>${report.tanks.length} TANKS</span>
    </div>
    <table class="tbl tbl-dips mono">
      <thead>
        <tr>
          <th>TANK</th>
          <th class="r">DIP (L)</th>
          <th class="r">COST KES</th>
          <th class="r">SALE KES</th>
        </tr>
      </thead>
      <tbody>
        ${report.tanks
          .map(
            (t) => `
          <tr>
            <td>
              <strong>${escapeHtml(t.shortCode)}</strong> <span style="font-size:8.2px;">[${t.dipSource === "manual_override" ? "EDIT" : t.dipSource === "physical_dip" ? "DIP" : "BOOK"}]</span><br/>
              <span style="font-size:8.2px;color:#3f3f46;">${escapeHtml(t.fuelName)} · ${t.fillPct}%</span>
            </td>
            <td class="r"><strong>${fmtNum(t.physicalDipLiters, 0, 2)}</strong></td>
            <td class="r">${t.stockValueCostKes > 0 ? fmtNum(t.stockValueCostKes, 0, 0) : "—"}</td>
            <td class="r"><strong>${fmtNum(t.stockValueSalesKes, 0, 0)}</strong></td>
          </tr>`
          )
          .join("")}
      </tbody>
    </table>
    <div class="tot-box mono">
      <div class="kv grand"><span>TOTAL DIPS:</span><span>${fmtNum(report.totalDipLiters, 0, 2)} L</span></div>
      <div class="kv"><span>Capacity / Fill:</span><span>${fmtNum(report.totalDipCapacityLiters, 0, 0)} L (${overallFill}%)</span></div>
      ${report.totalDipCostValueKes > 0 ? `<div class="kv"><span>Stock @ Buying Cost:</span><span>${formatCurrency(report.totalDipCostValueKes)}</span></div>` : ""}
      <div class="kv bold"><span>Stock @ Sales Price:</span><span>${formatCurrency(report.totalDipSalesValueKes)}</span></div>
      ${report.totalDipMarginKes > 0 ? `<div class="kv"><span>Est. Stock Margin:</span><span>${formatCurrency(report.totalDipMarginKes)}</span></div>` : ""}
      ${report.refillDeliveriesLiters > 0 ? `<div class="kv"><span>Refills Received:</span><span>+${fmtNum(report.refillDeliveriesLiters, 0, 2)} L</span></div>` : ""}
    </div>
    <div class="sig-line">Manager Sign / Stamp</div>
    <div class="sig-line">Director Audit Verify</div>
  </div>
  <script>
    var curWidth = ${widthMm};
    var pdf80Uri = ${JSON.stringify(pdf80.dataUri)};
    var pdf80Name = ${JSON.stringify(pdf80.fileName)};
    var pdf58Uri = ${JSON.stringify(pdf58.dataUri)};
    var pdf58Name = ${JSON.stringify(pdf58.fileName)};
    var png80Uri = ${JSON.stringify(png80.dataUrl)};
    var png80Name = ${JSON.stringify(png80.fileName)};
    var png58Uri = ${JSON.stringify(png58.dataUrl)};
    var png58Name = ${JSON.stringify(png58.fileName)};
    function setWidth(w) {
      curWidth = w;
      var ticket = document.getElementById('ticket');
      var ps = document.getElementById('page-size-style');
      var dl = document.getElementById('dlPdf');
      var dlPng = document.getElementById('dlPng');
      document.getElementById('btn80').classList.toggle('active', w === 80);
      document.getElementById('btn58').classList.toggle('active', w === 58);
      if (w === 58) {
        ticket.classList.add('w58');
        if (ps) ps.textContent = '@page { size: 58mm auto; margin: 2mm; }';
        if (dl) { dl.href = pdf58Uri; dl.download = pdf58Name; }
        if (dlPng && png58Uri) { dlPng.href = png58Uri; dlPng.download = png58Name; }
      } else {
        ticket.classList.remove('w58');
        if (ps) ps.textContent = '@page { size: 80mm auto; margin: 2mm; }';
        if (dl) { dl.href = pdf80Uri; dl.download = pdf80Name; }
        if (dlPng && png80Uri) { dlPng.href = png80Uri; dlPng.download = png80Name; }
      }
    }
    function dataUriToBlob(uri) {
      var parts = uri.split(',');
      var bin = atob(parts[1] || '');
      var u8 = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      return new Blob([u8], { type: 'image/png' });
    }
    function showToast(msg) {
      var box = document.getElementById('waToast');
      var txt = document.getElementById('waToastMsg');
      if (txt) txt.textContent = msg;
      if (box) box.classList.add('show');
    }
    function shareWhatsAppPng() {
      var uri = curWidth === 58 ? png58Uri : png80Uri;
      var fname = curWidth === 58 ? png58Name : png80Name;
      if (!uri) return;
      var blob = dataUriToBlob(uri);
      var isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
      var file = new File([blob], fname, { type: 'image/png' });
      if (isMobile && navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: fname }).catch(function(){});
        return;
      }
      if (navigator.clipboard && typeof ClipboardItem !== 'undefined') {
        navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).then(function() {
          showToast('Thermal Dips PNG copied! Switch to WhatsApp & press Ctrl+V to send the image.');
        }).catch(function() {
          var a = document.getElementById('dlPng');
          if (a) a.click();
          showToast('PNG downloaded (' + fname + ') — drag/attach it in WhatsApp!');
        });
      } else {
        var a = document.getElementById('dlPng');
        if (a) a.click();
        showToast('PNG downloaded (' + fname + ') — attach it directly in WhatsApp!');
      }
    }
    ${autoPrint ? "window.addEventListener('load', function(){ setTimeout(function(){ window.print(); }, 350); });" : ""}
  </script>
</body>
</html>`)
  win.document.close()
  return true
}

// ==================== 6. HIGH-DPI THERMAL PNG IMAGE RENDERER & WHATSAPP IMAGE SHARING ====================

interface ThermalPngResult {
  fileName: string
  dataUrl: string
  widthPx: number
  heightPx: number
}

function buildThermalPngEngine(widthMm: 80 | 58) {
  const is58 = widthMm === 58
  const outerPad = 14
  const ticketW = is58 ? 276 : 368
  const padX = is58 ? 11 : 14
  const left = outerPad + padX
  const right = outerPad + ticketW - padX
  const innerW = ticketW - padX * 2
  const fontMono = `'Courier New', Consolas, 'Liberation Mono', monospace`
  const cmds: Array<(ctx: CanvasRenderingContext2D) => void> = []
  let y = outerPad + 16

  const measureText = (ctx: CanvasRenderingContext2D, text: string, font: string) => {
    ctx.font = font
    return ctx.measureText(text).width
  }

  const addCenterText = (text: string, size: number, bold = false, color = "#09090b", lineH?: number) => {
    const lh = lineH ?? size + 4.5
    const drawY = y
    cmds.push((ctx) => {
      ctx.font = `${bold ? "700" : "400"} ${size}px ${fontMono}`
      ctx.fillStyle = color
      ctx.textAlign = "center"
      ctx.textBaseline = "top"
      ctx.fillText(text, outerPad + ticketW / 2, drawY, innerW)
    })
    y += lh
  }

  const addBanner = (t1: string, t2: string) => {
    y += 5
    const boxY = y
    const boxH = is58 ? 34 : 38
    cmds.push((ctx) => {
      ctx.fillStyle = "#09090b"
      ctx.fillRect(left, boxY, innerW, boxH)
      ctx.fillStyle = "#ffffff"
      ctx.textAlign = "center"
      ctx.textBaseline = "top"
      ctx.font = `700 ${is58 ? 11.5 : 13.5}px ${fontMono}`
      ctx.fillText(t1, outerPad + ticketW / 2, boxY + 6, innerW - 10)
      ctx.font = `700 ${is58 ? 8.8 : 9.8}px ${fontMono}`
      ctx.fillStyle = "#e4e4e7"
      ctx.fillText(t2, outerPad + ticketW / 2, boxY + (is58 ? 20 : 22), innerW - 10)
    })
    y += boxH + 6
  }

  const addKV = (k: string, v: string, size?: number, bold = false, color = "#09090b", padLeft = 0) => {
    const fz = size ?? (is58 ? 9.4 : 10.6)
    const lh = fz + 4.8
    const drawY = y
    cmds.push((ctx) => {
      const font = `${bold ? "700" : "400"} ${fz}px ${fontMono}`
      ctx.font = font
      ctx.fillStyle = color
      ctx.textBaseline = "top"
      const maxVw = Math.max(40, innerW - padLeft - 6)
      ctx.textAlign = "right"
      ctx.fillText(v, right, drawY, maxVw)
      const vw = Math.min(maxVw, measureText(ctx, v, font))
      ctx.textAlign = "left"
      ctx.fillText(k, left + padLeft, drawY, Math.max(30, innerW - padLeft - vw - 6))
    })
    y += lh
  }

  const addSubText = (text: string, size?: number, color = "#3f3f46", padLeft = 6) => {
    const fz = size ?? (is58 ? 8.2 : 9.1)
    const lh = fz + 3.5
    const drawY = y
    cmds.push((ctx) => {
      ctx.font = `400 ${fz}px ${fontMono}`
      ctx.fillStyle = color
      ctx.textAlign = "left"
      ctx.textBaseline = "top"
      ctx.fillText(text, left + padLeft, drawY, innerW - padLeft)
    })
    y += lh
  }

  const addDashedRule = (gap = 4) => {
    y += gap
    const ly = y
    cmds.push((ctx) => {
      ctx.save()
      ctx.strokeStyle = "#71717a"
      ctx.lineWidth = 0.85
      ctx.setLineDash([3, 2.5])
      ctx.beginPath()
      ctx.moveTo(left, ly)
      ctx.lineTo(right, ly)
      ctx.stroke()
      ctx.restore()
    })
    y += gap + 1
  }

  const addSectionHeader = (title: string, badge: string) => {
    y += 5
    const sy = y
    const sh = is58 ? 19 : 21
    cmds.push((ctx) => {
      ctx.fillStyle = "#f4f4f5"
      ctx.fillRect(left, sy, innerW, sh)
      ctx.strokeStyle = "#09090b"
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.moveTo(left, sy)
      ctx.lineTo(right, sy)
      ctx.moveTo(left, sy + sh)
      ctx.lineTo(right, sy + sh)
      ctx.stroke()
      ctx.fillStyle = "#09090b"
      ctx.font = `700 ${is58 ? 9.2 : 10.2}px ${fontMono}`
      ctx.textBaseline = "middle"
      ctx.textAlign = "left"
      ctx.fillText(title, left + 5, sy + sh / 2)
      ctx.textAlign = "right"
      ctx.fillText(badge, right - 5, sy + sh / 2)
    })
    y += sh + 5
  }

  const addDipsTableWithVerticalRules = (report: DirectorsDailyReport) => {
    const tTop = y
    const hdrH = is58 ? 18 : 20
    const rowH = is58 ? 29 : 33
    const col1W = Math.round(innerW * 0.31)
    const col2W = Math.round(innerW * 0.21)
    const col3W = Math.round(innerW * 0.23)
    const x1 = left + col1W
    const x2 = x1 + col2W
    const x3 = x2 + col3W

    const hdrFz = is58 ? 7.8 : 8.8
    const rowFz = is58 ? 9.0 : 10.3
    const subFz = is58 ? 7.5 : 8.4

    cmds.push((ctx) => {
      ctx.fillStyle = "#f4f4f5"
      ctx.fillRect(left, tTop, innerW, hdrH)
      ctx.strokeStyle = "#09090b"
      ctx.lineWidth = 1.1
      ctx.beginPath()
      ctx.moveTo(left, tTop)
      ctx.lineTo(right, tTop)
      ctx.moveTo(left, tTop + hdrH)
      ctx.lineTo(right, tTop + hdrH)
      ctx.stroke()

      ctx.fillStyle = "#09090b"
      ctx.font = `700 ${hdrFz}px ${fontMono}`
      ctx.textBaseline = "middle"
      const hy = tTop + hdrH / 2
      ctx.textAlign = "left"
      ctx.fillText("TANK", left + 3, hy)
      ctx.textAlign = "right"
      ctx.fillText("DIP (L)", x2 - 4, hy, col2W - 6)
      ctx.fillText("COST KES", x3 - 4, hy, col3W - 6)
      ctx.fillText("SALE KES", right - 3, hy, right - x3 - 6)
    })

    y = tTop + hdrH
    report.tanks.forEach((t, idx) => {
      const ry = y
      const srcTag = t.dipSource === "manual_override" ? "[EDIT]" : t.dipSource === "physical_dip" ? "[DIP]" : "[BOOK]"
      cmds.push((ctx) => {
        ctx.textBaseline = "top"
        ctx.fillStyle = "#09090b"
        ctx.textAlign = "left"
        ctx.font = `700 ${rowFz}px ${fontMono}`
        ctx.fillText(t.shortCode, left + 3, ry + 4, col1W - 8)
        const codeW = measureText(ctx, t.shortCode, `700 ${rowFz}px ${fontMono}`)
        ctx.font = `400 ${subFz - 0.5}px ${fontMono}`
        ctx.fillText(srcTag, left + 6 + Math.min(codeW, col1W - 28), ry + 5, Math.max(12, col1W - codeW - 10))
        ctx.fillStyle = "#3f3f46"
        ctx.font = `400 ${subFz}px ${fontMono}`
        ctx.fillText(`${t.fuelName} · ${t.fillPct.toFixed(0)}%`, left + 3, ry + (is58 ? 17 : 19), col1W - 6)

        ctx.fillStyle = "#09090b"
        ctx.textAlign = "right"
        ctx.font = `700 ${rowFz}px ${fontMono}`
        ctx.fillText(fmtNum(t.physicalDipLiters, 0, 2), x2 - 4, ry + 6, col2W - 7)
        ctx.font = `400 ${rowFz}px ${fontMono}`
        ctx.fillText(t.stockValueCostKes > 0 ? fmtNum(t.stockValueCostKes, 0, 0) : "—", x3 - 4, ry + 6, col3W - 7)
        ctx.font = `700 ${rowFz}px ${fontMono}`
        ctx.fillText(fmtNum(t.stockValueSalesKes, 0, 0), right - 3, ry + 6, right - x3 - 7)

        if (idx < report.tanks.length - 1) {
          ctx.save()
          ctx.strokeStyle = "#d4d4d8"
          ctx.lineWidth = 0.8
          ctx.setLineDash([2.5, 2.5])
          ctx.beginPath()
          ctx.moveTo(left, ry + rowH)
          ctx.lineTo(right, ry + rowH)
          ctx.stroke()
          ctx.restore()
        }
      })
      y += rowH
    })

    const tBottom = y
    cmds.push((ctx) => {
      // Crisp thin vertical divider lines separating Tank | DIP (L) | COST KES | SALE KES
      ctx.strokeStyle = "#71717a"
      ctx.lineWidth = 0.85
      ctx.beginPath()
      ctx.moveTo(x1, tTop)
      ctx.lineTo(x1, tBottom)
      ctx.moveTo(x2, tTop)
      ctx.lineTo(x2, tBottom)
      ctx.moveTo(x3, tTop)
      ctx.lineTo(x3, tBottom)
      ctx.stroke()

      // Solid table bottom border
      ctx.strokeStyle = "#09090b"
      ctx.lineWidth = 1.0
      ctx.beginPath()
      ctx.moveTo(left, tBottom)
      ctx.lineTo(right, tBottom)
      ctx.stroke()
    })
    y += 7
  }

  const addBoxedLines = (lines: Array<{ k: string; v: string; bold?: boolean; dividerAfter?: boolean; large?: boolean }>) => {
    const boxY = y
    const fzDefault = is58 ? 9.2 : 10.3
    const rowH = is58 ? 14 : 16
    const boxH = lines.length * rowH + 10
    cmds.push((ctx) => {
      ctx.fillStyle = "#fafafa"
      ctx.fillRect(left, boxY, innerW, boxH)
      ctx.strokeStyle = "#09090b"
      ctx.lineWidth = 1.4
      ctx.strokeRect(left, boxY, innerW, boxH)

      let ly = boxY + 6
      for (const ln of lines) {
        const fz = ln.large ? fzDefault + 1.0 : fzDefault
        const font = `${ln.bold ? "700" : "400"} ${fz}px ${fontMono}`
        ctx.font = font
        ctx.fillStyle = "#09090b"
        ctx.textBaseline = "top"
        ctx.textAlign = "right"
        ctx.fillText(ln.v, right - 6, ly, innerW * 0.56)
        ctx.textAlign = "left"
        ctx.fillText(ln.k, left + 6, ly, innerW * 0.55)
        if (ln.dividerAfter) {
          ctx.strokeStyle = "#09090b"
          ctx.lineWidth = 1.1
          ctx.beginPath()
          ctx.moveTo(left + 5, ly + rowH - 2)
          ctx.lineTo(right - 5, ly + rowH - 2)
          ctx.stroke()
        }
        ly += rowH
      }
    })
    y += boxH + 7
  }

  const addSignatures = (firstLabel: string, secondLabel: string, footerNote: string) => {
    y += 8
    const drawSig = (label: string) => {
      const sy = y
      cmds.push((ctx) => {
        ctx.save()
        ctx.strokeStyle = "#09090b"
        ctx.lineWidth = 0.9
        ctx.setLineDash([3, 2])
        ctx.beginPath()
        ctx.moveTo(left, sy)
        ctx.lineTo(right, sy)
        ctx.stroke()
        ctx.restore()
        ctx.fillStyle = "#09090b"
        ctx.font = `400 ${is58 ? 8.3 : 9.2}px ${fontMono}`
        ctx.textAlign = "center"
        ctx.textBaseline = "top"
        ctx.fillText(label, outerPad + ticketW / 2, sy + 4, innerW)
      })
      y += 28
    }
    drawSig(firstLabel)
    drawSig(secondLabel)
    addCenterText(footerNote, is58 ? 8.0 : 8.8, false, "#3f3f46")
  }

  const finalize = (fileName: string): ThermalPngResult => {
    if (typeof document === "undefined") {
      return { fileName, dataUrl: "", widthPx: 0, heightPx: 0 }
    }
    const ticketH = Math.ceil(y - outerPad + 12)
    const totalW = ticketW + outerPad * 2
    const totalH = ticketH + outerPad * 2
    const scale = 3
    const canvas = document.createElement("canvas")
    canvas.width = totalW * scale
    canvas.height = totalH * scale
    const ctx = canvas.getContext("2d")
    if (!ctx) {
      return { fileName, dataUrl: "", widthPx: 0, heightPx: 0 }
    }
    ctx.scale(scale, scale)

    // Crisp outer backdrop so white thermal paper contrasts nicely on WhatsApp Dark Mode
    ctx.fillStyle = "#e2e8f0"
    ctx.fillRect(0, 0, totalW, totalH)

    // Soft receipt shadow + crisp white thermal roll + 4px solid black top edge
    ctx.save()
    ctx.shadowColor = "rgba(15, 23, 42, 0.18)"
    ctx.shadowBlur = 12
    ctx.shadowOffsetY = 4
    ctx.fillStyle = "#ffffff"
    ctx.fillRect(outerPad, outerPad, ticketW, ticketH)
    ctx.restore()

    ctx.fillStyle = "#09090b"
    ctx.fillRect(outerPad, outerPad, ticketW, 4)

    for (const cmd of cmds) cmd(ctx)

    return {
      fileName,
      dataUrl: canvas.toDataURL("image/png"),
      widthPx: canvas.width,
      heightPx: canvas.height,
    }
  }

  return {
    is58,
    addCenterText,
    addBanner,
    addKV,
    addSubText,
    addDashedRule,
    addSectionHeader,
    addDipsTableWithVerticalRules,
    addBoxedLines,
    addSignatures,
    finalize,
  }
}

export function renderDirectorsDipsThermalPngDataUrl(
  report: DirectorsDailyReport,
  widthMm: 80 | 58 = 80
): ThermalPngResult {
  const e = buildThermalPngEngine(widthMm)
  const slug = report.stationShortName.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "station"
  const fileName = `thermal-dips-${widthMm}mm-${slug}-${report.dateFrom}.png`
  const overallFill =
    report.totalDipCapacityLiters > 0
      ? Math.round((report.totalDipLiters / report.totalDipCapacityLiters) * 100)
      : 0

  e.addCenterText(report.companyName.toUpperCase(), e.is58 ? 11.5 : 13.5, true)
  e.addCenterText(report.stationLabel, e.is58 ? 8.6 : 9.6, false, "#27272a")
  if (report.kraPin) e.addCenterText(`PIN: ${report.kraPin}`, e.is58 ? 8.4 : 9.3, true, "#27272a")
  e.addBanner("UNDERGROUND TANK DIPS", `${report.stationShortName} · ${report.dateDisplay}`)
  e.addKV("Printed:", report.generatedAtDisplay, e.is58 ? 8.8 : 9.8)
  e.addSectionHeader("TANK DIPS & VALUATION", `${report.tanks.length} TANKS`)
  e.addDipsTableWithVerticalRules(report)

  const totLines: Array<{ k: string; v: string; bold?: boolean; dividerAfter?: boolean; large?: boolean }> = [
    { k: "TOTAL DIPS:", v: `${fmtNum(report.totalDipLiters, 0, 2)} L`, bold: true, dividerAfter: true, large: true },
    { k: "Capacity / Fill:", v: `${fmtNum(report.totalDipCapacityLiters, 0, 0)} L (${overallFill}%)` },
  ]
  if (report.totalDipCostValueKes > 0) {
    totLines.push({ k: "Stock @ Buying Cost:", v: formatCurrency(report.totalDipCostValueKes) })
  }
  totLines.push({ k: "Stock @ Sales Price:", v: formatCurrency(report.totalDipSalesValueKes), bold: true })
  if (report.totalDipMarginKes > 0) {
    totLines.push({ k: "Est. Stock Margin:", v: formatCurrency(report.totalDipMarginKes) })
  }
  if (report.refillDeliveriesLiters > 0) {
    totLines.push({ k: "Refills Received:", v: `+${fmtNum(report.refillDeliveriesLiters, 0, 2)} L` })
  }
  e.addBoxedLines(totLines)
  e.addSignatures("Manager Sign / Stamp", "Director Audit Verify", `AlphaPlus ERP · ${report.dateDisplay}`)
  return e.finalize(fileName)
}

export function renderDirectorsThermalPngDataUrl(
  report: DirectorsDailyReport,
  options?: {
    widthMm?: 80 | 58
    includeNozzleDetails?: boolean
    includeDatewise?: boolean
    includeShiftwise?: boolean
  }
): ThermalPngResult {
  const widthMm = options?.widthMm || 80
  const includeNozzles = options?.includeNozzleDetails ?? true
  const includeDatewise = options?.includeDatewise ?? true
  const includeShiftwise = options?.includeShiftwise ?? true
  const e = buildThermalPngEngine(widthMm)
  const slug = report.stationShortName.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "station"
  const fileName = `directors-thermal-${widthMm}mm-${slug}-${report.dateFrom}.png`

  e.addCenterText("DIRECTORS EXECUTIVE AUDIT", e.is58 ? 8.2 : 9.2, true, "#09090b")
  e.addCenterText(report.companyName.toUpperCase(), e.is58 ? 11.5 : 13.5, true)
  e.addCenterText(report.stationLabel, e.is58 ? 8.6 : 9.6, false, "#27272a")
  if (report.kraPin) e.addCenterText(`PIN: ${report.kraPin}`, e.is58 ? 8.4 : 9.3, true, "#27272a")
  e.addBanner(
    `DIPS & SALES · ${report.stationShortName}`,
    `DATE: ${report.dateDisplay} · ${report.shiftWindow.toUpperCase()} SHIFT`
  )
  e.addKV("Printed:", report.generatedAtDisplay, e.is58 ? 8.6 : 9.6)
  e.addKV("Scope:", `${report.dateRows.length} Day(s) · ${report.shiftRows.length} Shift(s)`, e.is58 ? 8.6 : 9.6)

  // 1. Dips Table with Vertical Thin Lines
  e.addSectionHeader(`1. DIPS FOR ${report.stationShortName}`, `${report.tanks.length} TANKS`)
  e.addDipsTableWithVerticalRules(report)
  const dipTotals: Array<{ k: string; v: string; bold?: boolean }> = [
    { k: "TOTAL TANK DIPS:", v: `${fmtNum(report.totalDipLiters, 0, 2)} L`, bold: true },
  ]
  if (report.totalDipCostValueKes > 0) {
    dipTotals.push({ k: "Stock @ Buying Cost:", v: formatCurrency(report.totalDipCostValueKes) })
  }
  dipTotals.push({ k: "Stock @ Sales Price:", v: formatCurrency(report.totalDipSalesValueKes), bold: true })
  e.addBoxedLines(dipTotals)

  // 2. Meter Sales (Grouped by Tank)
  e.addSectionHeader("2. METER SALES (BY TANK)", `${report.tankMeters.length} TANKS`)
  for (const tm of report.tankMeters) {
    e.addKV(
      `${tm.tankShortCode} (${tm.pumpCount}P)`,
      `${fmtNum(tm.meterSoldLiters, 0, 3)}L · ${formatCurrency(tm.salesValueKes)}`,
      e.is58 ? 9.0 : 10.1,
      true
    )
    for (const p of tm.pumps) {
      e.addKV(
        `${p.pumpName}`,
        `${fmtNum(p.meterSoldLiters, 0, 3)} L`,
        e.is58 ? 8.2 : 9.2,
        false,
        "#3f3f46",
        8
      )
      if (includeNozzles) {
        const nzParts = p.nozzles
          .filter((n) => n.soldLiters > 0 || n.openMeter > 0)
          .map((n) => `N${n.nozzleLetter}:${fmtNum(n.openMeter, 0, 1)}->${fmtNum(n.closeMeter, 0, 1)} (${fmtNum(n.soldLiters, 0, 2)}L)`)
        for (const nzText of nzParts) {
          e.addSubText(nzText, e.is58 ? 7.6 : 8.4, "#52525b", 12)
        }
      }
    }
    e.addDashedRule(2)
  }

  const fuelBox: Array<{ k: string; v: string; bold?: boolean; dividerAfter?: boolean; large?: boolean }> = []
  if (report.pmsMeterLiters > 0) {
    fuelBox.push({ k: "PMS Subtotal:", v: `${fmtNum(report.pmsMeterLiters, 0, 3)} L` })
  }
  if (report.agoMeterLiters > 0) {
    fuelBox.push({ k: "AGO Subtotal:", v: `${fmtNum(report.agoMeterLiters, 0, 3)} L` })
  }
  fuelBox.push({
    k: "TOTAL METER SALES:",
    v: `${fmtNum(report.totalMeterSalesLiters, 0, 3)} L`,
    bold: true,
    dividerAfter: true,
    large: true,
  })
  fuelBox.push({ k: "Fuel Revenue (KES):", v: formatCurrency(report.totalFuelSalesKes), bold: true })
  if (report.totalFuelCostKes > 0) {
    fuelBox.push({ k: "Fuel Gross Profit:", v: formatCurrency(report.totalFuelProfitKes), bold: true })
  }
  e.addBoxedLines(fuelBox)

  // 3. Datewise Summary
  if (includeDatewise && report.dateRows.length > 0) {
    e.addSectionHeader("3. DATEWISE BREAKDOWN", `${report.dateRows.length} DAY(S)`)
    for (const dr of report.dateRows.slice(0, 10)) {
      e.addKV(`${dr.dateDisplay} (${dr.dayShiftCount}D/${dr.nightShiftCount}N)`, `${fmtNum(dr.meterLiters, 0, 2)} L`, e.is58 ? 8.8 : 9.8, true)
      e.addKV("Rev / GP:", `${formatCurrency(dr.totalRevenueKes)}`, e.is58 ? 8.0 : 9.0, false, "#3f3f46", 6)
    }
  }

  // 4. Shiftwise Summary
  if (includeShiftwise && report.shiftRows.length > 0) {
    e.addSectionHeader("4. SHIFTWISE LOG", `${report.shiftRows.length} SHIFTS`)
    for (const w of report.shiftWindowSubtotals) {
      if (w.shiftCount === 0 && report.shiftWindowSubtotals.length > 1) continue
      e.addKV(
        `${w.shiftType.toUpperCase()} (${w.shiftCount}sh):`,
        `${fmtNum(w.meterLiters, 0, 2)}L · ${formatCurrency(w.totalRevenueKes)}`,
        e.is58 ? 8.6 : 9.6,
        true
      )
    }
  }

  // 5. LPG & Lubes + Grand Final Financials
  e.addSectionHeader("5. LPG & LUBRICANTS", "NON-FUEL")
  e.addKV(`LPG Gas (${report.lpgTotalUnits} cyl):`, `${fmtNum(report.lpgTotalKg, 0, 2)} KG · ${formatCurrency(report.lpgSalesKes)}`, undefined, true)
  e.addKV(`Lubricants (${report.lubesTotalUnits} pcs):`, `${fmtNum(report.lubesTotalLiters, 0, 2)} L · ${formatCurrency(report.lubesSalesKes)}`, undefined, true)

  e.addSectionHeader("6. GRAND FINAL TOTALS", "KES")
  const finBox: Array<{ k: string; v: string; bold?: boolean; dividerAfter?: boolean; large?: boolean }> = [
    { k: "Fuel Sales:", v: formatCurrency(report.totalFuelSalesKes) },
    { k: "LPG + Lubes:", v: formatCurrency(report.lpgSalesKes + report.lubesSalesKes) },
    { k: "GRAND TOTAL REVENUE:", v: formatCurrency(report.grandTotalRevenueKes), bold: true, dividerAfter: true, large: true },
  ]
  if (report.grandTotalCostKes > 0) {
    finBox.push({ k: "Cost of Goods:", v: formatCurrency(report.grandTotalCostKes) })
    finBox.push({ k: `GROSS PROFIT (${report.grossMarginPct}%):`, v: formatCurrency(report.grandTotalGrossProfitKes), bold: true })
  }
  e.addBoxedLines(finBox)

  e.addKV("Cash Sales:", formatCurrency(report.cashSalesKes))
  e.addKV("M-Pesa Till / C2B:", formatCurrency(report.mpesaSalesKes))
  e.addKV("Credit Invoices:", formatCurrency(report.creditSalesKes))
  if (report.cardSalesKes > 0) e.addKV("Card / Visa:", formatCurrency(report.cardSalesKes))
  if (report.expensesKes > 0 || report.cashDropsKes > 0) {
    e.addKV("OpEx / Office Drops:", `-${formatCurrency(report.expensesKes)} / -${formatCurrency(report.cashDropsKes)}`)
  }
  e.addDashedRule(2)
  e.addKV("NET CASH EXPECTED:", formatCurrency(report.netCashExpectedKes), e.is58 ? 10 : 11, true)

  e.addSignatures("Prepared By (Station Manager)", "Verified By (Managing Director)", `AlphaPlus ERP · ${report.generatedAtDisplay}`)
  return e.finalize(fileName)
}

function pngDataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(",")
  const bin = atob(parts[1] || "")
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type: "image/png" })
}

function triggerPngDownload(dataUrl: string, fileName: string) {
  const a = document.createElement("a")
  a.href = dataUrl
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
}

export function downloadDirectorsDipsThermalPng(
  report: DirectorsDailyReport,
  widthMm: 80 | 58 = 80
): { fileName: string } {
  const { dataUrl, fileName } = renderDirectorsDipsThermalPngDataUrl(report, widthMm)
  if (!dataUrl) throw new Error("Canvas PNG rendering unavailable.")
  triggerPngDownload(dataUrl, fileName)
  return { fileName }
}

export function downloadDirectorsThermalPng(
  report: DirectorsDailyReport,
  options?: { widthMm?: 80 | 58; includeNozzleDetails?: boolean; includeDatewise?: boolean; includeShiftwise?: boolean }
): { fileName: string } {
  const { dataUrl, fileName } = renderDirectorsThermalPngDataUrl(report, options)
  if (!dataUrl) throw new Error("Canvas PNG rendering unavailable.")
  triggerPngDownload(dataUrl, fileName)
  return { fileName }
}

async function sharePngForWhatsApp(
  dataUrl: string,
  fileName: string
): Promise<{ status: "shared" | "clipboard" | "downloaded"; fileName: string }> {
  if (!dataUrl) throw new Error("Unable to generate PNG receipt.")
  const blob = pngDataUrlToBlob(dataUrl)
  const file = new File([blob], fileName, { type: "image/png" })
  const isMobile = typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean }

  if (isMobile && typeof nav.share === "function" && typeof nav.canShare === "function" && nav.canShare({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: fileName })
      return { status: "shared", fileName }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return { status: "shared", fileName }
      }
    }
  }

  if (typeof navigator !== "undefined" && navigator.clipboard && typeof ClipboardItem !== "undefined") {
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })])
      return { status: "clipboard", fileName }
    } catch {
      // Fall through cleanly to PNG download if clipboard permission is blocked
    }
  }

  triggerPngDownload(dataUrl, fileName)
  return { status: "downloaded", fileName }
}

export async function shareDirectorsDipsThermalPngWhatsApp(
  report: DirectorsDailyReport,
  widthMm: 80 | 58 = 80
): Promise<{ status: "shared" | "clipboard" | "downloaded"; fileName: string }> {
  const { dataUrl, fileName } = renderDirectorsDipsThermalPngDataUrl(report, widthMm)
  return sharePngForWhatsApp(dataUrl, fileName)
}

export async function shareDirectorsThermalPngWhatsApp(
  report: DirectorsDailyReport,
  options?: { widthMm?: 80 | 58; includeNozzleDetails?: boolean; includeDatewise?: boolean; includeShiftwise?: boolean }
): Promise<{ status: "shared" | "clipboard" | "downloaded"; fileName: string }> {
  const { dataUrl, fileName } = renderDirectorsThermalPngDataUrl(report, options)
  return sharePngForWhatsApp(dataUrl, fileName)
}


