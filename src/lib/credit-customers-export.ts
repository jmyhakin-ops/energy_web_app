import ExcelJS from "exceljs"
import {
  buildCustomerStatement,
  PAYMENT_METHOD_META,
  type CreditCustomerRow,
  type CreditPaymentRow,
  type EnrichedCreditAccount,
  type EnrichedCreditSale,
  type UnregisteredDebtorSummary,
} from "@/components/credit-sales/credit-intelligence"

export interface CreditCustomerExportFilterMeta {
  searchQuery?: string
  healthFilter?: string
  dateFrom?: string
  dateTo?: string
  quickScope?: string
}

function escapeHtml(val: unknown): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

function formatEatDateTime(iso?: string | null): string {
  if (!iso) return "—"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return String(iso)
  return d.toLocaleString("en-KE", {
    timeZone: "Africa/Nairobi",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  })
}

function formatEatDateOnly(iso?: string | null): string {
  if (!iso) return "—"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return String(iso)
  return d.toLocaleDateString("en-KE", {
    timeZone: "Africa/Nairobi",
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
}

function formatKes(amount: number): string {
  return `KES ${Number(amount || 0).toLocaleString("en-KE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

function computeRowHeight(cells: string[], colWidths: number[], baseHeight = 21): number {
  let maxLines = 1
  for (let i = 0; i < cells.length; i++) {
    const raw = String(cells[i] || "")
    const width = Math.max(8, (colWidths[i] || 16) - 2)
    const explicitLines = raw.split("\n")
    let totalWrapped = 0
    for (const ln of explicitLines) {
      totalWrapped += Math.max(1, Math.ceil(ln.length / width))
    }
    if (totalWrapped > maxLines) maxLines = totalWrapped
  }
  return Math.max(baseHeight, maxLines * 14 + 7)
}

function downloadWorkbook(wb: ExcelJS.Workbook, filename: string): Promise<void> {
  return wb.xlsx.writeBuffer().then((buffer) => {
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
  })
}

function healthLabel(tier: EnrichedCreditAccount["healthTier"]): string {
  switch (tier) {
    case "overpaid":
      return "OVERPAID / PREPAID CR"
    case "over_limit":
      return "OVER LIMIT"
    case "near_limit":
      return "NEAR LIMIT"
    case "active":
      return "ACTIVE DEBT"
    default:
      return "CLEARED"
  }
}

function buildFilterChips(meta?: CreditCustomerExportFilterMeta): Array<{ label: string; value: string }> {
  if (!meta) return [{ label: "Scope", value: "Full Portfolio Ledger" }]
  const chips: Array<{ label: string; value: string }> = []
  const tierMap: Record<string, string> = {
    all: "All Account Tiers",
    owing: "Owing Accounts (> 0 KES)",
    overpaid: "Overpaid / Customer Credit (< 0 KES)",
    over_limit: "Over Credit Limit",
    near_limit: "Near Limit (80%+)",
    cleared: "Cleared Accounts",
    out_of_sync: "DB Sync Mismatch",
  }
  if (meta.healthFilter) {
    chips.push({ label: "Tier Filter", value: tierMap[meta.healthFilter] || meta.healthFilter })
  }
  if (meta.dateFrom || meta.dateTo) {
    chips.push({ label: "Statement Window", value: `${meta.dateFrom || "Inception"} to ${meta.dateTo || "Now"}` })
  } else {
    chips.push({ label: "Window", value: "All Recorded History" })
  }
  if (meta.searchQuery?.trim()) chips.push({ label: "Search", value: meta.searchQuery.trim() })
  if (meta.quickScope?.trim()) chips.push({ label: "Focus", value: meta.quickScope.trim() })
  return chips
}

function styleBannerAndHeader(
  ws: ExcelJS.Worksheet,
  colCount: number,
  title: string,
  subtitle: string,
  headers: string[]
): number {
  const lastColLetter = ws.getColumn(colCount).letter

  ws.mergeCells(`A1:${lastColLetter}1`)
  const r1 = ws.getRow(1)
  r1.getCell(1).value = title
  r1.getCell(1).font = { name: "Calibri", size: 15, bold: true, color: { argb: "FFFFFFFF" } }
  r1.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } }
  r1.getCell(1).alignment = { vertical: "middle", horizontal: "left", indent: 1 }
  r1.height = 30

  ws.mergeCells(`A2:${lastColLetter}2`)
  const r2 = ws.getRow(2)
  r2.getCell(1).value = subtitle
  r2.getCell(1).font = { name: "Calibri", size: 10, italic: true, color: { argb: "FF334155" } }
  r2.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } }
  r2.getCell(1).alignment = { vertical: "middle", horizontal: "left", indent: 1 }
  r2.height = 22

  ws.getRow(3).height = 8

  const headerRowIdx = 4
  const hRow = ws.getRow(headerRowIdx)
  hRow.height = 28
  headers.forEach((h, i) => {
    const cell = hRow.getCell(i + 1)
    cell.value = h
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } }
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E293B" } }
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true }
    cell.border = {
      top: { style: "thin", color: { argb: "FF475569" } },
      bottom: { style: "medium", color: { argb: "FF059669" } },
      left: { style: "thin", color: { argb: "FF334155" } },
      right: { style: "thin", color: { argb: "FF334155" } },
    }
  })

  ws.views = [{ state: "frozen", ySplit: headerRowIdx, xSplit: 2 }]
  return headerRowIdx
}

function autofitColumns(
  ws: ExcelJS.Worksheet,
  headers: string[],
  valueMatrix: Array<Array<string | number>>,
  minWidths: number[],
  maxWidths: number[]
): number[] {
  const widths = headers.map((h, colIdx) => {
    let best = Math.max(minWidths[colIdx] || 10, h.length + 4)
    for (const row of valueMatrix) {
      const cellStr = String(row[colIdx] ?? "")
      for (const ln of cellStr.split("\n")) {
        best = Math.max(best, ln.length + 3)
      }
    }
    const capped = Math.min(maxWidths[colIdx] || 42, best)
    ws.getColumn(colIdx + 1).width = capped
    return capped
  })
  return widths
}

/**
 * Super Ultra Premium Multi-Sheet Excel Workbook (.xlsx) for Credit Customers, Credit Fuel Tickets & Settlements.
 */
export async function exportCreditCustomersPremiumExcel(params: {
  accounts: EnrichedCreditAccount[]
  sales: EnrichedCreditSale[]
  payments: CreditPaymentRow[]
  customers: CreditCustomerRow[]
  unregisteredDebtors?: UnregisteredDebtorSummary[]
  filterMeta?: CreditCustomerExportFilterMeta
}): Promise<void> {
  const { accounts, sales, payments, customers, unregisteredDebtors = [], filterMeta } = params
  const wb = new ExcelJS.Workbook()
  wb.creator = "Alpha Energy POS"
  wb.created = new Date()

  const generatedEat = formatEatDateTime(new Date().toISOString())
  const chipsText = buildFilterChips(filterMeta)
    .map((c) => `${c.label}: ${c.value}`)
    .join("  |  ")

  const custNameById = new Map<number, string>()
  customers.forEach((c) => custNameById.set(c.credit_customer_id, c.customer_name))

  // ==================== SHEET 1: ACCOUNT PORTFOLIO & BALANCES ====================
  const ws1 = wb.addWorksheet("Account Portfolio", {
    pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  })

  const s1Headers = [
    "#",
    "Customer Account",
    "Phone / MSISDN",
    "Email",
    "Physical / Billing Address",
    "Health Tier",
    "Credit Limit (KES)",
    "Utilization (%)",
    "Fuel Drawn (L)",
    "Credit Orders",
    "Total Issued (KES)",
    "Payments",
    "Total Paid (KES)",
    "Effective Balance (KES)",
    "DB Stored Bal (KES)",
    "Ledger Sync",
  ]
  const s1Min = [6, 26, 16, 22, 24, 14, 17, 14, 15, 13, 18, 11, 18, 20, 18, 16]
  const s1Max = [7, 36, 18, 28, 36, 16, 20, 16, 17, 15, 22, 13, 22, 24, 22, 20]

  const headerRow1 = styleBannerAndHeader(
    ws1,
    s1Headers.length,
    "ALPHA ENERGY POS — ENTERPRISE CREDIT CUSTOMERS PORTFOLIO & RECEIVABLES LEDGER",
    `Generated EAT: ${generatedEat}  |  Accounts: ${accounts.length}  |  ${chipsText}`,
    s1Headers
  )

  const s1Values: Array<Array<string | number>> = accounts.map((acc, idx) => {
    const c = acc.customer
    return [
      idx + 1,
      c.customer_name,
      c.phone || "No Phone",
      c.email || "—",
      c.address || "—",
      healthLabel(acc.healthTier),
      Number(c.credit_limit || 0),
      Number(acc.customer.credit_limit) > 0 ? Number((acc.utilizationPct / 100).toFixed(4)) : 0,
      Number(acc.totalLiters.toFixed(2)),
      acc.salesCount,
      Number(acc.totalCreditSalesKes.toFixed(2)),
      acc.paymentsCount,
      Number(acc.totalPaidKes.toFixed(2)),
      Number(acc.effectiveBalance.toFixed(2)),
      Number(acc.dbStoredBalance.toFixed(2)),
      acc.isOutOfSync ? `Out of Sync (${formatKes(acc.syncDeltaKes)})` : "Synced",
    ]
  })

  const s1Widths = autofitColumns(ws1, s1Headers, s1Values, s1Min, s1Max)
  const s1StartData = headerRow1 + 1

  accounts.forEach((acc, idx) => {
    const rIdx = s1StartData + idx
    const row = ws1.getRow(rIdx)
    const vals = s1Values[idx]
    row.values = vals
    row.height = computeRowHeight(vals.map((v) => String(v)), s1Widths, 22)

    const zebra = idx % 2 === 1 ? "FFF8FAFC" : "FFFFFFFF"
    for (let col = 1; col <= s1Headers.length; col++) {
      const cell = row.getCell(col)
      cell.font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } }
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: zebra } }
      cell.alignment = {
        vertical: "middle",
        horizontal:
          col === 1 || col === 6 || col === 10 || col === 12
            ? "center"
            : [7, 8, 9, 11, 13, 14, 15].includes(col)
            ? "right"
            : "left",
        wrapText: true,
      }
      cell.border = {
        top: { style: "hair", color: { argb: "FFE2E8F0" } },
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
        left: { style: "hair", color: { argb: "FFE2E8F0" } },
        right: { style: "hair", color: { argb: "FFE2E8F0" } },
      }
    }

    row.getCell(2).font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF0F172A" } }
    ;[7, 11, 13, 14, 15].forEach((cIdx) => {
      row.getCell(cIdx).numFmt = "#,##0.00"
    })
    row.getCell(8).numFmt = "0.0%"
    row.getCell(9).numFmt = "#,##0.00"

    // Balance & Health highlights
    const balCell = row.getCell(14)
    if (acc.effectiveBalance > 0) {
      balCell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFBE123C" } }
      balCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF1F2" } }
    } else {
      balCell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF047857" } }
      balCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFECFDF5" } }
    }

    const tierCell = row.getCell(6)
    const tierFill =
      acc.healthTier === "over_limit"
        ? { fg: "FFFFE4E6", tx: "FF9F1239" }
        : acc.healthTier === "near_limit"
        ? { fg: "FFFEF3C7", tx: "FF92400E" }
        : acc.healthTier === "active"
        ? { fg: "FFE0E7FF", tx: "FF3730A3" }
        : { fg: "FFD1FAE5", tx: "FF065F46" }
    tierCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: tierFill.fg } }
    tierCell.font = { name: "Calibri", size: 9, bold: true, color: { argb: tierFill.tx } }

    if (acc.isOutOfSync) {
      row.getCell(16).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEF3C7" } }
      row.getCell(16).font = { name: "Calibri", size: 9, bold: true, color: { argb: "FFB45309" } }
    }
  })

  const s1EndData = Math.max(s1StartData, s1StartData + accounts.length - 1)
  const s1TotalRowIdx = s1StartData + accounts.length
  ws1.autoFilter = {
    from: { row: headerRow1, column: 1 },
    to: { row: s1EndData, column: s1Headers.length },
  }

  const totRow1 = ws1.getRow(s1TotalRowIdx)
  totRow1.height = 28
  totRow1.getCell(1).value = "TOTAL"
  totRow1.getCell(2).value = `GRAND PORTFOLIO TOTAL (${accounts.length} Accounts)`
  if (accounts.length > 0) {
    totRow1.getCell(7).value = { formula: `SUM(G${s1StartData}:G${s1EndData})` }
    totRow1.getCell(9).value = { formula: `SUM(I${s1StartData}:I${s1EndData})` }
    totRow1.getCell(10).value = { formula: `SUM(J${s1StartData}:J${s1EndData})` }
    totRow1.getCell(11).value = { formula: `SUM(K${s1StartData}:K${s1EndData})` }
    totRow1.getCell(12).value = { formula: `SUM(L${s1StartData}:L${s1EndData})` }
    totRow1.getCell(13).value = { formula: `SUM(M${s1StartData}:M${s1EndData})` }
    totRow1.getCell(14).value = { formula: `SUM(N${s1StartData}:N${s1EndData})` }
    totRow1.getCell(15).value = { formula: `SUM(O${s1StartData}:O${s1EndData})` }
  }
  for (let col = 1; col <= s1Headers.length; col++) {
    const c = totRow1.getCell(col)
    c.font = { name: "Calibri", size: 10.5, bold: true, color: { argb: "FFFFFFFF" } }
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } }
    c.alignment = {
      vertical: "middle",
      horizontal: col === 10 || col === 12 ? "center" : [7, 9, 11, 13, 14, 15].includes(col) ? "right" : "left",
    }
    if ([7, 9, 11, 13, 14, 15].includes(col)) c.numFmt = "#,##0.00"
  }

  // Unregistered Debtors Summary below Sheet 1 Totals if present
  if (unregisteredDebtors.length > 0) {
    const startUnreg = s1TotalRowIdx + 2
    ws1.mergeCells(`A${startUnreg}:F${startUnreg}`)
    const uHeadTitle = ws1.getRow(startUnreg)
    uHeadTitle.height = 24
    uHeadTitle.getCell(1).value = `UNREGISTERED / AD-HOC CREDIT TICKETS (${unregisteredDebtors.length})`
    uHeadTitle.getCell(1).font = { name: "Calibri", size: 10.5, bold: true, color: { argb: "FF92400E" } }
    uHeadTitle.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEF3C7" } }
    uHeadTitle.getCell(1).alignment = { vertical: "middle", horizontal: "left", indent: 1 }

    const uColRow = ws1.getRow(startUnreg + 1)
    uColRow.height = 22
    ;["#", "Debtor Identifier", "Fuel Volume (L)", "Ticket Count", "Total Amount (KES)", "Last Credit Sale EAT"].forEach(
      (h, idx) => {
        const cell = uColRow.getCell(idx + 1)
        cell.value = h
        cell.font = { name: "Calibri", size: 9.5, bold: true, color: { argb: "FFFFFFFF" } }
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFB45309" } }
        cell.alignment = { vertical: "middle", horizontal: "center" }
      }
    )

    unregisteredDebtors.forEach((u, idx) => {
      const r = ws1.getRow(startUnreg + 2 + idx)
      r.height = 20
      r.values = [
        idx + 1,
        u.name,
        Number(u.totalLiters.toFixed(2)),
        u.txCount,
        Number(u.totalAmountKes.toFixed(2)),
        formatEatDateTime(u.lastSaleAt),
      ]
      r.getCell(3).numFmt = "#,##0.00"
      r.getCell(5).numFmt = "#,##0.00"
    })
  }

  // ==================== SHEET 2: CREDIT FUEL TICKETS ====================
  const ws2 = wb.addWorksheet("Credit Fuel Tickets", {
    pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  })
  const s2Headers = [
    "#",
    "Date / Time (EAT)",
    "POS Receipt No",
    "Customer Account",
    "Phone / MSISDN",
    "Account Type",
    "Station",
    "Pump",
    "Fuel Grade",
    "Pump Attendant",
    "Rate (KES/L)",
    "Liters Drawn",
    "Total Amount (KES)",
  ]
  const s2Min = [6, 22, 18, 25, 16, 15, 18, 16, 14, 20, 14, 15, 18]
  const s2Max = [7, 25, 24, 34, 18, 17, 24, 22, 18, 26, 16, 17, 22]

  const headerRow2 = styleBannerAndHeader(
    ws2,
    s2Headers.length,
    "ALPHA ENERGY POS — CREDIT FUEL DISPENSING TICKETS LEDGER",
    `Generated EAT: ${generatedEat}  |  Credit Tickets: ${sales.length}  |  ${chipsText}`,
    s2Headers
  )
  const s2Values: Array<Array<string | number>> = sales.map((s, idx) => [
    idx + 1,
    formatEatDateTime(s.saleDateIso),
    s.receiptNo,
    s.displayCustomerName,
    s.displayPhone || "—",
    s.isRegisteredAccount ? "Registered" : "Unregistered",
    s.stationName,
    s.pumpName,
    s.fuelName,
    s.attendantName,
    Number(s.exactRate.toFixed(2)),
    Number(s.litersSold.toFixed(2)),
    Number(s.amountKes.toFixed(2)),
  ])
  const s2Widths = autofitColumns(ws2, s2Headers, s2Values, s2Min, s2Max)
  const s2Start = headerRow2 + 1
  sales.forEach((_, idx) => {
    const row = ws2.getRow(s2Start + idx)
    const vals = s2Values[idx]
    row.values = vals
    row.height = computeRowHeight(vals.map((v) => String(v)), s2Widths, 20)
    const zebra = idx % 2 === 1 ? "FFF8FAFC" : "FFFFFFFF"
    for (let c = 1; c <= s2Headers.length; c++) {
      const cell = row.getCell(c)
      cell.font = { name: "Calibri", size: 9.5, color: { argb: "FF0F172A" } }
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: zebra } }
      cell.alignment = {
        vertical: "middle",
        horizontal: c === 1 || c === 6 ? "center" : c >= 11 ? "right" : "left",
        wrapText: true,
      }
      cell.border = {
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
      }
    }
    row.getCell(11).numFmt = "#,##0.00"
    row.getCell(12).numFmt = "#,##0.00"
    row.getCell(13).numFmt = "#,##0.00"
    row.getCell(13).font = { name: "Calibri", size: 9.5, bold: true, color: { argb: "FF5B21B6" } }
  })
  const s2End = Math.max(s2Start, s2Start + sales.length - 1)
  ws2.autoFilter = { from: { row: headerRow2, column: 1 }, to: { row: s2End, column: s2Headers.length } }
  const s2Tot = ws2.getRow(s2Start + sales.length)
  s2Tot.height = 26
  s2Tot.getCell(1).value = "TOTAL"
  s2Tot.getCell(2).value = `${sales.length} Credit Tickets`
  if (sales.length > 0) {
    s2Tot.getCell(12).value = { formula: `SUM(L${s2Start}:L${s2End})` }
    s2Tot.getCell(13).value = { formula: `SUM(M${s2Start}:M${s2End})` }
  }
  for (let c = 1; c <= s2Headers.length; c++) {
    const cell = s2Tot.getCell(c)
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } }
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } }
    cell.alignment = { vertical: "middle", horizontal: c >= 12 ? "right" : "left" }
    if (c >= 12) cell.numFmt = "#,##0.00"
  }

  // ==================== SHEET 3: PAYMENTS & SETTLEMENTS ====================
  const ws3 = wb.addWorksheet("Settlements & Payments", {
    pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  })
  const s3Headers = [
    "#",
    "Date / Time (EAT)",
    "Voucher No",
    "Customer Account",
    "Method",
    "External Ref / M-Pesa Code",
    "Received By",
    "Notes",
    "Amount Settled (KES)",
  ]
  const s3Min = [6, 22, 18, 26, 14, 22, 18, 28, 20]
  const s3Max = [7, 25, 22, 36, 16, 26, 24, 42, 24]
  const headerRow3 = styleBannerAndHeader(
    ws3,
    s3Headers.length,
    "ALPHA ENERGY POS — CREDIT COLLECTIONS & PAYMENT SETTLEMENTS",
    `Generated EAT: ${generatedEat}  |  Payment Receipts: ${payments.length}  |  ${chipsText}`,
    s3Headers
  )
  const s3Values: Array<Array<string | number>> = payments.map((p, idx) => [
    idx + 1,
    formatEatDateTime(p.created_at),
    `RCPT-PAY-${String(p.credit_payment_id).padStart(5, "0")}`,
    custNameById.get(p.credit_customer_id) || `Account #${p.credit_customer_id}`,
    (PAYMENT_METHOD_META[p.payment_method] || PAYMENT_METHOD_META.cash).short,
    p.reference_number || "—",
    p.received_by || "Office Admin",
    p.notes || "Credit account settlement",
    Number(p.amount || 0),
  ])
  const s3Widths = autofitColumns(ws3, s3Headers, s3Values, s3Min, s3Max)
  const s3Start = headerRow3 + 1
  payments.forEach((_, idx) => {
    const row = ws3.getRow(s3Start + idx)
    const vals = s3Values[idx]
    row.values = vals
    row.height = computeRowHeight(vals.map((v) => String(v)), s3Widths, 20)
    const zebra = idx % 2 === 1 ? "FFF8FAFC" : "FFFFFFFF"
    for (let c = 1; c <= s3Headers.length; c++) {
      const cell = row.getCell(c)
      cell.font = { name: "Calibri", size: 9.5, color: { argb: "FF0F172A" } }
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: zebra } }
      cell.alignment = {
        vertical: "middle",
        horizontal: c === 1 || c === 5 ? "center" : c === 9 ? "right" : "left",
        wrapText: true,
      }
      cell.border = {
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
      }
    }
    row.getCell(9).numFmt = "#,##0.00"
    row.getCell(9).font = { name: "Calibri", size: 9.5, bold: true, color: { argb: "FF047857" } }
  })
  const s3End = Math.max(s3Start, s3Start + payments.length - 1)
  ws3.autoFilter = { from: { row: headerRow3, column: 1 }, to: { row: s3End, column: s3Headers.length } }
  const s3Tot = ws3.getRow(s3Start + payments.length)
  s3Tot.height = 26
  s3Tot.getCell(1).value = "TOTAL"
  s3Tot.getCell(2).value = `${payments.length} Settlement Receipts`
  if (payments.length > 0) {
    s3Tot.getCell(9).value = { formula: `SUM(I${s3Start}:I${s3End})` }
  }
  for (let c = 1; c <= s3Headers.length; c++) {
    const cell = s3Tot.getCell(c)
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } }
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } }
    cell.alignment = { vertical: "middle", horizontal: c === 9 ? "right" : "left" }
    if (c === 9) cell.numFmt = "#,##0.00"
  }

  const stamp = new Date().toISOString().slice(0, 10)
  await downloadWorkbook(wb, `alpha-credit-customers-enterprise-${stamp}.xlsx`)
}

/**
 * Super Ultra Premium Single-Customer Account Statement (.xlsx) with AutoFit, AutoFilter & Excel Formulas.
 */
export async function exportCustomerStatementExcel(params: {
  customer: CreditCustomerRow
  enrichedSales: EnrichedCreditSale[]
  payments: CreditPaymentRow[]
  fromDate?: string
  toDate?: string
}): Promise<void> {
  const { customer, enrichedSales, payments, fromDate, toDate } = params
  const stmt = buildCustomerStatement({ customer, enrichedSales, payments, fromDate, toDate })
  const wb = new ExcelJS.Workbook()
  wb.creator = "Alpha Energy POS"
  wb.created = new Date()

  const ws = wb.addWorksheet("Customer Statement", {
    pageSetup: { paperSize: 9, orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  })

  const headers = [
    "#",
    "Date / Time (EAT)",
    "Voucher / Receipt",
    "Type",
    "Particulars (Fuel Grade / Pump / Payment Notes)",
    "Debit Issued (KES)",
    "Credit Paid (KES)",
    "Running Balance (KES)",
  ]
  const headerRow = styleBannerAndHeader(
    ws,
    headers.length,
    `CUSTOMER ACCOUNT STATEMENT — ${customer.customer_name.toUpperCase()}`,
    `Phone: ${customer.phone || "N/A"}  |  Credit Limit: ${
      Number(customer.credit_limit || 0) > 0 ? formatKes(customer.credit_limit) : "Unlimited"
    }  |  Period: ${fromDate || "Inception"} to ${toDate || "Today"}  |  Closing Bal Due: ${formatKes(
      stmt.closingBalance
    )}`,
    headers
  )

  const matrix: Array<Array<string | number>> = stmt.lines.map((ln, idx) => [
    idx + 1,
    formatEatDateTime(ln.dateIso),
    ln.refNo,
    ln.entryType === "debit" ? "CREDIT SALE" : "PAYMENT",
    `${ln.title} — ${ln.subtitle}`,
    Number(ln.debitAmount.toFixed(2)),
    Number(ln.creditAmount.toFixed(2)),
    Number(ln.runningBalance.toFixed(2)),
  ])

  const widths = autofitColumns(
    ws,
    headers,
    matrix,
    [6, 22, 18, 14, 38, 18, 18, 20],
    [7, 25, 22, 16, 52, 22, 22, 24]
  )

  const startRow = headerRow + 1
  stmt.lines.forEach((ln, idx) => {
    const row = ws.getRow(startRow + idx)
    const vals = matrix[idx]
    row.values = vals
    row.height = computeRowHeight(vals.map((v) => String(v)), widths, 21)
    const zebra = idx % 2 === 1 ? "FFF8FAFC" : "FFFFFFFF"
    for (let c = 1; c <= headers.length; c++) {
      const cell = row.getCell(c)
      cell.font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } }
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: zebra } }
      cell.alignment = {
        vertical: "middle",
        horizontal: c === 1 || c === 4 ? "center" : c >= 6 ? "right" : "left",
        wrapText: true,
      }
      cell.border = { bottom: { style: "thin", color: { argb: "FFE2E8F0" } } }
    }
    ;[6, 7, 8].forEach((c) => (row.getCell(c).numFmt = "#,##0.00"))
    row.getCell(6).font = {
      name: "Calibri",
      size: 10,
      bold: ln.debitAmount > 0,
      color: { argb: ln.debitAmount > 0 ? "FFB91C1C" : "FF94A3B8" },
    }
    row.getCell(7).font = {
      name: "Calibri",
      size: 10,
      bold: ln.creditAmount > 0,
      color: { argb: ln.creditAmount > 0 ? "FF047857" : "FF94A3B8" },
    }
    row.getCell(8).font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF0F172A" } }
  })

  const endRow = Math.max(startRow, startRow + stmt.lines.length - 1)
  ws.autoFilter = { from: { row: headerRow, column: 1 }, to: { row: endRow, column: headers.length } }
  const totRow = ws.getRow(startRow + stmt.lines.length)
  totRow.height = 28
  totRow.getCell(1).value = "TOTAL"
  totRow.getCell(2).value = `Entries: ${stmt.lines.length}`
  totRow.getCell(5).value = `Opening B/F: ${formatKes(stmt.openingBalance)}  |  Liters: ${stmt.totalLiters.toFixed(2)} L`
  if (stmt.lines.length > 0) {
    totRow.getCell(6).value = { formula: `SUM(F${startRow}:F${endRow})` }
    totRow.getCell(7).value = { formula: `SUM(G${startRow}:G${endRow})` }
  }
  totRow.getCell(8).value = Number(stmt.closingBalance.toFixed(2))
  for (let c = 1; c <= headers.length; c++) {
    const cell = totRow.getCell(c)
    cell.font = { name: "Calibri", size: 10.5, bold: true, color: { argb: "FFFFFFFF" } }
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } }
    cell.alignment = { vertical: "middle", horizontal: c >= 6 ? "right" : "left" }
    if (c >= 6) cell.numFmt = "#,##0.00"
  }

  const safeSlug = customer.customer_name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()
  const stamp = new Date().toISOString().slice(0, 10)
  await downloadWorkbook(wb, `statement-${safeSlug}-${stamp}.xlsx`)
}

function buildA4BaseStyles(defaultOrientation: "landscape" | "portrait"): string {
  return `
    @page {
      size: A4 ${defaultOrientation};
      margin: 10mm 10mm 14mm 10mm;
      @bottom-left {
        content: "Alpha Energy POS · Credit Receivables & Customer Control";
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        font-size: 8px;
        color: #64748b;
      }
      @bottom-right {
        content: "Page " counter(page) " of " counter(pages);
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        font-size: 8px;
        font-weight: 700;
        color: #334155;
      }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #0f172a;
      background: #f1f5f9;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .toolbar {
      position: sticky;
      top: 0;
      z-index: 50;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      padding: 10px 18px;
      background: #0f172a;
      color: #fff;
      border-bottom: 2px solid #10b981;
    }
    .toolbar h2 { margin: 0; font-size: 13px; font-weight: 800; letter-spacing: 0.02em; }
    .toolbar .actions { display: flex; gap: 8px; flex-wrap: wrap; }
    .btn {
      border: 1px solid rgba(255,255,255,0.22);
      background: rgba(255,255,255,0.1);
      color: #fff;
      font-size: 11px;
      font-weight: 700;
      padding: 6px 12px;
      border-radius: 8px;
      cursor: pointer;
    }
    .btn-primary { background: #10b981; border-color: #10b981; }
    .btn-active { background: #6366f1; border-color: #818cf8; }
    .sheet {
      width: ${defaultOrientation === "landscape" ? "277mm" : "190mm"};
      margin: 12px auto 20px;
      background: #fff;
      padding: 12mm;
      border-radius: 12px;
      box-shadow: 0 10px 30px rgba(15, 23, 42, 0.08);
    }
    .sheet + .sheet { page-break-before: always; }
    body.orient-portrait .sheet { width: 190mm; }
    body.orient-landscape .sheet { width: 277mm; }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      padding-bottom: 10px;
      border-bottom: 2px solid #0f172a;
      margin-bottom: 10px;
    }
    .brand-tag {
      display: inline-block;
      padding: 3px 9px;
      border-radius: 999px;
      background: #0f172a;
      color: #34d399;
      font-size: 9px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      margin-bottom: 4px;
    }
    .title { font-size: 18px; font-weight: 900; margin: 0; color: #0f172a; }
    .sub { font-size: 10px; color: #475569; margin: 3px 0 0; }
    .meta-right { text-align: right; font-size: 9.5px; color: #475569; line-height: 1.5; }
    .chips { display: flex; flex-wrap: wrap; gap: 5px; margin-bottom: 10px; }
    .chip {
      padding: 3px 8px;
      border-radius: 999px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      font-size: 9px;
      font-weight: 700;
      color: #334155;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 7px;
      margin-bottom: 11px;
    }
    .kpi {
      border: 1px solid #e2e8f0;
      border-radius: 9px;
      padding: 7px 9px;
      background: #f8fafc;
    }
    .kpi .k-lbl { font-size: 8.5px; font-weight: 800; text-transform: uppercase; color: #64748b; }
    .kpi .k-val { font-size: 12.5px; font-weight: 900; color: #0f172a; margin-top: 2px; font-variant-numeric: tabular-nums; }
    .kpi .k-sub { font-size: 8px; color: #64748b; margin-top: 1px; }
    table { width: 100%; border-collapse: collapse; font-size: 9px; }
    thead { display: table-header-group; }
    tfoot { display: table-footer-group; }
    th {
      background: #0f172a;
      color: #fff;
      padding: 6px 6px;
      font-size: 8.2px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      border-bottom: 2px solid #10b981;
      text-align: left;
    }
    td {
      padding: 5.5px 6px;
      border-bottom: 1px solid #e2e8f0;
      vertical-align: top;
      word-break: break-word;
    }
    tr:nth-child(even) td { background: #f8fafc; }
    tr { page-break-inside: avoid; }
    .num { text-align: right; font-variant-numeric: tabular-nums; font-family: ui-monospace, SFMono-Regular, monospace; }
    .ctr { text-align: center; }
    .badge {
      display: inline-block;
      padding: 2px 6px;
      border-radius: 999px;
      font-size: 7.5px;
      font-weight: 800;
      text-transform: uppercase;
    }
    .b-rose { background: #ffe4e6; color: #9f1239; }
    .b-amber { background: #fef3c7; color: #92400e; }
    .b-indigo { background: #e0e7ff; color: #3730a3; }
    .b-green { background: #d1fae5; color: #065f46; }
    tfoot td {
      background: #0f172a !important;
      color: #fff !important;
      font-weight: 900;
      border-top: 2px solid #10b981;
      padding: 7px 6px;
    }
    .footer-totals {
      margin-top: 12px;
      display: grid;
      grid-template-columns: 1.3fr 1fr;
      gap: 12px;
      padding: 10px 12px;
      border: 1.5px solid #0f172a;
      border-radius: 10px;
      background: #f8fafc;
      page-break-inside: avoid;
    }
    .ft-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .ft-item .lbl { font-size: 8px; font-weight: 800; color: #64748b; text-transform: uppercase; }
    .ft-item .val { font-size: 11px; font-weight: 900; color: #0f172a; margin-top: 2px; }
    .sig-row {
      margin-top: 14px;
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 16px;
      page-break-inside: avoid;
    }
    .sig-box { border-top: 1px dashed #94a3b8; padding-top: 5px; font-size: 8.5px; color: #475569; }
    @media print {
      body { background: #fff !important; }
      .toolbar { display: none !important; }
      .sheet { width: 100% !important; margin: 0 !important; padding: 0 !important; box-shadow: none !important; border-radius: 0 !important; }
    }
  `
}

function openA4PrintWindow(htmlTitle: string, toolbarTitle: string, sheetsHtml: string, defaultOrientation: "landscape" | "portrait", autoTriggerPrint: boolean): boolean {
  const win = window.open("", "_blank", "width=1180,height=860")
  if (!win) return false

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(htmlTitle)}</title>
  <style id="page-style">${buildA4BaseStyles(defaultOrientation)}</style>
</head>
<body class="orient-${defaultOrientation}">
  <div class="toolbar">
    <h2>${escapeHtml(toolbarTitle)}</h2>
    <div class="actions">
      <button type="button" class="btn ${defaultOrientation === "landscape" ? "btn-active" : ""}" onclick="setOrient('landscape', this)">A4 Landscape</button>
      <button type="button" class="btn ${defaultOrientation === "portrait" ? "btn-active" : ""}" onclick="setOrient('portrait', this)">A4 Portrait</button>
      <button type="button" class="btn btn-primary" onclick="window.print()">Print / Save A4 PDF</button>
      <button type="button" class="btn" onclick="window.close()">Close</button>
    </div>
  </div>
  ${sheetsHtml}
  <script>
    function setOrient(orient, btn) {
      document.body.className = 'orient-' + orient;
      document.querySelectorAll('.toolbar .actions .btn').forEach(function(b) { b.classList.remove('btn-active'); });
      if (btn) btn.classList.add('btn-active');
      var st = document.getElementById('page-style');
      if (st) {
        st.textContent = st.textContent.replace(/size:\\s*A4\\s+(landscape|portrait)/, 'size: A4 ' + orient);
      }
    }
    ${autoTriggerPrint ? "window.addEventListener('load', function() { setTimeout(function() { window.print(); }, 250); });" : ""}
  </script>
</body>
</html>`

  win.document.open()
  win.document.write(html)
  win.document.close()
  return true
}

/**
 * Super Ultra Premium A4 Credit Customers Portfolio PDF & Print Report with Footer Totals.
 */
export function exportCreditCustomersPortfolioA4PDF(
  params: {
    accounts: EnrichedCreditAccount[]
    filterMeta?: CreditCustomerExportFilterMeta
  },
  autoTriggerPrint = true
): boolean {
  const { accounts, filterMeta } = params
  const generatedEat = formatEatDateTime(new Date().toISOString())
  const chips = buildFilterChips(filterMeta)

  const totalLimit = accounts.reduce((s, a) => s + Number(a.customer.credit_limit || 0), 0)
  const totalLiters = accounts.reduce((s, a) => s + a.totalLiters, 0)
  const totalOrders = accounts.reduce((s, a) => s + a.salesCount, 0)
  const totalIssued = accounts.reduce((s, a) => s + a.totalCreditSalesKes, 0)
  const totalPayments = accounts.reduce((s, a) => s + a.paymentsCount, 0)
  const totalPaid = accounts.reduce((s, a) => s + a.totalPaidKes, 0)
  const totalReceivable = accounts.reduce((s, a) => s + a.effectiveBalance, 0)
  const overLimitCount = accounts.filter((a) => a.healthTier === "over_limit").length
  const outOfSyncCount = accounts.filter((a) => a.isOutOfSync).length

  const rowsHtml = accounts
    .map((acc, idx) => {
      const c = acc.customer
      const tierCls =
        acc.healthTier === "over_limit"
          ? "b-rose"
          : acc.healthTier === "near_limit"
          ? "b-amber"
          : acc.healthTier === "active"
          ? "b-indigo"
          : "b-green"
      return `
      <tr>
        <td class="ctr">${idx + 1}</td>
        <td><strong>${escapeHtml(c.customer_name)}</strong><br/><span style="color:#64748b;font-size:8px">${escapeHtml(
          c.address || c.email || "No extra contact"
        )}</span></td>
        <td>${escapeHtml(c.phone || "—")}</td>
        <td class="ctr"><span class="badge ${tierCls}">${escapeHtml(healthLabel(acc.healthTier))}</span></td>
        <td class="num">${Number(c.credit_limit || 0) > 0 ? formatKes(c.credit_limit) : "Unlimited"}<br/><span style="font-size:7.5px;color:#64748b">${
          Number(c.credit_limit || 0) > 0 ? `${acc.utilizationPct.toFixed(0)}% used` : "No cap"
        }</span></td>
        <td class="num">${acc.totalLiters.toFixed(1)} L<br/><span style="font-size:7.5px;color:#64748b">${acc.salesCount} orders</span></td>
        <td class="num" style="color:#5b21b6;font-weight:700">${formatKes(acc.totalCreditSalesKes)}</td>
        <td class="num" style="color:#047857;font-weight:700">${formatKes(acc.totalPaidKes)}<br/><span style="font-size:7.5px;color:#64748b">${acc.paymentsCount} rcpts</span></td>
        <td class="num" style="font-weight:900;color:${acc.effectiveBalance > 0 ? "#be123c" : "#047857"}">${formatKes(
          acc.effectiveBalance
        )}${acc.isOutOfSync ? `<br/><span style="font-size:7.5px;color:#b45309">DB: ${formatKes(acc.dbStoredBalance)}</span>` : ""}</td>
      </tr>`
    })
    .join("")

  const sheetHtml = `
  <div class="sheet">
    <div class="header">
      <div>
        <span class="brand-tag">Alpha Energy Enterprise POS</span>
        <h1 class="title">Credit Customers Portfolio &amp; Receivables Control Report</h1>
        <p class="sub">Complete Registered Fleet &amp; Corporate Debtors Ledger · A4 Print / PDF Summary</p>
      </div>
      <div class="meta-right">
        <div><strong>Generated (EAT):</strong> ${escapeHtml(generatedEat)}</div>
        <div><strong>Portfolio Accounts:</strong> ${accounts.length} (${overLimitCount} Over Limit)</div>
        <div><strong>DB Sync Check:</strong> ${outOfSyncCount > 0 ? `${outOfSyncCount} Variance(s)` : "100% Synced"}</div>
      </div>
    </div>

    <div class="chips">
      ${chips.map((ch) => `<span class="chip">${escapeHtml(ch.label)}: ${escapeHtml(ch.value)}</span>`).join("")}
    </div>

    <div class="kpi-grid">
      <div class="kpi"><div class="k-lbl">Total Accounts</div><div class="k-val">${accounts.length}</div><div class="k-sub">${overLimitCount} over limit</div></div>
      <div class="kpi"><div class="k-lbl">Fuel on Credit</div><div class="k-val">${totalLiters.toFixed(1)} L</div><div class="k-sub">${totalOrders} tickets</div></div>
      <div class="kpi"><div class="k-lbl">Credit Issued</div><div class="k-val">${formatKes(totalIssued)}</div><div class="k-sub">Gross credit value</div></div>
      <div class="kpi"><div class="k-lbl">Total Collected</div><div class="k-val" style="color:#047857">${formatKes(totalPaid)}</div><div class="k-sub">${totalPayments} receipts</div></div>
      <div class="kpi"><div class="k-lbl">Net Receivable Due</div><div class="k-val" style="color:#be123c">${formatKes(totalReceivable)}</div><div class="k-sub">Portfolio outstanding</div></div>
    </div>

    <table>
      <thead>
        <tr>
          <th class="ctr" style="width:4%">#</th>
          <th style="width:21%">Customer Account</th>
          <th style="width:11%">Phone</th>
          <th class="ctr" style="width:10%">Status</th>
          <th class="num" style="width:12%">Credit Limit</th>
          <th class="num" style="width:10%">Liters / Orders</th>
          <th class="num" style="width:11%">Total Issued</th>
          <th class="num" style="width:10%">Total Paid</th>
          <th class="num" style="width:11%">Balance Due</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
      <tfoot>
        <tr>
          <td class="ctr">—</td>
          <td colspan="3">GRAND PORTFOLIO TOTAL (${accounts.length} ACCOUNTS)</td>
          <td class="num">${formatKes(totalLimit)}</td>
          <td class="num">${totalLiters.toFixed(1)} L (${totalOrders})</td>
          <td class="num">${formatKes(totalIssued)}</td>
          <td class="num">${formatKes(totalPaid)} (${totalPayments})</td>
          <td class="num">${formatKes(totalReceivable)}</td>
        </tr>
      </tfoot>
    </table>

    <div class="footer-totals">
      <div class="ft-grid">
        <div class="ft-item"><div class="lbl">Portfolio Issued</div><div class="val">${formatKes(totalIssued)}</div></div>
        <div class="ft-item"><div class="lbl">Portfolio Recovered</div><div class="val" style="color:#047857">${formatKes(totalPaid)}</div></div>
        <div class="ft-item"><div class="lbl">Closing Receivable</div><div class="val" style="color:#be123c">${formatKes(totalReceivable)}</div></div>
      </div>
      <div class="ft-item" style="text-align:right">
        <div class="lbl">Collection Recovery Rate</div>
        <div class="val">${totalIssued > 0 ? Math.min(100, Math.round((totalPaid / totalIssued) * 100)) : 100}% Recovered · ${totalLiters.toFixed(2)} Liters Verified</div>
      </div>
    </div>

    <div class="sig-row">
      <div class="sig-box"><strong>Prepared By (Credit Control Officer):</strong><br/><br/>Signature &amp; Date: _______________________</div>
      <div class="sig-box"><strong>Verified By (Senior Accountant):</strong><br/><br/>Signature &amp; Date: _______________________</div>
      <div class="sig-box"><strong>Approved By (Station Director):</strong><br/><br/>Signature &amp; Date: _______________________</div>
    </div>
  </div>`

  return openA4PrintWindow(
    `Alpha Energy Credit Portfolio (${new Date().toISOString().slice(0, 10)})`,
    "Alpha Energy — Credit Customers A4 Portfolio & Ledger Report",
    sheetHtml,
    "landscape",
    autoTriggerPrint
  )
}

function renderSingleStatementSheetHtml(params: {
  customer: CreditCustomerRow
  enrichedSales: EnrichedCreditSale[]
  payments: CreditPaymentRow[]
  fromDate?: string
  toDate?: string
}): string {
  const { customer, enrichedSales, payments, fromDate, toDate } = params
  const stmt = buildCustomerStatement({ customer, enrichedSales, payments, fromDate, toDate })
  const generatedEat = formatEatDateTime(new Date().toISOString())
  const limit = Number(customer.credit_limit || 0)
  const headroom = limit > 0 ? Math.max(0, limit - stmt.closingBalance) : null

  const rowsHtml =
    stmt.lines.length > 0
      ? stmt.lines
          .map(
            (ln, idx) => `
      <tr>
        <td class="ctr">${idx + 1}</td>
        <td>${escapeHtml(formatEatDateOnly(ln.dateIso))}</td>
        <td style="font-family:monospace;font-weight:700">${escapeHtml(ln.refNo)}</td>
        <td class="ctr"><span class="badge ${ln.entryType === "debit" ? "b-rose" : "b-green"}">${
          ln.entryType === "debit" ? "DEBIT" : "CREDIT"
        }</span></td>
        <td><strong>${escapeHtml(ln.title)}</strong><br/><span style="color:#64748b;font-size:8px">${escapeHtml(
          ln.subtitle
        )}</span></td>
        <td class="num" style="color:${ln.debitAmount > 0 ? "#be123c" : "#94a3b8"};font-weight:${
          ln.debitAmount > 0 ? 700 : 400
        }">${ln.debitAmount > 0 ? formatKes(ln.debitAmount) : "—"}</td>
        <td class="num" style="color:${ln.creditAmount > 0 ? "#047857" : "#94a3b8"};font-weight:${
          ln.creditAmount > 0 ? 700 : 400
        }">${ln.creditAmount > 0 ? formatKes(ln.creditAmount) : "—"}</td>
        <td class="num" style="font-weight:900">${formatKes(ln.runningBalance)}</td>
      </tr>`
          )
          .join("")
      : `<tr><td colspan="8" class="ctr" style="padding:18px;color:#64748b">No debit or credit movements posted in this period. Current Balance Due: ${formatKes(stmt.closingBalance)}</td></tr>`

  return `
  <div class="sheet">
    <div class="header">
      <div>
        <span class="brand-tag">Official Customer Account Statement</span>
        <h1 class="title">${escapeHtml(customer.customer_name)}</h1>
        <p class="sub">
          Phone: ${escapeHtml(customer.phone || "N/A")} · Email: ${escapeHtml(customer.email || "N/A")} · Address: ${escapeHtml(
            customer.address || "Main Station Account"
          )}
        </p>
      </div>
      <div class="meta-right">
        <div><strong>Statement Date (EAT):</strong> ${escapeHtml(generatedEat)}</div>
        <div><strong>Period Covered:</strong> ${escapeHtml(fromDate || "Account Inception")} to ${escapeHtml(toDate || "Today")}</div>
        <div><strong>Credit Limit:</strong> ${limit > 0 ? formatKes(limit) : "Unlimited"}${
          headroom !== null ? ` (Available: ${formatKes(headroom)})` : ""
        }</div>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi"><div class="k-lbl">Opening Bal B/F</div><div class="k-val">${formatKes(stmt.openingBalance)}</div><div class="k-sub">Before period</div></div>
      <div class="kpi"><div class="k-lbl">Fuel Debits</div><div class="k-val" style="color:#be123c">${formatKes(stmt.periodDebits)}</div><div class="k-sub">Credit issued</div></div>
      <div class="kpi"><div class="k-lbl">Payments Paid</div><div class="k-val" style="color:#047857">${formatKes(stmt.periodCredits)}</div><div class="k-sub">Receipts posted</div></div>
      <div class="kpi"><div class="k-lbl">Liters Drawn</div><div class="k-val">${stmt.totalLiters.toFixed(2)} L</div><div class="k-sub">Verified volume</div></div>
      <div class="kpi" style="border-color:#0f172a;background:#fff1f2"><div class="k-lbl">Closing Balance Due</div><div class="k-val" style="color:#be123c">${formatKes(
        stmt.closingBalance
      )}</div><div class="k-sub">Amount payable</div></div>
    </div>

    <table>
      <thead>
        <tr>
          <th class="ctr" style="width:4%">#</th>
          <th style="width:11%">Date</th>
          <th style="width:14%">Voucher / Ref</th>
          <th class="ctr" style="width:8%">Type</th>
          <th style="width:31%">Particulars (Station, Pump, Grade &amp; Notes)</th>
          <th class="num" style="width:10%">Debit (KES)</th>
          <th class="num" style="width:10%">Credit (KES)</th>
          <th class="num" style="width:12%">Balance (KES)</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
      <tfoot>
        <tr>
          <td class="ctr">—</td>
          <td colspan="4">STATEMENT TOTALS (${stmt.lines.length} ENTRIES · ${stmt.totalLiters.toFixed(2)} LITERS)</td>
          <td class="num">${formatKes(stmt.periodDebits)}</td>
          <td class="num">${formatKes(stmt.periodCredits)}</td>
          <td class="num">${formatKes(stmt.closingBalance)}</td>
        </tr>
      </tfoot>
    </table>

    <div class="footer-totals">
      <div class="ft-grid">
        <div class="ft-item"><div class="lbl">Opening Brought Forward</div><div class="val">${formatKes(stmt.openingBalance)}</div></div>
        <div class="ft-item"><div class="lbl">Total Debits (+)</div><div class="val" style="color:#be123c">${formatKes(stmt.periodDebits)}</div></div>
        <div class="ft-item"><div class="lbl">Total Settlements (-)</div><div class="val" style="color:#047857">${formatKes(stmt.periodCredits)}</div></div>
      </div>
      <div class="ft-item" style="text-align:right">
        <div class="lbl">Net Balance Payable</div>
        <div class="val" style="font-size:13px;color:${stmt.closingBalance > 0 ? "#be123c" : "#047857"}">${formatKes(stmt.closingBalance)}</div>
      </div>
    </div>

    <div class="sig-row">
      <div class="sig-box"><strong>Issued By (Alpha Energy Accounts):</strong><br/><br/>Signature &amp; Stamp: _______________________</div>
      <div class="sig-box"><strong>Verified By (Station Manager):</strong><br/><br/>Signature &amp; Date: _______________________</div>
      <div class="sig-box"><strong>Received / Confirmed By Customer:</strong><br/><br/>Name &amp; Signature: _______________________</div>
    </div>
  </div>`
}

/**
 * Super Ultra Premium A4 Individual Customer Statement PDF & Print.
 */
export function printCustomerStatementA4(
  params: {
    customer: CreditCustomerRow
    enrichedSales: EnrichedCreditSale[]
    payments: CreditPaymentRow[]
    fromDate?: string
    toDate?: string
  },
  autoTriggerPrint = true
): boolean {
  const sheetHtml = renderSingleStatementSheetHtml(params)
  return openA4PrintWindow(
    `Statement - ${params.customer.customer_name}`,
    `A4 Customer Statement — ${params.customer.customer_name}`,
    sheetHtml,
    "portrait",
    autoTriggerPrint
  )
}

/**
 * Batch A4 Printing for Multiple Owing Customer Statements (one clean A4 statement per page-break).
 */
export function printBatchCustomerStatementsA4(
  params: {
    accounts: EnrichedCreditAccount[]
    enrichedSales: EnrichedCreditSale[]
    payments: CreditPaymentRow[]
    fromDate?: string
    toDate?: string
  },
  autoTriggerPrint = true
): boolean {
  const { accounts, enrichedSales, payments, fromDate, toDate } = params
  if (accounts.length === 0) return false
  const sheetsHtml = accounts
    .map((acc) =>
      renderSingleStatementSheetHtml({
        customer: acc.customer,
        enrichedSales,
        payments,
        fromDate,
        toDate,
      })
    )
    .join("")

  return openA4PrintWindow(
    `Alpha Energy Batch Statements (${accounts.length} Accounts)`,
    `A4 Batch Customer Statements (${accounts.length} Accounts)`,
    sheetsHtml,
    "portrait",
    autoTriggerPrint
  )
}
