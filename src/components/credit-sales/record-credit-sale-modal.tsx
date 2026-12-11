"use client"

import React, { useEffect, useMemo, useState } from "react"
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  CreditCard,
  Fuel,
  Gauge,
  Landmark,
  Loader2,
  UserCheck,
} from "lucide-react"
import { UltraModalShell } from "@/components/ui/ultra-modal-shell"
import { formatCurrency } from "@/lib/utils"
import type {
  CreditCustomerRow,
  FuelTypeMeta,
  PumpMeta,
  StationMeta,
  UserMeta,
} from "./credit-intelligence"

export interface CreateOfficeCreditSalePayload {
  customer: CreditCustomerRow
  stationId: number
  pumpId: number
  fuelTypeId: number | null
  attendantId: number
  pricePerLiter: number
  amountKes: number
  litersSold: number
}

export function RecordCreditSaleModal({
  customers,
  stations,
  pumps,
  fuelTypes,
  users,
  onSubmit,
  onClose,
}: {
  customers: CreditCustomerRow[]
  stations: StationMeta[]
  pumps: PumpMeta[]
  fuelTypes: FuelTypeMeta[]
  users: UserMeta[]
  onSubmit: (payload: CreateOfficeCreditSalePayload) => Promise<void>
  onClose: () => void
}) {
  const activeCustomers = useMemo(
    () => customers.filter((c) => c.is_active !== false),
    [customers]
  )

  const [customerId, setCustomerId] = useState<number>(() => activeCustomers[0]?.credit_customer_id || 0)
  const [customerSearch, setCustomerSearch] = useState("")
  const [stationId, setStationId] = useState<number>(() => stations[0]?.station_id || 0)
  const [pumpId, setPumpId] = useState<number>(0)
  const [attendantId, setAttendantId] = useState<number>(() => users[0]?.user_id || 0)
  const [entryMode, setEntryMode] = useState<"amount" | "liters">("amount")
  const [amountInput, setAmountInput] = useState<string>("")
  const [litersInput, setLitersInput] = useState<string>("")
  const [saving, setSaving] = useState(false)

  const fuelMap = useMemo(() => {
    const m = new Map<number, FuelTypeMeta>()
    fuelTypes.forEach((f) => m.set(f.fuel_type_id, f))
    return m
  }, [fuelTypes])

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase()
    if (!q) return activeCustomers
    return activeCustomers.filter(
      (c) =>
        c.customer_name.toLowerCase().includes(q) ||
        (c.phone || "").toLowerCase().includes(q)
    )
  }, [activeCustomers, customerSearch])

  const stationPumps = useMemo(() => {
    if (!stationId) return pumps
    const matched = pumps.filter((p) => !p.station_id || p.station_id === stationId)
    return matched.length > 0 ? matched : pumps
  }, [pumps, stationId])

  useEffect(() => {
    if (stationPumps.length > 0 && !stationPumps.some((p) => p.pump_id === pumpId)) {
      setPumpId(stationPumps[0].pump_id)
    }
  }, [stationPumps, pumpId])

  const selectedCustomer = useMemo(
    () => activeCustomers.find((c) => c.credit_customer_id === customerId) || null,
    [activeCustomers, customerId]
  )
  const selectedPump = useMemo(
    () => pumps.find((p) => p.pump_id === pumpId) || null,
    [pumps, pumpId]
  )
  const selectedFuel = useMemo(
    () => (selectedPump?.fuel_type_id ? fuelMap.get(selectedPump.fuel_type_id) || null : null),
    [selectedPump, fuelMap]
  )

  const pricePerLiter = Number(selectedFuel?.price_per_liter || 0)

  const computedAmount = useMemo(() => {
    if (entryMode === "amount") {
      const a = parseFloat(amountInput)
      return Number.isFinite(a) && a > 0 ? a : 0
    }
    const l = parseFloat(litersInput)
    return Number.isFinite(l) && l > 0 && pricePerLiter > 0 ? l * pricePerLiter : 0
  }, [entryMode, amountInput, litersInput, pricePerLiter])

  const computedLiters = useMemo(() => {
    if (entryMode === "liters") {
      const l = parseFloat(litersInput)
      return Number.isFinite(l) && l > 0 ? l : 0
    }
    const a = parseFloat(amountInput)
    return Number.isFinite(a) && a > 0 && pricePerLiter > 0 ? a / pricePerLiter : 0
  }, [entryMode, amountInput, litersInput, pricePerLiter])

  const currentBalance = Number(selectedCustomer?.outstanding_balance || 0)
  const creditLimit = Number(selectedCustomer?.credit_limit || 0)
  const projectedBalance = currentBalance + computedAmount
  const overLimit = creditLimit > 0 && projectedBalance > creditLimit

  const canSubmit =
    Boolean(selectedCustomer) &&
    stationId > 0 &&
    pumpId > 0 &&
    attendantId > 0 &&
    computedAmount > 0 &&
    !saving

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedCustomer || !canSubmit) return
    setSaving(true)
    try {
      await onSubmit({
        customer: selectedCustomer,
        stationId,
        pumpId,
        fuelTypeId: selectedFuel?.fuel_type_id ?? selectedPump?.fuel_type_id ?? null,
        attendantId,
        pricePerLiter,
        amountKes: Number(computedAmount.toFixed(2)),
        litersSold: Number(computedLiters.toFixed(3)),
      })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <UltraModalShell
      open={true}
      onClose={onClose}
      maxWidth="max-w-2xl"
      gradient="linear-gradient(135deg, #2e1065 0%, #6d28d9 55%, #4f46e5 100%)"
      title="Record Office Credit Sale"
      subtitle="Issue fuel on credit directly from the Web Office — removed from mobile pump attendant POS"
      icon={<CreditCard className="w-5 h-5" />}
      badge={
        <span className="px-2.5 py-1 rounded-full bg-white/15 border border-white/25 text-white text-[11px] font-bold">
          Office Credit Dispatch
        </span>
      }
    >
      <form onSubmit={handleSave} className="space-y-4">
        {/* 1. Saved Credit Customer Picker */}
        <div className="p-4 rounded-2xl border border-purple-200 bg-gradient-to-br from-purple-50/80 to-indigo-50/50 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <label className="text-xs font-extrabold uppercase tracking-wider text-purple-900 inline-flex items-center gap-1.5">
              <Landmark className="w-3.5 h-3.5 text-purple-700" /> Registered Credit Customer
            </label>
            <input
              type="text"
              value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
              placeholder="Filter account name or phone..."
              className="px-3 py-1.5 rounded-xl border border-purple-200 bg-white text-xs font-semibold outline-none focus:border-purple-500 sm:w-64"
            />
          </div>

          <select
            value={customerId}
            onChange={(e) => setCustomerId(Number(e.target.value))}
            className="w-full px-3.5 py-2.5 rounded-xl border border-purple-200 bg-white text-sm font-bold text-slate-900 outline-none focus:border-purple-500"
          >
            {filteredCustomers.length === 0 ? (
              <option value={0}>No active credit customers found</option>
            ) : (
              filteredCustomers.map((c) => (
                <option key={c.credit_customer_id} value={c.credit_customer_id}>
                  {c.customer_name.trim()} {c.phone ? `(${c.phone})` : ""} · Balance:{" "}
                  {formatCurrency(Number(c.outstanding_balance || 0))}
                </option>
              ))
            )}
          </select>

          {selectedCustomer && (
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="p-2.5 rounded-xl bg-white border border-purple-100">
                <p className="text-[10px] font-bold uppercase text-slate-400">Current Balance</p>
                <p className="font-black text-rose-700 tabular-nums">{formatCurrency(currentBalance)}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-white border border-purple-100">
                <p className="text-[10px] font-bold uppercase text-slate-400">Credit Limit</p>
                <p className="font-black text-slate-800 tabular-nums">
                  {creditLimit > 0 ? formatCurrency(creditLimit) : "Unlimited"}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-white border border-purple-100">
                <p className="text-[10px] font-bold uppercase text-slate-400">After Dispatch</p>
                <p className={`font-black tabular-nums ${overLimit ? "text-amber-700" : "text-purple-800"}`}>
                  {formatCurrency(projectedBalance)}
                </p>
              </div>
            </div>
          )}

          {overLimit && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-300 text-amber-800 text-xs font-bold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              Projected balance ({formatCurrency(projectedBalance)}) exceeds credit limit (
              {formatCurrency(creditLimit)}). Manager approval applies on submission.
            </div>
          )}
        </div>

        {/* 2. Station, Pump, Fuel & Attendant */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[10.5px] font-extrabold uppercase text-slate-500 mb-1 inline-flex items-center gap-1">
              <Building2 className="w-3 h-3 text-blue-600" /> Station
            </label>
            <select
              value={stationId}
              onChange={(e) => setStationId(Number(e.target.value))}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
            >
              {stations.map((s) => (
                <option key={s.station_id} value={s.station_id}>
                  {s.station_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10.5px] font-extrabold uppercase text-slate-500 mb-1 inline-flex items-center gap-1">
              <Fuel className="w-3 h-3 text-emerald-600" /> Pump &amp; Fuel Grade
            </label>
            <select
              value={pumpId}
              onChange={(e) => setPumpId(Number(e.target.value))}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
            >
              {stationPumps.map((p) => {
                const ft = p.fuel_type_id ? fuelMap.get(p.fuel_type_id) : undefined
                return (
                  <option key={p.pump_id} value={p.pump_id}>
                    {p.pump_name} {ft ? `· ${ft.fuel_name} (${formatCurrency(ft.price_per_liter || 0)}/L)` : ""}
                  </option>
                )
              })}
            </select>
          </div>

          <div>
            <label className="block text-[10.5px] font-extrabold uppercase text-slate-500 mb-1 inline-flex items-center gap-1">
              <UserCheck className="w-3 h-3 text-purple-600" /> Shift Attendant
            </label>
            <select
              value={attendantId}
              onChange={(e) => setAttendantId(Number(e.target.value))}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
            >
              {users.map((u) => (
                <option key={u.user_id} value={u.user_id}>
                  {u.full_name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 3. Amount vs Liters Calculator */}
        <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase text-slate-700 inline-flex items-center gap-1.5">
              <Gauge className="w-3.5 h-3.5 text-purple-600" /> Fuel Quantity &amp; Amount
            </span>
            <div className="inline-flex p-0.5 rounded-xl bg-white border border-slate-200">
              {(["amount", "liters"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setEntryMode(m)}
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold transition ${
                    entryMode === m ? "bg-purple-700 text-white shadow-xs" : "text-slate-600"
                  }`}
                >
                  {m === "amount" ? "By Amount (KES)" : "By Liters (L)"}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            {entryMode === "amount" ? (
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Credit Sale Amount (KES)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="e.g. 15000"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white font-mono text-sm font-black text-slate-900 outline-none focus:border-purple-500"
                />
              </div>
            ) : (
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Volume Dispensed (Liters)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.1"
                  required
                  value={litersInput}
                  onChange={(e) => setLitersInput(e.target.value)}
                  placeholder="e.g. 85.5"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white font-mono text-sm font-black text-slate-900 outline-none focus:border-purple-500"
                />
              </div>
            )}

            <div className="p-2.5 rounded-xl bg-white border border-slate-200">
              <p className="text-[10px] font-bold uppercase text-slate-400">Unit Rate</p>
              <p className="font-mono text-xs font-black text-slate-800">
                {selectedFuel ? `${selectedFuel.fuel_name} · ${formatCurrency(pricePerLiter)}/L` : "—"}
              </p>
            </div>

            <div className="p-2.5 rounded-xl bg-white border border-purple-200">
              <p className="text-[10px] font-bold uppercase text-purple-600">Calculated Summary</p>
              <p className="font-mono text-xs font-black text-purple-900">
                {formatCurrency(computedAmount)} · {computedLiters.toFixed(2)} L
              </p>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-gradient-to-r from-purple-700 to-indigo-700 text-white text-xs font-extrabold shadow-md hover:opacity-95 disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
            Record Credit Sale ({formatCurrency(computedAmount)})
          </button>
        </div>
      </form>
    </UltraModalShell>
  )
}
