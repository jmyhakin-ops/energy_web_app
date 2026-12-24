import { formatExactPrice } from "@/lib/utils"
import type {
  EnrichedSupplierAccount,
  PayableBillItem,
  SupplierPaymentRecord,
} from "@/lib/suppliers-ap"

function escapeHtml(raw?: string | null): string {
  return String(raw || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

function downloadCsvFile(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const csvLines = [
    headers.join(","),
    ...rows.map((r) =>
      r
        .map((cell) => {
          const s = String(cell ?? "")
          return `"${s.replace(/"/g, '""')}"`
        })
        .join(",")
    ),
  ]
  const blob = new Blob([csvLines.join("\n")], { type: "text/csv;charset=utf-8;" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export function exportSuppliersPortfolioCsv(accounts: EnrichedSupplierAccount[]) {
  const headers = [
    "Code",
    "Supplier Name",
    "Category",
    "KRA PIN",
    "Contact",
    "Phone",
    "Refills Count",
    "Liters Supplied",
    "Opening Balance KES",
    "Total Billed KES",
    "Cash/Cheque Paid KES",
    "Pending Cheques KES",
    "WHT Held KES",
    "WHT Remitted KRA KES",
    "Total Settled KES",
    "Balance Payable KES",
    "Status",
  ]
  const rows = accounts.map((a) => [
    a.supplier.supplier_code,
    a.supplier.supplier_name,
    a.supplier.category,
    a.supplier.kra_pin || "",
    a.supplier.contact_person || "",
    a.supplier.phone || "",
    a.refillCount,
    a.totalLitersSupplied.toFixed(2),
    a.openingBalance.toFixed(2),
    a.totalBilledValue.toFixed(2),
    a.totalCashChequePaid.toFixed(2),
    a.totalPendingCheques.toFixed(2),
    a.totalWhtWithheld.toFixed(2),
    a.totalWhtRemittedKra.toFixed(2),
    a.totalSettledValue.toFixed(2),
    a.outstandingBalance.toFixed(2),
    a.status.toUpperCase(),
  ])
  downloadCsvFile(`alpha-suppliers-balances-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows)
}

export function exportChequesAndPaymentsCsv(payments: SupplierPaymentRecord[]) {
  const headers = [
    "Payment Code",
    "Date",
    "Supplier",
    "Invoice / Refill Ref",
    "Method",
    "Cheque No",
    "Cheque Date",
    "Bank",
    "Cheque Status",
    "Gross Settled KES",
    "WHT Rate %",
    "WHT Amount KES",
    "WHT Status",
    "KRA WHT Cert",
    "KRA PRN",
    "Net Paid KES",
    "Paid By",
  ]
  const rows = payments.map((p) => [
    p.payment_code,
    p.payment_date,
    p.supplier_name,
    p.invoice_no || p.refill_code || "On Account",
    p.payment_method.toUpperCase(),
    p.cheque_number || "",
    p.cheque_date || "",
    p.cheque_bank || "",
    p.cheque_status,
    p.gross_settled.toFixed(2),
    p.wht_rate.toFixed(2),
    p.wht_amount.toFixed(2),
    p.wht_status,
    p.wht_cert_no || "",
    p.wht_prn || "",
    p.net_paid.toFixed(2),
    p.paid_by || "",
  ])
  downloadCsvFile(`alpha-supplier-payments-cheques-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows)
}

export function exportPayableBillsCsv(bills: PayableBillItem[]) {
  const headers = [
    "Bill Ref",
    "Type",
    "Bill Date",
    "Due Date",
    "Supplier",
    "Station",
    "Fuel Grade",
    "Liters",
    "Gross Amount KES",
    "Net Paid KES",
    "WHT Withheld KES",
    "Total Settled KES",
    "Pending Cheques KES",
    "Remaining Balance KES",
    "Status",
  ]
  const rows = bills.map((b) => [
    b.invoiceNo,
    b.kind === "invoice" ? b.invoiceType : "Whole Refill",
    b.billDate,
    b.dueDate || "",
    b.supplierName,
    b.stationName,
    b.fuelName || "",
    b.liters != null ? b.liters.toFixed(2) : "",
    b.grossAmount.toFixed(2),
    b.netCashPaid.toFixed(2),
    b.whtWithheld.toFixed(2),
    b.grossSettled.toFixed(2),
    b.chequesPendingAmount.toFixed(2),
    b.remainingBalance.toFixed(2),
    b.status.toUpperCase(),
  ])
  downloadCsvFile(`alpha-supplier-payables-aging-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows)
}

export function printSupplierStatementA4(account: EnrichedSupplierAccount, companyName = "ALPHA ENERGY PETROLEUM GROUP"): boolean {
  const win = window.open("", "_blank", "width=980,height=780")
  if (!win) return false

  const billRows = account.bills
    .map(
      (b, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td>${escapeHtml(b.billDate)}</td>
        <td><strong>${escapeHtml(b.invoiceNo)}</strong><div style="font-size:10px;color:#64748b;">${escapeHtml(b.description || b.refillCode || "")}</div></td>
        <td>${escapeHtml(b.stationName)}</td>
        <td style="text-align:right">${b.liters != null ? `${b.liters.toLocaleString("en-KE", { maximumFractionDigits: 2 })} L` : "—"}</td>
        <td style="text-align:right"><strong>${formatExactPrice(b.grossAmount)}</strong></td>
        <td style="text-align:right;color:#047857">${formatExactPrice(b.netCashPaid)}</td>
        <td style="text-align:right;color:#b45309">${formatExactPrice(b.whtWithheld)}</td>
        <td style="text-align:right;font-weight:700;color:${b.remainingBalance > 0.01 ? "#be123c" : "#047857"}">${formatExactPrice(b.remainingBalance)}</td>
      </tr>`
    )
    .join("")

  const paymentRows = account.payments
    .map(
      (p, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td>${escapeHtml(p.payment_date)}</td>
        <td><strong>${escapeHtml(p.payment_code)}</strong><div style="font-size:10px;color:#64748b;">${escapeHtml(p.invoice_no || p.refill_code || "On Account")}</div></td>
        <td>${escapeHtml(p.payment_method.toUpperCase())}${p.cheque_number ? ` · Chq #${escapeHtml(p.cheque_number)} (${escapeHtml(p.cheque_status)})` : p.reference_no ? ` · ${escapeHtml(p.reference_no)}` : ""}</td>
        <td>${escapeHtml(p.cheque_bank || "—")} ${p.cheque_date && p.payment_method === "cheque" ? `(Due ${escapeHtml(p.cheque_date)})` : ""}</td>
        <td style="text-align:right">${formatExactPrice(p.gross_settled)}</td>
        <td style="text-align:right;color:#b45309">${formatExactPrice(p.wht_amount)}${p.wht_cert_no ? `<div style="font-size:9px;">Cert: ${escapeHtml(p.wht_cert_no)}</div>` : ""}</td>
        <td style="text-align:right;font-weight:700;color:#047857">${formatExactPrice(p.net_paid)}</td>
      </tr>`
    )
    .join("")

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Supplier Statement - ${escapeHtml(account.supplier.supplier_name)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; color: #0f172a; margin: 0; padding: 18px; }
    .hdr { display:flex; justify-content:space-between; align-items:flex-start; border-bottom:3px solid #0A224E; padding-bottom:12px; margin-bottom:16px; }
    .brand { font-size:18px; font-weight:900; color:#0A224E; letter-spacing:-0.02em; }
    .sub { font-size:11px; color:#475569; margin-top:3px; }
    .badge { display:inline-block; padding:4px 10px; border-radius:999px; font-size:10px; font-weight:800; background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe; }
    .grid { display:grid; grid-template-columns:repeat(5, 1fr); gap:8px; margin-bottom:16px; }
    .kpi { border:1px solid #cbd5e1; border-radius:10px; padding:8px 10px; background:#f8fafc; }
    .kpi label { font-size:9px; font-weight:800; color:#64748b; text-transform:uppercase; display:block; }
    .kpi strong { font-size:13px; color:#0f172a; display:block; margin-top:2px; font-family:ui-monospace, monospace; }
    h3 { font-size:12px; font-weight:900; text-transform:uppercase; letter-spacing:0.04em; color:#0A224E; margin:14px 0 6px; }
    table { width:100%; border-collapse:collapse; font-size:11px; }
    th { background:#0A224E; color:#fff; text-align:left; padding:6px 8px; font-size:10px; text-transform:uppercase; }
    td { padding:6px 8px; border-bottom:1px solid #e2e8f0; vertical-align:top; }
    tr:nth-child(even) td { background:#f8fbff; }
    @media print { body { padding:0; } button { display:none; } }
  </style>
</head>
<body>
  <div class="hdr">
    <div>
      <div class="brand">${escapeHtml(companyName)}</div>
      <div class="sub">SUPPLIER PAYABLES ACCOUNT STATEMENT · Generated ${escapeHtml(new Date().toLocaleString("en-KE", { timeZone: "Africa/Nairobi" }))}</div>
      <div style="margin-top:8px;font-size:13px;">
        <strong>Supplier:</strong> ${escapeHtml(account.supplier.supplier_name)} (${escapeHtml(account.supplier.supplier_code)})
        ${account.supplier.kra_pin ? ` · <strong>KRA PIN:</strong> ${escapeHtml(account.supplier.kra_pin)}` : ""}
      </div>
      <div class="sub">
        ${account.supplier.contact_person ? `Contact: ${escapeHtml(account.supplier.contact_person)} · ` : ""}
        ${account.supplier.phone ? `Tel: ${escapeHtml(account.supplier.phone)} · ` : ""}
        ${account.supplier.bank_name ? `Bank: ${escapeHtml(account.supplier.bank_name)} ${escapeHtml(account.supplier.bank_account_no || "")}` : ""}
      </div>
    </div>
    <div style="text-align:right;">
      <span class="badge">${account.status.toUpperCase()}</span>
      <div style="margin-top:8px;font-size:11px;color:#475569;">Balance Payable Due</div>
      <div style="font-size:20px;font-weight:900;color:${account.outstandingBalance > 0 ? "#be123c" : "#047857"};font-family:ui-monospace,monospace;">
        ${formatExactPrice(account.outstandingBalance)}
      </div>
    </div>
  </div>

  <div class="grid">
    <div class="kpi"><label>Opening Bal</label><strong>${formatExactPrice(account.openingBalance)}</strong></div>
    <div class="kpi"><label>Total Billed (${account.bills.length})</label><strong>${formatExactPrice(account.totalBilledValue)}</strong></div>
    <div class="kpi"><label>Net Cheque/Cash Paid</label><strong style="color:#047857">${formatExactPrice(account.totalCashChequePaid)}</strong></div>
    <div class="kpi"><label>WHT Withheld (KRA)</label><strong style="color:#b45309">${formatExactPrice(account.totalWhtWithheld)}</strong></div>
    <div class="kpi"><label>Pending Cheques (${account.pendingChequesCount})</label><strong style="color:#1d4ed8">${formatExactPrice(account.totalPendingCheques)}</strong></div>
  </div>

  <h3>1. Supplier Refills &amp; Split Invoices</h3>
  <table>
    <thead>
      <tr>
        <th>#</th><th>Date</th><th>Invoice / Refill</th><th>Station</th>
        <th style="text-align:right">Volume</th><th style="text-align:right">Gross KES</th>
        <th style="text-align:right">Paid KES</th><th style="text-align:right">WHT KES</th>
        <th style="text-align:right">Balance Due</th>
      </tr>
    </thead>
    <tbody>${billRows || '<tr><td colspan="9" style="text-align:center;color:#64748b">No bills or refills recorded</td></tr>'}</tbody>
  </table>

  <h3>2. Payments, Cheques &amp; KRA WHT Certificates</h3>
  <table>
    <thead>
      <tr>
        <th>#</th><th>Date</th><th>Voucher / Target</th><th>Method &amp; Cheque Ref</th>
        <th>Bank / Maturity</th><th style="text-align:right">Gross Settled</th>
        <th style="text-align:right">WHT Held</th><th style="text-align:right">Net Paid</th>
      </tr>
    </thead>
    <tbody>${paymentRows || '<tr><td colspan="8" style="text-align:center;color:#64748b">No payments recorded yet</td></tr>'}</tbody>
  </table>

  <script>window.onload = function(){ window.print(); }</script>
</body>
</html>`

  win.document.open()
  win.document.write(html)
  win.document.close()
  return true
}

export function printSupplierPaymentVoucherA4(payment: SupplierPaymentRecord, companyName = "ALPHA ENERGY PETROLEUM GROUP"): boolean {
  const win = window.open("", "_blank", "width=820,height=700")
  if (!win) return false

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Payment Voucher ${escapeHtml(payment.payment_code)}</title>
  <style>
    @page { size: A4; margin: 16mm; }
    body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; color:#0f172a; margin:0; padding:20px; }
    .box { border:2px solid #0A224E; border-radius:14px; padding:20px; }
    .top { display:flex; justify-content:space-between; border-bottom:2px solid #e2e8f0; padding-bottom:12px; margin-bottom:16px; }
    .row { display:flex; justify-content:space-between; padding:7px 0; border-bottom:1px dashed #e2e8f0; font-size:13px; }
    .tot { background:#f0fdf4; border:1px solid #86efac; border-radius:10px; padding:12px 14px; margin-top:14px; display:flex; justify-content:space-between; font-size:16px; font-weight:900; }
    .sigs { display:grid; grid-template-columns:1fr 1fr 1fr; gap:24px; margin-top:38px; font-size:11px; color:#475569; }
    .sigline { border-top:1px solid #94a3b8; padding-top:6px; text-align:center; }
  </style>
</head>
<body>
  <div class="box">
    <div class="top">
      <div>
        <div style="font-size:18px;font-weight:900;color:#0A224E">${escapeHtml(companyName)}</div>
        <div style="font-size:12px;color:#475569;margin-top:2px;">SUPPLIER REMITTANCE &amp; CHEQUE PAYMENT VOUCHER</div>
      </div>
      <div style="text-align:right">
        <div style="font-size:14px;font-weight:900;color:#1d4ed8">${escapeHtml(payment.payment_code)}</div>
        <div style="font-size:11px;color:#64748b">Date: ${escapeHtml(payment.payment_date)}</div>
      </div>
    </div>

    <div class="row"><span>Payee / Supplier:</span><strong>${escapeHtml(payment.supplier_name)}</strong></div>
    <div class="row"><span>Against Invoice / Refill:</span><strong>${escapeHtml(payment.invoice_no || payment.refill_code || "On Supplier Account")}</strong></div>
    <div class="row"><span>Payment Mode:</span><strong>${escapeHtml(payment.payment_method.toUpperCase())}</strong></div>
    ${
      payment.payment_method === "cheque"
        ? `<div class="row"><span>Cheque Details:</span><strong>Cheque #${escapeHtml(payment.cheque_number || "N/A")} · ${escapeHtml(payment.cheque_bank || "")} (${escapeHtml(payment.cheque_status.toUpperCase())})</strong></div>
           <div class="row"><span>Cheque Maturity Date:</span><strong>${escapeHtml(payment.cheque_date || payment.payment_date)}</strong></div>`
        : payment.reference_no
          ? `<div class="row"><span>Transaction Reference:</span><strong>${escapeHtml(payment.reference_no)}</strong></div>`
          : ""
    }
    <div class="row"><span>Gross Invoice Amount Settled:</span><strong>${formatExactPrice(payment.gross_settled)}</strong></div>
    <div class="row"><span>Less: Withholding Tax (${payment.wht_rate}% · ${escapeHtml(payment.wht_status)}):</span><strong style="color:#b45309">-${formatExactPrice(payment.wht_amount)}</strong></div>
    ${payment.wht_cert_no ? `<div class="row"><span>KRA WHT Certificate / PRN:</span><strong>${escapeHtml(payment.wht_cert_no)} ${payment.wht_prn ? `/ ${escapeHtml(payment.wht_prn)}` : ""}</strong></div>` : ""}
    ${payment.notes ? `<div class="row"><span>Remarks:</span><span>${escapeHtml(payment.notes)}</span></div>` : ""}

    <div class="tot">
      <span>NET PAID TO SUPPLIER:</span>
      <span style="color:#047857">${formatExactPrice(payment.net_paid)}</span>
    </div>

    <div class="sigs">
      <div class="sigline">Prepared By (${escapeHtml(payment.paid_by || "Accountant")})</div>
      <div class="sigline">Director / Authorised Signatory</div>
      <div class="sigline">Received By Supplier / Stamp</div>
    </div>
  </div>
  <script>window.onload = function(){ window.print(); }</script>
</body>
</html>`

  win.document.open()
  win.document.write(html)
  win.document.close()
  return true
}
