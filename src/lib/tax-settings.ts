// ==================== STATION TAX & INCLUSIVE VAT CONFIGURATION (8% DEFAULT) ====================

import { getActiveDbSchema } from "@/lib/supabase"

export type TaxCategory = "fuel" | "lubes" | "gases"

export interface StationTaxConfig {
  vatRatePct: number
  fuelVatRatePct?: number | null
  lubesVatRatePct?: number | null
  gasesVatRatePct?: number | null
  vatEnabledFuel: boolean
  vatEnabledLubes: boolean
  vatEnabledGases: boolean
  kraPin: string
  companyDisplayName: string
  showVatBreakdownOnReceipts: boolean
  updatedAt?: string
}

export interface RemoteTaxSettingsRow {
  station_id?: number
  vat_rate_pct?: number | null
  fuel_vat_rate_pct?: number | null
  lubes_vat_rate_pct?: number | null
  gases_vat_rate_pct?: number | null
  vat_enabled_fuel?: boolean | null
  vat_enabled_lubes?: boolean | null
  vat_enabled_gases?: boolean | null
  kra_pin?: string | null
  company_display_name?: string | null
  show_vat_breakdown_on_receipts?: boolean | null
  updated_at?: string | null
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
      const optRate = (v: unknown) => {
        if (v === null || v === undefined || v === "") return null
        const n = Number(v)
        return Number.isFinite(n) && n >= 0 && n <= 50 ? n : null
      }
      return {
        vatRatePct: Number.isFinite(rate) && rate >= 0 && rate <= 50 ? rate : DEFAULT_VAT_RATE_PCT,
        fuelVatRatePct: optRate(parsed.fuelVatRatePct),
        lubesVatRatePct: optRate(parsed.lubesVatRatePct),
        gasesVatRatePct: optRate(parsed.gasesVatRatePct),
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

export function getVatRateForCategory(
  category: TaxCategory,
  config?: StationTaxConfig
): number {
  const cfg = config || loadTaxConfig()
  const override =
    category === "lubes"
      ? cfg.lubesVatRatePct
      : category === "gases"
      ? cfg.gasesVatRatePct
      : cfg.fuelVatRatePct
  const n = Number(override)
  if (override !== null && override !== undefined && Number.isFinite(n) && n >= 0 && n <= 50) {
    return n
  }
  return cfg.vatRatePct
}

export function mapRemoteTaxRowToConfig(row: RemoteTaxSettingsRow, base?: StationTaxConfig): StationTaxConfig {
  const cur = base || DEFAULT_TAX_CONFIG
  const rateNum = Number(row.vat_rate_pct)
  const optNum = (v: number | null | undefined) => {
    if (v === null || v === undefined) return null
    const n = Number(v)
    return Number.isFinite(n) && n >= 0 && n <= 50 ? n : null
  }
  return {
    vatRatePct: Number.isFinite(rateNum) && rateNum >= 0 && rateNum <= 50 ? rateNum : cur.vatRatePct,
    fuelVatRatePct: optNum(row.fuel_vat_rate_pct),
    lubesVatRatePct: optNum(row.lubes_vat_rate_pct),
    gasesVatRatePct: optNum(row.gases_vat_rate_pct),
    vatEnabledFuel: typeof row.vat_enabled_fuel === "boolean" ? row.vat_enabled_fuel : cur.vatEnabledFuel,
    vatEnabledLubes: typeof row.vat_enabled_lubes === "boolean" ? row.vat_enabled_lubes : cur.vatEnabledLubes,
    vatEnabledGases: typeof row.vat_enabled_gases === "boolean" ? row.vat_enabled_gases : cur.vatEnabledGases,
    kraPin: typeof row.kra_pin === "string" ? row.kra_pin.trim().toUpperCase() : cur.kraPin,
    companyDisplayName:
      typeof row.company_display_name === "string" && row.company_display_name.trim()
        ? row.company_display_name.trim()
        : cur.companyDisplayName,
    showVatBreakdownOnReceipts:
      typeof row.show_vat_breakdown_on_receipts === "boolean"
        ? row.show_vat_breakdown_on_receipts
        : cur.showVatBreakdownOnReceipts,
    updatedAt: row.updated_at || new Date().toISOString(),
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
