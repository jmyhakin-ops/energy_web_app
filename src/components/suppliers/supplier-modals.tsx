"use client"

import React, { useEffect, useMemo, useState } from "react"
import {
  AlertCircle,
  Banknote,
  Building2,
  Calendar,
  CheckCircle2,
  CreditCard,
  FileText,
  Fuel,
  Landmark,
  Layers,
  Percent,
  Plus,
  Printer,
  Receipt,
  Save,
  Scissors,
  ShieldCheck,
  Smartphone,
  Split,
  Trash2,
  Truck,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { UltraModalShell } from "@/components/ui/ultra-modal-shell"
import { toast } from "@/components/ui/toast"
import { KENYA_BANKS } from "@/components/banking/banking-modals"
import { formatExactPrice, getErrorMessage } from "@/lib/utils"
import {
  type ChequeStatusType,
  type CreateSupplierPaymentInput,
  type EnrichedSupplierAccount,
  type PayableBillItem,
  type PaymentMethodType,
  type RefillInputRow,
  type SplitInvoiceLineInput,
  type SupplierCategory,
  type SupplierPaymentRecord,
  type SupplierRecord,
  type WhtBasisType,
  calculateKenyaWht,
  roundMoney,
} from "@/lib/suppliers-ap"
import { printSupplierPaymentVoucherA4, printSupplierStatementA4 } from "@/lib/suppliers-ap-export"

const CATEGORY_OPTIONS: Array<{ id: SupplierCategory; label: string }> = [
  { id: "fuel_omc", label: "Fuel OMC / Depot" },
  { id: "lubes", label: "Lubricants Supplier" },
  { id: "lpg_gas", label: "LPG Gas Distributor" },
  { id: "transport", label: "Tanker Transport / Haulage" },
  { id: "services", label: "Maintenance / Contractor" },
  { id: "other", label: "Other Vendor" },
]

function todayIso(): string {
  const eat = new Date(Date.now() + 3 * 3600_000)
  return eat.toISOString().slice(0, 10)
}

function addDaysToIso(iso: string, days: number): string {
  const dt = new Date(`${iso || todayIso()}T12:00:00Z`)
  dt.setUTCDate(dt.getUTCDate() + days)
  return dt.toISOString().slice(0, 10)
}

const inputCls =
  "w-full px-3 py-2 rounded-xl border border-slate-200/90 bg-[#f8fbff] text-xs font-semibold text-slate-900 placeholder-slate-400 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 outline-none transition"

// ==================== 1. ADD / EDIT SUPPLIER MODAL ====================

export function SupplierFormModal({
  open,
  supplier,
  suggestedName,
  onSave,
  onClose,
}: {
  open: boolean
  supplier?: SupplierRecord | null
  suggestedName?: string
  onSave: (
    data: Omit<SupplierRecord, "supplier_id" | "created_at" | "supplier_code"> & {
      supplier_id?: number
      supplier_code?: string
    }
  ) => Promise<void>
  onClose: () => void
}) {
  const isEditing = Boolean(supplier && supplier.supplier_id > 0)
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState("")
  const [code, setCode] = useState("")
  const [category, setCategory] = useState<SupplierCategory>("fuel_omc")
  const [kraPin, setKraPin] = useState("")
  const [epraLicense, setEpraLicense] = useState("")
  const [contactPerson, setContactPerson] = useState("")
  const [phone, setPhone] = useState("")
  const [email, setEmail] = useState("")
  const [address, setAddress] = useState("")
  const [bankName, setBankName] = useState(KENYA_BANKS[0])
  const [bankBranch, setBankBranch] = useState("")
  const [bankAcct, setBankAcct] = useState("")
  const [mpesaPaybill, setMpesaPaybill] = useState("")
  const [termsDays, setTermsDays] = useState("14")
  const [defaultWht, setDefaultWht] = useState("2")
  const [whtExempt, setWhtExempt] = useState(false)
  const [openingBal, setOpeningBal] = useState("0")
  const [creditLimit, setCreditLimit] = useState("0")
  const [isActive, setIsActive] = useState(true)
  const [notes, setNotes] = useState("")

  useEffect(() => {
    if (!open) return
    if (supplier) {
      setName(supplier.supplier_name || "")
      setCode(supplier.supplier_id > 0 ? supplier.supplier_code : "")
      setCategory(supplier.category || "fuel_omc")
      setKraPin(supplier.kra_pin || "")
      setEpraLicense(supplier.epra_license || "")
      setContactPerson(supplier.contact_person || "")
      setPhone(supplier.phone || "")
      setEmail(supplier.email || "")
      setAddress(supplier.physical_address || "")
      setBankName(supplier.bank_name || KENYA_BANKS[0])
      setBankBranch(supplier.bank_branch || "")
      setBankAcct(supplier.bank_account_no || "")
      setMpesaPaybill(supplier.mpesa_paybill_till || "")
      setTermsDays(String(supplier.payment_terms_days ?? 14))
      setDefaultWht(String(supplier.default_wht_rate ?? 2))
      setWhtExempt(Boolean(supplier.wht_exempt))
      setOpeningBal(String(supplier.opening_balance ?? 0))
      setCreditLimit(String(supplier.credit_limit ?? 0))
      setIsActive(supplier.is_active !== false)
      setNotes(supplier.notes || "")
    } else {
      setName(suggestedName || "")
      setCode("")
      setCategory("fuel_omc")
      setKraPin("")
      setEpraLicense("")
      setContactPerson("")
      setPhone("")
      setEmail("")
      setAddress("")
      setBankName(KENYA_BANKS[0])
      setBankBranch("")
      setBankAcct("")
      setMpesaPaybill("")
      setTermsDays("14")
      setDefaultWht("2")
      setWhtExempt(false)
      setOpeningBal("0")
      setCreditLimit("0")
      setIsActive(true)
      setNotes("")
    }
  }, [open, supplier, suggestedName])

  if (!open) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      toast.error("Supplier Name Required", "Enter the supplier or OMC company name")
      return
    }
    setSaving(true)
    try {
      await onSave({
        ...(isEditing && supplier ? { supplier_id: supplier.supplier_id, supplier_code: code || supplier.supplier_code } : code ? { supplier_code: code } : {}),
        supplier_name: name.trim(),
        category,
        kra_pin: kraPin.trim().toUpperCase() || null,
        epra_license: epraLicense.trim() || null,
        contact_person: contactPerson.trim() || null,
        phone: phone.trim() || null,
        email: email.trim() || null,
        physical_address: address.trim() || null,
        bank_name: bankName.trim() || null,
        bank_branch: bankBranch.trim() || null,
        bank_account_no: bankAcct.trim() || null,
        mpesa_paybill_till: mpesaPaybill.trim() || null,
        payment_terms_days: Math.max(0, Number(termsDays) || 0),
        default_wht_rate: Math.max(0, Number(defaultWht) || 0),
        wht_exempt: whtExempt,
        opening_balance: roundMoney(Number(openingBal) || 0),
        credit_limit: roundMoney(Number(creditLimit) || 0),
        is_active: isActive,
        notes: notes.trim() || null,
      })
      onClose()
    } catch (err) {
      toast.error("Save Failed", getErrorMessage(err, "Could not save supplier"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <UltraModalShell
      open={open}
      onClose={onClose}
      maxWidth="max-w-3xl"
      gradient="linear-gradient(135deg, #071b45 0%, #1d4ed8 55%, #059669 100%)"
      icon={<Truck className="w-5 h-5 text-emerald-300" />}
      title={isEditing ? `Edit Supplier · ${supplier?.supplier_name}` : "Register Petroleum / Station Supplier"}
      subtitle="Appears automatically in Refills Dropdown, Invoices Split, Cheques & KRA WHT Schedules"
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-[10px] font-black uppercase">
          {isEditing ? supplier?.supplier_code : "NEW VENDOR"}
        </span>
      }
      footer={
        <>
          <span className="text-[11px] font-semibold text-slate-500">
            Active suppliers sync into Fuel Refills dropdown &amp; Payables
          </span>
          <div className="flex items-center gap-2 ml-auto">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" form="supplier-form" variant="aurora" size="sm" loading={saving}>
              <Save className="w-3.5 h-3.5" /> {isEditing ? "Update Supplier" : "Save Supplier"}
            </Button>
          </div>
        </>
      }
    >
      <form id="supplier-form" onSubmit={handleSubmit} className="p-5 space-y-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3 shadow-xs">
          <p className="text-[10.5px] font-black uppercase tracking-wider text-blue-700 flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5" /> Supplier Identity &amp; KRA / EPRA Compliance
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[10.5px] font-bold text-slate-600 mb-1">Supplier / Company Name *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. TotalEnergies Marketing Kenya / Rubis Energy / Vivo"
                className={inputCls}
                required
              />
            </div>
            <div>
              <label className="block text-[10.5px] font-bold text-slate-600 mb-1">Category</label>
              <select value={category} onChange={(e) => setCategory(e.target.value as SupplierCategory)} className={inputCls}>
                {CATEGORY_OPTIONS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[10.5px] font-bold text-slate-600 mb-1">KRA PIN (For WHT Cert)</label>
              <input
                type="text"
                value={kraPin}
                onChange={(e) => setKraPin(e.target.value.toUpperCase())}
                placeholder="e.g. P051234567A"
                className={`${inputCls} font-mono uppercase`}
              />
            </div>
            <div>
              <label className="block text-[10.5px] font-bold text-slate-600 mb-1">EPRA License / Account No.</label>
              <input
                type="text"
                value={epraLicense}
                onChange={(e) => setEpraLicense(e.target.value)}
                placeholder="e.g. EPRA/PET/2026/..."
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[10.5px] font-bold text-slate-600 mb-1">Supplier Code</label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="Auto e.g. SUP-001"
                className={`${inputCls} font-mono`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[10.5px] font-bold text-slate-600 mb-1">Account Rep / Contact Person</label>
              <input type="text" value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} placeholder="Contact name" className={inputCls} />
            </div>
            <div>
              <label className="block text-[10.5px] font-bold text-slate-600 mb-1">Phone Number</label>
              <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+254 7..." className={inputCls} />
            </div>
            <div>
              <label className="block text-[10.5px] font-bold text-slate-600 mb-1">Email (Remittance Advice)</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="accounts@supplier.co.ke" className={inputCls} />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3 shadow-xs">
          <p className="text-[10.5px] font-black uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
            <Landmark className="w-3.5 h-3.5" /> Banking, Cheques &amp; KRA Withholding Defaults
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[10.5px] font-bold text-slate-600 mb-1">Bank Name</label>
              <input list="ke-banks-list" value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="KCB / Equity / NCBA" className={inputCls} />
              <datalist id="ke-banks-list">
                {KENYA_BANKS.map((b) => (
                  <option key={b} value={b} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-[10.5px] font-bold text-slate-600 mb-1">Branch</label>
              <input type="text" value={bankBranch} onChange={(e) => setBankBranch(e.target.value)} placeholder="Moi Ave / Upper Hill" className={inputCls} />
            </div>
            <div>
              <label className="block text-[10.5px] font-bold text-slate-600 mb-1">Account No.</label>
              <input type="text" value={bankAcct} onChange={(e) => setBankAcct(e.target.value)} placeholder="Account number" className={`${inputCls} font-mono`} />
            </div>
            <div>
              <label className="block text-[10.5px] font-bold text-slate-600 mb-1">M-Pesa Paybill / Till</label>
              <input type="text" value={mpesaPaybill} onChange={(e) => setMpesaPaybill(e.target.value)} placeholder="e.g. 522522#12345" className={`${inputCls} font-mono`} />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[10.5px] font-bold text-slate-600 mb-1">Terms (Days)</label>
              <input type="number" min="0" value={termsDays} onChange={(e) => setTermsDays(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="block text-[10.5px] font-bold text-slate-600 mb-1">Default WHT Rate (%)</label>
              <input type="number" step="0.1" min="0" max="30" value={defaultWht} onChange={(e) => setDefaultWht(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="block text-[10.5px] font-bold text-slate-600 mb-1">Opening Bal (KES)</label>
              <input type="number" step="0.01" value={openingBal} onChange={(e) => setOpeningBal(e.target.value)} className={`${inputCls} font-mono`} />
            </div>
            <div>
              <label className="block text-[10.5px] font-bold text-slate-600 mb-1">Credit Line (KES)</label>
              <input type="number" step="0.01" value={creditLimit} onChange={(e) => setCreditLimit(e.target.value)} className={`${inputCls} font-mono`} />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="rounded border-slate-300 text-emerald-600" />
                Active (Show in Refills Dropdown)
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input type="checkbox" checked={whtExempt} onChange={(e) => setWhtExempt(e.target.checked)} className="rounded border-slate-300 text-amber-600" />
                WHT Exempt Supplier
              </label>
            </div>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notes / depot instructions..."
              className="flex-1 min-w-[200px] px-3 py-1.5 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs outline-none"
            />
          </div>
        </div>
      </form>
    </UltraModalShell>
  )
}

// ==================== 2. BREAK REFILL INTO MULTIPLE INVOICES MODAL ====================

interface EditableSplitRow {
  key: string
  invoice_no: string
  invoice_type: string
  description: string
  grossText: string
  whtRateText: string
  dueDate: string
}

export function SplitRefillInvoicesModal({
  open,
  refill,
  existingSplitCount,
  onSave,
  onClose,
}: {
  open: boolean
  refill: RefillInputRow | null
  existingSplitCount?: number
  onSave: (params: {
    refill: RefillInputRow
    supplierId: number | null
    supplierName: string
    invoiceDate: string
    lines: SplitInvoiceLineInput[]
    replaceExistingForRefill: boolean
  }) => Promise<void>
  onClose: () => void
}) {
  const [saving, setSaving] = useState(false)
  const [invoiceDate, setInvoiceDate] = useState(todayIso())
  const [rows, setRows] = useState<EditableSplitRow[]>([])

  const refillGross = useMemo(() => {
    if (!refill) return 0
    return roundMoney(
      refill.total_cost != null && refill.total_cost > 0
        ? Number(refill.total_cost)
        : Number(refill.quantity_liters || 0) * Number(refill.cost_per_liter || 0)
    )
  }, [refill])

  const applyPreset = (preset: "whvat_hold" | "base_plus_vat" | "fifty_fifty" | "three_tranches") => {
    if (!refill) return
    const code = refill.refill_code
    const baseDt = refill.delivery_date?.slice(0, 10) || todayIso()
    if (preset === "whvat_hold") {
      // Kenya WHVAT 2% on 16% VAT base: Net Principal Cheque vs Separate WHT Withholding Tranche
      const taxBase = roundMoney(refillGross / 1.16)
      const whvat = roundMoney(taxBase * 0.02)
      const netSupplier = roundMoney(refillGross - whvat)
      setRows([
        {
          key: "p1",
          invoice_no: `${code}-A`,
          invoice_type: "fuel_principal",
          description: "Net Supplier Cheque Tranche (After 2% WH-VAT Hold)",
          grossText: netSupplier.toFixed(2),
          whtRateText: "0",
          dueDate: baseDt,
        },
        {
          key: "p2",
          invoice_no: `${code}-WHT`,
          invoice_type: "vat_wht_tranche",
          description: "KRA Withholding Tax / WH-VAT Hold Tranche (Settled via WHT Cert)",
          grossText: whvat.toFixed(2),
          whtRateText: "100",
          dueDate: addDaysToIso(baseDt, 20),
        },
      ])
    } else if (preset === "base_plus_vat") {
      const base = roundMoney(refillGross / 1.16)
      const vatPart = roundMoney(refillGross - base)
      setRows([
        {
          key: "b1",
          invoice_no: `${code}-BASE`,
          invoice_type: "fuel_principal",
          description: "Excl. Fuel Supply Invoice Tranche",
          grossText: base.toFixed(2),
          whtRateText: "2",
          dueDate: addDaysToIso(baseDt, 7),
        },
        {
          key: "b2",
          invoice_no: `${code}-TAX`,
          invoice_type: "vat_wht_tranche",
          description: "VAT / Depot Levy / WHT Component",
          grossText: vatPart.toFixed(2),
          whtRateText: "0",
          dueDate: addDaysToIso(baseDt, 21),
        },
      ])
    } else if (preset === "fifty_fifty") {
      const p1 = roundMoney(refillGross * 0.5)
      const p2 = roundMoney(refillGross - p1)
      setRows([
        {
          key: "h1",
          invoice_no: `${code}-INV1`,
          invoice_type: "fuel_split",
          description: "50% Tranche 1 (Cheque #1)",
          grossText: p1.toFixed(2),
          whtRateText: "0",
          dueDate: baseDt,
        },
        {
          key: "h2",
          invoice_no: `${code}-INV2`,
          invoice_type: "fuel_split",
          description: "50% Tranche 2 (Balance / WHT Cheque)",
          grossText: p2.toFixed(2),
          whtRateText: "2",
          dueDate: addDaysToIso(baseDt, 14),
        },
      ])
    } else {
      const p1 = roundMoney(refillGross * 0.4)
      const p2 = roundMoney(refillGross * 0.4)
      const p3 = roundMoney(refillGross - p1 - p2)
      setRows([
        {
          key: "t1",
          invoice_no: `${code}-T1`,
          invoice_type: "fuel_split",
          description: "Installment 1 (40%)",
          grossText: p1.toFixed(2),
          whtRateText: "0",
          dueDate: baseDt,
        },
        {
          key: "t2",
          invoice_no: `${code}-T2`,
          invoice_type: "fuel_split",
          description: "Installment 2 (40%)",
          grossText: p2.toFixed(2),
          whtRateText: "0",
          dueDate: addDaysToIso(baseDt, 7),
        },
        {
          key: "t3",
          invoice_no: `${code}-T3-WHT`,
          invoice_type: "vat_wht_tranche",
          description: "Final 20% + WHT Reconciliation Tranche",
          grossText: p3.toFixed(2),
          whtRateText: "2",
          dueDate: addDaysToIso(baseDt, 21),
        },
      ])
    }
  }

  useEffect(() => {
    if (!open || !refill) return
    setInvoiceDate(refill.delivery_date?.slice(0, 10) || todayIso())
    applyPreset("whvat_hold")
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, refill?.refill_id])

  if (!open || !refill) return null

  const allocatedSum = roundMoney(rows.reduce((s, r) => s + (parseFloat(r.grossText) || 0), 0))
  const unallocated = roundMoney(refillGross - allocatedSum)

  const handleAutoBalanceLast = () => {
    if (rows.length === 0) return
    const others = roundMoney(rows.slice(0, -1).reduce((s, r) => s + (parseFloat(r.grossText) || 0), 0))
    const rem = Math.max(0, roundMoney(refillGross - others))
    setRows((prev) => prev.map((r, i) => (i === prev.length - 1 ? { ...r, grossText: rem.toFixed(2) } : r)))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const valid = rows.filter((r) => (parseFloat(r.grossText) || 0) > 0)
    if (valid.length < 1) {
      toast.error("No Split Rows", "Enter positive amounts for the split invoices")
      return
    }
    setSaving(true)
    try {
      await onSave({
        refill,
        supplierId: refill.supplier_id ?? null,
        supplierName: refill.supplier_name || "Unspecified Supplier",
        invoiceDate,
        lines: valid.map((r) => ({
          invoice_no: r.invoice_no,
          invoice_type: r.invoice_type,
          description: r.description,
          gross_amount: roundMoney(parseFloat(r.grossText) || 0),
          default_wht_rate: Number(r.whtRateText) || 0,
          due_date: r.dueDate || null,
        })),
        replaceExistingForRefill: Boolean(existingSplitCount && existingSplitCount > 0),
      })
      onClose()
    } catch (err) {
      toast.error("Split Failed", getErrorMessage(err, "Could not split purchase into invoices"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <UltraModalShell
      open={open}
      onClose={onClose}
      maxWidth="max-w-4xl"
      gradient="linear-gradient(135deg, #071b45 0%, #7c3aed 55%, #1d4ed8 100%)"
      icon={<Split className="w-5 h-5 text-amber-300" />}
      title={`Break Purchase into Invoices · ${refill.refill_code}`}
      subtitle={`${refill.supplier_name || "Supplier"} · Total Purchase: ${formatExactPrice(refillGross)}`}
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-[10px] font-black uppercase">
          {rows.length} INVOICES
        </span>
      }
      footer={
        <>
          <div className="text-xs font-bold flex items-center gap-2">
            <span>Split Sum: <strong className="font-mono">{formatExactPrice(allocatedSum)}</strong></span>
            <span className={Math.abs(unallocated) <= 0.02 ? "text-emerald-700" : "text-rose-600"}>
              ({unallocated === 0 ? "Exact 0.00 Match ✓" : `Diff: ${formatExactPrice(unallocated, { signed: true })}`})
            </span>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" form="split-inv-form" variant="aurora" size="sm" loading={saving}>
              <Scissors className="w-3.5 h-3.5" /> Save {rows.length} Invoices
            </Button>
          </div>
        </>
      }
    >
      <form id="split-inv-form" onSubmit={handleSubmit} className="p-5 space-y-4">
        <div className="rounded-2xl bg-indigo-50/90 border border-indigo-200 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <p className="font-black text-indigo-950">Smart Presets for {formatExactPrice(refillGross)} (Withholding &amp; Staggered Cheques)</p>
            <p className="text-[11px] text-indigo-800">
              Break down a single tanker bill into separate invoices so Cheques &amp; KRA WHT can be paid on different dates without losing balance accuracy.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => applyPreset("whvat_hold")} className="px-2.5 py-1 rounded-full bg-indigo-600 text-white text-[10.5px] font-bold hover:bg-indigo-700">
              Supplier Net + 2% WH-VAT Hold
            </button>
            <button type="button" onClick={() => applyPreset("base_plus_vat")} className="px-2.5 py-1 rounded-full bg-white border border-indigo-300 text-indigo-800 text-[10.5px] font-bold hover:bg-indigo-100">
              Excl. Base + VAT Tranche
            </button>
            <button type="button" onClick={() => applyPreset("fifty_fifty")} className="px-2.5 py-1 rounded-full bg-white border border-indigo-300 text-indigo-800 text-[10.5px] font-bold hover:bg-indigo-100">
              50% / 50% (2 Cheques)
            </button>
            <button type="button" onClick={() => applyPreset("three_tranches")} className="px-2.5 py-1 rounded-full bg-white border border-indigo-300 text-indigo-800 text-[10.5px] font-bold hover:bg-indigo-100">
              40% / 40% / 20%
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-bold text-slate-600">Invoice Batch Date:</label>
            <input type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold" />
          </div>
          <div className="flex items-center gap-2">
            {Math.abs(unallocated) > 0.01 && (
              <button type="button" onClick={handleAutoBalanceLast} className="px-3 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-black">
                Adjust Last Row to Match Exact Total
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                setRows((prev) => [
                  ...prev,
                  {
                    key: `r-${Date.now()}`,
                    invoice_no: `${refill.refill_code}-${prev.length + 1}`,
                    invoice_type: "fuel_split",
                    description: `Invoice Tranche ${prev.length + 1}`,
                    grossText: Math.max(0, unallocated).toFixed(2),
                    whtRateText: "0",
                    dueDate: todayIso(),
                  },
                ])
              }
              className="px-3 py-1 rounded-full bg-blue-600 text-white text-[11px] font-bold inline-flex items-center gap-1 hover:bg-blue-700"
            >
              <Plus className="w-3 h-3" /> Add Invoice Row
            </button>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <table className="w-full text-xs">
            <thead className="bg-slate-900 text-white text-[10px] uppercase">
              <tr>
                <th className="py-2 px-3 text-left">Invoice No *</th>
                <th className="py-2 px-2 text-left">Category</th>
                <th className="py-2 px-2 text-left">Description / Purpose</th>
                <th className="py-2 px-2 text-left w-32">Due Date</th>
                <th className="py-2 px-2 text-right w-36">Amount (KES) *</th>
                <th className="py-2 px-2 w-8" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r, idx) => (
                <tr key={r.key} className="hover:bg-blue-50/40">
                  <td className="py-2 px-3">
                    <input
                      type="text"
                      value={r.invoice_no}
                      onChange={(e) => setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, invoice_no: e.target.value } : x)))}
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-[#f8fbff] font-mono font-bold text-xs"
                      required
                    />
                  </td>
                  <td className="py-2 px-2">
                    <select
                      value={r.invoice_type}
                      onChange={(e) => setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, invoice_type: e.target.value } : x)))}
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-[#f8fbff] text-xs font-semibold"
                    >
                      <option value="fuel_principal">Principal Fuel</option>
                      <option value="vat_wht_tranche">VAT / WHT Hold</option>
                      <option value="fuel_split">Split Installment</option>
                      <option value="transport">Transport / Depot</option>
                    </select>
                  </td>
                  <td className="py-2 px-2">
                    <input
                      type="text"
                      value={r.description}
                      onChange={(e) => setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)))}
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-[#f8fbff] text-xs"
                    />
                  </td>
                  <td className="py-2 px-2">
                    <input
                      type="date"
                      value={r.dueDate}
                      onChange={(e) => setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, dueDate: e.target.value } : x)))}
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-[#f8fbff] text-xs"
                    />
                  </td>
                  <td className="py-2 px-2">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={r.grossText}
                      onChange={(e) => {
                        if (e.target.value === "" || /^\d*\.?\d{0,2}$/.test(e.target.value)) {
                          setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, grossText: e.target.value } : x)))
                        }
                      }}
                      className="w-full px-2 py-1.5 rounded-lg border border-blue-200 bg-white font-mono font-black text-right text-xs text-slate-900"
                    />
                  </td>
                  <td className="py-2 px-2 text-center">
                    {rows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-rose-500 hover:text-rose-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </form>
    </UltraModalShell>
  )
}

// ==================== 3. MAKE SUPPLIER PAYMENT (CHEQUES, PARTIAL & WHT) MODAL ====================

interface ChequeDraftLine {
  key: string
  chequeNumber: string
  chequeBank: string
  chequeBranch: string
  chequeDate: string
  chequeStatus: ChequeStatusType
  amountText: string
}

export function MakeSupplierPaymentModal({
  open,
  accounts,
  allBills,
  initialSupplierName,
  initialBill,
  paidByName,
  onSavePayments,
  onClose,
}: {
  open: boolean
  accounts: EnrichedSupplierAccount[]
  allBills: PayableBillItem[]
  initialSupplierName?: string | null
  initialBill?: PayableBillItem | null
  paidByName: string
  onSavePayments: (inputs: CreateSupplierPaymentInput[], printVoucher: boolean) => Promise<SupplierPaymentRecord[]>
  onClose: () => void
}) {
  const [saving, setSaving] = useState(false)
  const [supplierKey, setSupplierKey] = useState<string>("")
  const [selectedBillKeys, setSelectedBillKeys] = useState<string[]>([])
  const [paymentDate, setPaymentDate] = useState(todayIso())
  const [grossSettledText, setGrossSettledText] = useState("")
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>("cheque")

  // Kenya WHT state
  const [whtBasis, setWhtBasis] = useState<WhtBasisType>("none")
  const [customWhtPctText, setCustomWhtPctText] = useState("2")
  const [exactWhtKesText, setExactWhtKesText] = useState("0")
  const [whtAlreadyRemitted, setWhtAlreadyRemitted] = useState(false)
  const [whtCertNo, setWhtCertNo] = useState("")
  const [whtPrn, setWhtPrn] = useState("")

  // Non-cheque reference & notes
  const [referenceNo, setReferenceNo] = useState("")
  const [notes, setNotes] = useState("")
  const [printOnSave, setPrintOnSave] = useState(true)

  // Multi-cheque split lines
  const [cheques, setCheques] = useState<ChequeDraftLine[]>([])

  const selectedAccount = useMemo(
    () => accounts.find((a) => a.key === supplierKey) || accounts[0] || null,
    [accounts, supplierKey]
  )

  const supplierOpenBills = useMemo(() => {
    if (!selectedAccount) return []
    return allBills.filter((b) => b.supplierName.toLowerCase() === selectedAccount.supplier.supplier_name.toLowerCase() && b.remainingBalance > 0.01)
  }, [allBills, selectedAccount])

  useEffect(() => {
    if (!open) return
    const targetAcc =
      (initialBill && accounts.find((a) => a.supplier.supplier_name.toLowerCase() === initialBill.supplierName.toLowerCase())) ||
      (initialSupplierName && accounts.find((a) => a.supplier.supplier_name.toLowerCase() === initialSupplierName.toLowerCase())) ||
      accounts.find((a) => a.outstandingBalance > 0.01) ||
      accounts[0]

    const nextKey = targetAcc?.key || ""
    setSupplierKey(nextKey)
    setPaymentDate(todayIso())
    setPaymentMethod("cheque")
    setWhtBasis("none")
    setCustomWhtPctText(String(targetAcc?.supplier.default_wht_rate || 2))
    setExactWhtKesText("0")
    setWhtAlreadyRemitted(false)
    setWhtCertNo("")
    setWhtPrn("")
    setReferenceNo("")
    setNotes("")

    if (initialBill) {
      setSelectedBillKeys([initialBill.billKey])
      setGrossSettledText(initialBill.remainingBalance.toFixed(2))
      setCheques([
        {
          key: "chq-1",
          chequeNumber: "",
          chequeBank: KENYA_BANKS[0],
          chequeBranch: "",
          chequeDate: todayIso(),
          chequeStatus: "issued",
          amountText: initialBill.remainingBalance.toFixed(2),
        },
      ])
    } else if (targetAcc) {
      const openBillsForTarget = allBills.filter(
        (b) => b.supplierName.toLowerCase() === targetAcc.supplier.supplier_name.toLowerCase() && b.remainingBalance > 0.01
      )
      const firstBill = openBillsForTarget[0]
      setSelectedBillKeys(firstBill ? [firstBill.billKey] : [])
      const defaultAmt = firstBill ? firstBill.remainingBalance : Math.max(0, targetAcc.outstandingBalance)
      setGrossSettledText(defaultAmt > 0 ? defaultAmt.toFixed(2) : "")
      setCheques([
        {
          key: "chq-1",
          chequeNumber: "",
          chequeBank: KENYA_BANKS[0],
          chequeBranch: "",
          chequeDate: todayIso(),
          chequeStatus: "issued",
          amountText: defaultAmt > 0 ? defaultAmt.toFixed(2) : "",
        },
      ])
    }
  }, [open, initialBill, initialSupplierName, accounts, allBills])

  const grossSettled = roundMoney(parseFloat(grossSettledText) || 0)

  const whtCalc = useMemo(() => {
    if (paymentMethod === "wht_only") {
      return {
        whtAmount: grossSettled,
        effectiveRatePct: 100,
        netPayableToSupplier: 0,
        taxBaseAmount: grossSettled,
        label: "100% WHT Certificate Settlement",
      }
    }
    return calculateKenyaWht({
      grossSettled,
      basis: whtBasis,
      customPct: parseFloat(customWhtPctText) || 0,
      exactWhtKes: parseFloat(exactWhtKesText) || 0,
    })
  }, [paymentMethod, grossSettled, whtBasis, customWhtPctText, exactWhtKesText])

  // Sync single cheque amount automatically when only 1 cheque row exists
  useEffect(() => {
    if (paymentMethod !== "cheque" || cheques.length !== 1) return
    setCheques((prev) =>
      prev.length === 1 ? [{ ...prev[0], amountText: whtCalc.netPayableToSupplier.toFixed(2) }] : prev
    )
  }, [whtCalc.netPayableToSupplier, paymentMethod, cheques.length])

  if (!open) return null

  const totalChequeAllocated = roundMoney(cheques.reduce((s, c) => s + (parseFloat(c.amountText) || 0), 0))
  const chequeMismatch = paymentMethod === "cheque" ? roundMoney(whtCalc.netPayableToSupplier - totalChequeAllocated) : 0

  const toggleBillSelection = (bill: PayableBillItem) => {
    const exists = selectedBillKeys.includes(bill.billKey)
    const nextKeys = exists ? selectedBillKeys.filter((k) => k !== bill.billKey) : [...selectedBillKeys, bill.billKey]
    setSelectedBillKeys(nextKeys)
    const sumRem = roundMoney(
      supplierOpenBills.filter((b) => nextKeys.includes(b.billKey)).reduce((s, b) => s + b.remainingBalance, 0)
    )
    if (sumRem > 0) setGrossSettledText(sumRem.toFixed(2))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedAccount) {
      toast.error("Select Supplier", "Choose a supplier to pay")
      return
    }
    if (grossSettled <= 0) {
      toast.error("Invalid Amount", "Enter a positive invoice settlement amount")
      return
    }

    const pickedBills = supplierOpenBills.filter((b) => selectedBillKeys.includes(b.billKey))
    const primaryBill = pickedBills[0] || null

    if (paymentMethod === "cheque") {
      const validChqs = cheques.filter((c) => (parseFloat(c.amountText) || 0) > 0)
      if (validChqs.length === 0) {
        toast.error("Cheque Details Needed", "Enter at least one cheque amount")
        return
      }
      if (validChqs.some((c) => !c.chequeNumber.trim())) {
        toast.error("Cheque Number Required", "Enter cheque number for each cheque issued")
        return
      }
      if (Math.abs(chequeMismatch) > 0.05) {
        toast.error(
          "Cheque Total Mismatch",
          `Cheques total ${formatExactPrice(totalChequeAllocated)} must equal Net Payable ${formatExactPrice(whtCalc.netPayableToSupplier)}`
        )
        return
      }

      setSaving(true)
      try {
        // Allocate proportionally across selected bills & multiple cheques cleanly
        const inputs: CreateSupplierPaymentInput[] = validChqs.map((chq, idx) => {
          const chqNet = roundMoney(parseFloat(chq.amountText) || 0)
          // Attach WHT on the first cheque row so total WHT & total Gross sum 100% accurately without splitting KRA certificate
          const chqWht = idx === 0 ? whtCalc.whtAmount : 0
          const chqGross = roundMoney(chqNet + chqWht)
          const allocs =
            pickedBills.length > 0
              ? (() => {
                  let remG = chqGross
                  let remW = chqWht
                  return pickedBills.map((pb, bIdx) => {
                    const isLast = bIdx === pickedBills.length - 1
                    const share =
                      isLast
                        ? remG
                        : roundMoney(
                            chqGross *
                              (pb.remainingBalance /
                                Math.max(0.01, pickedBills.reduce((s, x) => s + x.remainingBalance, 0)))
                          )
                    const gHere = Math.min(remG, share)
                    const wHere = isLast ? remW : roundMoney((chqWht * gHere) / Math.max(0.01, chqGross))
                    remG = roundMoney(remG - gHere)
                    remW = roundMoney(remW - wHere)
                    return {
                      targetType: (pb.invoiceId ? "invoice" : "refill") as "invoice" | "refill",
                      invoiceId: pb.invoiceId,
                      invoiceNo: pb.invoiceNo,
                      refillId: pb.refillId,
                      refillCode: pb.refillCode,
                      grossApplied: gHere,
                      whtApplied: wHere,
                      netApplied: roundMoney(gHere - wHere),
                    }
                  })
                })()
              : []

          return {
            supplierId: selectedAccount.supplier.supplier_id > 0 ? selectedAccount.supplier.supplier_id : null,
            supplierName: selectedAccount.supplier.supplier_name,
            invoiceId: primaryBill?.invoiceId || null,
            invoiceNo:
              pickedBills.length > 1
                ? pickedBills.map((b) => b.invoiceNo).join(" + ")
                : primaryBill?.invoiceNo || null,
            refillId: primaryBill?.refillId || null,
            refillCode: primaryBill?.refillCode || null,
            stationId: primaryBill?.stationId || null,
            paymentDate,
            paymentMethod: "cheque",
            chequeNumber: chq.chequeNumber.trim().toUpperCase(),
            chequeDate: chq.chequeDate || paymentDate,
            chequeBank: chq.chequeBank.trim() || KENYA_BANKS[0],
            chequeBranch: chq.chequeBranch.trim() || null,
            chequeStatus: chq.chequeStatus,
            referenceNo: `CHQ-${chq.chequeNumber.trim().toUpperCase()}`,
            grossSettled: chqGross,
            whtRate: chqWht > 0 ? whtCalc.effectiveRatePct : 0,
            whtAmount: chqWht,
            whtBasis: chqWht > 0 ? whtBasis : "none",
            whtStatus: chqWht > 0 ? (whtAlreadyRemitted ? "remitted_kra" : "withheld") : "none",
            whtCertNo: chqWht > 0 && whtAlreadyRemitted ? whtCertNo.trim() || null : null,
            whtPrn: chqWht > 0 && whtAlreadyRemitted ? whtPrn.trim() || null : null,
            whtRemittedDate: chqWht > 0 && whtAlreadyRemitted ? paymentDate : null,
            netPaid: chqNet,
            allocations: allocs,
            paidBy: paidByName,
            notes: notes.trim() || null,
          }
        })

        const created = await onSavePayments(inputs, printOnSave)
        if (printOnSave && created[0]) printSupplierPaymentVoucherA4(created[0])
        onClose()
      } catch (err) {
        toast.error("Payment Failed", getErrorMessage(err, "Could not record supplier cheque payment"))
      } finally {
        setSaving(false)
      }
      return
    }

    // Single EFT / M-Pesa / Cash / WHT-Only payment
    setSaving(true)
    try {
      let remG = grossSettled
      let remW = whtCalc.whtAmount
      const totalSelectedRem = Math.max(0.01, pickedBills.reduce((s, x) => s + x.remainingBalance, 0))
      const allocs =
        pickedBills.length > 0
          ? pickedBills.map((pb, idx) => {
              const isLast = idx === pickedBills.length - 1
              const gHere = isLast ? remG : Math.min(remG, roundMoney((grossSettled * pb.remainingBalance) / totalSelectedRem))
              const wHere = isLast ? remW : roundMoney((whtCalc.whtAmount * gHere) / Math.max(0.01, grossSettled))
              remG = roundMoney(remG - gHere)
              remW = roundMoney(remW - wHere)
              return {
                targetType: (pb.invoiceId ? "invoice" : "refill") as "invoice" | "refill",
                invoiceId: pb.invoiceId,
                invoiceNo: pb.invoiceNo,
                refillId: pb.refillId,
                refillCode: pb.refillCode,
                grossApplied: gHere,
                whtApplied: wHere,
                netApplied: roundMoney(gHere - wHere),
              }
            })
          : []

      const created = await onSavePayments(
        [
          {
            supplierId: selectedAccount.supplier.supplier_id > 0 ? selectedAccount.supplier.supplier_id : null,
            supplierName: selectedAccount.supplier.supplier_name,
            invoiceId: primaryBill?.invoiceId || null,
            invoiceNo:
              pickedBills.length > 1
                ? pickedBills.map((b) => b.invoiceNo).join(" + ")
                : primaryBill?.invoiceNo || null,
            refillId: primaryBill?.refillId || null,
            refillCode: primaryBill?.refillCode || null,
            stationId: primaryBill?.stationId || null,
            paymentDate,
            paymentMethod,
            referenceNo: referenceNo.trim() || (paymentMethod === "wht_only" ? whtCertNo.trim() || "WHT-CERT" : null),
            grossSettled,
            whtRate: paymentMethod === "wht_only" ? 100 : whtCalc.effectiveRatePct,
            whtAmount: whtCalc.whtAmount,
            whtBasis: paymentMethod === "wht_only" ? "exact_kes" : whtBasis,
            whtStatus:
              whtCalc.whtAmount > 0
                ? whtAlreadyRemitted || paymentMethod === "wht_only"
                  ? "remitted_kra"
                  : "withheld"
                : "none",
            whtCertNo: whtCalc.whtAmount > 0 ? whtCertNo.trim() || null : null,
            whtPrn: whtCalc.whtAmount > 0 ? whtPrn.trim() || null : null,
            whtRemittedDate:
              whtCalc.whtAmount > 0 && (whtAlreadyRemitted || paymentMethod === "wht_only") ? paymentDate : null,
            netPaid: whtCalc.netPayableToSupplier,
            allocations: allocs,
            paidBy: paidByName,
            notes: notes.trim() || null,
          },
        ],
        printOnSave
      )
      if (printOnSave && created[0]) printSupplierPaymentVoucherA4(created[0])
      onClose()
    } catch (err) {
      toast.error("Payment Failed", getErrorMessage(err, "Could not save supplier payment"))
    } finally {
      setSaving(false)
    }
  }

  const afterBalance = selectedAccount ? roundMoney(selectedAccount.outstandingBalance - grossSettled) : 0

  return (
    <UltraModalShell
      open={open}
      onClose={onClose}
      maxWidth="max-w-4xl"
      gradient="linear-gradient(135deg, #071b45 0%, #0f766e 50%, #1d4ed8 100%)"
      icon={<Banknote className="w-5 h-5 text-emerald-300" />}
      title="Supplier Payment · Cheques, Partial Tranches & KRA WHT"
      subtitle="Supports staggered invoice payments, multiple cheques (including PDC), and Withholding Tax / WH-VAT"
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-[10px] font-black uppercase">
          NET: {formatExactPrice(whtCalc.netPayableToSupplier)}
        </span>
      }
      footer={
        <>
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-slate-600">
            <span>
              Gross Settled: <strong className="font-mono text-slate-900">{formatExactPrice(grossSettled)}</strong>
            </span>
            <span className="text-amber-700 font-mono">WHT: {formatExactPrice(whtCalc.whtAmount)}</span>
            <span className="text-emerald-700 font-mono">Net Cheque/Pay: {formatExactPrice(whtCalc.netPayableToSupplier)}</span>
            <label className="inline-flex items-center gap-1 cursor-pointer ml-1 text-blue-700">
              <input type="checkbox" checked={printOnSave} onChange={(e) => setPrintOnSave(e.target.checked)} className="rounded border-slate-300" />
              Print Voucher
            </label>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" form="sup-pay-form" variant="aurora" size="sm" loading={saving}>
              <CheckCircle2 className="w-3.5 h-3.5" /> Record Supplier Payment
            </Button>
          </div>
        </>
      }
    >
      <form id="sup-pay-form" onSubmit={handleSubmit} className="p-5 space-y-4">
        {/* 1. Supplier & Payment Date */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[10.5px] font-bold text-slate-600 mb-1">1. Supplier Account *</label>
              <select
                value={supplierKey}
                onChange={(e) => {
                  const nextK = e.target.value
                  setSupplierKey(nextK)
                  const acc = accounts.find((a) => a.key === nextK)
                  const nextBills = acc
                    ? allBills.filter((b) => b.supplierName.toLowerCase() === acc.supplier.supplier_name.toLowerCase() && b.remainingBalance > 0.01)
                    : []
                  setSelectedBillKeys(nextBills[0] ? [nextBills[0].billKey] : [])
                  const amt = nextBills[0]?.remainingBalance ?? Math.max(0, acc?.outstandingBalance || 0)
                  setGrossSettledText(amt > 0 ? amt.toFixed(2) : "")
                }}
                className={inputCls}
                required
              >
                {accounts.map((acc) => (
                  <option key={acc.key} value={acc.key}>
                    {acc.supplier.supplier_name} — Balance: {formatExactPrice(acc.outstandingBalance)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10.5px] font-bold text-slate-600 mb-1">Payment Date *</label>
              <input type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} className={inputCls} required />
            </div>
          </div>

          {selectedAccount && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-2.5 rounded-xl bg-[#f4f8ff] border border-blue-200/70 text-[11px]">
              <div>
                <span className="text-[9.5px] text-slate-500 font-bold block">CURRENT PAYABLE BAL</span>
                <strong className="font-mono text-rose-700">{formatExactPrice(selectedAccount.outstandingBalance)}</strong>
              </div>
              <div>
                <span className="text-[9.5px] text-slate-500 font-bold block">AFTER THIS SETTLEMENT</span>
                <strong className="font-mono text-emerald-700">{formatExactPrice(afterBalance)}</strong>
              </div>
              <div>
                <span className="text-[9.5px] text-slate-500 font-bold block">KRA PIN</span>
                <strong className="font-mono text-slate-800">{selectedAccount.supplier.kra_pin || "Not set"}</strong>
              </div>
              <div>
                <span className="text-[9.5px] text-slate-500 font-bold block">SUPPLIER BANK</span>
                <strong className="truncate block text-slate-800">{selectedAccount.supplier.bank_name || "—"}</strong>
              </div>
            </div>
          )}

          {/* Target Refills / Split Invoices Selector */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[10.5px] font-bold text-slate-600">
                2. Select Unpaid Refill / Split Invoice(s) to Settle ({supplierOpenBills.length} open)
              </label>
              <span className="text-[10px] text-blue-700 font-bold">Tick 1 or multiple invoices</span>
            </div>
            {supplierOpenBills.length === 0 ? (
              <p className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-xl p-2.5">
                No open invoices/refills — payment will post directly to Supplier Account balance.
              </p>
            ) : (
              <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                {supplierOpenBills.map((b) => {
                  const checked = selectedBillKeys.includes(b.billKey)
                  return (
                    <label
                      key={b.billKey}
                      className={`flex items-center justify-between gap-2 p-2 rounded-xl border cursor-pointer transition text-xs ${
                        checked ? "bg-blue-50/90 border-blue-400" : "bg-[#f8fbff] border-slate-200 hover:border-blue-300"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleBillSelection(b)}
                          className="rounded border-slate-300 text-blue-600"
                        />
                        <div className="min-w-0">
                          <p className="font-black text-slate-900 truncate">
                            {b.invoiceNo}{" "}
                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-white border border-slate-200 text-slate-600 ml-1">
                              {b.kind === "invoice" ? b.invoiceType : "Whole Refill"}
                            </span>
                          </p>
                          <p className="text-[10.5px] text-slate-500 truncate">
                            {b.billDate} · {b.stationName} {b.description ? `· ${b.description}` : ""}
                          </p>
                        </div>
                      </div>
                      <div className="text-right font-mono shrink-0">
                        <p className="font-black text-rose-700">{formatExactPrice(b.remainingBalance)}</p>
                        {b.grossSettled > 0 && (
                          <p className="text-[9.5px] text-emerald-700">Paid: {formatExactPrice(b.grossSettled)}</p>
                        )}
                      </div>
                    </label>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {/* 2. Amount to Settle + Kenya Withholding Tax Engine */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-[10.5px] font-bold text-slate-700 mb-1">
                3. Gross Invoice Portion Settled Now (KES) *
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={grossSettledText}
                onChange={(e) => {
                  if (e.target.value === "" || /^\d*\.?\d{0,2}$/.test(e.target.value)) setGrossSettledText(e.target.value)
                }}
                placeholder="e.g. 5269933.30 or partial"
                className={`${inputCls} font-mono font-black text-sm border-blue-300`}
                required
              />
            </div>

            <div>
              <label className="block text-[10.5px] font-bold text-amber-800 mb-1">Withholding Tax (WHT / WH-VAT) Rule</label>
              <select value={whtBasis} onChange={(e) => setWhtBasis(e.target.value as WhtBasisType)} disabled={paymentMethod === "wht_only"} className={inputCls}>
                <option value="none">0% — No WHT Deducted on This Payment</option>
                <option value="whvat_16">2% WH-VAT on 16% Net Base (÷1.16 × 2%)</option>
                <option value="whvat_8">2% WH-VAT on 8% Fuel Base (÷1.08 × 2%)</option>
                <option value="wht_2_gross">2% WHT on Gross Amount</option>
                <option value="wht_3_gross">3% WHT on Gross Amount</option>
                <option value="wht_3_net16">3% WHT on Excl. 16% Base</option>
                <option value="wht_5_net16">5% WHT on Excl. 16% Base</option>
                <option value="custom_pct">Custom WHT %</option>
                <option value="exact_kes">Enter Exact WHT Amount (KES)</option>
              </select>
            </div>

            {whtBasis === "custom_pct" ? (
              <div>
                <label className="block text-[10.5px] font-bold text-amber-800 mb-1">Custom WHT Rate (%)</label>
                <input
                  type="number"
                  step="0.01"
                  value={customWhtPctText}
                  onChange={(e) => setCustomWhtPctText(e.target.value)}
                  className={`${inputCls} font-mono`}
                />
              </div>
            ) : whtBasis === "exact_kes" ? (
              <div>
                <label className="block text-[10.5px] font-bold text-amber-800 mb-1">Exact WHT Withheld (KES)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={exactWhtKesText}
                  onChange={(e) => {
                    if (e.target.value === "" || /^\d*\.?\d{0,2}$/.test(e.target.value)) setExactWhtKesText(e.target.value)
                  }}
                  className={`${inputCls} font-mono font-black`}
                />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 p-2 rounded-xl bg-amber-50/90 border border-amber-200 text-right">
                <div>
                  <span className="text-[9px] font-extrabold text-amber-800 block uppercase">WHT Held</span>
                  <strong className="font-mono text-xs text-amber-950">{formatExactPrice(whtCalc.whtAmount)}</strong>
                </div>
                <div>
                  <span className="text-[9px] font-extrabold text-emerald-800 block uppercase">Net To Pay</span>
                  <strong className="font-mono text-xs text-emerald-800">{formatExactPrice(whtCalc.netPayableToSupplier)}</strong>
                </div>
              </div>
            )}
          </div>

          {(whtCalc.whtAmount > 0 || paymentMethod === "wht_only") && (
            <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-center text-xs">
              <label className="inline-flex items-center gap-2 font-bold text-amber-950 cursor-pointer">
                <input
                  type="checkbox"
                  checked={whtAlreadyRemitted || paymentMethod === "wht_only"}
                  disabled={paymentMethod === "wht_only"}
                  onChange={(e) => setWhtAlreadyRemitted(e.target.checked)}
                  className="rounded border-amber-400 text-amber-600"
                />
                WHT Remitted to KRA / Cert Issued
              </label>
              <input
                type="text"
                value={whtCertNo}
                onChange={(e) => setWhtCertNo(e.target.value.toUpperCase())}
                placeholder="KRA WHT Cert No (optional)"
                className="px-2.5 py-1.5 rounded-lg border border-amber-200 bg-white font-mono text-xs"
              />
              <input
                type="text"
                value={whtPrn}
                onChange={(e) => setWhtPrn(e.target.value.toUpperCase())}
                placeholder="iTax PRN Reference (optional)"
                className="px-2.5 py-1.5 rounded-lg border border-amber-200 bg-white font-mono text-xs"
              />
            </div>
          )}
        </div>

        {/* 3. Payment Method & Multi-Cheque Drawer */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-xs">
          <label className="block text-[10.5px] font-bold text-slate-700">4. Payment Channel &amp; Cheque Details</label>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {(
              [
                { id: "cheque", label: "Cheque(s)", icon: FileText },
                { id: "eft", label: "RTGS / EFT", icon: Landmark },
                { id: "mpesa", label: "M-Pesa Paybill", icon: Smartphone },
                { id: "cash", label: "Cash / Safe", icon: Banknote },
                { id: "wht_only", label: "WHT Cert Only", icon: Percent },
              ] as const
            ).map((m) => {
              const Icon = m.icon
              const act = paymentMethod === m.id
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPaymentMethod(m.id)}
                  className={`py-2 px-2.5 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                    act
                      ? "bg-slate-900 text-white border-slate-900 shadow-xs"
                      : "bg-[#f8fbff] text-slate-700 border-slate-200 hover:border-blue-400"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{m.label}</span>
                </button>
              )
            })}
          </div>

          {paymentMethod === "cheque" ? (
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-700">
                  Cheques Issued ({cheques.length}) — Net Cheque Payable:{" "}
                  <strong className="font-mono text-emerald-700">{formatExactPrice(whtCalc.netPayableToSupplier)}</strong>
                </span>
                <div className="flex items-center gap-2">
                  {Math.abs(chequeMismatch) > 0.02 && (
                    <span className="text-[11px] font-black text-rose-600 font-mono">
                      Diff: {formatExactPrice(chequeMismatch, { signed: true })}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setCheques((prev) => [
                        ...prev,
                        {
                          key: `chq-${Date.now()}`,
                          chequeNumber: "",
                          chequeBank: prev[0]?.chequeBank || KENYA_BANKS[0],
                          chequeBranch: prev[0]?.chequeBranch || "",
                          chequeDate: addDaysToIso(todayIso(), prev.length * 7),
                          chequeStatus: "pdc",
                          amountText: Math.max(0, chequeMismatch).toFixed(2),
                        },
                      ])
                    }
                    className="px-2.5 py-1 rounded-full bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 text-[11px] font-extrabold inline-flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> Split Across Multiple Cheques
                  </button>
                </div>
              </div>

              {cheques.map((chq, idx) => (
                <div key={chq.key} className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-2.5 rounded-xl bg-[#f8fbff] border border-blue-200/70 items-end">
                  <div className="sm:col-span-2">
                    <label className="block text-[9.5px] font-bold text-slate-500 mb-0.5">Cheque No *</label>
                    <input
                      type="text"
                      value={chq.chequeNumber}
                      onChange={(e) =>
                        setCheques((prev) => prev.map((c, i) => (i === idx ? { ...c, chequeNumber: e.target.value } : c)))
                      }
                      placeholder="e.g. 004101"
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white font-mono font-black text-xs"
                      required
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[9.5px] font-bold text-slate-500 mb-0.5">Issuing Bank</label>
                    <input
                      list="ke-banks-list-chq"
                      value={chq.chequeBank}
                      onChange={(e) =>
                        setCheques((prev) => prev.map((c, i) => (i === idx ? { ...c, chequeBank: e.target.value } : c)))
                      }
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
                    />
                    <datalist id="ke-banks-list-chq">
                      {KENYA_BANKS.map((b) => (
                        <option key={b} value={b} />
                      ))}
                    </datalist>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[9.5px] font-bold text-slate-500 mb-0.5">Cheque / PDC Date</label>
                    <input
                      type="date"
                      value={chq.chequeDate}
                      onChange={(e) =>
                        setCheques((prev) => prev.map((c, i) => (i === idx ? { ...c, chequeDate: e.target.value } : c)))
                      }
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[9.5px] font-bold text-slate-500 mb-0.5">Status</label>
                    <select
                      value={chq.chequeStatus}
                      onChange={(e) =>
                        setCheques((prev) =>
                          prev.map((c, i) => (i === idx ? { ...c, chequeStatus: e.target.value as ChequeStatusType } : c))
                        )
                      }
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold"
                    >
                      <option value="issued">Issued</option>
                      <option value="pdc">Post-Dated (PDC)</option>
                      <option value="presented">Presented</option>
                      <option value="cleared">Cleared Bank</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[9.5px] font-bold text-slate-500 mb-0.5">Cheque Amount</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={chq.amountText}
                      onChange={(e) => {
                        if (e.target.value === "" || /^\d*\.?\d{0,2}$/.test(e.target.value)) {
                          setCheques((prev) => prev.map((c, i) => (i === idx ? { ...c, amountText: e.target.value } : c)))
                        }
                      }}
                      className="w-full px-2 py-1.5 rounded-lg border border-emerald-300 bg-white font-mono font-black text-right text-xs"
                    />
                  </div>
                  <div className="sm:col-span-1 flex justify-end pb-1">
                    {cheques.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setCheques((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1.5 text-rose-500 hover:text-rose-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : paymentMethod === "wht_only" ? (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 font-semibold">
              Settles <strong>{formatExactPrice(grossSettled)}</strong> strictly via KRA Withholding Tax Certificate (Net Cash Paid = KES 0.00). Ideal when Net Supplier Cheque was already paid separately.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-[10.5px] font-bold text-slate-600 mb-1">
                  {paymentMethod === "eft" ? "RTGS / EFT / SWIFT Reference *" : paymentMethod === "mpesa" ? "M-Pesa Confirmation Code *" : "Voucher / Cash Receipt Ref"}
                </label>
                <input
                  type="text"
                  value={referenceNo}
                  onChange={(e) => setReferenceNo(e.target.value.toUpperCase())}
                  placeholder={paymentMethod === "mpesa" ? "e.g. UDA5..." : "Bank slip / transfer ref"}
                  className={`${inputCls} font-mono uppercase`}
                />
              </div>
              <div>
                <label className="block text-[10.5px] font-bold text-slate-600 mb-1">Notes</label>
                <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Payment memo..." className={inputCls} />
              </div>
            </div>
          )}

          {paymentMethod === "cheque" && (
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional payment / cheque memo (e.g., Paid less 2% WHVAT per invoice tranche)..."
              className={inputCls}
            />
          )}
        </div>
      </form>
    </UltraModalShell>
  )
}

// ==================== 4. DIRECT SUPPLIER INVOICE MODAL ====================

export function DirectSupplierInvoiceModal({
  open,
  accounts,
  stations,
  initialSupplierName,
  onSave,
  onClose,
}: {
  open: boolean
  accounts: EnrichedSupplierAccount[]
  stations: Array<{ station_id: number; station_name: string }>
  initialSupplierName?: string | null
  onSave: (params: {
    supplierId: number | null
    supplierName: string
    stationId: number | null
    invoiceNo: string
    deliveryNoteNo?: string | null
    invoiceType: string
    invoiceDate: string
    dueDate?: string | null
    grossAmount: number
    vatAmount?: number
    defaultWhtRate?: number
    description?: string | null
    notes?: string | null
  }) => Promise<void>
  onClose: () => void
}) {
  const [saving, setSaving] = useState(false)
  const [supplierKey, setSupplierKey] = useState("")
  const [stationId, setStationId] = useState<string>("")
  const [invoiceNo, setInvoiceNo] = useState("")
  const [invoiceDate, setInvoiceDate] = useState(todayIso())
  const [dueDate, setDueDate] = useState(addDaysToIso(todayIso(), 14))
  const [grossText, setGrossText] = useState("")
  const [invoiceType, setInvoiceType] = useState("direct_bill")
  const [description, setDescription] = useState("")

  useEffect(() => {
    if (!open) return
    const acc =
      (initialSupplierName && accounts.find((a) => a.supplier.supplier_name.toLowerCase() === initialSupplierName.toLowerCase())) ||
      accounts[0]
    setSupplierKey(acc?.key || "")
    setStationId(stations[0] ? String(stations[0].station_id) : "")
    setInvoiceNo("")
    setInvoiceDate(todayIso())
    setDueDate(addDaysToIso(todayIso(), acc?.supplier.payment_terms_days || 14))
    setGrossText("")
    setInvoiceType("direct_bill")
    setDescription("")
  }, [open, accounts, stations, initialSupplierName])

  if (!open) return null

  const selectedAcc = accounts.find((a) => a.key === supplierKey) || accounts[0] || null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const amt = roundMoney(parseFloat(grossText) || 0)
    if (!selectedAcc || !invoiceNo.trim() || amt <= 0) {
      toast.error("Incomplete Invoice", "Select supplier, enter invoice number & positive KES amount")
      return
    }
    setSaving(true)
    try {
      await onSave({
        supplierId: selectedAcc.supplier.supplier_id > 0 ? selectedAcc.supplier.supplier_id : null,
        supplierName: selectedAcc.supplier.supplier_name,
        stationId: stationId ? Number(stationId) : null,
        invoiceNo: invoiceNo.trim(),
        invoiceType,
        invoiceDate,
        dueDate: dueDate || null,
        grossAmount: amt,
        defaultWhtRate: selectedAcc.supplier.default_wht_rate || 0,
        description: description.trim() || null,
      })
      onClose()
    } catch (err) {
      toast.error("Save Failed", getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <UltraModalShell
      open={open}
      onClose={onClose}
      maxWidth="max-w-xl"
      gradient="linear-gradient(135deg, #071b45 0%, #1d4ed8 100%)"
      icon={<Receipt className="w-5 h-5 text-sky-300" />}
      title="Add Supplier Invoice / Debit Bill"
      subtitle="Log transport, depot surcharge, lubes, gas, or direct supplier invoice"
      footer={
        <div className="flex items-center gap-2 ml-auto">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="dir-inv-form" variant="aurora" size="sm" loading={saving}>
            <Save className="w-3.5 h-3.5" /> Save Invoice
          </Button>
        </div>
      }
    >
      <form id="dir-inv-form" onSubmit={handleSubmit} className="p-5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[10.5px] font-bold text-slate-600 mb-1">Supplier *</label>
            <select value={supplierKey} onChange={(e) => setSupplierKey(e.target.value)} className={inputCls} required>
              {accounts.map((a) => (
                <option key={a.key} value={a.key}>
                  {a.supplier.supplier_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10.5px] font-bold text-slate-600 mb-1">Station</label>
            <select value={stationId} onChange={(e) => setStationId(e.target.value)} className={inputCls}>
              <option value="">All Stations / HO</option>
              {stations.map((s) => (
                <option key={s.station_id} value={s.station_id}>
                  {s.station_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10.5px] font-bold text-slate-600 mb-1">Invoice Number *</label>
            <input type="text" value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} placeholder="e.g. INV-2026-889" className={`${inputCls} font-mono font-bold`} required />
          </div>
          <div>
            <label className="block text-[10.5px] font-bold text-slate-600 mb-1">Gross Amount (KES) *</label>
            <input
              type="text"
              inputMode="decimal"
              value={grossText}
              onChange={(e) => {
                if (e.target.value === "" || /^\d*\.?\d{0,2}$/.test(e.target.value)) setGrossText(e.target.value)
              }}
              placeholder="e.g. 5269933.30"
              className={`${inputCls} font-mono font-black`}
              required
            />
          </div>
          <div>
            <label className="block text-[10.5px] font-bold text-slate-600 mb-1">Invoice Date</label>
            <input type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className="block text-[10.5px] font-bold text-slate-600 mb-1">Due Date</label>
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={inputCls} />
          </div>
        </div>
        <div>
          <label className="block text-[10.5px] font-bold text-slate-600 mb-1">Bill Description / Category</label>
          <input type="text" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. 20,000L AGO + Transport Charges" className={inputCls} />
        </div>
      </form>
    </UltraModalShell>
  )
}

// ==================== 5. REMIT WHT TO KRA MODAL ====================

export function RemitWhtModal({
  open,
  payment,
  onConfirm,
  onClose,
}: {
  open: boolean
  payment: SupplierPaymentRecord | null
  onConfirm: (params: { paymentIds: number[]; whtCertNo: string; whtPrn: string; remittedDate: string }) => Promise<void>
  onClose: () => void
}) {
  const [saving, setSaving] = useState(false)
  const [certNo, setCertNo] = useState("")
  const [prn, setPrn] = useState("")
  const [remittedDate, setRemittedDate] = useState(todayIso())

  useEffect(() => {
    if (!open || !payment) return
    setCertNo(payment.wht_cert_no || "")
    setPrn(payment.wht_prn || "")
    setRemittedDate(todayIso())
  }, [open, payment])

  if (!open || !payment) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!certNo.trim() && !prn.trim()) {
      toast.error("KRA Reference Needed", "Enter KRA WHT Certificate No or PRN")
      return
    }
    setSaving(true)
    try {
      await onConfirm({ paymentIds: [payment.payment_id], whtCertNo: certNo.trim(), whtPrn: prn.trim(), remittedDate })
      onClose()
    } catch (err) {
      toast.error("Update Failed", getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <UltraModalShell
      open={open}
      onClose={onClose}
      maxWidth="max-w-md"
      gradient="linear-gradient(135deg, #b45309 0%, #d97706 100%)"
      icon={<Percent className="w-5 h-5 text-white" />}
      title="Remit Withholding Tax to KRA"
      subtitle={`${payment.supplier_name} · ${formatExactPrice(payment.wht_amount)} (${payment.wht_rate}%)`}
      footer={
        <div className="flex items-center gap-2 ml-auto">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="remit-wht-form" variant="aurora" size="sm" loading={saving}>
            <ShieldCheck className="w-3.5 h-3.5" /> Confirm KRA Remittance
          </Button>
        </div>
      }
    >
      <form id="remit-wht-form" onSubmit={handleSubmit} className="p-5 space-y-3">
        <div>
          <label className="block text-[10.5px] font-bold text-slate-600 mb-1">KRA iTax WHT Certificate No *</label>
          <input type="text" value={certNo} onChange={(e) => setCertNo(e.target.value.toUpperCase())} placeholder="e.g. KRAWHVAT2026..." className={`${inputCls} font-mono font-bold uppercase`} required />
        </div>
        <div>
          <label className="block text-[10.5px] font-bold text-slate-600 mb-1">Payment Registration No (PRN)</label>
          <input type="text" value={prn} onChange={(e) => setPrn(e.target.value.toUpperCase())} placeholder="e.g. 202600..." className={`${inputCls} font-mono uppercase`} />
        </div>
        <div>
          <label className="block text-[10.5px] font-bold text-slate-600 mb-1">Remittance Date</label>
          <input type="date" value={remittedDate} onChange={(e) => setRemittedDate(e.target.value)} className={inputCls} />
        </div>
      </form>
    </UltraModalShell>
  )
}

// ==================== 6. SUPPLIER ACCOUNT STATEMENT MODAL ====================

export function SupplierStatementModal({
  open,
  account,
  onPaySupplier,
  onSplitRefill,
  onClose,
}: {
  open: boolean
  account: EnrichedSupplierAccount | null
  onPaySupplier: (acc: EnrichedSupplierAccount, bill?: PayableBillItem) => void
  onSplitRefill: (rf: RefillInputRow) => void
  onClose: () => void
}) {
  const [tab, setTab] = useState<"bills" | "payments" | "refills">("bills")
  if (!open || !account) return null

  return (
    <UltraModalShell
      open={open}
      onClose={onClose}
      maxWidth="max-w-5xl"
      gradient="linear-gradient(135deg, #071b45 0%, #1d4ed8 55%, #059669 100%)"
      icon={<FileText className="w-5 h-5 text-emerald-300" />}
      title={`Supplier Statement · ${account.supplier.supplier_name}`}
      subtitle={`${account.supplier.supplier_code}${account.supplier.kra_pin ? ` · KRA PIN: ${account.supplier.kra_pin}` : ""} · ${account.refillCount} Refill(s) (${account.totalLitersSupplied.toLocaleString()} L)`}
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-[10px] font-black uppercase">
          BAL: {formatExactPrice(account.outstandingBalance)}
        </span>
      }
      footer={
        <div className="flex flex-wrap items-center gap-2 w-full justify-between">
          <Button type="button" variant="outline" size="sm" onClick={() => printSupplierStatementA4(account)}>
            <Printer className="w-3.5 h-3.5" /> Print A4 Statement
          </Button>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Close
            </Button>
            <Button type="button" variant="aurora" size="sm" onClick={() => onPaySupplier(account)}>
              <Banknote className="w-3.5 h-3.5" /> Make Payment / Cheque
            </Button>
          </div>
        </div>
      }
    >
      <div className="p-5 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
          <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
            <span className="text-[9.5px] font-bold text-blue-700 uppercase block">Total Billed</span>
            <strong className="font-mono text-sm text-slate-900">{formatExactPrice(account.totalBilledValue)}</strong>
          </div>
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
            <span className="text-[9.5px] font-bold text-emerald-700 uppercase block">Cash / Cheques Paid</span>
            <strong className="font-mono text-sm text-emerald-800">{formatExactPrice(account.totalCashChequePaid)}</strong>
          </div>
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
            <span className="text-[9.5px] font-bold text-amber-800 uppercase block">WHT Held (KRA)</span>
            <strong className="font-mono text-sm text-amber-900">{formatExactPrice(account.totalWhtWithheld)}</strong>
          </div>
          <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200">
            <span className="text-[9.5px] font-bold text-indigo-700 uppercase block">Pending Cheques</span>
            <strong className="font-mono text-sm text-indigo-900">{formatExactPrice(account.totalPendingCheques)}</strong>
          </div>
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
            <span className="text-[9.5px] font-bold text-rose-700 uppercase block">Balance Payable</span>
            <strong className="font-mono text-sm text-rose-800">{formatExactPrice(account.outstandingBalance)}</strong>
          </div>
        </div>

        <div className="flex items-center gap-1.5 border-b border-slate-200 pb-2">
          {(
            [
              { id: "bills", label: `Payable Bills & Invoices (${account.bills.length})` },
              { id: "payments", label: `Cheques & Payments (${account.payments.length})` },
              { id: "refills", label: `Raw Fuel Refills (${account.refills.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold transition ${
                tab === t.id ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "bills" && (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-900 text-white text-[10px] uppercase">
                <tr>
                  <th className="py-2 px-3 text-left">Date</th>
                  <th className="py-2 px-3 text-left">Bill / Invoice</th>
                  <th className="py-2 px-2 text-right">Gross KES</th>
                  <th className="py-2 px-2 text-right">Paid KES</th>
                  <th className="py-2 px-2 text-right">WHT KES</th>
                  <th className="py-2 px-2 text-right">Balance Due</th>
                  <th className="py-2 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {account.bills.map((b) => (
                  <tr key={b.billKey} className="hover:bg-blue-50/40">
                    <td className="py-2 px-3 text-slate-600">{b.billDate}</td>
                    <td className="py-2 px-3">
                      <p className="font-bold text-slate-900">{b.invoiceNo}</p>
                      <p className="text-[10px] text-slate-500">{b.description || b.stationName}</p>
                    </td>
                    <td className="py-2 px-2 text-right font-mono font-bold">{formatExactPrice(b.grossAmount)}</td>
                    <td className="py-2 px-2 text-right font-mono text-emerald-700">{formatExactPrice(b.netCashPaid)}</td>
                    <td className="py-2 px-2 text-right font-mono text-amber-700">{formatExactPrice(b.whtWithheld)}</td>
                    <td className="py-2 px-2 text-right font-mono font-black text-rose-700">{formatExactPrice(b.remainingBalance)}</td>
                    <td className="py-2 px-3 text-right">
                      {b.remainingBalance > 0.01 ? (
                        <button
                          type="button"
                          onClick={() => onPaySupplier(account, b)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-bold"
                        >
                          Pay / Cheque
                        </button>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">SETTLED</span>
                      )}
                    </td>
                  </tr>
                ))}
                {account.bills.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">No invoices or refills yet</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === "payments" && (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-900 text-white text-[10px] uppercase">
                <tr>
                  <th className="py-2 px-3 text-left">Date</th>
                  <th className="py-2 px-3 text-left">Voucher / Target</th>
                  <th className="py-2 px-2 text-left">Method / Cheque</th>
                  <th className="py-2 px-2 text-right">Gross Settled</th>
                  <th className="py-2 px-2 text-right">WHT Held</th>
                  <th className="py-2 px-2 text-right">Net Paid</th>
                  <th className="py-2 px-3 text-right">Print</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {account.payments.map((p) => (
                  <tr key={p.payment_id} className="hover:bg-blue-50/40">
                    <td className="py-2 px-3">{p.payment_date}</td>
                    <td className="py-2 px-3">
                      <p className="font-bold text-blue-700">{p.payment_code}</p>
                      <p className="text-[10px] text-slate-500">{p.invoice_no || p.refill_code || "On Account"}</p>
                    </td>
                    <td className="py-2 px-2">
                      <span className="font-bold uppercase">{p.payment_method}</span>
                      {p.cheque_number ? ` · Chq #${p.cheque_number} (${p.cheque_status})` : p.reference_no ? ` · ${p.reference_no}` : ""}
                    </td>
                    <td className="py-2 px-2 text-right font-mono">{formatExactPrice(p.gross_settled)}</td>
                    <td className="py-2 px-2 text-right font-mono text-amber-700">{formatExactPrice(p.wht_amount)}</td>
                    <td className="py-2 px-2 text-right font-mono font-black text-emerald-700">{formatExactPrice(p.net_paid)}</td>
                    <td className="py-2 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => printSupplierPaymentVoucherA4(p)}
                        className="p-1.5 rounded-lg bg-slate-100 hover:bg-blue-100 text-slate-700"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
                {account.payments.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">No payments recorded for this supplier</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === "refills" && (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-900 text-white text-[10px] uppercase">
                <tr>
                  <th className="py-2 px-3 text-left">Delivery Date</th>
                  <th className="py-2 px-3 text-left">Refill Code</th>
                  <th className="py-2 px-2 text-left">Station / Grade</th>
                  <th className="py-2 px-2 text-right">Liters</th>
                  <th className="py-2 px-2 text-right">Total Cost</th>
                  <th className="py-2 px-3 text-right">Split</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {account.refills.map((rf) => (
                  <tr key={rf.refill_id} className="hover:bg-blue-50/40">
                    <td className="py-2 px-3">{rf.delivery_date.slice(0, 10)}</td>
                    <td className="py-2 px-3 font-bold text-blue-700">{rf.refill_code}</td>
                    <td className="py-2 px-2">
                      {rf.station?.station_name || "Station"} · {rf.fuel_type?.fuel_name || "Fuel"}
                    </td>
                    <td className="py-2 px-2 text-right font-mono">{Number(rf.quantity_liters || 0).toLocaleString()} L</td>
                    <td className="py-2 px-2 text-right font-mono font-bold">{formatExactPrice(Number(rf.total_cost || 0))}</td>
                    <td className="py-2 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => onSplitRefill(rf)}
                        className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-[10.5px] font-bold"
                      >
                        Break into Invoices
                      </button>
                    </td>
                  </tr>
                ))}
                {account.refills.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">No refills logged for this supplier</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </UltraModalShell>
  )
}
