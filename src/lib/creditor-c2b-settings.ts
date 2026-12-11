// Persisted configuration for Saved Creditor C2B Protection & Auto-Settlement

export interface CreditorC2BSettings {
  /** Keep M-Pesa C2B payments from saved credit_customers hidden on mobile Pump Attendants' POS */
  hideCreditorC2bFromAttendants: boolean
  /** Automatically apply matched creditor C2B receipts to credit_payments & settle balance in Web App */
  autoLinkCreditorC2b: boolean
}

const STORAGE_KEY = "alpha_energy_creditor_c2b_settings_v1"

export const DEFAULT_CREDITOR_C2B_SETTINGS: CreditorC2BSettings = {
  hideCreditorC2bFromAttendants: true,
  autoLinkCreditorC2b: false,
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
    }
  } catch {
    return DEFAULT_CREDITOR_C2B_SETTINGS
  }
}

export function saveCreditorC2BSettings(next: CreditorC2BSettings): void {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // ignore storage errors
  }
}
