// ==================== CREDIT SALES, COLLECTIONS & STATEMENT ENGINE ====================

export interface CreditSaleRaw {
  sale_id: number
  sale_id_no: string
  amount: number
  total_amount: number | null
  customer_mobile_no: string | null
  transaction_status: string
  payment_method: string | null
  mpesa_receipt_number?: string | null
  checkout_request_id?: string | null
  liters_sold: number | null
  price_per_liter: number | null
  fuel_type_id: number | null
  created_at: string
  sale_time: string | null
  pump_id: number
  pump_shift_id?: number | null
  attendant_id: number
  station_id: number
}

export interface CreditCustomerRow {
  credit_customer_id: number
  customer_name: string
  phone: string | null
  email: string | null
  address: string | null
  credit_limit: number
  outstanding_balance: number
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface CreditPaymentRow {
  credit_payment_id: number
  credit_customer_id: number
  amount: number
  payment_method: string
  reference_number: string | null
  notes: string | null
  received_by: string | null
  created_at: string
}

export interface StationMeta {
  station_id: number
  station_name: string
  station_code?: string | null
  physical_address?: string | null
  city?: string | null
  county?: string | null
  station_phone?: string | null
  mpesa_till_number?: string | null
  mpesa_shortcode?: string | null
}

export interface PumpMeta {
  pump_id: number
  pump_name: string
  station_id?: number | null
  fuel_type_id?: number | null
}

export interface FuelTypeMeta {
  fuel_type_id: number
  fuel_name: string
  color_code?: string
  price_per_liter?: number
}

export interface UserMeta {
  user_id: number
  full_name: string
}

export interface EnrichedCreditSale {
  raw: CreditSaleRaw
  receiptNo: string
  saleDateIso: string
  stationName: string
  stationMeta: StationMeta | null
  pumpName: string
  fuelName: string
  fuelColor: string
  attendantName: string
  exactRate: number
  litersSold: number
  amountKes: number
  isCreditSale: boolean
  paymentMethod: string
  mpesaCode: string | null
  paidNowKes: number
  upfrontMethod: string | null
  todayDebtKes: number
  matchedCustomer: CreditCustomerRow | null
  displayCustomerName: string
  displayPhone: string
  isRegisteredAccount: boolean
}

export type AccountHealthTier = "overpaid" | "cleared" | "active" | "near_limit" | "over_limit"

export interface EnrichedCreditAccount {
  customer: CreditCustomerRow
  totalCreditSalesKes: number
  totalLiters: number
  salesCount: number
  totalPaidKes: number
  paymentsCount: number
  lastSaleAt: string | null
  lastPaymentAt: string | null
  daysSinceLastPayment: number | null
  netComputedBalance: number
  /** Signed balance: >0 = Customer Owes Business (Debt), 0 = Settled, <0 = Customer Prepayment / Overpayment */
  effectiveBalance: number
  dbStoredBalance: number
  syncDeltaKes: number
  isOutOfSync: boolean
  utilizationPct: number
  healthTier: AccountHealthTier
}

export interface UnregisteredDebtorSummary {
  key: string
  name: string
  totalAmountKes: number
  totalLiters: number
  txCount: number
  lastSaleAt: string
}

export interface StatementLineItem {
  id: string
  dateIso: string
  refNo: string
  entryType: "debit" | "credit"
  title: string
  subtitle: string
  metaBadges: string[]
  debitAmount: number
  creditAmount: number
  runningBalance: number
}

export interface DailyCreditFlowPoint {
  dateKey: string
  label: string
  creditIssuedKes: number
  paymentsCollectedKes: number
  litersOnCredit: number
  txCount: number
  paymentCount: number
}

export const PAYMENT_METHOD_META: Record<
  string,
  { label: string; short: string; badgeCls: string; dotCls: string }
> = {
  mpesa: {
    label: "M-Pesa",
    short: "M-PESA",
    badgeCls: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dotCls: "bg-emerald-500",
  },
  cash: {
    label: "Cash",
    short: "CASH",
    badgeCls: "bg-amber-50 text-amber-800 border-amber-200",
    dotCls: "bg-amber-500",
  },
  bank: {
    label: "Bank / EFT",
    short: "BANK EFT",
    badgeCls: "bg-blue-50 text-blue-700 border-blue-200",
    dotCls: "bg-blue-500",
  },
  cheque: {
    label: "Cheque",
    short: "CHEQUE",
    badgeCls: "bg-purple-50 text-purple-700 border-purple-200",
    dotCls: "bg-purple-500",
  },
}

/**
 * Match a credit POS sale record to a registered credit customer by phone digits or name.
 */
export function matchSaleToCustomer(
  sale: CreditSaleRaw,
  customers: CreditCustomerRow[]
): CreditCustomerRow | null {
  const raw = (sale.customer_mobile_no || "").trim()
  if (!raw) return null

  const rawLower = raw.toLowerCase()
  const byName = customers.find((c) => c.customer_name.trim().toLowerCase() === rawLower)
  if (byName) return byName

  const cleaned = raw.replace(/\D/g, "")
  if (cleaned.length >= 6) {
    const byPhone = customers.find((c) => {
      const p = (c.phone || "").replace(/\D/g, "")
      return p.length >= 6 && (p === cleaned || cleaned.endsWith(p) || p.endsWith(cleaned))
    })
    if (byPhone) return byPhone
  }

  return null
}

/**
 * Enrich POS credit & customer counter sale records with station, pump, fuel grade, tender, upfront payment & matched customer.
 */
export function enrichCreditSales(params: {
  sales: CreditSaleRaw[]
  customers: CreditCustomerRow[]
  stations: StationMeta[]
  pumps: PumpMeta[]
  fuelTypes: FuelTypeMeta[]
  users: UserMeta[]
  payments?: CreditPaymentRow[]
}): EnrichedCreditSale[] {
  const { sales, customers, stations, pumps, fuelTypes, users, payments = [] } = params
  const stMap = new Map(stations.map((s) => [s.station_id, s]))
  const pmpMap = new Map(pumps.map((p) => [p.pump_id, p]))
  const ftMap = new Map(fuelTypes.map((f) => [f.fuel_type_id, f]))
  const uMap = new Map(users.map((u) => [u.user_id, u]))

  return sales.map((sale) => {
    const station = stMap.get(sale.station_id) || null
    const pump = pmpMap.get(sale.pump_id)
    const ftId = sale.fuel_type_id ?? pump?.fuel_type_id ?? null
    const fuel = ftId ? ftMap.get(ftId) : undefined
    const attendant = uMap.get(sale.attendant_id)
    const customer = matchSaleToCustomer(sale, customers)

    const receiptNo = sale.sale_id_no || `RCP-${String(sale.sale_id).padStart(5, "0")}`
    const rawMethod = (sale.payment_method || (sale.transaction_status === "CREDIT" ? "credit" : "cash")).toLowerCase()
    const isCreditSale = rawMethod === "credit" || sale.transaction_status === "CREDIT"
    const paymentMethod = isCreditSale
      ? "credit"
      : rawMethod.includes("mpesa") || rawMethod.includes("m-pesa")
      ? "mpesa"
      : rawMethod.includes("card") || rawMethod.includes("visa")
      ? "card"
      : "cash"

    const amountKes = Number(sale.total_amount ?? sale.amount ?? 0)
    const exactRate = Number(sale.price_per_liter || fuel?.price_per_liter || 0)
    const litersSold =
      sale.liters_sold && sale.liters_sold > 0
        ? Number(sale.liters_sold)
        : exactRate > 0 && amountKes > 0
        ? amountKes / exactRate
        : 0

    // Match upfront counter deposit linked via `UPFRONT|<receiptNo>` in credit_payments.notes
    const upfrontTag = `UPFRONT|${receiptNo}`
    const upfrontPays = isCreditSale
      ? payments.filter((p) => (p.notes || "").includes(upfrontTag))
      : []
    const upfrontPaidSum = upfrontPays.reduce((acc, p) => acc + Number(p.amount || 0), 0)
    const primaryUpfront = upfrontPays[0] || null

    const paidNowKes = isCreditSale ? Math.min(amountKes, upfrontPaidSum) : amountKes
    const todayDebtKes = isCreditSale ? Math.max(0, amountKes - paidNowKes) : 0
    const mpesaCode = sale.mpesa_receipt_number || primaryUpfront?.reference_number || null

    return {
      raw: sale,
      receiptNo,
      saleDateIso: sale.sale_time || sale.created_at,
      stationName: station?.station_name || "—",
      stationMeta: station,
      pumpName: pump?.pump_name || `Pump #${sale.pump_id}`,
      fuelName: fuel?.fuel_name || "Fuel",
      fuelColor: fuel?.color_code || "#7c3aed",
      attendantName: attendant?.full_name || "—",
      exactRate,
      litersSold,
      amountKes,
      isCreditSale,
      paymentMethod,
      mpesaCode,
      paidNowKes,
      upfrontMethod: primaryUpfront?.payment_method || null,
      todayDebtKes,
      matchedCustomer: customer,
      displayCustomerName: customer?.customer_name || sale.customer_mobile_no || "Unassigned Debtor",
      displayPhone: customer?.phone || (sale.customer_mobile_no && /\d{6,}/.test(sale.customer_mobile_no) ? sale.customer_mobile_no : "—"),
      isRegisteredAccount: Boolean(customer),
    }
  })
}

/**
 * Build per-customer credit ledger summary, credit limit utilization, and payment aging.
 */
export function buildEnrichedCreditAccounts(
  customers: CreditCustomerRow[],
  enrichedSales: EnrichedCreditSale[],
  payments: CreditPaymentRow[]
): {
  accounts: EnrichedCreditAccount[]
  unregisteredDebtors: UnregisteredDebtorSummary[]
} {
  const accounts: EnrichedCreditAccount[] = customers.map((c) => {
    const cSales = enrichedSales.filter(
      (s) => s.isCreditSale && s.matchedCustomer?.credit_customer_id === c.credit_customer_id
    )
    const cPays = payments
      .filter((p) => p.credit_customer_id === c.credit_customer_id)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())

    const totalCreditSalesKes = cSales.reduce((acc, s) => acc + s.amountKes, 0)
    const totalLiters = cSales.reduce((acc, s) => acc + s.litersSold, 0)
    const totalPaidKes = cPays.reduce((acc, p) => acc + Number(p.amount || 0), 0)
    const lastPaymentAt = cPays[0]?.created_at || null
    const lastSaleAt = cSales[0]?.saleDateIso || null

    const daysSinceLastPayment = lastPaymentAt
      ? Math.max(0, Math.floor((Date.now() - new Date(lastPaymentAt).getTime()) / (1000 * 60 * 60 * 24)))
      : null

    const dbStoredBalance = Number(c.outstanding_balance || 0)
    // Negative dbStoredBalance (< 0) = Customer Prepayment / Overpayment (Business owes customer)
    // Positive dbStoredBalance (> 0) = Customer Owes Business (Receivable / Debt)
    const netComputedBalance = totalCreditSalesKes - totalPaidKes
    const effectiveBalance =
      dbStoredBalance < 0
        ? dbStoredBalance
        : Math.max(dbStoredBalance, Math.max(0, netComputedBalance))
    const syncDeltaKes = dbStoredBalance < 0 ? 0 : Math.max(0, netComputedBalance) - dbStoredBalance
    const isOutOfSync = dbStoredBalance >= 0 && Math.max(0, netComputedBalance) > dbStoredBalance + 0.5
    const limit = Number(c.credit_limit || 0)
    const utilizationPct = limit > 0 && effectiveBalance > 0 ? (effectiveBalance / limit) * 100 : 0

    let healthTier: AccountHealthTier = "active"
    if (effectiveBalance < -0.01) healthTier = "overpaid"
    else if (effectiveBalance <= 0.01) healthTier = "cleared"
    else if (limit > 0 && effectiveBalance > limit) healthTier = "over_limit"
    else if (limit > 0 && utilizationPct >= 80) healthTier = "near_limit"

    return {
      customer: c,
      totalCreditSalesKes,
      totalLiters,
      salesCount: cSales.length,
      totalPaidKes,
      paymentsCount: cPays.length,
      lastSaleAt,
      lastPaymentAt,
      daysSinceLastPayment,
      netComputedBalance,
      effectiveBalance,
      dbStoredBalance,
      syncDeltaKes,
      isOutOfSync,
      utilizationPct,
      healthTier,
    }
  })

  // Unregistered debtors (POS credit sales not linked to any registered credit_customers row)
  const unregMap = new Map<string, UnregisteredDebtorSummary>()
  for (const s of enrichedSales) {
    if (s.matchedCustomer || !s.isCreditSale) continue
    const rawName = (s.raw.customer_mobile_no || "").trim()
    if (!rawName) continue
    const key = rawName.toLowerCase()
    const existing = unregMap.get(key)
    if (!existing) {
      unregMap.set(key, {
        key,
        name: rawName,
        totalAmountKes: s.amountKes,
        totalLiters: s.litersSold,
        txCount: 1,
        lastSaleAt: s.saleDateIso,
      })
    } else {
      existing.totalAmountKes += s.amountKes
      existing.totalLiters += s.litersSold
      existing.txCount += 1
      if (new Date(s.saleDateIso).getTime() > new Date(existing.lastSaleAt).getTime()) {
        existing.lastSaleAt = s.saleDateIso
      }
    }
  }

  return {
    accounts: accounts.sort((a, b) => b.effectiveBalance - a.effectiveBalance),
    unregisteredDebtors: Array.from(unregMap.values()).sort((a, b) => b.totalAmountKes - a.totalAmountKes),
  }
}

/**
 * Construct chronological running-balance Customer Statement combining Credit Fuel Debits and Settlement Payments.
 */
export function buildCustomerStatement(params: {
  customer: CreditCustomerRow
  enrichedSales: EnrichedCreditSale[]
  payments: CreditPaymentRow[]
  fromDate?: string
  toDate?: string
}): {
  lines: StatementLineItem[]
  openingBalance: number
  periodDebits: number
  periodCredits: number
  closingBalance: number
  totalLiters: number
} {
  const { customer, enrichedSales, payments, fromDate, toDate } = params

  const matchedSales = enrichedSales.filter(
    (s) => s.isCreditSale && s.matchedCustomer?.credit_customer_id === customer.credit_customer_id
  )
  const matchedPays = payments.filter((p) => p.credit_customer_id === customer.credit_customer_id)

  type RawEvent = {
    id: string
    dateIso: string
    ms: number
    refNo: string
    entryType: "debit" | "credit"
    title: string
    subtitle: string
    metaBadges: string[]
    liters: number
    amount: number
  }

  const events: RawEvent[] = [
    ...matchedSales.map((s) => ({
      id: `sale-${s.raw.sale_id}`,
      dateIso: s.saleDateIso,
      ms: new Date(s.saleDateIso).getTime(),
      refNo: s.receiptNo,
      entryType: "debit" as const,
      title: `Fuel Credit · ${s.fuelName} (${s.litersSold.toFixed(2)} L)`,
      subtitle: `${s.stationName} · ${s.pumpName} · Attendant: ${s.attendantName}`,
      metaBadges: [s.stationName, s.fuelName],
      liters: s.litersSold,
      amount: s.amountKes,
    })),
    ...matchedPays.map((p) => ({
      id: `pay-${p.credit_payment_id}`,
      dateIso: p.created_at,
      ms: new Date(p.created_at).getTime(),
      refNo: `RCPT-PAY-${String(p.credit_payment_id).padStart(5, "0")}`,
      entryType: "credit" as const,
      title: `Payment Received (${p.payment_method.toUpperCase()})`,
      subtitle: [
        p.reference_number ? `Ref: ${p.reference_number}` : null,
        p.received_by ? `By: ${p.received_by}` : null,
        p.notes || null,
      ]
        .filter(Boolean)
        .join(" · ") || "Account Settlement",
      metaBadges: [p.payment_method.toUpperCase()],
      liters: 0,
      amount: Number(p.amount || 0),
    })),
  ].sort((a, b) => a.ms - b.ms)

  // Compute historical balance before `fromDate` so opening balance stays exact
  let running = 0
  let openingBalance = 0
  const fromMs = fromDate ? new Date(fromDate).getTime() : 0
  const toMs = toDate ? new Date(toDate + "T23:59:59").getTime() : Number.MAX_SAFE_INTEGER

  const lines: StatementLineItem[] = []
  let periodDebits = 0
  let periodCredits = 0
  let totalLiters = 0

  for (const ev of events) {
    if (ev.entryType === "debit") running += ev.amount
    else running -= ev.amount

    if (fromMs > 0 && ev.ms < fromMs) {
      openingBalance = running
      continue
    }
    if (ev.ms > toMs) continue

    if (ev.entryType === "debit") {
      periodDebits += ev.amount
      totalLiters += ev.liters
    } else {
      periodCredits += ev.amount
    }

    lines.push({
      id: ev.id,
      dateIso: ev.dateIso,
      refNo: ev.refNo,
      entryType: ev.entryType,
      title: ev.title,
      subtitle: ev.subtitle,
      metaBadges: ev.metaBadges,
      debitAmount: ev.entryType === "debit" ? ev.amount : 0,
      creditAmount: ev.entryType === "credit" ? ev.amount : 0,
      runningBalance: running,
    })
  }

  // Reconcile opening brought-forward balance / overpayment vs net POS ledger
  const ledgerNet = Math.max(
    0,
    events.reduce((acc, ev) => acc + (ev.entryType === "debit" ? ev.amount : -ev.amount), 0)
  )
  const dbBal = Number(customer.outstanding_balance || 0)
  const closingBalance = dbBal < 0 ? dbBal : Math.max(dbBal, ledgerNet)

  return {
    lines,
    openingBalance,
    periodDebits,
    periodCredits,
    closingBalance,
    totalLiters,
  }
}

/**
 * Aggregate daily Credit Issued vs Credit Payments Collected trend points.
 */
export function buildDailyCreditFlow(
  sales: EnrichedCreditSale[],
  payments: CreditPaymentRow[]
): DailyCreditFlowPoint[] {
  const map = new Map<string, DailyCreditFlowPoint>()

  const getOrInit = (key: string) => {
    let entry = map.get(key)
    if (!entry) {
      const dt = new Date(key + "T00:00:00")
      entry = {
        dateKey: key,
        label: dt.toLocaleDateString("en-KE", { month: "short", day: "numeric" }),
        creditIssuedKes: 0,
        paymentsCollectedKes: 0,
        litersOnCredit: 0,
        txCount: 0,
        paymentCount: 0,
      }
      map.set(key, entry)
    }
    return entry
  }

  for (const s of sales) {
    if (!s.saleDateIso || !s.isCreditSale) continue
    const k = new Date(s.saleDateIso).toISOString().slice(0, 10)
    const pt = getOrInit(k)
    pt.creditIssuedKes += s.amountKes
    pt.litersOnCredit += s.litersSold
    pt.txCount += 1
  }

  for (const p of payments) {
    if (!p.created_at) continue
    const k = new Date(p.created_at).toISOString().slice(0, 10)
    const pt = getOrInit(k)
    pt.paymentsCollectedKes += Number(p.amount || 0)
    pt.paymentCount += 1
  }

  return Array.from(map.values())
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
    .slice(-14)
}
