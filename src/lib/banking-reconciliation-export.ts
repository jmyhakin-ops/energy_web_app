import { exportUltraMultiSheetExcel } from "@/lib/ultra-excel-export"
import { loadTaxConfig } from "@/lib/tax-settings"
import { formatCurrency } from "@/lib/utils"
import {
  type BankDepositRecord,
  type CashDropRecord,
  type DebtorPaymentForBank,
  type OverallReconciliationSummary,
  buildBankAccountSummaries,
  toEatDateKey,
} from "@/lib/cash-drops-banking"

export async function exportSuperReconciliationExcel(params: {
  companyName?: string
  stationLabel: string
  fromDate: string
  toDate: string
  summary: OverallReconciliationSummary
  drops?: CashDropRecord[]
  deposits: BankDepositRecord[]
  debtorPayments: DebtorPaymentForBank[]
}): Promise<void> {
  const { stationLabel, fromDate, toDate, summary, drops = [], deposits, debtorPayments } = params
  const taxCfg = loadTaxConfig()
  const resolvedCompany =
    (params.companyName && params.companyName.trim()) ||
    taxCfg.companyDisplayName ||
    stationLabel ||
    "SERVICE STATION ENTERPRISE"

  const bankAccounts = buildBankAccountSummaries(deposits)

  const sheets = [
    {
      sheetName: "1. Executive Summary",
      title: "Manager Office Banking & Bank Statement Position",
      subtitle: "Bank Accounts Summary & Cash-to-Bank Variance",
      tabColorHex: "071B45",
      accentColorHex: "071B45",
      summaryItems: [
        { label: "Expected Pool to Bank", value: formatCurrency(summary.expectedTotalCashPool) },
        { label: "Bank Deposit Slips", value: formatCurrency(summary.totalDepositedToBank) },
        { label: "Statement Confirmed", value: formatCurrency(summary.totalBankStatementConfirmed) },
        { label: "Unbanked Safe Cash", value: formatCurrency(summary.unbankedCashInSafe) },
        { label: "Bank Variance", value: formatCurrency(summary.bankReconciliationVariance) },
      ],
      columns: [
        { header: "Bank Institution", key: "bankName", minWidth: 22, align: "left" as const, type: "text" as const },
        { header: "Account Number", key: "accountNumber", minWidth: 18, align: "center" as const, type: "text" as const },
        { header: "Deposit Slips #", key: "depositCount", minWidth: 14, align: "center" as const, type: "number" as const },
        { header: "Deposited Per Slips", key: "totalDeposited", minWidth: 20, align: "right" as const, type: "currency" as const },
        { header: "Statement Confirmed", key: "totalStatementConfirmed", minWidth: 20, align: "right" as const, type: "currency" as const },
        { header: "Pending Stmt Match", key: "pendingCount", minWidth: 16, align: "center" as const, type: "number" as const },
        { header: "Last Deposit Date", key: "lastDepositDate", minWidth: 16, align: "center" as const, type: "text" as const },
      ],
      rows: bankAccounts.map((acc) => ({
        bankName: acc.bankName,
        accountNumber: acc.accountNumber || "Default Corporate A/C",
        depositCount: acc.depositCount,
        totalDeposited: acc.totalDeposited,
        totalStatementConfirmed: acc.totalStatementConfirmed,
        pendingCount: acc.pendingCount,
        lastDepositDate: acc.lastDepositDate || "—",
      })),
      totalsRow: {
        bankName: `TOTAL ACROSS ${bankAccounts.length} BANK ACCOUNT(S)`,
        accountNumber: "",
        depositCount: bankAccounts.reduce((s, a) => s + a.depositCount, 0),
        totalDeposited: bankAccounts.reduce((s, a) => s + a.totalDeposited, 0),
        totalStatementConfirmed: bankAccounts.reduce((s, a) => s + a.totalStatementConfirmed, 0),
        pendingCount: bankAccounts.reduce((s, a) => s + a.pendingCount, 0),
        lastDepositDate: "",
      },
    },
    {
      sheetName: "2. Cash-Bank Matrix",
      title: "Daily Cash Book vs Bank Deposits & Statements",
      subtitle: `${stationLabel} · ${fromDate} to ${toDate}`,
      tabColorHex: "1D4ED8",
      accentColorHex: "1D4ED8",
      summaryItems: [
        { label: "Forecourt Cash Sales", value: formatCurrency(summary.forecourtCashSales) },
        { label: "Debtor Cash + Bank EFT", value: formatCurrency(summary.debtorCashAndCheque + summary.debtorBankEft) },
        { label: "Paid Expenses", value: formatCurrency(summary.paidExpenses) },
        { label: "Banked Deposits", value: formatCurrency(summary.totalDepositedToBank) },
        { label: "Unbanked Balance", value: formatCurrency(summary.unbankedCashInSafe) },
      ],
      columns: [
        { header: "Date", key: "dateKey", minWidth: 14, align: "center" as const, type: "text" as const },
        { header: "Forecourt Cash", key: "forecourtCashSales", minWidth: 18, align: "right" as const, type: "currency" as const },
        { header: "Shift Close Cash", key: "closingCashCollected", minWidth: 18, align: "right" as const, type: "currency" as const },
        { header: "Debtor Cash/Cheque", key: "debtorCashAndCheque", minWidth: 18, align: "right" as const, type: "currency" as const },
        { header: "Debtor Bank EFT", key: "debtorBankEft", minWidth: 18, align: "right" as const, type: "currency" as const },
        { header: "Paid Expenses", key: "paidExpenses", minWidth: 16, align: "right" as const, type: "currency" as const },
        { header: "Expected Pool to Bank", key: "expectedCashPoolToBank", minWidth: 20, align: "right" as const, type: "currency" as const },
        { header: "Deposited to Bank", key: "bankedAmount", minWidth: 18, align: "right" as const, type: "currency" as const },
        { header: "Statement Confirmed", key: "bankStatementConfirmed", minWidth: 20, align: "right" as const, type: "currency" as const },
        { header: "Unbanked Safe", key: "unbankedCashSafe", minWidth: 18, align: "right" as const, type: "currency" as const },
        { header: "Bank Variance", key: "bankVariance", minWidth: 18, align: "right" as const, type: "currency" as const },
      ],
      rows: summary.dailyRows.map((r) => ({ ...r })),
      totalsRow: {
        dateKey: `TOTAL (${summary.dailyRows.length} days)`,
        forecourtCashSales: summary.forecourtCashSales,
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
    },
    {
      sheetName: "3. Bank Deposit Slips",
      title: "Manager Corporate Bank Deposit Slips & Matching",
      subtitle: `${deposits.length} bank slip(s) recorded`,
      tabColorHex: "059669",
      accentColorHex: "059669",
      summaryItems: [
        { label: "Total Slips", value: String(deposits.length) },
        { label: "Reconciled Slips", value: String(deposits.filter((d) => d.reconciliation_status === "reconciled").length) },
        { label: "Pending Match", value: String(deposits.filter((d) => d.reconciliation_status === "pending").length) },
        { label: "Total Deposited", value: formatCurrency(deposits.reduce((s, d) => s + Number(d.deposited_amount || 0), 0)) },
      ],
      columns: [
        { header: "Deposit Code", key: "depositCode", minWidth: 16, align: "center" as const, type: "text" as const },
        { header: "Deposit Date", key: "depositDate", minWidth: 14, align: "center" as const, type: "text" as const },
        { header: "Bank Name", key: "bankName", minWidth: 20, align: "left" as const, type: "text" as const },
        { header: "Account No.", key: "accountNumber", minWidth: 16, align: "left" as const, type: "text" as const },
        { header: "Slip / EFT Ref", key: "slipRef", minWidth: 18, align: "left" as const, type: "text" as const },
        { header: "Source Channel", key: "sourceType", minWidth: 18, align: "left" as const, type: "text" as const },
        { header: "Deposited Amt", key: "depositedAmt", minWidth: 18, align: "right" as const, type: "currency" as const },
        { header: "Statement Amt", key: "stmtAmt", minWidth: 18, align: "right" as const, type: "currency" as const },
        { header: "Variance", key: "variance", minWidth: 16, align: "right" as const, type: "currency" as const },
        { header: "Status", key: "status", minWidth: 15, align: "center" as const, type: "text" as const },
        { header: "Manager / By", key: "depositedBy", minWidth: 18, align: "left" as const, type: "text" as const },
        { header: "Notes", key: "notes", minWidth: 24, align: "left" as const, type: "text" as const },
      ],
      rows: deposits.map((d) => ({
        depositCode: d.deposit_code || `BNK-${d.deposit_id}`,
        depositDate: d.deposit_date,
        bankName: d.bank_name,
        accountNumber: d.account_number || "—",
        slipRef: d.bank_slip_ref || "—",
        sourceType: (d.source_type || "daily_banking").replace(/_/g, " ").toUpperCase(),
        depositedAmt: Number(d.deposited_amount || 0),
        stmtAmt: d.bank_statement_amount != null ? Number(d.bank_statement_amount) : 0,
        variance:
          d.bank_statement_amount != null
            ? Number(d.bank_statement_amount) - Number(d.deposited_amount || 0)
            : 0,
        status: d.reconciliation_status.toUpperCase(),
        depositedBy: d.deposited_by_name || "Manager",
        notes: d.notes || "—",
      })),
      totalsRow: {
        depositCode: `TOTAL (${deposits.length} slips)`,
        depositDate: "",
        bankName: "",
        accountNumber: "",
        slipRef: "",
        sourceType: "",
        depositedAmt: deposits.reduce((s, d) => s + Number(d.deposited_amount || 0), 0),
        stmtAmt: deposits.reduce(
          (s, d) => s + (d.bank_statement_amount != null ? Number(d.bank_statement_amount) : 0),
          0
        ),
        variance: deposits.reduce(
          (s, d) =>
            s +
            (d.bank_statement_amount != null
              ? Number(d.bank_statement_amount) - Number(d.deposited_amount || 0)
              : 0),
          0
        ),
        status: "",
        depositedBy: "",
        notes: "",
      },
    },
    {
      sheetName: "4. Debtor Collections",
      title: "Credit Customer Debt Settlements (Cash / Cheque / Bank EFT)",
      subtitle: `${debtorPayments.length} debtor receipt(s)`,
      tabColorHex: "7C3AED",
      accentColorHex: "7C3AED",
      summaryItems: [
        { label: "Total Debtor Receipts", value: String(debtorPayments.length) },
        { label: "Debtor Cash + Cheque", value: formatCurrency(summary.debtorCashAndCheque) },
        { label: "Debtor Bank EFT", value: formatCurrency(summary.debtorBankEft) },
        {
          label: "Combined Total",
          value: formatCurrency(debtorPayments.reduce((s, p) => s + Number(p.amount || 0), 0)),
        },
      ],
      columns: [
        { header: "Receipt Date", key: "dateKey", minWidth: 14, align: "center" as const, type: "text" as const },
        { header: "Debtor Customer", key: "customerName", minWidth: 26, align: "left" as const, type: "text" as const },
        { header: "Payment Method", key: "method", minWidth: 18, align: "center" as const, type: "text" as const },
        { header: "Reference / Slip", key: "refNo", minWidth: 20, align: "left" as const, type: "text" as const },
        { header: "Amount Received", key: "amount", minWidth: 18, align: "right" as const, type: "currency" as const },
        { header: "Received By", key: "receivedBy", minWidth: 18, align: "left" as const, type: "text" as const },
      ],
      rows: debtorPayments.map((p) => ({
        dateKey: toEatDateKey(p.created_at),
        customerName: p.customer_name || `Account #${p.credit_customer_id}`,
        method: (p.payment_method || "cash").replace(/_/g, " ").toUpperCase(),
        refNo: p.reference_number || "—",
        amount: Number(p.amount || 0),
        receivedBy: p.received_by || "Office",
      })),
      totalsRow: {
        dateKey: `TOTAL (${debtorPayments.length})`,
        customerName: "",
        method: "",
        refNo: "",
        amount: debtorPayments.reduce((s, p) => s + Number(p.amount || 0), 0),
        receivedBy: "",
      },
    },
  ]

  // Only include Attendant Safe Drops as a separate clearly labeled worksheet when explicitly supplied (e.g. Reconciliation 360)
  if (drops.length > 0) {
    sheets.push({
      sheetName: "5. Safe Drops (Forecourt)",
      title: "Pump Attendant Mid-Shift Safe Cash Drops (Separate from Banking)",
      subtitle: `${drops.length} safe drop voucher(s)`,
      tabColorHex: "0D9488",
      accentColorHex: "0D9488",
      summaryItems: [
        { label: "Total Safe Drops", value: String(drops.length) },
        { label: "Total Cash Dropped", value: formatCurrency(drops.reduce((s, d) => s + Number(d.drop_amount || 0), 0)) },
      ],
      columns: [
        { header: "Drop Code", key: "dropCode", minWidth: 16, align: "center" as const, type: "text" as const },
        { header: "Attendant", key: "attendant", minWidth: 24, align: "left" as const, type: "text" as const },
        { header: "Drop Date", key: "dropDate", minWidth: 14, align: "center" as const, type: "text" as const },
        { header: "Cash Sold at Drop", key: "cashSold", minWidth: 18, align: "right" as const, type: "currency" as const },
        { header: "Dropped to Safe", key: "dropAmt", minWidth: 18, align: "right" as const, type: "currency" as const },
        { header: "Left at Pump", key: "leftAmt", minWidth: 18, align: "right" as const, type: "currency" as const },
        { header: "Received By", key: "receiver", minWidth: 18, align: "left" as const, type: "text" as const },
      ],
      rows: drops.map((d) => ({
        dropCode: d.drop_code || `DRP-${d.drop_id}`,
        attendant: d.attendant?.full_name || `Attendant #${d.attendant_id}`,
        dropDate: toEatDateKey(d.drop_time || d.created_at),
        cashSold: Number(d.cash_sales_at_drop || 0),
        dropAmt: Number(d.drop_amount || 0),
        leftAmt: Number(d.remaining_cash_in_hand || 0),
        receiver: d.received_by_name || "Office Safe",
      })),
      totalsRow: {
        dropCode: `TOTAL (${drops.length})`,
        attendant: "",
        dropDate: "",
        cashSold: drops.reduce((s, d) => s + Number(d.cash_sales_at_drop || 0), 0),
        dropAmt: drops.reduce((s, d) => s + Number(d.drop_amount || 0), 0),
        leftAmt: drops.reduce((s, d) => s + Number(d.remaining_cash_in_hand || 0), 0),
        receiver: "",
      },
    } as never)
  }

  await exportUltraMultiSheetExcel({
    companyName: resolvedCompany,
    companyTagline: `Manager Office Banking & Bank Reconciliation Suite${taxCfg.kraPin ? ` · KRA PIN: ${taxCfg.kraPin}` : ""}`,
    stationLabel,
    dateRangeText: `${fromDate} → ${toDate}`,
    fileName: `office-banking-reconciliation-${fromDate}-to-${toDate}`,
    sheets,
  })
}

export function printSuperReconciliationReport(params: {
  companyName?: string
  stationLabel: string
  schema: string
  fromDate: string
  toDate: string
  summary: OverallReconciliationSummary
  drops?: CashDropRecord[]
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

  const { stationLabel, schema, fromDate, toDate, summary, drops = [], deposits, debtorPayments } = params
  const taxCfg = loadTaxConfig()
  const resolvedCompany =
    (params.companyName && params.companyName.trim()) ||
    taxCfg.companyDisplayName ||
    stationLabel ||
    "SERVICE STATION ENTERPRISE"

  const bankAccounts = buildBankAccountSummaries(deposits)

  const dailyRowsHtml = summary.dailyRows
    .map(
      (r) => `
      <tr>
        <td><strong>${safe(r.dateKey)}</strong></td>
        <td class="num">${safe(formatCurrency(r.forecourtCashSales))}</td>
        <td class="num">${safe(formatCurrency(r.closingCashCollected))}</td>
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

  const bankAccountsHtml = bankAccounts
    .map(
      (a) => `
      <tr>
        <td><strong>${safe(a.bankName)}</strong></td>
        <td>${safe(a.accountNumber || "Default Corporate A/C")}</td>
        <td class="num">${a.depositCount}</td>
        <td class="num"><strong>${safe(formatCurrency(a.totalDeposited))}</strong></td>
        <td class="num">${safe(formatCurrency(a.totalStatementConfirmed))}</td>
        <td class="num">${a.pendingCount}</td>
        <td>${safe(a.lastDepositDate || "—")}</td>
      </tr>`
    )
    .join("")

  const depositsHtml = deposits
    .slice(0, 40)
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

  const dropsSectionHtml =
    drops.length > 0
      ? `<h2>4. Attendant Forecourt Cash Drops (${drops.length} total — separate from Banking)</h2>
         <table>
           <thead>
             <tr>
               <th>Drop Code</th><th>Attendant</th><th>Time</th><th class="num">Cash Sold</th><th class="num">Drop Amount</th><th class="num">Left w/ Attendant</th><th>Received By</th>
             </tr>
           </thead>
           <tbody>${drops
             .slice(0, 30)
             .map(
               (d) => `
             <tr>
               <td>${safe(d.drop_code || `DRP-${d.drop_id}`)}</td>
               <td>${safe(d.attendant?.full_name || `Attendant #${d.attendant_id}`)}</td>
               <td>${safe(new Date(d.drop_time || d.created_at).toLocaleString("en-KE", { dateStyle: "short", timeStyle: "short" }))}</td>
               <td class="num">${safe(formatCurrency(d.cash_sales_at_drop))}</td>
               <td class="num"><strong>${safe(formatCurrency(d.drop_amount))}</strong></td>
               <td class="num">${safe(formatCurrency(d.remaining_cash_in_hand))}</td>
               <td>${safe(d.received_by_name || "Office Safe")}</td>
             </tr>`
             )
             .join("")}</tbody>
         </table>`
      : ""

  win.document.open()
  win.document.write(`<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>${safe(resolvedCompany)} · Manager Office Banking &amp; Bank Reconciliation</title>
<style>
  @page { size: A4 landscape; margin: 10mm; }
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; font-size: 10px; margin: 0; }
  .banner { background: linear-gradient(135deg, #071b45 0%, #1d4ed8 60%, #059669 100%); color: #fff; padding: 14px 18px; border-radius: 10px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
  .banner h1 { margin: 0; font-size: 15px; letter-spacing: 0.4px; }
  .banner p { margin: 3px 0 0; opacity: 0.88; font-size: 10.5px; }
  .kpi-grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; margin-bottom: 12px; }
  .kpi { border: 1px solid #dbeafe; border-radius: 8px; padding: 8px 10px; background: #f8faff; }
  .kpi span { display: block; font-size: 8.5px; font-weight: 700; color: #475569; text-transform: uppercase; }
  .kpi strong { display: block; font-size: 12.5px; margin-top: 3px; color: #071b45; }
  h2 { font-size: 11px; margin: 12px 0 5px; color: #071b45; text-transform: uppercase; border-bottom: 2px solid #e2e8f0; padding-bottom: 3px; }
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
      <h1>${safe(resolvedCompany)} — MANAGER OFFICE BANKING &amp; STATEMENT RECONCILIATION</h1>
      <p>${safe(stationLabel)} · Tenant: ${safe(schema)} · Window: ${safe(fromDate)} to ${safe(toDate)}</p>
    </div>
    <div style="text-align:right;font-size:10px;">
      <div><strong>Printed:</strong> ${safe(new Date().toLocaleString("en-KE"))}</div>
      <div><strong>Bank Variance:</strong> ${summary.bankReconciliationVariance >= 0 ? "+" : ""}${safe(formatCurrency(summary.bankReconciliationVariance))}</div>
    </div>
  </div>

  <div class="kpi-grid">
    <div class="kpi"><span>Office Cash Book</span><strong>${safe(formatCurrency(summary.forecourtCashSales))}</strong></div>
    <div class="kpi"><span>Debtor Cash &amp; Bank</span><strong>${safe(formatCurrency(summary.debtorCashAndCheque + summary.debtorBankEft))}</strong></div>
    <div class="kpi"><span>Expected Pool to Bank</span><strong>${safe(formatCurrency(summary.expectedTotalCashPool))}</strong></div>
    <div class="kpi"><span>Total Banked Slips</span><strong>${safe(formatCurrency(summary.totalDepositedToBank))}</strong></div>
    <div class="kpi"><span>Stmt Confirmed</span><strong>${safe(formatCurrency(summary.totalBankStatementConfirmed))}</strong></div>
    <div class="kpi"><span>Unbanked Safe Cash</span><strong>${safe(formatCurrency(summary.unbankedCashInSafe))}</strong></div>
  </div>

  <h2>1. Bank Accounts Treasury Summary (${bankAccounts.length} accounts)</h2>
  <table>
    <thead>
      <tr>
        <th>Bank Institution</th><th>Account No.</th><th class="num">Slips</th><th class="num">Deposited</th><th class="num">Stmt Confirmed</th><th class="num">Pending</th><th>Last Deposit</th>
      </tr>
    </thead>
    <tbody>${bankAccountsHtml || `<tr><td colspan="7" style="text-align:center;">No bank accounts with deposits in period</td></tr>`}</tbody>
  </table>

  <h2>2. Daily Cash Book, Debtor Collections &amp; Bank Statement Matrix</h2>
  <table>
    <thead>
      <tr>
        <th>Date</th>
        <th class="num">Forecourt Cash</th>
        <th class="num">Shift Close Cash</th>
        <th class="num">Debtor Cash/Chq</th>
        <th class="num">Debtor Bank EFT</th>
        <th class="num">Expenses</th>
        <th class="num">Expected Bank Pool</th>
        <th class="num">Banked Slip</th>
        <th class="num">Stmt Confirmed</th>
        <th class="num">Unbanked Safe</th>
        <th class="num">Variance</th>
      </tr>
    </thead>
    <tbody>${dailyRowsHtml || `<tr><td colspan="11" style="text-align:center;">No transactions in period</td></tr>`}</tbody>
  </table>

  <h2>3. Manager Bank Deposit Slips (${deposits.length} total · Debtor Receipts Included: ${debtorPayments.length})</h2>
  <table>
    <thead>
      <tr>
        <th>Deposit Code</th><th>Date</th><th>Bank &amp; Slip Ref</th><th class="num">Expected Pool</th><th class="num">Deposited</th><th class="num">Bank Stmt</th><th>Status</th>
      </tr>
    </thead>
    <tbody>${depositsHtml || `<tr><td colspan="7" style="text-align:center;">No bank deposits recorded</td></tr>`}</tbody>
  </table>

  ${dropsSectionHtml}

  <div class="footer">
    <div class="sig"><strong>Prepared By (Treasury / Accounts):</strong><br/>Sign &amp; Date</div>
    <div class="sig"><strong>Station Manager Verification:</strong><br/>Sign &amp; Date</div>
    <div class="sig"><strong>Director / Internal Audit Approval:</strong><br/>Sign &amp; Date</div>
  </div>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`)
  win.document.close()
}
