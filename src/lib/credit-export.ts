import ExcelJS from "exceljs"

export interface ExportColumn {
    header: string
    key: string
    width?: number
    align?: "left" | "center" | "right"
    type?: "text" | "currency" | "number" | "liters" | "date"
}

export interface ExportSummaryItem {
    label: string
    value: string
    color?: string
}

export interface CreditExportOptions {
    companyName?: string
    reportTitle: string
    reportSubtitle?: string
    dateRangeText?: string
    fileName: string
    columns: ExportColumn[]
    rows: Record<string, string | number | null | undefined>[]
    totalsRow?: Record<string, string | number | null | undefined>
    summaryItems?: ExportSummaryItem[]
    accentColorHex?: string // 6-char hex without # e.g. "6D28D9"
}

/**
 * Generates a super-premium styled .xlsx workbook with:
 * - Centered merged Company Header
 * - Centered merged Report Title & Date Metadata
 * - Summary KPI bar
 * - Colored table header row, generous sizable column widths, styled borders & zebra rows
 * - Bold formatted Totals footer row
 */
export async function exportStyledExcel(options: CreditExportOptions): Promise<void> {
    const {
        companyName = "ALPHA ENERGY LIMITED",
        reportTitle,
        reportSubtitle = "Multi-Station Fuel & Credit Management System",
        dateRangeText = `Generated: ${new Date().toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" })}`,
        fileName,
        columns,
        rows,
        totalsRow,
        summaryItems = [],
        accentColorHex = "5B21B6", // Deep Royal Purple
    } = options

    const workbook = new ExcelJS.Workbook()
    workbook.creator = companyName || "Alpha Energy System"
    workbook.created = new Date()

    const sheetName = reportTitle.slice(0, 31).replace(/[\\/*?:[\]]/g, "") || "Report"
    const ws = workbook.addWorksheet(sheetName, {
        views: [{ state: "frozen", ySplit: 6 }],
    })

    const colCount = Math.max(columns.length, 4)

    // Helper: Excel column letter from 1-based index
    const colLetter = (n: number): string => {
        let s = ""
        let num = n
        while (num > 0) {
            const rem = (num - 1) % 26
            s = String.fromCharCode(65 + rem) + s
            num = Math.floor((num - 1) / 26)
        }
        return s
    }

    const lastCol = colLetter(colCount)

    // 1. ROW 1: CENTERED COMPANY NAME BANNER
    ws.mergeCells(`A1:${lastCol}1`)
    const r1 = ws.getRow(1)
    r1.height = 36
    const c1 = ws.getCell("A1")
    c1.value = companyName.toUpperCase()
    c1.font = { name: "Calibri", size: 18, bold: true, color: { argb: "FFFFFFFF" } }
    c1.alignment = { horizontal: "center", vertical: "middle" }
    c1.fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${accentColorHex}` } }

    // 2. ROW 2: CENTERED REPORT TITLE
    ws.mergeCells(`A2:${lastCol}2`)
    const r2 = ws.getRow(2)
    r2.height = 26
    const c2 = ws.getCell("A2")
    c2.value = reportTitle.toUpperCase()
    c2.font = { name: "Calibri", size: 13, bold: true, color: { argb: "FFFFFFFF" } }
    c2.alignment = { horizontal: "center", vertical: "middle" }
    c2.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A8A" } }

    // 3. ROW 3: CENTERED SUBTITLE & DATE / FILTER PERIOD
    ws.mergeCells(`A3:${lastCol}3`)
    const r3 = ws.getRow(3)
    r3.height = 22
    const c3 = ws.getCell("A3")
    c3.value = `${reportSubtitle}   •   ${dateRangeText}`
    c3.font = { name: "Calibri", size: 10, italic: true, bold: true, color: { argb: "FF334155" } }
    c3.alignment = { horizontal: "center", vertical: "middle" }
    c3.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEEF2FF" } }
    c3.border = {
        bottom: { style: "medium", color: { argb: `FF${accentColorHex}` } },
    }

    // 4. ROW 4: CENTERED SUMMARY KPI STRIP
    ws.mergeCells(`A4:${lastCol}4`)
    const r4 = ws.getRow(4)
    r4.height = summaryItems.length > 0 ? 24 : 10
    const c4 = ws.getCell("A4")
    if (summaryItems.length > 0) {
        c4.value = summaryItems.map(item => `${item.label}: ${item.value}`).join("     |     ")
        c4.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF0F172A" } }
        c4.alignment = { horizontal: "center", vertical: "middle" }
        c4.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } }
        c4.border = {
            bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
        }
    }

    // 5. ROW 5: SPACER
    ws.getRow(5).height = 8

    // 6. ROW 6: TABLE HEADER ROW
    const headerRow = ws.getRow(6)
    headerRow.height = 28
    columns.forEach((col, idx) => {
        const cell = headerRow.getCell(idx + 1)
        cell.value = col.header.toUpperCase()
        cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } }
        cell.alignment = {
            horizontal: col.align || (col.type === "currency" || col.type === "number" || col.type === "liters" ? "right" : "left"),
            vertical: "middle",
            wrapText: true,
        }
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } }
        cell.border = {
            top: { style: "medium", color: { argb: `FF${accentColorHex}` } },
            bottom: { style: "medium", color: { argb: `FF${accentColorHex}` } },
            left: { style: "thin", color: { argb: "FF475569" } },
            right: { style: "thin", color: { argb: "FF475569" } },
        }
    })

    // 7. DATA ROWS (starting at Row 7)
    const computedWidths = columns.map(col => Math.max(col.width || 14, col.header.length + 6))

    rows.forEach((rowObj, rIdx) => {
        const row = ws.getRow(7 + rIdx)
        row.height = 24
        let maxRowLines = 1
        const isEven = rIdx % 2 === 1

        columns.forEach((col, cIdx) => {
            const cell = row.getCell(cIdx + 1)
            const rawVal = rowObj[col.key]

            if ((col.type === "currency" || col.type === "number" || col.type === "liters") && typeof rawVal === "number") {
                cell.value = rawVal
                if (col.type === "currency") {
                    cell.numFmt = '"KES "#,##0.00'
                } else if (col.type === "liters") {
                    cell.numFmt = '#,##0.00" L"'
                } else {
                    cell.numFmt = "#,##0"
                }
            } else {
                cell.value = rawVal ?? "—"
            }

            const displayText = typeof rawVal === "number"
                ? col.type === "currency"
                    ? `KES ${rawVal.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                    : col.type === "liters"
                    ? `${rawVal.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} L`
                    : rawVal.toLocaleString("en-US")
                : String(cell.value ?? "")
            const lines = displayText.split("\n")
            const longestLine = Math.max(...lines.map(l => l.length), 1)
            const effectiveLen = Math.min(60, longestLine + 5)
            if (effectiveLen > computedWidths[cIdx]) {
                computedWidths[cIdx] = effectiveLen
            }
            const wrapWidth = Math.max(18, computedWidths[cIdx] - 2)
            const wrappedCount = lines.reduce((acc, l) => acc + Math.max(1, Math.ceil(l.length / wrapWidth)), 0)
            if (wrappedCount > maxRowLines) {
                maxRowLines = wrappedCount
                row.height = Math.max(24, Math.min(110, maxRowLines * 16 + 8))
            }

            const align = col.align || (col.type === "currency" || col.type === "number" || col.type === "liters" ? "right" : "left")
            cell.alignment = { horizontal: align, vertical: "middle", wrapText: false }
            cell.font = {
                name: "Calibri",
                size: 10,
                bold: col.type === "currency",
                color: { argb: col.type === "currency" ? "FF1E293B" : "FF334155" },
            }
            cell.fill = {
                type: "pattern",
                pattern: "solid",
                fgColor: { argb: isEven ? "FFF5F3FF" : "FFFFFFFF" },
            }
            cell.border = {
                top: { style: "thin", color: { argb: "FFE2E8F0" } },
                bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
                left: { style: "thin", color: { argb: "FFE2E8F0" } },
                right: { style: "thin", color: { argb: "FFE2E8F0" } },
            }
        })
    })

    // 8. TOTALS FOOTER ROW
    if (totalsRow) {
        const totalRowIdx = 7 + rows.length
        const tRow = ws.getRow(totalRowIdx)
        tRow.height = 28

        columns.forEach((col, cIdx) => {
            const cell = tRow.getCell(cIdx + 1)
            const val = totalsRow[col.key]
            if ((col.type === "currency" || col.type === "number" || col.type === "liters") && typeof val === "number") {
                cell.value = val
                if (col.type === "currency") cell.numFmt = '"KES "#,##0.00'
                else if (col.type === "liters") cell.numFmt = '#,##0.00" L"'
                else cell.numFmt = "#,##0"
            } else {
                cell.value = val ?? ""
            }

            const align = col.align || (col.type === "currency" || col.type === "number" || col.type === "liters" ? "right" : "left")
            cell.alignment = { horizontal: align, vertical: "middle" }
            cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FF1E1B4B" } }
            cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEDE9FE" } }
            cell.border = {
                top: { style: "medium", color: { argb: `FF${accentColorHex}` } },
                bottom: { style: "double", color: { argb: `FF${accentColorHex}` } },
                left: { style: "thin", color: { argb: "FFC4B5FD" } },
                right: { style: "thin", color: { argb: "FFC4B5FD" } },
            }
        })
    }

    // 9. APPLY SIZABLE COLUMN WIDTHS & AUTO FILTER
    columns.forEach((col, idx) => {
        ws.getColumn(idx + 1).width = Math.min(62, Math.max(col.width || 14, computedWidths[idx] + 2))
    })

    ws.autoFilter = {
        from: { row: 6, column: 1 },
        to: { row: 6 + Math.max(rows.length, 1), column: columns.length },
    }

    // Write & trigger browser download
    const buffer = await workbook.xlsx.writeBuffer()
    const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `${fileName}_${new Date().toISOString().split("T")[0]}.xlsx`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * Generates a super-premium centered-header printable PDF view
 */
export function exportStyledPDF(options: CreditExportOptions): void {
    const {
        companyName = "ALPHA ENERGY LIMITED",
        reportTitle,
        reportSubtitle = "Multi-Station Fuel & Credit Management System",
        dateRangeText = `Generated: ${new Date().toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" })}`,
        columns,
        rows,
        totalsRow,
        summaryItems = [],
    } = options

    const printWindow = window.open("", "_blank")
    if (!printWindow) return

    const formatCell = (col: ExportColumn, val: unknown): string => {
        if (val === null || val === undefined || val === "") return "—"
        if (typeof val === "number") {
            if (col.type === "currency") {
                return `KES ${val.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
            }
            if (col.type === "liters") {
                return `${val.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} L`
            }
            return val.toLocaleString("en-KE")
        }
        return String(val)
    }

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${companyName} — ${reportTitle}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Inter', 'Segoe UI', system-ui, sans-serif; }
    body { padding: 32px; color: #0f172a; background: #ffffff; }
    .toolbar { display: flex; justify-content: flex-end; gap: 10px; margin-bottom: 18px; }
    .btn-print { background: linear-gradient(135deg, #6d28d9, #2563eb); color: #fff; border: none; padding: 10px 20px; border-radius: 10px; font-weight: 700; cursor: pointer; font-size: 13px; }
    .header-box {
      text-align: center;
      background: linear-gradient(135deg, #1e1b4b 0%, #5b21b6 55%, #2563eb 100%);
      color: #ffffff;
      padding: 26px 24px;
      border-radius: 16px;
      margin-bottom: 20px;
    }
    .company-name { font-size: 24px; font-weight: 800; letter-spacing: 0.06em; margin-bottom: 4px; }
    .report-title { font-size: 16px; font-weight: 700; color: #e0e7ff; letter-spacing: 0.04em; margin-bottom: 6px; }
    .report-meta { font-size: 12px; color: #c7d2fe; }
    .summary-grid {
      display: grid;
      grid-template-columns: repeat(${Math.min(Math.max(summaryItems.length, 1), 4)}, 1fr);
      gap: 12px;
      margin-bottom: 20px;
    }
    .summary-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-top: 3px solid #6d28d9;
      border-radius: 12px;
      padding: 12px 14px;
      text-align: center;
    }
    .summary-label { font-size: 11px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 4px; }
    .summary-val { font-size: 16px; font-weight: 800; color: #0f172a; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 12px; border: 1px solid #cbd5e1; }
    thead th {
      background: #0f172a;
      color: #ffffff;
      padding: 10px 10px;
      font-size: 10.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      border: 1px solid #334155;
    }
    tbody td {
      padding: 9px 10px;
      border: 1px solid #e2e8f0;
      color: #1e293b;
    }
    tbody tr:nth-child(even) { background: #f5f3ff; }
    tfoot td {
      background: #ede9fe;
      font-weight: 800;
      color: #1e1b4b;
      padding: 11px 10px;
      border-top: 2px solid #5b21b6;
      border-bottom: 3px double #5b21b6;
      border-left: 1px solid #c4b5fd;
      border-right: 1px solid #c4b5fd;
      font-size: 12.5px;
    }
    .text-left { text-align: left; }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .signatures { display: grid; grid-template-columns: repeat(3, 1fr); gap: 28px; margin-top: 34px; padding-top: 16px; }
    .sig-box { border-top: 1px dashed #94a3b8; padding-top: 8px; font-size: 11px; color: #475569; text-align: center; }
    .footer { margin-top: 24px; text-align: center; font-size: 11px; color: #64748b; }
    @media print {
      body { padding: 12px; }
      .toolbar { display: none; }
      .header-box { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      thead th, tbody tr:nth-child(even), tfoot td, .summary-card { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <button class="btn-print" onclick="window.print()">🖨️ Print / Save as PDF</button>
  </div>

  <div class="header-box">
    <div class="company-name">${companyName}</div>
    <div class="report-title">${reportTitle}</div>
    <div class="report-meta">${reportSubtitle} &nbsp;•&nbsp; ${dateRangeText}</div>
  </div>

  ${summaryItems.length > 0 ? `
  <div class="summary-grid">
    ${summaryItems.map(s => `
      <div class="summary-card">
        <div class="summary-label">${s.label}</div>
        <div class="summary-val">${s.value}</div>
      </div>
    `).join("")}
  </div>` : ""}

  <table>
    <thead>
      <tr>
        ${columns.map(col => {
            const align = col.align || (col.type === "currency" || col.type === "number" || col.type === "liters" ? "right" : "left")
            return `<th class="text-${align}">${col.header}</th>`
        }).join("")}
      </tr>
    </thead>
    <tbody>
      ${rows.map(row => `
        <tr>
          ${columns.map(col => {
              const align = col.align || (col.type === "currency" || col.type === "number" || col.type === "liters" ? "right" : "left")
              const formatted = formatCell(col, row[col.key])
              const weight = col.type === "currency" ? "font-weight:700;" : ""
              return `<td class="text-${align}" style="${weight}">${formatted}</td>`
          }).join("")}
        </tr>
      `).join("")}
    </tbody>
    ${totalsRow ? `
    <tfoot>
      <tr>
        ${columns.map(col => {
            const align = col.align || (col.type === "currency" || col.type === "number" || col.type === "liters" ? "right" : "left")
            const val = totalsRow[col.key]
            const formatted = val === undefined || val === null ? "" : formatCell(col, val)
            return `<td class="text-${align}">${formatted}</td>`
        }).join("")}
      </tr>
    </tfoot>` : ""}
  </table>

  <div class="signatures">
    <div class="sig-box">Prepared By: _____________________</div>
    <div class="sig-box">Verified By: _____________________</div>
    <div class="sig-box">Approved By: _____________________</div>
  </div>

  <div class="footer">
    ${companyName} &nbsp;•&nbsp; ${reportTitle} &nbsp;•&nbsp; Confidential Financial Document
  </div>
  <script>window.onload = function() { setTimeout(function() { window.print(); }, 250); };</script>
</body>
</html>`

    printWindow.document.open()
    printWindow.document.write(html)
    printWindow.document.close()
}

/**
 * Generates clean CSV export
 */
export function exportStyledCSV(options: CreditExportOptions): void {
    const { companyName = "ALPHA ENERGY LIMITED", reportTitle, dateRangeText = "", fileName, columns, rows, totalsRow } = options
    const escapeCSV = (val: unknown) => {
        const s = String(val ?? "")
        return s.includes(",") || s.includes('"') || s.includes("\n") ? `"${s.replace(/"/g, '""')}"` : s
    }

    const lines = [
        escapeCSV(companyName),
        escapeCSV(reportTitle),
        escapeCSV(dateRangeText),
        "",
        columns.map(c => escapeCSV(c.header)).join(","),
        ...rows.map(r => columns.map(c => escapeCSV(r[c.key] ?? "")).join(",")),
    ]

    if (totalsRow) {
        lines.push(columns.map(c => escapeCSV(totalsRow[c.key] ?? "")).join(","))
    }

    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `${fileName}_${new Date().toISOString().split("T")[0]}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    setTimeout(() => URL.revokeObjectURL(url), 1000)
}
