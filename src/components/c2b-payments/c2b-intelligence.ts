"use client"

import { createClient } from "@supabase/supabase-js"

// Dedicated live Safaricom Daraja C2B callback Supabase host (same source as Android APK c2bApi)
const C2B_HOST_URL =
  process.env.NEXT_PUBLIC_C2B_SUPABASE_URL || "https://pxcdaivlvltmdifxietb.supabase.co"
const C2B_HOST_KEY =
  process.env.NEXT_PUBLIC_C2B_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB4Y2RhaXZsdmx0bWRpZnhpZXRiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjU3NDI3NDIsImV4cCI6MjA4MTMxODc0Mn0.s6nv24s6M83gAcW_nSKCBfcXcqJ_7owwqdObPDT7Ky0"

export const c2bHostClient = createClient(C2B_HOST_URL, C2B_HOST_KEY)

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
  sourceHost?: "live_px" | "modp"
}

export interface C2BStationMeta {
  station_id: number
  station_name: string
  station_code?: string | null
  mpesa_till_number: string | null
}

export interface C2BPumpMeta {
  pump_id: number
  pump_name: string
  station_id: number
  fuel_type_id: number | null
  is_active: boolean
}

export interface C2BFuelTypeMeta {
  fuel_type_id: number
  fuel_name: string
  fuel_code?: string | null
  price_per_liter: number
  color_code?: string | null
}

export interface C2BShiftDefMeta {
  shift_id: number
  shift_name: string
}

export interface C2BShiftMeta {
  pump_shift_id: number
  pump_id: number
  station_id: number | null
  attendant_id: number
  shift_id?: number | null
  is_closed: boolean
  opening_time: string
  closing_time: string | null
  mpesa_sales?: number | null
  total_sales?: number | null
  total_liters?: number | null
  handover_notes?: string | null
}

export interface C2BAttendantAssignmentMeta {
  attendant_id: number
  station_id: number
  station_role?: string | null
  is_active: boolean
}

export interface C2BSaleMeta {
  sale_id: number
  sale_id_no: string
  amount: number
  total_amount: number | null
  liters_sold: number | null
  price_per_liter?: number | null
  station_id: number | null
  pump_id?: number | null
  pump_shift_id?: number | null
  attendant_id?: number | null
  fuel_type_id?: number | null
  mpesa_receipt_number?: string | null
  created_at: string
  sale_time?: string | null
  transaction_status: string
}

export interface C2BUserMeta {
  user_id: number
  full_name: string
  role_id?: number | null
  is_active?: boolean
}

export interface C2BCreditCustomerMeta {
  credit_customer_id: number
  customer_name: string
  phone: string | null
  email?: string | null
  outstanding_balance: number
  credit_limit?: number
  is_active: boolean
}

export interface C2BCreditPaymentMeta {
  credit_payment_id: number
  credit_customer_id: number
  amount: number
  payment_method: string
  reference_number: string | null
  notes?: string | null
  received_by?: string | null
  created_at: string
}

export interface C2BLubricantMeta {
  lubricant_id: number
  lubricant_name: string
  lubricant_code?: string | null
  brand?: string | null
  selling_price: number
  stock_quantity: number
  color_code?: string | null
  is_active?: boolean
}

export interface C2BGasMeta {
  gas_id: number
  gas_name: string
  gas_code?: string | null
  brand?: string | null
  weight_kg?: number | null
  sale_type?: string | null
  selling_price: number
  stock_quantity: number
  empty_cylinders?: number
  color_code?: string | null
  is_active?: boolean
}

export interface C2BLubricantSaleMeta {
  sale_id: number
  station_id?: number | null
  lubricant_id: number
  attendant_id?: number | null
  quantity: number
  unit_price: number
  total_amount: number
  payment_method: string
  mpesa_receipt?: string | null
  sale_time?: string | null
  created_at?: string | null
}

export interface C2BGasSaleMeta {
  sale_id: number
  station_id?: number | null
  gas_id: number
  attendant_id?: number | null
  quantity: number
  unit_price: number
  total_amount: number
  payment_method: string
  mpesa_receipt?: string | null
  sale_time?: string | null
  created_at?: string | null
}

export type C2BCategory = "fuel" | "lubes" | "gases"

export interface C2BSplitAllocationDetail {
  category: C2BCategory
  sourceTable: "sales" | "lubricant_sales" | "gas_sales"
  saleId: number
  saleIdNo: string
  stationId: number | null
  stationName: string
  pumpId: number | null
  pumpName: string
  fuelTypeId: number | null
  fuelName: string
  fuelColor: string | null
  itemId?: number | null
  quantityUnits?: number | null
  shiftId: number | null
  shiftWindow: "day" | "night"
  shiftWindowLabel: "Day Shift" | "Night Shift"
  isShiftClosed: boolean
  attendantId: number | null
  attendantName: string
  amountKes: number
  litersSold: number
  pricePerLiter: number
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
  allocatedKes: number
  remainingKes: number
  isPartialSplit: boolean
  stationId: number | null
  stationName: string
  callbackStationName: string | null
  tillNumber: string | null
  accountReference: string
  eventIso: string
  nairobiDateKey: string
  ageLabel: string
  isStaleUnlinked: boolean
  isLinked: boolean
  linkedSaleId: number | null
  linkedSaleReceipt: string | null
  isSplitLink: boolean
  splitAllocations: C2BSplitAllocationDetail[]
  pumpId: number | null
  pumpName: string | null
  fuelName: string | null
  fuelColor: string | null
  litersSold: number | null
  pricePerLiter: number | null
  shiftId: number | null
  shiftWindow: "day" | "night"
  shiftWindowLabel: "Day Shift" | "Night Shift"
  attendantId: number | null
  attendantName: string | null
  linkedByName: string | null
  linkedAt: string | null
  matchedCreditor: C2BCreditCustomerMeta | null
  creditorSettledPayment: C2BCreditPaymentMeta | null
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

export interface AttendantC2BRollup {
  attendantId: number
  attendantName: string
  stationName: string
  txCount: number
  totalKes: number
  totalLiters: number
}

export interface CreateSaleLinkPayload {
  category?: C2BCategory
  stationId: number
  pumpId: number
  shiftOption: number | "NEW_OPEN_SHIFT"
  attendantId: number
  fuelTypeId: number | null
  pricePerLiter: number
  lubricantId?: number | null
  gasId?: number | null
  quantity?: number
  unitPrice?: number
  saleTimeIso?: string
}

export interface SplitAllocationInput {
  id: string
  category: C2BCategory
  stationId: number
  pumpId: number
  shiftOption: number | "NEW_OPEN_SHIFT"
  attendantId: number
  fuelTypeId: number | null
  pricePerLiter: number
  lubricantId?: number | null
  gasId?: number | null
  quantity?: number
  unitPrice?: number
  amountKes: number
  saleTimeIso?: string
}

export function toNairobiDateKey(iso?: string | null): string {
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

export function nairobiDateDaysAgo(days: number): string {
  const dt = new Date(Date.now() - days * 86_400_000)
  return toNairobiDateKey(dt.toISOString())
}

const EAT_OFFSET_MS = 3 * 60 * 60 * 1000

export function isC2BShiftTempClosed(notes?: string | null): boolean {
  return Boolean(notes && notes.includes("[TEMP_CLOSED]") && notes.includes("[/TEMP_CLOSED]"))
}

export function isC2BShiftHandoverLocked(notes?: string | null): boolean {
  return Boolean(notes && notes.includes("[HANDOVER_LOCKED]") && notes.includes("[/HANDOVER_LOCKED]"))
}

/**
 * Convert an ISO timestamp to HTML datetime-local value ("YYYY-MM-DDTHH:mm") in Africa/Nairobi (+03:00).
 */
export function toNairobiDateTimeLocalValue(iso?: string | null): string {
  const ms = iso ? new Date(iso).getTime() : Date.now()
  const safeMs = Number.isFinite(ms) ? ms : Date.now()
  const eat = new Date(safeMs + EAT_OFFSET_MS)
  const y = eat.getUTCFullYear()
  const m = String(eat.getUTCMonth() + 1).padStart(2, "0")
  const d = String(eat.getUTCDate()).padStart(2, "0")
  const hh = String(eat.getUTCHours()).padStart(2, "0")
  const mm = String(eat.getUTCMinutes()).padStart(2, "0")
  return `${y}-${m}-${d}T${hh}:${mm}`
}

/**
 * Parse an HTML datetime-local value ("YYYY-MM-DDTHH:mm" in Africa/Nairobi +03:00) back into UTC ISO string.
 */
export function fromNairobiDateTimeLocalValue(localVal?: string | null): string {
  const clean = (localVal || "").trim()
  if (!clean) return new Date().toISOString()
  const normalized = clean.length === 16 ? `${clean}:00+03:00` : `${clean}+03:00`
  const dt = new Date(normalized)
  return Number.isNaN(dt.getTime()) ? new Date().toISOString() : dt.toISOString()
}

export function isTimeStrictlyInsideShift(
  txnIso: string | null | undefined,
  sh: C2BShiftMeta,
  toleranceMinutes = 0
): boolean {
  if (!txnIso) return false
  const tMs = new Date(txnIso).getTime()
  const openMs = new Date(sh.opening_time).getTime()
  if (!Number.isFinite(tMs) || !Number.isFinite(openMs)) return false
  const closeMs = sh.closing_time ? new Date(sh.closing_time).getTime() : Date.now()
  const safeClose = Number.isFinite(closeMs) ? closeMs : Date.now()
  const tolMs = Math.max(0, toleranceMinutes) * 60_000
  return tMs >= openMs - tolMs && tMs <= safeClose + tolMs
}

export function isTxnMatchingShiftDateOrWindow(
  txnIso: string | null | undefined,
  sh: C2BShiftMeta
): boolean {
  if (!txnIso) return false
  if (isTimeStrictlyInsideShift(txnIso, sh, 2)) return true
  const txnDateKey = toNairobiDateKey(txnIso)
  const openKey = toNairobiDateKey(sh.opening_time)
  const closeKey = sh.closing_time ? toNairobiDateKey(sh.closing_time) : ""
  if (txnDateKey && openKey && txnDateKey === openKey) return true
  if (txnDateKey && closeKey && txnDateKey === closeKey) {
    const tMs = new Date(txnIso).getTime()
    const closeMs = new Date(sh.closing_time!).getTime()
    if (Number.isFinite(tMs) && Number.isFinite(closeMs) && tMs <= closeMs + 12 * 3600_000) {
      return true
    }
  }
  return false
}

export function clampSaleTimeStrictlyToShift(sh: C2BShiftMeta, preferredIso?: string | null): string {
  const openMs = new Date(sh.opening_time).getTime()
  if (!Number.isFinite(openMs)) return preferredIso || new Date().toISOString()
  const rawCloseMs = sh.closing_time ? new Date(sh.closing_time).getTime() : Date.now()
  const closeMs = Number.isFinite(rawCloseMs) && rawCloseMs >= openMs ? rawCloseMs : openMs + 60_000

  if (preferredIso) {
    const prefMs = new Date(preferredIso).getTime()
    if (Number.isFinite(prefMs)) {
      if (prefMs >= openMs && prefMs <= closeMs) {
        return new Date(prefMs).toISOString()
      }
      if (prefMs > closeMs) {
        // Post-close late payment: pin strictly inside closed shift just before closing_time
        return new Date(Math.max(openMs, closeMs - 60_000)).toISOString()
      }
      // Pre-open edge: pin strictly inside shift just after opening_time
      return new Date(Math.min(closeMs, openMs + 60_000)).toISOString()
    }
  }

  return new Date(Math.round(openMs + (closeMs - openMs) * 0.5)).toISOString()
}

export function doesTimeOverlapShift(
  txnIso: string | null | undefined,
  sh: C2BShiftMeta,
  padMinutes = 2
): boolean {
  return isTimeStrictlyInsideShift(txnIso, sh, padMinutes)
}

export function computeSaleTimeInsideShift(sh: C2BShiftMeta, preferredIso?: string | null): string {
  return clampSaleTimeStrictlyToShift(sh, preferredIso)
}

export function findBestShiftForC2BTime(
  shifts: C2BShiftMeta[],
  opts: { stationId: number; pumpId?: number; txnTimeIso?: string | null }
): C2BShiftMeta | undefined {
  const stationShifts = shifts.filter((sh) => sh.station_id === opts.stationId)
  const pool = stationShifts.length > 0 ? stationShifts : shifts
  if (pool.length === 0) return undefined

  const txnMs = opts.txnTimeIso ? new Date(opts.txnTimeIso).getTime() : Date.now()
  const validTxnMs = Number.isFinite(txnMs) ? txnMs : Date.now()
  const txnDateKey = toNairobiDateKey(new Date(validTxnMs).toISOString())
  const isRecentTxn = Date.now() - validTxnMs < 10 * 3600_000

  let best: C2BShiftMeta | undefined
  let bestScore = -Infinity

  for (const sh of pool) {
    let score = 0
    const pumpMatch = opts.pumpId ? sh.pump_id === opts.pumpId : false
    if (pumpMatch) score += 200
    if (isTimeStrictlyInsideShift(opts.txnTimeIso, sh, 0)) score += 5000
    else if (isTimeStrictlyInsideShift(opts.txnTimeIso, sh, 15)) score += 1500

    const openKey = toNairobiDateKey(sh.opening_time)
    const closeKey = sh.closing_time ? toNairobiDateKey(sh.closing_time) : ""
    if (txnDateKey && openKey === txnDateKey) {
      score += 400
    } else if (txnDateKey && closeKey && closeKey === txnDateKey) {
      score += 180
    }
    if (!sh.is_closed && !isC2BShiftHandoverLocked(sh.handover_notes) && isRecentTxn) {
      score += 250
    } else if (!sh.is_closed && !isC2BShiftHandoverLocked(sh.handover_notes) && !isRecentTxn) {
      score -= 100
    }
    if (!sh.is_closed && isC2BShiftHandoverLocked(sh.handover_notes)) {
      score += 110
    }
    if (sh.is_closed && isC2BShiftTempClosed(sh.handover_notes)) {
      score += 80
    }

    const openMs = new Date(sh.opening_time).getTime()
    const closeMs = sh.closing_time ? new Date(sh.closing_time).getTime() : Date.now()
    const midMs = Number.isFinite(openMs) ? (openMs + (Number.isFinite(closeMs) ? closeMs : openMs)) / 2 : 0
    const hourDiff = Math.abs(validTxnMs - midMs) / 3600_000
    score -= Math.min(400, hourDiff * 4)

    if (score > bestScore) {
      bestScore = score
      best = sh
    }
  }
  return best
}

export function formatC2BShiftOptionLabel(
  sh: C2BShiftMeta,
  attendantName: string,
  pumpName?: string
): string {
  const isTemp = sh.is_closed && isC2BShiftTempClosed(sh.handover_notes)
  const isLockedRecon = !sh.is_closed && isC2BShiftHandoverLocked(sh.handover_notes)
  const statusTag = !sh.is_closed ? (isLockedRecon ? "[SALES LOCKED]" : "[LIVE]") : isTemp ? "[TEMP RECON]" : "[CLOSED]"
  const openEat = toNairobiDateTimeLocalValue(sh.opening_time)
  const closeEat = sh.closing_time ? toNairobiDateTimeLocalValue(sh.closing_time) : ""
  const openDt = openEat ? `${openEat.slice(8, 10)}/${openEat.slice(5, 7)} ${openEat.slice(11, 16)}` : ""
  const closeTime = closeEat ? closeEat.slice(11, 16) : sh.is_closed ? "End" : "LIVE"
  const openHr = Number(openEat.slice(11, 13) || "0")
  const winTag = sh.shift_id === 5 || openHr >= 17 || openHr < 5 ? "Night" : "Day"
  return `${statusTag} ${winTag} ${openDt}→${closeTime} · #${sh.pump_shift_id} · ${attendantName}${pumpName ? ` · ${pumpName}` : ""}`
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
 * Compact synchronous SHA-256 hex digest (lowercase) to match Safaricom Daraja MSISDN hashes.
 */
export function sha256Hex(ascii: string): string {
  const rightRotate = (value: number, amount: number) => (value >>> amount) | (value << (32 - amount))
  const maxWord = Math.pow(2, 32)
  const words: number[] = []
  const asciiBitLength = ascii.length * 8

  const hash: number[] = []
  const k: number[] = []
  let primeCounter = 0
  const isComposite: Record<number, boolean> = {}

  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) isComposite[i] = true
      if (primeCounter < 8) hash[primeCounter] = (Math.pow(candidate, 0.5) * maxWord) | 0
      k[primeCounter] = (Math.pow(candidate, 1 / 3) * maxWord) | 0
      primeCounter++
    }
  }

  let msg = ascii + "\x80"
  while ((msg.length % 64) - 56) msg += "\x00"
  for (let i = 0; i < msg.length; i++) {
    const j = msg.charCodeAt(i)
    words[i >> 2] |= j << (((3 - i) % 4) * 8)
  }
  words[words.length] = (asciiBitLength / maxWord) | 0
  words[words.length] = asciiBitLength

  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16))
    const oldHash = hash.slice(0)
    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15]
      const w2 = w[i - 2]
      const a = hash[0]
      const e = hash[4]
      const temp1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0)
      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]))
      hash[7] = hash[6]
      hash[6] = hash[5]
      hash[5] = hash[4]
      hash[4] = (hash[3] + temp1) | 0
      hash[3] = hash[2]
      hash[2] = hash[1]
      hash[1] = hash[0]
      hash[0] = (temp1 + temp2) | 0
    }
    for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0
  }

  let result = ""
  for (let i = 0; i < 8; i++) {
    for (let j = 3; j >= 0; j--) {
      const b = (hash[i] >> (j * 8)) & 255
      result += (b < 16 ? "0" : "") + b.toString(16)
    }
  }
  return result
}

function buildPhoneMatchVariants(rawPhone?: string | null): { plains: string[]; hashes: string[] } {
  const digits = (rawPhone || "").replace(/\D/g, "")
  if (digits.length < 9) return { plains: [], hashes: [] }
  const tail9 = digits.slice(-9)
  const intl = `254${tail9}`
  const local = `0${tail9}`
  const plains = [intl, local, tail9]
  const hashes = [sha256Hex(intl), sha256Hex(local)]
  return { plains, hashes }
}

export function buildCreditorMatcher(creditors: C2BCreditCustomerMeta[]) {
  const byHash = new Map<string, C2BCreditCustomerMeta>()
  const byPlain = new Map<string, C2BCreditCustomerMeta>()
  const activeCreditors = creditors.filter((c) => c.is_active !== false)

  for (const c of activeCreditors) {
    const { plains, hashes } = buildPhoneMatchVariants(c.phone)
    for (const p of plains) if (!byPlain.has(p)) byPlain.set(p, c)
    for (const h of hashes) if (!byHash.has(h)) byHash.set(h, c)
  }

  return (t: C2BTransactionRaw): C2BCreditCustomerMeta | null => {
    const rawPhone = (t.phone || "").trim().toLowerCase()
    if (rawPhone) {
      if (byHash.has(rawPhone)) return byHash.get(rawPhone)!
      const phoneDigits = rawPhone.replace(/\D/g, "")
      if (phoneDigits.length >= 9) {
        const tail9 = phoneDigits.slice(-9)
        if (byPlain.has(tail9)) return byPlain.get(tail9)!
        if (byPlain.has(`254${tail9}`)) return byPlain.get(`254${tail9}`)!
      }
    }

    const refNorm = (t.account_reference || "").trim().toLowerCase()
    if (refNorm.length >= 3) {
      const refDigits = refNorm.replace(/\D/g, "")
      if (refDigits.length >= 9 && byPlain.has(refDigits.slice(-9))) {
        return byPlain.get(refDigits.slice(-9))!
      }
      const refNameHit = activeCreditors.find((c) => c.customer_name.trim().toLowerCase() === refNorm)
      if (refNameHit) return refNameHit
    }

    const custName = (t.customer_name || "").trim().toLowerCase().replace(/\s+/g, " ")
    if (custName.length >= 4) {
      const exactNameHit = activeCreditors.find(
        (c) => c.customer_name.trim().toLowerCase().replace(/\s+/g, " ") === custName
      )
      if (exactNameHit) return exactNameHit
    }

    return null
  }
}

export function resolveShiftWindow(
  shiftDefName?: string | null,
  shiftDefId?: number | null,
  iso?: string | null
): { shiftWindow: "day" | "night"; shiftWindowLabel: "Day Shift" | "Night Shift" } {
  const nameLower = (shiftDefName || "").toLowerCase()
  if (nameLower.includes("night") || shiftDefId === 5) {
    return { shiftWindow: "night", shiftWindowLabel: "Night Shift" }
  }
  if (nameLower.includes("day") || shiftDefId === 4) {
    return { shiftWindow: "day", shiftWindowLabel: "Day Shift" }
  }
  if (iso) {
    const d = new Date(iso)
    if (!Number.isNaN(d.getTime())) {
      const hourEat = Number(
        new Intl.DateTimeFormat("en-GB", {
          timeZone: "Africa/Nairobi",
          hour: "2-digit",
          hour12: false,
        }).format(d)
      )
      if (hourEat >= 6 && hourEat < 17) {
        return { shiftWindow: "day", shiftWindowLabel: "Day Shift" }
      }
      return { shiftWindow: "night", shiftWindowLabel: "Night Shift" }
    }
  }
  return { shiftWindow: "day", shiftWindowLabel: "Day Shift" }
}

export function matchesC2BSearch(t: EnrichedC2BTransaction, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase()
  if (!q) return true

  const hay = [
    t.receipt,
    t.customerName,
    t.phoneDisplay,
    t.rawPhone,
    t.stationName,
    t.callbackStationName || "",
    t.tillNumber || "",
    t.pumpName || "",
    t.fuelName || "",
    t.attendantName || "",
    t.linkedSaleReceipt || "",
    t.shiftWindowLabel,
    t.accountReference,
    t.matchedCreditor?.customer_name || "",
    t.matchedCreditor ? "creditor" : "",
    t.isSplitLink ? "split" : "",
    t.isPartialSplit ? "partial" : "",
    ...t.splitAllocations.flatMap((sp) => [
      sp.category,
      sp.attendantName,
      sp.pumpName,
      sp.fuelName,
      sp.saleIdNo,
    ]),
    String(t.amountKes),
    t.amountKes.toFixed(0),
    t.amountKes.toFixed(2),
    t.amountKes.toLocaleString("en-KE"),
    `ksh ${t.amountKes}`,
    `kes ${t.amountKes}`,
  ]
    .join(" ")
    .toLowerCase()

  if (hay.includes(q)) return true

  const strippedAmountQuery = q.replace(/^(ksh|kes)\s*/i, "").replace(/,/g, "").trim()
  if (strippedAmountQuery && /^\d+(\.\d+)?$/.test(strippedAmountQuery)) {
    return (
      String(t.amountKes).includes(strippedAmountQuery) ||
      t.amountKes.toFixed(2).includes(strippedAmountQuery)
    )
  }

  return false
}

export function enrichC2BTransactions({
  transactions,
  stations,
  pumps,
  fuelTypes,
  shifts,
  shiftDefs = [],
  sales,
  lubricants = [],
  gases = [],
  lubricantSales = [],
  gasSales = [],
  users,
  creditors = [],
  creditPayments = [],
}: {
  transactions: C2BTransactionRaw[]
  stations: C2BStationMeta[]
  pumps: C2BPumpMeta[]
  fuelTypes: C2BFuelTypeMeta[]
  shifts: C2BShiftMeta[]
  shiftDefs?: C2BShiftDefMeta[]
  sales: C2BSaleMeta[]
  lubricants?: C2BLubricantMeta[]
  gases?: C2BGasMeta[]
  lubricantSales?: C2BLubricantSaleMeta[]
  gasSales?: C2BGasSaleMeta[]
  users: C2BUserMeta[]
  creditors?: C2BCreditCustomerMeta[]
  creditPayments?: C2BCreditPaymentMeta[]
}): EnrichedC2BTransaction[] {
  const stationMap = new Map<number, C2BStationMeta>()
  stations.forEach((s) => stationMap.set(s.station_id, s))

  const pumpMap = new Map<number, C2BPumpMeta>()
  pumps.forEach((p) => pumpMap.set(p.pump_id, p))

  const fuelMap = new Map<number, C2BFuelTypeMeta>()
  fuelTypes.forEach((f) => fuelMap.set(f.fuel_type_id, f))

  const lubMap = new Map<number, C2BLubricantMeta>()
  lubricants.forEach((l) => lubMap.set(l.lubricant_id, l))

  const gasMap = new Map<number, C2BGasMeta>()
  gases.forEach((g) => gasMap.set(g.gas_id, g))

  const shiftMap = new Map<number, C2BShiftMeta>()
  shifts.forEach((sh) => shiftMap.set(sh.pump_shift_id, sh))

  const shiftDefMap = new Map<number, string>()
  shiftDefs.forEach((sd) => shiftDefMap.set(sd.shift_id, sd.shift_name))

  const saleById = new Map<number, C2BSaleMeta>()
  const salesByReceipt = new Map<string, C2BSaleMeta[]>()
  sales.forEach((s) => {
    saleById.set(s.sale_id, s)
    if (s.mpesa_receipt_number) {
      const key = s.mpesa_receipt_number.trim().toUpperCase()
      const list = salesByReceipt.get(key) || []
      list.push(s)
      salesByReceipt.set(key, list)
    }
  })

  const lubSalesByReceipt = new Map<string, C2BLubricantSaleMeta[]>()
  lubricantSales.forEach((ls) => {
    if (ls.mpesa_receipt) {
      const key = ls.mpesa_receipt.trim().toUpperCase()
      const list = lubSalesByReceipt.get(key) || []
      list.push(ls)
      lubSalesByReceipt.set(key, list)
    }
  })

  const gasSalesByReceipt = new Map<string, C2BGasSaleMeta[]>()
  gasSales.forEach((gs) => {
    if (gs.mpesa_receipt) {
      const key = gs.mpesa_receipt.trim().toUpperCase()
      const list = gasSalesByReceipt.get(key) || []
      list.push(gs)
      gasSalesByReceipt.set(key, list)
    }
  })

  const creditPaymentByReceipt = new Map<string, C2BCreditPaymentMeta>()
  creditPayments.forEach((cp) => {
    if (cp.reference_number) {
      creditPaymentByReceipt.set(cp.reference_number.trim().toUpperCase(), cp)
    }
  })

  const userMap = new Map<number, string>()
  users.forEach((u) => userMap.set(u.user_id, u.full_name))

  const matchCreditor = buildCreditorMatcher(creditors)

  return transactions.map((t) => {
    const receiptNorm = (t.mpesa_receipt || "").trim().toUpperCase()
    const matchedFuelSales = receiptNorm ? salesByReceipt.get(receiptNorm) || [] : []
    const fallbackById = t.linked_sale_id ? saleById.get(t.linked_sale_id) : undefined
    const allLinkedFuelSales =
      matchedFuelSales.length > 0
        ? matchedFuelSales
        : fallbackById
        ? [fallbackById]
        : []

    const matchedLubSales = receiptNorm ? lubSalesByReceipt.get(receiptNorm) || [] : []
    const matchedGasSales = receiptNorm ? gasSalesByReceipt.get(receiptNorm) || [] : []

    const fuelAllocations: C2BSplitAllocationDetail[] = allLinkedFuelSales.map((s) => {
      const sh = s.pump_shift_id ? shiftMap.get(s.pump_shift_id) : undefined
      const pId = s.pump_id ?? sh?.pump_id ?? null
      const pm = pId ? pumpMap.get(pId) : undefined
      const stId = s.station_id ?? sh?.station_id ?? pm?.station_id ?? t.station_id ?? null
      const stObj = stId ? stationMap.get(stId) : undefined
      const fId = s.fuel_type_id ?? pm?.fuel_type_id ?? null
      const flObj = fId ? fuelMap.get(fId) : undefined
      const attId = s.attendant_id ?? sh?.attendant_id ?? null
      const attName = attId ? userMap.get(attId) || `Staff #${attId}` : "Attendant"
      const shiftDefId = sh?.shift_id ?? null
      const shiftDefName = shiftDefId ? shiftDefMap.get(shiftDefId) : null
      const allocWin = resolveShiftWindow(shiftDefName, shiftDefId, s.sale_time || s.created_at || t.transaction_time || t.created_at)

      return {
        category: "fuel",
        sourceTable: "sales",
        saleId: s.sale_id,
        saleIdNo: s.sale_id_no,
        stationId: stId,
        stationName: stObj?.station_name || (stId ? `Station #${stId}` : "Station"),
        pumpId: pId,
        pumpName: pm?.pump_name || (pId ? `Pump #${pId}` : "Pump"),
        fuelTypeId: fId,
        fuelName: flObj?.fuel_name || "Fuel",
        fuelColor: flObj?.color_code || null,
        itemId: fId,
        quantityUnits: null,
        shiftId: s.pump_shift_id ?? null,
        shiftWindow: allocWin.shiftWindow,
        shiftWindowLabel: allocWin.shiftWindowLabel,
        isShiftClosed: Boolean(sh?.is_closed),
        attendantId: attId,
        attendantName: attName,
        amountKes: Number(s.total_amount ?? s.amount ?? 0),
        litersSold: Number(s.liters_sold || 0),
        pricePerLiter: Number(s.price_per_liter || flObj?.price_per_liter || 0),
      }
    })

    const lubAllocations: C2BSplitAllocationDetail[] = matchedLubSales.map((ls) => {
      const lub = lubMap.get(ls.lubricant_id)
      const stId = ls.station_id ?? t.station_id ?? null
      const stObj = stId ? stationMap.get(stId) : undefined
      const attId = ls.attendant_id ?? t.linked_by ?? null
      const attName = attId ? userMap.get(attId) || `Staff #${attId}` : "Lubes Counter"
      const allocWin = resolveShiftWindow(null, null, ls.sale_time || ls.created_at || t.transaction_time || t.created_at)
      const itemTitle = lub?.lubricant_name || `Lubricant #${ls.lubricant_id}`

      return {
        category: "lubes",
        sourceTable: "lubricant_sales",
        saleId: ls.sale_id,
        saleIdNo: `LUBE-#${ls.sale_id}`,
        stationId: stId,
        stationName: stObj?.station_name || (stId ? `Station #${stId}` : "Station"),
        pumpId: null,
        pumpName: `${ls.quantity}× ${itemTitle}`,
        fuelTypeId: null,
        fuelName: "Lubricant",
        fuelColor: lub?.color_code || "#f59e0b",
        itemId: ls.lubricant_id,
        quantityUnits: ls.quantity,
        shiftId: null,
        shiftWindow: allocWin.shiftWindow,
        shiftWindowLabel: allocWin.shiftWindowLabel,
        isShiftClosed: false,
        attendantId: attId,
        attendantName: attName,
        amountKes: Number(ls.total_amount || 0),
        litersSold: 0,
        pricePerLiter: Number(ls.unit_price || 0),
      }
    })

    const gasAllocations: C2BSplitAllocationDetail[] = matchedGasSales.map((gs) => {
      const gas = gasMap.get(gs.gas_id)
      const stId = gs.station_id ?? t.station_id ?? null
      const stObj = stId ? stationMap.get(stId) : undefined
      const attId = gs.attendant_id ?? t.linked_by ?? null
      const attName = attId ? userMap.get(attId) || `Staff #${attId}` : "LPG Counter"
      const allocWin = resolveShiftWindow(null, null, gs.sale_time || gs.created_at || t.transaction_time || t.created_at)
      const itemTitle = gas?.gas_name || `LPG Gas #${gs.gas_id}`

      return {
        category: "gases",
        sourceTable: "gas_sales",
        saleId: gs.sale_id,
        saleIdNo: `GAS-#${gs.sale_id}`,
        stationId: stId,
        stationName: stObj?.station_name || (stId ? `Station #${stId}` : "Station"),
        pumpId: null,
        pumpName: `${gs.quantity}× ${itemTitle}`,
        fuelTypeId: null,
        fuelName: "LPG Gas",
        fuelColor: gas?.color_code || "#0ea5e9",
        itemId: gs.gas_id,
        quantityUnits: gs.quantity,
        shiftId: null,
        shiftWindow: allocWin.shiftWindow,
        shiftWindowLabel: allocWin.shiftWindowLabel,
        isShiftClosed: false,
        attendantId: attId,
        attendantName: attName,
        amountKes: Number(gs.total_amount || 0),
        litersSold: 0,
        pricePerLiter: Number(gs.unit_price || 0),
      }
    })

    const splitAllocations: C2BSplitAllocationDetail[] = [
      ...fuelAllocations,
      ...lubAllocations,
      ...gasAllocations,
    ]

    const amountKes = Number(t.amount || 0)
    const allocatedKes = Number(splitAllocations.reduce((sum, sp) => sum + sp.amountKes, 0).toFixed(2))
    const remainingKes = Number(Math.max(0, amountKes - allocatedKes).toFixed(2))
    const isPartialSplit = !t.is_linked && splitAllocations.length > 0 && remainingKes > 0.05

    const isSplitLink = splitAllocations.length > 1
    const primaryAlloc = splitAllocations[0] || null
    const linkedFuelSale = allLinkedFuelSales[0]

    const resolvedStationId = primaryAlloc?.stationId ?? t.station_id ?? null
    const st = resolvedStationId ? stationMap.get(resolvedStationId) : undefined
    const callbackSt = t.station_id ? stationMap.get(t.station_id) : undefined

    const uniqueAttendants = Array.from(new Set(splitAllocations.map((sp) => sp.attendantName)))
    const uniquePumps = Array.from(new Set(splitAllocations.map((sp) => sp.pumpName)))
    const uniqueFuels = Array.from(new Set(splitAllocations.map((sp) => sp.fuelName)))
    const totalSplitLiters = splitAllocations.reduce((sum, sp) => sum + sp.litersSold, 0)

    const matchedCreditor = matchCreditor(t)
    const creditorSettledPayment = receiptNorm ? creditPaymentByReceipt.get(receiptNorm) || null : null

    const phoneInfo = formatPhoneOrHash(t.phone)
    const eventIso = t.transaction_time || t.created_at || ""
    const nairobiDateKey = toNairobiDateKey(eventIso)
    const primaryShiftObj = primaryAlloc?.shiftId ? shiftMap.get(primaryAlloc.shiftId) : undefined
    const primaryShiftDefName = primaryShiftObj?.shift_id ? shiftDefMap.get(primaryShiftObj.shift_id) : null
    const resolvedShiftWin = primaryAlloc
      ? { shiftWindow: primaryAlloc.shiftWindow, shiftWindowLabel: primaryAlloc.shiftWindowLabel }
      : resolveShiftWindow(primaryShiftDefName, primaryShiftObj?.shift_id ?? null, eventIso)
    const isFullyCoveredBySales = splitAllocations.length > 0 && allocatedKes >= amountKes - 0.05
    const isLinked = Boolean(t.is_linked || isFullyCoveredBySales || creditorSettledPayment)
    const isStaleUnlinked =
      !isLinked && Boolean(eventIso) && Date.now() - new Date(eventIso).getTime() > 86_400_000

    const resolvedAttendantId = primaryAlloc?.attendantId ?? t.linked_by ?? null
    const fallbackAttName = resolvedAttendantId ? userMap.get(resolvedAttendantId) || `Staff #${resolvedAttendantId}` : null

    return {
      raw: t,
      id: t.id,
      receipt: t.mpesa_receipt || `C2B-${t.id}`,
      customerName: (t.customer_name || "").trim() || "Walk-In M-Pesa",
      phoneDisplay: phoneInfo.display,
      isHashedPhone: phoneInfo.isHash,
      rawPhone: t.phone || "",
      amountKes,
      allocatedKes,
      remainingKes,
      isPartialSplit,
      stationId: resolvedStationId,
      stationName: st?.station_name || (resolvedStationId ? `Station #${resolvedStationId}` : "Unassigned Till"),
      callbackStationName:
        callbackSt && resolvedStationId && callbackSt.station_id !== resolvedStationId
          ? callbackSt.station_name
          : null,
      tillNumber: st?.mpesa_till_number || callbackSt?.mpesa_till_number || null,
      accountReference: (t.account_reference || "").trim() || "—",
      eventIso,
      nairobiDateKey,
      ageLabel: formatRelativeAge(eventIso),
      isStaleUnlinked,
      isLinked,
      linkedSaleId: linkedFuelSale?.sale_id ?? t.linked_sale_id,
      linkedSaleReceipt:
        splitAllocations.length > 1
          ? `SPLIT (${splitAllocations.length}): ${splitAllocations.map((sp) => sp.saleIdNo).join(", ")}`
          : isPartialSplit && primaryAlloc
          ? `PARTIAL: ${primaryAlloc.saleIdNo} (+KES ${remainingKes.toLocaleString()} left)`
          : creditorSettledPayment
          ? `CREDIT-PMT #${creditorSettledPayment.credit_payment_id}`
          : primaryAlloc?.saleIdNo ||
            (t.linked_sale_id ? `SALE-#${t.linked_sale_id}` : t.is_linked ? "Linked via APK" : null),
      isSplitLink,
      splitAllocations,
      pumpId: primaryAlloc?.pumpId ?? null,
      pumpName: splitAllocations.length > 1 ? uniquePumps.join(" + ") : primaryAlloc?.pumpName ?? null,
      fuelName: splitAllocations.length > 1 ? uniqueFuels.join(" + ") : primaryAlloc?.fuelName ?? null,
      fuelColor: primaryAlloc?.fuelColor ?? null,
      litersSold: allLinkedFuelSales.length > 0 ? totalSplitLiters : null,
      pricePerLiter: primaryAlloc?.pricePerLiter ?? null,
      shiftId: primaryAlloc?.shiftId ?? null,
      shiftWindow: resolvedShiftWin.shiftWindow,
      shiftWindowLabel: resolvedShiftWin.shiftWindowLabel,
      attendantId: resolvedAttendantId,
      attendantName:
        splitAllocations.length > 1 ? uniqueAttendants.join(" + ") : primaryAlloc?.attendantName ?? fallbackAttName,
      linkedByName: t.linked_by ? userMap.get(t.linked_by) || `User #${t.linked_by}` : fallbackAttName,
      linkedAt: t.linked_at,
      matchedCreditor,
      creditorSettledPayment,
    }
  })
}

export function buildDailyC2BFlow(items: EnrichedC2BTransaction[]): DailyC2BFlowPoint[] {
  const map = new Map<string, DailyC2BFlowPoint>()

  for (const item of items) {
    const dk = item.nairobiDateKey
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

export function buildStationTillRollups(items: EnrichedC2BTransaction[]): StationTillRollup[] {
  const map = new Map<string, StationTillRollup>()

  for (const item of items) {
    const key = String(item.stationId ?? "unassigned")
    if (!map.has(key)) {
      map.set(key, {
        stationId: item.stationId,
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

export function buildAttendantC2BRollups(items: EnrichedC2BTransaction[]): AttendantC2BRollup[] {
  const map = new Map<number, AttendantC2BRollup>()

  for (const item of items) {
    if (!item.isLinked) continue
    if (item.splitAllocations.length > 0) {
      for (const sp of item.splitAllocations) {
        if (!sp.attendantId) continue
        if (!map.has(sp.attendantId)) {
          map.set(sp.attendantId, {
            attendantId: sp.attendantId,
            attendantName: sp.attendantName,
            stationName: sp.stationName,
            txCount: 0,
            totalKes: 0,
            totalLiters: 0,
          })
        }
        const g = map.get(sp.attendantId)!
        g.txCount += 1
        g.totalKes += sp.amountKes
        g.totalLiters += sp.litersSold
      }
      continue
    }

    if (!item.attendantId || !item.attendantName) continue
    if (!map.has(item.attendantId)) {
      map.set(item.attendantId, {
        attendantId: item.attendantId,
        attendantName: item.attendantName,
        stationName: item.stationName,
        txCount: 0,
        totalKes: 0,
        totalLiters: 0,
      })
    }
    const g = map.get(item.attendantId)!
    g.txCount += 1
    g.totalKes += item.amountKes
    g.totalLiters += Number(item.litersSold || 0)
  }

  return Array.from(map.values()).sort((a, b) => b.totalKes - a.totalKes)
}
