"use client"

export interface RptStation {
  station_id: number
  station_name: string
  station_code: string | null
  city: string | null
  is_online: boolean
  mpesa_till_number: string | null
}

export interface RptFuelType {
  fuel_type_id: number
  fuel_name: string
  color_code: string
  price_per_liter: number | null
}

export interface RptUser {
  user_id: number
  full_name: string
}

export interface RptSale {
  sale_id: number
  sale_id_no: string | null
  pump_shift_id: number | null
  pump_id: number | null
  station_id: number | null
  fuel_type_id: number | null
  attendant_id: number | null
  liters_sold: number | null
  amount: number
  total_amount: number | null
  price_per_liter: number | null
  payment_method: string | null
  transaction_status: string
  created_at: string
}

export interface RptShift {
  pump_shift_id: number
  pump_id: number
  station_id: number
  attendant_id: number | null
  opening_reading: number | null
  closing_reading: number | null
  total_liters: number | null
  total_sales: number | null
  cash_sales: number | null
  mpesa_sales: number | null
  credit_sales: number | null
  cash_variance: number | null
  is_closed: boolean
  opening_time: string | null
}

export interface RptRefill {
  refill_id: number
  station_id: number
  fuel_type_id: number
  pump_id: number | null
  quantity_liters: number
  cost_per_liter: number | null
  total_cost: number | null
  delivery_date: string
  created_at: string | null
}

export interface RptExpense {
  expense_id: number
  expense_code: string | null
  category: string | null
  description: string | null
  amount: number
  station_id: number | null
  vendor_name: string | null
  expense_date: string | null
  status: string | null
  created_at: string | null
}

export interface RptCreditCustomer {
  credit_customer_id: number
  customer_name: string
  credit_limit: number | null
  outstanding_balance: number | null
  is_active: boolean
}

export interface RptCreditPayment {
  credit_payment_id: number
  credit_customer_id: number
  amount: number
  payment_method: string
  created_at: string
}

export interface DailyReportPoint {
  dateKey: string
  label: string
  grossSales: number
  mpesaSales: number
  cashSales: number
  creditSales: number
  litersSold: number
  txCount: number
  refillCost: number
  refillLiters: number
  expenses: number
  creditCollected: number
  netOperating: number
}

export interface HourlyTrafficPoint {
  hourLabel: string
  hour: number
  revenue: number
  liters: number
  txCount: number
}

export interface StationScorecardRow {
  stationId: number
  stationName: string
  stationCode: string
  isOnline: boolean
  txCount: number
  litersSold: number
  grossRevenue: number
  mpesaSales: number
  cashSales: number
  creditSales: number
  refillLiters: number
  refillCost: number
  expenses: number
  netContribution: number
  marginPct: number
  sharePct: number
  openShifts: number
  closedShifts: number
  cashVariance: number
}

export interface FuelGradeAnalyticsRow {
  fuelTypeId: number | null
  fuelName: string
  colorCode: string
  unitPrice: number
  txCount: number
  litersSold: number
  refilledLiters: number
  revenue: number
  refillCost: number
  estGrossProfit: number
  marginPct: number
  sharePct: number
}

export interface AttendantRankRow {
  attendantId: number
  attendantName: string
  primaryStation: string
  txCount: number
  shiftsCount: number
  litersSold: number
  totalSales: number
  mpesaSales: number
  cashSales: number
  creditSales: number
  mpesaPct: number
  avgTicket: number
  cashVariance: number
}

export interface PaymentChannelRow {
  channel: string
  color: string
  txCount: number
  liters: number
  amount: number
  sharePct: number
  avgTicket: number
  [key: string]: string | number
}

export interface ExpenseCategoryRow {
  category: string
  count: number
  amount: number
  sharePct: number
  color: string
}

export interface EnrichedExpenseRow {
  id: number
  code: string
  date: string
  category: string
  vendor: string
  description: string
  stationName: string
  status: string
  amount: number
}

export interface RadarStationPoint {
  metric: string
  [stationKey: string]: string | number
}

const EXPENSE_COLORS = ["#f59e0b", "#ef4444", "#8b5cf6", "#06b6d4", "#ec4899", "#6366f1", "#10b981"]

function classifyChannel(sale: RptSale): "mpesa" | "cash" | "credit" | "ignore" {
  const status = (sale.transaction_status || "").toUpperCase()
  const method = (sale.payment_method || "").toLowerCase()
  if (status === "CANCELLED" || status === "FAILED" || status === "PENDING") return "ignore"
  if (status === "CREDIT" || method === "credit") return "credit"
  if (method === "cash") return "cash"
  if (method.includes("mpesa") || method.includes("stk") || method.includes("c2b")) return "mpesa"
  return "cash"
}

function dKey(iso?: string | null): string {
  if (!iso) return ""
  return iso.slice(0, 10)
}

/**
 * Aggregate multi-station sales, refills, expenses, shifts, and credit ledgers
 * into comprehensive executive charts, P&L tables, and audit grids.
 */
export function buildExecutiveReportAnalytics({
  stations,
  fuelTypes,
  users,
  sales,
  shifts,
  refills,
  expenses,
  creditCustomers,
  creditPayments,
  dateFrom,
  dateTo,
  stationIdFilter,
  fuelTypeIdFilter,
}: {
  stations: RptStation[]
  fuelTypes: RptFuelType[]
  users: RptUser[]
  sales: RptSale[]
  shifts: RptShift[]
  refills: RptRefill[]
  expenses: RptExpense[]
  creditCustomers: RptCreditCustomer[]
  creditPayments: RptCreditPayment[]
  dateFrom: string
  dateTo: string
  stationIdFilter: number | null
  fuelTypeIdFilter: number | null
}) {
  const stationMap = new Map<number, RptStation>()
  stations.forEach((s) => stationMap.set(s.station_id, s))

  const fuelMap = new Map<number, RptFuelType>()
  fuelTypes.forEach((f) => fuelMap.set(f.fuel_type_id, f))

  const userMap = new Map<number, string>()
  users.forEach((u) => userMap.set(u.user_id, u.full_name))

  const inDate = (iso?: string | null) => {
    const dk = dKey(iso)
    if (dateFrom && (!dk || dk < dateFrom)) return false
    if (dateTo && (!dk || dk > dateTo)) return false
    return true
  }

  const validSales = sales.filter((s) => {
    if (classifyChannel(s) === "ignore") return false
    if (!inDate(s.created_at)) return false
    if (stationIdFilter !== null && s.station_id !== stationIdFilter) return false
    if (fuelTypeIdFilter !== null && s.fuel_type_id !== fuelTypeIdFilter) return false
    return true
  })

  const filteredRefills = refills.filter((r) => {
    if (!inDate(r.delivery_date || r.created_at)) return false
    if (stationIdFilter !== null && r.station_id !== stationIdFilter) return false
    if (fuelTypeIdFilter !== null && r.fuel_type_id !== fuelTypeIdFilter) return false
    return true
  })

  const filteredExpenses = expenses.filter((ex) => {
    if (!inDate(ex.expense_date || ex.created_at)) return false
    if (stationIdFilter !== null && ex.station_id !== stationIdFilter) return false
    return true
  })

  const filteredShifts = shifts.filter((sh) => {
    if (!inDate(sh.opening_time)) return false
    if (stationIdFilter !== null && sh.station_id !== stationIdFilter) return false
    return true
  })

  const filteredCreditPayments = creditPayments.filter((cp) => inDate(cp.created_at))

  // 1. Daily Executive Trend
  const dailyMap = new Map<string, DailyReportPoint>()
  const ensureDay = (dk: string) => {
    if (!dailyMap.has(dk)) {
      const dt = new Date(`${dk}T00:00:00`)
      const label = Number.isNaN(dt.getTime())
        ? dk
        : dt.toLocaleDateString("en-KE", { day: "numeric", month: "short" })
      dailyMap.set(dk, {
        dateKey: dk,
        label,
        grossSales: 0,
        mpesaSales: 0,
        cashSales: 0,
        creditSales: 0,
        litersSold: 0,
        txCount: 0,
        refillCost: 0,
        refillLiters: 0,
        expenses: 0,
        creditCollected: 0,
        netOperating: 0,
      })
    }
    return dailyMap.get(dk)!
  }

  validSales.forEach((s) => {
    const dk = dKey(s.created_at)
    if (!dk) return
    const pt = ensureDay(dk)
    const amt = Number(s.total_amount ?? s.amount ?? 0)
    const l = Number(s.liters_sold || 0)
    const ch = classifyChannel(s)
    pt.grossSales += amt
    pt.litersSold += l
    pt.txCount += 1
    if (ch === "mpesa") pt.mpesaSales += amt
    else if (ch === "credit") pt.creditSales += amt
    else pt.cashSales += amt
  })

  filteredRefills.forEach((r) => {
    const dk = dKey(r.delivery_date || r.created_at)
    if (!dk) return
    const pt = ensureDay(dk)
    const qty = Number(r.quantity_liters || 0)
    const cost = Number(r.total_cost || (r.cost_per_liter ? r.cost_per_liter * qty : 0))
    pt.refillLiters += qty
    pt.refillCost += cost
  })

  filteredExpenses.forEach((ex) => {
    const dk = dKey(ex.expense_date || ex.created_at)
    if (!dk) return
    ensureDay(dk).expenses += Number(ex.amount || 0)
  })

  filteredCreditPayments.forEach((cp) => {
    const dk = dKey(cp.created_at)
    if (!dk) return
    ensureDay(dk).creditCollected += Number(cp.amount || 0)
  })

  const dailySeriesFull = Array.from(dailyMap.values())
    .map((pt) => ({
      ...pt,
      netOperating: pt.grossSales - pt.refillCost - pt.expenses,
    }))
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey))

  const chartDailySeries = dailySeriesFull.slice(-21)

  // 2. 24-Hour Peak Forecourt Curve
  const hourlyBuckets: HourlyTrafficPoint[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    hourLabel: `${String(hour).padStart(2, "0")}:00`,
    revenue: 0,
    liters: 0,
    txCount: 0,
  }))
  validSales.forEach((s) => {
    const dt = new Date(s.created_at)
    if (!Number.isNaN(dt.getTime())) {
      const h = dt.getHours()
      hourlyBuckets[h].revenue += Number(s.total_amount ?? s.amount ?? 0)
      hourlyBuckets[h].liters += Number(s.liters_sold || 0)
      hourlyBuckets[h].txCount += 1
    }
  })

  // 3. Station Scorecard
  const stTargetList =
    stationIdFilter !== null ? stations.filter((s) => s.station_id === stationIdFilter) : stations

  const grandGrossRevenue = validSales.reduce((s, r) => s + Number(r.total_amount ?? r.amount ?? 0), 0)

  const stationRowsRaw = stTargetList.map((st) => {
    const stSales = validSales.filter((s) => s.station_id === st.station_id)
    const stRefills = filteredRefills.filter((r) => r.station_id === st.station_id)
    const stExpenses = filteredExpenses.filter((e) => e.station_id === st.station_id)
    const stShifts = filteredShifts.filter((sh) => sh.station_id === st.station_id)

    let grossRevenue = 0
    let litersSold = 0
    let mpesaSales = 0
    let cashSales = 0
    let creditSales = 0

    stSales.forEach((s) => {
      const amt = Number(s.total_amount ?? s.amount ?? 0)
      grossRevenue += amt
      litersSold += Number(s.liters_sold || 0)
      const ch = classifyChannel(s)
      if (ch === "mpesa") mpesaSales += amt
      else if (ch === "credit") creditSales += amt
      else cashSales += amt
    })

    const refillLiters = stRefills.reduce((s, r) => s + Number(r.quantity_liters || 0), 0)
    const refillCost = stRefills.reduce(
      (s, r) => s + Number(r.total_cost || (r.cost_per_liter ? r.cost_per_liter * r.quantity_liters : 0)),
      0
    )
    const opex = stExpenses.reduce((s, e) => s + Number(e.amount || 0), 0)
    const netContribution = grossRevenue - refillCost - opex
    const marginPct = grossRevenue > 0 ? (netContribution / grossRevenue) * 100 : 0
    const cashVariance = stShifts.reduce((s, sh) => s + Number(sh.cash_variance || 0), 0)

    return {
      stationId: st.station_id,
      stationName: st.station_name,
      stationCode: st.station_code || `ST-${st.station_id}`,
      isOnline: Boolean(st.is_online),
      txCount: stSales.length,
      litersSold,
      grossRevenue,
      mpesaSales,
      cashSales,
      creditSales,
      refillLiters,
      refillCost,
      expenses: opex,
      netContribution,
      marginPct,
      sharePct: grandGrossRevenue > 0 ? (grossRevenue / grandGrossRevenue) * 100 : 0,
      openShifts: stShifts.filter((sh) => !sh.is_closed).length,
      closedShifts: stShifts.filter((sh) => sh.is_closed).length,
      cashVariance,
    } satisfies StationScorecardRow
  })

  const stationScorecard = stationRowsRaw.sort((a, b) => b.grossRevenue - a.grossRevenue)

  // 4. Fuel Grade Matrix
  const fuelAgg = new Map<string, FuelGradeAnalyticsRow>()
  validSales.forEach((s) => {
    const fid = s.fuel_type_id
    const ft = fid !== null ? fuelMap.get(fid) : undefined
    const k = String(fid ?? "unknown")
    if (!fuelAgg.has(k)) {
      fuelAgg.set(k, {
        fuelTypeId: fid,
        fuelName: ft?.fuel_name || "General Fuel",
        colorCode: ft?.color_code || "#3B82F6",
        unitPrice: Number(ft?.price_per_liter || s.price_per_liter || 0),
        txCount: 0,
        litersSold: 0,
        refilledLiters: 0,
        revenue: 0,
        refillCost: 0,
        estGrossProfit: 0,
        marginPct: 0,
        sharePct: 0,
      })
    }
    const row = fuelAgg.get(k)!
    row.txCount += 1
    row.litersSold += Number(s.liters_sold || 0)
    row.revenue += Number(s.total_amount ?? s.amount ?? 0)
  })

  filteredRefills.forEach((r) => {
    const ft = fuelMap.get(r.fuel_type_id)
    const k = String(r.fuel_type_id)
    if (!fuelAgg.has(k)) {
      fuelAgg.set(k, {
        fuelTypeId: r.fuel_type_id,
        fuelName: ft?.fuel_name || `Fuel #${r.fuel_type_id}`,
        colorCode: ft?.color_code || "#10B981",
        unitPrice: Number(ft?.price_per_liter || 0),
        txCount: 0,
        litersSold: 0,
        refilledLiters: 0,
        revenue: 0,
        refillCost: 0,
        estGrossProfit: 0,
        marginPct: 0,
        sharePct: 0,
      })
    }
    const row = fuelAgg.get(k)!
    const qty = Number(r.quantity_liters || 0)
    row.refilledLiters += qty
    row.refillCost += Number(r.total_cost || (r.cost_per_liter ? r.cost_per_liter * qty : 0))
  })

  const fuelGradeMatrix = Array.from(fuelAgg.values())
    .map((f) => {
      const avgBuy = f.refilledLiters > 0 && f.refillCost > 0 ? f.refillCost / f.refilledLiters : 0
      const estGrossProfit = avgBuy > 0 ? f.revenue - f.litersSold * avgBuy : f.revenue * 0.14
      const marginPct = f.revenue > 0 ? (estGrossProfit / f.revenue) * 100 : 0
      return {
        ...f,
        estGrossProfit,
        marginPct,
        sharePct: grandGrossRevenue > 0 ? (f.revenue / grandGrossRevenue) * 100 : 0,
      }
    })
    .sort((a, b) => b.revenue - a.revenue)

  // 5. Payment Channel Split
  let totalMpesa = 0
  let cntMpesa = 0
  let litMpesa = 0
  let totalCash = 0
  let cntCash = 0
  let litCash = 0
  let totalCredit = 0
  let cntCredit = 0
  let litCredit = 0

  validSales.forEach((s) => {
    const amt = Number(s.total_amount ?? s.amount ?? 0)
    const lit = Number(s.liters_sold || 0)
    const ch = classifyChannel(s)
    if (ch === "mpesa") {
      totalMpesa += amt
      cntMpesa += 1
      litMpesa += lit
    } else if (ch === "credit") {
      totalCredit += amt
      cntCredit += 1
      litCredit += lit
    } else {
      totalCash += amt
      cntCash += 1
      litCash += lit
    }
  })

  const paymentChannels: PaymentChannelRow[] = [
    {
      channel: "M-Pesa STK & C2B",
      color: "#10b981",
      txCount: cntMpesa,
      liters: litMpesa,
      amount: totalMpesa,
      sharePct: grandGrossRevenue > 0 ? (totalMpesa / grandGrossRevenue) * 100 : 0,
      avgTicket: cntMpesa > 0 ? totalMpesa / cntMpesa : 0,
    },
    {
      channel: "Forecourt Cash",
      color: "#f59e0b",
      txCount: cntCash,
      liters: litCash,
      amount: totalCash,
      sharePct: grandGrossRevenue > 0 ? (totalCash / grandGrossRevenue) * 100 : 0,
      avgTicket: cntCash > 0 ? totalCash / cntCash : 0,
    },
    {
      channel: "Fleet Credit",
      color: "#6366f1",
      txCount: cntCredit,
      liters: litCredit,
      amount: totalCredit,
      sharePct: grandGrossRevenue > 0 ? (totalCredit / grandGrossRevenue) * 100 : 0,
      avgTicket: cntCredit > 0 ? totalCredit / cntCredit : 0,
    },
  ].filter((p) => p.amount > 0 || p.txCount > 0)

  // 6. Attendant Performance Leaderboard
  const attAgg = new Map<
    number,
    {
      attendantId: number
      txCount: number
      litersSold: number
      totalSales: number
      mpesaSales: number
      cashSales: number
      creditSales: number
      stationCounts: Map<number, number>
    }
  >()

  validSales.forEach((s) => {
    const aid = s.attendant_id ?? 0
    if (!attAgg.has(aid)) {
      attAgg.set(aid, {
        attendantId: aid,
        txCount: 0,
        litersSold: 0,
        totalSales: 0,
        mpesaSales: 0,
        cashSales: 0,
        creditSales: 0,
        stationCounts: new Map(),
      })
    }
    const a = attAgg.get(aid)!
    const amt = Number(s.total_amount ?? s.amount ?? 0)
    a.txCount += 1
    a.litersSold += Number(s.liters_sold || 0)
    a.totalSales += amt
    const ch = classifyChannel(s)
    if (ch === "mpesa") a.mpesaSales += amt
    else if (ch === "credit") a.creditSales += amt
    else a.cashSales += amt
    if (s.station_id) {
      a.stationCounts.set(s.station_id, (a.stationCounts.get(s.station_id) || 0) + 1)
    }
  })

  const attendantLeaderboard: AttendantRankRow[] = Array.from(attAgg.values())
    .map((a) => {
      let topStationId = 0
      let topCount = 0
      a.stationCounts.forEach((cnt, sid) => {
        if (cnt > topCount) {
          topCount = cnt
          topStationId = sid
        }
      })
      const aShifts = filteredShifts.filter((sh) => (sh.attendant_id ?? 0) === a.attendantId)
      const cashVar = aShifts.reduce((s, sh) => s + Number(sh.cash_variance || 0), 0)
      return {
        attendantId: a.attendantId,
        attendantName:
          a.attendantId === 0
            ? "Unassigned Attendant"
            : userMap.get(a.attendantId) || `Attendant #${a.attendantId}`,
        primaryStation: stationMap.get(topStationId)?.station_name || "Multi-Station",
        txCount: a.txCount,
        shiftsCount: aShifts.length,
        litersSold: a.litersSold,
        totalSales: a.totalSales,
        mpesaSales: a.mpesaSales,
        cashSales: a.cashSales,
        creditSales: a.creditSales,
        mpesaPct: a.totalSales > 0 ? (a.mpesaSales / a.totalSales) * 100 : 0,
        avgTicket: a.txCount > 0 ? a.totalSales / a.txCount : 0,
        cashVariance: cashVar,
      }
    })
    .sort((a, b) => b.totalSales - a.totalSales)

  // 7. Expense Breakdown & Detailed Ledger
  const totalExpensesKes = filteredExpenses.reduce((s, e) => s + Number(e.amount || 0), 0)
  const expCatMap = new Map<string, { count: number; amount: number }>()
  filteredExpenses.forEach((e) => {
    const cat = (e.category || "General").trim()
    const prev = expCatMap.get(cat) || { count: 0, amount: 0 }
    prev.count += 1
    prev.amount += Number(e.amount || 0)
    expCatMap.set(cat, prev)
  })
  const expenseCategories: ExpenseCategoryRow[] = Array.from(expCatMap.entries())
    .map(([category, v], idx) => ({
      category: category.charAt(0).toUpperCase() + category.slice(1),
      count: v.count,
      amount: v.amount,
      sharePct: totalExpensesKes > 0 ? (v.amount / totalExpensesKes) * 100 : 0,
      color: EXPENSE_COLORS[idx % EXPENSE_COLORS.length],
    }))
    .sort((a, b) => b.amount - a.amount)

  const expenseRows: EnrichedExpenseRow[] = filteredExpenses
    .map((e) => ({
      id: e.expense_id,
      code: e.expense_code || `EXP-${e.expense_id}`,
      date: e.expense_date || e.created_at || "",
      category: (e.category || "General").toUpperCase(),
      vendor: e.vendor_name || "Internal",
      description: e.description || "Operational expense",
      stationName: e.station_id ? stationMap.get(e.station_id)?.station_name || `Station #${e.station_id}` : "HQ / All",
      status: (e.status || "recorded").toUpperCase(),
      amount: Number(e.amount || 0),
    }))
    .sort((a, b) => b.date.localeCompare(a.date))

  // 8. Top-3 Stations Radar Comparison (normalized 0-100 across key dimensions)
  const top3Stations = stationScorecard.slice(0, 3)
  const maxStRev = Math.max(1, ...top3Stations.map((s) => s.grossRevenue))
  const maxStLit = Math.max(1, ...top3Stations.map((s) => s.litersSold))
  const maxStTx = Math.max(1, ...top3Stations.map((s) => s.txCount))
  const radarStationSeries: RadarStationPoint[] =
    top3Stations.length > 0
      ? [
          {
            metric: "Revenue",
            ...Object.fromEntries(top3Stations.map((s) => [s.stationName, Math.round((s.grossRevenue / maxStRev) * 100)])),
          },
          {
            metric: "Volume (L)",
            ...Object.fromEntries(top3Stations.map((s) => [s.stationName, Math.round((s.litersSold / maxStLit) * 100)])),
          },
          {
            metric: "M-Pesa %",
            ...Object.fromEntries(
              top3Stations.map((s) => [
                s.stationName,
                s.grossRevenue > 0 ? Math.round((s.mpesaSales / s.grossRevenue) * 100) : 0,
              ])
            ),
          },
          {
            metric: "Tx Activity",
            ...Object.fromEntries(top3Stations.map((s) => [s.stationName, Math.round((s.txCount / maxStTx) * 100)])),
          },
          {
            metric: "Net Margin",
            ...Object.fromEntries(
              top3Stations.map((s) => [s.stationName, Math.max(5, Math.min(100, Math.round(Math.max(0, s.marginPct))))])
            ),
          },
        ]
      : []

  // Totals & KPI Rollups
  const totalLitersSold = validSales.reduce((s, r) => s + Number(r.liters_sold || 0), 0)
  const totalRefillLiters = filteredRefills.reduce((s, r) => s + Number(r.quantity_liters || 0), 0)
  const totalRefillCost = filteredRefills.reduce(
    (s, r) => s + Number(r.total_cost || (r.cost_per_liter ? r.cost_per_liter * r.quantity_liters : 0)),
    0
  )
  const totalCreditCollections = filteredCreditPayments.reduce((s, p) => s + Number(p.amount || 0), 0)
  const totalCreditReceivables = creditCustomers.reduce((s, c) => s + Number(c.outstanding_balance || 0), 0)
  const estNetProfit = grandGrossRevenue - totalRefillCost - totalExpensesKes
  const netMarginPct = grandGrossRevenue > 0 ? (estNetProfit / grandGrossRevenue) * 100 : 0
  const mpesaSharePct = grandGrossRevenue > 0 ? Math.round((totalMpesa / grandGrossRevenue) * 100) : 0
  const avgTicket = validSales.length > 0 ? grandGrossRevenue / validSales.length : 0
  const cashVarianceTotal = filteredShifts.reduce((s, sh) => s + Number(sh.cash_variance || 0), 0)

  const financialBridge = [
    { name: "Gross Sales", amount: Math.round(grandGrossRevenue), fill: "#2563eb" },
    { name: "M-Pesa In", amount: Math.round(totalMpesa), fill: "#10b981" },
    { name: "Credit Coll.", amount: Math.round(totalCreditCollections), fill: "#06b6d4" },
    { name: "Refill Cost", amount: Math.round(totalRefillCost), fill: "#8b5cf6" },
    { name: "OpEx", amount: Math.round(totalExpensesKes), fill: "#f59e0b" },
    { name: "Net Operating", amount: Math.round(Math.max(0, estNetProfit)), fill: "#059669" },
  ]

  return {
    kpis: {
      grossRevenue: grandGrossRevenue,
      totalLitersSold,
      txCount: validSales.length,
      avgTicket,
      totalMpesa,
      mpesaSharePct,
      totalCash,
      totalCredit,
      totalRefillLiters,
      totalRefillCost,
      totalExpensesKes,
      estNetProfit,
      netMarginPct,
      totalCreditCollections,
      totalCreditReceivables,
      closedShiftsCount: filteredShifts.filter((sh) => sh.is_closed).length,
      openShiftsCount: filteredShifts.filter((sh) => !sh.is_closed).length,
      cashVarianceTotal,
      activeStations: stTargetList.length,
    },
    chartDailySeries,
    dailySeriesFull,
    hourlyBuckets,
    stationScorecard,
    fuelGradeMatrix,
    paymentChannels,
    attendantLeaderboard,
    expenseCategories,
    expenseRows,
    radarStationSeries,
    top3Stations,
    financialBridge,
  }
}
