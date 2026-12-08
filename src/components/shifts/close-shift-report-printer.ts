"use client"

import { formatCurrency, formatDateTime, formatExactPrice } from "@/lib/utils"
import { parseOpeningAuditNotes, parseClosingAuditNotes, stripOpeningAuditTag } from "@/lib/shift-intelligence"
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

/**
 * Open a crisp, ultra-intelligent, multi-section printable A4 Close Shift Audit Report
 * in a clean print-ready window and automatically trigger browser Print / Save PDF.
 */
export function openPrintableCloseShiftReport(
  data: PrintableCloseShiftReportData,
  autoPrint = true
): boolean {
  const diag = buildShiftDiagnostics(data)
  const generatedAt = new Date().toLocaleString("en-KE", {
    timeZone: "Africa/Nairobi",
    dateStyle: "medium",
    timeStyle: "short",
  })

  const salesRows = (data.salesAnnex || []).slice(0, 120)
  const hasSales = salesRows.length > 0

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Close Shift Audit Report · #${escapeHtml(data.pumpShiftId)} · ${escapeHtml(data.stationName)}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: 'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif;
    background: #eef2ff;
    color: #0f172a;
    padding: 20px;
    font-size: 11.5px;
    line-height: 1.45;
  }
  .toolbar {
    max-width: 980px;
    margin: 0 auto 14px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    background: #ffffff;
    border: 1px solid #cbd5e1;
    border-radius: 14px;
    padding: 10px 16px;
    box-shadow: 0 4px 16px rgba(15, 23, 42, 0.08);
  }
  .toolbar button {
    border: none;
    border-radius: 10px;
    padding: 8px 16px;
    font-weight: 800;
    font-size: 12px;
    cursor: pointer;
  }
  .btn-print { background: linear-gradient(135deg, #059669, #2563eb); color: #fff; }
  .btn-close { background: #f1f5f9; color: #334155; }
  .sheet {
    max-width: 980px;
    margin: 0 auto;
    background: #ffffff;
    border-radius: 18px;
    border: 1px solid #e2e8f0;
    overflow: hidden;
    box-shadow: 0 12px 40px rgba(15, 35, 95, 0.12);
  }
  .banner {
    background: linear-gradient(135deg, #0f172a 0%, #1d4ed8 55%, #059669 100%);
    color: #ffffff;
    padding: 22px 26px;
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 16px;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .brand-kicker {
    font-size: 10px;
    letter-spacing: 0.14em;
    font-weight: 800;
    color: #a7f3d0;
    text-transform: uppercase;
    margin-bottom: 4px;
  }
  .banner h1 { font-size: 20px; font-weight: 900; letter-spacing: -0.02em; }
  .banner p { font-size: 11.5px; color: #e2e8f0; margin-top: 3px; }
  .verdict-pill {
    padding: 6px 12px;
    border-radius: 999px;
    font-size: 10px;
    font-weight: 900;
    letter-spacing: 0.05em;
    border: 1px solid;
    display: inline-block;
    text-transform: uppercase;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .body { padding: 20px 26px; display: flex; flex-direction: column; gap: 16px; }
  .meta-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 10px;
  }
  .meta-box {
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    padding: 9px 11px;
  }
  .meta-box .k { font-size: 9.5px; font-weight: 800; text-transform: uppercase; color: #64748b; }
  .meta-box .v { font-size: 12.5px; font-weight: 900; color: #0f172a; margin-top: 2px; }
  .meta-box .s { font-size: 10px; color: #475569; margin-top: 1px; }
  .kpi-strip {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 10px;
  }
  .kpi {
    border-radius: 12px;
    padding: 10px 12px;
    border: 1px solid #e2e8f0;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .kpi.blue { background: #eff6ff; border-color: #bfdbfe; }
  .kpi.green { background: #ecfdf5; border-color: #a7f3d0; }
  .kpi.purple { background: #f5f3ff; border-color: #ddd6fe; }
  .kpi.amber { background: #fffbeb; border-color: #fde68a; }
  .kpi.rose { background: #fff1f2; border-color: #fecdd3; }
  .kpi .lbl { font-size: 9.5px; font-weight: 800; text-transform: uppercase; color: #475569; }
  .kpi .val { font-size: 15px; font-weight: 900; font-family: ui-monospace, monospace; margin-top: 3px; color: #0f172a; }
  .kpi .sub { font-size: 9.5px; color: #64748b; margin-top: 2px; }
  .section-title {
    font-size: 11px;
    font-weight: 900;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: #1e293b;
    padding-bottom: 5px;
    border-bottom: 2px solid #e2e8f0;
    margin-bottom: 8px;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; }
  th {
    background: #f1f5f9;
    color: #334155;
    font-size: 9.5px;
    font-weight: 800;
    text-transform: uppercase;
    padding: 7px 9px;
    text-align: left;
    border-bottom: 1px solid #cbd5e1;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  td { padding: 6.5px 9px; border-bottom: 1px solid #f1f5f9; }
  .num { text-align: right; font-family: ui-monospace, monospace; font-weight: 700; }
  .total-row td { background: #f8fafc; font-weight: 900; border-top: 2px solid #cbd5e1; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .insight-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .insight {
    border-radius: 10px;
    padding: 9px 11px;
    border: 1px solid;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .insight.ok { background: #f0fdf4; border-color: #bbf7d0; }
  .insight.warn { background: #fffbeb; border-color: #fde68a; }
  .insight.alert { background: #fef2f2; border-color: #fecaca; }
  .insight strong { font-size: 11px; display: block; margin-bottom: 2px; }
  .insight span { font-size: 10.2px; color: #334155; }
  .notes-box {
    background: #f8fafc;
    border: 1px dashed #cbd5e1;
    border-radius: 12px;
    padding: 10px 14px;
    font-size: 11px;
  }
  .sign-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; margin-top: 10px; }
  .sign-box { border-top: 1.5px solid #475569; padding-top: 6px; }
  .sign-box .role { font-size: 10px; font-weight: 800; color: #0f172a; }
  .sign-box .name { font-size: 9.5px; color: #64748b; }
  .footer-bar {
    background: #f8fafc;
    border-top: 1px solid #e2e8f0;
    padding: 9px 26px;
    display: flex;
    justify-content: space-between;
    font-size: 9.5px;
    color: #64748b;
  }
  @media print {
    body { background: #ffffff; padding: 0; }
    .toolbar { display: none !important; }
    .sheet { box-shadow: none; border: none; border-radius: 0; max-width: 100%; }
    .break-avoid { break-inside: avoid; page-break-inside: avoid; }
    .page-break { page-break-before: always; }
  }
</style>
</head>
<body>
  <div class="toolbar">
    <div>
      <strong>Close Shift Audit Report Ready · Shift #${escapeHtml(data.pumpShiftId)}</strong>
      <span style="color:#64748b;font-size:11px;margin-left:8px;">Print or choose "Save as PDF" in your print dialog</span>
    </div>
    <div style="display:flex;gap:8px;">
      <button type="button" class="btn-print" onclick="window.print()">Print / Save PDF Report</button>
      <button type="button" class="btn-close" onclick="window.close()">Close</button>
    </div>
  </div>

  <div class="sheet">
    <!-- Banner -->
    <div class="banner">
      <div>
        <div class="brand-kicker">ALPHA ENERGY PETROLEUM · EXECUTIVE SHIFT CLOSE AUDIT REPORT</div>
        <h1>${escapeHtml(data.stationName)}${data.stationCode ? ` (${escapeHtml(data.stationCode)})` : ""} · ${escapeHtml(data.pumpName)}</h1>
        <p>${escapeHtml(data.fuelName)} (${data.exactFuelPrice > 0 ? `${formatExactPrice(data.exactFuelPrice)}/L` : "Rate N/A"}) · ${escapeHtml(data.shiftWindow)} · Attendant: <strong>${escapeHtml(data.attendantName)}</strong></p>
      </div>
      <div style="text-align:right;">
        <span class="verdict-pill" style="background:${diag.verdict.bg};color:${diag.verdict.tone};border-color:${diag.verdict.border};">
          ${escapeHtml(diag.verdict.label)}
        </span>
        <div style="margin-top:8px;font-size:11px;color:#e2e8f0;">
          <div>Shift Ref: <strong style="color:#fff;">#${escapeHtml(data.pumpShiftId)}</strong> · ${data.isClosed ? "FINAL CLOSED" : "DRAFT AUDIT"}</div>
          <div>Generated: ${escapeHtml(generatedAt)} EAT</div>
        </div>
      </div>
    </div>

    <div class="body">
      <!-- Shift Metadata -->
      <div class="meta-grid break-avoid">
        <div class="meta-box">
          <div class="k">Shift Opened</div>
          <div class="v">${escapeHtml(formatDateTime(data.openingTime))}</div>
          <div class="s">Open Float: ${escapeHtml(formatCurrency(data.openingCashFloat))}</div>
        </div>
        <div class="meta-box">
          <div class="k">Shift Closed</div>
          <div class="v">${escapeHtml(data.closingTime ? formatDateTime(data.closingTime) : "Live Handover Draft")}</div>
          <div class="s">Close Float: ${escapeHtml(formatCurrency(data.closingCashFloat))}</div>
        </div>
        <div class="meta-box">
          <div class="k">Elapsed &amp; Velocity</div>
          <div class="v">${escapeHtml(diag.durationLabel)}</div>
          <div class="s">${diag.throughputLph.toFixed(1)} L/hr avg flow</div>
        </div>
        <div class="meta-box">
          <div class="k">POS Tickets Linked</div>
          <div class="v">${data.posSalesCount} Sale(s)</div>
          <div class="s">Avg Ticket: ${escapeHtml(formatCurrency(diag.avgTicketKes))}</div>
        </div>
      </div>

      <!-- 5 Financial & Volume Executive KPI Strip -->
      <div class="kpi-strip break-avoid">
        <div class="kpi blue">
          <div class="lbl">Volume Dispensed</div>
          <div class="val">${data.meterSoldLiters.toFixed(2)} L</div>
          <div class="sub">POS: ${data.posRecordedLiters.toFixed(2)} L</div>
        </div>
        <div class="kpi purple">
          <div class="lbl">Total Pump Sales</div>
          <div class="val">${escapeHtml(formatExactPrice(data.declaredTotalSales))}</div>
          <div class="sub">Meter Val: ${escapeHtml(formatCurrency(diag.meterTheoreticalValue))}</div>
        </div>
        <div class="kpi green">
          <div class="lbl">M-Pesa + Credit</div>
          <div class="val">${escapeHtml(formatCurrency(data.mpesaSales + data.creditSales))}</div>
          <div class="sub">M-Pesa ${diag.mpesaSharePct}% · Credit ${escapeHtml(formatCurrency(data.creditSales))}</div>
        </div>
        <div class="kpi amber">
          <div class="lbl">Expected vs Handed</div>
          <div class="val">${escapeHtml(formatExactPrice(data.actualCashCollected))}</div>
          <div class="sub">Expected: ${escapeHtml(formatExactPrice(data.expectedCashSales))}</div>
        </div>
        <div class="kpi ${data.cashVariance < -0.5 ? "rose" : data.cashVariance > 0.5 ? "blue" : "green"}">
          <div class="lbl">Net Cash Variance</div>
          <div class="val">${escapeHtml(formatExactPrice(data.cashVariance, { signed: true }))}</div>
          <div class="sub">${data.cashVariance < -0.5 ? "Cash Shortage" : data.cashVariance > 0.5 ? "Cash Surplus" : "Balanced"}</div>
        </div>
      </div>

      <!-- Intelligent Audit Diagnostics -->
      <div class="break-avoid">
        <div class="section-title">
          <span>Intelligent Shift Audit &amp; Anomaly Diagnostics</span>
          <span style="color:#64748b;font-weight:700;">Automated Telemetry Check</span>
        </div>
        <div class="insight-grid">
          ${diag.insights
            .map(
              (ins) => `<div class="insight ${ins.level}">
              <strong>${escapeHtml(ins.title)}</strong>
              <span>${escapeHtml(ins.detail)}</span>
            </div>`
            )
            .join("")}
        </div>
      </div>

      <!-- Dual Side-by-Side Reconciliation Tables -->
      <div class="two-col break-avoid">
        <div>
          <div class="section-title"><span>1. Nozzle Meter &amp; Tank Dip Reconciliation</span></div>
          <table>
            <thead>
              <tr><th>Metric</th><th class="num">Value</th><th class="num">Audit / Note</th></tr>
            </thead>
            <tbody>
              <tr><td>Opening Meter Reading</td><td class="num">${data.openingMeter.toFixed(2)} L</td><td class="num">${data.openMeterAuditDiff !== undefined ? `Open Δ ${data.openMeterAuditDiff.toFixed(2)} L` : "Baseline"}</td></tr>
              <tr><td>Physical Closing Meter</td><td class="num">${data.closingMeter.toFixed(2)} L</td><td class="num">${data.autoExpectedClosingMeter !== undefined ? `Auto ${data.autoExpectedClosingMeter.toFixed(2)} L` : "—"}</td></tr>
              <tr class="total-row"><td>Total Meter Dispensed</td><td class="num">${data.meterSoldLiters.toFixed(2)} L</td><td class="num">vs POS ${diag.meterVsPosDiff >= 0 ? "+" : ""}${diag.meterVsPosDiff.toFixed(2)} L</td></tr>
              <tr><td>Opening Tank Dipstick</td><td class="num">${data.openingDipstick.toLocaleString()} L</td><td class="num">${data.openDipAuditDiff !== undefined ? `Open Δ ${data.openDipAuditDiff.toFixed(2)} L` : "Stock Open"}</td></tr>
              <tr><td>+ Mid-Shift Tank Refills</td><td class="num">+${data.midShiftRefillsLiters.toLocaleString()} L</td><td class="num">${escapeHtml((data.midShiftRefillCodes || []).join(", ") || "None")}</td></tr>
              <tr><td>= Expected Closing Dip</td><td class="num">${data.expectedClosingDipstick.toLocaleString()} L</td><td class="num">Book Closing</td></tr>
              <tr><td>Physical Closing Dipstick</td><td class="num">${data.closingDipstick > 0 ? `${data.closingDipstick.toLocaleString()} L` : "Not Taken"}</td><td class="num">Wet Dip</td></tr>
              <tr class="total-row">
                <td>Tank Variance (Phys − Book)</td>
                <td class="num" style="color:${data.tankVarianceLiters < -5 ? "#dc2626" : "#059669"};">${data.closingDipstick > 0 ? `${data.tankVarianceLiters >= 0 ? "+" : ""}${data.tankVarianceLiters.toFixed(2)} L` : "—"}</td>
                <td class="num">${data.closingDipstick > 0 ? escapeHtml(formatExactPrice(data.tankVarianceKes, { signed: true })) : "—"}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div>
          <div class="section-title"><span>2. Financial Tender &amp; Cash Waterfall</span></div>
          <table>
            <thead>
              <tr><th>Settlement Channel / Item</th><th class="num">Amount (KES)</th><th class="num">Share / Remark</th></tr>
            </thead>
            <tbody>
              <tr><td>Meter Revenue (L × Exact Price)</td><td class="num">${escapeHtml(formatExactPrice(diag.meterTheoreticalValue))}</td><td class="num">@ ${escapeHtml(formatExactPrice(data.exactFuelPrice))}/L</td></tr>
              <tr><td>Declared Total Pump Sales</td><td class="num">${escapeHtml(formatExactPrice(data.declaredTotalSales))}</td><td class="num">Spread ${escapeHtml(formatExactPrice(diag.revenueGap, { signed: true }))}</td></tr>
              <tr><td>System POS Sales (${data.posSalesCount} tx)</td><td class="num">${escapeHtml(formatExactPrice(data.posTotalAmount))}</td><td class="num">${data.posRecordedLiters.toFixed(2)} L</td></tr>
              <tr><td>Less: M-Pesa Digital Collections</td><td class="num" style="color:#059669;">−${escapeHtml(formatExactPrice(data.mpesaSales))}</td><td class="num">${diag.mpesaSharePct}% Digital</td></tr>
              <tr><td>Less: Fleet / Corporate Credit</td><td class="num" style="color:#7c3aed;">−${escapeHtml(formatExactPrice(data.creditSales))}</td><td class="num">Credit Account</td></tr>
              <tr><td>Less: Authorized Shift Expenses</td><td class="num" style="color:#dc2626;">−${escapeHtml(formatExactPrice(data.shiftExpenses))}</td><td class="num">Petty Outflow</td></tr>
              <tr class="total-row"><td>Expected Physical Cash Sales</td><td class="num">${escapeHtml(formatExactPrice(data.expectedCashSales))}</td><td class="num">POS Cash: ${escapeHtml(formatCurrency(data.posCashSales))}</td></tr>
              <tr><td>Actual Physical Cash Handed In</td><td class="num" style="color:#1d4ed8;">${escapeHtml(formatExactPrice(data.actualCashCollected))}</td><td class="num">Counted Drawer</td></tr>
              <tr class="total-row">
                <td>Final Handover Cash Variance</td>
                <td class="num" style="color:${data.cashVariance < -0.5 ? "#dc2626" : data.cashVariance > 0.5 ? "#1d4ed8" : "#059669"};">${escapeHtml(formatExactPrice(data.cashVariance, { signed: true }))}</td>
                <td class="num">${data.cashVariance < -0.5 ? "SHORTAGE" : data.cashVariance > 0.5 ? "SURPLUS" : "EXACT"}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      ${
        data.handoverNotes
          ? `<div class="notes-box break-avoid">
              <strong>Attendant Handover Observations &amp; Variance Notes:</strong>
              <p style="margin-top:4px;color:#334155;">${escapeHtml(data.handoverNotes)}</p>
            </div>`
          : ""
      }

      ${
        hasSales
          ? `<div class="break-avoid">
              <div class="section-title">
                <span>3. Itemized POS Transactions &amp; M-Pesa Receipts Annex (${salesRows.length}${
              (data.salesAnnex?.length || 0) > 120 ? "+" : ""
            } Shown)</span>
                <span style="color:#64748b;font-weight:700;">Verified Against DB Sales</span>
              </div>
              <table>
                <thead>
                  <tr>
                    <th>POS Receipt</th>
                    <th>Time</th>
                    <th>Method</th>
                    <th>M-Pesa Code / Customer</th>
                    <th class="num">Volume</th>
                    <th class="num">Amount</th>
                  </tr>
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

      <!-- Formal Sign-Off -->
      <div class="break-avoid">
        <div class="section-title"><span>4. Formal Handover Sign-Off &amp; Verification</span></div>
        <div class="sign-grid">
          <div class="sign-box">
            <div class="role">Outgoing Pump Attendant</div>
            <div class="name">${escapeHtml(data.attendantName)} · Sig &amp; Date: ____________________</div>
          </div>
          <div class="sign-box">
            <div class="role">Incoming Relieving Attendant</div>
            <div class="name">Name &amp; Signature: ____________________________</div>
          </div>
          <div class="sign-box">
            <div class="role">Station Manager / Auditor</div>
            <div class="name">Verified By &amp; Stamp: _________________________</div>
          </div>
        </div>
      </div>
    </div>

    <div class="footer-bar">
      <span>Alpha Energy Forecourt Management System · Shift #${escapeHtml(data.pumpShiftId)}</span>
      <span>Printed ${escapeHtml(generatedAt)} EAT</span>
    </div>
  </div>

  ${autoPrint ? `<script>window.addEventListener('load', () => { setTimeout(() => { window.print(); }, 250); });</script>` : ""}
</body>
</html>`

  const win = window.open("", "_blank", "width=1050,height=860")
  if (!win) return false
  win.document.open()
  win.document.write(html)
  win.document.close()
  return true
}


export interface PrintableShiftRecordLike {
  pump_shift_id: number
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
 * Shared helper used by ShiftDetailsModal, ShiftsPage, and ShiftHistoryPage:
 * fetches itemized POS sales for the given shift and opens the ultra printable Close Shift report.
 */
export async function printShiftAuditFromRecord(
  client: SupabaseClient | null,
  shift: PrintableShiftRecordLike
): Promise<boolean> {
  const openAudit = parseOpeningAuditNotes(shift.handover_notes)
  const closeAudit = parseClosingAuditNotes(shift.handover_notes)
  const cleanNote = stripOpeningAuditTag(shift.handover_notes)

  let salesAnnex: PrintableShiftSaleItem[] = []
  if (client) {
    const { data } = await client
      .from("sales")
      .select(
        "sale_id_no, created_at, sale_time, payment_method, transaction_status, mpesa_receipt_number, customer_mobile_no, liters_sold, price_per_liter, amount, total_amount"
      )
      .eq("pump_shift_id", shift.pump_shift_id)
      .order("created_at", { ascending: true })
    salesAnnex = (data || []) as PrintableShiftSaleItem[]
  }

  const validSales = salesAnnex.filter((s) => {
    const st = (s.transaction_status || "").toUpperCase()
    return st !== "FAILED" && st !== "CANCELLED" && st !== "PENDING"
  })

  const exactPrice = Number(
    closeAudit?.exactFuelPrice ||
      shift.fuel_price_per_liter ||
      shift.pump?.fuel_type?.price_per_liter ||
      0
  )
  const closingMeter = Number(shift.closing_reading ?? closeAudit?.physicalClosingMeter ?? shift.opening_reading)
  const meterSoldLiters = Number(
    shift.total_liters ?? closeAudit?.meterSoldLiters ?? Math.max(0, closingMeter - shift.opening_reading)
  )
  const posRecordedLiters = Number(
    closeAudit?.posRecordedLiters ??
      validSales.reduce((sum, s) => {
        const ltrs = Number(s.liters_sold || 0)
        if (ltrs > 0) return sum + ltrs
        const amt = Number(s.total_amount ?? s.amount ?? 0)
        const rate = Number(s.price_per_liter || exactPrice || 0)
        return sum + (amt > 0 && rate > 0 ? amt / rate : 0)
      }, 0)
  )
  const posTotalAmount = Number(
    closeAudit?.posTotalAmount ??
      validSales.reduce((sum, s) => sum + Number(s.total_amount ?? s.amount ?? 0), 0)
  )
  const mpesaFromSales = validSales
    .filter((s) => (s.payment_method || "").toLowerCase() === "mpesa")
    .reduce((sum, s) => sum + Number(s.total_amount ?? s.amount ?? 0), 0)
  const creditFromSales = validSales
    .filter((s) => (s.payment_method || "").toLowerCase() === "credit")
    .reduce((sum, s) => sum + Number(s.total_amount ?? s.amount ?? 0), 0)
  const cashFromSales = validSales
    .filter((s) => {
      const m = (s.payment_method || "").toLowerCase()
      return m !== "mpesa" && m !== "credit"
    })
    .reduce((sum, s) => sum + Number(s.total_amount ?? s.amount ?? 0), 0)

  const mpesaSales = Number(shift.mpesa_sales ?? mpesaFromSales)
  const creditSales = Number(shift.credit_sales ?? creditFromSales)
  const shiftExpenses = Number(shift.shift_expenses ?? 0)
  const declaredTotalSales = Number(shift.total_sales ?? (posTotalAmount || meterSoldLiters * exactPrice))
  const expectedCashSales = Number(
    shift.cash_sales ??
      closeAudit?.expectedCashSales ??
      Math.max(0, declaredTotalSales - mpesaSales - creditSales - shiftExpenses)
  )
  const actualCashCollected = Number(shift.actual_cash_collected ?? shift.amount_received ?? 0)
  const cashVariance = Number(shift.cash_variance ?? closeAudit?.cashVariance ?? actualCashCollected - expectedCashSales)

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
    isClosed: shift.is_closed,
    stationName: shift.station?.station_name || "Station",
    stationCode: shift.station?.station_code,
    pumpName: shift.pump?.pump_name || "Pump",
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
    posSalesCount: closeAudit?.posSalesCount ?? validSales.length,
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
    handoverNotes: cleanNote,
    salesAnnex,
  })
}
