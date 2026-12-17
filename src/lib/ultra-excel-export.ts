import ExcelJS from "exceljs"

export interface UltraExcelColumn {
    header: string
    key: string
    minWidth?: number
    maxWidth?: number
    align?: "left" | "center" | "right"
    type?: "currency" | "number" | "liters" | "percent" | "date" | "text"
}

export interface UltraExcelKpi {
    label: string
    value: string
}

export interface UltraExcelSheetSpec {
    sheetName: string
    title: string
    subtitle?: string
    tabColorHex?: string
    accentColorHex?: string
    summaryItems?: UltraExcelKpi[]
    columns: UltraExcelColumn[]
    rows: Record<string, unknown>[]
    totalsRow?: Record<string, unknown>
}

export interface UltraMultiSheetExcelOptions {
    companyName: string
    companyTagline?: string
    stationLabel?: string
    dateRangeText?: string
    fileName: string
    sheets: UltraExcelSheetSpec[]
}

function sanitizeSheetName(raw: string, used: Set<string>): string {
    const cleaned = raw.replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 31) || "Sheet"
    let candidate = cleaned
    let counter = 2
    while (used.has(candidate.toLowerCase())) {
        const suffix = ` ${counter++}`
        candidate = `${cleaned.slice(0, 31 - suffix.length)}${suffix}`
    }
    used.add(candidate.toLowerCase())
    return candidate
}

function formatMeasureLength(val: unknown, col: UltraExcelColumn): { display: string; lineCount: number; longestLine: number } {
    if (val === null || val === undefined || val === "") {
        return { display: "—", lineCount: 1, longestLine: 1 }
    }
    let display = ""
    if (typeof val === "number") {
        if (col.type === "currency") {
            display = `KES ${val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
        } else if (col.type === "liters") {
            display = `${val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} L`
        } else if (col.type === "percent") {
            display = `${val.toFixed(1)}%`
        } else {
            display = val.toLocaleString("en-US")
        }
    } else {
        display = String(val)
    }
    const lines = display.split("\n")
    const longestLine = Math.max(...lines.map((l) => l.length), 1)
    return { display, lineCount: lines.length, longestLine }
}

/**
 * Generates a styled multi-worksheet Excel workbook (.xlsx) with prominent Company branding,
 * KPI summary strips, wrapped multi-line cells, true auto-sized column widths, and dynamic row heights.
 */
export async function exportUltraMultiSheetExcel(options: UltraMultiSheetExcelOptions): Promise<void> {
    const wb = new ExcelJS.Workbook()
    wb.creator = options.companyName
    wb.created = new Date()
    wb.modified = new Date()

    const usedNames = new Set<string>()
    const generatedAt = new Date().toLocaleString("en-KE", {
        dateStyle: "medium",
        timeStyle: "short",
    })

    for (const sheet of options.sheets) {
        const accentHex = (sheet.accentColorHex || "0F172A").replace("#", "")
        const tabHex = (sheet.tabColorHex || accentHex).replace("#", "")
        const ws = wb.addWorksheet(sanitizeSheetName(sheet.sheetName, usedNames), {
            views: [{ showGridLines: true, state: "frozen", ySplit: 6 }],
            properties: { tabColor: { argb: `FF${tabHex}` } },
        })

        const colCount = Math.max(sheet.columns.length, 4)

        // Row 1: Company Banner
        ws.mergeCells(1, 1, 1, colCount)
        const r1 = ws.getRow(1)
        r1.height = 34
        const c1 = ws.getCell(1, 1)
        c1.value = `${options.companyName.toUpperCase()}${options.stationLabel ? `  •  ${options.stationLabel}` : ""}`
        c1.font = { name: "Calibri", size: 15, bold: true, color: { argb: "FFFFFFFF" } }
        c1.fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${accentHex}` } }
        c1.alignment = { vertical: "middle", horizontal: "left", indent: 1 }

        // Row 2: Sheet Report Title & Metadata
        ws.mergeCells(2, 1, 2, colCount)
        const r2 = ws.getRow(2)
        r2.height = 24
        const c2 = ws.getCell(2, 1)
        c2.value = `${sheet.title}${sheet.subtitle ? ` — ${sheet.subtitle}` : ""}`
        c2.font = { name: "Calibri", size: 12, bold: true, color: { argb: `FF${accentHex}` } }
        c2.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } }
        c2.alignment = { vertical: "middle", horizontal: "left", indent: 1 }

        // Row 3: Audit Trail & Date Range
        ws.mergeCells(3, 1, 3, colCount)
        const r3 = ws.getRow(3)
        r3.height = 19
        const c3 = ws.getCell(3, 1)
        c3.value = `${options.companyTagline || "Enterprise Treasury & Forecourt Operations"}  |  Period: ${
            options.dateRangeText || "All Records"
        }  |  Generated: ${generatedAt}`
        c3.font = { name: "Calibri", size: 9, italic: true, color: { argb: "FF475569" } }
        c3.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } }
        c3.alignment = { vertical: "middle", horizontal: "left", indent: 1 }

        // Row 4: Executive KPI Summary Bar
        const r4 = ws.getRow(4)
        const summary = sheet.summaryItems || []
        if (summary.length > 0) {
            r4.height = 38
            const perItemSpan = Math.max(1, Math.floor(colCount / summary.length))
            summary.forEach((kpi, idx) => {
                const startCol = idx * perItemSpan + 1
                if (startCol > colCount) return
                const endCol =
                    idx === summary.length - 1
                        ? colCount
                        : Math.min(colCount, startCol + perItemSpan - 1)
                if (endCol > startCol) {
                    ws.mergeCells(4, startCol, 4, endCol)
                }
                const cell = ws.getCell(4, startCol)
                cell.value = `${kpi.label.toUpperCase()}\n${kpi.value}`
                cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF0F172A" } }
                cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEEF2FF" } }
                cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true }
                cell.border = {
                    top: { style: "thin", color: { argb: "FFCBD5E1" } },
                    bottom: { style: "medium", color: { argb: `FF${accentHex}` } },
                    left: { style: "thin", color: { argb: "FFCBD5E1" } },
                    right: { style: "thin", color: { argb: "FFCBD5E1" } },
                }
            })
        } else {
            r4.height = 10
        }

        // Row 5: Spacer
        ws.getRow(5).height = 8

        // Track optimal column widths across Header, Summary, Data Rows, and Totals
        const computedWidths = sheet.columns.map((col) =>
            Math.max(col.minWidth || 13, col.header.length + 6)
        )

        // Row 6: Table Header Row
        const headerRow = ws.getRow(6)
        headerRow.height = 28
        sheet.columns.forEach((col, cIdx) => {
            const cell = headerRow.getCell(cIdx + 1)
            cell.value = col.header
            cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } }
            cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${accentHex}` } }
            cell.alignment = {
                vertical: "middle",
                horizontal: col.align || (col.type === "currency" || col.type === "number" || col.type === "liters" ? "right" : "left"),
                wrapText: true,
            }
            cell.border = {
                top: { style: "thin", color: { argb: `FF${accentHex}` } },
                bottom: { style: "medium", color: { argb: "FF020617" } },
                left: { style: "thin", color: { argb: "FF334155" } },
                right: { style: "thin", color: { argb: "FF334155" } },
            }
        })

        // Rows 7+: Data Rows with auto-fit column widths + dynamic row height calculation
        const rowMetrics: number[] = []
        sheet.rows.forEach((rowObj, rIdx) => {
            const row = ws.getRow(7 + rIdx)
            const isEven = rIdx % 2 === 1
            let maxLinesInRow = 1

            sheet.columns.forEach((col, cIdx) => {
                const cell = row.getCell(cIdx + 1)
                const rawVal = rowObj[col.key]

                if (
                    (col.type === "currency" || col.type === "number" || col.type === "liters" || col.type === "percent") &&
                    typeof rawVal === "number"
                ) {
                    cell.value = rawVal
                    if (col.type === "currency") cell.numFmt = '"KES "#,##0.00'
                    else if (col.type === "liters") cell.numFmt = '#,##0.00" L"'
                    else if (col.type === "percent") cell.numFmt = '0.0"%"'
                    else cell.numFmt = "#,##0"
                } else {
                    cell.value = rawVal !== undefined && rawVal !== null && rawVal !== "" ? String(rawVal) : "—"
                }

                const measured = formatMeasureLength(rawVal, col)
                const maxW = col.maxWidth || 62
                const neededW = Math.min(maxW, Math.max(computedWidths[cIdx], measured.longestLine + 4))
                computedWidths[cIdx] = neededW

                const wrapWidth = Math.max(12, neededW - 2)
                const lines = measured.display.split("\n")
                const wrappedLines = lines.reduce(
                    (sum, line) => sum + Math.max(1, Math.ceil(line.length / wrapWidth)),
                    0
                )
                if (wrappedLines > maxLinesInRow) {
                    maxLinesInRow = wrappedLines
                }

                cell.font = {
                    name: "Calibri",
                    size: 10,
                    bold: cIdx === 0 || col.type === "currency",
                    color: { argb: "FF0F172A" },
                }
                cell.fill = {
                    type: "pattern",
                    pattern: "solid",
                    fgColor: { argb: isEven ? "FFF8FAFC" : "FFFFFFFF" },
                }
                cell.alignment = {
                    vertical: "middle",
                    horizontal:
                        col.align ||
                        (col.type === "currency" || col.type === "number" || col.type === "liters" || col.type === "percent"
                            ? "right"
                            : "left"),
                    wrapText: true,
                }
                cell.border = {
                    top: { style: "thin", color: { argb: "FFE2E8F0" } },
                    bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
                    left: { style: "thin", color: { argb: "FFF1F5F9" } },
                    right: { style: "thin", color: { argb: "FFF1F5F9" } },
                }
            })

            const dynamicHeight = Math.max(24, Math.min(115, maxLinesInRow * 16 + 8))
            row.height = dynamicHeight
            rowMetrics.push(dynamicHeight)
        })

        // Totals Row
        if (sheet.totalsRow) {
            const totIdx = 7 + sheet.rows.length
            const totRow = ws.getRow(totIdx)
            let totMaxLines = 1
            sheet.columns.forEach((col, cIdx) => {
                const cell = totRow.getCell(cIdx + 1)
                const rawVal = sheet.totalsRow?.[col.key]
                if (
                    (col.type === "currency" || col.type === "number" || col.type === "liters" || col.type === "percent") &&
                    typeof rawVal === "number"
                ) {
                    cell.value = rawVal
                    if (col.type === "currency") cell.numFmt = '"KES "#,##0.00'
                    else if (col.type === "liters") cell.numFmt = '#,##0.00" L"'
                    else if (col.type === "percent") cell.numFmt = '0.0"%"'
                    else cell.numFmt = "#,##0"
                } else {
                    cell.value = rawVal !== undefined && rawVal !== null && rawVal !== "" ? String(rawVal) : ""
                }

                const measured = formatMeasureLength(rawVal, col)
                const maxW = col.maxWidth || 64
                computedWidths[cIdx] = Math.min(maxW, Math.max(computedWidths[cIdx], measured.longestLine + 5))
                const wrapWidth = Math.max(12, computedWidths[cIdx] - 2)
                const wrappedLines = measured.display
                    .split("\n")
                    .reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / wrapWidth)), 0)
                if (wrappedLines > totMaxLines) totMaxLines = wrappedLines

                cell.font = { name: "Calibri", size: 10.5, bold: true, color: { argb: `FF${accentHex}` } }
                cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } }
                cell.alignment = {
                    vertical: "middle",
                    horizontal:
                        col.align ||
                        (col.type === "currency" || col.type === "number" || col.type === "liters" || col.type === "percent"
                            ? "right"
                            : "left"),
                    wrapText: true,
                }
                cell.border = {
                    top: { style: "medium", color: { argb: `FF${accentHex}` } },
                    bottom: { style: "double", color: { argb: `FF${accentHex}` } },
                    left: { style: "thin", color: { argb: "FFCBD5E1" } },
                    right: { style: "thin", color: { argb: "FFCBD5E1" } },
                }
            })
            totRow.height = Math.max(28, Math.min(90, totMaxLines * 16 + 10))
        }

        // Apply final auto-sized widths + filter + landscape print setup
        sheet.columns.forEach((col, idx) => {
            const finalW = Math.min(col.maxWidth || 64, Math.max(col.minWidth || 13, computedWidths[idx] + 1))
            ws.getColumn(idx + 1).width = finalW
        })

        ws.autoFilter = {
            from: { row: 6, column: 1 },
            to: { row: 6 + Math.max(sheet.rows.length, 1), column: sheet.columns.length },
        }

        ws.pageSetup = {
            orientation: "landscape",
            fitToPage: true,
            fitToWidth: 1,
            fitToHeight: 0,
            paperSize: 9,
        }
    }

    const buffer = await wb.xlsx.writeBuffer()
    const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement("a")
    anchor.href = url
    anchor.download = `${options.fileName}.xlsx`
    document.body.appendChild(anchor)
    anchor.click()
    document.body.removeChild(anchor)
    URL.revokeObjectURL(url)
}
