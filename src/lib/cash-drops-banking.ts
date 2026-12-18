import { supabase, isSupabaseConfigured, getActiveDbSchema } from "@/lib/supabase"

export interface CashDropRecord {
  drop_id: number
  drop_code: string | null
  station_id: number | null
  pump_shift_id: number | null
  attendant_id: number
  received_by_id: number | null
  received_by_name: string | null
  drop_amount: number
  cash_sales_at_drop: number
  remaining_cash_in_hand: number
  notes_breakdown: string | null
  status: string
  bank_deposit_id: number | null
  drop_time: string
  created_at: string
  attendant?: { full_name?: string | null; username?: string | null } | null
  station?: { station_name?: string | null; station_code?: string | null } | null
}

export interface BankDepositRecord {
  deposit_id: number
  deposit_code: string | null
  station_id: number | null
  deposit_date: string
  bank_name: string
  account_number: string | null
  bank_slip_ref: string | null
  source_type: string
  expected_amount: number
  deposited_amount: number
  bank_statement_amount: number | null
  variance_amount: number
  reconciliation_status: string
  reconciled_at: string | null
  reconciled_by: string | null
  deposited_by_id: number | null
  deposited_by_name: string | null
  includes_cash_drops: number
  includes_debtor_payments: number
  notes: string | null
  created_at: string
  station?: { station_name?: string | null; station_code?: string | null } | null
}

export interface CreateCashDropInput {
  stationId: number | null
  pumpShiftId?: number | null
  attendantId: number
  receivedById?: number | null
  receivedByName?: string | null
  dropAmount: number
  cashSalesAtDrop: number
  remainingCashInHand: number
  notesBreakdown?: string | null
  status?: string
  dropTime?: string
}

export interface CreateBankDepositInput {
  stationId: number | null
  depositDate: string
  bankName: string
  accountNumber?: string | null
  bankSlipRef?: string | null
  sourceType: string
  expectedAmount: number
  depositedAmount: number
  bankStatementAmount?: number | null
  reconciliationStatus?: string
  reconciledBy?: string | null
  depositedById?: number | null
  depositedByName?: string | null
  includesCashDrops?: number
  includesDebtorPayments?: number
  notes?: string | null
  markDropIds?: number[]
}

export interface DebtorPaymentForBank {
  credit_payment_id: number
  credit_customer_id: number
  amount: number
  payment_method: string
  reference_number: string | null
  notes: string | null
  received_by: string | null
  created_at: string
  customer_name?: string
}

export interface BankingSaleRow {
  sale_id?: number
  station_id?: number | null
  attendant_id?: number | null
  pump_shift_id?: number | null
  amount?: number | null
  total_amount?: number | null
  payment_method?: string | null
  transaction_status?: string | null
  created_at?: string | null
  sale_time?: string | null
}

export interface BankingNonFuelSaleRow {
  sale_id?: number
  station_id?: number | null
  attendant_id?: number | null
  total_amount?: number | null
  payment_method?: string | null
  created_at?: string | null
  sale_time?: string | null
}

export interface BankingExpenseRow {
  expense_id?: number
  station_id?: number | null
  amount?: number | null
  status?: string | null
  expense_date?: string | null
  created_at?: string | null
}

export interface BankingPumpShiftRow {
  pump_shift_id: number
  station_id?: number | null
  pump_id?: number | null
  attendant_id?: number | null
  opening_time?: string | null
  closing_time?: string | null
  is_closed?: boolean
  cash_sales?: number | null
  actual_cash_collected?: number | null
  amount_received?: number | null
}

export interface DailyReconciliationRow {
  dateKey: string
  forecourtCashSales: number
  cashDropsTotal: number
  cashDropsCount: number
  closingCashCollected: number
  debtorCashAndCheque: number
  debtorBankEft: number
  debtorMpesa: number
  paidExpenses: number
  expectedCashPoolToBank: number
  bankedAmount: number
  bankStatementConfirmed: number
  unbankedCashSafe: number
  bankVariance: number
  status: "balanced" | "unbanked" | "shortage" | "surplus"
}

export interface OverallReconciliationSummary {
  forecourtCashSales: number
  cashDropsTotal: number
  cashDropsCount: number
  unbankedDropsTotal: number
  cashRemainingWithAttendants: number
  debtorCashAndCheque: number
  debtorBankEft: number
  debtorMpesa: number
  totalDebtorCollections: number
  paidExpenses: number
  expectedTotalCashPool: number
  totalDepositedToBank: number
  totalBankStatementConfirmed: number
  reconciledDepositCount: number
  pendingReconcileCount: number
  unbankedCashInSafe: number
  bankReconciliationVariance: number
  totalBankAndSafeCovered: number
  dailyRows: DailyReconciliationRow[]
}

export function buildCashDropsOnlySql(schema?: string | null): string {
  const s = (schema || getActiveDbSchema() || "public").replace(/[^a-zA-Z0-9_]/g, "") || "public"
  return `-- ============================================================================
-- ALPHA ENERGY POS — PUMP ATTENDANT CASH DROPS TO OFFICE SAFE
-- Target Schema: "${s}"
-- ============================================================================
CREATE TABLE IF NOT EXISTS "${s}".cash_drops (
  drop_id SERIAL PRIMARY KEY,
  drop_code VARCHAR(50) UNIQUE,
  station_id INTEGER REFERENCES "${s}".stations(station_id),
  pump_shift_id INTEGER REFERENCES "${s}".pump_shifts(pump_shift_id),
  attendant_id INTEGER NOT NULL REFERENCES "${s}".users_new(user_id),
  received_by_id INTEGER REFERENCES "${s}".users_new(user_id),
  received_by_name VARCHAR(120),
  drop_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  cash_sales_at_drop NUMERIC(12,2) DEFAULT 0,
  remaining_cash_in_hand NUMERIC(12,2) DEFAULT 0,
  notes_breakdown TEXT,
  status VARCHAR(30) NOT NULL DEFAULT 'confirmed',
  bank_deposit_id INTEGER,
  drop_time TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_${s}_cash_drops_attendant ON "${s}".cash_drops (attendant_id, drop_time DESC);
CREATE INDEX IF NOT EXISTS idx_${s}_cash_drops_shift ON "${s}".cash_drops (pump_shift_id);
GRANT USAGE ON SCHEMA "${s}" TO anon, authenticated, service_role;
GRANT ALL ON "${s}".cash_drops TO anon, authenticated, service_role;
GRANT ALL ON SEQUENCE "${s}".cash_drops_drop_id_seq TO anon, authenticated, service_role;
ALTER TABLE "${s}".cash_drops ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "allow_all_cash_drops_${s}_policy" ON "${s}".cash_drops;
CREATE POLICY "allow_all_cash_drops_${s}_policy" ON "${s}".cash_drops FOR ALL USING (true) WITH CHECK (true);`
}

export function buildBankingOnlySql(schema?: string | null): string {
  const s = (schema || getActiveDbSchema() || "public").replace(/[^a-zA-Z0-9_]/g, "") || "public"
  return `-- ============================================================================
-- ALPHA ENERGY POS — MANAGER OFFICE BANKING & STATEMENT RECONCILIATION
-- Target Schema: "${s}"
-- ============================================================================
CREATE TABLE IF NOT EXISTS "${s}".bank_deposits (
  deposit_id SERIAL PRIMARY KEY,
  deposit_code VARCHAR(50) UNIQUE,
  station_id INTEGER REFERENCES "${s}".stations(station_id),
  deposit_date DATE NOT NULL DEFAULT CURRENT_DATE,
  bank_name VARCHAR(120) NOT NULL,
  account_number VARCHAR(80),
  bank_slip_ref VARCHAR(100),
  source_type VARCHAR(40) NOT NULL DEFAULT 'office_cash_sales',
  expected_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  deposited_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  bank_statement_amount NUMERIC(12,2),
  variance_amount NUMERIC(12,2) DEFAULT 0,
  reconciliation_status VARCHAR(30) NOT NULL DEFAULT 'deposited',
  reconciled_at TIMESTAMPTZ,
  reconciled_by VARCHAR(120),
  deposited_by_id INTEGER REFERENCES "${s}".users_new(user_id),
  deposited_by_name VARCHAR(120),
  includes_cash_drops NUMERIC(12,2) DEFAULT 0,
  includes_debtor_payments NUMERIC(12,2) DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_${s}_bank_deposits_date ON "${s}".bank_deposits (deposit_date DESC);
GRANT USAGE ON SCHEMA "${s}" TO anon, authenticated, service_role;
GRANT ALL ON "${s}".bank_deposits TO anon, authenticated, service_role;
GRANT ALL ON SEQUENCE "${s}".bank_deposits_deposit_id_seq TO anon, authenticated, service_role;
ALTER TABLE "${s}".bank_deposits ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "allow_all_bank_deposits_${s}_policy" ON "${s}".bank_deposits;
CREATE POLICY "allow_all_bank_deposits_${s}_policy" ON "${s}".bank_deposits FOR ALL USING (true) WITH CHECK (true);`
}

export interface BankAccountSummary {
  bankKey: string
  bankName: string
  accountNumber: string
  depositCount: number
  totalDeposited: number
  totalStatementConfirmed: number
  varianceAmount: number
  reconciledCount: number
  pendingCount: number
  lastDepositDate: string
}

export function buildBankAccountSummaries(deposits: BankDepositRecord[]): BankAccountSummary[] {
  const map = new Map<string, BankAccountSummary>()
  deposits.forEach((d) => {
    const bankName = (d.bank_name || "Unknown Bank").trim()
    const acct = (d.account_number || "").trim()
    const key = `${bankName.toLowerCase()}::${acct.toLowerCase()}`
    const existing = map.get(key) || {
      bankKey: key,
      bankName,
      accountNumber: acct || "Main Account",
      depositCount: 0,
      totalDeposited: 0,
      totalStatementConfirmed: 0,
      varianceAmount: 0,
      reconciledCount: 0,
      pendingCount: 0,
      lastDepositDate: d.deposit_date || "",
    }
    const depAmt = Number(d.deposited_amount || 0)
    const stmtAmt = d.bank_statement_amount != null ? Number(d.bank_statement_amount) : 0
    existing.depositCount += 1
    existing.totalDeposited += depAmt
    existing.totalStatementConfirmed += stmtAmt
    existing.varianceAmount += Number(d.variance_amount || 0)
    if (d.reconciliation_status === "reconciled") existing.reconciledCount += 1
    else existing.pendingCount += 1
    if ((d.deposit_date || "") > existing.lastDepositDate) {
      existing.lastDepositDate = d.deposit_date || existing.lastDepositDate
    }
    map.set(key, existing)
  })
  return Array.from(map.values()).sort((a, b) => b.totalDeposited - a.totalDeposited)
}

/**
 * Generates idempotent SQL for `cash_drops` & `bank_deposits` tables
 * in the currently active Supabase schema (`public`, `stn_riva`, etc.).
 */
export function buildCashDropsAndBankingSql(schema?: string | null, includeGrants = true): string {
  const s = (schema || getActiveDbSchema() || "public").replace(/[^a-zA-Z0-9_]/g, "") || "public"
  const grantBlock = includeGrants
    ? `
GRANT USAGE ON SCHEMA "${s}" TO anon, authenticated, service_role;
GRANT ALL ON "${s}".cash_drops TO anon, authenticated, service_role;
GRANT ALL ON "${s}".bank_deposits TO anon, authenticated, service_role;
GRANT ALL ON SEQUENCE "${s}".cash_drops_drop_id_seq TO anon, authenticated, service_role;
GRANT ALL ON SEQUENCE "${s}".bank_deposits_deposit_id_seq TO anon, authenticated, service_role;

ALTER TABLE "${s}".cash_drops ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "allow_all_cash_drops_${s}_policy" ON "${s}".cash_drops;
CREATE POLICY "allow_all_cash_drops_${s}_policy" ON "${s}".cash_drops FOR ALL USING (true) WITH CHECK (true);

ALTER TABLE "${s}".bank_deposits ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "allow_all_bank_deposits_${s}_policy" ON "${s}".bank_deposits;
CREATE POLICY "allow_all_bank_deposits_${s}_policy" ON "${s}".bank_deposits FOR ALL USING (true) WITH CHECK (true);`
    : ""

  return `-- ============================================================================
-- ALPHA ENERGY POS — INDIVIDUAL CASH DROPS & DAILY BANKING RECONCILIATION
-- Target Schema: "${s}"
-- ============================================================================

CREATE TABLE IF NOT EXISTS "${s}".bank_deposits (
  deposit_id SERIAL PRIMARY KEY,
  deposit_code VARCHAR(50) UNIQUE,
  station_id INTEGER REFERENCES "${s}".stations(station_id),
  deposit_date DATE NOT NULL DEFAULT CURRENT_DATE,
  bank_name VARCHAR(120) NOT NULL,
  account_number VARCHAR(80),
  bank_slip_ref VARCHAR(100),
  source_type VARCHAR(40) NOT NULL DEFAULT 'mixed_cash',
  expected_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  deposited_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  bank_statement_amount NUMERIC(12,2),
  variance_amount NUMERIC(12,2) DEFAULT 0,
  reconciliation_status VARCHAR(30) NOT NULL DEFAULT 'deposited',
  reconciled_at TIMESTAMPTZ,
  reconciled_by VARCHAR(120),
  deposited_by_id INTEGER REFERENCES "${s}".users_new(user_id),
  deposited_by_name VARCHAR(120),
  includes_cash_drops NUMERIC(12,2) DEFAULT 0,
  includes_debtor_payments NUMERIC(12,2) DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "${s}".cash_drops (
  drop_id SERIAL PRIMARY KEY,
  drop_code VARCHAR(50) UNIQUE,
  station_id INTEGER REFERENCES "${s}".stations(station_id),
  pump_shift_id INTEGER REFERENCES "${s}".pump_shifts(pump_shift_id),
  attendant_id INTEGER NOT NULL REFERENCES "${s}".users_new(user_id),
  received_by_id INTEGER REFERENCES "${s}".users_new(user_id),
  received_by_name VARCHAR(120),
  drop_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  cash_sales_at_drop NUMERIC(12,2) DEFAULT 0,
  remaining_cash_in_hand NUMERIC(12,2) DEFAULT 0,
  notes_breakdown TEXT,
  status VARCHAR(30) NOT NULL DEFAULT 'confirmed',
  bank_deposit_id INTEGER REFERENCES "${s}".bank_deposits(deposit_id) ON DELETE SET NULL,
  drop_time TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_${s}_cash_drops_attendant ON "${s}".cash_drops (attendant_id, drop_time DESC);
CREATE INDEX IF NOT EXISTS idx_${s}_cash_drops_shift ON "${s}".cash_drops (pump_shift_id);
CREATE INDEX IF NOT EXISTS idx_${s}_bank_deposits_date ON "${s}".bank_deposits (deposit_date DESC);${grantBlock}`
}

function isMissingTableError(error: unknown): boolean {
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

function getSchemaTag(): string {
  return (getActiveDbSchema() || "public").replace(/[^a-zA-Z0-9_]/g, "") || "public"
}

function readLocalStore<T>(prefix: string): T[] {
  if (typeof window === "undefined") return []
  try {
    const raw = window.localStorage.getItem(`${prefix}${getSchemaTag()}`)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as T[]) : []
  } catch {
    return []
  }
}

function writeLocalStore<T>(prefix: string, rows: T[]): void {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(`${prefix}${getSchemaTag()}`, JSON.stringify(rows))
  } catch {
    // Ignore storage quota errors
  }
}

const LOCAL_DROPS_PREFIX = "alpha_energy_cash_drops_v1_"
const LOCAL_DEPOSITS_PREFIX = "alpha_energy_bank_deposits_v1_"
const CASH_DROPS_TAG_OPEN = "[CASH_DROPS]"
const CASH_DROPS_TAG_CLOSE = "[/CASH_DROPS]"

export function parseCashDropsFromHandoverNotes(
  notes: string | null | undefined,
  shiftMeta?: { pump_shift_id?: number; station_id?: number | null; attendant_id?: number }
): CashDropRecord[] {
  if (!notes) return []
  const sIdx = notes.indexOf(CASH_DROPS_TAG_OPEN)
  const eIdx = notes.indexOf(CASH_DROPS_TAG_CLOSE)
  if (sIdx === -1 || eIdx <= sIdx) return []
  try {
    const raw = notes.slice(sIdx + CASH_DROPS_TAG_OPEN.length, eIdx).trim()
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.map((item, idx) => ({
      drop_id: Number(item.drop_id ?? item.dropId ?? -(idx + 1)),
      drop_code: (item.drop_code ?? item.dropCode ?? null) as string | null,
      station_id: (item.station_id ?? item.stationId ?? shiftMeta?.station_id ?? null) as number | null,
      pump_shift_id: (item.pump_shift_id ?? item.pumpShiftId ?? shiftMeta?.pump_shift_id ?? null) as number | null,
      attendant_id: Number(item.attendant_id ?? item.attendantId ?? shiftMeta?.attendant_id ?? 0),
      received_by_id: (item.received_by_id ?? null) as number | null,
      received_by_name: (item.received_by_name ?? item.receivedByName ?? "Station Office") as string | null,
      drop_amount: Number(item.drop_amount ?? item.dropAmount ?? 0),
      cash_sales_at_drop: Number(item.cash_sales_at_drop ?? item.cashSalesAtDrop ?? 0),
      remaining_cash_in_hand: Number(item.remaining_cash_in_hand ?? item.remainingCashInHand ?? 0),
      notes_breakdown: (item.notes_breakdown ?? item.notesBreakdown ?? null) as string | null,
      status: String(item.status ?? "confirmed"),
      bank_deposit_id: (item.bank_deposit_id ?? item.bankDepositId ?? null) as number | null,
      drop_time: String(item.drop_time ?? item.dropTime ?? item.created_at ?? new Date().toISOString()),
      created_at: String(item.created_at ?? item.createdAt ?? item.drop_time ?? new Date().toISOString()),
    }))
  } catch {
    return []
  }
}

export function upsertCashDropsTagInNotes(existingNotes: string | null | undefined, drops: CashDropRecord[]): string {
  const withoutTag = (existingNotes || "").replace(/\[CASH_DROPS\][\s\S]*?\[\/CASH_DROPS\]\s*/g, "").trim()
  if (drops.length === 0) return withoutTag
  const compact = drops.map((d) => ({
    drop_id: d.drop_id,
    drop_code: d.drop_code,
    station_id: d.station_id,
    pump_shift_id: d.pump_shift_id,
    attendant_id: d.attendant_id,
    received_by_name: d.received_by_name,
    drop_amount: d.drop_amount,
    cash_sales_at_drop: d.cash_sales_at_drop,
    remaining_cash_in_hand: d.remaining_cash_in_hand,
    notes_breakdown: d.notes_breakdown,
    status: d.status,
    bank_deposit_id: d.bank_deposit_id,
    drop_time: d.drop_time,
    created_at: d.created_at,
  }))
  const tag = `${CASH_DROPS_TAG_OPEN}${JSON.stringify(compact)}${CASH_DROPS_TAG_CLOSE}`
  return withoutTag ? `${tag}\n${withoutTag}` : tag
}

export function generateDropCode(): string {
  const now = new Date()
  const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`
  const rand = Math.floor(1000 + Math.random() * 9000)
  return `DRP-${ymd}-${rand}`
}

export function generateDepositCode(): string {
  const now = new Date()
  const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`
  const rand = Math.floor(1000 + Math.random() * 9000)
  return `BNK-${ymd}-${rand}`
}

export async function fetchCashDrops(options?: {
  stationId?: number | null
  attendantId?: number | null
  pumpShiftId?: number | null
  limit?: number
}): Promise<{ drops: CashDropRecord[]; tableMissing: boolean }> {
  if (!isSupabaseConfigured() || !supabase) return { drops: [], tableMissing: false }

  const dedup = new Map<string, CashDropRecord>()
  const addRow = (row: CashDropRecord) => {
    const key = row.drop_code || `id-${row.drop_id}`
    if (!dedup.has(key)) dedup.set(key, row)
  }

  // Also fetch any [CASH_DROPS] embedded in pump_shifts.handover_notes (works seamlessly when cash_drops table isn't created yet)
  const loadEmbeddedShiftDrops = async (): Promise<CashDropRecord[]> => {
    if (!supabase) return []
    try {
      let sq = supabase
        .from("pump_shifts")
        .select("pump_shift_id, station_id, attendant_id, handover_notes, attendant:users_new(full_name, username), station:stations(station_name, station_code)")
        .ilike("handover_notes", "%[CASH_DROPS]%")
        .order("opening_time", { ascending: false })
        .limit(400)
      if (options?.stationId) sq = sq.eq("station_id", options.stationId)
      if (options?.attendantId) sq = sq.eq("attendant_id", options.attendantId)
      if (options?.pumpShiftId) sq = sq.eq("pump_shift_id", options.pumpShiftId)
      const sRes = await sq
      if (sRes.error || !sRes.data) return []
      const out: CashDropRecord[] = []
      ;(sRes.data as Array<Record<string, unknown>>).forEach((sh) => {
        const attObj = Array.isArray(sh.attendant) ? sh.attendant[0] : sh.attendant
        const stObj = Array.isArray(sh.station) ? sh.station[0] : sh.station
        const list = parseCashDropsFromHandoverNotes(sh.handover_notes as string | null, {
          pump_shift_id: Number(sh.pump_shift_id),
          station_id: sh.station_id ? Number(sh.station_id) : null,
          attendant_id: Number(sh.attendant_id || 0),
        })
        list.forEach((d) => {
          out.push({
            ...d,
            attendant: (attObj as CashDropRecord["attendant"]) || d.attendant,
            station: (stObj as CashDropRecord["station"]) || d.station,
          })
        })
      })
      return out
    } catch {
      return []
    }
  }

  try {
    let query = supabase
      .from("cash_drops")
      .select("*, attendant:users_new!cash_drops_attendant_id_fkey(full_name, username), station:stations(station_name, station_code)")
      .order("drop_time", { ascending: false })
      .limit(options?.limit ?? 1000)

    if (options?.stationId) query = query.eq("station_id", options.stationId)
    if (options?.attendantId) query = query.eq("attendant_id", options.attendantId)
    if (options?.pumpShiftId) query = query.eq("pump_shift_id", options.pumpShiftId)

    const [res, shiftEmbedded] = await Promise.all([query, loadEmbeddedShiftDrops()])
    if (res.error) {
      if (isMissingTableError(res.error)) {
        let localRows = readLocalStore<CashDropRecord>(LOCAL_DROPS_PREFIX)
        if (options?.stationId) localRows = localRows.filter((r) => r.station_id === options.stationId)
        if (options?.attendantId) localRows = localRows.filter((r) => r.attendant_id === options.attendantId)
        if (options?.pumpShiftId) localRows = localRows.filter((r) => r.pump_shift_id === options.pumpShiftId)
        shiftEmbedded.forEach(addRow)
        localRows.forEach(addRow)
        return {
          drops: Array.from(dedup.values())
            .sort((a, b) => new Date(b.drop_time || b.created_at).getTime() - new Date(a.drop_time || a.created_at).getTime())
            .slice(0, options?.limit ?? 1000),
          tableMissing: false,
        }
      }
      // Fallback query without FK hint in case constraint name differs
      let plainQuery = supabase
        .from("cash_drops")
        .select("*")
        .order("drop_time", { ascending: false })
        .limit(options?.limit ?? 1000)
      if (options?.stationId) plainQuery = plainQuery.eq("station_id", options.stationId)
      if (options?.attendantId) plainQuery = plainQuery.eq("attendant_id", options.attendantId)
      if (options?.pumpShiftId) plainQuery = plainQuery.eq("pump_shift_id", options.pumpShiftId)
      const fallback = await plainQuery
      if (fallback.error) {
        if (isMissingTableError(fallback.error)) {
          let localRows = readLocalStore<CashDropRecord>(LOCAL_DROPS_PREFIX)
          if (options?.stationId) localRows = localRows.filter((r) => r.station_id === options.stationId)
          if (options?.attendantId) localRows = localRows.filter((r) => r.attendant_id === options.attendantId)
          if (options?.pumpShiftId) localRows = localRows.filter((r) => r.pump_shift_id === options.pumpShiftId)
          shiftEmbedded.forEach(addRow)
          localRows.forEach(addRow)
          return {
            drops: Array.from(dedup.values())
              .sort((a, b) => new Date(b.drop_time || b.created_at).getTime() - new Date(a.drop_time || a.created_at).getTime())
              .slice(0, options?.limit ?? 1000),
            tableMissing: false,
          }
        }
        throw fallback.error
      }
      ;((fallback.data || []) as CashDropRecord[]).forEach(addRow)
      shiftEmbedded.forEach(addRow)
      return {
        drops: Array.from(dedup.values()).sort(
          (a, b) => new Date(b.drop_time || b.created_at).getTime() - new Date(a.drop_time || a.created_at).getTime()
        ),
        tableMissing: false,
      }
    }

    const rows = ((res.data || []) as Array<Record<string, unknown>>).map((row) => ({
      ...(row as unknown as CashDropRecord),
      attendant: Array.isArray(row.attendant) ? (row.attendant[0] as CashDropRecord["attendant"]) : (row.attendant as CashDropRecord["attendant"]),
      station: Array.isArray(row.station) ? (row.station[0] as CashDropRecord["station"]) : (row.station as CashDropRecord["station"]),
    }))
    rows.forEach(addRow)
    shiftEmbedded.forEach(addRow)
    return {
      drops: Array.from(dedup.values()).sort(
        (a, b) => new Date(b.drop_time || b.created_at).getTime() - new Date(a.drop_time || a.created_at).getTime()
      ),
      tableMissing: false,
    }
  } catch (err) {
    if (isMissingTableError(err)) {
      const shiftEmbedded = await loadEmbeddedShiftDrops()
      let localRows = readLocalStore<CashDropRecord>(LOCAL_DROPS_PREFIX)
      if (options?.stationId) localRows = localRows.filter((r) => r.station_id === options.stationId)
      if (options?.attendantId) localRows = localRows.filter((r) => r.attendant_id === options.attendantId)
      if (options?.pumpShiftId) localRows = localRows.filter((r) => r.pump_shift_id === options.pumpShiftId)
      shiftEmbedded.forEach(addRow)
      localRows.forEach(addRow)
      return {
        drops: Array.from(dedup.values())
          .sort((a, b) => new Date(b.drop_time || b.created_at).getTime() - new Date(a.drop_time || a.created_at).getTime())
          .slice(0, options?.limit ?? 1000),
        tableMissing: false,
      }
    }
    throw err
  }
}

export async function insertCashDrop(input: CreateCashDropInput): Promise<CashDropRecord> {
  const nowIso = new Date().toISOString()
  const payload = {
    drop_code: generateDropCode(),
    station_id: input.stationId || null,
    pump_shift_id: input.pumpShiftId || null,
    attendant_id: input.attendantId,
    received_by_id: input.receivedById || null,
    received_by_name: input.receivedByName?.trim() || "Station Office",
    drop_amount: Number(Number(input.dropAmount || 0).toFixed(2)),
    cash_sales_at_drop: Number(Number(input.cashSalesAtDrop || 0).toFixed(2)),
    remaining_cash_in_hand: Number(Math.max(0, Number(input.remainingCashInHand || 0)).toFixed(2)),
    notes_breakdown: input.notesBreakdown?.trim() || null,
    status: input.status || "confirmed",
    drop_time: input.dropTime || nowIso,
  }

  if (isSupabaseConfigured() && supabase) {
    const res = await supabase.from("cash_drops").insert(payload).select("*").single()
    if (!res.error) return res.data as CashDropRecord
    if (!isMissingTableError(res.error)) throw res.error

    // Fallback: persist inside active/latest pump_shift.handover_notes so mobile & web stay synced
    let targetShiftId = input.pumpShiftId || null
    let existingNotes: string | null = null
    if (targetShiftId) {
      const shRes = await supabase
        .from("pump_shifts")
        .select("pump_shift_id, handover_notes")
        .eq("pump_shift_id", targetShiftId)
        .maybeSingle()
      existingNotes = (shRes.data as { handover_notes?: string | null } | null)?.handover_notes ?? null
    } else {
      const shRes = await supabase
        .from("pump_shifts")
        .select("pump_shift_id, handover_notes")
        .eq("attendant_id", input.attendantId)
        .order("is_closed", { ascending: true })
        .order("opening_time", { ascending: false })
        .limit(1)
        .maybeSingle()
      if (shRes.data) {
        targetShiftId = Number((shRes.data as { pump_shift_id: number }).pump_shift_id)
        existingNotes = (shRes.data as { handover_notes?: string | null }).handover_notes ?? null
      }
    }

    if (targetShiftId) {
      const created: CashDropRecord = {
        drop_id: -Date.now(),
        ...payload,
        pump_shift_id: targetShiftId,
        bank_deposit_id: null,
        created_at: nowIso,
      }
      const prevDrops = parseCashDropsFromHandoverNotes(existingNotes, {
        pump_shift_id: targetShiftId,
        station_id: input.stationId,
        attendant_id: input.attendantId,
      })
      const nextNotes = upsertCashDropsTagInNotes(existingNotes, [created, ...prevDrops])
      const upd = await supabase
        .from("pump_shifts")
        .update({ handover_notes: nextNotes })
        .eq("pump_shift_id", targetShiftId)
      if (!upd.error) return created
    }
  }

  const localList = readLocalStore<CashDropRecord>(LOCAL_DROPS_PREFIX)
  const nextId = localList.reduce((mx, r) => Math.max(mx, Number(r.drop_id || 0)), 0) + 1
  const created: CashDropRecord = {
    drop_id: nextId,
    ...payload,
    bank_deposit_id: null,
    created_at: nowIso,
  }
  writeLocalStore(LOCAL_DROPS_PREFIX, [created, ...localList])
  return created
}

export async function deleteCashDrop(dropId: number): Promise<void> {
  if (isSupabaseConfigured() && supabase) {
    if (dropId > 0) {
      const res = await supabase.from("cash_drops").delete().eq("drop_id", dropId)
      if (!res.error) return
      if (!isMissingTableError(res.error)) throw res.error
    } else {
      const shRes = await supabase
        .from("pump_shifts")
        .select("pump_shift_id, handover_notes")
        .ilike("handover_notes", "%[CASH_DROPS]%")
        .limit(200)
      if (!shRes.error && shRes.data) {
        for (const sh of shRes.data as Array<{ pump_shift_id: number; handover_notes: string | null }>) {
          const parsed = parseCashDropsFromHandoverNotes(sh.handover_notes)
          const next = parsed.filter((d) => d.drop_id !== dropId)
          if (next.length !== parsed.length) {
            await supabase
              .from("pump_shifts")
              .update({ handover_notes: upsertCashDropsTagInNotes(sh.handover_notes, next) })
              .eq("pump_shift_id", sh.pump_shift_id)
            return
          }
        }
      }
    }
  }
  const localList = readLocalStore<CashDropRecord>(LOCAL_DROPS_PREFIX).filter((r) => r.drop_id !== dropId)
  writeLocalStore(LOCAL_DROPS_PREFIX, localList)
}

export async function fetchBankDeposits(options?: {
  stationId?: number | null
  limit?: number
}): Promise<{ deposits: BankDepositRecord[]; tableMissing: boolean }> {
  if (!isSupabaseConfigured() || !supabase) return { deposits: [], tableMissing: false }
  try {
    let query = supabase
      .from("bank_deposits")
      .select("*, station:stations(station_name, station_code)")
      .order("deposit_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(options?.limit ?? 500)

    if (options?.stationId) query = query.eq("station_id", options.stationId)

    const res = await query
    if (res.error) {
      if (isMissingTableError(res.error)) {
        let localRows = readLocalStore<BankDepositRecord>(LOCAL_DEPOSITS_PREFIX)
        if (options?.stationId) localRows = localRows.filter((r) => r.station_id === options.stationId)
        return { deposits: localRows.slice(0, options?.limit ?? 500), tableMissing: false }
      }
      const plain = await supabase
        .from("bank_deposits")
        .select("*")
        .order("deposit_date", { ascending: false })
        .limit(options?.limit ?? 500)
      if (plain.error) {
        if (isMissingTableError(plain.error)) {
          let localRows = readLocalStore<BankDepositRecord>(LOCAL_DEPOSITS_PREFIX)
          if (options?.stationId) localRows = localRows.filter((r) => r.station_id === options.stationId)
          return { deposits: localRows.slice(0, options?.limit ?? 500), tableMissing: false }
        }
        throw plain.error
      }
      return { deposits: (plain.data || []) as BankDepositRecord[], tableMissing: false }
    }

    const rows = ((res.data || []) as Array<Record<string, unknown>>).map((row) => ({
      ...(row as unknown as BankDepositRecord),
      station: Array.isArray(row.station) ? (row.station[0] as BankDepositRecord["station"]) : (row.station as BankDepositRecord["station"]),
    }))
    return { deposits: rows, tableMissing: false }
  } catch (err) {
    if (isMissingTableError(err)) {
      let localRows = readLocalStore<BankDepositRecord>(LOCAL_DEPOSITS_PREFIX)
      if (options?.stationId) localRows = localRows.filter((r) => r.station_id === options.stationId)
      return { deposits: localRows.slice(0, options?.limit ?? 500), tableMissing: false }
    }
    throw err
  }
}

export async function insertBankDeposit(input: CreateBankDepositInput): Promise<BankDepositRecord> {
  const deposited = Number(Number(input.depositedAmount || 0).toFixed(2))
  const expected = Number(Number(input.expectedAmount || 0).toFixed(2))
  const statementAmt = input.bankStatementAmount != null ? Number(Number(input.bankStatementAmount).toFixed(2)) : null
  const variance = statementAmt != null ? Number((statementAmt - expected).toFixed(2)) : Number((deposited - expected).toFixed(2))
  const nowIso = new Date().toISOString()

  const payload = {
    deposit_code: generateDepositCode(),
    station_id: input.stationId || null,
    deposit_date: input.depositDate,
    bank_name: input.bankName.trim(),
    account_number: input.accountNumber?.trim() || null,
    bank_slip_ref: input.bankSlipRef?.trim() || null,
    source_type: input.sourceType || "mixed_cash",
    expected_amount: expected,
    deposited_amount: deposited,
    bank_statement_amount: statementAmt,
    variance_amount: variance,
    reconciliation_status: input.reconciliationStatus || (statementAmt != null ? (Math.abs(variance) < 1 ? "reconciled" : "discrepancy") : "deposited"),
    reconciled_at: statementAmt != null ? nowIso : null,
    reconciled_by: input.reconciledBy?.trim() || null,
    deposited_by_id: input.depositedById || null,
    deposited_by_name: input.depositedByName?.trim() || null,
    includes_cash_drops: Number(Number(input.includesCashDrops || 0).toFixed(2)),
    includes_debtor_payments: Number(Number(input.includesDebtorPayments || 0).toFixed(2)),
    notes: input.notes?.trim() || null,
  }

  if (isSupabaseConfigured() && supabase) {
    const res = await supabase.from("bank_deposits").insert(payload).select("*").single()
    if (!res.error) {
      const created = res.data as BankDepositRecord
      if (input.markDropIds && input.markDropIds.length > 0 && created.deposit_id) {
        await supabase
          .from("cash_drops")
          .update({ status: "banked", bank_deposit_id: created.deposit_id })
          .in("drop_id", input.markDropIds)
      }
      return created
    }
    if (!isMissingTableError(res.error)) throw res.error
  }

  const localList = readLocalStore<BankDepositRecord>(LOCAL_DEPOSITS_PREFIX)
  const nextId = localList.reduce((mx, r) => Math.max(mx, Number(r.deposit_id || 0)), 0) + 1
  const created: BankDepositRecord = {
    deposit_id: nextId,
    ...payload,
    created_at: nowIso,
  }
  writeLocalStore(LOCAL_DEPOSITS_PREFIX, [created, ...localList])
  return created
}

export async function reconcileBankDeposit(params: {
  depositId: number
  bankStatementAmount: number
  expectedAmount: number
  bankSlipRef?: string | null
  reconciledBy: string
  notes?: string | null
}): Promise<BankDepositRecord> {
  const stmt = Number(Number(params.bankStatementAmount || 0).toFixed(2))
  const variance = Number((stmt - Number(params.expectedAmount || 0)).toFixed(2))
  const status = Math.abs(variance) < 1 ? "reconciled" : "discrepancy"
  const nowIso = new Date().toISOString()

  const updatePayload: Record<string, unknown> = {
    bank_statement_amount: stmt,
    variance_amount: variance,
    reconciliation_status: status,
    reconciled_at: nowIso,
    reconciled_by: params.reconciledBy.trim() || "Finance Manager",
  }
  if (params.bankSlipRef !== undefined) updatePayload.bank_slip_ref = params.bankSlipRef?.trim() || null
  if (params.notes !== undefined) updatePayload.notes = params.notes?.trim() || null

  if (isSupabaseConfigured() && supabase) {
    const res = await supabase
      .from("bank_deposits")
      .update(updatePayload)
      .eq("deposit_id", params.depositId)
      .select("*")
      .single()
    if (!res.error) return res.data as BankDepositRecord
    if (!isMissingTableError(res.error)) throw res.error
  }

  const localList = readLocalStore<BankDepositRecord>(LOCAL_DEPOSITS_PREFIX)
  let updated: BankDepositRecord | null = null
  const nextList = localList.map((r) => {
    if (r.deposit_id !== params.depositId) return r
    updated = {
      ...r,
      bank_statement_amount: stmt,
      variance_amount: variance,
      reconciliation_status: status,
      reconciled_at: nowIso,
      reconciled_by: params.reconciledBy.trim() || "Finance Manager",
      ...(params.bankSlipRef !== undefined ? { bank_slip_ref: params.bankSlipRef?.trim() || null } : {}),
      ...(params.notes !== undefined ? { notes: params.notes?.trim() || null } : {}),
    }
    return updated
  })
  writeLocalStore(LOCAL_DEPOSITS_PREFIX, nextList)
  if (!updated) throw new Error("Bank deposit record not found")
  return updated
}

export async function deleteBankDeposit(depositId: number): Promise<void> {
  if (isSupabaseConfigured() && supabase) {
    const chk = await supabase
      .from("cash_drops")
      .update({ status: "confirmed", bank_deposit_id: null })
      .eq("bank_deposit_id", depositId)
    if (!chk.error || isMissingTableError(chk.error)) {
      const res = await supabase.from("bank_deposits").delete().eq("deposit_id", depositId)
      if (!res.error) return
      if (!isMissingTableError(res.error)) throw res.error
    } else {
      throw chk.error
    }
  }
  const localDeps = readLocalStore<BankDepositRecord>(LOCAL_DEPOSITS_PREFIX).filter((r) => r.deposit_id !== depositId)
  writeLocalStore(LOCAL_DEPOSITS_PREFIX, localDeps)
}

export function toEatDateKey(raw?: string | null): string {
  if (!raw) return ""
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return String(raw).slice(0, 10)
  // Format cleanly in Africa/Nairobi (+03:00)
  const eatMs = d.getTime() + 3 * 3600 * 1000
  return new Date(eatMs).toISOString().slice(0, 10)
}

function isCashSaleMethod(paymentMethod?: string | null, status?: string | null): boolean {
  const pm = (paymentMethod || "").trim().toLowerCase()
  const st = (status || "").trim().toLowerCase()
  if (st === "failed" || st === "cancelled" || st === "pending" || st === "credit") return false
  if (["mpesa", "c2b", "stk", "credit", "visa", "card", "visa_card", "pdq", "debit_card", "credit_card", "bank_card"].includes(pm)) {
    return false
  }
  return true
}

export function computeCashAndBankReconciliation(params: {
  drops: CashDropRecord[]
  deposits: BankDepositRecord[]
  fuelSales: BankingSaleRow[]
  lubeSales: BankingNonFuelSaleRow[]
  gasSales: BankingNonFuelSaleRow[]
  debtorPayments: DebtorPaymentForBank[]
  expenses: BankingExpenseRow[]
  pumpShifts: BankingPumpShiftRow[]
  fromDate: string
  toDate: string
  stationId?: number | null
}): OverallReconciliationSummary {
  const {
    drops,
    deposits,
    fuelSales,
    lubeSales,
    gasSales,
    debtorPayments,
    expenses,
    pumpShifts,
    fromDate,
    toDate,
    stationId,
  } = params

  const inRange = (dateKey: string) => {
    if (!dateKey) return false
    if (fromDate && dateKey < fromDate) return false
    if (toDate && dateKey > toDate) return false
    return true
  }

  const dayMap = new Map<string, DailyReconciliationRow>()
  const ensureDay = (dateKey: string): DailyReconciliationRow => {
    const existing = dayMap.get(dateKey)
    if (existing) return existing
    const created: DailyReconciliationRow = {
      dateKey,
      forecourtCashSales: 0,
      cashDropsTotal: 0,
      cashDropsCount: 0,
      closingCashCollected: 0,
      debtorCashAndCheque: 0,
      debtorBankEft: 0,
      debtorMpesa: 0,
      paidExpenses: 0,
      expectedCashPoolToBank: 0,
      bankedAmount: 0,
      bankStatementConfirmed: 0,
      unbankedCashSafe: 0,
      bankVariance: 0,
      status: "balanced",
    }
    dayMap.set(dateKey, created)
    return created
  }

  let forecourtCashSales = 0
  fuelSales.forEach((s) => {
    if (stationId && s.station_id && s.station_id !== stationId) return
    if (!isCashSaleMethod(s.payment_method, s.transaction_status)) return
    const dk = toEatDateKey(s.sale_time || s.created_at)
    if (!inRange(dk)) return
    const amt = Number(s.total_amount ?? s.amount ?? 0)
    forecourtCashSales += amt
    ensureDay(dk).forecourtCashSales += amt
  })

  ;[...lubeSales, ...gasSales].forEach((s) => {
    if (stationId && s.station_id && s.station_id !== stationId) return
    if (!isCashSaleMethod(s.payment_method)) return
    const dk = toEatDateKey(s.sale_time || s.created_at)
    if (!inRange(dk)) return
    const amt = Number(s.total_amount ?? 0)
    forecourtCashSales += amt
    ensureDay(dk).forecourtCashSales += amt
  })

  let cashDropsTotal = 0
  let cashDropsCount = 0
  let unbankedDropsTotal = 0
  drops.forEach((d) => {
    if (stationId && d.station_id && d.station_id !== stationId) return
    const dk = toEatDateKey(d.drop_time || d.created_at)
    if (!inRange(dk)) return
    const amt = Number(d.drop_amount || 0)
    cashDropsTotal += amt
    cashDropsCount += 1
    if (d.status !== "banked" && !d.bank_deposit_id) {
      unbankedDropsTotal += amt
    }
    const row = ensureDay(dk)
    row.cashDropsTotal += amt
    row.cashDropsCount += 1
  })

  pumpShifts.forEach((ps) => {
    if (stationId && ps.station_id && ps.station_id !== stationId) return
    if (!ps.is_closed) return
    const dk = toEatDateKey(ps.closing_time || ps.opening_time)
    if (!inRange(dk)) return
    const amt = Number(ps.actual_cash_collected ?? ps.amount_received ?? 0)
    ensureDay(dk).closingCashCollected += amt
  })

  let debtorCashAndCheque = 0
  let debtorBankEft = 0
  let debtorMpesa = 0
  debtorPayments.forEach((p) => {
    const dk = toEatDateKey(p.created_at)
    if (!inRange(dk)) return
    const amt = Number(p.amount || 0)
    const pm = (p.payment_method || "cash").toLowerCase()
    const row = ensureDay(dk)
    if (pm === "bank" || pm === "eft" || pm === "rtgs") {
      debtorBankEft += amt
      row.debtorBankEft += amt
    } else if (pm === "mpesa" || pm === "c2b") {
      debtorMpesa += amt
      row.debtorMpesa += amt
    } else {
      debtorCashAndCheque += amt
      row.debtorCashAndCheque += amt
    }
  })

  let paidExpenses = 0
  expenses.forEach((e) => {
    if (stationId && e.station_id && e.station_id !== stationId) return
    if ((e.status || "").toLowerCase() === "rejected") return
    const dk = e.expense_date ? String(e.expense_date).slice(0, 10) : toEatDateKey(e.created_at)
    if (!inRange(dk)) return
    const amt = Number(e.amount || 0)
    paidExpenses += amt
    ensureDay(dk).paidExpenses += amt
  })

  let totalDepositedToBank = 0
  let totalBankStatementConfirmed = 0
  let reconciledDepositCount = 0
  let pendingReconcileCount = 0

  deposits.forEach((dep) => {
    if (stationId && dep.station_id && dep.station_id !== stationId) return
    const dk = String(dep.deposit_date || toEatDateKey(dep.created_at)).slice(0, 10)
    if (!inRange(dk)) return
    const banked = Number(dep.deposited_amount || 0)
    const stmt = dep.bank_statement_amount != null ? Number(dep.bank_statement_amount) : banked
    totalDepositedToBank += banked
    totalBankStatementConfirmed += stmt
    if (dep.reconciliation_status === "reconciled") reconciledDepositCount += 1
    else pendingReconcileCount += 1

    const row = ensureDay(dk)
    row.bankedAmount += banked
    row.bankStatementConfirmed += stmt
  })

  const dailyRows = Array.from(dayMap.values())
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
    .map((r) => {
      const cashSource = Math.max(r.forecourtCashSales, r.cashDropsTotal, r.closingCashCollected)
      const expectedCashPoolToBank = Math.max(0, Number((cashSource + r.debtorCashAndCheque - r.paidExpenses).toFixed(2)))
      const unbankedCashSafe = Number((expectedCashPoolToBank - r.bankedAmount).toFixed(2))
      const bankVariance = Number((r.bankStatementConfirmed - expectedCashPoolToBank).toFixed(2))
      let status: DailyReconciliationRow["status"] = "balanced"
      if (Math.abs(unbankedCashSafe) >= 5 && unbankedCashSafe > 0) status = "unbanked"
      else if (bankVariance < -5) status = "shortage"
      else if (bankVariance > 5) status = "surplus"
      return {
        ...r,
        forecourtCashSales: Number(r.forecourtCashSales.toFixed(2)),
        cashDropsTotal: Number(r.cashDropsTotal.toFixed(2)),
        closingCashCollected: Number(r.closingCashCollected.toFixed(2)),
        debtorCashAndCheque: Number(r.debtorCashAndCheque.toFixed(2)),
        debtorBankEft: Number(r.debtorBankEft.toFixed(2)),
        debtorMpesa: Number(r.debtorMpesa.toFixed(2)),
        paidExpenses: Number(r.paidExpenses.toFixed(2)),
        expectedCashPoolToBank,
        bankedAmount: Number(r.bankedAmount.toFixed(2)),
        bankStatementConfirmed: Number(r.bankStatementConfirmed.toFixed(2)),
        unbankedCashSafe,
        bankVariance,
        status,
      }
    })

  const closedCollectedTotal = dailyRows.reduce((s, r) => s + r.closingCashCollected, 0)
  const effectiveForecourtCash = Math.max(forecourtCashSales, cashDropsTotal, closedCollectedTotal)
  const expectedTotalCashPool = Math.max(
    0,
    Number((effectiveForecourtCash + debtorCashAndCheque - paidExpenses).toFixed(2))
  )
  const cashRemainingWithAttendants = Number(Math.max(0, forecourtCashSales - cashDropsTotal).toFixed(2))
  const unbankedCashInSafe = Number((expectedTotalCashPool - totalDepositedToBank).toFixed(2))
  const bankReconciliationVariance = Number((totalBankStatementConfirmed - expectedTotalCashPool).toFixed(2))

  return {
    forecourtCashSales: Number(forecourtCashSales.toFixed(2)),
    cashDropsTotal: Number(cashDropsTotal.toFixed(2)),
    cashDropsCount,
    unbankedDropsTotal: Number(unbankedDropsTotal.toFixed(2)),
    cashRemainingWithAttendants,
    debtorCashAndCheque: Number(debtorCashAndCheque.toFixed(2)),
    debtorBankEft: Number(debtorBankEft.toFixed(2)),
    debtorMpesa: Number(debtorMpesa.toFixed(2)),
    totalDebtorCollections: Number((debtorCashAndCheque + debtorBankEft + debtorMpesa).toFixed(2)),
    paidExpenses: Number(paidExpenses.toFixed(2)),
    expectedTotalCashPool,
    totalDepositedToBank: Number(totalDepositedToBank.toFixed(2)),
    totalBankStatementConfirmed: Number(totalBankStatementConfirmed.toFixed(2)),
    reconciledDepositCount,
    pendingReconcileCount,
    unbankedCashInSafe,
    bankReconciliationVariance,
    totalBankAndSafeCovered: Number((totalDepositedToBank + debtorBankEft).toFixed(2)),
    dailyRows,
  }
}
