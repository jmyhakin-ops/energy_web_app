import { supabase, isSupabaseConfigured, getActiveDbSchema } from "@/lib/supabase"

export interface EmployeeShortRecord {
  short_id: number
  short_code: string | null
  user_id: number
  station_id: number | null
  pump_shift_id: number | null
  short_date: string
  grace_deadline_date: string
  category: string
  description: string | null
  amount: number
  amount_paid: number
  remaining_balance: number
  status: "open" | "partially_paid" | "cleared" | "deducted_in_payroll" | string
  payroll_id: number | null
  deducted_pay_period: string | null
  deducted_at: string | null
  cleared_at: string | null
  payment_method: string | null
  payment_reference: string | null
  recorded_by_name: string | null
  notes: string | null
  created_at: string
  updated_at?: string
  employee?: { full_name?: string | null; username?: string | null; monthly_salary?: number | null } | null
  station?: { station_name?: string | null; station_code?: string | null } | null
}

export interface CreateEmployeeShortInput {
  userId: number
  stationId: number | null
  pumpShiftId?: number | null
  shortDate: string
  graceDeadlineDate?: string
  category: string
  description: string
  amount: number
  amountPaidNow?: number
  paymentMethod?: string | null
  paymentReference?: string | null
  recordedByName?: string | null
  notes?: string | null
}

export interface ShortsPayrollDeductMeta {
  version: 1
  amount: number
  shortIds: number[]
  shortCodes: string[]
}

const SHORTS_TAG_OPEN = "[SHORTS_DEDUCT]"
const SHORTS_TAG_CLOSE = "[/SHORTS_DEDUCT]"
const LOCAL_SHORTS_KEY_PREFIX = "alpha_energy_employee_shorts_v1_"

function getLocalShortsKey(): string {
  const s = (getActiveDbSchema() || "public").replace(/[^a-zA-Z0-9_]/g, "") || "public"
  return `${LOCAL_SHORTS_KEY_PREFIX}${s}`
}

function readLocalShorts(): EmployeeShortRecord[] {
  if (typeof window === "undefined") return []
  try {
    const raw = window.localStorage.getItem(getLocalShortsKey())
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as EmployeeShortRecord[]) : []
  } catch {
    return []
  }
}

function writeLocalShorts(rows: EmployeeShortRecord[]): void {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(getLocalShortsKey(), JSON.stringify(rows))
  } catch {
    // Ignore storage quota errors
  }
}

export function buildEmployeeShortsSql(schema?: string | null, includeGrants = true): string {
  const s = (schema || getActiveDbSchema() || "public").replace(/[^a-zA-Z0-9_]/g, "") || "public"
  const grantBlock = includeGrants
    ? `
GRANT USAGE ON SCHEMA "${s}" TO anon, authenticated, service_role;
GRANT ALL ON "${s}".employee_shorts TO anon, authenticated, service_role;
GRANT ALL ON SEQUENCE "${s}".employee_shorts_short_id_seq TO anon, authenticated, service_role;

ALTER TABLE "${s}".employee_shorts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "allow_all_employee_shorts_${s}_policy" ON "${s}".employee_shorts;
CREATE POLICY "allow_all_employee_shorts_${s}_policy" ON "${s}".employee_shorts FOR ALL USING (true) WITH CHECK (true);`
    : ""

  return `-- ============================================================================
-- ALPHA ENERGY POS — EMPLOYEE SHORTS & AUTO-PAYROLL DEDUCTION (2ND OF MONTH RULE)
-- Target Schema: "${s}"
-- ============================================================================

CREATE TABLE IF NOT EXISTS "${s}".employee_shorts (
  short_id SERIAL PRIMARY KEY,
  short_code VARCHAR(50) UNIQUE,
  user_id INTEGER NOT NULL REFERENCES "${s}".users_new(user_id),
  station_id INTEGER REFERENCES "${s}".stations(station_id),
  pump_shift_id INTEGER REFERENCES "${s}".pump_shifts(pump_shift_id) ON DELETE SET NULL,
  short_date DATE NOT NULL DEFAULT CURRENT_DATE,
  grace_deadline_date DATE NOT NULL,
  category VARCHAR(60) NOT NULL DEFAULT 'shift_cash_short',
  description TEXT,
  amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  amount_paid NUMERIC(12,2) NOT NULL DEFAULT 0,
  remaining_balance NUMERIC(12,2) NOT NULL DEFAULT 0,
  status VARCHAR(30) NOT NULL DEFAULT 'open',
  payroll_id INTEGER REFERENCES "${s}".payroll(payroll_id) ON DELETE SET NULL,
  deducted_pay_period VARCHAR(20),
  deducted_at TIMESTAMPTZ,
  cleared_at TIMESTAMPTZ,
  payment_method VARCHAR(30),
  payment_reference VARCHAR(100),
  recorded_by_name VARCHAR(120),
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_${s}_emp_shorts_user ON "${s}".employee_shorts (user_id, status, grace_deadline_date);${grantBlock}`
}

/**
 * Given the date an employee short occurred (`YYYY-MM-DD`), computes the 2nd-of-month grace deadline:
 * - Short on day 1 of a month -> must be cleared by the 2nd of THAT same month (YYYY-MM-02).
 * - Short on day >= 2 of a month -> must be cleared by the 2nd of the NEXT month (NextYYYY-NextMM-02).
 */
export function computeShortGraceDeadline(shortDateIso: string): string {
  const clean = (shortDateIso || "").trim().slice(0, 10)
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) {
    const now = new Date()
    const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 2))
    return next.toISOString().slice(0, 10)
  }
  const year = Number(match[1])
  const monthIdx = Number(match[2]) - 1
  const day = Number(match[3])
  if (day <= 1) {
    return `${match[1]}-${match[2]}-02`
  }
  const nextMonthSecond = new Date(Date.UTC(year, monthIdx + 1, 2))
  return nextMonthSecond.toISOString().slice(0, 10)
}

export function getEatTodayDateIso(): string {
  const eatMs = Date.now() + 3 * 3600 * 1000
  return new Date(eatMs).toISOString().slice(0, 10)
}

/**
 * Checks whether an uncleared short is past the 2nd-of-month cutoff and must appear in Payroll as Shorts.
 * Rule:
 *   - Any open / partially_paid short with remaining_balance > 0
 *   - AND (today >= grace_deadline_date) — i.e., the 2nd of the month has arrived/passed without clearance!
 */
export function isShortDueForPayrollAutoDeduct(
  shortRec: Pick<EmployeeShortRecord, "status" | "remaining_balance" | "grace_deadline_date" | "short_date">,
  asOfDateIso: string = getEatTodayDateIso()
): boolean {
  if (Number(shortRec.remaining_balance || 0) <= 0) return false
  if (shortRec.status === "cleared" || shortRec.status === "deducted_in_payroll") return false
  const deadline = (shortRec.grace_deadline_date || computeShortGraceDeadline(shortRec.short_date)).slice(0, 10)
  return asOfDateIso >= deadline
}

function isMissingShortTableError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false
  const e = error as { code?: string; message?: string; details?: string }
  const msg = `${e.code || ""} ${e.message || ""} ${e.details || ""}`.toLowerCase()
  return (
    e.code === "42P01" ||
    e.code === "PGRST205" ||
    msg.includes("does not exist") ||
    msg.includes("could not find the table") ||
    msg.includes("schema cache")
  )
}

export function generateShortCode(): string {
  const now = new Date()
  const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`
  const rand = Math.floor(1000 + Math.random() * 9000)
  return `SHRT-${ymd}-${rand}`
}

export async function fetchEmployeeShorts(options?: {
  userId?: number | null
  stationId?: number | null
  limit?: number
}): Promise<{ shorts: EmployeeShortRecord[]; tableMissing: boolean }> {
  if (!isSupabaseConfigured() || !supabase) return { shorts: [], tableMissing: false }
  try {
    let query = supabase
      .from("employee_shorts")
      .select(
        "*, employee:users_new!employee_shorts_user_id_fkey(full_name, username, monthly_salary), station:stations(station_name, station_code)"
      )
      .order("short_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(options?.limit ?? 1000)

    if (options?.userId) query = query.eq("user_id", options.userId)
    if (options?.stationId) query = query.eq("station_id", options.stationId)

    const res = await query
    if (res.error) {
      if (isMissingShortTableError(res.error)) {
        let localRows = readLocalShorts()
        if (options?.userId) localRows = localRows.filter((r) => r.user_id === options.userId)
        if (options?.stationId) localRows = localRows.filter((r) => r.station_id === options.stationId)
        return { shorts: localRows.slice(0, options?.limit ?? 1000), tableMissing: false }
      }
      let plainQuery = supabase
        .from("employee_shorts")
        .select("*")
        .order("short_date", { ascending: false })
        .limit(options?.limit ?? 1000)
      if (options?.userId) plainQuery = plainQuery.eq("user_id", options.userId)
      if (options?.stationId) plainQuery = plainQuery.eq("station_id", options.stationId)
      const fallback = await plainQuery
      if (fallback.error) {
        if (isMissingShortTableError(fallback.error)) {
          let localRows = readLocalShorts()
          if (options?.userId) localRows = localRows.filter((r) => r.user_id === options.userId)
          if (options?.stationId) localRows = localRows.filter((r) => r.station_id === options.stationId)
          return { shorts: localRows.slice(0, options?.limit ?? 1000), tableMissing: false }
        }
        throw fallback.error
      }
      return { shorts: (fallback.data || []) as EmployeeShortRecord[], tableMissing: false }
    }

    const rows = ((res.data || []) as Array<Record<string, unknown>>).map((row) => ({
      ...(row as unknown as EmployeeShortRecord),
      employee: Array.isArray(row.employee)
        ? (row.employee[0] as EmployeeShortRecord["employee"])
        : (row.employee as EmployeeShortRecord["employee"]),
      station: Array.isArray(row.station)
        ? (row.station[0] as EmployeeShortRecord["station"])
        : (row.station as EmployeeShortRecord["station"]),
    }))
    return { shorts: rows, tableMissing: false }
  } catch (err) {
    if (isMissingShortTableError(err)) {
      let localRows = readLocalShorts()
      if (options?.userId) localRows = localRows.filter((r) => r.user_id === options.userId)
      if (options?.stationId) localRows = localRows.filter((r) => r.station_id === options.stationId)
      return { shorts: localRows.slice(0, options?.limit ?? 1000), tableMissing: false }
    }
    throw err
  }
}

export async function insertEmployeeShort(input: CreateEmployeeShortInput): Promise<EmployeeShortRecord> {
  const totalAmt = Number(Number(input.amount || 0).toFixed(2))
  const paidNow = Math.min(totalAmt, Math.max(0, Number(Number(input.amountPaidNow || 0).toFixed(2))))
  const remaining = Math.max(0, Number((totalAmt - paidNow).toFixed(2)))
  const status = remaining <= 0 ? "cleared" : paidNow > 0 ? "partially_paid" : "open"
  const graceDate = input.graceDeadlineDate?.trim() || computeShortGraceDeadline(input.shortDate)
  const nowIso = new Date().toISOString()

  const payload = {
    short_code: generateShortCode(),
    user_id: input.userId,
    station_id: input.stationId || null,
    pump_shift_id: input.pumpShiftId || null,
    short_date: input.shortDate,
    grace_deadline_date: graceDate,
    category: input.category || "shift_cash_short",
    description: input.description.trim() || null,
    amount: totalAmt,
    amount_paid: paidNow,
    remaining_balance: remaining,
    status,
    cleared_at: remaining <= 0 ? nowIso : null,
    payment_method: paidNow > 0 ? input.paymentMethod || "cash" : null,
    payment_reference: paidNow > 0 ? input.paymentReference?.trim() || null : null,
    recorded_by_name: input.recordedByName?.trim() || "Station Manager",
    notes: input.notes?.trim() || null,
  }

  if (isSupabaseConfigured() && supabase) {
    const res = await supabase.from("employee_shorts").insert(payload).select("*").single()
    if (!res.error) return res.data as EmployeeShortRecord
    if (!isMissingShortTableError(res.error)) throw res.error
  }

  const localList = readLocalShorts()
  const nextId = localList.reduce((maxId, r) => Math.max(maxId, Number(r.short_id || 0)), 0) + 1
  const created: EmployeeShortRecord = {
    short_id: nextId,
    ...payload,
    payroll_id: null,
    deducted_pay_period: null,
    deducted_at: null,
    created_at: nowIso,
    updated_at: nowIso,
  }
  writeLocalShorts([created, ...localList])
  return created
}

export async function recordEmployeeShortRepayment(params: {
  shortRecord: EmployeeShortRecord
  paymentAmount: number
  paymentMethod: string
  paymentReference?: string | null
  notes?: string | null
}): Promise<EmployeeShortRecord> {
  const { shortRecord, paymentAmount, paymentMethod, paymentReference, notes } = params
  const addPay = Math.max(0, Number(Number(paymentAmount || 0).toFixed(2)))
  const nextPaid = Math.min(Number(shortRecord.amount || 0), Number((Number(shortRecord.amount_paid || 0) + addPay).toFixed(2)))
  const nextRemaining = Math.max(0, Number((Number(shortRecord.amount || 0) - nextPaid).toFixed(2)))
  const nextStatus = nextRemaining <= 0 ? "cleared" : "partially_paid"
  const nowIso = new Date().toISOString()
  const mergedNotes = [shortRecord.notes, notes?.trim() ? `[Repaid ${addPay} via ${paymentMethod}] ${notes.trim()}` : null]
    .filter(Boolean)
    .join("\n")

  if (isSupabaseConfigured() && supabase) {
    const res = await supabase
      .from("employee_shorts")
      .update({
        amount_paid: nextPaid,
        remaining_balance: nextRemaining,
        status: nextStatus,
        cleared_at: nextRemaining <= 0 ? nowIso : null,
        payment_method: paymentMethod,
        payment_reference: paymentReference?.trim() || shortRecord.payment_reference || null,
        notes: mergedNotes || null,
        updated_at: nowIso,
      })
      .eq("short_id", shortRecord.short_id)
      .select("*")
      .single()
    if (!res.error) return res.data as EmployeeShortRecord
    if (!isMissingShortTableError(res.error)) throw res.error
  }

  const localList = readLocalShorts()
  const updated: EmployeeShortRecord = {
    ...shortRecord,
    amount_paid: nextPaid,
    remaining_balance: nextRemaining,
    status: nextStatus,
    cleared_at: nextRemaining <= 0 ? nowIso : null,
    payment_method: paymentMethod,
    payment_reference: paymentReference?.trim() || shortRecord.payment_reference || null,
    notes: mergedNotes || null,
    updated_at: nowIso,
  }
  writeLocalShorts(localList.map((r) => (r.short_id === shortRecord.short_id ? updated : r)))
  return updated
}

export async function markShortsDeductedInPayroll(params: {
  shortIds: number[]
  payrollId: number | null
  payPeriod: string
}): Promise<void> {
  if (params.shortIds.length === 0) return
  const nowIso = new Date().toISOString()

  if (isSupabaseConfigured() && supabase) {
    let hitMissing = false
    for (const sid of params.shortIds) {
      const { data: existing, error: fetchErr } = await supabase
        .from("employee_shorts")
        .select("amount, notes")
        .eq("short_id", sid)
        .maybeSingle()
      if (fetchErr && isMissingShortTableError(fetchErr)) {
        hitMissing = true
        break
      }
      const totalAmt = Number((existing as { amount?: number } | null)?.amount || 0)
      const oldNotes = (existing as { notes?: string | null } | null)?.notes
      const stampNote = `[Auto-Deducted in Payroll ${params.payPeriod}]`
      const nextNotes = [oldNotes, stampNote].filter(Boolean).join("\n")

      const upd = await supabase
        .from("employee_shorts")
        .update({
          amount_paid: totalAmt,
          remaining_balance: 0,
          status: "deducted_in_payroll",
          payroll_id: params.payrollId,
          deducted_pay_period: params.payPeriod,
          deducted_at: nowIso,
          cleared_at: nowIso,
          payment_method: "payroll_deduction",
          notes: nextNotes,
          updated_at: nowIso,
        })
        .eq("short_id", sid)
      if (upd.error && isMissingShortTableError(upd.error)) {
        hitMissing = true
        break
      }
    }
    if (!hitMissing) return
  }

  const idSet = new Set(params.shortIds)
  const localList = readLocalShorts().map((r) => {
    if (!idSet.has(r.short_id)) return r
    const stampNote = `[Auto-Deducted in Payroll ${params.payPeriod}]`
    return {
      ...r,
      amount_paid: r.amount,
      remaining_balance: 0,
      status: "deducted_in_payroll" as const,
      payroll_id: params.payrollId,
      deducted_pay_period: params.payPeriod,
      deducted_at: nowIso,
      cleared_at: nowIso,
      payment_method: "payroll_deduction",
      notes: [r.notes, stampNote].filter(Boolean).join("\n"),
      updated_at: nowIso,
    }
  })
  writeLocalShorts(localList)
}

export async function deleteEmployeeShort(shortId: number): Promise<void> {
  if (isSupabaseConfigured() && supabase) {
    const res = await supabase.from("employee_shorts").delete().eq("short_id", shortId)
    if (!res.error) return
    if (!isMissingShortTableError(res.error)) throw res.error
  }
  const localList = readLocalShorts().filter((r) => r.short_id !== shortId)
  writeLocalShorts(localList)
}

export function serializeShortsDeductionTag(meta: ShortsPayrollDeductMeta, existingNotes?: string | null): string {
  const cleanNote = (existingNotes || "").trim()
  const tag = `${SHORTS_TAG_OPEN}${JSON.stringify(meta)}${SHORTS_TAG_CLOSE}`
  return cleanNote ? `${tag}\n${cleanNote}` : tag
}

export function parseShortsDeductionTag(notes?: string | null): ShortsPayrollDeductMeta | null {
  if (!notes) return null
  const sIdx = notes.indexOf(SHORTS_TAG_OPEN)
  const eIdx = notes.indexOf(SHORTS_TAG_CLOSE)
  if (sIdx === -1 || eIdx <= sIdx) return null
  try {
    return JSON.parse(notes.slice(sIdx + SHORTS_TAG_OPEN.length, eIdx).trim()) as ShortsPayrollDeductMeta
  } catch {
    return null
  }
}
