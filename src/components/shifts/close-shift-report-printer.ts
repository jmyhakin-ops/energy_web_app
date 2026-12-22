"use client"

import { formatCurrency, formatDateTime, formatExactPrice, exactDecimalDiff } from "@/lib/utils"
import {
  parseOpeningAuditNotes,
  parseClosingAuditNotes,
  parseShiftSummaryNotes,
  parseShiftDraftNotes,
  isShiftTempClosed,
  stripOpeningAuditTag,
  resolvePumpDualNozzles,
  type AttendantShiftSummaryRecord,
  type NozzleSummaryLine,
  type NonFuelLineItem,
} from "@/lib/shift-intelligence"
import { formatPumpNozzleName, getNozzlesForPump } from "@/lib/pump-nozzles"
import { fetchCashDrops } from "@/lib/cash-drops-banking"
import type { SupabaseClient } from "@supabase/supabase-js"

export interface PrintableShiftSaleItem {
  sale_id_no?: string | null
  created_at?: string | null
  sale_time?: string | null
  payment_method?: string | null
  transaction_status?: string | null
  mpesa_receipt_number?: string | null
  customer_mobile_no?: string | null
  liters_sold?: number | null
  price_per_liter?: number | null
  amount?: number | null
  total_amount?: number | null
}

export interface PrintableCloseShiftReportData {
  pumpShiftId: number
  isClosed: boolean
  stationName: string
  stationCode?: string | null
  pumpName: string
  fuelName: string
  fuelColor?: string | null
  shiftWindow: string
  attendantName: string
  openingTime: string
  closingTime?: string | null

  // Meter & Volume
  openingMeter: number
  closingMeter: number
  autoExpectedClosingMeter?: number
  meterSoldLiters: number
  posRecordedLiters: number
  posSalesCount: number
  exactFuelPrice: number

  // Tank & Dipstick
  openingDipstick: number
  closingDipstick: number
  midShiftRefillsLiters: number
  midShiftRefillCodes?: string[]
  expectedClosingDipstick: number
  tankVarianceLiters: number
  tankVarianceKes: number
  openMeterAuditDiff?: number
  openDipAuditDiff?: number

  // Financials & Cash Accountability
  declaredTotalSales: number
  posTotalAmount: number
  mpesaSales: number
  creditSales: number
  posCashSales: number
  shiftExpenses: number
  expectedCashSales: number
  actualCashCollected: number
  cashVariance: number
  openingCashFloat: number
  closingCashFloat: number

  // Multi-Nozzle Attendant Shift Summary (Products + Lubes + Gases + RTT + Payments)
  attendantSummary?: AttendantShiftSummaryRecord | null

  // Notes & Annex Sales
  handoverNotes?: string | null
  salesAnnex?: PrintableShiftSaleItem[]
}

function escapeHtml(val: unknown): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

function fmtPlainNum(n: number, maxDecimals = 3): string {
  if (!Number.isFinite(n)) return "0"
  return Number(n).toLocaleString("en-KE", {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  })
}

function fmtMoneyVal(n: number): string {
  if (!Number.isFinite(n)) return "0"
  const rounded = Number(n.toFixed(2))
  return rounded.toLocaleString("en-KE", {
    minimumFractionDigits: rounded % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })
}

function fmtDateShort(iso: string | null | undefined): string {
  if (!iso) {
    return new Date().toLocaleDateString("en-GB", { timeZone: "Africa/Nairobi" })
  }
  return new Date(iso).toLocaleDateString("en-GB", { timeZone: "Africa/Nairobi" })
}

function fmtTimeShort(iso: string | null | undefined): string {
  if (!iso) return "—"
  return new Date(iso).toLocaleTimeString("en-US", {
    timeZone: "Africa/Nairobi",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  })
}

/**
 * Compute executive automated diagnostics from verified Close Shift measurements.
 */
function buildShiftDiagnostics(d: PrintableCloseShiftReportData) {
  const startMs = new Date(d.openingTime).getTime()
  const endMs = d.closingTime ? new Date(d.closingTime).getTime() : Date.now()
  const durationHours = Math.max(0.05, (endMs - startMs) / 3_600_000)
  const hrs = Math.floor(durationHours)
  const mins = Math.round((durationHours - hrs) * 60)

  const throughputLph = d.meterSoldLiters / durationHours
  const avgTicketKes = d.posSalesCount > 0 ? d.posTotalAmount / d.posSalesCount : 0
  const mpesaSharePct = d.declaredTotalSales > 0 ? Math.round((d.mpesaSales / d.declaredTotalSales) * 100) : 0
  const meterVsPosDiff = d.meterSoldLiters - d.posRecordedLiters
  const meterTheoreticalValue = d.exactFuelPrice > 0 ? d.meterSoldLiters * d.exactFuelPrice : d.declaredTotalSales
  const revenueGap = d.declaredTotalSales - meterTheoreticalValue

  const insights: Array<{ level: "ok" | "warn" | "alert"; title: string; detail: string }> = []

  if (Math.abs(d.cashVariance) <= 50) {
    insights.push({
      level: "ok",
      title: "Cash Drawer Verified Balanced",
      detail: `Handover variance is ${formatExactPrice(d.cashVariance, { signed: true })} (within ±KES 50 station threshold).`,
    })
  } else if (d.cashVariance < -50) {
    insights.push({
      level: "alert",
      title: "Cash Shortage Detected",
      detail: `Collected cash is short by ${formatExactPrice(Math.abs(d.cashVariance))} vs expected cash (${formatExactPrice(d.expectedCashSales)}). Verify expenses, credit slips, or pending M-Pesa callbacks.`,
    })
  } else {
    insights.push({
      level: "warn",
      title: "Cash Surplus Recorded",
      detail: `Physical cash exceeded expected POS cash by +${formatExactPrice(d.cashVariance)}. Confirm whether extra un-ticketed cash sales occurred.`,
    })
  }

  if (Math.abs(meterVsPosDiff) <= 1.5) {
    insights.push({
      level: "ok",
      title: "Nozzle Meter Aligned With POS Ledger",
      detail: `Meter volume (${d.meterSoldLiters.toFixed(2)} L) matches ticketed POS fuel (${d.posRecordedLiters.toFixed(2)} L) within 1.5 L.`,
    })
  } else {
    insights.push({
      level: "warn",
      title: meterVsPosDiff > 0 ? "Un-ticketed Nozzle Flow Detected" : "POS Volume Exceeds Meter Delta",
      detail: `Meter vs POS delta is ${meterVsPosDiff >= 0 ? "+" : ""}${meterVsPosDiff.toFixed(2)} L (approx. ${formatCurrency(
        Math.abs(meterVsPosDiff) * (d.exactFuelPrice || 0)
      )}). Check unlinked C2B paybill payments or manual cash receipts.`,
    })
  }

  if (d.closingDipstick > 0 && (d.openingDipstick > 0 || d.midShiftRefillsLiters > 0)) {
    const absTankVar = Math.abs(d.tankVarianceLiters)
    if (absTankVar <= 15) {
      insights.push({
        level: "ok",
        title: "Underground Tank Calibration Healthy",
        detail: `Physical closing dip (${d.closingDipstick.toLocaleString()} L) vs book balance (${d.expectedClosingDipstick.toLocaleString()} L) variance: ${
          d.tankVarianceLiters >= 0 ? "+" : ""
        }${d.tankVarianceLiters.toFixed(2)} L.`,
      })
    } else {
      insights.push({
        level: d.tankVarianceLiters < -15 ? "alert" : "warn",
        title: d.tankVarianceLiters < 0 ? "Tank Volume Shrinkage / Ullage Alert" : "Tank Gain / Unrecorded Delivery",
        detail: `Tank variance of ${d.tankVarianceLiters >= 0 ? "+" : ""}${d.tankVarianceLiters.toFixed(
          2
        )} L (${formatExactPrice(d.tankVarianceKes, { signed: true })}). Re-verify physical dipstick calibration & mid-shift delivery notes.`,
      })
    }
  }

  insights.push({
    level: "ok",
    title: "Forecourt Velocity & Digital Settlement",
    detail: `Throughput averaged ${throughputLph.toFixed(1)} L/hr across ${hrs}h ${mins}m (${d.posSalesCount} POS tickets · Avg ${formatCurrency(
      avgTicketKes
    )} · ${mpesaSharePct}% M-Pesa share).`,
  })

  const alertCount = insights.filter((i) => i.level === "alert").length
  const warnCount = insights.filter((i) => i.level === "warn").length
  const verdict =
    alertCount > 0
      ? { label: "AUDIT ACTION REQUIRED", tone: "#b91c1c", bg: "#fee2e2", border: "#fca5a5" }
      : warnCount > 0
        ? { label: "REVIEW ADVISORY", tone: "#b45309", bg: "#fef3c7", border: "#fcd34d" }
        : { label: "VERIFIED · CLEAN HANDOVER", tone: "#047857", bg: "#d1fae5", border: "#6ee7b7" }

  return {
    durationLabel: `${hrs}h ${mins}m`,
    throughputLph,
    avgTicketKes,
    mpesaSharePct,
    meterVsPosDiff,
    meterTheoreticalValue,
    revenueGap,
    insights,
    verdict,
  }
}

function isCreditSaleRow(paymentMethod?: string | null, status?: string | null): boolean {
  const m = (paymentMethod || "").trim().toLowerCase()
  const st = (status || "").trim().toUpperCase()
  return m === "credit" || st === "CREDIT"
}

function isCardSaleRow(paymentMethod?: string | null, status?: string | null): boolean {
  const m = (paymentMethod || "").trim().toLowerCase()
  const st = (status || "").trim().toUpperCase()
  return (
    m === "visa" ||
    m === "card" ||
    m === "visa_card" ||
    m === "pdq" ||
    m === "debit_card" ||
    m === "credit_card" ||
    m === "bank_card" ||
    st === "VISA" ||
    st === "CARD" ||
    st === "PDQ" ||
    st === "VISA_CARD"
  )
}

function buildCreditBreakdownLabel(salesRows: PrintableShiftSaleItem[], lubes: NonFuelLineItem[] = [], gases: NonFuelLineItem[] = []): {
  total: number
  detail: string
  count: number
} {
  const byCustomer = new Map<string, number>()
  let total = 0
  let count = 0
  for (const s of salesRows) {
    const st = (s.transaction_status || "").toUpperCase()
    if (st === "FAILED" || st === "CANCELLED" || st === "PENDING") continue
    if (!isCreditSaleRow(s.payment_method, s.transaction_status)) continue
    const amt = Number(s.total_amount ?? s.amount ?? 0)
    if (amt <= 0) continue
    const name = (s.customer_mobile_no || s.sale_id_no || "Credit Customer").trim()
    byCustomer.set(name, (byCustomer.get(name) || 0) + amt)
    total += amt
    count += 1
  }
  for (const l of lubes) {
    if (!isCreditSaleRow(l.paymentMethod, null)) continue
    if (l.amount <= 0) continue
    const name = `Lube: ${l.item}`
    byCustomer.set(name, (byCustomer.get(name) || 0) + l.amount)
    total += l.amount
    count += 1
  }
  for (const g of gases) {
    if (!isCreditSaleRow(g.paymentMethod, null)) continue
    if (g.amount <= 0) continue
    const name = `Gas: ${g.item}`
    byCustomer.set(name, (byCustomer.get(name) || 0) + g.amount)
    total += g.amount
    count += 1
  }
  const detail = Array.from(byCustomer.entries())
    .map(([name, amt]) => `${name}: ${fmtMoneyVal(amt)}`)
    .join(" · ")
  return { total: Number(total.toFixed(2)), detail, count }
}

/**
 * Build a fallback AttendantShiftSummaryRecord from single-shift data if no multi-nozzle batch record was attached.
 */
function resolveSummaryRecord(data: PrintableCloseShiftReportData): AttendantShiftSummaryRecord {
  if (data.attendantSummary) return data.attendantSummary

  const fuelTotal = Number((data.declaredTotalSales || data.meterSoldLiters * data.exactFuelPrice || 0).toFixed(2))
  const shiftNameUpper = (data.shiftWindow || "SHIFT")
    .replace(/\s*shift\s*/i, "")
    .trim()
    .toUpperCase() || "SHIFT"

  return {
    version: 1,
    attendantId: 0,
    attendantName: data.attendantName || "Attendant",
    stationId: 0,
    stationName: data.stationName || "Station",
    stationCode: data.stationCode,
    shiftWindow: shiftNameUpper,
    shiftDate: fmtDateShort(data.openingTime),
    timeIn: fmtTimeShort(data.openingTime),
    timeOut: data.closingTime ? fmtTimeShort(data.closingTime) : "—",
    pumpShiftIds: [data.pumpShiftId],
    nozzles: [
      {
        pumpShiftId: data.pumpShiftId,
        pumpId: 0,
        pumpName: data.pumpName || "Pump 1",
        fuelName: data.fuelName || "FUEL",
        fuelColor: data.fuelColor,
        startMeter: data.openingMeter,
        stopMeter: data.closingMeter,
        manualStopMeter: data.closingMeter,
        autoCloseMeter: data.autoExpectedClosingMeter ?? Number((data.openingMeter + data.posRecordedLiters).toFixed(3)),
        autoStopLiters: data.posRecordedLiters,
        totalLiters: data.meterSoldLiters,
        meterVarianceLiters: Number((data.meterSoldLiters - data.posRecordedLiters).toFixed(3)),
        meterVarianceKes: Number(((data.meterSoldLiters - data.posRecordedLiters) * data.exactFuelPrice).toFixed(2)),
        meterStatus:
          data.closingMeter === 0 && data.openingMeter === 0
            ? "N/A"
            : Math.abs(data.meterSoldLiters - data.posRecordedLiters) <= 0.1
              ? "OK"
              : "VAR",
        pricePerLiter: data.exactFuelPrice,
        totalAmount: fuelTotal,
        openingTime: data.openingTime,
        posLiters: data.posRecordedLiters,
      },
    ],
    fuelTotal,
    totalAutoLiters: data.posRecordedLiters,
    totalManualLiters: data.meterSoldLiters,
    meterVarianceLiters: Number((data.meterSoldLiters - data.posRecordedLiters).toFixed(3)),
    meterVarianceKes: Number(((data.meterSoldLiters - data.posRecordedLiters) * data.exactFuelPrice).toFixed(2)),
    lubesLines: [],
    lubesTotal: 0,
    gasesLines: [],
    gasesTotal: 0,
    rttLiters: 0,
    rttPricePerLiter: data.exactFuelPrice,
    rttAmount: 0,
    grossTotalSales: fuelTotal,
    expectedTotalSales: fuelTotal,
    invoicesTotal: data.creditSales || 0,
    mpesaTotal: data.mpesaSales || 0,
    visaDetail: "",
    visaTotal: 0,
    expensesDetail: data.shiftExpenses > 0 ? String(data.shiftExpenses) : "",
    expensesTotal: data.shiftExpenses || 0,
    cashCoins: 0,
    cashNotes: data.actualCashCollected || 0,
    cashTotal: data.actualCashCollected || 0,
    actualTotalSales: Number(
      ((data.creditSales || 0) + (data.mpesaSales || 0) + (data.shiftExpenses || 0) + (data.actualCashCollected || 0)).toFixed(2)
    ),
    variance: Number((data.cashVariance || 0).toFixed(2)),
    checkedBy: "",
    remarks: data.handoverNotes || "",
    recordedAt: data.closingTime || new Date().toISOString(),
  }
}

/**
 * Render the 2-column side-by-side grid table matching the printed physical LUBES / GASES sections.
 */
function renderTwoPairTable(items: NonFuelLineItem[], minRows: number, totalValue: number, label: string): string {
  const rowsCount = Math.max(minRows, Math.ceil(items.length / 2))
  const rowsHtml: string[] = []
  for (let r = 0; r < rowsCount; r++) {
    const left = items[r]
    const right = items[r + rowsCount]
    rowsHtml.push(`<tr>
      <td class="cell-qty">${left ? escapeHtml(left.qty) : "&nbsp;"}</td>
      <td class="cell-item">${left ? escapeHtml(left.item) : "&nbsp;"}</td>
      <td class="cell-amt">${left ? escapeHtml(fmtMoneyVal(left.amount)) : "&nbsp;"}</td>
      <td class="cell-qty cell-split">${right ? escapeHtml(right.qty) : "&nbsp;"}</td>
      <td class="cell-item">${right ? escapeHtml(right.item) : "&nbsp;"}</td>
      <td class="cell-amt">${right ? escapeHtml(fmtMoneyVal(right.amount)) : "&nbsp;"}</td>
    </tr>`)
  }
  return `<div class="sheet-block break-avoid">
    <div class="block-head">
      <span class="block-title">${escapeHtml(label)}</span>
      <span class="block-total">${escapeHtml(label)} TOTAL: <strong>KES ${escapeHtml(fmtMoneyVal(totalValue))}</strong></span>
    </div>
    <table class="grid-table">
      <thead>
        <tr>
          <th class="col-qty">QTY</th>
          <th class="col-item">ITEM</th>
          <th class="col-amt">AMOUNT</th>
          <th class="col-qty cell-split">QTY</th>
          <th class="col-item">ITEM</th>
          <th class="col-amt">AMOUNT</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml.join("")}
      </tbody>
    </table>
  </div>`
}

/**
 * Group nozzles cleanly under PRODUCT headings while preserving natural nozzle order,
 * displaying Start, Auto (POS) Stop, Manual Stop, Dispensed Ltrs, Auto Ltrs, Meter Variance, Price, and Total.
 */
function renderProductsSection(summary: AttendantShiftSummaryRecord): string {
  const grouped = new Map<string, NozzleSummaryLine[]>()
  for (const n of summary.nozzles) {
    const key = (n.fuelName || "FUEL").trim()
    const list = grouped.get(key) || []
    list.push(n)
    grouped.set(key, list)
  }

  let sectionsHtml = ""
  let idxCounter = 0
  let sumManualLiters = 0
  let sumAutoLiters = 0
  let sumMeterVarKes = 0

  grouped.forEach((nozzles, productName) => {
    const nozzleRows = nozzles
      .map((nz) => {
        idxCounter += 1
        const inferredNum = nz.nozzleNumber || (idxCounter % 2 === 0 ? 2 : 1)
        const pumpPart = nz.pumpName?.trim() || "Pump"
        const label = formatPumpNozzleName(pumpPart, inferredNum, nz.nozzleLabel)
        const manualStop = nz.manualStopMeter ?? nz.stopMeter ?? 0
        const autoLtrs = nz.autoStopLiters ?? nz.posLiters ?? 0
        const autoStop = nz.autoCloseMeter ?? Number(((nz.startMeter || 0) + autoLtrs).toFixed(3))
        const varLtrs = nz.meterVarianceLiters ?? Number(((nz.totalLiters || 0) - autoLtrs).toFixed(3))
        const varKes = nz.meterVarianceKes ?? Number((varLtrs * (nz.pricePerLiter || 0)).toFixed(2))
        const isIdle = (nz.startMeter || 0) === 0 && manualStop === 0 && autoLtrs === 0
        const varAbs = Math.abs(varLtrs)
        const statusLabel = isIdle ? "N/A" : varAbs <= 0.1 ? "OK" : varLtrs > 0 ? "+GAIN" : "−SHORT"
        const varColor = isIdle
          ? "#64748b"
          : varAbs <= 0.1
            ? "#047857"
            : varLtrs > 0
              ? "#1d4ed8"
              : "#b91c1c"
        const varBg = isIdle
          ? "#f1f5f9"
          : varAbs <= 0.1
            ? "#dcfce7"
            : varLtrs > 0
              ? "#dbeafe"
              : "#fee2e2"

        sumManualLiters += Number(nz.totalLiters || 0)
        sumAutoLiters += Number(autoLtrs || 0)
        sumMeterVarKes += Number(varKes || 0)

        return `<tr>
          <td class="nz-col-name"><strong>${escapeHtml(label)}</strong></td>
          <td class="nz-col-num">${escapeHtml(fmtPlainNum(nz.startMeter, 3))}</td>
          <td class="nz-col-num nz-auto-cell">${escapeHtml(fmtPlainNum(autoStop, 3))}</td>
          <td class="nz-col-num nz-manual-cell"><strong>${escapeHtml(fmtPlainNum(manualStop, 3))}</strong></td>
          <td class="nz-col-num" style="color:#1d4ed8;font-weight:800;">${escapeHtml(fmtPlainNum(nz.totalLiters, 3))}</td>
          <td class="nz-col-num">${escapeHtml(fmtPlainNum(autoLtrs, 3))}</td>
          <td class="nz-col-num">
            <span class="nz-var-pill" style="background:${varBg};color:${varColor};">
              ${varLtrs >= 0 ? "+" : ""}${escapeHtml(fmtPlainNum(varLtrs, 2))} L (${escapeHtml(statusLabel)})
            </span>
            ${varAbs > 0.1 ? `<div style="font-size:8.5px;color:${varColor};font-weight:800;margin-top:1px;">${varKes >= 0 ? "+" : "−"}KES ${escapeHtml(fmtMoneyVal(Math.abs(varKes)))}</div>` : ""}
          </td>
          <td class="nz-col-num">${escapeHtml(fmtPlainNum(nz.pricePerLiter, 3))}</td>
          <td class="nz-col-num nz-total-cell"><strong>${escapeHtml(fmtMoneyVal(nz.totalAmount))}</strong></td>
        </tr>`
      })
      .join("")

    const groupTotal = nozzles.reduce((acc, n) => acc + Number(n.totalAmount || 0), 0)
    const groupLiters = nozzles.reduce((acc, n) => acc + Number(n.totalLiters || 0), 0)
    const groupAutoLiters = nozzles.reduce((acc, n) => acc + Number(n.autoStopLiters ?? n.posLiters ?? 0), 0)
    const groupVarLiters = Number((groupLiters - groupAutoLiters).toFixed(3))

    sectionsHtml += `<div class="product-group break-avoid">
      <div class="product-head">
        <span>PRODUCT: <strong>${escapeHtml(productName.toUpperCase())}</strong></span>
        <span class="product-sub">Manual ${escapeHtml(fmtPlainNum(groupLiters, 2))} L vs Auto ${escapeHtml(fmtPlainNum(groupAutoLiters, 2))} L · Var ${groupVarLiters >= 0 ? "+" : ""}${escapeHtml(fmtPlainNum(groupVarLiters, 2))} L · Sub-Total KES ${escapeHtml(fmtMoneyVal(groupTotal))}</span>
      </div>
      <table class="nozzle-tbl">
        <thead>
          <tr>
            <th style="text-align:left;">Pump / Nozzle</th>
            <th>Start Qty</th>
            <th>Auto (POS) Stop</th>
            <th>Manual Stop</th>
            <th>Dispensed (L)</th>
            <th>Auto Ltrs</th>
            <th>Var (Manual−Auto)</th>
            <th>Price/L</th>
            <th>Total (KES)</th>
          </tr>
        </thead>
        <tbody>${nozzleRows}</tbody>
      </table>
    </div>`
  })

  const netVarLiters = summary.meterVarianceLiters ?? Number((sumManualLiters - sumAutoLiters).toFixed(3))
  const netVarKes = summary.meterVarianceKes ?? Number(sumMeterVarKes.toFixed(2))
  const totalAutoDisplay = summary.totalAutoLiters ?? sumAutoLiters
  const totalManualDisplay = summary.totalManualLiters ?? sumManualLiters
  const netVarTone =
    Math.abs(netVarLiters) <= 0.1
      ? "color:#047857;background:#dcfce7;border-color:#86efac;"
      : netVarLiters > 0
        ? "color:#1d4ed8;background:#dbeafe;border-color:#93c5fd;"
        : "color:#b91c1c;background:#fee2e2;border-color:#fca5a5;"

  return `<div class="products-wrap">
    ${sectionsHtml}
    <div class="fuel-total-bar">
      <span>MANUAL DISPENSED: <strong>${escapeHtml(fmtPlainNum(totalManualDisplay, 2))} LTRS</strong> &nbsp;|&nbsp; AUTO (POS+RTT): <strong>${escapeHtml(fmtPlainNum(totalAutoDisplay, 2))} LTRS</strong></span>
      <span class="var-pill" style="${netVarTone}">METER VAR: ${netVarLiters >= 0 ? "+" : ""}${escapeHtml(fmtPlainNum(netVarLiters, 2))} L (${netVarKes >= 0 ? "+" : "−"}KES ${escapeHtml(fmtMoneyVal(Math.abs(netVarKes)))})</span>
      <span class="fuel-total-amount">FUEL TOTAL: <strong>KES ${escapeHtml(fmtMoneyVal(summary.fuelTotal))}</strong></span>
    </div>
  </div>`
}

/**
 * Open a crisp, ultra-clean printable A4 Report containing:
 * Page 1: The official Attendant SHIFT SUMMARY REPORT (Products/Nozzles, Lubes, Gases, RTT, Expected Sales, Payments, Cash Coins+Notes, Sign-off)
 * Page 2 (Optional): Executive Tank Dip & POS Sales Annex Audit Report
 */
export function openPrintableCloseShiftReport(
  data: PrintableCloseShiftReportData,
  autoPrint = true
): boolean {
  const diag = buildShiftDiagnostics(data)
  const summary = resolveSummaryRecord(data)
  const generatedAt = new Date().toLocaleString("en-KE", {
    timeZone: "Africa/Nairobi",
    dateStyle: "medium",
    timeStyle: "short",
  })

  const salesRows = (data.salesAnnex || []).slice(0, 120)
  const hasSales = salesRows.length > 0
  const dateOut = data.closingTime ? fmtDateShort(data.closingTime) : summary.shiftDate

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Shift Summary Report · ${escapeHtml(summary.attendantName)} · ${escapeHtml(summary.shiftDate)} · ${escapeHtml(summary.stationName)}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: 'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif;
    background: #eef2ff;
    color: #0f172a;
    padding: 18px;
    font-size: 11px;
    line-height: 1.4;
  }
  .toolbar {
    max-width: 960px;
    margin: 0 auto 14px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px;
    background: #ffffff;
    border: 1px solid #cbd5e1;
    border-radius: 14px;
    padding: 10px 16px;
    box-shadow: 0 4px 16px rgba(15, 23, 42, 0.08);
  }
  .toolbar button {
    border: none;
    border-radius: 10px;
    padding: 8px 14px;
    font-weight: 800;
    font-size: 11.5px;
    cursor: pointer;
  }
  .btn-print { background: linear-gradient(135deg, #059669, #2563eb); color: #fff; }
  .btn-toggle { background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe !important; }
  .btn-close { background: #f1f5f9; color: #334155; }

  /* PAGE 1: OFFICIAL ATTENDANT SHIFT SUMMARY REPORT SHEET */
  .summary-sheet {
    max-width: 960px;
    margin: 0 auto 20px;
    background: #ffffff;
    border-radius: 12px;
    border: 1.5px solid #334155;
    padding: 22px 26px;
    box-shadow: 0 12px 36px rgba(15, 35, 95, 0.12);
  }
  .sr-header {
    border-bottom: 2px solid #0f172a;
    padding-bottom: 10px;
    margin-bottom: 12px;
  }
  .sr-station-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 10px;
    color: #475569;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    margin-bottom: 4px;
  }
  .sr-title {
    text-align: center;
    font-size: 17px;
    font-weight: 900;
    letter-spacing: 0.08em;
    text-decoration: underline;
    color: #0f172a;
    margin-bottom: 8px;
  }
  .sr-meta-line {
    display: grid;
    grid-template-columns: 1.4fr 0.9fr 0.9fr 0.9fr;
    gap: 10px;
    background: #f8fafc;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    padding: 7px 12px;
    font-size: 11px;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .sr-meta-line span { color: #475569; font-weight: 700; text-transform: uppercase; font-size: 9.5px; margin-right: 4px; }
  .sr-meta-line strong { color: #0f172a; font-weight: 900; font-size: 11.5px; }

  .products-wrap {
    margin-bottom: 12px;
  }
  .product-group {
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    margin-bottom: 8px;
    overflow: hidden;
  }
  .product-head {
    background: #0f172a;
    color: #ffffff;
    padding: 5px 12px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 10.5px;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .product-sub { font-size: 9.5px; color: #cbd5e1; font-family: ui-monospace, monospace; }
  table.nozzle-tbl { width: 100%; border-collapse: collapse; font-size: 9.8px; }
  table.nozzle-tbl th {
    background: #eff6ff;
    color: #1e3a8a;
    font-size: 8.5px;
    font-weight: 900;
    text-transform: uppercase;
    padding: 4.5px 6px;
    border-bottom: 1.5px solid #bfdbfe;
    text-align: right;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  table.nozzle-tbl td {
    padding: 4.5px 6px;
    border-bottom: 1px dashed #cbd5e1;
    vertical-align: middle;
  }
  table.nozzle-tbl tr:last-child td { border-bottom: none; }
  .nz-col-name { text-align: left; font-weight: 800; color: #0f172a; }
  .nz-col-num { text-align: right; font-family: ui-monospace, monospace; white-space: nowrap; }
  .nz-auto-cell { color: #1e40af; background: #f8fafc; }
  .nz-manual-cell { color: #0f172a; background: #fefce8; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .nz-total-cell { color: #047857; font-size: 10.5px; }
  .nz-var-pill {
    display: inline-block;
    padding: 1.5px 5px;
    border-radius: 999px;
    font-size: 8.5px;
    font-weight: 900;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .fuel-total-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    background: #ecfdf5;
    border: 1.5px solid #059669;
    border-radius: 8px;
    padding: 6px 12px;
    font-size: 10.5px;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .fuel-total-amount strong { font-size: 13px; color: #065f46; font-family: ui-monospace, monospace; }

  .sheet-block { margin-bottom: 10px; }
  .block-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 3px;
  }
  .block-title { font-size: 11px; font-weight: 900; letter-spacing: 0.06em; text-transform: uppercase; color: #0f172a; }
  .block-total { font-size: 10.5px; color: #334155; font-family: ui-monospace, monospace; }
  .grid-table { width: 100%; border-collapse: collapse; border: 1.5px solid #334155; }
  .grid-table th {
    background: #f1f5f9;
    color: #0f172a;
    font-size: 9.5px;
    font-weight: 900;
    padding: 4px 7px;
    border: 1px solid #64748b;
    text-align: left;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .grid-table td {
    padding: 4px 7px;
    border: 1px solid #94a3b8;
    font-size: 10.5px;
    height: 21px;
  }
  .col-qty, .cell-qty { width: 7%; text-align: center; font-family: ui-monospace, monospace; font-weight: 700; }
  .col-item, .cell-item { width: 28%; }
  .col-amt, .cell-amt { width: 15%; text-align: right; font-family: ui-monospace, monospace; font-weight: 700; }
  .cell-split { border-left: 2px solid #334155 !important; }

  .rtt-expected-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    background: #eff6ff;
    border: 1.5px solid #1d4ed8;
    border-radius: 8px;
    padding: 8px 14px;
    margin: 10px 0 12px;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .rtt-box { font-size: 11px; font-weight: 800; color: #9a3412; }
  .rtt-box span { font-family: ui-monospace, monospace; background: #ffedd5; border: 1px solid #fdba74; padding: 2px 8px; border-radius: 6px; margin-left: 6px; }
  .expected-box { text-align: right; }
  .expected-box .lbl { font-size: 10px; font-weight: 800; text-transform: uppercase; color: #1e3a8a; }
  .expected-box .val { font-size: 16px; font-weight: 900; font-family: ui-monospace, monospace; color: #0f172a; }
  .expected-box .sub { font-size: 9px; color: #475569; }

  .payments-panel {
    border: 1.5px solid #334155;
    border-radius: 8px;
    padding: 10px 14px;
    margin-bottom: 12px;
  }
  .pay-title {
    font-size: 11.5px;
    font-weight: 900;
    text-decoration: underline;
    text-transform: uppercase;
    margin-bottom: 8px;
  }
  .pay-row {
    display: grid;
    grid-template-columns: 125px 1fr 180px;
    gap: 10px;
    padding: 4.5px 0;
    border-bottom: 1px dotted #94a3b8;
    align-items: center;
    font-size: 11px;
  }
  .pay-row:last-child { border-bottom: none; }
  .pay-label { font-weight: 800; color: #1e293b; }
  .pay-detail { font-family: ui-monospace, monospace; color: #334155; }
  .pay-total { text-align: right; font-family: ui-monospace, monospace; font-weight: 900; color: #0f172a; }
  .pay-actual-bar {
    margin-top: 8px;
    padding-top: 8px;
    border-top: 2px solid #0f172a;
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
  }
  .actual-pill { font-size: 13px; font-weight: 900; font-family: ui-monospace, monospace; color: #0f172a; }
  .var-pill {
    padding: 3px 10px;
    border-radius: 999px;
    font-size: 10.5px;
    font-weight: 900;
    font-family: ui-monospace, monospace;
    border: 1px solid;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  .signoff-lines {
    border-top: 1.5px solid #cbd5e1;
    padding-top: 10px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    font-size: 10.5px;
  }
  .sign-row {
    display: grid;
    grid-template-columns: 1.5fr 1fr 0.8fr 0.8fr;
    gap: 10px;
    align-items: end;
  }
  .sign-field { border-bottom: 1px dotted #475569; padding-bottom: 2px; }
  .sign-field span { font-weight: 800; color: #334155; margin-right: 4px; }

  /* PAGE 2: EXECUTIVE AUDIT & POS ANNEX (OPTIONAL TOGGLE) */
  .annex-sheet {
    max-width: 960px;
    margin: 0 auto;
    background: #ffffff;
    border-radius: 14px;
    border: 1px solid #cbd5e1;
    overflow: hidden;
    box-shadow: 0 10px 30px rgba(15, 35, 95, 0.08);
  }
  .annex-hidden { display: none; }
  .banner {
    background: linear-gradient(135deg, #0f172a 0%, #1d4ed8 55%, #059669 100%);
    color: #ffffff;
    padding: 16px 22px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .banner h2 { font-size: 16px; font-weight: 900; }
  .banner p { font-size: 10.5px; color: #e2e8f0; margin-top: 2px; }
  .verdict-pill {
    padding: 5px 11px;
    border-radius: 999px;
    font-size: 9.5px;
    font-weight: 900;
    border: 1px solid;
    text-transform: uppercase;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .annex-body { padding: 16px 22px; display: flex; flex-direction: column; gap: 14px; }
  .insight-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .insight { border-radius: 9px; padding: 8px 10px; border: 1px solid; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .insight.ok { background: #f0fdf4; border-color: #bbf7d0; }
  .insight.warn { background: #fffbeb; border-color: #fde68a; }
  .insight.alert { background: #fef2f2; border-color: #fecaca; }
  .insight strong { font-size: 10.5px; display: block; margin-bottom: 2px; }
  .insight span { font-size: 9.8px; color: #334155; }
  .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  table.audit-tbl { width: 100%; border-collapse: collapse; font-size: 10.5px; }
  table.audit-tbl th { background: #f1f5f9; color: #334155; font-size: 9px; font-weight: 800; text-transform: uppercase; padding: 6px 8px; text-align: left; border-bottom: 1px solid #cbd5e1; }
  table.audit-tbl td { padding: 5px 8px; border-bottom: 1px solid #f1f5f9; }
  .num { text-align: right; font-family: ui-monospace, monospace; font-weight: 700; }
  .total-row td { background: #f8fafc; font-weight: 900; border-top: 2px solid #cbd5e1; }
  .section-title { font-size: 10.5px; font-weight: 900; text-transform: uppercase; color: #1e293b; border-bottom: 1.5px solid #e2e8f0; padding-bottom: 4px; margin-bottom: 6px; display: flex; justify-content: space-between; }

  @media print {
    @page { size: A4 portrait; margin: 9mm; }
    body { background: #ffffff; padding: 0; }
    .toolbar { display: none !important; }
    .summary-sheet, .annex-sheet { box-shadow: none; max-width: 100%; margin: 0 0 10px 0; }
    .break-avoid { break-inside: avoid; page-break-inside: avoid; }
    .page-break { page-break-before: always; }
  }
</style>
</head>
<body>
  <div class="toolbar">
    <div>
      <strong>Attendant Shift Summary Report Ready · ${escapeHtml(summary.attendantName)} (${summary.nozzles.length} Nozzle${summary.nozzles.length === 1 ? "" : "s"})</strong>
      <span style="color:#64748b;font-size:11px;margin-left:8px;">Print A4 Sheet or Save PDF</span>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <button type="button" class="btn-toggle" onclick="toggleAnnex()" id="toggle-annex-btn">Include Tank &amp; POS Annex (Page 2)</button>
      <button type="button" class="btn-print" onclick="window.print()">Print / Save PDF</button>
      <button type="button" class="btn-close" onclick="window.close()">Close</button>
    </div>
  </div>

  <!-- PAGE 1: EXACT ATTENDANT SHIFT SUMMARY REPORT SHEET -->
  <div class="summary-sheet">
    <div class="sr-header">
      <div class="sr-station-row">
        <span>${escapeHtml(summary.stationName)}${summary.stationCode ? ` (${escapeHtml(summary.stationCode)})` : ""}</span>
        <span>${data.isClosed ? "FINAL SHIFT HANDOVER" : "SHIFT SUMMARY PREVIEW"} · REF #${escapeHtml(summary.pumpShiftIds.join(","))}</span>
      </div>
      <div class="sr-title">SHIFT SUMMARY REPORT</div>
      <div class="sr-meta-line">
        <div><span>Attendant:</span><strong>${escapeHtml(summary.attendantName)}</strong></div>
        <div><span>Date:</span><strong>${escapeHtml(summary.shiftDate)}</strong></div>
        <div><span>SHIFT:</span><strong>${escapeHtml(summary.shiftWindow)}</strong></div>
        <div><span>TIME IN:</span><strong>${escapeHtml(summary.timeIn)}</strong></div>
      </div>
    </div>

    <!-- PRODUCTS & NOZZLES -->
    ${renderProductsSection(summary)}

    <!-- LUBES & GASES TABLES -->
    ${renderTwoPairTable(summary.lubesLines, 4, summary.lubesTotal, "LUBES")}
    ${renderTwoPairTable(summary.gasesLines, 3, summary.gasesTotal, "GASES")}

    <!-- RTT & EXPECTED TOTAL SALES -->
    <div class="rtt-expected-row break-avoid">
      <div class="rtt-box">
        RTT (Return To Tank):
        <span>${escapeHtml(fmtPlainNum(summary.rttLiters, 2))} LTRS &nbsp;=&nbsp; −KES ${escapeHtml(fmtMoneyVal(summary.rttAmount))}</span>
      </div>
      <div class="expected-box">
        <div class="lbl">Expected Total Sales</div>
        <div class="val">KES ${escapeHtml(fmtMoneyVal(summary.expectedTotalSales))}</div>
        <div class="sub">Fuel (${escapeHtml(fmtMoneyVal(summary.fuelTotal))}) + Lubes (${escapeHtml(fmtMoneyVal(summary.lubesTotal))}) + Gases (${escapeHtml(fmtMoneyVal(summary.gasesTotal))}) − RTT (${escapeHtml(fmtMoneyVal(summary.rttAmount))})</div>
      </div>
    </div>

    <!-- PAYMENTS -->
    <div class="payments-panel break-avoid">
      <div class="pay-title">Payments</div>
      <div class="pay-row">
        <span class="pay-label">Invoices Total (Credit)</span>
        <span class="pay-detail">${(() => {
          const annexCredit = buildCreditBreakdownLabel(data.salesAnnex || [], summary.lubesLines || [], summary.gasesLines || [])
          const baseText = summary.invoicesDetail || annexCredit.detail || "Credit / Fleet Customer Invoices"
          const mismatch =
            annexCredit.total > 0 && Math.abs(annexCredit.total - (summary.invoicesTotal || 0)) > 0.5
              ? ` <strong style="color:#b45309;background:#fef3c7;padding:1px 5px;border-radius:4px;">(POS Credit: KES ${escapeHtml(fmtMoneyVal(annexCredit.total))} — Click Re-Sync)</strong>`
              : ""
          return escapeHtml(baseText) + mismatch
        })()}</span>
        <span class="pay-total">KES ${escapeHtml(fmtMoneyVal(summary.invoicesTotal))}</span>
      </div>
      <div class="pay-row">
        <span class="pay-label">M-pesa Total</span>
        <span class="pay-detail">Safaricom Till / C2B / Express</span>
        <span class="pay-total">KES ${escapeHtml(fmtMoneyVal(summary.mpesaTotal))}</span>
      </div>
      <div class="pay-row">
        <span class="pay-label">Visa</span>
        <span class="pay-detail">${escapeHtml(summary.visaDetail || "Card Terminal Batch")}</span>
        <span class="pay-total">Total: KES ${escapeHtml(fmtMoneyVal(summary.visaTotal))}</span>
      </div>
      <div class="pay-row">
        <span class="pay-label">Expenses</span>
        <span class="pay-detail">${escapeHtml(summary.expensesDetail || "Approved Petty Cash Vouchers")}</span>
        <span class="pay-total">Total: KES ${escapeHtml(fmtMoneyVal(summary.expensesTotal))}</span>
      </div>
      <div class="pay-row">
        <span class="pay-label">Cash - Coins / Notes</span>
        <span class="pay-detail">Coins${summary.cashDropsTotal && summary.cashDropsTotal > 0 ? " (Diff)" : ""}: <strong>${escapeHtml(fmtMoneyVal(summary.cashCoins))}</strong> &nbsp;|&nbsp; ${summary.cashDropsTotal && summary.cashDropsTotal > 0 ? `Drops (${summary.cashDropsCount || 1}): ` : "Notes: "}<strong>${escapeHtml(fmtMoneyVal(summary.cashNotes))}</strong>${summary.cashDropsDetail ? ` <span style="color:#64748b;font-size:9px;">(${escapeHtml(summary.cashDropsDetail)})</span>` : ""}</span>
        <span class="pay-total">Total: KES ${escapeHtml(fmtMoneyVal(summary.cashTotal))}</span>
      </div>

      <div class="pay-actual-bar">
        <span style="font-size:10px;color:#475569;font-weight:700;">Invoices + M-Pesa + Visa + Expenses + Cash</span>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="actual-pill">Actual Total sales: KES ${escapeHtml(fmtMoneyVal(summary.actualTotalSales))}</span>
          <span class="var-pill" style="background:${Number(summary.variance.toFixed(2)) < -0.5 ? "#fee2e2" : Number(summary.variance.toFixed(2)) > 0.5 ? "#eff6ff" : "#dcfce7"};color:${Number(summary.variance.toFixed(2)) < -0.5 ? "#b91c1c" : Number(summary.variance.toFixed(2)) > 0.5 ? "#1d4ed8" : "#15803d"};border-color:${Number(summary.variance.toFixed(2)) < -0.5 ? "#fca5a5" : Number(summary.variance.toFixed(2)) > 0.5 ? "#93c5fd" : "#86efac"};">
            CASH VAR: ${Number(summary.variance.toFixed(2)) >= 0 ? "+" : ""}${escapeHtml(fmtMoneyVal(Number(summary.variance.toFixed(2))))} ${Number(summary.variance.toFixed(2)) < -0.5 ? "SHORT" : Number(summary.variance.toFixed(2)) > 0.5 ? "OVER" : "BALANCED"}
          </span>
          <span class="var-pill" style="background:${Math.abs(summary.meterVarianceLiters ?? diag.meterVsPosDiff) <= 0.1 ? "#dcfce7" : "#fef3c7"};color:${Math.abs(summary.meterVarianceLiters ?? diag.meterVsPosDiff) <= 0.1 ? "#15803d" : "#b45309"};border-color:${Math.abs(summary.meterVarianceLiters ?? diag.meterVsPosDiff) <= 0.1 ? "#86efac" : "#fcd34d"};">
            METER VAR: ${(summary.meterVarianceLiters ?? diag.meterVsPosDiff) >= 0 ? "+" : ""}${escapeHtml(fmtPlainNum(summary.meterVarianceLiters ?? diag.meterVsPosDiff, 2))} L
          </span>
        </div>
      </div>
    </div>

    <!-- SIGN-OFF FOOTER -->
    <div class="signoff-lines break-avoid">
      <div class="sign-row">
        <div class="sign-field"><span>Attendant Name:</span> ${escapeHtml(summary.attendantName)}</div>
        <div class="sign-field"><span>Sign:</span></div>
        <div class="sign-field"><span>Date:</span> ${escapeHtml(dateOut)}</div>
        <div class="sign-field"><span>Time out:</span> ${escapeHtml(summary.timeOut || fmtTimeShort(data.closingTime))}</div>
      </div>
      <div class="sign-field" style="padding-top:4px;">
        <span>Remarks/Variance:</span> Cash ${Number(summary.variance.toFixed(2)) >= 0 ? "+" : ""}KES ${escapeHtml(fmtMoneyVal(Number(summary.variance.toFixed(2))))} · Meter ${(summary.meterVarianceLiters ?? diag.meterVsPosDiff) >= 0 ? "+" : ""}${escapeHtml(fmtPlainNum(summary.meterVarianceLiters ?? diag.meterVsPosDiff, 2))} L${(summary.remarks || stripOpeningAuditTag(data.handoverNotes)) ? ` · ${escapeHtml(summary.remarks || stripOpeningAuditTag(data.handoverNotes))}` : ""}
      </div>
      <div class="sign-row" style="grid-template-columns: 1.5fr 1fr 1fr;">
        <div class="sign-field"><span>Checked By:</span> ${escapeHtml(summary.checkedBy || "")}</div>
        <div class="sign-field"><span>Sign:</span></div>
        <div class="sign-field"><span>Date:</span> ${escapeHtml(dateOut)}</div>
      </div>
    </div>
  </div>

  <!-- OPTIONAL PAGE 2: TANK DIP & ITEMIZED POS ANNEX -->
  <div id="annex-page" class="annex-sheet page-break annex-hidden">
    <div class="banner">
      <div>
        <h2>TECHNICAL TANK DIPSTICK &amp; POS SALES ANNEX</h2>
        <p>${escapeHtml(data.stationName)} · ${escapeHtml(data.pumpName)} (${escapeHtml(data.fuelName)}) · Printed ${escapeHtml(generatedAt)} EAT</p>
      </div>
      <span class="verdict-pill" style="background:${diag.verdict.bg};color:${diag.verdict.tone};border-color:${diag.verdict.border};">
        ${escapeHtml(diag.verdict.label)}
      </span>
    </div>

    <div class="annex-body">
      <div class="insight-grid break-avoid">
        ${diag.insights
          .map(
            (ins) => `<div class="insight ${ins.level}">
              <strong>${escapeHtml(ins.title)}</strong>
              <span>${escapeHtml(ins.detail)}</span>
            </div>`
          )
          .join("")}
      </div>

      <div class="two-col break-avoid">
        <div>
          <div class="section-title"><span>1. Underground Tank &amp; Dip Reconciliation</span></div>
          <table class="audit-tbl">
            <thead><tr><th>Metric</th><th class="num">Value</th><th class="num">Note</th></tr></thead>
            <tbody>
              <tr><td>Opening Dipstick</td><td class="num">${data.openingDipstick.toLocaleString()} L</td><td class="num">${data.openDipAuditDiff !== undefined ? `Δ ${data.openDipAuditDiff.toFixed(2)} L` : "Open"}</td></tr>
              <tr><td>+ Mid-Shift Refills</td><td class="num">+${data.midShiftRefillsLiters.toLocaleString()} L</td><td class="num">${escapeHtml((data.midShiftRefillCodes || []).join(", ") || "None")}</td></tr>
              <tr><td>− Meter Dispensed (Combined)</td><td class="num">−${data.meterSoldLiters.toFixed(2)} L</td><td class="num">POS ${data.posRecordedLiters.toFixed(2)} L</td></tr>
              <tr><td>= Expected Closing Dip</td><td class="num">${data.expectedClosingDipstick.toLocaleString()} L</td><td class="num">Book</td></tr>
              <tr><td>Physical Closing Dipstick</td><td class="num">${data.closingDipstick > 0 ? `${data.closingDipstick.toLocaleString()} L` : "Not Taken"}</td><td class="num">Wet Dip</td></tr>
              <tr class="total-row">
                <td>Tank Variance (Phys − Book)</td>
                <td class="num">${data.closingDipstick > 0 ? `${data.tankVarianceLiters >= 0 ? "+" : ""}${data.tankVarianceLiters.toFixed(2)} L` : "—"}</td>
                <td class="num">${data.closingDipstick > 0 ? escapeHtml(formatExactPrice(data.tankVarianceKes, { signed: true })) : "—"}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div>
          <div class="section-title"><span>2. Digital &amp; POS Verification</span></div>
          <table class="audit-tbl">
            <thead><tr><th>Channel</th><th class="num">System POS</th><th class="num">Declared Sheet</th></tr></thead>
            <tbody>
              <tr><td>POS Transactions</td><td class="num">${data.posSalesCount} tx</td><td class="num">${data.posRecordedLiters.toFixed(2)} L</td></tr>
              <tr><td>POS Total Fuel Value</td><td class="num">${escapeHtml(formatExactPrice(data.posTotalAmount))}</td><td class="num">${escapeHtml(formatExactPrice(summary.fuelTotal))}</td></tr>
              <tr><td>M-Pesa Collections</td><td class="num">${escapeHtml(formatExactPrice(data.mpesaSales))}</td><td class="num">${escapeHtml(formatExactPrice(summary.mpesaTotal))}</td></tr>
              <tr><td>Credit / Invoices</td><td class="num">${escapeHtml(formatExactPrice(data.creditSales))}</td><td class="num">${escapeHtml(formatExactPrice(summary.invoicesTotal))}</td></tr>
              <tr class="total-row">
                <td>Elapsed Shift Duration</td>
                <td class="num">${escapeHtml(diag.durationLabel)}</td>
                <td class="num">${diag.throughputLph.toFixed(1)} L/hr</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      ${
        hasSales
          ? `<div class="break-avoid">
              <div class="section-title">
                <span>3. Itemized POS Transactions &amp; M-Pesa Receipts (${salesRows.length}${(data.salesAnnex?.length || 0) > 120 ? "+" : ""})</span>
              </div>
              <table class="audit-tbl">
                <thead>
                  <tr><th>Receipt</th><th>Time</th><th>Method</th><th>M-Pesa Code / Customer</th><th class="num">Volume</th><th class="num">Amount</th></tr>
                </thead>
                <tbody>
                  ${salesRows
                    .map((s) => {
                      const amt = Number(s.total_amount ?? s.amount ?? 0)
                      const tStr = s.sale_time || s.created_at
                      const timeFormatted = tStr
                        ? new Date(tStr).toLocaleTimeString("en-KE", {
                            timeZone: "Africa/Nairobi",
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "—"
                      return `<tr>
                        <td><strong>${escapeHtml(s.sale_id_no || "SALE")}</strong></td>
                        <td>${escapeHtml(timeFormatted)}</td>
                        <td>${escapeHtml((s.payment_method || s.transaction_status || "CASH").toUpperCase())}</td>
                        <td style="font-family:ui-monospace,monospace;">${escapeHtml(s.mpesa_receipt_number || s.customer_mobile_no || "—")}</td>
                        <td class="num">${Number(s.liters_sold || 0).toFixed(2)} L</td>
                        <td class="num">${escapeHtml(formatCurrency(amt))}</td>
                      </tr>`
                    })
                    .join("")}
                </tbody>
              </table>
            </div>`
          : ""
      }
    </div>
  </div>

  <script>
    function toggleAnnex() {
      var el = document.getElementById('annex-page');
      var btn = document.getElementById('toggle-annex-btn');
      if (!el || !btn) return;
      var hidden = el.classList.contains('annex-hidden');
      if (hidden) {
        el.classList.remove('annex-hidden');
        btn.textContent = 'Hide Tank & POS Annex (1 Page Only)';
      } else {
        el.classList.add('annex-hidden');
        btn.textContent = 'Include Tank & POS Annex (Page 2)';
      }
    }
    ${autoPrint ? "window.addEventListener('load', function() { setTimeout(function() { window.print(); }, 250); });" : ""}
  </script>
</body>
</html>`

  const win = window.open("", "_blank", "width=1050,height=880")
  if (!win) return false
  win.document.open()
  win.document.write(html)
  win.document.close()
  return true
}

export interface PrintableShiftRecordLike {
  pump_shift_id: number
  pump_id?: number
  shift_id?: number
  attendant_id?: number | null
  station_id?: number | null
  is_closed: boolean
  opening_reading: number
  closing_reading?: number | null
  opening_time: string
  closing_time?: string | null
  amount_received?: number | null
  total_liters?: number | null
  total_sales?: number | null
  cash_sales?: number | null
  mpesa_sales?: number | null
  credit_sales?: number | null
  shift_expenses?: number | null
  opening_cash_float?: number | null
  opening_dipstick_reading?: number | null
  closing_dipstick_reading?: number | null
  closing_cash_float?: number | null
  fuel_price_per_liter?: number | null
  actual_cash_collected?: number | null
  cash_variance?: number | null
  handover_notes?: string | null
  pump?: { pump_name?: string; fuel_type?: { fuel_name?: string; color_code?: string; price_per_liter?: number } }
  shift?: { shift_name?: string }
  attendant?: { full_name?: string }
  station?: { station_name?: string; station_code?: string }
}

/**
 * Shared helper used by ShiftDetailsModal, ShiftsPage, ShiftHistoryPage, and AttendantsPage:
 * automatically replays saved [SHIFT_SUMMARY] multi-nozzle report OR aggregates sibling shifts + live Lubes/Gases for that attendant.
 */
export async function printShiftAuditFromRecord(
  client: SupabaseClient | null,
  shift: PrintableShiftRecordLike,
  siblingShiftsHint?: PrintableShiftRecordLike[]
): Promise<boolean> {
  const openAudit = parseOpeningAuditNotes(shift.handover_notes)
  const closeAudit = parseClosingAuditNotes(shift.handover_notes)
  let savedSummary = parseShiftSummaryNotes(shift.handover_notes)
  const cleanNote = stripOpeningAuditTag(shift.handover_notes)

  // If this shift doesn't have a multi-nozzle summary yet and we have DB access, check siblings in the same shift window
  let relatedShifts: PrintableShiftRecordLike[] = siblingShiftsHint && siblingShiftsHint.length > 0 ? siblingShiftsHint : [shift]
  if (!savedSummary && client && shift.attendant_id && shift.station_id && relatedShifts.length === 1) {
    const openMs = new Date(shift.opening_time).getTime()
    const winStart = new Date(openMs - 3 * 3_600_000).toISOString()
    const winEnd = new Date(openMs + 3 * 3_600_000).toISOString()
    const { data: sibs } = await client
      .from("pump_shifts")
      .select(
        "*, pump:pumps(pump_name, fuel_type:fuel_types(fuel_name, color_code, price_per_liter)), shift:shifts(*), attendant:users_new(full_name), station:stations(station_name, station_code)"
      )
      .eq("attendant_id", shift.attendant_id)
      .eq("station_id", shift.station_id)
      .eq("shift_id", shift.shift_id || 0)
      .eq("is_closed", shift.is_closed)
      .gte("opening_time", winStart)
      .lte("opening_time", winEnd)
    if (sibs && sibs.length > 1) {
      relatedShifts = sibs as PrintableShiftRecordLike[]
      for (const s of relatedShifts) {
        const parsed = parseShiftSummaryNotes(s.handover_notes)
        if (parsed) {
          savedSummary = parsed
          break
        }
      }
    }
  }

  const targetShiftIds = savedSummary?.pumpShiftIds?.length
    ? savedSummary.pumpShiftIds
    : relatedShifts.map((s) => s.pump_shift_id)

  let salesAnnex: PrintableShiftSaleItem[] = []
  let rawSalesRows: Array<PrintableShiftSaleItem & { sale_id?: number; pump_shift_id?: number | null }> = []
  let fetchedLubes: NonFuelLineItem[] = []
  let fetchedGases: NonFuelLineItem[] = []
  let fetchedExpenses: Array<{ amount: number; description?: string | null; category?: string | null }> = []
  let dropsSum = Number(savedSummary?.cashDropsTotal || 0)
  let dropsCount = Number(savedSummary?.cashDropsCount || 0)
  let dropsDetailStr = savedSummary?.cashDropsDetail || ""

  if (client) {
    const earliestOpen = relatedShifts.reduce(
      (min, s) => (new Date(s.opening_time).getTime() < new Date(min).getTime() ? s.opening_time : min),
      shift.opening_time
    )
    const latestClose = shift.closing_time || new Date().toISOString()

    const [salesByShiftRes, orphanSalesRes, lubesRes, gasesRes, expensesRes, rawDropsRes] = await Promise.all([
      client
        .from("sales")
        .select(
          "sale_id, pump_shift_id, sale_id_no, created_at, sale_time, payment_method, transaction_status, mpesa_receipt_number, customer_mobile_no, liters_sold, price_per_liter, amount, total_amount"
        )
        .in("pump_shift_id", targetShiftIds)
        .order("created_at", { ascending: true }),
      !savedSummary && shift.attendant_id && shift.station_id
        ? client
            .from("sales")
            .select(
              "sale_id, pump_shift_id, sale_id_no, created_at, sale_time, payment_method, transaction_status, mpesa_receipt_number, customer_mobile_no, liters_sold, price_per_liter, amount, total_amount"
            )
            .eq("attendant_id", shift.attendant_id)
            .eq("station_id", shift.station_id)
            .is("pump_shift_id", null)
            .gte("created_at", earliestOpen)
            .lte("created_at", latestClose)
            .order("created_at", { ascending: true })
        : Promise.resolve({ data: [] }),
      !savedSummary && shift.attendant_id
        ? client
            .from("lubricant_sales")
            .select("quantity, total_amount, payment_method, lubricant:lubricants(lubricant_name)")
            .eq("attendant_id", shift.attendant_id)
            .gte("created_at", earliestOpen)
            .lte("created_at", latestClose)
        : Promise.resolve({ data: [] }),
      !savedSummary && shift.attendant_id
        ? client
            .from("gas_sales")
            .select("quantity, total_amount, payment_method, gas:gases(gas_name)")
            .eq("attendant_id", shift.attendant_id)
            .gte("created_at", earliestOpen)
            .lte("created_at", latestClose)
        : Promise.resolve({ data: [] }),
      !savedSummary && shift.attendant_id
        ? client
            .from("expenses")
            .select("amount, description, category")
            .eq("created_by", shift.attendant_id)
            .gte("created_at", earliestOpen)
            .lte("created_at", latestClose)
        : Promise.resolve({ data: [] }),
      fetchCashDrops({
        stationId: shift.station_id || null,
        attendantId: shift.attendant_id || null,
        limit: 300,
      }),
    ])

    const targetSet = new Set(targetShiftIds)
    const earliestMs = new Date(earliestOpen).getTime()
    const closeWindowMs =
      shift.is_closed && !isShiftTempClosed(shift.handover_notes) && shift.closing_time
        ? new Date(shift.closing_time).getTime() + 15 * 60_000
        : Date.now() + 60_000
    const matchedDrops = (rawDropsRes?.drops || []).filter((d) => {
      if (d.pump_shift_id && targetSet.has(Number(d.pump_shift_id))) return true
      if (shift.attendant_id && Number(d.attendant_id) === shift.attendant_id) {
        const t = new Date(d.drop_time || d.created_at).getTime()
        return Number.isFinite(t) && t >= earliestMs - 5 * 60_000 && t <= closeWindowMs
      }
      return false
    })
    if (matchedDrops.length > 0) {
      dropsSum = Number(matchedDrops.reduce((s, d) => s + Number(d.drop_amount || 0), 0).toFixed(2))
      dropsCount = matchedDrops.length
      dropsDetailStr = matchedDrops
        .filter((d) => Number(d.drop_amount || 0) > 0)
        .map((d) => Number(d.drop_amount || 0).toLocaleString("en-KE"))
        .join(" + ")
    }

    const seenSaleIds = new Set<number>()
    const combinedSales: Array<PrintableShiftSaleItem & { sale_id?: number; pump_shift_id?: number | null }> = []
    for (const row of [...(salesByShiftRes.data || []), ...(orphanSalesRes.data || [])] as Array<
      PrintableShiftSaleItem & { sale_id?: number; pump_shift_id?: number | null }
    >) {
      if (row.sale_id && seenSaleIds.has(row.sale_id)) continue
      if (row.sale_id) seenSaleIds.add(row.sale_id)
      combinedSales.push(row)
    }
    rawSalesRows = combinedSales
    salesAnnex = combinedSales

    if (!savedSummary) {
      fetchedLubes = ((lubesRes.data || []) as Array<Record<string, unknown>>).map((row, idx) => {
        const lubObj = row.lubricant as { lubricant_name?: string } | Array<{ lubricant_name?: string }> | null
        const lubName = Array.isArray(lubObj) ? lubObj[0]?.lubricant_name : lubObj?.lubricant_name
        return {
          id: `db-lube-${idx}`,
          qty: Number(row.quantity || 1),
          item: lubName || "Lubricant",
          amount: Number(row.total_amount || 0),
          paymentMethod: String(row.payment_method || "cash"),
          source: "db" as const,
        }
      })
      fetchedGases = ((gasesRes.data || []) as Array<Record<string, unknown>>).map((row, idx) => {
        const gasObj = row.gas as { gas_name?: string } | Array<{ gas_name?: string }> | null
        const gasName = Array.isArray(gasObj) ? gasObj[0]?.gas_name : gasObj?.gas_name
        return {
          id: `db-gas-${idx}`,
          qty: Number(row.quantity || 1),
          item: gasName || "LPG Cylinder",
          amount: Number(row.total_amount || 0),
          paymentMethod: String(row.payment_method || "mpesa"),
          source: "db" as const,
        }
      })
      fetchedExpenses = ((expensesRes.data || []) as Array<Record<string, unknown>>).map((row) => ({
        amount: Number(row.amount || 0),
        description: row.description ? String(row.description) : null,
        category: row.category ? String(row.category) : null,
      }))
    }
  }

  const validSales = rawSalesRows.filter((s) => {
    const st = (s.transaction_status || "").toUpperCase()
    return st !== "FAILED" && st !== "CANCELLED" && st !== "PENDING"
  })

  // Always auto-construct a full DB-autofilled AttendantShiftSummaryRecord with Dual Nozzles (N1 & N2 per Pump) if no saved [SHIFT_SUMMARY] exists yet
  // If a [SHIFT_DRAFT] was saved before closing, apply its manual nozzle readings, lubes/gases, RTT, payments & sign-off fields!
  const savedDraft =
    !savedSummary
      ? relatedShifts
          .map((s) => parseShiftDraftNotes(s.handover_notes))
          .filter((d): d is NonNullable<typeof d> => Boolean(d && d.savedAt))
          .sort((a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime())[0] || null
      : null

  let resolvedSummary: AttendantShiftSummaryRecord | null = savedSummary
  if (!resolvedSummary) {
    const draftNozzleMap = new Map(
      (savedDraft?.nozzleDrafts || []).map((d) => [d.lineKey, d])
    )
    const nozzles: NozzleSummaryLine[] = relatedShifts.flatMap((s) => {
      const price = Number(s.fuel_price_per_liter || s.pump?.fuel_type?.price_per_liter || 0)
      const shiftSales = validSales.filter(
        (v) => v.pump_shift_id === s.pump_shift_id || (!v.pump_shift_id && s.pump_shift_id === shift.pump_shift_id)
      )
      const posLiters = shiftSales.reduce((acc, v) => {
        const ltrs = Number(v.liters_sold || 0)
        if (ltrs > 0) return acc + ltrs
        const amt = Number(v.total_amount ?? v.amount ?? 0)
        const rate = Number(v.price_per_liter || price || 0)
        return acc + (amt > 0 && rate > 0 ? amt / rate : 0)
      }, 0)
      const posAmt = shiftSales.reduce((acc, v) => acc + Number(v.total_amount ?? v.amount ?? 0), 0)

      const configured = getNozzlesForPump(s.pump_id || 0, {
        fuel_name: s.pump?.fuel_type?.fuel_name,
        price_per_liter: price,
        color_code: s.pump?.fuel_type?.color_code,
      })
      const [openN1, openN2] = resolvePumpDualNozzles({
        pumpShiftId: s.pump_shift_id,
        pumpId: s.pump_id || 0,
        openingReading: Number(s.opening_reading || 0),
        closingReading: s.closing_reading,
        fuelPrice: price,
        fuelName: s.pump?.fuel_type?.fuel_name,
        handoverNotes: s.handover_notes,
        configuredLabels: [configured[0].nozzleLabel, configured[1].nozzleLabel],
        configuredFuelNames: [configured[0].fuelName, configured[1].fuelName],
        configuredPrices: [configured[0].pricePerLiter, configured[1].pricePerLiter],
      })
      const shCloseAudit = parseClosingAuditNotes(s.handover_notes)
      const clsN1 = shCloseAudit?.nozzles?.find((n) => n.nozzleNumber === 1) || shCloseAudit?.nozzles?.[0]
      const clsN2 = shCloseAudit?.nozzles?.find((n) => n.nozzleNumber === 2) || shCloseAudit?.nozzles?.[1]

      const drfN1 = draftNozzleMap.get(`${s.pump_shift_id}-n1`)
      const drfN2 = draftNozzleMap.get(`${s.pump_shift_id}-n2`)
      const rttHere =
        savedDraft && s.pump_shift_id === shift.pump_shift_id
          ? parseFloat(savedDraft.rttLitersText) || 0
          : 0

      const n1Start = drfN1 ? parseFloat(drfN1.startMeterText) || openN1.physicalMeter : openN1.physicalMeter
      const n2Start = drfN2 ? parseFloat(drfN2.startMeterText) || openN2.physicalMeter : openN2.physicalMeter
      const n1Stop = drfN1 && drfN1.stopMeterText.trim() !== ""
        ? parseFloat(drfN1.stopMeterText) || n1Start
        : clsN1
          ? Number(clsN1.stopMeter)
          : s.is_closed && s.closing_reading != null && !clsN2
            ? Number(s.closing_reading) - openN2.physicalMeter
            : Number((n1Start + posLiters + rttHere).toFixed(3))
      const n2Stop = drfN2 && drfN2.stopMeterText.trim() !== ""
        ? parseFloat(drfN2.stopMeterText) || n2Start
        : clsN2
          ? Number(clsN2.stopMeter)
          : n2Start

      const n1Liters = Math.max(0, exactDecimalDiff(n1Stop, n1Start))
      const n2Liters = Math.max(0, exactDecimalDiff(n2Stop, n2Start))
      const n1Price = Number((drfN1 && parseFloat(drfN1.priceText)) || clsN1?.pricePerLiter || openN1.pricePerLiter || price)
      const n2Price = Number((drfN2 && parseFloat(drfN2.priceText)) || clsN2?.pricePerLiter || openN2.pricePerLiter || price)
      const autoN1Liters = Number((posLiters + rttHere).toFixed(3))
      const n1AutoStop = Number(clsN1?.autoStopMeter ?? Number((n1Start + autoN1Liters).toFixed(3)))
      const n2AutoStop = Number(clsN2?.autoStopMeter ?? n2Start)
      const n1VarLiters = Number((clsN1?.meterVarianceLiters ?? Number((n1Liters - autoN1Liters).toFixed(3))).toFixed(3))
      const n2VarLiters = Number((clsN2?.meterVarianceLiters ?? n2Liters).toFixed(3))

      return [
        {
          lineKey: `${s.pump_shift_id}-n1`,
          pumpShiftId: s.pump_shift_id,
          pumpId: s.pump_id || 0,
          nozzleNumber: 1,
          nozzleLabel: openN1.nozzleLabel,
          pumpName: s.pump?.pump_name || `Pump ${s.pump_shift_id}`,
          fuelName: openN1.fuelName || s.pump?.fuel_type?.fuel_name || "Fuel",
          fuelColor: s.pump?.fuel_type?.color_code,
          startMeter: n1Start,
          stopMeter: n1Stop,
          manualStopMeter: n1Stop,
          autoCloseMeter: n1AutoStop,
          autoStopLiters: autoN1Liters,
          totalLiters: n1Liters,
          meterVarianceLiters: n1VarLiters,
          meterVarianceKes: Number((n1VarLiters * n1Price).toFixed(2)),
          meterStatus:
            n1Start === 0 && n1Stop === 0 && autoN1Liters === 0
              ? "N/A"
              : Math.abs(n1VarLiters) <= 0.1
                ? "OK"
                : "VAR",
          pricePerLiter: n1Price,
          totalAmount: Number((n1Price > 0 && n1Liters > 0 ? n1Liters * n1Price : posAmt).toFixed(2)),
          openingTime: s.opening_time,
          posLiters,
          posAmount: posAmt,
        },
        {
          lineKey: `${s.pump_shift_id}-n2`,
          pumpShiftId: s.pump_shift_id,
          pumpId: s.pump_id || 0,
          nozzleNumber: 2,
          nozzleLabel: openN2.nozzleLabel,
          pumpName: s.pump?.pump_name || `Pump ${s.pump_shift_id}`,
          fuelName: openN2.fuelName || s.pump?.fuel_type?.fuel_name || "Fuel",
          fuelColor: s.pump?.fuel_type?.color_code,
          startMeter: n2Start,
          stopMeter: n2Stop,
          manualStopMeter: n2Stop,
          autoCloseMeter: n2AutoStop,
          autoStopLiters: 0,
          totalLiters: n2Liters,
          meterVarianceLiters: n2VarLiters,
          meterVarianceKes: Number((n2VarLiters * n2Price).toFixed(2)),
          meterStatus:
            n2Start === 0 && n2Stop === 0
              ? "N/A"
              : Math.abs(n2VarLiters) <= 0.1
                ? "OK"
                : "VAR",
          pricePerLiter: n2Price,
          totalAmount: Number((n2Liters * n2Price).toFixed(2)),
          openingTime: s.opening_time,
          posLiters: 0,
          posAmount: 0,
        },
      ]
    })
    const effectiveLubesLines = savedDraft?.lubesLines || fetchedLubes
    const effectiveGasesLines = savedDraft?.gasesLines || fetchedGases
    const fuelTotal = Number(nozzles.reduce((acc, n) => acc + n.totalAmount, 0).toFixed(2))
    const lubesTotal = Number(effectiveLubesLines.reduce((acc, l) => acc + Number(l.amount || 0), 0).toFixed(2))
    const gasesTotal = Number(effectiveGasesLines.reduce((acc, g) => acc + Number(g.amount || 0), 0).toFixed(2))
    const draftRttLiters = savedDraft ? parseFloat(savedDraft.rttLitersText) || 0 : 0
    const draftRttPrice = savedDraft ? parseFloat(savedDraft.rttPriceText) || nozzles[0]?.pricePerLiter || 0 : nozzles[0]?.pricePerLiter || 0
    const draftRttAmount = Number((draftRttLiters * draftRttPrice).toFixed(2))
    const grossTotalSales = Number((fuelTotal + lubesTotal + gasesTotal).toFixed(2))
    const expectedTotalSales = Math.max(0, Number((grossTotalSales - draftRttAmount).toFixed(2)))

    const creditFuel = validSales
      .filter((s) => isCreditSaleRow(s.payment_method, s.transaction_status))
      .reduce((sum, s) => sum + Number(s.total_amount ?? s.amount ?? 0), 0)
    const mpesaFuel = validSales
      .filter((s) => (s.payment_method || "").toLowerCase() === "mpesa" && !isCreditSaleRow(s.payment_method, s.transaction_status))
      .reduce((sum, s) => sum + Number(s.total_amount ?? s.amount ?? 0), 0)
    const visaFuel = validSales
      .filter((s) => isCardSaleRow(s.payment_method, s.transaction_status))
      .reduce((sum, s) => sum + Number(s.total_amount ?? s.amount ?? 0), 0)
    const cashFuel = validSales
      .filter((s) => {
        const m = (s.payment_method || "").toLowerCase()
        return m !== "mpesa" && !isCreditSaleRow(s.payment_method, s.transaction_status) && !isCardSaleRow(s.payment_method, s.transaction_status)
      })
      .reduce((sum, s) => sum + Number(s.total_amount ?? s.amount ?? 0), 0)

    const creditLubes = effectiveLubesLines.filter((l) => isCreditSaleRow(l.paymentMethod, null)).reduce((s, l) => s + l.amount, 0)
    const creditGases = effectiveGasesLines.filter((g) => isCreditSaleRow(g.paymentMethod, null)).reduce((s, g) => s + g.amount, 0)
    const mpesaLubes = fetchedLubes.filter((l) => (l.paymentMethod || "").toLowerCase() === "mpesa").reduce((s, l) => s + l.amount, 0)
    const mpesaGases = fetchedGases.filter((g) => (g.paymentMethod || "").toLowerCase() === "mpesa").reduce((s, g) => s + g.amount, 0)
    const visaLubes = fetchedLubes
      .filter((l) => isCardSaleRow(l.paymentMethod, null))
      .reduce((s, l) => s + l.amount, 0)
    const visaGases = fetchedGases
      .filter((g) => isCardSaleRow(g.paymentMethod, null))
      .reduce((s, g) => s + g.amount, 0)
    const cashLubes = fetchedLubes
      .filter((l) => {
        const m = (l.paymentMethod || "").toLowerCase()
        return m !== "mpesa" && !isCreditSaleRow(l.paymentMethod, null) && !isCardSaleRow(l.paymentMethod, null)
      })
      .reduce((s, l) => s + l.amount, 0)
    const cashGases = fetchedGases
      .filter((g) => {
        const m = (g.paymentMethod || "").toLowerCase()
        return m !== "mpesa" && !isCreditSaleRow(g.paymentMethod, null) && !isCardSaleRow(g.paymentMethod, null)
      })
      .reduce((s, g) => s + g.amount, 0)

    const savedCreditSum = relatedShifts.reduce((acc, s) => acc + Number(s.credit_sales || 0), 0)
    const savedMpesaSum = relatedShifts.reduce((acc, s) => acc + Number(s.mpesa_sales || 0), 0)
    const savedExpenseSum = relatedShifts.reduce((acc, s) => acc + Number(s.shift_expenses || 0), 0)
    const savedCashSum = relatedShifts.reduce(
      (acc, s) => acc + Number(s.actual_cash_collected ?? s.amount_received ?? 0),
      0
    )

    const dbExpTotal = fetchedExpenses.reduce((acc, e) => acc + e.amount, 0)
    const dbExpDetail = fetchedExpenses
      .filter((e) => e.amount > 0)
      .map((e) => String(e.amount))
      .join(" + ")

    const totalPosCreditInfo = buildCreditBreakdownLabel(validSales, effectiveLubesLines, effectiveGasesLines)
    const totalPosCredit = creditFuel + creditLubes + creditGases
    const draftInvoicesRaw = savedDraft?.invoicesText?.trim() ?? ""
    const invoicesTotal =
      savedDraft && draftInvoicesRaw !== ""
        ? Number((parseFloat(draftInvoicesRaw) || 0).toFixed(2))
        : Number((savedCreditSum > 0 ? savedCreditSum : totalPosCredit).toFixed(2))
    const mpesaTotal = savedDraft
      ? Number((parseFloat(savedDraft.mpesaText) || 0).toFixed(2))
      : Number((savedMpesaSum > 0 ? savedMpesaSum : mpesaFuel + mpesaLubes + mpesaGases).toFixed(2))
    const visaTotal = savedDraft
      ? Number((parseFloat(savedDraft.visaTotalText) || 0).toFixed(2))
      : Number((visaFuel + visaLubes + visaGases).toFixed(2))
    const expensesTotal = savedDraft
      ? Number((parseFloat(savedDraft.expensesTotalText) || 0).toFixed(2))
      : Number((savedExpenseSum > 0 ? savedExpenseSum : dbExpTotal).toFixed(2))
    const draftCashCoins = savedDraft ? parseFloat(savedDraft.cashCoinsText) || 0 : 0
    const draftCashNotes = savedDraft ? parseFloat(savedDraft.cashNotesText) || 0 : 0
    const expectedCashRemaining = Math.max(
      0,
      Number((expectedTotalSales - invoicesTotal - mpesaTotal - visaTotal - expensesTotal).toFixed(2))
    )
    const fallbackCashTotal = Number((savedCashSum > 0 ? savedCashSum : cashFuel + cashLubes + cashGases).toFixed(2))

    let resolvedCoins = draftCashCoins
    let resolvedNotes = draftCashNotes
    let cashTotal = fallbackCashTotal

    if (dropsSum > 0) {
      resolvedNotes = dropsSum
      resolvedCoins = Math.max(0, Number((expectedCashRemaining - dropsSum).toFixed(2)))
      cashTotal = Number((resolvedNotes + resolvedCoins).toFixed(2))
    } else if (savedDraft) {
      cashTotal = Number((draftCashCoins + draftCashNotes).toFixed(2))
    } else {
      resolvedCoins = 0
      resolvedNotes = fallbackCashTotal
    }

    const actualTotalSales = Number((invoicesTotal + mpesaTotal + visaTotal + expensesTotal + cashTotal).toFixed(2))
    const totalManualL = Number(nozzles.reduce((acc, n) => acc + n.totalLiters, 0).toFixed(3))
    const totalAutoL = Number(nozzles.reduce((acc, n) => acc + (n.autoStopLiters ?? n.posLiters ?? 0), 0).toFixed(3))
    const totalMeterVarL = Number((totalManualL - totalAutoL).toFixed(3))
    const totalMeterVarKes = Number(nozzles.reduce((acc, n) => acc + (n.meterVarianceKes ?? 0), 0).toFixed(2))
    const shiftNameUpper = (shift.shift?.shift_name || "SHIFT").replace(/\s*shift\s*/i, "").trim().toUpperCase() || "SHIFT"

    resolvedSummary = {
      version: 1,
      attendantId: shift.attendant_id || 0,
      attendantName: shift.attendant?.full_name || "Attendant",
      stationId: shift.station_id || 0,
      stationName: shift.station?.station_name || "Station",
      stationCode: shift.station?.station_code,
      shiftId: shift.shift_id || null,
      shiftWindow: shiftNameUpper,
      shiftDate: fmtDateShort(shift.opening_time),
      timeIn: fmtTimeShort(shift.opening_time),
      timeOut: savedDraft?.timeOutText || (shift.closing_time ? fmtTimeShort(shift.closing_time) : "Live Open"),
      pumpShiftIds: targetShiftIds,
      nozzles,
      fuelTotal,
      totalAutoLiters: totalAutoL,
      totalManualLiters: totalManualL,
      meterVarianceLiters: totalMeterVarL,
      meterVarianceKes: totalMeterVarKes,
      lubesLines: effectiveLubesLines,
      lubesTotal,
      gasesLines: effectiveGasesLines,
      gasesTotal,
      rttLiters: draftRttLiters,
      rttPricePerLiter: draftRttPrice,
      rttAmount: draftRttAmount,
      grossTotalSales,
      expectedTotalSales,
      invoicesDetail: totalPosCreditInfo.detail || "",
      invoicesTotal,
      mpesaTotal,
      visaDetail: savedDraft?.visaDetailText || (visaTotal > 0 ? String(visaTotal) : ""),
      visaTotal,
      expensesDetail: savedDraft?.expensesDetailText || dbExpDetail || (expensesTotal > 0 ? String(expensesTotal) : ""),
      expensesTotal,
      cashCoins: resolvedCoins,
      cashNotes: resolvedNotes,
      cashTotal,
      cashDropsTotal: dropsSum,
      cashDropsCount: dropsCount,
      cashDropsDetail: dropsDetailStr,
      actualTotalSales,
      variance: Number((actualTotalSales - expectedTotalSales).toFixed(2)),
      checkedBy: savedDraft?.checkedByText || "",
      remarks: savedDraft?.remarks || cleanNote,
      recordedAt: savedDraft?.savedAt || shift.closing_time || new Date().toISOString(),
    }
  } else if (dropsSum > 0) {
    // Enrich historical saved summaries with total cash drops = Notes and remaining cash = Coins (Diff)
    const adjNotes = dropsSum
    const adjCoins = Math.max(0, Number((resolvedSummary.cashTotal - dropsSum).toFixed(2)))
    resolvedSummary = {
      ...resolvedSummary,
      cashCoins: resolvedSummary.cashDropsTotal ? resolvedSummary.cashCoins : resolvedSummary.cashCoins === 0 ? adjCoins : resolvedSummary.cashCoins,
      cashNotes: resolvedSummary.cashDropsTotal ? resolvedSummary.cashNotes : resolvedSummary.cashCoins === 0 ? adjNotes : resolvedSummary.cashNotes,
      cashDropsTotal: dropsSum,
      cashDropsCount: dropsCount,
      cashDropsDetail: dropsDetailStr,
    }
  }

  const exactPrice = Number(
    closeAudit?.exactFuelPrice ||
      shift.fuel_price_per_liter ||
      shift.pump?.fuel_type?.price_per_liter ||
      0
  )
  const closingMeter = Number(shift.closing_reading ?? closeAudit?.physicalClosingMeter ?? shift.opening_reading)
  const meterSoldLiters = resolvedSummary
    ? resolvedSummary.nozzles.reduce((acc, n) => acc + n.totalLiters, 0)
    : Number(shift.total_liters ?? closeAudit?.meterSoldLiters ?? Math.max(0, closingMeter - shift.opening_reading))
  const posRecordedLiters = Number(
    validSales.reduce((sum, s) => {
      const ltrs = Number(s.liters_sold || 0)
      if (ltrs > 0) return sum + ltrs
      const amt = Number(s.total_amount ?? s.amount ?? 0)
      const rate = Number(s.price_per_liter || exactPrice || 0)
      return sum + (amt > 0 && rate > 0 ? amt / rate : 0)
    }, 0)
  )
  const posTotalAmount = Number(
    validSales.reduce((sum, s) => sum + Number(s.total_amount ?? s.amount ?? 0), 0)
  )
  const mpesaFromSales = validSales
    .filter((s) => (s.payment_method || "").toLowerCase() === "mpesa")
    .reduce((sum, s) => sum + Number(s.total_amount ?? s.amount ?? 0), 0)
  const creditFromSales = validSales
    .filter((s) => isCreditSaleRow(s.payment_method, s.transaction_status))
    .reduce((sum, s) => sum + Number(s.total_amount ?? s.amount ?? 0), 0)
  const cashFromSales = validSales
    .filter((s) => {
      const m = (s.payment_method || "").toLowerCase()
      return m !== "mpesa" && !isCreditSaleRow(s.payment_method, s.transaction_status) && !isCardSaleRow(s.payment_method, s.transaction_status)
    })
    .reduce((sum, s) => sum + Number(s.total_amount ?? s.amount ?? 0), 0)

  const mpesaSales = resolvedSummary ? resolvedSummary.mpesaTotal : Number(shift.mpesa_sales ?? mpesaFromSales)
  const creditSales = resolvedSummary ? resolvedSummary.invoicesTotal : Number(shift.credit_sales ?? creditFromSales)
  const shiftExpenses = resolvedSummary ? resolvedSummary.expensesTotal : Number(shift.shift_expenses ?? 0)
  const declaredTotalSales = resolvedSummary
    ? resolvedSummary.expectedTotalSales
    : Number(shift.total_sales ?? (posTotalAmount || meterSoldLiters * exactPrice))
  const expectedCashSales = resolvedSummary
    ? Math.max(0, Number((resolvedSummary.expectedTotalSales - resolvedSummary.mpesaTotal - resolvedSummary.invoicesTotal - resolvedSummary.visaTotal - resolvedSummary.expensesTotal).toFixed(2)))
    : Number(shift.cash_sales ?? closeAudit?.expectedCashSales ?? Math.max(0, declaredTotalSales - mpesaSales - creditSales - shiftExpenses))
  const actualCashCollected = resolvedSummary
    ? resolvedSummary.cashTotal
    : Number(shift.actual_cash_collected ?? shift.amount_received ?? 0)
  const cashVariance = resolvedSummary
    ? resolvedSummary.variance
    : Number(shift.cash_variance ?? closeAudit?.cashVariance ?? actualCashCollected - expectedCashSales)

  const openingDipstick = Number(shift.opening_dipstick_reading ?? openAudit?.physicalDipLiters ?? 0)
  const closingDipstick = Number(shift.closing_dipstick_reading ?? closeAudit?.physicalClosingDipLiters ?? 0)
  const midShiftRefillsLiters = Number(closeAudit?.midShiftRefillsLiters ?? 0)
  const expectedClosingDipstick = Number(
    closeAudit?.expectedClosingDipLiters ?? Math.max(0, openingDipstick + midShiftRefillsLiters - meterSoldLiters)
  )
  const tankVarianceLiters =
    closingDipstick > 0 ? Number(closeAudit?.tankVarianceLiters ?? closingDipstick - expectedClosingDipstick) : 0
  const tankVarianceKes = exactPrice > 0 ? tankVarianceLiters * exactPrice : 0

  return openPrintableCloseShiftReport({
    pumpShiftId: shift.pump_shift_id,
    isClosed: shift.is_closed && !isShiftTempClosed(shift.handover_notes),
    stationName: shift.station?.station_name || "Station",
    stationCode: shift.station?.station_code,
    pumpName: resolvedSummary ? `${resolvedSummary.nozzles.length} Nozzle(s)` : shift.pump?.pump_name || "Pump",
    fuelName: shift.pump?.fuel_type?.fuel_name || "Fuel",
    fuelColor: shift.pump?.fuel_type?.color_code,
    shiftWindow: shift.shift?.shift_name || "Shift",
    attendantName: shift.attendant?.full_name || "Attendant",
    openingTime: shift.opening_time,
    closingTime: shift.closing_time,
    openingMeter: Number(shift.opening_reading || 0),
    closingMeter,
    autoExpectedClosingMeter: closeAudit?.autoClosingMeter,
    meterSoldLiters,
    posRecordedLiters,
    posSalesCount: validSales.length || closeAudit?.posSalesCount || 0,
    exactFuelPrice: exactPrice,
    openingDipstick,
    closingDipstick,
    midShiftRefillsLiters,
    midShiftRefillCodes: openAudit?.latestRefillCode ? [openAudit.latestRefillCode] : undefined,
    expectedClosingDipstick,
    tankVarianceLiters,
    tankVarianceKes,
    openMeterAuditDiff: openAudit?.meterDiff,
    openDipAuditDiff: openAudit?.dipDiffLiters,
    declaredTotalSales,
    posTotalAmount,
    mpesaSales,
    creditSales,
    posCashSales: cashFromSales,
    shiftExpenses,
    expectedCashSales,
    actualCashCollected,
    cashVariance,
    openingCashFloat: Number(shift.opening_cash_float || 0),
    closingCashFloat: Number(shift.closing_cash_float || 0),
    attendantSummary: resolvedSummary,
    handoverNotes: cleanNote,
    salesAnnex,
  })
}
