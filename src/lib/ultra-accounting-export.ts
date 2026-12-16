import ExcelJS from "exceljs"
import type { UltraFinancialPack } from "./ultra-accounting-engine"

const KES_FORMAT = "#,##0.00"

function fmtKes(n: number): string {
  return `KES ${Number(n || 0).toLocaleString("en-KE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

function fmtNum(n: number, decimals = 2): string {
  return Number(n || 0).toLocaleString("en-KE", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
}

function escapeHtml(val: unknown): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

function eatTimestamp(): string {
  return new Date().toLocaleString("en-KE", {
    timeZone: "Africa/Nairobi",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  })
}

interface SheetConfig {
  wb: ExcelJS.Workbook
  sheetName: string
  title: string
  subtitle: string
  headers: string[]
  rows: Array<Array<string | number>>
  totalsRow?: Array<string | number | null>
  moneyCols?: number[] // 1-based column indexes
  intCols?: number[]
  percentCols?: number[]
  landscape?: boolean
  statusCol?: number
}

function addStyledWorksheet(cfg: SheetConfig): ExcelJS.Worksheet {
  const {
    wb,
    sheetName,
    title,
    subtitle,
    headers,
    rows,
    totalsRow,
    moneyCols = [],
    intCols = [],
    percentCols = [],
    landscape = true,
    statusCol,
  } = cfg

  const safeName = sheetName.replace(/[\\/?*[\]:]/g, " ").slice(0, 31)
  const ws = wb.addWorksheet(safeName, {
    views: [{ state: "frozen", ySplit: 4 }],
    pageSetup: {
      paperSize: 9, // A4
      orientation: landscape ? "landscape" : "portrait",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.35, right: 0.35, top: 0.45, bottom: 0.55, header: 0.25, footer: 0.25 },
    },
  })

  const colCount = headers.length
  const lastCol = ws.getColumn(colCount).letter

  // Row 1: Navy Title Banner
  ws.mergeCells(`A1:${lastCol}1`)
  const r1 = ws.getRow(1)
  r1.getCell(1).value = title
  r1.getCell(1).font = { name: "Calibri", size: 14, bold: true, color: { argb: "FFFFFFFF" } }
  r1.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0A224E" } }
  r1.getCell(1).alignment = { vertical: "middle", horizontal: "left", indent: 1 }
  r1.height = 30

  // Row 2: Subtitle / Scope Strip
  ws.mergeCells(`A2:${lastCol}2`)
  const r2 = ws.getRow(2)
  r2.getCell(1).value = subtitle
  r2.getCell(1).font = { name: "Calibri", size: 9.5, italic: true, color: { argb: "FF1E293B" } }
  r2.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFF6FF" } }
  r2.getCell(1).alignment = { vertical: "middle", horizontal: "left", indent: 1 }
  r2.height = 20

  // Row 3: Spacer
  ws.getRow(3).height = 7

  // Row 4: Table Column Headers
  const headerRowIdx = 4
  const hRow = ws.getRow(headerRowIdx)
  hRow.height = 27
  headers.forEach((h, idx) => {
    const cell = hRow.getCell(idx + 1)
    cell.value = h
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } }
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } }
    cell.border = {
      top: { style: "thin", color: { argb: "FF1E293B" } },
      bottom: { style: "medium", color: { argb: "FF10B981" } },
      left: { style: "thin", color: { argb: "FF1E293B" } },
      right: { style: "thin", color: { argb: "FF1E293B" } },
    }
    const isRight = moneyCols.includes(idx + 1) || intCols.includes(idx + 1) || percentCols.includes(idx + 1)
    cell.alignment = { vertical: "middle", horizontal: isRight ? "right" : "left", wrapText: true }
  })

  // Auto-filter on headers
  ws.autoFilter = `A${headerRowIdx}:${lastCol}${headerRowIdx}`

  // Track max lengths for intelligent column sizing
  const colWidths = headers.map((h) => Math.max(10, String(h).length + 4))

  // Data Rows
  rows.forEach((rowArr, rIdx) => {
    const row = ws.addRow(rowArr)
    let maxLines = 1
    const isOdd = rIdx % 2 === 1

    rowArr.forEach((val, cIdx) => {
      const colNo = cIdx + 1
      const cell = row.getCell(colNo)
      const isMoney = moneyCols.includes(colNo)
      const isInt = intCols.includes(colNo)
      const isPct = percentCols.includes(colNo)

      if (isMoney && typeof val === "number") {
        cell.numFmt = KES_FORMAT
        cell.alignment = { vertical: "middle", horizontal: "right" }
        cell.font = {
          name: "Calibri",
          size: 10,
          bold: val < 0,
          color: { argb: val < 0 ? "FFB91C1C" : "FF0F172A" },
        }
      } else if (isInt && typeof val === "number") {
        cell.numFmt = "#,##0"
        cell.alignment = { vertical: "middle", horizontal: "right" }
        cell.font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } }
      } else if (isPct && typeof val === "number") {
        cell.numFmt = '0.0"%"'
        cell.alignment = { vertical: "middle", horizontal: "right" }
        cell.font = { name: "Calibri", size: 10, color: { argb: "FF1D4ED8" } }
      } else {
        cell.alignment = { vertical: "middle", horizontal: "left", wrapText: true }
        cell.font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } }
      }

      if (statusCol && colNo === statusCol) {
        const str = String(val || "").toUpperCase()
        if (str.includes("BALANCED") || str.includes("SYNCED") || str.includes("PAID") || str.includes("LINKED") || str.includes("CLEARED")) {
          cell.font = { name: "Calibri", size: 9.5, bold: true, color: { argb: "FF047857" } }
        } else if (str.includes("UNBALANCED") || str.includes("OVER") || str.includes("UNLINKED") || str.includes("PENDING")) {
          cell.font = { name: "Calibri", size: 9.5, bold: true, color: { argb: "FFB45309" } }
        } else if (str.includes("NOT_PROVISIONED") || str.includes("EMPTY") || str.includes("DEFICIT") || str.includes("LOSS")) {
          cell.font = { name: "Calibri", size: 9.5, bold: true, color: { argb: "FFBE123C" } }
        }
      }

      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: isOdd ? "FFF8FAFC" : "FFFFFFFF" },
      }
      cell.border = {
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
        left: { style: "thin", color: { argb: "FFF1F5F9" } },
        right: { style: "thin", color: { argb: "FFF1F5F9" } },
      }

      const strLen = isMoney ? fmtNum(Number(val || 0)).length + 3 : String(val ?? "").length
      if (strLen + 3 > colWidths[cIdx]) colWidths[cIdx] = Math.min(48, strLen + 3)
      const wrapped = Math.ceil(String(val ?? "").length / Math.max(12, colWidths[cIdx] - 2))
      if (wrapped > maxLines) maxLines = wrapped
    })
    row.height = Math.max(20, Math.min(54, maxLines * 14 + 6))
  })

  // Footer Totals Row
  if (totalsRow && totalsRow.length > 0) {
    const fRow = ws.addRow(totalsRow)
    fRow.height = 25
    totalsRow.forEach((val, cIdx) => {
      const colNo = cIdx + 1
      const cell = fRow.getCell(colNo)
      const isMoney = moneyCols.includes(colNo)
      const isInt = intCols.includes(colNo)
      const isPct = percentCols.includes(colNo)
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0A224E" } }
      cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } }
      cell.border = {
        top: { style: "medium", color: { argb: "FF10B981" } },
        bottom: { style: "double", color: { argb: "FF0A224E" } },
      }
      if (isMoney && typeof val === "number") {
        cell.numFmt = KES_FORMAT
        cell.alignment = { vertical: "middle", horizontal: "right" }
      } else if (isInt && typeof val === "number") {
        cell.numFmt = "#,##0"
        cell.alignment = { vertical: "middle", horizontal: "right" }
      } else if (isPct && typeof val === "number") {
        cell.numFmt = '0.0"%"'
        cell.alignment = { vertical: "middle", horizontal: "right" }
      } else {
        cell.alignment = { vertical: "middle", horizontal: "left" }
      }
    })
  }

  colWidths.forEach((w, idx) => {
    ws.getColumn(idx + 1).width = Math.min(48, Math.max(11, w))
  })

  return ws
}

// ==================== 1. 10-SHEET ULTRA WORKBOOK (.XLSX) ====================

export async function exportUltraFinancialWorkbookExcel(pack: UltraFinancialPack): Promise<void> {
  const wb = new ExcelJS.Workbook()
  wb.creator = "Alpha Energy Kenya — Enterprise ERP"
  wb.created = new Date()

  const scopeMeta = `Schema: ${pack.schemaName.toUpperCase()} | Period: ${pack.dateFrom} to ${pack.dateTo} | Branch: ${pack.stationScopeLabel} | Shift: ${pack.shiftScopeLabel} | Generated: ${eatTimestamp()} EAT`

  // 1. Executive Summary & 22-Table Coverage Audit
  addStyledWorksheet({
    wb,
    sheetName: "1 Executive & All 22 DB Tables",
    title: "ALPHA ENERGY KENYA — EXECUTIVE FINANCIAL AUDIT & 22-TABLE DATABASE SYNC",
    subtitle: scopeMeta,
    headers: ["Database Table", "Domain", "Rows Total", "Rows In Period", "Sync Status", "Period Financial Impact (KES)", "Accounting Role"],
    rows: [
      ...pack.tableCoverage.map((t) => [
        t.table,
        t.domain,
        t.rowsTotal,
        t.rowsInPeriod,
        t.status.toUpperCase(),
        t.financialImpactKes,
        t.roleInReports,
      ]),
    ],
    totalsRow: [
      "EXECUTIVE KPI SUMMARY",
      `Gross Rev: ${fmtKes(pack.kpis.grossRevenue)}`,
      pack.tableCoverage.reduce((s, t) => s + t.rowsTotal, 0),
      pack.tableCoverage.reduce((s, t) => s + t.rowsInPeriod, 0),
      pack.kpis.isTrialBalanced ? "TRIAL BALANCED" : "CHECK TB",
      pack.kpis.netProfit,
      `Assets: ${fmtKes(pack.kpis.totalAssets)} | Net Margin: ${pack.kpis.netMarginPct.toFixed(1)}%`,
    ],
    intCols: [3, 4],
    moneyCols: [6],
    statusCol: 5,
  })

  // 2. Profit & Loss Statement (IFRS)
  const pnlRows: Array<Array<string | number>> = [
    ["SECTION A", "REVENUE STREAMS", "", 0, 0],
    ...pack.pnl.revenueLines.map((r) => [r.code, r.label, r.subLabel || "Revenue", r.amount, r.shareOfRevenuePct]),
    ["SUBTOTAL", "TOTAL GROSS REVENUE", "Fuel + Lubes + LPG + Other", pack.kpis.grossRevenue, 100],
    ["SECTION B", "LESS: COST OF GOODS SOLD (COGS)", "", 0, 0],
    ...pack.pnl.cogsLines.map((c) => [c.code, c.label, c.subLabel || "COGS", -c.amount, c.shareOfRevenuePct]),
    ["GROSS", "GROSS PROFIT & GROSS MARGIN %", "Revenue minus Direct COGS", pack.kpis.grossProfit, pack.kpis.grossMarginPct],
    ["SECTION C", "LESS: OPERATING EXPENSES & PAYROLL", "", 0, 0],
    ...pack.pnl.expenseLines.map((e) => [e.code, e.label, e.subLabel || "OpEx", -e.amount, e.shareOfRevenuePct]),
    ["SUBTOTAL", "TOTAL OPERATING OVERHEADS", "Shifts + Bills + Vouchers + Payroll", -pack.kpis.totalOperatingExpenses, pack.kpis.grossRevenue > 0 ? Number(((pack.kpis.totalOperatingExpenses / pack.kpis.grossRevenue) * 100).toFixed(1)) : 0],
    ["EBITDA", "OPERATING PROFIT BEFORE TAX (EBITDA)", "Net Operating Margin", pack.kpis.netProfit, pack.kpis.netMarginPct],
    ["TAX MEMO", "Est. Corporate Tax Provision (30%)", "KRA Income Tax Est.", -pack.kpis.estCorporateTaxReserve, 0],
  ]

  addStyledWorksheet({
    wb,
    sheetName: "2 Profit & Loss (IFRS)",
    title: "STATEMENT OF PROFIT OR LOSS (INCOME STATEMENT) — IFRS FORECOURT",
    subtitle: scopeMeta,
    headers: ["Acct Code", "Line Item", "Volume / Statutory Basis", "Amount (KES)", "% of Revenue"],
    rows: pnlRows,
    totalsRow: ["NET PAT", "NET PROFIT / (LOSS) AFTER TAX RESERVE", pack.kpis.netProfit >= 0 ? "NET SURPLUS" : "NET DEFICIT", pack.kpis.netProfitAfterTax, pack.kpis.netMarginPct],
    moneyCols: [4],
    percentCols: [5],
  })

  // 3. Trial Balance
  addStyledWorksheet({
    wb,
    sheetName: "3 Trial Balance",
    title: "DOUBLE-ENTRY TRIAL BALANCE (CHART OF ACCOUNTS 1010–6200)",
    subtitle: scopeMeta,
    headers: ["Code", "Account Name", "Class", "Sub-Group", "Total Dr Moves (KES)", "Total Cr Moves (KES)", "Net Debit Bal (KES)", "Net Credit Bal (KES)", "Entries", "Audit / KRA Note"],
    rows: pack.trialBalance.map((t) => [
      t.code,
      t.name,
      t.accountClass,
      t.subGroup,
      t.totalDebit,
      t.totalCredit,
      t.debitBalance,
      t.creditBalance,
      t.txCount,
      t.kraNote || "BALANCED",
    ]),
    totalsRow: [
      "TOTAL",
      pack.kpis.isTrialBalanced ? "DOUBLE-ENTRY VERIFIED (DR === CR)" : "VARIANCE DETECTED",
      "",
      "",
      pack.trialBalance.reduce((s, t) => s + t.totalDebit, 0),
      pack.trialBalance.reduce((s, t) => s + t.totalCredit, 0),
      pack.kpis.trialBalanceTotalDr,
      pack.kpis.trialBalanceTotalCr,
      pack.trialBalance.reduce((s, t) => s + t.txCount, 0),
      `Diff: ${fmtKes(pack.kpis.trialBalanceDiff)}`,
    ],
    moneyCols: [5, 6, 7, 8],
    intCols: [9],
    statusCol: 10,
  })

  // 4. Balance Sheet
  const bsRows: Array<Array<string | number>> = [
    ["ASSETS", "CURRENT ASSETS", "", 0, ""],
    ...pack.balanceSheet.currentAssets.map((a) => [a.code, a.name, a.subGroup, a.amount, a.note || "Asset"]),
    ["TOTAL A", "TOTAL ASSETS", "Liquid + Receivables + Inventory", pack.kpis.totalAssets, ""],
    ["LIABILITIES", "CURRENT & STATUTORY LIABILITIES", "", 0, ""],
    ...pack.balanceSheet.currentLiabilities.map((l) => [l.code, l.name, l.subGroup, l.amount, l.note || "Liability"]),
    ["SUBTOTAL L", "TOTAL LIABILITIES", "Trade, Payroll & KRA Payables", pack.kpis.totalLiabilities, ""],
    ["EQUITY", "SHAREHOLDERS EQUITY & RETAINED EARNINGS", "", 0, ""],
    ...pack.balanceSheet.equityLines.map((eq) => [eq.code, eq.name, eq.subGroup, eq.amount, "Equity"]),
    ["SUBTOTAL E", "TOTAL SHAREHOLDERS EQUITY", "Capital + Period Profit", pack.kpis.totalEquity, ""],
  ]

  addStyledWorksheet({
    wb,
    sheetName: "4 Balance Sheet",
    title: "STATEMENT OF FINANCIAL POSITION (BALANCE SHEET)",
    subtitle: scopeMeta,
    headers: ["Acct Code", "Balance Sheet Account", "Category", "Closing Balance (KES)", "Notes"],
    rows: bsRows,
    totalsRow: [
      "CHECK",
      "TOTAL LIABILITIES + EQUITY (Accounting Equation Identity)",
      pack.kpis.isBalanceSheetBalanced ? "ASSETS == L + E (BALANCED)" : "DIFF DETECTED",
      pack.kpis.totalLiabilities + pack.kpis.totalEquity,
      `Diff: ${fmtKes(pack.kpis.balanceSheetDiff)}`,
    ],
    moneyCols: [4],
    statusCol: 3,
  })

  // 5. 3-Column Cash & M-Pesa CashBook
  const cbRows = pack.cashBook.slice(-4000)
  addStyledWorksheet({
    wb,
    sheetName: "5 Cash & M-Pesa CashBook",
    title: "3-COLUMN TREASURY CASH BOOK (CASH DRAWER · M-PESA TILL · BANK)",
    subtitle: scopeMeta,
    headers: ["Date", "Time", "Ref / Receipt", "Source Table", "Category", "Description", "Channel", "Branch", "Cash In", "Cash Out", "M-Pesa In", "M-Pesa Out", "Bank In", "Bank Out", "Running Cash", "Running M-Pesa", "Total Treasury"],
    rows: cbRows.map((c) => [
      c.eatDate,
      c.eatTime,
      c.ref,
      c.sourceTable,
      c.category,
      c.description,
      c.channel,
      c.stationName,
      c.cashIn,
      c.cashOut,
      c.mpesaIn,
      c.mpesaOut,
      c.bankIn,
      c.bankOut,
      c.runningCash,
      c.runningMpesa,
      c.runningTotalTreasury,
    ]),
    totalsRow: [
      "TOTALS",
      "",
      `${cbRows.length} entries`,
      "",
      "",
      "TREASURY CLOSING TOTALS",
      "",
      "",
      cbRows.reduce((s, r) => s + r.cashIn, 0),
      cbRows.reduce((s, r) => s + r.cashOut, 0),
      cbRows.reduce((s, r) => s + r.mpesaIn, 0),
      cbRows.reduce((s, r) => s + r.mpesaOut, 0),
      cbRows.reduce((s, r) => s + r.bankIn, 0),
      cbRows.reduce((s, r) => s + r.bankOut, 0),
      pack.kpis.cashInDrawer,
      pack.kpis.mpesaTillFloat,
      pack.kpis.totalLiquidTreasury,
    ],
    moneyCols: [9, 10, 11, 12, 13, 14, 15, 16, 17],
  })

  // 6. General Ledger Journals
  const jSlice = pack.journals.slice(0, 5000)
  addStyledWorksheet({
    wb,
    sheetName: "6 General Ledger Journals",
    title: `GENERAL LEDGER DOUBLE-ENTRY JOURNAL POSTINGS (${jSlice.length} OF ${pack.journals.length})`,
    subtitle: scopeMeta,
    headers: ["Date", "Time", "Ref", "Source Table", "Acct Code", "Account Name", "Class", "Description", "Station", "Attendant / Party", "Debit (KES)", "Credit (KES)"],
    rows: jSlice.map((j) => [
      j.eatDate,
      j.eatTime,
      j.ref,
      j.sourceTable,
      j.accountCode,
      j.accountName,
      j.accountClass,
      j.description,
      j.stationName,
      j.attendantName,
      j.debit,
      j.credit,
    ]),
    totalsRow: [
      "TOTALS",
      "",
      `${jSlice.length} lines`,
      "",
      "",
      "DOUBLE-ENTRY JOURNAL CHECK",
      "",
      "",
      "",
      "",
      jSlice.reduce((s, j) => s + j.debit, 0),
      jSlice.reduce((s, j) => s + j.credit, 0),
    ],
    moneyCols: [11, 12],
  })

  // 7. Station Scorecard & Product P&L
  addStyledWorksheet({
    wb,
    sheetName: "7 Station & Product P&L",
    title: "BRANCH PROFITABILITY SCORECARD & PRODUCT DIVISION MARGINS",
    subtitle: scopeMeta,
    headers: ["Station Code", "Station Name", "M-Pesa Till", "Fuel Rev (KES)", "Fuel Litres", "Lubes Rev (KES)", "LPG Rev (KES)", "Total Rev (KES)", "COGS (KES)", "Gross Profit", "Expenses (KES)", "Net Profit", "Net Margin %", "Unlinked C2B (KES)"],
    rows: [
      ...pack.stations.map((st) => [
        st.stationCode,
        st.stationName,
        st.mpesaTill,
        st.fuelRevenue,
        st.fuelLiters,
        st.lubesRevenue,
        st.gasRevenue,
        st.totalRevenue,
        st.totalCogs,
        st.grossProfit,
        st.shiftExpenses + st.opExpenses,
        st.netProfit,
        st.marginPct,
        st.c2bUnlinkedKes,
      ]),
    ],
    totalsRow: [
      "ALL",
      `${pack.stations.length} STATIONS`,
      "",
      pack.stations.reduce((s, x) => s + x.fuelRevenue, 0),
      pack.stations.reduce((s, x) => s + x.fuelLiters, 0),
      pack.stations.reduce((s, x) => s + x.lubesRevenue, 0),
      pack.stations.reduce((s, x) => s + x.gasRevenue, 0),
      pack.stations.reduce((s, x) => s + x.totalRevenue, 0),
      pack.stations.reduce((s, x) => s + x.totalCogs, 0),
      pack.stations.reduce((s, x) => s + x.grossProfit, 0),
      pack.stations.reduce((s, x) => s + x.shiftExpenses + x.opExpenses, 0),
      pack.stations.reduce((s, x) => s + x.netProfit, 0),
      pack.kpis.netMarginPct,
      pack.stations.reduce((s, x) => s + x.c2bUnlinkedKes, 0),
    ],
    moneyCols: [4, 6, 7, 8, 9, 10, 11, 12, 14],
    intCols: [5],
    percentCols: [13],
  })

  // 8. Tank Dips, Refills, Lubes & LPG Inventory
  addStyledWorksheet({
    wb,
    sheetName: "8 Tank Dips Lubes & LPG",
    title: "UNDERGROUND TANK WET-STOCK DIPS, LUBRICANTS & LPG CYLINDER ASSET VALUATION",
    subtitle: scopeMeta,
    headers: ["Station / Kind", "Product / Fuel Grade", "Code", "Buy Cost (KES)", "Sell Price (KES)", "Book / On-Hand Qty", "Dip / Empty Qty", "Variance (L)", "Asset Cost Value (KES)", "Period Revenue (KES)", "Cost Basis"],
    rows: [
      ...pack.tankDips.map((d) => [
        d.stationName,
        `${d.fuelName} (Tank Fuel)`,
        d.fuelCode,
        d.wacCostPerL,
        d.retailPricePerL,
        d.bookStockLiters,
        d.latestDipLiters ?? d.bookStockLiters,
        d.varianceLiters,
        d.physicalAssetValueKes,
        0,
        d.costSource,
      ]),
      ...pack.inventorySkus.map((sku) => [
        sku.kind,
        sku.name,
        sku.code,
        sku.unitPriceBuy,
        sku.unitPriceSell,
        sku.stockQty,
        sku.emptyCylinders,
        0,
        sku.assetCostValue,
        sku.periodRevenue,
        sku.category,
      ]),
    ],
    totalsRow: [
      "TOTAL STOCK",
      `${pack.tankDips.length} Tanks + ${pack.inventorySkus.length} SKUs`,
      "",
      "",
      "",
      "",
      "",
      pack.tankDips.reduce((s, x) => s + x.varianceLiters, 0),
      pack.kpis.totalInventoryAsset,
      pack.inventorySkus.reduce((s, x) => s + x.periodRevenue, 0),
      "Closing Asset Value on Balance Sheet",
    ],
    moneyCols: [4, 5, 9, 10],
    intCols: [6, 7, 8],
  })

  // 9. Debtors & Credit Control
  addStyledWorksheet({
    wb,
    sheetName: "9 Debtors & Credit",
    title: "ACCOUNTS RECEIVABLE — CORPORATE & FLEET DEBTORS CONTROL LEDGER",
    subtitle: scopeMeta,
    headers: ["Customer ID", "Customer Name", "Phone", "Credit Limit (KES)", "Period Credit Invoices", "Period Settlements", "Outstanding Balance (KES)", "Limit Utilization %", "Status"],
    rows: pack.debtors.map((d) => [
      d.customerId,
      d.customerName,
      d.phone,
      d.creditLimit,
      d.periodCreditSales,
      d.periodSettlements,
      d.storedOutstanding,
      d.utilizationPct,
      d.status,
    ]),
    totalsRow: [
      "",
      `${pack.debtors.length} CREDIT CUSTOMERS`,
      "",
      pack.debtors.reduce((s, x) => s + x.creditLimit, 0),
      pack.debtors.reduce((s, x) => s + x.periodCreditSales, 0),
      pack.debtors.reduce((s, x) => s + x.periodSettlements, 0),
      pack.debtors.reduce((s, x) => s + x.storedOutstanding, 0),
      0,
      "AR LEDGER",
    ],
    intCols: [1],
    moneyCols: [4, 5, 6, 7],
    percentCols: [8],
    statusCol: 9,
  })

  // 10. Kenya Payroll & KRA Statutory
  addStyledWorksheet({
    wb,
    sheetName: "10 Payroll & KRA Statutory",
    title: "KENYA STATUTORY PAYROLL REGISTER (PAYE · SHIF/NHIF · NSSF · HOUSING LEVY · ADVANCES)",
    subtitle: scopeMeta,
    headers: ["Code", "Employee Name", "Pay Period", "Basic (KES)", "Overtime+Allow", "Gross Salary", "PAYE Tax", "SHIF/NHIF", "NSSF", "Housing Levy", "Adv. Deduct", "Net Salary (KES)", "Method", "Status"],
    rows: pack.payrollRows.map((p) => [
      p.payrollCode,
      p.employeeName,
      p.payPeriod,
      p.basicSalary,
      p.overtimePay + p.allowances + p.bonuses,
      p.grossSalary,
      p.paye,
      p.shifNhif,
      p.nssf,
      p.housingLevy,
      p.advanceDeduction,
      p.netSalary,
      p.paymentMethod,
      p.paymentStatus,
    ]),
    totalsRow: [
      "TOTAL",
      `${pack.payrollRows.length} PAYSLIPS`,
      "",
      pack.payrollRows.reduce((s, x) => s + x.basicSalary, 0),
      pack.payrollRows.reduce((s, x) => s + x.overtimePay + x.allowances + x.bonuses, 0),
      pack.payrollRows.reduce((s, x) => s + x.grossSalary, 0),
      pack.payrollRows.reduce((s, x) => s + x.paye, 0),
      pack.payrollRows.reduce((s, x) => s + x.shifNhif, 0),
      pack.payrollRows.reduce((s, x) => s + x.nssf, 0),
      pack.payrollRows.reduce((s, x) => s + x.housingLevy, 0),
      pack.payrollRows.reduce((s, x) => s + x.advanceDeduction, 0),
      pack.payrollRows.reduce((s, x) => s + x.netSalary, 0),
      "",
      `Statutory: ${fmtKes(pack.kpis.kraStatutoryTotal)}`,
    ],
    moneyCols: [4, 5, 6, 7, 8, 9, 10, 11, 12],
    statusCol: 14,
  })

  // Download file
  const buffer = await wb.xlsx.writeBuffer()
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = `alpha-energy-financial-audit-${pack.schemaName}-${pack.dateFrom}-to-${pack.dateTo}.xlsx`
  a.click()
  URL.revokeObjectURL(url)
}

// ==================== 2. ULTRA A4 BOARD PACK & STATEMENT PDF / PRINT ====================

export type PrintPackSection = "all" | "pnl" | "trial" | "balance" | "cashbook" | "ledger" | "operations"

function renderA4Header(pack: UltraFinancialPack, heading: string, subheading: string): string {
  const tillSummary =
    pack.stationTillInfo.length > 0
      ? pack.stationTillInfo.map((t) => `${t.stationName}: Till ${t.tillNumber}`).join(" · ")
      : `DB Schema: ${pack.schemaName}`

  return `
  <div class="a4-head">
    <div>
      <span class="brand-badge">ALPHA ENERGY KENYA · IFRS &amp; EPRA AUDIT SUITE</span>
      <h1 class="doc-title">${escapeHtml(heading)}</h1>
      <p class="doc-sub">${escapeHtml(subheading)}</p>
      <div class="chips">
        <span class="chip">DB: ${escapeHtml(pack.schemaName.toUpperCase())}</span>
        <span class="chip">Period: ${escapeHtml(pack.dateFrom)} &rarr; ${escapeHtml(pack.dateTo)}</span>
        <span class="chip">Branch: ${escapeHtml(pack.stationScopeLabel)}</span>
        <span class="chip">Shift: ${escapeHtml(pack.shiftScopeLabel)}</span>
        <span class="chip">${escapeHtml(tillSummary)}</span>
      </div>
    </div>
    <div class="meta-right">
      <div><strong>Generated:</strong> ${escapeHtml(eatTimestamp())} EAT</div>
      <div><strong>Tables Audited:</strong> ${pack.tableCoverage.filter((t) => t.status === "synced").length} / ${pack.tableCoverage.length} Active</div>
      <div><strong>Trial Balance:</strong> ${pack.kpis.isTrialBalanced ? "BALANCED (0.00 Diff)" : `Diff ${fmtKes(pack.kpis.trialBalanceDiff)}`}</div>
      <div><strong>Currency:</strong> Kenyan Shillings (KES)</div>
    </div>
  </div>`
}

function renderSignatureStrip(): string {
  return `
  <div class="sig-row">
    <div class="sig-box"><strong>Prepared By (Station Accountant):</strong><br/><br/>Name &amp; Sign: _________________________ &nbsp; Date: __________</div>
    <div class="sig-box"><strong>Verified By (Finance Manager / Director):</strong><br/><br/>Name &amp; Sign: _________________________ &nbsp; Date: __________</div>
    <div class="sig-box"><strong>External Audit / KRA Tax Review Stamp:</strong><br/><br/>Stamp &amp; Sign: _________________________ &nbsp; Date: __________</div>
  </div>`
}

export function openUltraFinancialA4Print(
  pack: UltraFinancialPack,
  section: PrintPackSection = "all"
): boolean {
  const win = window.open("", "_blank", "width=1200,height=860")
  if (!win) return false

  const k = pack.kpis
  const sectionsHtml: string[] = []

  // Executive KPI Strip (always included on first sheet)
  const kpiStrip = `
  <div class="kpi-grid">
    <div class="kpi"><div class="kl">Gross Revenue</div><div class="kv c-blue">${escapeHtml(fmtKes(k.grossRevenue))}</div><div class="ks">${fmtNum(k.fuelLitersSold, 1)} L + Lubes + LPG</div></div>
    <div class="kpi"><div class="kl">Gross Profit</div><div class="kv c-green">${escapeHtml(fmtKes(k.grossProfit))}</div><div class="ks">Gross Margin: ${k.grossMarginPct.toFixed(1)}%</div></div>
    <div class="kpi"><div class="kl">OpEx &amp; Payroll</div><div class="kv c-amber">${escapeHtml(fmtKes(k.totalOperatingExpenses))}</div><div class="ks">Statutory: ${escapeHtml(fmtKes(k.kraStatutoryTotal))}</div></div>
    <div class="kpi"><div class="kl">Net Profit (EBITDA)</div><div class="kv ${k.netProfit >= 0 ? "c-green" : "c-rose"}">${escapeHtml(fmtKes(k.netProfit))}</div><div class="ks">Net Margin: ${k.netMarginPct.toFixed(1)}%</div></div>
    <div class="kpi"><div class="kl">Total Assets</div><div class="kv c-navy">${escapeHtml(fmtKes(k.totalAssets))}</div><div class="ks">Cash+Till: ${escapeHtml(fmtKes(k.totalLiquidTreasury))}</div></div>
  </div>`

  if (section === "all" || section === "pnl") {
    sectionsHtml.push(`
    <section class="sheet">
      ${renderA4Header(pack, "Statement of Profit or Loss (Income Statement)", "Comprehensive Forecourt Revenue, COGS, Expenses, Statutory Payroll & Net Margin")}
      ${kpiStrip}
      <table>
        <thead><tr><th>Code</th><th>Income Statement Line</th><th>Basis / Volume Detail</th><th class="num">% Rev</th><th class="num">Amount (KES)</th></tr></thead>
        <tbody>
          <tr class="sec-row"><td colspan="5">PART A — OPERATING REVENUE STREAMS</td></tr>
          ${pack.pnl.revenueLines.map((r) => `<tr><td class="mono">${escapeHtml(r.code)}</td><td><strong>${escapeHtml(r.label)}</strong></td><td>${escapeHtml(r.subLabel || "—")}</td><td class="num">${r.shareOfRevenuePct.toFixed(1)}%</td><td class="num">${escapeHtml(fmtNum(r.amount))}</td></tr>`).join("")}
          <tr class="sub-row"><td colspan="3">TOTAL GROSS REVENUE</td><td class="num">100.0%</td><td class="num">${escapeHtml(fmtKes(k.grossRevenue))}</td></tr>

          <tr class="sec-row"><td colspan="5">PART B — LESS DIRECT COST OF GOODS SOLD (COGS)</td></tr>
          ${pack.pnl.cogsLines.map((c) => `<tr><td class="mono">${escapeHtml(c.code)}</td><td>${escapeHtml(c.label)}</td><td>${escapeHtml(c.subLabel || "—")}</td><td class="num">${c.shareOfRevenuePct.toFixed(1)}%</td><td class="num c-rose">(${escapeHtml(fmtNum(c.amount))})</td></tr>`).join("")}
          <tr class="sub-row"><td colspan="3">GROSS PROFIT &amp; GROSS MARGIN</td><td class="num">${k.grossMarginPct.toFixed(1)}%</td><td class="num c-green">${escapeHtml(fmtKes(k.grossProfit))}</td></tr>

          <tr class="sec-row"><td colspan="5">PART C — LESS OPERATING OVERHEADS, VOUCHERS &amp; KENYA STATUTORY PAYROLL</td></tr>
          ${pack.pnl.expenseLines.length > 0 ? pack.pnl.expenseLines.map((e) => `<tr><td class="mono">${escapeHtml(e.code)}</td><td>${escapeHtml(e.label)}</td><td>${escapeHtml(e.subLabel || "Approved Cost")}</td><td class="num">${e.shareOfRevenuePct.toFixed(1)}%</td><td class="num c-rose">(${escapeHtml(fmtNum(e.amount))})</td></tr>`).join("") : `<tr><td colspan="5" style="text-align:center;color:#64748b">No operating overhead entries posted in selected period</td></tr>`}
        </tbody>
        <tfoot>
          <tr><td colspan="3">NET OPERATING PROFIT (EBITDA) / (LOSS)</td><td class="num">${k.netMarginPct.toFixed(1)}%</td><td class="num">${escapeHtml(fmtKes(k.netProfit))}</td></tr>
        </tfoot>
      </table>
      ${renderSignatureStrip()}
    </section>`)
  }

  if (section === "all" || section === "trial") {
    sectionsHtml.push(`
    <section class="sheet">
      ${renderA4Header(pack, "General Ledger Trial Balance", "Double-Entry Account Balances Across Assets, Liabilities, Equity, Revenue, COGS & Expenses")}
      <table>
        <thead><tr><th>Code</th><th>Account Name</th><th>Class</th><th>Sub-Group</th><th class="num">Tx Count</th><th class="num">Total Dr</th><th class="num">Total Cr</th><th class="num">Closing Dr Balance</th><th class="num">Closing Cr Balance</th></tr></thead>
        <tbody>
          ${pack.trialBalance.map((t) => `<tr>
            <td class="mono">${escapeHtml(t.code)}</td>
            <td><strong>${escapeHtml(t.name)}</strong>${t.kraNote ? ` <span class="badge">${escapeHtml(t.kraNote)}</span>` : ""}</td>
            <td>${escapeHtml(t.accountClass)}</td>
            <td>${escapeHtml(t.subGroup)}</td>
            <td class="num">${t.txCount}</td>
            <td class="num">${escapeHtml(fmtNum(t.totalDebit))}</td>
            <td class="num">${escapeHtml(fmtNum(t.totalCredit))}</td>
            <td class="num c-blue">${t.debitBalance > 0 ? escapeHtml(fmtNum(t.debitBalance)) : "—"}</td>
            <td class="num c-green">${t.creditBalance > 0 ? escapeHtml(fmtNum(t.creditBalance)) : "—"}</td>
          </tr>`).join("")}
        </tbody>
        <tfoot>
          <tr>
            <td colspan="4">TRIAL BALANCE TOTALS · ${k.isTrialBalanced ? "DOUBLE-ENTRY BALANCED (DIFF = 0.00)" : `DIFF: ${fmtKes(k.trialBalanceDiff)}`}</td>
            <td class="num">${pack.trialBalance.reduce((s, x) => s + x.txCount, 0)}</td>
            <td class="num">${escapeHtml(fmtNum(pack.trialBalance.reduce((s, x) => s + x.totalDebit, 0)))}</td>
            <td class="num">${escapeHtml(fmtNum(pack.trialBalance.reduce((s, x) => s + x.totalCredit, 0)))}</td>
            <td class="num">${escapeHtml(fmtKes(k.trialBalanceTotalDr))}</td>
            <td class="num">${escapeHtml(fmtKes(k.trialBalanceTotalCr))}</td>
          </tr>
        </tfoot>
      </table>
      ${renderSignatureStrip()}
    </section>`)
  }

  if (section === "all" || section === "balance") {
    sectionsHtml.push(`
    <section class="sheet">
      ${renderA4Header(pack, "Statement of Financial Position (Balance Sheet)", "Live Cash, M-Pesa Till, Fleet Receivables, Wet-Stock Inventory, Statutory Liabilities & Shareholders Equity")}
      <div class="two-col">
        <div>
          <table>
            <thead><tr><th>Code</th><th>Assets Breakdown</th><th class="num">Closing Balance (KES)</th></tr></thead>
            <tbody>
              ${pack.balanceSheet.currentAssets.map((a) => `<tr><td class="mono">${escapeHtml(a.code)}</td><td><strong>${escapeHtml(a.name)}</strong><div class="tiny">${escapeHtml(a.subGroup)}</div></td><td class="num">${escapeHtml(fmtNum(a.amount))}</td></tr>`).join("")}
            </tbody>
            <tfoot><tr><td colspan="2">TOTAL ASSETS</td><td class="num">${escapeHtml(fmtKes(k.totalAssets))}</td></tr></tfoot>
          </table>
        </div>
        <div>
          <table>
            <thead><tr><th>Code</th><th>Liabilities &amp; Shareholders Equity</th><th class="num">Closing Balance (KES)</th></tr></thead>
            <tbody>
              <tr class="sec-row"><td colspan="3">CURRENT &amp; KRA STATUTORY LIABILITIES</td></tr>
              ${pack.balanceSheet.currentLiabilities.length > 0 ? pack.balanceSheet.currentLiabilities.map((l) => `<tr><td class="mono">${escapeHtml(l.code)}</td><td><strong>${escapeHtml(l.name)}</strong><div class="tiny">${escapeHtml(l.subGroup)}${l.note ? ` · ${escapeHtml(l.note)}` : ""}</div></td><td class="num">${escapeHtml(fmtNum(l.amount))}</td></tr>`).join("") : `<tr><td colspan="3" style="text-align:center;color:#64748b">Zero current liabilities recorded</td></tr>`}
              <tr class="sub-row"><td colspan="2">Total Liabilities</td><td class="num">${escapeHtml(fmtKes(k.totalLiabilities))}</td></tr>
              <tr class="sec-row"><td colspan="3">SHAREHOLDERS EQUITY &amp; RETAINED EARNINGS</td></tr>
              ${pack.balanceSheet.equityLines.map((eq) => `<tr><td class="mono">${escapeHtml(eq.code)}</td><td><strong>${escapeHtml(eq.name)}</strong></td><td class="num">${escapeHtml(fmtNum(eq.amount))}</td></tr>`).join("")}
            </tbody>
            <tfoot><tr><td colspan="2">TOTAL LIABILITIES + EQUITY (Diff: ${escapeHtml(fmtKes(k.balanceSheetDiff))})</td><td class="num">${escapeHtml(fmtKes(k.totalLiabilities + k.totalEquity))}</td></tr></tfoot>
          </table>
        </div>
      </div>
      ${renderSignatureStrip()}
    </section>`)
  }

  if (section === "all" || section === "cashbook") {
    const cbSlice = pack.cashBook.slice(-120)
    sectionsHtml.push(`
    <section class="sheet">
      ${renderA4Header(pack, "3-Column Treasury Cash & M-Pesa CashBook", `Showing latest ${cbSlice.length} of ${pack.cashBook.length} treasury movements across Cash Drawer, Safaricom M-Pesa Till & Bank`)}
      <table>
        <thead><tr><th>Date</th><th>Ref</th><th>Source</th><th>Description</th><th>Channel</th><th class="num">Cash In/(Out)</th><th class="num">M-Pesa In/(Out)</th><th class="num">Bank In/(Out)</th><th class="num">Running Treasury</th></tr></thead>
        <tbody>
          ${cbSlice.map((c) => {
            const cashNet = c.cashIn - c.cashOut
            const mpNet = c.mpesaIn - c.mpesaOut
            const bkNet = c.bankIn - c.bankOut
            return `<tr>
              <td>${escapeHtml(c.eatDate)}<div class="tiny">${escapeHtml(c.eatTime)}</div></td>
              <td class="mono">${escapeHtml(c.ref)}</td>
              <td>${escapeHtml(c.sourceTable)}</td>
              <td>${escapeHtml(c.description)}</td>
              <td><strong>${escapeHtml(c.channel)}</strong></td>
              <td class="num ${cashNet < 0 ? "c-rose" : ""}">${cashNet !== 0 ? escapeHtml(fmtNum(cashNet)) : "—"}</td>
              <td class="num ${mpNet < 0 ? "c-rose" : ""}">${mpNet !== 0 ? escapeHtml(fmtNum(mpNet)) : "—"}</td>
              <td class="num ${bkNet < 0 ? "c-rose" : ""}">${bkNet !== 0 ? escapeHtml(fmtNum(bkNet)) : "—"}</td>
              <td class="num"><strong>${escapeHtml(fmtNum(c.runningTotalTreasury))}</strong></td>
            </tr>`
          }).join("")}
        </tbody>
        <tfoot>
          <tr>
            <td colspan="5">CLOSING LIQUID TREASURY BALANCES (${pack.cashBook.length} TOTAL ENTRIES)</td>
            <td class="num">${escapeHtml(fmtKes(k.cashInDrawer))}</td>
            <td class="num">${escapeHtml(fmtKes(k.mpesaTillFloat))}</td>
            <td class="num">${escapeHtml(fmtKes(k.bankSettlement))}</td>
            <td class="num">${escapeHtml(fmtKes(k.totalLiquidTreasury))}</td>
          </tr>
        </tfoot>
      </table>
      ${renderSignatureStrip()}
    </section>`)
  }

  if (section === "ledger") {
    const jSlice = pack.journals.slice(0, 150)
    sectionsHtml.push(`
    <section class="sheet">
      ${renderA4Header(pack, "General Ledger Journal Register", `Showing latest ${jSlice.length} of ${pack.journals.length} double-entry lines`)}
      <table>
        <thead><tr><th>Date</th><th>Ref</th><th>Acct</th><th>Account Name</th><th>Source</th><th>Description</th><th class="num">Debit (KES)</th><th class="num">Credit (KES)</th></tr></thead>
        <tbody>
          ${jSlice.map((j) => `<tr>
            <td>${escapeHtml(j.eatDate)}</td>
            <td class="mono">${escapeHtml(j.ref)}</td>
            <td class="mono">${escapeHtml(j.accountCode)}</td>
            <td>${escapeHtml(j.accountName)}</td>
            <td>${escapeHtml(j.sourceTable)}</td>
            <td>${escapeHtml(j.description)}</td>
            <td class="num c-blue">${j.debit > 0 ? escapeHtml(fmtNum(j.debit)) : "—"}</td>
            <td class="num c-green">${j.credit > 0 ? escapeHtml(fmtNum(j.credit)) : "—"}</td>
          </tr>`).join("")}
        </tbody>
        <tfoot>
          <tr>
            <td colspan="6">SHOWN REGISTER TOTALS</td>
            <td class="num">${escapeHtml(fmtKes(jSlice.reduce((s, j) => s + j.debit, 0)))}</td>
            <td class="num">${escapeHtml(fmtKes(jSlice.reduce((s, j) => s + j.credit, 0)))}</td>
          </tr>
        </tfoot>
      </table>
      ${renderSignatureStrip()}
    </section>`)
  }

  if (section === "all" || section === "operations") {
    sectionsHtml.push(`
    <section class="sheet">
      ${renderA4Header(pack, "Branch Scorecard, Wet-Stock Tank Dips & All-22 Tables Audit", "Station-Level P&L, Underground Fuel Dip Calibration & Database Completeness Proof")}
      <table>
        <thead><tr><th>Station</th><th>Fuel Sales</th><th>Lubes + LPG</th><th>Total Revenue</th><th>COGS</th><th>OpEx &amp; Shift</th><th>Net Profit</th><th class="num">Net %</th><th class="num">Tank Dip Value</th></tr></thead>
        <tbody>
          ${pack.stations.map((st) => `<tr>
            <td><strong>${escapeHtml(st.stationName)}</strong><div class="tiny">${escapeHtml(st.stationCode)} · Till ${escapeHtml(st.mpesaTill)}</div></td>
            <td class="num">${escapeHtml(fmtNum(st.fuelRevenue))}</td>
            <td class="num">${escapeHtml(fmtNum(st.lubesRevenue + st.gasRevenue))}</td>
            <td class="num"><strong>${escapeHtml(fmtNum(st.totalRevenue))}</strong></td>
            <td class="num">${escapeHtml(fmtNum(st.totalCogs))}</td>
            <td class="num">${escapeHtml(fmtNum(st.shiftExpenses + st.opExpenses))}</td>
            <td class="num ${st.netProfit >= 0 ? "c-green" : "c-rose"}"><strong>${escapeHtml(fmtNum(st.netProfit))}</strong></td>
            <td class="num">${st.marginPct.toFixed(1)}%</td>
            <td class="num">${escapeHtml(fmtNum(st.tankDipValuation))}</td>
          </tr>`).join("")}
        </tbody>
        <tfoot>
          <tr>
            <td>TOTAL (${pack.stations.length} STATIONS)</td>
            <td class="num">${escapeHtml(fmtKes(k.fuelRevenue))}</td>
            <td class="num">${escapeHtml(fmtKes(k.lubesRevenue + k.gasRevenue))}</td>
            <td class="num">${escapeHtml(fmtKes(k.grossRevenue))}</td>
            <td class="num">${escapeHtml(fmtKes(k.totalCogs))}</td>
            <td class="num">${escapeHtml(fmtKes(k.shiftExpenses + k.categorizedOpEx))}</td>
            <td class="num">${escapeHtml(fmtKes(k.netProfit))}</td>
            <td class="num">${k.netMarginPct.toFixed(1)}%</td>
            <td class="num">${escapeHtml(fmtKes(k.fuelInventoryAsset))}</td>
          </tr>
        </tfoot>
      </table>
      ${renderSignatureStrip()}
    </section>`)
  }

  const defaultOrient: "landscape" | "portrait" = section === "balance" || section === "pnl" ? "portrait" : "landscape"

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Alpha Energy Kenya — Financial Audit Pack (${escapeHtml(pack.schemaName)})</title>
  <style id="a4-page-style">
    @page {
      size: A4 ${defaultOrient};
      margin: 10mm 10mm 14mm 10mm;
      @bottom-left { content: "Alpha Energy Kenya · IFRS Financial & Forecourt Audit Statement (${escapeHtml(pack.schemaName)})"; font-size: 8px; color: #64748b; }
      @bottom-right { content: "Page " counter(page) " of " counter(pages); font-size: 8px; font-weight: 700; color: #0a224e; }
    }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; background: #e2e8f0; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    .toolbar { position: sticky; top: 0; z-index: 50; display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 10px 18px; background: #0a224e; color: #fff; border-bottom: 3px solid #10b981; }
    .toolbar h2 { margin: 0; font-size: 13px; font-weight: 800; }
    .toolbar .acts { display: flex; gap: 8px; flex-wrap: wrap; }
    .btn { border: 1px solid rgba(255,255,255,0.28); background: rgba(255,255,255,0.12); color: #fff; font-size: 11px; font-weight: 700; padding: 6px 12px; border-radius: 8px; cursor: pointer; }
    .btn-active { background: #2563eb; border-color: #60a5fa; }
    .btn-pdf { background: #10b981; border-color: #34d399; }
    .sheet { width: ${defaultOrient === "landscape" ? "277mm" : "190mm"}; margin: 12px auto 20px; background: #fff; padding: 10mm; border-radius: 10px; box-shadow: 0 12px 30px rgba(10,34,78,0.12); }
    .sheet + .sheet { page-break-before: always; }
    body.orient-portrait .sheet { width: 190mm; }
    body.orient-landscape .sheet { width: 277mm; }
    .a4-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 14px; border-bottom: 2.5px solid #0a224e; padding-bottom: 8px; margin-bottom: 10px; }
    .brand-badge { display: inline-block; padding: 3px 9px; border-radius: 999px; background: #0a224e; color: #38bdf8; font-size: 8.5px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; margin-bottom: 4px; }
    .doc-title { margin: 0; font-size: 17px; font-weight: 900; color: #0a224e; }
    .doc-sub { margin: 2px 0 6px; font-size: 10px; color: #475569; }
    .chips { display: flex; flex-wrap: wrap; gap: 5px; }
    .chip { padding: 2.5px 8px; border-radius: 999px; background: #eff6ff; border: 1px solid #93c5fd; font-size: 8.5px; font-weight: 700; color: #1e3a8a; }
    .meta-right { text-align: right; font-size: 9px; color: #475569; line-height: 1.5; white-space: nowrap; }
    .kpi-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 7px; margin-bottom: 10px; }
    .kpi { border: 1px solid #bfdbfe; border-radius: 8px; padding: 7px 9px; background: #f8fbff; }
    .kl { font-size: 8px; font-weight: 800; text-transform: uppercase; color: #475569; }
    .kv { font-size: 12px; font-weight: 900; margin-top: 2px; font-variant-numeric: tabular-nums; }
    .ks { font-size: 8px; color: #64748b; margin-top: 1px; }
    .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; align-items: start; }
    table { width: 100%; border-collapse: collapse; font-size: 9px; }
    thead { display: table-header-group; }
    tfoot { display: table-footer-group; }
    th { background: #0a224e; color: #fff; padding: 6px; font-size: 8px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; border-bottom: 2px solid #10b981; text-align: left; }
    td { padding: 5px 6px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
    tr:nth-child(even) td { background: #f8fafc; }
    tr { page-break-inside: avoid; }
    tr.sec-row td { background: #eff6ff !important; color: #1e3a8a; font-weight: 800; font-size: 8.5px; letter-spacing: 0.04em; padding: 5px 6px; border-top: 1px solid #93c5fd; }
    tr.sub-row td { background: #f1f5f9 !important; font-weight: 800; border-top: 1px solid #94a3b8; border-bottom: 1.5px solid #0a224e; }
    tfoot td { background: #0a224e !important; color: #fff !important; font-weight: 900; border-top: 2px solid #10b981; padding: 6.5px 6px; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .mono { font-family: ui-monospace, SFMono-Regular, monospace; font-weight: 700; color: #1d4ed8; }
    .tiny { font-size: 7.5px; color: #64748b; }
    .badge { display: inline-block; padding: 1px 5px; border-radius: 999px; background: #fef3c7; color: #92400e; font-size: 7.5px; font-weight: 700; }
    .c-blue { color: #1d4ed8; }
    .c-green { color: #047857; }
    .c-rose { color: #be123c; }
    .c-amber { color: #b45309; }
    .c-navy { color: #0a224e; }
    .sig-row { margin-top: 14px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; page-break-inside: avoid; }
    .sig-box { border: 1px dashed #94a3b8; border-radius: 6px; padding: 7px 9px; font-size: 8px; color: #334155; background: #f8fafc; }
    @media print {
      body { background: #fff !important; }
      .toolbar { display: none !important; }
      .sheet { width: 100% !important; margin: 0 !important; padding: 0 !important; box-shadow: none !important; border-radius: 0 !important; }
    }
  </style>
</head>
<body class="orient-${defaultOrient}">
  <div class="toolbar">
    <h2>ALPHA ENERGY KENYA · OFFICIAL A4 FINANCIAL STATEMENTS (${escapeHtml(pack.schemaName.toUpperCase())})</h2>
    <div class="acts">
      <button type="button" class="btn ${defaultOrient === "landscape" ? "btn-active" : ""}" onclick="setOrient('landscape', this)">A4 Landscape</button>
      <button type="button" class="btn ${defaultOrient === "portrait" ? "btn-active" : ""}" onclick="setOrient('portrait', this)">A4 Portrait</button>
      <button type="button" class="btn btn-pdf" onclick="window.print()">Print / Save A4 PDF</button>
      <button type="button" class="btn" onclick="window.close()">Close</button>
    </div>
  </div>
  ${sectionsHtml.join("")}
  <script>
    function setOrient(orient, btn) {
      document.body.className = 'orient-' + orient;
      document.querySelectorAll('.toolbar .btn').forEach(function(b) { b.classList.remove('btn-active'); });
      if (btn) btn.classList.add('btn-active');
      var st = document.getElementById('a4-page-style');
      if (st) st.textContent = st.textContent.replace(/size:\\s*A4\\s+(landscape|portrait)/, 'size: A4 ' + orient);
    }
  </script>
</body>
</html>`

  win.document.open()
  win.document.write(html)
  win.document.close()
  return true
}
