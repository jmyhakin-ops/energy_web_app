"use client"

export interface C2BTransactionRaw {
  id: number
  mpesa_receipt: string
  phone: string | null
  amount: number
  transaction_time: string | null
  account_reference: string | null
  customer_name: string | null
  is_linked: boolean
  linked_sale_id: number | null
  linked_at: string | null
  linked_by?: number | null
  station_id: number | null
  created_at: string | null
}

export interface C2BStationMeta {
  station_id: number
  station_name: string
  station_code?: string | null
  mpesa_till_number: string | null
}

export interface C2BSaleMeta {
  sale_id: number
  sale_id_no: string
  amount: number
  total_amount: number | null
  liters_sold: number | null
  station_id: number | null
  created_at: string
  transaction_status: string
}

export interface C2BUserMeta {
  user_id: number
  full_name: string
}

export interface EnrichedC2BTransaction {
  raw: C2BTransactionRaw
  id: number
  receipt: string
  customerName: string
  phoneDisplay: string
  isHashedPhone: boolean
  rawPhone: string
  amountKes: number
  stationName: string
  tillNumber: string | null
  accountReference: string
  eventIso: string
  ageLabel: string
  isStaleUnlinked: boolean
  isLinked: boolean
  linkedSaleId: number | null
  linkedSaleReceipt: string | null
  linkedByName: string | null
  linkedAt: string | null
}

export interface DailyC2BFlowPoint {
  dateKey: string
  label: string
  linkedKes: number
  unlinkedKes: number
  totalKes: number
  txCount: number
  linkedCount: number
  unlinkedCount: number
}

export interface StationTillRollup {
  stationId: number | null
  stationName: string
  tillNumber: string | null
  txCount: number
  linkedCount: number
  unlinkedCount: number
  totalKes: number
  linkedRatePct: number
}

export function formatPhoneOrHash(raw?: string | null): { display: string; isHash: boolean } {
  const val = (raw || "").trim()
  if (!val) return { display: "—", isHash: false }
  if (/^[a-f0-9]{48,64}$/i.test(val)) {
    return { display: `MSISDN·${val.slice(-6).toUpperCase()}`, isHash: true }
  }
  return { display: val, isHash: false }
}

export function formatRelativeAge(dateStr: string | null): string {
  if (!dateStr) return "—"
  const diff = Date.now() - new Date(dateStr).getTime()
  if (!Number.isFinite(diff) || diff < 0) return "Just now"
  const mins = Math.floor(diff / 60000)
  const hours = Math.floor(mins / 60)
  const days = Math.floor(hours / 24)
  if (days > 0) return `${days}d ago`
  if (hours > 0) return `${hours}h ago`
  if (mins > 0) return `${mins}m ago`
  return "Just now"
}

/**
 * Enrich raw C2B callback rows with station till numbers, linked POS sale receipts,
 * linking staff names, and smart Daraja SHA-256 MSISDN display formatting.
 */
export function enrichC2BTransactions({
  transactions,
  stations,
  sales,
  users,
}: {
  transactions: C2BTransactionRaw[]
  stations: C2BStationMeta[]
  sales: C2BSaleMeta[]
  users: C2BUserMeta[]
}): EnrichedC2BTransaction[] {
  const stationMap = new Map<number, C2BStationMeta>()
  stations.forEach((s) => stationMap.set(s.station_id, s))

  const saleMap = new Map<number, C2BSaleMeta>()
  sales.forEach((s) => saleMap.set(s.sale_id, s))

  const userMap = new Map<number, string>()
  users.forEach((u) => userMap.set(u.user_id, u.full_name))

  return transactions.map((t) => {
    const st = t.station_id ? stationMap.get(t.station_id) : undefined
    const linkedSale = t.linked_sale_id ? saleMap.get(t.linked_sale_id) : undefined
    const phoneInfo = formatPhoneOrHash(t.phone)
    const eventIso = t.transaction_time || t.created_at || ""
    const isStaleUnlinked =
      !t.is_linked && Boolean(eventIso) && Date.now() - new Date(eventIso).getTime() > 86_400_000

    return {
      raw: t,
      id: t.id,
      receipt: t.mpesa_receipt || `C2B-${t.id}`,
      customerName: (t.customer_name || "").trim() || "Walk-In M-Pesa",
      phoneDisplay: phoneInfo.display,
      isHashedPhone: phoneInfo.isHash,
      rawPhone: t.phone || "",
      amountKes: Number(t.amount || 0),
      stationName: st?.station_name || (t.station_id ? `Station #${t.station_id}` : "Unassigned Till"),
      tillNumber: st?.mpesa_till_number || null,
      accountReference: (t.account_reference || "").trim() || "—",
      eventIso,
      ageLabel: formatRelativeAge(eventIso),
      isStaleUnlinked,
      isLinked: Boolean(t.is_linked),
      linkedSaleId: t.linked_sale_id,
      linkedSaleReceipt: linkedSale?.sale_id_no || (t.linked_sale_id ? `SALE-#${t.linked_sale_id}` : null),
      linkedByName: t.linked_by ? userMap.get(t.linked_by) || `User #${t.linked_by}` : null,
      linkedAt: t.linked_at,
    }
  })
}

/**
 * Build daily C2B trend series (Linked vs Unlinked amount and callback counts).
 */
export function buildDailyC2BFlow(items: EnrichedC2BTransaction[]): DailyC2BFlowPoint[] {
  const map = new Map<string, DailyC2BFlowPoint>()

  for (const item of items) {
    const dk = item.eventIso ? item.eventIso.slice(0, 10) : ""
    if (!dk) continue
    if (!map.has(dk)) {
      const dt = new Date(`${dk}T00:00:00`)
      const label = Number.isNaN(dt.getTime())
        ? dk
        : dt.toLocaleDateString("en-KE", { month: "short", day: "numeric" })
      map.set(dk, {
        dateKey: dk,
        label,
        linkedKes: 0,
        unlinkedKes: 0,
        totalKes: 0,
        txCount: 0,
        linkedCount: 0,
        unlinkedCount: 0,
      })
    }
    const pt = map.get(dk)!
    pt.txCount += 1
    pt.totalKes += item.amountKes
    if (item.isLinked) {
      pt.linkedKes += item.amountKes
      pt.linkedCount += 1
    } else {
      pt.unlinkedKes += item.amountKes
      pt.unlinkedCount += 1
    }
  }

  return Array.from(map.values())
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
    .slice(-18)
}

/**
 * Aggregate C2B performance by Station / M-Pesa Till Number.
 */
export function buildStationTillRollups(items: EnrichedC2BTransaction[]): StationTillRollup[] {
  const map = new Map<string, StationTillRollup>()

  for (const item of items) {
    const key = String(item.raw.station_id ?? "unassigned")
    if (!map.has(key)) {
      map.set(key, {
        stationId: item.raw.station_id,
        stationName: item.stationName,
        tillNumber: item.tillNumber,
        txCount: 0,
        linkedCount: 0,
        unlinkedCount: 0,
        totalKes: 0,
        linkedRatePct: 0,
      })
    }
    const g = map.get(key)!
    g.txCount += 1
    g.totalKes += item.amountKes
    if (item.isLinked) g.linkedCount += 1
    else g.unlinkedCount += 1
  }

  return Array.from(map.values())
    .map((g) => ({
      ...g,
      linkedRatePct: g.txCount > 0 ? Math.round((g.linkedCount / g.txCount) * 100) : 0,
    }))
    .sort((a, b) => b.totalKes - a.totalKes)
}
