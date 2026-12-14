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
  mpesa_till_number: string
  mpesa_shortcode: string
  mpesa_passkey: string
  mpesa_consumer_key: string
  mpesa_consumer_secret: string
  daraja_environment: DarajaEnvironment
  register_version: DarajaRegisterVersion
  c2b_channel: C2BChannelType
  response_type: C2BResponseType
  confirmation_url: string
  validation_url: string
  stk_callback_url: string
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
  response_type: C2BResponseType
  confirmation_url: string
  validation_url: string
  stk_callback_url: string
  hide_creditor_c2b: boolean
  auto_link_creditor_c2b: boolean
  auto_lock_on_shift_close: boolean
  apk_visibility_seconds: number
  last_registered_at?: string | null
  last_register_status?: string | null
}

const C2B_EXT_STORAGE_KEY = "alpha_energy_station_c2b_profiles_v1"

export const DEFAULT_APP_ORIGIN = "https://energy-web-app-sage.vercel.app"

export function buildDefaultConfirmationUrl(stationId: number, origin = DEFAULT_APP_ORIGIN): string {
  return `${origin.replace(/\/$/, "")}/api/pay/c2b-confirm?station_id=${stationId}`
}

export function buildDefaultValidationUrl(stationId: number, origin = DEFAULT_APP_ORIGIN): string {
  return `${origin.replace(/\/$/, "")}/api/pay/c2b-validate?station_id=${stationId}`
}

export function buildDefaultStkCallbackUrl(stationId: number, origin = DEFAULT_APP_ORIGIN): string {
  return `${origin.replace(/\/$/, "")}/api/pay/stk-callback?station_id=${stationId}`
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

export function defaultExtendedMeta(stationId: number, origin = DEFAULT_APP_ORIGIN): ExtendedC2BMeta {
  return {
    daraja_environment: "production",
    register_version: "v2",
    c2b_channel: "buy_goods",
    response_type: "Completed",
    confirmation_url: buildDefaultConfirmationUrl(stationId, origin),
    validation_url: buildDefaultValidationUrl(stationId, origin),
    stk_callback_url: buildDefaultStkCallbackUrl(stationId, origin),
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
  origin = DEFAULT_APP_ORIGIN
): Promise<StationC2BConfig[]> {
  const { data: stationsData, error } = await primaryClient
    .from("stations")
    .select(
      "station_id, station_code, station_name, is_active, mpesa_till_number, mpesa_shortcode, mpesa_passkey, mpesa_consumer_key, mpesa_consumer_secret, last_sync_at"
    )
    .order("station_id", { ascending: true })

  if (error) throw error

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
    const defaults = defaultExtendedMeta(sid, origin)
    const ext = {
      ...defaults,
      ...(localMap[String(sid)] || {}),
      ...(dbExtendedMap[sid] || {}),
    }

    return {
      station_id: sid,
      station_code: String(st.station_code || `STN${sid}`),
      station_name: String(st.station_name || `Station #${sid}`),
      is_active: Boolean(st.is_active ?? true),
      mpesa_till_number: String(st.mpesa_till_number || ""),
      mpesa_shortcode: String(st.mpesa_shortcode || ""),
      mpesa_passkey: String(st.mpesa_passkey || ""),
      mpesa_consumer_key: String(st.mpesa_consumer_key || ""),
      mpesa_consumer_secret: String(st.mpesa_consumer_secret || ""),
      daraja_environment: (ext.daraja_environment as DarajaEnvironment) || "production",
      register_version: (ext.register_version as DarajaRegisterVersion) || "v2",
      c2b_channel: (ext.c2b_channel as C2BChannelType) || "buy_goods",
      response_type: (ext.response_type as C2BResponseType) || "Completed",
      confirmation_url: ext.confirmation_url || buildDefaultConfirmationUrl(sid, origin),
      validation_url: ext.validation_url || buildDefaultValidationUrl(sid, origin),
      stk_callback_url: ext.stk_callback_url || buildDefaultStkCallbackUrl(sid, origin),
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
  config: StationC2BConfig
): Promise<{ syncedSecondary: boolean; extendedTableSaved: boolean }> {
  const clampedSeconds = clampApkVisibilitySeconds(config.apk_visibility_seconds)
  const syncMarker = encodeApkVisibilitySyncTimestamp(clampedSeconds)

  const stationPatch = {
    mpesa_till_number: config.mpesa_till_number.trim() || null,
    mpesa_shortcode: config.mpesa_shortcode.trim() || null,
    mpesa_passkey: config.mpesa_passkey.trim() || null,
    mpesa_consumer_key: config.mpesa_consumer_key.trim() || null,
    mpesa_consumer_secret: config.mpesa_consumer_secret.trim() || null,
    last_sync_at: syncMarker,
  }

  // 1. Save directly to primary Supabase stations table (read by Web App & Android APK)
  const { error: primaryErr } = await primaryClient
    .from("stations")
    .update(stationPatch)
    .eq("station_id", config.station_id)

  if (primaryErr) throw primaryErr

  // 2. Mirror station Till/ShortCode & APK timer to secondary live C2B Supabase host (pxcda)
  let syncedSecondary = false
  try {
    const secondary = getSecondaryC2BClient()
    const { data: existingSec } = await secondary
      .from("stations")
      .select("station_id")
      .eq("station_id", config.station_id)
      .maybeSingle()

    if (existingSec) {
      const { error: secErr } = await secondary
        .from("stations")
        .update(stationPatch)
        .eq("station_id", config.station_id)
      if (!secErr) syncedSecondary = true
    } else {
      const { error: secInsertErr } = await secondary.from("stations").insert({
        station_id: config.station_id,
        station_code: config.station_code,
        station_name: config.station_name,
        is_active: config.is_active,
        ...stationPatch,
      })
      if (!secInsertErr) syncedSecondary = true
    }
  } catch {
    syncedSecondary = false
  }

  // 3. Persist extended metadata locally + in c2b_station_settings (if migration was applied)
  const extPayload = {
    station_id: config.station_id,
    daraja_environment: config.daraja_environment,
    register_version: config.register_version,
    c2b_channel: config.c2b_channel,
    transaction_type:
      config.c2b_channel === "paybill" ? "CustomerPayBillOnline" : "CustomerBuyGoodsOnline",
    response_type: config.response_type,
    confirmation_url: config.confirmation_url.trim(),
    validation_url: config.validation_url.trim(),
    stk_callback_url: config.stk_callback_url.trim(),
    hide_creditor_c2b: config.hide_creditor_c2b,
    auto_link_creditor_c2b: config.auto_link_creditor_c2b,
    auto_lock_on_shift_close: config.auto_lock_on_shift_close,
    apk_visibility_seconds: clampedSeconds,
    last_registered_at: config.last_registered_at || null,
    last_register_status: config.last_register_status || null,
    updated_at: new Date().toISOString(),
  }

  saveLocalExtendedMeta(config.station_id, extPayload)

  let extendedTableSaved = false
  try {
    const { error: extErr } = await primaryClient
      .from("c2b_station_settings")
      .upsert(extPayload, { onConflict: "station_id" })
    if (!extErr) extendedTableSaved = true
  } catch {
    extendedTableSaved = false
  }

  return { syncedSecondary, extendedTableSaved }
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
