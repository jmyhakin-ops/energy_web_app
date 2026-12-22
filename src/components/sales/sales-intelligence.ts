// ==================== SALES & POS INTELLIGENCE ENGINE ====================

export type PaymentClass =
  | "mpesa_success"
  | "cash"
  | "credit"
  | "mpesa_cancelled"
  | "mpesa_failed"
  | "mpesa_pending"
  | "unknown"

export interface SaleRecord {
  sale_id: number
  sale_id_no: string
  pump_shift_id: number
  pump_id: number
  attendant_id: number
  amount: number
  customer_mobile_no: string | null
  transaction_status: string
  checkout_request_id: string | null
  mpesa_receipt_number: string | null
  created_at: string
  updated_at?: string
  station_id: number
  fuel_type_id?: number | null
  liters_sold?: number | null
  price_per_liter?: number | null
  total_amount?: number | null
  payment_method?: string | null
  sale_time?: string | null
  mpesa_transaction_id?: string | null
}

export interface StationOption {
  station_id: number
  station_name: string
  station_code?: string
  physical_address?: string | null
  city?: string | null
  county?: string | null
  station_phone?: string | null
  mpesa_till_number?: string | null
}

export interface PumpOption {
  pump_id: number
  pump_name: string
  station_id: number
  fuel_type_id?: number | null
}

export interface FuelTypeOption {
  fuel_type_id: number
  fuel_name: string
  color_code?: string
  price_per_liter: number
}

export interface UserOption {
  user_id: number
  full_name: string
  is_active?: boolean
  role_id?: number | null
}

export interface ShiftOption {
  shift_id: number
  shift_name: string
}

export interface PumpShiftOption {
  pump_shift_id: number
  pump_id: number
  shift_id: number
  attendant_id: number
  is_closed: boolean
  opening_time?: string | null
  closing_time?: string | null
  handover_notes?: string | null
}

export function toSalesNairobiDateKey(iso?: string | null): string {
  if (!iso) return ""
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return iso.slice(0, 10)
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(dt)
}

export interface EnrichedSale {
  raw: SaleRecord
  receiptNo: string
  stationName: string
  pumpName: string
  fuelTypeId: number | null
  fuelName: string
  fuelColor: string
  exactRatePerLiter: number
  attendantName: string
  shiftId: number | null
  shiftName: string
  paymentType: PaymentClass
  isValidSale: boolean
  amountKes: number
  litersSold: number
  mpesaCode: string | null
  phoneOrCustomer: string | null
  timestampMs: number
}

export interface DailySalesPoint {
  dateKey: string
  label: string
  mpesaKes: number
  cashKes: number
  creditKes: number
  totalKes: number
  liters: number
  validCount: number
  failedCount: number
}

export interface LeaderboardRow {
  id: number | string
  name: string
  sublabel: string
  color: string
  revenueKes: number
  liters: number
  txCount: number
  sharePct: number
}

/**
 * Classify a transaction's authoritative tender channel & settlement state.
 */
export function classifySalePayment(sale: SaleRecord): PaymentClass {
  const status = (sale.transaction_status || "").toUpperCase()
  const method = (sale.payment_method || "").toLowerCase()

  if (status === "CREDIT" || method === "credit") return "credit"
  if (status === "SUCCESS" || (method === "mpesa" && Boolean(sale.mpesa_receipt_number))) {
    return "mpesa_success"
  }
  if (status === "CANCELLED") return "mpesa_cancelled"
  if (status === "FAILED" || status === "TIMEOUT" || status === "INSUFFICIENT_FUNDS") {
    return "mpesa_failed"
  }
  if (status === "PENDING") return "mpesa_pending"
  if (sale.checkout_request_id && !status) return "mpesa_pending"
  if (status === "CASH" || method === "cash") return "cash"
  if (sale.mpesa_receipt_number || sale.mpesa_transaction_id) return "mpesa_success"
  return "unknown"
}

export const PAYMENT_BADGE_MAP: Record<
  PaymentClass,
  { label: string; shortLabel: string; badgeCls: string; rowCls: string; dotCls: string }
> = {
  mpesa_success: {
    label: "M-Pesa Verified",
    shortLabel: "M-PESA",
    badgeCls: "bg-emerald-50 text-emerald-700 border-emerald-200",
    rowCls: "hover:bg-blue-50/40",
    dotCls: "bg-emerald-500",
  },
  cash: {
    label: "Cash Tender",
    shortLabel: "CASH",
    badgeCls: "bg-amber-50 text-amber-800 border-amber-200",
    rowCls: "hover:bg-blue-50/40",
    dotCls: "bg-amber-500",
  },
  credit: {
    label: "Credit / Fleet",
    shortLabel: "CREDIT",
    badgeCls: "bg-purple-50 text-purple-700 border-purple-200",
    rowCls: "hover:bg-blue-50/40",
    dotCls: "bg-purple-500",
  },
  mpesa_cancelled: {
    label: "Cancelled STK",
    shortLabel: "CANCELLED",
    badgeCls: "bg-rose-50 text-rose-700 border-rose-200",
    rowCls: "bg-rose-50/25 hover:bg-rose-50/45",
    dotCls: "bg-rose-500",
  },
  mpesa_failed: {
    label: "Failed / Timeout",
    shortLabel: "FAILED",
    badgeCls: "bg-orange-50 text-orange-700 border-orange-200",
    rowCls: "bg-orange-50/25 hover:bg-orange-50/45",
    dotCls: "bg-orange-500",
  },
  mpesa_pending: {
    label: "Pending STK",
    shortLabel: "PENDING",
    badgeCls: "bg-yellow-50 text-yellow-800 border-yellow-200",
    rowCls: "bg-yellow-50/25 hover:bg-yellow-50/45",
    dotCls: "bg-yellow-500",
  },
  unknown: {
    label: "Other / Legacy",
    shortLabel: "OTHER",
    badgeCls: "bg-slate-100 text-slate-600 border-slate-200",
    rowCls: "hover:bg-slate-50",
    dotCls: "bg-slate-400",
  },
}

/**
 * Enrich sales rows with station, pump, fuel grade, unrounded unit price, attendant, and shift labels.
 */
export function enrichSalesRecords(params: {
  sales: SaleRecord[]
  stations: StationOption[]
  pumps: PumpOption[]
  fuelTypes: FuelTypeOption[]
  users: UserOption[]
  shifts: ShiftOption[]
  pumpShifts: PumpShiftOption[]
}): EnrichedSale[] {
  const { sales, stations, pumps, fuelTypes, users, shifts, pumpShifts } = params

  const stMap = new Map(stations.map((s) => [s.station_id, s]))
  const pmpMap = new Map(pumps.map((p) => [p.pump_id, p]))
  const ftMap = new Map(fuelTypes.map((f) => [f.fuel_type_id, f]))
  const uMap = new Map(users.map((u) => [u.user_id, u]))
  const shMap = new Map(shifts.map((s) => [s.shift_id, s]))
  const psMap = new Map(pumpShifts.map((ps) => [ps.pump_shift_id, ps]))

  return sales.map((sale) => {
    const station = stMap.get(sale.station_id)
    const pump = pmpMap.get(sale.pump_id)
    const fuelTypeId = sale.fuel_type_id ?? pump?.fuel_type_id ?? null
    const fuel = (fuelTypeId ? ftMap.get(fuelTypeId) : undefined) ?? fuelTypes[0]
    const attendant = uMap.get(sale.attendant_id)
    const pumpShift = psMap.get(sale.pump_shift_id)
    const shift = pumpShift ? shMap.get(pumpShift.shift_id) : undefined

    const paymentType = classifySalePayment(sale)
    const isValidSale =
      paymentType === "mpesa_success" || paymentType === "cash" || paymentType === "credit"

    const amountKes = Number(sale.total_amount ?? sale.amount ?? 0)
    const exactRatePerLiter = Number(sale.price_per_liter || fuel?.price_per_liter || 0)
    const litersSold =
      sale.liters_sold && sale.liters_sold > 0
        ? Number(sale.liters_sold)
        : exactRatePerLiter > 0 && amountKes > 0
        ? amountKes / exactRatePerLiter
        : 0

    const phoneClean =
      sale.customer_mobile_no && sale.customer_mobile_no !== "CASH"
        ? sale.customer_mobile_no
        : null

    return {
      raw: sale,
      receiptNo: sale.sale_id_no || `RCP-${String(sale.sale_id).padStart(5, "0")}`,
      stationName: station?.station_name || "—",
      pumpName: pump?.pump_name || `Pump #${sale.pump_id}`,
      fuelTypeId,
      fuelName: fuel?.fuel_name || "Fuel",
      fuelColor: fuel?.color_code || "#2563eb",
      exactRatePerLiter,
      attendantName: attendant?.full_name || "—",
      shiftId: pumpShift?.shift_id ?? null,
      shiftName: shift?.shift_name || "—",
      paymentType,
      isValidSale,
      amountKes,
      litersSold,
      mpesaCode: sale.mpesa_receipt_number || sale.mpesa_transaction_id || null,
      phoneOrCustomer: phoneClean,
      timestampMs: new Date(sale.created_at).getTime(),
    }
  })
}

/**
 * Aggregate daily revenue by tender channel and dispensed liters for stacked chart.
 */
export function buildDailySalesTrend(rows: EnrichedSale[]): DailySalesPoint[] {
  const map = new Map<string, DailySalesPoint>()

  for (const r of rows) {
    if (!r.raw.created_at) continue
    const dateKey = toSalesNairobiDateKey(r.raw.created_at)
    let pt = map.get(dateKey)
    if (!pt) {
      const dt = new Date(dateKey + "T00:00:00")
      pt = {
        dateKey,
        label: dt.toLocaleDateString("en-KE", { month: "short", day: "numeric" }),
        mpesaKes: 0,
        cashKes: 0,
        creditKes: 0,
        totalKes: 0,
        liters: 0,
        validCount: 0,
        failedCount: 0,
      }
      map.set(dateKey, pt)
    }

    if (r.isValidSale) {
      pt.validCount += 1
      pt.liters += r.litersSold
      pt.totalKes += r.amountKes
      if (r.paymentType === "mpesa_success") pt.mpesaKes += r.amountKes
      else if (r.paymentType === "cash") pt.cashKes += r.amountKes
      else if (r.paymentType === "credit") pt.creditKes += r.amountKes
    } else if (
      r.paymentType === "mpesa_cancelled" ||
      r.paymentType === "mpesa_failed"
    ) {
      pt.failedCount += 1
    }
  }

  return Array.from(map.values())
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
    .slice(-14)
}

/**
 * Aggregate revenue, liters, and transaction share by Fuel Grade, Pump, or Attendant.
 */
export function buildSalesLeaderboard(
  rows: EnrichedSale[],
  mode: "fuel" | "pump" | "attendant"
): LeaderboardRow[] {
  const valid = rows.filter((r) => r.isValidSale)
  const grandTotal = valid.reduce((s, r) => s + r.amountKes, 0)
  const map = new Map<string, LeaderboardRow>()

  for (const r of valid) {
    const id =
      mode === "fuel"
        ? r.fuelName
        : mode === "pump"
        ? r.raw.pump_id
        : r.raw.attendant_id
    const name =
      mode === "fuel"
        ? r.fuelName
        : mode === "pump"
        ? r.pumpName
        : r.attendantName
    const sublabel =
      mode === "fuel"
        ? "Fuel Grade"
        : mode === "pump"
        ? `${r.stationName} · ${r.fuelName}`
        : r.stationName
    const color = mode === "fuel" ? r.fuelColor : mode === "pump" ? "#2563eb" : "#059669"

    const key = String(id)
    let entry = map.get(key)
    if (!entry) {
      entry = {
        id,
        name,
        sublabel,
        color,
        revenueKes: 0,
        liters: 0,
        txCount: 0,
        sharePct: 0,
      }
      map.set(key, entry)
    }

    entry.revenueKes += r.amountKes
    entry.liters += r.litersSold
    entry.txCount += 1
  }

  return Array.from(map.values())
    .map((item) => ({
      ...item,
      sharePct: grandTotal > 0 ? (item.revenueKes / grandTotal) * 100 : 0,
    }))
    .sort((a, b) => b.revenueKes - a.revenueKes)
    .slice(0, 8)
}
