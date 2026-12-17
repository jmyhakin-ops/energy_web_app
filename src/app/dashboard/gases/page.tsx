"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import Link from "next/link"
import {
  Flame,
  Plus,
  Edit,
  Trash2,
  Save,
  Loader2,
  RefreshCw,
  ShoppingCart,
  AlertTriangle,
  DollarSign,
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
  Database,
  Copy,
  CheckCircle2,
  Repeat,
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
import { supabase, isSupabaseConfigured, getActiveDbSchema } from "@/lib/supabase"
import { buildGasesTablesSql } from "@/lib/gases-sql"
import { computeInclusiveVat, isVatEnabledForCategory, loadTaxConfig } from "@/lib/tax-settings"
import {
  buildReceiptDataFromRetailItem,
  printCreditThermalReceipt,
} from "@/lib/credit-receipt-print"

interface GasItem {
  gas_id: number
  gas_code: string
  gas_name: string
  brand: string | null
  category: string
  weight_kg: number
  sale_type: string
  buying_price: number
  selling_price: number
  stock_quantity: number
  empty_cylinders: number
  reorder_level: number
  color_code: string | null
  is_active: boolean
  created_at?: string | null
}

interface GasSale {
  sale_id?: number
  id?: number
  gas_id: number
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

const GAS_CATEGORIES = [
  { value: "refill_6kg", label: "6kg Refill", badge: "Exchange", defaultKg: 6, saleType: "refill", color: "#0EA5E9", bg: "from-sky-50 to-cyan-50 border-sky-200" },
  { value: "refill_13kg", label: "13kg Refill", badge: "Exchange", defaultKg: 13, saleType: "refill", color: "#0284C7", bg: "from-blue-50 to-indigo-50 border-blue-200" },
  { value: "full_6kg", label: "6kg Full Set", badge: "New Tank", defaultKg: 6, saleType: "full_cylinder", color: "#10B981", bg: "from-emerald-50 to-teal-50 border-emerald-200" },
  { value: "full_13kg", label: "13kg Full Set", badge: "New Tank", defaultKg: 13, saleType: "full_cylinder", color: "#6366F1", bg: "from-indigo-50 to-violet-50 border-indigo-200" },
  { value: "commercial", label: "22.5–50kg", badge: "Commercial", defaultKg: 50, saleType: "refill", color: "#F59E0B", bg: "from-amber-50 to-orange-50 border-amber-200" },
  { value: "accessories", label: "Valves & Hose", badge: "Burners / Gear", defaultKg: 1, saleType: "accessory", color: "#EC4899", bg: "from-rose-50 to-pink-50 border-rose-200" },
]

const COLOR_SWATCHES = ["#0EA5E9", "#0284C7", "#10B981", "#6366F1", "#F59E0B", "#EC4899", "#EF4444"]

function generateGasCode(count: number): string {
  return `GAS${(count + 1).toString().padStart(2, "0")}`
}

function escapeHtmlCell(val: unknown): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

// ==================== 1. ADD / EDIT GAS CYLINDER MODAL ====================

function UltraGasFormModal({
  gas,
  nextNumber,
  onSave,
  onClose,
}: {
  gas: GasItem | null
  nextNumber: number
  onSave: (data: Partial<GasItem>) => Promise<void>
  onClose: () => void
}) {
  const isEditing = !!gas
  const [loading, setLoading] = useState(false)
  const [formData, setFormData] = useState({
    gas_code: isEditing ? gas.gas_code : generateGasCode(nextNumber),
    gas_name: gas?.gas_name || "",
    brand: gas?.brand || "",
    category: gas?.category || "refill_13kg",
    weight_kg: Number(gas?.weight_kg ?? 13),
    sale_type: gas?.sale_type || "refill",
    buying_price: Number(gas?.buying_price ?? 0),
    selling_price: Number(gas?.selling_price ?? 0),
    stock_quantity: Number(gas?.stock_quantity ?? 0),
    empty_cylinders: Number(gas?.empty_cylinders ?? 0),
    reorder_level: Number(gas?.reorder_level ?? 5),
    color_code: gas?.color_code || "#0EA5E9",
    is_active: gas?.is_active ?? true,
  })

  const profit = formData.selling_price - formData.buying_price
  const marginPct = formData.selling_price > 0 ? ((profit / formData.selling_price) * 100).toFixed(1) : "0.0"

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.gas_name.trim()) {
      toast.error("Required", "Enter LPG cylinder or gas product name")
      return
    }
    setLoading(true)
    try {
      await onSave(formData)
      onClose()
    } catch (error: unknown) {
      toast.error("Save Failed", getErrorMessage(error, "Could not save gas cylinder SKU"))
    } finally {
      setLoading(false)
    }
  }

  return (
    <UltraModalShell
      open
      onClose={onClose}
      maxWidth="max-w-2xl"
      gradient="linear-gradient(135deg, #0284c7 0%, #2563eb 55%, #0a224e 100%)"
      icon={<Flame className="w-5 h-5 text-white" />}
      title={isEditing ? `Edit Gas Cylinder · ${gas.gas_code}` : "Add LPG / Gas Cylinder SKU"}
      subtitle="Cylinder weights, refill/full pricing, empty shell tracking & stock thresholds"
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/20 border border-white/30 text-[10px] font-black text-white">
          {formData.gas_code}
        </span>
      }
      footer={
        <>
          <span className="text-[11px] text-slate-500 font-semibold">
            Filled Stock Value: <strong className="text-sky-700 font-mono">{formatCurrency(formData.selling_price * formData.stock_quantity)}</strong>
          </span>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={onClose} className="rounded-xl">
              Cancel
            </Button>
            <Button
              type="submit"
              form="gas-form"
              loading={loading}
              className="rounded-xl bg-gradient-to-r from-sky-600 via-blue-600 to-indigo-700 text-white font-black shadow-md"
            >
              <Save className="w-4 h-4 mr-1" /> {isEditing ? "Update Gas SKU" : "Create Gas SKU"}
            </Button>
          </div>
        </>
      }
    >
      <form id="gas-form" onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
        <div>
          <label className="block text-xs font-extrabold text-slate-700 mb-2">Cylinder Category</label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {GAS_CATEGORIES.map((c) => {
              const active = formData.category === c.value
              return (
                <button
                  key={c.value}
                  type="button"
                  onClick={() =>
                    setFormData({
                      ...formData,
                      category: c.value,
                      weight_kg: c.defaultKg,
                      sale_type: c.saleType,
                      color_code: c.color,
                    })
                  }
                  className={`p-2.5 rounded-xl border text-left transition ${
                    active
                      ? "bg-gradient-to-br from-sky-600 to-blue-700 text-white border-sky-600 shadow-md"
                      : `bg-gradient-to-br ${c.bg} text-slate-800 hover:shadow-sm`
                  }`}
                >
                  <p className="text-xs font-black truncate">{c.label}</p>
                  <p className={`text-[9.5px] font-semibold ${active ? "text-sky-100" : "text-slate-500"}`}>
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
              value={formData.gas_code}
              onChange={(e) => setFormData({ ...formData, gas_code: e.target.value.toUpperCase() })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-mono text-xs font-black text-slate-800 outline-none focus:bg-white focus:border-sky-500"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-slate-600 mb-1">Product / Cylinder Name *</label>
            <input
              type="text"
              value={formData.gas_name}
              onChange={(e) => setFormData({ ...formData, gas_name: e.target.value })}
              placeholder="e.g., ProGas 13kg Refill or TotalEnergies 6kg Full"
              className="w-full px-3 py-2 rounded-xl border border-sky-200 bg-[#f8fbff] text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-sky-500"
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">Gas Brand</label>
            <input
              type="text"
              value={formData.brand}
              onChange={(e) => setFormData({ ...formData, brand: e.target.value })}
              placeholder="ProGas, K-Gas, Total"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold outline-none focus:bg-white focus:border-sky-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">Weight (kg)</label>
            <input
              type="number"
              step="0.5"
              min="0"
              value={formData.weight_kg}
              onChange={(e) => setFormData({ ...formData, weight_kg: parseFloat(e.target.value) || 0 })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-mono font-bold outline-none focus:bg-white focus:border-sky-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">Sale Mode</label>
            <select
              value={formData.sale_type}
              onChange={(e) => setFormData({ ...formData, sale_type: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-bold outline-none focus:bg-white focus:border-sky-500"
            >
              <option value="refill">Refill (Cylinder Swap)</option>
              <option value="full_cylinder">Outright Full Cylinder</option>
              <option value="accessory">Regulator / Hose / Burner</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">Tag Color</label>
            <div className="flex items-center gap-1 pt-1.5">
              {COLOR_SWATCHES.map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setFormData({ ...formData, color_code: col })}
                  className={`w-5 h-5 rounded-full border-2 transition ${
                    formData.color_code === col ? "border-slate-900 scale-110" : "border-white shadow-sm"
                  }`}
                  style={{ backgroundColor: col }}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">Buying Cost</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={formData.buying_price}
              onChange={(e) => setFormData({ ...formData, buying_price: parseFloat(e.target.value) || 0 })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-mono font-bold outline-none focus:bg-white focus:border-sky-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-emerald-700 mb-1">Selling Price *</label>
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
            <label className="block text-xs font-bold text-sky-700 mb-1">Filled Stock</label>
            <input
              type="number"
              min="0"
              value={formData.stock_quantity}
              onChange={(e) => setFormData({ ...formData, stock_quantity: parseInt(e.target.value, 10) || 0 })}
              className="w-full px-3 py-2 rounded-xl border border-sky-200 bg-sky-50/40 text-xs font-mono font-black text-sky-900 outline-none focus:border-sky-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">Empty Shells</label>
            <input
              type="number"
              min="0"
              value={formData.empty_cylinders}
              onChange={(e) => setFormData({ ...formData, empty_cylinders: parseInt(e.target.value, 10) || 0 })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-mono font-bold outline-none focus:bg-white focus:border-sky-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-amber-700 mb-1">Reorder At</label>
            <input
              type="number"
              min="0"
              value={formData.reorder_level}
              onChange={(e) => setFormData({ ...formData, reorder_level: parseInt(e.target.value, 10) || 0 })}
              className="w-full px-3 py-2 rounded-xl border border-amber-200 bg-amber-50/40 text-xs font-mono font-bold outline-none focus:border-amber-500"
            />
          </div>
        </div>

        <div
          className={`p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
            profit >= 0 ? "bg-gradient-to-r from-sky-50 to-emerald-50 border-sky-200" : "bg-rose-50 border-rose-200"
          }`}
        >
          <span className="font-bold text-slate-700">Estimated Margin Per Cylinder</span>
          <span className={`font-black font-mono text-sm ${profit >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
            {formatCurrency(profit)} ({marginPct}%)
          </span>
        </div>
      </form>
    </UltraModalShell>
  )
}

// ==================== 2. SELL GAS CYLINDER MODAL ====================

function UltraSellGasModal({
  gas,
  stations,
  users,
  onSave,
  onClose,
}: {
  gas: GasItem
  stations: Station[]
  users: User[]
  onSave: (data: {
    gas_id: number
    station_id: number | null
    attendant_id: number | null
    quantity: number
    unit_price: number
    total_amount: number
    payment_method: "cash" | "mpesa"
    mpesa_receipt: string | null
  }) => Promise<void>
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

  const totalAmount = gas.selling_price * formData.quantity
  const remainingAfter = Math.max(0, gas.stock_quantity - formData.quantity)
  const taxCfg = useMemo(() => loadTaxConfig(), [])
  const vatSplit = computeInclusiveVat(
    totalAmount,
    isVatEnabledForCategory("gases", taxCfg),
    taxCfg.vatRatePct
  )

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (formData.quantity <= 0) {
      toast.error("Invalid Quantity", "Select at least 1 cylinder")
      return
    }
    if (formData.quantity > gas.stock_quantity) {
      toast.error("Insufficient Filled Stock", `Only ${gas.stock_quantity} filled unit(s) available`)
      return
    }
    setLoading(true)
    try {
      await onSave({
        gas_id: gas.gas_id,
        station_id: formData.station_id || null,
        attendant_id: formData.attendant_id || null,
        quantity: formData.quantity,
        unit_price: gas.selling_price,
        total_amount: totalAmount,
        payment_method: formData.payment_method,
        mpesa_receipt: formData.payment_method === "mpesa" ? formData.mpesa_receipt.trim() || null : null,
      })
      onClose()
    } catch (error: unknown) {
      toast.error("Sale Error", getErrorMessage(error, "Failed to record gas sale"))
    } finally {
      setLoading(false)
    }
  }

  return (
    <UltraModalShell
      open
      onClose={onClose}
      maxWidth="max-w-lg"
      gradient="linear-gradient(135deg, #0284c7 0%, #059669 55%, #0a224e 100%)"
      icon={<ShoppingCart className="w-5 h-5 text-white" />}
      title={`Sell · ${gas.gas_name}`}
      subtitle={`${gas.brand || "LPG"} · ${gas.weight_kg}kg (${gas.sale_type.replace("_", " ")}) · ${formatCurrency(gas.selling_price)}`}
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/20 border border-white/30 text-[10px] font-black text-white">
          {gas.stock_quantity} FILLED
        </span>
      }
      footer={
        <>
          <span className="text-[11px] font-bold text-slate-600">
            Remaining Filled: <strong className="text-sky-700 font-mono">{remainingAfter} units</strong>
          </span>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={onClose} className="rounded-xl">
              Cancel
            </Button>
            <Button
              type="submit"
              form="sell-gas-form"
              loading={loading}
              className="rounded-xl bg-gradient-to-r from-sky-600 to-emerald-600 text-white font-black shadow-md"
            >
              <ShoppingCart className="w-4 h-4 mr-1" /> Complete Sale ({formatCurrency(totalAmount)})
            </Button>
          </div>
        </>
      }
    >
      <form id="sell-gas-form" onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
              <Building2 className="w-3.5 h-3.5 text-sky-600" /> Fuel Station
            </label>
            <select
              value={formData.station_id}
              onChange={(e) => setFormData({ ...formData, station_id: parseInt(e.target.value, 10) })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-bold outline-none focus:bg-white focus:border-sky-500"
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
              <UserCheck className="w-3.5 h-3.5 text-indigo-600" /> Attendant / Seller
            </label>
            <select
              value={formData.attendant_id}
              onChange={(e) => setFormData({ ...formData, attendant_id: parseInt(e.target.value, 10) })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-bold outline-none focus:bg-white focus:border-sky-500"
            >
              {users.map((u) => (
                <option key={u.user_id} value={u.user_id}>
                  {u.full_name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-[#f8fbff] border border-slate-200 space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-extrabold text-slate-700">Cylinders / Units Sold</label>
            <div className="flex gap-1">
              {[1, 2, 3, 5].map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={q > gas.stock_quantity}
                  onClick={() => setFormData({ ...formData, quantity: q })}
                  className={`px-2.5 py-0.5 rounded-lg text-[10.5px] font-black transition disabled:opacity-40 ${
                    formData.quantity === q ? "bg-sky-600 text-white" : "bg-white border border-slate-200 text-slate-700"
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
              max={gas.stock_quantity}
              value={formData.quantity}
              onChange={(e) => setFormData({ ...formData, quantity: Math.max(1, parseInt(e.target.value, 10) || 1) })}
              className="flex-1 px-3 py-2 border border-slate-200 rounded-xl text-center text-lg font-black font-mono bg-white"
            />
            <button
              type="button"
              onClick={() => setFormData({ ...formData, quantity: Math.min(gas.stock_quantity, formData.quantity + 1) })}
              className="w-10 h-10 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-lg font-black"
            >
              +
            </button>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-gradient-to-r from-sky-50 to-emerald-50 border border-sky-200 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black uppercase text-sky-700">Total Sale Value</p>
            <p className="text-2xl font-black font-mono text-emerald-800">{formatCurrency(totalAmount)}</p>
          </div>
          <div className="text-right text-[11px] font-bold text-slate-600">
            <p>
              {formData.quantity} × {formatCurrency(gas.selling_price)}
            </p>
            <p className="text-[10px] text-blue-700 font-semibold mt-0.5">
              {vatSplit.isVatApplied
                ? `Incl. ${vatSplit.vatRatePct}% VAT: ${formatCurrency(vatSplit.vatAmount)} (Net ${formatCurrency(vatSplit.netAmount)})`
                : "VAT Exempt (Config)"}
            </p>
            {gas.sale_type === "refill" && (
              <p className="text-[10px] text-sky-700 mt-0.5">+ {formData.quantity} empty shell returned</p>
            )}
          </div>
        </div>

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
            <Smartphone className="w-4 h-4 text-emerald-600" /> M-Pesa C2B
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
          <input
            type="text"
            value={formData.mpesa_receipt}
            onChange={(e) => setFormData({ ...formData, mpesa_receipt: e.target.value.toUpperCase() })}
            placeholder="M-Pesa C2B Receipt Code (optional)"
            className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50/40 font-mono text-xs font-bold outline-none focus:border-emerald-500"
          />
        )}
      </form>
    </UltraModalShell>
  )
}

// ==================== 3. RESTOCK / SWAP CYLINDERS MODAL ====================

function UltraRestockGasModal({
  gas,
  onRestock,
  onClose,
}: {
  gas: GasItem
  onRestock: (g: GasItem, addedFilled: number, returnedEmpties: number, newBuyingPrice: number) => Promise<void>
  onClose: () => void
}) {
  const [addedFilled, setAddedFilled] = useState(10)
  const [returnedEmpties, setReturnedEmpties] = useState(Math.min(gas.empty_cylinders, 10))
  const [buyingPrice, setBuyingPrice] = useState(gas.buying_price)
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (addedFilled <= 0) {
      toast.error("Invalid Quantity", "Enter positive filled cylinder count")
      return
    }
    setSaving(true)
    try {
      await onRestock(gas, addedFilled, Math.max(0, returnedEmpties), buyingPrice)
      onClose()
    } catch (error: unknown) {
      toast.error("Restock Failed", getErrorMessage(error, "Could not update cylinder stock"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <UltraModalShell
      open
      onClose={onClose}
      maxWidth="max-w-md"
      gradient="linear-gradient(135deg, #0284c7 0%, #4f46e5 100%)"
      icon={<ArrowUpCircle className="w-5 h-5 text-white" />}
      title={`Restock Cylinders · ${gas.gas_code}`}
      subtitle={`${gas.gas_name} · Filled: ${gas.stock_quantity} · Empty: ${gas.empty_cylinders}`}
      footer={
        <>
          <span className="text-[11px] text-slate-500">
            New Filled Stock: <strong className="text-sky-700 font-mono">{gas.stock_quantity + addedFilled} units</strong>
          </span>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose} className="rounded-xl">
              Cancel
            </Button>
            <Button type="submit" form="restock-gas-form" loading={saving} className="rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-black">
              Save Restock
            </Button>
          </div>
        </>
      }
    >
      <form id="restock-gas-form" onSubmit={handleSubmit} className="p-5 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Filled Cylinders Received</label>
            <input
              type="number"
              min={1}
              value={addedFilled}
              onChange={(e) => setAddedFilled(Math.max(1, parseInt(e.target.value, 10) || 1))}
              className="w-full px-3 py-2.5 rounded-xl border-2 border-sky-200 bg-[#f8fbff] text-lg font-mono font-black text-sky-900"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Empties Sent Out</label>
            <input
              type="number"
              min={0}
              max={gas.empty_cylinders}
              value={returnedEmpties}
              onChange={(e) => setReturnedEmpties(Math.max(0, parseInt(e.target.value, 10) || 0))}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-[#f8fbff] text-lg font-mono font-bold text-slate-800"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Supplier Buying Cost (KES)</label>
          <input
            type="number"
            step="0.01"
            min={0}
            value={buyingPrice}
            onChange={(e) => setBuyingPrice(parseFloat(e.target.value) || 0)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-mono font-bold"
          />
        </div>
      </form>
    </UltraModalShell>
  )
}

// ==================== 4. MAIN GASES COMMAND CENTER ====================

export default function GasesPage() {
  const [gases, setGases] = useState<GasItem[]>([])
  const [gasSales, setGasSales] = useState<GasSale[]>([])
  const [stations, setStations] = useState<Station[]>([])
  const [users, setUsers] = useState<User[]>([])
  const [loading, setLoading] = useState(true)
  const [needsMigrationSql, setNeedsMigrationSql] = useState(false)

  const [searchQuery, setSearchQuery] = useState("")
  const [categoryFilter, setCategoryFilter] = useState<string>("all")
  const [brandFilter, setBrandFilter] = useState<string>("all")
  const [stockFilter, setStockFilter] = useState<"all" | "low" | "healthy">("all")
  const [sortBy, setSortBy] = useState<"value" | "stock_asc" | "price_desc" | "name">("value")
  const [viewMode, setViewMode] = useState<"cards" | "table" | "sales">("cards")

  const [showFormModal, setShowFormModal] = useState(false)
  const [showSellModal, setShowSellModal] = useState(false)
  const [restockTarget, setRestockTarget] = useState<GasItem | null>(null)
  const [selectedGas, setSelectedGas] = useState<GasItem | null>(null)

  const activeSchema = getActiveDbSchema()

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      if (!isSupabaseConfigured() || !supabase) {
        toast.error("Database Error", "Supabase not configured")
        setLoading(false)
        return
      }
      const [gasRes, gasSalesRes, stRes, usRes] = await Promise.all([
        supabase.from("gases").select("*").order("gas_id"),
        supabase.from("gas_sales").select("*").order("created_at", { ascending: false }).limit(300),
        supabase.from("stations").select("station_id, station_name").eq("is_active", true).order("station_name"),
        supabase.from("users_new").select("user_id, full_name").eq("is_active", true).order("full_name"),
      ])

      if (gasRes.error) {
        const msg = (gasRes.error.message || "").toLowerCase()
        if (gasRes.error.code === "42P01" || gasRes.error.code === "PGRST205" || msg.includes("does not exist") || msg.includes("schema cache")) {
          setNeedsMigrationSql(true)
        } else {
          toast.error("Load Error", getErrorMessage(gasRes.error, "Failed to load gas cylinders"))
        }
      } else {
        setNeedsMigrationSql(false)
      }

      setGases((gasRes.data || []) as GasItem[])
      setGasSales((gasSalesRes.data || []) as GasSale[])
      setStations(stRes.data || [])
      setUsers(usRes.data || [])
    } catch (error) {
      toast.error("Load Error", getErrorMessage(error, "Failed to load LPG gas inventory"))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const handleSaveGas = async (data: Partial<GasItem>) => {
    if (!supabase) throw new Error("No database")
    if (selectedGas) {
      const { error } = await supabase
        .from("gases")
        .update({ ...data, updated_at: new Date().toISOString() })
        .eq("gas_id", selectedGas.gas_id)
      if (error) throw error
      toast.success("Updated Gas SKU", data.gas_name || "")
    } else {
      const { error } = await supabase.from("gases").insert([data])
      if (error) throw error
      toast.success("Added Gas SKU", data.gas_name || "")
    }
    fetchData()
  }

  const handleSellGas = async (data: {
    gas_id: number
    station_id: number | null
    attendant_id: number | null
    quantity: number
    unit_price: number
    total_amount: number
    payment_method: "cash" | "mpesa"
    mpesa_receipt: string | null
  }) => {
    if (!supabase || !selectedGas) throw new Error("Invalid selection")
    const { error: saleError } = await supabase.from("gas_sales").insert([data])
    if (saleError) throw saleError

    const newStock = Math.max(0, selectedGas.stock_quantity - data.quantity)
    const nextEmpties =
      selectedGas.sale_type === "refill"
        ? Number(selectedGas.empty_cylinders || 0) + data.quantity
        : Number(selectedGas.empty_cylinders || 0)

    const { error: stockError } = await supabase
      .from("gases")
      .update({
        stock_quantity: newStock,
        empty_cylinders: nextEmpties,
        updated_at: new Date().toISOString(),
      })
      .eq("gas_id", selectedGas.gas_id)
    if (stockError) throw stockError

    toast.success("Gas Sale Recorded", `${data.quantity}× ${selectedGas.gas_name} · ${formatCurrency(data.total_amount)}`)
    fetchData()
  }

  const handleRestock = async (g: GasItem, addedFilled: number, returnedEmpties: number, newBuyingPrice: number) => {
    if (!supabase) throw new Error("No database")
    const { error } = await supabase
      .from("gases")
      .update({
        stock_quantity: g.stock_quantity + addedFilled,
        empty_cylinders: Math.max(0, g.empty_cylinders - returnedEmpties),
        buying_price: newBuyingPrice,
        updated_at: new Date().toISOString(),
      })
      .eq("gas_id", g.gas_id)
    if (error) throw error
    toast.success("Cylinders Replenished", `${g.gas_name} -> ${g.stock_quantity + addedFilled} filled units`)
    fetchData()
  }

  const handleDelete = async (g: GasItem) => {
    if (!confirm(`Delete ${g.gas_name}?`)) return
    if (!supabase) return
    const { error } = await supabase.from("gases").delete().eq("gas_id", g.gas_id)
    if (error) {
      toast.error("Delete Failed", error.message)
      return
    }
    toast.success("Deleted", g.gas_name)
    fetchData()
  }

  const brands = useMemo(() => {
    const s = new Set<string>()
    gases.forEach((g) => {
      if (g.brand?.trim()) s.add(g.brand.trim())
    })
    return Array.from(s).sort()
  }, [gases])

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

  const gasMap = useMemo(() => {
    const m = new Map<number, GasItem>()
    gases.forEach((g) => m.set(g.gas_id, g))
    return m
  }, [gases])

  const filteredGases = useMemo(() => {
    const list = gases.filter((g) => {
      const q = searchQuery.toLowerCase().trim()
      const matchesQ =
        !q ||
        g.gas_name.toLowerCase().includes(q) ||
        g.gas_code.toLowerCase().includes(q) ||
        (g.brand || "").toLowerCase().includes(q) ||
        String(g.weight_kg).includes(q)
      const matchesCat = categoryFilter === "all" || g.category === categoryFilter
      const matchesBrand = brandFilter === "all" || (g.brand || "") === brandFilter
      const isLow = g.stock_quantity <= g.reorder_level
      const matchesStock = stockFilter === "all" || (stockFilter === "low" ? isLow : !isLow)
      return matchesQ && matchesCat && matchesBrand && matchesStock
    })

    return list.sort((a, b) => {
      if (sortBy === "stock_asc") return a.stock_quantity - b.stock_quantity
      if (sortBy === "price_desc") return b.selling_price - a.selling_price
      if (sortBy === "name") return a.gas_name.localeCompare(b.gas_name)
      return b.selling_price * b.stock_quantity - a.selling_price * a.stock_quantity
    })
  }, [gases, searchQuery, categoryFilter, brandFilter, stockFilter, sortBy])

  const stats = useMemo(() => {
    const totalUnits = gases.reduce((acc, g) => acc + Number(g.stock_quantity || 0), 0)
    const totalEmpties = gases.reduce((acc, g) => acc + Number(g.empty_cylinders || 0), 0)
    const retailValue = gases.reduce((acc, g) => acc + Number(g.selling_price || 0) * Number(g.stock_quantity || 0), 0)
    const costValue = gases.reduce((acc, g) => acc + Number(g.buying_price || 0) * Number(g.stock_quantity || 0), 0)
    const profitPool = Math.max(0, retailValue - costValue)
    const lowStock = gases.filter((g) => g.stock_quantity <= g.reorder_level).length
    const salesTotal = gasSales.reduce((acc, s) => acc + Number(s.total_amount || 0), 0)
    const salesUnits = gasSales.reduce((acc, s) => acc + Number(s.quantity || 0), 0)
    const salesMpesaTotal = gasSales
      .filter((s) => (s.payment_method || "").toLowerCase() === "mpesa")
      .reduce((acc, s) => acc + Number(s.total_amount || 0), 0)
    const salesCashTotal = gasSales
      .filter((s) => (s.payment_method || "").toLowerCase() !== "mpesa")
      .reduce((acc, s) => acc + Number(s.total_amount || 0), 0)

    return {
      totalSkus: gases.length,
      totalUnits,
      totalEmpties,
      retailValue,
      costValue,
      profitPool,
      lowStock,
      salesTotal,
      salesUnits,
      salesMpesaTotal,
      salesCashTotal,
      salesCount: gasSales.length,
    }
  }, [gases, gasSales])

  const categoryBreakdown = useMemo(() => {
    return GAS_CATEGORIES.map((c) => {
      const items = gases.filter((g) => g.category === c.value)
      return {
        name: c.label,
        units: items.reduce((acc, g) => acc + g.stock_quantity, 0),
        value: items.reduce((acc, g) => acc + g.selling_price * g.stock_quantity, 0),
        color: c.color,
      }
    }).filter((x) => x.units > 0 || x.value > 0)
  }, [gases])

  const exportToExcel = () => {
    if (filteredGases.length === 0) {
      toast.info("Nothing to Export", "No gas products match current filters")
      return
    }
    let html = `<html><head><meta charset="utf-8"/><style>table{border-collapse:collapse;width:100%;font-family:Arial;}th{background:#0284c7;color:#fff;padding:8px;text-align:left;}td{padding:6px 8px;border:1px solid #e2e8f0;}</style></head><body>
    <h2>Alpha Energy - LPG & Cooking Gases Valuation Report (${escapeHtmlCell(activeSchema)})</h2>
    <p>Generated: ${escapeHtmlCell(new Date().toLocaleString())} · SKUs: ${filteredGases.length} · Total Retail Value: ${escapeHtmlCell(formatCurrency(stats.retailValue))}</p>
    <table><thead><tr><th>SKU</th><th>Product</th><th>Brand</th><th>Category</th><th>Weight (kg)</th><th>Mode</th><th>Buying</th><th>Selling</th><th>Filled Stock</th><th>Empty Shells</th><th>Retail Value</th></tr></thead><tbody>`
    filteredGases.forEach((g) => {
      html += `<tr><td><b>${escapeHtmlCell(g.gas_code)}</b></td><td>${escapeHtmlCell(g.gas_name)}</td><td>${escapeHtmlCell(g.brand || "—")}</td><td>${escapeHtmlCell(g.category)}</td><td>${g.weight_kg}</td><td>${escapeHtmlCell(g.sale_type)}</td><td>${escapeHtmlCell(formatCurrency(g.buying_price))}</td><td><b>${escapeHtmlCell(formatCurrency(g.selling_price))}</b></td><td>${g.stock_quantity}</td><td>${g.empty_cylinders}</td><td><b>${escapeHtmlCell(formatCurrency(g.selling_price * g.stock_quantity))}</b></td></tr>`
    })
    html += `</tbody></table></body></html>`
    const blob = new Blob([html], { type: "application/vnd.ms-excel" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `Alpha_Energy_Gases_${new Date().toISOString().slice(0, 10)}.xls`
    a.click()
    URL.revokeObjectURL(url)
    toast.success("Excel Exported", `${filteredGases.length} gas SKUs exported`)
  }

  const exportCsv = () => {
    if (filteredGases.length === 0) {
      toast.info("Nothing to Export", "No gas products match current filters")
      return
    }
    const headers = ["Code", "Name", "Brand", "Category", "Weight_Kg", "Sale_Type", "Buying_KES", "Selling_KES", "Filled_Qty", "Empty_Shells", "Reorder_Level", "Retail_Value_KES"]
    const lines = [
      headers.join(","),
      ...filteredGases.map((g) =>
        [
          `"${g.gas_code}"`,
          `"${g.gas_name.replace(/"/g, '""')}"`,
          `"${(g.brand || "").replace(/"/g, '""')}"`,
          `"${g.category}"`,
          g.weight_kg,
          `"${g.sale_type}"`,
          g.buying_price,
          g.selling_price,
          g.stock_quantity,
          g.empty_cylinders,
          g.reorder_level,
          g.selling_price * g.stock_quantity,
        ].join(",")
      ),
    ]
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `alpha-gases-inventory-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success("CSV Exported", `${filteredGases.length} gas SKUs exported`)
  }

  const copySetupSql = async () => {
    try {
      const sql = buildGasesTablesSql(activeSchema, true)
      await navigator.clipboard.writeText(sql)
      toast.success("Setup SQL Copied", `Paste & run in Supabase SQL Editor for schema "${activeSchema}"`)
    } catch {
      toast.error("Copy Failed", "Please check browser clipboard permissions")
    }
  }

  return (
    <DashboardLayout>
      <div className="space-y-5">
        {/* 1. ALPHAFUEL SKY-CYAN PEARL HEADER */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[26px] border border-white shadow-[0_8px_32px_rgba(15,40,95,0.07)] p-5 space-y-4 no-print">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-sky-50 via-white to-indigo-50 border border-sky-200 flex items-center justify-center shrink-0 shadow-sm p-1">
                <img
                  src="/images/ic-gas-cylinder.png"
                  alt="LPG Cooking Gas Cylinders"
                  className="w-11 h-11 object-contain"
                />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight truncate">
                    LPG &amp; Cooking Gases Command Center
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200 text-[10.5px] font-black">
                    <Sparkles className="w-3 h-3" /> {stats.totalSkus} SKUs · {stats.totalUnits} Filled · {stats.totalEmpties} Empty
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Manage 6kg / 13kg / commercial LPG refills, full cylinders, empty shell returns, POS sales &amp; live stock valuation
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/dashboard/lubricants"
                className="px-3 py-1.5 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold transition"
              >
                Lubricants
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
                  setSelectedGas(null)
                  setShowFormModal(true)
                }}
                disabled={needsMigrationSql}
                className="rounded-full bg-gradient-to-r from-sky-600 via-blue-600 to-indigo-700 text-white text-xs font-black shadow-md hover:opacity-95"
              >
                <Plus className="w-4 h-4 mr-1" /> Add Gas Cylinder
              </Button>
            </div>
          </div>

          {needsMigrationSql && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-amber-950">
                <Database className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-xs space-y-0.5">
                  <p className="font-black">One-Time Database Setup Required for &quot;{activeSchema}&quot;.gases</p>
                  <p className="text-[11px] text-amber-800">
                    Run the Gases SQL migration once in Supabase Dashboard → SQL Editor to create <code>gases</code> and <code>gas_sales</code> tables with starter 6kg/13kg SKUs, then click Refresh.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                onClick={copySetupSql}
                className="rounded-full bg-amber-600 hover:bg-amber-700 text-white text-xs font-black shrink-0"
              >
                <Copy className="w-3.5 h-3.5 mr-1.5" /> Copy Gases SQL ({activeSchema})
              </Button>
            </div>
          )}
        </div>

        {/* 2. 6-CARD LIVE TRENDS HERO STRIP */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
          <UltraHeroCard
            variant="emerald"
            icon={<DollarSign className="w-4 h-4" />}
            label="Retail Gas Value"
            value={formatCurrency(stats.retailValue)}
            badge={`${stats.totalSkus} SKUs`}
            sublabel={`Cost Basis: ${formatCurrency(stats.costValue)}`}
            trendSeries={gases.map((g) => g.selling_price * g.stock_quantity)}
          />
          <UltraHeroCard
            variant="blue"
            icon={<Flame className="w-4 h-4" />}
            label="Filled Cylinders"
            value={stats.totalUnits.toLocaleString()}
            badge={`${brands.length} Brands`}
            sublabel={`${stats.totalEmpties} empty shells on site`}
            trendSeries={gases.map((g) => g.stock_quantity)}
          />
          <UltraHeroCard
            variant="purple"
            icon={<TrendingUp className="w-4 h-4" />}
            label="Margin Potential"
            value={formatCurrency(stats.profitPool)}
            badge="Profit Pool"
            sublabel="Retail minus refill cost"
            trendSeries={gases.map((g) => Math.max(0, g.selling_price - g.buying_price) * g.stock_quantity)}
          />
          <UltraHeroCard
            variant="cyan"
            icon={<ShoppingCart className="w-4 h-4" />}
            label="Recorded Gas Sales"
            value={formatCurrency(stats.salesTotal)}
            badge={`${stats.salesCount} Tx`}
            sublabel={`${stats.salesUnits} cylinders sold`}
            trendSeries={gasSales.map((s) => Number(s.total_amount || 0))}
            onClick={() => setViewMode("sales")}
          />
          <UltraHeroCard
            variant={stats.lowStock > 0 ? "rose" : "emerald"}
            icon={<AlertTriangle className="w-4 h-4" />}
            label="Low Stock Alerts"
            value={stats.lowStock}
            badge={stats.lowStock > 0 ? "Reorder" : "Optimal"}
            sublabel="Filled stock below limit"
            trendSeries={gases.map((g) => g.reorder_level)}
            onClick={() => setStockFilter(stockFilter === "low" ? "all" : "low")}
          />
          <UltraHeroCard
            variant="amber"
            icon={<Layers className="w-4 h-4" />}
            label="Active Cylinder Types"
            value={categoryBreakdown.length}
            badge="LPG Sizes"
            sublabel={categoryBreakdown[0]?.name || "6kg & 13kg LPG"}
            trendSeries={categoryBreakdown.map((c) => c.value)}
          />
        </div>

        {/* 3. RECHARTS LPG VALUATION & CYLINDER MIX ANALYTICS */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 no-print">
          <Card className="lg:col-span-7 border-sky-100 bg-gradient-to-br from-white via-sky-50/20 to-indigo-50/20 shadow-sm rounded-[24px]">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-black text-slate-900 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-sky-600" />
                LPG Valuation by Cylinder Category (Live Data)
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
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">No LPG stock data yet</div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-5 border-indigo-100 bg-gradient-to-br from-white via-indigo-50/20 to-sky-50/20 shadow-sm rounded-[24px]">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Flame className="w-4 h-4 text-sky-600" />
                Filled Cylinder Mix Across Sizes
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
                        <Tooltip formatter={(v: unknown) => `${v} cylinders`} />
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
                        const found = GAS_CATEGORIES.find((x) => x.label === cat.name)
                        if (found) setCategoryFilter(categoryFilter === found.value ? "all" : found.value)
                      }}
                      className="w-full flex items-center justify-between text-xs px-2.5 py-1.5 rounded-xl bg-white border border-slate-100 hover:border-sky-300 transition"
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
                    : "bg-[#f4f7fc] text-slate-600 hover:bg-sky-50 hover:text-sky-700"
                }`}
              >
                All Categories ({gases.length})
              </button>
              {GAS_CATEGORIES.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setCategoryFilter(categoryFilter === c.value ? "all" : c.value)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition ${
                    categoryFilter === c.value
                      ? "bg-gradient-to-r from-sky-600 to-blue-700 text-white shadow-sm"
                      : "bg-[#f4f7fc] text-slate-600 hover:bg-sky-50 hover:text-sky-700"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 bg-[#f4f7fc] p-1 rounded-full border border-slate-200">
              {[
                { id: "cards" as const, label: "Cylinder Cards", icon: LayoutGrid },
                { id: "table" as const, label: "Valuation Table", icon: List },
                { id: "sales" as const, label: `Sales (${gasSales.length})`, icon: Receipt },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setViewMode(m.id)}
                  className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold transition ${
                    viewMode === m.id ? "bg-white text-sky-700 shadow-sm" : "text-slate-500 hover:text-slate-900"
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
                placeholder="Search SKU code, brand (ProGas, K-Gas), weight (6kg, 13kg)..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold outline-none focus:bg-white focus:border-sky-500"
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
                onChange={(e) => setStockFilter(e.target.value as "all" | "low" | "healthy")}
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-bold text-slate-800 outline-none"
              >
                <option value="all">All Stock Levels</option>
                <option value="low">Low Stock Only</option>
                <option value="healthy">Healthy Stock</option>
              </select>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as "value" | "stock_asc" | "price_desc" | "name")}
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

        {/* 5. DISPLAY MODES */}
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 rounded-3xl bg-white/90 border border-slate-100">
            <Loader2 className="w-9 h-9 text-sky-600 animate-spin mb-2" />
            <p className="text-xs font-bold text-slate-500">Syncing LPG cylinder inventory...</p>
          </div>
        ) : viewMode === "cards" ? (
          filteredGases.length === 0 ? (
            <div className="py-16 text-center rounded-3xl bg-white/90 border border-slate-200 text-slate-400">
              <Flame className="w-12 h-12 mx-auto mb-2 opacity-50" />
              <p className="text-sm font-bold text-slate-600">No gas cylinders match current filters</p>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredGases.map((g) => {
                const isLowStock = g.stock_quantity <= g.reorder_level
                const cat = GAS_CATEGORIES.find((c) => c.value === g.category)
                const accent = g.color_code || cat?.color || "#0EA5E9"
                const retailVal = g.selling_price * g.stock_quantity
                const maxBar = Math.max(30, g.reorder_level * 4)
                const fillPct = Math.min(100, Math.round((g.stock_quantity / maxBar) * 100))

                return (
                  <div
                    key={g.gas_id}
                    className="group relative overflow-hidden rounded-[22px] bg-white/95 border border-slate-200/85 hover:border-sky-300 shadow-sm hover:shadow-xl transition-all p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="absolute top-0 left-0 right-0 h-1.5" style={{ backgroundColor: accent }} />

                    <div className="space-y-2.5 pt-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="px-2 py-0.5 rounded-lg text-white font-mono text-[10px] font-black shadow-sm"
                            style={{ backgroundColor: accent }}
                          >
                            {g.gas_code}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-extrabold truncate">
                            {g.weight_kg}kg · {g.sale_type === "refill" ? "Refill" : g.sale_type === "full_cylinder" ? "Full" : "Gear"}
                          </span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black border shrink-0 ${
                            isLowStock
                              ? "bg-rose-50 text-rose-700 border-rose-200"
                              : "bg-sky-50 text-sky-700 border-sky-200"
                          }`}
                        >
                          {g.stock_quantity} filled
                        </span>
                      </div>

                      <div>
                        <h3 className="text-sm font-black text-slate-900 truncate group-hover:text-sky-700 transition-colors">
                          {g.gas_name}
                        </h3>
                        <p className="text-[11px] text-slate-500 font-medium mt-0.5 flex items-center gap-1.5">
                          <span>{g.brand || "LPG"}</span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-0.5 text-slate-600 font-semibold">
                            <Repeat className="w-3 h-3 text-sky-600" /> {g.empty_cylinders} empty shells
                          </span>
                        </p>
                      </div>

                      <div className="p-2.5 rounded-xl bg-gradient-to-r from-[#f8fbff] to-sky-50/50 border border-slate-100 flex items-center justify-between">
                        <div>
                          <p className="text-[9.5px] font-bold uppercase text-slate-400">Unit Price</p>
                          <p className="text-base font-black font-mono text-emerald-700">{formatCurrency(g.selling_price)}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-[9.5px] font-bold uppercase text-slate-400">Stock Value</p>
                          <p className="text-xs font-black font-mono text-slate-800">{formatCurrency(retailVal)}</p>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-[10px] text-slate-500 font-semibold">
                          <span>Filled Depth (Reorder ≤ {g.reorder_level})</span>
                          <span>{fillPct}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${isLowStock ? "bg-rose-500" : "bg-sky-500"}`}
                            style={{ width: `${Math.max(8, fillPct)}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedGas(g)
                          setShowSellModal(true)
                        }}
                        disabled={g.stock_quantity <= 0}
                        className="flex-1 py-2 px-2.5 rounded-xl bg-gradient-to-r from-sky-600 to-emerald-600 hover:opacity-95 disabled:opacity-40 text-white text-xs font-black flex items-center justify-center gap-1 shadow-sm"
                      >
                        <ShoppingCart className="w-3.5 h-3.5" /> Sell
                      </button>
                      <button
                        type="button"
                        onClick={() => setRestockTarget(g)}
                        className="px-2.5 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-xs font-bold"
                        title="Restock Filled Cylinders"
                      >
                        +Stock
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedGas(g)
                          setShowFormModal(true)
                        }}
                        className="p-2 rounded-xl bg-slate-100 hover:bg-indigo-100 text-indigo-700"
                        title="Edit Gas Cylinder"
                      >
                        <Edit className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(g)}
                        className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600"
                        title="Delete Gas Cylinder"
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
              <table className="w-full text-xs border-collapse min-w-[940px]">
                <thead className="bg-[#f4f7fc] border-b border-slate-200 text-[10px] font-black uppercase text-slate-600">
                  <tr>
                    <th className="px-4 py-3 text-left">SKU</th>
                    <th className="px-4 py-3 text-left">Cylinder &amp; Brand</th>
                    <th className="px-4 py-3 text-left">Type</th>
                    <th className="px-4 py-3 text-right">Weight</th>
                    <th className="px-4 py-3 text-right">Buying</th>
                    <th className="px-4 py-3 text-right">Selling</th>
                    <th className="px-4 py-3 text-right">Filled</th>
                    <th className="px-4 py-3 text-right">Empties</th>
                    <th className="px-4 py-3 text-right">Valuation</th>
                    <th className="px-4 py-3 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredGases.map((g) => {
                    const isLow = g.stock_quantity <= g.reorder_level
                    return (
                      <tr key={g.gas_id} className="hover:bg-sky-50/40">
                        <td className="px-4 py-3 font-mono font-black text-sky-700">{g.gas_code}</td>
                        <td className="px-4 py-3">
                          <p className="font-bold text-slate-900">{g.gas_name}</p>
                          <p className="text-[10px] text-slate-500">{g.brand || "LPG"}</p>
                        </td>
                        <td className="px-4 py-3 capitalize font-semibold text-slate-700">{g.sale_type.replace(/_/g, " ")}</td>
                        <td className="px-4 py-3 text-right font-mono">{g.weight_kg} kg</td>
                        <td className="px-4 py-3 text-right font-mono">{formatCurrency(g.buying_price)}</td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700">{formatCurrency(g.selling_price)}</td>
                        <td className="px-4 py-3 text-right font-mono font-black">
                          <span className={isLow ? "text-rose-600" : "text-slate-900"}>{g.stock_quantity}</span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-slate-600">{g.empty_cylinders}</td>
                        <td className="px-4 py-3 text-right font-mono font-black text-slate-900">
                          {formatCurrency(g.selling_price * g.stock_quantity)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedGas(g)
                                setShowSellModal(true)
                              }}
                              className="px-2.5 py-1 rounded-lg bg-sky-600 text-white text-[10.5px] font-bold"
                            >
                              Sell
                            </button>
                            <button
                              type="button"
                              onClick={() => setRestockTarget(g)}
                              className="px-2.5 py-1 rounded-lg bg-sky-50 text-sky-700 border border-sky-200 text-[10.5px] font-bold"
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
                <h3 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-sky-600" /> LPG &amp; Gas Cylinder POS Sales Ledger
                </h3>
                <p className="text-xs text-slate-500">
                  {gasSales.length} recorded transactions · {stats.salesUnits} cylinders sold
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
            {gasSales.length === 0 ? (
              <div className="py-14 text-center text-xs text-slate-400">
                No gas cylinder POS sales recorded yet — click <strong>Sell</strong> above or sell directly from the Mobile APK.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-[#f4f7fc] border-b border-slate-200 text-[10px] font-black uppercase text-slate-600">
                    <tr>
                      <th className="px-4 py-3 text-left">Gas Product</th>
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
                    {gasSales.map((s, idx) => (
                      <tr key={s.sale_id || s.id || idx} className="hover:bg-sky-50/35">
                        <td className="px-4 py-3 font-bold text-slate-900">
                          {gasMap.get(s.gas_id)?.gas_name || `Gas #${s.gas_id}`}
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
                                  receiptNo: `GAS-${String(s.sale_id || s.id || idx + 1).padStart(5, "0")}`,
                                  category: "gases",
                                  itemName: gasMap.get(s.gas_id)?.gas_name || `LPG Gas #${s.gas_id}`,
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
                            title="Print 80mm Thermal Receipt (Gases 16% VAT Incl.)"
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

      {showFormModal && (
        <UltraGasFormModal
          gas={selectedGas}
          nextNumber={gases.length}
          onSave={handleSaveGas}
          onClose={() => {
            setShowFormModal(false)
            setSelectedGas(null)
          }}
        />
      )}
      {showSellModal && selectedGas && (
        <UltraSellGasModal
          gas={selectedGas}
          stations={stations}
          users={users}
          onSave={handleSellGas}
          onClose={() => {
            setShowSellModal(false)
            setSelectedGas(null)
          }}
        />
      )}
      {restockTarget && (
        <UltraRestockGasModal
          gas={restockTarget}
          onRestock={handleRestock}
          onClose={() => setRestockTarget(null)}
        />
      )}
    </DashboardLayout>
  )
}
