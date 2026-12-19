import type { BankDepositRecord } from "@/lib/cash-drops-banking"

export type StatementPreset = "AUTO" | "KCB" | "EQUITY" | "COOP" | "NCBA" | "MPESA_PORTAL"

export interface ParsedStatementLine {
  rowIndex: number
  valueDate: string // YYYY-MM-DD
  rawDate: string
  referenceCode: string
  description: string
  otherParty?: string
  creditAmount: number
  debitAmount: number
  sourcePreset: StatementPreset
  rawRow: Record<string, string>
}

export interface BankDepositAutoMatch {
  line: ParsedStatementLine
  deposit: BankDepositRecord | null
  matchType: "ref_and_amount" | "amount_and_date" | "unmatched_credit" | "debit_or_charge"
  varianceKes: number
}

export interface MpesaPortalRowMatch {
  line: ParsedStatementLine
  existingC2bId: number | null
  existingAmount: number | null
  status: "matched_linked" | "matched_unlinked" | "missing_in_db" | "amount_mismatch"
}

export interface MinimalC2bCompareRow {
  id: number
  mpesa_receipt: string
  amount: number
  phone?: string | null
  customer_name?: string | null
  is_linked?: boolean
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const out: string[] = []
  let cur = ""
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === delimiter && !inQuotes) {
      out.push(cur.trim())
      cur = ""
    } else {
      cur += ch
    }
  }
  out.push(cur.trim())
  return out
}

function parseMoney(raw?: string): number {
  if (!raw) return 0
  const cleaned = raw
    .replace(/kes|ksh|shs|sh/gi, "")
    .replace(/,/g, "")
    .replace(/\(([^)]+)\)/g, "-$1")
    .trim()
  const n = Number(cleaned)
  return Number.isFinite(n) ? n : 0
}

export function normalizeStatementDate(raw?: string): string {
  if (!raw) return ""
  const s = raw.trim().replace(/^["']|["']$/g, "")
  if (!s) return ""

  // Already YYYY-MM-DD
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/)
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, "0")}-${isoMatch[3].padStart(2, "0")}`
  }

  // DD/MM/YYYY or DD-MM-YYYY (Kenya standard)
  const dmyMatch = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/)
  if (dmyMatch) {
    const dd = dmyMatch[1].padStart(2, "0")
    const mm = dmyMatch[2].padStart(2, "0")
    const yyyy = dmyMatch[3].length === 2 ? `20${dmyMatch[3]}` : dmyMatch[3]
    return `${yyyy}-${mm}-${dd}`
  }

  // e.g. 18 Dec 2026
  const parsed = new Date(s)
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10)
  }
  return ""
}

function detectDelimiter(lines: string[]): string {
  const sample = lines.slice(0, 12).join("\n")
  const commas = (sample.match(/,/g) || []).length
  const semis = (sample.match(/;/g) || []).length
  const tabs = (sample.match(/\t/g) || []).length
  if (semis > commas && semis > tabs) return ";"
  if (tabs > commas && tabs > semis) return "\t"
  return ","
}

export function parseKenyaBankOrMpesaCsv(
  csvText: string,
  requestedPreset: StatementPreset = "AUTO"
): { presetDetected: StatementPreset; lines: ParsedStatementLine[]; headers: string[] } {
  const rawLines = csvText
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)

  if (rawLines.length < 2) {
    return { presetDetected: requestedPreset, lines: [], headers: [] }
  }

  const delimiter = detectDelimiter(rawLines)

  // Locate header row (Safaricom Portal CSVs often start with 4-6 metadata rows)
  let headerIdx = 0
  for (let i = 0; i < Math.min(rawLines.length, 20); i++) {
    const cols = splitCsvLine(rawLines[i], delimiter).map((c) => c.toLowerCase())
    const joined = cols.join(" ")
    const hits =
      (joined.includes("date") || joined.includes("time") || joined.includes("receipt")) &&
      (joined.includes("credit") ||
        joined.includes("paid in") ||
        joined.includes("amount") ||
        joined.includes("deposit") ||
        joined.includes("narration") ||
        joined.includes("details") ||
        joined.includes("description"))
    if (cols.length >= 3 && hits) {
      headerIdx = i
      break
    }
  }

  const headers = splitCsvLine(rawLines[headerIdx], delimiter)
  const lowerHeaders = headers.map((h) => h.toLowerCase().replace(/[^a-z0-9 ]/g, " ").trim())

  const isMpesaHeader =
    lowerHeaders.some((h) => h.includes("receipt no") || h.includes("mpesa receipt")) ||
    (lowerHeaders.some((h) => h.includes("completion time")) &&
      lowerHeaders.some((h) => h.includes("paid in")))

  const presetDetected: StatementPreset =
    requestedPreset !== "AUTO"
      ? requestedPreset
      : isMpesaHeader
      ? "MPESA_PORTAL"
      : lowerHeaders.some((h) => h.includes("particulars"))
      ? "COOP"
      : lowerHeaders.some((h) => h.includes("narrative"))
      ? "KCB"
      : "EQUITY"

  const findCol = (patterns: string[]) =>
    lowerHeaders.findIndex((h) => patterns.some((p) => h === p || h.includes(p)))

  const dateCol = findCol(["value date", "completion time", "trans date", "transaction date", "date"])
  const refCol = findCol([
    "receipt no",
    "mpesa receipt",
    "bank ref",
    "slip",
    "reference",
    "ref no",
    "cheque",
    "trans id",
  ])
  const descCol = findCol([
    "details",
    "description",
    "narration",
    "narrative",
    "particulars",
    "remarks",
  ])
  const partyCol = findCol(["other party", "customer", "sender", "account name", "payer"])
  const creditCol = findCol(["paid in", "credit", "deposit", "money in", "cr amount"])
  const debitCol = findCol(["withdrawn", "debit", "money out", "dr amount"])
  const amountCol = findCol(["amount", "trans amount", "value"])
  const drCrCol = findCol(["dr/cr", "dr cr", "type", "drcr"])
  const statusCol = findCol(["transaction status", "status"])

  const parsed: ParsedStatementLine[] = []

  for (let i = headerIdx + 1; i < rawLines.length; i++) {
    const cols = splitCsvLine(rawLines[i], delimiter)
    if (cols.length < 2) continue

    const rawRow: Record<string, string> = {}
    headers.forEach((h, idx) => {
      rawRow[h] = cols[idx] ?? ""
    })

    if (statusCol >= 0) {
      const st = (cols[statusCol] || "").toLowerCase()
      if (st && (st.includes("fail") || st.includes("cancel") || st.includes("revers"))) {
        continue
      }
    }

    const rawDate = dateCol >= 0 ? cols[dateCol] || "" : ""
    const valueDate = normalizeStatementDate(rawDate)
    let referenceCode = refCol >= 0 ? (cols[refCol] || "").trim().toUpperCase() : ""
    const description = descCol >= 0 ? (cols[descCol] || "").trim() : cols.join(" | ")
    const otherParty = partyCol >= 0 ? (cols[partyCol] || "").trim() : undefined

    if (!referenceCode && description) {
      const mpesaCodeMatch = description.match(/\b([A-Z0-9]{10})\b/)
      if (mpesaCodeMatch) referenceCode = mpesaCodeMatch[1]
    }

    let creditAmount = creditCol >= 0 ? Math.max(0, parseMoney(cols[creditCol])) : 0
    let debitAmount = debitCol >= 0 ? Math.max(0, parseMoney(cols[debitCol])) : 0

    if (creditAmount === 0 && debitAmount === 0 && amountCol >= 0) {
      const amt = parseMoney(cols[amountCol])
      const drCr = drCrCol >= 0 ? (cols[drCrCol] || "").toLowerCase() : ""
      if (amt < 0 || drCr.includes("dr") || drCr.includes("debit")) {
        debitAmount = Math.abs(amt)
      } else {
        creditAmount = Math.abs(amt)
      }
    }

    if (creditAmount === 0 && debitAmount === 0) continue

    parsed.push({
      rowIndex: i + 1,
      valueDate,
      rawDate,
      referenceCode,
      description,
      otherParty,
      creditAmount,
      debitAmount,
      sourcePreset: presetDetected,
      rawRow,
    })
  }

  return { presetDetected, lines: parsed, headers }
}

function daysBetween(d1: string, d2: string): number {
  if (!d1 || !d2) return 999
  const t1 = new Date(`${d1}T00:00:00Z`).getTime()
  const t2 = new Date(`${d2}T00:00:00Z`).getTime()
  if (Number.isNaN(t1) || Number.isNaN(t2)) return 999
  return Math.abs(t1 - t2) / 86400_000
}

export function matchBankStatementToDeposits(
  lines: ParsedStatementLine[],
  deposits: BankDepositRecord[]
): {
  matches: BankDepositAutoMatch[]
  unbankedSlipsMissingFromStatement: BankDepositRecord[]
  matchedDepositCount: number
  matchedKes: number
  unmatchedCreditKes: number
} {
  const claimedDepositIds = new Set<number>()
  const matches: BankDepositAutoMatch[] = []

  for (const line of lines) {
    if (line.creditAmount <= 0) {
      matches.push({
        line,
        deposit: null,
        matchType: "debit_or_charge",
        varianceKes: 0,
      })
      continue
    }

    const refClean = line.referenceCode.trim().toUpperCase()

    // Pass 1: Reference match + close amount
    let candidate = deposits.find((dep) => {
      if (claimedDepositIds.has(dep.deposit_id)) return false
      const depRef = `${dep.bank_slip_ref || ""} ${dep.deposit_code || ""}`.toUpperCase()
      const refMatches =
        refClean.length >= 4 &&
        (depRef.includes(refClean) ||
          (dep.bank_slip_ref && refClean.includes(dep.bank_slip_ref.trim().toUpperCase())))
      const amtDiff = Math.abs(Number(dep.deposited_amount || 0) - line.creditAmount)
      return Boolean(refMatches && amtDiff <= 5)
    })

    let matchType: BankDepositAutoMatch["matchType"] = "ref_and_amount"

    // Pass 2: Exact Amount (±2 KES) + Date within ±3 days
    if (!candidate) {
      candidate = deposits.find((dep) => {
        if (claimedDepositIds.has(dep.deposit_id)) return false
        const amtDiff = Math.abs(Number(dep.deposited_amount || 0) - line.creditAmount)
        if (amtDiff > 2) return false
        const dDiff = daysBetween(line.valueDate, String(dep.deposit_date || "").slice(0, 10))
        return dDiff <= 3
      })
      matchType = "amount_and_date"
    }

    if (candidate) {
      claimedDepositIds.add(candidate.deposit_id)
      matches.push({
        line,
        deposit: candidate,
        matchType,
        varianceKes: line.creditAmount - Number(candidate.expected_amount || candidate.deposited_amount || 0),
      })
    } else {
      matches.push({
        line,
        deposit: null,
        matchType: "unmatched_credit",
        varianceKes: 0,
      })
    }
  }

  const unbankedSlipsMissingFromStatement = deposits.filter(
    (d) =>
      d.reconciliation_status !== "reconciled" && !claimedDepositIds.has(d.deposit_id)
  )

  const matchedRows = matches.filter((m) => m.deposit !== null)
  const unmatchedRows = matches.filter((m) => m.matchType === "unmatched_credit")

  return {
    matches,
    unbankedSlipsMissingFromStatement,
    matchedDepositCount: matchedRows.length,
    matchedKes: matchedRows.reduce((s, m) => s + m.line.creditAmount, 0),
    unmatchedCreditKes: unmatchedRows.reduce((s, m) => s + m.line.creditAmount, 0),
  }
}

export function matchMpesaPortalToC2B(
  lines: ParsedStatementLine[],
  existingC2B: MinimalC2bCompareRow[]
): {
  rows: MpesaPortalRowMatch[]
  missingInDbCount: number
  missingInDbKes: number
  alreadySyncedCount: number
} {
  const byReceipt = new Map<string, MinimalC2bCompareRow>()
  for (const row of existingC2B) {
    const key = (row.mpesa_receipt || "").trim().toUpperCase()
    if (key) byReceipt.set(key, row)
  }

  const rows: MpesaPortalRowMatch[] = []
  for (const line of lines) {
    if (line.creditAmount <= 0) continue
    const key = line.referenceCode.trim().toUpperCase()
    const match = key ? byReceipt.get(key) : undefined
    if (!match) {
      rows.push({
        line,
        existingC2bId: null,
        existingAmount: null,
        status: "missing_in_db",
      })
    } else if (Math.abs(Number(match.amount || 0) - line.creditAmount) > 1) {
      rows.push({
        line,
        existingC2bId: match.id,
        existingAmount: Number(match.amount || 0),
        status: "amount_mismatch",
      })
    } else {
      rows.push({
        line,
        existingC2bId: match.id,
        existingAmount: Number(match.amount || 0),
        status: match.is_linked ? "matched_linked" : "matched_unlinked",
      })
    }
  }

  const missing = rows.filter((r) => r.status === "missing_in_db")
  return {
    rows,
    missingInDbCount: missing.length,
    missingInDbKes: missing.reduce((s, r) => s + r.line.creditAmount, 0),
    alreadySyncedCount: rows.length - missing.length,
  }
}
