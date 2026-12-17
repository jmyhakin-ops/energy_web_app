"use client"

import React, { useEffect, useState } from "react"
import {
  AlertTriangle,
  Banknote,
  Building2,
  Coins,
  Landmark,
  ShieldCheck,
  User,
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

export const KENYA_BANKS = [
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
  const [receivedByName, setReceivedByName] = useState<string>("Station Office Safe")
  const [notesBreakdown, setNotesBreakdown] = useState<string>("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    const firstAtt = defaultAttendantId || attendantStandings[0]?.attendantId || attendants[0]?.user_id || 0
    setAttendantId(firstAtt)
    setStationId(defaultStationId || attendantStandings[0]?.stationId || stations[0]?.station_id || 1)
    setReceivedByName(currentUser?.fullName || currentUser?.username || "Station Office Safe")
    setDropAmountText("")
    setNotesBreakdown("")
    const matchingShift = openShifts.find((s) => s.attendant_id === firstAtt)
    setPumpShiftId(matchingShift?.pump_shift_id ?? "")
    const standing = attendantStandings.find((a) => a.attendantId === firstAtt)
    setCashSoldOverride(standing && standing.cashSoldToday > 0 ? String(standing.cashSoldToday) : "")
  }, [open, defaultAttendantId, defaultStationId, attendantStandings, attendants, stations, openShifts, currentUser])

  const selectedStanding = attendantStandings.find((a) => a.attendantId === attendantId) || null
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
      toast.error("Attendant Required", "Select the pump attendant handing cash into the office safe.")
      return
    }
    if (dropAmount <= 0) {
      toast.error("Invalid Drop Amount", "Enter a positive safe drop amount greater than 0.")
      return
    }
    setSaving(true)
    try {
      await onSave({
        stationId: stationId || null,
        pumpShiftId: pumpShiftId ? Number(pumpShiftId) : null,
        attendantId,
        receivedById: currentUser?.id ?? null,
        receivedByName: receivedByName.trim() || "Station Office Safe",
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
      title="Record Attendant Cash Drop to Office Safe"
      subtitle="Move excess forecourt cash from the pump attendant into office safe custody to prevent shift losses"
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-[10px] font-black uppercase tracking-wider">
          SAFE HANDOVER
        </span>
      }
      footer={
        <>
          <p className="text-xs text-slate-500">
            Recorded cleanly per attendant so remaining cash at the pump is tracked independently from banking.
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
              {saving ? "Saving Drop..." : `Confirm Safe Drop (${formatCurrency(dropAmount)})`}
            </Button>
          </div>
        </>
      }
    >
      <form id="cash-drop-form" onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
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
            <p className="text-[10px] uppercase tracking-wider text-emerald-200 font-bold">Cash Held at Pump</p>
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
              <option value="">General Attendant Cash / Active Shift</option>
              {attendantShifts.map((sh) => (
                <option key={sh.pump_shift_id} value={sh.pump_shift_id}>
                  Shift #{sh.pump_shift_id} — {sh.pump?.pump_name || `Pump #${sh.pump_id}`}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Cash Sold at Drop Time (KES)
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

        <div className="bg-white rounded-2xl border border-emerald-200 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-black uppercase tracking-wide text-emerald-900">
              <Coins className="w-3.5 h-3.5 inline mr-1" /> Drop Amount Handed to Office Safe (KES) *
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
              Remaining Change Balance Held by Attendant After Drop:
            </span>
            <span className="text-sm font-black font-mono text-emerald-950">
              {formatCurrency(remainingAfterDrop)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Received in Office By</label>
            <input
              type="text"
              value={receivedByName}
              onChange={(e) => setReceivedByName(e.target.value)}
              className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Notes / Currency Denomination</label>
            <input
              type="text"
              value={notesBreakdown}
              onChange={(e) => setNotesBreakdown(e.target.value)}
              placeholder="e.g. 35 x 1000 notes, Safe bag #4"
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
  defaultExpectedAmount: number
  defaultDebtorCashAmount: number
  defaultDate: string
  defaultBankName?: string
  defaultStationId?: number | null
  currentUser?: { id?: number; fullName?: string; username?: string } | null
  onSave: (input: CreateBankDepositInput) => Promise<void>
}

export function RecordBankDepositModal({
  open,
  onClose,
  stations,
  defaultExpectedAmount,
  defaultDebtorCashAmount,
  defaultDate,
  defaultBankName,
  defaultStationId,
  currentUser,
  onSave,
}: RecordBankDepositModalProps) {
  const [stationId, setStationId] = useState<number>(defaultStationId || stations[0]?.station_id || 1)
  const [depositDate, setDepositDate] = useState<string>(defaultDate)
  const [bankName, setBankName] = useState<string>(defaultBankName || "KCB Bank Kenya")
  const [customBankName, setCustomBankName] = useState<string>("")
  const [accountNumber, setAccountNumber] = useState<string>("")
  const [bankSlipRef, setBankSlipRef] = useState<string>("")
  const [sourceType, setSourceType] = useState<string>("office_cash_sales")
  const [includesDebtorCash, setIncludesDebtorCash] = useState<string>("0")
  const [expectedAmount, setExpectedAmount] = useState<string>("0")
  const [depositedAmount, setDepositedAmount] = useState<string>("0")
  const [statementAmount, setStatementAmount] = useState<string>("")
  const [depositedByName, setDepositedByName] = useState<string>("")
  const [notes, setNotes] = useState<string>("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    const totalExpected = Math.max(0, Number(defaultExpectedAmount || 0))
    setStationId(defaultStationId || stations[0]?.station_id || 1)
    setDepositDate(defaultDate)
    const presetBank = defaultBankName || "KCB Bank Kenya"
    if (KENYA_BANKS.includes(presetBank)) {
      setBankName(presetBank)
      setCustomBankName("")
    } else {
      setBankName("__custom")
      setCustomBankName(presetBank)
    }
    setAccountNumber("")
    setBankSlipRef("")
    setSourceType(defaultDebtorCashAmount > 0 && totalExpected <= defaultDebtorCashAmount ? "debtor_cash" : "office_cash_sales")
    setIncludesDebtorCash(String(Number(defaultDebtorCashAmount.toFixed(2))))
    setExpectedAmount(String(Number(totalExpected.toFixed(2))))
    setDepositedAmount(String(Number(totalExpected.toFixed(2))))
    setStatementAmount("")
    setDepositedByName(currentUser?.fullName || currentUser?.username || "Station Manager")
    setNotes("")
  }, [open, defaultExpectedAmount, defaultDebtorCashAmount, defaultDate, defaultBankName, defaultStationId, stations, currentUser])

  const resolvedBankName = bankName === "__custom" ? customBankName.trim() : bankName
  const diffPreview = (Number(depositedAmount) || 0) - (Number(expectedAmount) || 0)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const depVal = Number(depositedAmount) || 0
    if (depVal <= 0) {
      toast.error("Invalid Amount", "Bank deposit amount must be greater than zero.")
      return
    }
    if (!resolvedBankName) {
      toast.error("Bank Required", "Select or enter the destination bank.")
      return
    }
    setSaving(true)
    try {
      const stmtVal = statementAmount.trim() !== "" ? Number(statementAmount) || 0 : null
      await onSave({
        stationId: stationId || null,
        depositDate,
        bankName: resolvedBankName,
        accountNumber: accountNumber.trim() || null,
        bankSlipRef: bankSlipRef.trim() || null,
        sourceType,
        expectedAmount: Number(expectedAmount) || depVal,
        depositedAmount: depVal,
        bankStatementAmount: stmtVal,
        reconciledBy: stmtVal != null ? depositedByName : null,
        depositedById: currentUser?.id ?? null,
        depositedByName: depositedByName.trim() || "Station Manager",
        includesCashDrops: 0,
        includesDebtorPayments: Number(includesDebtorCash) || 0,
        notes: notes.trim() || null,
      })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <UltraModalShell
      open={open}
      onClose={onClose}
      maxWidth="max-w-3xl"
      gradient="linear-gradient(135deg, #071b45 0%, #1d4ed8 55%, #0284c7 100%)"
      icon={<Landmark className="w-5 h-5 text-sky-200" />}
      title="Manager Daily Bank Deposit & Treasury Banking"
      subtitle="Bank office cash collections, debtor cash/cheques, or M-Pesa sweeps into your corporate bank accounts"
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-[10px] font-black uppercase">
          OFFICE BANKING
        </span>
      }
      footer={
        <>
          <div className="text-xs font-semibold text-slate-600">
            Slip Variance vs Office Cash Pool:{" "}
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
              {saving ? "Posting Slip..." : `Record Bank Deposit (${formatCurrency(Number(depositedAmount) || 0)})`}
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
            <label className="block text-xs font-bold text-slate-700 mb-1">Banking Date *</label>
            <input
              type="date"
              value={depositDate}
              onChange={(e) => setDepositDate(e.target.value)}
              required
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-semibold"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Office Banking Source</label>
            <select
              value={sourceType}
              onChange={(e) => setSourceType(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-semibold"
            >
              <option value="office_cash_sales">Daily Office Cash Book</option>
              <option value="closing_cash">Shift Closing Cash Receipts</option>
              <option value="debtor_cash">Debtor Cash &amp; Cheque Deposits</option>
              <option value="debtor_bank_eft">Direct Debtor Bank Transfer / RTGS</option>
              <option value="mpesa_sweep">M-Pesa Till Sweep to Bank</option>
              <option value="mixed_office">Consolidated Office Cash + Debtors</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Destination Bank *</label>
            <select
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-semibold"
            >
              {KENYA_BANKS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
              <option value="__custom">Other Bank / SACCO...</option>
            </select>
            {bankName === "__custom" && (
              <input
                type="text"
                value={customBankName}
                onChange={(e) => setCustomBankName(e.target.value)}
                placeholder="Enter bank name..."
                className="mt-2 w-full px-3 py-2 bg-white border border-blue-300 rounded-xl text-xs font-semibold"
                required
              />
            )}
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Bank Account Number</label>
            <input
              type="text"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              placeholder="e.g. 1290485732"
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-mono font-semibold"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Bank Slip / FT Reference *</label>
            <input
              type="text"
              value={bankSlipRef}
              onChange={(e) => setBankSlipRef(e.target.value)}
              placeholder="e.g. SLIP-892341 / FT26..."
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-mono font-semibold"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-white rounded-2xl border border-slate-200 p-4">
          <div>
            <label className="block text-[11px] font-bold text-purple-700 mb-1">Debtor Cash / Cheques</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={includesDebtorCash}
              onChange={(e) => setIncludesDebtorCash(e.target.value)}
              className="w-full px-3 py-2 bg-purple-50/40 border border-purple-200 rounded-xl text-sm font-mono font-bold"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Expected Office Cash Pool</label>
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
            <label className="block text-[11px] font-bold text-blue-700 mb-1">Actual Amount Banked (KES) *</label>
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
            <label className="block text-[11px] font-bold text-emerald-700 mb-1">Bank Stmt Credit (Optional)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={statementAmount}
              onChange={(e) => setStatementAmount(e.target.value)}
              placeholder="Pending verify"
              className="w-full px-3 py-2 bg-emerald-50/50 border border-emerald-200 rounded-xl text-sm font-mono font-bold text-emerald-900"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Manager / Accountant Banking</label>
            <input
              type="text"
              value={depositedByName}
              onChange={(e) => setDepositedByName(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-semibold"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Treasury Narration / Teller Remarks</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Daily bank run — Office Cash & Cheque #00412"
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
      title={`Reconcile Bank Slip · ${deposit.deposit_code || `#${deposit.deposit_id}`}`}
      subtitle={`${deposit.bank_name} · ${deposit.deposit_date}`}
      footer={
        <>
          <span className={`text-xs font-black ${isMatched ? "text-emerald-700" : "text-rose-600"}`}>
            {isMatched ? "Statement Matches Book" : `Variance: ${variance >= 0 ? "+" : ""}${formatCurrency(variance)}`}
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
              {saving ? "Verifying..." : isMatched ? "Mark Bank Reconciled" : "Flag Discrepancy & Save"}
            </Button>
          </div>
        </>
      }
    >
      <form id="reconcile-deposit-form" onSubmit={handleSubmit} className="p-5 space-y-4">
        <div className="grid grid-cols-2 gap-3 rounded-2xl bg-[#071b45] text-white p-3.5 text-xs">
          <div>
            <span className="text-blue-200 block">Expected Office Pool</span>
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
          <label className="block text-xs font-bold text-slate-700 mb-1">Bank Statement Remarks</label>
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
              . Saving flags this slip as Discrepancy for finance review.
            </span>
          </div>
        )}
      </form>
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
<title>Cash Drop Voucher ${safe(drop.drop_code || drop.drop_id)}</title>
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
  <div class="center bold" style="font-size:13px;">${safe(stationName || drop.station?.station_name || "STATION SAFE DROP VOUCHER")}</div>
  <div class="center">ATTENDANT MID-SHIFT SAFE HANDOVER</div>
  <div class="line"></div>
  <div class="row"><span>Drop Code:</span><span class="bold">${safe(drop.drop_code || `DRP-${drop.drop_id}`)}</span></div>
  <div class="row"><span>Date/Time:</span><span>${safe(timeStr)}</span></div>
  <div class="row"><span>Attendant:</span><span class="bold">${safe(attName)}</span></div>
  <div class="row"><span>Safe Receiver:</span><span>${safe(drop.received_by_name || "Office Safe")}</span></div>
  <div class="line"></div>
  <div class="row"><span>Cash Sales at Drop:</span><span>${safe(formatCurrency(drop.cash_sales_at_drop))}</span></div>
  <div class="big">DROP TO OFFICE: ${safe(formatCurrency(drop.drop_amount))}</div>
  <div class="row bold"><span>Cash Left w/ Attendant:</span><span>${safe(formatCurrency(drop.remaining_cash_in_hand))}</span></div>
  ${drop.notes_breakdown ? `<div class="line"></div><div>Notes: ${safe(drop.notes_breakdown)}</div>` : ""}
  <div class="line"></div>
  <div style="margin-top:14px;">Attendant Sign: _____________________</div>
  <div style="margin-top:14px;">Safe Officer: &nbsp;&nbsp;_____________________</div>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`)
  win.document.close()
}
