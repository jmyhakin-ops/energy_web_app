"use client"

import React, { useMemo, useState } from "react"
import {
  Activity,
  Building2,
  Calendar,
  CheckCircle2,
  Copy,
  Link2,
  Link2Off,
  Loader2,
  Receipt,
  ShieldCheck,
  Smartphone,
  Unlink,
} from "lucide-react"
import { UltraModalShell } from "@/components/ui/ultra-modal-shell"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { formatCurrency, formatDateTime, getErrorMessage } from "@/lib/utils"
import type {
  C2BSaleMeta,
  DailyC2BFlowPoint,
  EnrichedC2BTransaction,
  StationTillRollup,
} from "./c2b-intelligence"

// ==================== 1. LIVE C2B DAILY SETTLEMENT & UNLINKED FLOW CHART ====================

export function C2BFlowTrendChart({ data }: { data: DailyC2BFlowPoint[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const active = hoverIdx !== null ? data[hoverIdx] : data[data.length - 1] || null

  const maxKes = useMemo(
    () => Math.max(500, ...data.map((d) => d.totalKes)),
    [data]
  )

  return (
    <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_28px_rgba(15,40,95,0.06)] p-5 flex flex-col justify-between gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-600" />
            M-Pesa C2B Settlement Velocity (Linked vs Unlinked)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Hover any bar to inspect daily Safaricom Till callbacks reconciled against POS sales
          </p>
        </div>

        <div className="flex items-center gap-3 text-[11px] font-bold">
          <span className="inline-flex items-center gap-1.5 text-emerald-700">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Linked
          </span>
          <span className="inline-flex items-center gap-1.5 text-orange-600">
            <span className="w-2.5 h-2.5 rounded-sm bg-orange-500" /> Unlinked
          </span>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="h-44 rounded-2xl bg-slate-50 border border-dashed border-slate-200 flex items-center justify-center text-xs text-slate-400 font-medium">
          No C2B callbacks in the active window
        </div>
      ) : (
        <div className="space-y-3">
          {active && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-2xl bg-[#f5f9ff] border border-blue-100 text-xs">
              <div className="flex items-center gap-2">
                <Calendar className="w-3.5 h-3.5 text-blue-600" />
                <span className="font-black text-slate-800">{active.label}</span>
                <span className="text-[11px] text-slate-500 font-medium">
                  ({active.txCount} callbacks)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] font-bold">
                <span className="text-emerald-700">
                  Linked: {formatCurrency(active.linkedKes)} ({active.linkedCount})
                </span>
                <span className="text-orange-600">
                  Unlinked: {formatCurrency(active.unlinkedKes)} ({active.unlinkedCount})
                </span>
                <span className="text-slate-900">Total: {formatCurrency(active.totalKes)}</span>
              </div>
            </div>
          )}

          <div className="h-44 flex items-end gap-1.5 sm:gap-2 px-1 pt-2 border-b border-slate-100">
            {data.map((d, idx) => {
              const isHover = hoverIdx === idx
              const linkedH = d.linkedKes > 0 ? Math.max(6, (d.linkedKes / maxKes) * 140) : 0
              const unlinkedH = d.unlinkedKes > 0 ? Math.max(6, (d.unlinkedKes / maxKes) * 140) : 0
              return (
                <div
                  key={d.dateKey}
                  onMouseEnter={() => setHoverIdx(idx)}
                  onMouseLeave={() => setHoverIdx(null)}
                  className={`flex-1 min-w-0 flex flex-col items-center justify-end gap-1.5 cursor-pointer transition-opacity ${
                    hoverIdx !== null && !isHover ? "opacity-60" : "opacity-100"
                  }`}
                >
                  <div className="w-full flex flex-col items-center justify-end h-[142px]">
                    <div
                      className="w-full max-w-[26px] rounded-t-md bg-gradient-to-t from-orange-500 to-amber-400 transition-all duration-300"
                      style={{ height: `${unlinkedH}px` }}
                      title={`Unlinked: ${formatCurrency(d.unlinkedKes)}`}
                    />
                    <div
                      className={`w-full max-w-[26px] bg-gradient-to-t from-emerald-600 to-teal-400 transition-all duration-300 ${
                        unlinkedH === 0 ? "rounded-t-md" : ""
                      }`}
                      style={{ height: `${linkedH}px` }}
                      title={`Linked: ${formatCurrency(d.linkedKes)}`}
                    />
                  </div>
                  <span className="text-[9.5px] font-semibold text-slate-400 truncate max-w-full">
                    {d.label}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

// ==================== 2. STATION & M-PESA TILL BREAKDOWN CARD ====================

export function TillDistributionCard({
  rollups,
  totalKes,
  onSelectStation,
}: {
  rollups: StationTillRollup[]
  totalKes: number
  onSelectStation: (stationId: number | null) => void
}) {
  const safeTotal = Math.max(1, totalKes)
  return (
    <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_28px_rgba(15,40,95,0.06)] p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-blue-600" />
            Station Till &amp; Reconciliation Health
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Click any station till card to filter C2B callbacks
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black">
          {rollups.length} Tills Active
        </span>
      </div>

      <div className="space-y-2.5 max-h-[230px] overflow-y-auto pr-1">
        {rollups.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">No till traffic recorded</div>
        ) : (
          rollups.map((st) => {
            const sharePct = Math.round((st.totalKes / safeTotal) * 100)
            return (
              <button
                key={String(st.stationId ?? "none")}
                type="button"
                onClick={() => onSelectStation(st.stationId)}
                className="w-full text-left p-3 rounded-2xl bg-[#f8fbff] hover:bg-blue-50/70 border border-slate-200/75 hover:border-blue-300 transition space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                      <Smartphone className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-black text-slate-900 truncate">{st.stationName}</p>
                      <p className="text-[10px] text-slate-400 font-mono">
                        {st.tillNumber ? `Till ${st.tillNumber}` : "Till Unset"} · {st.txCount} callbacks
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-black font-mono text-slate-900">{formatCurrency(st.totalKes)}</p>
                    <p className="text-[10px] font-bold text-emerald-700">{st.linkedRatePct}% linked</p>
                  </div>
                </div>

                <div className="h-1.5 bg-slate-200/70 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-blue-600"
                    style={{ width: `${Math.max(4, sharePct)}%` }}
                  />
                </div>
              </button>
            )
          })
        )}
      </div>
    </div>
  )
}

// ==================== 3. C2B CALLBACK INSPECTOR & LINK-TO-SALE MODAL ====================

export function C2BInspectorModal({
  txn,
  candidateSales,
  onLinkToSale,
  onUnlink,
  onClose,
}: {
  txn: EnrichedC2BTransaction | null
  candidateSales: C2BSaleMeta[]
  onLinkToSale: (txn: EnrichedC2BTransaction, saleId: number) => Promise<void>
  onUnlink: (txn: EnrichedC2BTransaction) => Promise<void>
  onClose: () => void
}) {
  const [selectedSaleId, setSelectedSaleId] = useState<string>("")
  const [submitting, setSubmitting] = useState(false)

  if (!txn) return null

  const matchingAmountSales = candidateSales.filter(
    (s) => Math.abs(Number(s.total_amount ?? s.amount) - txn.amountKes) < 1
  )

  const handleLink = async (e: React.FormEvent) => {
    e.preventDefault()
    const saleIdNum = Number(selectedSaleId)
    if (!saleIdNum) {
      toast.error("Select a Sale", "Choose a POS sale record to link this M-Pesa callback")
      return
    }
    setSubmitting(true)
    try {
      await onLinkToSale(txn, saleIdNum)
      onClose()
    } catch (err) {
      toast.error("Link Failed", getErrorMessage(err, "Could not link callback"))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <UltraModalShell
      open
      onClose={onClose}
      maxWidth="max-w-xl"
      gradient={
        txn.isLinked
          ? "linear-gradient(135deg, #065f46 0%, #059669 55%, #071b45 100%)"
          : "linear-gradient(135deg, #9a3412 0%, #ea580c 55%, #071b45 100%)"
      }
      icon={<Receipt className="w-5 h-5 text-white" />}
      title={`C2B Callback · ${txn.receipt}`}
      subtitle={`${txn.customerName} · ${txn.stationName}${txn.tillNumber ? ` (Till ${txn.tillNumber})` : ""}`}
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-[10px] font-black">
          {txn.isLinked ? "LINKED TO SALE" : "UNLINKED FLOAT"}
        </span>
      }
      footer={
        <>
          <span className="text-[11px] text-slate-500 flex items-center gap-1.5 font-medium">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            Safaricom Daraja C2B Callback Audit (#{txn.id})
          </span>
          <div className="flex items-center gap-2">
            {txn.isLinked && (
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={async () => {
                  setSubmitting(true)
                  try {
                    await onUnlink(txn)
                    onClose()
                  } finally {
                    setSubmitting(false)
                  }
                }}
                className="rounded-xl border-rose-200 text-rose-700 hover:bg-rose-50"
              >
                <Unlink className="w-3.5 h-3.5" /> Unlink Sale
              </Button>
            )}
            <Button type="button" onClick={onClose} className="rounded-xl bg-slate-900 text-white hover:bg-slate-800">
              Close
            </Button>
          </div>
        </>
      }
    >
      <div className="p-5 sm:p-6 space-y-4">
        {/* Highlight Amount Box */}
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between ${
            txn.isLinked ? "bg-emerald-50 border-emerald-200" : "bg-orange-50 border-orange-200"
          }`}
        >
          <div>
            <p className="text-[10px] font-black uppercase text-slate-500">M-Pesa Paid Amount</p>
            <p className="text-2xl font-black font-mono text-slate-900 mt-0.5">
              {formatCurrency(txn.amountKes)}
            </p>
          </div>
          <div className="text-right">
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black ${
                txn.isLinked ? "bg-emerald-600 text-white" : "bg-orange-600 text-white"
              }`}
            >
              {txn.isLinked ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Link2Off className="w-3.5 h-3.5" />}
              {txn.isLinked ? "Reconciled" : "Pending Link"}
            </span>
            <p className="text-[10px] text-slate-500 mt-1">{txn.ageLabel}</p>
          </div>
        </div>

        {/* Metadata Table */}
        <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 text-xs">
          <div className="px-4 py-2.5 flex justify-between gap-3">
            <span className="text-slate-500">Customer Name</span>
            <span className="font-bold text-slate-900">{txn.customerName}</span>
          </div>
          <div className="px-4 py-2.5 flex justify-between gap-3 items-center">
            <span className="text-slate-500">Phone / MSISDN ID</span>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(txn.rawPhone)
                toast.success("Copied", "Phone / MSISDN token copied to clipboard")
              }}
              className="inline-flex items-center gap-1.5 font-mono font-bold text-blue-700 hover:underline"
              title={txn.rawPhone}
            >
              {txn.phoneDisplay} <Copy className="w-3 h-3" />
            </button>
          </div>
          <div className="px-4 py-2.5 flex justify-between gap-3">
            <span className="text-slate-500">Station &amp; Till</span>
            <span className="font-bold text-slate-800">
              {txn.stationName} {txn.tillNumber ? `(${txn.tillNumber})` : ""}
            </span>
          </div>
          <div className="px-4 py-2.5 flex justify-between gap-3">
            <span className="text-slate-500">Transaction Time</span>
            <span className="font-semibold text-slate-700">
              {txn.eventIso ? formatDateTime(txn.eventIso) : "—"}
            </span>
          </div>
          <div className="px-4 py-2.5 flex justify-between gap-3">
            <span className="text-slate-500">Linked Sale Ticket</span>
            <span className="font-mono font-bold text-emerald-700">
              {txn.isLinked
                ? `${txn.linkedSaleReceipt}${txn.linkedByName ? ` · by ${txn.linkedByName}` : ""}`
                : "Not linked yet"}
            </span>
          </div>
        </div>

        {/* Link Form when Unlinked */}
        {!txn.isLinked && (
          <form onSubmit={handleLink} className="p-4 rounded-2xl bg-white border border-orange-200 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                <Link2 className="w-4 h-4 text-orange-600" />
                Link Callback to POS Sale
              </p>
              {matchingAmountSales.length > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                  {matchingAmountSales.length} exact KES {txn.amountKes.toLocaleString()} match
                </span>
              )}
            </div>
            <select
              value={selectedSaleId}
              onChange={(e) => setSelectedSaleId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold outline-none focus:border-blue-500"
              required
            >
              <option value="">Select recent POS sale receipt...</option>
              {candidateSales.slice(0, 60).map((s) => (
                <option key={s.sale_id} value={s.sale_id}>
                  {s.sale_id_no} · {formatCurrency(Number(s.total_amount ?? s.amount))} ·{" "}
                  {Number(s.liters_sold || 0).toFixed(1)}L ({formatDateTime(s.created_at)})
                </option>
              ))}
            </select>
            <Button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
              Confirm Reconcile &amp; Link Sale
            </Button>
          </form>
        )}
      </div>
    </UltraModalShell>
  )
}
