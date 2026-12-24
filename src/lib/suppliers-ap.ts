import { supabase, isSupabaseConfigured, getActiveDbSchema } from "@/lib/supabase"

export function roundMoney(val: number): number {
  const n = Number(val || 0)
  if (!Number.isFinite(n)) return 0
  return Math.round((n + Number.EPSILON) * 100) / 100
}

export function normalizeSupplierKey(name?: string | null): string {
  return (name || "").trim().toLowerCase().replace(/\s+/g, " ")
}

export type SupplierCategory = "fuel_omc" | "lubes" | "lpg_gas" | "transport" | "services" | "other"
export type PaymentMethodType = "cheque" | "eft" | "mpesa" | "cash" | "wht_only"
export type ChequeStatusType = "issued" | "pdc" | "presented" | "cleared" | "bounced" | "na"
export type WhtBasisType =
  | "none"
  | "whvat_16"
  | "whvat_8"
  | "wht_2_gross"
  | "wht_3_gross"
  | "wht_3_net16"
  | "wht_5_net16"
  | "wht_5_gross"
  | "custom_pct"
  | "exact_kes"
export type WhtStatusType = "none" | "withheld" | "remitted_kra"

export interface SupplierRecord {
  supplier_id: number
  supplier_code: string
  supplier_name: string
  category: SupplierCategory
  kra_pin: string | null
  epra_license: string | null
  contact_person: string | null
  phone: string | null
  email: string | null
  physical_address: string | null
  bank_name: string | null
  bank_branch: string | null
  bank_account_no: string | null
  mpesa_paybill_till: string | null
  payment_terms_days: number
  default_wht_rate: number
  wht_exempt: boolean
  opening_balance: number
  credit_limit: number
  is_active: boolean
  notes: string | null
  created_at: string
  updated_at?: string
}

export interface SupplierInvoiceRecord {
  invoice_id: number
  invoice_code: string
  supplier_id: number | null
  supplier_name: string
  refill_id: number | null
  refill_code: string | null
  station_id: number | null
  invoice_no: string
  delivery_note_no: string | null
  invoice_type: string // "fuel_split" | "fuel_principal" | "vat_wht_tranche" | "transport" | "direct_bill"
  invoice_date: string
  due_date: string | null
  gross_amount: number
  vat_amount: number
  default_wht_rate: number
  description: string | null
  status: "unpaid" | "part_paid" | "paid" | "void"
  notes: string | null
  created_at: string
  updated_at?: string
}

export interface PaymentAllocationLine {
  targetType: "invoice" | "refill" | "account"
  invoiceId?: number | null
  invoiceNo?: string | null
  refillId?: number | null
  refillCode?: string | null
  grossApplied: number
  whtApplied: number
  netApplied: number
}

export interface SupplierPaymentRecord {
  payment_id: number
  payment_code: string
  supplier_id: number | null
  supplier_name: string
  invoice_id: number | null
  invoice_no: string | null
  refill_id: number | null
  refill_code: string | null
  station_id: number | null
  payment_date: string
  payment_method: PaymentMethodType
  cheque_number: string | null
  cheque_date: string | null
  cheque_bank: string | null
  cheque_branch: string | null
  cheque_status: ChequeStatusType
  cheque_cleared_date: string | null
  reference_no: string | null
  gross_settled: number
  wht_rate: number
  wht_amount: number
  wht_basis: WhtBasisType
  wht_status: WhtStatusType
  wht_cert_no: string | null
  wht_prn: string | null
  wht_remitted_date: string | null
  net_paid: number
  allocations_json: PaymentAllocationLine[]
  paid_by: string | null
  notes: string | null
  created_at: string
  updated_at?: string
}

export interface RefillInputRow {
  refill_id: number
  refill_code: string
  station_id: number
  fuel_type_id: number | null
  pump_id?: number | null
  supplier_id?: number | null
  supplier_name: string | null
  delivery_note_no: string | null
  quantity_liters: number
  cost_per_liter: number | null
  total_cost: number | null
  delivery_date: string
  notes?: string | null
  station?: { station_name?: string; station_code?: string } | null
  fuel_type?: { fuel_name?: string; color_code?: string } | null
}

export interface PayableBillItem {
  billKey: string
  kind: "invoice" | "unsplit_refill"
  supplierId: number | null
  supplierName: string
  stationId: number | null
  stationName: string
  invoiceId: number | null
  invoiceCode: string | null
  invoiceNo: string
  invoiceType: string
  refillId: number | null
  refillCode: string | null
  deliveryNoteNo: string | null
  fuelName: string | null
  liters: number | null
  billDate: string
  dueDate: string | null
  grossAmount: number
  vatAmount: number
  defaultWhtRate: number
  netCashPaid: number
  whtWithheld: number
  grossSettled: number
  remainingBalance: number
  chequesPendingAmount: number
  status: "paid" | "part_paid" | "unpaid" | "wht_only_left"
  splitInvoiceCountForRefill: number
  description: string | null
}

export interface EnrichedSupplierAccount {
  key: string
  supplier: SupplierRecord
  isAutoDiscovered: boolean
  refillCount: number
  totalLitersSupplied: number
  totalRefillsValue: number
  directInvoicesValue: number
  totalBilledValue: number
  openingBalance: number
  totalCashChequePaid: number
  totalClearedPaid: number
  totalPendingCheques: number
  pendingChequesCount: number
  totalBouncedCheques: number
  totalWhtWithheld: number
  totalWhtRemittedKra: number
  totalWhtPendingKra: number
  totalSettledValue: number
  outstandingBalance: number
  unpaidBillsCount: number
  lastDeliveryDate: string | null
  lastPaymentDate: string | null
  status: "settled" | "part_paid" | "unpaid" | "overpaid"
  bills: PayableBillItem[]
  refills: RefillInputRow[]
  payments: SupplierPaymentRecord[]
}

export interface StoredSupplierLedgerBundle {
  suppliers: SupplierRecord[]
  invoices: SupplierInvoiceRecord[]
  payments: SupplierPaymentRecord[]
  updatedAt?: string
}

const LOCAL_BUNDLE_PREFIX = "alpha_energy_suppliers_ap_v1_"

function getLocalKey(schema?: string | null): string {
  const clean = (schema || getActiveDbSchema() || "public").replace(/[^a-zA-Z0-9_]/g, "") || "public"
  return `${LOCAL_BUNDLE_PREFIX}${clean}`
}

function readLocalBundle(schema?: string | null): StoredSupplierLedgerBundle {
  if (typeof window === "undefined") return { suppliers: [], invoices: [], payments: [] }
  try {
    const raw = window.localStorage.getItem(getLocalKey(schema))
    if (!raw) return { suppliers: [], invoices: [], payments: [] }
    const parsed = JSON.parse(raw) as Partial<StoredSupplierLedgerBundle>
    return {
      suppliers: Array.isArray(parsed.suppliers) ? parsed.suppliers : [],
      invoices: Array.isArray(parsed.invoices) ? parsed.invoices : [],
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      updatedAt: parsed.updatedAt,
    }
  } catch {
    return { suppliers: [], invoices: [], payments: [] }
  }
}

function writeLocalBundle(bundle: StoredSupplierLedgerBundle, schema?: string | null): void {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(
      getLocalKey(schema),
      JSON.stringify({ ...bundle, updatedAt: new Date().toISOString() })
    )
  } catch {
    // ignore storage limits
  }
}

function isMissingRelationOrColError(err: unknown): boolean {
  const code = String((err as { code?: string })?.code || "")
  const msg = String((err as { message?: string; details?: string })?.message || err || "").toLowerCase()
  return (
    code === "42P01" ||
    code === "42703" ||
    code === "PGRST204" ||
    code === "PGRST205" ||
    msg.includes("does not exist") ||
    msg.includes("could not find the table") ||
    msg.includes("schema cache")
  )
}

async function readCloudFallbackBundle(): Promise<StoredSupplierLedgerBundle | null> {
  if (!isSupabaseConfigured() || !supabase) return null
  try {
    const { data, error } = await supabase
      .from("app_settings")
      .select("station_id, settings_json")
      .eq("station_id", 0)
      .maybeSingle()
    if (error || !data) return null
    const sj = (data.settings_json || {}) as Record<string, unknown>
    const stored = sj.suppliers_ap_v1 as Partial<StoredSupplierLedgerBundle> | undefined
    if (!stored || typeof stored !== "object") return null
    return {
      suppliers: Array.isArray(stored.suppliers) ? stored.suppliers : [],
      invoices: Array.isArray(stored.invoices) ? stored.invoices : [],
      payments: Array.isArray(stored.payments) ? stored.payments : [],
      updatedAt: stored.updatedAt,
    }
  } catch {
    return null
  }
}

async function writeCloudFallbackBundle(bundle: StoredSupplierLedgerBundle): Promise<boolean> {
  writeLocalBundle(bundle)
  if (!isSupabaseConfigured() || !supabase) return false
  try {
    const { data: existing, error: selErr } = await supabase
      .from("app_settings")
      .select("station_id, settings_json")
      .eq("station_id", 0)
      .maybeSingle()
    if (selErr && isMissingRelationOrColError(selErr)) return false

    const prevJson = ((existing?.settings_json || {}) as Record<string, unknown>) || {}
    const nextJson = {
      ...prevJson,
      suppliers_ap_v1: {
        ...bundle,
        updatedAt: new Date().toISOString(),
      },
    }
    const { error: upsErr } = await supabase
      .from("app_settings")
      .upsert(
        {
          station_id: 0,
          settings_json: nextJson,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "station_id" }
      )
    return !upsErr
  } catch {
    return false
  }
}

export interface KenyaWhtCalculationResult {
  whtAmount: number
  effectiveRatePct: number
  netPayableToSupplier: number
  taxBaseAmount: number
  label: string
}

/**
 * Exact Kenya KRA Withholding Tax & WH-VAT calculator for petroleum & supplier invoices.
 * Example for Gross KES 5,269,933.30 with 2% WH-VAT on 16% VAT base:
 *   Net Base = 5,269,933.30 / 1.16 = 4,543,045.95
 *   WH-VAT (2%) = 90,860.92
 *   Net Cheque to Supplier = 5,179,072.38
 */
export function calculateKenyaWht(params: {
  grossSettled: number
  basis: WhtBasisType
  customPct?: number
  exactWhtKes?: number
}): KenyaWhtCalculationResult {
  const gross = Math.max(0, roundMoney(params.grossSettled))
  let whtAmount = 0
  let effectiveRatePct = 0
  let taxBaseAmount = gross
  let label = "No WHT (0%)"

  switch (params.basis) {
    case "whvat_16":
      taxBaseAmount = roundMoney(gross / 1.16)
      whtAmount = roundMoney(taxBaseAmount * 0.02)
      effectiveRatePct = 2
      label = "2% WH-VAT (on 16% Net Base)"
      break
    case "whvat_8":
      taxBaseAmount = roundMoney(gross / 1.08)
      whtAmount = roundMoney(taxBaseAmount * 0.02)
      effectiveRatePct = 2
      label = "2% WH-VAT (on 8% Fuel Base)"
      break
    case "wht_2_gross":
      taxBaseAmount = gross
      whtAmount = roundMoney(gross * 0.02)
      effectiveRatePct = 2
      label = "2% WHT on Gross"
      break
    case "wht_3_gross":
      taxBaseAmount = gross
      whtAmount = roundMoney(gross * 0.03)
      effectiveRatePct = 3
      label = "3% WHT on Gross"
      break
    case "wht_3_net16":
      taxBaseAmount = roundMoney(gross / 1.16)
      whtAmount = roundMoney(taxBaseAmount * 0.03)
      effectiveRatePct = 3
      label = "3% WHT (on Excl. 16% Base)"
      break
    case "wht_5_net16":
      taxBaseAmount = roundMoney(gross / 1.16)
      whtAmount = roundMoney(taxBaseAmount * 0.05)
      effectiveRatePct = 5
      label = "5% WHT (on Excl. 16% Base)"
      break
    case "wht_5_gross":
      taxBaseAmount = gross
      whtAmount = roundMoney(gross * 0.05)
      effectiveRatePct = 5
      label = "5% WHT on Gross"
      break
    case "custom_pct": {
      const pct = Math.max(0, Math.min(100, Number(params.customPct || 0)))
      taxBaseAmount = gross
      whtAmount = roundMoney((gross * pct) / 100)
      effectiveRatePct = pct
      label = `${pct}% Custom WHT`
      break
    }
    case "exact_kes": {
      const exact = Math.max(0, Math.min(gross, roundMoney(params.exactWhtKes || 0)))
      taxBaseAmount = gross
      whtAmount = exact
      effectiveRatePct = gross > 0 ? roundMoney((exact / gross) * 100) : 0
      label = "Manual WHT Amount (KES)"
      break
    }
    default:
      whtAmount = 0
      effectiveRatePct = 0
      label = "No WHT (0%)"
  }

  whtAmount = Math.min(gross, Math.max(0, roundMoney(whtAmount)))
  const netPayableToSupplier = Math.max(0, roundMoney(gross - whtAmount))
  return {
    whtAmount,
    effectiveRatePct,
    netPayableToSupplier,
    taxBaseAmount,
    label,
  }
}

export function generateSupplierCode(existing: SupplierRecord[]): string {
  const maxNum = existing.reduce((mx, s) => {
    const m = s.supplier_code?.match(/(\d+)$/)
    return m ? Math.max(mx, Number(m[1])) : mx
  }, 0)
  return `SUP-${String(Math.max(existing.length, maxNum) + 1).padStart(3, "0")}`
}

export function generateSupplierInvoiceCode(): string {
  const ymd = new Date().toISOString().slice(0, 10).replace(/-/g, "")
  const rand = Math.floor(1000 + Math.random() * 9000)
  return `SINV-${ymd}-${rand}`
}

export function generateSupplierPaymentCode(): string {
  const ymd = new Date().toISOString().slice(0, 10).replace(/-/g, "")
  const rand = Math.floor(1000 + Math.random() * 9000)
  return `SPAY-${ymd}-${rand}`
}

function normalizeSupplierRow(r: Record<string, unknown>): SupplierRecord {
  return {
    supplier_id: Number(r.supplier_id || 0),
    supplier_code: String(r.supplier_code || `SUP-${r.supplier_id || 0}`),
    supplier_name: String(r.supplier_name || "").trim(),
    category: (String(r.category || "fuel_omc") as SupplierCategory) || "fuel_omc",
    kra_pin: r.kra_pin ? String(r.kra_pin) : null,
    epra_license: r.epra_license ? String(r.epra_license) : null,
    contact_person: r.contact_person ? String(r.contact_person) : null,
    phone: r.phone ? String(r.phone) : null,
    email: r.email ? String(r.email) : null,
    physical_address: r.physical_address ? String(r.physical_address) : null,
    bank_name: r.bank_name ? String(r.bank_name) : null,
    bank_branch: r.bank_branch ? String(r.bank_branch) : null,
    bank_account_no: r.bank_account_no ? String(r.bank_account_no) : null,
    mpesa_paybill_till: r.mpesa_paybill_till ? String(r.mpesa_paybill_till) : null,
    payment_terms_days: Number(r.payment_terms_days ?? 14),
    default_wht_rate: Number(r.default_wht_rate ?? 0),
    wht_exempt: Boolean(r.wht_exempt),
    opening_balance: roundMoney(Number(r.opening_balance ?? 0)),
    credit_limit: roundMoney(Number(r.credit_limit ?? 0)),
    is_active: r.is_active !== false,
    notes: r.notes ? String(r.notes) : null,
    created_at: String(r.created_at || new Date().toISOString()),
    updated_at: r.updated_at ? String(r.updated_at) : undefined,
  }
}

function normalizeInvoiceRow(r: Record<string, unknown>): SupplierInvoiceRecord {
  return {
    invoice_id: Number(r.invoice_id || 0),
    invoice_code: String(r.invoice_code || `SINV-${r.invoice_id || 0}`),
    supplier_id: r.supplier_id != null ? Number(r.supplier_id) : null,
    supplier_name: String(r.supplier_name || "").trim(),
    refill_id: r.refill_id != null ? Number(r.refill_id) : null,
    refill_code: r.refill_code ? String(r.refill_code) : null,
    station_id: r.station_id != null ? Number(r.station_id) : null,
    invoice_no: String(r.invoice_no || r.invoice_code || ""),
    delivery_note_no: r.delivery_note_no ? String(r.delivery_note_no) : null,
    invoice_type: String(r.invoice_type || "fuel_split"),
    invoice_date: String(r.invoice_date || new Date().toISOString().slice(0, 10)).slice(0, 10),
    due_date: r.due_date ? String(r.due_date).slice(0, 10) : null,
    gross_amount: roundMoney(Number(r.gross_amount ?? 0)),
    vat_amount: roundMoney(Number(r.vat_amount ?? 0)),
    default_wht_rate: Number(r.default_wht_rate ?? 0),
    description: r.description ? String(r.description) : null,
    status: (String(r.status || "unpaid") as SupplierInvoiceRecord["status"]) || "unpaid",
    notes: r.notes ? String(r.notes) : null,
    created_at: String(r.created_at || new Date().toISOString()),
    updated_at: r.updated_at ? String(r.updated_at) : undefined,
  }
}

function normalizePaymentRow(r: Record<string, unknown>): SupplierPaymentRecord {
  const rawAllocs = Array.isArray(r.allocations_json)
    ? (r.allocations_json as PaymentAllocationLine[])
    : []
  return {
    payment_id: Number(r.payment_id || 0),
    payment_code: String(r.payment_code || `SPAY-${r.payment_id || 0}`),
    supplier_id: r.supplier_id != null ? Number(r.supplier_id) : null,
    supplier_name: String(r.supplier_name || "").trim(),
    invoice_id: r.invoice_id != null ? Number(r.invoice_id) : null,
    invoice_no: r.invoice_no ? String(r.invoice_no) : null,
    refill_id: r.refill_id != null ? Number(r.refill_id) : null,
    refill_code: r.refill_code ? String(r.refill_code) : null,
    station_id: r.station_id != null ? Number(r.station_id) : null,
    payment_date: String(r.payment_date || new Date().toISOString().slice(0, 10)).slice(0, 10),
    payment_method: (String(r.payment_method || "cheque") as PaymentMethodType) || "cheque",
    cheque_number: r.cheque_number ? String(r.cheque_number) : null,
    cheque_date: r.cheque_date ? String(r.cheque_date).slice(0, 10) : null,
    cheque_bank: r.cheque_bank ? String(r.cheque_bank) : null,
    cheque_branch: r.cheque_branch ? String(r.cheque_branch) : null,
    cheque_status: (String(r.cheque_status || (r.payment_method === "cheque" ? "issued" : "na")) as ChequeStatusType),
    cheque_cleared_date: r.cheque_cleared_date ? String(r.cheque_cleared_date).slice(0, 10) : null,
    reference_no: r.reference_no ? String(r.reference_no) : null,
    gross_settled: roundMoney(Number(r.gross_settled ?? 0)),
    wht_rate: Number(r.wht_rate ?? 0),
    wht_amount: roundMoney(Number(r.wht_amount ?? 0)),
    wht_basis: (String(r.wht_basis || "none") as WhtBasisType) || "none",
    wht_status: (String(r.wht_status || (Number(r.wht_amount || 0) > 0 ? "withheld" : "none")) as WhtStatusType),
    wht_cert_no: r.wht_cert_no ? String(r.wht_cert_no) : null,
    wht_prn: r.wht_prn ? String(r.wht_prn) : null,
    wht_remitted_date: r.wht_remitted_date ? String(r.wht_remitted_date).slice(0, 10) : null,
    net_paid: roundMoney(Number(r.net_paid ?? 0)),
    allocations_json: rawAllocs,
    paid_by: r.paid_by ? String(r.paid_by) : null,
    notes: r.notes ? String(r.notes) : null,
    created_at: String(r.created_at || new Date().toISOString()),
    updated_at: r.updated_at ? String(r.updated_at) : undefined,
  }
}

export async function fetchSupplierLedgerState(): Promise<{
  suppliers: SupplierRecord[]
  invoices: SupplierInvoiceRecord[]
  payments: SupplierPaymentRecord[]
  usingNativeTables: boolean
}> {
  const local = readLocalBundle()

  if (!isSupabaseConfigured() || !supabase) {
    return {
      suppliers: local.suppliers,
      invoices: local.invoices,
      payments: local.payments,
      usingNativeTables: false,
    }
  }

  try {
    const [supRes, invRes, payRes] = await Promise.all([
      supabase.from("suppliers").select("*").order("supplier_name"),
      supabase.from("supplier_invoices").select("*").order("invoice_date", { ascending: false }).limit(2000),
      supabase.from("supplier_payments").select("*").order("payment_date", { ascending: false }).limit(2000),
    ])

    const anyMissing =
      isMissingRelationOrColError(supRes.error) ||
      isMissingRelationOrColError(invRes.error) ||
      isMissingRelationOrColError(payRes.error)

    if (!anyMissing && !supRes.error && !invRes.error && !payRes.error) {
      const nativeBundle: StoredSupplierLedgerBundle = {
        suppliers: ((supRes.data || []) as Record<string, unknown>[]).map(normalizeSupplierRow),
        invoices: ((invRes.data || []) as Record<string, unknown>[]).map(normalizeInvoiceRow),
        payments: ((payRes.data || []) as Record<string, unknown>[]).map(normalizePaymentRow),
      }
      writeLocalBundle(nativeBundle)
      return { ...nativeBundle, usingNativeTables: true }
    }

    const cloudBundle = await readCloudFallbackBundle()
    const resolved = cloudBundle || local
    if (cloudBundle) writeLocalBundle(cloudBundle)
    return {
      suppliers: resolved.suppliers.map((s) => normalizeSupplierRow(s as unknown as Record<string, unknown>)),
      invoices: resolved.invoices.map((i) => normalizeInvoiceRow(i as unknown as Record<string, unknown>)),
      payments: resolved.payments.map((p) => normalizePaymentRow(p as unknown as Record<string, unknown>)),
      usingNativeTables: false,
    }
  } catch {
    const cloudBundle = await readCloudFallbackBundle()
    const resolved = cloudBundle || local
    return {
      suppliers: resolved.suppliers,
      invoices: resolved.invoices,
      payments: resolved.payments,
      usingNativeTables: false,
    }
  }
}

export async function upsertSupplier(
  input: Omit<SupplierRecord, "supplier_id" | "created_at" | "supplier_code"> & {
    supplier_id?: number
    supplier_code?: string
  }
): Promise<{ supplier: SupplierRecord; syncedNative: boolean }> {
  const state = await fetchSupplierLedgerState()
  const nowIso = new Date().toISOString()
  const existing = input.supplier_id
    ? state.suppliers.find((s) => s.supplier_id === input.supplier_id)
    : undefined

  const code = input.supplier_code?.trim() || existing?.supplier_code || generateSupplierCode(state.suppliers)
  const payload = {
    supplier_code: code,
    supplier_name: input.supplier_name.trim(),
    category: input.category || "fuel_omc",
    kra_pin: input.kra_pin?.trim() || null,
    epra_license: input.epra_license?.trim() || null,
    contact_person: input.contact_person?.trim() || null,
    phone: input.phone?.trim() || null,
    email: input.email?.trim() || null,
    physical_address: input.physical_address?.trim() || null,
    bank_name: input.bank_name?.trim() || null,
    bank_branch: input.bank_branch?.trim() || null,
    bank_account_no: input.bank_account_no?.trim() || null,
    mpesa_paybill_till: input.mpesa_paybill_till?.trim() || null,
    payment_terms_days: Number(input.payment_terms_days ?? 14),
    default_wht_rate: roundMoney(Number(input.default_wht_rate ?? 0)),
    wht_exempt: Boolean(input.wht_exempt),
    opening_balance: roundMoney(Number(input.opening_balance ?? 0)),
    credit_limit: roundMoney(Number(input.credit_limit ?? 0)),
    is_active: input.is_active !== false,
    notes: input.notes?.trim() || null,
    updated_at: nowIso,
  }

  if (state.usingNativeTables && supabase) {
    if (existing && existing.supplier_id > 0) {
      const { data, error } = await supabase
        .from("suppliers")
        .update(payload)
        .eq("supplier_id", existing.supplier_id)
        .select("*")
        .single()
      if (error) throw error
      return { supplier: normalizeSupplierRow(data as Record<string, unknown>), syncedNative: true }
    } else {
      const { data, error } = await supabase
        .from("suppliers")
        .insert([{ ...payload, created_at: nowIso }])
        .select("*")
        .single()
      if (error) throw error
      return { supplier: normalizeSupplierRow(data as Record<string, unknown>), syncedNative: true }
    }
  }

  const nextId =
    existing?.supplier_id ||
    state.suppliers.reduce((mx, s) => Math.max(mx, Number(s.supplier_id || 0)), 0) + 1
  const saved: SupplierRecord = {
    supplier_id: nextId,
    created_at: existing?.created_at || nowIso,
    ...payload,
  }
  const nextSuppliers = existing
    ? state.suppliers.map((s) => (s.supplier_id === nextId ? saved : s))
    : [...state.suppliers, saved]
  await writeCloudFallbackBundle({
    suppliers: nextSuppliers,
    invoices: state.invoices,
    payments: state.payments,
  })
  return { supplier: saved, syncedNative: false }
}

export async function deleteSupplier(supplierId: number): Promise<void> {
  const state = await fetchSupplierLedgerState()
  if (state.usingNativeTables && supabase) {
    const { error } = await supabase.from("suppliers").delete().eq("supplier_id", supplierId)
    if (error) throw error
    return
  }
  await writeCloudFallbackBundle({
    suppliers: state.suppliers.filter((s) => s.supplier_id !== supplierId),
    invoices: state.invoices,
    payments: state.payments,
  })
}

export interface SplitInvoiceLineInput {
  invoice_no: string
  invoice_type: string
  description?: string
  gross_amount: number
  vat_amount?: number
  default_wht_rate?: number
  due_date?: string | null
  notes?: string | null
}

/**
 * Break down a large refill/purchase (e.g. KES 5,269,933.30) into multiple separate invoices
 * so each tranche can be paid at different times by cheques & WHT certificates.
 */
export async function splitRefillIntoInvoices(params: {
  refill: RefillInputRow
  supplierId: number | null
  supplierName: string
  invoiceDate: string
  lines: SplitInvoiceLineInput[]
  replaceExistingForRefill?: boolean
}): Promise<{ created: SupplierInvoiceRecord[]; syncedNative: boolean }> {
  const validLines = params.lines.filter((l) => roundMoney(l.gross_amount) > 0)
  if (validLines.length === 0) {
    throw new Error("Add at least one invoice line with positive amount")
  }

  const state = await fetchSupplierLedgerState()
  const nowIso = new Date().toISOString()

  if (state.usingNativeTables && supabase) {
    if (params.replaceExistingForRefill) {
      await supabase
        .from("supplier_invoices")
        .delete()
        .eq("refill_id", params.refill.refill_id)
    }
    const rows = validLines.map((l, idx) => ({
      invoice_code: generateSupplierInvoiceCode() + `-${idx + 1}`,
      supplier_id: params.supplierId || null,
      supplier_name: params.supplierName.trim() || "Supplier",
      refill_id: params.refill.refill_id,
      refill_code: params.refill.refill_code,
      station_id: params.refill.station_id,
      invoice_no: l.invoice_no.trim() || `${params.refill.refill_code}-INV-${idx + 1}`,
      delivery_note_no: params.refill.delivery_note_no || null,
      invoice_type: l.invoice_type || "fuel_split",
      invoice_date: params.invoiceDate || params.refill.delivery_date.slice(0, 10),
      due_date: l.due_date || null,
      gross_amount: roundMoney(l.gross_amount),
      vat_amount: roundMoney(l.vat_amount ?? 0),
      default_wht_rate: Number(l.default_wht_rate ?? 0),
      description: l.description?.trim() || `${params.refill.refill_code} Tranche ${idx + 1}`,
      status: "unpaid",
      notes: l.notes?.trim() || null,
      created_at: nowIso,
      updated_at: nowIso,
    }))
    const { data, error } = await supabase.from("supplier_invoices").insert(rows).select("*")
    if (error) throw error
    return {
      created: ((data || []) as Record<string, unknown>[]).map(normalizeInvoiceRow),
      syncedNative: true,
    }
  }

  const baseInvList = params.replaceExistingForRefill
    ? state.invoices.filter((i) => i.refill_id !== params.refill.refill_id)
    : [...state.invoices]

  let nextId = baseInvList.reduce((mx, i) => Math.max(mx, Number(i.invoice_id || 0)), 0) + 1
  const created: SupplierInvoiceRecord[] = validLines.map((l, idx) => ({
    invoice_id: nextId++,
    invoice_code: generateSupplierInvoiceCode() + `-${idx + 1}`,
    supplier_id: params.supplierId || null,
    supplier_name: params.supplierName.trim() || "Supplier",
    refill_id: params.refill.refill_id,
    refill_code: params.refill.refill_code,
    station_id: params.refill.station_id,
    invoice_no: l.invoice_no.trim() || `${params.refill.refill_code}-INV-${idx + 1}`,
    delivery_note_no: params.refill.delivery_note_no || null,
    invoice_type: l.invoice_type || "fuel_split",
    invoice_date: params.invoiceDate || params.refill.delivery_date.slice(0, 10),
    due_date: l.due_date || null,
    gross_amount: roundMoney(l.gross_amount),
    vat_amount: roundMoney(l.vat_amount ?? 0),
    default_wht_rate: Number(l.default_wht_rate ?? 0),
    description: l.description?.trim() || `${params.refill.refill_code} Tranche ${idx + 1}`,
    status: "unpaid",
    notes: l.notes?.trim() || null,
    created_at: nowIso,
    updated_at: nowIso,
  }))

  await writeCloudFallbackBundle({
    suppliers: state.suppliers,
    invoices: [...created, ...baseInvList],
    payments: state.payments,
  })
  return { created, syncedNative: false }
}

export async function upsertDirectSupplierInvoice(params: {
  supplierId: number | null
  supplierName: string
  stationId: number | null
  invoiceNo: string
  deliveryNoteNo?: string | null
  invoiceType: string
  invoiceDate: string
  dueDate?: string | null
  grossAmount: number
  vatAmount?: number
  defaultWhtRate?: number
  description?: string | null
  notes?: string | null
}): Promise<SupplierInvoiceRecord> {
  const state = await fetchSupplierLedgerState()
  const nowIso = new Date().toISOString()
  const payload = {
    invoice_code: generateSupplierInvoiceCode(),
    supplier_id: params.supplierId || null,
    supplier_name: params.supplierName.trim(),
    refill_id: null,
    refill_code: null,
    station_id: params.stationId || null,
    invoice_no: params.invoiceNo.trim(),
    delivery_note_no: params.deliveryNoteNo?.trim() || null,
    invoice_type: params.invoiceType || "direct_bill",
    invoice_date: params.invoiceDate,
    due_date: params.dueDate || null,
    gross_amount: roundMoney(params.grossAmount),
    vat_amount: roundMoney(params.vatAmount ?? 0),
    default_wht_rate: Number(params.defaultWhtRate ?? 0),
    description: params.description?.trim() || null,
    status: "unpaid" as const,
    notes: params.notes?.trim() || null,
    created_at: nowIso,
    updated_at: nowIso,
  }

  if (state.usingNativeTables && supabase) {
    const { data, error } = await supabase.from("supplier_invoices").insert([payload]).select("*").single()
    if (error) throw error
    return normalizeInvoiceRow(data as Record<string, unknown>)
  }

  const nextId = state.invoices.reduce((mx, i) => Math.max(mx, Number(i.invoice_id || 0)), 0) + 1
  const created: SupplierInvoiceRecord = { invoice_id: nextId, ...payload }
  await writeCloudFallbackBundle({
    suppliers: state.suppliers,
    invoices: [created, ...state.invoices],
    payments: state.payments,
  })
  return created
}

export async function deleteSupplierInvoice(invoiceId: number): Promise<void> {
  const state = await fetchSupplierLedgerState()
  if (state.usingNativeTables && supabase) {
    const { error } = await supabase.from("supplier_invoices").delete().eq("invoice_id", invoiceId)
    if (error) throw error
    return
  }
  await writeCloudFallbackBundle({
    suppliers: state.suppliers,
    invoices: state.invoices.filter((i) => i.invoice_id !== invoiceId),
    payments: state.payments,
  })
}

export interface CreateSupplierPaymentInput {
  supplierId: number | null
  supplierName: string
  invoiceId?: number | null
  invoiceNo?: string | null
  refillId?: number | null
  refillCode?: string | null
  stationId?: number | null
  paymentDate: string
  paymentMethod: PaymentMethodType
  chequeNumber?: string | null
  chequeDate?: string | null
  chequeBank?: string | null
  chequeBranch?: string | null
  chequeStatus?: ChequeStatusType
  referenceNo?: string | null
  grossSettled: number
  whtRate: number
  whtAmount: number
  whtBasis: WhtBasisType
  whtStatus?: WhtStatusType
  whtCertNo?: string | null
  whtPrn?: string | null
  whtRemittedDate?: string | null
  netPaid: number
  allocations?: PaymentAllocationLine[]
  paidBy?: string | null
  notes?: string | null
}

/**
 * Record 1 or multiple supplier payment tranches (including split multi-cheque settlements & KRA WHT).
 */
export async function recordSupplierPayments(
  inputs: CreateSupplierPaymentInput[]
): Promise<{ created: SupplierPaymentRecord[]; syncedNative: boolean }> {
  const cleanInputs = inputs.filter((i) => roundMoney(i.grossSettled) > 0 || roundMoney(i.netPaid) > 0)
  if (cleanInputs.length === 0) throw new Error("Enter a valid positive payment amount")

  const state = await fetchSupplierLedgerState()
  const nowIso = new Date().toISOString()

  const rows = cleanInputs.map((inp, idx) => {
    const gross = roundMoney(inp.grossSettled)
    const whtAmt = Math.min(gross, Math.max(0, roundMoney(inp.whtAmount)))
    const netPaid = roundMoney(inp.netPaid ?? gross - whtAmt)
    const derivedWhtStatus: WhtStatusType =
      whtAmt <= 0 ? "none" : inp.whtStatus && inp.whtStatus !== "none" ? inp.whtStatus : "withheld"
    const derivedChequeStatus: ChequeStatusType =
      inp.paymentMethod === "cheque" ? inp.chequeStatus || "issued" : "na"

    return {
      payment_code: generateSupplierPaymentCode() + (cleanInputs.length > 1 ? `-${idx + 1}` : ""),
      supplier_id: inp.supplierId || null,
      supplier_name: inp.supplierName.trim() || "Supplier",
      invoice_id: inp.invoiceId || null,
      invoice_no: inp.invoiceNo?.trim() || null,
      refill_id: inp.refillId || null,
      refill_code: inp.refillCode?.trim() || null,
      station_id: inp.stationId || null,
      payment_date: inp.paymentDate || nowIso.slice(0, 10),
      payment_method: inp.paymentMethod,
      cheque_number: inp.paymentMethod === "cheque" ? inp.chequeNumber?.trim() || null : null,
      cheque_date: inp.paymentMethod === "cheque" ? inp.chequeDate || inp.paymentDate || null : null,
      cheque_bank: inp.paymentMethod === "cheque" ? inp.chequeBank?.trim() || null : null,
      cheque_branch: inp.paymentMethod === "cheque" ? inp.chequeBranch?.trim() || null : null,
      cheque_status: derivedChequeStatus,
      cheque_cleared_date: derivedChequeStatus === "cleared" ? inp.paymentDate || nowIso.slice(0, 10) : null,
      reference_no: inp.referenceNo?.trim() || null,
      gross_settled: gross,
      wht_rate: Number(inp.whtRate || 0),
      wht_amount: whtAmt,
      wht_basis: inp.whtBasis || "none",
      wht_status: derivedWhtStatus,
      wht_cert_no: inp.whtCertNo?.trim() || null,
      wht_prn: inp.whtPrn?.trim() || null,
      wht_remitted_date: derivedWhtStatus === "remitted_kra" ? inp.whtRemittedDate || inp.paymentDate : null,
      net_paid: netPaid,
      allocations_json: inp.allocations || [],
      paid_by: inp.paidBy?.trim() || "Finance Manager",
      notes: inp.notes?.trim() || null,
      created_at: nowIso,
      updated_at: nowIso,
    }
  })

  if (state.usingNativeTables && supabase) {
    const { data, error } = await supabase.from("supplier_payments").insert(rows).select("*")
    if (error) throw error
    return {
      created: ((data || []) as Record<string, unknown>[]).map(normalizePaymentRow),
      syncedNative: true,
    }
  }

  let nextId = state.payments.reduce((mx, p) => Math.max(mx, Number(p.payment_id || 0)), 0) + 1
  const created = rows.map((r) => ({ payment_id: nextId++, ...r }) as SupplierPaymentRecord)
  await writeCloudFallbackBundle({
    suppliers: state.suppliers,
    invoices: state.invoices,
    payments: [...created, ...state.payments],
  })
  return { created, syncedNative: false }
}

export async function updateChequeStatus(params: {
  paymentId: number
  chequeStatus: ChequeStatusType
  clearedDate?: string | null
  notes?: string | null
}): Promise<void> {
  const state = await fetchSupplierLedgerState()
  const nowIso = new Date().toISOString()
  const clearedDate =
    params.chequeStatus === "cleared" ? params.clearedDate || nowIso.slice(0, 10) : null

  if (state.usingNativeTables && supabase) {
    const upd: Record<string, unknown> = {
      cheque_status: params.chequeStatus,
      cheque_cleared_date: clearedDate,
      updated_at: nowIso,
    }
    if (params.notes !== undefined) upd.notes = params.notes
    const { error } = await supabase.from("supplier_payments").update(upd).eq("payment_id", params.paymentId)
    if (error) throw error
    return
  }

  const nextPayments = state.payments.map((p) =>
    p.payment_id === params.paymentId
      ? {
          ...p,
          cheque_status: params.chequeStatus,
          cheque_cleared_date: clearedDate,
          ...(params.notes !== undefined ? { notes: params.notes } : {}),
          updated_at: nowIso,
        }
      : p
  )
  await writeCloudFallbackBundle({
    suppliers: state.suppliers,
    invoices: state.invoices,
    payments: nextPayments,
  })
}

export async function markWhtRemitted(params: {
  paymentIds: number[]
  whtCertNo: string
  whtPrn: string
  remittedDate: string
}): Promise<void> {
  if (params.paymentIds.length === 0) return
  const state = await fetchSupplierLedgerState()
  const nowIso = new Date().toISOString()
  const idSet = new Set(params.paymentIds)

  if (state.usingNativeTables && supabase) {
    const { error } = await supabase
      .from("supplier_payments")
      .update({
        wht_status: "remitted_kra",
        wht_cert_no: params.whtCertNo.trim() || null,
        wht_prn: params.whtPrn.trim() || null,
        wht_remitted_date: params.remittedDate,
        updated_at: nowIso,
      })
      .in("payment_id", params.paymentIds)
    if (error) throw error
    return
  }

  const nextPayments = state.payments.map((p) =>
    idSet.has(p.payment_id)
      ? {
          ...p,
          wht_status: "remitted_kra" as const,
          wht_cert_no: params.whtCertNo.trim() || p.wht_cert_no,
          wht_prn: params.whtPrn.trim() || p.wht_prn,
          wht_remitted_date: params.remittedDate,
          updated_at: nowIso,
        }
      : p
  )
  await writeCloudFallbackBundle({
    suppliers: state.suppliers,
    invoices: state.invoices,
    payments: nextPayments,
  })
}

export async function deleteSupplierPayment(paymentId: number): Promise<void> {
  const state = await fetchSupplierLedgerState()
  if (state.usingNativeTables && supabase) {
    const { error } = await supabase.from("supplier_payments").delete().eq("payment_id", paymentId)
    if (error) throw error
    return
  }
  await writeCloudFallbackBundle({
    suppliers: state.suppliers,
    invoices: state.invoices,
    payments: state.payments.filter((p) => p.payment_id !== paymentId),
  })
}

/**
 * Reconciles Suppliers + Fuel Refills + Split Invoices + Cheques/Payments + Withholding Tax
 * into an exact Accounts Payable ledger with ZERO double counting when refills are split into invoices.
 */
export function buildSupplierAccountsLedger(params: {
  suppliers: SupplierRecord[]
  invoices: SupplierInvoiceRecord[]
  payments: SupplierPaymentRecord[]
  refills: RefillInputRow[]
  stations: Array<{ station_id: number; station_name: string }>
}): {
  accounts: EnrichedSupplierAccount[]
  allBills: PayableBillItem[]
  dropdownSupplierNames: string[]
} {
  const { suppliers, invoices, payments, refills, stations } = params
  const stationMap = new Map(stations.map((s) => [s.station_id, s.station_name]))

  // 1. Collect canonical Supplier records (registered + auto-discovered from historical refills)
  const supById = new Map<number, SupplierRecord>()
  const supByKey = new Map<string, SupplierRecord>()
  const autoDiscoveredKeys = new Set<string>()

  for (const s of suppliers) {
    supById.set(s.supplier_id, s)
    const k = normalizeSupplierKey(s.supplier_name)
    if (k && !supByKey.has(k)) supByKey.set(k, s)
  }

  let autoCounter = -1
  const ensureSupplierForName = (rawName?: string | null, rawId?: number | null): SupplierRecord => {
    if (rawId && supById.has(rawId)) return supById.get(rawId)!
    const k = normalizeSupplierKey(rawName)
    if (k && supByKey.has(k)) return supByKey.get(k)!

    const cleanName = (rawName || "").trim() || "Unspecified Supplier"
    const key = normalizeSupplierKey(cleanName) || "__unspecified__"
    if (supByKey.has(key)) return supByKey.get(key)!

    autoDiscoveredKeys.add(key)
    const virtual: SupplierRecord = {
      supplier_id: autoCounter--,
      supplier_code: `AUTO-${Math.abs(autoCounter)}`,
      supplier_name: cleanName,
      category: "fuel_omc",
      kra_pin: null,
      epra_license: null,
      contact_person: null,
      phone: null,
      email: null,
      physical_address: null,
      bank_name: null,
      bank_branch: null,
      bank_account_no: null,
      mpesa_paybill_till: null,
      payment_terms_days: 14,
      default_wht_rate: 0,
      wht_exempt: false,
      opening_balance: 0,
      credit_limit: 0,
      is_active: true,
      notes: "Auto-discovered from Fuel Refills history",
      created_at: new Date().toISOString(),
    }
    supByKey.set(key, virtual)
    return virtual
  }

  for (const rf of refills) {
    if (rf.supplier_name?.trim() || rf.supplier_id) {
      ensureSupplierForName(rf.supplier_name, rf.supplier_id)
    }
  }
  for (const inv of invoices) {
    ensureSupplierForName(inv.supplier_name, inv.supplier_id)
  }
  for (const pay of payments) {
    ensureSupplierForName(pay.supplier_name, pay.supplier_id)
  }

  // Group split invoices by refill_id
  const invoicesByRefillId = new Map<number, SupplierInvoiceRecord[]>()
  for (const inv of invoices) {
    if (inv.status === "void") continue
    if (inv.refill_id && inv.refill_id > 0) {
      const list = invoicesByRefillId.get(inv.refill_id) || []
      list.push(inv)
      invoicesByRefillId.set(inv.refill_id, list)
    }
  }

  // 2. Build unified bill list (split invoices replace parent unsplit refill)
  const billByKey = new Map<string, PayableBillItem>()
  const refillsBySupplierKey = new Map<string, RefillInputRow[]>()

  for (const rf of refills) {
    const sup = ensureSupplierForName(rf.supplier_name, rf.supplier_id)
    const sk = normalizeSupplierKey(sup.supplier_name) || "__unspecified__"
    const rfList = refillsBySupplierKey.get(sk) || []
    rfList.push(rf)
    refillsBySupplierKey.set(sk, rfList)

    const splitInvs = invoicesByRefillId.get(rf.refill_id) || []
    if (splitInvs.length > 0) {
      for (const inv of splitInvs) {
        const invSup = ensureSupplierForName(inv.supplier_name || sup.supplier_name, inv.supplier_id ?? sup.supplier_id)
        const key = `invoice:${inv.invoice_id}`
        billByKey.set(key, {
          billKey: key,
          kind: "invoice",
          supplierId: invSup.supplier_id > 0 ? invSup.supplier_id : null,
          supplierName: invSup.supplier_name,
          stationId: inv.station_id ?? rf.station_id,
          stationName: rf.station?.station_name || stationMap.get(inv.station_id ?? rf.station_id) || "Station",
          invoiceId: inv.invoice_id,
          invoiceCode: inv.invoice_code,
          invoiceNo: inv.invoice_no,
          invoiceType: inv.invoice_type,
          refillId: rf.refill_id,
          refillCode: rf.refill_code,
          deliveryNoteNo: inv.delivery_note_no || rf.delivery_note_no,
          fuelName: rf.fuel_type?.fuel_name || null,
          liters: rf.quantity_liters,
          billDate: inv.invoice_date,
          dueDate: inv.due_date,
          grossAmount: roundMoney(inv.gross_amount),
          vatAmount: roundMoney(inv.vat_amount),
          defaultWhtRate: inv.default_wht_rate || invSup.default_wht_rate,
          netCashPaid: 0,
          whtWithheld: 0,
          grossSettled: 0,
          remainingBalance: roundMoney(inv.gross_amount),
          chequesPendingAmount: 0,
          status: "unpaid",
          splitInvoiceCountForRefill: splitInvs.length,
          description: inv.description,
        })
      }
    } else {
      const rfGross = roundMoney(
        rf.total_cost != null && rf.total_cost > 0
          ? Number(rf.total_cost)
          : Number(rf.quantity_liters || 0) * Number(rf.cost_per_liter || 0)
      )
      const key = `refill:${rf.refill_id}`
      billByKey.set(key, {
        billKey: key,
        kind: "unsplit_refill",
        supplierId: sup.supplier_id > 0 ? sup.supplier_id : null,
        supplierName: sup.supplier_name,
        stationId: rf.station_id,
        stationName: rf.station?.station_name || stationMap.get(rf.station_id) || "Station",
        invoiceId: null,
        invoiceCode: null,
        invoiceNo: rf.delivery_note_no ? `${rf.refill_code} (DN ${rf.delivery_note_no})` : rf.refill_code,
        invoiceType: "whole_refill",
        refillId: rf.refill_id,
        refillCode: rf.refill_code,
        deliveryNoteNo: rf.delivery_note_no,
        fuelName: rf.fuel_type?.fuel_name || null,
        liters: rf.quantity_liters,
        billDate: rf.delivery_date.slice(0, 10),
        dueDate: null,
        grossAmount: rfGross,
        vatAmount: 0,
        defaultWhtRate: sup.default_wht_rate,
        netCashPaid: 0,
        whtWithheld: 0,
        grossSettled: 0,
        remainingBalance: rfGross,
        chequesPendingAmount: 0,
        status: "unpaid",
        splitInvoiceCountForRefill: 0,
        description: `${rf.fuel_type?.fuel_name || "Fuel"} · ${Number(rf.quantity_liters || 0).toLocaleString()} L`,
      })
    }
  }

  // Also add direct supplier invoices (where refill_id is null or refill wasn't matched)
  for (const inv of invoices) {
    if (inv.status === "void") continue
    const key = `invoice:${inv.invoice_id}`
    if (billByKey.has(key)) continue
    const sup = ensureSupplierForName(inv.supplier_name, inv.supplier_id)
    billByKey.set(key, {
      billKey: key,
      kind: "invoice",
      supplierId: sup.supplier_id > 0 ? sup.supplier_id : null,
      supplierName: sup.supplier_name,
      stationId: inv.station_id,
      stationName: inv.station_id ? stationMap.get(inv.station_id) || "Station" : "All Stations",
      invoiceId: inv.invoice_id,
      invoiceCode: inv.invoice_code,
      invoiceNo: inv.invoice_no,
      invoiceType: inv.invoice_type,
      refillId: inv.refill_id,
      refillCode: inv.refill_code,
      deliveryNoteNo: inv.delivery_note_no,
      fuelName: null,
      liters: null,
      billDate: inv.invoice_date,
      dueDate: inv.due_date,
      grossAmount: roundMoney(inv.gross_amount),
      vatAmount: roundMoney(inv.vat_amount),
      defaultWhtRate: inv.default_wht_rate || sup.default_wht_rate,
      netCashPaid: 0,
      whtWithheld: 0,
      grossSettled: 0,
      remainingBalance: roundMoney(inv.gross_amount),
      chequesPendingAmount: 0,
      status: "unpaid",
      splitInvoiceCountForRefill: inv.refill_id ? (invoicesByRefillId.get(inv.refill_id)?.length || 1) : 0,
      description: inv.description,
    })
  }

  // 3. Apply valid payments (ignoring bounced cheques!) to bills
  const paymentsBySupplierKey = new Map<string, SupplierPaymentRecord[]>()
  for (const p of payments) {
    const sup = ensureSupplierForName(p.supplier_name, p.supplier_id)
    const sk = normalizeSupplierKey(sup.supplier_name) || "__unspecified__"
    const list = paymentsBySupplierKey.get(sk) || []
    list.push(p)
    paymentsBySupplierKey.set(sk, list)

    if (p.payment_method === "cheque" && p.cheque_status === "bounced") {
      continue
    }

    const isPendingCheque =
      p.payment_method === "cheque" &&
      (p.cheque_status === "issued" || p.cheque_status === "pdc" || p.cheque_status === "presented")

    const applyToBill = (target: PayableBillItem | undefined, netA: number, whtA: number, grossA: number) => {
      if (!target) return
      target.netCashPaid = roundMoney(target.netCashPaid + netA)
      target.whtWithheld = roundMoney(target.whtWithheld + whtA)
      target.grossSettled = roundMoney(target.grossSettled + grossA)
      target.remainingBalance = Math.max(0, roundMoney(target.grossAmount - target.grossSettled))
      if (isPendingCheque) {
        target.chequesPendingAmount = roundMoney(target.chequesPendingAmount + netA)
      }
    }

    if (p.allocations_json && p.allocations_json.length > 0) {
      for (const alloc of p.allocations_json) {
        if (alloc.invoiceId) {
          applyToBill(billByKey.get(`invoice:${alloc.invoiceId}`), alloc.netApplied, alloc.whtApplied, alloc.grossApplied)
        } else if (alloc.refillId) {
          const direct = billByKey.get(`refill:${alloc.refillId}`)
          if (direct) {
            applyToBill(direct, alloc.netApplied, alloc.whtApplied, alloc.grossApplied)
          } else {
            const firstSplit = Array.from(billByKey.values()).find((b) => b.refillId === alloc.refillId)
            applyToBill(firstSplit, alloc.netApplied, alloc.whtApplied, alloc.grossApplied)
          }
        }
      }
    } else if (p.invoice_id) {
      applyToBill(billByKey.get(`invoice:${p.invoice_id}`), p.net_paid, p.wht_amount, p.gross_settled)
    } else if (p.refill_id) {
      const direct = billByKey.get(`refill:${p.refill_id}`)
      if (direct) {
        applyToBill(direct, p.net_paid, p.wht_amount, p.gross_settled)
      } else {
        const firstSplit = Array.from(billByKey.values()).find((b) => b.refillId === p.refill_id)
        applyToBill(firstSplit, p.net_paid, p.wht_amount, p.gross_settled)
      }
    }
  }

  // Finalize bill status badges
  const allBills = Array.from(billByKey.values())
    .map((b) => {
      let status: PayableBillItem["status"] = "unpaid"
      if (b.grossAmount > 0 && b.remainingBalance <= 0.01) {
        status = "paid"
      } else if (b.grossSettled > 0) {
        // Detect if remaining balance is a small WHT sliver (< 8% left on invoice and no WHT applied yet)
        const approxRatio = b.grossAmount > 0 ? b.remainingBalance / b.grossAmount : 0
        status = b.whtWithheld === 0 && approxRatio > 0 && approxRatio <= 0.065 ? "wht_only_left" : "part_paid"
      }
      return { ...b, status }
    })
    .sort((a, b) => new Date(b.billDate).getTime() - new Date(a.billDate).getTime())

  // 4. Assemble EnrichedSupplierAccount list
  const accounts: EnrichedSupplierAccount[] = Array.from(supByKey.entries()).map(([sk, sup]) => {
    const supRefills = refillsBySupplierKey.get(sk) || []
    const supBills = allBills.filter((b) => normalizeSupplierKey(b.supplierName) === sk)
    const supPayments = (paymentsBySupplierKey.get(sk) || []).sort(
      (a, b) => new Date(b.payment_date).getTime() - new Date(a.payment_date).getTime()
    )

    const totalLitersSupplied = roundMoney(supRefills.reduce((s, r) => s + Number(r.quantity_liters || 0), 0))
    const totalRefillsValue = roundMoney(
      supRefills.reduce((s, r) => {
        const val =
          r.total_cost != null && r.total_cost > 0
            ? Number(r.total_cost)
            : Number(r.quantity_liters || 0) * Number(r.cost_per_liter || 0)
        return s + val
      }, 0)
    )
    const directInvoicesValue = roundMoney(
      supBills.filter((b) => !b.refillId).reduce((s, b) => s + b.grossAmount, 0)
    )
    const totalBilledValue = roundMoney(
      supBills.reduce((s, b) => s + b.grossAmount, 0)
    )

    const validPayments = supPayments.filter((p) => !(p.payment_method === "cheque" && p.cheque_status === "bounced"))
    const bouncedPayments = supPayments.filter((p) => p.payment_method === "cheque" && p.cheque_status === "bounced")

    const totalCashChequePaid = roundMoney(validPayments.reduce((s, p) => s + p.net_paid, 0))
    const totalPendingChequesList = validPayments.filter(
      (p) => p.payment_method === "cheque" && (p.cheque_status === "issued" || p.cheque_status === "pdc" || p.cheque_status === "presented")
    )
    const totalPendingCheques = roundMoney(totalPendingChequesList.reduce((s, p) => s + p.net_paid, 0))
    const totalClearedPaid = roundMoney(totalCashChequePaid - totalPendingCheques)
    const totalBouncedCheques = roundMoney(bouncedPayments.reduce((s, p) => s + p.net_paid, 0))

    const totalWhtWithheld = roundMoney(validPayments.reduce((s, p) => s + p.wht_amount, 0))
    const totalWhtRemittedKra = roundMoney(
      validPayments.filter((p) => p.wht_status === "remitted_kra").reduce((s, p) => s + p.wht_amount, 0)
    )
    const totalWhtPendingKra = roundMoney(
      validPayments.filter((p) => p.wht_status === "withheld").reduce((s, p) => s + p.wht_amount, 0)
    )
    const totalSettledValue = roundMoney(validPayments.reduce((s, p) => s + p.gross_settled, 0))
    const openingBalance = roundMoney(sup.opening_balance)
    const rawOutstanding = roundMoney(openingBalance + totalBilledValue - totalSettledValue)
    const outstandingBalance = Math.abs(rawOutstanding) < 0.01 ? 0 : rawOutstanding

    const status: EnrichedSupplierAccount["status"] =
      outstandingBalance < -0.5
        ? "overpaid"
        : outstandingBalance <= 0.5
          ? "settled"
          : totalSettledValue > 0
            ? "part_paid"
            : "unpaid"

    const lastDeliveryDate =
      supRefills.length > 0
        ? [...supRefills].sort((a, b) => new Date(b.delivery_date).getTime() - new Date(a.delivery_date).getTime())[0]
            .delivery_date
        : null
    const lastPaymentDate = supPayments.length > 0 ? supPayments[0].payment_date : null

    return {
      key: sk,
      supplier: sup,
      isAutoDiscovered: autoDiscoveredKeys.has(sk),
      refillCount: supRefills.length,
      totalLitersSupplied,
      totalRefillsValue,
      directInvoicesValue,
      totalBilledValue,
      openingBalance,
      totalCashChequePaid,
      totalClearedPaid,
      totalPendingCheques,
      pendingChequesCount: totalPendingChequesList.length,
      totalBouncedCheques,
      totalWhtWithheld,
      totalWhtRemittedKra,
      totalWhtPendingKra,
      totalSettledValue,
      outstandingBalance,
      unpaidBillsCount: supBills.filter((b) => b.remainingBalance > 0.01).length,
      lastDeliveryDate,
      lastPaymentDate,
      status,
      bills: supBills,
      refills: supRefills,
      payments: supPayments,
    }
  }).sort((a, b) => b.outstandingBalance - a.outstandingBalance || b.totalBilledValue - a.totalBilledValue)

  const dropdownSupplierNames = Array.from(
    new Set(
      accounts
        .filter((a) => a.supplier.is_active && a.supplier.supplier_name !== "Unspecified Supplier")
        .map((a) => a.supplier.supplier_name)
    )
  ).sort((a, b) => a.localeCompare(b))

  return { accounts, allBills, dropdownSupplierNames }
}

export function buildSuppliersAndPaymentsSql(schema?: string | null): string {
  const s = (schema || getActiveDbSchema() || "public").replace(/[^a-zA-Z0-9_]/g, "") || "public"
  return `-- ALPHA ENERGY POS — SUPPLIERS, SPLIT REFILL INVOICES, CHEQUES & WHT
-- Target Schema: "${s}"
CREATE TABLE IF NOT EXISTS "${s}".suppliers (
  supplier_id SERIAL PRIMARY KEY,
  supplier_code VARCHAR(40) NOT NULL UNIQUE,
  supplier_name VARCHAR(180) NOT NULL,
  category VARCHAR(60) NOT NULL DEFAULT 'fuel_omc',
  kra_pin VARCHAR(40),
  epra_license VARCHAR(80),
  contact_person VARCHAR(120),
  phone VARCHAR(40),
  email VARCHAR(140),
  physical_address TEXT,
  bank_name VARCHAR(120),
  bank_branch VARCHAR(120),
  bank_account_no VARCHAR(80),
  mpesa_paybill_till VARCHAR(80),
  payment_terms_days INTEGER NOT NULL DEFAULT 14,
  default_wht_rate NUMERIC(6,2) NOT NULL DEFAULT 0.00,
  wht_exempt BOOLEAN NOT NULL DEFAULT false,
  opening_balance NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  credit_limit NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  is_active BOOLEAN NOT NULL DEFAULT true,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "${s}".supplier_invoices (
  invoice_id SERIAL PRIMARY KEY,
  invoice_code VARCHAR(50) NOT NULL UNIQUE,
  supplier_id INTEGER,
  supplier_name VARCHAR(180) NOT NULL,
  refill_id INTEGER,
  refill_code VARCHAR(60),
  station_id INTEGER,
  invoice_no VARCHAR(100) NOT NULL,
  delivery_note_no VARCHAR(100),
  invoice_type VARCHAR(40) NOT NULL DEFAULT 'fuel_split',
  invoice_date DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date DATE,
  gross_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  vat_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  default_wht_rate NUMERIC(6,2) NOT NULL DEFAULT 0.00,
  description TEXT,
  status VARCHAR(30) NOT NULL DEFAULT 'unpaid',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "${s}".supplier_payments (
  payment_id SERIAL PRIMARY KEY,
  payment_code VARCHAR(50) NOT NULL UNIQUE,
  supplier_id INTEGER,
  supplier_name VARCHAR(180) NOT NULL,
  invoice_id INTEGER,
  invoice_no VARCHAR(100),
  refill_id INTEGER,
  refill_code VARCHAR(60),
  station_id INTEGER,
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  payment_method VARCHAR(30) NOT NULL DEFAULT 'cheque',
  cheque_number VARCHAR(80),
  cheque_date DATE,
  cheque_bank VARCHAR(120),
  cheque_branch VARCHAR(120),
  cheque_status VARCHAR(30) NOT NULL DEFAULT 'issued',
  cheque_cleared_date DATE,
  reference_no VARCHAR(120),
  gross_settled NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  wht_rate NUMERIC(6,2) NOT NULL DEFAULT 0.00,
  wht_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  wht_basis VARCHAR(40) NOT NULL DEFAULT 'none',
  wht_status VARCHAR(30) NOT NULL DEFAULT 'none',
  wht_cert_no VARCHAR(100),
  wht_prn VARCHAR(100),
  wht_remitted_date DATE,
  net_paid NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  allocations_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  paid_by VARCHAR(120),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE "${s}".fuel_refills ADD COLUMN IF NOT EXISTS supplier_id INTEGER;
GRANT USAGE ON SCHEMA "${s}" TO anon, authenticated, service_role;
GRANT ALL ON "${s}".suppliers, "${s}".supplier_invoices, "${s}".supplier_payments TO anon, authenticated, service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA "${s}" TO anon, authenticated, service_role;
ALTER TABLE "${s}".suppliers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "allow_all_suppliers_${s}" ON "${s}".suppliers;
CREATE POLICY "allow_all_suppliers_${s}" ON "${s}".suppliers FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE "${s}".supplier_invoices ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "allow_all_supplier_invoices_${s}" ON "${s}".supplier_invoices;
CREATE POLICY "allow_all_supplier_invoices_${s}" ON "${s}".supplier_invoices FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE "${s}".supplier_payments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "allow_all_supplier_payments_${s}" ON "${s}".supplier_payments;
CREATE POLICY "allow_all_supplier_payments_${s}" ON "${s}".supplier_payments FOR ALL USING (true) WITH CHECK (true);
NOTIFY pgrst, 'reload schema';`
}
