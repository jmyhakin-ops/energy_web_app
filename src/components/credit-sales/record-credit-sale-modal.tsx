"use client"

import React, { useEffect, useMemo, useState } from "react"
import {
  AlertTriangle,
  Banknote,
  Building2,
  Car,
  CheckCircle2,
  CreditCard,
  Fuel,
  Gauge,
  Landmark,
  Loader2,
  Plus,
  Printer,
  ReceiptText,
  RotateCcw,
  Smartphone,
  UserCheck,
  UserPlus,
  Wallet,
} from "lucide-react"
import { UltraModalShell } from "@/components/ui/ultra-modal-shell"
import { formatCurrency } from "@/lib/utils"
import {
  printCreditA5Invoice,
  printCreditThermalReceipt,
  resolveReceiptVat,
  type CreditReceiptDocumentData,
} from "@/lib/credit-receipt-print"
import {
  computeInclusiveVat,
  isVatEnabledForCategory,
  loadTaxConfig,
} from "@/lib/tax-settings"
import type {
  CreditCustomerRow,
  FuelTypeMeta,
  PumpMeta,
  StationMeta,
  UserMeta,
} from "./credit-intelligence"

export type OfficeSaleTenderMode = "credit" | "cash" | "mpesa" | "card"
export type UpfrontTenderMode = "cash" | "mpesa" | "card"

export interface CreateOfficeCreditSalePayload {
  customer: CreditCustomerRow
  stationId: number
  pumpId: number
  fuelTypeId: number | null
  attendantId: number
  pricePerLiter: number
  amountKes: number
  litersSold: number
  paymentMethod: OfficeSaleTenderMode
  paidAmountKes: number
  upfrontMethod: UpfrontTenderMode
  mpesaCode: string | null
  vehicleReg: string | null
}

const TENDER_MODES: {
  id: OfficeSaleTenderMode
  label: string
  sub: string
  icon: typeof CreditCard
  activeCls: string
}[] = [
  {
    id: "credit",
    label: "Credit Sale",
    sub: "Account debt ledger",
    icon: CreditCard,
    activeCls: "border-purple-600 bg-purple-50 text-purple-900 ring-2 ring-purple-400/40",
  },
  {
    id: "cash",
    label: "Cash",
    sub: "Prints Sales Receipt",
    icon: Banknote,
    activeCls: "border-amber-500 bg-amber-50 text-amber-900 ring-2 ring-amber-400/40",
  },
  {
    id: "mpesa",
    label: "M-Pesa",
    sub: "Shows M-Pesa Code",
    icon: Smartphone,
    activeCls: "border-emerald-600 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-400/40",
  },
  {
    id: "card",
    label: "Visa / Card",
    sub: "Card POS Receipt",
    icon: Wallet,
    activeCls: "border-blue-600 bg-blue-50 text-blue-900 ring-2 ring-blue-400/40",
  },
]

export function RecordCreditSaleModal({
  customers,
  stations,
  pumps,
  fuelTypes,
  users,
  initialCustomerId,
  onQuickAddCustomer,
  onSubmit,
  onClose,
}: {
  customers: CreditCustomerRow[]
  stations: StationMeta[]
  pumps: PumpMeta[]
  fuelTypes: FuelTypeMeta[]
  users: UserMeta[]
  initialCustomerId?: number | null
  onQuickAddCustomer?: (input: {
    customerName: string
    phone: string
    creditLimit: number
    openingBalance?: number
  }) => Promise<CreditCustomerRow | null>
  onSubmit: (payload: CreateOfficeCreditSalePayload) => Promise<CreditReceiptDocumentData | null>
  onClose: () => void
}) {
  const activeCustomers = useMemo(
    () => customers.filter((c) => c.is_active !== false),
    [customers]
  )

  const [customerId, setCustomerId] = useState<number>(
    () => initialCustomerId || activeCustomers[0]?.credit_customer_id || 0
  )
  const [customerSearch, setCustomerSearch] = useState("")
  const [showQuickAdd, setShowQuickAdd] = useState(() => activeCustomers.length === 0)
  const [newCustName, setNewCustName] = useState("")
  const [newCustPhone, setNewCustPhone] = useState("")
  const [newCustLimit, setNewCustLimit] = useState("")
  const [newCustBalMode, setNewCustBalMode] = useState<"zero" | "owes_business" | "business_owes">("zero")
  const [newCustBalAmt, setNewCustBalAmt] = useState("")
  const [creatingCustomer, setCreatingCustomer] = useState(false)

  const [stationId, setStationId] = useState<number>(() => stations[0]?.station_id || 0)
  const [pumpId, setPumpId] = useState<number>(0)
  const [attendantId, setAttendantId] = useState<number>(() => users[0]?.user_id || 0)
  const [entryMode, setEntryMode] = useState<"amount" | "liters">("amount")
  const [amountInput, setAmountInput] = useState<string>("")
  const [litersInput, setLitersInput] = useState<string>("")

  // Tender & Paid Amount Controls
  const [paymentMethod, setPaymentMethod] = useState<OfficeSaleTenderMode>("credit")
  const [paidInput, setPaidInput] = useState<string>("0")
  const [upfrontMethod, setUpfrontMethod] = useState<UpfrontTenderMode>("cash")
  const [mpesaCode, setMpesaCode] = useState<string>("")
  const [vehicleReg, setVehicleReg] = useState<string>("")
  const [saving, setSaving] = useState(false)
  const [savedReceipt, setSavedReceipt] = useState<CreditReceiptDocumentData | null>(null)

  useEffect(() => {
    if (initialCustomerId) {
      setCustomerId(initialCustomerId)
    } else if (customerId === 0 && activeCustomers.length > 0) {
      setCustomerId(activeCustomers[0].credit_customer_id)
    }
  }, [initialCustomerId, activeCustomers, customerId])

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

  const isCredit = paymentMethod === "credit"
  const taxCfg = useMemo(() => loadTaxConfig(), [])
  const fuelVatEnabled = isVatEnabledForCategory("fuel", taxCfg)
  const vatSplit = useMemo(
    () => computeInclusiveVat(computedAmount, fuelVatEnabled, taxCfg.vatRatePct),
    [computedAmount, fuelVatEnabled, taxCfg.vatRatePct]
  )

  const effectivePaidKes = useMemo(() => {
    if (!isCredit) return computedAmount
    const raw = parseFloat(paidInput)
    if (!Number.isFinite(raw) || raw <= 0) return 0
    return Math.min(computedAmount, raw)
  }, [isCredit, paidInput, computedAmount])

  const todayDebtKes = isCredit ? Math.max(0, computedAmount - effectivePaidKes) : 0
  const currentBalance = Number(selectedCustomer?.outstanding_balance || 0)
  const creditLimit = Number(selectedCustomer?.credit_limit || 0)
  const projectedBalance = currentBalance + todayDebtKes
  const availableCredit = creditLimit > 0 ? Math.max(0, creditLimit - projectedBalance) : null
  const overLimit = creditLimit > 0 && isCredit && projectedBalance > creditLimit

  const needsMpesaCode =
    paymentMethod === "mpesa" || (isCredit && effectivePaidKes > 0 && upfrontMethod === "mpesa")

  const canSubmit =
    Boolean(selectedCustomer) &&
    stationId > 0 &&
    pumpId > 0 &&
    attendantId > 0 &&
    computedAmount > 0 &&
    (!needsMpesaCode || mpesaCode.trim().length >= 4) &&
    !saving

  const handleQuickCreate = async () => {
    if (!onQuickAddCustomer || !newCustName.trim()) return
    setCreatingCustomer(true)
    try {
      const absAmt = Math.max(0, parseFloat(newCustBalAmt) || 0)
      const signedOpening =
        newCustBalMode === "owes_business"
          ? Number(absAmt.toFixed(2))
          : newCustBalMode === "business_owes"
          ? Number((-absAmt).toFixed(2))
          : 0

      const created = await onQuickAddCustomer({
        customerName: newCustName.trim(),
        phone: newCustPhone.trim(),
        creditLimit: parseFloat(newCustLimit) || 0,
        openingBalance: signedOpening,
      })
      if (created) {
        setCustomerId(created.credit_customer_id)
        setShowQuickAdd(false)
        setNewCustName("")
        setNewCustPhone("")
        setNewCustLimit("")
        setNewCustBalMode("zero")
        setNewCustBalAmt("")
      }
    } finally {
      setCreatingCustomer(false)
    }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedCustomer || !canSubmit) return
    setSaving(true)
    try {
      const docData = await onSubmit({
        customer: selectedCustomer,
        stationId,
        pumpId,
        fuelTypeId: selectedFuel?.fuel_type_id ?? selectedPump?.fuel_type_id ?? null,
        attendantId,
        pricePerLiter,
        amountKes: Number(computedAmount.toFixed(2)),
        litersSold: Number(computedLiters.toFixed(3)),
        paymentMethod,
        paidAmountKes: Number(effectivePaidKes.toFixed(2)),
        upfrontMethod,
        mpesaCode: mpesaCode.trim() ? mpesaCode.trim().toUpperCase() : null,
        vehicleReg: vehicleReg.trim() ? vehicleReg.trim().toUpperCase() : null,
      })
      if (docData) {
        setSavedReceipt(docData)
      } else {
        onClose()
      }
    } finally {
      setSaving(false)
    }
  }

  const resetForNext = () => {
    setSavedReceipt(null)
    setAmountInput("")
    setLitersInput("")
    setPaidInput("0")
    setMpesaCode("")
    setVehicleReg("")
  }

  return (
    <UltraModalShell
      open={true}
      onClose={onClose}
      maxWidth="max-w-3xl"
      gradient="linear-gradient(135deg, #071b45 0%, #5b21b6 54%, #059669 100%)"
      title={savedReceipt ? "Dispatch Recorded · Ready to Print" : "Record Office Customer / Credit Sale"}
      subtitle={
        savedReceipt
          ? `${savedReceipt.receiptNo} · Capture Super-Premium 80mm Thermal Receipt or A5 Invoice`
          : "Issue Fuel on Credit or Counter Tender (Cash / M-Pesa / Visa) with Paid Amount & Live Customer Credit Card"
      }
      icon={savedReceipt ? <ReceiptText className="w-5 h-5" /> : <CreditCard className="w-5 h-5" />}
      badge={
        <span className="px-2.5 py-1 rounded-full bg-white/15 border border-white/25 text-white text-[11px] font-bold">
          {savedReceipt ? (savedReceipt.paymentMethod === "credit" ? "CREDIT SALE RECEIPT" : "SALES RECEIPT") : "Office Dispatch & Receipt"}
        </span>
      }
    >
      {savedReceipt ? (
        <div className="p-5 sm:p-6 space-y-5">
          <div className="p-4 rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/90 to-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-black uppercase tracking-wider text-emerald-700">
                  {savedReceipt.paymentMethod === "credit" ? "CREDIT SALE RECEIPT READY" : "SALES RECEIPT READY"}
                </p>
                <h3 className="text-base font-black text-slate-900">
                  Sold To: {savedReceipt.customerName}
                </h3>
                <p className="text-xs text-slate-600 font-semibold">
                  {savedReceipt.stationName} · {savedReceipt.fuelName} ({savedReceipt.litersSold.toFixed(2)} L) · Ref:{" "}
                  <span className="font-mono font-bold text-purple-700">{savedReceipt.receiptNo}</span>
                </p>
              </div>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-[10px] font-bold uppercase text-slate-400">Gross Sale Total</p>
              <p className="text-lg font-black font-mono text-slate-900">{formatCurrency(savedReceipt.totalAmount)}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
              <p className="text-[10px] font-bold uppercase text-slate-400">Payment Mode</p>
              <p className="font-black text-slate-900 mt-0.5 uppercase">
                {savedReceipt.paymentMethod === "mpesa"
                  ? "M-Pesa"
                  : savedReceipt.paymentMethod === "card"
                  ? "Visa / Card"
                  : savedReceipt.paymentMethod === "cash"
                  ? "Cash"
                  : "Credit Account"}
              </p>
              {savedReceipt.mpesaCode && (
                <p className="text-[10px] font-mono font-bold text-emerald-700 mt-0.5">
                  Code: {savedReceipt.mpesaCode}
                </p>
              )}
            </div>
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200">
              <p className="text-[10px] font-bold uppercase text-emerald-700">Paid Amount</p>
              <p className="font-black font-mono text-emerald-800 text-sm mt-0.5">
                {formatCurrency(savedReceipt.paidAmount)}
              </p>
            </div>
            <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200">
              <p className="text-[10px] font-bold uppercase text-amber-700">Today&apos;s Debt</p>
              <p className="font-black font-mono text-amber-900 text-sm mt-0.5">
                {formatCurrency(savedReceipt.todayDebt)}
              </p>
            </div>
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200">
              <p className="text-[10px] font-bold uppercase text-rose-700">
                {savedReceipt.totalOutstandingDebt < -0.01 ? "Remaining Credit (Cr)" : "Total Outstanding Debt"}
              </p>
              <p
                className={`font-black font-mono text-sm mt-0.5 ${
                  savedReceipt.totalOutstandingDebt < -0.01 ? "text-teal-700" : "text-rose-800"
                }`}
              >
                {savedReceipt.totalOutstandingDebt < -0.01
                  ? `Cr ${formatCurrency(Math.abs(savedReceipt.totalOutstandingDebt))}`
                  : formatCurrency(savedReceipt.totalOutstandingDebt)}
              </p>
            </div>
          </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            {(() => {
              const postVat = resolveReceiptVat(savedReceipt).breakdown
              return (
                <div className="sm:col-span-2 p-2.5 rounded-xl bg-blue-50/80 border border-blue-200 text-xs flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-blue-900">
                    {postVat.isVatApplied
                      ? `VAT ${postVat.vatRatePct}% Inclusive Applied · Taxable Base: ${formatCurrency(postVat.netAmount)} · VAT: ${formatCurrency(postVat.vatAmount)}`
                      : `Tax Exempt (VAT ${taxCfg.vatRatePct}% Disabled for Fuel in Settings)`}
                  </span>
                </div>
              )
            })()}
            <button
              type="button"
              onClick={() => printCreditThermalReceipt(savedReceipt, { autoPrint: true, widthMm: 80 })}
              className="flex items-center justify-center gap-2.5 px-5 py-3.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-black shadow-lg transition"
            >
              <Printer className="w-4 h-4 text-emerald-400" />
              Print Thermal Receipt (80mm / 58mm)
            </button>
            <button
              type="button"
              onClick={() => printCreditA5Invoice(savedReceipt, { autoPrint: true, paperSize: "A5" })}
              className="flex items-center justify-center gap-2.5 px-5 py-3.5 rounded-2xl bg-gradient-to-r from-purple-700 via-indigo-700 to-blue-700 hover:opacity-95 text-white text-sm font-black shadow-lg transition"
            >
              <ReceiptText className="w-4 h-4 text-purple-200" />
              Print Super A5 Invoice
            </button>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={resetForNext}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Record Another Sale
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold"
            >
              Done &amp; Close
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSave} className="p-4 sm:p-5 space-y-4">
          {/* 1. Saved Credit Customer Picker + Quick Register + Customer Credits Card */}
          <div className="p-4 rounded-2xl border border-purple-200 bg-gradient-to-br from-purple-50/80 via-white to-indigo-50/60 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-extrabold uppercase tracking-wider text-purple-900 inline-flex items-center gap-1.5">
                <Landmark className="w-3.5 h-3.5 text-purple-700" /> Registered Customer (Sold To)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder="Filter name or phone..."
                  className="px-3 py-1.5 rounded-xl border border-purple-200 bg-white text-xs font-semibold outline-none focus:border-purple-500 sm:w-48"
                />
                {onQuickAddCustomer && (
                  <button
                    type="button"
                    onClick={() => setShowQuickAdd((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-[11px] font-bold transition shadow-xs"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    {showQuickAdd ? "Hide Form" : "New Customer"}
                  </button>
                )}
              </div>
            </div>

            {showQuickAdd && onQuickAddCustomer && (
              <div className="p-3 rounded-xl bg-white border border-purple-200 shadow-xs space-y-2.5">
                <p className="text-[10.5px] font-black uppercase text-purple-800 inline-flex items-center gap-1">
                  <Plus className="w-3 h-3" /> Quick Add Customer Account
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <input
                    type="text"
                    value={newCustName}
                    onChange={(e) => setNewCustName(e.target.value)}
                    placeholder="Customer / Company Name *"
                    className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold outline-none focus:border-purple-500"
                  />
                  <input
                    type="text"
                    value={newCustPhone}
                    onChange={(e) => setNewCustPhone(e.target.value)}
                    placeholder="Phone (e.g. 0722...)"
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold outline-none focus:border-purple-500"
                  />
                  <input
                    type="number"
                    min="0"
                    value={newCustLimit}
                    onChange={(e) => setNewCustLimit(e.target.value)}
                    placeholder="Limit KES (0=Unlim)"
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold outline-none focus:border-purple-500"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center pt-1">
                  <select
                    value={newCustBalMode}
                    onChange={(e) => setNewCustBalMode(e.target.value as "zero" | "owes_business" | "business_owes")}
                    className="sm:col-span-2 px-3 py-2 rounded-xl border border-blue-200 bg-blue-50/50 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
                  >
                    <option value="zero">Opening Balance: Settled (KES 0)</option>
                    <option value="owes_business">Owes Business (+) — Customer owes station</option>
                    <option value="business_owes">Has Overpayment / Credit (−) — Station owes customer</option>
                  </select>
                  {newCustBalMode !== "zero" && (
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={newCustBalAmt}
                      onChange={(e) => setNewCustBalAmt(e.target.value)}
                      placeholder={newCustBalMode === "business_owes" ? "Credit held (e.g. 5000)" : "Amount owed (KES)"}
                      className={`sm:col-span-2 px-3 py-2 rounded-xl border text-xs font-mono font-bold outline-none ${
                        newCustBalMode === "business_owes"
                          ? "border-emerald-300 bg-emerald-50/50 text-emerald-800"
                          : "border-rose-300 bg-rose-50/50 text-rose-800"
                      }`}
                    />
                  )}
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={creatingCustomer || !newCustName.trim()}
                    onClick={handleQuickCreate}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
                  >
                    {creatingCustomer ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                    Save &amp; Select Customer
                  </button>
                </div>
              </div>
            )}

            <select
              value={customerId}
              onChange={(e) => setCustomerId(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-purple-200 bg-white text-sm font-bold text-slate-900 outline-none focus:border-purple-500"
            >
              {filteredCustomers.length === 0 ? (
                <option value={0}>No active credit customers yet — click &quot;+ New Customer&quot; above</option>
              ) : (
                filteredCustomers.map((c) => {
                  const bal = Number(c.outstanding_balance || 0)
                  const balText =
                    bal < -0.01
                      ? `Has Credit: Cr ${formatCurrency(Math.abs(bal))}`
                      : `Owes: ${formatCurrency(bal)}`
                  return (
                    <option key={c.credit_customer_id} value={c.credit_customer_id}>
                      {c.customer_name.trim()} {c.phone ? `(${c.phone})` : ""} · {balText}
                    </option>
                  )
                })
              )}
            </select>

            {/* Live Customer Credits Summary Card */}
            {selectedCustomer && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                  <p className="text-[9.5px] font-bold uppercase text-slate-400">
                    {currentBalance < -0.01 ? "Previous Credit (Cr)" : "Previous Debt"}
                  </p>
                  <p className={`font-black font-mono mt-0.5 ${currentBalance < -0.01 ? "text-teal-700" : "text-slate-800"}`}>
                    {currentBalance < -0.01
                      ? `Cr ${formatCurrency(Math.abs(currentBalance))}`
                      : formatCurrency(currentBalance)}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-white border border-emerald-200">
                  <p className="text-[9.5px] font-bold uppercase text-emerald-700">Paid Today</p>
                  <p className="font-black font-mono text-emerald-700 mt-0.5">{formatCurrency(effectivePaidKes)}</p>
                </div>
                <div className="p-2.5 rounded-xl bg-white border border-amber-200">
                  <p className="text-[9.5px] font-bold uppercase text-amber-700">Today&apos;s Charge</p>
                  <p className="font-black font-mono text-amber-800 mt-0.5">{formatCurrency(todayDebtKes)}</p>
                </div>
                <div className="p-2.5 rounded-xl bg-white border border-rose-200">
                  <p className="text-[9.5px] font-bold uppercase text-rose-700">
                    {projectedBalance < -0.01 ? "Remaining Credit (Cr)" : "Total Outstanding"}
                  </p>
                  <p
                    className={`font-black font-mono mt-0.5 ${
                      projectedBalance < -0.01
                        ? "text-teal-700"
                        : overLimit
                        ? "text-amber-700"
                        : "text-rose-700"
                    }`}
                  >
                    {projectedBalance < -0.01
                      ? `Cr ${formatCurrency(Math.abs(projectedBalance))}`
                      : formatCurrency(projectedBalance)}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-white border border-purple-200">
                  <p className="text-[9.5px] font-bold uppercase text-purple-600">Credit Limit</p>
                  <p className="font-black font-mono text-purple-900 mt-0.5">
                    {creditLimit > 0 ? formatCurrency(creditLimit) : "Unlimited"}
                  </p>
                  {availableCredit !== null && (
                    <p className="text-[9.5px] font-semibold text-slate-500">Avail {formatCurrency(availableCredit)}</p>
                  )}
                </div>
              </div>
            )}

            {overLimit && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-300 text-amber-800 text-xs font-bold">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Projected total debt ({formatCurrency(projectedBalance)}) exceeds credit limit (
                {formatCurrency(creditLimit)}). Manager approval applies on submission.
              </div>
            )}
          </div>

          {/* 2. Station, Pump, Fuel & Attendant */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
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

            <div>
              <label className="block text-[10.5px] font-extrabold uppercase text-slate-500 mb-1 inline-flex items-center gap-1">
                <Car className="w-3 h-3 text-slate-500" /> Vehicle Reg (Opt)
              </label>
              <input
                type="text"
                value={vehicleReg}
                onChange={(e) => setVehicleReg(e.target.value)}
                placeholder="e.g. KDK 420B"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold uppercase text-slate-800 outline-none focus:border-purple-500"
              />
            </div>
          </div>

          {/* 3. Amount vs Liters Calculator */}
          <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase text-slate-700 inline-flex items-center gap-1.5">
                <Gauge className="w-3.5 h-3.5 text-purple-600" /> Fuel Quantity &amp; Total Sale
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
                    Gross Sale Amount (KES)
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
                <p className="text-[9.5px] font-semibold text-blue-700 mt-0.5">
                  {vatSplit.isVatApplied
                    ? `Net ${formatCurrency(vatSplit.netAmount)} + ${vatSplit.vatRatePct}% VAT ${formatCurrency(vatSplit.vatAmount)} (Incl.)`
                    : "Tax Exempt (VAT Off)"}
                </p>
              </div>
            </div>
          </div>

          {/* 4. Payment Tender & Paid Amount Controls */}
          <div className="p-4 rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-white via-emerald-50/30 to-blue-50/40 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase text-slate-800 inline-flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5 text-emerald-600" /> Payment Mode &amp; Paid Amount
              </span>
              <span className="text-[10.5px] font-bold text-slate-500">
                Receipt Header:{" "}
                <strong className={isCredit ? "text-purple-700" : "text-emerald-700"}>
                  {isCredit ? "CREDIT SALE RECEIPT" : "SALES RECEIPT"}
                </strong>
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {TENDER_MODES.map((tm) => {
                const Icon = tm.icon
                const active = paymentMethod === tm.id
                return (
                  <button
                    key={tm.id}
                    type="button"
                    onClick={() => {
                      setPaymentMethod(tm.id)
                      if (tm.id === "credit") setPaidInput("0")
                    }}
                    className={`p-2.5 rounded-xl border text-left transition flex items-start gap-2 ${
                      active ? tm.activeCls : "border-slate-200 bg-white hover:border-slate-300 text-slate-700"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-xs font-black leading-tight">{tm.label}</p>
                      <p className="text-[9.5px] opacity-75 truncate">{tm.sub}</p>
                    </div>
                  </button>
                )
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              {isCredit ? (
                <div className="sm:col-span-2 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <label className="text-[10.5px] font-black uppercase text-purple-900">
                      Customer Paid Now / Partial Deposit (KES)
                    </label>
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setPaidInput("0")}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition ${
                          effectivePaidKes === 0 ? "bg-purple-700 text-white" : "bg-slate-200/80 text-slate-700 hover:bg-slate-300"
                        }`}
                      >
                        Full Credit (0)
                      </button>
                      {[2000, 5000, 10000].map((presetAmt) => (
                        <button
                          key={presetAmt}
                          type="button"
                          disabled={computedAmount > 0 && presetAmt > computedAmount}
                          onClick={() => setPaidInput(String(presetAmt))}
                          className="px-2 py-0.5 rounded-lg bg-emerald-100 text-[10px] font-bold text-emerald-800 hover:bg-emerald-200 disabled:opacity-40"
                        >
                          +{presetAmt.toLocaleString("en-KE")}
                        </button>
                      ))}
                      <button
                        type="button"
                        disabled={computedAmount <= 0}
                        onClick={() => setPaidInput(String(Math.round(computedAmount * 0.5)))}
                        className="px-2 py-0.5 rounded-lg bg-blue-100 text-[10px] font-bold text-blue-800 hover:bg-blue-200 disabled:opacity-40"
                      >
                        50%
                      </button>
                    </div>
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max={computedAmount > 0 ? computedAmount : undefined}
                    value={paidInput}
                    onChange={(e) => setPaidInput(e.target.value)}
                    placeholder="Enter partial payment e.g. 5000 (leave 0 for full credit)"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-300 bg-white font-mono text-sm font-black text-emerald-800 outline-none focus:border-emerald-600"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-[10px] font-bold uppercase text-emerald-700 mb-1">
                    Paid Amount (Full Tender)
                  </label>
                  <div className="px-3.5 py-2.5 rounded-xl border border-emerald-300 bg-emerald-50 font-mono text-sm font-black text-emerald-800">
                    {formatCurrency(computedAmount)}
                  </div>
                </div>
              )}

              {isCredit && (
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    {effectivePaidKes > 0 ? "Deposit Paid Via" : "Deposit Channel (If Paying Part)"}
                  </label>
                  <select
                    value={upfrontMethod}
                    disabled={effectivePaidKes <= 0}
                    onChange={(e) => setUpfrontMethod(e.target.value as UpfrontTenderMode)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 outline-none focus:border-emerald-500 disabled:opacity-50"
                  >
                    <option value="cash">Cash Counter</option>
                    <option value="mpesa">M-Pesa Code</option>
                    <option value="card">Visa / Card</option>
                  </select>
                </div>
              )}

              {(needsMpesaCode || paymentMethod === "card" || (isCredit && effectivePaidKes > 0 && upfrontMethod === "card")) && (
                <div className="sm:col-span-3">
                  <label className="block text-[10px] font-bold uppercase text-emerald-700 mb-1">
                    {needsMpesaCode ? "M-Pesa Confirmation Code *" : "Visa / Card Auth Slip Ref (Opt)"}
                  </label>
                  <input
                    type="text"
                    required={needsMpesaCode}
                    value={mpesaCode}
                    onChange={(e) => setMpesaCode(e.target.value.toUpperCase())}
                    placeholder={needsMpesaCode ? "e.g. UL49K8M2PQ" : "e.g. VISA-8842"}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-300 bg-white font-mono text-sm font-black uppercase text-slate-900 outline-none focus:border-emerald-600"
                  />
                </div>
              )}
            </div>

            {isCredit && computedAmount > 0 && (
              <div className="p-2.5 rounded-xl bg-white border border-purple-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-bold text-slate-700">
                  Sold: <strong className="font-mono text-slate-900">{formatCurrency(computedAmount)}</strong>
                  {" − "}
                  Paid Now: <strong className="font-mono text-emerald-700">{formatCurrency(effectivePaidKes)}</strong>
                  {" = "}
                  Today&apos;s Added Debt: <strong className="font-mono text-rose-700">{formatCurrency(todayDebtKes)}</strong>
                </span>
                {selectedCustomer && (
                  <span className={`font-black font-mono ${projectedBalance < -0.01 ? "text-teal-700" : "text-purple-900"}`}>
                    {projectedBalance < -0.01
                      ? `Remaining Customer Credit: Cr ${formatCurrency(Math.abs(projectedBalance))}`
                      : `New Total Debt: ${formatCurrency(projectedBalance)}`}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <div className="text-xs font-semibold text-slate-500">
              {isCredit ? (
                <span>
                  Today Debt: <strong className="font-mono text-rose-700">{formatCurrency(todayDebtKes)}</strong> · Paid:{" "}
                  <strong className="font-mono text-emerald-700">{formatCurrency(effectivePaidKes)}</strong>
                </span>
              ) : (
                <span>
                  Settled immediately via{" "}
                  <strong className="text-emerald-700 uppercase">
                    {paymentMethod === "mpesa" ? `M-Pesa (${mpesaCode || "Code req"})` : paymentMethod === "card" ? "Visa / Card" : "Cash"}
                  </strong>
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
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
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-700 via-indigo-700 to-emerald-600 text-white text-xs font-extrabold shadow-md hover:opacity-95 disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                Save &amp; Open Thermal / A5 Receipt ({formatCurrency(computedAmount)})
              </button>
            </div>
          </div>
        </form>
      )}
    </UltraModalShell>
  )
}
