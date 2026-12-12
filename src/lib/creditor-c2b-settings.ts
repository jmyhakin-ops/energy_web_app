// Persisted configuration for Saved Creditor C2B Protection, Mobile APK Visibility Window & Shift-Close Lockout

import type { SupabaseClient } from "@supabase/supabase-js"

export const MAX_APK_C2B_VISIBILITY_MINUTES = 1440 // Up to 24 hours
export const MAX_APK_C2B_VISIBILITY_SECONDS = MAX_APK_C2B_VISIBILITY_MINUTES * 60
export const MIN_APK_C2B_VISIBILITY_SECONDS = 10
export const DEFAULT_APK_C2B_VISIBILITY_SECONDS = 180 // Default 3 mins (fully customizable in Web App)

export interface CreditorC2BSettings {
  /** Keep M-Pesa C2B payments from saved credit_customers hidden on mobile Pump Attendants' POS */
  hideCreditorC2bFromAttendants: boolean
  /** Automatically apply matched creditor C2B receipts to credit_payments & settle balance in Web App */
  autoLinkCreditorC2b: boolean
  /** How long unlinked C2B payments show in Mobile APK awaiting linking (customizable minutes, 10s - 24h) */
  apkC2bVisibilitySeconds: number
  /** Automatically block/lock attendant POS & pop-up alerts when their last active shift closes */
  autoLockAttendantOnShiftClose: boolean
}

const STORAGE_KEY = "alpha_energy_creditor_c2b_settings_v1"

export const DEFAULT_CREDITOR_C2B_SETTINGS: CreditorC2BSettings = {
  hideCreditorC2bFromAttendants: true,
  autoLinkCreditorC2b: false,
  apkC2bVisibilitySeconds: DEFAULT_APK_C2B_VISIBILITY_SECONDS,
  autoLockAttendantOnShiftClose: true,
}

export function clampApkVisibilitySeconds(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_APK_C2B_VISIBILITY_SECONDS
  return Math.min(MAX_APK_C2B_VISIBILITY_SECONDS, Math.max(MIN_APK_C2B_VISIBILITY_SECONDS, Math.round(value)))
}

export function formatApkVisibilityWindow(seconds: number): string {
  const clamped = clampApkVisibilitySeconds(seconds)
  const hrs = Math.floor(clamped / 3600)
  const mins = Math.floor((clamped % 3600) / 60)
  const rem = clamped % 60
  if (hrs > 0) {
    return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`
  }
  if (mins === 0) return `${rem}s`
  if (rem === 0) return `${mins} min${mins === 1 ? "" : "s"}`
  return `${mins}m ${rem}s`
}

/**
 * Encode APK unlinked C2B visibility seconds (10..86400) as an unambiguous 1970-01-01/02
 * sentinel timestamp in stations.last_sync_at so Web App and Mobile APK share custom minutes live.
 */
export function encodeApkVisibilitySyncTimestamp(seconds: number): string {
  const clamped = clampApkVisibilitySeconds(seconds)
  return new Date(clamped * 1000).toISOString()
}

export function decodeApkVisibilitySyncTimestamp(iso?: string | null): number | null {
  if (!iso) return null
  const ms = Date.parse(iso)
  if (!Number.isFinite(ms)) return null
  if (ms < 1000 || ms > MAX_APK_C2B_VISIBILITY_SECONDS * 1000) return null
  return clampApkVisibilitySeconds(ms / 1000)
}

export async function syncApkVisibilityToSupabase(
  client: SupabaseClient | null,
  seconds: number
): Promise<number> {
  const clamped = clampApkVisibilitySeconds(seconds)
  const prev = loadCreditorC2BSettings()
  saveCreditorC2BSettings({ ...prev, apkC2bVisibilitySeconds: clamped })
  if (!client) return clamped
  const marker = encodeApkVisibilitySyncTimestamp(clamped)
  const { error } = await client
    .from("stations")
    .update({ last_sync_at: marker })
    .eq("is_active", true)
  if (error) throw error
  return clamped
}

export function extractApkVisibilityFromStations(
  stations: Array<{ last_sync_at?: string | null }>
): number | null {
  for (const st of stations) {
    const parsed = decodeApkVisibilitySyncTimestamp(st.last_sync_at)
    if (parsed !== null) return parsed
  }
  return null
}

export function loadCreditorC2BSettings(): CreditorC2BSettings {
  if (typeof window === "undefined") return DEFAULT_CREDITOR_C2B_SETTINGS
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_CREDITOR_C2B_SETTINGS
    const parsed = JSON.parse(raw) as Partial<CreditorC2BSettings>
    return {
      hideCreditorC2bFromAttendants:
        typeof parsed.hideCreditorC2bFromAttendants === "boolean"
          ? parsed.hideCreditorC2bFromAttendants
          : true,
      autoLinkCreditorC2b:
        typeof parsed.autoLinkCreditorC2b === "boolean" ? parsed.autoLinkCreditorC2b : false,
      apkC2bVisibilitySeconds:
        typeof parsed.apkC2bVisibilitySeconds === "number"
          ? clampApkVisibilitySeconds(parsed.apkC2bVisibilitySeconds)
          : DEFAULT_APK_C2B_VISIBILITY_SECONDS,
      autoLockAttendantOnShiftClose:
        typeof parsed.autoLockAttendantOnShiftClose === "boolean"
          ? parsed.autoLockAttendantOnShiftClose
          : true,
    }
  } catch {
    return DEFAULT_CREDITOR_C2B_SETTINGS
  }
}

export function saveCreditorC2BSettings(next: CreditorC2BSettings): void {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        ...next,
        apkC2bVisibilitySeconds: clampApkVisibilitySeconds(next.apkC2bVisibilitySeconds),
      })
    )
  } catch {
    // ignore storage errors
  }
}
