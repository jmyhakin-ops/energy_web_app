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

  const totalDebt = accounts.reduce((s, a) => s + a.effectiveBalance, 0)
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

  const topDebtors = accounts.filter((a) => a.effectiveBalance > 0).slice(0, 7)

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
                        {formatCurrency(acc.effectiveBalance)}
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
  const projectedBal = Math.max(0, effectiveBal - amountVal)
  const excessCredit = amountVal > effectiveBal && effectiveBal > 0 ? amountVal - effectiveBal : 0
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
                  Balance: <strong className="font-mono text-rose-700">{formatCurrency(effectiveBal)}</strong>{" "}
                  <ArrowRight className="w-3 h-3 inline text-slate-400" />{" "}
                  <strong className="font-mono text-emerald-700">{formatCurrency(projectedBal)}</strong>
                  {excessCredit > 0 && (
                    <span className="ml-2 text-blue-700 font-bold">(+{formatCurrency(excessCredit)} overpayment)</span>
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
                    {acc.customer.customer_name.trim()} {acc.customer.phone ? `(${acc.customer.phone})` : ""} — Owes {formatCurrency(acc.effectiveBalance)}
                  </option>
                ))}
              </select>
            </div>

            {/* Deep-Navy Forensic Ledger Math Card */}
            {customer && (
              <div className="p-4 rounded-2xl bg-gradient-to-br from-[#071b45] via-[#0b2358] to-[#0f172a] text-white space-y-3 shadow-lg border border-blue-400/20">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2 rounded-xl bg-white/5 border border-white/10">
                    <p className="text-[9.5px] font-bold uppercase text-rose-200">True Balance Owing</p>
                    <p className="text-base sm:text-lg font-black font-mono text-rose-300 mt-0.5">
                      {formatCurrency(effectiveBal)}
                    </p>
                  </div>
                  <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-400/25">
                    <p className="text-[9.5px] font-bold uppercase text-emerald-200">Paying Now</p>
                    <p className="text-base sm:text-lg font-black font-mono text-emerald-300 mt-0.5">
                      −{formatCurrency(amountVal)}
                    </p>
                  </div>
                  <div className="p-2 rounded-xl bg-blue-500/15 border border-blue-400/25">
                    <p className="text-[9.5px] font-bold uppercase text-blue-200">Remaining</p>
                    <p className="text-base sm:text-lg font-black font-mono text-white mt-0.5">
                      {formatCurrency(projectedBal)}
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

// ==================== 6. DETAILED CREDIT SALE INVOICE PRINT & MODAL ====================

function escHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
}

/**
 * Open a clean A4 printable detailed Credit Fuel Dispatch Tax/Account Invoice window.
 */
export function printDetailedCreditInvoice(
  sale: EnrichedCreditSale,
  account?: EnrichedCreditAccount | null
) {
  const invoiceNo = `INV-${sale.receiptNo}`
  const cust = sale.matchedCustomer || account?.customer || null
  const acctBal = account ? account.effectiveBalance : Number(cust?.outstanding_balance || 0)
  const creditLimit = Number(cust?.credit_limit || 0)
  const unitRateStr = sale.exactRate > 0 ? `${formatExactPrice(sale.exactRate)}/L` : "Standard Rate"
  const issuedStr = formatDateTime(sale.saleDateIso)
  const printedStr = new Date().toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" })

  const win = window.open("", "_blank", "width=920,height=1040")
  if (!win) {
    toast.error("Popup Blocked", "Allow popups in your browser to print credit sale invoice")
    return
  }

  win.document.open()
  win.document.write(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Credit Invoice ${escHtml(invoiceNo)} · ${escHtml(sale.displayCustomerName)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Inter', 'Segoe UI', Arial, sans-serif; }
    body { background: #f1f5f9; padding: 24px; color: #0f172a; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .sheet { max-width: 780px; margin: 0 auto; background: #fff; border-radius: 18px; border: 1px solid #cbd5e1; overflow: hidden; box-shadow: 0 20px 50px rgba(15,23,42,0.12); }
    .banner { background: linear-gradient(135deg, #071b45 0%, #5b21b6 55%, #059669 100%); color: #fff; padding: 26px 30px; display: flex; justify-content: space-between; align-items: flex-start; gap: 20px; }
    .brand h1 { font-size: 21px; font-weight: 900; letter-spacing: 0.04em; }
    .brand p { font-size: 11px; color: #cbd5e1; margin-top: 4px; }
    .inv-meta { text-align: right; }
    .inv-badge { display: inline-block; background: rgba(255,255,255,0.16); border: 1px solid rgba(255,255,255,0.3); padding: 4px 12px; border-radius: 999px; font-size: 10px; font-weight: 800; letter-spacing: 0.08em; margin-bottom: 8px; }
    .inv-num { font-size: 20px; font-weight: 900; font-family: monospace; }
    .inv-date { font-size: 11px; color: #e2e8f0; margin-top: 3px; }
    .body { padding: 26px 30px; }
    .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; margin-bottom: 22px; }
    .box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px 16px; }
    .box h4 { font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: #64748b; margin-bottom: 8px; font-weight: 800; }
    .box .name { font-size: 15px; font-weight: 900; color: #0f172a; margin-bottom: 4px; }
    .kv { font-size: 11.5px; color: #334155; line-height: 1.65; }
    .kv strong { color: #0f172a; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 22px; border-radius: 12px; overflow: hidden; border: 1px solid #cbd5e1; }
    thead tr { background: #0f172a; color: #fff; font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; }
    th, td { padding: 11px 14px; font-size: 12px; border-bottom: 1px solid #e2e8f0; }
    td.num, th.num { text-align: right; font-family: monospace; }
    .item-name { font-weight: 800; color: #0f172a; }
    .item-sub { font-size: 10.5px; color: #64748b; margin-top: 2px; }
    .summary-wrap { display: grid; grid-template-columns: 1.2fr 1fr; gap: 18px; margin-bottom: 26px; align-items: stretch; }
    .terms { background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 12px; padding: 14px 16px; font-size: 11px; color: #1e3a8a; line-height: 1.6; }
    .terms h5 { font-size: 10px; font-weight: 900; text-transform: uppercase; margin-bottom: 5px; color: #1d4ed8; }
    .totals { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 12px; padding: 14px 16px; }
    .tot-row { display: flex; justify-content: space-between; font-size: 12px; padding: 5px 0; border-bottom: 1px dashed #cbd5e1; }
    .tot-row.grand { border-bottom: none; padding-top: 10px; font-size: 16px; font-weight: 900; color: #5b21b6; }
    .tot-row.bal { border-bottom: none; font-size: 12px; font-weight: 800; color: #be123c; padding-top: 6px; }
    .sigs { display: grid; grid-template-columns: 1fr 1fr; gap: 36px; margin-top: 28px; padding-top: 14px; }
    .sig-line { border-top: 1px solid #64748b; padding-top: 6px; font-size: 11px; color: #475569; font-weight: 600; }
    .foot { background: #f8fafc; border-top: 1px solid #e2e8f0; padding: 12px 30px; display: flex; justify-content: space-between; font-size: 10px; color: #64748b; }
    @media print { body { background: #fff; padding: 0; } .sheet { box-shadow: none; border: none; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="banner">
      <div class="brand">
        <h1>ALPHA ENERGY LIMITED</h1>
        <p>Multi-Station Forecourt Petroleum &amp; Fleet Credit Supply</p>
        <p>Station: ${escHtml(sale.stationName)} · Pump: ${escHtml(sale.pumpName)}</p>
      </div>
      <div class="inv-meta">
        <div class="inv-badge">CREDIT FUEL INVOICE</div>
        <div class="inv-num">${escHtml(invoiceNo)}</div>
        <div class="inv-date">Dispatch Date: ${escHtml(issuedStr)}</div>
      </div>
    </div>

    <div class="body">
      <div class="grid2">
        <div class="box">
          <h4>Bill To · Credit Customer</h4>
          <div class="name">${escHtml(sale.displayCustomerName)}</div>
          <div class="kv">
            <div><strong>Phone:</strong> ${escHtml(sale.displayPhone)}</div>
            ${cust?.email ? `<div><strong>Email:</strong> ${escHtml(cust.email)}</div>` : ""}
            ${cust?.address ? `<div><strong>Address:</strong> ${escHtml(cust.address)}</div>` : ""}
            <div><strong>Status:</strong> ${sale.isRegisteredAccount ? "Registered Credit Account" : "POS Credit Dispatch"}</div>
            ${creditLimit > 0 ? `<div><strong>Credit Limit:</strong> ${escHtml(formatCurrency(creditLimit))}</div>` : ""}
          </div>
        </div>
        <div class="box">
          <h4>Forecourt Dispatch Telemetry</h4>
          <div class="kv">
            <div><strong>POS Receipt Ref:</strong> ${escHtml(sale.receiptNo)}</div>
            <div><strong>Station:</strong> ${escHtml(sale.stationName)}</div>
            <div><strong>Dispenser Nozzle:</strong> ${escHtml(sale.pumpName)}</div>
            <div><strong>Fuel Attendant:</strong> ${escHtml(sale.attendantName)}</div>
            <div><strong>Shift Session:</strong> ${sale.raw.pump_shift_id ? `#${sale.raw.pump_shift_id}` : "—"}</div>
            <div><strong>Settlement Mode:</strong> ON CREDIT</div>
          </div>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th style="width:8%">#</th>
            <th style="width:42%">Fuel Description</th>
            <th class="num" style="width:16%">Qty (Liters)</th>
            <th class="num" style="width:17%">Unit Rate</th>
            <th class="num" style="width:17%">Amount (KES)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>1</td>
            <td>
              <div class="item-name">${escHtml(sale.fuelName)} · Automotive Fuel</div>
              <div class="item-sub">Dispensed via ${escHtml(sale.pumpName)} at ${escHtml(sale.stationName)} · Ticket ${escHtml(sale.receiptNo)}</div>
            </td>
            <td class="num">${sale.litersSold.toFixed(2)} L</td>
            <td class="num">${escHtml(unitRateStr)}</td>
            <td class="num" style="font-weight:900">${escHtml(formatCurrency(sale.amountKes))}</td>
          </tr>
        </tbody>
      </table>

      <div class="summary-wrap">
        <div class="terms">
          <h5>Settlement &amp; Remittance Instructions</h5>
          <p>Goods supplied on approved credit terms. Please quote <strong>${escHtml(invoiceNo)}</strong> or customer account name when settling via <strong>M-Pesa, Bank EFT/RTGS, Cheque, or Office Cash</strong>.</p>
        </div>
        <div class="totals">
          <div class="tot-row"><span>Invoice Subtotal</span><span style="font-family:monospace;font-weight:700">${escHtml(formatCurrency(sale.amountKes))}</span></div>
          <div class="tot-row"><span>Tax / Statutory</span><span style="font-family:monospace">Included in pump rate</span></div>
          <div class="tot-row grand"><span>INVOICE TOTAL</span><span style="font-family:monospace">${escHtml(formatCurrency(sale.amountKes))}</span></div>
          ${sale.isRegisteredAccount ? `<div class="tot-row bal"><span>Account Total Balance Due</span><span style="font-family:monospace">${escHtml(formatCurrency(acctBal))}</span></div>` : ""}
        </div>
      </div>

      <div class="sigs">
        <div><div class="sig-line">Authorized Signature / Station Manager (${escHtml(sale.attendantName)})</div></div>
        <div><div class="sig-line">Received By / Driver Name, ID &amp; Vehicle Reg</div></div>
      </div>
    </div>

    <div class="foot">
      <span>Alpha Energy Credit Billing &amp; Forecourt Control</span>
      <span>Printed: ${escHtml(printedStr)}</span>
    </div>
  </div>
  <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 250); };</script>
</body>
</html>`)
  win.document.close()
}

export function CreditSaleInvoiceModal({
  sale,
  account,
  onReceivePayment,
  onOpenStatement,
  onClose,
}: {
  sale: EnrichedCreditSale
  account?: EnrichedCreditAccount | null
  onReceivePayment: (c: CreditCustomerRow) => void
  onOpenStatement: (c: CreditCustomerRow) => void
  onClose: () => void
}) {
  const invoiceNo = `INV-${sale.receiptNo}`
  const cust = sale.matchedCustomer || account?.customer || null
  const acctBal = account ? account.effectiveBalance : Number(cust?.outstanding_balance || 0)

  return (
    <UltraModalShell
      open
      onClose={onClose}
      maxWidth="max-w-2xl"
      gradient="linear-gradient(135deg, #071b45 0%, #5b21b6 55%, #059669 100%)"
      icon={<ReceiptText className="w-5 h-5 text-emerald-200" />}
      title={`Detailed Credit Fuel Invoice · ${invoiceNo}`}
      subtitle={`${sale.displayCustomerName} · ${sale.stationName} (${sale.pumpName}) · ${formatDateTime(sale.saleDateIso)}`}
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-[10px] font-black">
          CREDIT DISPATCH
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

          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Close
            </Button>
            <Button
              type="button"
              variant="aurora"
              size="sm"
              onClick={() => printDetailedCreditInvoice(sale, account)}
            >
              <Printer className="w-4 h-4" /> Print Detailed Invoice
            </Button>
          </div>
        </div>
      }
    >
      <div className="p-5 sm:p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-2xl bg-white border border-slate-200 space-y-1">
            <p className="text-[10px] font-black uppercase text-purple-600">Bill To · Customer Account</p>
            <p className="text-sm font-black text-slate-900">{sale.displayCustomerName}</p>
            <p className="text-slate-600 font-mono">Phone: {sale.displayPhone}</p>
            {cust?.address && <p className="text-slate-500">{cust.address}</p>}
            {cust && (
              <p className="text-[11px] font-bold text-rose-700 pt-1">
                Total Account Balance Due: <span className="font-mono">{formatCurrency(acctBal)}</span>
              </p>
            )}
          </div>

          <div className="p-3.5 rounded-2xl bg-white border border-slate-200 space-y-1">
            <p className="text-[10px] font-black uppercase text-blue-600">Forecourt Dispatch Telemetry</p>
            <p className="font-bold text-slate-900">{sale.stationName} · {sale.pumpName}</p>
            <p className="text-slate-600">Attendant: <span className="font-semibold text-slate-800">{sale.attendantName}</span></p>
            <p className="text-slate-600 font-mono">Receipt: {sale.receiptNo} {sale.raw.pump_shift_id ? `· Shift #${sale.raw.pump_shift_id}` : ""}</p>
            <p className="text-slate-500">{formatDateTime(sale.saleDateIso)}</p>
          </div>
        </div>

        {/* Itemized Line Table */}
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
                  <p className="font-black text-slate-900">{sale.fuelName}</p>
                  <p className="text-[10.5px] text-slate-500">Approved Credit Fuel Dispatch</p>
                </td>
                <td className="py-3.5 px-3.5 text-right font-mono font-bold text-cyan-700">
                  {sale.litersSold.toFixed(2)} L
                </td>
                <td className="py-3.5 px-3.5 text-right font-mono font-semibold text-slate-700">
                  {sale.exactRate > 0 ? `${formatExactPrice(sale.exactRate)}/L` : "—"}
                </td>
                <td className="py-3.5 px-3.5 text-right font-mono font-black text-purple-800 text-sm">
                  {formatCurrency(sale.amountKes)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="p-3.5 rounded-2xl bg-purple-50/70 border border-purple-200 text-xs text-purple-900 flex items-center justify-between">
          <span className="font-bold">Invoice Reference: <span className="font-mono">{invoiceNo}</span></span>
          <span className="font-black font-mono text-sm">Total Due: {formatCurrency(sale.amountKes)}</span>
        </div>
      </div>
    </UltraModalShell>
  )
}
