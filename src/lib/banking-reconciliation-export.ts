import { exportStyledExcel } from "@/lib/credit-export"
import { formatCurrency } from "@/lib/utils"
import type {
  BankDepositRecord,
  CashDropRecord,
  DebtorPaymentForBank,
  OverallReconciliationSummary,
} from "@/lib/cash-drops-banking"

export async function exportSuperReconciliationExcel(params: {
  stationLabel: string
  fromDate: string
  toDate: string
  summary: OverallReconciliationSummary
  drops: CashDropRecord[]
  deposits: BankDepositRecord[]
  debtorPayments: DebtorPaymentForBank[]
}): Promise<void> {
  const { stationLabel, fromDate, toDate, summary, drops, deposits, debtorPayments } = params

  await exportStyledExcel({
    companyName: "ALPHA ENERGY TREASURY SUITE",
    reportTitle: "Cash Drops, Debtors & Bank Reconciliation",
    reportSubtitle: `${stationLabel} · Period ${fromDate} to ${toDate}`,
    dateRangeText: `${fromDate} → ${toDate}`,
    fileName: `bank-cash-reconciliation-${fromDate}-to-${toDate}`,
    accentColorHex: "071B45",
    summaryItems: [
      { label: "Forecourt Cash Sales", value: formatCurrency(summary.forecourtCashSales) },
      { label: "Attendant Drops", value: formatCurrency(summary.cashDropsTotal) },
      { label: "Debtor Cash + Bank", value: formatCurrency(summary.debtorCashAndCheque + summary.debtorBankEft) },
      { label: "Banked Deposits", value: formatCurrency(summary.totalDepositedToBank) },
      { label: "Unbanked Safe Cash", value: formatCurrency(summary.unbankedCashInSafe) },
    ],
    columns: [
      { header: "Date", key: "dateKey", width: 14, align: "center", type: "text" },
      { header: "Forecourt Cash", key: "forecourtCashSales", width: 18, align: "right", type: "currency" },
      { header: "Attendant Drops", key: "cashDropsTotal", width: 18, align: "right", type: "currency" },
      { header: "Drops #", key: "cashDropsCount", width: 10, align: "center", type: "number" },
      { header: "Shift Close Cash", key: "closingCashCollected", width: 18, align: "right", type: "currency" },
      { header: "Debtor Cash/Cheque", key: "debtorCashAndCheque", width: 18, align: "right", type: "currency" },
      { header: "Debtor Bank EFT", key: "debtorBankEft", width: 18, align: "right", type: "currency" },
      { header: "Paid Expenses", key: "paidExpenses", width: 16, align: "right", type: "currency" },
      { header: "Expected Cash Pool", key: "expectedCashPoolToBank", width: 18, align: "right", type: "currency" },
      { header: "Deposited to Bank", key: "bankedAmount", width: 18, align: "right", type: "currency" },
      { header: "Statement Confirmed", key: "bankStatementConfirmed", width: 18, align: "right", type: "currency" },
      { header: "Unbanked Safe", key: "unbankedCashSafe", width: 18, align: "right", type: "currency" },
      { header: "Bank Variance", key: "bankVariance", width: 18, align: "right", type: "currency" },
    ],
    rows: summary.dailyRows.map((r) => ({ ...r })),
    totalsRow: {
      dateKey: `TOTAL (${summary.dailyRows.length} days) · ${drops.length} drops · ${deposits.length} bank slips · ${debtorPayments.length} debtor txns`,
      forecourtCashSales: summary.forecourtCashSales,
      cashDropsTotal: summary.cashDropsTotal,
      cashDropsCount: summary.cashDropsCount,
      closingCashCollected: summary.dailyRows.reduce((s, r) => s + r.closingCashCollected, 0),
      debtorCashAndCheque: summary.debtorCashAndCheque,
      debtorBankEft: summary.debtorBankEft,
      paidExpenses: summary.paidExpenses,
      expectedCashPoolToBank: summary.expectedTotalCashPool,
      bankedAmount: summary.totalDepositedToBank,
      bankStatementConfirmed: summary.totalBankStatementConfirmed,
      unbankedCashSafe: summary.unbankedCashInSafe,
      bankVariance: summary.bankReconciliationVariance,
    },
  })
}

export function printSuperReconciliationReport(params: {
  stationLabel: string
  schema: string
  fromDate: string
  toDate: string
  summary: OverallReconciliationSummary
  drops: CashDropRecord[]
  deposits: BankDepositRecord[]
  debtorPayments: DebtorPaymentForBank[]
}): void {
  const win = window.open("", "_blank")
  if (!win) return

  const safe = (v: unknown) =>
    String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")

  const { stationLabel, schema, fromDate, toDate, summary, drops, deposits, debtorPayments } = params

  const dailyRowsHtml = summary.dailyRows
    .map(
      (r) => `
      <tr>
        <td><strong>${safe(r.dateKey)}</strong></td>
        <td class="num">${safe(formatCurrency(r.forecourtCashSales))}</td>
        <td class="num">${safe(formatCurrency(r.cashDropsTotal))} (${r.cashDropsCount})</td>
        <td class="num">${safe(formatCurrency(r.debtorCashAndCheque))}</td>
        <td class="num">${safe(formatCurrency(r.debtorBankEft))}</td>
        <td class="num">${safe(formatCurrency(r.paidExpenses))}</td>
        <td class="num"><strong>${safe(formatCurrency(r.expectedCashPoolToBank))}</strong></td>
        <td class="num">${safe(formatCurrency(r.bankedAmount))}</td>
        <td class="num">${safe(formatCurrency(r.bankStatementConfirmed))}</td>
        <td class="num" style="color:${r.unbankedCashSafe > 5 ? "#b45309" : "#047857"};">${safe(formatCurrency(r.unbankedCashSafe))}</td>
        <td class="num" style="color:${r.bankVariance < -5 ? "#b91c1c" : "#047857"};">${r.bankVariance >= 0 ? "+" : ""}${safe(formatCurrency(r.bankVariance))}</td>
      </tr>`
    )
    .join("")

  const dropsHtml = drops
    .slice(0, 40)
    .map(
      (d) => `
      <tr>
        <td>${safe(d.drop_code || `DRP-${d.drop_id}`)}</td>
        <td>${safe(d.attendant?.full_name || `Attendant #${d.attendant_id}`)}</td>
        <td>${safe(new Date(d.drop_time || d.created_at).toLocaleString("en-KE", { dateStyle: "short", timeStyle: "short" }))}</td>
        <td class="num">${safe(formatCurrency(d.cash_sales_at_drop))}</td>
        <td class="num"><strong>${safe(formatCurrency(d.drop_amount))}</strong></td>
        <td class="num">${safe(formatCurrency(d.remaining_cash_in_hand))}</td>
        <td>${safe(d.received_by_name || "Office")}</td>
        <td>${safe(d.status.toUpperCase())}</td>
      </tr>`
    )
    .join("")

  const depositsHtml = deposits
    .slice(0, 30)
    .map(
      (dep) => `
      <tr>
        <td>${safe(dep.deposit_code || `BNK-${dep.deposit_id}`)}</td>
        <td>${safe(dep.deposit_date)}</td>
        <td>${safe(dep.bank_name)} ${dep.bank_slip_ref ? `(${safe(dep.bank_slip_ref)})` : ""}</td>
        <td class="num">${safe(formatCurrency(dep.expected_amount))}</td>
        <td class="num"><strong>${safe(formatCurrency(dep.deposited_amount))}</strong></td>
        <td class="num">${dep.bank_statement_amount != null ? safe(formatCurrency(dep.bank_statement_amount)) : "Pending"}</td>
        <td>${safe(dep.reconciliation_status.toUpperCase())}</td>
      </tr>`
    )
    .join("")

  win.document.open()
  win.document.write(`<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>Treasury &amp; Bank Reconciliation (${safe(fromDate)} to ${safe(toDate)})</title>
<style>
  @page { size: A4 landscape; margin: 10mm; }
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; font-size: 10px; margin: 0; }
  .banner { background: linear-gradient(135deg, #071b45 0%, #1d4ed8 60%, #059669 100%); color: #fff; padding: 14px 18px; border-radius: 10px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
  .banner h1 { margin: 0; font-size: 16px; letter-spacing: 0.4px; }
  .banner p { margin: 3px 0 0; opacity: 0.88; font-size: 10.5px; }
  .kpi-grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; margin-bottom: 12px; }
  .kpi { border: 1px solid #dbeafe; border-radius: 8px; padding: 8px 10px; background: #f8faff; }
  .kpi span { display: block; font-size: 8.5px; font-weight: 700; color: #475569; text-transform: uppercase; }
  .kpi strong { display: block; font-size: 12.5px; margin-top: 3px; color: #071b45; }
  h2 { font-size: 11.5px; margin: 12px 0 5px; color: #071b45; text-transform: uppercase; border-bottom: 2px solid #e2e8f0; padding-bottom: 3px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
  th { background: #071b45; color: #fff; padding: 5px 6px; text-align: left; font-size: 9px; text-transform: uppercase; }
  th.num, td.num { text-align: right; font-family: Consolas, monospace; }
  td { border-bottom: 1px solid #e2e8f0; padding: 4px 6px; font-size: 9.5px; }
  tr:nth-child(even) td { background: #f8fafc; }
  .footer { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; margin-top: 16px; font-size: 10px; }
  .sig { border-top: 1px solid #334155; padding-top: 4px; margin-top: 22px; }
  @media print { .no-print { display: none; } }
</style>
</head>
<body>
  <div class="banner">
    <div>
      <h1>EXECUTIVE CASH DROPS, DEBTORS &amp; BANK RECONCILIATION SHEET</h1>
      <p>${safe(stationLabel)} · Schema: ${safe(schema)} · Window: ${safe(fromDate)} to ${safe(toDate)}</p>
    </div>
    <div style="text-align:right;font-size:10px;">
      <div><strong>Printed:</strong> ${safe(new Date().toLocaleString("en-KE"))}</div>
      <div><strong>Bank Variance:</strong> ${summary.bankReconciliationVariance >= 0 ? "+" : ""}${safe(formatCurrency(summary.bankReconciliationVariance))}</div>
    </div>
  </div>

  <div class="kpi-grid">
    <div class="kpi"><span>Forecourt Cash Sales</span><strong>${safe(formatCurrency(summary.forecourtCashSales))}</strong></div>
    <div class="kpi"><span>Attendant Cash Drops</span><strong>${safe(formatCurrency(summary.cashDropsTotal))} (${summary.cashDropsCount})</strong></div>
    <div class="kpi"><span>Debtor Cash &amp; Bank</span><strong>${safe(formatCurrency(summary.debtorCashAndCheque + summary.debtorBankEft))}</strong></div>
    <div class="kpi"><span>Net Pool to Bank</span><strong>${safe(formatCurrency(summary.expectedTotalCashPool))}</strong></div>
    <div class="kpi"><span>Total Banked Deposits</span><strong>${safe(formatCurrency(summary.totalDepositedToBank))}</strong></div>
    <div class="kpi"><span>Unbanked Safe Cash</span><strong>${safe(formatCurrency(summary.unbankedCashInSafe))}</strong></div>
  </div>

  <h2>1. Daily Cash Pool, Debtor Collections &amp; Bank Reconciliation Matrix</h2>
  <table>
    <thead>
      <tr>
        <th>Date</th>
        <th class="num">Forecourt Cash</th>
        <th class="num">Cash Drops</th>
        <th class="num">Debtor Cash/Chq</th>
        <th class="num">Debtor Bank EFT</th>
        <th class="num">Expenses</th>
        <th class="num">Expected Safe Pool</th>
        <th class="num">Banked Slip</th>
        <th class="num">Stmt Confirmed</th>
        <th class="num">Unbanked Safe</th>
        <th class="num">Variance</th>
      </tr>
    </thead>
    <tbody>${dailyRowsHtml || `<tr><td colspan="11" style="text-align:center;">No transactions in period</td></tr>`}</tbody>
  </table>

  <h2>2. Individual Attendant Cash Drops (${drops.length} total, showing latest 40)</h2>
  <table>
    <thead>
      <tr>
        <th>Drop Code</th><th>Attendant</th><th>Time</th><th class="num">Cash Sold</th><th class="num">Drop Amount</th><th class="num">Left w/ Attendant</th><th>Received By</th><th>Status</th>
      </tr>
    </thead>
    <tbody>${dropsHtml || `<tr><td colspan="8" style="text-align:center;">No cash drops recorded</td></tr>`}</tbody>
  </table>

  <h2>3. Daily Bank Deposit Slips (${deposits.length} total · Debtor Receipts Included: ${debtorPayments.length})</h2>
  <table>
    <thead>
      <tr>
        <th>Deposit Code</th><th>Date</th><th>Bank &amp; Slip Ref</th><th class="num">Expected Pool</th><th class="num">Deposited</th><th class="num">Bank Stmt</th><th>Status</th>
      </tr>
    </thead>
    <tbody>${depositsHtml || `<tr><td colspan="7" style="text-align:center;">No bank deposits recorded</td></tr>`}</tbody>
  </table>

  <div class="footer">
    <div class="sig"><strong>Prepared By (Accounts / Cashier):</strong><br/>Sign &amp; Date</div>
    <div class="sig"><strong>Station Manager Verification:</strong><br/>Sign &amp; Date</div>
    <div class="sig"><strong>Director / Internal Audit Approval:</strong><br/>Sign &amp; Date</div>
  </div>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`)
  win.document.close()
}
