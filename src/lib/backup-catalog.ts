export interface BackupTableDef {
  name: string
  label: string
  category:
    | "Forecourt & Inventory"
    | "Sales & Shifts"
    | "M-Pesa, Cash & Banking"
    | "Credit & Debtors"
    | "Suppliers & Cheques"
    | "Payroll & Expenses"
    | "Users, Audit & Settings"
  description: string
  includeCsvByDefault: boolean
  avgRowBytesEstimate: number
}

export const BACKUP_TABLE_CATALOG: BackupTableDef[] = [
  // Forecourt & Inventory
  { name: "stations", label: "Stations", category: "Forecourt & Inventory", description: "Branch definitions & codes", includeCsvByDefault: true, avgRowBytesEstimate: 420 },
  { name: "fuel_types", label: "Fuel Types", category: "Forecourt & Inventory", description: "PMS, AGO, IK grades & base prices", includeCsvByDefault: true, avgRowBytesEstimate: 260 },
  { name: "fuel_prices", label: "Fuel Price History", category: "Forecourt & Inventory", description: "Station effective pump prices", includeCsvByDefault: true, avgRowBytesEstimate: 240 },
  { name: "pumps", label: "Pumps & Dispensers", category: "Forecourt & Inventory", description: "Dispenser setups & dual nozzles", includeCsvByDefault: true, avgRowBytesEstimate: 300 },
  { name: "underground_tanks", label: "Underground Tanks", category: "Forecourt & Inventory", description: "Tank capacities & pump mappings", includeCsvByDefault: true, avgRowBytesEstimate: 380 },
  { name: "tank_calibration_charts", label: "Tank Calibration Charts", category: "Forecourt & Inventory", description: "Millimeter-to-liter tank strapping charts", includeCsvByDefault: false, avgRowBytesEstimate: 220 },
  { name: "dip_readings", label: "Dip Readings", category: "Forecourt & Inventory", description: "Daily wet-stock physical dips & water checks", includeCsvByDefault: true, avgRowBytesEstimate: 320 },
  { name: "fuel_refills", label: "Tanker Refills", category: "Forecourt & Inventory", description: "Fuel deliveries, costs & delivery notes", includeCsvByDefault: true, avgRowBytesEstimate: 420 },
  { name: "fuel_returns", label: "Fuel Returns / RTT", category: "Forecourt & Inventory", description: "Pump testing & excess fuel return logs", includeCsvByDefault: true, avgRowBytesEstimate: 320 },

  // Sales & Shifts
  { name: "shifts", label: "Shifts Master", category: "Sales & Shifts", description: "Day & Night shift definitions", includeCsvByDefault: true, avgRowBytesEstimate: 260 },
  { name: "pump_shifts", label: "Pump Shifts & Handovers", category: "Sales & Shifts", description: "Attendant openings, closings & variance handovers", includeCsvByDefault: true, avgRowBytesEstimate: 640 },
  { name: "shift_nozzle_readings", label: "Manual Nozzle Readings", category: "Sales & Shifts", description: "Dual-nozzle manual vs POS meter sheets", includeCsvByDefault: true, avgRowBytesEstimate: 360 },
  { name: "sales", label: "Fuel Sales Ledger", category: "Sales & Shifts", description: "All forecourt fuel sales transactions", includeCsvByDefault: true, avgRowBytesEstimate: 440 },
  { name: "station_daily_summaries", label: "Station Daily Summaries", category: "Sales & Shifts", description: "Consolidated daily station rollups", includeCsvByDefault: true, avgRowBytesEstimate: 500 },
  { name: "lubricants", label: "Lubricants Catalog", category: "Sales & Shifts", description: "Engine oils & shop lubricant SKUs", includeCsvByDefault: true, avgRowBytesEstimate: 300 },
  { name: "lubricant_sales", label: "Lubricant Sales", category: "Sales & Shifts", description: "Lubricant POS transactions", includeCsvByDefault: true, avgRowBytesEstimate: 340 },
  { name: "gases", label: "LPG Gas Cylinders", category: "Sales & Shifts", description: "6kg/13kg cylinder stock & pricing", includeCsvByDefault: true, avgRowBytesEstimate: 300 },
  { name: "gas_sales", label: "LPG Gas Sales", category: "Sales & Shifts", description: "Cylinder refill & outright sales", includeCsvByDefault: true, avgRowBytesEstimate: 340 },

  // M-Pesa, Cash & Banking
  { name: "c2b_transactions", label: "M-Pesa C2B Callbacks", category: "M-Pesa, Cash & Banking", description: "Live Safaricom Till/Paybill receipts & linking", includeCsvByDefault: true, avgRowBytesEstimate: 520 },
  { name: "mpesa_transactions", label: "M-Pesa STK Transactions", category: "M-Pesa, Cash & Banking", description: "STK Express checkout logs & callbacks", includeCsvByDefault: true, avgRowBytesEstimate: 460 },
  { name: "c2b_station_settings", label: "Station Daraja Config", category: "M-Pesa, Cash & Banking", description: "Till numbers & shortcode configuration", includeCsvByDefault: false, avgRowBytesEstimate: 550 },
  { name: "cash_drops", label: "Cash Drops", category: "M-Pesa, Cash & Banking", description: "Mid-shift office safe drops by attendants", includeCsvByDefault: true, avgRowBytesEstimate: 320 },
  { name: "bank_deposits", label: "Bank Deposits", category: "M-Pesa, Cash & Banking", description: "Cash banking slips & M-Pesa till sweeps", includeCsvByDefault: true, avgRowBytesEstimate: 420 },
  { name: "bank_reconciliations", label: "Bank Reconciliations", category: "M-Pesa, Cash & Banking", description: "Statement clearing & variance matches", includeCsvByDefault: true, avgRowBytesEstimate: 380 },
  { name: "bank_statement_lines", label: "Bank Statement Lines", category: "M-Pesa, Cash & Banking", description: "Uploaded KCB/Equity/Co-op/NCBA CSV lines", includeCsvByDefault: false, avgRowBytesEstimate: 360 },

  // Credit & Debtors
  { name: "credit_customers", label: "Credit Customers", category: "Credit & Debtors", description: "Fleet & corporate credit accounts & balances", includeCsvByDefault: true, avgRowBytesEstimate: 440 },
  { name: "credit_payments", label: "Credit Debtor Payments", category: "Credit & Debtors", description: "Debtor repayments & receipt settlements", includeCsvByDefault: true, avgRowBytesEstimate: 380 },

  // Suppliers & Cheques
  { name: "suppliers", label: "Suppliers Master", category: "Suppliers & Cheques", description: "OMC vendors, KRA PINs, banks & balances", includeCsvByDefault: true, avgRowBytesEstimate: 460 },
  { name: "supplier_invoices", label: "Supplier Split Invoices", category: "Suppliers & Cheques", description: "Split refill invoices & direct vendor bills", includeCsvByDefault: true, avgRowBytesEstimate: 420 },
  { name: "supplier_payments", label: "Supplier Cheques & WHT", category: "Suppliers & Cheques", description: "PDC cheques, EFTs, KRA WHT/WH-VAT vouchers", includeCsvByDefault: true, avgRowBytesEstimate: 480 },

  // Payroll & Expenses
  { name: "expenses", label: "Station Expenses", category: "Payroll & Expenses", description: "Operating & shift petty-cash expenses", includeCsvByDefault: true, avgRowBytesEstimate: 340 },
  { name: "vouchers", label: "Payment Vouchers", category: "Payroll & Expenses", description: "Approved disbursement vouchers", includeCsvByDefault: true, avgRowBytesEstimate: 360 },
  { name: "payroll", label: "Staff Payroll", category: "Payroll & Expenses", description: "Monthly payslips, PAYE, SHIF, NSSF, AHL", includeCsvByDefault: true, avgRowBytesEstimate: 540 },
  { name: "salary_advances", label: "Salary Advances", category: "Payroll & Expenses", description: "Staff mid-month advances", includeCsvByDefault: true, avgRowBytesEstimate: 320 },
  { name: "employee_shorts", label: "Employee Shorts Ledger", category: "Payroll & Expenses", description: "Attendant shift cash shortages & deductions", includeCsvByDefault: true, avgRowBytesEstimate: 340 },

  // Users, Audit & Settings
  { name: "users_new", label: "System Users", category: "Users, Audit & Settings", description: "Staff accounts, roles & employment info", includeCsvByDefault: true, avgRowBytesEstimate: 420 },
  { name: "user_roles", label: "Roles & Permissions", category: "Users, Audit & Settings", description: "RBAC role definitions", includeCsvByDefault: true, avgRowBytesEstimate: 240 },
  { name: "attendant_stations", label: "Attendant Station Links", category: "Users, Audit & Settings", description: "Multi-station user assignments", includeCsvByDefault: true, avgRowBytesEstimate: 220 },
  { name: "tax_settings", label: "Tax & VAT Settings", category: "Users, Audit & Settings", description: "KRA PIN, 8%/16% VAT & eTIMS config", includeCsvByDefault: false, avgRowBytesEstimate: 480 },
  { name: "app_settings", label: "App & Module Settings", category: "Users, Audit & Settings", description: "System preferences, suppliers fallback & schedules", includeCsvByDefault: false, avgRowBytesEstimate: 1200 },
  { name: "audit_logs", label: "Security Audit Trail", category: "Users, Audit & Settings", description: "Immutable action history logs", includeCsvByDefault: true, avgRowBytesEstimate: 480 },
  { name: "tenant_directory", label: "Tenant Directory", category: "Users, Audit & Settings", description: "Multi-tenant schema metadata", includeCsvByDefault: false, avgRowBytesEstimate: 360 },
]

export const BACKUP_CATEGORIES = [
  "Forecourt & Inventory",
  "Sales & Shifts",
  "M-Pesa, Cash & Banking",
  "Credit & Debtors",
  "Suppliers & Cheques",
  "Payroll & Expenses",
  "Users, Audit & Settings",
] as const

export type BackupCategory = (typeof BACKUP_CATEGORIES)[number]
export type BackupFormat = "zip" | "gzip" | "sql_gz"
export type BackupFrequency = "12h" | "daily" | "shift_close" | "weekly"

export interface BackupScheduleConfig {
  frequency: BackupFrequency
  preferredFormat: BackupFormat
  includeCsv: boolean
  includeSql: boolean
  remindOnDue: boolean
  lastUpdatedAt?: string
  note?: string
}

export interface BackupHistoryEntry {
  id: string
  createdAt: string
  createdBy: string
  schema: string
  format: BackupFormat
  filename: string
  tablesCount: number
  totalRows: number
  rawBytes: number
  compressedBytes: number
  ratioPct: number
  sha256: string
}

export interface TableInspectInfo {
  name: string
  label: string
  category: BackupCategory
  description: string
  exists: boolean
  rowCount: number
  estRawBytes: number
  estCompressedBytes: number
}

export function formatBytes(bytes: number): string {
  const b = Number(bytes || 0)
  if (b <= 0) return "0 B"
  if (b < 1024) return `${b.toFixed(0)} B`
  const kb = b / 1024
  if (kb < 1024) return `${kb.toFixed(1)} KB`
  const mb = kb / 1024
  if (mb < 1024) return `${mb.toFixed(2)} MB`
  return `${(mb / 1024).toFixed(2)} GB`
}

export function computeNextBackupDue(
  lastBackupIso: string | undefined | null,
  frequency: BackupFrequency
): { isDue: boolean; hoursSinceLast: number | null; dueLabel: string } {
  if (!lastBackupIso) {
    return { isDue: true, hoursSinceLast: null, dueLabel: "No backup recorded yet — run initial backup now" }
  }
  const lastMs = new Date(lastBackupIso).getTime()
  if (!Number.isFinite(lastMs)) {
    return { isDue: true, hoursSinceLast: null, dueLabel: "Backup schedule needs refresh" }
  }
  const hours = (Date.now() - lastMs) / 3_600_000
  const thresholdHours =
    frequency === "12h" || frequency === "shift_close"
      ? 12
      : frequency === "daily"
      ? 24
      : 168

  const isDue = hours >= thresholdHours
  if (isDue) {
    return {
      isDue: true,
      hoursSinceLast: hours,
      dueLabel: `Overdue by ${(hours - thresholdHours).toFixed(1)}h (last: ${hours.toFixed(1)}h ago)`,
    }
  }
  return {
    isDue: false,
    hoursSinceLast: hours,
    dueLabel: `Healthy · Next backup in ${(thresholdHours - hours).toFixed(1)}h`,
  }
}

export interface InspectedArchiveEntry {
  name: string
  method: number
  compressedSize: number
  uncompressedSize: number
  previewText?: string
  rowCount?: number
}

/**
 * Browser-safe reader for BOTH `.json.gz` / `.sql.gz` and `.zip` backup archives using Web DecompressionStream.
 */
export async function inspectCompressedBackupFile(file: File): Promise<{
  kind: "zip" | "gzip"
  sha256: string
  rawSizeBytes: number
  manifest: Record<string, unknown> | null
  entries: InspectedArchiveEntry[]
}> {
  const buf = await file.arrayBuffer()
  const bytes = new Uint8Array(buf)

  let sha256 = "—"
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const hashBuf = await crypto.subtle.digest("SHA-256", buf)
    sha256 = Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
  }

  // GZIP signature: 0x1f 0x8b
  if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
    if (typeof DecompressionStream === "undefined") {
      throw new Error("Browser DecompressionStream API unavailable to inspect .gz archive.")
    }
    const ds = new DecompressionStream("gzip")
    const decompressedStream = new Blob([bytes]).stream().pipeThrough(ds)
    const text = await new Response(decompressedStream).text()
    let manifest: Record<string, unknown> | null = null
    const entries: InspectedArchiveEntry[] = []

    if (text.trimStart().startsWith("{")) {
      const parsed = JSON.parse(text) as {
        manifest?: Record<string, unknown>
        tables?: Record<string, unknown[]>
      }
      manifest = parsed.manifest || null
      if (parsed.tables && typeof parsed.tables === "object") {
        for (const [tblName, rows] of Object.entries(parsed.tables)) {
          const arr = Array.isArray(rows) ? rows : []
          const sample = JSON.stringify(arr.slice(0, 3), null, 2)
          entries.push({
            name: `tables/${tblName}.json`,
            method: 8,
            compressedSize: 0,
            uncompressedSize: new Blob([JSON.stringify(arr)]).size,
            rowCount: arr.length,
            previewText: sample,
          })
        }
      }
    } else {
      entries.push({
        name: file.name.replace(/\.gz$/i, ""),
        method: 8,
        compressedSize: bytes.length,
        uncompressedSize: new Blob([text]).size,
        previewText: text.slice(0, 2500),
      })
    }

    return {
      kind: "gzip",
      sha256,
      rawSizeBytes: new Blob([text]).size,
      manifest,
      entries,
    }
  }

  // ZIP Central Directory inspection (PK\x05\x06 at tail)
  const view = new DataView(buf)
  let eocdOffset = -1
  const minOffset = Math.max(0, bytes.length - 65557)
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (
      bytes[i] === 0x50 &&
      bytes[i + 1] === 0x4b &&
      bytes[i + 2] === 0x05 &&
      bytes[i + 3] === 0x06
    ) {
      eocdOffset = i
      break
    }
  }
  if (eocdOffset < 0) {
    throw new Error("File is neither a valid .ZIP nor .GZ backup archive.")
  }

  const cdEntries = view.getUint16(eocdOffset + 10, true)
  const cdOffset = view.getUint32(eocdOffset + 16, true)
  const decoder = new TextDecoder()

  const entries: InspectedArchiveEntry[] = []
  let manifest: Record<string, unknown> | null = null
  let totalRaw = 0
  let ptr = cdOffset

  for (let i = 0; i < cdEntries && ptr + 46 <= bytes.length; i++) {
    if (
      bytes[ptr] !== 0x50 ||
      bytes[ptr + 1] !== 0x4b ||
      bytes[ptr + 2] !== 0x01 ||
      bytes[ptr + 3] !== 0x02
    ) {
      break
    }
    const method = view.getUint16(ptr + 10, true)
    const compSize = view.getUint32(ptr + 20, true)
    const uncompSize = view.getUint32(ptr + 24, true)
    const nameLen = view.getUint16(ptr + 28, true)
    const extraLen = view.getUint16(ptr + 30, true)
    const commentLen = view.getUint16(ptr + 32, true)
    const localHeaderOffset = view.getUint32(ptr + 42, true)
    const name = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen))
    ptr += 46 + nameLen + extraLen + commentLen
    totalRaw += uncompSize

    let previewText: string | undefined
    let rowCount: number | undefined

    if (
      typeof DecompressionStream !== "undefined" &&
      (name === "00_manifest.json" || (name.startsWith("tables/") && compSize < 5_000_000))
    ) {
      try {
        const lhNameLen = view.getUint16(localHeaderOffset + 26, true)
        const lhExtraLen = view.getUint16(localHeaderOffset + 28, true)
        const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen
        const compData = bytes.subarray(dataStart, dataStart + compSize)
        let rawText = ""
        if (method === 0) {
          rawText = decoder.decode(compData)
        } else if (method === 8) {
          const ds = new DecompressionStream("deflate-raw")
          const outStream = new Blob([compData]).stream().pipeThrough(ds)
          rawText = await new Response(outStream).text()
        }
        if (rawText) {
          if (name === "00_manifest.json") {
            manifest = JSON.parse(rawText) as Record<string, unknown>
          } else if (name.endsWith(".json")) {
            const parsedArr = JSON.parse(rawText)
            if (Array.isArray(parsedArr)) {
              rowCount = parsedArr.length
              previewText = JSON.stringify(parsedArr.slice(0, 3), null, 2)
            }
          }
        }
      } catch {
        // non-blocking preview decode error
      }
    }

    entries.push({
      name,
      method,
      compressedSize: compSize,
      uncompressedSize: uncompSize,
      previewText,
      rowCount,
    })
  }

  return {
    kind: "zip",
    sha256,
    rawSizeBytes: totalRaw,
    manifest,
    entries,
  }
}
