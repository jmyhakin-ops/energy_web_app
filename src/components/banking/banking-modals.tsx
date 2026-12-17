"use client"

import React, { useEffect, useMemo, useState } from "react"
import {
  Banknote,
  Building2,
  CheckCircle2,
  Coins,
  Copy,
  Database,
  Landmark,
  ShieldCheck,
  User,
  AlertTriangle,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { UltraModalShell } from "@/components/ui/ultra-modal-shell"
import { toast } from "@/components/ui/toast"
import { formatCurrency } from "@/lib/utils"
import type {
  BankDepositRecord,
  CashDropRecord,
  CreateBankDepositInput,
  CreateCashDropInput,
} from "@/lib/cash-drops-banking"

export interface MinimalUserRef {
  user_id: number
  full_name: string
  username?: string | null
  role_id?: number
}

export interface MinimalStationRef {
  station_id: number
  station_name: string
  station_code?: string | null
}

export interface MinimalPumpShiftRef {
  pump_shift_id: number
  attendant_id: number
  station_id?: number | null
  pump_id?: number | null
  opening_time?: string
  pump?: { pump_name?: string | null } | null
}

export interface AttendantCashStanding {
  attendantId: number
  fullName: string
  stationId: number | null
  cashSoldToday: number
  droppedToday: number
  remainingInHand: number
  dropCountToday: number
}

const KENYA_BANKS = [
  "KCB Bank Kenya",
  "Equity Bank Kenya",
  "Co-operative Bank",
  "NCBA Bank",
  "Absa Bank Kenya",
  "Stanbic Bank",
  "I&M Bank",
  "Family Bank",
  "DTB Kenya",
  "Prime Bank",
]

interface RecordCashDropModalProps {
  open: boolean
  onClose: () => void
  stations: MinimalStationRef[]
  attendants: MinimalUserRef[]
  attendantStandings: AttendantCashStanding[]
  openShifts: MinimalPumpShiftRef[]
  defaultAttendantId?: number | null
  defaultStationId?: number | null
  currentUser?: { id?: number; fullName?: string; username?: string } | null
  onSave: (input: CreateCashDropInput) => Promise<void>
}

export function RecordCashDropModal({
  open,
  onClose,
  stations,
  attendants,
  attendantStandings,
  openShifts,
  defaultAttendantId,
  defaultStationId,
  currentUser,
  onSave,
}: RecordCashDropModalProps) {
  const [stationId, setStationId] = useState<number>(defaultStationId || stations[0]?.station_id || 1)
  const [attendantId, setAttendantId] = useState<number>(defaultAttendantId || attendants[0]?.user_id || 0)
  const [pumpShiftId, setPumpShiftId] = useState<number | "">("")
  const [cashSoldOverride, setCashSoldOverride] = useState<string>("")
  const [dropAmountText, setDropAmountText] = useState<string>("")
  const [receivedByName, setReceivedByName] = useState<string>("Station Office")
  const [notesBreakdown, setNotesBreakdown] = useState<string>("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    const firstAtt =
      defaultAttendantId ||
      attendantStandings[0]?.attendantId ||
      attendants[0]?.user_id ||
      0
    setAttendantId(firstAtt)
    setStationId(defaultStationId || attendantStandings[0]?.stationId || stations[0]?.station_id || 1)
    setReceivedByName(currentUser?.fullName || currentUser?.username || "Station Office")
    setDropAmountText("")
    setNotesBreakdown("")
    const matchingShift = openShifts.find((s) => s.attendant_id === firstAtt)
    setPumpShiftId(matchingShift?.pump_shift_id ?? "")
    const standing = attendantStandings.find((a) => a.attendantId === firstAtt)
    setCashSoldOverride(standing && standing.cashSoldToday > 0 ? String(standing.cashSoldToday) : "")
  }, [open, defaultAttendantId, defaultStationId, attendantStandings, attendants, stations, openShifts, currentUser])

  const selectedStanding = useMemo(
    () => attendantStandings.find((a) => a.attendantId === attendantId) || null,
    [attendantStandings, attendantId]
  )

  const cashSoldBase =
    cashSoldOverride.trim() !== ""
      ? Math.max(0, Number(cashSoldOverride) || 0)
      : selectedStanding?.cashSoldToday || 0
  const prevDropped = selectedStanding?.droppedToday || 0
  const cashAvailableBeforeDrop = Math.max(0, cashSoldBase - prevDropped)
  const dropAmount = Math.max(0, Number(dropAmountText) || 0)
  const remainingAfterDrop = Math.max(0, cashAvailableBeforeDrop - dropAmount)

  const handleAttendantChange = (nextId: number) => {
    setAttendantId(nextId)
    const standing = attendantStandings.find((a) => a.attendantId === nextId)
    if (standing?.stationId) setStationId(standing.stationId)
    setCashSoldOverride(standing && standing.cashSoldToday > 0 ? String(standing.cashSoldToday) : "")
    const matchingShift = openShifts.find((s) => s.attendant_id === nextId)
    setPumpShiftId(matchingShift?.pump_shift_id ?? "")
  }

  const applyLeavePreset = (leaveAmount: number) => {
    if (cashAvailableBeforeDrop <= leaveAmount) {
      setDropAmountText(cashAvailableBeforeDrop > 0 ? String(Number(cashAvailableBeforeDrop.toFixed(2))) : "")
      return
    }
    setDropAmountText(String(Number((cashAvailableBeforeDrop - leaveAmount).toFixed(2))))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!attendantId) {
      toast.error("Attendant Required", "Select the pump attendant handing in cash.")
      return
    }
    if (dropAmount <= 0) {
      toast.error("Invalid Drop Amount", "Enter a positive cash drop amount greater than 0.")
      return
    }
    setSaving(true)
    try {
      await onSave({
        stationId: stationId || null,
        pumpShiftId: pumpShiftId ? Number(pumpShiftId) : null,
        attendantId,
        receivedById: currentUser?.id ?? null,
        receivedByName: receivedByName.trim() || "Station Office",
        dropAmount,
        cashSalesAtDrop: cashSoldBase,
        remainingCashInHand: remainingAfterDrop,
        notesBreakdown: notesBreakdown.trim() || null,
        status: "confirmed",
      })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  const attendantShifts = openShifts.filter((s) => !attendantId || s.attendant_id === attendantId)

  return (
    <UltraModalShell
      open={open}
      onClose={onClose}
      maxWidth="max-w-2xl"
      gradient="linear-gradient(135deg, #071b45 0%, #0f766e 55%, #059669 100%)"
      icon={<Banknote className="w-5 h-5 text-emerald-200" />}
      title="Record Attendant Cash Drop"
      subtitle="Track individual cash drops handed to the office & remaining cash float kept at the pump"
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-[10px] font-black uppercase tracking-wider">
          INDIVIDUAL DROP
        </span>
      }
      footer={
        <>
          <p className="text-xs text-slate-500">
            Automatically deducts from attendant closing cash accountability at shift end.
          </p>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="cash-drop-form"
              disabled={saving || dropAmount <= 0}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
            >
              {saving ? "Saving Drop..." : `Confirm Cash Drop (${formatCurrency(dropAmount)})`}
            </Button>
          </div>
        </>
      }
    >
      <form id="cash-drop-form" onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
        {/* Live Attendant Cash Position Summary */}
        <div className="rounded-2xl bg-[#071b45] text-white p-4 grid grid-cols-3 gap-3 shadow-md">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-blue-200 font-bold">Cash Sales Total</p>
            <p className="text-base sm:text-lg font-black font-mono mt-0.5">{formatCurrency(cashSoldBase)}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-amber-200 font-bold">Earlier Drops Today</p>
            <p className="text-base sm:text-lg font-black font-mono text-amber-300 mt-0.5">
              − {formatCurrency(prevDropped)}
            </p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-emerald-200 font-bold">Cash In Hand Before Drop</p>
            <p className="text-base sm:text-lg font-black font-mono text-emerald-300 mt-0.5">
              {formatCurrency(cashAvailableBeforeDrop)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              <User className="w-3.5 h-3.5 inline mr-1 text-blue-600" />
              Pump Attendant *
            </label>
            <select
              value={attendantId}
              onChange={(e) => handleAttendantChange(Number(e.target.value))}
              className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-800"
              required
            >
              <option value={0}>Select attendant...</option>
              {attendants.map((u) => (
                <option key={u.user_id} value={u.user_id}>
                  {u.full_name} {u.username ? `(@${u.username})` : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              <Building2 className="w-3.5 h-3.5 inline mr-1 text-emerald-600" />
              Station
            </label>
            <select
              value={stationId}
              onChange={(e) => setStationId(Number(e.target.value))}
              className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-800"
            >
              {stations.map((st) => (
                <option key={st.station_id} value={st.station_id}>
                  {st.station_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Active Pump Shift (Optional)</label>
            <select
              value={pumpShiftId}
              onChange={(e) => setPumpShiftId(e.target.value ? Number(e.target.value) : "")}
              className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-800"
            >
              <option value="">General Attendant Cash / All Shifts</option>
              {attendantShifts.map((sh) => (
                <option key={sh.pump_shift_id} value={sh.pump_shift_id}>
                  Shift #{sh.pump_shift_id} — {sh.pump?.pump_name || `Pump #${sh.pump_id}`}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Cash Sold at Moment of Drop (KES)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={cashSoldOverride}
              onChange={(e) => setCashSoldOverride(e.target.value)}
              placeholder="e.g. 40000"
              className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-mono font-bold text-slate-900"
            />
          </div>
        </div>

        {/* Quick Keep-Change Presets */}
        <div className="bg-white rounded-2xl border border-emerald-200 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-black uppercase tracking-wide text-emerald-900">
              <Coins className="w-3.5 h-3.5 inline mr-1" /> Drop Amount Handed to Office (KES) *
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { label: "Drop All", leave: 0 },
                { label: "Leave 5,000", leave: 5000 },
                { label: "Leave 2,000", leave: 2000 },
                { label: "Leave 1,000", leave: 1000 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => applyLeavePreset(preset.leave)}
                  className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[11px] font-bold text-emerald-800 transition"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <input
            type="number"
            step="0.01"
            min="1"
            value={dropAmountText}
            onChange={(e) => setDropAmountText(e.target.value)}
            placeholder="e.g. 35000"
            required
            className="w-full px-4 py-3 bg-[#f8faff] border-2 border-emerald-300 focus:border-emerald-600 rounded-xl text-xl font-black font-mono text-slate-900 outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5">
            <span className="text-xs font-bold text-emerald-800">
              Remaining Balance With Attendant After This Drop:
            </span>
            <span className="text-sm font-black font-mono text-emerald-950">
              {formatCurrency(remainingAfterDrop)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Received By (Office Manager)</label>
            <input
              type="text"
              value={receivedByName}
              onChange={(e) => setReceivedByName(e.target.value)}
              placeholder="e.g. Station Manager"
              className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Notes / Cash Denomination Breakdown</label>
            <input
              type="text"
              value={notesBreakdown}
              onChange={(e) => setNotesBreakdown(e.target.value)}
              placeholder="e.g. 35 x 1000 notes, Mid-shift safe drop"
              className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-800"
            />
          </div>
        </div>
      </form>
    </UltraModalShell>
  )
}

interface RecordBankDepositModalProps {
  open: boolean
  onClose: () => void
  stations: MinimalStationRef[]
  unbankedDrops: CashDropRecord[]
  defaultExpectedAmount: number
  defaultDebtorCashAmount: number
  defaultDate: string
  defaultStationId?: number | null
  currentUser?: { id?: number; fullName?: string; username?: string } | null
  onSave: (input: CreateBankDepositInput) => Promise<void>
}

export function RecordBankDepositModal({
  open,
  onClose,
  stations,
  unbankedDrops,
  defaultExpectedAmount,
  defaultDebtorCashAmount,
  defaultDate,
  defaultStationId,
  currentUser,
  onSave,
}: RecordBankDepositModalProps) {
  const [stationId, setStationId] = useState<number>(defaultStationId || stations[0]?.station_id || 1)
  const [depositDate, setDepositDate] = useState<string>(defaultDate)
  const [bankName, setBankName] = useState<string>("KCB Bank Kenya")
  const [accountNumber, setAccountNumber] = useState<string>("")
  const [bankSlipRef, setBankSlipRef] = useState<string>("")
  const [sourceType, setSourceType] = useState<string>("mixed_cash")
  const [selectedDropIds, setSelectedDropIds] = useState<number[]>([])
  const [includesDebtorCash, setIncludesDebtorCash] = useState<string>("0")
  const [expectedAmount, setExpectedAmount] = useState<string>("0")
  const [depositedAmount, setDepositedAmount] = useState<string>("0")
  const [statementAmount, setStatementAmount] = useState<string>("")
  const [depositedByName, setDepositedByName] = useState<string>("")
  const [notes, setNotes] = useState<string>("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    const dropIds = unbankedDrops.map((d) => d.drop_id)
    setSelectedDropIds(dropIds)
    const dropsSum = unbankedDrops.reduce((s, d) => s + Number(d.drop_amount || 0), 0)
    const combinedExpected =
      dropsSum > 0 || defaultDebtorCashAmount > 0
        ? dropsSum + defaultDebtorCashAmount
        : Math.max(0, defaultExpectedAmount)
    setStationId(defaultStationId || stations[0]?.station_id || 1)
    setDepositDate(defaultDate)
    setBankName("KCB Bank Kenya")
    setAccountNumber("")
    setBankSlipRef("")
    setSourceType(dropsSum > 0 && defaultDebtorCashAmount > 0 ? "mixed_cash" : dropsSum > 0 ? "cash_drops" : "closing_cash")
    setIncludesDebtorCash(String(Number(defaultDebtorCashAmount.toFixed(2))))
    setExpectedAmount(String(Number(combinedExpected.toFixed(2))))
    setDepositedAmount(String(Number(combinedExpected.toFixed(2))))
    setStatementAmount("")
    setDepositedByName(currentUser?.fullName || currentUser?.username || "Station Accountant")
    setNotes("")
  }, [open, unbankedDrops, defaultExpectedAmount, defaultDebtorCashAmount, defaultDate, defaultStationId, stations, currentUser])

  const selectedDropsTotal = useMemo(
    () =>
      unbankedDrops
        .filter((d) => selectedDropIds.includes(d.drop_id))
        .reduce((s, d) => s + Number(d.drop_amount || 0), 0),
    [unbankedDrops, selectedDropIds]
  )

  const toggleDropSelection = (dropId: number) => {
    const next = selectedDropIds.includes(dropId)
      ? selectedDropIds.filter((id) => id !== dropId)
      : [...selectedDropIds, dropId]
    setSelectedDropIds(next)
    const dropsSum = unbankedDrops
      .filter((d) => next.includes(d.drop_id))
      .reduce((s, d) => s + Number(d.drop_amount || 0), 0)
    const debtorNum = Number(includesDebtorCash) || 0
    const nextTotal = Number((dropsSum + debtorNum).toFixed(2))
    setExpectedAmount(String(nextTotal))
    setDepositedAmount(String(nextTotal))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const depVal = Number(depositedAmount) || 0
    if (depVal <= 0) {
      toast.error("Invalid Amount", "Deposited cash amount must be greater than zero.")
      return
    }
    if (!bankName.trim()) {
      toast.error("Bank Name Required", "Choose or enter the destination bank.")
      return
    }
    setSaving(true)
    try {
      const stmtVal = statementAmount.trim() !== "" ? Number(statementAmount) || 0 : null
      await onSave({
        stationId: stationId || null,
        depositDate,
        bankName: bankName.trim(),
        accountNumber: accountNumber.trim() || null,
        bankSlipRef: bankSlipRef.trim() || null,
        sourceType,
        expectedAmount: Number(expectedAmount) || depVal,
        depositedAmount: depVal,
        bankStatementAmount: stmtVal,
        reconciledBy: stmtVal != null ? depositedByName : null,
        depositedById: currentUser?.id ?? null,
        depositedByName: depositedByName.trim() || "Station Office",
        includesCashDrops: selectedDropsTotal,
        includesDebtorPayments: Number(includesDebtorCash) || 0,
        notes: notes.trim() || null,
        markDropIds: selectedDropIds,
      })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  const diffPreview = (Number(depositedAmount) || 0) - (Number(expectedAmount) || 0)

  return (
    <UltraModalShell
      open={open}
      onClose={onClose}
      maxWidth="max-w-3xl"
      gradient="linear-gradient(135deg, #071b45 0%, #1d4ed8 55%, #0284c7 100%)"
      icon={<Landmark className="w-5 h-5 text-sky-200" />}
      title="Record Daily Bank Deposit & Safe Banking"
      subtitle="Bank office cash drops, shift closing cash, and cash/cheque debtor collections with slip tracking"
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-[10px] font-black uppercase">
          DAILY BANKING
        </span>
      }
      footer={
        <>
          <div className="text-xs font-semibold text-slate-600">
            Deposit Variance vs Expected Pool:{" "}
            <span className={diffPreview < -1 ? "text-rose-600 font-black" : "text-emerald-700 font-black"}>
              {diffPreview >= 0 ? "+" : ""}
              {formatCurrency(diffPreview)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="bank-deposit-form"
              disabled={saving}
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold"
            >
              {saving ? "Posting Deposit..." : `Save Bank Deposit (${formatCurrency(Number(depositedAmount) || 0)})`}
            </Button>
          </div>
        </>
      }
    >
      <form id="bank-deposit-form" onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Station</label>
            <select
              value={stationId}
              onChange={(e) => setStationId(Number(e.target.value))}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-semibold"
            >
              {stations.map((s) => (
                <option key={s.station_id} value={s.station_id}>
                  {s.station_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Deposit Date *</label>
            <input
              type="date"
              value={depositDate}
              onChange={(e) => setDepositDate(e.target.value)}
              required
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-semibold"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Cash Source Batch</label>
            <select
              value={sourceType}
              onChange={(e) => setSourceType(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-semibold"
            >
              <option value="mixed_cash">Mixed Drops + Shift Close + Debtors</option>
              <option value="cash_drops">Attendant Cash Drops</option>
              <option value="closing_cash">Shift Closing Cash</option>
              <option value="debtor_cash">Debtor Cash / Cheques</option>
              <option value="debtor_bank_eft">Direct Debtor Bank Transfer</option>
              <option value="mpesa_sweep">M-Pesa Till Sweep to Bank</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Destination Bank *</label>
            <select
              value={KENYA_BANKS.includes(bankName) ? bankName : "__custom"}
              onChange={(e) => {
                if (e.target.value !== "__custom") setBankName(e.target.value)
              }}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-semibold"
            >
              {KENYA_BANKS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
              <option value="__custom">Other Bank / SACCO</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Bank Account No / Till Sweep</label>
            <input
              type="text"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              placeholder="e.g. 1290485732"
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-mono font-semibold"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Bank Slip / Reference No *</label>
            <input
              type="text"
              value={bankSlipRef}
              onChange={(e) => setBankSlipRef(e.target.value)}
              placeholder="e.g. SLIP-892341"
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-mono font-semibold"
            />
          </div>
        </div>

        {/* Unbanked Drops Picker */}
        {unbankedDrops.length > 0 && (
          <div className="rounded-2xl bg-white border border-blue-200 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-blue-900">
                Include Unbanked Attendant Cash Drops ({selectedDropIds.length}/{unbankedDrops.length} selected ·{" "}
                {formatCurrency(selectedDropsTotal)})
              </span>
              <button
                type="button"
                onClick={() => {
                  const next = selectedDropIds.length === unbankedDrops.length ? [] : unbankedDrops.map((d) => d.drop_id)
                  setSelectedDropIds(next)
                  const dropsSum = unbankedDrops
                    .filter((d) => next.includes(d.drop_id))
                    .reduce((s, d) => s + Number(d.drop_amount || 0), 0)
                  const tot = Number((dropsSum + (Number(includesDebtorCash) || 0)).toFixed(2))
                  setExpectedAmount(String(tot))
                  setDepositedAmount(String(tot))
                }}
                className="text-xs font-bold text-blue-600 hover:underline"
              >
                {selectedDropIds.length === unbankedDrops.length ? "Clear All" : "Select All Drops"}
              </button>
            </div>
            <div className="max-h-36 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {unbankedDrops.map((d) => {
                const checked = selectedDropIds.includes(d.drop_id)
                return (
                  <label
                    key={d.drop_id}
                    className={`flex items-center justify-between px-2.5 py-1.5 rounded-xl border text-xs cursor-pointer transition ${
                      checked ? "bg-blue-50 border-blue-300 text-blue-950" : "bg-slate-50 border-slate-200 text-slate-600"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleDropSelection(d.drop_id)}
                        className="rounded border-slate-300"
                      />
                      <span className="truncate font-semibold">
                        {d.attendant?.full_name || `Attendant #${d.attendant_id}`} ({d.drop_code || `#${d.drop_id}`})
                      </span>
                    </div>
                    <span className="font-mono font-bold shrink-0 ml-2">{formatCurrency(d.drop_amount)}</span>
                  </label>
                )
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-white rounded-2xl border border-slate-200 p-3.5">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Debtor Cash Included</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={includesDebtorCash}
              onChange={(e) => setIncludesDebtorCash(e.target.value)}
              className="w-full px-3 py-2 bg-[#f8faff] border border-slate-200 rounded-xl text-sm font-mono font-bold"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Expected Safe Cash (KES)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={expectedAmount}
              onChange={(e) => setExpectedAmount(e.target.value)}
              className="w-full px-3 py-2 bg-[#f8faff] border border-slate-200 rounded-xl text-sm font-mono font-bold"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-blue-700 mb-1">Actual Cash Banked (KES) *</label>
            <input
              type="number"
              step="0.01"
              min="1"
              value={depositedAmount}
              onChange={(e) => setDepositedAmount(e.target.value)}
              required
              className="w-full px-3 py-2 bg-blue-50 border-2 border-blue-300 rounded-xl text-sm font-mono font-black text-blue-950"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-emerald-700 mb-1">Statement Confirmed (Optional)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={statementAmount}
              onChange={(e) => setStatementAmount(e.target.value)}
              placeholder="Leave blank if pending"
              className="w-full px-3 py-2 bg-emerald-50/50 border border-emerald-200 rounded-xl text-sm font-mono font-bold text-emerald-900"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Deposited By</label>
            <input
              type="text"
              value={depositedByName}
              onChange={(e) => setDepositedByName(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-semibold"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Banking Narration / Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Day + Night shift safe clearance & debtor cash"
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm"
            />
          </div>
        </div>
      </form>
    </UltraModalShell>
  )
}

interface ReconcileBankModalProps {
  deposit: BankDepositRecord | null
  onClose: () => void
  currentUserName: string
  onConfirm: (params: {
    depositId: number
    bankStatementAmount: number
    expectedAmount: number
    bankSlipRef?: string | null
    reconciledBy: string
    notes?: string | null
  }) => Promise<void>
}

export function ReconcileBankModal({
  deposit,
  onClose,
  currentUserName,
  onConfirm,
}: ReconcileBankModalProps) {
  const [stmtAmount, setStmtAmount] = useState("")
  const [slipRef, setSlipRef] = useState("")
  const [reconciledBy, setReconciledBy] = useState(currentUserName)
  const [notes, setNotes] = useState("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!deposit) return
    setStmtAmount(String(deposit.bank_statement_amount ?? deposit.deposited_amount ?? 0))
    setSlipRef(deposit.bank_slip_ref || "")
    setReconciledBy(currentUserName || deposit.reconciled_by || "Finance Auditor")
    setNotes(deposit.notes || "")
  }, [deposit, currentUserName])

  if (!deposit) return null
  const stmtNum = Number(stmtAmount) || 0
  const variance = Number((stmtNum - Number(deposit.expected_amount || deposit.deposited_amount || 0)).toFixed(2))
  const isMatched = Math.abs(variance) < 1

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      await onConfirm({
        depositId: deposit.deposit_id,
        bankStatementAmount: stmtNum,
        expectedAmount: Number(deposit.expected_amount || deposit.deposited_amount || 0),
        bankSlipRef: slipRef.trim() || null,
        reconciledBy: reconciledBy.trim() || "Finance Auditor",
        notes: notes.trim() || null,
      })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <UltraModalShell
      open={!!deposit}
      onClose={onClose}
      maxWidth="max-w-lg"
      gradient="linear-gradient(135deg, #071b45 0%, #4338ca 55%, #059669 100%)"
      icon={<ShieldCheck className="w-5 h-5 text-emerald-200" />}
      title={`Reconcile ${deposit.deposit_code || `Deposit #${deposit.deposit_id}`}`}
      subtitle={`${deposit.bank_name} · ${deposit.deposit_date}`}
      footer={
        <>
          <span className={`text-xs font-black ${isMatched ? "text-emerald-700" : "text-rose-600"}`}>
            {isMatched ? "Statement Matches Pool" : `Variance: ${variance >= 0 ? "+" : ""}${formatCurrency(variance)}`}
          </span>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="reconcile-deposit-form"
              disabled={saving}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
            >
              {saving ? "Verifying..." : isMatched ? "Mark Bank Reconciled" : "Log Discrepancy & Save"}
            </Button>
          </div>
        </>
      }
    >
      <form id="reconcile-deposit-form" onSubmit={handleSubmit} className="p-5 space-y-4">
        <div className="grid grid-cols-2 gap-3 rounded-2xl bg-[#071b45] text-white p-3.5 text-xs">
          <div>
            <span className="text-blue-200 block">Expected Safe Pool</span>
            <span className="font-mono font-black text-base">{formatCurrency(deposit.expected_amount)}</span>
          </div>
          <div>
            <span className="text-emerald-200 block">Slip Deposited Amount</span>
            <span className="font-mono font-black text-base text-emerald-300">
              {formatCurrency(deposit.deposited_amount)}
            </span>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Bank Statement Credited Amount (KES) *
          </label>
          <input
            type="number"
            step="0.01"
            min="0"
            value={stmtAmount}
            onChange={(e) => setStmtAmount(e.target.value)}
            required
            className="w-full px-3.5 py-2.5 bg-white border-2 border-indigo-200 focus:border-indigo-500 rounded-xl text-base font-mono font-black text-slate-900 outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Bank Slip / FT Reference</label>
            <input
              type="text"
              value={slipRef}
              onChange={(e) => setSlipRef(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-mono font-semibold"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Verified By</label>
            <input
              type="text"
              value={reconciledBy}
              onChange={(e) => setReconciledBy(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-semibold"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Audit / Variance Remarks</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Bank charges deducted, teller count confirmation, or discrepancy explanation..."
            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm"
          />
        </div>

        {!isMatched && (
          <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
            <span>
              Bank statement differs from expected cash pool by{" "}
              <strong>
                {variance >= 0 ? "+" : ""}
                {formatCurrency(variance)}
              </strong>
              . Saving will flag this slip as Discrepancy for audit follow-up.
            </span>
          </div>
        )}
      </form>
    </UltraModalShell>
  )
}

interface BankingSqlModalProps {
  open: boolean
  onClose: () => void
  schema: string
  sql: string
}

export function BankingSqlModal({ open, onClose, schema, sql }: BankingSqlModalProps) {
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(sql)
      toast.success("SQL Copied!", `Paste and run in Supabase SQL Editor for schema "${schema}".`)
    } catch {
      toast.error("Copy Failed", "Select and copy the SQL manually below.")
    }
  }

  return (
    <UltraModalShell
      open={open}
      onClose={onClose}
      maxWidth="max-w-3xl"
      gradient="linear-gradient(135deg, #071b45 0%, #334155 100%)"
      icon={<Database className="w-5 h-5 text-cyan-200" />}
      title={`Cash Drops & Banking SQL Setup (${schema})`}
      subtitle="Creates idempotent cash_drops & bank_deposits tables + permissions in Supabase"
      footer={
        <>
          <span className="text-xs text-slate-500">Safe to re-run multiple times (IF NOT EXISTS).</span>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Close
            </Button>
            <Button type="button" onClick={handleCopy} className="bg-blue-600 hover:bg-blue-700 text-white font-bold gap-1.5">
              <Copy className="w-4 h-4" /> Copy SQL to Clipboard
            </Button>
          </div>
        </>
      }
    >
      <div className="p-5 space-y-3">
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 flex items-start gap-2.5 text-xs text-emerald-900">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            Run this once in <strong>Supabase Dashboard → SQL Editor</strong> so both the{" "}
            <strong>Mobile Android APK</strong> and <strong>Web Office</strong> sync individual Cash Drops &amp; Bank
            Deposits live in schema <code className="font-mono font-bold">{schema}</code>.
          </div>
        </div>
        <pre className="bg-slate-950 text-emerald-300 p-4 rounded-2xl text-[11px] font-mono overflow-x-auto max-h-96 leading-relaxed">
          {sql}
        </pre>
      </div>
    </UltraModalShell>
  )
}

export function printSingleCashDropReceipt(drop: CashDropRecord, stationName?: string) {
  const win = window.open("", "_blank")
  if (!win) {
    toast.error("Popup Blocked", "Allow popups to print the cash drop slip.")
    return
  }
  const safe = (v: unknown) =>
    String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
  const attName = drop.attendant?.full_name || `Attendant #${drop.attendant_id}`
  const timeStr = new Date(drop.drop_time || drop.created_at).toLocaleString("en-KE", {
    dateStyle: "medium",
    timeStyle: "short",
  })

  win.document.open()
  win.document.write(`<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>Cash Drop Slip ${safe(drop.drop_code || drop.drop_id)}</title>
<style>
  @page { size: 80mm auto; margin: 4mm; }
  body { font-family: 'Courier New', monospace; font-size: 11px; color: #000; width: 72mm; margin: 0 auto; }
  .center { text-align: center; }
  .bold { font-weight: 700; }
  .line { border-top: 1px dashed #000; margin: 6px 0; }
  .row { display: flex; justify-content: space-between; margin: 3px 0; gap: 6px; }
  .big { font-size: 14px; font-weight: 900; border: 1.5px solid #000; padding: 5px; margin: 6px 0; text-align: center; }
</style>
</head>
<body>
  <div class="center bold" style="font-size:13px;">${safe(stationName || drop.station?.station_name || "STATION CASH DROP SLIP")}</div>
  <div class="center">INDIVIDUAL SAFE DROP VOUCHER</div>
  <div class="line"></div>
  <div class="row"><span>Drop Code:</span><span class="bold">${safe(drop.drop_code || `DRP-${drop.drop_id}`)}</span></div>
  <div class="row"><span>Date/Time:</span><span>${safe(timeStr)}</span></div>
  <div class="row"><span>Attendant:</span><span class="bold">${safe(attName)}</span></div>
  <div class="row"><span>Received By:</span><span>${safe(drop.received_by_name || "Station Office")}</span></div>
  <div class="line"></div>
  <div class="row"><span>Cash Sales Reported:</span><span>${safe(formatCurrency(drop.cash_sales_at_drop))}</span></div>
  <div class="big">DROP AMOUNT: ${safe(formatCurrency(drop.drop_amount))}</div>
  <div class="row bold"><span>Cash Left w/ Attendant:</span><span>${safe(formatCurrency(drop.remaining_cash_in_hand))}</span></div>
  ${drop.notes_breakdown ? `<div class="line"></div><div>Notes: ${safe(drop.notes_breakdown)}</div>` : ""}
  <div class="line"></div>
  <div style="margin-top:14px;">Attendant Sign: _____________________</div>
  <div style="margin-top:14px;">Office Sign: &nbsp;&nbsp;&nbsp;_____________________</div>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`)
  win.document.close()
}
