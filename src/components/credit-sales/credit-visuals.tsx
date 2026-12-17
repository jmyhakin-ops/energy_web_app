"use client"

import React, { useMemo, useState } from "react"
import {
  Activity,
  ArrowRight,
  Banknote,
  Building2,
  Calculator,
  CheckCircle2,
  CreditCard,
  Download,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  HandCoins,
  Landmark,
  Loader2,
  Printer,
  ReceiptText,
  RefreshCw,
  Save,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserCheck,
  BadgeCheck,
  XCircle,
} from "lucide-react"
import { UltraModalShell } from "@/components/ui/ultra-modal-shell"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { formatCurrency, formatDateTime, formatExactPrice } from "@/lib/utils"
import { exportStyledCSV, type ExportColumn } from "@/lib/credit-export"
import {
  exportCustomerStatementExcel,
  printCustomerStatementA4,
} from "@/lib/credit-customers-export"
import {
  buildReceiptDataFromSale,
  printCreditA5Invoice,
  printCreditThermalReceipt,
  resolveReceiptVat,
} from "@/lib/credit-receipt-print"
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
  const overpaidCount = accounts.filter((a) => a.healthTier === "overpaid").length
  const clearedCount = accounts.filter((a) => a.healthTier === "cleared").length
  const activeCount = accounts.filter((a) => a.healthTier === "active").length
  const nearCount = accounts.filter((a) => a.healthTier === "near_limit").length
  const overCount = accounts.filter((a) => a.healthTier === "over_limit").length

  const totalDebt = accounts.reduce((s, a) => s + Math.max(0, a.effectiveBalance), 0)
  const totalOverpaid = accounts.reduce((s, a) => s + Math.max(0, -a.effectiveBalance), 0)
  const recoveryPct =
    totalCollectedAll + totalDebt > 0
      ? Math.round((totalCollectedAll / (totalCollectedAll + totalDebt)) * 100)
      : totalIssuedAll > 0
      ? 100
      : 0

  const totalAcc = Math.max(1, accounts.length)
  const r = 42
  const circ = 2 * Math.PI * r
  const cOverpaid = (overpaidCount / totalAcc) * circ
  const cCleared = (clearedCount / totalAcc) * circ
  const cActive = (activeCount / totalAcc) * circ
  const cNear = (nearCount / totalAcc) * circ
  const cOver = (overCount / totalAcc) * circ

  const priorityAccounts = accounts
    .filter((a) => Math.abs(a.effectiveBalance) > 0.01)
    .sort((a, b) => b.effectiveBalance - a.effectiveBalance)
    .slice(0, 8)

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Portfolio Collection Health Donut */}
      <div className="lg:col-span-5 min-w-0 bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_28px_rgba(15,40,95,0.06)] p-5 flex flex-col justify-between gap-4 overflow-hidden">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-black text-slate-900">Portfolio Credit Health</h3>
            <p className="text-xs text-slate-500">Click any tier to filter owes vs overpaid accounts</p>
          </div>
          {activeHealth !== "all" && (
            <button
              type="button"
              onClick={() => onSelectHealth("all")}
              className="text-[11px] font-bold text-blue-600 hover:underline shrink-0"
            >
              Reset
            </button>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-4 min-w-0">
          <div className="relative w-24 h-24 sm:w-28 sm:h-28 shrink-0">
            <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
              <circle cx="50" cy="50" r={r} fill="none" stroke="#f1f5f9" strokeWidth="11" />
              {accounts.length > 0 && (
                <>
                  <circle cx="50" cy="50" r={r} fill="none" stroke="#0d9488" strokeWidth="11" strokeDasharray={`${cOverpaid} ${circ}`} />
                  <circle cx="50" cy="50" r={r} fill="none" stroke="#10b981" strokeWidth="11" strokeDasharray={`${cCleared} ${circ}`} strokeDashoffset={-cOverpaid} />
                  <circle cx="50" cy="50" r={r} fill="none" stroke="#3b82f6" strokeWidth="11" strokeDasharray={`${cActive} ${circ}`} strokeDashoffset={-(cOverpaid + cCleared)} />
                  <circle cx="50" cy="50" r={r} fill="none" stroke="#f59e0b" strokeWidth="11" strokeDasharray={`${cNear} ${circ}`} strokeDashoffset={-(cOverpaid + cCleared + cActive)} />
                  <circle cx="50" cy="50" r={r} fill="none" stroke="#e11d48" strokeWidth="11" strokeDasharray={`${cOver} ${circ}`} strokeDashoffset={-(cOverpaid + cCleared + cActive + cNear)} />
                </>
              )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-base sm:text-lg font-black text-slate-900">{recoveryPct}%</span>
              <span className="text-[9px] font-bold text-slate-400 uppercase">Recovered</span>
            </div>
          </div>

          <div className="flex-1 w-full min-w-0 space-y-1.5">
            {(
              [
                { id: "over_limit", label: "Over Credit Limit", count: overCount, dot: "bg-rose-500", cls: "bg-rose-50 border-rose-200 text-rose-700" },
                { id: "near_limit", label: "Near Limit (≥80%)", count: nearCount, dot: "bg-amber-500", cls: "bg-amber-50 border-amber-200 text-amber-800" },
                { id: "active", label: "Owes Within Limit", count: activeCount, dot: "bg-blue-500", cls: "bg-blue-50 border-blue-200 text-blue-700" },
                { id: "overpaid", label: "Overpaid / Customer Cr", count: overpaidCount, dot: "bg-teal-500", cls: "bg-teal-50 border-teal-200 text-teal-800" },
                { id: "cleared", label: "Settled (KES 0)", count: clearedCount, dot: "bg-emerald-500", cls: "bg-emerald-50 border-emerald-200 text-emerald-700" },
              ] as const
            ).map((item) => {
              const sel = activeHealth === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectHealth(sel ? "all" : item.id)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl border text-xs transition min-w-0 ${
                    sel ? `ring-2 ring-purple-500 ${item.cls}` : `${item.cls} opacity-95 hover:opacity-100`
                  }`}
                >
                  <span className="inline-flex items-center gap-2 font-bold min-w-0 truncate">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${item.dot}`} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="font-mono font-black shrink-0">{item.count}</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Top Outstanding Debtors & Prepaid Action Queue */}
      <div className="lg:col-span-7 min-w-0 bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_28px_rgba(15,40,95,0.06)] p-5 space-y-3 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-black text-slate-900">Priority Receivables &amp; Customer Credits Queue</h3>
            <p className="text-xs text-slate-500">Collect debt, apply overpayments, or inspect statement in 1 click</p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {totalOverpaid > 0.01 && (
              <span className="px-2.5 py-1 rounded-full bg-teal-50 text-teal-800 border border-teal-200 text-[11px] font-black font-mono whitespace-nowrap">
                Cr {formatCurrency(totalOverpaid)} Overpaid
              </span>
            )}
            <span className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-black font-mono whitespace-nowrap">
              {formatCurrency(totalDebt)} Owing
            </span>
          </div>
        </div>

        {priorityAccounts.length === 0 ? (
          <div className="py-10 text-center text-xs text-emerald-700 font-bold">
            All registered accounts are settled cleanly
          </div>
        ) : (
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {priorityAccounts.map((acc) => {
              const c = acc.customer
              const isOver = acc.healthTier === "over_limit"
              const isNear = acc.healthTier === "near_limit"
              const isOverpaid = acc.effectiveBalance < -0.01
              return (
                <div
                  key={c.credit_customer_id}
                  className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 px-3 py-2 rounded-xl bg-[#f8faff] border border-slate-100 hover:border-purple-200 transition"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-black text-xs text-slate-900 truncate">{c.customer_name}</span>
                      {isOverpaid && (
                        <span className="px-1.5 py-0.5 rounded-full bg-teal-100 text-teal-800 text-[9px] font-black">
                          OVERPAYMENT CR
                        </span>
                      )}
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
                        : isOverpaid
                        ? "Prepaid balance held"
                        : "No payments yet"}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right mr-1">
                      <p
                        className={`text-xs font-black font-mono ${
                          isOverpaid ? "text-teal-700" : isOver ? "text-rose-700" : "text-slate-900"
                        }`}
                      >
                        {isOverpaid ? `Cr ${formatCurrency(Math.abs(acc.effectiveBalance))}` : formatCurrency(acc.effectiveBalance)}
                      </p>
                      {acc.isOutOfSync ? (
                        <p className="text-[9.5px] text-amber-700 font-bold">
                          DB: {formatCurrency(acc.dbStoredBalance)}
                        </p>
                      ) : c.credit_limit > 0 ? (
                        <p className="text-[9.5px] text-slate-400 font-mono">
                          Limit {formatCurrency(c.credit_limit)}
                        </p>
                      ) : null}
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

// ==================== 3. SUPER-ULTRA RECEIVE CREDIT PAYMENT MODAL ====================

const COLLECT_METHODS = [
  {
    id: "mpesa",
    label: "M-Pesa",
    sub: "Code or STK Push",
    icon: Smartphone,
    needsRef: true,
    activeCls: "border-emerald-500 bg-gradient-to-br from-emerald-50 to-teal-50 text-emerald-800 shadow-md shadow-emerald-500/15 ring-2 ring-emerald-400/40",
    iconBg: "bg-emerald-600 text-white",
  },
  {
    id: "cash",
    label: "Cash",
    sub: "Forecourt / Safe",
    icon: Banknote,
    needsRef: false,
    activeCls: "border-amber-500 bg-gradient-to-br from-amber-50 to-orange-50 text-amber-900 shadow-md shadow-amber-500/15 ring-2 ring-amber-400/40",
    iconBg: "bg-amber-500 text-white",
  },
  {
    id: "bank",
    label: "Bank EFT",
    sub: "RTGS / Direct",
    icon: Landmark,
    needsRef: true,
    activeCls: "border-blue-500 bg-gradient-to-br from-blue-50 to-indigo-50 text-blue-800 shadow-md shadow-blue-500/15 ring-2 ring-blue-400/40",
    iconBg: "bg-blue-600 text-white",
  },
  {
    id: "cheque",
    label: "Cheque",
    sub: "Cleared Cheque",
    icon: FileCheck2,
    needsRef: true,
    activeCls: "border-purple-500 bg-gradient-to-br from-purple-50 to-violet-50 text-purple-800 shadow-md shadow-purple-500/15 ring-2 ring-purple-400/40",
    iconBg: "bg-purple-600 text-white",
  },
] as const

export function ReceiveCreditPaymentModal({
  customers,
  accounts,
  enrichedSales,
  initialCustomerId,
  defaultReceivedBy,
  onSavePayment,
  onSyncCustomerBalance,
  onClose,
}: {
  customers: CreditCustomerRow[]
  accounts: EnrichedCreditAccount[]
  enrichedSales: EnrichedCreditSale[]
  initialCustomerId?: number | null
  defaultReceivedBy: string
  onSavePayment: (payload: {
    customer: CreditCustomerRow
    effectiveCurrentBalance: number
    amount: number
    payment_method: string
    reference_number: string | null
    notes: string | null
    received_by: string
  }) => Promise<void>
  onSyncCustomerBalance?: (account: EnrichedCreditAccount) => Promise<void>
  onClose: () => void
}) {
  const sortedAccounts = useMemo(
    () => [...accounts].sort((a, b) => b.effectiveBalance - a.effectiveBalance),
    [accounts]
  )

  const [customerId, setCustomerId] = useState<number>(
    initialCustomerId || sortedAccounts[0]?.customer.credit_customer_id || customers[0]?.credit_customer_id || 0
  )
  const [amountText, setAmountText] = useState("")
  const [method, setMethod] = useState<"mpesa" | "cash" | "bank" | "cheque">("mpesa")
  const [refNumber, setRefNumber] = useState("")
  const [notes, setNotes] = useState("")
  const [receivedBy, setReceivedBy] = useState(defaultReceivedBy || "Admin")
  const [selectedTicketIds, setSelectedTicketIds] = useState<number[]>([])
  const [syncingDb, setSyncingDb] = useState(false)
  const [saving, setSaving] = useState(false)

  // Live M-Pesa STK option right inside M-Pesa channel
  const [mpesaMode, setMpesaMode] = useState<"manual" | "stk">("manual")
  const [stkPhone, setStkPhone] = useState("")
  const [stkState, setStkState] = useState<"idle" | "sending" | "waiting" | "success" | "failed">("idle")
  const [stkAttempt, setStkAttempt] = useState(0)

  const activeAccount =
    accounts.find((a) => a.customer.credit_customer_id === customerId) || sortedAccounts[0] || null
  const customer =
    activeAccount?.customer || customers.find((c) => c.credit_customer_id === customerId) || null

  const effectiveBal = activeAccount ? activeAccount.effectiveBalance : Number(customer?.outstanding_balance || 0)
  const dbStoredBal = activeAccount ? activeAccount.dbStoredBalance : Number(customer?.outstanding_balance || 0)
  const ledgerNetBal = activeAccount ? activeAccount.netComputedBalance : effectiveBal
  const isOutOfSync = activeAccount?.isOutOfSync || false

  const amountVal = parseFloat(amountText) || 0
  const projectedBal = Number((effectiveBal - amountVal).toFixed(2))
  const excessCredit = projectedBal < -0.01 ? Math.abs(projectedBal) : 0
  const clearedPct =
    effectiveBal > 0 ? Math.min(100, Math.round((amountVal / effectiveBal) * 100)) : amountVal > 0 ? 100 : 0

  const customerTickets = useMemo(() => {
    if (!customer) return []
    return enrichedSales
      .filter((s) => s.matchedCustomer?.credit_customer_id === customer.credit_customer_id)
      .slice(0, 8)
  }, [customer, enrichedSales])

  const methodMeta = COLLECT_METHODS.find((m) => m.id === method)

  const toggleTicketAllocation = (ticket: EnrichedCreditSale) => {
    const id = ticket.raw.sale_id
    const nextIds = selectedTicketIds.includes(id)
      ? selectedTicketIds.filter((x) => x !== id)
      : [...selectedTicketIds, id]
    setSelectedTicketIds(nextIds)

    if (nextIds.length > 0) {
      const picked = customerTickets.filter((t) => nextIds.includes(t.raw.sale_id))
      const sum = picked.reduce((acc, t) => acc + t.amountKes, 0)
      setAmountText(String(Number(sum.toFixed(2))))
      setNotes(`Allocated: ${picked.map((p) => p.receiptNo).join(", ")}`)
    } else {
      setAmountText("")
      setNotes("")
    }
  }

  const handleSyncDb = async () => {
    if (!activeAccount || !onSyncCustomerBalance) return
    setSyncingDb(true)
    try {
      await onSyncCustomerBalance(activeAccount)
    } finally {
      setSyncingDb(false)
    }
  }

  const handleSendStk = async () => {
    const phone = (stkPhone || customer?.phone || "").replace(/\D/g, "")
    if (phone.length < 9) {
      toast.error("Invalid Phone", "Enter customer M-Pesa phone (e.g. 0720316175)")
      return
    }
    if (amountVal < 1) {
      toast.error("Enter Amount", "Set payment amount at least KES 1 before sending STK")
      return
    }
    setStkState("sending")
    try {
      const res = await fetch("/api/mpesa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone,
          amount: Math.round(amountVal),
          account: customer?.customer_name.trim().slice(0, 18) || "CREDIT-PAY",
          description: `Credit Settlement - ${customer?.customer_name || "Customer"}`,
        }),
      })
      const data = await res.json()
      if (!data.success || !data.checkoutRequestId) {
        setStkState("failed")
        toast.error("STK Failed", data.message || "Could not initiate M-Pesa prompt")
        return
      }
      setStkState("waiting")
      toast.success("STK Prompt Sent!", `M-Pesa PIN request sent to ${phone}`)
      let count = 0
      const poll = async () => {
        if (count >= 24) {
          setStkState("failed")
          return
        }
        count++
        setStkAttempt(count)
        try {
          const check = await fetch(`/api/mpesa?checkoutRequestId=${encodeURIComponent(data.checkoutRequestId)}`)
          const st = await check.json()
          if (st.status === "completed" && st.mpesaReceiptNumber) {
            setRefNumber(st.mpesaReceiptNumber)
            setStkState("success")
            toast.success("M-Pesa Confirmed!", `Receipt: ${st.mpesaReceiptNumber}`)
            return
          }
          if (st.status === "failed") {
            setStkState("failed")
            toast.error("STK Declined", st.resultDesc || "Payment rejected")
            return
          }
        } catch {
          // retry
        }
        setTimeout(poll, 5000)
      }
      poll()
    } catch {
      setStkState("failed")
      toast.error("Network Error", "Could not connect to M-Pesa API")
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!customer) {
      toast.error("Select Customer", "Choose a credit account first")
      return
    }
    if (amountVal <= 0) {
      toast.error("Invalid Amount", "Enter a settlement amount greater than KES 0")
      return
    }
    if (methodMeta?.needsRef && !refNumber.trim()) {
      toast.error("Reference Required", `Enter ${method.toUpperCase()} confirmation or slip reference`)
      return
    }
    setSaving(true)
    try {
      await onSavePayment({
        customer,
        effectiveCurrentBalance: effectiveBal,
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
      maxWidth="max-w-4xl"
      gradient="linear-gradient(135deg, #041d29 0%, #059669 45%, #1e40af 100%)"
      icon={<HandCoins className="w-5 h-5 text-emerald-200" />}
      title="Receive Credit Payment & Reconcile Ledger"
      subtitle="Live reconciled POS credit debt vs payments · Instant credit_payments & balance update"
      badge={
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-[10px] font-black tracking-wide">
          <Sparkles className="w-3 h-3 text-amber-300" />
          LIVE LEDGER SYNC
        </span>
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-semibold text-slate-600">
              {customer ? (
                <>
                  Balance:{" "}
                  <strong className={`font-mono ${effectiveBal < 0 ? "text-teal-700" : "text-rose-700"}`}>
                    {effectiveBal < 0 ? `Cr ${formatCurrency(Math.abs(effectiveBal))}` : formatCurrency(effectiveBal)}
                  </strong>{" "}
                  <ArrowRight className="w-3 h-3 inline text-slate-400" />{" "}
                  <strong className={`font-mono ${projectedBal < 0 ? "text-teal-700" : "text-emerald-700"}`}>
                    {projectedBal < 0 ? `Cr ${formatCurrency(Math.abs(projectedBal))}` : formatCurrency(projectedBal)}
                  </strong>
                  {excessCredit > 0 && (
                    <span className="ml-2 text-teal-700 font-bold">
                      (Cr {formatCurrency(excessCredit)} overpayment kept for customer)
                    </span>
                  )}
                </>
              ) : (
                "Select an account to reconcile"
              )}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <Button type="button" variant="outline" onClick={onClose} className="rounded-xl">
              Cancel
            </Button>
            <Button
              type="button"
              variant="aurora"
              loading={saving}
              onClick={handleSubmit}
              className="rounded-xl shadow-lg shadow-emerald-600/20"
            >
              <Save className="w-4 h-4" /> Record &amp; Print Receipt ({formatCurrency(amountVal)})
            </Button>
          </div>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="p-4 sm:p-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* LEFT COLUMN: ACCOUNT RECONCILIATION & TICKET ALLOCATOR */}
          <div className="lg:col-span-6 space-y-4">
            {/* Customer Dropdown */}
            <div>
              <label className="flex items-center justify-between text-[10.5px] font-black uppercase text-slate-500 mb-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-emerald-600" /> Credit Customer Account *
                </span>
                {activeAccount && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[9.5px] font-black ${
                      activeAccount.healthTier === "over_limit"
                        ? "bg-rose-100 text-rose-700"
                        : activeAccount.healthTier === "near_limit"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-emerald-100 text-emerald-700"
                    }`}
                  >
                    {activeAccount.healthTier.replace("_", " ").toUpperCase()}
                  </span>
                )}
              </label>
              <select
                value={customerId}
                onChange={(e) => {
                  const id = Number(e.target.value)
                  setCustomerId(id)
                  setAmountText("")
                  setSelectedTicketIds([])
                  setStkState("idle")
                }}
                className="w-full px-3.5 py-2.5 border-2 border-slate-200 rounded-xl bg-white text-xs font-extrabold text-slate-900 outline-none focus:border-emerald-500 transition"
              >
                {sortedAccounts.map((acc) => (
                  <option key={acc.customer.credit_customer_id} value={acc.customer.credit_customer_id}>
                    {acc.customer.customer_name.trim()} {acc.customer.phone ? `(${acc.customer.phone})` : ""} —{" "}
                    {acc.effectiveBalance < -0.01
                      ? `Credit Cr ${formatCurrency(Math.abs(acc.effectiveBalance))}`
                      : `Owes ${formatCurrency(acc.effectiveBalance)}`}
                  </option>
                ))}
              </select>
            </div>

            {/* Deep-Navy Forensic Ledger Math Card */}
            {customer && (
              <div className="p-4 rounded-2xl bg-gradient-to-br from-[#071b45] via-[#0b2358] to-[#0f172a] text-white space-y-3 shadow-lg border border-blue-400/20">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2 rounded-xl bg-white/5 border border-white/10">
                    <p className="text-[9.5px] font-bold uppercase text-rose-200">
                      {effectiveBal < -0.01 ? "Customer Credit (Cr)" : "True Balance Owing"}
                    </p>
                    <p className={`text-base sm:text-lg font-black font-mono mt-0.5 ${effectiveBal < -0.01 ? "text-teal-300" : "text-rose-300"}`}>
                      {effectiveBal < -0.01 ? `Cr ${formatCurrency(Math.abs(effectiveBal))}` : formatCurrency(effectiveBal)}
                    </p>
                  </div>
                  <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-400/25">
                    <p className="text-[9.5px] font-bold uppercase text-emerald-200">Paying Now</p>
                    <p className="text-base sm:text-lg font-black font-mono text-emerald-300 mt-0.5">
                      −{formatCurrency(amountVal)}
                    </p>
                  </div>
                  <div className="p-2 rounded-xl bg-blue-500/15 border border-blue-400/25">
                    <p className="text-[9.5px] font-bold uppercase text-blue-200">
                      {projectedBal < -0.01 ? "Overpaid Credit (Cr)" : "Remaining"}
                    </p>
                    <p className={`text-base sm:text-lg font-black font-mono mt-0.5 ${projectedBal < -0.01 ? "text-teal-300" : "text-white"}`}>
                      {projectedBal < -0.01 ? `Cr ${formatCurrency(Math.abs(projectedBal))}` : formatCurrency(projectedBal)}
                    </p>
                  </div>
                </div>

                {/* Settlement Clearance Bar */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px] font-semibold text-blue-100">
                    <span>Settlement Coverage</span>
                    <span className="font-mono font-black text-emerald-300">{clearedPct}% of debt cleared</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 transition-all duration-300"
                      style={{ width: `${clearedPct}%` }}
                    />
                  </div>
                </div>

                {/* Transparent 3-part Reconciliation Breakdown */}
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/10 text-[10px] text-center">
                  <div>
                    <p className="text-slate-400">Fuel Sales ({activeAccount?.salesCount || 0})</p>
                    <p className="font-mono font-bold text-purple-200">
                      {formatCurrency(activeAccount?.totalCreditSalesKes || 0)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Paid ({activeAccount?.paymentsCount || 0})</p>
                    <p className="font-mono font-bold text-emerald-300">
                      −{formatCurrency(activeAccount?.totalPaidKes || 0)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Stored DB Col</p>
                    <p className={`font-mono font-bold ${isOutOfSync ? "text-amber-300" : "text-white"}`}>
                      {formatCurrency(dbStoredBal)}
                    </p>
                  </div>
                </div>

                {isOutOfSync && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-500/20 border border-amber-300/35 text-[10.5px]">
                    <span className="text-amber-100 font-semibold">
                      DB column lagged POS sales by <strong className="font-mono">{formatCurrency(ledgerNetBal - dbStoredBal)}</strong>
                    </span>
                    {onSyncCustomerBalance && (
                      <button
                        type="button"
                        disabled={syncingDb}
                        onClick={handleSyncDb}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-[10px] transition shrink-0"
                      >
                        <RefreshCw className={`w-3 h-3 ${syncingDb ? "animate-spin" : ""}`} />
                        Sync DB
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Interactive Credit Tickets Allocator */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 space-y-2 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-black uppercase text-slate-600 inline-flex items-center gap-1.5">
                  <ReceiptText className="w-3.5 h-3.5 text-purple-600" />
                  Tap Fuel Tickets to Auto-Sum Payment
                </span>
                {selectedTicketIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTicketIds([])
                      setAmountText("")
                      setNotes("")
                    }}
                    className="text-[10px] font-bold text-rose-600 hover:underline"
                  >
                    Clear ({selectedTicketIds.length})
                  </button>
                )}
              </div>

              {customerTickets.length === 0 ? (
                <p className="text-[11px] text-slate-400 py-2">No POS credit tickets matched yet (opening balance account)</p>
              ) : (
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1">
                  {customerTickets.map((t) => {
                    const picked = selectedTicketIds.includes(t.raw.sale_id)
                    return (
                      <button
                        key={t.raw.sale_id}
                        type="button"
                        onClick={() => toggleTicketAllocation(t)}
                        className={`px-2.5 py-1 rounded-full border text-[10.5px] font-mono font-bold transition ${
                          picked
                            ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                            : "bg-[#f8faff] text-slate-700 border-slate-200 hover:border-purple-400"
                        }`}
                      >
                        {t.receiptNo} · {formatCurrency(t.amountKes)} ({t.litersSold.toFixed(1)}L)
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: SETTLEMENT ENTRY TERMINAL */}
          <div className="lg:col-span-6 space-y-4">
            {/* Amount Box + Quick Chips */}
            <div className="bg-white rounded-2xl border border-emerald-200/80 p-4 space-y-2.5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[10.5px] font-black uppercase text-emerald-700 inline-flex items-center gap-1.5">
                  <Calculator className="w-3.5 h-3.5" /> Settlement Amount (KES) *
                </label>
                {amountVal > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setAmountText("")
                      setSelectedTicketIds([])
                    }}
                    className="text-[10px] font-bold text-rose-600 hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>

              <input
                type="text"
                inputMode="decimal"
                value={amountText}
                onChange={(e) => {
                  if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) {
                    setAmountText(e.target.value)
                    setSelectedTicketIds([])
                  }
                }}
                placeholder="0.00"
                className="w-full px-4 py-3 border-2 border-emerald-300 rounded-xl text-2xl font-black font-mono text-slate-900 bg-emerald-50/30 text-center focus:border-emerald-500 focus:bg-white outline-none transition"
              />

              <div className="flex flex-wrap items-center gap-1.5">
                {effectiveBal > 0 &&
                  [
                    { label: "25%", val: Number((effectiveBal * 0.25).toFixed(2)) },
                    { label: "50%", val: Number((effectiveBal * 0.5).toFixed(2)) },
                    { label: "75%", val: Number((effectiveBal * 0.75).toFixed(2)) },
                    { label: "Full Balance", val: Number(effectiveBal.toFixed(2)), hi: true },
                  ].map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => {
                        setAmountText(String(chip.val))
                        setSelectedTicketIds([])
                      }}
                      className={`px-2.5 py-1 rounded-full text-[10.5px] font-black border transition ${
                        chip.hi
                          ? "bg-emerald-600 text-white border-emerald-600 shadow-xs hover:bg-emerald-700"
                          : "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                {[1000, 5000].map((addVal) => (
                  <button
                    key={addVal}
                    type="button"
                    onClick={() => {
                      setAmountText(String(Number((amountVal + addVal).toFixed(2))))
                      setSelectedTicketIds([])
                    }}
                    className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-blue-100 border border-slate-200 text-[10.5px] font-bold font-mono text-slate-700 transition"
                  >
                    +{addVal.toLocaleString()}
                  </button>
                ))}
              </div>
            </div>

            {/* Payment Method Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {COLLECT_METHODS.map((m) => {
                const Icon = m.icon
                const act = method === m.id
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMethod(m.id)}
                    className={`p-2.5 rounded-2xl border-2 text-left transition ${
                      act ? m.activeCls : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                    }`}
                  >
                    <div className={`w-7 h-7 rounded-xl flex items-center justify-center mb-1.5 ${act ? m.iconBg : "bg-slate-100 text-slate-600"}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <p className="text-xs font-black leading-tight">{m.label}</p>
                    <p className="text-[9.5px] opacity-75 truncate">{m.sub}</p>
                  </button>
                )
              })}
            </div>

            {/* M-Pesa Dual Mode: Manual Code OR Live STK Push */}
            {method === "mpesa" && (
              <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase text-emerald-800">M-Pesa Verification</span>
                  <div className="inline-flex p-0.5 rounded-full bg-white border border-emerald-200">
                    {(
                      [
                        { id: "manual", label: "Enter Code" },
                        { id: "stk", label: "Send STK Prompt" },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setMpesaMode(m.id)}
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold transition ${
                          mpesaMode === m.id ? "bg-emerald-600 text-white" : "text-slate-600"
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                {mpesaMode === "stk" && (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="tel"
                      value={stkPhone || customer?.phone || ""}
                      onChange={(e) => setStkPhone(e.target.value.replace(/\D/g, ""))}
                      placeholder="Customer Phone (07...)"
                      className="flex-1 min-w-[140px] px-3 py-1.5 rounded-xl border border-emerald-300 bg-white text-xs font-mono font-bold outline-none"
                    />
                    <button
                      type="button"
                      disabled={stkState === "sending" || stkState === "waiting" || amountVal < 1}
                      onClick={handleSendStk}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-xs font-black transition inline-flex items-center gap-1"
                    >
                      {stkState === "waiting" ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Waiting ({stkAttempt}/24)
                        </>
                      ) : stkState === "sending" ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Sending...
                        </>
                      ) : (
                        <>
                          <Smartphone className="w-3.5 h-3.5" /> Prompt PIN
                        </>
                      )}
                    </button>
                    {stkState === "success" && (
                      <span className="text-[10.5px] font-black text-emerald-700 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Confirmed
                      </span>
                    )}
                    {stkState === "failed" && (
                      <span className="text-[10.5px] font-bold text-rose-600 inline-flex items-center gap-1">
                        <XCircle className="w-3.5 h-3.5" /> Declined — enter manual code or retry
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Reference + Received By + Notes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">
                  {method === "cash" ? "Receipt Ref (optional)" : `${method.toUpperCase()} Ref / Code *`}
                </label>
                <input
                  type="text"
                  value={refNumber}
                  onChange={(e) => setRefNumber(e.target.value)}
                  placeholder={method === "mpesa" ? "e.g. QJH89XYZ12" : "Slip / Cheque #"}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl bg-white text-xs font-mono font-bold outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1 inline-flex items-center gap-1">
                  <UserCheck className="w-3 h-3 text-blue-600" /> Collected By
                </label>
                <input
                  type="text"
                  value={receivedBy}
                  onChange={(e) => setReceivedBy(e.target.value)}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl bg-white text-xs font-bold outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">
                Notes / Invoice Allocation
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Settling invoice RCP-02330"
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl bg-white text-xs font-medium outline-none focus:border-emerald-500"
              />
            </div>
          </div>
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
            <span className="text-slate-500 font-bold">
              {newBalance < -0.01 ? "Customer Overpayment Credit" : "Remaining Balance"}
            </span>
            <span className={`font-mono font-black ${newBalance < -0.01 ? "text-teal-700" : "text-slate-900"}`}>
              {newBalance < -0.01 ? `Cr ${formatCurrency(Math.abs(newBalance))}` : formatCurrency(newBalance)}
            </span>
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
      ? Math.min(100, Math.round((statement.closingBalance / customer.credit_limit) * 100))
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
      subtitle={`${customer.phone || "No Phone"} ${customer.email ? `· ${customer.email}` : ""} · Current Due: ${formatCurrency(statement.closingBalance)}`}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={async () => {
                await exportCustomerStatementExcel({
                  customer,
                  enrichedSales,
                  payments,
                  fromDate,
                  toDate,
                })
                toast.success("Statement Exported", "Premium Excel (.xlsx) statement downloaded")
              }}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Excel (.xlsx)
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                const opened = printCustomerStatementA4(
                  { customer, enrichedSales, payments, fromDate, toDate },
                  true
                )
                if (!opened) {
                  toast.error("Popup Blocked", "Allow popups to open A4 Statement PDF / Print")
                }
              }}
            >
              <Printer className="w-3.5 h-3.5" /> A4 PDF / Print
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

// ==================== 6. SUPER-PREMIUM THERMAL RECEIPT + A5 INVOICE MODAL ====================

import type { StationMeta } from "./credit-intelligence"

/**
 * Open a Super-Premium A5 Printable Detailed Fuel Receipt / Invoice window.
 */
export function printDetailedCreditInvoice(
  sale: EnrichedCreditSale,
  account?: EnrichedCreditAccount | null,
  stations?: StationMeta[]
) {
  const data = buildReceiptDataFromSale(sale, account, stations)
  const opened = printCreditA5Invoice(data, { autoPrint: true, paperSize: "A5" })
  if (!opened) {
    toast.error("Popup Blocked", "Allow popups in your browser to print A5 invoice")
  }
}

export function printThermalCreditReceipt(
  sale: EnrichedCreditSale,
  account?: EnrichedCreditAccount | null,
  stations?: StationMeta[],
  widthMm: 80 | 58 = 80
) {
  const data = buildReceiptDataFromSale(sale, account, stations)
  const opened = printCreditThermalReceipt(data, { autoPrint: true, widthMm })
  if (!opened) {
    toast.error("Popup Blocked", "Allow popups in your browser to print thermal receipt")
  }
}

export function CreditSaleInvoiceModal({
  sale,
  account,
  stations,
  onReceivePayment,
  onOpenStatement,
  onClose,
}: {
  sale: EnrichedCreditSale
  account?: EnrichedCreditAccount | null
  stations?: StationMeta[]
  onReceivePayment: (c: CreditCustomerRow) => void
  onOpenStatement: (c: CreditCustomerRow) => void
  onClose: () => void
}) {
  const [previewMode, setPreviewMode] = useState<"thermal" | "a5">("thermal")
  const [rollWidth, setRollWidth] = useState<80 | 58>(80)

  const doc = useMemo(
    () => buildReceiptDataFromSale(sale, account, stations),
    [sale, account, stations]
  )
  const { breakdown: vatInfo, kraPin } = useMemo(() => resolveReceiptVat(doc), [doc])
  const invoiceNo = doc.invoiceNo || `INV-${sale.receiptNo}`
  const cust = sale.matchedCustomer || account?.customer || null
  const isCredit = doc.paymentMethod === "credit"
  const docHeading = isCredit ? "CREDIT SALE RECEIPT" : "SALES RECEIPT"
  const tenderUpper =
    doc.paymentMethod === "mpesa"
      ? "M-PESA"
      : doc.paymentMethod === "card"
      ? "VISA / CARD"
      : doc.paymentMethod === "cash"
      ? "CASH"
      : "CREDIT ACCOUNT"

  return (
    <UltraModalShell
      open
      onClose={onClose}
      maxWidth="max-w-3xl"
      gradient="linear-gradient(135deg, #071b45 0%, #5b21b6 55%, #059669 100%)"
      icon={<ReceiptText className="w-5 h-5 text-emerald-200" />}
      title={`${docHeading} & A5 Invoice · ${doc.receiptNo}`}
      subtitle={`Sold To: ${doc.customerName} · ${doc.stationName} (${doc.pumpName}) · ${formatDateTime(doc.saleDateIso)}`}
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-[10px] font-black">
          {isCredit ? "CREDIT DISPATCH" : tenderUpper}
        </span>
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {cust && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    onClose()
                    onOpenStatement(cust)
                  }}
                >
                  <FileText className="w-3.5 h-3.5" /> Statement
                </Button>
                <Button
                  type="button"
                  variant="success"
                  size="sm"
                  onClick={() => {
                    onClose()
                    onReceivePayment(cust)
                  }}
                >
                  <HandCoins className="w-3.5 h-3.5" /> Receive Payment
                </Button>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Close
            </Button>
            <Button
              type="button"
              size="sm"
              className="bg-slate-900 hover:bg-slate-800 text-white"
              onClick={() => printCreditThermalReceipt(doc, { autoPrint: true, widthMm: rollWidth })}
            >
              <Printer className="w-3.5 h-3.5 text-emerald-400" /> Print Thermal ({rollWidth}mm)
            </Button>
            <Button
              type="button"
              variant="aurora"
              size="sm"
              onClick={() => printCreditA5Invoice(doc, { autoPrint: true, paperSize: "A5" })}
            >
              <ReceiptText className="w-3.5 h-3.5" /> Print A5 Invoice
            </Button>
          </div>
        </div>
      }
    >
      <div className="p-4 sm:p-5 space-y-4">
        {/* Top Switcher Bar: Super Thermal Receipt ON TOP OF A5 Invoice */}
        <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-2xl bg-slate-100 border border-slate-200">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPreviewMode("thermal")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition ${
                previewMode === "thermal"
                  ? "bg-slate-900 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Printer className="w-3.5 h-3.5 text-emerald-400" />
              Thermal Receipt ({rollWidth}mm)
            </button>
            <button
              type="button"
              onClick={() => setPreviewMode("a5")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition ${
                previewMode === "a5"
                  ? "bg-purple-700 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              A5 Commercial Invoice
            </button>
          </div>

          {previewMode === "thermal" && (
            <div className="flex items-center gap-1">
              {([80, 58] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setRollWidth(w)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                    rollWidth === w ? "bg-purple-700 text-white" : "bg-white text-slate-600 border border-slate-200"
                  }`}
                >
                  {w}mm
                </button>
              ))}
            </div>
          )}
        </div>

        {previewMode === "thermal" ? (
          /* LIVE REALISTIC THERMAL RECEIPT PREVIEW */
          <div className="flex justify-center py-2 px-2 bg-slate-200/70 rounded-2xl border border-slate-200">
            <div
              style={{ width: rollWidth === 58 ? 255 : 335 }}
              className="bg-white text-slate-950 font-mono text-[11px] border-t-4 border-slate-950 shadow-xl p-4 space-y-2.5 max-w-full"
            >
              {/* Company & Station Header */}
              <div className="text-center space-y-0.5">
                <span className="inline-block border-2 border-slate-950 px-2 py-0.5 text-[9px] font-black tracking-widest">
                  FORECOURT POS
                </span>
                <p className="text-[13px] font-black uppercase leading-tight pt-1">{doc.stationName}</p>
                <p className="text-[10px] text-slate-700 leading-tight">
                  {doc.companyName} {doc.stationCode ? `(${doc.stationCode})` : ""}
                </p>
                {doc.stationAddress && <p className="text-[9.5px] text-slate-600">{doc.stationAddress}</p>}
                {(doc.stationPhone || doc.stationTill || kraPin) && (
                  <p className="text-[9.5px] text-slate-700 font-bold">
                    {doc.stationPhone ? `TEL: ${doc.stationPhone}` : ""}
                    {doc.stationPhone && doc.stationTill ? " · " : ""}
                    {doc.stationTill ? `TILL: ${doc.stationTill}` : ""}
                    {kraPin ? ` · PIN: ${kraPin}` : ""}
                  </p>
                )}
              </div>

              <div className="border-t-2 border-dashed border-slate-900" />

              {/* Conditional Document Banner */}
              <div className="bg-slate-950 text-white text-center py-1.5 px-2">
                <p className="text-[12px] font-black tracking-wider">{docHeading}</p>
                <p className="text-[9px] font-bold tracking-wide opacity-90">
                  {doc.paymentMethod === "mpesa"
                    ? "PAID VIA M-PESA"
                    : doc.paymentMethod === "card"
                    ? "PAID VIA VISA / CARD"
                    : doc.paymentMethod === "cash"
                    ? "PAID VIA CASH"
                    : doc.paidAmount > 0
                    ? "CREDIT + PARTIAL DEPOSIT"
                    : "CUSTOMER CREDIT DISPATCH"}
                </p>
              </div>

              {/* Sold To Box */}
              <div className="border border-slate-900 bg-slate-50 p-2 space-y-0.5">
                <p className="text-[8.5px] font-bold uppercase text-slate-500">SOLD TO CUSTOMER:</p>
                <p className="text-[12px] font-black uppercase text-slate-950">{doc.customerName}</p>
                <p className="text-[9.5px] font-bold text-slate-700">TEL: {doc.customerPhone || "N/A"}</p>
              </div>

              {/* Metadata */}
              <div className="space-y-0.5 text-[10px]">
                <div className="flex justify-between">
                  <span className="text-slate-600">Receipt:</span>
                  <span className="font-black">{doc.receiptNo}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Date:</span>
                  <span className="font-bold">{formatDateTime(doc.saleDateIso)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Pump:</span>
                  <span className="font-bold">{doc.pumpName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Attendant:</span>
                  <span className="font-bold">{doc.attendantName}</span>
                </div>
              </div>

              {/* Line Item */}
              <div className="border-y border-slate-900 py-1.5 text-[10px]">
                <div className="flex justify-between font-black text-[9px] uppercase border-b border-dashed border-slate-400 pb-1 mb-1">
                  <span>Item</span>
                  <span>Qty x Rate</span>
                  <span>Total</span>
                </div>
                <div className="flex justify-between items-start gap-1">
                  <span className="font-bold">{doc.fuelName}</span>
                  <span>
                    {doc.litersSold.toFixed(2)}L × {doc.pricePerLiter > 0 ? formatExactPrice(doc.pricePerLiter) : "—"}
                  </span>
                  <span className="font-black">{formatCurrency(doc.totalAmount)}</span>
                </div>
              </div>

              {/* VAT 16% Inclusive Breakdown */}
              {vatInfo.isVatApplied && (
                <div className="border-b border-dashed border-slate-900 pb-1.5 space-y-0.5 text-[9.5px]">
                  <div className="flex justify-between">
                    <span>Taxable Amt (Excl. VAT):</span>
                    <span className="font-bold">{formatCurrency(vatInfo.netAmount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>VAT ({vatInfo.vatRatePct}% Inclusive):</span>
                    <span className="font-bold">{formatCurrency(vatInfo.vatAmount)}</span>
                  </div>
                </div>
              )}

              {/* Tender & Conditional Debt Summary */}
              {doc.paymentMethod === "mpesa" && (
                <div className="border border-dashed border-slate-900 bg-slate-100 p-1.5 text-center">
                  <p className="text-[8.5px] font-bold">M-PESA CONFIRMATION CODE</p>
                  <p className="text-[12px] font-black tracking-wider">{doc.mpesaCode || "VERIFIED COUNTER"}</p>
                </div>
              )}

              {vatInfo.isVatApplied && (
              <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 text-xs flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-blue-900">
                  Taxable Amt (Excl. VAT): <span className="font-mono">{formatCurrency(vatInfo.netAmount)}</span>
                </span>
                <span className="font-bold text-blue-800">
                  VAT ({vatInfo.vatRatePct}% Inclusive): <span className="font-mono">{formatCurrency(vatInfo.vatAmount)}</span>
                </span>
                <span className="font-black text-slate-900">
                  Gross (VAT Incl.): <span className="font-mono">{formatCurrency(vatInfo.grossAmount)}</span>
                </span>
              </div>
            )}

            {isCredit ? (
                <div className="border-2 border-slate-900 bg-slate-50 p-2 space-y-1 text-[10px]">
                  <p className="text-center text-[9px] font-black border-b border-dashed border-slate-800 pb-1">
                    DEBT &amp; SETTLEMENT SUMMARY
                  </p>
                  <div className="flex justify-between">
                    <span>Previous Debt B/F:</span>
                    <span className="font-bold">{formatCurrency(doc.previousDebt)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Sale Total Today:</span>
                    <span className="font-bold">{formatCurrency(doc.totalAmount)}</span>
                  </div>
                  <div className="flex justify-between text-emerald-800">
                    <span>Paid Amount:</span>
                    <span className="font-black">{formatCurrency(doc.paidAmount)}</span>
                  </div>
                  <div className="flex justify-between text-amber-900">
                    <span>Today&apos;s Debt:</span>
                    <span className="font-black">{formatCurrency(doc.todayDebt)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-900 pt-1 text-[11px] font-black">
                    <span>TOTAL OUTSTANDING:</span>
                    <span>{formatCurrency(doc.totalOutstandingDebt)}</span>
                  </div>
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="flex justify-between border-y border-slate-900 py-1 font-black text-[11.5px]">
                    <span>PAID ({tenderUpper}):</span>
                    <span>{formatCurrency(doc.paidAmount)}</span>
                  </div>
                  <div className="flex justify-between text-[10px]">
                    <span>Receipt Balance:</span>
                    <span className="font-black">KES 0.00 (SETTLED)</span>
                  </div>
                </div>
              )}

              <p className="text-center text-[9px] text-slate-600 pt-1 border-t border-dashed border-slate-400">
                Thank you for fueling with {doc.stationName}!
              </p>
            </div>
          </div>
        ) : (
          /* LIVE A5 COMMERCIAL INVOICE PREVIEW */
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-white border border-slate-200 space-y-1">
                <p className="text-[10px] font-black uppercase text-purple-600">Sold To · Customer Account</p>
                <p className="text-sm font-black text-slate-900">{doc.customerName}</p>
                <p className="text-slate-600 font-mono">Phone: {doc.customerPhone}</p>
                {doc.customerAddress && <p className="text-slate-500">{doc.customerAddress}</p>}
                {vatInfo.isVatApplied && (
              <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 text-xs flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-blue-900">
                  Taxable Amt (Excl. VAT): <span className="font-mono">{formatCurrency(vatInfo.netAmount)}</span>
                </span>
                <span className="font-bold text-blue-800">
                  VAT ({vatInfo.vatRatePct}% Inclusive): <span className="font-mono">{formatCurrency(vatInfo.vatAmount)}</span>
                </span>
                <span className="font-black text-slate-900">
                  Gross (VAT Incl.): <span className="font-mono">{formatCurrency(vatInfo.grossAmount)}</span>
                </span>
              </div>
            )}

            {isCredit ? (
                  <p className="text-[11px] font-bold text-rose-700 pt-1">
                    Total Outstanding Debt: <span className="font-mono">{formatCurrency(doc.totalOutstandingDebt)}</span>
                  </p>
                ) : (
                  <p className="text-[11px] font-bold text-emerald-700 pt-1">
                    Settled via {tenderUpper} {doc.mpesaCode ? `· Code: ${doc.mpesaCode}` : ""}
                  </p>
                )}
              </div>

              <div className="p-3.5 rounded-2xl bg-white border border-slate-200 space-y-1">
                <p className="text-[10px] font-black uppercase text-blue-600">Forecourt &amp; Company Details</p>
                <p className="font-bold text-slate-900">{doc.stationName} · {doc.pumpName}</p>
                <p className="text-slate-600">Attendant: <span className="font-semibold text-slate-800">{doc.attendantName}</span></p>
                <p className="text-slate-600 font-mono">Invoice: {invoiceNo} · Receipt: {doc.receiptNo}</p>
                <p className="text-slate-500">{formatDateTime(doc.saleDateIso)}</p>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-900 text-white text-[10px] font-black uppercase">
                    <th className="py-2.5 px-3.5 text-left">Fuel Product</th>
                    <th className="py-2.5 px-3.5 text-right">Dispensed Qty</th>
                    <th className="py-2.5 px-3.5 text-right">Exact Unit Rate</th>
                    <th className="py-2.5 px-3.5 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="py-3.5 px-3.5">
                      <p className="font-black text-slate-900">{doc.fuelName}</p>
                      <p className="text-[10.5px] text-slate-500">{isCredit ? "Credit Fuel Dispatch" : `${tenderUpper} Fuel Sale`}</p>
                    </td>
                    <td className="py-3.5 px-3.5 text-right font-mono font-bold text-cyan-700">
                      {doc.litersSold.toFixed(2)} L
                    </td>
                    <td className="py-3.5 px-3.5 text-right font-mono font-semibold text-slate-700">
                      {doc.pricePerLiter > 0 ? `${formatExactPrice(doc.pricePerLiter)}/L` : "—"}
                    </td>
                    <td className="py-3.5 px-3.5 text-right font-mono font-black text-purple-800 text-sm">
                      {formatCurrency(doc.totalAmount)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {vatInfo.isVatApplied && (
              <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 text-xs flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-blue-900">
                  Taxable Amt (Excl. VAT): <span className="font-mono">{formatCurrency(vatInfo.netAmount)}</span>
                </span>
                <span className="font-bold text-blue-800">
                  VAT ({vatInfo.vatRatePct}% Inclusive): <span className="font-mono">{formatCurrency(vatInfo.vatAmount)}</span>
                </span>
                <span className="font-black text-slate-900">
                  Gross (VAT Incl.): <span className="font-mono">{formatCurrency(vatInfo.grossAmount)}</span>
                </span>
              </div>
            )}

            {isCredit ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-[9.5px] font-bold uppercase text-slate-400">Previous Debt</p>
                  <p className="font-mono font-black text-slate-800">{formatCurrency(doc.previousDebt)}</p>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <p className="text-[9.5px] font-bold uppercase text-emerald-700">Paid Now</p>
                  <p className="font-mono font-black text-emerald-800">{formatCurrency(doc.paidAmount)}</p>
                </div>
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <p className="text-[9.5px] font-bold uppercase text-amber-700">Today&apos;s Debt</p>
                  <p className="font-mono font-black text-amber-900">{formatCurrency(doc.todayDebt)}</p>
                </div>
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                  <p className="text-[9.5px] font-bold uppercase text-rose-700">Total Outstanding</p>
                  <p className="font-mono font-black text-rose-800">{formatCurrency(doc.totalOutstandingDebt)}</p>
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold">
                  Settled in Full via {tenderUpper} {doc.mpesaCode ? `(M-Pesa Code: ${doc.mpesaCode})` : ""}
                </span>
                <span className="font-black font-mono text-sm">Paid: {formatCurrency(doc.paidAmount)} · Bal: KES 0.00</span>
              </div>
            )}
          </div>
        )}
      </div>
    </UltraModalShell>
  )
}
