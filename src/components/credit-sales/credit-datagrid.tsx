"use client"

import React, { useMemo, useState } from "react"
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Droplets,
  Eye,
  FileText,
  HandCoins,
  Loader2,
  Printer,
  Receipt,
  Trash2,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react"
import { formatCurrency, formatDateTime, formatExactPrice } from "@/lib/utils"
import {
  PAYMENT_METHOD_META,
  type EnrichedCreditSale,
  type EnrichedCreditAccount,
  type UnregisteredDebtorSummary,
  type CreditPaymentRow,
  type CreditCustomerRow,
} from "./credit-intelligence"

export type CreditLedgerTab = "sales" | "accounts" | "payments" | "unregistered"
export type CreditSaleSortKey = "date" | "receipt" | "customer" | "station" | "liters" | "amount"

export function CreditMassiveDataGrid({
  loading,
  activeTab,
  onTabChange,
  enrichedSales,
  accounts,
  payments,
  customers,
  unregisteredDebtors,
  onReceivePayment,
  onOpenStatement,
  onViewSaleInvoice,
  onPrintSaleThermalDirect,
  onPrintSaleInvoiceDirect,
  onRegisterDebtor,
  onViewPaymentReceipt,
  onVoidPayment,
}: {
  loading: boolean
  activeTab: CreditLedgerTab
  onTabChange: (t: CreditLedgerTab) => void
  enrichedSales: EnrichedCreditSale[]
  accounts: EnrichedCreditAccount[]
  payments: CreditPaymentRow[]
  customers: CreditCustomerRow[]
  unregisteredDebtors: UnregisteredDebtorSummary[]
  onReceivePayment: (customer: CreditCustomerRow) => void
  onOpenStatement: (customer: CreditCustomerRow) => void
  onViewSaleInvoice: (sale: EnrichedCreditSale) => void
  onPrintSaleThermalDirect: (sale: EnrichedCreditSale) => void
  onPrintSaleInvoiceDirect: (sale: EnrichedCreditSale) => void
  onRegisterDebtor: (d: UnregisteredDebtorSummary) => Promise<void>
  onViewPaymentReceipt: (p: CreditPaymentRow) => void
  onVoidPayment: (p: CreditPaymentRow) => Promise<void>
}) {
  const [compact, setCompact] = useState(false)
  const [sortKey, setSortKey] = useState<CreditSaleSortKey>("date")
  const [sortAsc, setSortAsc] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(15)

  const handleSort = (k: CreditSaleSortKey) => {
    if (sortKey === k) setSortAsc((v) => !v)
    else {
      setSortKey(k)
      setSortAsc(k === "customer" || k === "station" || k === "receipt")
    }
    setPage(1)
  }

  const sortedSales = useMemo(() => {
    return [...enrichedSales].sort((a, b) => {
      let cmp = 0
      switch (sortKey) {
        case "receipt":
          cmp = a.receiptNo.localeCompare(b.receiptNo)
          break
        case "customer":
          cmp = a.displayCustomerName.localeCompare(b.displayCustomerName)
          break
        case "station":
          cmp = a.stationName.localeCompare(b.stationName)
          break
        case "liters":
          cmp = a.litersSold - b.litersSold
          break
        case "amount":
          cmp = a.amountKes - b.amountKes
          break
        default:
          cmp = new Date(a.saleDateIso).getTime() - new Date(b.saleDateIso).getTime()
      }
      return sortAsc ? cmp : -cmp
    })
  }, [enrichedSales, sortKey, sortAsc])

  const effectiveLimit = pageSize <= 0 ? Math.max(1, sortedSales.length) : pageSize
  const totalPages = Math.max(1, Math.ceil(sortedSales.length / effectiveLimit))
  const safePage = Math.min(page, totalPages)
  const pagedSales = useMemo(() => {
    const start = (safePage - 1) * effectiveLimit
    return sortedSales.slice(start, start + effectiveLimit)
  }, [sortedSales, safePage, effectiveLimit])

  const salesTotals = useMemo(
    () =>
      enrichedSales.reduce(
        (acc, s) => ({
          liters: acc.liters + s.litersSold,
          amount: acc.amount + s.amountKes,
        }),
        { liters: 0, amount: 0 }
      ),
    [enrichedSales]
  )

  const pad = compact ? "py-2 px-2.5" : "py-3 px-3"

  return (
    <div className="bg-white/95 backdrop-blur-xl rounded-[26px] border border-white shadow-[0_8px_36px_rgba(12,35,90,0.08)] overflow-hidden">
      {/* Control Toolbar */}
      <div className="p-4 sm:p-5 border-b border-slate-100 bg-gradient-to-r from-[#f8f6ff] via-white to-[#ecfdf5]/70 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-2xl bg-slate-100/90 border border-slate-200/70">
          {(
            [
              {
                id: "sales",
                label: "Credit Fuel Sales",
                count: enrichedSales.length,
                icon: CreditCard,
                activeCls: "bg-gradient-to-r from-[#071b45] via-purple-700 to-violet-600 text-white shadow-sm",
              },
              {
                id: "accounts",
                label: "Customer Accounts & Aging",
                count: accounts.length,
                icon: Users,
                activeCls: "bg-blue-700 text-white shadow-sm",
              },
              {
                id: "payments",
                label: "Received Payments",
                count: payments.length,
                icon: Wallet,
                activeCls: "bg-emerald-600 text-white shadow-sm",
              },
              {
                id: "unregistered",
                label: "Unregistered POS Debtors",
                count: unregisteredDebtors.length,
                icon: UserPlus,
                activeCls: "bg-amber-600 text-white shadow-sm",
              },
            ] as const
          ).map((t) => {
            const Icon = t.icon
            const act = activeTab === t.id
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onTabChange(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  act ? t.activeCls : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                    act ? "bg-white/20 text-white" : "bg-white text-slate-700"
                  }`}
                >
                  {t.count}
                </span>
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-2">
          {activeTab === "sales" && (
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value))
                setPage(1)
              }}
              className="px-2.5 py-1 rounded-full border border-slate-200 bg-white text-xs font-bold text-slate-700 outline-none"
            >
              <option value={15}>15 rows</option>
              <option value={30}>30 rows</option>
              <option value={60}>60 rows</option>
              <option value={0}>All rows</option>
            </select>
          )}
          <button
            type="button"
            onClick={() => setCompact((c) => !c)}
            className="px-3 py-1.5 rounded-full border border-slate-200 bg-white text-[11px] font-bold text-slate-700 hover:border-purple-300 transition"
          >
            {compact ? "Comfortable" : "Compact"}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-24 gap-3">
          <Loader2 className="w-8 h-8 text-purple-600 animate-spin" />
          <p className="text-xs font-semibold text-slate-500">Synchronizing credit dispatches, receivables balances, and settlements...</p>
        </div>
      ) : activeTab === "sales" ? (
        /* TAB 1: MASSIVE CREDIT FUEL SALES MATRIX */
        <>
          {pagedSales.length === 0 ? (
            <div className="text-center py-20 px-4">
              <HandCoins className="w-12 h-12 mx-auto text-slate-300 mb-3" />
              <p className="text-sm font-bold text-slate-600">No credit fuel sales match current filters</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1220px] text-xs border-collapse">
                <thead>
                  <tr className="text-[10px] font-black uppercase tracking-wider text-white">
                    <th colSpan={2} className="py-2 px-3 text-left bg-slate-900 border-r border-white/15">
                      Ticket &amp; Timestamp
                    </th>
                    <th colSpan={2} className="py-2 px-3 text-center bg-gradient-to-r from-purple-700 to-violet-700 border-r border-white/15">
                      Debtor Account &amp; Balance Context
                    </th>
                    <th colSpan={4} className="py-2 px-3 text-center bg-gradient-to-r from-blue-700 to-cyan-600 border-r border-white/15">
                      Station, Pump, Fuel Grade &amp; Volume
                    </th>
                    <th colSpan={2} className="py-2 px-3 text-center bg-gradient-to-r from-rose-700 to-emerald-700">
                      Credit Charged &amp; Settlement Actions
                    </th>
                  </tr>
                  <tr className="bg-slate-50/95 border-b-2 border-slate-200 text-[10.5px] font-extrabold text-slate-600 uppercase">
                    <th className="py-2.5 px-3 text-left">
                      <button type="button" onClick={() => handleSort("receipt")} className="inline-flex items-center gap-1 hover:text-purple-700">
                        Receipt No <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3 text-left border-r border-slate-200/80">
                      <button type="button" onClick={() => handleSort("date")} className="inline-flex items-center gap-1 hover:text-purple-700">
                        Date / Time <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3 text-left bg-purple-50/40">
                      <button type="button" onClick={() => handleSort("customer")} className="inline-flex items-center gap-1 hover:text-purple-700">
                        Customer / Account <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3 text-right bg-purple-50/50 border-r border-slate-200/80">
                      Account Balance Due
                    </th>
                    <th className="py-2.5 px-2.5 text-left bg-blue-50/40">
                      <button type="button" onClick={() => handleSort("station")} className="inline-flex items-center gap-1 hover:text-blue-700">
                        Station &amp; Attendant <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-2.5 text-left bg-blue-50/40">Pump &amp; Fuel</th>
                    <th className="py-2.5 px-2.5 text-right bg-cyan-50/40">Unit Rate</th>
                    <th className="py-2.5 px-2.5 text-right bg-cyan-50/50 border-r border-slate-200/80">
                      <button type="button" onClick={() => handleSort("liters")} className="inline-flex items-center gap-1 hover:text-cyan-700">
                        Liters <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3 text-right bg-rose-50/40">
                      <button type="button" onClick={() => handleSort("amount")} className="inline-flex items-center gap-1 hover:text-rose-700">
                        Credit Amount <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3 text-center bg-emerald-50/40">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedSales.map((row) => {
                    const cust = row.matchedCustomer
                    const matchedAcc = cust
                      ? accounts.find((a) => a.customer.credit_customer_id === cust.credit_customer_id)
                      : undefined
                    const displayBal = matchedAcc ? matchedAcc.effectiveBalance : Number(cust?.outstanding_balance || 0)
                    return (
                      <tr key={row.raw.sale_id} className="hover:bg-purple-50/30 transition-colors">
                        <td className={`${pad} whitespace-nowrap`}>
                          <span className="inline-flex items-center gap-1.5 font-mono font-black text-purple-700 bg-purple-50 px-2 py-0.5 rounded-lg">
                            <Receipt className="w-3 h-3" />
                            {row.receiptNo}
                          </span>
                        </td>

                        <td className={`${pad} whitespace-nowrap border-r border-slate-100 text-slate-600`}>
                          {formatDateTime(row.saleDateIso)}
                        </td>

                        <td className={`${pad} bg-purple-50/15`}>
                          <div className="space-y-0.5 min-w-[160px]">
                            <p className="font-black text-slate-900">{row.displayCustomerName}</p>
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                              <span className="font-mono text-slate-500">{row.displayPhone}</span>
                              {!row.isRegisteredAccount && (
                                <span className="px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-800 font-bold">
                                  Unregistered
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className={`${pad} text-right font-mono bg-purple-50/20 border-r border-slate-100 whitespace-nowrap`}>
                          {cust ? (
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full text-[10.5px] font-black ${
                                displayBal > 0
                                  ? "bg-rose-100 text-rose-700"
                                  : "bg-emerald-100 text-emerald-700"
                              }`}
                            >
                              {formatCurrency(displayBal)}
                            </span>
                          ) : (
                            <span className="text-slate-400 text-[10.5px]">Pending Reg</span>
                          )}
                        </td>

                        <td className={`${pad} bg-blue-50/10 whitespace-nowrap`}>
                          <p className="font-bold text-slate-800">{row.stationName}</p>
                          <p className="text-[10px] text-slate-500">{row.attendantName}</p>
                        </td>

                        <td className={`${pad} bg-blue-50/15`}>
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-800 font-bold text-[10.5px]">
                              {row.pumpName}
                            </span>
                            <span
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border text-[10px] font-bold"
                              style={{
                                backgroundColor: `${row.fuelColor}15`,
                                color: row.fuelColor,
                                borderColor: `${row.fuelColor}40`,
                              }}
                            >
                              <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: row.fuelColor }} />
                              {row.fuelName}
                            </span>
                          </div>
                        </td>

                        <td className={`${pad} text-right font-mono bg-cyan-50/15 text-slate-700 font-semibold whitespace-nowrap`}>
                          {row.exactRate > 0 ? `${formatExactPrice(row.exactRate)}/L` : "—"}
                        </td>

                        <td className={`${pad} text-right font-mono bg-cyan-50/25 border-r border-slate-100 whitespace-nowrap`}>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-xl bg-cyan-100/80 text-cyan-900 font-black">
                            <Droplets className="w-3 h-3 text-cyan-700" />
                            {row.litersSold.toFixed(2)} L
                          </span>
                        </td>

                        <td className={`${pad} text-right font-mono bg-rose-50/15 whitespace-nowrap`}>
                          <div className="space-y-0.5">
                            <span className={`text-sm font-black ${row.isCreditSale ? "text-rose-700" : "text-emerald-700"}`}>
                              {formatCurrency(row.amountKes)}
                            </span>
                            <div className="flex justify-end gap-1 text-[9.5px] font-bold">
                              {row.isCreditSale ? (
                                row.paidNowKes > 0 ? (
                                  <span className="px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800">
                                    Paid {formatCurrency(row.paidNowKes)} · Debt {formatCurrency(row.todayDebtKes)}
                                  </span>
                                ) : (
                                  <span className="px-1.5 py-0.2 rounded bg-purple-100 text-purple-800">ON CREDIT</span>
                                )
                              ) : (
                                <span className="px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 uppercase">
                                  {row.paymentMethod}{row.mpesaCode ? ` · ${row.mpesaCode}` : ""}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className={`${pad} text-center bg-emerald-50/15 whitespace-nowrap`}>
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onViewSaleInvoice(row)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-indigo-100 hover:bg-indigo-200 text-indigo-800 text-[10px] font-extrabold transition"
                              title="Preview Thermal Receipt & A5 Invoice"
                            >
                              <Eye className="w-3 h-3" /> View
                            </button>
                            <button
                              type="button"
                              onClick={() => onPrintSaleThermalDirect(row)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-slate-900 hover:bg-emerald-700 text-white text-[10px] font-extrabold transition shadow-xs"
                              title="Quick Print 80mm Thermal Receipt"
                            >
                              <Receipt className="w-3 h-3 text-emerald-300" /> Thermal
                            </button>
                            <button
                              type="button"
                              onClick={() => onPrintSaleInvoiceDirect(row)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-purple-700 hover:bg-purple-800 text-white text-[10px] font-extrabold transition shadow-xs"
                              title="Print Super A5 Invoice"
                            >
                              <Printer className="w-3 h-3" /> A5
                            </button>
                            {cust ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onOpenStatement(cust)}
                                  className="px-2 py-1 rounded-full bg-purple-100 hover:bg-purple-200 text-purple-800 text-[10px] font-extrabold transition"
                                >
                                  Stmt
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onReceivePayment(cust)}
                                  className="px-2.5 py-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-extrabold transition shadow-xs"
                                >
                                  Pay
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onTabChange("unregistered")}
                                className="px-2 py-1 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-800 text-[10px] font-extrabold transition"
                              >
                                Register
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-300 bg-gradient-to-r from-purple-50 via-blue-50 to-emerald-50 font-black font-mono text-xs text-slate-900">
                    <td colSpan={7} className="py-3 px-3 text-right uppercase text-[10.5px] text-slate-600 border-r border-slate-200">
                      Credit Sales Totals ({enrichedSales.length} dispatches):
                    </td>
                    <td className="py-3 px-2.5 text-right text-cyan-800 border-r border-slate-200">
                      {salesTotals.liters.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} L
                    </td>
                    <td className="py-3 px-3 text-right text-rose-700">
                      {formatCurrency(salesTotals.amount)}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}

          {sortedSales.length > effectiveLimit && (
            <div className="px-5 py-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-[#f8faff]">
              <p className="text-xs font-semibold text-slate-500">
                Showing <span className="font-black text-slate-800">{(safePage - 1) * effectiveLimit + 1}</span>–
                <span className="font-black text-slate-800">{Math.min(safePage * effectiveLimit, sortedSales.length)}</span> of{" "}
                <span className="font-black text-slate-800">{sortedSales.length}</span>
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-full border border-slate-200 bg-white disabled:opacity-40 hover:bg-slate-100 transition"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-3 text-xs font-black text-slate-700">
                  Page {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1.5 rounded-full border border-slate-200 bg-white disabled:opacity-40 hover:bg-slate-100 transition"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </>
      ) : activeTab === "accounts" ? (
        /* TAB 2: CREDIT ACCOUNTS & UTILIZATION MATRIX */
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-xs">
            <thead>
              <tr className="bg-blue-50/70 border-b border-blue-100 text-[10.5px] font-black uppercase text-blue-900">
                <th className="py-3 px-4 text-left">Customer Account</th>
                <th className="py-3 px-4 text-right">Credit Limit</th>
                <th className="py-3 px-4 text-right">Fuel Liters</th>
                <th className="py-3 px-4 text-right">Total Charged</th>
                <th className="py-3 px-4 text-right">Total Settled</th>
                <th className="py-3 px-4 text-right">Outstanding Balance</th>
                <th className="py-3 px-4 text-center">Limit Health</th>
                <th className="py-3 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {accounts.map((acc) => {
                const c = acc.customer
                const tierCls =
                  acc.healthTier === "overpaid"
                    ? "bg-teal-100 text-teal-800"
                    : acc.healthTier === "over_limit"
                    ? "bg-rose-100 text-rose-700"
                    : acc.healthTier === "near_limit"
                    ? "bg-amber-100 text-amber-800"
                    : acc.healthTier === "cleared"
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-blue-100 text-blue-700"
                return (
                  <tr key={c.credit_customer_id} className="hover:bg-blue-50/30">
                    <td className="py-3 px-4">
                      <p className="font-black text-slate-900">{c.customer_name}</p>
                      <p className="text-[10.5px] text-slate-500 font-mono">
                        {c.phone || "No phone"} · {acc.salesCount} loads / {acc.paymentsCount} payments
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-slate-700">
                      {c.credit_limit > 0 ? formatCurrency(c.credit_limit) : "Unlimited"}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-cyan-700">
                      {acc.totalLiters.toFixed(1)} L
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-purple-700">
                      {formatCurrency(acc.totalCreditSalesKes)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700">
                      {formatCurrency(acc.totalPaidKes)}
                    </td>
                    <td className={`py-3 px-4 text-right font-mono font-black ${acc.effectiveBalance < -0.01 ? "text-teal-700" : "text-rose-700"}`}>
                      {acc.effectiveBalance < -0.01
                        ? `Cr ${formatCurrency(Math.abs(acc.effectiveBalance))}`
                        : formatCurrency(acc.effectiveBalance)}
                      {acc.isOutOfSync && (
                        <p className="text-[9.5px] font-bold text-amber-700">DB: {formatCurrency(acc.dbStoredBalance)}</p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${tierCls}`}>
                        {acc.healthTier.replace("_", " ")}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenStatement(c)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-purple-100 hover:bg-purple-200 text-purple-800 text-[10px] font-bold transition"
                        >
                          <FileText className="w-3 h-3" /> Statement
                        </button>
                        <button
                          type="button"
                          onClick={() => onReceivePayment(c)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold transition"
                        >
                          <HandCoins className="w-3 h-3" /> Pay
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : activeTab === "payments" ? (
        /* TAB 3: SETTLEMENT PAYMENTS LEDGER */
        <div className="overflow-x-auto">
          {payments.length === 0 ? (
            <div className="py-16 text-center text-xs text-slate-400">No credit settlement payments recorded yet</div>
          ) : (
            <table className="w-full min-w-[950px] text-xs">
              <thead>
                <tr className="bg-emerald-50/70 border-b border-emerald-100 text-[10.5px] font-black uppercase text-emerald-900">
                  <th className="py-3 px-4 text-left">Receipt #</th>
                  <th className="py-3 px-4 text-left">Date / Time</th>
                  <th className="py-3 px-4 text-left">Customer</th>
                  <th className="py-3 px-4 text-center">Method</th>
                  <th className="py-3 px-4 text-left">Reference #</th>
                  <th className="py-3 px-4 text-left">Received By</th>
                  <th className="py-3 px-4 text-right">Amount Paid</th>
                  <th className="py-3 px-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => {
                  const cust = customers.find((c) => c.credit_customer_id === p.credit_customer_id)
                  const meta = PAYMENT_METHOD_META[p.payment_method.toLowerCase()] || PAYMENT_METHOD_META.cash
                  return (
                    <tr key={p.credit_payment_id} className="hover:bg-emerald-50/30">
                      <td className="py-3 px-4 font-mono font-black text-emerald-700">
                        RCPT-PAY-{String(p.credit_payment_id).padStart(5, "0")}
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{formatDateTime(p.created_at)}</td>
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {cust?.customer_name || `Account #${p.credit_customer_id}`}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className={`px-2 py-0.5 rounded-full border text-[10px] font-black ${meta.badgeCls}`}>
                          {meta.short}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-slate-700">{p.reference_number || "—"}</td>
                      <td className="py-3 px-4 text-slate-600">{p.received_by || "Admin"}</td>
                      <td className="py-3 px-4 text-right font-mono font-black text-emerald-700">
                        {formatCurrency(p.amount)}
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onViewPaymentReceipt(p)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                            title="View Official Receipt"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onVoidPayment(p)}
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600"
                            title="Void Payment & Restore Balance"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        /* TAB 4: UNREGISTERED POS DEBTORS */
        <div className="overflow-x-auto">
          {unregisteredDebtors.length === 0 ? (
            <div className="py-16 text-center text-xs text-emerald-700 font-bold">
              Every POS credit sale maps to a registered Credit Customer account
            </div>
          ) : (
            <table className="w-full min-w-[750px] text-xs">
              <thead>
                <tr className="bg-amber-50/70 border-b border-amber-100 text-[10.5px] font-black uppercase text-amber-900">
                  <th className="py-3 px-4 text-left">POS Customer Name / Phone</th>
                  <th className="py-3 px-4 text-right">Credit Orders</th>
                  <th className="py-3 px-4 text-right">Total Liters</th>
                  <th className="py-3 px-4 text-right">Unregistered Debt</th>
                  <th className="py-3 px-4 text-left">Last Credit Sale</th>
                  <th className="py-3 px-4 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {unregisteredDebtors.map((d) => (
                  <tr key={d.key} className="hover:bg-amber-50/35">
                    <td className="py-3 px-4 font-black text-slate-900">{d.name}</td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-slate-700">{d.txCount}</td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-cyan-700">{d.totalLiters.toFixed(1)} L</td>
                    <td className="py-3 px-4 text-right font-mono font-black text-rose-700">
                      {formatCurrency(d.totalAmountKes)}
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{formatDateTime(d.lastSaleAt)}</td>
                    <td className="py-3 px-4 text-center">
                      <button
                        type="button"
                        onClick={() => onRegisterDebtor(d)}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-[10.5px] font-extrabold transition shadow-xs"
                      >
                        <UserPlus className="w-3.5 h-3.5" /> Register &amp; Collect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  )
}
