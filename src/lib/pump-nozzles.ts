import { getActiveDbSchema } from "@/lib/supabase"

export interface PumpNozzleConfig {
  nozzleNumber: 1 | 2
  nozzleLabel: string
  fuelTypeId?: number | null
  fuelName?: string | null
  pricePerLiter?: number | null
  colorCode?: string | null
}

const STORAGE_KEY_PREFIX = "alpha_energy_pump_nozzles_v1_"

function getSchemaKey(): string {
  if (typeof window === "undefined") return `${STORAGE_KEY_PREFIX}default`
  const schema = getActiveDbSchema() || localStorage.getItem("alpha_tenant_schema") || "public"
  return `${STORAGE_KEY_PREFIX}${schema}`
}

function readAllStoredConfigs(): Record<string, PumpNozzleConfig[]> {
  if (typeof window === "undefined") return {}
  try {
    const raw = localStorage.getItem(getSchemaKey())
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === "object" ? parsed : {}
  } catch {
    return {}
  }
}

export function getNozzleLetter(nozzleNumber: number): "A" | "B" {
  return Number(nozzleNumber) === 2 ? "B" : "A"
}

export function normalizeNozzleLabel(
  rawLabel: string | null | undefined,
  nozzleNumber: 1 | 2
): string {
  const clean = rawLabel?.trim() || ""
  const letter = getNozzleLetter(nozzleNumber)
  if (!clean || /^nozzle\s*[12]$/i.test(clean)) {
    return `Nozzle ${letter}`
  }
  return clean
}

export function formatPumpNozzleName(
  pumpName: string | null | undefined,
  nozzleNumber: number,
  nozzleLabel?: string | null
): string {
  const letter = getNozzleLetter(nozzleNumber)
  const cleanPump = pumpName?.trim() || ""
  const cleanLabel = normalizeNozzleLabel(nozzleLabel, letter === "B" ? 2 : 1)
  if (!cleanPump) return cleanLabel
  if (cleanLabel.toLowerCase().includes(cleanPump.toLowerCase())) {
    return cleanLabel
  }
  return `${cleanPump} ${cleanLabel}`
}

/**
 * Every forecourt pump dispenser physically has 2 nozzles (Nozzle A & Nozzle B).
 * Returns custom nozzle labels/grades if configured for this pump, or clean A/B defaults.
 */
export function getNozzlesForPump(
  pumpId: number,
  pumpFuel?: {
    fuel_type_id?: number | null
    fuel_name?: string | null
    price_per_liter?: number | null
    color_code?: string | null
  } | null
): [PumpNozzleConfig, PumpNozzleConfig] {
  const all = readAllStoredConfigs()
  const saved = all[String(pumpId)]
  const fallbackFuelId = pumpFuel?.fuel_type_id ?? null
  const fallbackFuelName = pumpFuel?.fuel_name ?? null
  const fallbackPrice = pumpFuel?.price_per_liter ?? null
  const fallbackColor = pumpFuel?.color_code ?? null

  const n1Saved = saved?.find((n) => n.nozzleNumber === 1)
  const n2Saved = saved?.find((n) => n.nozzleNumber === 2)

  return [
    {
      nozzleNumber: 1,
      nozzleLabel: normalizeNozzleLabel(n1Saved?.nozzleLabel, 1),
      fuelTypeId: n1Saved?.fuelTypeId ?? fallbackFuelId,
      fuelName: n1Saved?.fuelName || fallbackFuelName,
      pricePerLiter: n1Saved?.pricePerLiter ?? fallbackPrice,
      colorCode: n1Saved?.colorCode || fallbackColor,
    },
    {
      nozzleNumber: 2,
      nozzleLabel: normalizeNozzleLabel(n2Saved?.nozzleLabel, 2),
      fuelTypeId: n2Saved?.fuelTypeId ?? fallbackFuelId,
      fuelName: n2Saved?.fuelName || fallbackFuelName,
      pricePerLiter: n2Saved?.pricePerLiter ?? fallbackPrice,
      colorCode: n2Saved?.colorCode || fallbackColor,
    },
  ]
}

export function saveNozzlesForPump(pumpId: number, nozzles: PumpNozzleConfig[]): void {
  if (typeof window === "undefined" || !pumpId) return
  try {
    const all = readAllStoredConfigs()
    all[String(pumpId)] = nozzles.slice(0, 2).map((n, idx) => ({
      nozzleNumber: idx === 0 ? 1 : 2,
      nozzleLabel: normalizeNozzleLabel(n.nozzleLabel, idx === 0 ? 1 : 2),
      fuelTypeId: n.fuelTypeId ?? null,
      fuelName: n.fuelName ?? null,
      pricePerLiter: n.pricePerLiter ?? null,
      colorCode: n.colorCode ?? null,
    }))
    localStorage.setItem(getSchemaKey(), JSON.stringify(all))
  } catch {
    // Ignore storage quota errors
  }
}
