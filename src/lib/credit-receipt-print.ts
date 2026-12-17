// ==================== SUPER-PREMIUM THERMAL RECEIPT (80mm / 58mm) & A5 COMMERCIAL INVOICE ====================

import { formatCurrency, formatDateTime, formatExactPrice } from "@/lib/utils"
import {
  computeInclusiveVat,
  isVatEnabledForCategory,
  loadTaxConfig,
  type TaxCategory,
} from "@/lib/tax-settings"
import type {
  EnrichedCreditAccount,
  EnrichedCreditSale,
  StationMeta,
} from "@/components/credit-sales/credit-intelligence"
import type { EnrichedSale } from "@/components/sales/sales-intelligence"
import type {
  C2BStationMeta,
  EnrichedC2BTransaction,
} from "@/components/c2b-payments/c2b-intelligence"

export interface CreditReceiptItemLine {
  label: string
  sublabel?: string | null
  qtyDisplay: string
  rateStr: string
  amount: number
  vatTag: string
  vatApplied?: boolean
}

export interface CreditReceiptDocumentData {
  receiptNo: string
  invoiceNo?: string
  saleDateIso: string
  // Company / Station Top Header
  companyName?: string
  stationName: string
  stationCode?: string | null
  stationAddress?: string | null
  stationPhone?: string | null
  stationTill?: string | null
  stationShortcode?: string | null
  kraPin?: string | null
  // Sold To Customer Block
  customerName: string
  customerPhone: string
  customerEmail?: string | null
  customerAddress?: string | null
  isRegisteredAccount?: boolean
  vehicleReg?: string | null
  // Dispatch & Line Item
  taxCategory?: TaxCategory
  pumpName: string
  fuelName: string
  litersSold: number
  unitLabel?: string
  qtyPrecision?: number
  pricePerLiter: number
  totalAmount: number
  extraLines?: CreditReceiptItemLine[]
  // VAT Configuration Override (auto-resolved from tax-settings when omitted)
  vatApplied?: boolean
  vatRatePct?: number
  // Tender & Credit Settlement Breakdown
  paymentMethod: string // "credit" | "cash" | "mpesa" | "card"
  mpesaCode?: string | null
  upfrontPaymentMethod?: string | null
  paidAmount: number
  todayDebt: number
  previousDebt: number
  totalOutstandingDebt: number
  creditLimit?: number
  // Staff / Telemetry
  attendantName: string
  shiftId?: number | string | null
}

function esc(value: string | number | null | undefined): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

function money(amount: number): string {
  return formatCurrency(Number.isFinite(amount) ? amount : 0)
}

export function normalizeReceiptMethod(
  method: string | null | undefined
): "credit" | "mpesa" | "card" | "cash" {
  const m = String(method || "credit").trim().toLowerCase()
  if (m.includes("mpesa") || m.includes("m-pesa")) return "mpesa"
  if (m.includes("visa") || m.includes("card") || m.includes("pos")) return "card"
  if (m.includes("cash")) return "cash"
  return "credit"
}

export function resolveReceiptVat(data: CreditReceiptDocumentData) {
  const cfg = loadTaxConfig()
  const category: TaxCategory = data.taxCategory || "fuel"
  const ratePct =
    typeof data.vatRatePct === "number" ? data.vatRatePct : cfg.vatRatePct

  if (data.extraLines && data.extraLines.length > 0 && ratePct > 0) {
    let totalGross = 0
    let totalNet = 0
    let totalVat = 0
    let anyVatApplied = false
    for (const ln of data.extraLines) {
      const lnVat =
        typeof ln.vatApplied === "boolean"
          ? ln.vatApplied
          : isVatEnabledForCategory(category, cfg)
      const part = computeInclusiveVat(ln.amount, lnVat, ratePct)
      totalGross += part.grossAmount
      totalNet += part.netAmount
      totalVat += part.vatAmount
      if (part.isVatApplied) anyVatApplied = true
    }
    const unallocatedRem = Math.max(0, Number((data.totalAmount - totalGross).toFixed(2)))
    if (unallocatedRem > 0.01) {
      const remPart = computeInclusiveVat(unallocatedRem, false, ratePct)
      totalGross += remPart.grossAmount
      totalNet += remPart.netAmount
    }
    return {
      cfg,
      category,
      breakdown: {
        isVatApplied: anyVatApplied,
        vatRatePct: ratePct,
        grossAmount: Number(totalGross.toFixed(2)),
        netAmount: Number(totalNet.toFixed(2)),
        vatAmount: Number(totalVat.toFixed(2)),
      },
      kraPin: data.kraPin || cfg.kraPin || null,
      companyName: data.companyName || cfg.companyDisplayName || "ALPHA ENERGY PETROLEUM GROUP",
    }
  }

  const applyVat =
    typeof data.vatApplied === "boolean"
      ? data.vatApplied
      : isVatEnabledForCategory(category, cfg)
  const breakdown = computeInclusiveVat(data.totalAmount, applyVat, ratePct)
  return {
    cfg,
    category,
    breakdown,
    kraPin: data.kraPin || cfg.kraPin || null,
    companyName: data.companyName || cfg.companyDisplayName || "ALPHA ENERGY PETROLEUM GROUP",
  }
}

export function buildReceiptDataFromSale(
  sale: EnrichedCreditSale,
  account?: EnrichedCreditAccount | null,
  stations?: StationMeta[]
): CreditReceiptDocumentData {
  const cfg = loadTaxConfig()
  const cust = sale.matchedCustomer || account?.customer || null
  const st =
    sale.stationMeta ||
    stations?.find((s) => s.station_id === sale.raw.station_id) ||
    stations?.[0] ||
    null

  const method = normalizeReceiptMethod(sale.paymentMethod || sale.raw.payment_method)
  const isCredit = method === "credit" || sale.raw.transaction_status === "CREDIT"
  const totalAmount = Number(sale.amountKes || 0)
  const paidAmount = isCredit ? Number(sale.paidNowKes || 0) : totalAmount
  const todayDebt = isCredit ? Math.max(0, totalAmount - paidAmount) : 0
  const currentAcctDebt = account
    ? account.effectiveBalance
    : Number(cust?.outstanding_balance || 0)

  const totalOutstandingDebt = isCredit
    ? Number(
        (
          currentAcctDebt < 0
            ? currentAcctDebt + todayDebt
            : Math.max(currentAcctDebt, todayDebt)
        ).toFixed(2)
      )
    : currentAcctDebt
  const previousDebt = isCredit
    ? Number((totalOutstandingDebt - todayDebt).toFixed(2))
    : currentAcctDebt

  const addressParts = [st?.physical_address, st?.city, st?.county].filter(Boolean)

  return {
    receiptNo: sale.receiptNo,
    invoiceNo: `INV-${sale.receiptNo}`,
    saleDateIso: sale.saleDateIso,
    companyName: cfg.companyDisplayName,
    stationName: st?.station_name || sale.stationName || "Main Service Station",
    stationCode: st?.station_code || null,
    stationAddress: addressParts.length > 0 ? addressParts.join(" · ") : "Kenya Forecourt Operations",
    stationPhone: st?.station_phone || null,
    stationTill: st?.mpesa_till_number || null,
    stationShortcode: st?.mpesa_shortcode || null,
    kraPin: cfg.kraPin || null,
    customerName: sale.displayCustomerName,
    customerPhone: sale.displayPhone,
    customerEmail: cust?.email || null,
    customerAddress: cust?.address || null,
    isRegisteredAccount: sale.isRegisteredAccount,
    vehicleReg: null,
    taxCategory: "fuel",
    pumpName: sale.pumpName,
    fuelName: sale.fuelName,
    litersSold: sale.litersSold,
    unitLabel: "L",
    qtyPrecision: 2,
    pricePerLiter: sale.exactRate,
    totalAmount,
    paymentMethod: isCredit ? "credit" : method,
    mpesaCode: sale.mpesaCode || sale.raw.mpesa_receipt_number || null,
    upfrontPaymentMethod: sale.upfrontMethod || null,
    paidAmount,
    todayDebt,
    previousDebt,
    totalOutstandingDebt,
    creditLimit: Number(cust?.credit_limit || 0),
    attendantName: sale.attendantName,
    shiftId: sale.raw.pump_shift_id || null,
  }
}

export function buildReceiptDataFromGeneralSale(
  sale: EnrichedSale,
  stations?: StationMeta[]
): CreditReceiptDocumentData {
  const cfg = loadTaxConfig()
  const st = stations?.find((s) => s.station_id === sale.raw.station_id) || stations?.[0] || null
  const addrParts = [st?.physical_address, st?.city, st?.county].filter(Boolean)

  const paymentMethod =
    sale.paymentType === "credit"
      ? "credit"
      : sale.paymentType === "mpesa_success" || sale.paymentType === "mpesa_pending"
      ? "mpesa"
      : sale.raw.payment_method?.toLowerCase().includes("card") ||
        sale.raw.payment_method?.toLowerCase().includes("visa")
      ? "card"
      : "cash"

  const isCredit = paymentMethod === "credit"
  const totalAmount = Number(sale.amountKes || 0)

  return {
    receiptNo: sale.receiptNo,
    invoiceNo: `INV-${sale.receiptNo}`,
    saleDateIso: sale.raw.sale_time || sale.raw.created_at,
    companyName: cfg.companyDisplayName,
    stationName: st?.station_name || sale.stationName || "Main Service Station",
    stationCode: st?.station_code || null,
    stationAddress: addrParts.length > 0 ? addrParts.join(" · ") : "Kenya Forecourt Operations",
    stationPhone: st?.station_phone || null,
    stationTill: st?.mpesa_till_number || null,
    kraPin: cfg.kraPin || null,
    customerName: sale.phoneOrCustomer || "Walk-In Forecourt Customer",
    customerPhone:
      sale.phoneOrCustomer && /\d{6,}/.test(sale.phoneOrCustomer) ? sale.phoneOrCustomer : "—",
    taxCategory: "fuel",
    pumpName: sale.pumpName,
    fuelName: sale.fuelName,
    litersSold: sale.litersSold,
    unitLabel: "L",
    qtyPrecision: 2,
    pricePerLiter: sale.exactRatePerLiter,
    totalAmount,
    paymentMethod,
    mpesaCode: sale.mpesaCode || sale.raw.mpesa_receipt_number || null,
    paidAmount: isCredit ? 0 : totalAmount,
    todayDebt: isCredit ? totalAmount : 0,
    previousDebt: 0,
    totalOutstandingDebt: isCredit ? totalAmount : 0,
    attendantName: sale.attendantName || "Forecourt POS",
    shiftId: sale.shiftId,
  }
}

export function buildReceiptDataFromC2B(
  txn: EnrichedC2BTransaction,
  stations?: C2BStationMeta[]
): CreditReceiptDocumentData {
  const cfg = loadTaxConfig()
  const matchedSt =
    stations?.find((s) => s.station_id === txn.stationId) || stations?.[0] || null
  const receiptRef = txn.linkedSaleReceipt || txn.receipt
  const liters = Number(txn.litersSold || 0)
  const amount = Number(txn.amountKes || 0)
  const rate =
    Number(txn.pricePerLiter || 0) || (liters > 0 && amount > 0 ? amount / liters : 0)

  const itemDesc = txn.creditorSettledPayment
    ? "Credit Account Settlement"
    : txn.fuelName
    ? txn.fuelName
    : txn.isSplitLink
    ? `Split Pump M-Pesa (${txn.splitAllocations.length} pumps)`
    : "M-Pesa C2B Till Payment"

  const pumpDesc = txn.creditorSettledPayment
    ? "Web Credit Office"
    : txn.pumpName
    ? txn.pumpName
    : txn.isSplitLink && txn.splitAllocations.length > 0
    ? txn.splitAllocations.map((a) => a.pumpName).join(" + ")
    : txn.tillNumber
    ? `Till ${txn.tillNumber}`
    : "C2B Paybill / Till"

  const applyFuelVat = txn.creditorSettledPayment
    ? false
    : isVatEnabledForCategory("fuel", cfg)

  const splitLines: CreditReceiptItemLine[] | undefined =
    txn.splitAllocations && txn.splitAllocations.length > 0
      ? txn.splitAllocations.map((sp) => {
          const catTax = isVatEnabledForCategory(sp.category, cfg)
          const qtyDisp =
            sp.category === "fuel"
              ? `${Number(sp.litersSold || 0).toFixed(2)}L`
              : `${sp.quantityUnits || 1}x`
          const label =
            sp.category === "fuel"
              ? `${sp.fuelName} (${sp.pumpName})`
              : sp.pumpName
          return {
            label,
            sublabel: `${sp.attendantName} · ${sp.saleIdNo}`,
            qtyDisplay: qtyDisp,
            rateStr: sp.pricePerLiter > 0 ? formatExactPrice(sp.pricePerLiter) : "—",
            amount: sp.amountKes,
            vatTag: catTax ? `VAT ${cfg.vatRatePct}% Incl.` : "Exempt",
            vatApplied: catTax,
          }
        })
      : undefined

  return {
    receiptNo: receiptRef,
    invoiceNo: txn.receipt,
    saleDateIso: txn.eventIso || new Date().toISOString(),
    companyName: cfg.companyDisplayName,
    stationName: matchedSt?.station_name || txn.stationName || "Main Service Station",
    stationCode: matchedSt?.station_code || null,
    stationAddress: "Safaricom M-Pesa / Bank C2B Collection",
    stationTill: txn.tillNumber || matchedSt?.mpesa_till_number || null,
    kraPin: cfg.kraPin || null,
    customerName: txn.matchedCreditor?.customer_name || txn.customerName || "M-Pesa Customer",
    customerPhone: txn.phoneDisplay || "—",
    taxCategory: txn.splitAllocations?.[0]?.category || "fuel",
    vatApplied: applyFuelVat,
    pumpName: pumpDesc,
    fuelName: itemDesc,
    litersSold: liters > 0 ? liters : 1,
    unitLabel: liters > 0 ? "L" : "txn",
    qtyPrecision: liters > 0 ? 2 : 0,
    pricePerLiter: rate > 0 ? rate : amount,
    totalAmount: amount,
    extraLines: splitLines,
    paymentMethod: "mpesa",
    mpesaCode: txn.receipt,
    paidAmount: amount,
    todayDebt: 0,
    previousDebt: 0,
    totalOutstandingDebt: Number(txn.matchedCreditor?.outstanding_balance || 0),
    attendantName: txn.attendantName || txn.linkedByName || "M-Pesa C2B",
    shiftId: txn.shiftId || null,
  }
}

export function buildReceiptDataFromRetailItem(params: {
  receiptNo: string
  category: "lubes" | "gases"
  itemName: string
  stationName: string
  attendantName: string
  quantity: number
  unitPrice: number
  totalAmount: number
  paymentMethod: string
  mpesaCode?: string | null
  customerName?: string | null
  customerPhone?: string | null
  dateIso?: string | null
  stationMeta?: StationMeta | null
}): CreditReceiptDocumentData {
  const cfg = loadTaxConfig()
  const st = params.stationMeta || null
  const addrParts = [st?.physical_address, st?.city, st?.county].filter(Boolean)
  const method = normalizeReceiptMethod(params.paymentMethod)

  return {
    receiptNo: params.receiptNo,
    saleDateIso: params.dateIso || new Date().toISOString(),
    companyName: cfg.companyDisplayName,
    stationName: st?.station_name || params.stationName || "Main Service Station",
    stationCode: st?.station_code || null,
    stationAddress: addrParts.length > 0 ? addrParts.join(" · ") : "Kenya Forecourt Shop",
    stationPhone: st?.station_phone || null,
    stationTill: st?.mpesa_till_number || null,
    kraPin: cfg.kraPin || null,
    customerName: params.customerName || "Counter Customer",
    customerPhone: params.customerPhone || "—",
    taxCategory: params.category,
    pumpName: params.category === "lubes" ? "Lubricants Counter" : "LPG Gas Cage",
    fuelName: params.itemName,
    litersSold: params.quantity > 0 ? params.quantity : 1,
    unitLabel: "x",
    qtyPrecision: 0,
    pricePerLiter: params.unitPrice,
    totalAmount: params.totalAmount,
    paymentMethod: method,
    mpesaCode: params.mpesaCode || null,
    paidAmount: params.totalAmount,
    todayDebt: 0,
    previousDebt: 0,
    totalOutstandingDebt: 0,
    attendantName: params.attendantName || "Counter Staff",
  }
}

/**
 * Open a world-class 80mm / 58mm Thermal POS Receipt print preview & print dialog.
 * - Shows Company & Station branding header + KRA PIN at top
 * - Shows CREDIT SALE RECEIPT when sold on credit (with Paid Amount, Today Debt, Total Outstanding Debt)
 * - Shows SALES RECEIPT when settled via Cash, Visa/Card, or M-Pesa (explicitly showing M-Pesa Code)
 * - Reflects Configured VAT INCLUSIVE Tax Breakdown (8% default) when enabled in Settings for Fuel / Lubes / Gases
 * - Always clearly prints SOLD TO Customer Name
 */
export function printCreditThermalReceipt(
  data: CreditReceiptDocumentData,
  options?: { autoPrint?: boolean; widthMm?: 80 | 58 }
): boolean {
  const win = window.open("", "_blank", "width=520,height=940")
  if (!win) return false

  const widthMm = options?.widthMm || 80
  const autoPrint = options?.autoPrint ?? true
  const method = normalizeReceiptMethod(data.paymentMethod)
  const isCredit = method === "credit"
  const docTitle = isCredit ? "CREDIT SALE RECEIPT" : "SALES RECEIPT"
  const tenderBadge =
    method === "mpesa"
      ? "PAID VIA M-PESA"
      : method === "card"
      ? "PAID VIA VISA / CARD"
      : method === "cash"
      ? "PAID VIA CASH"
      : data.paidAmount > 0
      ? "CREDIT + PARTIAL DEPOSIT"
      : "CREDIT ACCOUNT DISPATCH"

  const { cfg, breakdown, kraPin, companyName } = resolveReceiptVat(data)
  const showVatBlock = cfg.showVatBreakdownOnReceipts

  const printedStr = new Date().toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" })
  const issuedStr = formatDateTime(data.saleDateIso)
  const rateStr = data.pricePerLiter > 0 ? formatExactPrice(data.pricePerLiter) : "0.00"
  const precision = typeof data.qtyPrecision === "number" ? data.qtyPrecision : 2
  const unitLbl = data.unitLabel ?? "L"
  const qtyDisplay =
    unitLbl === "x"
      ? `${data.litersSold.toFixed(0)}`
      : `${data.litersSold.toFixed(precision)}${unitLbl}`

  const creditLimit = Number(data.creditLimit || 0)
  const availCredit = creditLimit > 0 ? Math.max(0, creditLimit - data.totalOutstandingDebt) : null
  const upfrontTag = data.upfrontPaymentMethod
    ? ` (${data.upfrontPaymentMethod.toUpperCase()})`
    : ""

  win.document.open()
  win.document.write(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${esc(docTitle)} · ${esc(data.receiptNo)}</title>
  <style id="page-size-style">
    @page { size: ${widthMm}mm auto; margin: 2mm; }
  </style>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: #e2e8f0;
      font-family: 'Courier New', Courier, 'Lucida Console', monospace;
      color: #09090b;
      padding: 14px 10px 28px;
      display: flex;
      flex-direction: column;
      align-items: center;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .toolbar {
      width: 100%;
      max-width: 440px;
      background: #0f172a;
      color: #fff;
      padding: 10px 12px;
      border-radius: 14px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 14px;
      font-family: 'Inter', 'Segoe UI', system-ui, sans-serif;
      box-shadow: 0 10px 26px rgba(15, 23, 42, 0.25);
    }
    .tb-group { display: flex; align-items: center; gap: 6px; }
    .tb-btn {
      border: 1px solid rgba(255,255,255,0.22);
      background: rgba(255,255,255,0.1);
      color: #fff;
      padding: 6px 10px;
      border-radius: 9px;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
    }
    .tb-btn.active { background: #7c3aed; border-color: #a78bfa; }
    .tb-print {
      background: linear-gradient(135deg, #10b981, #059669);
      border: none;
      color: #fff;
      padding: 7px 14px;
      border-radius: 9px;
      font-size: 12px;
      font-weight: 800;
      cursor: pointer;
    }
    .ticket-wrap {
      background: #ffffff;
      width: ${widthMm}mm;
      padding: 4.5mm 3.5mm 6mm;
      box-shadow: 0 16px 42px rgba(15, 23, 42, 0.2);
      border-top: 4px solid #09090b;
      position: relative;
      transition: width 0.2s ease;
    }
    .ticket-wrap.w58 { width: 58mm; padding: 3mm 2.5mm 5mm; font-size: 10.5px; }
    .center { text-align: center; }
    .right { text-align: right; }
    .mono { font-variant-numeric: tabular-nums; }
    .brand-mark {
      display: inline-block;
      border: 2px solid #09090b;
      padding: 2px 9px;
      font-size: 10px;
      font-weight: 900;
      letter-spacing: 0.14em;
      margin-bottom: 5px;
    }
    .co-name { font-size: 14px; font-weight: 900; letter-spacing: 0.04em; line-height: 1.2; text-transform: uppercase; }
    .st-meta { font-size: 9.8px; line-height: 1.4; color: #27272a; margin-top: 3px; }
    .rule-double { border-top: 2px dashed #09090b; border-bottom: 1px solid #09090b; height: 4px; margin: 7px 0; }
    .rule-dash { border-top: 1px dashed #3f3f46; margin: 6px 0; }

    .doc-banner {
      background: #09090b;
      color: #ffffff;
      text-align: center;
      padding: 6px 5px;
      margin: 5px 0;
    }
    .doc-title { font-size: 13.5px; font-weight: 900; letter-spacing: 0.09em; }
    .doc-sub { font-size: 9.5px; letter-spacing: 0.06em; margin-top: 2px; font-weight: 700; opacity: 0.92; }

    .sold-to-box {
      border: 1.5px solid #09090b;
      padding: 5px 6px;
      margin: 6px 0;
      background: #fafafa;
    }
    .sold-label { font-size: 9px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: #3f3f46; }
    .sold-name { font-size: 13px; font-weight: 900; text-transform: uppercase; margin-top: 1px; line-height: 1.25; }
    .sold-sub { font-size: 10px; margin-top: 2px; font-weight: 700; }

    .kv-row {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 6px;
      font-size: 10.5px;
      line-height: 1.48;
    }
    .kv-row .k { color: #27272a; }
    .kv-row .v { font-weight: 800; text-align: right; }

    table.items { width: 100%; border-collapse: collapse; margin: 4px 0; font-size: 10.5px; }
    table.items th {
      border-top: 1.5px solid #09090b;
      border-bottom: 1.5px solid #09090b;
      padding: 4px 2px;
      font-size: 9.5px;
      text-align: left;
      text-transform: uppercase;
    }
    table.items td { padding: 5px 2px; vertical-align: top; border-bottom: 1px dashed #d4d4d8; }
    table.items th.r, table.items td.r { text-align: right; }

    .vat-box {
      border-top: 1px dashed #09090b;
      border-bottom: 1px dashed #09090b;
      padding: 4px 0;
      margin: 5px 0;
      font-size: 10px;
    }
    .vat-hdr { font-size: 9px; font-weight: 900; letter-spacing: 0.06em; margin-bottom: 2px; }

    .mpesa-box {
      border: 1.5px dashed #09090b;
      padding: 5px 6px;
      margin: 6px 0;
      text-align: center;
      background: #f4f4f5;
    }
    .mpesa-box .tag { font-size: 9.5px; font-weight: 800; letter-spacing: 0.06em; }
    .mpesa-box .code { font-size: 13.5px; font-weight: 900; letter-spacing: 0.08em; margin-top: 2px; }

    .totals-panel { margin: 5px 0; }
    .tot-line {
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      padding: 2.5px 0;
    }
    .tot-line.big {
      font-size: 13px;
      font-weight: 900;
      border-top: 1.5px solid #09090b;
      border-bottom: 1.5px solid #09090b;
      padding: 4.5px 0;
      margin: 4px 0;
    }
    .debt-highlight {
      border: 2px solid #09090b;
      padding: 6px;
      margin: 6px 0;
      background: #f4f4f5;
    }
    .debt-highlight .hdr {
      font-size: 9.5px;
      font-weight: 900;
      letter-spacing: 0.08em;
      text-align: center;
      border-bottom: 1px dashed #09090b;
      padding-bottom: 3px;
      margin-bottom: 4px;
    }
    .debt-total-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-top: 1.5px solid #09090b;
      margin-top: 4px;
      padding-top: 4px;
      font-size: 12px;
      font-weight: 900;
    }
    .paid-stamp {
      border: 2px solid #09090b;
      text-align: center;
      padding: 4px;
      font-size: 11px;
      font-weight: 900;
      letter-spacing: 0.1em;
      margin: 6px 0;
    }

    .sig-area { margin-top: 12px; font-size: 10px; }
    .sig-line { border-top: 1px dashed #09090b; margin-top: 18px; padding-top: 3px; font-size: 9.5px; text-align: center; }

    .barcode-strip {
      margin: 8px auto 4px;
      height: 24px;
      width: 82%;
      background: repeating-linear-gradient(
        90deg,
        #09090b 0px, #09090b 2px,
        #fff 2px, #fff 4px,
        #09090b 4px, #09090b 5px,
        #fff 5px, #fff 8px,
        #09090b 8px, #09090b 11px,
        #fff 11px, #fff 13px
      );
    }
    .footer-note { text-align: center; font-size: 9px; line-height: 1.45; color: #27272a; margin-top: 6px; }

    @media print {
      body { background: #ffffff; padding: 0; }
      .toolbar { display: none !important; }
      .ticket-wrap { box-shadow: none; border-top: none; margin: 0; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div class="tb-group">
      <button type="button" id="btn80" class="tb-btn ${widthMm === 80 ? "active" : ""}" onclick="setWidth(80)">80mm Roll</button>
      <button type="button" id="btn58" class="tb-btn ${widthMm === 58 ? "active" : ""}" onclick="setWidth(58)">58mm Roll</button>
    </div>
    <div class="tb-group">
      <button type="button" class="tb-print" onclick="window.print()">Print Thermal Receipt</button>
      <button type="button" class="tb-btn" onclick="window.close()">Close</button>
    </div>
  </div>

  <div id="ticket" class="ticket-wrap ${widthMm === 58 ? "w58" : ""}">
    <!-- 1. COMPANY / STATION HEADER -->
    <div class="center">
      <div class="brand-mark">FORECOURT POS</div>
      <div class="co-name">${esc(data.stationName)}</div>
      <div class="st-meta">
        ${esc(companyName)}${data.stationCode ? ` (${esc(data.stationCode)})` : ""}<br/>
        ${data.stationAddress ? `${esc(data.stationAddress)}<br/>` : ""}
        ${data.stationPhone ? `TEL: ${esc(data.stationPhone)}` : ""}${data.stationTill ? `${data.stationPhone ? " · " : ""}TILL: ${esc(data.stationTill)}` : ""}
        ${kraPin ? `<br/><strong>PIN: ${esc(kraPin)}</strong>` : ""}
      </div>
    </div>

    <div class="rule-double"></div>

    <!-- 2. DYNAMIC DOCUMENT TYPE BANNER -->
    <div class="doc-banner">
      <div class="doc-title">${esc(docTitle)}</div>
      <div class="doc-sub">${esc(tenderBadge)}</div>
    </div>

    <!-- 3. SOLD TO CUSTOMER BLOCK -->
    <div class="sold-to-box">
      <div class="sold-label">SOLD TO CUSTOMER:</div>
      <div class="sold-name">${esc(data.customerName)}</div>
      <div class="sold-sub">
        TEL: ${esc(data.customerPhone || "N/A")}${data.vehicleReg ? ` &nbsp;|&nbsp; REG: ${esc(data.vehicleReg)}` : ""}
      </div>
    </div>

    <!-- 4. DISPATCH METADATA -->
    <div class="kv-row"><span class="k">Receipt No:</span><span class="v mono">${esc(data.receiptNo)}</span></div>
    ${data.invoiceNo ? `<div class="kv-row"><span class="k">Reference:</span><span class="v mono">${esc(data.invoiceNo)}</span></div>` : ""}
    <div class="kv-row"><span class="k">Date / Time:</span><span class="v">${esc(issuedStr)}</span></div>
    <div class="kv-row"><span class="k">Point / Pump:</span><span class="v">${esc(data.pumpName)}</span></div>
    <div class="kv-row"><span class="k">Served By:</span><span class="v">${esc(data.attendantName)}</span></div>

    <!-- 5. ITEMIZED PRODUCT LINES -->
    <table class="items">
      <thead>
        <tr>
          <th style="width:42%">ITEM</th>
          <th class="r" style="width:19%">QTY</th>
          <th class="r" style="width:17%">RATE</th>
          <th class="r" style="width:22%">AMOUNT</th>
        </tr>
      </thead>
      <tbody>
        ${
          data.extraLines && data.extraLines.length > 0
            ? data.extraLines
                .map(
                  (ln) => `
        <tr>
          <td>
            <strong>${esc(ln.label)}</strong><br/>
            <span style="font-size:9px;color:#3f3f46;">${
              ln.sublabel ? `${esc(ln.sublabel)} · ` : ""
            }${esc(ln.vatTag)}</span>
          </td>
          <td class="r mono">${esc(ln.qtyDisplay)}</td>
          <td class="r mono">${esc(ln.rateStr)}</td>
          <td class="r mono"><strong>${esc(money(ln.amount))}</strong></td>
        </tr>`
                )
                .join("")
            : `
        <tr>
          <td>
            <strong>${esc(data.fuelName)}</strong><br/>
            <span style="font-size:9px;color:#3f3f46;">${breakdown.isVatApplied ? `VAT ${breakdown.vatRatePct}% Incl.` : "Tax Exempt"}</span>
          </td>
          <td class="r mono">${esc(qtyDisplay)}</td>
          <td class="r mono">${esc(rateStr)}</td>
          <td class="r mono"><strong>${esc(money(data.totalAmount))}</strong></td>
        </tr>`
        }
      </tbody>
    </table>

    ${
      showVatBlock
        ? breakdown.isVatApplied
          ? `
      <div class="vat-box">
        <div class="vat-hdr">TAX BREAKDOWN (VAT ${breakdown.vatRatePct}% INCLUSIVE)</div>
        <div class="kv-row"><span class="k">Taxable Amt (Excl. VAT):</span><span class="v mono">${esc(money(breakdown.netAmount))}</span></div>
        <div class="kv-row"><span class="k">VAT (${breakdown.vatRatePct}% Inclusive):</span><span class="v mono">${esc(money(breakdown.vatAmount))}</span></div>
        <div class="kv-row"><span class="k"><strong>Total (VAT Incl.):</strong></span><span class="v mono"><strong>${esc(money(breakdown.grossAmount))}</strong></span></div>
      </div>`
          : `
      <div class="vat-box">
        <div class="kv-row"><span class="k">Tax Status:</span><span class="v">VAT Exempt (0%)</span></div>
      </div>`
        : ""
    }

    <!-- 6. PAYMENT TENDER & DEBT LEDGER -->
    <div class="totals-panel">
      <div class="tot-line">
        <span>GROSS SALE TOTAL</span>
        <span class="mono"><strong>${esc(money(data.totalAmount))}</strong></span>
      </div>
      <div class="tot-line">
        <span>PAYMENT MODE</span>
        <span style="font-weight:900;">${
          method === "mpesa"
            ? "M-PESA"
            : method === "card"
            ? "VISA / CARD"
            : method === "cash"
            ? "CASH"
            : "CREDIT ACCOUNT"
        }</span>
      </div>
    </div>

    ${
      method === "mpesa"
        ? `
      <div class="mpesa-box">
        <div class="tag">M-PESA CONFIRMATION CODE</div>
        <div class="code mono">${esc(data.mpesaCode || "VERIFIED COUNTER")}</div>
      </div>`
        : ""
    }

    ${
      isCredit
        ? `
      <div class="debt-highlight">
        <div class="hdr">CUSTOMER DEBT &amp; SETTLEMENT SUMMARY</div>
        <div class="kv-row">
          <span class="k">${data.previousDebt < -0.01 ? "Prepaid Credit B/F:" : "Previous Debt B/F:"}</span>
          <span class="v mono">${
            data.previousDebt < -0.01
              ? `Cr ${esc(money(Math.abs(data.previousDebt)))}`
              : esc(money(data.previousDebt))
          }</span>
        </div>
        <div class="kv-row">
          <span class="k">Sale Amount Today:</span>
          <span class="v mono">${esc(money(data.totalAmount))}</span>
        </div>
        <div class="kv-row">
          <span class="k">Paid Amount${esc(upfrontTag)}:</span>
          <span class="v mono">${esc(money(data.paidAmount))}</span>
        </div>
        <div class="kv-row">
          <span class="k"><strong>Today's Net Charge:</strong></span>
          <span class="v mono"><strong>${esc(money(data.todayDebt))}</strong></span>
        </div>
        <div class="debt-total-row">
          <span>${
            data.totalOutstandingDebt < -0.01
              ? "CUSTOMER CREDIT (OVERPAID):"
              : "TOTAL OUTSTANDING DEBT:"
          }</span>
          <span class="mono">${
            data.totalOutstandingDebt < -0.01
              ? `Cr ${esc(money(Math.abs(data.totalOutstandingDebt)))}`
              : esc(money(data.totalOutstandingDebt))
          }</span>
        </div>
        ${
          availCredit !== null
            ? `<div class="kv-row" style="margin-top:3px;font-size:9.5px;">
                 <span class="k">Credit Limit (${esc(money(creditLimit))}):</span>
                 <span class="v mono">Avail ${esc(money(availCredit))}</span>
               </div>`
            : ""
        }
      </div>
      ${
        data.paidAmount > 0 && data.mpesaCode
          ? `<div class="mpesa-box"><div class="tag">DEPOSIT M-PESA CODE</div><div class="code mono">${esc(data.mpesaCode)}</div></div>`
          : ""
      }
      <div class="sig-area">
        <div class="center" style="font-size:9px;">I confirm receipt of goods listed above on approved credit terms.</div>
        <div class="sig-line">Customer / Driver Signature &amp; ID</div>
      </div>`
        : `
      <div class="tot-line big">
        <span>PAID AMOUNT</span>
        <span class="mono">${esc(money(data.paidAmount))}</span>
      </div>
      <div class="kv-row">
        <span class="k">Receipt Balance Due:</span>
        <span class="v mono">KES 0.00 (SETTLED)</span>
      </div>
      ${
        data.totalOutstandingDebt > 0
          ? `<div class="kv-row" style="margin-top:2px;">
               <span class="k">Acct Prior Credit Bal:</span>
               <span class="v mono">${esc(money(data.totalOutstandingDebt))}</span>
             </div>`
          : ""
      }
      <div class="paid-stamp">
        *** ${method === "mpesa" ? "PAID BY M-PESA" : method === "card" ? "PAID BY VISA / CARD" : "PAID BY CASH"} ***
      </div>`
    }

    <div class="rule-dash"></div>
    <div class="barcode-strip"></div>
    <div class="footer-note">
      Ref: ${esc(data.receiptNo)} · Printed ${esc(printedStr)}<br/>
      Prices ${breakdown.isVatApplied ? `inclusive of ${breakdown.vatRatePct}% VAT` : "tax exempt"}<br/>
      Thank you for fueling with ${esc(data.stationName)}!
    </div>
  </div>

  <script>
    function setWidth(mm) {
      var ticket = document.getElementById('ticket');
      var styleEl = document.getElementById('page-size-style');
      var b80 = document.getElementById('btn80');
      var b58 = document.getElementById('btn58');
      if (mm === 58) {
        ticket.classList.add('w58');
        b58.classList.add('active');
        b80.classList.remove('active');
      } else {
        ticket.classList.remove('w58');
        b80.classList.add('active');
        b58.classList.remove('active');
      }
      if (styleEl) {
        styleEl.textContent = '@page { size: ' + mm + 'mm auto; margin: 2mm; }';
      }
    }
    ${autoPrint ? "window.onload = function(){ setTimeout(function(){ window.print(); }, 250); };" : ""}
  </script>
</body>
</html>`)
  win.document.close()
  return true
}

/**
 * Open a Super-Premium A5 (148mm x 210mm) Invoice print window with A5/A4 paper size switcher.
 */
export function printCreditA5Invoice(
  data: CreditReceiptDocumentData,
  options?: { autoPrint?: boolean; paperSize?: "A5" | "A4" }
): boolean {
  const win = window.open("", "_blank", "width=760,height=980")
  if (!win) return false

  const paperSize = options?.paperSize || "A5"
  const autoPrint = options?.autoPrint ?? true
  const method = normalizeReceiptMethod(data.paymentMethod)
  const isCredit = method === "credit"
  const invoiceNo = data.invoiceNo || `INV-${data.receiptNo}`
  const issuedStr = formatDateTime(data.saleDateIso)
  const printedStr = new Date().toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" })
  const rateStr = data.pricePerLiter > 0 ? `${formatExactPrice(data.pricePerLiter)}/${data.unitLabel === "x" ? "unit" : "L"}` : "Standard Rate"
  const precision = typeof data.qtyPrecision === "number" ? data.qtyPrecision : 2
  const unitLbl = data.unitLabel ?? "L"
  const qtyDisplay = unitLbl === "x" ? `${data.litersSold.toFixed(0)} units` : `${data.litersSold.toFixed(precision)} ${unitLbl}`

  const { breakdown, kraPin, companyName } = resolveReceiptVat(data)
  const headerBadge = isCredit ? "CREDIT SALE INVOICE" : "OFFICIAL TAX / SALES INVOICE"
  const tenderText =
    method === "mpesa"
      ? `M-PESA${data.mpesaCode ? ` · CODE: ${data.mpesaCode}` : ""}`
      : method === "card"
      ? "VISA / CARD PAYMENT"
      : method === "cash"
      ? "CASH PAYMENT"
      : data.paidAmount > 0
      ? `ON CREDIT (${money(data.paidAmount)} PAID NOW)`
      : "ON APPROVED CREDIT"

  win.document.open()
  win.document.write(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${esc(headerBadge)} ${esc(invoiceNo)} · ${esc(data.customerName)}</title>
  <style id="a5-page-style">
    @page { size: ${paperSize} portrait; margin: 7mm; }
  </style>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Inter', 'Segoe UI', Arial, sans-serif; }
    body {
      background: #e2e8f0;
      padding: 16px 12px 30px;
      color: #0f172a;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .toolbar {
      max-width: 148mm;
      margin: 0 auto 12px;
      background: #0f172a;
      color: #fff;
      padding: 9px 12px;
      border-radius: 12px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      box-shadow: 0 10px 25px rgba(15,23,42,0.22);
    }
    .tb-btn {
      border: 1px solid rgba(255,255,255,0.22);
      background: rgba(255,255,255,0.1);
      color: #fff;
      padding: 5px 10px;
      border-radius: 8px;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
    }
    .tb-btn.active { background: #7c3aed; border-color: #a78bfa; }
    .tb-print {
      border: none;
      background: linear-gradient(135deg, #6d28d9, #059669);
      color: #fff;
      padding: 6px 14px;
      border-radius: 8px;
      font-size: 11.5px;
      font-weight: 800;
      cursor: pointer;
    }
    .sheet {
      width: 148mm;
      min-height: 196mm;
      margin: 0 auto;
      background: #ffffff;
      border-radius: 14px;
      border: 1px solid #cbd5e1;
      overflow: hidden;
      box-shadow: 0 16px 42px rgba(15, 23, 42, 0.14);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .sheet.a4-mode { width: 190mm; }
    .banner {
      background: linear-gradient(135deg, #071b45 0%, #5b21b6 54%, #059669 100%);
      color: #ffffff;
      padding: 15px 18px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
    }
    .st-title { font-size: 15px; font-weight: 900; letter-spacing: 0.03em; text-transform: uppercase; }
    .co-sub { font-size: 9.5px; color: #cbd5e1; margin-top: 2px; line-height: 1.4; }
    .inv-meta { text-align: right; }
    .inv-pill {
      display: inline-block;
      background: rgba(255,255,255,0.18);
      border: 1px solid rgba(255,255,255,0.34);
      padding: 3px 9px;
      border-radius: 999px;
      font-size: 9px;
      font-weight: 900;
      letter-spacing: 0.08em;
      margin-bottom: 5px;
    }
    .inv-num { font-size: 15px; font-weight: 900; font-family: monospace; }
    .inv-date { font-size: 9.5px; color: #e2e8f0; margin-top: 2px; }

    .content { padding: 14px 18px; flex: 1; }
    .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 12px; }
    .card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 9px 11px;
    }
    .card-lbl { font-size: 8.5px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.07em; color: #64748b; margin-bottom: 4px; }
    .cust-name { font-size: 12.5px; font-weight: 900; color: #0f172a; margin-bottom: 3px; }
    .kv { font-size: 10px; color: #334155; line-height: 1.5; }
    .kv strong { color: #0f172a; }

    table { width: 100%; border-collapse: collapse; margin-bottom: 12px; border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden; }
    thead tr { background: #0f172a; color: #fff; font-size: 9px; text-transform: uppercase; letter-spacing: 0.05em; }
    th, td { padding: 7px 9px; font-size: 10.5px; border-bottom: 1px solid #e2e8f0; }
    th.num, td.num { text-align: right; font-family: monospace; }

    .settlement-grid { display: grid; grid-template-columns: 1fr 1.15fr; gap: 10px; align-items: stretch; margin-bottom: 14px; }
    .notice-box {
      border-radius: 10px;
      padding: 9px 11px;
      font-size: 9.8px;
      line-height: 1.5;
      border: 1px solid ${isCredit ? "#ddd6fe" : "#a7f3d0"};
      background: ${isCredit ? "#f5f3ff" : "#ecfdf5"};
      color: ${isCredit ? "#3b0764" : "#065f46"};
    }
    .notice-box h5 { font-size: 9px; font-weight: 900; text-transform: uppercase; margin-bottom: 4px; letter-spacing: 0.06em; }
    .totals-box {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      padding: 9px 11px;
    }
    .t-row { display: flex; justify-content: space-between; font-size: 10.5px; padding: 3.5px 0; border-bottom: 1px dashed #cbd5e1; }
    .t-row.emph { font-weight: 800; color: #059669; }
    .t-row.debt { font-weight: 900; color: #be123c; }
    .t-row.grand {
      border-bottom: none;
      margin-top: 4px;
      padding-top: 6px;
      border-top: 2px solid #0f172a;
      font-size: 12.5px;
      font-weight: 900;
      color: ${isCredit ? "#5b21b6" : "#047857"};
    }

    .sigs { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-top: 16px; }
    .sig-line { border-top: 1px dashed #64748b; padding-top: 4px; font-size: 9.5px; color: #475569; font-weight: 600; }

    .foot {
      background: #f8fafc;
      border-top: 1px solid #e2e8f0;
      padding: 8px 18px;
      display: flex;
      justify-content: space-between;
      font-size: 8.8px;
      color: #64748b;
    }
    @media print {
      body { background: #ffffff; padding: 0; }
      .toolbar { display: none !important; }
      .sheet { box-shadow: none; border: 1px solid #cbd5e1; border-radius: 0; min-height: auto; }
    }
  </style>
</head>
<body>
  <div class="toolbar" id="tb">
    <div style="display:flex;gap:6px;align-items:center;">
      <button type="button" id="pA5" class="tb-btn ${paperSize === "A5" ? "active" : ""}" onclick="setPaper('A5')">A5 Portrait</button>
      <button type="button" id="pA4" class="tb-btn ${paperSize === "A4" ? "active" : ""}" onclick="setPaper('A4')">A4 Portrait</button>
    </div>
    <div style="display:flex;gap:6px;align-items:center;">
      <button type="button" class="tb-print" onclick="window.print()">Print ${paperSize} Invoice</button>
      <button type="button" class="tb-btn" onclick="window.close()">Close</button>
    </div>
  </div>

  <div id="a5-sheet" class="sheet ${paperSize === "A4" ? "a4-mode" : ""}">
    <div>
      <div class="banner">
        <div>
          <div class="st-title">${esc(data.stationName)}</div>
          <div class="co-sub">
            ${esc(companyName)}${data.stationCode ? ` · ${esc(data.stationCode)}` : ""}<br/>
            ${data.stationAddress ? `${esc(data.stationAddress)}<br/>` : ""}
            ${data.stationPhone ? `Tel: ${esc(data.stationPhone)}` : ""}${data.stationTill ? ` · Till: ${esc(data.stationTill)}` : ""}
            ${kraPin ? ` · KRA PIN: ${esc(kraPin)}` : ""}
          </div>
        </div>
        <div class="inv-meta">
          <div class="inv-pill">${esc(headerBadge)}</div>
          <div class="inv-num">${esc(invoiceNo)}</div>
          <div class="inv-date">${esc(issuedStr)}</div>
        </div>
      </div>

      <div class="content">
        <div class="grid2">
          <div class="card">
            <div class="card-lbl">Sold To · Customer Account</div>
            <div class="cust-name">${esc(data.customerName)}</div>
            <div class="kv">
              <div><strong>Phone:</strong> ${esc(data.customerPhone || "—")}</div>
              ${data.vehicleReg ? `<div><strong>Vehicle Reg:</strong> ${esc(data.vehicleReg)}</div>` : ""}
              ${data.customerAddress ? `<div><strong>Address:</strong> ${esc(data.customerAddress)}</div>` : ""}
              <div><strong>Account:</strong> ${data.isRegisteredAccount ? "Registered Credit Fleet" : "Office Counter Customer"}</div>
            </div>
          </div>

          <div class="card">
            <div class="card-lbl">Forecourt &amp; Tender Telemetry</div>
            <div class="kv">
              <div><strong>POS Receipt:</strong> ${esc(data.receiptNo)}</div>
              <div><strong>Dispenser:</strong> ${esc(data.pumpName)}</div>
              <div><strong>Served By:</strong> ${esc(data.attendantName)}</div>
              <div><strong>Tender Mode:</strong> ${esc(tenderText)}</div>
            </div>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width:7%">#</th>
              <th style="width:43%">Product &amp; Forecourt Details</th>
              <th class="num" style="width:16%">Qty</th>
              <th class="num" style="width:17%">Rate</th>
              <th class="num" style="width:17%">Total</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>1</td>
              <td>
                <div style="font-weight:800;color:#0f172a;">${esc(data.fuelName)}</div>
                <div style="font-size:9px;color:#64748b;">${esc(data.pumpName)} · ${breakdown.isVatApplied ? `VAT ${breakdown.vatRatePct}% Inclusive` : "Tax Exempt"}</div>
              </td>
              <td class="num">${esc(qtyDisplay)}</td>
              <td class="num">${esc(rateStr)}</td>
              <td class="num" style="font-weight:900;">${esc(money(data.totalAmount))}</td>
            </tr>
          </tbody>
        </table>

        <div class="settlement-grid">
          <div class="notice-box">
            ${
              isCredit
                ? `<h5>Credit Terms &amp; Account Verification</h5>
                   <p>Issued to <strong>${esc(data.customerName)}</strong>. Quote <strong>${esc(invoiceNo)}</strong> when settling via M-Pesa, Bank EFT, or Office Cash.</p>
                   ${data.creditLimit && data.creditLimit > 0 ? `<p style="margin-top:4px;"><strong>Credit Cap:</strong> ${esc(money(data.creditLimit))}</p>` : ""}`
                : `<h5>Payment Settled in Full</h5>
                   <p>Settled immediately at dispatch via <strong>${
                     method === "mpesa" ? "M-PESA" : method === "card" ? "VISA / CARD" : "CASH"
                   }</strong>.</p>
                   ${method === "mpesa" ? `<p style="margin-top:4px;"><strong>M-Pesa Code:</strong> <span style="font-family:monospace;font-weight:900;">${esc(data.mpesaCode || "COUNTER VERIFIED")}</span></p>` : ""}`
            }
          </div>

          <div class="totals-box">
            ${
              breakdown.isVatApplied
                ? `
              <div class="t-row"><span>Taxable Amt (Excl. VAT)</span><span style="font-family:monospace;">${esc(money(breakdown.netAmount))}</span></div>
              <div class="t-row"><span>VAT (${breakdown.vatRatePct}% Inclusive)</span><span style="font-family:monospace;">${esc(money(breakdown.vatAmount))}</span></div>`
                : `
              <div class="t-row"><span>Tax Status</span><span style="font-family:monospace;">VAT Exempt</span></div>`
            }
            <div class="t-row"><span>Gross Total (Incl.)</span><span style="font-family:monospace;font-weight:700;">${esc(money(data.totalAmount))}</span></div>
            ${
              isCredit
                ? `
              <div class="t-row"><span>${
                data.previousDebt < -0.01 ? "Prepaid Credit B/F" : "Previous Debt B/F"
              }</span><span style="font-family:monospace;font-weight:700;">${
                data.previousDebt < -0.01
                  ? `Cr ${esc(money(Math.abs(data.previousDebt)))}`
                  : esc(money(data.previousDebt))
              }</span></div>
              <div class="t-row emph"><span>Paid Now</span><span style="font-family:monospace;">− ${esc(money(data.paidAmount))}</span></div>
              <div class="t-row debt"><span>Today's Net Charge</span><span style="font-family:monospace;">${esc(money(data.todayDebt))}</span></div>
              <div class="t-row grand"><span>${
                data.totalOutstandingDebt < -0.01 ? "REMAINING CREDIT (OVERPAID)" : "TOTAL OUTSTANDING DEBT"
              }</span><span style="font-family:monospace;">${
                data.totalOutstandingDebt < -0.01
                  ? `Cr ${esc(money(Math.abs(data.totalOutstandingDebt)))}`
                  : esc(money(data.totalOutstandingDebt))
              }</span></div>`
                : `
              <div class="t-row emph"><span>Paid (${method === "mpesa" ? "M-Pesa" : method === "card" ? "Visa/Card" : "Cash"})</span><span style="font-family:monospace;">${esc(money(data.paidAmount))}</span></div>
              <div class="t-row grand"><span>INVOICE BALANCE DUE</span><span style="font-family:monospace;">KES 0.00</span></div>`
            }
          </div>
        </div>

        <div class="sigs">
          <div><div class="sig-line">Authorized Signature (${esc(data.attendantName)})</div></div>
          <div><div class="sig-line">Received By / Driver Signature (${esc(data.customerName)})</div></div>
        </div>
      </div>
    </div>

    <div class="foot">
      <span>${esc(data.stationName)} · Commercial A5 Dispatch Invoice</span>
      <span>Printed: ${esc(printedStr)}</span>
    </div>
  </div>

  <script>
    function setPaper(sz) {
      var sheet = document.getElementById('a5-sheet');
      var st = document.getElementById('a5-page-style');
      var tb = document.getElementById('tb');
      var b5 = document.getElementById('pA5');
      var b4 = document.getElementById('pA4');
      var pr = tb.querySelector('.tb-print');
      if (sz === 'A4') {
        sheet.classList.add('a4-mode');
        tb.style.maxWidth = '190mm';
        b4.classList.add('active');
        b5.classList.remove('active');
        pr.textContent = 'Print A4 Invoice';
      } else {
        sheet.classList.remove('a4-mode');
        tb.style.maxWidth = '148mm';
        b5.classList.add('active');
        b4.classList.remove('active');
        pr.textContent = 'Print A5 Invoice';
      }
      if (st) st.textContent = '@page { size: ' + sz + ' portrait; margin: 7mm; }';
    }
    ${autoPrint ? "window.onload = function(){ setTimeout(function(){ window.print(); }, 250); };" : ""}
  </script>
</body>
</html>`)
  win.document.close()
  return true
}
