import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import {
  DEFAULT_APK_C2B_VISIBILITY_SECONDS,
  clampApkVisibilitySeconds,
  encodeApkVisibilitySyncTimestamp,
} from "./creditor-c2b-settings"

export type DarajaEnvironment = "production" | "sandbox"
export type DarajaRegisterVersion = "v2" | "v1"
export type C2BChannelType = "buy_goods" | "paybill"
export type C2BResponseType = "Completed" | "Cancelled"

export interface StationC2BConfig {
  station_id: number
  station_code: string
  station_name: string
  is_active: boolean
  // Separated M-Pesa C2B Credentials (Till / Paybill auto-receive & Daraja URL registration)
  mpesa_till_number: string
  mpesa_shortcode: string
  mpesa_consumer_key: string
  mpesa_consumer_secret: string
  daraja_environment: DarajaEnvironment
  register_version: DarajaRegisterVersion
  c2b_channel: C2BChannelType
  response_type: C2BResponseType
  confirmation_url: string
  validation_url: string
  // Separated M-Pesa STK Push Credentials (Lipa Na M-Pesa Express Prompt)
  stk_environment: DarajaEnvironment
  stk_transaction_type: "CustomerBuyGoodsOnline" | "CustomerPayBillOnline"
  stk_shortcode: string
  stk_party_b: string
  stk_consumer_key: string
  stk_consumer_secret: string
  stk_passkey: string
  mpesa_passkey: string
  stk_callback_url: string
  // APK & Policy
  hide_creditor_c2b: boolean
  auto_link_creditor_c2b: boolean
  auto_lock_on_shift_close: boolean
  apk_visibility_seconds: number
  last_registered_at?: string | null
  last_register_status?: string | null
  last_sync_at?: string | null
}

export interface ExtendedC2BMeta {
  daraja_environment: DarajaEnvironment
  register_version: DarajaRegisterVersion
  c2b_channel: C2BChannelType
  c2b_environment?: DarajaEnvironment
  c2b_shortcode?: string | null
  c2b_till_number?: string | null
  c2b_consumer_key?: string | null
  c2b_consumer_secret?: string | null
  response_type: C2BResponseType
  confirmation_url: string
  validation_url: string
  stk_environment: DarajaEnvironment
  stk_transaction_type: "CustomerBuyGoodsOnline" | "CustomerPayBillOnline"
  stk_shortcode: string
  stk_party_b: string
  stk_consumer_key: string
  stk_consumer_secret: string
  stk_passkey: string
  stk_callback_url: string
  hide_creditor_c2b: boolean
  auto_link_creditor_c2b: boolean
  auto_lock_on_shift_close: boolean
  apk_visibility_seconds: number
  last_registered_at?: string | null
  last_register_status?: string | null
}

export interface SaveStationConfigResult {
  stationsSaved: boolean
  profileTableSaved: boolean
  separatedColumnsSaved: boolean
  syncedSecondary: boolean
  extendedTableSaved: boolean
  needsMigrationSql: boolean
  warning?: string | null
}

const C2B_EXT_STORAGE_KEY = "alpha_energy_station_c2b_profiles_v1"

export const DEFAULT_APP_ORIGIN = "https://energy-web-app-sage.vercel.app"

export function buildDefaultConfirmationUrl(
  stationId: number,
  origin = DEFAULT_APP_ORIGIN,
  schema = "public"
): string {
  const cleanOrigin = origin.replace(/\/$/, "")
  if (schema && schema !== "public") {
    return `${cleanOrigin}/api/pay/confirm/${encodeURIComponent(schema)}/${stationId}`
  }
  return `${cleanOrigin}/api/pay/c2b-confirm?station_id=${stationId}`
}

export function buildDefaultValidationUrl(
  stationId: number,
  origin = DEFAULT_APP_ORIGIN,
  schema = "public"
): string {
  const cleanOrigin = origin.replace(/\/$/, "")
  if (schema && schema !== "public") {
    return `${cleanOrigin}/api/pay/validate/${encodeURIComponent(schema)}/${stationId}`
  }
  return `${cleanOrigin}/api/pay/c2b-validate?station_id=${stationId}`
}

export function buildDefaultStkCallbackUrl(
  stationId: number,
  origin = DEFAULT_APP_ORIGIN,
  schema = "public"
): string {
  const schemaSuffix =
    schema && schema !== "public" ? `&schema=${encodeURIComponent(schema)}` : ""
  return `${origin.replace(/\/$/, "")}/api/pay/stk-callback?station_id=${stationId}${schemaSuffix}`
}

/**
 * Safaricom Daraja strictly rejects callback URLs containing "mpesa", "m-pesa", or "safaricom".
 */
export function validateDarajaCallbackUrl(url: string): { valid: boolean; reason?: string } {
  const clean = (url || "").trim()
  if (!clean) return { valid: false, reason: "URL cannot be empty" }
  if (!clean.startsWith("https://")) {
    return { valid: false, reason: "Production Daraja URLs must start with https://" }
  }
  const lower = clean.toLowerCase()
  if (lower.includes("localhost") || lower.includes("127.0.0.1")) {
    return { valid: false, reason: "Localhost URLs cannot receive live Safaricom callbacks" }
  }
  if (/m-?pesa|safaricom/i.test(lower)) {
    return {
      valid: false,
      reason: 'Safaricom blocks callback URLs containing "mpesa", "m-pesa", or "safaricom". Use /api/pay/c2b-confirm instead.',
    }
  }
  return { valid: true }
}

const C2B_HOST_URL =
  process.env.NEXT_PUBLIC_C2B_SUPABASE_URL || "https://pxcdaivlvltmdifxietb.supabase.co"
const C2B_HOST_KEY =
  process.env.NEXT_PUBLIC_C2B_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB4Y2RhaXZsdmx0bWRpZnhpZXRiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjU3NDI3NDIsImV4cCI6MjA4MTMxODc0Mn0.s6nv24s6M83gAcW_nSKCBfcXcqJ_7owwqdObPDT7Ky0"

export function getSecondaryC2BClient(): SupabaseClient {
  return createClient(C2B_HOST_URL, C2B_HOST_KEY)
}

export function defaultExtendedMeta(
  stationId: number,
  origin = DEFAULT_APP_ORIGIN,
  schema = "public"
): ExtendedC2BMeta {
  return {
    daraja_environment: "production",
    register_version: "v2",
    c2b_channel: "buy_goods",
    response_type: "Completed",
    confirmation_url: buildDefaultConfirmationUrl(stationId, origin, schema),
    validation_url: buildDefaultValidationUrl(stationId, origin, schema),
    stk_environment: "production",
    stk_transaction_type: "CustomerBuyGoodsOnline",
    stk_shortcode: "",
    stk_party_b: "",
    stk_consumer_key: "",
    stk_consumer_secret: "",
    stk_passkey: "",
    stk_callback_url: buildDefaultStkCallbackUrl(stationId, origin, schema),
    hide_creditor_c2b: true,
    auto_link_creditor_c2b: false,
    auto_lock_on_shift_close: true,
    apk_visibility_seconds: DEFAULT_APK_C2B_VISIBILITY_SECONDS,
    last_registered_at: null,
    last_register_status: null,
  }
}

export function loadLocalExtendedMap(): Record<string, Partial<ExtendedC2BMeta>> {
  if (typeof window === "undefined") return {}
  try {
    const raw = window.localStorage.getItem(C2B_EXT_STORAGE_KEY)
    return raw ? (JSON.parse(raw) as Record<string, Partial<ExtendedC2BMeta>>) : {}
  } catch {
    return {}
  }
}

export function saveLocalExtendedMeta(stationId: number, meta: Partial<ExtendedC2BMeta>): void {
  if (typeof window === "undefined") return
  try {
    const current = loadLocalExtendedMap()
    current[String(stationId)] = { ...current[String(stationId)], ...meta }
    window.localStorage.setItem(C2B_EXT_STORAGE_KEY, JSON.stringify(current))
  } catch {
    // ignore storage quota errors
  }
}

export async function fetchAllStationC2BConfigs(
  primaryClient: SupabaseClient,
  origin = DEFAULT_APP_ORIGIN,
  activeSchema = "public"
): Promise<StationC2BConfig[]> {
  let stationsData: Record<string, unknown>[] | null = null

  // Try selecting separated stk_* columns if migration is present, fallback cleanly to core columns
  const fullSelect = await primaryClient
    .from("stations")
    .select(
      "station_id, station_code, station_name, is_active, mpesa_till_number, mpesa_shortcode, mpesa_passkey, mpesa_consumer_key, mpesa_consumer_secret, stk_environment, stk_transaction_type, stk_shortcode, stk_party_b, stk_consumer_key, stk_consumer_secret, stk_passkey, last_sync_at"
    )
    .order("station_id", { ascending: true })

  if (fullSelect.error) {
    const coreSelect = await primaryClient
      .from("stations")
      .select(
        "station_id, station_code, station_name, is_active, mpesa_till_number, mpesa_shortcode, mpesa_passkey, mpesa_consumer_key, mpesa_consumer_secret, last_sync_at"
      )
      .order("station_id", { ascending: true })
    if (coreSelect.error) throw coreSelect.error
    stationsData = (coreSelect.data as Record<string, unknown>[]) || []
  } else {
    stationsData = (fullSelect.data as Record<string, unknown>[]) || []
  }

  let dbExtendedMap: Record<number, Partial<ExtendedC2BMeta>> = {}
  try {
    const { data: extRows, error: extErr } = await primaryClient
      .from("c2b_station_settings")
      .select("*")
    if (!extErr && extRows) {
      for (const r of extRows as Array<Partial<ExtendedC2BMeta> & { station_id: number }>) {
        dbExtendedMap[r.station_id] = r
      }
    }
  } catch {
    dbExtendedMap = {}
  }

  const localMap = loadLocalExtendedMap()

  return (stationsData || []).map((st: Record<string, unknown>) => {
    const sid = Number(st.station_id)
    const defaults = defaultExtendedMeta(sid, origin, activeSchema)
    const ext = {
      ...defaults,
      ...(localMap[String(sid)] || {}),
      ...(dbExtendedMap[sid] || {}),
    }

    const c2bTill = String(ext.c2b_till_number || st.mpesa_till_number || "")
    const c2bShortcode = String(ext.c2b_shortcode || st.mpesa_shortcode || "")
    const c2bKey = String(ext.c2b_consumer_key || st.mpesa_consumer_key || "")
    const c2bSecret = String(ext.c2b_consumer_secret || st.mpesa_consumer_secret || "")
    const stkPasskey = String(ext.stk_passkey || st.stk_passkey || st.mpesa_passkey || "")

    return {
      station_id: sid,
      station_code: String(st.station_code || `STN${sid}`),
      station_name: String(st.station_name || `Station #${sid}`),
      is_active: Boolean(st.is_active ?? true),
      mpesa_till_number: c2bTill,
      mpesa_shortcode: c2bShortcode,
      mpesa_consumer_key: c2bKey,
      mpesa_consumer_secret: c2bSecret,
      daraja_environment: ((ext.c2b_environment || ext.daraja_environment) as DarajaEnvironment) || "production",
      register_version: (ext.register_version as DarajaRegisterVersion) || "v2",
      c2b_channel: (ext.c2b_channel as C2BChannelType) || "buy_goods",
      response_type: (ext.response_type as C2BResponseType) || "Completed",
      confirmation_url: ext.confirmation_url || buildDefaultConfirmationUrl(sid, origin, activeSchema),
      validation_url: ext.validation_url || buildDefaultValidationUrl(sid, origin, activeSchema),
      stk_environment: (ext.stk_environment as DarajaEnvironment) || (st.stk_environment as DarajaEnvironment) || (ext.daraja_environment as DarajaEnvironment) || "production",
      stk_transaction_type:
        (ext.stk_transaction_type as "CustomerBuyGoodsOnline" | "CustomerPayBillOnline") ||
        (st.stk_transaction_type as "CustomerBuyGoodsOnline" | "CustomerPayBillOnline") ||
        ((ext.c2b_channel || "buy_goods") === "paybill"
          ? "CustomerPayBillOnline"
          : "CustomerBuyGoodsOnline"),
      stk_shortcode: String(ext.stk_shortcode || st.stk_shortcode || c2bShortcode),
      stk_party_b: String(ext.stk_party_b || st.stk_party_b || c2bTill),
      stk_consumer_key: String(ext.stk_consumer_key || st.stk_consumer_key || ""),
      stk_consumer_secret: String(ext.stk_consumer_secret || st.stk_consumer_secret || ""),
      stk_passkey: stkPasskey,
      mpesa_passkey: stkPasskey,
      stk_callback_url: ext.stk_callback_url || buildDefaultStkCallbackUrl(sid, origin, activeSchema),
      hide_creditor_c2b: ext.hide_creditor_c2b ?? true,
      auto_link_creditor_c2b: ext.auto_link_creditor_c2b ?? false,
      auto_lock_on_shift_close: ext.auto_lock_on_shift_close ?? true,
      apk_visibility_seconds: clampApkVisibilitySeconds(
        Number(ext.apk_visibility_seconds || DEFAULT_APK_C2B_VISIBILITY_SECONDS)
      ),
      last_registered_at: ext.last_registered_at || null,
      last_register_status: ext.last_register_status || null,
      last_sync_at: (st.last_sync_at as string | null) || null,
    }
  })
}

export async function saveStationC2BConfig(
  primaryClient: SupabaseClient,
  config: StationC2BConfig,
  activeSchema = "public"
): Promise<SaveStationConfigResult> {
  const clampedSeconds = clampApkVisibilitySeconds(config.apk_visibility_seconds)
  const localMeta: Partial<ExtendedC2BMeta> = {
    daraja_environment: config.daraja_environment,
    register_version: config.register_version,
    c2b_channel: config.c2b_channel,
    c2b_environment: config.daraja_environment,
    c2b_shortcode: config.mpesa_shortcode.trim() || null,
    c2b_till_number: config.mpesa_till_number.trim() || null,
    c2b_consumer_key: config.mpesa_consumer_key.trim() || null,
    c2b_consumer_secret: config.mpesa_consumer_secret.trim() || null,
    response_type: config.response_type,
    confirmation_url: config.confirmation_url.trim(),
    validation_url: config.validation_url.trim(),
    stk_environment: config.stk_environment,
    stk_transaction_type: config.stk_transaction_type,
    stk_shortcode: config.stk_shortcode.trim(),
    stk_party_b: config.stk_party_b.trim(),
    stk_consumer_key: config.stk_consumer_key.trim(),
    stk_consumer_secret: config.stk_consumer_secret.trim(),
    stk_passkey: (config.stk_passkey || config.mpesa_passkey).trim(),
    stk_callback_url: config.stk_callback_url.trim(),
    hide_creditor_c2b: config.hide_creditor_c2b,
    auto_link_creditor_c2b: config.auto_link_creditor_c2b,
    auto_lock_on_shift_close: config.auto_lock_on_shift_close,
    apk_visibility_seconds: clampedSeconds,
    last_registered_at: config.last_registered_at || null,
    last_register_status: config.last_register_status || null,
  }
  saveLocalExtendedMeta(config.station_id, localMeta)

  // Save via server API route (uses service role if available & handles progressive DB column fallback cleanly)
  if (typeof window !== "undefined") {
    try {
      const resp = await fetch("/api/pay/station-config", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-db-schema": activeSchema,
        },
        body: JSON.stringify({ config, schema: activeSchema }),
      })
      const json = (await resp.json()) as Record<string, unknown>
      if (resp.ok && json.success) {
        return {
          stationsSaved: Boolean(json.stationsSaved ?? true),
          profileTableSaved: Boolean(json.profileTableSaved),
          separatedColumnsSaved: Boolean(json.separatedColumnsSaved),
          syncedSecondary: Boolean(json.syncedSecondary),
          extendedTableSaved: Boolean(json.profileTableSaved),
          needsMigrationSql: Boolean(json.needsMigrationSql),
          warning: (json.warning as string | null) || null,
        }
      }
      if (!resp.ok && json.message) {
        throw new Error(String(json.message))
      }
    } catch (apiErr) {
      // If offline or API unreachable, fall through to direct client update below
      console.warn("[saveStationC2BConfig] server route fallback:", apiErr)
    }
  }

  // Direct Supabase fallback
  const syncMarker = encodeApkVisibilitySyncTimestamp(clampedSeconds)
  const stkPasskey = (config.stk_passkey || config.mpesa_passkey).trim() || null
  const stationPatch = {
    mpesa_till_number: config.mpesa_till_number.trim() || null,
    mpesa_shortcode: config.mpesa_shortcode.trim() || null,
    mpesa_passkey: stkPasskey,
    mpesa_consumer_key: config.mpesa_consumer_key.trim() || null,
    mpesa_consumer_secret: config.mpesa_consumer_secret.trim() || null,
    last_sync_at: syncMarker,
  }

  const { error: primaryErr } = await primaryClient
    .from("stations")
    .update(stationPatch)
    .eq("station_id", config.station_id)

  if (primaryErr) throw primaryErr

  let profileTableSaved = false
  try {
    const { error: extErr } = await primaryClient.from("c2b_station_settings").upsert(
      {
        station_id: config.station_id,
        ...localMeta,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "station_id" }
    )
    if (!extErr) profileTableSaved = true
  } catch {
    profileTableSaved = false
  }

  return {
    stationsSaved: true,
    profileTableSaved,
    separatedColumnsSaved: profileTableSaved,
    syncedSecondary: false,
    extendedTableSaved: profileTableSaved,
    needsMigrationSql: !profileTableSaved,
    warning: profileTableSaved ? null : "Extended c2b_station_settings table SQL not applied yet.",
  }
}

/**
 * Find stations that accidentally share the exact same ShortCode or Till Number
 * (only flagged when two different active stations share credentials).
 */
export function detectStationC2BClashes(configs: StationC2BConfig[]): Record<number, string[]> {
  const clashes: Record<number, string[]> = {}
  const active = configs.filter((c) => c.is_active)

  for (const st of active) {
    const warnings: string[] = []
    const till = st.mpesa_till_number.trim()
    const sc = st.mpesa_shortcode.trim()

    if (till) {
      const others = active.filter(
        (o) => o.station_id !== st.station_id && o.mpesa_till_number.trim() === till
      )
      if (others.length > 0) {
        warnings.push(
          `Till ${till} is also assigned to: ${others.map((o) => o.station_name).join(", ")}`
        )
      }
    }

    if (sc) {
      const others = active.filter(
        (o) => o.station_id !== st.station_id && o.mpesa_shortcode.trim() === sc
      )
      if (others.length > 0) {
        warnings.push(
          `ShortCode ${sc} is shared with: ${others.map((o) => o.station_name).join(", ")} (use distinct Account Refs / BillRefNumber prefixes if intentional)`
        )
      }
    }

    if (warnings.length > 0) {
      clashes[st.station_id] = warnings
    }
  }
  return clashes
}
