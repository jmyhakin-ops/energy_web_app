"use client"

import React, { useMemo, useState } from "react"
import {
  Activity,
  Banknote,
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  Eye,
  FileCheck,
  FileSpreadsheet,
  FileText,
  HandCoins,
  Landmark,
  Printer,
  Receipt,
  Save,
  Smartphone,
  TrendingDown,
  TrendingUp,
  BadgeCheck,
} from "lucide-react"
import { UltraModalShell } from "@/components/ui/ultra-modal-shell"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { formatCurrency, formatDateTime } from "@/lib/utils"
import { exportStyledExcel, exportStyledPDF, exportStyledCSV, type ExportColumn } from "@/lib/credit-export"
import {
  buildCustomerStatement,
  type DailyCreditFlowPoint,
  type EnrichedCreditAccount,
  type EnrichedCreditSale,
  type CreditCustomerRow,
  type CreditPaymentRow,
  type AccountHealthTier,
} from "./credit-intelligence"

// ==================== 1. DAILY CREDIT ISSUED VS COLLECTED CHART ====================

export function CreditFlowTrendChart({ data }: { data: DailyCreditFlowPoint[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const active = hoverIdx !== null ? data[hoverIdx] : data[data.length - 1] || null

  const maxKes = useMemo(
    () => Math.max(1000, ...data.map((d) => Math.max(d.creditIssuedKes, d.paymentsCollectedKes))),
    [data]
  )

  return (
    <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_28px_rgba(15,40,95,0.06)] p-5 flex flex-col justify-between gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <Activity className="w-4 h-4 text-purple-600" />
            Credit Fuel Dispatched vs Debt Collections
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Compare daily credit extended on the forecourt against settled receivables collected
          </p>
        </div>

        <div className="flex items-center gap-3 text-[11px] font-bold">
          <span className="inline-flex items-center gap-1.5 text-purple-700">
            <span className="w-2.5 h-2.5 rounded-sm bg-purple-600" /> Credit Issued
          </span>
          <span className="inline-flex items-center gap-1.5 text-emerald-700">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Collected
          </span>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-400">No credit dispatches or settlements in window</div>
      ) : (
        <>
          <div className="w-full overflow-x-auto">
            <svg viewBox="0 0 700 195" className="w-full min-w-[460px] h-44 select-none">
              {[0.25, 0.5, 0.75, 1].map((f) => {
                const y = 160 - f * 130
                return (
                  <g key={f}>
                    <line x1="48" y1={y} x2="686" y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
                    <text x="43" y={y + 3} textAnchor="end" className="fill-slate-400 text-[9px] font-mono">
                      {maxKes >= 10000
                        ? `${Math.round((maxKes * f) / 1000)}K`
                        : Math.round(maxKes * f).toLocaleString()}
                    </text>
                  </g>
                )
              })}

              {data.map((d, i) => {
                const slotW = 632 / data.length
                const barW = Math.min(18, Math.max(6, slotW * 0.34))
                const cx = 56 + i * slotW + slotW / 2
                const hIss = (d.creditIssuedKes / maxKes) * 130
                const hPay = (d.paymentsCollectedKes / maxKes) * 130
                const isHov = hoverIdx === i

                return (
                  <g
                    key={d.dateKey}
                    onMouseEnter={() => setHoverIdx(i)}
                    onMouseLeave={() => setHoverIdx(null)}
                    className="cursor-pointer"
                  >
                    {isHov && (
                      <rect
                        x={cx - slotW / 2 + 2}
                        y="20"
                        width={slotW - 4}
                        height="146"
                        rx="6"
                        fill="#f5f3ff"
                      />
                    )}
                    <rect
                      x={cx - barW - 1.5}
                      y={160 - hIss}
                      width={barW}
                      height={d.creditIssuedKes > 0 ? Math.max(3, hIss) : 0}
                      rx="4"
                      fill="#7c3aed"
                    />
                    <rect
                      x={cx + 1.5}
                      y={160 - hPay}
                      width={barW}
                      height={d.paymentsCollectedKes > 0 ? Math.max(3, hPay) : 0}
                      rx="4"
                      fill="#10b981"
                    />
                    <text x={cx} y="180" textAnchor="middle" className="fill-slate-500 text-[9px] font-semibold">
                      {d.label}
                    </text>
                  </g>
                )
              })}
            </svg>
          </div>

          {active && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#f8f6ff] border border-purple-100 rounded-2xl p-3 text-xs">
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase">{active.label}</p>
                <p className="font-black text-slate-800">{active.dateKey}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-purple-600 uppercase">Credit Issued ({active.txCount} tx)</p>
                <p className="font-black font-mono text-purple-800">{formatCurrency(active.creditIssuedKes)}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-emerald-600 uppercase">Collected ({active.paymentCount} pmt)</p>
                <p className="font-black font-mono text-emerald-700">{formatCurrency(active.paymentsCollectedKes)}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-cyan-600 uppercase">Credit Volume</p>
                <p className="font-black font-mono text-cyan-800">{active.litersOnCredit.toFixed(1)} L</p>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

// ==================== 2. RECEIVABLES HEALTH DONUT & TOP DEBTORS ====================

export function ReceivablesHealthAndDebtorsCard({
  accounts,
  totalIssuedAll,
  totalCollectedAll,
  activeHealth,
  onSelectHealth,
  onReceivePayment,
  onOpenStatement,
}: {
  accounts: EnrichedCreditAccount[]
  totalIssuedAll: number
  totalCollectedAll: number
  activeHealth: AccountHealthTier | "all"
  onSelectHealth: (t: AccountHealthTier | "all") => void
  onReceivePayment: (c: CreditCustomerRow) => void
  onOpenStatement: (c: CreditCustomerRow) => void
}) {
  const clearedCount = accounts.filter((a) => a.healthTier === "cleared").length
  const activeCount = accounts.filter((a) => a.healthTier === "active").length
  const nearCount = accounts.filter((a) => a.healthTier === "near_limit").length
  const overCount = accounts.filter((a) => a.healthTier === "over_limit").length

  const totalDebt = accounts.reduce((s, a) => s + Number(a.customer.outstanding_balance || 0), 0)
  const recoveryPct =
    totalCollectedAll + totalDebt > 0
      ? Math.round((totalCollectedAll / (totalCollectedAll + totalDebt)) * 100)
      : totalIssuedAll > 0
      ? 100
      : 0

  const totalAcc = Math.max(1, accounts.length)
  const r = 42
  const circ = 2 * Math.PI * r
  const cCleared = (clearedCount / totalAcc) * circ
  const cActive = (activeCount / totalAcc) * circ
  const cNear = (nearCount / totalAcc) * circ
  const cOver = (overCount / totalAcc) * circ

  const topDebtors = accounts.filter((a) => a.customer.outstanding_balance > 0).slice(0, 7)

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
      {/* Portfolio Collection Health Donut */}
      <div className="lg:col-span-2 bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_28px_rgba(15,40,95,0.06)] p-5 flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-black text-slate-900">Portfolio Credit Health</h3>
            <p className="text-xs text-slate-500">Click any risk tier to filter accounts</p>
          </div>
          {activeHealth !== "all" && (
            <button
              type="button"
              onClick={() => onSelectHealth("all")}
              className="text-[11px] font-bold text-blue-600 hover:underline"
            >
              Reset
            </button>
          )}
        </div>

        <div className="flex items-center gap-5">
          <div className="relative w-28 h-28 shrink-0">
            <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
              <circle cx="50" cy="50" r={r} fill="none" stroke="#f1f5f9" strokeWidth="11" />
              {accounts.length > 0 && (
                <>
                  <circle cx="50" cy="50" r={r} fill="none" stroke="#10b981" strokeWidth="11" strokeDasharray={`${cCleared} ${circ}`} />
                  <circle cx="50" cy="50" r={r} fill="none" stroke="#3b82f6" strokeWidth="11" strokeDasharray={`${cActive} ${circ}`} strokeDashoffset={-cCleared} />
                  <circle cx="50" cy="50" r={r} fill="none" stroke="#f59e0b" strokeWidth="11" strokeDasharray={`${cNear} ${circ}`} strokeDashoffset={-(cCleared + cActive)} />
                  <circle cx="50" cy="50" r={r} fill="none" stroke="#e11d48" strokeWidth="11" strokeDasharray={`${cOver} ${circ}`} strokeDashoffset={-(cCleared + cActive + cNear)} />
                </>
              )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-lg font-black text-slate-900">{recoveryPct}%</span>
              <span className="text-[9px] font-bold text-slate-400 uppercase">Recovered</span>
            </div>
          </div>

          <div className="flex-1 space-y-1.5">
            {(
              [
                { id: "over_limit", label: "Over Credit Limit", count: overCount, dot: "bg-rose-500", cls: "bg-rose-50 border-rose-200 text-rose-700" },
                { id: "near_limit", label: "Near Limit (≥80%)", count: nearCount, dot: "bg-amber-500", cls: "bg-amber-50 border-amber-200 text-amber-800" },
                { id: "active", label: "Active Within Limit", count: activeCount, dot: "bg-blue-500", cls: "bg-blue-50 border-blue-200 text-blue-700" },
                { id: "cleared", label: "Cleared (KES 0)", count: clearedCount, dot: "bg-emerald-500", cls: "bg-emerald-50 border-emerald-200 text-emerald-700" },
              ] as const
            ).map((item) => {
              const sel = activeHealth === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectHealth(sel ? "all" : item.id)}
                  className={`w-full flex items-center justify-between px-3 py-1.5 rounded-xl border text-xs transition ${
                    sel ? `ring-2 ring-purple-500 ${item.cls}` : `${item.cls} opacity-95 hover:opacity-100`
                  }`}
                >
                  <span className="inline-flex items-center gap-2 font-bold">
                    <span className={`w-2 h-2 rounded-full ${item.dot}`} />
                    {item.label}
                  </span>
                  <span className="font-mono font-black">{item.count}</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Top Outstanding Debtors Action Queue */}
      <div className="lg:col-span-3 bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_28px_rgba(15,40,95,0.06)] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-black text-slate-900">Priority Receivables Queue</h3>
            <p className="text-xs text-slate-500">Collect payment or inspect full running statement with 1 click</p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-black font-mono">
            {formatCurrency(totalDebt)} Owing
          </span>
        </div>

        {topDebtors.length === 0 ? (
          <div className="py-10 text-center text-xs text-emerald-700 font-bold">
            All registered accounts are settled cleanly
          </div>
        ) : (
          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {topDebtors.map((acc) => {
              const c = acc.customer
              const isOver = acc.healthTier === "over_limit"
              const isNear = acc.healthTier === "near_limit"
              return (
                <div
                  key={c.credit_customer_id}
                  className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 px-3 py-2 rounded-xl bg-[#f8faff] border border-slate-100 hover:border-purple-200 transition"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-black text-xs text-slate-900 truncate">{c.customer_name}</span>
                      {isOver && (
                        <span className="px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[9px] font-black">
                          OVER LIMIT
                        </span>
                      )}
                      {isNear && !isOver && (
                        <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[9px] font-black">
                          {Math.round(acc.utilizationPct)}% USED
                        </span>
                      )}
                    </div>
                    <p className="text-[10.5px] text-slate-500 truncate">
                      {c.phone || "No phone"} · {acc.salesCount} credit loads ·{" "}
                      {acc.lastPaymentAt
                        ? `Last paid ${acc.daysSinceLastPayment}d ago`
                        : "No payments yet"}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right mr-1">
                      <p className={`text-xs font-black font-mono ${isOver ? "text-rose-700" : "text-slate-900"}`}>
                        {formatCurrency(c.outstanding_balance)}
                      </p>
                      {c.credit_limit > 0 && (
                        <p className="text-[9.5px] text-slate-400 font-mono">
                          Limit {formatCurrency(c.credit_limit)}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenStatement(c)}
                      className="px-2.5 py-1 rounded-full bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 text-[10.5px] font-bold transition"
                    >
                      Statement
                    </button>
                    <button
                      type="button"
                      onClick={() => onReceivePayment(c)}
                      className="px-2.5 py-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-bold transition shadow-xs"
                    >
                      Receive
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

// ==================== 3. ROBUST RECEIVE CREDIT PAYMENT MODAL ====================

const COLLECT_METHODS = [
  { id: "mpesa", label: "M-Pesa", icon: Smartphone, needsRef: true, cls: "border-emerald-500 bg-emerald-50 text-emerald-800" },
  { id: "cash", label: "Cash", icon: Banknote, needsRef: false, cls: "border-amber-500 bg-amber-50 text-amber-800" },
  { id: "bank", label: "Bank EFT", icon: Landmark, needsRef: true, cls: "border-blue-500 bg-blue-50 text-blue-800" },
  { id: "cheque", label: "Cheque", icon: FileCheck, needsRef: true, cls: "border-purple-500 bg-purple-50 text-purple-800" },
] as const

export function ReceiveCreditPaymentModal({
  customers,
  enrichedSales,
  initialCustomerId,
  defaultReceivedBy,
  onSavePayment,
  onClose,
}: {
  customers: CreditCustomerRow[]
  enrichedSales: EnrichedCreditSale[]
  initialCustomerId?: number | null
  defaultReceivedBy: string
  onSavePayment: (payload: {
    customer: CreditCustomerRow
    amount: number
    payment_method: string
    reference_number: string | null
    notes: string | null
    received_by: string
  }) => Promise<void>
  onClose: () => void
}) {
  const sortedCustomers = useMemo(
    () => [...customers].sort((a, b) => b.outstanding_balance - a.outstanding_balance),
    [customers]
  )

  const [customerId, setCustomerId] = useState<number>(
    initialCustomerId || sortedCustomers[0]?.credit_customer_id || 0
  )
  const [amountText, setAmountText] = useState("")
  const [method, setMethod] = useState<"mpesa" | "cash" | "bank" | "cheque">("mpesa")
  const [refNumber, setRefNumber] = useState("")
  const [notes, setNotes] = useState("")
  const [receivedBy, setReceivedBy] = useState(defaultReceivedBy || "Admin")
  const [saving, setSaving] = useState(false)

  const customer = customers.find((c) => c.credit_customer_id === customerId) || null
  const amountVal = parseFloat(amountText) || 0
  const currentBal = Number(customer?.outstanding_balance || 0)
  const projectedBal = Math.max(0, currentBal - amountVal)

  const recentCustomerSales = useMemo(() => {
    if (!customer) return []
    return enrichedSales
      .filter((s) => s.matchedCustomer?.credit_customer_id === customer.credit_customer_id)
      .slice(0, 4)
  }, [customer, enrichedSales])

  const methodMeta = COLLECT_METHODS.find((m) => m.id === method)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!customer) {
      toast.error("Select Customer", "Choose a credit account first")
      return
    }
    if (amountVal <= 0) {
      toast.error("Invalid Amount", "Enter a payment amount greater than KES 0")
      return
    }
    if (methodMeta?.needsRef && !refNumber.trim()) {
      toast.error("Reference Required", `Enter ${method.toUpperCase()} transaction/slip reference`)
      return
    }
    setSaving(true)
    try {
      await onSavePayment({
        customer,
        amount: amountVal,
        payment_method: method,
        reference_number: refNumber.trim() || null,
        notes: notes.trim() || null,
        received_by: receivedBy.trim() || "Admin",
      })
      onClose()
    } catch (err) {
      toast.error("Failed Recording Payment", err instanceof Error ? err.message : "Database write failed")
    } finally {
      setSaving(false)
    }
  }

  return (
    <UltraModalShell
      open
      onClose={onClose}
      maxWidth="max-w-2xl"
      gradient="linear-gradient(135deg, #064e3b 0%, #059669 50%, #0f172a 100%)"
      icon={<HandCoins className="w-5 h-5" />}
      title="Receive Credit Payment & Reconcile Ledger"
      subtitle="Records settlement into credit_payments and updates outstanding balance live"
      footer={
        <div className="flex items-center justify-between gap-3">
          <Button type="button" variant="outline" onClick={onClose} className="rounded-xl">
            Cancel
          </Button>
          <Button
            type="button"
            variant="aurora"
            loading={saving}
            onClick={handleSubmit}
            className="rounded-xl"
          >
            <Save className="w-4 h-4" /> Record Payment ({formatCurrency(amountVal)})
          </Button>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
        {/* Customer Selector */}
        <div>
          <label className="block text-[10.5px] font-black uppercase text-slate-500 mb-1">
            Credit Customer Account *
          </label>
          <select
            value={customerId}
            onChange={(e) => {
              const id = Number(e.target.value)
              setCustomerId(id)
              setAmountText("")
            }}
            className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl bg-white text-xs font-bold text-slate-800 outline-none focus:border-emerald-500"
          >
            {sortedCustomers.map((c) => (
              <option key={c.credit_customer_id} value={c.credit_customer_id}>
                {c.customer_name} {c.phone ? `(${c.phone})` : ""} — Owes {formatCurrency(c.outstanding_balance)}
              </option>
            ))}
          </select>
        </div>

        {/* Before -> After Balance Strip */}
        {customer && (
          <div className="p-4 rounded-2xl bg-[#071b45] text-white space-y-2.5">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div>
                <p className="text-[10px] font-bold uppercase text-rose-200">Current Owing</p>
                <p className="text-base sm:text-lg font-black font-mono text-rose-300">
                  {formatCurrency(currentBal)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-emerald-200">Paying Now</p>
                <p className="text-base sm:text-lg font-black font-mono text-emerald-300">
                  −{formatCurrency(amountVal)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-blue-200">Remaining Balance</p>
                <p className="text-base sm:text-lg font-black font-mono text-white">
                  {formatCurrency(projectedBal)}
                </p>
              </div>
            </div>

            {recentCustomerSales.length > 0 && (
              <div className="pt-2 border-t border-white/10 text-[10.5px] text-blue-100 space-y-1">
                <p className="font-bold text-white/80">Recent Credit Fuel Tickets:</p>
                <div className="flex flex-wrap gap-1.5">
                  {recentCustomerSales.map((s) => (
                    <span key={s.raw.sale_id} className="px-2 py-0.5 rounded-full bg-white/10 font-mono">
                      {s.receiptNo}: {formatCurrency(s.amountKes)} ({s.litersSold.toFixed(1)}L)
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Amount Input + Quick Settlement Chips */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="block text-[10.5px] font-black uppercase text-emerald-700">
              Payment Amount (KES) *
            </label>
            {currentBal > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: "25%", val: Math.round(currentBal * 0.25) },
                  { label: "50%", val: Math.round(currentBal * 0.5) },
                  { label: "Full Balance", val: Number(currentBal.toFixed(2)) },
                ].map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => setAmountText(String(chip.val))}
                    className="px-2.5 py-0.5 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[10px] font-black text-emerald-800 transition"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <input
            type="text"
            inputMode="decimal"
            value={amountText}
            onChange={(e) => {
              if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) setAmountText(e.target.value)
            }}
            placeholder="Enter settlement amount in KES"
            className="w-full px-4 py-3 border-2 border-emerald-300 rounded-xl text-xl font-black font-mono text-slate-900 bg-white text-center focus:border-emerald-500 outline-none"
          />
        </div>

        {/* Settlement Method Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {COLLECT_METHODS.map((m) => {
            const Icon = m.icon
            const act = method === m.id
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setMethod(m.id)}
                className={`p-3 rounded-xl border-2 text-center transition ${
                  act ? m.cls : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                }`}
              >
                <Icon className="w-4 h-4 mx-auto mb-1" />
                <p className="text-xs font-black">{m.label}</p>
              </button>
            )
          })}
        </div>

        {/* Reference + Collector + Notes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[10.5px] font-bold uppercase text-slate-500 mb-1">
              {method === "cash" ? "Receipt Ref (optional)" : `${method.toUpperCase()} Ref / Code *`}
            </label>
            <input
              type="text"
              value={refNumber}
              onChange={(e) => setRefNumber(e.target.value)}
              placeholder={method === "mpesa" ? "e.g. QJH89XYZ12" : method === "bank" ? "RTGS / EFT Ref" : "Reference #"}
              className="w-full px-3.5 py-2 border border-slate-200 rounded-xl bg-white text-xs font-mono font-bold outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="block text-[10.5px] font-bold uppercase text-slate-500 mb-1">Received By</label>
            <input
              type="text"
              value={receivedBy}
              onChange={(e) => setReceivedBy(e.target.value)}
              className="w-full px-3.5 py-2 border border-slate-200 rounded-xl bg-white text-xs font-semibold outline-none focus:border-emerald-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-[10.5px] font-bold uppercase text-slate-500 mb-1">Notes (optional)</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Monthly fleet invoice settlement"
            className="w-full px-3.5 py-2 border border-slate-200 rounded-xl bg-white text-xs font-medium outline-none focus:border-emerald-500"
          />
        </div>
      </form>
    </UltraModalShell>
  )
}

// ==================== 4. PRINTABLE OFFICIAL PAYMENT RECEIPT MODAL ====================

export function PaymentReceiptViewModal({
  payment,
  customer,
  newBalance,
  onClose,
}: {
  payment: CreditPaymentRow
  customer: CreditCustomerRow | undefined
  newBalance: number
  onClose: () => void
}) {
  const receiptNo = `RCPT-PAY-${String(payment.credit_payment_id).padStart(5, "0")}`
  return (
    <UltraModalShell
      open
      onClose={onClose}
      maxWidth="max-w-md"
      gradient="linear-gradient(135deg, #065f46 0%, #059669 60%, #0d9488 100%)"
      icon={<BadgeCheck className="w-5 h-5" />}
      title="Official Credit Payment Receipt"
      subtitle={receiptNo}
      footer={
        <div className="flex gap-2 justify-end">
          <Button type="button" variant="outline" onClick={() => window.print()} className="rounded-xl">
            <Printer className="w-4 h-4" /> Print
          </Button>
          <Button type="button" variant="aurora" onClick={onClose} className="rounded-xl">
            Done
          </Button>
        </div>
      }
    >
      <div className="p-5 space-y-4">
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-center">
          <p className="text-[10px] font-black uppercase text-emerald-700">Amount Collected</p>
          <p className="text-3xl font-black font-mono text-emerald-800 mt-1">{formatCurrency(payment.amount)}</p>
        </div>
        <div className="space-y-2 text-xs bg-white p-4 rounded-2xl border border-slate-200">
          <div className="flex justify-between py-1 border-b border-slate-100">
            <span className="text-slate-500">Customer Account</span>
            <span className="font-bold text-slate-900">{customer?.customer_name || `#${payment.credit_customer_id}`}</span>
          </div>
          <div className="flex justify-between py-1 border-b border-slate-100">
            <span className="text-slate-500">Method &amp; Ref</span>
            <span className="font-mono font-bold text-emerald-700">
              {payment.payment_method.toUpperCase()} {payment.reference_number ? `· ${payment.reference_number}` : ""}
            </span>
          </div>
          <div className="flex justify-between py-1 border-b border-slate-100">
            <span className="text-slate-500">Collected By</span>
            <span className="font-semibold text-slate-800">{payment.received_by || "Admin"}</span>
          </div>
          <div className="flex justify-between py-1 border-b border-slate-100">
            <span className="text-slate-500">Date &amp; Time</span>
            <span className="font-medium text-slate-700">{formatDateTime(payment.created_at)}</span>
          </div>
          <div className="flex justify-between py-1">
            <span className="text-slate-500 font-bold">Remaining Balance</span>
            <span className="font-mono font-black text-slate-900">{formatCurrency(newBalance)}</span>
          </div>
        </div>
      </div>
    </UltraModalShell>
  )
}

// ==================== 5. SUPER INTELLIGENT CUSTOMER STATEMENT MODAL ====================

export function CustomerStatementModal({
  customers,
  initialCustomer,
  enrichedSales,
  payments,
  onReceivePayment,
  onClose,
}: {
  customers: CreditCustomerRow[]
  initialCustomer: CreditCustomerRow
  enrichedSales: EnrichedCreditSale[]
  payments: CreditPaymentRow[]
  onReceivePayment: (c: CreditCustomerRow) => void
  onClose: () => void
}) {
  const [selectedId, setSelectedId] = useState(initialCustomer.credit_customer_id)
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")

  const customer = customers.find((c) => c.credit_customer_id === selectedId) || initialCustomer

  const statement = useMemo(
    () =>
      buildCustomerStatement({
        customer,
        enrichedSales,
        payments,
        fromDate,
        toDate,
      }),
    [customer, enrichedSales, payments, fromDate, toDate]
  )

  const utilPct =
    customer.credit_limit > 0
      ? Math.min(100, Math.round((customer.outstanding_balance / customer.credit_limit) * 100))
      : 0

  const buildStatementExport = () => {
    const columns: ExportColumn[] = [
      { header: "Date & Time", key: "date", width: 22, align: "left", type: "text" },
      { header: "Doc Ref", key: "ref", width: 18, align: "left", type: "text" },
      { header: "Type", key: "type", width: 12, align: "center", type: "text" },
      { header: "Description", key: "title", width: 32, align: "left", type: "text" },
      { header: "Details", key: "details", width: 32, align: "left", type: "text" },
      { header: "Debit (KES)", key: "debit", width: 16, align: "right", type: "currency" },
      { header: "Credit (KES)", key: "credit", width: 16, align: "right", type: "currency" },
      { header: "Running Balance", key: "balance", width: 18, align: "right", type: "currency" },
    ]

    const rows = statement.lines.map((l) => ({
      date: formatDateTime(l.dateIso),
      ref: l.refNo,
      type: l.entryType === "debit" ? "CREDIT FUEL" : "PAYMENT",
      title: l.title,
      details: l.subtitle,
      debit: l.debitAmount || 0,
      credit: l.creditAmount || 0,
      balance: l.runningBalance,
    }))

    return {
      companyName: "ALPHA ENERGY LIMITED",
      reportTitle: `CUSTOMER ACCOUNT STATEMENT · ${customer.customer_name.toUpperCase()}`,
      reportSubtitle: `${customer.phone || "No Phone"} • Credit Limit: ${customer.credit_limit > 0 ? formatCurrency(customer.credit_limit) : "Unlimited"}`,
      dateRangeText: `${fromDate || "Account Inception"} to ${toDate || "Today"}`,
      fileName: `Statement_${customer.customer_name.replace(/\s+/g, "_")}`,
      accentColorHex: "5B21B6",
      summaryItems: [
        { label: "Period Debits", value: formatCurrency(statement.periodDebits) },
        { label: "Period Credits", value: formatCurrency(statement.periodCredits) },
        { label: "Liters Drawn", value: `${statement.totalLiters.toFixed(1)} L` },
        { label: "Current Balance Due", value: formatCurrency(statement.closingBalance) },
      ],
      columns,
      rows,
      totalsRow: {
        date: "SUMMARY",
        ref: `${statement.lines.length} entries`,
        type: "",
        title: "",
        details: "",
        debit: statement.periodDebits,
        credit: statement.periodCredits,
        balance: statement.closingBalance,
      },
    }
  }

  return (
    <UltraModalShell
      open
      onClose={onClose}
      maxWidth="max-w-4xl"
      gradient="linear-gradient(135deg, #071b45 0%, #5b21b6 55%, #059669 100%)"
      icon={<FileText className="w-5 h-5" />}
      title={`Intelligent Account Statement · ${customer.customer_name}`}
      subtitle={`${customer.phone || "No Phone"} ${customer.email ? `· ${customer.email}` : ""} · Current Due: ${formatCurrency(customer.outstanding_balance)}`}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={async () => {
                await exportStyledExcel(buildStatementExport())
                toast.success("Statement Exported", "Excel (.xlsx) statement downloaded")
              }}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => exportStyledPDF(buildStatementExport())}
            >
              <Printer className="w-3.5 h-3.5" /> PDF / Print
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => exportStyledCSV(buildStatementExport())}
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </Button>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="success"
              size="sm"
              onClick={() => {
                onClose()
                onReceivePayment(customer)
              }}
            >
              <HandCoins className="w-3.5 h-3.5" /> Receive Payment
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      }
    >
      <div className="p-5 sm:p-6 space-y-4">
        {/* Account Switcher & Statement Window Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="sm:col-span-2">
            <label className="block text-[9.5px] font-bold uppercase text-slate-400 mb-1">Switch Customer</label>
            <select
              value={selectedId}
              onChange={(e) => setSelectedId(Number(e.target.value))}
              className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-[#f8faff] text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
            >
              {customers.map((c) => (
                <option key={c.credit_customer_id} value={c.credit_customer_id}>
                  {c.customer_name} — {formatCurrency(c.outstanding_balance)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[9.5px] font-bold uppercase text-slate-400 mb-1">From Date</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-[#f8faff] text-xs font-semibold outline-none"
            />
          </div>
          <div>
            <label className="block text-[9.5px] font-bold uppercase text-slate-400 mb-1">To Date</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-[#f8faff] text-xs font-semibold outline-none"
            />
          </div>
        </div>

        {/* Statement KPI Strip + Credit Limit Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div className="p-3 rounded-2xl bg-purple-50 border border-purple-200">
            <p className="text-[10px] font-bold uppercase text-purple-600">Period Credit Fuel</p>
            <p className="text-base font-black font-mono text-purple-900 mt-0.5">{formatCurrency(statement.periodDebits)}</p>
            <p className="text-[10px] text-purple-700 font-semibold">{statement.totalLiters.toFixed(1)} L drawn</p>
          </div>
          <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200">
            <p className="text-[10px] font-bold uppercase text-emerald-600">Period Settlements</p>
            <p className="text-base font-black font-mono text-emerald-800 mt-0.5">{formatCurrency(statement.periodCredits)}</p>
            <p className="text-[10px] text-emerald-700 font-semibold">Recorded payments</p>
          </div>
          <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200">
            <p className="text-[10px] font-bold uppercase text-rose-600">Balance Due</p>
            <p className="text-base font-black font-mono text-rose-700 mt-0.5">{formatCurrency(statement.closingBalance)}</p>
            <p className="text-[10px] text-rose-600 font-semibold">Live ledger balance</p>
          </div>
          <div className="p-3 rounded-2xl bg-blue-50 border border-blue-200">
            <p className="text-[10px] font-bold uppercase text-blue-600">Credit Limit</p>
            <p className="text-base font-black font-mono text-blue-900 mt-0.5">
              {customer.credit_limit > 0 ? formatCurrency(customer.credit_limit) : "Unlimited"}
            </p>
            {customer.credit_limit > 0 && (
              <div className="w-full h-1.5 bg-white rounded-full mt-1 overflow-hidden">
                <div
                  className={`h-full rounded-full ${utilPct >= 100 ? "bg-rose-600" : utilPct >= 80 ? "bg-amber-500" : "bg-blue-600"}`}
                  style={{ width: `${utilPct}%` }}
                />
              </div>
            )}
          </div>
        </div>

        {/* Chronological Running-Balance Ledger */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          {statement.lines.length === 0 ? (
            <div className="py-14 text-center text-xs text-slate-400">
              No credit dispatches or payments recorded for this customer in selected window
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[340px] overflow-y-auto">
              <table className="w-full min-w-[680px] text-xs border-collapse">
                <thead className="sticky top-0 bg-slate-900 text-white text-[10px] font-black uppercase">
                  <tr>
                    <th className="py-2.5 px-3 text-left">Date / Time</th>
                    <th className="py-2.5 px-3 text-left">Ref #</th>
                    <th className="py-2.5 px-3 text-left">Activity Description</th>
                    <th className="py-2.5 px-3 text-right text-rose-300">Debit (+)</th>
                    <th className="py-2.5 px-3 text-right text-emerald-300">Credit (−)</th>
                    <th className="py-2.5 px-3 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {statement.lines.map((line) => (
                    <tr
                      key={line.id}
                      className={line.entryType === "credit" ? "bg-emerald-50/40" : "hover:bg-purple-50/30"}
                    >
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-600">
                        {formatDateTime(line.dateIso)}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-800 whitespace-nowrap">
                        {line.refNo}
                      </td>
                      <td className="py-2.5 px-3">
                        <p className="font-bold text-slate-900">{line.title}</p>
                        <p className="text-[10.5px] text-slate-500">{line.subtitle}</p>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-rose-600 whitespace-nowrap">
                        {line.debitAmount > 0 ? formatCurrency(line.debitAmount) : "—"}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700 whitespace-nowrap">
                        {line.creditAmount > 0 ? formatCurrency(line.creditAmount) : "—"}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-black text-slate-900 whitespace-nowrap">
                        {formatCurrency(line.runningBalance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </UltraModalShell>
  )
}
