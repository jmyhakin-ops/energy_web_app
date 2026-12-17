"use client"

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react"
import Link from "next/link"
import {
  Smartphone,
  Send,
  CheckCircle,
  Clock,
  RefreshCw,
  Search,
  TrendingUp,
  Receipt,
  Loader2,
  XCircle,
  ShieldCheck,
  Sparkles,
  Download,
  FileSpreadsheet,
  Printer,
  Copy,
  BarChart3,
  Radio,
  Building2,
  AlertCircle,
  Zap,
  ArrowUpRight,
} from "lucide-react"
import {
  BarChart,
  Bar,
  PieChart as RechartsPie,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { UltraHeroCard } from "@/components/ui/ultra-hero-card"
import { toast } from "@/components/ui/toast"
import { formatCurrency, formatDateTime, getErrorMessage } from "@/lib/utils"
import { supabase, isSupabaseConfigured, getActiveDbSchema } from "@/lib/supabase"
import { c2bHostClient, nairobiDateDaysAgo } from "@/components/c2b-payments/c2b-intelligence"
import { printCreditThermalReceipt } from "@/lib/credit-receipt-print"

interface MpesaTransaction {
  id: string
  checkout_request_id: string
  merchant_request_id?: string | null
  phone: string | null
  amount: number
  account_ref?: string | null
  status: string
  mpesa_receipt?: string | null
  mpesa_receipt_number?: string | null
  result_desc?: string | null
  station_id?: number | null
  created_at: string
  completed_at?: string | null
}

interface C2BRecentRow {
  id: number
  mpesa_receipt: string
  phone: string | null
  amount: number
  customer_name: string | null
  is_linked: boolean
  transaction_time: string | null
}

interface StationRow {
  station_id: number
  station_name: string
  station_code: string
  mpesa_till_number?: string | null
  is_active: boolean
}

type PaymentState = "idle" | "sending" | "waiting" | "success" | "failed"

function normalizeKenyanPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "")
  if (digits.startsWith("254") && digits.length >= 12) return digits.slice(0, 12)
  if (digits.startsWith("0") && digits.length >= 10) return ("254" + digits.slice(1)).slice(0, 12)
  if ((digits.startsWith("7") || digits.startsWith("1")) && digits.length >= 9) {
    return ("254" + digits).slice(0, 12)
  }
  return digits
}

function isValidKenyanPhoneNormalized(normalized: string): boolean {
  return /^254(7\d{8}|1[01]\d{7})$/.test(normalized)
}

function isCompletedStatus(status: string | null | undefined): boolean {
  const s = (status || "").toLowerCase()
  return s === "completed" || s === "success"
}

function isPendingStatus(status: string | null | undefined): boolean {
  return (status || "").toLowerCase() === "pending"
}

function getReceipt(tx: MpesaTransaction): string | null {
  return tx.mpesa_receipt_number || tx.mpesa_receipt || null
}

// ==================== 1. INTERACTIVE SAFARICOM STK PUSH TERMINAL ====================

function UltraStkPushTerminal({
  stations,
  onSuccess,
}: {
  stations: StationRow[]
  onSuccess: () => void
}) {
  const [phoneInput, setPhoneInput] = useState("")
  const [amount, setAmount] = useState("")
  const [accountRef, setAccountRef] = useState("")
  const [stationId, setStationId] = useState<number>(stations[0]?.station_id || 1)
  const [paymentState, setPaymentState] = useState<PaymentState>("idle")
  const [checkoutRequestId, setCheckoutRequestId] = useState("")
  const [mpesaReceipt, setMpesaReceipt] = useState("")
  const [errorReason, setErrorReason] = useState("")
  const [pollingCount, setPollingCount] = useState(0)

  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const activeRunRef = useRef(0)

  useEffect(() => {
    if (stations.length > 0 && !stations.some((s) => s.station_id === stationId)) {
      setStationId(stations[0].station_id)
    }
  }, [stations, stationId])

  useEffect(() => {
    return () => {
      activeRunRef.current += 1
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current)
    }
  }, [])

  const normalizedPhone = normalizeKenyanPhone(phoneInput)
  const phoneIsValid = isValidKenyanPhoneNormalized(normalizedPhone)

  const checkStatusOnce = useCallback(
    async (checkoutId: string): Promise<"completed" | "failed" | "pending"> => {
      const activeSchema = getActiveDbSchema()
      const response = await fetch(
        `/api/mpesa?checkoutRequestId=${encodeURIComponent(checkoutId)}&schema=${encodeURIComponent(activeSchema)}`,
        { headers: { "x-db-schema": activeSchema } }
      )
      const data = await response.json()
      if (data.status === "completed") {
        setMpesaReceipt(data.mpesaReceiptNumber || "DARAJA-CONFIRMED")
        setPaymentState("success")
        toast.success(
          "Payment Confirmed!",
          data.mpesaReceiptNumber ? `Receipt: ${data.mpesaReceiptNumber}` : "Confirmed by Safaricom"
        )
        onSuccess()
        return "completed"
      }
      if (data.status === "failed") {
        const msg = data.resultDesc || "Transaction declined or cancelled by customer"
        setErrorReason(msg)
        setPaymentState("failed")
        toast.error("Payment Not Completed", msg)
        onSuccess()
        return "failed"
      }
      return "pending"
    },
    [onSuccess]
  )

  const startPolling = (checkoutId: string, runToken: number) => {
    let attempts = 0
    const maxAttempts = 24

    const poll = async () => {
      if (activeRunRef.current !== runToken) return
      if (attempts >= maxAttempts) {
        setErrorReason("Awaiting Safaricom callback timeout (120s). Check transaction status in ledger.")
        setPaymentState("failed")
        toast.info("Polling Timeout", "You can still verify status in the ledger below.")
        return
      }
      attempts += 1
      setPollingCount(attempts)
      try {
        const state = await checkStatusOnce(checkoutId)
        if (activeRunRef.current !== runToken) return
        if (state === "pending") {
          pollTimerRef.current = setTimeout(poll, 4000)
        }
      } catch {
        if (activeRunRef.current === runToken) {
          pollTimerRef.current = setTimeout(poll, 4000)
        }
      }
    }

    pollTimerRef.current = setTimeout(poll, 3500)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!phoneIsValid) {
      toast.error("Invalid Phone Number", "Enter a valid Kenyan Safaricom/Airtel number (e.g. 0720316175 or 0116643272)")
      return
    }
    const amtNum = Math.floor(Number(amount))
    if (!Number.isFinite(amtNum) || amtNum < 1) {
      toast.error("Invalid Amount", "Amount must be at least KES 1")
      return
    }

    const runToken = activeRunRef.current + 1
    activeRunRef.current = runToken
    if (pollTimerRef.current) clearTimeout(pollTimerRef.current)

    setPaymentState("sending")
    setErrorReason("")
    setMpesaReceipt("")
    setPollingCount(0)

    try {
      const activeSchema = getActiveDbSchema()
      const response = await fetch("/api/mpesa", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-db-schema": activeSchema,
        },
        body: JSON.stringify({
          phone: normalizedPhone,
          amount: amtNum,
          station_id: stationId,
          schema: activeSchema,
          account: accountRef.trim() || `WEB-${Date.now().toString().slice(-6)}`,
          description: "AlphaEnergy Station Fuel Payment",
        }),
      })
      const data = await response.json()

      if (activeRunRef.current !== runToken) return

      if (data.success && data.checkoutRequestId) {
        setCheckoutRequestId(data.checkoutRequestId)
        setPaymentState("waiting")
        toast.success("STK Push Sent!", `Prompt delivered to +${normalizedPhone}`)
        onSuccess()
        startPolling(data.checkoutRequestId, runToken)
      } else {
        const err = data.message || "Safaricom gateway rejected STK request"
        setErrorReason(err)
        setPaymentState("failed")
        toast.error("STK Push Failed", err)
      }
    } catch (err: unknown) {
      if (activeRunRef.current !== runToken) return
      const msg = getErrorMessage(err, "Network error reaching M-Pesa gateway")
      setErrorReason(msg)
      setPaymentState("failed")
      toast.error("Network Error", msg)
    }
  }

  const handleReset = () => {
    activeRunRef.current += 1
    if (pollTimerRef.current) clearTimeout(pollTimerRef.current)
    setPaymentState("idle")
    setCheckoutRequestId("")
    setMpesaReceipt("")
    setErrorReason("")
    setPollingCount(0)
  }

  return (
    <Card className="rounded-[24px] border-white bg-white/95 shadow-[0_14px_40px_rgba(7,20,38,0.09)] overflow-hidden">
      <div
        className="p-5 text-white relative overflow-hidden"
        style={{ background: "linear-gradient(135deg, #071426 0%, #0d2240 52%, #047857 100%)" }}
      >
        <div className="flex items-center justify-between gap-2 relative z-10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
              <Smartphone className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <h2 className="font-black text-base tracking-tight">Safaricom STK Push Terminal</h2>
              <p className="text-[11px] text-emerald-200/90 font-medium">Instant SIM Toolkit Prompt via Edge Gateway</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-[10px] font-black text-emerald-300">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Daraja Live
          </span>
        </div>
      </div>

      <CardContent className="p-5 sm:p-6">
        {paymentState === "idle" && (
          <form onSubmit={handleSubmit} className="space-y-4">
            {stations.length > 0 && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Station Attribution</label>
                <select
                  value={stationId}
                  onChange={(e) => setStationId(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-bold text-slate-800 outline-none focus:bg-white focus:border-emerald-500"
                >
                  {stations.map((st) => (
                    <option key={st.station_id} value={st.station_id}>
                      {st.station_code} · {st.station_name}
                      {st.mpesa_till_number ? ` (Till ${st.mpesa_till_number})` : ""}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-slate-700">Customer Mobile Number *</label>
                {phoneInput.trim().length > 0 && (
                  <span
                    className={`text-[10.5px] font-mono font-bold px-2 py-0.5 rounded-full ${
                      phoneIsValid
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : "bg-amber-50 text-amber-700 border border-amber-200"
                    }`}
                  >
                    {phoneIsValid ? `✓ +${normalizedPhone}` : "Format: 07XX / 011X / 254..."}
                  </span>
                )}
              </div>
              <input
                type="tel"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="0720316175, 0116643272, or +254..."
                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-[#f8fbff] focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none font-mono text-sm font-bold text-slate-900"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Amount (KES) *</label>
                <input
                  type="number"
                  min="1"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  onWheel={(e) => e.currentTarget.blur()}
                  placeholder="e.g., 500"
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-[#f8fbff] focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none font-mono text-base font-black text-slate-900"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Account / Vehicle Ref</label>
                <input
                  type="text"
                  value={accountRef}
                  onChange={(e) => setAccountRef(e.target.value)}
                  placeholder="Optional (e.g. KDG 123A)"
                  maxLength={24}
                  className="w-full px-3.5 py-3 rounded-xl border border-slate-200 bg-[#f8fbff] focus:bg-white focus:border-emerald-500 outline-none text-xs font-semibold text-slate-900"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[1, 100, 500, 1000, 2000, 5000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setAmount(String(amt))}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                    amount === String(amt)
                      ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                      : "bg-[#f4f7fc] text-slate-700 border-slate-200 hover:border-emerald-300"
                  }`}
                >
                  {formatCurrency(amt)}
                </button>
              ))}
            </div>

            <Button
              type="submit"
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#071426] via-emerald-700 to-emerald-600 hover:opacity-95 text-white font-black text-sm shadow-lg"
            >
              <Send className="w-4 h-4 mr-1.5" /> Send M-Pesa STK Prompt
            </Button>
          </form>
        )}

        {paymentState === "sending" && (
          <div className="text-center py-10 space-y-3">
            <Loader2 className="w-12 h-12 text-emerald-600 animate-spin mx-auto" />
            <p className="font-black text-slate-900 text-base">Connecting to Safaricom Daraja...</p>
            <p className="text-xs text-slate-500">Dispatching encrypted prompt to +{normalizedPhone}</p>
          </div>
        )}

        {paymentState === "waiting" && (
          <div className="text-center py-6 space-y-4">
            <div className="w-16 h-16 border-4 border-emerald-100 border-t-emerald-600 rounded-full animate-spin mx-auto" />
            <div>
              <p className="font-black text-lg text-slate-900">Awaiting Customer PIN...</p>
              <p className="text-xs text-slate-500 mt-0.5">
                Live Safaricom status check ({pollingCount}/24)
              </p>
            </div>
            <div className="p-3.5 rounded-2xl bg-[#f8fbff] border border-slate-200 text-xs space-y-1 text-left">
              <div className="flex justify-between">
                <span className="text-slate-500">Phone:</span>
                <span className="font-mono font-bold text-slate-900">+{normalizedPhone}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Amount:</span>
                <span className="font-mono font-black text-emerald-700">{formatCurrency(Number(amount))}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 shrink-0">Checkout ID:</span>
                <span className="font-mono text-[10.5px] text-slate-700 truncate">{checkoutRequestId}</span>
              </div>
            </div>
            <div className="flex items-center justify-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => checkStatusOnce(checkoutRequestId)}
                className="rounded-xl text-xs font-bold border-emerald-200 text-emerald-700"
              >
                <Zap className="w-3.5 h-3.5 mr-1" /> Check Now
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={handleReset} className="rounded-xl text-xs">
                Cancel Wait
              </Button>
            </div>
          </div>
        )}

        {paymentState === "success" && (
          <div className="text-center py-7 space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
              <CheckCircle className="w-9 h-9" />
            </div>
            <h3 className="text-xl font-black text-slate-900">M-Pesa Payment Confirmed!</h3>
            <p className="text-2xl font-black font-mono text-emerald-600">{formatCurrency(Number(amount))}</p>
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-900 text-emerald-300 font-mono text-xs font-bold">
              <span>Receipt: {mpesaReceipt}</span>
            </div>
            <div className="pt-2">
              <Button onClick={handleReset} className="rounded-xl bg-[#071426] text-white text-xs font-black">
                <Send className="w-3.5 h-3.5 mr-1" /> Send Another STK Push
              </Button>
            </div>
          </div>
        )}

        {paymentState === "failed" && (
          <div className="text-center py-7 space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <XCircle className="w-9 h-9" />
            </div>
            <h3 className="text-lg font-black text-slate-900">STK Request Did Not Complete</h3>
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800 flex items-start gap-2 text-left">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{errorReason || "Transaction was cancelled or timed out."}</span>
            </div>
            <div className="flex items-center justify-center gap-2 pt-1">
              {checkoutRequestId && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => checkStatusOnce(checkoutRequestId)}
                  className="rounded-xl text-xs font-bold"
                >
                  <RefreshCw className="w-3.5 h-3.5 mr-1" /> Re-Query Status
                </Button>
              )}
              <Button onClick={handleReset} variant="outline" size="sm" className="rounded-xl text-xs font-bold">
                Try New Request
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

// ==================== 2. MAIN M-PESA COMMAND CENTER ====================

export default function MpesaPage() {
  const [transactions, setTransactions] = useState<MpesaTransaction[]>([])
  const [c2bRecent, setC2bRecent] = useState<C2BRecentRow[]>([])
  const [stations, setStations] = useState<StationRow[]>([])
  const [loading, setLoading] = useState(true)

  const [checkId, setCheckId] = useState("")
  const [checkLoading, setCheckLoading] = useState(false)
  const [checkResult, setCheckResult] = useState<{ status: string; desc: string; receipt?: string | null } | null>(null)
  const [verifyingId, setVerifyingId] = useState<string | null>(null)

  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState<"all" | "completed" | "pending" | "failed">("all")
  const [ledgerTab, setLedgerTab] = useState<"stk" | "c2b">("stk")

  const fetchAllData = useCallback(async () => {
    setLoading(true)
    try {
      const todayIso = `${nairobiDateDaysAgo(0)}T00:00:00+03:00`
      const isIsolatedTenant = getActiveDbSchema() !== "public"

      const [edgeTxRes, primaryTxRes, stationsRes, c2bTodayRes] = await Promise.all([
        isIsolatedTenant
          ? Promise.resolve({ data: [] as MpesaTransaction[] })
          : c2bHostClient.from("mpesa_transactions").select("*").order("created_at", { ascending: false }).limit(250),
        isSupabaseConfigured() && supabase
          ? supabase.from("mpesa_transactions").select("*").order("created_at", { ascending: false }).limit(250)
          : Promise.resolve({ data: [] as MpesaTransaction[] }),
        isSupabaseConfigured() && supabase
          ? supabase
              .from("stations")
              .select("station_id, station_name, station_code, mpesa_till_number, is_active")
              .eq("is_active", true)
              .order("station_name")
          : Promise.resolve({ data: [] as StationRow[] }),
        isIsolatedTenant
          ? isSupabaseConfigured() && supabase
            ? supabase
                .from("c2b_transactions")
                .select("id, mpesa_receipt, phone, amount, customer_name, is_linked, transaction_time")
                .gte("transaction_time", todayIso)
                .order("transaction_time", { ascending: false })
                .limit(200)
            : Promise.resolve({ data: [] as C2BRecentRow[] })
          : c2bHostClient
              .from("c2b_transactions")
              .select("id, mpesa_receipt, phone, amount, customer_name, is_linked, transaction_time")
              .gte("transaction_time", todayIso)
              .order("transaction_time", { ascending: false })
              .limit(200),
      ])

      // Merge edge host + primary DB rows seamlessly, preferring records that already resolved or have receipt numbers
      const mergedMap = new Map<string, MpesaTransaction>()
      const pushRow = (row: MpesaTransaction) => {
        const key = row.checkout_request_id || row.id
        const existing = mergedMap.get(key)
        if (!existing) {
          mergedMap.set(key, row)
          return
        }
        const existingResolved = !isPendingStatus(existing.status)
        const nextResolved = !isPendingStatus(row.status)
        if ((!existingResolved && nextResolved) || (!getReceipt(existing) && getReceipt(row))) {
          mergedMap.set(key, { ...existing, ...row })
        }
      }
      ;((edgeTxRes.data || []) as MpesaTransaction[]).forEach(pushRow)
      ;((primaryTxRes.data || []) as MpesaTransaction[]).forEach(pushRow)

      const merged = Array.from(mergedMap.values()).sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      )

      setTransactions(merged)
      setStations((stationsRes.data || []) as StationRow[])
      setC2bRecent((c2bTodayRes.data || []) as C2BRecentRow[])
    } catch (error) {
      console.error("Failed loading M-Pesa dashboard:", error)
      toast.error("Load Error", getErrorMessage(error, "Could not load M-Pesa telemetry"))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchAllData()
  }, [fetchAllData])

  const handleCheckStatus = async (targetId?: string) => {
    const idToQuery = (targetId ?? checkId).trim()
    if (!idToQuery) {
      toast.error("Checkout ID Required", "Enter a Safaricom CheckoutRequestID")
      return
    }
    if (targetId) {
      setCheckId(targetId)
      setVerifyingId(targetId)
    } else {
      setCheckLoading(true)
    }

    try {
      const activeSchema = getActiveDbSchema()
      const response = await fetch(
        `/api/mpesa?checkoutRequestId=${encodeURIComponent(idToQuery)}&schema=${encodeURIComponent(activeSchema)}`,
        { headers: { "x-db-schema": activeSchema } }
      )
      const data = await response.json()
      setCheckResult({
        status: data.status || "pending",
        desc: data.resultDesc || data.message || "Checked via Daraja gateway",
        receipt: data.mpesaReceiptNumber || null,
      })
      if (data.status === "completed") {
        toast.success(
          "Payment Completed",
          data.mpesaReceiptNumber ? `Receipt: ${data.mpesaReceiptNumber}` : "Confirmed by Safaricom"
        )
        fetchAllData()
      } else if (data.status === "pending") {
        toast.info("Still Pending", data.resultDesc || "Awaiting customer PIN / callback")
      } else {
        toast.error("Failed / Cancelled", data.resultDesc || "Transaction declined")
        fetchAllData()
      }
    } catch {
      toast.error("Query Error", "Could not verify status with Daraja")
    } finally {
      setCheckLoading(false)
      setVerifyingId(null)
    }
  }

  const stats = useMemo(() => {
    const completed = transactions.filter((t) => isCompletedStatus(t.status))
    const pending = transactions.filter((t) => isPendingStatus(t.status))
    const failed = transactions.filter((t) => !isCompletedStatus(t.status) && !isPendingStatus(t.status))

    const stkRevenue = completed.reduce((s, t) => s + Number(t.amount || 0), 0)
    const c2bTodayRevenue = c2bRecent.reduce((s, c) => s + Number(c.amount || 0), 0)
    const rate = transactions.length > 0 ? ((completed.length / transactions.length) * 100).toFixed(1) : "0.0"

    return {
      stkRevenue,
      completedCount: completed.length,
      pendingCount: pending.length,
      failedCount: failed.length,
      totalCount: transactions.length,
      successRate: rate,
      c2bTodayRevenue,
      c2bTodayCount: c2bRecent.length,
    }
  }, [transactions, c2bRecent])

  const statusSplitData = useMemo(
    () =>
      [
        { name: "Completed", value: stats.completedCount, color: "#10B981" },
        { name: "Pending", value: stats.pendingCount, color: "#F59E0B" },
        { name: "Failed/Cancel", value: stats.failedCount, color: "#E11D48" },
      ].filter((x) => x.value > 0),
    [stats]
  )

  const recentVolumeChart = useMemo(() => {
    const dayMap = new Map<string, { day: string; completed: number; pending: number }>()
    transactions.slice(0, 100).forEach((t) => {
      const d = t.created_at ? t.created_at.slice(0, 10) : "Unknown"
      const cur = dayMap.get(d) || { day: d.slice(5), completed: 0, pending: 0 }
      if (isCompletedStatus(t.status)) cur.completed += Number(t.amount || 0)
      else if (isPendingStatus(t.status)) cur.pending += Number(t.amount || 0)
      dayMap.set(d, cur)
    })
    return Array.from(dayMap.values()).reverse().slice(-10)
  }, [transactions])

  const stationMap = useMemo(() => {
    const m = new Map<number, string>()
    stations.forEach((s) => m.set(s.station_id, s.station_name))
    return m
  }, [stations])

  const filteredTx = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return transactions.filter((t) => {
      if (statusFilter === "completed" && !isCompletedStatus(t.status)) return false
      if (statusFilter === "pending" && !isPendingStatus(t.status)) return false
      if (statusFilter === "failed" && (isCompletedStatus(t.status) || isPendingStatus(t.status))) return false
      if (q) {
        const rcpt = getReceipt(t) || ""
        const hay = `${t.phone || ""} ${rcpt} ${t.checkout_request_id} ${t.amount} ${t.result_desc || ""}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [transactions, statusFilter, searchQuery])

  const exportCsv = () => {
    if (filteredTx.length === 0) {
      toast.info("Nothing to Export", "No transactions match filter")
      return
    }
    const headers = ["Created_At", "Phone", "Amount_KES", "Status", "Mpesa_Receipt", "Checkout_Request_ID", "Result_Desc"]
    const lines = [
      headers.join(","),
      ...filteredTx.map((t) =>
        [
          `"${t.created_at}"`,
          `"${t.phone || ""}"`,
          Number(t.amount || 0),
          `"${t.status}"`,
          `"${getReceipt(t) || ""}"`,
          `"${t.checkout_request_id}"`,
          `"${(t.result_desc || "").replace(/"/g, "'")}"`,
        ].join(",")
      ),
    ]
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `AlphaEnergy_MPesa_STK_${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success("CSV Exported", `${filteredTx.length} transactions exported`)
  }

  const exportExcel = () => {
    if (filteredTx.length === 0) {
      toast.info("Nothing to Export", "No transactions match filter")
      return
    }
    let html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
      body{font-family:'Segoe UI',sans-serif}
      .hdr{background:linear-gradient(135deg,#071426,#059669);color:#fff;padding:16px;text-align:center}
      table{width:100%;border-collapse:collapse;margin-top:10px}
      th{background:#0f172a;color:#fff;padding:9px;text-align:left;font-size:11px}
      td{padding:8px;border-bottom:1px solid #e2e8f0;font-size:12px}
    </style></head><body>
    <div class="hdr"><h1>ALPHA ENERGY · M-PESA STK LEDGER</h1><p>Generated ${new Date().toLocaleString()}</p></div>
    <table><thead><tr><th>Time</th><th>Phone</th><th>Amount</th><th>Status</th><th>Receipt</th><th>Checkout ID</th></tr></thead><tbody>`
    filteredTx.forEach((t) => {
      html += `<tr><td>${formatDateTime(t.created_at)}</td><td>${t.phone || "—"}</td><td><b>${formatCurrency(t.amount)}</b></td><td>${t.status}</td><td><b>${getReceipt(t) || "—"}</b></td><td>${t.checkout_request_id}</td></tr>`
    })
    html += `</tbody></table></body></html>`
    const blob = new Blob([html], { type: "application/vnd.ms-excel" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `AlphaEnergy_MPesa_STK_${new Date().toISOString().slice(0, 10)}.xls`
    a.click()
    URL.revokeObjectURL(url)
    toast.success("Excel Exported", `${filteredTx.length} transactions exported`)
  }

  return (
    <DashboardLayout>
      <div className="space-y-5">
        {/* 1. FLOATING PEARL-AURORA HEADER */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[26px] border border-white shadow-[0_10px_36px_rgba(15,40,95,0.08)] p-5 space-y-4 no-print">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className="w-12 h-12 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-lg"
                style={{ background: "linear-gradient(135deg, #071426 0%, #059669 55%, #10b981 100%)" }}
              >
                <Smartphone className="w-6 h-6 text-emerald-300" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight truncate">
                    M-Pesa STK Push &amp; Digital Collections Center
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10.5px] font-black">
                    <Sparkles className="w-3 h-3" /> Daraja Edge Authenticated · Live C2B Sync
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Trigger Safaricom STK prompts, verify CheckoutRequestID receipts in real time, and monitor live till hits
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/dashboard/c2b-payments"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold transition"
              >
                Live C2B Feed <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                href="/dashboard/settings?tab=c2b"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold transition"
              >
                <Radio className="w-3.5 h-3.5" /> Daraja &amp; C2B Setup
              </Link>
              <Link
                href="/dashboard/mpesa-report"
                className="px-3 py-1.5 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold transition"
              >
                M-Pesa Report
              </Link>
              <Link
                href="/dashboard/mpesa-statement"
                className="px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition"
              >
                Statement
              </Link>
              <Button
                variant="outline"
                size="sm"
                onClick={exportExcel}
                className="rounded-full text-xs font-bold border-emerald-200 text-emerald-700 hover:bg-emerald-50"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 mr-1" /> Excel
              </Button>
              <Button variant="outline" size="sm" onClick={exportCsv} className="rounded-full text-xs font-bold">
                <Download className="w-3.5 h-3.5 mr-1" /> CSV
              </Button>
              <Button variant="outline" size="sm" onClick={() => window.print()} className="rounded-full text-xs font-bold">
                <Printer className="w-3.5 h-3.5" />
              </Button>
              <Button variant="outline" size="sm" onClick={fetchAllData} className="rounded-full text-xs font-bold">
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              </Button>
            </div>
          </div>
        </div>

        {/* 2. 6-CARD LIVE TELEMETRY HERO STRIP */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
          <UltraHeroCard
            variant="emerald"
            icon={<CheckCircle className="w-4 h-4" />}
            label="STK Confirmed"
            value={formatCurrency(stats.stkRevenue)}
            badge={`${stats.completedCount} Paid`}
            sublabel="Completed / Verified STK"
            onClick={() => setStatusFilter("completed")}
            trendSeries={recentVolumeChart.map((d) => d.completed)}
          />
          <UltraHeroCard
            variant="cyan"
            icon={<Radio className="w-4 h-4" />}
            label="Today's Live C2B"
            value={formatCurrency(stats.c2bTodayRevenue)}
            badge={`${stats.c2bTodayCount} Hits`}
            sublabel="Live Safaricom till callbacks"
            onClick={() => setLedgerTab("c2b")}
            trendSeries={c2bRecent.slice(0, 15).map((c) => Number(c.amount || 0)).reverse()}
          />
          <UltraHeroCard
            variant="blue"
            icon={<Receipt className="w-4 h-4" />}
            label="STK Requests"
            value={stats.totalCount}
            badge="All Logs"
            sublabel="Merged Edge + Primary DB"
            onClick={() => setStatusFilter("all")}
          />
          <UltraHeroCard
            variant="purple"
            icon={<TrendingUp className="w-4 h-4" />}
            label="STK Success Rate"
            value={`${stats.successRate}%`}
            badge="Conversion"
            sublabel={`${stats.completedCount} / ${stats.totalCount} prompts`}
          />
          <UltraHeroCard
            variant="amber"
            icon={<Clock className="w-4 h-4" />}
            label="Pending Confirm"
            value={stats.pendingCount}
            badge="In Flight"
            sublabel="Click rows below to verify"
            onClick={() => setStatusFilter(statusFilter === "pending" ? "all" : "pending")}
          />
          <UltraHeroCard
            variant="rose"
            icon={<XCircle className="w-4 h-4" />}
            label="Cancelled / Failed"
            value={stats.failedCount}
            badge="Declined"
            sublabel="Timeout or user cancel"
            onClick={() => setStatusFilter(statusFilter === "failed" ? "all" : "failed")}
          />
        </div>

        {/* 3. STK TERMINAL + CHARTS & STATUS QUERY WORKSPACE */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 no-print">
          <div className="lg:col-span-5">
            <UltraStkPushTerminal stations={stations} onSuccess={fetchAllData} />
          </div>

          <div className="lg:col-span-7 space-y-5">
            {/* Dual Recharts Card */}
            <Card className="rounded-[24px] border-white bg-white/95 shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-emerald-600" />
                  STK Push Daily Flow &amp; Resolution Mix
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                  <div className="md:col-span-8 h-52">
                    {recentVolumeChart.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={recentVolumeChart}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis dataKey="day" tick={{ fontSize: 10.5, fill: "#475569" }} />
                          <YAxis
                            tick={{ fontSize: 10.5, fill: "#475569" }}
                            tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}K` : String(v))}
                          />
                          <Tooltip formatter={(v: unknown) => formatCurrency(Number(v || 0))} />
                          <Bar dataKey="completed" fill="#10B981" radius={[6, 6, 0, 0]} name="Completed" />
                          <Bar dataKey="pending" fill="#F59E0B" radius={[6, 6, 0, 0]} name="Pending" />
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="h-full flex items-center justify-center text-xs text-slate-400">
                        No STK daily volume recorded yet
                      </div>
                    )}
                  </div>
                  <div className="md:col-span-4 space-y-2">
                    <div className="h-32">
                      {statusSplitData.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <RechartsPie>
                            <Pie
                              data={statusSplitData}
                              dataKey="value"
                              cx="50%"
                              cy="50%"
                              innerRadius={30}
                              outerRadius={48}
                              paddingAngle={3}
                            >
                              {statusSplitData.map((entry, idx) => (
                                <Cell key={idx} fill={entry.color} />
                              ))}
                            </Pie>
                            <Tooltip formatter={(v: unknown) => `${v} tx`} />
                          </RechartsPie>
                        </ResponsiveContainer>
                      ) : null}
                    </div>
                    <div className="space-y-1 text-[11px]">
                      {statusSplitData.map((st) => (
                        <div key={st.name} className="flex items-center justify-between px-2 py-1 rounded-lg bg-[#f8fbff]">
                          <span className="flex items-center gap-1.5 font-bold text-slate-700">
                            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: st.color }} />
                            {st.name}
                          </span>
                          <span className="font-mono font-black text-slate-900">{st.value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Quick CheckoutRequestID Query Deck */}
            <Card className="rounded-[24px] border-white bg-white/95 shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-600" />
                  Live Daraja CheckoutRequestID Verification
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={checkId}
                    onChange={(e) => setCheckId(e.target.value)}
                    placeholder="Paste CheckoutRequestID (e.g. ws_CO_...) or click Verify on any row"
                    className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#f8fbff] font-mono text-xs font-semibold outline-none focus:bg-white focus:border-blue-500"
                  />
                  <Button
                    onClick={() => handleCheckStatus()}
                    loading={checkLoading}
                    className="rounded-xl bg-[#071426] hover:bg-blue-800 text-white text-xs font-black"
                  >
                    <Search className="w-3.5 h-3.5 mr-1" /> Query Daraja
                  </Button>
                </div>

                {checkResult && (
                  <div
                    className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                      checkResult.status === "completed"
                        ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                        : checkResult.status === "pending"
                        ? "bg-amber-50 border-amber-200 text-amber-800"
                        : "bg-rose-50 border-rose-200 text-rose-800"
                    }`}
                  >
                    <div>
                      <span className="font-black uppercase mr-2">[{checkResult.status}]</span>
                      <span className="font-semibold">{checkResult.desc}</span>
                    </div>
                    {checkResult.receipt && (
                      <span className="font-mono font-black px-2 py-0.5 rounded bg-white border border-emerald-300">
                        {checkResult.receipt}
                      </span>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        {/* 4. FILTER & DUAL LEDGER WORKSPACE (STK REQUESTS | LIVE C2B STREAM) */}
        <Card className="rounded-[24px] border-white bg-white/95 shadow-sm overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 space-y-3 no-print">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 bg-[#f4f7fc] p-1 rounded-full border border-slate-200">
                <button
                  type="button"
                  onClick={() => setLedgerTab("stk")}
                  className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold transition ${
                    ledgerTab === "stk" ? "bg-[#071426] text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" /> STK Push Logs ({filteredTx.length})
                </button>
                <button
                  type="button"
                  onClick={() => setLedgerTab("c2b")}
                  className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold transition ${
                    ledgerTab === "c2b" ? "bg-emerald-600 text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Radio className="w-3.5 h-3.5" /> Live C2B Till Today ({c2bRecent.length})
                </button>
              </div>

              {ledgerTab === "stk" && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: "all", label: `All (${transactions.length})` },
                      { id: "completed", label: `Paid (${stats.completedCount})` },
                      { id: "pending", label: `Pending (${stats.pendingCount})` },
                      { id: "failed", label: `Failed (${stats.failedCount})` },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setStatusFilter(st.id)}
                      className={`px-3 py-1 rounded-full text-xs font-bold transition ${
                        statusFilter === st.id
                          ? "bg-blue-600 text-white"
                          : "bg-[#f4f7fc] text-slate-600 hover:bg-blue-50"
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {ledgerTab === "stk" && (
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search phone number, M-Pesa receipt, CheckoutRequestID, or amount..."
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold outline-none focus:bg-white focus:border-emerald-500"
                />
              </div>
            )}
          </div>

          <CardContent className="p-0">
            {loading ? (
              <div className="py-14 flex items-center justify-center">
                <Loader2 className="w-8 h-8 text-emerald-600 animate-spin" />
              </div>
            ) : ledgerTab === "stk" ? (
              filteredTx.length === 0 ? (
                <div className="py-12 text-center text-slate-500 text-sm">No STK Push records found for filter</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[920px]">
                    <thead>
                      <tr className="bg-[#071426] text-white text-[11px] uppercase tracking-wider">
                        <th className="py-3 px-4 text-left">Timestamp</th>
                        <th className="py-3 px-4 text-left">Customer Phone</th>
                        <th className="py-3 px-4 text-left">Branch</th>
                        <th className="py-3 px-4 text-right">Amount</th>
                        <th className="py-3 px-4 text-center">Status</th>
                        <th className="py-3 px-4 text-left">Receipt &amp; Result</th>
                        <th className="py-3 px-4 text-left">Checkout ID</th>
                        <th className="py-3 px-4 text-right no-print">Verify</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {filteredTx.slice(0, 80).map((tx) => {
                        const completed = isCompletedStatus(tx.status)
                        const pending = isPendingStatus(tx.status)
                        const rcpt = getReceipt(tx)
                        return (
                          <tr key={tx.id || tx.checkout_request_id} className="hover:bg-slate-50/90 transition">
                            <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                              {formatDateTime(tx.created_at)}
                            </td>
                            <td className="py-3 px-4 font-mono font-bold text-slate-900">
                              {tx.phone ? `+${tx.phone.replace(/^\+/, "")}` : "—"}
                            </td>
                            <td className="py-3 px-4 text-slate-700 font-semibold">
                              <span className="inline-flex items-center gap-1">
                                <Building2 className="w-3 h-3 text-slate-400" />
                                {tx.station_id ? stationMap.get(tx.station_id) || `Stn ${tx.station_id}` : "Main"}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-black text-slate-900">
                              {formatCurrency(Number(tx.amount || 0))}
                            </td>
                            <td className="py-3 px-4 text-center">
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                  completed
                                    ? "bg-emerald-100 text-emerald-800"
                                    : pending
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-rose-100 text-rose-800"
                                }`}
                              >
                                {completed ? (
                                  <CheckCircle className="w-3 h-3" />
                                ) : pending ? (
                                  <Clock className="w-3 h-3" />
                                ) : (
                                  <XCircle className="w-3 h-3" />
                                )}
                                {completed ? "Completed" : pending ? "Pending" : tx.status}
                              </span>
                            </td>
                            <td className="py-3 px-4">
                              {rcpt ? (
                                <span className="font-mono font-black text-emerald-700">{rcpt}</span>
                              ) : (
                                <span className="text-slate-400 truncate block max-w-[190px]">
                                  {tx.result_desc || "Awaiting confirmation"}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard?.writeText(tx.checkout_request_id)
                                  toast.success("Copied", tx.checkout_request_id)
                                }}
                                className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 hover:text-blue-600"
                                title="Click to copy CheckoutRequestID"
                              >
                                <span className="truncate max-w-[130px]">{tx.checkout_request_id}</span>
                                <Copy className="w-3 h-3 shrink-0" />
                              </button>
                            </td>
                            <td className="py-3 px-4 text-right no-print">
                              <div className="inline-flex items-center gap-1.5 justify-end">
                                <button
                                  type="button"
                                  onClick={() => handleCheckStatus(tx.checkout_request_id)}
                                  disabled={verifyingId === tx.checkout_request_id}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[11px] transition disabled:opacity-50"
                                >
                                  {verifyingId === tx.checkout_request_id ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <RefreshCw className="w-3 h-3" />
                                  )}
                                  Verify
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const ok = printCreditThermalReceipt({
                                      receiptNo: rcpt || tx.checkout_request_id.slice(-10),
                                      saleDateIso: tx.completed_at || tx.created_at,
                                      stationName: tx.station_id ? stationMap.get(tx.station_id) || `Station #${tx.station_id}` : "Main Station",
                                      customerName: tx.account_ref || "M-Pesa Customer",
                                      customerPhone: tx.phone ? `+${tx.phone.replace(/^\+/, "")}` : "—",
                                      taxCategory: "fuel",
                                      pumpName: "M-Pesa STK Express",
                                      fuelName: "Forecourt Fuel Sale",
                                      litersSold: 1,
                                      unitLabel: "txn",
                                      qtyPrecision: 0,
                                      pricePerLiter: Number(tx.amount || 0),
                                      totalAmount: Number(tx.amount || 0),
                                      paymentMethod: "mpesa",
                                      mpesaCode: rcpt || tx.checkout_request_id,
                                      paidAmount: Number(tx.amount || 0),
                                      todayDebt: 0,
                                      previousDebt: 0,
                                      totalOutstandingDebt: 0,
                                      attendantName: "M-Pesa STK",
                                    })
                                    if (!ok) toast.error("Popup Blocked", "Allow popups to print thermal receipt")
                                  }}
                                  className="p-1.5 rounded-lg bg-slate-900 hover:bg-emerald-700 text-white transition"
                                  title="Quick Print 80mm Thermal Receipt (16% VAT Incl.)"
                                >
                                  <Printer className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )
            ) : c2bRecent.length === 0 ? (
              <div className="py-12 text-center text-slate-500 text-sm">
                No Safaricom C2B payments logged today yet
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px]">
                  <thead>
                    <tr className="bg-[#064e3b] text-white text-[11px] uppercase tracking-wider">
                      <th className="py-3 px-4 text-left">Time (EAT)</th>
                      <th className="py-3 px-4 text-left">M-Pesa Receipt</th>
                      <th className="py-3 px-4 text-left">Customer</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                      <th className="py-3 px-4 text-center">Reconciliation</th>
                      <th className="py-3 px-4 text-center no-print">Receipt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {c2bRecent.slice(0, 80).map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50 transition">
                        <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                          {c.transaction_time ? formatDateTime(c.transaction_time) : "—"}
                        </td>
                        <td className="py-3 px-4 font-mono font-black text-emerald-700">{c.mpesa_receipt}</td>
                        <td className="py-3 px-4 font-bold text-slate-900">{c.customer_name || "Customer"}</td>
                        <td className="py-3 px-4 text-right font-mono font-black text-slate-900">
                          {formatCurrency(Number(c.amount || 0))}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              c.is_linked ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {c.is_linked ? "Linked to Sale" : "Unlinked Till Receipt"}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center no-print">
                          <button
                            type="button"
                            onClick={() => {
                              const ok = printCreditThermalReceipt({
                                receiptNo: c.mpesa_receipt,
                                saleDateIso: c.transaction_time || new Date().toISOString(),
                                stationName: stations[0]?.station_name || "Main Station",
                                stationTill: stations[0]?.mpesa_till_number || null,
                                customerName: c.customer_name || "M-Pesa Customer",
                                customerPhone: c.phone || "—",
                                taxCategory: "fuel",
                                pumpName: "M-Pesa C2B Till",
                                fuelName: "M-Pesa Till Fuel Payment",
                                litersSold: 1,
                                unitLabel: "txn",
                                qtyPrecision: 0,
                                pricePerLiter: Number(c.amount || 0),
                                totalAmount: Number(c.amount || 0),
                                paymentMethod: "mpesa",
                                mpesaCode: c.mpesa_receipt,
                                paidAmount: Number(c.amount || 0),
                                todayDebt: 0,
                                previousDebt: 0,
                                totalOutstandingDebt: 0,
                                attendantName: "M-Pesa C2B",
                              })
                              if (!ok) toast.error("Popup Blocked", "Allow popups to print thermal receipt")
                            }}
                            className="p-1.5 rounded-lg bg-slate-900 hover:bg-emerald-700 text-white transition"
                            title="Print 80mm Thermal Receipt (16% VAT Incl.)"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  )
}
