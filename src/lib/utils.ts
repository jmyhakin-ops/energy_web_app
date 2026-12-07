import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-KE', {
    style: 'currency',
    currency: 'KES',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount)
}

/**
 * Normalize minor IEEE-754 floating-point noise (e.g. 227.97 - 178.7 = 49.27000000000001)
 * while preserving exact entered decimal digits without rounding.
 */
function cleanFloatToDecimalString(num: number): string {
  if (!Number.isFinite(num)) return "0"
  if (Object.is(num, -0) || num === 0) return "0"
  const cleaned = Number(num.toPrecision(12))
  const str = String(cleaned)
  if (!str.includes("e") && !str.includes("E")) return str
  // Fallback expansion for very small decimals formatted in scientific notation
  return cleaned.toFixed(10).replace(/\.?0+$/, "")
}

/**
 * Exact subtraction without IEEE-754 trailing garbage or integer rounding.
 */
export function exactDecimalDiff(a: number, b: number): number {
  const diff = (Number.isFinite(a) ? a : 0) - (Number.isFinite(b) ? b : 0)
  return Number(diff.toPrecision(12))
}

/**
 * Exact addition without IEEE-754 trailing garbage or integer rounding.
 */
export function exactDecimalAdd(a: number, b: number): number {
  const sum = (Number.isFinite(a) ? a : 0) + (Number.isFinite(b) ? b : 0)
  return Number(sum.toPrecision(12))
}

/**
 * Strict exact-decimal price parser: rejects non-numeric/scientific inputs and never rounds.
 */
export function strictParseExactPrice(
  raw: string
): { ok: true; value: number; normalized: string } | { ok: false; error: string } {
  const cleaned = raw.replace(/,/g, "").trim()
  if (!cleaned) {
    return { ok: false, error: "Please enter a fuel price." }
  }
  if (!/^\d+(\.\d+)?$/.test(cleaned)) {
    return { ok: false, error: "Enter numbers and decimal point only (e.g., 227.97 or 178.755)." }
  }
  const decIdx = cleaned.indexOf(".")
  if (decIdx !== -1 && cleaned.length - decIdx - 1 > 6) {
    return { ok: false, error: "Maximum 6 exact decimal places supported." }
  }
  const value = Number(cleaned)
  if (!Number.isFinite(value) || value <= 0) {
    return { ok: false, error: "Price must be strictly greater than 0." }
  }
  return { ok: true, value, normalized: cleaned }
}

/**
 * Split a price into formatted integer and exact fractional string parts with ZERO rounding.
 */
export function splitExactPriceParts(
  amount: number | string | null | undefined,
  minDecimals = 2
): { sign: string; intPart: string; decPart: string } {
  let rawStr = "0"
  if (typeof amount === "string") {
    const s = amount.replace(/,/g, "").trim()
    if (/^-?\d+(\.\d+)?$/.test(s)) {
      rawStr = s
    } else {
      const parsed = Number(s)
      rawStr = Number.isFinite(parsed) ? cleanFloatToDecimalString(parsed) : "0"
    }
  } else if (typeof amount === "number") {
    rawStr = cleanFloatToDecimalString(amount)
  }

  const isNeg = rawStr.startsWith("-")
  const unsigned = isNeg ? rawStr.slice(1) : rawStr
  const [rawInt = "0", rawFrac = ""] = unsigned.split(".")
  const intFormatted = (rawInt || "0").replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ",")
  const decPart = rawFrac.length >= minDecimals ? rawFrac : rawFrac.padEnd(minDecimals, "0")
  return {
    sign: isNeg && (intFormatted !== "0" || /[1-9]/.test(decPart)) ? "-" : "",
    intPart: intFormatted || "0",
    decPart,
  }
}

/**
 * STRICT NO-ROUNDING currency/rate formatter.
 * Preserves every entered decimal (e.g. 227.97 -> "KES 227.97", 227.975 -> "KES 227.975", 178.7 -> "KES 178.70").
 * Never calls Math.round, .toFixed(), or Intl fractional rounding.
 */
export function formatExactPrice(
  amount: number | string | null | undefined,
  options?: { prefix?: string; minDecimals?: number; signed?: boolean }
): string {
  const prefix = options?.prefix ?? "KES "
  const minDecimals = options?.minDecimals ?? 2
  const { sign, intPart, decPart } = splitExactPriceParts(amount, minDecimals)
  const displaySign = sign || (options?.signed && (intPart !== "0" || /[1-9]/.test(decPart)) ? "+" : "")
  return decPart.length > 0
    ? `${displaySign}${prefix}${intPart}.${decPart}`
    : `${displaySign}${prefix}${intPart}`
}

export function formatNumber(num: number): string {
  return new Intl.NumberFormat('en-KE').format(num)
}

export function formatDate(date: Date | string): string {
  return new Date(date).toLocaleDateString('en-KE', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

export function formatDateTime(date: Date | string): string {
  return new Date(date).toLocaleString('en-KE', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function getGreeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good Morning'
  if (hour < 17) return 'Good Afternoon'
  return 'Good Evening'
}

export function getErrorMessage(error: unknown, fallback = "Failed to save"): string {
  if (!error) return fallback
  if (typeof error === "string") return error || fallback
  if (error instanceof Error) return error.message || fallback
  if (typeof error === "object") {
    const err = error as { code?: string; message?: string; details?: string; hint?: string }
    const msg = err.message || err.details || err.hint
    if (err.code === "23505" && msg && msg.includes("_pkey")) {
      return `Database ID sequence is out of sync (${msg}). Run migrations/fix_all_identity_sequences.sql in Supabase SQL Editor.`
    }
    if (msg) {
      return err.details && !msg.includes(err.details) ? `${msg} (${err.details})` : msg
    }
  }
  return fallback
}
