// ==================== STATION TAX & INCLUSIVE VAT CONFIGURATION (8% DEFAULT) ====================

import { getActiveDbSchema } from "@/lib/supabase"

export type TaxCategory = "fuel" | "lubes" | "gases"

export interface StationTaxConfig {
  vatRatePct: number
  vatEnabledFuel: boolean
  vatEnabledLubes: boolean
  vatEnabledGases: boolean
  kraPin: string
  companyDisplayName: string
  showVatBreakdownOnReceipts: boolean
  updatedAt?: string
}

export const DEFAULT_VAT_RATE_PCT = 8

export const DEFAULT_TAX_CONFIG: StationTaxConfig = {
  vatRatePct: DEFAULT_VAT_RATE_PCT,
  vatEnabledFuel: true,
  vatEnabledLubes: true,
  vatEnabledGases: true,
  kraPin: "",
  companyDisplayName: "ALPHA ENERGY PETROLEUM GROUP",
  showVatBreakdownOnReceipts: true,
}

function getLegacyStorageKey(schema?: string): string {
  const safeSchema = (schema || getActiveDbSchema() || "public").replace(/[^a-zA-Z0-9_]/g, "")
  return `alpha_energy_tax_config_v1_${safeSchema || "public"}`
}

function getStorageKey(schema?: string): string {
  const safeSchema = (schema || getActiveDbSchema() || "public").replace(/[^a-zA-Z0-9_]/g, "")
  return `alpha_energy_tax_config_v2_${safeSchema || "public"}`
}

export function loadTaxConfig(schema?: string): StationTaxConfig {
  if (typeof window === "undefined") return DEFAULT_TAX_CONFIG
  try {
    const rawV2 = window.localStorage.getItem(getStorageKey(schema))
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as Partial<StationTaxConfig>
      const rate = Number(parsed.vatRatePct)
      return {
        vatRatePct: Number.isFinite(rate) && rate >= 0 && rate <= 50 ? rate : DEFAULT_VAT_RATE_PCT,
        vatEnabledFuel: typeof parsed.vatEnabledFuel === "boolean" ? parsed.vatEnabledFuel : true,
        vatEnabledLubes: typeof parsed.vatEnabledLubes === "boolean" ? parsed.vatEnabledLubes : true,
        vatEnabledGases: typeof parsed.vatEnabledGases === "boolean" ? parsed.vatEnabledGases : true,
        kraPin: typeof parsed.kraPin === "string" ? parsed.kraPin.trim().toUpperCase() : "",
        companyDisplayName:
          typeof parsed.companyDisplayName === "string" && parsed.companyDisplayName.trim()
            ? parsed.companyDisplayName.trim()
            : DEFAULT_TAX_CONFIG.companyDisplayName,
        showVatBreakdownOnReceipts:
          typeof parsed.showVatBreakdownOnReceipts === "boolean"
            ? parsed.showVatBreakdownOnReceipts
            : true,
        updatedAt: parsed.updatedAt,
      }
    }

    // Upgrade seamlessly from v1 while configuring default VAT rate to 8%
    const rawV1 = window.localStorage.getItem(getLegacyStorageKey(schema))
    const parsedV1 = rawV1 ? (JSON.parse(rawV1) as Partial<StationTaxConfig>) : {}
    const migrated: StationTaxConfig = {
      vatRatePct: DEFAULT_VAT_RATE_PCT,
      vatEnabledFuel: typeof parsedV1.vatEnabledFuel === "boolean" ? parsedV1.vatEnabledFuel : true,
      vatEnabledLubes: typeof parsedV1.vatEnabledLubes === "boolean" ? parsedV1.vatEnabledLubes : true,
      vatEnabledGases: typeof parsedV1.vatEnabledGases === "boolean" ? parsedV1.vatEnabledGases : true,
      kraPin: typeof parsedV1.kraPin === "string" ? parsedV1.kraPin.trim().toUpperCase() : "",
      companyDisplayName:
        typeof parsedV1.companyDisplayName === "string" && parsedV1.companyDisplayName.trim()
          ? parsedV1.companyDisplayName.trim()
          : DEFAULT_TAX_CONFIG.companyDisplayName,
      showVatBreakdownOnReceipts:
        typeof parsedV1.showVatBreakdownOnReceipts === "boolean"
          ? parsedV1.showVatBreakdownOnReceipts
          : true,
      updatedAt: new Date().toISOString(),
    }
    try {
      window.localStorage.setItem(getStorageKey(schema), JSON.stringify(migrated))
    } catch {
      // ignore quota errors
    }
    return migrated
  } catch {
    return DEFAULT_TAX_CONFIG
  }
}

export function saveTaxConfig(next: StationTaxConfig, schema?: string): StationTaxConfig {
  const normalized: StationTaxConfig = {
    ...DEFAULT_TAX_CONFIG,
    ...next,
    vatRatePct:
      Number.isFinite(Number(next.vatRatePct)) && Number(next.vatRatePct) >= 0 && Number(next.vatRatePct) <= 50
        ? Number(next.vatRatePct)
        : DEFAULT_VAT_RATE_PCT,
    kraPin: (next.kraPin || "").trim().toUpperCase(),
    companyDisplayName:
      (next.companyDisplayName || "").trim() || DEFAULT_TAX_CONFIG.companyDisplayName,
    updatedAt: new Date().toISOString(),
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(getStorageKey(schema), JSON.stringify(normalized))
    } catch {
      // ignore quota errors
    }
  }
  return normalized
}

export function isVatEnabledForCategory(
  category: TaxCategory,
  config?: StationTaxConfig
): boolean {
  const cfg = config || loadTaxConfig()
  switch (category) {
    case "lubes":
      return cfg.vatEnabledLubes
    case "gases":
      return cfg.vatEnabledGases
    default:
      return cfg.vatEnabledFuel
  }
}

export interface InclusiveVatBreakdown {
  grossAmount: number
  netAmount: number
  vatAmount: number
  vatRatePct: number
  isVatApplied: boolean
}

/**
 * Compute VAT Inclusive split from a gross customer price:
 *   Net = Gross / (1 + rate/100)
 *   VAT = Gross - Net
 */
export function computeInclusiveVat(
  grossAmount: number,
  applyVat: boolean,
  vatRatePct = DEFAULT_VAT_RATE_PCT
): InclusiveVatBreakdown {
  const gross = Number.isFinite(grossAmount) && grossAmount > 0 ? Number(grossAmount.toFixed(2)) : 0
  if (!applyVat || gross <= 0 || vatRatePct <= 0) {
    return {
      grossAmount: gross,
      netAmount: gross,
      vatAmount: 0,
      vatRatePct,
      isVatApplied: false,
    }
  }
  const divisor = 1 + vatRatePct / 100
  const netAmount = Number((gross / divisor).toFixed(2))
  const vatAmount = Number((gross - netAmount).toFixed(2))
  return {
    grossAmount: gross,
    netAmount,
    vatAmount,
    vatRatePct,
    isVatApplied: true,
  }
}
