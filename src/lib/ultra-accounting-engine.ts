import type { SupabaseClient } from "@supabase/supabase-js"
import { getActiveDbSchema } from "@/lib/supabase"

// ==================== 1. KENYA FORECOURT CHART OF ACCOUNTS (IFRS) ====================

export type AccountClass = "Asset" | "Liability" | "Equity" | "Revenue" | "COGS" | "Expense"
export type NormalSide = "debit" | "credit"

export interface CoaAccountDef {
  code: string
  name: string
  accountClass: AccountClass
  normalSide: NormalSide
  subGroup: string
  kraNote?: string
}

export const FORECOURT_COA: CoaAccountDef[] = [
  // Current & Cash Assets (1000-1999)
  { code: "1010", name: "Cash in Drawer & Forecourt Till", accountClass: "Asset", normalSide: "debit", subGroup: "Cash & Bank Equivalents" },
  { code: "1100", name: "M-Pesa Paybill / BuyGoods Till Float", accountClass: "Asset", normalSide: "debit", subGroup: "Cash & Bank Equivalents" },
  { code: "1150", name: "Bank Settlement & EFT Account", accountClass: "Asset", normalSide: "debit", subGroup: "Cash & Bank Equivalents" },
  { code: "1200", name: "Accounts Receivable — Fleet & Credit Customers", accountClass: "Asset", normalSide: "debit", subGroup: "Receivables & Advances" },
  { code: "1250", name: "Staff Salary Advances Receivable", accountClass: "Asset", normalSide: "debit", subGroup: "Receivables & Advances" },
  { code: "1310", name: "Closing Fuel Wet-Stock Inventory (Tank Dip)", accountClass: "Asset", normalSide: "debit", subGroup: "Station Inventory" },
  { code: "1320", name: "Closing Lubricants & Additives Inventory", accountClass: "Asset", normalSide: "debit", subGroup: "Station Inventory" },
  { code: "1330", name: "Closing LPG Gas Cylinders Inventory", accountClass: "Asset", normalSide: "debit", subGroup: "Station Inventory" },

  // Current & Statutory Liabilities (2000-2999)
  { code: "2100", name: "Accounts Payable — Tanker Fuel Suppliers", accountClass: "Liability", normalSide: "credit", subGroup: "Trade & Supplier Payables" },
  { code: "2150", name: "Unpaid Expenses & Vouchers Payable", accountClass: "Liability", normalSide: "credit", subGroup: "Trade & Supplier Payables" },
  { code: "2160", name: "Customer Overpayments & Prepaid Deposits", accountClass: "Liability", normalSide: "credit", subGroup: "Customer Credit Balances Held" },
  { code: "2200", name: "Net Staff Salaries Payable (Pending)", accountClass: "Liability", normalSide: "credit", subGroup: "Payroll & KRA Statutory" },
  { code: "2210", name: "KRA PAYE Tax Payable", accountClass: "Liability", normalSide: "credit", subGroup: "Payroll & KRA Statutory", kraNote: "Remit by 9th next month" },
  { code: "2220", name: "SHIF / NHIF Contribution Payable", accountClass: "Liability", normalSide: "credit", subGroup: "Payroll & KRA Statutory", kraNote: "Remit by 9th next month" },
  { code: "2230", name: "NSSF Pension Contribution Payable", accountClass: "Liability", normalSide: "credit", subGroup: "Payroll & KRA Statutory" },
  { code: "2240", name: "Affordable Housing Levy (1.5%) Payable", accountClass: "Liability", normalSide: "credit", subGroup: "Payroll & KRA Statutory" },
  { code: "2250", name: "Other Staff Deductions & Sacco Payable", accountClass: "Liability", normalSide: "credit", subGroup: "Payroll & KRA Statutory" },
  { code: "2300", name: "Unlinked M-Pesa C2B Till Suspense", accountClass: "Liability", normalSide: "credit", subGroup: "Clearing & Suspense" },

  // Equity & Reserves (3000-3999)
  { code: "3010", name: "Owner Capital & Opening Stock/Debtors Reserve", accountClass: "Equity", normalSide: "credit", subGroup: "Shareholders Equity" },

  // Revenue Streams (4000-4999)
  { code: "4010", name: "Fuel Forecourt Sales Revenue (PMS / AGO / DPK)", accountClass: "Revenue", normalSide: "credit", subGroup: "Forecourt Operating Revenue" },
  { code: "4020", name: "Lubricants & Shop Sales Revenue", accountClass: "Revenue", normalSide: "credit", subGroup: "Shop & Ancillary Revenue" },
  { code: "4030", name: "LPG Gas Cylinders & Refill Revenue", accountClass: "Revenue", normalSide: "credit", subGroup: "Shop & Ancillary Revenue" },
  { code: "4090", name: "Forecourt Cash Overages & Other Income", accountClass: "Revenue", normalSide: "credit", subGroup: "Other Operating Income" },

  // Cost of Goods Sold (5000-5999)
  { code: "5010", name: "Cost of Fuel Sold — Tanker COGS", accountClass: "COGS", normalSide: "debit", subGroup: "Direct Cost of Sales" },
  { code: "5020", name: "Cost of Lubricants Sold — COGS", accountClass: "COGS", normalSide: "debit", subGroup: "Direct Cost of Sales" },
  { code: "5030", name: "Cost of LPG Gases Sold — COGS", accountClass: "COGS", normalSide: "debit", subGroup: "Direct Cost of Sales" },
  { code: "5100", name: "Wet-Stock Evaporation & Tank Dip Variance", accountClass: "COGS", normalSide: "debit", subGroup: "Direct Cost of Sales" },

  // Operating & Payroll Expenses (6000-6999)
  { code: "6010", name: "Pump Shift Forecourt Operating Expenses", accountClass: "Expense", normalSide: "debit", subGroup: "Forecourt Overheads" },
  { code: "6020", name: "Station Utilities, Rent & Admin Expenses", accountClass: "Expense", normalSide: "debit", subGroup: "Operating Overheads" },
  { code: "6030", name: "Payment Vouchers & Petty Cash Disbursements", accountClass: "Expense", normalSide: "debit", subGroup: "Operating Overheads" },
  { code: "6100", name: "Gross Staff Payroll, Overtime & Allowances", accountClass: "Expense", normalSide: "debit", subGroup: "Personnel & Statutory" },
  { code: "6200", name: "Shift Cash Shortage / Drawer Variance Loss", accountClass: "Expense", normalSide: "debit", subGroup: "Control & Variances" },
]

const COA_BY_CODE = new Map<string, CoaAccountDef>(FORECOURT_COA.map((a) => [a.code, a]))

// ==================== 2. OUTPUT TYPES ====================

export interface JournalLine {
  id: string
  dateIso: string
  eatDate: string
  eatTime: string
  ref: string
  sourceTable: string
  accountCode: string
  accountName: string
  accountClass: AccountClass
  description: string
  stationName: string
  pumpName: string
  attendantName: string
  channel: string
  debit: number
  credit: number
}

export interface TrialBalanceLine {
  code: string
  name: string
  accountClass: AccountClass
  subGroup: string
  normalSide: NormalSide
  totalDebit: number
  totalCredit: number
  debitBalance: number
  creditBalance: number
  txCount: number
  kraNote?: string
}

export interface CashBookRow {
  id: string
  dateIso: string
  eatDate: string
  eatTime: string
  ref: string
  sourceTable: string
  category: string
  description: string
  channel: "Cash" | "M-Pesa" | "Bank"
  direction: "Inflow" | "Outflow"
  stationName: string
  pumpName: string
  attendantName: string
  cashIn: number
  cashOut: number
  mpesaIn: number
  mpesaOut: number
  bankIn: number
  bankOut: number
  netAmount: number
  runningCash: number
  runningMpesa: number
  runningBank: number
  runningTotalTreasury: number
}

export interface PnLProductLine {
  division: string
  code: string
  unitsLabel: string
  quantity: number
  revenue: number
  cogs: number
  grossProfit: number
  marginPct: number
  cashSales: number
  mpesaSales: number
  creditSales: number
  costBasisNote: string
}

export interface PnLSectionRow {
  code: string
  label: string
  subLabel?: string
  amount: number
  shareOfRevenuePct: number
}

export interface StationFinancialRow {
  stationId: number
  stationCode: string
  stationName: string
  mpesaTill: string
  fuelRevenue: number
  fuelLiters: number
  lubesRevenue: number
  gasRevenue: number
  totalRevenue: number
  totalCogs: number
  grossProfit: number
  shiftExpenses: number
  opExpenses: number
  vouchersOut: number
  netProfit: number
  marginPct: number
  cashCollected: number
  mpesaCollected: number
  creditGiven: number
  c2bLiveCount: number
  c2bUnlinkedCount: number
  c2bUnlinkedKes: number
  refillCost: number
  refillLiters: number
  tankDipValuation: number
}

export interface ShiftAuditRow {
  pumpShiftId: number
  dateLabel: string
  shiftName: "Day Shift" | "Night Shift"
  stationName: string
  pumpName: string
  attendantName: string
  isClosed: boolean
  openingReading: number
  closingReading: number
  totalLiters: number
  cashSales: number
  mpesaSales: number
  creditSales: number
  totalSales: number
  shiftExpenses: number
  actualCash: number
  cashVariance: number
}

export interface TankDipRow {
  key: string
  stationName: string
  fuelName: string
  fuelCode: string
  colorCode: string
  retailPricePerL: number
  wacCostPerL: number
  costSource: string
  refilledLiters: number
  refilledCostKes: number
  soldLiters: number
  bookStockLiters: number
  latestDipLiters: number | null
  latestDipAt: string | null
  varianceLiters: number
  physicalAssetValueKes: number
}

export interface InventorySkuRow {
  kind: "Lubricant" | "LPG Gas"
  code: string
  name: string
  brand: string
  category: string
  unitPriceBuy: number
  unitPriceSell: number
  stockQty: number
  emptyCylinders: number
  reorderLevel: number
  assetCostValue: number
  retailValue: number
  potentialMargin: number
  periodUnitsSold: number
  periodRevenue: number
  periodCogs: number
}

export interface DebtorAccountRow {
  customerId: number
  customerName: string
  phone: string
  creditLimit: number
  periodCreditSales: number
  periodSettlements: number
  storedOutstanding: number
  utilizationPct: number
  status: string
}

export interface PayrollAuditRow {
  payrollId: number
  payrollCode: string
  employeeName: string
  payPeriod: string
  basicSalary: number
  overtimePay: number
  allowances: number
  bonuses: number
  grossSalary: number
  paye: number
  shifNhif: number
  nssf: number
  housingLevy: number
  advanceDeduction: number
  otherDeductions: number
  totalDeductions: number
  netSalary: number
  paymentMethod: string
  paymentStatus: string
}

export interface TableCoverageItem {
  table: string
  domain: string
  rowsTotal: number
  rowsInPeriod: number
  status: "synced" | "empty" | "not_provisioned"
  financialImpactKes: number
  roleInReports: string
}

export interface BalanceSheetItem {
  code: string
  name: string
  subGroup: string
  amount: number
  note?: string
}

export interface UltraFinancialPack {
  generatedAtIso: string
  schemaName: string
  dateFrom: string
  dateTo: string
  stationScopeLabel: string
  shiftScopeLabel: string
  stationTillInfo: Array<{ stationName: string; c2bShortcode: string; tillNumber: string; stkShortcode: string }>

  kpis: {
    grossRevenue: number
    fuelRevenue: number
    lubesRevenue: number
    gasRevenue: number
    otherIncome: number
    totalCogs: number
    grossProfit: number
    grossMarginPct: number
    totalOperatingExpenses: number
    shiftExpenses: number
    categorizedOpEx: number
    vouchersExpense: number
    payrollGrossExpense: number
    cashShortageLoss: number
    ebitda: number
    netProfit: number
    netMarginPct: number
    estCorporateTaxReserve: number
    netProfitAfterTax: number
    cashInDrawer: number
    mpesaTillFloat: number
    bankSettlement: number
    totalLiquidTreasury: number
    creditReceivables: number
    staffAdvancesReceivable: number
    fuelInventoryAsset: number
    lubesInventoryAsset: number
    gasInventoryAsset: number
    totalInventoryAsset: number
    totalAssets: number
    totalLiabilities: number
    totalEquity: number
    balanceSheetDiff: number
    trialBalanceTotalDr: number
    trialBalanceTotalCr: number
    trialBalanceDiff: number
    isTrialBalanced: boolean
    isBalanceSheetBalanced: boolean
    fuelLitersSold: number
    refillLitersPurchased: number
    refillCostPurchased: number
    c2bMatchedCount: number
    c2bUnlinkedCount: number
    c2bUnlinkedAmount: number
    c2bTotalAmount: number
    c2bMatchRatePct: number
    creditSalesInPeriod: number
    creditCollectedInPeriod: number
    totalCashVariance: number
    kraStatutoryTotal: number
  }

  pnl: {
    revenueLines: PnLSectionRow[]
    cogsLines: PnLSectionRow[]
    expenseLines: PnLSectionRow[]
    productLines: PnLProductLine[]
    fuelGradeLines: PnLProductLine[]
    dailyTrend: Array<{
      date: string
      label: string
      revenue: number
      cogs: number
      expenses: number
      netProfit: number
      cash: number
      mpesa: number
      credit: number
    }>
  }

  trialBalance: TrialBalanceLine[]
  balanceSheet: {
    currentAssets: BalanceSheetItem[]
    currentLiabilities: BalanceSheetItem[]
    equityLines: BalanceSheetItem[]
  }
  cashBook: CashBookRow[]
  journals: JournalLine[]
  stations: StationFinancialRow[]
  shifts: ShiftAuditRow[]
  tankDips: TankDipRow[]
  inventorySkus: InventorySkuRow[]
  debtors: DebtorAccountRow[]
  payrollRows: PayrollAuditRow[]
  salaryAdvancesList: Array<{
    advanceCode: string
    employeeName: string
    amount: number
    status: string
    repaymentMonth: string
    requestDate: string
    reason: string
  }>
  expenseRows: Array<{
    expenseCode: string
    date: string
    stationName: string
    category: string
    vendor: string
    description: string
    amount: number
    status: string
  }>
  voucherRows: Array<{
    voucherCode: string
    date: string
    type: string
    payee: string
    method: string
    description: string
    amount: number
    status: string
  }>
  c2bAuditRows: Array<{
    receipt: string
    dateTime: string
    phone: string
    customerName: string
    stationName: string
    amount: number
    isLinked: boolean
    linkedSaleId: number | null
  }>
  tableCoverage: TableCoverageItem[]
}

// ==================== 3. SAFE SCHEMA-AWARE SUPABASE QUERY HELPERS ====================

interface QueryResult<T> {
  rows: T[]
  provisioned: boolean
}

async function safeSelect<T = Record<string, unknown>>(
  client: SupabaseClient,
  table: string,
  orderCol?: string,
  limit = 4000
): Promise<QueryResult<T>> {
  try {
    let q = client.from(table).select("*")
    if (orderCol) q = q.order(orderCol, { ascending: false })
    if (limit > 0) q = q.limit(limit)
    const { data, error } = await q
    if (error) {
      return { rows: [], provisioned: false }
    }
    return { rows: (data as T[]) || [], provisioned: true }
  } catch {
    return { rows: [], provisioned: false }
  }
}

function num(v: unknown, fallback = 0): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100
}

function toEatDateIso(raw?: string | null): string {
  if (!raw) return ""
  const s = String(raw).trim()
  // Already YYYY-MM-DD
  if (s.length === 10 && s.charAt(4) === "-" && s.charAt(7) === "-") return s
  const d = new Date(s)
  if (Number.isNaN(d.getTime())) return s.slice(0, 10)
  return d.toLocaleDateString("en-CA", { timeZone: "Africa/Nairobi" })
}

function toEatTimeLabel(raw?: string | null): string {
  if (!raw) return "—"
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return "—"
  return d.toLocaleTimeString("en-KE", {
    timeZone: "Africa/Nairobi",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  })
}

function getEatHour(raw?: string | null): number {
  if (!raw) return 12
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return 12
  const hh = d.toLocaleString("en-KE", { timeZone: "Africa/Nairobi", hour: "2-digit", hour12: false })
  const parsed = parseInt(hh, 10)
  return Number.isFinite(parsed) ? parsed : 12
}

function inDateWindow(rawIso: string | null | undefined, dateFrom: string, dateTo: string): boolean {
  if (!dateFrom && !dateTo) return true
  const eat = toEatDateIso(rawIso)
  if (!eat) return false
  if (dateFrom && eat < dateFrom) return false
  if (dateTo && eat > dateTo) return false
  return true
}

function normalizePayChannel(rawMethod?: string | null): "Cash" | "M-Pesa" | "Credit" | "Bank" {
  const m = String(rawMethod || "cash").trim().toLowerCase()
  if (m.includes("mpesa") || m.includes("m-pesa") || m.includes("c2b") || m.includes("stk") || m.includes("till")) {
    return "M-Pesa"
  }
  if (m.includes("credit") || m.includes("debt") || m.includes("invoice") || m.includes("fleet")) {
    return "Credit"
  }
  if (m.includes("bank") || m.includes("eft") || m.includes("rtgs") || m.includes("cheque") || m.includes("card") || m.includes("visa") || m.includes("pdq")) {
    return "Bank"
  }
  return "Cash"
}

function inferShiftClass(
  rawShiftName?: string | null,
  rawTimestamp?: string | null
): "Day Shift" | "Night Shift" {
  const s = String(rawShiftName || "").toLowerCase()
  if (s.includes("night")) return "Night Shift"
  if (s.includes("day")) return "Day Shift"
  const h = getEatHour(rawTimestamp)
  return h >= 6 && h < 18 ? "Day Shift" : "Night Shift"
}

// ==================== 4. MASTER CONSOLIDATION ENGINE ====================

export async function buildUltraFinancialReport(params: {
  client: SupabaseClient
  c2bHostClient?: SupabaseClient | null
  dateFrom: string
  dateTo: string
  stationId: number
  shiftFilter: "all" | "day" | "night"
  useEpraCostFallback?: boolean
}): Promise<UltraFinancialPack> {
  const { client, c2bHostClient, dateFrom, dateTo, stationId, shiftFilter, useEpraCostFallback = true } = params
  const schemaName = getActiveDbSchema()
  const isIsolatedTenant = schemaName !== "public"

  // Parallel safe fetch of ALL 22 domain tables
  const [
    stationsRes,
    fuelTypesRes,
    pumpsRes,
    shiftsRes,
    usersRes,
    rolesRes,
    c2bSettingsRes,
    pumpShiftsRes,
    salesRes,
    lubricantsRes,
    lubeSalesRes,
    gasesRes,
    gasSalesRes,
    refillsRes,
    dipRes,
    c2bPrimaryRes,
    c2bHostRes,
    stkRes,
    creditCustRes,
    creditPayRes,
    expensesRes,
    vouchersRes,
    advancesRes,
    payrollRes,
  ] = await Promise.all([
    safeSelect<any>(client, "stations", "station_id", 200),
    safeSelect<any>(client, "fuel_types", "fuel_type_id", 100),
    safeSelect<any>(client, "pumps", "pump_id", 500),
    safeSelect<any>(client, "shifts", "shift_id", 50),
    safeSelect<any>(client, "users_new", "user_id", 1000),
    safeSelect<any>(client, "user_roles", "role_id", 50),
    safeSelect<any>(client, "c2b_station_settings", "station_id", 200),
    safeSelect<any>(client, "pump_shifts", "opening_time", 3000),
    safeSelect<any>(client, "sales", "created_at", 6000),
    safeSelect<any>(client, "lubricants", "lubricant_id", 1000),
    safeSelect<any>(client, "lubricant_sales", "created_at", 4000),
    safeSelect<any>(client, "gases", "gas_id", 1000),
    safeSelect<any>(client, "gas_sales", "created_at", 4000),
    safeSelect<any>(client, "fuel_refills", "delivery_date", 3000),
    safeSelect<any>(client, "dip_readings", "created_at", 2000),
    safeSelect<any>(client, "c2b_transactions", "transaction_time", 5000),
    !isIsolatedTenant && c2bHostClient
      ? safeSelect<any>(c2bHostClient, "c2b_transactions", "transaction_time", 5000)
      : Promise.resolve<QueryResult<any>>({ rows: [], provisioned: true }),
    safeSelect<any>(client, "mpesa_transactions", "created_at", 3000),
    safeSelect<any>(client, "credit_customers", "credit_customer_id", 1000),
    safeSelect<any>(client, "credit_payments", "created_at", 3000),
    safeSelect<any>(client, "expenses", "created_at", 3000),
    safeSelect<any>(client, "vouchers", "created_at", 3000),
    safeSelect<any>(client, "salary_advances", "request_date", 2000),
    safeSelect<any>(client, "payroll", "created_at", 2000),
  ])

  const stationsRaw = stationsRes.rows
  const fuelTypesRaw = fuelTypesRes.rows
  const pumpsRaw = pumpsRes.rows
  const shiftsRaw = shiftsRes.rows
  const usersRaw = usersRes.rows
  const c2bSettingsRaw = c2bSettingsRes.rows
  const pumpShiftsAll = pumpShiftsRes.rows
  const salesAll = salesRes.rows
  const lubricantsAll = lubricantsRes.rows
  const lubeSalesAll = lubeSalesRes.rows
  const gasesAll = gasesRes.rows
  const gasSalesAll = gasSalesRes.rows
  const refillsAll = refillsRes.rows
  const dipsAll = dipRes.rows
  const c2bAll =
    !isIsolatedTenant && c2bHostRes.rows.length > c2bPrimaryRes.rows.length
      ? c2bHostRes.rows
      : c2bPrimaryRes.rows
  const stkAll = stkRes.rows
  const creditCustAll = creditCustRes.rows
  const creditPayAll = creditPayRes.rows
  const expensesAll = expensesRes.rows
  const vouchersAll = vouchersRes.rows
  const advancesAll = advancesRes.rows
  const payrollAll = payrollRes.rows

  // Lookup Maps
  const stationMap = new Map<number, any>(stationsRaw.map((s) => [Number(s.station_id), s]))
  const fuelTypeMap = new Map<number, any>(fuelTypesRaw.map((f) => [Number(f.fuel_type_id), f]))
  const pumpMap = new Map<number, any>(pumpsRaw.map((p) => [Number(p.pump_id), p]))
  const shiftDefMap = new Map<number, string>(shiftsRaw.map((s) => [Number(s.shift_id), String(s.shift_name || "")]))
  const userMap = new Map<number, string>(usersRaw.map((u) => [Number(u.user_id), String(u.full_name || u.username || "Staff")]))
  const pumpShiftMap = new Map<number, any>(pumpShiftsAll.map((ps) => [Number(ps.pump_shift_id), ps]))
  const lubeMap = new Map<number, any>(lubricantsAll.map((l) => [Number(l.lubricant_id), l]))
  const gasMap = new Map<number, any>(gasesAll.map((g) => [Number(g.gas_id), g]))
  const creditCustMap = new Map<number, any>(creditCustAll.map((c) => [Number(c.credit_customer_id), c]))

  const getStationName = (id?: number | null) => {
    if (!id) return "Head Office / General"
    return stationMap.get(Number(id))?.station_name || `Station #${id}`
  }

  // Filter helpers
  const matchesStation = (id?: number | null) => stationId === 0 || Number(id || 0) === stationId
  const matchesShift = (psId?: number | null, ts?: string | null) => {
    if (shiftFilter === "all") return true
    const ps = psId ? pumpShiftMap.get(Number(psId)) : null
    const shName = ps ? shiftDefMap.get(Number(ps.shift_id)) : null
    const cls = inferShiftClass(shName, ts || ps?.opening_time)
    return shiftFilter === "day" ? cls === "Day Shift" : cls === "Night Shift"
  }

  // ==================== FILTERED PERIOD RECORDS ====================

  const pumpShiftsPeriod = pumpShiftsAll.filter(
    (ps) =>
      matchesStation(ps.station_id) &&
      inDateWindow(ps.opening_time || ps.created_at, dateFrom, dateTo) &&
      matchesShift(ps.pump_shift_id, ps.opening_time || ps.created_at)
  )

  const salesPeriod = salesAll.filter((s) => {
    if (String(s.transaction_status || "").toUpperCase() === "FAILED") return false
    const stId = s.station_id ?? pumpMap.get(Number(s.pump_id))?.station_id
    const ts = s.sale_time || s.created_at
    return matchesStation(stId) && inDateWindow(ts, dateFrom, dateTo) && matchesShift(s.pump_shift_id, ts)
  })

  // Deduplicate un-ticketed pump shifts vs individual `sales`
  const ticketedPumpShiftIds = new Set<number>()
  for (const s of salesPeriod) {
    if (s.pump_shift_id) ticketedPumpShiftIds.add(Number(s.pump_shift_id))
  }
  const unticketedPumpShifts = pumpShiftsPeriod.filter(
    (ps) => !ticketedPumpShiftIds.has(Number(ps.pump_shift_id)) && num(ps.total_sales) > 0
  )

  const lubeSalesPeriod = lubeSalesAll.filter(
    (s) =>
      matchesStation(s.station_id) &&
      inDateWindow(s.sale_time || s.created_at, dateFrom, dateTo) &&
      matchesShift(null, s.sale_time || s.created_at)
  )

  const gasSalesPeriod = gasSalesAll.filter(
    (s) =>
      matchesStation(s.station_id) &&
      inDateWindow(s.sale_time || s.created_at, dateFrom, dateTo) &&
      matchesShift(null, s.sale_time || s.created_at)
  )

  const refillsPeriod = refillsAll.filter(
    (r) => matchesStation(r.station_id) && inDateWindow(r.delivery_date || r.created_at, dateFrom, dateTo)
  )

  const c2bPeriod = c2bAll.filter(
    (c) =>
      matchesStation(c.station_id) &&
      inDateWindow(c.transaction_time || c.created_at, dateFrom, dateTo) &&
      matchesShift(null, c.transaction_time || c.created_at)
  )

  const creditPayPeriod = creditPayAll.filter((p) => inDateWindow(p.created_at, dateFrom, dateTo))

  const expensesPeriod = expensesAll.filter((e) => {
    const st = String(e.status || "approved").toLowerCase()
    if (st === "rejected" || st === "cancelled") return false
    return matchesStation(e.station_id) && inDateWindow(e.expense_date || e.created_at, dateFrom, dateTo)
  })

  const vouchersPeriod = vouchersAll.filter((v) => {
    const st = String(v.status || "approved").toLowerCase()
    if (st === "rejected" || st === "cancelled") return false
    return inDateWindow(v.payment_date || v.created_at, dateFrom, dateTo)
  })

  const advancesPeriod = advancesAll.filter((a) => {
    const st = String(a.status || "pending").toLowerCase()
    if (st === "rejected" || st === "cancelled") return false
    return inDateWindow(a.approved_date || a.request_date || a.created_at, dateFrom, dateTo)
  })

  const payrollPeriod = payrollAll.filter((p) => {
    return inDateWindow(p.payment_date || p.created_at, dateFrom, dateTo)
  })

  // ==================== WEIGHTED AVERAGE COST PER FUEL GRADE ====================

  const fuelRefillCostMap = new Map<number, { liters: number; totalCost: number }>()
  for (const r of refillsAll) {
    const ftId = Number(r.fuel_type_id || pumpMap.get(Number(r.pump_id))?.fuel_type_id || 0)
    if (!ftId) continue
    const qty = num(r.quantity_liters)
    const tot = num(r.total_cost) > 0 ? num(r.total_cost) : qty * num(r.cost_per_liter)
    const cur = fuelRefillCostMap.get(ftId) || { liters: 0, totalCost: 0 }
    cur.liters += qty
    cur.totalCost += tot
    fuelRefillCostMap.set(ftId, cur)
  }

  const getFuelCostPerLiter = (ftId: number, retailRate: number): { costPerL: number; basis: string } => {
    const refStats = fuelRefillCostMap.get(ftId)
    if (refStats && refStats.liters > 0 && refStats.totalCost > 0) {
      return { costPerL: round2(refStats.totalCost / refStats.liters), basis: "Weighted Refill Cost" }
    }
    const ftRetail = num(fuelTypeMap.get(ftId)?.price_per_liter, retailRate)
    if (useEpraCostFallback && ftRetail > 0) {
      return { costPerL: round2(ftRetail * 0.935), basis: "EPRA Margin Est. (93.5%)" }
    }
    return { costPerL: 0, basis: "No Refill Logged" }
  }

  // ==================== DOUBLE-ENTRY JOURNAL ENGINE ====================

  const journals: JournalLine[] = []
  const cashBookRaw: Array<Omit<CashBookRow, "runningCash" | "runningMpesa" | "runningBank" | "runningTotalTreasury">> = []

  const accountAgg = new Map<string, { dr: number; cr: number; count: number }>()
  for (const acc of FORECOURT_COA) {
    accountAgg.set(acc.code, { dr: 0, cr: 0, count: 0 })
  }

  const pushCashBook = (item: Omit<CashBookRow, "runningCash" | "runningMpesa" | "runningBank" | "runningTotalTreasury">) => {
    cashBookRaw.push(item)
  }

  const postEntry = (args: {
    id: string
    dateRaw?: string | null
    ref: string
    sourceTable: string
    description: string
    drCode: string
    crCode: string
    amount: number
    stationName?: string
    pumpName?: string
    attendantName?: string
    channel?: string
  }) => {
    const amt = round2(args.amount)
    if (amt <= 0) return
    const drDef = COA_BY_CODE.get(args.drCode)
    const crDef = COA_BY_CODE.get(args.crCode)
    if (!drDef || !crDef) return

    const dateIso = args.dateRaw || new Date().toISOString()
    const eatDate = toEatDateIso(dateIso)
    const eatTime = toEatTimeLabel(dateIso)
    const stName = args.stationName || "All Stations"
    const pmpName = args.pumpName || "—"
    const attName = args.attendantName || "System"
    const ch = args.channel || "Journal"

    journals.push({
      id: `${args.id}-DR`,
      dateIso,
      eatDate,
      eatTime,
      ref: args.ref,
      sourceTable: args.sourceTable,
      accountCode: drDef.code,
      accountName: drDef.name,
      accountClass: drDef.accountClass,
      description: args.description,
      stationName: stName,
      pumpName: pmpName,
      attendantName: attName,
      channel: ch,
      debit: amt,
      credit: 0,
    })
    journals.push({
      id: `${args.id}-CR`,
      dateIso,
      eatDate,
      eatTime,
      ref: args.ref,
      sourceTable: args.sourceTable,
      accountCode: crDef.code,
      accountName: crDef.name,
      accountClass: crDef.accountClass,
      description: args.description,
      stationName: stName,
      pumpName: pmpName,
      attendantName: attName,
      channel: ch,
      debit: 0,
      credit: amt,
    })

    const drBucket = accountAgg.get(drDef.code)!
    drBucket.dr = round2(drBucket.dr + amt)
    drBucket.count += 1

    const crBucket = accountAgg.get(crDef.code)!
    crBucket.cr = round2(crBucket.cr + amt)
    crBucket.count += 1
  }

  const channelToAssetCode = (ch: "Cash" | "M-Pesa" | "Credit" | "Bank"): string => {
    if (ch === "M-Pesa") return "1100"
    if (ch === "Credit") return "1200"
    if (ch === "Bank") return "1150"
    return "1010"
  }

  // Station accumulator
  const stationAggMap = new Map<number, StationFinancialRow>()
  const ensureStationRow = (id: number): StationFinancialRow => {
    const existing = stationAggMap.get(id)
    if (existing) return existing
    const st = stationMap.get(id)
    const created: StationFinancialRow = {
      stationId: id,
      stationCode: String(st?.station_code || `ST-${id}`),
      stationName: getStationName(id),
      mpesaTill: String(st?.mpesa_till_number || st?.mpesa_shortcode || "—"),
      fuelRevenue: 0,
      fuelLiters: 0,
      lubesRevenue: 0,
      gasRevenue: 0,
      totalRevenue: 0,
      totalCogs: 0,
      grossProfit: 0,
      shiftExpenses: 0,
      opExpenses: 0,
      vouchersOut: 0,
      netProfit: 0,
      marginPct: 0,
      cashCollected: 0,
      mpesaCollected: 0,
      creditGiven: 0,
      c2bLiveCount: 0,
      c2bUnlinkedCount: 0,
      c2bUnlinkedKes: 0,
      refillCost: 0,
      refillLiters: 0,
      tankDipValuation: 0,
    }
    stationAggMap.set(id, created)
    return created
  }
  if (stationId > 0) {
    ensureStationRow(stationId)
  } else {
    for (const st of stationsRaw) ensureStationRow(Number(st.station_id))
  }

  // Daily trend accumulator
  const dailyMap = new Map<
    string,
    { date: string; label: string; revenue: number; cogs: number; expenses: number; cash: number; mpesa: number; credit: number }
  >()
  const ensureDaily = (eatDate: string) => {
    if (!eatDate) return null
    const ex = dailyMap.get(eatDate)
    if (ex) return ex
    const parts = eatDate.split("-")
    const lbl = parts.length === 3 ? `${parseInt(parts[2], 10)}/${parseInt(parts[1], 10)}` : eatDate
    const created = { date: eatDate, label: lbl, revenue: 0, cogs: 0, expenses: 0, cash: 0, mpesa: 0, credit: 0 }
    dailyMap.set(eatDate, created)
    return created
  }

  // Fuel Grade Matrix
  const fuelGradeMap = new Map<number, PnLProductLine>()
  const ensureFuelGrade = (ftId: number): PnLProductLine => {
    const ex = fuelGradeMap.get(ftId)
    if (ex) return ex
    const ft = fuelTypeMap.get(ftId)
    const { basis } = getFuelCostPerLiter(ftId, num(ft?.price_per_liter))
    const row: PnLProductLine = {
      division: String(ft?.fuel_name || `Fuel Grade #${ftId}`),
      code: String(ft?.fuel_code || "FUEL"),
      unitsLabel: "Litres",
      quantity: 0,
      revenue: 0,
      cogs: 0,
      grossProfit: 0,
      marginPct: 0,
      cashSales: 0,
      mpesaSales: 0,
      creditSales: 0,
      costBasisNote: basis,
    }
    fuelGradeMap.set(ftId, row)
    return row
  }

  let fuelRevenue = 0
  let fuelLitersSold = 0
  let fuelCogs = 0
  let fuelCash = 0
  let fuelMpesa = 0
  let fuelCredit = 0

  // ---- POST A1: Ticketed `sales` rows ----
  for (const s of salesPeriod) {
    const amt = round2(num(s.total_amount) > 0 ? num(s.total_amount) : num(s.amount))
    if (amt <= 0) continue
    const pump = pumpMap.get(Number(s.pump_id))
    const stId = Number(s.station_id || pump?.station_id || 1)
    const ftId = Number(s.fuel_type_id || pump?.fuel_type_id || 1)
    const liters = round2(num(s.liters_sold) > 0 ? num(s.liters_sold) : num(s.price_per_liter) > 0 ? amt / num(s.price_per_liter) : 0)
    const ch = normalizePayChannel(s.payment_method)
    const ts = s.sale_time || s.created_at || new Date().toISOString()
    const ref = String(s.mpesa_receipt_number || s.sale_id_no || `SL-${s.sale_id}`)
    const stName = getStationName(stId)
    const pmpName = String(pump?.pump_name || "Nozzle")
    const attName = userMap.get(Number(s.attendant_id)) || "Attendant"
    const ftName = fuelTypeMap.get(ftId)?.fuel_name || "Fuel"

    // 1. Revenue Posting
    postEntry({
      id: `SAL-${s.sale_id}`,
      dateRaw: ts,
      ref,
      sourceTable: "sales",
      description: `${ftName} (${liters.toFixed(1)}L) • ${ch}`,
      drCode: channelToAssetCode(ch),
      crCode: "4010",
      amount: amt,
      stationName: stName,
      pumpName: pmpName,
      attendantName: attName,
      channel: ch,
    })

    // 2. Cost of Fuel Sold Posting
    const pricePerL = num(s.price_per_liter) > 0 ? num(s.price_per_liter) : liters > 0 ? amt / liters : 0
    const { costPerL } = getFuelCostPerLiter(ftId, pricePerL)
    const itemCogs = round2(Math.min(amt, liters * costPerL))
    if (itemCogs > 0) {
      postEntry({
        id: `FCOGS-${s.sale_id}`,
        dateRaw: ts,
        ref,
        sourceTable: "sales",
        description: `COGS ${ftName} (${liters.toFixed(1)}L @ KES ${costPerL.toFixed(2)})`,
        drCode: "5010",
        crCode: "1310",
        amount: itemCogs,
        stationName: stName,
        pumpName: pmpName,
        attendantName: attName,
        channel: "Inventory",
      })
    }

    // 3. CashBook Row (Cash / M-Pesa / Bank)
    if (ch !== "Credit") {
      pushCashBook({
        id: `CB-SAL-${s.sale_id}`,
        dateIso: ts,
        eatDate: toEatDateIso(ts),
        eatTime: toEatTimeLabel(ts),
        ref,
        sourceTable: "sales",
        category: "Fuel Sale",
        description: `${ftName} • ${liters.toFixed(1)}L (${pmpName})`,
        channel: ch,
        direction: "Inflow",
        stationName: stName,
        pumpName: pmpName,
        attendantName: attName,
        cashIn: ch === "Cash" ? amt : 0,
        cashOut: 0,
        mpesaIn: ch === "M-Pesa" ? amt : 0,
        mpesaOut: 0,
        bankIn: ch === "Bank" ? amt : 0,
        bankOut: 0,
        netAmount: amt,
      })
    }

    // 4. Aggregators
    fuelRevenue += amt
    fuelLitersSold += liters
    fuelCogs += itemCogs
    if (ch === "Cash") fuelCash += amt
    else if (ch === "M-Pesa") fuelMpesa += amt
    else if (ch === "Credit") fuelCredit += amt

    const stRow = ensureStationRow(stId)
    stRow.fuelRevenue += amt
    stRow.fuelLiters += liters
    stRow.totalCogs += itemCogs
    if (ch === "Cash") stRow.cashCollected += amt
    else if (ch === "M-Pesa") stRow.mpesaCollected += amt
    else if (ch === "Credit") stRow.creditGiven += amt

    const fgRow = ensureFuelGrade(ftId)
    fgRow.quantity += liters
    fgRow.revenue += amt
    fgRow.cogs += itemCogs
    if (ch === "Cash") fgRow.cashSales += amt
    else if (ch === "M-Pesa") fgRow.mpesaSales += amt
    else if (ch === "Credit") fgRow.creditSales += amt

    const d = ensureDaily(toEatDateIso(ts))
    if (d) {
      d.revenue += amt
      d.cogs += itemCogs
      if (ch === "Cash") d.cash += amt
      else if (ch === "M-Pesa") d.mpesa += amt
      else if (ch === "Credit") d.credit += amt
    }
  }

  // ---- POST A2: Un-ticketed closed/active `pump_shifts` fallback (zero double count!) ----
  for (const ps of unticketedPumpShifts) {
    const pump = pumpMap.get(Number(ps.pump_id))
    const stId = Number(ps.station_id || pump?.station_id || 1)
    const ftId = Number(pump?.fuel_type_id || 1)
    const cash = round2(num(ps.cash_sales))
    const mpesa = round2(num(ps.mpesa_sales))
    const credit = round2(num(ps.credit_sales))
    const tot = round2(num(ps.total_sales) > 0 ? num(ps.total_sales) : cash + mpesa + credit)
    const unallocatedCash = Math.max(0, round2(tot - mpesa - credit))
    const effCash = cash > 0 ? cash : unallocatedCash
    const effTotal = round2(effCash + mpesa + credit)
    if (effTotal <= 0) continue

    const ts = ps.closing_time || ps.opening_time || ps.created_at || new Date().toISOString()
    const ref = `SHF-${ps.pump_shift_id}`
    const stName = getStationName(stId)
    const pmpName = String(pump?.pump_name || `Pump #${ps.pump_id}`)
    const attName = userMap.get(Number(ps.attendant_id)) || "Attendant"
    const liters = round2(num(ps.total_liters))

    if (effCash > 0) {
      postEntry({
        id: `PS-C-${ps.pump_shift_id}`,
        dateRaw: ts,
        ref,
        sourceTable: "pump_shifts",
        description: `Shift Meter Fuel Cash Sale (${liters.toFixed(1)}L)`,
        drCode: "1010",
        crCode: "4010",
        amount: effCash,
        stationName: stName,
        pumpName: pmpName,
        attendantName: attName,
        channel: "Cash",
      })
      pushCashBook({
        id: `CB-PSC-${ps.pump_shift_id}`,
        dateIso: ts,
        eatDate: toEatDateIso(ts),
        eatTime: toEatTimeLabel(ts),
        ref,
        sourceTable: "pump_shifts",
        category: "Shift Cash Fuel",
        description: `Pump Shift #${ps.pump_shift_id} Cash Collections`,
        channel: "Cash",
        direction: "Inflow",
        stationName: stName,
        pumpName: pmpName,
        attendantName: attName,
        cashIn: effCash,
        cashOut: 0,
        mpesaIn: 0,
        mpesaOut: 0,
        bankIn: 0,
        bankOut: 0,
        netAmount: effCash,
      })
    }
    if (mpesa > 0) {
      postEntry({
        id: `PS-M-${ps.pump_shift_id}`,
        dateRaw: ts,
        ref,
        sourceTable: "pump_shifts",
        description: `Shift Meter Fuel M-Pesa Sale (${liters.toFixed(1)}L)`,
        drCode: "1100",
        crCode: "4010",
        amount: mpesa,
        stationName: stName,
        pumpName: pmpName,
        attendantName: attName,
        channel: "M-Pesa",
      })
      pushCashBook({
        id: `CB-PSM-${ps.pump_shift_id}`,
        dateIso: ts,
        eatDate: toEatDateIso(ts),
        eatTime: toEatTimeLabel(ts),
        ref,
        sourceTable: "pump_shifts",
        category: "Shift M-Pesa Fuel",
        description: `Pump Shift #${ps.pump_shift_id} M-Pesa Sales`,
        channel: "M-Pesa",
        direction: "Inflow",
        stationName: stName,
        pumpName: pmpName,
        attendantName: attName,
        cashIn: 0,
        cashOut: 0,
        mpesaIn: mpesa,
        mpesaOut: 0,
        bankIn: 0,
        bankOut: 0,
        netAmount: mpesa,
      })
    }
    if (credit > 0) {
      postEntry({
        id: `PS-CR-${ps.pump_shift_id}`,
        dateRaw: ts,
        ref,
        sourceTable: "pump_shifts",
        description: `Shift Meter Credit Fuel Sale`,
        drCode: "1200",
        crCode: "4010",
        amount: credit,
        stationName: stName,
        pumpName: pmpName,
        attendantName: attName,
        channel: "Credit",
      })
    }

    const { costPerL } = getFuelCostPerLiter(ftId, num(ps.fuel_price_per_liter))
    const itemCogs = round2(Math.min(effTotal, liters * costPerL))
    if (itemCogs > 0) {
      postEntry({
        id: `PS-COGS-${ps.pump_shift_id}`,
        dateRaw: ts,
        ref,
        sourceTable: "pump_shifts",
        description: `Shift Meter Fuel COGS (${liters.toFixed(1)}L)`,
        drCode: "5010",
        crCode: "1310",
        amount: itemCogs,
        stationName: stName,
        pumpName: pmpName,
        attendantName: attName,
        channel: "Inventory",
      })
    }

    fuelRevenue += effTotal
    fuelLitersSold += liters
    fuelCogs += itemCogs
    fuelCash += effCash
    fuelMpesa += mpesa
    fuelCredit += credit

    const stRow = ensureStationRow(stId)
    stRow.fuelRevenue += effTotal
    stRow.fuelLiters += liters
    stRow.totalCogs += itemCogs
    stRow.cashCollected += effCash
    stRow.mpesaCollected += mpesa
    stRow.creditGiven += credit

    const fgRow = ensureFuelGrade(ftId)
    fgRow.quantity += liters
    fgRow.revenue += effTotal
    fgRow.cogs += itemCogs
    fgRow.cashSales += effCash
    fgRow.mpesaSales += mpesa
    fgRow.creditSales += credit

    const d = ensureDaily(toEatDateIso(ts))
    if (d) {
      d.revenue += effTotal
      d.cogs += itemCogs
      d.cash += effCash
      d.mpesa += mpesa
      d.credit += credit
    }
  }

  // ---- POST B: Lubricants Sales & Inventory Valuation ----
  let lubesRevenue = 0
  let lubesQty = 0
  let lubesCogs = 0
  let lubesCash = 0
  let lubesMpesa = 0
  let lubesCredit = 0
  const lubeSalesById = new Map<number, { qty: number; rev: number; cogs: number }>()

  for (const ls of lubeSalesPeriod) {
    const amt = round2(num(ls.total_amount))
    if (amt <= 0) continue
    const qty = num(ls.quantity, 1)
    const lub = lubeMap.get(Number(ls.lubricant_id))
    const stId = Number(ls.station_id || 1)
    const ch = normalizePayChannel(ls.payment_method)
    const ts = ls.sale_time || ls.created_at || new Date().toISOString()
    const ref = String(ls.mpesa_receipt || `LUB-${ls.sale_id || ls.id}`)
    const stName = getStationName(stId)
    const attName = userMap.get(Number(ls.attendant_id)) || "Attendant"
    const lubName = String(lub?.lubricant_name || `Lubricant #${ls.lubricant_id}`)

    postEntry({
      id: `LUB-${ls.sale_id || ls.id}`,
      dateRaw: ts,
      ref,
      sourceTable: "lubricant_sales",
      description: `${lubName} x${qty} (${ch})`,
      drCode: channelToAssetCode(ch),
      crCode: "4020",
      amount: amt,
      stationName: stName,
      pumpName: "Lubes Bay",
      attendantName: attName,
      channel: ch,
    })

    const unitCost = num(lub?.buying_price) > 0 ? num(lub?.buying_price) : round2(num(ls.unit_price) * 0.72)
    const itemCogs = round2(Math.min(amt, qty * unitCost))
    if (itemCogs > 0) {
      postEntry({
        id: `LUBCOGS-${ls.sale_id || ls.id}`,
        dateRaw: ts,
        ref,
        sourceTable: "lubricant_sales",
        description: `COGS ${lubName} x${qty}`,
        drCode: "5020",
        crCode: "1320",
        amount: itemCogs,
        stationName: stName,
        pumpName: "Lubes Bay",
        attendantName: attName,
        channel: "Inventory",
      })
    }

    if (ch !== "Credit") {
      pushCashBook({
        id: `CB-LUB-${ls.sale_id || ls.id}`,
        dateIso: ts,
        eatDate: toEatDateIso(ts),
        eatTime: toEatTimeLabel(ts),
        ref,
        sourceTable: "lubricant_sales",
        category: "Lubricants Sale",
        description: `${lubName} x${qty}`,
        channel: ch,
        direction: "Inflow",
        stationName: stName,
        pumpName: "Lubes Bay",
        attendantName: attName,
        cashIn: ch === "Cash" ? amt : 0,
        cashOut: 0,
        mpesaIn: ch === "M-Pesa" ? amt : 0,
        mpesaOut: 0,
        bankIn: ch === "Bank" ? amt : 0,
        bankOut: 0,
        netAmount: amt,
      })
    }

    lubesRevenue += amt
    lubesQty += qty
    lubesCogs += itemCogs
    if (ch === "Cash") lubesCash += amt
    else if (ch === "M-Pesa") lubesMpesa += amt
    else if (ch === "Credit") lubesCredit += amt

    const curL = lubeSalesById.get(Number(ls.lubricant_id)) || { qty: 0, rev: 0, cogs: 0 }
    curL.qty += qty
    curL.rev += amt
    curL.cogs += itemCogs
    lubeSalesById.set(Number(ls.lubricant_id), curL)

    const stRow = ensureStationRow(stId)
    stRow.lubesRevenue += amt
    stRow.totalCogs += itemCogs
    if (ch === "Cash") stRow.cashCollected += amt
    else if (ch === "M-Pesa") stRow.mpesaCollected += amt
    else if (ch === "Credit") stRow.creditGiven += amt

    const d = ensureDaily(toEatDateIso(ts))
    if (d) {
      d.revenue += amt
      d.cogs += itemCogs
      if (ch === "Cash") d.cash += amt
      else if (ch === "M-Pesa") d.mpesa += amt
      else if (ch === "Credit") d.credit += amt
    }
  }

  // ---- POST C: LPG Gas Cylinders Sales & Inventory Valuation ----
  let gasRevenue = 0
  let gasQty = 0
  let gasCogs = 0
  let gasCash = 0
  let gasMpesa = 0
  let gasCredit = 0
  const gasSalesById = new Map<number, { qty: number; rev: number; cogs: number }>()

  for (const gs of gasSalesPeriod) {
    const amt = round2(num(gs.total_amount))
    if (amt <= 0) continue
    const qty = num(gs.quantity, 1)
    const gas = gasMap.get(Number(gs.gas_id))
    const stId = Number(gs.station_id || 1)
    const ch = normalizePayChannel(gs.payment_method)
    const ts = gs.sale_time || gs.created_at || new Date().toISOString()
    const ref = String(gs.mpesa_receipt || `GAS-${gs.sale_id || gs.id}`)
    const stName = getStationName(stId)
    const attName = userMap.get(Number(gs.attendant_id)) || "Attendant"
    const gasName = String(gas?.gas_name || `LPG #${gs.gas_id}`)

    postEntry({
      id: `GAS-${gs.sale_id || gs.id}`,
      dateRaw: ts,
      ref,
      sourceTable: "gas_sales",
      description: `${gasName} x${qty} (${ch})`,
      drCode: channelToAssetCode(ch),
      crCode: "4030",
      amount: amt,
      stationName: stName,
      pumpName: "LPG Cage",
      attendantName: attName,
      channel: ch,
    })

    const unitCost = num(gas?.buying_price) > 0 ? num(gas?.buying_price) : round2(num(gs.unit_price) * 0.78)
    const itemCogs = round2(Math.min(amt, qty * unitCost))
    if (itemCogs > 0) {
      postEntry({
        id: `GASCOGS-${gs.sale_id || gs.id}`,
        dateRaw: ts,
        ref,
        sourceTable: "gas_sales",
        description: `COGS ${gasName} x${qty}`,
        drCode: "5030",
        crCode: "1330",
        amount: itemCogs,
        stationName: stName,
        pumpName: "LPG Cage",
        attendantName: attName,
        channel: "Inventory",
      })
    }

    if (ch !== "Credit") {
      pushCashBook({
        id: `CB-GAS-${gs.sale_id || gs.id}`,
        dateIso: ts,
        eatDate: toEatDateIso(ts),
        eatTime: toEatTimeLabel(ts),
        ref,
        sourceTable: "gas_sales",
        category: "LPG Gas Sale",
        description: `${gasName} x${qty}`,
        channel: ch,
        direction: "Inflow",
        stationName: stName,
        pumpName: "LPG Cage",
        attendantName: attName,
        cashIn: ch === "Cash" ? amt : 0,
        cashOut: 0,
        mpesaIn: ch === "M-Pesa" ? amt : 0,
        mpesaOut: 0,
        bankIn: ch === "Bank" ? amt : 0,
        bankOut: 0,
        netAmount: amt,
      })
    }

    gasRevenue += amt
    gasQty += qty
    gasCogs += itemCogs
    if (ch === "Cash") gasCash += amt
    else if (ch === "M-Pesa") gasMpesa += amt
    else if (ch === "Credit") gasCredit += amt

    const curG = gasSalesById.get(Number(gs.gas_id)) || { qty: 0, rev: 0, cogs: 0 }
    curG.qty += qty
    curG.rev += amt
    curG.cogs += itemCogs
    gasSalesById.set(Number(gs.gas_id), curG)

    const stRow = ensureStationRow(stId)
    stRow.gasRevenue += amt
    stRow.totalCogs += itemCogs
    if (ch === "Cash") stRow.cashCollected += amt
    else if (ch === "M-Pesa") stRow.mpesaCollected += amt
    else if (ch === "Credit") stRow.creditGiven += amt

    const d = ensureDaily(toEatDateIso(ts))
    if (d) {
      d.revenue += amt
      d.cogs += itemCogs
      if (ch === "Cash") d.cash += amt
      else if (ch === "M-Pesa") d.mpesa += amt
      else if (ch === "Credit") d.credit += amt
    }
  }

  // ---- POST D: Live Safaricom M-Pesa C2B Callbacks (Linked vs Unlinked Till Float) ----
  let c2bMatchedCount = 0
  let c2bUnlinkedCount = 0
  let c2bUnlinkedAmount = 0
  let c2bTotalAmount = 0
  const c2bAuditRows: UltraFinancialPack["c2bAuditRows"] = []

  for (const tx of c2bPeriod) {
    const amt = round2(num(tx.amount))
    const stId = Number(tx.station_id || 1)
    const linked = Boolean(tx.is_linked || tx.linked_sale_id)
    const ts = tx.transaction_time || tx.created_at || new Date().toISOString()
    const stName = getStationName(stId)
    const receipt = String(tx.mpesa_receipt || `C2B-${tx.id}`)

    c2bTotalAmount += amt
    const stRow = ensureStationRow(stId)
    stRow.c2bLiveCount += 1

    if (linked) {
      c2bMatchedCount += 1
    } else {
      c2bUnlinkedCount += 1
      c2bUnlinkedAmount += amt
      stRow.c2bUnlinkedCount += 1
      stRow.c2bUnlinkedKes += amt

      if (amt > 0) {
        postEntry({
          id: `C2BUN-${tx.id}`,
          dateRaw: ts,
          ref: receipt,
          sourceTable: "c2b_transactions",
          description: `Unlinked C2B Till Receipt (${String(tx.customer_name || tx.phone || "Customer")})`,
          drCode: "1100",
          crCode: "2300",
          amount: amt,
          stationName: stName,
          pumpName: "Safaricom Till",
          attendantName: String(tx.customer_name || "Pending Link"),
          channel: "M-Pesa",
        })
        pushCashBook({
          id: `CB-C2B-${tx.id}`,
          dateIso: ts,
          eatDate: toEatDateIso(ts),
          eatTime: toEatTimeLabel(ts),
          ref: receipt,
          sourceTable: "c2b_transactions",
          category: "Unlinked M-Pesa C2B",
          description: `Live Till Receipt • ${String(tx.customer_name || tx.phone || "Unlinked")}`,
          channel: "M-Pesa",
          direction: "Inflow",
          stationName: stName,
          pumpName: "Safaricom Till",
          attendantName: "Unlinked",
          cashIn: 0,
          cashOut: 0,
          mpesaIn: amt,
          mpesaOut: 0,
          bankIn: 0,
          bankOut: 0,
          netAmount: amt,
        })
      }
    }

    if (c2bAuditRows.length < 300) {
      c2bAuditRows.push({
        receipt,
        dateTime: `${toEatDateIso(ts)} ${toEatTimeLabel(ts)}`,
        phone: String(tx.phone || "—"),
        customerName: String(tx.customer_name || "M-Pesa Customer"),
        stationName: stName,
        amount: amt,
        isLinked: linked,
        linkedSaleId: tx.linked_sale_id ? Number(tx.linked_sale_id) : null,
      })
    }
  }

  // ---- POST E: Fuel Tanker Deliveries (`fuel_refills`) ----
  let refillCostPurchased = 0
  let refillLitersPurchased = 0
  for (const r of refillsPeriod) {
    const qty = num(r.quantity_liters)
    const tot = round2(num(r.total_cost) > 0 ? num(r.total_cost) : qty * num(r.cost_per_liter))
    const stId = Number(r.station_id || 1)
    const ftName = fuelTypeMap.get(Number(r.fuel_type_id))?.fuel_name || "Fuel"
    const ts = r.delivery_date || r.created_at || new Date().toISOString()
    const ref = String(r.delivery_note_no || r.refill_code || `REF-${r.refill_id}`)
    const stName = getStationName(stId)

    refillCostPurchased += tot
    refillLitersPurchased += qty

    const stRow = ensureStationRow(stId)
    stRow.refillCost += tot
    stRow.refillLiters += qty

    if (tot > 0) {
      postEntry({
        id: `REF-${r.refill_id}`,
        dateRaw: ts,
        ref,
        sourceTable: "fuel_refills",
        description: `Tanker Delivery: ${ftName} (${qty.toLocaleString()}L) — ${String(r.supplier_name || "Supplier")}`,
        drCode: "1310",
        crCode: "2100",
        amount: tot,
        stationName: stName,
        pumpName: "Bulk Tank",
        attendantName: String(r.supplier_name || "Fuel Supplier"),
        channel: "Supplier Credit",
      })
    }
  }

  // ---- POST F: Corporate Credit Payments (`credit_payments`) & Debtors Roll-Forward ----
  let creditCollectedInPeriod = 0
  const custPeriodSalesMap = new Map<number, number>()
  const custPeriodPayMap = new Map<number, number>()

  // Match sales with credit_customer_id if column exists
  for (const s of salesPeriod) {
    if (normalizePayChannel(s.payment_method) === "Credit" && s.credit_customer_id) {
      const cid = Number(s.credit_customer_id)
      const amt = round2(num(s.total_amount) > 0 ? num(s.total_amount) : num(s.amount))
      custPeriodSalesMap.set(cid, (custPeriodSalesMap.get(cid) || 0) + amt)
    }
  }

  for (const p of creditPayPeriod) {
    const amt = round2(num(p.amount))
    if (amt <= 0) continue
    creditCollectedInPeriod += amt
    const cid = Number(p.credit_customer_id)
    custPeriodPayMap.set(cid, (custPeriodPayMap.get(cid) || 0) + amt)

    const ch = normalizePayChannel(p.payment_method)
    const drCode = ch === "M-Pesa" ? "1100" : ch === "Bank" ? "1150" : "1010"
    const cbChannel: "Cash" | "M-Pesa" | "Bank" = ch === "M-Pesa" ? "M-Pesa" : ch === "Bank" ? "Bank" : "Cash"
    const custName = String(creditCustMap.get(cid)?.customer_name || `Debtor #${cid}`)
    const ts = p.created_at || new Date().toISOString()
    const ref = String(p.reference_number || `CRPAY-${p.credit_payment_id}`)

    postEntry({
      id: `CRPAY-${p.credit_payment_id}`,
      dateRaw: ts,
      ref,
      sourceTable: "credit_payments",
      description: `Debtor Settlement: ${custName} (${ch})`,
      drCode,
      crCode: "1200",
      amount: amt,
      stationName: "Head Office",
      pumpName: "Credit Desk",
      attendantName: String(p.received_by || "Accounts"),
      channel: cbChannel,
    })

    pushCashBook({
      id: `CB-CRP-${p.credit_payment_id}`,
      dateIso: ts,
      eatDate: toEatDateIso(ts),
      eatTime: toEatTimeLabel(ts),
      ref,
      sourceTable: "credit_payments",
      category: "Debtors Collection",
      description: `Credit Settlement • ${custName}`,
      channel: cbChannel,
      direction: "Inflow",
      stationName: "Head Office",
      pumpName: "Credit Desk",
      attendantName: String(p.received_by || "Accounts"),
      cashIn: cbChannel === "Cash" ? amt : 0,
      cashOut: 0,
      mpesaIn: cbChannel === "M-Pesa" ? amt : 0,
      mpesaOut: 0,
      bankIn: cbChannel === "Bank" ? amt : 0,
      bankOut: 0,
      netAmount: amt,
    })
  }

  // Align Accounts Receivable (1200) to match live positive credit_customers.outstanding_balance
  // and post Customer Overpayments / Prepaid Deposits (< 0 balances) into Liability 2160
  const liveDebtorsBalance = round2(creditCustAll.reduce((s, c) => s + Math.max(0, num(c.outstanding_balance)), 0))
  const liveCustomerOverpayments = round2(creditCustAll.reduce((s, c) => s + Math.max(0, -num(c.outstanding_balance)), 0))
  if (liveCustomerOverpayments > 0) {
    postEntry({
      id: "CUST-OVERPAY",
      dateRaw: dateFrom ? `${dateFrom}T00:00:00+03:00` : new Date().toISOString(),
      ref: "CUST-CR",
      sourceTable: "credit_customers",
      description: "Customer Overpayments & Prepaid Fuel Credit Held (Business Owes Customers)",
      drCode: "3010",
      crCode: "2160",
      amount: liveCustomerOverpayments,
      stationName: "All Stations",
      attendantName: "System Ledger",
      channel: "Prepaid",
    })
  }
  const currentArFromPeriod = round2(fuelCredit + lubesCredit + gasCredit - creditCollectedInPeriod)
  const priorArDelta = round2(liveDebtorsBalance - currentArFromPeriod)
  if (priorArDelta > 0) {
    postEntry({
      id: "OPEN-AR",
      dateRaw: dateFrom ? `${dateFrom}T00:00:00+03:00` : new Date().toISOString(),
      ref: "BF-DEBTORS",
      sourceTable: "credit_customers",
      description: "Brought-Forward Corporate Debtors Opening Balance",
      drCode: "1200",
      crCode: "3010",
      amount: priorArDelta,
      stationName: "All Stations",
      attendantName: "System Ledger",
      channel: "Opening",
    })
  } else if (priorArDelta < 0) {
    postEntry({
      id: "SETTLE-PRIOR-AR",
      dateRaw: dateFrom ? `${dateFrom}T00:00:00+03:00` : new Date().toISOString(),
      ref: "BF-SETTLED",
      sourceTable: "credit_customers",
      description: "Prior-Period Debtors Balance Settled in Window",
      drCode: "3010",
      crCode: "1200",
      amount: Math.abs(priorArDelta),
      stationName: "All Stations",
      attendantName: "System Ledger",
      channel: "Opening",
    })
  }

  // ---- POST G: Pump Shift Forecourt Expenses & Cash Variances ----
  let shiftExpensesTotal = 0
  let totalCashVariance = 0
  let cashShortageLoss = 0
  let cashOverageIncome = 0
  const shiftAudits: ShiftAuditRow[] = []

  for (const ps of pumpShiftsPeriod) {
    const pump = pumpMap.get(Number(ps.pump_id))
    const stId = Number(ps.station_id || pump?.station_id || 1)
    const stName = getStationName(stId)
    const pmpName = String(pump?.pump_name || `Pump #${ps.pump_id}`)
    const attName = userMap.get(Number(ps.attendant_id)) || "Attendant"
    const ts = ps.closing_time || ps.opening_time || ps.created_at || new Date().toISOString()
    const shName = inferShiftClass(shiftDefMap.get(Number(ps.shift_id)), ts)

    const shExp = round2(num(ps.shift_expenses))
    if (shExp > 0) {
      shiftExpensesTotal += shExp
      ensureStationRow(stId).shiftExpenses += shExp
      postEntry({
        id: `SHEXP-${ps.pump_shift_id}`,
        dateRaw: ts,
        ref: `SE-${ps.pump_shift_id}`,
        sourceTable: "pump_shifts",
        description: `Forecourt Shift Expense (${pmpName} • ${shName})`,
        drCode: "6010",
        crCode: "1010",
        amount: shExp,
        stationName: stName,
        pumpName: pmpName,
        attendantName: attName,
        channel: "Cash",
      })
      pushCashBook({
        id: `CB-SHE-${ps.pump_shift_id}`,
        dateIso: ts,
        eatDate: toEatDateIso(ts),
        eatTime: toEatTimeLabel(ts),
        ref: `SE-${ps.pump_shift_id}`,
        sourceTable: "pump_shifts",
        category: "Shift Expense",
        description: `${shName} Forecourt Expense • ${pmpName}`,
        channel: "Cash",
        direction: "Outflow",
        stationName: stName,
        pumpName: pmpName,
        attendantName: attName,
        cashIn: 0,
        cashOut: shExp,
        mpesaIn: 0,
        mpesaOut: 0,
        bankIn: 0,
        bankOut: 0,
        netAmount: -shExp,
      })
      const d = ensureDaily(toEatDateIso(ts))
      if (d) d.expenses += shExp
    }

    const variance = round2(num(ps.cash_variance))
    totalCashVariance += variance
    if (variance < -0.5) {
      const loss = Math.abs(variance)
      cashShortageLoss += loss
      postEntry({
        id: `VARLOSS-${ps.pump_shift_id}`,
        dateRaw: ts,
        ref: `VAR-${ps.pump_shift_id}`,
        sourceTable: "pump_shifts",
        description: `Shift Cash Shortage Variance (${pmpName})`,
        drCode: "6200",
        crCode: "1010",
        amount: loss,
        stationName: stName,
        pumpName: pmpName,
        attendantName: attName,
        channel: "Variance",
      })
    } else if (variance > 0.5) {
      cashOverageIncome += variance
      postEntry({
        id: `VARGAIN-${ps.pump_shift_id}`,
        dateRaw: ts,
        ref: `VAR-${ps.pump_shift_id}`,
        sourceTable: "pump_shifts",
        description: `Shift Cash Overage Variance (${pmpName})`,
        drCode: "1010",
        crCode: "4090",
        amount: variance,
        stationName: stName,
        pumpName: pmpName,
        attendantName: attName,
        channel: "Variance",
      })
    }

    shiftAudits.push({
      pumpShiftId: Number(ps.pump_shift_id),
      dateLabel: `${toEatDateIso(ts)} ${toEatTimeLabel(ts)}`,
      shiftName: shName,
      stationName: stName,
      pumpName: pmpName,
      attendantName: attName,
      isClosed: Boolean(ps.is_closed),
      openingReading: num(ps.opening_reading),
      closingReading: num(ps.closing_reading),
      totalLiters: num(ps.total_liters),
      cashSales: num(ps.cash_sales),
      mpesaSales: num(ps.mpesa_sales),
      creditSales: num(ps.credit_sales),
      totalSales: num(ps.total_sales),
      shiftExpenses: shExp,
      actualCash: num(ps.actual_cash_collected),
      cashVariance: variance,
    })
  }

  // ---- POST H: Operating Expenses (`expenses`) ----
  let categorizedOpEx = 0
  const expenseCatTotals = new Map<string, number>()
  const expenseRows: UltraFinancialPack["expenseRows"] = []

  for (const e of expensesPeriod) {
    const amt = round2(num(e.amount))
    if (amt <= 0) continue
    const stId = Number(e.station_id || 0)
    const stName = stId > 0 ? getStationName(stId) : "Head Office / All"
    const cat = String(e.category || "General Operating")
    const stStatus = String(e.status || "approved").toLowerCase()
    const isPending = stStatus === "pending"
    const ts = e.expense_date || e.created_at || new Date().toISOString()
    const ref = String(e.expense_code || e.invoice_number || `EXP-${e.expense_id}`)

    categorizedOpEx += amt
    expenseCatTotals.set(cat, (expenseCatTotals.get(cat) || 0) + amt)
    if (stId > 0) ensureStationRow(stId).opExpenses += amt

    postEntry({
      id: `EXP-${e.expense_id}`,
      dateRaw: ts,
      ref,
      sourceTable: "expenses",
      description: `${cat}: ${String(e.description || e.vendor_name || "Station Expense")}`,
      drCode: "6020",
      crCode: isPending ? "2150" : "1010",
      amount: amt,
      stationName: stName,
      pumpName: cat,
      attendantName: String(e.vendor_name || "Vendor"),
      channel: isPending ? "Payable" : "Cash",
    })

    if (!isPending) {
      pushCashBook({
        id: `CB-EXP-${e.expense_id}`,
        dateIso: ts,
        eatDate: toEatDateIso(ts),
        eatTime: toEatTimeLabel(ts),
        ref,
        sourceTable: "expenses",
        category: `OpEx • ${cat}`,
        description: String(e.description || e.vendor_name || cat),
        channel: "Cash",
        direction: "Outflow",
        stationName: stName,
        pumpName: cat,
        attendantName: String(e.vendor_name || "Vendor"),
        cashIn: 0,
        cashOut: amt,
        mpesaIn: 0,
        mpesaOut: 0,
        bankIn: 0,
        bankOut: 0,
        netAmount: -amt,
      })
    }

    const d = ensureDaily(toEatDateIso(ts))
    if (d) d.expenses += amt

    expenseRows.push({
      expenseCode: ref,
      date: toEatDateIso(ts),
      stationName: stName,
      category: cat,
      vendor: String(e.vendor_name || "—"),
      description: String(e.description || "Station Expense"),
      amount: amt,
      status: String(e.status || "approved").toUpperCase(),
    })
  }

  // ---- POST I: Payment Vouchers & Petty Cash (`vouchers`) ----
  let vouchersExpense = 0
  const voucherRows: UltraFinancialPack["voucherRows"] = []

  for (const v of vouchersPeriod) {
    const amt = round2(num(v.amount))
    if (amt <= 0) continue
    vouchersExpense += amt
    const stStatus = String(v.status || "approved").toLowerCase()
    const isPending = stStatus === "pending"
    const vType = String(v.voucher_type || "payment")
    const ch = vType === "petty_cash" ? "Cash" : normalizePayChannel(v.payment_method)
    const crCode = isPending ? "2150" : ch === "M-Pesa" ? "1100" : ch === "Bank" ? "1150" : "1010"
    const cbChannel: "Cash" | "M-Pesa" | "Bank" = ch === "M-Pesa" ? "M-Pesa" : ch === "Bank" ? "Bank" : "Cash"
    const ts = v.payment_date || v.created_at || new Date().toISOString()
    const ref = String(v.mpesa_receipt || v.voucher_code || `VCH-${v.voucher_id}`)

    postEntry({
      id: `VCH-${v.voucher_id}`,
      dateRaw: ts,
      ref,
      sourceTable: "vouchers",
      description: `${vType.toUpperCase()} to ${String(v.payee_name || "Payee")} • ${String(v.description || "")}`,
      drCode: "6030",
      crCode,
      amount: amt,
      stationName: "Head Office",
      pumpName: vType,
      attendantName: String(v.payee_name || "Payee"),
      channel: isPending ? "Payable" : cbChannel,
    })

    if (!isPending) {
      pushCashBook({
        id: `CB-VCH-${v.voucher_id}`,
        dateIso: ts,
        eatDate: toEatDateIso(ts),
        eatTime: toEatTimeLabel(ts),
        ref,
        sourceTable: "vouchers",
        category: `Voucher • ${vType}`,
        description: `${String(v.payee_name || "Payee")} — ${String(v.description || "Payment")}`,
        channel: cbChannel,
        direction: "Outflow",
        stationName: "Head Office",
        pumpName: "Vouchers",
        attendantName: String(v.payee_name || "Payee"),
        cashIn: 0,
        cashOut: cbChannel === "Cash" ? amt : 0,
        mpesaIn: 0,
        mpesaOut: cbChannel === "M-Pesa" ? amt : 0,
        bankIn: 0,
        bankOut: cbChannel === "Bank" ? amt : 0,
        netAmount: -amt,
      })
    }

    const d = ensureDaily(toEatDateIso(ts))
    if (d) d.expenses += amt

    voucherRows.push({
      voucherCode: String(v.voucher_code || ref),
      date: toEatDateIso(ts),
      type: vType,
      payee: String(v.payee_name || "—"),
      method: cbChannel,
      description: String(v.description || "Payment Voucher"),
      amount: amt,
      status: String(v.status || "approved").toUpperCase(),
    })
  }

  // ---- POST J: Staff Salary Advances (`salary_advances`) ----
  const salaryAdvancesList: UltraFinancialPack["salaryAdvancesList"] = []
  let totalAdvancesIssued = 0
  for (const a of advancesPeriod) {
    const amt = round2(num(a.amount))
    const empName = userMap.get(Number(a.user_id)) || `Staff #${a.user_id}`
    const st = String(a.status || "pending").toLowerCase()
    const ts = a.approved_date || a.request_date || a.created_at || new Date().toISOString()
    const ref = String(a.advance_code || `ADV-${a.advance_id}`)

    if (amt > 0 && st !== "pending") {
      totalAdvancesIssued += amt
      postEntry({
        id: `ADV-${a.advance_id}`,
        dateRaw: ts,
        ref,
        sourceTable: "salary_advances",
        description: `Salary Advance Disbursed: ${empName}`,
        drCode: "1250",
        crCode: "1010",
        amount: amt,
        stationName: "Head Office",
        pumpName: "HR / Payroll",
        attendantName: empName,
        channel: "Cash",
      })
      pushCashBook({
        id: `CB-ADV-${a.advance_id}`,
        dateIso: ts,
        eatDate: toEatDateIso(ts),
        eatTime: toEatTimeLabel(ts),
        ref,
        sourceTable: "salary_advances",
        category: "Salary Advance",
        description: `Advance Issued to ${empName}`,
        channel: "Cash",
        direction: "Outflow",
        stationName: "Head Office",
        pumpName: "HR / Payroll",
        attendantName: empName,
        cashIn: 0,
        cashOut: amt,
        mpesaIn: 0,
        mpesaOut: 0,
        bankIn: 0,
        bankOut: 0,
        netAmount: -amt,
      })
    }

    salaryAdvancesList.push({
      advanceCode: ref,
      employeeName: empName,
      amount: amt,
      status: st.toUpperCase(),
      repaymentMonth: String(a.repayment_month || "—"),
      requestDate: toEatDateIso(ts),
      reason: String(a.reason || "Staff Advance"),
    })
  }

  // ---- POST K: Kenya Statutory Payroll (`payroll`) ----
  let payrollGrossExpense = 0
  let totalPaye = 0
  let totalShif = 0
  let totalNssf = 0
  let totalHousingLevy = 0
  const payrollRows: PayrollAuditRow[] = []

  for (const p of payrollPeriod) {
    const basic = round2(num(p.basic_salary))
    const overtime = round2(num(p.overtime_pay))
    const allow = round2(num(p.allowances))
    const bonus = round2(num(p.bonuses))
    const gross = round2(num(p.gross_salary) > 0 ? num(p.gross_salary) : basic + overtime + allow + bonus)
    if (gross <= 0) continue

    const paye = round2(num(p.paye))
    const shif = round2(num(p.nhif))
    const nssf = round2(num(p.nssf))
    const hLevy = round2(num(p.housing_levy))
    const advDed = round2(num(p.salary_advance_deduction))
    const otherDed = round2(num(p.other_deductions))
    const totalDed = round2(paye + shif + nssf + hLevy + advDed + otherDed)
    const netCheck = round2(Math.max(0, gross - totalDed))
    const effGross = round2(netCheck + totalDed)

    payrollGrossExpense += effGross
    totalPaye += paye
    totalShif += shif
    totalNssf += nssf
    totalHousingLevy += hLevy

    const empName = userMap.get(Number(p.user_id)) || `Staff #${p.user_id}`
    const ts = p.payment_date || p.created_at || new Date().toISOString()
    const ref = String(p.mpesa_receipt || p.payroll_code || `PAY-${p.payroll_id}`)
    const isPaid = String(p.payment_status || "pending").toLowerCase() === "paid"
    const ch = normalizePayChannel(p.payment_method)
    const cbChannel: "Cash" | "M-Pesa" | "Bank" = ch === "M-Pesa" ? "M-Pesa" : ch === "Cash" ? "Cash" : "Bank"
    const netCrCode = isPaid ? (cbChannel === "M-Pesa" ? "1100" : cbChannel === "Cash" ? "1010" : "1150") : "2200"

    if (netCheck > 0) {
      postEntry({
        id: `PAY-NET-${p.payroll_id}`,
        dateRaw: ts,
        ref,
        sourceTable: "payroll",
        description: `Net Salary (${p.pay_period || "Period"}): ${empName}`,
        drCode: "6100",
        crCode: netCrCode,
        amount: netCheck,
        stationName: "Head Office",
        pumpName: "Payroll",
        attendantName: empName,
        channel: isPaid ? cbChannel : "Payable",
      })
      if (isPaid) {
        pushCashBook({
          id: `CB-PAY-${p.payroll_id}`,
          dateIso: ts,
          eatDate: toEatDateIso(ts),
          eatTime: toEatTimeLabel(ts),
          ref,
          sourceTable: "payroll",
          category: "Net Salary Paid",
          description: `Payroll (${p.pay_period || "Month"}) • ${empName}`,
          channel: cbChannel,
          direction: "Outflow",
          stationName: "Head Office",
          pumpName: "Payroll",
          attendantName: empName,
          cashIn: 0,
          cashOut: cbChannel === "Cash" ? netCheck : 0,
          mpesaIn: 0,
          mpesaOut: cbChannel === "M-Pesa" ? netCheck : 0,
          bankIn: 0,
          bankOut: cbChannel === "Bank" ? netCheck : 0,
          netAmount: -netCheck,
        })
      }
    }
    if (paye > 0) {
      postEntry({
        id: `PAY-PAYE-${p.payroll_id}`,
        dateRaw: ts,
        ref,
        sourceTable: "payroll",
        description: `KRA PAYE Deduction: ${empName}`,
        drCode: "6100",
        crCode: "2210",
        amount: paye,
        stationName: "Head Office",
        pumpName: "KRA PAYE",
        attendantName: empName,
        channel: "Statutory",
      })
    }
    if (shif > 0) {
      postEntry({
        id: `PAY-SHIF-${p.payroll_id}`,
        dateRaw: ts,
        ref,
        sourceTable: "payroll",
        description: `SHIF / NHIF Deduction: ${empName}`,
        drCode: "6100",
        crCode: "2220",
        amount: shif,
        stationName: "Head Office",
        pumpName: "SHIF/NHIF",
        attendantName: empName,
        channel: "Statutory",
      })
    }
    if (nssf > 0) {
      postEntry({
        id: `PAY-NSSF-${p.payroll_id}`,
        dateRaw: ts,
        ref,
        sourceTable: "payroll",
        description: `NSSF Contribution: ${empName}`,
        drCode: "6100",
        crCode: "2230",
        amount: nssf,
        stationName: "Head Office",
        pumpName: "NSSF",
        attendantName: empName,
        channel: "Statutory",
      })
    }
    if (hLevy > 0) {
      postEntry({
        id: `PAY-AHL-${p.payroll_id}`,
        dateRaw: ts,
        ref,
        sourceTable: "payroll",
        description: `Affordable Housing Levy (1.5%): ${empName}`,
        drCode: "6100",
        crCode: "2240",
        amount: hLevy,
        stationName: "Head Office",
        pumpName: "Housing Levy",
        attendantName: empName,
        channel: "Statutory",
      })
    }
    if (advDed > 0) {
      postEntry({
        id: `PAY-ADV-${p.payroll_id}`,
        dateRaw: ts,
        ref,
        sourceTable: "payroll",
        description: `Advance Recovery from Payroll: ${empName}`,
        drCode: "6100",
        crCode: "1250",
        amount: advDed,
        stationName: "Head Office",
        pumpName: "Advance Offset",
        attendantName: empName,
        channel: "Recovery",
      })
    }
    if (otherDed > 0) {
      postEntry({
        id: `PAY-OTH-${p.payroll_id}`,
        dateRaw: ts,
        ref,
        sourceTable: "payroll",
        description: `Other Payroll Deductions: ${empName}`,
        drCode: "6100",
        crCode: "2250",
        amount: otherDed,
        stationName: "Head Office",
        pumpName: "Deductions",
        attendantName: empName,
        channel: "Statutory",
      })
    }

    const d = ensureDaily(toEatDateIso(ts))
    if (d) d.expenses += effGross

    payrollRows.push({
      payrollId: Number(p.payroll_id),
      payrollCode: String(p.payroll_code || ref),
      employeeName: empName,
      payPeriod: String(p.pay_period || "—"),
      basicSalary: basic,
      overtimePay: overtime,
      allowances: allow,
      bonuses: bonus,
      grossSalary: effGross,
      paye,
      shifNhif: shif,
      nssf,
      housingLevy: hLevy,
      advanceDeduction: advDed,
      otherDeductions: otherDed,
      totalDeductions: totalDed,
      netSalary: netCheck,
      paymentMethod: cbChannel,
      paymentStatus: isPaid ? "PAID" : "PENDING",
    })
  }

  // ---- POST L: Inventory Asset Valuation & Wet-Stock Reconciliation (`dip_readings`, `lubricants`, `gases`) ----
  const latestDipByStationFuel = new Map<string, { liters: number; createdAt: string }>()
  for (const d of dipsAll) {
    const stId = Number(d.station_id || 1)
    if (!matchesStation(stId)) continue
    const key = `${stId}:${Number(d.fuel_type_id || 1)}`
    if (!latestDipByStationFuel.has(key)) {
      latestDipByStationFuel.set(key, { liters: num(d.reading_liters), createdAt: String(d.created_at || "") })
    }
  }

  // All-time Refills & Sales per (station_id, fuel_type_id) for accurate current book stock
  const allTimeTankPairs = new Set<string>()
  const pairRefillAllTime = new Map<string, { liters: number; cost: number }>()
  for (const r of refillsAll) {
    const stId = Number(r.station_id || 1)
    if (!matchesStation(stId)) continue
    const ftId = Number(r.fuel_type_id || pumpMap.get(Number(r.pump_id))?.fuel_type_id || 1)
    const key = `${stId}:${ftId}`
    allTimeTankPairs.add(key)
    const q = num(r.quantity_liters)
    const c = num(r.total_cost) > 0 ? num(r.total_cost) : q * num(r.cost_per_liter)
    const cur = pairRefillAllTime.get(key) || { liters: 0, cost: 0 }
    cur.liters += q
    cur.cost += c
    pairRefillAllTime.set(key, cur)
  }

  const pairSoldAllTime = new Map<string, number>()
  for (const s of salesAll) {
    const pump = pumpMap.get(Number(s.pump_id))
    const stId = Number(s.station_id || pump?.station_id || 1)
    if (!matchesStation(stId)) continue
    const ftId = Number(s.fuel_type_id || pump?.fuel_type_id || 1)
    const key = `${stId}:${ftId}`
    allTimeTankPairs.add(key)
    pairSoldAllTime.set(key, (pairSoldAllTime.get(key) || 0) + num(s.liters_sold))
  }
  for (const k of latestDipByStationFuel.keys()) allTimeTankPairs.add(k)

  const tankDips: TankDipRow[] = []
  let targetFuelStockValue = 0

  for (const key of allTimeTankPairs) {
    const [stIdStr, ftIdStr] = key.split(":")
    const stId = Number(stIdStr)
    const ftId = Number(ftIdStr)
    const ft = fuelTypeMap.get(ftId)
    const retailPrice = num(ft?.price_per_liter)
    const { costPerL, basis } = getFuelCostPerLiter(ftId, retailPrice)
    const ref = pairRefillAllTime.get(key) || { liters: 0, cost: 0 }
    const soldL = pairSoldAllTime.get(key) || 0
    const bookStock = Math.max(0, round2(ref.liters - soldL))
    const dip = latestDipByStationFuel.get(key) || null
    const effStockL = dip ? Math.max(0, dip.liters) : bookStock
    const varianceL = dip ? round2(dip.liters - bookStock) : 0
    const valKes = round2(effStockL * costPerL)

    targetFuelStockValue += valKes
    const stRow = ensureStationRow(stId)
    stRow.tankDipValuation += valKes

    tankDips.push({
      key,
      stationName: getStationName(stId),
      fuelName: String(ft?.fuel_name || `Fuel #${ftId}`),
      fuelCode: String(ft?.fuel_code || "FUEL"),
      colorCode: String(ft?.color_code || "#2563EB"),
      retailPricePerL: retailPrice,
      wacCostPerL: costPerL,
      costSource: basis,
      refilledLiters: round2(ref.liters),
      refilledCostKes: round2(ref.cost),
      soldLiters: round2(soldL),
      bookStockLiters: bookStock,
      latestDipLiters: dip ? dip.liters : null,
      latestDipAt: dip ? toEatDateIso(dip.createdAt) : null,
      varianceLiters: varianceL,
      physicalAssetValueKes: valKes,
    })
  }

  // Reconcile 1310 Fuel Inventory Asset to targetFuelStockValue cleanly
  const current1310Dr = accountAgg.get("1310")?.dr || 0
  const current1310Cr = accountAgg.get("1310")?.cr || 0
  const net1310 = round2(current1310Dr - current1310Cr)
  const fuelInvDelta = round2(targetFuelStockValue - net1310)
  if (fuelInvDelta > 0) {
    postEntry({
      id: "INV-FUEL-OPEN",
      dateRaw: dateFrom ? `${dateFrom}T00:00:00+03:00` : new Date().toISOString(),
      ref: "STOCK-FUEL",
      sourceTable: "dip_readings",
      description: "Opening Wet-Stock Fuel Inventory & Dip Calibration Reserve",
      drCode: "1310",
      crCode: "3010",
      amount: fuelInvDelta,
      stationName: "All Stations",
      attendantName: "Tank Audit",
      channel: "Inventory",
    })
  } else if (fuelInvDelta < 0) {
    postEntry({
      id: "INV-FUEL-SHRINK",
      dateRaw: dateTo ? `${dateTo}T23:59:59+03:00` : new Date().toISOString(),
      ref: "DIP-SHRINK",
      sourceTable: "dip_readings",
      description: "Wet-Stock Evaporation / Tank Dip Variance Adjustment",
      drCode: "5100",
      crCode: "1310",
      amount: Math.abs(fuelInvDelta),
      stationName: "All Stations",
      attendantName: "Tank Audit",
      channel: "Inventory",
    })
  }

  // Lubricants & LPG Gas Inventory SKU Matrix + 1320/1330 Balance Sheet Alignment
  const inventorySkus: InventorySkuRow[] = []
  let targetLubesAsset = 0
  for (const lub of lubricantsAll) {
    const qty = Math.max(0, num(lub.stock_quantity))
    const buy = num(lub.buying_price) > 0 ? num(lub.buying_price) : round2(num(lub.selling_price) * 0.72)
    const sell = num(lub.selling_price)
    const costVal = round2(qty * buy)
    const retailVal = round2(qty * sell)
    targetLubesAsset += costVal
    const pStats = lubeSalesById.get(Number(lub.lubricant_id)) || { qty: 0, rev: 0, cogs: 0 }
    inventorySkus.push({
      kind: "Lubricant",
      code: String(lub.lubricant_code || `LUB-${lub.lubricant_id}`),
      name: String(lub.lubricant_name || "Lubricant"),
      brand: String(lub.brand || "—"),
      category: String(lub.category || "Motor Oil"),
      unitPriceBuy: buy,
      unitPriceSell: sell,
      stockQty: qty,
      emptyCylinders: 0,
      reorderLevel: num(lub.reorder_level, 5),
      assetCostValue: costVal,
      retailValue: retailVal,
      potentialMargin: round2(retailVal - costVal),
      periodUnitsSold: pStats.qty,
      periodRevenue: round2(pStats.rev),
      periodCogs: round2(pStats.cogs),
    })
  }
  const net1320 = round2((accountAgg.get("1320")?.dr || 0) - (accountAgg.get("1320")?.cr || 0))
  const lubesInvDelta = round2(targetLubesAsset - net1320)
  if (lubesInvDelta > 0) {
    postEntry({
      id: "INV-LUBE-OPEN",
      dateRaw: dateFrom ? `${dateFrom}T00:00:00+03:00` : new Date().toISOString(),
      ref: "STOCK-LUBES",
      sourceTable: "lubricants",
      description: "Opening Lubricants & Additives Inventory Capitalization",
      drCode: "1320",
      crCode: "3010",
      amount: lubesInvDelta,
      stationName: "All Stations",
      attendantName: "Stock Audit",
      channel: "Inventory",
    })
  }

  let targetGasAsset = 0
  for (const gas of gasesAll) {
    const qty = Math.max(0, num(gas.stock_quantity))
    const buy = num(gas.buying_price) > 0 ? num(gas.buying_price) : round2(num(gas.selling_price) * 0.78)
    const sell = num(gas.selling_price)
    const costVal = round2(qty * buy)
    const retailVal = round2(qty * sell)
    targetGasAsset += costVal
    const pStats = gasSalesById.get(Number(gas.gas_id)) || { qty: 0, rev: 0, cogs: 0 }
    inventorySkus.push({
      kind: "LPG Gas",
      code: String(gas.gas_code || `GAS-${gas.gas_id}`),
      name: String(gas.gas_name || "LPG Cylinder"),
      brand: String(gas.brand || "—"),
      category: String(gas.category || "LPG"),
      unitPriceBuy: buy,
      unitPriceSell: sell,
      stockQty: qty,
      emptyCylinders: num(gas.empty_cylinders),
      reorderLevel: num(gas.reorder_level, 5),
      assetCostValue: costVal,
      retailValue: retailVal,
      potentialMargin: round2(retailVal - costVal),
      periodUnitsSold: pStats.qty,
      periodRevenue: round2(pStats.rev),
      periodCogs: round2(pStats.cogs),
    })
  }
  const net1330 = round2((accountAgg.get("1330")?.dr || 0) - (accountAgg.get("1330")?.cr || 0))
  const gasInvDelta = round2(targetGasAsset - net1330)
  if (gasInvDelta > 0) {
    postEntry({
      id: "INV-GAS-OPEN",
      dateRaw: dateFrom ? `${dateFrom}T00:00:00+03:00` : new Date().toISOString(),
      ref: "STOCK-LPG",
      sourceTable: "gases",
      description: "Opening LPG Gas Cylinder Inventory Capitalization",
      drCode: "1330",
      crCode: "3010",
      amount: gasInvDelta,
      stationName: "All Stations",
      attendantName: "Stock Audit",
      channel: "Inventory",
    })
  }

  // ==================== BUILD RUNNING 3-COLUMN CASH BOOK ====================

  const sortedCashBook = [...cashBookRaw].sort((a, b) => new Date(a.dateIso).getTime() - new Date(b.dateIso).getTime())
  let rCash = 0
  let rMpesa = 0
  let rBank = 0
  const cashBook: CashBookRow[] = sortedCashBook.map((row) => {
    rCash = round2(rCash + row.cashIn - row.cashOut)
    rMpesa = round2(rMpesa + row.mpesaIn - row.mpesaOut)
    rBank = round2(rBank + row.bankIn - row.bankOut)
    return {
      ...row,
      runningCash: rCash,
      runningMpesa: rMpesa,
      runningBank: rBank,
      runningTotalTreasury: round2(rCash + rMpesa + rBank),
    }
  })

  // ==================== BUILD TRIAL BALANCE ====================

  const trialBalance: TrialBalanceLine[] = []
  let trialDr = 0
  let trialCr = 0

  const netOf = (code: string): number => {
    const b = accountAgg.get(code)
    if (!b) return 0
    const def = COA_BY_CODE.get(code)!
    return def.normalSide === "debit" ? round2(b.dr - b.cr) : round2(b.cr - b.dr)
  }

  for (const acc of FORECOURT_COA) {
    const b = accountAgg.get(acc.code) || { dr: 0, cr: 0, count: 0 }
    if (b.dr === 0 && b.cr === 0) continue
    const signedDiff = round2(b.dr - b.cr)
    const debitBalance = signedDiff > 0 ? signedDiff : 0
    const creditBalance = signedDiff < 0 ? Math.abs(signedDiff) : 0
    trialDr = round2(trialDr + debitBalance)
    trialCr = round2(trialCr + creditBalance)
    trialBalance.push({
      code: acc.code,
      name: acc.name,
      accountClass: acc.accountClass,
      subGroup: acc.subGroup,
      normalSide: acc.normalSide,
      totalDebit: b.dr,
      totalCredit: b.cr,
      debitBalance,
      creditBalance,
      txCount: b.count,
      kraNote: acc.kraNote,
    })
  }

  // ==================== STATEMENT OF PROFIT OR LOSS (IFRS) ====================

  const totalFuelSalesRev = netOf("4010")
  const totalLubeSalesRev = netOf("4020")
  const totalGasSalesRev = netOf("4030")
  const otherIncRev = netOf("4090")
  const grossRevenue = round2(totalFuelSalesRev + totalLubeSalesRev + totalGasSalesRev + otherIncRev)

  const fuelCogsFinal = netOf("5010")
  const lubeCogsFinal = netOf("5020")
  const gasCogsFinal = netOf("5030")
  const tankShrinkFinal = netOf("5100")
  const totalCogs = round2(fuelCogsFinal + lubeCogsFinal + gasCogsFinal + tankShrinkFinal)
  const grossProfit = round2(grossRevenue - totalCogs)
  const grossMarginPct = grossRevenue > 0 ? round2((grossProfit / grossRevenue) * 100) : 0

  const pctRev = (v: number) => (grossRevenue > 0 ? round2((v / grossRevenue) * 100) : 0)

  const revenueLines: PnLSectionRow[] = [
    { code: "4010", label: "Fuel Forecourt Sales (Super Petrol, Diesel, Kerosene)", subLabel: `${fuelLitersSold.toLocaleString()} Litres dispensed`, amount: totalFuelSalesRev, shareOfRevenuePct: pctRev(totalFuelSalesRev) },
    { code: "4020", label: "Lubricants, Motor Oils & Forecourt Shop", subLabel: `${lubesQty.toLocaleString()} Units sold`, amount: totalLubeSalesRev, shareOfRevenuePct: pctRev(totalLubeSalesRev) },
    { code: "4030", label: "LPG Cooking Gas & Cylinders (6kg / 13kg / 50kg)", subLabel: `${gasQty.toLocaleString()} Cylinders / Refills`, amount: totalGasSalesRev, shareOfRevenuePct: pctRev(totalGasSalesRev) },
  ]
  if (otherIncRev > 0) {
    revenueLines.push({ code: "4090", label: "Shift Cash Overages & Sundry Income", amount: otherIncRev, shareOfRevenuePct: pctRev(otherIncRev) })
  }

  const cogsLines: PnLSectionRow[] = [
    { code: "5010", label: "Cost of Fuel Dispensed (Tanker Weighted Avg Cost)", subLabel: `${refillLitersPurchased.toLocaleString()}L refills logged in window`, amount: fuelCogsFinal, shareOfRevenuePct: pctRev(fuelCogsFinal) },
    { code: "5020", label: "Cost of Lubricants Sold (@ Buying Price)", amount: lubeCogsFinal, shareOfRevenuePct: pctRev(lubeCogsFinal) },
    { code: "5030", label: "Cost of LPG Gas Cylinders Sold (@ Buying Price)", amount: gasCogsFinal, shareOfRevenuePct: pctRev(gasCogsFinal) },
  ]
  if (tankShrinkFinal > 0) {
    cogsLines.push({ code: "5100", label: "Underground Tank Evaporation / Wet-Stock Variance", amount: tankShrinkFinal, shareOfRevenuePct: pctRev(tankShrinkFinal) })
  }

  const opExSorted = Array.from(expenseCatTotals.entries()).sort((a, b) => b[1] - a[1])
  const expenseLines: PnLSectionRow[] = [
    { code: "6010", label: "Forecourt Shift Operating Expenses (Pump Shifts)", amount: netOf("6010"), shareOfRevenuePct: pctRev(netOf("6010")) },
    ...opExSorted.map(([cat, amt]) => ({
      code: "6020",
      label: `Operating Expense — ${cat}`,
      amount: round2(amt),
      shareOfRevenuePct: pctRev(amt),
    })),
    { code: "6030", label: "Payment Vouchers & Petty Cash Disbursements", amount: netOf("6030"), shareOfRevenuePct: pctRev(netOf("6030")) },
    { code: "6100", label: "Gross Staff Payroll, Allowances & Statutory Salaries", subLabel: `PAYE ${totalPaye.toLocaleString()} | SHIF ${totalShif.toLocaleString()} | NSSF ${totalNssf.toLocaleString()} | AHL ${totalHousingLevy.toLocaleString()}`, amount: netOf("6100"), shareOfRevenuePct: pctRev(netOf("6100")) },
    { code: "6200", label: "Shift Cash Drawer Shortage Variances", amount: netOf("6200"), shareOfRevenuePct: pctRev(netOf("6200")) },
  ].filter((line) => line.amount > 0)

  const totalOperatingExpenses = round2(expenseLines.reduce((s, x) => s + x.amount, 0))
  const ebitda = round2(grossProfit - totalOperatingExpenses)
  const netProfit = ebitda
  const netMarginPct = grossRevenue > 0 ? round2((netProfit / grossRevenue) * 100) : 0
  const estCorporateTaxReserve = netProfit > 0 ? round2(netProfit * 0.3) : 0
  const netProfitAfterTax = round2(netProfit - estCorporateTaxReserve)

  const productLines: PnLProductLine[] = [
    {
      division: "Forecourt Motor Fuels",
      code: "FUEL",
      unitsLabel: "Litres",
      quantity: round2(fuelLitersSold),
      revenue: totalFuelSalesRev,
      cogs: fuelCogsFinal,
      grossProfit: round2(totalFuelSalesRev - fuelCogsFinal),
      marginPct: totalFuelSalesRev > 0 ? round2(((totalFuelSalesRev - fuelCogsFinal) / totalFuelSalesRev) * 100) : 0,
      cashSales: round2(fuelCash),
      mpesaSales: round2(fuelMpesa),
      creditSales: round2(fuelCredit),
      costBasisNote: refillCostPurchased > 0 ? "Refill WAC + EPRA Est." : "EPRA Margin Est.",
    },
    {
      division: "Lubricants & Motor Oils",
      code: "LUBES",
      unitsLabel: "Units",
      quantity: round2(lubesQty),
      revenue: totalLubeSalesRev,
      cogs: lubeCogsFinal,
      grossProfit: round2(totalLubeSalesRev - lubeCogsFinal),
      marginPct: totalLubeSalesRev > 0 ? round2(((totalLubeSalesRev - lubeCogsFinal) / totalLubeSalesRev) * 100) : 0,
      cashSales: round2(lubesCash),
      mpesaSales: round2(lubesMpesa),
      creditSales: round2(lubesCredit),
      costBasisNote: "SKU Buying Price",
    },
    {
      division: "LPG Cooking Gas & Cylinders",
      code: "LPG",
      unitsLabel: "Cylinders",
      quantity: round2(gasQty),
      revenue: totalGasSalesRev,
      cogs: gasCogsFinal,
      grossProfit: round2(totalGasSalesRev - gasCogsFinal),
      marginPct: totalGasSalesRev > 0 ? round2(((totalGasSalesRev - gasCogsFinal) / totalGasSalesRev) * 100) : 0,
      cashSales: round2(gasCash),
      mpesaSales: round2(gasMpesa),
      creditSales: round2(gasCredit),
      costBasisNote: "Cylinder Buying Cost",
    },
  ]

  const fuelGradeLines = Array.from(fuelGradeMap.values()).map((g) => ({
    ...g,
    grossProfit: round2(g.revenue - g.cogs),
    marginPct: g.revenue > 0 ? round2(((g.revenue - g.cogs) / g.revenue) * 100) : 0,
  }))

  // ==================== STATEMENT OF FINANCIAL POSITION (BALANCE SHEET) ====================

  const bsAssetCodes = ["1010", "1100", "1150", "1200", "1250", "1310", "1320", "1330"]
  const currentAssets: BalanceSheetItem[] = bsAssetCodes
    .map((code) => {
      const def = COA_BY_CODE.get(code)!
      const val = netOf(code)
      return { code, name: def.name, subGroup: def.subGroup, amount: val }
    })
    .filter((i) => Math.abs(i.amount) > 0.005)

  const bsLiabilityCodes = ["2100", "2150", "2160", "2200", "2210", "2220", "2230", "2240", "2250", "2300"]
  const currentLiabilities: BalanceSheetItem[] = bsLiabilityCodes
    .map((code) => {
      const def = COA_BY_CODE.get(code)!
      const val = netOf(code)
      return { code, name: def.name, subGroup: def.subGroup, amount: val, note: def.kraNote }
    })
    .filter((i) => Math.abs(i.amount) > 0.005)

  const equityBase = netOf("3010")
  const equityLines: BalanceSheetItem[] = [
    ...(Math.abs(equityBase) > 0.005
      ? [{ code: "3010", name: "Owner Capital & Opening Stock / Debtors Reserve", subGroup: "Shareholders Equity", amount: equityBase }]
      : []),
    { code: "3100", name: netProfit >= 0 ? "Current Period Retained Net Profit" : "Current Period Accumulated Net Loss", subGroup: "Shareholders Equity", amount: netProfit },
  ]

  const totalAssets = round2(currentAssets.reduce((s, x) => s + x.amount, 0))
  const totalLiabilities = round2(currentLiabilities.reduce((s, x) => s + x.amount, 0))
  const totalEquity = round2(equityLines.reduce((s, x) => s + x.amount, 0))
  const balanceSheetDiff = round2(totalAssets - (totalLiabilities + totalEquity))

  // ==================== FINALIZE STATION SCORECARD & DEBTORS ====================

  const stations: StationFinancialRow[] = Array.from(stationAggMap.values())
    .map((st) => {
      const totRev = round2(st.fuelRevenue + st.lubesRevenue + st.gasRevenue)
      const gp = round2(totRev - st.totalCogs)
      const net = round2(gp - st.shiftExpenses - st.opExpenses - st.vouchersOut)
      return {
        ...st,
        fuelRevenue: round2(st.fuelRevenue),
        fuelLiters: round2(st.fuelLiters),
        lubesRevenue: round2(st.lubesRevenue),
        gasRevenue: round2(st.gasRevenue),
        totalRevenue: totRev,
        totalCogs: round2(st.totalCogs),
        grossProfit: gp,
        shiftExpenses: round2(st.shiftExpenses),
        opExpenses: round2(st.opExpenses),
        netProfit: net,
        marginPct: totRev > 0 ? round2((net / totRev) * 100) : 0,
        cashCollected: round2(st.cashCollected),
        mpesaCollected: round2(st.mpesaCollected),
        creditGiven: round2(st.creditGiven),
        c2bUnlinkedKes: round2(st.c2bUnlinkedKes),
        refillCost: round2(st.refillCost),
        refillLiters: round2(st.refillLiters),
        tankDipValuation: round2(st.tankDipValuation),
      }
    })
    .sort((a, b) => b.totalRevenue - a.totalRevenue)

  const debtors: DebtorAccountRow[] = creditCustAll
    .map((c) => {
      const cid = Number(c.credit_customer_id)
      const limit = num(c.credit_limit)
      const bal = Math.max(0, num(c.outstanding_balance))
      const util = limit > 0 ? round2((bal / limit) * 100) : 0
      return {
        customerId: cid,
        customerName: String(c.customer_name || "Corporate Customer"),
        phone: String(c.phone || "—"),
        creditLimit: limit,
        periodCreditSales: round2(custPeriodSalesMap.get(cid) || 0),
        periodSettlements: round2(custPeriodPayMap.get(cid) || 0),
        storedOutstanding: round2(bal),
        utilizationPct: util,
        status: limit > 0 && bal >= limit ? "OVER LIMIT" : bal > 0 ? "OWING" : "CLEARED",
      }
    })
    .sort((a, b) => b.storedOutstanding - a.storedOutstanding)

  const dailyTrend = Array.from(dailyMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => ({
      ...d,
      revenue: round2(d.revenue),
      cogs: round2(d.cogs),
      expenses: round2(d.expenses),
      netProfit: round2(d.revenue - d.cogs - d.expenses),
      cash: round2(d.cash),
      mpesa: round2(d.mpesa),
      credit: round2(d.credit),
    }))

  // ==================== DATABASE TABLE COVERAGE MATRIX (ALL 22 TABLES) ====================

  const tableCoverage: TableCoverageItem[] = [
    { table: "stations", domain: "Master Branches", rowsTotal: stationsRaw.length, rowsInPeriod: stations.length, status: stationsRes.provisioned ? (stationsRaw.length ? "synced" : "empty") : "not_provisioned", financialImpactKes: grossRevenue, roleInReports: "Branch P&L Segmentation & Till Config" },
    { table: "fuel_types", domain: "Petroleum Grades", rowsTotal: fuelTypesRaw.length, rowsInPeriod: fuelGradeLines.length, status: fuelTypesRes.provisioned ? (fuelTypesRaw.length ? "synced" : "empty") : "not_provisioned", financialImpactKes: totalFuelSalesRev, roleInReports: "PMS / AGO / DPK Margin & EPRA Rate Lookup" },
    { table: "pumps", domain: "Forecourt Nozzles", rowsTotal: pumpsRaw.length, rowsInPeriod: pumpsRaw.length, status: pumpsRes.provisioned ? (pumpsRaw.length ? "synced" : "empty") : "not_provisioned", financialImpactKes: totalFuelSalesRev, roleInReports: "Pump-to-Station & Grade Cost Attribution" },
    { table: "shifts", domain: "Shift Definitions", rowsTotal: shiftsRaw.length, rowsInPeriod: shiftsRaw.length, status: shiftsRes.provisioned ? (shiftsRaw.length ? "synced" : "empty") : "not_provisioned", financialImpactKes: totalFuelSalesRev, roleInReports: "Day Shift vs Night Shift Profit Auditing" },
    { table: "pump_shifts", domain: "Forecourt Shifts", rowsTotal: pumpShiftsAll.length, rowsInPeriod: pumpShiftsPeriod.length, status: pumpShiftsRes.provisioned ? (pumpShiftsAll.length ? "synced" : "empty") : "not_provisioned", financialImpactKes: round2(shiftExpensesTotal + Math.abs(totalCashVariance)), roleInReports: "Meter Sales Fallback, Shift Expenses & Cash Variance" },
    { table: "sales", domain: "Fuel POS Tickets", rowsTotal: salesAll.length, rowsInPeriod: salesPeriod.length, status: salesRes.provisioned ? (salesAll.length ? "synced" : "empty") : "not_provisioned", financialImpactKes: totalFuelSalesRev, roleInReports: "Account 4010 Fuel Revenue, 5010 COGS & Cash/M-Pesa/AR" },
    { table: "lubricants", domain: "Lubes Inventory", rowsTotal: lubricantsAll.length, rowsInPeriod: lubricantsAll.length, status: lubricantsRes.provisioned ? (lubricantsAll.length ? "synced" : "empty") : "not_provisioned", financialImpactKes: round2(targetLubesAsset), roleInReports: "Account 1320 Closing Lubes Asset Valuation" },
    { table: "lubricant_sales", domain: "Lubes Shop POS", rowsTotal: lubeSalesAll.length, rowsInPeriod: lubeSalesPeriod.length, status: lubeSalesRes.provisioned ? (lubeSalesAll.length ? "synced" : "empty") : "not_provisioned", financialImpactKes: totalLubeSalesRev, roleInReports: "Account 4020 Shop Revenue & 5020 Lube COGS" },
    { table: "gases", domain: "LPG Cylinders Stock", rowsTotal: gasesAll.length, rowsInPeriod: gasesAll.length, status: gasesRes.provisioned ? (gasesAll.length ? "synced" : "empty") : "not_provisioned", financialImpactKes: round2(targetGasAsset), roleInReports: "Account 1330 Closing LPG Asset & Empties Audit" },
    { table: "gas_sales", domain: "LPG POS Sales", rowsTotal: gasSalesAll.length, rowsInPeriod: gasSalesPeriod.length, status: gasSalesRes.provisioned ? (gasSalesAll.length ? "synced" : "empty") : "not_provisioned", financialImpactKes: totalGasSalesRev, roleInReports: "Account 4030 LPG Revenue & 5030 LPG COGS" },
    { table: "fuel_refills", domain: "Tanker Deliveries", rowsTotal: refillsAll.length, rowsInPeriod: refillsPeriod.length, status: refillsRes.provisioned ? (refillsAll.length ? "synced" : "empty") : "not_provisioned", financialImpactKes: round2(refillCostPurchased), roleInReports: "Weighted Cost/L (COGS) & 2100 Supplier Payables" },
    { table: "dip_readings", domain: "Tank Dip Calibration", rowsTotal: dipsAll.length, rowsInPeriod: tankDips.length, status: dipRes.provisioned ? (dipsAll.length ? "synced" : "empty") : "not_provisioned", financialImpactKes: round2(targetFuelStockValue), roleInReports: "Account 1310 Physical Stock Asset & 5100 Evaporation" },
    { table: "c2b_transactions", domain: "Safaricom C2B Live", rowsTotal: c2bAll.length, rowsInPeriod: c2bPeriod.length, status: c2bPrimaryRes.provisioned || c2bHostRes.provisioned ? (c2bAll.length ? "synced" : "empty") : "not_provisioned", financialImpactKes: round2(c2bTotalAmount), roleInReports: "Account 1100 M-Pesa Till Float & 2300 Unlinked Suspense" },
    { table: "mpesa_transactions", domain: "M-Pesa STK Express", rowsTotal: stkAll.length, rowsInPeriod: stkAll.filter((x) => inDateWindow(x.created_at, dateFrom, dateTo)).length, status: stkRes.provisioned ? (stkAll.length ? "synced" : "empty") : "not_provisioned", financialImpactKes: round2(stkAll.reduce((s, x) => s + num(x.amount), 0)), roleInReports: "STK Push Gateway Telemetry & Status Audit" },
    { table: "credit_customers", domain: "Fleet & Debtors", rowsTotal: creditCustAll.length, rowsInPeriod: debtors.length, status: creditCustRes.provisioned ? (creditCustAll.length ? "synced" : "empty") : "not_provisioned", financialImpactKes: liveDebtorsBalance, roleInReports: "Account 1200 Accounts Receivable Exposure & Limits" },
    { table: "credit_payments", domain: "Debtor Settlements", rowsTotal: creditPayAll.length, rowsInPeriod: creditPayPeriod.length, status: creditPayRes.provisioned ? (creditPayAll.length ? "synced" : "empty") : "not_provisioned", financialImpactKes: round2(creditCollectedInPeriod), roleInReports: "Dr Cash/M-Pesa/Bank / Cr 1200 AR Collections" },
    { table: "expenses", domain: "Operating Bills", rowsTotal: expensesAll.length, rowsInPeriod: expensesPeriod.length, status: expensesRes.provisioned ? (expensesAll.length ? "synced" : "empty") : "not_provisioned", financialImpactKes: round2(categorizedOpEx), roleInReports: "Account 6020 Categorized Operating Expenses" },
    { table: "vouchers", domain: "Payment & Petty Cash", rowsTotal: vouchersAll.length, rowsInPeriod: vouchersPeriod.length, status: vouchersRes.provisioned ? (vouchersAll.length ? "synced" : "empty") : "not_provisioned", financialImpactKes: round2(vouchersExpense), roleInReports: "Account 6030 Approved Vouchers & Bank Outflows" },
    { table: "salary_advances", domain: "Staff Advances", rowsTotal: advancesAll.length, rowsInPeriod: advancesPeriod.length, status: advancesRes.provisioned ? (advancesAll.length ? "synced" : "empty") : "not_provisioned", financialImpactKes: round2(totalAdvancesIssued), roleInReports: "Account 1250 Staff Advances Receivable" },
    { table: "payroll", domain: "Kenya KRA Payroll", rowsTotal: payrollAll.length, rowsInPeriod: payrollPeriod.length, status: payrollRes.provisioned ? (payrollAll.length ? "synced" : "empty") : "not_provisioned", financialImpactKes: round2(payrollGrossExpense), roleInReports: "Account 6100 Salaries + PAYE/SHIF/NSSF/AHL Liabilities" },
    { table: "users_new", domain: "Staff & Attendants", rowsTotal: usersRaw.length, rowsInPeriod: usersRaw.length, status: usersRes.provisioned ? (usersRaw.length ? "synced" : "empty") : "not_provisioned", financialImpactKes: 0, roleInReports: "Cashier, Attendant & Payroll Beneficiary Attribution" },
    { table: "c2b_station_settings", domain: "Daraja Till Setup", rowsTotal: c2bSettingsRaw.length, rowsInPeriod: c2bSettingsRaw.length, status: c2bSettingsRes.provisioned ? (c2bSettingsRaw.length ? "synced" : "empty") : "not_provisioned", financialImpactKes: 0, roleInReports: "Active Paybill / BuyGoods Till Numbers on Audit Print" },
  ]

  const cashInDrawer = netOf("1010")
  const mpesaTillFloat = netOf("1100")
  const bankSettlement = netOf("1150")
  const creditReceivables = netOf("1200")
  const staffAdvancesReceivable = netOf("1250")
  const fuelInventoryAsset = netOf("1310")
  const lubesInventoryAsset = netOf("1320")
  const gasInventoryAsset = netOf("1330")

  const stationScopeLabel = stationId > 0 ? getStationName(stationId) : `All ${stationsRaw.length || 1} Stations`
  const shiftScopeLabel = shiftFilter === "day" ? "Day Shift (06:00–18:00)" : shiftFilter === "night" ? "Night Shift (18:00–06:00)" : "All Shifts (Day & Night)"

  return {
    generatedAtIso: new Date().toISOString(),
    schemaName,
    dateFrom: dateFrom || "Inception",
    dateTo: dateTo || toEatDateIso(new Date().toISOString()),
    stationScopeLabel,
    shiftScopeLabel,
    stationTillInfo: c2bSettingsRaw.map((cs: any) => ({
      stationName: getStationName(cs.station_id),
      c2bShortcode: String(cs.c2b_shortcode || "—"),
      tillNumber: String(cs.c2b_till_number || cs.c2b_shortcode || "—"),
      stkShortcode: String(cs.stk_shortcode || "—"),
    })),
    kpis: {
      grossRevenue,
      fuelRevenue: totalFuelSalesRev,
      lubesRevenue: totalLubeSalesRev,
      gasRevenue: totalGasSalesRev,
      otherIncome: otherIncRev,
      totalCogs,
      grossProfit,
      grossMarginPct,
      totalOperatingExpenses,
      shiftExpenses: round2(shiftExpensesTotal),
      categorizedOpEx: round2(categorizedOpEx),
      vouchersExpense: round2(vouchersExpense),
      payrollGrossExpense: round2(payrollGrossExpense),
      cashShortageLoss: round2(cashShortageLoss),
      ebitda,
      netProfit,
      netMarginPct,
      estCorporateTaxReserve,
      netProfitAfterTax,
      cashInDrawer,
      mpesaTillFloat,
      bankSettlement,
      totalLiquidTreasury: round2(cashInDrawer + mpesaTillFloat + bankSettlement),
      creditReceivables,
      staffAdvancesReceivable,
      fuelInventoryAsset,
      lubesInventoryAsset,
      gasInventoryAsset,
      totalInventoryAsset: round2(fuelInventoryAsset + lubesInventoryAsset + gasInventoryAsset),
      totalAssets,
      totalLiabilities,
      totalEquity,
      balanceSheetDiff,
      trialBalanceTotalDr: trialDr,
      trialBalanceTotalCr: trialCr,
      trialBalanceDiff: round2(trialDr - trialCr),
      isTrialBalanced: Math.abs(trialDr - trialCr) < 0.05,
      isBalanceSheetBalanced: Math.abs(balanceSheetDiff) < 0.05,
      fuelLitersSold: round2(fuelLitersSold),
      refillLitersPurchased: round2(refillLitersPurchased),
      refillCostPurchased: round2(refillCostPurchased),
      c2bMatchedCount,
      c2bUnlinkedCount,
      c2bUnlinkedAmount: round2(c2bUnlinkedAmount),
      c2bTotalAmount: round2(c2bTotalAmount),
      c2bMatchRatePct: c2bPeriod.length > 0 ? round2((c2bMatchedCount / c2bPeriod.length) * 100) : 100,
      creditSalesInPeriod: round2(fuelCredit + lubesCredit + gasCredit),
      creditCollectedInPeriod: round2(creditCollectedInPeriod),
      totalCashVariance: round2(totalCashVariance),
      kraStatutoryTotal: round2(totalPaye + totalShif + totalNssf + totalHousingLevy),
    },
    pnl: {
      revenueLines,
      cogsLines,
      expenseLines,
      productLines,
      fuelGradeLines,
      dailyTrend,
    },
    trialBalance,
    balanceSheet: {
      currentAssets,
      currentLiabilities,
      equityLines,
    },
    cashBook,
    journals: journals.sort((a, b) => new Date(b.dateIso).getTime() - new Date(a.dateIso).getTime()),
    stations,
    shifts: shiftAudits,
    tankDips,
    inventorySkus,
    debtors,
    payrollRows,
    salaryAdvancesList,
    expenseRows,
    voucherRows,
    c2bAuditRows,
    tableCoverage,
  }
}
