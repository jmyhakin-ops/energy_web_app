"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import Link from "next/link"
import {
  Package,
  Plus,
  Edit,
  Trash2,
  Save,
  Loader2,
  RefreshCw,
  ShoppingCart,
  AlertTriangle,
  DollarSign,
  Droplet,
  Search,
  Download,
  FileSpreadsheet,
  Printer,
  BarChart3,
  Layers,
  TrendingUp,
  ArrowUpCircle,
  Sparkles,
  Building2,
  UserCheck,
  Smartphone,
  Banknote,
  Receipt,
  LayoutGrid,
  List,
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
import { UltraModalShell } from "@/components/ui/ultra-modal-shell"
import { toast } from "@/components/ui/toast"
import { formatCurrency, formatDateTime, getErrorMessage } from "@/lib/utils"
import { supabase, isSupabaseConfigured } from "@/lib/supabase"
import { computeInclusiveVat, isVatEnabledForCategory, loadTaxConfig } from "@/lib/tax-settings"
import {
  buildReceiptDataFromRetailItem,
  printCreditThermalReceipt,
} from "@/lib/credit-receipt-print"

interface Lubricant {
  lubricant_id: number
  lubricant_code: string
  lubricant_name: string
  brand: string | null
  category: string
  size_ml: number
  unit?: string | null
  selling_price: number
  buying_price: number
  stock_quantity: number
  reorder_level: number
  color_code: string | null
  is_active: boolean
  created_at?: string | null
}

interface LubricantSale {
  sale_id?: number
  id?: number
  lubricant_id: number
  station_id: number | null
  attendant_id: number | null
  quantity: number
  unit_price: number
  total_amount: number
  payment_method: string
  mpesa_receipt?: string | null
  created_at?: string | null
}

interface Station {
  station_id: number
  station_name: string
}

interface User {
  user_id: number
  full_name: string
}

const CATEGORIES = [
  { value: "engine_oil", label: "Engine Oil", badge: "SAE / Synth", color: "#F59E0B", bg: "from-amber-50 to-orange-50 border-amber-200" },
  { value: "gear_oil", label: "Gear Oil", badge: "Transmission", color: "#8B5CF6", bg: "from-purple-50 to-indigo-50 border-purple-200" },
  { value: "brake_fluid", label: "Brake Fluid", badge: "DOT 3 / 4", color: "#EC4899", bg: "from-rose-50 to-pink-50 border-rose-200" },
  { value: "coolant", label: "Coolant", badge: "Antifreeze", color: "#06B6D4", bg: "from-cyan-50 to-sky-50 border-cyan-200" },
  { value: "grease", label: "Grease", badge: "Heavy Duty", color: "#10B981", bg: "from-emerald-50 to-teal-50 border-emerald-200" },
]

const COLOR_SWATCHES = ["#F59E0B", "#10B981", "#3B82F6", "#8B5CF6", "#EC4899", "#06B6D4", "#EF4444"]

function generateCode(count: number): string {
  return `LB${(count + 1).toString().padStart(2, "0")}`
}

// ==================== 1. ADD / EDIT LUBRICANT ULTRA MODAL ====================

function UltraLubricantFormModal({
  lubricant,
  nextNumber,
  onSave,
  onClose,
}: {
  lubricant: Lubricant | null
  nextNumber: number
  onSave: (data: Partial<Lubricant>) => Promise<void>
  onClose: () => void
}) {
  const isEditing = !!lubricant
  const [loading, setLoading] = useState(false)
  const [formData, setFormData] = useState({
    lubricant_code: isEditing ? lubricant.lubricant_code : generateCode(nextNumber),
    lubricant_name: lubricant?.lubricant_name || "",
    brand: lubricant?.brand || "",
    category: lubricant?.category || "engine_oil",
    size_ml: lubricant?.size_ml || 4000,
    unit: lubricant?.unit || "liters",
    buying_price: lubricant?.buying_price || 0,
    selling_price: lubricant?.selling_price || 0,
    stock_quantity: lubricant?.stock_quantity || 0,
    reorder_level: lubricant?.reorder_level || 5,
    color_code: lubricant?.color_code || "#F59E0B",
    is_active: lubricant?.is_active ?? true,
  })

  const profit = formData.selling_price - formData.buying_price
  const marginPct = formData.selling_price > 0 ? ((profit / formData.selling_price) * 100).toFixed(1) : "0.0"

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.lubricant_name.trim()) {
      toast.error("Required", "Enter lubricant product name")
      return
    }
    setLoading(true)
    try {
      await onSave(formData)
      onClose()
    } catch (error: unknown) {
      toast.error("Save Failed", getErrorMessage(error, "Could not save lubricant"))
    } finally {
      setLoading(false)
    }
  }

  return (
    <UltraModalShell
      open
      onClose={onClose}
      maxWidth="max-w-2xl"
      gradient="linear-gradient(135deg, #d97706 0%, #ea580c 50%, #4f46e5 100%)"
      icon={<Package className="w-5 h-5 text-white" />}
      title={isEditing ? `Edit Product · ${lubricant.lubricant_code}` : "Add New Lubricant Product"}
      subtitle="Forecourt shop catalog pricing, stock thresholds & profit margins"
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/20 border border-white/30 text-[10px] font-black text-white">
          {formData.lubricant_code}
        </span>
      }
      footer={
        <>
          <span className="text-[11px] text-slate-500 font-semibold">
            Stock Valuation: <strong className="text-emerald-700 font-mono">{formatCurrency(formData.selling_price * formData.stock_quantity)}</strong>
          </span>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={onClose} className="rounded-xl">
              Cancel
            </Button>
            <Button
              type="submit"
              form="lubricant-form"
              loading={loading}
              className="rounded-xl bg-gradient-to-r from-amber-500 via-orange-500 to-indigo-600 text-white font-black shadow-md"
            >
              <Save className="w-4 h-4 mr-1" /> {isEditing ? "Update Product" : "Create Product"}
            </Button>
          </div>
        </>
      }
    >
      <form id="lubricant-form" onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
        {/* Category Interactive Cards */}
        <div>
          <label className="block text-xs font-extrabold text-slate-700 mb-2">Product Category</label>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {CATEGORIES.map((c) => {
              const active = formData.category === c.value
              return (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setFormData({ ...formData, category: c.value, color_code: c.color })}
                  className={`p-2.5 rounded-xl border text-left transition ${
                    active
                      ? "bg-gradient-to-br from-indigo-600 to-blue-600 text-white border-indigo-600 shadow-md"
                      : `bg-gradient-to-br ${c.bg} text-slate-800 hover:shadow-sm`
                  }`}
                >
                  <p className="text-xs font-black truncate">{c.label}</p>
                  <p className={`text-[9.5px] font-semibold ${active ? "text-indigo-100" : "text-slate-500"}`}>
                    {c.badge}
                  </p>
                </button>
              )
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">SKU Code</label>
            <input
              type="text"
              value={formData.lubricant_code}
              onChange={(e) => setFormData({ ...formData, lubricant_code: e.target.value.toUpperCase() })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-mono text-xs font-black text-slate-800 outline-none focus:bg-white focus:border-indigo-500"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-slate-600 mb-1">Product Name *</label>
            <input
              type="text"
              value={formData.lubricant_name}
              onChange={(e) => setFormData({ ...formData, lubricant_name: e.target.value })}
              placeholder="e.g., Shell Helix HX7 5W-40"
              className="w-full px-3 py-2 rounded-xl border border-indigo-200 bg-[#f8fbff] text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-indigo-500"
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">Brand</label>
            <input
              type="text"
              value={formData.brand}
              onChange={(e) => setFormData({ ...formData, brand: e.target.value })}
              placeholder="e.g., Shell, Castrol, Total"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold outline-none focus:bg-white focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">Pack Size (ml)</label>
            <input
              type="number"
              min="1"
              value={formData.size_ml}
              onChange={(e) => setFormData({ ...formData, size_ml: parseInt(e.target.value, 10) || 0 })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-mono font-bold outline-none focus:bg-white focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">Display Tag Color</label>
            <div className="flex items-center gap-1.5 pt-1">
              {COLOR_SWATCHES.map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setFormData({ ...formData, color_code: col })}
                  className={`w-6 h-6 rounded-full border-2 transition ${
                    formData.color_code === col ? "border-slate-900 scale-110" : "border-white shadow-sm"
                  }`}
                  style={{ backgroundColor: col }}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">Buying Cost (KES)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={formData.buying_price}
              onChange={(e) => setFormData({ ...formData, buying_price: parseFloat(e.target.value) || 0 })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-mono font-bold outline-none focus:bg-white focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-emerald-700 mb-1">Selling Price (KES) *</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={formData.selling_price}
              onChange={(e) => setFormData({ ...formData, selling_price: parseFloat(e.target.value) || 0 })}
              className="w-full px-3 py-2 rounded-xl border-2 border-emerald-200 bg-emerald-50/40 text-xs font-mono font-black text-emerald-800 outline-none focus:border-emerald-500"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">Current Stock Qty</label>
            <input
              type="number"
              min="0"
              value={formData.stock_quantity}
              onChange={(e) => setFormData({ ...formData, stock_quantity: parseInt(e.target.value, 10) || 0 })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-mono font-bold outline-none focus:bg-white focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-amber-700 mb-1">Reorder Alert At</label>
            <input
              type="number"
              min="0"
              value={formData.reorder_level}
              onChange={(e) => setFormData({ ...formData, reorder_level: parseInt(e.target.value, 10) || 0 })}
              className="w-full px-3 py-2 rounded-xl border border-amber-200 bg-amber-50/40 text-xs font-mono font-bold outline-none focus:border-amber-500"
            />
          </div>
        </div>

        {/* Bright Profit Preview Card */}
        <div
          className={`p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
            profit >= 0 ? "bg-gradient-to-r from-emerald-50 to-teal-50 border-emerald-200" : "bg-rose-50 border-rose-200"
          }`}
        >
          <span className="font-bold text-slate-700">Estimated Profit Margin Per Unit</span>
          <span className={`font-black font-mono text-sm ${profit >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
            {formatCurrency(profit)} ({marginPct}%)
          </span>
        </div>
      </form>
    </UltraModalShell>
  )
}

// ==================== 2. SELL LUBRICANT ULTRA POS MODAL ====================

function UltraSellLubricantModal({
  lubricant,
  stations,
  users,
  onSave,
  onClose,
}: {
  lubricant: Lubricant
  stations: Station[]
  users: User[]
  onSave: (data: any) => Promise<void>
  onClose: () => void
}) {
  const [loading, setLoading] = useState(false)
  const [formData, setFormData] = useState({
    station_id: stations[0]?.station_id || 0,
    attendant_id: users[0]?.user_id || 0,
    quantity: 1,
    payment_method: "mpesa" as "cash" | "mpesa",
    mpesa_receipt: "",
  })

  const totalAmount = lubricant.selling_price * formData.quantity
  const remainingAfter = Math.max(0, lubricant.stock_quantity - formData.quantity)
  const taxCfg = useMemo(() => loadTaxConfig(), [])
  const vatSplit = computeInclusiveVat(
    totalAmount,
    isVatEnabledForCategory("lubes", taxCfg),
    taxCfg.vatRatePct
  )

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (formData.quantity <= 0) {
      toast.error("Invalid Quantity", "Select at least 1 unit")
      return
    }
    if (formData.quantity > lubricant.stock_quantity) {
      toast.error("Insufficient Stock", `Only ${lubricant.stock_quantity} unit(s) available`)
      return
    }
    setLoading(true)
    try {
      await onSave({
        lubricant_id: lubricant.lubricant_id,
        station_id: formData.station_id || null,
        attendant_id: formData.attendant_id || null,
        quantity: formData.quantity,
        unit_price: lubricant.selling_price,
        total_amount: totalAmount,
        payment_method: formData.payment_method,
        mpesa_receipt: formData.payment_method === "mpesa" ? formData.mpesa_receipt.trim() || null : null,
      })
      onClose()
    } catch (error: unknown) {
      toast.error("Sale Error", getErrorMessage(error, "Failed to record lubricant sale"))
    } finally {
      setLoading(false)
    }
  }

  return (
    <UltraModalShell
      open
      onClose={onClose}
      maxWidth="max-w-lg"
      gradient="linear-gradient(135deg, #059669 0%, #0d9488 50%, #2563eb 100%)"
      icon={<ShoppingCart className="w-5 h-5 text-white" />}
      title={`Sell · ${lubricant.lubricant_name}`}
      subtitle={`${lubricant.brand || "Generic"} · ${(lubricant.size_ml / 1000).toFixed(1)}L · Unit Price ${formatCurrency(lubricant.selling_price)}`}
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/20 border border-white/30 text-[10px] font-black text-white">
          {lubricant.stock_quantity} IN STOCK
        </span>
      }
      footer={
        <>
          <span className="text-[11px] font-bold text-slate-600">
            Remaining After Sale: <strong className="text-emerald-700 font-mono">{remainingAfter} units</strong>
          </span>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={onClose} className="rounded-xl">
              Cancel
            </Button>
            <Button
              type="submit"
              form="sell-lubricant-form"
              loading={loading}
              className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white font-black shadow-md"
            >
              <ShoppingCart className="w-4 h-4 mr-1" /> Complete POS Sale ({formatCurrency(totalAmount)})
            </Button>
          </div>
        </>
      }
    >
      <form id="sell-lubricant-form" onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
              <Building2 className="w-3.5 h-3.5 text-blue-600" /> Fuel Station
            </label>
            <select
              value={formData.station_id}
              onChange={(e) => setFormData({ ...formData, station_id: parseInt(e.target.value, 10) })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-bold outline-none focus:bg-white focus:border-emerald-500"
            >
              {stations.map((s) => (
                <option key={s.station_id} value={s.station_id}>
                  {s.station_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
              <UserCheck className="w-3.5 h-3.5 text-purple-600" /> Attendant / Seller
            </label>
            <select
              value={formData.attendant_id}
              onChange={(e) => setFormData({ ...formData, attendant_id: parseInt(e.target.value, 10) })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-bold outline-none focus:bg-white focus:border-emerald-500"
            >
              {users.map((u) => (
                <option key={u.user_id} value={u.user_id}>
                  {u.full_name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Quantity Control */}
        <div className="p-3.5 rounded-2xl bg-[#f8fbff] border border-slate-200 space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-extrabold text-slate-700">Quantity Sold</label>
            <div className="flex gap-1">
              {[1, 2, 4, 6].map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={q > lubricant.stock_quantity}
                  onClick={() => setFormData({ ...formData, quantity: q })}
                  className={`px-2.5 py-0.5 rounded-lg text-[10.5px] font-black transition disabled:opacity-40 ${
                    formData.quantity === q ? "bg-emerald-600 text-white" : "bg-white border border-slate-200 text-slate-700"
                  }`}
                >
                  {q}x
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFormData({ ...formData, quantity: Math.max(1, formData.quantity - 1) })}
              className="w-10 h-10 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-lg font-black"
            >
              −
            </button>
            <input
              type="number"
              min={1}
              max={lubricant.stock_quantity}
              value={formData.quantity}
              onChange={(e) => setFormData({ ...formData, quantity: Math.max(1, parseInt(e.target.value, 10) || 1) })}
              className="flex-1 px-3 py-2 border border-slate-200 rounded-xl text-center text-lg font-black font-mono bg-white"
            />
            <button
              type="button"
              onClick={() =>
                setFormData({ ...formData, quantity: Math.min(lubricant.stock_quantity, formData.quantity + 1) })
              }
              className="w-10 h-10 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-lg font-black"
            >
              +
            </button>
          </div>
        </div>

        {/* Highlight Total Card */}
        <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black uppercase text-emerald-700">Total Sale Value</p>
            <p className="text-2xl font-black font-mono text-emerald-800">{formatCurrency(totalAmount)}</p>
          </div>
          <div className="text-right text-[11px] font-bold text-slate-600">
            <p>
              {formData.quantity} × {formatCurrency(lubricant.selling_price)}
            </p>
            <p className="text-[10px] text-blue-700 font-semibold mt-0.5">
              {vatSplit.isVatApplied
                ? `Incl. ${vatSplit.vatRatePct}% VAT: ${formatCurrency(vatSplit.vatAmount)} (Net ${formatCurrency(vatSplit.netAmount)})`
                : "VAT Exempt (Config)"}
            </p>
          </div>
        </div>

        {/* Payment Method */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setFormData({ ...formData, payment_method: "mpesa" })}
            className={`p-3 rounded-2xl border-2 flex items-center justify-center gap-2 text-xs font-black transition ${
              formData.payment_method === "mpesa"
                ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                : "border-slate-200 bg-white text-slate-600"
            }`}
          >
            <Smartphone className="w-4 h-4 text-emerald-600" /> M-Pesa Digital
          </button>
          <button
            type="button"
            onClick={() => setFormData({ ...formData, payment_method: "cash" })}
            className={`p-3 rounded-2xl border-2 flex items-center justify-center gap-2 text-xs font-black transition ${
              formData.payment_method === "cash"
                ? "border-amber-500 bg-amber-50 text-amber-800"
                : "border-slate-200 bg-white text-slate-600"
            }`}
          >
            <Banknote className="w-4 h-4 text-amber-600" /> Cash Drawer
          </button>
        </div>

        {formData.payment_method === "mpesa" && (
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">M-Pesa Receipt Code</label>
            <input
              type="text"
              value={formData.mpesa_receipt}
              onChange={(e) => setFormData({ ...formData, mpesa_receipt: e.target.value.toUpperCase() })}
              placeholder="e.g., UL8LK4WN2M"
              className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-[#f8fbff] font-mono text-xs font-bold outline-none focus:bg-white focus:border-emerald-500"
            />
          </div>
        )}
      </form>
    </UltraModalShell>
  )
}

// ==================== 3. QUICK RESTOCK MODAL ====================

function UltraRestockModal({
  lubricant,
  onRestock,
  onClose,
}: {
  lubricant: Lubricant
  onRestock: (lubricant: Lubricant, addedQty: number, newBuyingPrice: number) => Promise<void>
  onClose: () => void
}) {
  const [addedQty, setAddedQty] = useState(10)
  const [buyingPrice, setBuyingPrice] = useState(lubricant.buying_price || 0)
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (addedQty <= 0) {
      toast.error("Invalid Qty", "Enter positive restock quantity")
      return
    }
    setSaving(true)
    try {
      await onRestock(lubricant, addedQty, buyingPrice)
      onClose()
    } catch (err) {
      toast.error("Restock Failed", getErrorMessage(err, "Could not update stock"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <UltraModalShell
      open
      onClose={onClose}
      maxWidth="max-w-md"
      gradient="linear-gradient(135deg, #2563eb 0%, #4f46e5 55%, #059669 100%)"
      icon={<ArrowUpCircle className="w-5 h-5 text-white" />}
      title={`Restock · ${lubricant.lubricant_name}`}
      subtitle={`Current Stock: ${lubricant.stock_quantity} · Reorder Level: ${lubricant.reorder_level}`}
      footer={
        <>
          <span className="text-[11px] font-bold text-slate-600">
            New Stock: <strong className="text-blue-700 font-mono">{lubricant.stock_quantity + addedQty} units</strong>
          </span>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose} className="rounded-xl">
              Cancel
            </Button>
            <Button
              type="submit"
              form="restock-form"
              loading={saving}
              className="rounded-xl bg-gradient-to-r from-blue-600 to-emerald-600 text-white font-black"
            >
              Confirm Restock (+{addedQty})
            </Button>
          </div>
        </>
      }
    >
      <form id="restock-form" onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Units Received *</label>
            <input
              type="number"
              min={1}
              value={addedQty}
              onChange={(e) => setAddedQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
              className="w-full px-3 py-2.5 rounded-xl border-2 border-blue-200 bg-blue-50/40 font-mono text-base font-black text-blue-800 outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Unit Cost Price (KES)</label>
            <input
              type="number"
              step="0.01"
              min={0}
              value={buyingPrice}
              onChange={(e) => setBuyingPrice(parseFloat(e.target.value) || 0)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-[#f8fbff] font-mono text-base font-bold outline-none focus:border-blue-500"
            />
          </div>
        </div>
        <div className="p-3.5 rounded-2xl bg-indigo-50 border border-indigo-200 flex items-center justify-between text-xs">
          <span className="font-bold text-indigo-800">Stock Purchase Cost</span>
          <span className="font-black font-mono text-indigo-900">{formatCurrency(addedQty * buyingPrice)}</span>
        </div>
      </form>
    </UltraModalShell>
  )
}

// ==================== 4. MAIN LUBRICANTS COMMAND PAGE ====================

export default function LubricantsPage() {
  const [lubricants, setLubricants] = useState<Lubricant[]>([])
  const [lubricantSales, setLubricantSales] = useState<LubricantSale[]>([])
  const [stations, setStations] = useState<Station[]>([])
  const [users, setUsers] = useState<User[]>([])
  const [loading, setLoading] = useState(true)

  const [searchQuery, setSearchQuery] = useState("")
  const [categoryFilter, setCategoryFilter] = useState<string>("all")
  const [brandFilter, setBrandFilter] = useState<string>("all")
  const [stockFilter, setStockFilter] = useState<"all" | "low" | "healthy">("all")
  const [sortBy, setSortBy] = useState<"value" | "stock_asc" | "price_desc" | "name">("value")
  const [viewMode, setViewMode] = useState<"cards" | "table" | "sales">("cards")

  const [showFormModal, setShowFormModal] = useState(false)
  const [showSellModal, setShowSellModal] = useState(false)
  const [restockTarget, setRestockTarget] = useState<Lubricant | null>(null)
  const [selectedLubricant, setSelectedLubricant] = useState<Lubricant | null>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      if (!isSupabaseConfigured() || !supabase) {
        toast.error("Database Error", "Supabase not configured")
        setLoading(false)
        return
      }
      const [lubRes, lubSalesRes, stRes, usRes] = await Promise.all([
        supabase.from("lubricants").select("*").order("lubricant_id"),
        supabase.from("lubricant_sales").select("*").order("created_at", { ascending: false }).limit(300),
        supabase.from("stations").select("station_id, station_name").eq("is_active", true).order("station_name"),
        supabase.from("users_new").select("user_id, full_name").eq("is_active", true).order("full_name"),
      ])
      if (lubRes.error) toast.error("Error", getErrorMessage(lubRes.error, "Failed to load lubricants"))
      setLubricants(lubRes.data || [])
      setLubricantSales((lubSalesRes.data || []) as LubricantSale[])
      setStations(stRes.data || [])
      setUsers(usRes.data || [])
    } catch (error) {
      toast.error("Load Error", getErrorMessage(error, "Failed to load lubricants inventory"))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const handleSaveLubricant = async (data: Partial<Lubricant>) => {
    if (!supabase) throw new Error("No database")
    if (selectedLubricant) {
      const { error } = await supabase
        .from("lubricants")
        .update(data)
        .eq("lubricant_id", selectedLubricant.lubricant_id)
      if (error) throw error
      toast.success("Updated Product", data.lubricant_name || "")
    } else {
      const { error } = await supabase.from("lubricants").insert([data])
      if (error) throw error
      toast.success("Added Product", data.lubricant_name || "")
    }
    fetchData()
  }

  const handleSellLubricant = async (data: any) => {
    if (!supabase || !selectedLubricant) throw new Error("Invalid selection")
    const { error: saleError } = await supabase.from("lubricant_sales").insert([data])
    if (saleError) throw saleError

    const newStock = Math.max(0, selectedLubricant.stock_quantity - Number(data.quantity || 0))
    const { error: stockError } = await supabase
      .from("lubricants")
      .update({ stock_quantity: newStock })
      .eq("lubricant_id", selectedLubricant.lubricant_id)
    if (stockError) throw stockError

    toast.success("POS Sale Recorded", `${data.quantity}× ${selectedLubricant.lubricant_name} · ${formatCurrency(data.total_amount)}`)
    fetchData()
  }

  const handleRestock = async (lub: Lubricant, addedQty: number, newBuyingPrice: number) => {
    if (!supabase) throw new Error("No database")
    const { error } = await supabase
      .from("lubricants")
      .update({
        stock_quantity: lub.stock_quantity + addedQty,
        buying_price: newBuyingPrice,
      })
      .eq("lubricant_id", lub.lubricant_id)
    if (error) throw error
    toast.success("Stock Replenished", `${lub.lubricant_name} → ${lub.stock_quantity + addedQty} units`)
    fetchData()
  }

  const handleDelete = async (lub: Lubricant) => {
    if (!confirm(`Delete ${lub.lubricant_name}?`)) return
    if (!supabase) return
    const { error } = await supabase.from("lubricants").delete().eq("lubricant_id", lub.lubricant_id)
    if (error) {
      toast.error("Delete Failed", error.message)
      return
    }
    toast.success("Deleted", lub.lubricant_name)
    fetchData()
  }

  const brands = useMemo(() => {
    const s = new Set<string>()
    lubricants.forEach((l) => {
      if (l.brand?.trim()) s.add(l.brand.trim())
    })
    return Array.from(s).sort()
  }, [lubricants])

  const stationMap = useMemo(() => {
    const m = new Map<number, string>()
    stations.forEach((s) => m.set(s.station_id, s.station_name))
    return m
  }, [stations])

  const userMap = useMemo(() => {
    const m = new Map<number, string>()
    users.forEach((u) => m.set(u.user_id, u.full_name))
    return m
  }, [users])

  const lubMap = useMemo(() => {
    const m = new Map<number, Lubricant>()
    lubricants.forEach((l) => m.set(l.lubricant_id, l))
    return m
  }, [lubricants])

  const filteredLubricants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const list = lubricants.filter((l) => {
      if (categoryFilter !== "all" && l.category !== categoryFilter) return false
      if (brandFilter !== "all" && (l.brand || "") !== brandFilter) return false
      const isLow = l.stock_quantity <= l.reorder_level
      if (stockFilter === "low" && !isLow) return false
      if (stockFilter === "healthy" && isLow) return false
      if (q) {
        const hay = `${l.lubricant_code} ${l.lubricant_name} ${l.brand || ""} ${l.category} ${l.selling_price}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })

    return [...list].sort((a, b) => {
      if (sortBy === "stock_asc") return a.stock_quantity - b.stock_quantity
      if (sortBy === "price_desc") return b.selling_price - a.selling_price
      if (sortBy === "name") return a.lubricant_name.localeCompare(b.lubricant_name)
      return b.selling_price * b.stock_quantity - a.selling_price * a.stock_quantity
    })
  }, [lubricants, searchQuery, categoryFilter, brandFilter, stockFilter, sortBy])

  const stats = useMemo(() => {
    const totalUnits = lubricants.reduce((s, l) => s + Number(l.stock_quantity || 0), 0)
    const retailValue = lubricants.reduce((s, l) => s + Number(l.selling_price || 0) * Number(l.stock_quantity || 0), 0)
    const costValue = lubricants.reduce((s, l) => s + Number(l.buying_price || 0) * Number(l.stock_quantity || 0), 0)
    const profitPool = lubricants.reduce(
      (s, l) => s + Math.max(0, Number(l.selling_price || 0) - Number(l.buying_price || 0)) * Number(l.stock_quantity || 0),
      0
    )
    const lowStock = lubricants.filter((l) => l.stock_quantity <= l.reorder_level).length
    const salesTotal = lubricantSales.reduce((s, x) => s + Number(x.total_amount || 0), 0)
    const salesMpesaTotal = lubricantSales
      .filter((x) => (x.payment_method || "").toLowerCase() === "mpesa")
      .reduce((s, x) => s + Number(x.total_amount || 0), 0)
    const salesCashTotal = lubricantSales
      .filter((x) => (x.payment_method || "").toLowerCase() === "cash")
      .reduce((s, x) => s + Number(x.total_amount || 0), 0)
    const salesUnits = lubricantSales.reduce((s, x) => s + Number(x.quantity || 0), 0)

    return {
      totalSkus: lubricants.length,
      totalUnits,
      retailValue,
      costValue,
      profitPool,
      lowStock,
      salesTotal,
      salesMpesaTotal,
      salesCashTotal,
      salesUnits,
      salesCount: lubricantSales.length,
    }
  }, [lubricants, lubricantSales])

  const categoryBreakdown = useMemo(() => {
    return CATEGORIES.map((c) => {
      const items = lubricants.filter((l) => l.category === c.value)
      const value = items.reduce((s, l) => s + l.selling_price * l.stock_quantity, 0)
      const units = items.reduce((s, l) => s + l.stock_quantity, 0)
      return {
        name: c.label,
        value,
        units,
        skus: items.length,
        color: c.color,
      }
    }).filter((x) => x.units > 0 || x.skus > 0)
  }, [lubricants])

  const exportToExcel = () => {
    if (filteredLubricants.length === 0) {
      toast.info("Nothing to Export", "No products match current filters")
      return
    }
    let html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
      body{font-family:'Segoe UI',sans-serif}
      .hdr{background:linear-gradient(135deg,#d97706,#4f46e5);color:#fff;padding:16px;text-align:center}
      table{width:100%;border-collapse:collapse;margin-top:10px}
      th{background:#0f172a;color:#fff;padding:9px;text-align:left;font-size:11px}
      td{padding:8px;border-bottom:1px solid #e2e8f0;font-size:12px}
    </style></head><body>
    <div class="hdr"><h1>ALPHA ENERGY · LUBRICANTS &amp; SHOP INVENTORY VALUATION</h1><p>Generated ${new Date().toLocaleString()}</p></div>
    <table><thead><tr><th>SKU</th><th>Product</th><th>Brand</th><th>Category</th><th>Size (ml)</th><th>Buying</th><th>Selling</th><th>Stock</th><th>Value</th></tr></thead><tbody>`
    filteredLubricants.forEach((l) => {
      html += `<tr><td><b>${l.lubricant_code}</b></td><td>${l.lubricant_name}</td><td>${l.brand || "—"}</td><td>${l.category}</td><td>${l.size_ml}</td><td>${formatCurrency(l.buying_price)}</td><td><b>${formatCurrency(l.selling_price)}</b></td><td>${l.stock_quantity}</td><td><b>${formatCurrency(l.selling_price * l.stock_quantity)}</b></td></tr>`
    })
    html += `</tbody></table></body></html>`
    const blob = new Blob([html], { type: "application/vnd.ms-excel" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `Alpha_Energy_Lubricants_${new Date().toISOString().slice(0, 10)}.xls`
    a.click()
    URL.revokeObjectURL(url)
    toast.success("Excel Exported", `${filteredLubricants.length} SKUs exported`)
  }

  const exportCsv = () => {
    if (filteredLubricants.length === 0) {
      toast.info("Nothing to Export", "No products match current filters")
      return
    }
    const headers = ["Code", "Name", "Brand", "Category", "Size_ml", "Buying_KES", "Selling_KES", "Stock_Qty", "Reorder_Level", "Retail_Value_KES"]
    const lines = [
      headers.join(","),
      ...filteredLubricants.map((l) =>
        [
          `"${l.lubricant_code}"`,
          `"${l.lubricant_name}"`,
          `"${l.brand || ""}"`,
          `"${l.category}"`,
          l.size_ml,
          l.buying_price,
          l.selling_price,
          l.stock_quantity,
          l.reorder_level,
          l.selling_price * l.stock_quantity,
        ].join(",")
      ),
    ]
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `alpha-lubricants-inventory-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success("CSV Exported", `${filteredLubricants.length} SKUs exported`)
  }

  return (
    <DashboardLayout>
      <div className="space-y-5">
        {/* 1. BRIGHT PEARL-AURORA HEADER */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[26px] border border-white shadow-[0_8px_32px_rgba(15,40,95,0.07)] p-5 space-y-4 no-print">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className="w-12 h-12 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-lg"
                style={{ background: "linear-gradient(135deg, #f59e0b 0%, #ea580c 55%, #4f46e5 100%)" }}
              >
                <Package className="w-6 h-6 text-white" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight truncate">
                    Lubricants &amp; Forecourt Shop Command Center
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10.5px] font-black">
                    <Sparkles className="w-3 h-3" /> {stats.totalSkus} SKUs · {stats.totalUnits} Units in Stock
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Manage motor oils, gear oils, coolants, stock restocking, POS sales &amp; live inventory valuation
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/dashboard"
                className="px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition"
              >
                Dashboard
              </Link>
              <Link
                href="/dashboard/reports"
                className="px-3 py-1.5 rounded-full bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold transition"
              >
                Reports
              </Link>
              <Button variant="outline" size="sm" onClick={exportToExcel} className="rounded-full text-xs font-bold border-emerald-200 text-emerald-700 hover:bg-emerald-50">
                <FileSpreadsheet className="w-3.5 h-3.5 mr-1" /> Excel
              </Button>
              <Button variant="outline" size="sm" onClick={exportCsv} className="rounded-full text-xs font-bold">
                <Download className="w-3.5 h-3.5 mr-1" /> CSV
              </Button>
              <Button variant="outline" size="sm" onClick={() => window.print()} className="rounded-full text-xs font-bold">
                <Printer className="w-3.5 h-3.5" />
              </Button>
              <Button variant="outline" size="sm" onClick={fetchData} className="rounded-full text-xs font-bold">
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              </Button>
              <Button
                onClick={() => {
                  setSelectedLubricant(null)
                  setShowFormModal(true)
                }}
                className="rounded-full bg-gradient-to-r from-amber-500 via-orange-500 to-indigo-600 text-white text-xs font-black shadow-md hover:opacity-95"
              >
                <Plus className="w-4 h-4 mr-1" /> Add Lubricant
              </Button>
            </div>
          </div>
        </div>

        {/* 2. 6-CARD LIVE TRENDS HERO STRIP */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
          <UltraHeroCard
            variant="emerald"
            icon={<DollarSign className="w-4 h-4" />}
            label="Retail Stock Value"
            value={formatCurrency(stats.retailValue)}
            badge={`${stats.totalSkus} SKUs`}
            sublabel={`Cost Basis: ${formatCurrency(stats.costValue)}`}
            trendSeries={lubricants.map((l) => l.selling_price * l.stock_quantity)}
          />
          <UltraHeroCard
            variant="blue"
            icon={<Package className="w-4 h-4" />}
            label="Total Stock Units"
            value={stats.totalUnits.toLocaleString()}
            badge={`${brands.length} Brands`}
            sublabel="Ready across branches"
            trendSeries={lubricants.map((l) => l.stock_quantity)}
          />
          <UltraHeroCard
            variant="purple"
            icon={<TrendingUp className="w-4 h-4" />}
            label="Potential Retail Profit"
            value={formatCurrency(stats.profitPool)}
            badge="Margin Pool"
            sublabel="Selling minus Buying cost"
            trendSeries={lubricants.map((l) => Math.max(0, l.selling_price - l.buying_price) * l.stock_quantity)}
          />
          <UltraHeroCard
            variant="cyan"
            icon={<ShoppingCart className="w-4 h-4" />}
            label="Recorded POS Sales"
            value={formatCurrency(stats.salesTotal)}
            badge={`${stats.salesCount} Tx`}
            sublabel={`${stats.salesUnits} units sold`}
            trendSeries={lubricantSales.map((s) => Number(s.total_amount || 0))}
            onClick={() => setViewMode("sales")}
          />
          <UltraHeroCard
            variant={stats.lowStock > 0 ? "rose" : "emerald"}
            icon={<AlertTriangle className="w-4 h-4" />}
            label="Low Stock Alerts"
            value={stats.lowStock}
            badge={stats.lowStock > 0 ? "Reorder" : "Optimal"}
            sublabel="At or below reorder threshold"
            trendSeries={lubricants.map((l) => l.reorder_level)}
            onClick={() => setStockFilter(stockFilter === "low" ? "all" : "low")}
          />
          <UltraHeroCard
            variant="amber"
            icon={<Layers className="w-4 h-4" />}
            label="Active Categories"
            value={categoryBreakdown.length}
            badge="Stocked"
            sublabel={categoryBreakdown[0]?.name || "Oils & Fluids"}
            trendSeries={categoryBreakdown.map((c) => c.value)}
          />
        </div>

        {/* 3. RECHARTS CATEGORY VALUATION & SPLIT ANALYTICS */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 no-print">
          <Card className="lg:col-span-7 border-amber-100 bg-gradient-to-br from-white via-amber-50/20 to-indigo-50/20 shadow-sm rounded-[24px]">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-black text-slate-900 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-amber-600" />
                Inventory Valuation by Category (Live Data)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-56">
                {categoryBreakdown.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={categoryBreakdown}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#475569" }} />
                      <YAxis tick={{ fontSize: 11, fill: "#475569" }} tickFormatter={(v) => `${(v / 1000).toFixed(0)}K`} />
                      <Tooltip formatter={(v: unknown) => formatCurrency(Number(v || 0))} />
                      <Bar dataKey="value" radius={[10, 10, 0, 0]} name="Retail Value">
                        {categoryBreakdown.map((entry, idx) => (
                          <Cell key={idx} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">No inventory data</div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-5 border-indigo-100 bg-gradient-to-br from-white via-indigo-50/20 to-emerald-50/20 shadow-sm rounded-[24px]">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Droplet className="w-4 h-4 text-indigo-600" />
                Units Distribution Across Grades
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div className="h-44">
                  {categoryBreakdown.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <RechartsPie>
                        <Pie data={categoryBreakdown} dataKey="units" cx="50%" cy="50%" innerRadius={42} outerRadius={68} paddingAngle={3}>
                          {categoryBreakdown.map((entry, i) => (
                            <Cell key={i} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(v: unknown) => `${v} units`} />
                      </RechartsPie>
                    </ResponsiveContainer>
                  ) : null}
                </div>
                <div className="space-y-2">
                  {categoryBreakdown.map((cat) => (
                    <button
                      key={cat.name}
                      type="button"
                      onClick={() => {
                        const found = CATEGORIES.find((x) => x.label === cat.name)
                        if (found) setCategoryFilter(categoryFilter === found.value ? "all" : found.value)
                      }}
                      className="w-full flex items-center justify-between text-xs px-2.5 py-1.5 rounded-xl bg-white border border-slate-100 hover:border-indigo-300 transition"
                    >
                      <span className="flex items-center gap-1.5 font-bold text-slate-700">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: cat.color }} />
                        {cat.name}
                      </span>
                      <span className="font-mono font-black text-slate-900">{cat.units}u</span>
                    </button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 4. FILTER, VIEW SWITCHER & SEARCH BAR */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[22px] border border-white shadow-sm p-4 space-y-3 no-print">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCategoryFilter("all")}
                className={`px-3 py-1.5 rounded-full text-xs font-bold transition ${
                  categoryFilter === "all"
                    ? "bg-slate-900 text-white"
                    : "bg-[#f4f7fc] text-slate-600 hover:bg-amber-50 hover:text-amber-700"
                }`}
              >
                All Categories ({lubricants.length})
              </button>
              {CATEGORIES.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setCategoryFilter(categoryFilter === c.value ? "all" : c.value)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition ${
                    categoryFilter === c.value
                      ? "bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-sm"
                      : "bg-[#f4f7fc] text-slate-600 hover:bg-amber-50 hover:text-amber-700"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 bg-[#f4f7fc] p-1 rounded-full border border-slate-200">
              {[
                { id: "cards" as const, label: "Catalog Cards", icon: LayoutGrid },
                { id: "table" as const, label: "Valuation Table", icon: List },
                { id: "sales" as const, label: `Sales (${lubricantSales.length})`, icon: Receipt },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setViewMode(m.id)}
                  className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold transition ${
                    viewMode === m.id ? "bg-white text-indigo-700 shadow-sm" : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  <m.icon className="w-3.5 h-3.5" /> {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="relative lg:col-span-2">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search SKU code, lubricant name, brand, or price..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold outline-none focus:bg-white focus:border-indigo-500"
              />
            </div>

            <select
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-bold text-slate-800 outline-none"
            >
              <option value="all">All Brands ({brands.length})</option>
              {brands.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>

            <div className="flex gap-2">
              <select
                value={stockFilter}
                onChange={(e) => setStockFilter(e.target.value as any)}
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-bold text-slate-800 outline-none"
              >
                <option value="all">All Stock Levels</option>
                <option value="low">Low Stock Only</option>
                <option value="healthy">Healthy Stock</option>
              </select>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-bold text-slate-800 outline-none"
              >
                <option value="value">Highest Valuation</option>
                <option value="stock_asc">Lowest Stock First</option>
                <option value="price_desc">Price High → Low</option>
                <option value="name">Name A–Z</option>
              </select>
            </div>
          </div>
        </div>

        {/* 5. INVENTORY DISPLAY MODES */}
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 rounded-3xl bg-white/90 border border-slate-100">
            <Loader2 className="w-9 h-9 text-indigo-600 animate-spin mb-2" />
            <p className="text-xs font-bold text-slate-500">Syncing lubricants &amp; shop stock...</p>
          </div>
        ) : viewMode === "cards" ? (
          filteredLubricants.length === 0 ? (
            <div className="py-16 text-center rounded-3xl bg-white/90 border border-slate-200 text-slate-400">
              <Package className="w-12 h-12 mx-auto mb-2 opacity-50" />
              <p className="text-sm font-bold text-slate-600">No lubricants match current filters</p>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredLubricants.map((lub) => {
                const isLowStock = lub.stock_quantity <= lub.reorder_level
                const cat = CATEGORIES.find((c) => c.value === lub.category)
                const accent = lub.color_code || cat?.color || "#F59E0B"
                const retailVal = lub.selling_price * lub.stock_quantity
                const maxBar = Math.max(40, lub.reorder_level * 4)
                const fillPct = Math.min(100, Math.round((lub.stock_quantity / maxBar) * 100))

                return (
                  <div
                    key={lub.lubricant_id}
                    className="group relative overflow-hidden rounded-[22px] bg-white/95 border border-slate-200/85 hover:border-indigo-300 shadow-sm hover:shadow-xl transition-all p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="absolute top-0 left-0 right-0 h-1.5" style={{ backgroundColor: accent }} />

                    <div className="space-y-2.5 pt-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="px-2 py-0.5 rounded-lg text-white font-mono text-[10px] font-black shadow-sm"
                            style={{ backgroundColor: accent }}
                          >
                            {lub.lubricant_code}
                          </span>
                          <span className="text-[10.5px] font-bold text-slate-500 truncate">
                            {cat?.label || lub.category}
                          </span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black border shrink-0 ${
                            isLowStock
                              ? "bg-rose-50 text-rose-700 border-rose-200"
                              : "bg-emerald-50 text-emerald-700 border-emerald-200"
                          }`}
                        >
                          {lub.stock_quantity} in stock
                        </span>
                      </div>

                      <div>
                        <h3 className="text-sm font-black text-slate-900 truncate group-hover:text-indigo-700 transition-colors">
                          {lub.lubricant_name}
                        </h3>
                        <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                          {lub.brand || "Generic"} · {lub.size_ml >= 1000 ? `${(lub.size_ml / 1000).toFixed(1)}L` : `${lub.size_ml}ml`}
                        </p>
                      </div>

                      <div className="p-2.5 rounded-xl bg-gradient-to-r from-[#f8fbff] to-emerald-50/40 border border-slate-100 flex items-center justify-between">
                        <div>
                          <p className="text-[9.5px] font-bold uppercase text-slate-400">Unit Price</p>
                          <p className="text-base font-black font-mono text-emerald-700">{formatCurrency(lub.selling_price)}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-[9.5px] font-bold uppercase text-slate-400">Stock Value</p>
                          <p className="text-xs font-black font-mono text-slate-800">{formatCurrency(retailVal)}</p>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-[10px] text-slate-500 font-semibold">
                          <span>Stock Depth (Reorder ≤ {lub.reorder_level})</span>
                          <span>{fillPct}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${isLowStock ? "bg-rose-500" : "bg-emerald-500"}`}
                            style={{ width: `${Math.max(8, fillPct)}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedLubricant(lub)
                          setShowSellModal(true)
                        }}
                        disabled={lub.stock_quantity <= 0}
                        className="flex-1 py-2 px-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:opacity-95 disabled:opacity-40 text-white text-xs font-black flex items-center justify-center gap-1 shadow-sm"
                      >
                        <ShoppingCart className="w-3.5 h-3.5" /> Sell
                      </button>
                      <button
                        type="button"
                        onClick={() => setRestockTarget(lub)}
                        className="px-2.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold"
                        title="Restock Inventory"
                      >
                        +Stock
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedLubricant(lub)
                          setShowFormModal(true)
                        }}
                        className="p-2 rounded-xl bg-slate-100 hover:bg-indigo-100 text-indigo-700"
                        title="Edit Product"
                      >
                        <Edit className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(lub)}
                        className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600"
                        title="Delete Product"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )
        ) : viewMode === "table" ? (
          <div className="bg-white/95 rounded-[24px] border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse min-w-[900px]">
                <thead className="bg-[#f4f7fc] border-b border-slate-200 text-[10px] font-black uppercase text-slate-600">
                  <tr>
                    <th className="px-4 py-3 text-left">SKU</th>
                    <th className="px-4 py-3 text-left">Product &amp; Brand</th>
                    <th className="px-4 py-3 text-left">Category</th>
                    <th className="px-4 py-3 text-right">Size</th>
                    <th className="px-4 py-3 text-right">Buying</th>
                    <th className="px-4 py-3 text-right">Selling</th>
                    <th className="px-4 py-3 text-right">In Stock</th>
                    <th className="px-4 py-3 text-right">Stock Valuation</th>
                    <th className="px-4 py-3 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLubricants.map((l) => {
                    const isLow = l.stock_quantity <= l.reorder_level
                    return (
                      <tr key={l.lubricant_id} className="hover:bg-blue-50/40">
                        <td className="px-4 py-3 font-mono font-black text-indigo-700">{l.lubricant_code}</td>
                        <td className="px-4 py-3">
                          <p className="font-bold text-slate-900">{l.lubricant_name}</p>
                          <p className="text-[10px] text-slate-500">{l.brand || "Generic"}</p>
                        </td>
                        <td className="px-4 py-3 capitalize font-semibold text-slate-700">{l.category.replace(/_/g, " ")}</td>
                        <td className="px-4 py-3 text-right font-mono">{l.size_ml} ml</td>
                        <td className="px-4 py-3 text-right font-mono">{formatCurrency(l.buying_price)}</td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700">{formatCurrency(l.selling_price)}</td>
                        <td className="px-4 py-3 text-right font-mono font-black">
                          <span className={isLow ? "text-rose-600" : "text-slate-900"}>{l.stock_quantity}</span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-black text-slate-900">
                          {formatCurrency(l.selling_price * l.stock_quantity)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedLubricant(l)
                                setShowSellModal(true)
                              }}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[10.5px] font-bold"
                            >
                              Sell
                            </button>
                            <button
                              type="button"
                              onClick={() => setRestockTarget(l)}
                              className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 text-[10.5px] font-bold"
                            >
                              +Stock
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="bg-white/95 rounded-[24px] border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-slate-900">Lubricant POS Sales Ledger</h3>
                <p className="text-xs text-slate-500">
                  {lubricantSales.length} recorded transactions · {stats.salesUnits} units sold
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-mono font-bold text-xs">
                  M-Pesa: {formatCurrency(stats.salesMpesaTotal)}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-mono font-bold text-xs">
                  Cash: {formatCurrency(stats.salesCashTotal)}
                </span>
                <span className="font-mono font-black text-slate-900 text-sm">{formatCurrency(stats.salesTotal)}</span>
              </div>
            </div>
            {lubricantSales.length === 0 ? (
              <div className="py-14 text-center text-xs text-slate-400">
                No lubricant POS sales recorded yet — click <strong>Sell</strong> on any product to record a sale.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-[#f4f7fc] border-b border-slate-200 text-[10px] font-black uppercase text-slate-600">
                    <tr>
                      <th className="px-4 py-3 text-left">Product</th>
                      <th className="px-4 py-3 text-left">Station</th>
                      <th className="px-4 py-3 text-left">Attendant</th>
                      <th className="px-4 py-3 text-center">Method</th>
                      <th className="px-4 py-3 text-right">Qty</th>
                      <th className="px-4 py-3 text-right">Total</th>
                      <th className="px-4 py-3 text-left">Date</th>
                      <th className="px-4 py-3 text-center">Thermal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {lubricantSales.map((s, idx) => (
                      <tr key={s.sale_id || s.id || idx} className="hover:bg-emerald-50/35">
                        <td className="px-4 py-3 font-bold text-slate-900">
                          {lubMap.get(s.lubricant_id)?.lubricant_name || `Product #${s.lubricant_id}`}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {s.station_id ? stationMap.get(s.station_id) || `Station #${s.station_id}` : "—"}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {s.attendant_id ? userMap.get(s.attendant_id) || `Staff #${s.attendant_id}` : "—"}
                        </td>
                        <td className="px-4 py-3 text-center uppercase font-bold">
                          <span
                            className={`px-2 py-0.5 rounded-full border text-[10px] ${
                              (s.payment_method || "").toLowerCase() === "mpesa"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-amber-50 text-amber-800 border-amber-200"
                            }`}
                          >
                            {Number(s.quantity || 0) === 0 ? "CASH BALANCE (SPLIT)" : s.payment_method}
                            {s.mpesa_receipt ? ` (${s.mpesa_receipt})` : ""}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold">
                          {Number(s.quantity || 0) === 0 ? "Split" : s.quantity}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-black text-emerald-700">
                          {formatCurrency(s.total_amount)}
                        </td>
                        <td className="px-4 py-3 text-slate-500">{s.created_at ? formatDateTime(s.created_at) : "—"}</td>
                        <td className="px-4 py-3 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              const ok = printCreditThermalReceipt(
                                buildReceiptDataFromRetailItem({
                                  receiptNo: `LUB-${String(s.sale_id || s.id || idx + 1).padStart(5, "0")}`,
                                  category: "lubes",
                                  itemName: lubMap.get(s.lubricant_id)?.lubricant_name || `Lubricant #${s.lubricant_id}`,
                                  stationName: s.station_id ? stationMap.get(s.station_id) || `Station #${s.station_id}` : "Main Station",
                                  attendantName: s.attendant_id ? userMap.get(s.attendant_id) || `Staff #${s.attendant_id}` : "Counter",
                                  quantity: Number(s.quantity || 1),
                                  unitPrice: Number(s.unit_price || s.total_amount),
                                  totalAmount: Number(s.total_amount || 0),
                                  paymentMethod: s.payment_method || "cash",
                                  mpesaCode: s.mpesa_receipt || null,
                                  dateIso: s.created_at,
                                })
                              )
                              if (!ok) toast.error("Popup Blocked", "Allow popups to print thermal receipt")
                            }}
                            title="Print 80mm Thermal Receipt (Lubes 16% VAT Incl.)"
                            className="p-1.5 rounded-lg bg-slate-900 hover:bg-emerald-700 text-white transition"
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
          </div>
        )}
      </div>

      {/* Modals */}
      {showFormModal && (
        <UltraLubricantFormModal
          lubricant={selectedLubricant}
          nextNumber={lubricants.length}
          onSave={handleSaveLubricant}
          onClose={() => {
            setShowFormModal(false)
            setSelectedLubricant(null)
          }}
        />
      )}
      {showSellModal && selectedLubricant && (
        <UltraSellLubricantModal
          lubricant={selectedLubricant}
          stations={stations}
          users={users}
          onSave={handleSellLubricant}
          onClose={() => {
            setShowSellModal(false)
            setSelectedLubricant(null)
          }}
        />
      )}
      {restockTarget && (
        <UltraRestockModal
          lubricant={restockTarget}
          onRestock={handleRestock}
          onClose={() => setRestockTarget(null)}
        />
      )}
    </DashboardLayout>
  )
}
