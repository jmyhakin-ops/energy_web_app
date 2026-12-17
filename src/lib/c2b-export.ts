import ExcelJS from "exceljs"
import type { EnrichedC2BTransaction } from "@/components/c2b-payments/c2b-intelligence"

export interface C2BExportFilterMeta {
  statusTab: string
  shiftFilter?: "all" | "day" | "night"
  datePreset: string
  dateFrom: string
  dateTo: string
  stationLabel: string
  attendantLabel: string
  receiptFilter: string
  searchQuery: string
  quickFilter?: string
  minAmount: string
  maxAmount: string
}

export interface C2BReportStats {
  totalCount: number
  linkedCount: number
  unlinkedCount: number
  creditorSettledCount: number
  creditorPendingCount: number
  splitCount: number
  dayCount: number
  dayKes: number
  nightCount: number
  nightKes: number
  totalKes: number
  linkedKes: number
  creditorSettledKes: number
  unlinkedKes: number
  totalLiters: number
  linkRatePct: number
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
    second: "2-digit",
    hour12: true,
  })
}

function formatKes(amount: number): string {
  return `KES ${Number(amount || 0).toLocaleString("en-KE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

export function buildFilterSummaryChips(meta: C2BExportFilterMeta): Array<{ label: string; value: string }> {
  const chips: Array<{ label: string; value: string }> = []
  const tabLabels: Record<string, string> = {
    all: "All (Linked + Unlinked)",
    unlinked: "Unlinked Queue Only",
    creditor_pending: "Creditors Pending Only",
    linked: "Linked & Settled Only",
  }
  chips.push({ label: "Status View", value: tabLabels[meta.statusTab] || meta.statusTab })

  const shiftLabels: Record<string, string> = {
    all: "All Shifts (Day + Night)",
    day: "Day Shift (06:00–18:00 EAT)",
    night: "Night Shift (18:00–06:00 EAT)",
  }
  chips.push({ label: "Shift Window", value: shiftLabels[meta.shiftFilter || "all"] || "All Shifts" })

  if (meta.dateFrom || meta.dateTo) {
    chips.push({ label: "EAT Window", value: `${meta.dateFrom || "Start"} to ${meta.dateTo || "Now"}` })
  } else {
    chips.push({ label: "EAT Window", value: meta.datePreset === "all" ? "All Recent" : meta.datePreset })
  }

  if (meta.stationLabel) chips.push({ label: "Station / Till", value: meta.stationLabel })
  if (meta.attendantLabel) chips.push({ label: "Attendant", value: meta.attendantLabel })
  if (meta.receiptFilter.trim()) chips.push({ label: "M-Pesa Code", value: meta.receiptFilter.trim().toUpperCase() })
  if (meta.minAmount || meta.maxAmount) {
    chips.push({
      label: "Amount Range",
      value: `${meta.minAmount ? `Min ${formatKes(Number(meta.minAmount))}` : ""}${
        meta.minAmount && meta.maxAmount ? " – " : ""
      }${meta.maxAmount ? `Max ${formatKes(Number(meta.maxAmount))}` : ""}`,
    })
  }
  const combinedQuery = [meta.searchQuery.trim(), (meta.quickFilter || "").trim()].filter(Boolean).join(" | ")
  if (combinedQuery) chips.push({ label: "Search Query", value: combinedQuery })

  return chips
}

export function computeC2BReportStats(rows: EnrichedC2BTransaction[]): C2BReportStats {
  const linked = rows.filter((r) => r.isLinked)
  const unlinked = rows.filter((r) => !r.isLinked)
  const creditorSettled = rows.filter((r) => Boolean(r.creditorSettledPayment))
  const creditorPending = rows.filter((r) => !r.isLinked && Boolean(r.matchedCreditor))
  const split = rows.filter((r) => r.isSplitLink && r.splitAllocations.length > 1)
  const dayRows = rows.filter((r) => r.shiftWindow === "day")
  const nightRows = rows.filter((r) => r.shiftWindow === "night")

  const totalKes = rows.reduce((s, r) => s + Number(r.amountKes || 0), 0)
  const dayKes = dayRows.reduce((s, r) => s + Number(r.amountKes || 0), 0)
  const nightKes = nightRows.reduce((s, r) => s + Number(r.amountKes || 0), 0)
  const linkedKes = linked.reduce((s, r) => s + Number(r.amountKes || 0), 0)
  const creditorSettledKes = creditorSettled.reduce((s, r) => s + Number(r.amountKes || 0), 0)
  const unlinkedKes = unlinked.reduce((s, r) => s + Number(r.amountKes || 0), 0)
  const totalLiters = rows.reduce((s, r) => s + Number(r.litersSold || 0), 0)
  const linkRatePct = rows.length > 0 ? Math.round((linked.length / rows.length) * 100) : 100

  return {
    totalCount: rows.length,
    linkedCount: linked.length,
    unlinkedCount: unlinked.length,
    creditorSettledCount: creditorSettled.length,
    creditorPendingCount: creditorPending.length,
    splitCount: split.length,
    dayCount: dayRows.length,
    dayKes,
    nightCount: nightRows.length,
    nightKes,
    totalKes,
    linkedKes,
    creditorSettledKes,
    unlinkedKes,
    totalLiters,
    linkRatePct,
  }
}

function getRowPumpDescription(r: EnrichedC2BTransaction): string {
  if (r.creditorSettledPayment) {
    return `Creditor Debt Settlement (Acct #${r.creditorSettledPayment.credit_customer_id})`
  }
  if (r.splitAllocations.length > 1 || r.isPartialSplit) {
    return r.splitAllocations
      .map((a, idx) => {
        const qtyDesc =
          a.category === "fuel"
            ? `${Number(a.litersSold || 0).toFixed(2)} L`
            : `${a.quantityUnits || 1}x ${a.fuelName}`
        return `${idx + 1}. ${a.pumpName} (${qtyDesc}): ${formatKes(a.amountKes)}`
      })
      .join("\n")
  }
  if (r.pumpName) {
    return `${r.pumpName}${r.fuelName ? ` · ${r.fuelName}` : ""}`
  }
  return r.matchedCreditor ? "Web Creditor Pending" : "Unassigned Pump"
}

function getRowAttendantDescription(r: EnrichedC2BTransaction): string {
  if (r.creditorSettledPayment) return "Web Credit Office"
  if (r.isSplitLink && r.splitAllocations.length > 1) {
    return r.splitAllocations
      .map(
        (a) =>
          `${a.attendantName}${a.shiftId ? ` (#${a.shiftId})` : ""}`
      )
      .join("\n")
  }
  return r.attendantName || "— Unassigned"
}

function getRowPosReceiptText(r: EnrichedC2BTransaction): string {
  if (r.creditorSettledPayment) return `CR-PAY #${r.creditorSettledPayment.credit_payment_id}`
  if (r.isSplitLink && r.splitAllocations.length > 1) {
    return r.splitAllocations.map((a) => a.saleIdNo).join("\n")
  }
  return r.linkedSaleReceipt || (r.isLinked ? "Linked" : "Pending")
}

function getRowStatusLabel(r: EnrichedC2BTransaction): string {
  if (r.creditorSettledPayment) return "CREDITOR SETTLED"
  if (r.isSplitLink && r.splitAllocations.length > 1) return "SPLIT LINKED"
  if (r.isLinked) return "LINKED"
  if (r.matchedCreditor) return "CREDITOR WEB ONLY"
  return r.isStaleUnlinked ? "STALE UNLINKED" : "UNLINKED"
}

function colLetter(colIndexOneBased: number): string {
  let s = ""
  let n = colIndexOneBased
  while (n > 0) {
    const rem = (n - 1) % 26
    s = String.fromCharCode(65 + rem) + s
    n = Math.floor((n - 1) / 26)
  }
  return s
}

/**
 * Compute optimal autofitted column width AND row height from multi-line contents.
 */
function computeAutofittedDimensions(
  headers: string[],
  matrix: Array<Array<string | number>>,
  minWidths: number[],
  maxWidths: number[]
): { colWidths: number[]; rowHeights: number[] } {
  const colWidths = headers.map((h, i) => Math.max(minWidths[i] || 10, h.length + 5))

  const rowHeights = matrix.map((row) => {
    let maxWrappedLines = 1
    row.forEach((cellVal, cIdx) => {
      const str = typeof cellVal === "number" ? cellVal.toLocaleString("en-KE", { minimumFractionDigits: 2 }) : String(cellVal ?? "")
      const lines = str.split("\n")
      lines.forEach((line) => {
        const paddedLen = line.length + 4
        if (paddedLen > colWidths[cIdx]) {
          colWidths[cIdx] = Math.min(maxWidths[cIdx] || 44, paddedLen)
        }
      })
      const effectiveColWidth = Math.max(10, colWidths[cIdx] - 2)
      let totalCellLines = 0
      lines.forEach((line) => {
        totalCellLines += Math.max(1, Math.ceil(Math.max(1, line.length) / effectiveColWidth))
      })
      if (totalCellLines > maxWrappedLines) maxWrappedLines = totalCellLines
    })
    return Math.min(110, Math.max(23, maxWrappedLines * 15 + 8))
  })

  return { colWidths, rowHeights }
}

/**
 * Generates a super-ultra-premium multi-sheet .xlsx workbook with:
 * - Autofitting column widths & multi-line row heights
 * - Native Excel AutoFilters on ledger & summary tables
 * - Dynamic Excel SUM / SUMIF formulas + Totals Footer & Status Reconciliation Strip
 * - Conditional status coloring, A4 Landscape Print setup, frozen headers
 */
export async function exportC2BPremiumExcel(
  rows: EnrichedC2BTransaction[],
  filterMeta: C2BExportFilterMeta
): Promise<void> {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = "Alpha Energy System"
  workbook.created = new Date()

  const stats = computeC2BReportStats(rows)
  const filterChips = buildFilterSummaryChips(filterMeta)
  const generatedEat = new Date().toLocaleString("en-KE", {
    timeZone: "Africa/Nairobi",
    dateStyle: "medium",
    timeStyle: "short",
  })

  // ===================== SHEET 1: RECONCILIATION LEDGER =====================
  const ws = workbook.addWorksheet("C2B Reconciliation Ledger", {
    views: [{ state: "frozen", ySplit: 6, showGridLines: true }],
    pageSetup: {
      paperSize: 9, // A4
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.35, right: 0.35, top: 0.45, bottom: 0.55, header: 0.25, footer: 0.25 },
      printTitlesRow: "1:6",
    },
    headerFooter: {
      oddFooter: `&LALPHA ENERGY · C2B AUDIT&CConfirmed Total: ${formatKes(stats.totalKes)}&RPage &P of &N`,
    },
  })

  const headers = [
    "#",
    "M-Pesa Receipt",
    "Date & Time (EAT)",
    "Customer Name",
    "Phone / MSISDN",
    "Account Ref",
    "Station & Till",
    "Pump & Fuel Grade",
    "Volume (L)",
    "Pump Attendant(s)",
    "Shift (Day / Night)",
    "POS Sale / Receipt",
    "Status",
    "Amount (KES)",
  ]
  const lastCol = colLetter(headers.length)

  // Row 1: Executive Emerald Title
  ws.mergeCells(`A1:${lastCol}1`)
  ws.getRow(1).height = 36
  const r1 = ws.getCell("A1")
  r1.value = "ALPHA ENERGY LIMITED — M-PESA C2B TILL & FORECOURT RECONCILIATION LEDGER"
  r1.font = { name: "Calibri", size: 16, bold: true, color: { argb: "FFFFFFFF" } }
  r1.alignment = { horizontal: "center", vertical: "middle" }
  r1.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF064E3B" } }

  // Row 2: Subtitle & EAT Generated Stamp
  ws.mergeCells(`A2:${lastCol}2`)
  ws.getRow(2).height = 22
  const r2 = ws.getCell("A2")
  r2.value = `Multi-Station Safaricom Daraja C2B Audit Report   •   Generated: ${generatedEat} (EAT)`
  r2.font = { name: "Calibri", size: 10.5, bold: true, color: { argb: "FFE2E8F0" } }
  r2.alignment = { horizontal: "center", vertical: "middle" }
  r2.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } }

  // Row 3: Active Filters Strip
  ws.mergeCells(`A3:${lastCol}3`)
  ws.getRow(3).height = 24
  const r3 = ws.getCell("A3")
  r3.value = `ACTIVE FILTERS:   ${filterChips.map((c) => `${c.label}: ${c.value}`).join("   |   ")}`
  r3.font = { name: "Calibri", size: 9.5, bold: true, color: { argb: "FF065F46" } }
  r3.alignment = { horizontal: "center", vertical: "middle", wrapText: true }
  r3.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFECFDF5" } }
  r3.border = { bottom: { style: "thin", color: { argb: "FFA7F3D0" } } }

  // Row 4: Executive KPI Summary Strip
  ws.mergeCells(`A4:${lastCol}4`)
  ws.getRow(4).height = 26
  const r4 = ws.getCell("A4")
  r4.value = [
    `TOTAL RECEIPTS: ${stats.totalCount.toLocaleString()}`,
    `GROSS TOTAL: ${formatKes(stats.totalKes)}`,
    `LINKED POS: ${stats.linkedCount} (${formatKes(stats.linkedKes)} · ${stats.linkRatePct}%)`,
    `UNLINKED PENDING: ${stats.unlinkedCount} (${formatKes(stats.unlinkedKes)})`,
    `CREDITOR PENDING: ${stats.creditorPendingCount}`,
    `SPLIT TXNS: ${stats.splitCount}`,
    `FUEL DISPENSED: ${stats.totalLiters.toFixed(2)} L`,
  ].join("     |     ")
  r4.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF0F172A" } }
  r4.alignment = { horizontal: "center", vertical: "middle", wrapText: true }
  r4.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } }
  r4.border = { bottom: { style: "medium", color: { argb: "FF059669" } } }

  ws.getRow(5).height = 8

  // Row 6: Column Headers
  const headerRow = ws.getRow(6)
  headerRow.height = 30
  headers.forEach((title, idx) => {
    const cell = headerRow.getCell(idx + 1)
    cell.value = title.toUpperCase()
    cell.font = { name: "Calibri", size: 9.5, bold: true, color: { argb: "FFFFFFFF" } }
    cell.alignment = {
      horizontal: idx === 0 || idx === 10 || idx === 12 ? "center" : idx === 8 || idx === 13 ? "right" : "left",
      vertical: "middle",
      wrapText: true,
    }
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } }
    cell.border = {
      top: { style: "medium", color: { argb: "FF059669" } },
      bottom: { style: "medium", color: { argb: "FF059669" } },
      left: { style: "thin", color: { argb: "FF334155" } },
      right: { style: "thin", color: { argb: "FF334155" } },
    }
  })

  // Build Data Matrix
  const dataMatrix: Array<Array<string | number>> = rows.map((r, idx) => {
    const splitShiftIds =
      r.isSplitLink && r.splitAllocations.length > 1
        ? Array.from(new Set(r.splitAllocations.map((a) => (a.shiftId ? `#${a.shiftId}` : "—")))).join(", ")
        : r.shiftId
        ? `#${r.shiftId}`
        : ""
    const shiftStr = splitShiftIds ? `${r.shiftWindowLabel} (${splitShiftIds})` : r.shiftWindowLabel
    const stationTill = r.tillNumber ? `${r.stationName} (${r.tillNumber})` : r.stationName
    const custText = r.matchedCreditor
      ? `${r.customerName}\n[Creditor: ${r.matchedCreditor.customer_name}]`
      : r.customerName

    return [
      idx + 1,
      r.receipt,
      formatEatDateTime(r.eventIso),
      custText,
      r.phoneDisplay || "—",
      r.accountReference || "—",
      stationTill,
      getRowPumpDescription(r),
      Number(Number(r.litersSold || 0).toFixed(2)),
      getRowAttendantDescription(r),
      shiftStr,
      getRowPosReceiptText(r),
      getRowStatusLabel(r),
      Number(Number(r.amountKes || 0).toFixed(2)),
    ]
  })

  const { colWidths, rowHeights } = computeAutofittedDimensions(
    headers,
    dataMatrix,
    [6, 15, 22, 22, 16, 14, 22, 26, 13, 22, 18, 18, 19, 17],
    [8, 19, 26, 36, 22, 20, 28, 46, 16, 32, 24, 24, 22, 20]
  )

  // Write Data Rows starting Row 7
  const firstDataRow = 7
  dataMatrix.forEach((vals, rIdx) => {
    const row = ws.getRow(firstDataRow + rIdx)
    row.height = rowHeights[rIdx]
    const isAlt = rIdx % 2 === 1
    const rawTxn = rows[rIdx]
    const statusLabel = String(vals[12])

    vals.forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1)
      cell.value = v

      if (cIdx === 8) {
        cell.numFmt = '#,##0.00" L"'
      } else if (cIdx === 13) {
        cell.numFmt = '"KES "#,##0.00'
      } else if (cIdx === 0) {
        cell.numFmt = "#,##0"
      }

      const align =
        cIdx === 0 || cIdx === 10 || cIdx === 12
          ? "center"
          : cIdx === 8 || cIdx === 13
          ? "right"
          : "left"
      cell.alignment = { horizontal: align, vertical: "middle", wrapText: true }

      let fgColor = isAlt ? "FFF8FAFC" : "FFFFFFFF"
      let fontColor = cIdx === 13 ? "FF064E3B" : "FF1E293B"
      let isBold = cIdx === 1 || cIdx === 13

      if (cIdx === 10) {
        isBold = true
        if (rawTxn?.shiftWindow === "night") {
          fgColor = "FFEEF2FF"
          fontColor = "FF3730A3"
        } else {
          fgColor = "FFFFFBEB"
          fontColor = "FFB45309"
        }
      } else if (cIdx === 12) {
        isBold = true
        if (statusLabel === "LINKED") {
          fgColor = "FFDCFCE7"
          fontColor = "FF166534"
        } else if (statusLabel === "SPLIT LINKED") {
          fgColor = "FFE0E7FF"
          fontColor = "FF3730A3"
        } else if (statusLabel === "CREDITOR SETTLED" || statusLabel === "CREDITOR WEB ONLY") {
          fgColor = "FFFEF3C7"
          fontColor = "FF92400E"
        } else if (statusLabel === "STALE UNLINKED") {
          fgColor = "FFFFE4E6"
          fontColor = "FF9F1239"
        } else {
          fgColor = "FFFFEDD5"
          fontColor = "FF9A3412"
        }
      } else if (cIdx === 1 && rawTxn?.isLinked) {
        fontColor = "FF047857"
      }

      cell.font = { name: "Calibri", size: 10, bold: isBold, color: { argb: fontColor } }
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fgColor } }
      cell.border = {
        top: { style: "thin", color: { argb: "FFE2E8F0" } },
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
        left: { style: "thin", color: { argb: "FFE2E8F0" } },
        right: { style: "thin", color: { argb: "FFE2E8F0" } },
      }
    })
  })

  // Footer Grand Totals Row (Dynamic SUM Formula + Verified Totals)
  const lastDataRow = Math.max(firstDataRow, firstDataRow + rows.length - 1)
  const totalRowIdx = firstDataRow + rows.length
  const totalRow = ws.getRow(totalRowIdx)
  totalRow.height = 30

  for (let c = 1; c <= headers.length; c++) {
    const cell = totalRow.getCell(c)
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD1FAE5" } }
    cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FF064E3B" } }
    cell.border = {
      top: { style: "medium", color: { argb: "FF059669" } },
      bottom: { style: "double", color: { argb: "FF064E3B" } },
      left: { style: "thin", color: { argb: "FF6EE7B7" } },
      right: { style: "thin", color: { argb: "FF6EE7B7" } },
    }
    cell.alignment = { horizontal: c === 9 || c === 14 ? "right" : "left", vertical: "middle" }
  }

  ws.mergeCells(`A${totalRowIdx}:H${totalRowIdx}`)
  totalRow.getCell(1).value = `GRAND TOTAL (${stats.totalCount.toLocaleString()} CALLBACKS  |  LINKED: ${stats.linkedCount}  |  UNLINKED: ${stats.unlinkedCount})`
  totalRow.getCell(1).alignment = { horizontal: "left", vertical: "middle" }

  if (rows.length > 0) {
    totalRow.getCell(9).value = { formula: `SUM(I${firstDataRow}:I${lastDataRow})`, result: Number(stats.totalLiters.toFixed(2)) }
    totalRow.getCell(14).value = { formula: `SUM(N${firstDataRow}:N${lastDataRow})`, result: Number(stats.totalKes.toFixed(2)) }
  } else {
    totalRow.getCell(9).value = 0
    totalRow.getCell(14).value = 0
  }
  totalRow.getCell(9).numFmt = '#,##0.00" L"'
  totalRow.getCell(14).numFmt = '"KES "#,##0.00'
  totalRow.getCell(13).value = `${stats.linkRatePct}% Linked`
  totalRow.getCell(13).alignment = { horizontal: "center", vertical: "middle" }

  // Reconciliation Sub-Footer Rows (Linked vs Unlinked + Day Shift vs Night Shift)
  const subBreakdown: Array<{ label: string; amount: number; count: number; fill: string; color: string }> = [
    {
      label: "Subtotal — Linked & Settled Receipts",
      amount: stats.linkedKes,
      count: stats.linkedCount,
      fill: "FFECFDF5",
      color: "FF065F46",
    },
    {
      label: "Subtotal — Unlinked Pending Queue",
      amount: stats.unlinkedKes,
      count: stats.unlinkedCount,
      fill: "FFFFF7ED",
      color: "FF9A3412",
    },
    {
      label: "Shift Split — Day Shift (06:00–18:00 EAT)",
      amount: stats.dayKes,
      count: stats.dayCount,
      fill: "FFFFFBEB",
      color: "FF92400E",
    },
    {
      label: "Shift Split — Night Shift (18:00–06:00 EAT)",
      amount: stats.nightKes,
      count: stats.nightCount,
      fill: "FFEEF2FF",
      color: "FF3730A3",
    },
  ]
  subBreakdown.forEach((sub, offset) => {
    const rIdx = totalRowIdx + 1 + offset
    const r = ws.getRow(rIdx)
    r.height = 22
    ws.mergeCells(`A${rIdx}:M${rIdx}`)
    const labelCell = r.getCell(1)
    labelCell.value = `${sub.label} (${sub.count.toLocaleString()} transactions)`
    labelCell.font = { name: "Calibri", size: 10, bold: true, color: { argb: sub.color } }
    labelCell.alignment = { horizontal: "right", vertical: "middle" }
    labelCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: sub.fill } }
    labelCell.border = {
      bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
      left: { style: "thin", color: { argb: "FFCBD5E1" } },
      right: { style: "thin", color: { argb: "FFCBD5E1" } },
    }
    const amtCell = r.getCell(14)
    amtCell.value = Number(sub.amount.toFixed(2))
    amtCell.numFmt = '"KES "#,##0.00'
    amtCell.font = { name: "Calibri", size: 10.5, bold: true, color: { argb: sub.color } }
    amtCell.alignment = { horizontal: "right", vertical: "middle" }
    amtCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: sub.fill } }
    amtCell.border = {
      bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
      right: { style: "thin", color: { argb: "FFCBD5E1" } },
    }
  })

  // Apply Autofitted Column Widths (ensuring Grand Total & Number formatting never truncate)
  colWidths[8] = Math.max(colWidths[8], 16)
  colWidths[13] = Math.max(colWidths[13], 20)
  colWidths.forEach((w, idx) => {
    ws.getColumn(idx + 1).width = w
  })

  // Enable Excel Column Filter Drop-downs across all 14 columns
  ws.autoFilter = {
    from: { row: 6, column: 1 },
    to: { row: Math.max(6, lastDataRow), column: headers.length },
  }

  // ===================== SHEET 2: STATION & ATTENDANT BREAKDOWN =====================
  const ws2 = workbook.addWorksheet("Station & Staff Summary", {
    views: [{ state: "frozen", ySplit: 4, showGridLines: true }],
    pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  })

  ws2.mergeCells("A1:I1")
  ws2.getRow(1).height = 32
  ws2.getCell("A1").value = "ALPHA ENERGY — STATION TILL & PUMP ATTENDANT SUMMARY"
  ws2.getCell("A1").font = { name: "Calibri", size: 15, bold: true, color: { argb: "FFFFFFFF" } }
  ws2.getCell("A1").alignment = { horizontal: "center", vertical: "middle" }
  ws2.getCell("A1").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF071B45" } }

  ws2.mergeCells("A2:I2")
  ws2.getRow(2).height = 20
  ws2.getCell("A2").value = `Generated: ${generatedEat} (EAT)   •   Filter View: ${filterChips.map((c) => `${c.label}=${c.value}`).join(" | ")}`
  ws2.getCell("A2").font = { name: "Calibri", size: 9.5, italic: true, color: { argb: "FF334155" } }
  ws2.getCell("A2").alignment = { horizontal: "center", vertical: "middle" }
  ws2.getCell("A2").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFF6FF" } }

  ws2.getRow(3).height = 8

  const stHeaders = [
    "Station / Branch",
    "Till No",
    "Callbacks",
    "Linked Count",
    "Unlinked Count",
    "Link Rate",
    "Liters (L)",
    "Linked (KES)",
    "Total (KES)",
  ]
  const stHeaderRow = ws2.getRow(4)
  stHeaderRow.height = 26
  stHeaders.forEach((h, i) => {
    const c = stHeaderRow.getCell(i + 1)
    c.value = h.toUpperCase()
    c.font = { name: "Calibri", size: 9.5, bold: true, color: { argb: "FFFFFFFF" } }
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } }
    c.alignment = { horizontal: i >= 2 ? "right" : "left", vertical: "middle" }
  })

  const stationAgg = new Map<
    string,
    { name: string; till: string; tx: number; linked: number; unlinked: number; liters: number; linkedKes: number; totalKes: number }
  >()
  rows.forEach((r) => {
    const key = String(r.stationId ?? r.stationName)
    const cur = stationAgg.get(key) || {
      name: r.stationName,
      till: r.tillNumber || "—",
      tx: 0,
      linked: 0,
      unlinked: 0,
      liters: 0,
      linkedKes: 0,
      totalKes: 0,
    }
    cur.tx += 1
    cur.totalKes += r.amountKes
    cur.liters += Number(r.litersSold || 0)
    if (r.isLinked) {
      cur.linked += 1
      cur.linkedKes += r.amountKes
    } else {
      cur.unlinked += 1
    }
    stationAgg.set(key, cur)
  })
  const stRows = Array.from(stationAgg.values()).sort((a, b) => b.totalKes - a.totalKes)

  stRows.forEach((s, idx) => {
    const row = ws2.getRow(5 + idx)
    row.height = 22
    const vals: Array<string | number> = [
      s.name,
      s.till,
      s.tx,
      s.linked,
      s.unlinked,
      s.tx > 0 ? `${Math.round((s.linked / s.tx) * 100)}%` : "100%",
      Number(s.liters.toFixed(2)),
      Number(s.linkedKes.toFixed(2)),
      Number(s.totalKes.toFixed(2)),
    ]
    vals.forEach((v, ci) => {
      const c = row.getCell(ci + 1)
      c.value = v
      if (ci === 6) c.numFmt = '#,##0.00" L"'
      if (ci === 7 || ci === 8) c.numFmt = '"KES "#,##0.00'
      c.alignment = { horizontal: ci >= 2 ? "right" : "left", vertical: "middle" }
      c.font = { name: "Calibri", size: 10, bold: ci === 0 || ci === 8 }
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: idx % 2 === 1 ? "FFF8FAFC" : "FFFFFFFF" } }
      c.border = {
        top: { style: "thin", color: { argb: "FFE2E8F0" } },
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
      }
    })
  })

  const stTotRowIdx = 5 + stRows.length
  const stTotRow = ws2.getRow(stTotRowIdx)
  stTotRow.height = 26
  const stTotVals: Array<string | number> = [
    "STATION NETWORK TOTAL",
    "",
    stats.totalCount,
    stats.linkedCount,
    stats.unlinkedCount,
    `${stats.linkRatePct}%`,
    Number(stats.totalLiters.toFixed(2)),
    Number(stats.linkedKes.toFixed(2)),
    Number(stats.totalKes.toFixed(2)),
  ]
  stTotVals.forEach((v, ci) => {
    const c = stTotRow.getCell(ci + 1)
    c.value = v
    if (ci === 6) c.numFmt = '#,##0.00" L"'
    if (ci === 7 || ci === 8) c.numFmt = '"KES "#,##0.00'
    c.alignment = { horizontal: ci >= 2 ? "right" : "left", vertical: "middle" }
    c.font = { name: "Calibri", size: 10.5, bold: true, color: { argb: "FF064E3B" } }
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD1FAE5" } }
    c.border = { top: { style: "medium", color: { argb: "FF059669" } }, bottom: { style: "double", color: { argb: "FF064E3B" } } }
  })

  // Attendant Leaderboard Table below Station Table on Sheet 2
  const attStart = stTotRowIdx + 3
  const attTitleRow = ws2.getRow(attStart)
  attTitleRow.height = 26
  ws2.mergeCells(`A${attStart}:F${attStart}`)
  attTitleRow.getCell(1).value = "PUMP ATTENDANT C2B ATTRIBUTION SUMMARY (INCLUDING SPLIT SHARES)"
  attTitleRow.getCell(1).font = { name: "Calibri", size: 12, bold: true, color: { argb: "FFFFFFFF" } }
  attTitleRow.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A8A" } }
  attTitleRow.getCell(1).alignment = { horizontal: "left", vertical: "middle" }

  const attHeaders = ["Pump Attendant", "Stations / Pumps", "Linked Allocations", "Volume (L)", "Credited Revenue (KES)"]
  const attHdrRow = ws2.getRow(attStart + 1)
  attHdrRow.height = 24
  attHeaders.forEach((h, i) => {
    const c = attHdrRow.getCell(i + 1)
    c.value = h.toUpperCase()
    c.font = { name: "Calibri", size: 9.5, bold: true, color: { argb: "FFFFFFFF" } }
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } }
    c.alignment = { horizontal: i >= 2 ? "right" : "left", vertical: "middle" }
  })

  const attAgg = new Map<string, { name: string; pumps: Set<string>; count: number; liters: number; kes: number }>()
  rows.forEach((r) => {
    if (!r.isLinked) return
    if (r.splitAllocations.length > 0) {
      r.splitAllocations.forEach((a) => {
        const cur = attAgg.get(a.attendantName) || {
          name: a.attendantName,
          pumps: new Set<string>(),
          count: 0,
          liters: 0,
          kes: 0,
        }
        cur.pumps.add(`${a.stationName} · ${a.pumpName}`)
        cur.count += 1
        cur.liters += Number(a.litersSold || 0)
        cur.kes += Number(a.amountKes || 0)
        attAgg.set(a.attendantName, cur)
      })
    } else if (r.attendantName) {
      const cur = attAgg.get(r.attendantName) || {
        name: r.attendantName,
        pumps: new Set<string>(),
        count: 0,
        liters: 0,
        kes: 0,
      }
      if (r.pumpName) cur.pumps.add(`${r.stationName} · ${r.pumpName}`)
      cur.count += 1
      cur.liters += Number(r.litersSold || 0)
      cur.kes += Number(r.amountKes || 0)
      attAgg.set(r.attendantName, cur)
    }
  })

  const attRows = Array.from(attAgg.values()).sort((a, b) => b.kes - a.kes)
  attRows.forEach((a, idx) => {
    const row = ws2.getRow(attStart + 2 + idx)
    row.height = 22
    const vals: Array<string | number> = [
      a.name,
      Array.from(a.pumps).join(", ") || "—",
      a.count,
      Number(a.liters.toFixed(2)),
      Number(a.kes.toFixed(2)),
    ]
    vals.forEach((v, ci) => {
      const c = row.getCell(ci + 1)
      c.value = v
      if (ci === 3) c.numFmt = '#,##0.00" L"'
      if (ci === 4) c.numFmt = '"KES "#,##0.00'
      c.alignment = { horizontal: ci >= 2 ? "right" : "left", vertical: "middle", wrapText: true }
      c.font = { name: "Calibri", size: 10, bold: ci === 0 || ci === 4 }
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: idx % 2 === 1 ? "FFF8FAFC" : "FFFFFFFF" } }
      c.border = { top: { style: "thin", color: { argb: "FFE2E8F0" } }, bottom: { style: "thin", color: { argb: "FFE2E8F0" } } }
    })
  })

  const attTotIdx = attStart + 2 + attRows.length
  const attTotRow = ws2.getRow(attTotIdx)
  attTotRow.height = 26
  ;[
    "ATTENDANT LINKED TOTAL",
    "",
    attRows.reduce((s, a) => s + a.count, 0),
    Number(attRows.reduce((s, a) => s + a.liters, 0).toFixed(2)),
    Number(attRows.reduce((s, a) => s + a.kes, 0).toFixed(2)),
  ].forEach((v, ci) => {
    const c = attTotRow.getCell(ci + 1)
    c.value = v
    if (ci === 3) c.numFmt = '#,##0.00" L"'
    if (ci === 4) c.numFmt = '"KES "#,##0.00'
    c.alignment = { horizontal: ci >= 2 ? "right" : "left", vertical: "middle" }
    c.font = { name: "Calibri", size: 10.5, bold: true, color: { argb: "FF1E3A8A" } }
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDBEAFE" } }
    c.border = { top: { style: "medium", color: { argb: "FF2563EB" } }, bottom: { style: "double", color: { argb: "FF1E3A8A" } } }
  })

  ;[26, 28, 16, 15, 18, 13, 15, 18, 19].forEach((w, idx) => {
    ws2.getColumn(idx + 1).width = w
  })
  ws2.autoFilter = {
    from: { row: 4, column: 1 },
    to: { row: Math.max(4, stTotRowIdx - 1), column: stHeaders.length },
  }

  // Trigger Download
  const buffer = await workbook.xlsx.writeBuffer()
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = `Alpha_Energy_C2B_Reconciliation_${new Date().toISOString().slice(0, 10)}.xlsx`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * Generates an A4 Ultra-Premium Print & PDF Audit Document with:
 * - A4 Portrait / Landscape switcher toolbar
 * - Active Filters Banner + 4 KPI Summary Cards
 * - Full Detailed C2B Table with Split & Creditor traceability
 * - Prominent Footer Totals Block, Status Subtotals, 3-Signature Approval Strip & A4 running page footer
 */
export function exportC2BPremiumPDF(
  rows: EnrichedC2BTransaction[],
  filterMeta: C2BExportFilterMeta,
  autoTriggerPrint = true
): boolean {
  const printWindow = window.open("", "_blank", "width=1180,height=840")
  if (!printWindow) return false

  const stats = computeC2BReportStats(rows)
  const filterChips = buildFilterSummaryChips(filterMeta)
  const generatedEat = new Date().toLocaleString("en-KE", {
    timeZone: "Africa/Nairobi",
    dateStyle: "medium",
    timeStyle: "short",
  })

  const statusBadgeHtml = (r: EnrichedC2BTransaction) => {
    const label = getRowStatusLabel(r)
    const cls =
      label === "LINKED"
        ? "b-green"
        : label === "SPLIT LINKED"
        ? "b-indigo"
        : label.includes("CREDITOR")
        ? "b-amber"
        : label === "STALE UNLINKED"
        ? "b-rose"
        : "b-orange"
    return `<span class="badge ${cls}">${escapeHtml(label)}</span>`
  }

  const pumpCellHtml = (r: EnrichedC2BTransaction) => {
    if (r.creditorSettledPayment) {
      return `<div class="cell-main">Creditor Settlement</div><div class="cell-sub">Account #${r.creditorSettledPayment.credit_customer_id}</div>`
    }
    if (r.splitAllocations.length > 1 || r.isPartialSplit) {
      return `<div class="cell-main">${
        r.isPartialSplit ? `PARTIAL (${r.splitAllocations.length})` : `SPLIT (${r.splitAllocations.length})`
      }</div>${r.splitAllocations
        .map((a) => {
          const qtyDesc =
            a.category === "fuel"
              ? `${Number(a.litersSold || 0).toFixed(1)}L`
              : `${a.quantityUnits || 1}x ${a.fuelName}`
          return `<div class="cell-sub">• ${escapeHtml(a.pumpName)} (${escapeHtml(qtyDesc)}): ${escapeHtml(
            formatKes(a.amountKes)
          )}</div>`
        })
        .join("")}`
    }
    if (r.pumpName) {
      return `<div class="cell-main">${escapeHtml(r.pumpName)}</div><div class="cell-sub">${escapeHtml(
        r.fuelName || "Fuel"
      )}</div>`
    }
    return `<div class="cell-sub">${r.matchedCreditor ? "Web Creditor Pending" : "Assign Pump"}</div>`
  }

  const attendantCellHtml = (r: EnrichedC2BTransaction) => {
    const shiftBadge =
      r.shiftWindow === "night"
        ? `<span class="badge b-indigo" style="margin-top:3px;">🌙 ${escapeHtml(r.shiftWindowLabel)}</span>`
        : `<span class="badge b-amber" style="margin-top:3px;">☀️ ${escapeHtml(r.shiftWindowLabel)}</span>`
    if (r.creditorSettledPayment) {
      return `<div class="cell-sub">Web Credit Office</div><div>${shiftBadge}</div>`
    }
    if (r.isSplitLink && r.splitAllocations.length > 1) {
      return (
        r.splitAllocations
          .map(
            (a) =>
              `<div class="cell-sub"><strong>${escapeHtml(a.attendantName)}</strong>${
                a.shiftId ? ` (#${a.shiftId})` : ""
              }</div>`
          )
          .join("") + `<div>${shiftBadge}</div>`
      )
    }
    return `<div class="cell-main">${escapeHtml(r.attendantName || "— Unassigned")}</div>${
      r.shiftId ? `<div class="cell-sub">Shift #${r.shiftId}</div>` : ""
    }<div>${shiftBadge}</div>`
  }

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Alpha Energy — C2B A4 Audit & PDF Report</title>
  <style id="a4-page-style">
    @page {
      size: A4 landscape;
      margin: 11mm 10mm 16mm 10mm;
      @bottom-left {
        content: "ALPHA ENERGY LIMITED · M-PESA C2B AUDIT";
        font-family: 'Segoe UI', system-ui, sans-serif;
        font-size: 8px;
        font-weight: 700;
        color: #475569;
      }
      @bottom-center {
        content: "TOTAL: ${escapeHtml(formatKes(stats.totalKes))}  |  LINKED: ${escapeHtml(
          formatKes(stats.linkedKes)
        )}  |  UNLINKED: ${escapeHtml(formatKes(stats.unlinkedKes))}";
        font-family: 'Segoe UI', system-ui, sans-serif;
        font-size: 8.5px;
        font-weight: 800;
        color: #064e3b;
      }
      @bottom-right {
        content: "Page " counter(page) " of " counter(pages);
        font-family: 'Segoe UI', system-ui, sans-serif;
        font-size: 8px;
        font-weight: 700;
        color: #475569;
      }
    }
  </style>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif; }
    body { background: #e2e8f0; color: #0f172a; padding: 18px; }
    .a4-sheet {
      max-width: 1120px;
      margin: 0 auto;
      background: #ffffff;
      border-radius: 16px;
      padding: 22px 24px 26px;
      box-shadow: 0 18px 48px rgba(15, 23, 42, 0.14);
    }
    .toolbar {
      max-width: 1120px;
      margin: 0 auto 14px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      background: #0f172a;
      color: #fff;
      padding: 12px 18px;
      border-radius: 14px;
    }
    .toolbar-left { font-size: 12px; font-weight: 700; color: #a7f3d0; }
    .toolbar-actions { display: flex; flex-wrap: wrap; gap: 8px; }
    .btn {
      border: none;
      border-radius: 999px;
      padding: 8px 16px;
      font-size: 12px;
      font-weight: 800;
      cursor: pointer;
    }
    .btn-emerald { background: linear-gradient(135deg, #059669, #0284c7); color: #fff; }
    .btn-slate { background: #1e293b; color: #e2e8f0; border: 1px solid #334155; }
    .hero-banner {
      background: linear-gradient(135deg, #064e3b 0%, #071b45 55%, #1d4ed8 100%);
      color: #ffffff;
      border-radius: 14px;
      padding: 18px 22px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      margin-bottom: 14px;
    }
    .brand { font-size: 19px; font-weight: 900; letter-spacing: 0.04em; }
    .subtitle { font-size: 11px; color: #d1fae5; font-weight: 600; margin-top: 3px; }
    .hero-right { text-align: right; font-size: 10.5px; color: #e2e8f0; line-height: 1.5; }
    .filters-bar {
      background: #ecfdf5;
      border: 1px solid #a7f3d0;
      border-radius: 10px;
      padding: 8px 12px;
      display: flex;
      flex-wrap: wrap;
      gap: 8px 16px;
      align-items: center;
      font-size: 10px;
      margin-bottom: 12px;
    }
    .f-chip strong { color: #065f46; }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin-bottom: 14px;
    }
    .kpi-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-top: 3px solid #059669;
      border-radius: 10px;
      padding: 10px 12px;
    }
    .kpi-card.indigo { border-top-color: #4f46e5; }
    .kpi-card.amber { border-top-color: #d97706; }
    .kpi-card.blue { border-top-color: #0284c7; }
    .kpi-label { font-size: 9px; font-weight: 800; text-transform: uppercase; color: #64748b; letter-spacing: 0.05em; }
    .kpi-value { font-size: 14.5px; font-weight: 900; color: #0f172a; margin-top: 2px; font-variant-numeric: tabular-nums; }
    .kpi-sub { font-size: 9.5px; font-weight: 600; color: #475569; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; font-size: 9.5px; border: 1px solid #cbd5e1; }
    thead { display: table-header-group; }
    thead th {
      background: #0f172a;
      color: #ffffff;
      padding: 8px 6px;
      font-size: 8.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      border: 1px solid #334155;
      text-align: left;
    }
    tbody td {
      padding: 6px;
      border: 1px solid #e2e8f0;
      vertical-align: top;
      color: #1e293b;
    }
    tbody tr:nth-child(even) { background: #f8fafc; }
    tbody tr { page-break-inside: avoid; break-inside: avoid; }
    .cell-main { font-weight: 700; color: #0f172a; }
    .cell-sub { font-size: 8.5px; color: #475569; margin-top: 1px; line-height: 1.3; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-weight: 800; }
    .num { text-align: right; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-weight: 800; white-space: nowrap; }
    .center { text-align: center; }
    .badge {
      display: inline-block;
      padding: 2px 6px;
      border-radius: 999px;
      font-size: 8px;
      font-weight: 800;
      border: 1px solid transparent;
      white-space: nowrap;
    }
    .b-green { background: #dcfce7; color: #166534; border-color: #86efac; }
    .b-indigo { background: #e0e7ff; color: #3730a3; border-color: #a5b4fc; }
    .b-amber { background: #fef3c7; color: #92400e; border-color: #fcd34d; }
    .b-rose { background: #ffe4e6; color: #9f1239; border-color: #fda4af; }
    .b-orange { background: #ffedd5; color: #9a3412; border-color: #fdba74; }
    tfoot td {
      background: #d1fae5;
      color: #064e3b;
      font-weight: 900;
      font-size: 10.5px;
      padding: 9px 7px;
      border-top: 2px solid #059669;
      border-bottom: 3px double #064e3b;
      border-left: 1px solid #6ee7b7;
      border-right: 1px solid #6ee7b7;
    }
    .footer-totals-panel {
      margin-top: 14px;
      border: 1.5px solid #059669;
      border-radius: 12px;
      background: linear-gradient(135deg, #ecfdf5 0%, #f8fafc 100%);
      padding: 12px 16px;
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 10px;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .ft-item-lbl { font-size: 8.5px; font-weight: 800; text-transform: uppercase; color: #065f46; }
    .ft-item-val { font-size: 13px; font-weight: 900; color: #0f172a; margin-top: 2px; font-variant-numeric: tabular-nums; }
    .signatures {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 24px;
      margin-top: 22px;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .sig-box { border-top: 1px dashed #94a3b8; padding-top: 6px; font-size: 9.5px; font-weight: 600; color: #475569; text-align: center; }
    .doc-foot { margin-top: 12px; text-align: center; font-size: 8.5px; color: #64748b; }
    @media print {
      body { background: #ffffff; padding: 0; }
      .toolbar { display: none !important; }
      .a4-sheet { max-width: 100%; border-radius: 0; padding: 0; box-shadow: none; }
      .hero-banner, .kpi-card, .filters-bar, thead th, tbody tr:nth-child(even), tfoot td, .footer-totals-panel, .badge {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div class="toolbar-left">ALPHA ENERGY · A4 M-PESA C2B AUDIT &amp; RECONCILIATION REPORT (${stats.totalCount} ROWS)</div>
    <div class="toolbar-actions">
      <button class="btn btn-slate" onclick="setA4Orientation('landscape')">A4 Landscape</button>
      <button class="btn btn-slate" onclick="setA4Orientation('portrait')">A4 Portrait</button>
      <button class="btn btn-emerald" onclick="window.print()">Print A4 / Save as PDF</button>
    </div>
  </div>

  <div class="a4-sheet">
    <div class="hero-banner">
      <div>
        <div class="brand">ALPHA ENERGY LIMITED</div>
        <div class="subtitle">Manager M-Pesa C2B Till, Split Allocation &amp; Station Reconciliation Audit</div>
      </div>
      <div class="hero-right">
        <div><strong>Format:</strong> Official A4 Financial Statement</div>
        <div><strong>Generated:</strong> ${escapeHtml(generatedEat)} EAT</div>
        <div><strong>Rows Included:</strong> ${stats.totalCount.toLocaleString()} callbacks</div>
      </div>
    </div>

    <div class="filters-bar">
      ${filterChips
        .map((c) => `<span class="f-chip"><strong>${escapeHtml(c.label)}:</strong> ${escapeHtml(c.value)}</span>`)
        .join("")}
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Gross C2B Volume</div>
        <div class="kpi-value">${escapeHtml(formatKes(stats.totalKes))}</div>
        <div class="kpi-sub">${stats.totalCount.toLocaleString()} callbacks · ${stats.totalLiters.toFixed(2)} L</div>
      </div>
      <div class="kpi-card indigo">
        <div class="kpi-label">Linked &amp; Reconciled</div>
        <div class="kpi-value">${escapeHtml(formatKes(stats.linkedKes))}</div>
        <div class="kpi-sub">${stats.linkedCount} linked (${stats.linkRatePct}%) · ${stats.splitCount} split txns</div>
      </div>
      <div class="kpi-card amber">
        <div class="kpi-label">Unlinked Queue</div>
        <div class="kpi-value">${escapeHtml(formatKes(stats.unlinkedKes))}</div>
        <div class="kpi-sub">${stats.unlinkedCount} awaiting (${stats.creditorPendingCount} creditors)</div>
      </div>
      <div class="kpi-card blue">
        <div class="kpi-label">Creditor Settlements</div>
        <div class="kpi-value">${escapeHtml(formatKes(stats.creditorSettledKes))}</div>
        <div class="kpi-sub">${stats.creditorSettledCount} web creditor debt receipts</div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th class="center">#</th>
          <th>M-Pesa Receipt</th>
          <th>Customer &amp; Phone</th>
          <th>Station &amp; Till</th>
          <th>Pump &amp; Fuel</th>
          <th class="num">Liters</th>
          <th>Attendant(s)</th>
          <th>POS Ticket</th>
          <th>EAT Time</th>
          <th class="center">Status</th>
          <th class="num">Amount (KES)</th>
        </tr>
      </thead>
      <tbody>
        ${
          rows.length === 0
            ? `<tr><td colspan="11" class="center" style="padding:24px;color:#64748b;font-weight:700;">No C2B callbacks match active filters.</td></tr>`
            : rows
                .map(
                  (r, idx) => `
          <tr>
            <td class="center mono">${idx + 1}</td>
            <td class="mono" style="color:${r.isLinked ? "#047857" : "#0f172a"};">${escapeHtml(r.receipt)}</td>
            <td>
              <div class="cell-main">${escapeHtml(r.customerName)}</div>
              <div class="cell-sub mono">${escapeHtml(r.phoneDisplay)}</div>
              ${
                r.matchedCreditor
                  ? `<div class="cell-sub" style="color:#92400e;font-weight:700;">Creditor: ${escapeHtml(
                      r.matchedCreditor.customer_name
                    )}</div>`
                  : ""
              }
            </td>
            <td>
              <div class="cell-main">${escapeHtml(r.stationName)}</div>
              ${r.tillNumber ? `<div class="cell-sub mono">Till ${escapeHtml(r.tillNumber)}</div>` : ""}
            </td>
            <td>${pumpCellHtml(r)}</td>
            <td class="num">${Number(r.litersSold || 0).toFixed(2)} L</td>
            <td>${attendantCellHtml(r)}</td>
            <td class="mono" style="font-size:8.5px;">${escapeHtml(getRowPosReceiptText(r)).replace(/\n/g, "<br/>")}</td>
            <td class="cell-sub">${escapeHtml(formatEatDateTime(r.eventIso))}</td>
            <td class="center">${statusBadgeHtml(r)}</td>
            <td class="num">${escapeHtml(formatKes(r.amountKes))}</td>
          </tr>`
                )
                .join("")
        }
      </tbody>
      <tfoot>
        <tr>
          <td colspan="5">GRAND FOOTER TOTALS (${stats.totalCount.toLocaleString()} TRANSACTIONS)</td>
          <td class="num">${stats.totalLiters.toFixed(2)} L</td>
          <td colspan="3">Linked: ${escapeHtml(formatKes(stats.linkedKes))} &nbsp;|&nbsp; Unlinked: ${escapeHtml(
            formatKes(stats.unlinkedKes)
          )}</td>
          <td class="center">${stats.linkRatePct}% Linked</td>
          <td class="num">${escapeHtml(formatKes(stats.totalKes))}</td>
        </tr>
      </tfoot>
    </table>

    <div class="footer-totals-panel" style="grid-template-columns: repeat(6, 1fr);">
      <div>
        <div class="ft-item-lbl">Total Callbacks</div>
        <div class="ft-item-val">${stats.totalCount.toLocaleString()}</div>
      </div>
      <div>
        <div class="ft-item-lbl">Day Shift (${stats.dayCount})</div>
        <div class="ft-item-val" style="color:#b45309;">${escapeHtml(formatKes(stats.dayKes))}</div>
      </div>
      <div>
        <div class="ft-item-lbl">Night Shift (${stats.nightCount})</div>
        <div class="ft-item-val" style="color:#4338ca;">${escapeHtml(formatKes(stats.nightKes))}</div>
      </div>
      <div>
        <div class="ft-item-lbl">Linked Revenue</div>
        <div class="ft-item-val" style="color:#047857;">${escapeHtml(formatKes(stats.linkedKes))}</div>
      </div>
      <div>
        <div class="ft-item-lbl">Unlinked Pending</div>
        <div class="ft-item-val" style="color:#c2410c;">${escapeHtml(formatKes(stats.unlinkedKes))}</div>
      </div>
      <div>
        <div class="ft-item-lbl">Net Gross Total</div>
        <div class="ft-item-val" style="color:#064e3b;">${escapeHtml(formatKes(stats.totalKes))}</div>
      </div>
    </div>

    <div class="signatures">
      <div class="sig-box">Prepared By (Supervisor / Cashier)</div>
      <div class="sig-box">Verified By (Station Manager)</div>
      <div class="sig-box">Approved By (Finance / Director)</div>
    </div>

    <div class="doc-foot">
      Alpha Energy Limited · Confidential A4 C2B Reconciliation Statement · Printed ${escapeHtml(generatedEat)} EAT
    </div>
  </div>

  <script>
    function setA4Orientation(orient) {
      var styleEl = document.getElementById('a4-page-style');
      if (styleEl) {
        styleEl.textContent = styleEl.textContent.replace(/size:\s*A4\s+(landscape|portrait)/, 'size: A4 ' + orient);
      }
      var sheet = document.querySelector('.a4-sheet');
      if (sheet) {
        sheet.style.maxWidth = orient === 'portrait' ? '790px' : '1120px';
      }
    }
    ${
      autoTriggerPrint
        ? "window.onload = function() { setTimeout(function() { window.print(); }, 250); };"
        : ""
    }
  </script>
</body>
</html>`

  printWindow.document.open()
  printWindow.document.write(html)
  printWindow.document.close()
  return true
}
