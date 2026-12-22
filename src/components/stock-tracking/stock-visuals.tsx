"use client"

import React, { useMemo, useState } from "react"
import {
  Droplet,
  Fuel,
  Gauge,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  TrendingUp,
  TrendingDown,
  Truck,
  Banknote,
  Smartphone,
  CreditCard,
  Scale,
  Plus,
  Save,
  Clock,
  Building2,
  User,
  Activity,
} from "lucide-react"
import { UltraModalShell } from "@/components/ui/ultra-modal-shell"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { formatCurrency, formatDateTime, formatExactPrice, exactDecimalDiff } from "@/lib/utils"
import {
  STATUS_STYLES,
  type LiveTankSnapshot,
  type NozzleBalanceSnapshot,
  type PumpStockSnapshot,
  type StockGrandTotals,
  type EnrichedShiftAudit,
  type DailyVariancePoint,
  type RiskEntitySummary,
  type StationInfo,
  type FuelTypeInfo,
  type VarStatus,
} from "./stock-intelligence"

// ==================== 0. GRAND TOTALS VOLUMES & VALUES ROLLUP STRIP ====================

export function GrandTotalsCommandStrip({
  totals,
  costOverrides,
  onChangeCostOverride,
}: {
  totals: StockGrandTotals
  costOverrides: Record<number, number>
  onChangeCostOverride: (fuelTypeId: number, costPerLiter: number) => void
}) {
  return (
    <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-blue-200/80 shadow-[0_8px_32px_rgba(12,35,90,0.08)] p-4 sm:p-5 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#071b45] via-[#1d4ed8] to-[#059669] text-white flex items-center justify-center shadow-sm shrink-0">
            <Scale className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-xs sm:text-sm font-black text-slate-900 uppercase tracking-wide">
              Grand Final Totals — All Tanks, Pumps &amp; Nozzles (Liters × Cost &amp; Sales Price)
            </h2>
            <p className="text-[11px] text-slate-500 font-medium">
              Grand Total Liters multiplied by Buying Cost/L and Selling Price/L across every grade
            </p>
          </div>
        </div>
        <span className="px-3 py-1 rounded-full bg-slate-900 text-white text-[10.5px] font-extrabold">
          {totals.tankCount} Tanks · {totals.pumpCount} Pumps · {totals.nozzleCount} Nozzles
        </span>
      </div>

      {/* 4 Executive Grand Final Totals Bento Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {/* 1. ALL TANKS GRAND FINAL TOTAL */}
        <div className="rounded-2xl p-3.5 bg-gradient-to-br from-[#eff6ff] via-white to-[#ecfdf5] border border-blue-200/90 space-y-2">
          <div className="flex items-center justify-between text-[10.5px] font-extrabold text-blue-800 uppercase">
            <span>All Tanks Grand Total</span>
            <span>{totals.tankCount} Tanks</span>
          </div>
          <div>
            <p className="text-[9.5px] font-bold uppercase text-slate-400">Grand Total Liters (All Tanks)</p>
            <p className="text-xl font-black font-mono text-slate-900 leading-tight">
              {totals.totalTankVolumeLiters.toLocaleString("en-KE", { maximumFractionDigits: 2 })} L
            </p>
          </div>
          <div className="grid grid-cols-2 gap-1.5 pt-1.5 border-t border-blue-100 text-[10.5px] font-mono">
            <div>
              <span className="block font-sans text-[9px] font-bold uppercase text-slate-500">Value @ Cost</span>
              <span className="font-black text-slate-800">
                {totals.totalTankCostValueKes > 0 ? formatCurrency(totals.totalTankCostValueKes) : "Set Cost/L"}
              </span>
            </div>
            <div className="text-right">
              <span className="block font-sans text-[9px] font-bold uppercase text-emerald-700">Value @ Sales</span>
              <span className="font-black text-emerald-700">{formatCurrency(totals.totalTankValueKes)}</span>
            </div>
          </div>
          {totals.totalTankCostValueKes > 0 && (
            <p className="text-[10px] font-mono font-bold text-indigo-700 pt-0.5">
              Est. Profit: {formatCurrency(totals.totalTankProfitKes)}
            </p>
          )}
        </div>

        {/* 2. ALL PUMPS GRAND FINAL TOTAL */}
        <div className="rounded-2xl p-3.5 bg-gradient-to-br from-[#ecfdf5] via-white to-[#f0fdfa] border border-emerald-200/90 space-y-2">
          <div className="flex items-center justify-between text-[10.5px] font-extrabold text-emerald-800 uppercase">
            <span>All Pumps Grand Total</span>
            <span>{totals.activePumpCount}/{totals.pumpCount} Live</span>
          </div>
          <div>
            <p className="text-[9.5px] font-bold uppercase text-slate-400">Grand Total Liters Sold</p>
            <p className="text-xl font-black font-mono text-slate-900 leading-tight">
              {totals.totalPumpVolumeLiters.toLocaleString("en-KE", { maximumFractionDigits: 2 })} L
            </p>
          </div>
          <div className="grid grid-cols-2 gap-1.5 pt-1.5 border-t border-emerald-100 text-[10.5px] font-mono">
            <div>
              <span className="block font-sans text-[9px] font-bold uppercase text-slate-500">Cost (Cost×L)</span>
              <span className="font-black text-slate-800">
                {totals.totalPumpCostValueKes > 0 ? formatCurrency(totals.totalPumpCostValueKes) : "Set Cost/L"}
              </span>
            </div>
            <div className="text-right">
              <span className="block font-sans text-[9px] font-bold uppercase text-emerald-700">Sales (Price×L)</span>
              <span className="font-black text-emerald-700">{formatCurrency(totals.totalPumpValueKes)}</span>
            </div>
          </div>
          <p className="text-[10px] font-mono font-bold text-slate-600 pt-0.5">
            {totals.totalPumpCostValueKes > 0
              ? `Gross Profit: ${formatCurrency(totals.totalPumpProfitKes)}`
              : `Meter Sum: ${totals.totalPumpBalanceMeterLiters.toLocaleString("en-KE", { maximumFractionDigits: 1 })} L`}
          </p>
        </div>

        {/* 3. ALL NOZZLES (A + B) GRAND FINAL TOTAL */}
        <div className="rounded-2xl p-3.5 bg-gradient-to-br from-[#eef2ff] via-white to-[#f5f3ff] border border-indigo-200/90 space-y-2">
          <div className="flex items-center justify-between text-[10.5px] font-extrabold text-indigo-800 uppercase">
            <span>All Nozzles Grand Total</span>
            <span>{totals.activeNozzleCount}/{totals.nozzleCount} Live</span>
          </div>
          <div>
            <p className="text-[9.5px] font-bold uppercase text-slate-400">Grand Total Nozzle Liters</p>
            <p className="text-xl font-black font-mono text-slate-900 leading-tight">
              {totals.totalNozzleVolumeLiters.toLocaleString("en-KE", { maximumFractionDigits: 2 })} L
            </p>
          </div>
          <div className="grid grid-cols-2 gap-1.5 pt-1.5 border-t border-indigo-100 text-[10.5px] font-mono">
            <div>
              <span className="block font-sans text-[9px] font-bold uppercase text-slate-500">Cost Value</span>
              <span className="font-black text-slate-800">
                {totals.totalNozzleCostValueKes > 0 ? formatCurrency(totals.totalNozzleCostValueKes) : "Set Cost/L"}
              </span>
            </div>
            <div className="text-right">
              <span className="block font-sans text-[9px] font-bold uppercase text-indigo-700">Sales Value</span>
              <span className="font-black text-indigo-700">{formatCurrency(totals.totalNozzleValueKes)}</span>
            </div>
          </div>
          <p className="text-[10px] font-mono text-slate-600 truncate pt-0.5">
            A: {totals.nozzleAVolumeLiters.toLocaleString("en-KE", { maximumFractionDigits: 1 })}L · B: {totals.nozzleBVolumeLiters.toLocaleString("en-KE", { maximumFractionDigits: 1 })}L · Bal {totals.totalNozzleBalanceMeterLiters.toLocaleString("en-KE", { maximumFractionDigits: 0 })}L
          </p>
        </div>

        {/* 4. REFILLS & NET VARIANCE GRAND TOTAL */}
        <div className="rounded-2xl p-3.5 bg-gradient-to-br from-[#f0fdfa] via-white to-[#fff7ed] border border-teal-200/90 space-y-2">
          <div className="flex items-center justify-between text-[10.5px] font-extrabold text-teal-800 uppercase">
            <span>Deliveries &amp; Net Var</span>
            <span>{totals.refillCount} Refills</span>
          </div>
          <div>
            <p className="text-[9.5px] font-bold uppercase text-slate-400">Grand Total Refill Liters</p>
            <p className="text-xl font-black font-mono text-teal-800 leading-tight">
              +{totals.totalRefillVolumeLiters.toLocaleString("en-KE", { maximumFractionDigits: 1 })} L
            </p>
          </div>
          <div className="grid grid-cols-2 gap-1.5 pt-1.5 border-t border-teal-100 text-[10.5px] font-mono">
            <div>
              <span className="block font-sans text-[9px] font-bold uppercase text-slate-500">Refill Cost</span>
              <span className="font-black text-slate-800">
                {totals.totalRefillValueKes > 0 ? formatCurrency(totals.totalRefillValueKes) : "—"}
              </span>
            </div>
            <div className="text-right">
              <span className="block font-sans text-[9px] font-bold uppercase text-slate-500">Tank Var</span>
              <span className={`font-black ${Math.abs(totals.netTankVarianceLiters) < 5 ? "text-emerald-700" : "text-rose-700"}`}>
                {totals.netTankVarianceLiters >= 0 ? "+" : ""}{totals.netTankVarianceLiters.toFixed(1)} L
              </span>
            </div>
          </div>
          <p className="text-[10px] font-mono text-slate-500 truncate pt-0.5">
            Var Impact: {formatExactPrice(totals.netTankVarianceKes, { signed: true })}
          </p>
        </div>
      </div>

      {/* Per-Fuel Grade Buying Cost/L Input & Cost vs Sales Formula Breakdown */}
      {totals.fuelGradeValuations.length > 0 && (
        <div className="rounded-2xl bg-[#f7fafe] border border-slate-200/80 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10.5px] font-black uppercase tracking-wider text-slate-700">
              Fuel Grade Stock Valuation Breakdown (Buying Cost/L × Tank Liters vs Selling Price/L × Tank Liters)
            </span>
            <span className="text-[10px] text-slate-500 font-medium">
              Auto-reads Refill Cost/L or enter Buying Cost/L below to compute Stock @ Cost live
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
            {totals.fuelGradeValuations.map((g) => {
              const hasOverride = (costOverrides[g.fuelTypeId] || 0) > 0
              return (
                <div
                  key={g.fuelTypeId}
                  className="bg-white rounded-xl border border-slate-200/90 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: g.colorCode }} />
                      <span className="font-black text-slate-900">{g.fuelName}</span>
                      <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200 text-[10px] font-mono font-black">
                        {g.tankLiters.toLocaleString("en-KE", { maximumFractionDigits: 1 })} L
                      </span>
                    </div>
                    <p className="text-[10.5px] font-mono text-slate-600 mt-1">
                      Sell <strong className="text-slate-900">{formatExactPrice(g.pricePerLiter)}/L</strong> ={" "}
                      <strong className="text-emerald-700">{formatCurrency(g.tankSalesKes)}</strong>
                      {g.costPerLiter > 0 && (
                        <>
                          {" "}· Cost = <strong className="text-blue-800">{formatCurrency(g.tankCostKes)}</strong>
                        </>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <label className="text-[10px] font-bold text-slate-500 uppercase">Cost/L:</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={hasOverride ? costOverrides[g.fuelTypeId] : g.costPerLiter > 0 ? g.costPerLiter : ""}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value)
                        onChangeCostOverride(g.fuelTypeId, Number.isFinite(val) && val > 0 ? val : 0)
                      }}
                      placeholder="e.g. 205"
                      className="w-24 px-2.5 py-1 rounded-lg border border-blue-200 bg-[#f8fbff] text-xs font-mono font-black text-slate-900 text-right outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

export function LiveTankGrandTotalBar({ totals }: { totals: StockGrandTotals }) {
  return (
    <div className="rounded-2xl bg-gradient-to-r from-[#eff6ff] via-white to-[#ecfdf5] border border-blue-200/80 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
      <div className="flex items-center gap-2 font-black text-slate-800">
        <Droplet className="w-4 h-4 text-blue-600" />
        <span>Tanks Grand Final Total ({totals.tankCount} Tanks)</span>
      </div>
      <div className="flex flex-wrap items-center gap-4 font-mono">
        <span>
          <span className="font-sans text-[10.5px] font-bold text-slate-500 uppercase mr-1">Grand Total Liters:</span>
          <strong className="text-slate-900 font-black">
            {totals.totalTankVolumeLiters.toLocaleString("en-KE", { maximumFractionDigits: 2 })} L
          </strong>
        </span>
        <span>
          <span className="font-sans text-[10.5px] font-bold text-slate-500 uppercase mr-1">Total @ Cost:</span>
          <strong className="text-blue-800 font-black">
            {totals.totalTankCostValueKes > 0 ? formatCurrency(totals.totalTankCostValueKes) : "—"}
          </strong>
        </span>
        <span>
          <span className="font-sans text-[10.5px] font-bold text-slate-500 uppercase mr-1">Total @ Sales Price:</span>
          <strong className="text-emerald-700 font-black">
            {formatCurrency(totals.totalTankValueKes)}
          </strong>
        </span>
        {totals.totalTankCostValueKes > 0 && (
          <span>
            <span className="font-sans text-[10.5px] font-bold text-slate-500 uppercase mr-1">Profit Margin:</span>
            <strong className="text-indigo-700 font-black">{formatCurrency(totals.totalTankProfitKes)}</strong>
          </span>
        )}
      </div>
    </div>
  )
}

// ==================== 1. LIVE UNDERGROUND TANK BENTO CARD ====================

export function LiveTankBentoCard({
  tank,
  onRecordDip,
}: {
  tank: LiveTankSnapshot
  onRecordDip: (stationId: number, fuelTypeId: number) => void
}) {
  const fc = tank.colorCode || "#2563eb"
  const capRef = Math.max(15000, tank.dipAnchorLiters * 1.15, tank.estimatedStockLiters * 1.05)
  const fillPct = Math.max(4, Math.min(100, (tank.estimatedStockLiters / capRef) * 100))

  const tierCfg =
    tank.healthTier === "critical"
      ? { pill: "bg-rose-50 text-rose-700 border-rose-200", label: "Critical Low" }
      : tank.healthTier === "low"
      ? { pill: "bg-amber-50 text-amber-800 border-amber-200", label: "Low Level" }
      : { pill: "bg-emerald-50 text-emerald-700 border-emerald-200", label: "Healthy" }

  return (
    <div className="group bg-white/95 backdrop-blur-xl rounded-[22px] border border-white/95 shadow-[0_6px_26px_rgba(15,40,95,0.06)] hover:shadow-[0_14px_34px_rgba(37,99,235,0.13)] hover:-translate-y-0.5 transition-all duration-200 p-4 flex flex-col justify-between gap-3.5 relative overflow-hidden">
      <div
        className="absolute top-0 left-0 right-0 h-1.5"
        style={{ background: `linear-gradient(90deg, ${fc}, ${fc}99)` }}
      />

      {/* Top Row: Station + Fuel + Health Tier */}
      <div className="flex items-start justify-between gap-2 pt-1">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: fc }} />
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">
              {tank.stationName}
            </span>
          </div>
          <h3 className="text-base font-black text-slate-900 tracking-tight truncate mt-0.5">
            {tank.fuelName}
          </h3>
        </div>

        <div className="flex flex-col items-end gap-1 shrink-0">
          <span className={`px-2 py-0.5 rounded-full border text-[10px] font-extrabold ${tierCfg.pill}`}>
            {tierCfg.label}
          </span>
          {tank.activeShiftCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[9.5px] font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
              {tank.activeShiftCount} Live Nozzle{tank.activeShiftCount > 1 ? "s" : ""}
            </span>
          )}
        </div>
      </div>

      {/* Tank Gauge & Live Valuation */}
      <div className="flex items-center gap-3.5 bg-[#f7fafe] rounded-2xl p-3 border border-slate-100">
        {/* Vertical Tank Cylinder Indicator */}
        <div className="w-10 h-20 rounded-xl bg-slate-200/80 border border-slate-300/70 p-0.5 flex flex-col justify-end overflow-hidden shrink-0">
          <div
            className="w-full rounded-lg transition-all duration-500 relative overflow-hidden"
            style={{
              height: `${fillPct}%`,
              background: `linear-gradient(180deg, ${fc}cc 0%, ${fc} 100%)`,
            }}
          >
            <div className="absolute inset-x-0 top-0 h-1 bg-white/40" />
          </div>
        </div>

        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-xl font-black text-slate-900 font-mono tracking-tight truncate">
              {tank.estimatedStockLiters.toLocaleString("en-KE", { maximumFractionDigits: 1 })} L
            </p>
            <span className="text-[10px] font-bold font-mono text-slate-500 shrink-0">
              {formatExactPrice(tank.exactFuelPrice)}/L
            </span>
          </div>
          <p className="text-xs font-extrabold text-emerald-700 font-mono">
            Sales Val: {formatCurrency(tank.estimatedStockValue)}
          </p>
          <p className="text-[10.5px] font-bold text-blue-800 font-mono">
            Cost Val: {tank.estimatedCostValue > 0 ? `${formatCurrency(tank.estimatedCostValue)} (${formatExactPrice(tank.exactCostPerLiter)}/L)` : "Cost Not Set"}
          </p>
          <p className="text-[10px] text-slate-500 font-medium truncate">
            Anchor: {tank.dipAnchorLiters.toLocaleString()} L ({tank.dipAnchorLabel})
          </p>
        </div>
      </div>

      {/* Live Flow Breakdown */}
      <div className="grid grid-cols-3 gap-1.5 text-center">
        <div className="px-2 py-1.5 rounded-xl bg-slate-50 border border-slate-100">
          <p className="text-[9px] font-bold uppercase text-slate-400">Anchor</p>
          <p className="text-[11px] font-black font-mono text-slate-700">
            {tank.dipAnchorLiters.toLocaleString("en-KE", { maximumFractionDigits: 0 })} L
          </p>
        </div>
        <div className="px-2 py-1.5 rounded-xl bg-teal-50/70 border border-teal-100">
          <p className="text-[9px] font-bold uppercase text-teal-600">+ Refills</p>
          <p className="text-[11px] font-black font-mono text-teal-700">
            +{tank.refillsSinceAnchor.toLocaleString("en-KE", { maximumFractionDigits: 0 })} L
          </p>
        </div>
        <div className="px-2 py-1.5 rounded-xl bg-blue-50/70 border border-blue-100">
          <p className="text-[9px] font-bold uppercase text-blue-600">− Sold</p>
          <p className="text-[11px] font-black font-mono text-blue-700">
            −{tank.salesSinceAnchor.toLocaleString("en-KE", { maximumFractionDigits: 1 })} L
          </p>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 text-[10.5px] text-slate-500">
        <span className="truncate font-medium">
          {tank.latestRefillCode ? `Latest: ${tank.latestRefillCode}` : `${tank.linkedPumps} pump(s)`}
        </span>
        <button
          type="button"
          onClick={() => onRecordDip(tank.stationId, tank.fuelTypeId)}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-900 hover:bg-blue-700 text-white font-bold text-[10.5px] transition shrink-0"
        >
          <Gauge className="w-3 h-3" /> Log Dip
        </button>
      </div>
    </div>
  )
}

// ==================== 1B. PUMP CARDS (TOTAL VOLUME, METER BALANCE & VALUE PER PUMP) ====================

export function PumpCardsSection({
  pumps,
  totals,
  selectedPumpId,
  onSelectPump,
}: {
  pumps: PumpStockSnapshot[]
  totals: StockGrandTotals
  selectedPumpId: number | null
  onSelectPump: (pumpId: number) => void
}) {
  if (pumps.length === 0) return null

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <Gauge className="w-4 h-4 text-emerald-600" />
            Dispenser Pump Cards (Total Volumes, Meter Balances &amp; Sales Values)
          </h2>
          <p className="text-xs text-slate-500">
            Click any pump card to filter the ledger to that dispenser&apos;s shifts &amp; nozzles
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10.5px] font-extrabold">
          {pumps.length} Pump{pumps.length === 1 ? "" : "s"} · {totals.activePumpCount} Live
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
        {pumps.map((p) => {
          const isSelected = selectedPumpId === p.pumpId
          const fc = p.fuelColor || "#2563eb"
          return (
            <button
              key={p.pumpId}
              type="button"
              onClick={() => onSelectPump(p.pumpId)}
              className={`text-left group bg-white/95 backdrop-blur-xl rounded-[22px] border p-4 flex flex-col justify-between gap-3 relative overflow-hidden transition-all duration-150 ${
                isSelected
                  ? "border-blue-500 ring-2 ring-blue-200 shadow-[0_12px_30px_rgba(37,99,235,0.16)]"
                  : "border-white/95 shadow-[0_6px_26px_rgba(15,40,95,0.06)] hover:shadow-[0_12px_30px_rgba(37,99,235,0.12)] hover:-translate-y-0.5"
              }`}
            >
              <div
                className="absolute top-0 left-0 right-0 h-1.5"
                style={{ background: `linear-gradient(90deg, ${fc}, #059669)` }}
              />

              <div className="flex items-start justify-between gap-2 pt-0.5">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 truncate">
                    {p.stationName}
                  </p>
                  <h3 className="text-base font-black text-slate-900 truncate">{p.pumpName}</h3>
                  <p className="text-[10.5px] font-semibold text-slate-500 flex items-center gap-1 mt-0.5">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: fc }} />
                    {p.fuelName} · {formatExactPrice(p.exactFuelPrice)}/L
                  </p>
                </div>
                {p.status === "live" ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-extrabold shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    LIVE
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-600 text-[10px] font-bold shrink-0">
                    {p.shiftCount} shifts
                  </span>
                )}
              </div>

              {/* Volume & Value Highlight */}
              <div className="rounded-2xl p-2.5 bg-[#f7fafe] border border-slate-100 space-y-1.5">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <p className="text-[9px] font-bold uppercase text-blue-600">Total Liters</p>
                    <p className="text-base font-black font-mono text-slate-900">
                      {p.totalDispensedLiters.toLocaleString("en-KE", { maximumFractionDigits: 2 })} L
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[9px] font-bold uppercase text-emerald-600">Sales Price Value</p>
                    <p className="text-sm font-black font-mono text-emerald-700">
                      {formatCurrency(p.totalSalesKes)}
                    </p>
                  </div>
                </div>
                {p.totalCostKes > 0 && (
                  <div className="flex items-center justify-between pt-1 border-t border-slate-200/70 text-[10px] font-mono">
                    <span className="text-slate-500">
                      Cost: <strong className="text-blue-800">{formatCurrency(p.totalCostKes)}</strong>
                    </span>
                    <span className="text-indigo-700 font-bold">
                      Margin: {formatCurrency(p.totalProfitKes)}
                    </span>
                  </div>
                )}
              </div>

              {/* Nozzle A & B Sub-Totals */}
              <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono">
                <div className="px-2 py-1.5 rounded-xl bg-blue-50/70 border border-blue-100">
                  <div className="flex items-center justify-between font-sans font-black text-[#1e3a8a]">
                    <span>Nozzle A</span>
                    <span>{p.nozzleA?.windowDispensedLiters.toFixed(1) ?? "0.0"} L</span>
                  </div>
                  <p className="text-[9.5px] font-bold text-slate-600 mt-0.5 truncate">
                    {formatCurrency(p.nozzleA?.windowSalesKes ?? 0)}
                  </p>
                </div>
                <div className="px-2 py-1.5 rounded-xl bg-emerald-50/70 border border-emerald-100">
                  <div className="flex items-center justify-between font-sans font-black text-emerald-800">
                    <span>Nozzle B</span>
                    <span>{p.nozzleB?.windowDispensedLiters.toFixed(1) ?? "0.0"} L</span>
                  </div>
                  <p className="text-[9.5px] font-bold text-slate-600 mt-0.5 truncate">
                    {formatCurrency(p.nozzleB?.windowSalesKes ?? 0)}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 text-[10px]">
                <span className="font-mono font-bold text-slate-500">
                  Meter Sum: <strong className="text-slate-800">{p.combinedBalanceMeterLiters.toLocaleString("en-KE", { maximumFractionDigits: 1 })} L</strong>
                </span>
                <span className={`font-mono font-black ${Math.abs(p.netVarianceLiters) < 5 ? "text-emerald-700" : "text-rose-700"}`}>
                  {p.netVarianceLiters >= 0 ? "+" : ""}{p.netVarianceLiters.toFixed(1)} L
                </span>
              </div>
            </button>
          )
        })}
      </div>

      {/* Pumps Subtotal & Grand Total Strip */}
      <div className="rounded-2xl bg-gradient-to-r from-[#ecfdf5] via-white to-[#eff6ff] border border-emerald-200/80 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 font-black text-slate-800">
          <Gauge className="w-4 h-4 text-emerald-600" />
          <span>Pumps Grand Final Total ({totals.pumpCount} Pumps)</span>
        </div>
        <div className="flex flex-wrap items-center gap-4 font-mono">
          <span>
            <span className="font-sans text-[10.5px] font-bold text-slate-500 uppercase mr-1">Grand Total Liters:</span>
            <strong className="text-slate-900 font-black">
              {totals.totalPumpVolumeLiters.toLocaleString("en-KE", { maximumFractionDigits: 2 })} L
            </strong>
          </span>
          <span>
            <span className="font-sans text-[10.5px] font-bold text-slate-500 uppercase mr-1">Cost × L:</span>
            <strong className="text-blue-800 font-black">
              {totals.totalPumpCostValueKes > 0 ? formatCurrency(totals.totalPumpCostValueKes) : "—"}
            </strong>
          </span>
          <span>
            <span className="font-sans text-[10.5px] font-bold text-slate-500 uppercase mr-1">Sales × L:</span>
            <strong className="text-emerald-700 font-black">
              {formatCurrency(totals.totalPumpValueKes)}
            </strong>
          </span>
        </div>
      </div>
    </div>
  )
}

// ==================== 1C. INDIVIDUAL NOZZLE CARDS (BALANCES, MOVEMENT & GRAND TOTAL) ====================

export function NozzleBalancesSection({
  snapshots,
  totals,
  selectedNozzleKey,
  onSelectNozzleHistory,
}: {
  snapshots: NozzleBalanceSnapshot[]
  totals: StockGrandTotals
  selectedNozzleKey: string | null
  onSelectNozzleHistory: (nozzleKey: string) => void
}) {
  const [nozzleScope, setNozzleScope] = useState<"all" | "A" | "B" | "active" | "moved">("all")

  const visibleNozzles = useMemo(() => {
    return snapshots.filter((nz) => {
      if (nozzleScope === "A" && nz.nozzleLetter !== "A") return false
      if (nozzleScope === "B" && nz.nozzleLetter !== "B") return false
      if (nozzleScope === "active" && nz.status !== "live") return false
      if (nozzleScope === "moved" && nz.windowDispensedLiters <= 0 && nz.liveDispensedLiters <= 0) return false
      return true
    })
  }, [snapshots, nozzleScope])

  const filteredSubtotal = useMemo(() => {
    return visibleNozzles.reduce(
      (acc, nz) => ({
        balanceMeter: acc.balanceMeter + nz.currentBalanceMeter,
        volume: acc.volume + nz.windowDispensedLiters,
        cost: acc.cost + nz.windowCostKes,
        value: acc.value + nz.windowSalesKes,
      }),
      { balanceMeter: 0, volume: 0, cost: 0, value: 0 }
    )
  }, [visibleNozzles])

  if (snapshots.length === 0) return null

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <Fuel className="w-4 h-4 text-indigo-600" />
            Individual Nozzle Cards (Nozzle A &amp; B Meter Balances, Volumes &amp; Values)
          </h2>
          <p className="text-xs text-slate-500">
            Actual meter balance, dispensed volume, total KES value &amp; variance for every individual nozzle
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "all", label: `All (${snapshots.length})` },
              { id: "A", label: "Nozzle A" },
              { id: "B", label: "Nozzle B" },
              { id: "moved", label: "Moved Only" },
              { id: "active", label: "Live Only" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setNozzleScope(tab.id)}
              className={`px-2.5 py-1 rounded-full border text-[11px] font-bold transition ${
                nozzleScope === tab.id
                  ? "bg-slate-900 text-white border-slate-900 shadow-xs"
                  : "bg-white text-slate-600 border-slate-200 hover:border-blue-300"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {visibleNozzles.length === 0 ? (
        <div className="bg-white/95 rounded-2xl border border-slate-200/80 py-8 text-center text-xs text-slate-400">
          No nozzles match the selected filter
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3">
          {visibleNozzles.map((nz) => {
            const isSelected = selectedNozzleKey === nz.key
            const statusPill =
              nz.status === "live"
                ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                : nz.status === "closed"
                ? "bg-blue-50 text-blue-700 border-blue-200"
                : "bg-slate-100 text-slate-500 border-slate-200"
            return (
              <button
                key={nz.key}
                type="button"
                onClick={() => onSelectNozzleHistory(nz.key)}
                className={`text-left bg-white/95 backdrop-blur-xl rounded-[20px] border p-3.5 transition-all duration-150 space-y-2.5 ${
                  isSelected
                    ? "border-blue-500 ring-2 ring-blue-200 shadow-[0_10px_28px_rgba(37,99,235,0.16)]"
                    : "border-white/95 shadow-[0_4px_20px_rgba(15,40,95,0.06)] hover:border-blue-300 hover:-translate-y-0.5"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-full text-[11px] font-black text-white flex items-center justify-center shrink-0 ${
                        nz.nozzleLetter === "A" ? "bg-[#1e3a8a]" : "bg-[#059669]"
                      }`}
                    >
                      {nz.nozzleLetter}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-black text-slate-900 truncate">{nz.pumpName}</p>
                      <p className="text-[10px] text-slate-500 font-semibold truncate">
                        Nozzle {nz.nozzleLetter} · {nz.fuelName}
                      </p>
                    </div>
                  </div>
                  <span className={`px-1.5 py-0.5 rounded-full border text-[9px] font-extrabold uppercase shrink-0 ${statusPill}`}>
                    {nz.status}
                  </span>
                </div>

                <div className="rounded-xl bg-[#f7fafe] border border-slate-100 p-2.5">
                  <p className="text-[9px] font-bold uppercase text-slate-400">Actual Meter Balance</p>
                  <p className="text-base font-black font-mono text-slate-900 tracking-tight">
                    {nz.currentBalanceMeter.toLocaleString("en-KE", { maximumFractionDigits: 2 })}
                    <span className="text-[10px] font-bold text-slate-400 ml-1">L</span>
                  </p>
                  <p className="text-[9.5px] font-mono text-slate-500 mt-0.5">
                    Open: {nz.openingMeter.toLocaleString("en-KE", { maximumFractionDigits: 2 })} · {formatExactPrice(nz.exactFuelPrice)}/L
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono">
                  <div className="px-2 py-1.5 rounded-xl bg-blue-50/70 border border-blue-100">
                    <span className="text-blue-600 block font-sans font-bold text-[8.5px] uppercase">Total Liters</span>
                    <span className="font-black text-blue-900">
                      {nz.windowDispensedLiters.toLocaleString("en-KE", { maximumFractionDigits: 2 })} L
                    </span>
                  </div>
                  <div className="px-2 py-1.5 rounded-xl bg-emerald-50/70 border border-emerald-100 text-right">
                    <span className="text-emerald-600 block font-sans font-bold text-[8.5px] uppercase">Sales Value</span>
                    <span className="font-black text-emerald-800 truncate block">
                      {formatCurrency(nz.windowSalesKes)}
                    </span>
                  </div>
                </div>
                {nz.windowCostKes > 0 && (
                  <p className="text-[9.5px] font-mono text-slate-500">
                    Cost Value: <strong className="text-blue-800">{formatCurrency(nz.windowCostKes)}</strong>
                  </p>
                )}

                <div className="flex items-center justify-between gap-1 text-[9.5px] text-slate-500 pt-1 border-t border-slate-100">
                  <span className="truncate font-semibold">
                    {nz.windowVarianceLiters !== 0 ? (
                      <span className={nz.windowVarianceLiters < 0 ? "text-rose-600 font-black" : "text-amber-700 font-black"}>
                        Var {nz.windowVarianceLiters >= 0 ? "+" : ""}{nz.windowVarianceLiters.toFixed(2)} L
                      </span>
                    ) : (
                      `${nz.shiftCount} shift${nz.shiftCount === 1 ? "" : "s"}`
                    )}
                  </span>
                  <span className="font-extrabold text-indigo-700 shrink-0">History →</span>
                </div>
              </button>
            )
          })}
        </div>
      )}

      {/* Nozzles Subtotal & Grand Total Strip */}
      <div className="rounded-2xl bg-gradient-to-r from-[#eef2ff] via-white to-[#ecfdf5] border border-indigo-200/80 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 font-black text-slate-800">
          <Fuel className="w-4 h-4 text-indigo-600" />
          <span>
            {nozzleScope === "all"
              ? `Nozzles Grand Total (${totals.nozzleCount} Nozzles)`
              : `Shown Nozzles Subtotal (${visibleNozzles.length} of ${totals.nozzleCount})`}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-4 font-mono">
          <span>
            <span className="font-sans text-[10.5px] font-bold text-slate-500 uppercase mr-1">Balance Sum:</span>
            <strong className="text-slate-800 font-black">
              {filteredSubtotal.balanceMeter.toLocaleString("en-KE", { maximumFractionDigits: 1 })} L
            </strong>
          </span>
          <span>
            <span className="font-sans text-[10.5px] font-bold text-slate-500 uppercase mr-1">Grand Total Liters:</span>
            <strong className="text-slate-900 font-black">
              {filteredSubtotal.volume.toLocaleString("en-KE", { maximumFractionDigits: 2 })} L
            </strong>
          </span>
          <span>
            <span className="font-sans text-[10.5px] font-bold text-slate-500 uppercase mr-1">Cost × L:</span>
            <strong className="text-blue-800 font-black">
              {filteredSubtotal.cost > 0 ? formatCurrency(filteredSubtotal.cost) : "—"}
            </strong>
          </span>
          <span>
            <span className="font-sans text-[10.5px] font-bold text-slate-500 uppercase mr-1">Sales × L:</span>
            <strong className="text-emerald-700 font-black">
              {formatCurrency(filteredSubtotal.value)}
            </strong>
          </span>
          {nozzleScope !== "all" && (
            <span className="px-2.5 py-0.5 rounded-full bg-slate-900 text-white text-[10.5px] font-bold">
              Grand Total: {totals.totalNozzleVolumeLiters.toLocaleString("en-KE", { maximumFractionDigits: 1 })} L · {formatCurrency(totals.totalNozzleValueKes)}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}

// ==================== 2. DAILY VOLUME & VARIANCE TREND SVG ====================

export function VarianceTrendChartSvg({ data }: { data: DailyVariancePoint[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null)
  const activePoint = hoveredIdx !== null ? data[hoveredIdx] : data[data.length - 1] || null

  const maxVol = useMemo(
    () => Math.max(100, ...data.map((d) => Math.max(d.meterLiters, d.refillLiters))),
    [data]
  )

  return (
    <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_28px_rgba(15,40,95,0.06)] p-5 flex flex-col justify-between gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <Activity className="w-4 h-4 text-blue-600" />
            Daily Forecourt Volume vs Tanker Refills &amp; Variance
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Hover any bar to inspect daily liters dispensed, tank deliveries, and net stock variance
          </p>
        </div>

        <div className="flex items-center gap-3 text-[11px] font-bold">
          <span className="inline-flex items-center gap-1.5 text-blue-700">
            <span className="w-2.5 h-2.5 rounded-sm bg-blue-600" /> Meter Sold
          </span>
          <span className="inline-flex items-center gap-1.5 text-teal-700">
            <span className="w-2.5 h-2.5 rounded-sm bg-teal-500" /> Refill Inflow
          </span>
          <span className="inline-flex items-center gap-1.5 text-rose-600">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Abs Var
          </span>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-400">No shift or delivery activity in range</div>
      ) : (
        <>
          <div className="w-full overflow-x-auto">
            <svg viewBox="0 0 700 200" className="w-full min-w-[460px] h-48 select-none">
              <defs>
                <linearGradient id="stMeterGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2563eb" />
                  <stop offset="100%" stopColor="#60a5fa" stopOpacity="0.85" />
                </linearGradient>
                <linearGradient id="stRefillGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0d9488" />
                  <stop offset="100%" stopColor="#2dd4bf" stopOpacity="0.85" />
                </linearGradient>
              </defs>

              {[0.25, 0.5, 0.75, 1].map((frac) => {
                const y = 165 - frac * 135
                return (
                  <g key={frac}>
                    <line x1="36" y1={y} x2="686" y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
                    <text x="32" y={y + 3} textAnchor="end" className="fill-slate-400 text-[9px] font-mono">
                      {Math.round(maxVol * frac).toLocaleString()}
                    </text>
                  </g>
                )
              })}

              {data.map((d, i) => {
                const slotW = 640 / data.length
                const barW = Math.min(18, Math.max(6, slotW * 0.32))
                const cx = 46 + i * slotW + slotW / 2
                const mH = (d.meterLiters / maxVol) * 135
                const rH = (d.refillLiters / maxVol) * 135
                const isHov = hoveredIdx === i
                return (
                  <g
                    key={d.dateKey}
                    onMouseEnter={() => setHoveredIdx(i)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-pointer"
                  >
                    {isHov && (
                      <rect
                        x={cx - slotW / 2 + 2}
                        y="18"
                        width={slotW - 4}
                        height="152"
                        rx="6"
                        fill="#eff6ff"
                      />
                    )}
                    <rect
                      x={cx - barW - 1.5}
                      y={165 - mH}
                      width={barW}
                      height={Math.max(2, mH)}
                      rx="4"
                      fill="url(#stMeterGrad)"
                    />
                    <rect
                      x={cx + 1.5}
                      y={165 - rH}
                      width={barW}
                      height={d.refillLiters > 0 ? Math.max(2, rH) : 0}
                      rx="4"
                      fill="url(#stRefillGrad)"
                    />
                    {d.absVarianceLiters >= 5 && (
                      <circle cx={cx} cy={22} r={isHov ? 5 : 4} fill={d.absVarianceLiters >= 20 ? "#e11d48" : "#f59e0b"} />
                    )}
                    <text x={cx} y="185" textAnchor="middle" className="fill-slate-500 text-[9px] font-semibold">
                      {d.label}
                    </text>
                  </g>
                )
              })}
            </svg>
          </div>

          {activePoint && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#f6f9ff] border border-blue-100 rounded-2xl p-3 text-xs">
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase">{activePoint.label} · {activePoint.shiftCount} shifts</p>
                <p className="font-black text-slate-800">{activePoint.dateKey}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-blue-600 uppercase">Meter Dispensed</p>
                <p className="font-black font-mono text-blue-800">{activePoint.meterLiters.toLocaleString("en-KE", { maximumFractionDigits: 1 })} L</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-teal-600 uppercase">Refill Inflow</p>
                <p className="font-black font-mono text-teal-800">+{activePoint.refillLiters.toLocaleString("en-KE", { maximumFractionDigits: 0 })} L</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-500 uppercase">Net Dip Var</p>
                <p className={`font-black font-mono ${Math.abs(activePoint.netVarianceLiters) < 5 ? "text-emerald-700" : activePoint.netVarianceLiters < 0 ? "text-rose-700" : "text-amber-700"}`}>
                  {activePoint.netVarianceLiters >= 0 ? "+" : ""}
                  {activePoint.netVarianceLiters.toFixed(1)} L ({formatExactPrice(activePoint.varianceKes, { signed: true })})
                </p>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

// ==================== 3. HEALTH DONUT & RISK LEADERBOARD ====================

export function AuditHealthDonutAndLeaderboard({
  rows,
  pumpLeaderboard,
  attendantLeaderboard,
  activeStatus,
  onSelectStatus,
}: {
  rows: EnrichedShiftAudit[]
  pumpLeaderboard: RiskEntitySummary[]
  attendantLeaderboard: RiskEntitySummary[]
  activeStatus: VarStatus | null
  onSelectStatus: (s: VarStatus | null) => void
}) {
  const [boardMode, setBoardMode] = useState<"pump" | "attendant">("pump")
  const okCount = rows.filter((r) => r.status === "ok").length
  const warnCount = rows.filter((r) => r.status === "warning").length
  const alertCount = rows.filter((r) => r.status === "alert").length
  const total = Math.max(1, rows.length)
  const compliancePct = rows.length > 0 ? Math.round((okCount / rows.length) * 100) : 100

  const r = 42
  const circ = 2 * Math.PI * r
  const okLen = (okCount / total) * circ
  const warnLen = (warnCount / total) * circ
  const alertLen = (alertCount / total) * circ

  const list = boardMode === "pump" ? pumpLeaderboard : attendantLeaderboard

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
      {/* Audit Health Donut */}
      <div className="lg:col-span-2 bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_28px_rgba(15,40,95,0.06)] p-5 flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-black text-slate-900">Shift Compliance Rate</h3>
            <p className="text-xs text-slate-500">Click any tier below to filter ledger</p>
          </div>
          {activeStatus && (
            <button
              type="button"
              onClick={() => onSelectStatus(null)}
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
              {rows.length > 0 && (
                <>
                  <circle
                    cx="50"
                    cy="50"
                    r={r}
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="11"
                    strokeDasharray={`${okLen} ${circ}`}
                    strokeDashoffset={0}
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r={r}
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="11"
                    strokeDasharray={`${warnLen} ${circ}`}
                    strokeDashoffset={-okLen}
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r={r}
                    fill="none"
                    stroke="#e11d48"
                    strokeWidth="11"
                    strokeDasharray={`${alertLen} ${circ}`}
                    strokeDashoffset={-(okLen + warnLen)}
                  />
                </>
              )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xl font-black text-slate-900">{compliancePct}%</span>
              <span className="text-[9px] font-bold text-slate-400 uppercase">Exact</span>
            </div>
          </div>

          <div className="flex-1 space-y-2">
            {(
              [
                { id: "ok", count: okCount, label: "Exact / OK (<5 L)" },
                { id: "warning", count: warnCount, label: "Warning (5–20 L)" },
                { id: "alert", count: alertCount, label: "Alert (≥20 L)" },
              ] as const
            ).map((t) => {
              const st = STATUS_STYLES[t.id]
              const isSelected = activeStatus === t.id
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectStatus(isSelected ? null : t.id)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border text-xs transition ${
                    isSelected ? "ring-2 ring-blue-500 " + st.badgeCls : st.badgeCls + " opacity-90 hover:opacity-100"
                  }`}
                >
                  <span className="inline-flex items-center gap-2 font-bold">
                    <span className={`w-2 h-2 rounded-full ${st.dotCls}`} />
                    {t.label}
                  </span>
                  <span className="font-black font-mono">{t.count}</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Pump / Attendant Variance Leaderboard */}
      <div className="lg:col-span-3 bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_28px_rgba(15,40,95,0.06)] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-slate-900">Cumulative Variance Attribution</h3>
            <p className="text-xs text-slate-500">Top nozzles &amp; staff ranked by absolute stock drift</p>
          </div>
          <div className="inline-flex p-1 rounded-full bg-slate-100 border border-slate-200/70">
            {(["pump", "attendant"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setBoardMode(m)}
                className={`px-3 py-1 rounded-full text-[11px] font-bold capitalize transition ${
                  boardMode === m ? "bg-slate-900 text-white shadow-sm" : "text-slate-600"
                }`}
              >
                {m === "pump" ? "By Pump" : "By Attendant"}
              </button>
            ))}
          </div>
        </div>

        {list.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">No variance records in selected filters</div>
        ) : (
          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {list.map((item) => {
              const bad = item.absVarianceLiters >= 20 || item.alertCount > 0
              const warn = !bad && (item.absVarianceLiters >= 5 || item.warningCount > 0)
              return (
                <div
                  key={`${boardMode}-${item.id}`}
                  className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-[#f8faff] border border-slate-100 hover:border-blue-200 transition"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-xs text-slate-900 truncate">{item.name}</span>
                      {item.alertCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[9px] font-black">
                          {item.alertCount} Alert
                        </span>
                      )}
                    </div>
                    <p className="text-[10.5px] text-slate-500 truncate">
                      {item.sublabel} · {item.shiftCount} shift{item.shiftCount > 1 ? "s" : ""} · {item.totalMeterLiters.toLocaleString("en-KE", { maximumFractionDigits: 0 })} L
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className={`text-xs font-black font-mono ${bad ? "text-rose-700" : warn ? "text-amber-700" : "text-emerald-700"}`}>
                      {item.netVarianceLiters >= 0 ? "+" : ""}
                      {item.netVarianceLiters.toFixed(1)} L
                    </p>
                    <p className="text-[10px] font-semibold font-mono text-slate-500">
                      {formatExactPrice(item.financialImpactKes, { signed: true })}
                    </p>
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

// ==================== 4. FORENSIC SHIFT AUDIT DETAIL MODAL ====================

export function ShiftAuditDetailModal({
  row,
  onClose,
}: {
  row: EnrichedShiftAudit
  onClose: () => void
}) {
  const s = row.raw
  const sc = STATUS_STYLES[row.status]

  return (
    <UltraModalShell
      open
      onClose={onClose}
      maxWidth="max-w-3xl"
      gradient="linear-gradient(135deg, #071b45 0%, #1e40af 55%, #be123c 100%)"
      icon={<ShieldAlert className="w-5 h-5" />}
      title={`Forensic Stock Audit · Shift #${s.pump_shift_id}`}
      subtitle={`${row.stationName} · ${row.pumpName} (${row.fuelName}) · Attendant: ${row.attendantName}`}
      badge={
        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${sc.badgeCls}`}>
          {sc.label}
        </span>
      }
      footer={
        <div className="flex items-center justify-between gap-3">
          <p className="text-[11px] font-semibold text-slate-500">
            Unit Rate Locked: <span className="font-mono font-bold text-slate-800">{formatExactPrice(row.exactFuelPrice)}/L</span>
          </p>
          <Button variant="outline" onClick={onClose} className="rounded-xl">
            Close Audit
          </Button>
        </div>
      }
    >
      <div className="p-5 sm:p-6 space-y-4">
        {/* Root Cause Flags */}
        {row.rootCauses.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {row.rootCauses.map((flag) => (
              <span
                key={flag}
                className="px-2.5 py-1 rounded-full bg-slate-900 text-white text-[10px] font-bold tracking-wide"
              >
                {flag}
              </span>
            ))}
          </div>
        )}

        {/* Section 1: Opening Auto vs Physical Audit */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2.5 shadow-sm">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">
              1. Shift Opening Auto vs Physical Audit
            </h4>
            <span className="text-[11px] text-slate-500 font-medium">{formatDateTime(s.opening_time)}</span>
          </div>
          {row.openAudit ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                <p className="text-[10px] text-slate-500 font-semibold">Open Meter</p>
                <p className="font-mono font-bold text-slate-800">
                  {row.openAudit.autoMeter.toLocaleString()} → {row.openAudit.physicalMeter.toLocaleString()}
                </p>
                <p className={`text-[10.5px] font-mono font-black ${Math.abs(row.openAudit.meterDiff) < 0.01 ? "text-emerald-700" : "text-amber-700"}`}>
                  Diff: {row.openAudit.meterDiff >= 0 ? "+" : ""}{row.openAudit.meterDiff.toFixed(2)} L
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                <p className="text-[10px] text-slate-500 font-semibold">Open Tank Dip</p>
                <p className="font-mono font-bold text-slate-800">
                  {row.openAudit.autoDipLiters.toLocaleString()} → {row.openAudit.physicalDipLiters.toLocaleString()}
                </p>
                <p className={`text-[10.5px] font-mono font-black ${Math.abs(row.openAudit.dipDiffLiters) < 5 ? "text-emerald-700" : "text-rose-700"}`}>
                  Diff: {row.openAudit.dipDiffLiters >= 0 ? "+" : ""}{row.openAudit.dipDiffLiters.toFixed(1)} L
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                <p className="text-[10px] text-slate-500 font-semibold">Open Float</p>
                <p className="font-mono font-bold text-slate-800">
                  {formatCurrency(row.openAudit.physicalCashFloat)}
                </p>
                <p className="text-[10.5px] font-mono text-slate-500">
                  Diff: {row.openAudit.floatDiff >= 0 ? "+" : ""}{row.openAudit.floatDiff.toFixed(0)}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-blue-50/70 border border-blue-100">
                <p className="text-[10px] text-blue-600 font-semibold">Anchor Source</p>
                <p className="text-[10.5px] font-semibold text-blue-900 line-clamp-2">{row.openAudit.baselineSource}</p>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              Opening Meter: <strong className="font-mono">{s.opening_reading.toLocaleString()} L</strong> · Opening Dip:{" "}
              <strong className="font-mono">{row.openDip > 0 ? `${row.openDip.toLocaleString()} L` : "Not recorded"}</strong>
            </p>
          )}
        </div>

        {/* Section 1B: Per-Nozzle Meter Movement & Balance Breakdown */}
        {row.nozzles && row.nozzles.length > 0 && (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2.5 shadow-sm">
            <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">
              Nozzle-Level Meter Balances &amp; Movement (A &amp; B)
            </h4>
            <div className="overflow-x-auto">
              <table className="w-full text-[11px] min-w-[560px]">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 uppercase text-[9.5px] font-black border-b border-slate-200">
                    <th className="py-2 px-2.5 text-left">Nozzle</th>
                    <th className="py-2 px-2.5 text-right">Start Meter</th>
                    <th className="py-2 px-2.5 text-right">Auto Stop</th>
                    <th className="py-2 px-2.5 text-right">Actual Balance</th>
                    <th className="py-2 px-2.5 text-right">Dispensed (L)</th>
                    <th className="py-2 px-2.5 text-right">Var (L)</th>
                    <th className="py-2 px-2.5 text-right">Sales (KES)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono">
                  {row.nozzles.map((nz) => (
                    <tr key={nz.key}>
                      <td className="py-2 px-2.5 font-sans font-bold text-slate-900">
                        <span
                          className={`inline-flex items-center justify-center w-4 h-4 rounded-full text-[9px] font-black text-white mr-1.5 ${
                            nz.nozzleLetter === "A" ? "bg-[#1e3a8a]" : "bg-[#059669]"
                          }`}
                        >
                          {nz.nozzleLetter}
                        </span>
                        {nz.nozzleLabel}
                      </td>
                      <td className="py-2 px-2.5 text-right text-slate-600">{nz.openingMeter.toLocaleString("en-KE", { maximumFractionDigits: 3 })}</td>
                      <td className="py-2 px-2.5 text-right text-slate-500">{nz.autoClosingMeter.toLocaleString("en-KE", { maximumFractionDigits: 3 })}</td>
                      <td className="py-2 px-2.5 text-right font-black text-slate-900">{nz.actualClosingMeter.toLocaleString("en-KE", { maximumFractionDigits: 3 })}</td>
                      <td className="py-2 px-2.5 text-right font-bold text-blue-700">{nz.dispensedLiters.toFixed(2)} L</td>
                      <td className={`py-2 px-2.5 text-right font-bold ${Math.abs(nz.meterVarianceLiters) < 0.05 ? "text-emerald-700" : "text-rose-700"}`}>
                        {nz.meterVarianceLiters >= 0 ? "+" : ""}{nz.meterVarianceLiters.toFixed(2)} L
                      </td>
                      <td className="py-2 px-2.5 text-right font-bold text-slate-800">{formatCurrency(nz.totalAmountKes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Section 2: Closing Reconciliation */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2.5 shadow-sm">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">
              2. Closing Meter, POS &amp; Tank Dip Reconciliation
            </h4>
            <span className="text-[11px] text-slate-500 font-medium">
              {s.closing_time ? formatDateTime(s.closing_time) : "—"}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-100">
              <p className="text-[10px] text-blue-700 font-bold">Meter Dispensed vs POS</p>
              <p className="font-mono font-black text-blue-950 text-sm mt-0.5">
                {row.meterLiters.toFixed(2)} L <span className="text-[10px] font-semibold text-slate-500">vs {row.posLiters.toFixed(2)} L POS</span>
              </p>
              <p className={`text-[10.5px] font-mono font-bold mt-0.5 ${Math.abs(row.meterVsPosDiff) < 0.5 ? "text-emerald-700" : "text-amber-700"}`}>
                Gap: {row.meterVsPosDiff >= 0 ? "+" : ""}{row.meterVsPosDiff.toFixed(2)} L
              </p>
            </div>

            <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-100">
              <p className="text-[10px] text-emerald-700 font-bold">Expected vs Physical Close Dip</p>
              <p className="font-mono font-black text-emerald-950 text-sm mt-0.5">
                {row.expectedCloseDip > 0 ? `${row.expectedCloseDip.toLocaleString()} L` : "—"} →{" "}
                {row.closeDip > 0 ? `${row.closeDip.toLocaleString()} L` : "—"}
              </p>
              <p className="text-[10px] text-slate-600 font-medium mt-0.5">
                Mid-Shift Refills: +{row.midShiftRefills.toLocaleString()} L
              </p>
            </div>

            <div className={`p-3 rounded-xl border col-span-2 sm:col-span-1 ${Math.abs(row.tankVariance) < 5 ? "bg-emerald-50/70 border-emerald-200" : "bg-rose-50/80 border-rose-200"}`}>
              <p className="text-[10px] font-bold text-slate-600">Net Tank Variance</p>
              <p className={`font-mono font-black text-sm mt-0.5 ${sc.textCls}`}>
                {row.tankVariance >= 0 ? "+" : ""}{row.tankVariance.toFixed(2)} L
              </p>
              <p className="text-[10.5px] font-mono font-bold text-slate-700 mt-0.5">
                {formatExactPrice(row.tankVarianceKes, { signed: true })}
              </p>
            </div>
          </div>
        </div>

        {/* Section 3: Tender & Cash Reconciliation */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2.5 shadow-sm">
          <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">
            3. Sales Channels &amp; Cash Handover
          </h4>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
              <p className="text-[10px] text-slate-500 font-semibold">Total Sales</p>
              <p className="font-mono font-black text-slate-900">{formatCurrency(s.total_sales || 0)}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-100">
              <p className="text-[10px] text-emerald-700 font-semibold">M-Pesa</p>
              <p className="font-mono font-bold text-emerald-800">{formatCurrency(s.mpesa_sales || 0)}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-purple-50/70 border border-purple-100">
              <p className="text-[10px] text-purple-700 font-semibold">Credit / Fleet</p>
              <p className="font-mono font-bold text-purple-800">{formatCurrency(s.credit_sales || 0)}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-100">
              <p className="text-[10px] text-amber-700 font-semibold">Cash Variance</p>
              <p className={`font-mono font-black ${Math.abs(row.cashVariance) < 1 ? "text-emerald-700" : row.cashVariance < 0 ? "text-rose-700" : "text-blue-700"}`}>
                {formatExactPrice(row.cashVariance, { signed: true })}
              </p>
            </div>
          </div>
        </div>

        {row.humanNotes && (
          <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200 text-xs text-slate-700">
            <span className="font-black text-blue-900">Handover Remarks: </span>
            {row.humanNotes}
          </div>
        )}
      </div>
    </UltraModalShell>
  )
}

// ==================== 5. RECORD TANK AUDIT DIP MODAL ====================

export function RecordAuditDipModal({
  stations,
  fuelTypes,
  tanks,
  initialStationId,
  initialFuelTypeId,
  onSave,
  onClose,
}: {
  stations: StationInfo[]
  fuelTypes: FuelTypeInfo[]
  tanks: LiveTankSnapshot[]
  initialStationId?: number
  initialFuelTypeId?: number
  onSave: (payload: {
    station_id: number
    fuel_type_id: number
    reading_liters: number
    reading_type: string
    notes: string | null
  }) => Promise<void>
  onClose: () => void
}) {
  const [stationId, setStationId] = useState<number>(initialStationId || stations[0]?.station_id || 0)
  const [fuelTypeId, setFuelTypeId] = useState<number>(initialFuelTypeId || fuelTypes[0]?.fuel_type_id || 0)
  const [readingType, setReadingType] = useState<"manual" | "shift_open" | "shift_close">("manual")
  const matchedTank = tanks.find((t) => t.stationId === stationId && t.fuelTypeId === fuelTypeId) || null
  const [dipText, setDipText] = useState<string>(
    matchedTank ? String(matchedTank.estimatedStockLiters) : ""
  )
  const [notes, setNotes] = useState("")
  const [saving, setSaving] = useState(false)

  const selectedFuel = fuelTypes.find((f) => f.fuel_type_id === fuelTypeId)
  const exactRate = selectedFuel?.price_per_liter || matchedTank?.exactFuelPrice || 0
  const physicalVal = parseFloat(dipText) || 0
  const autoExpected = matchedTank?.estimatedStockLiters || 0
  const diffLiters = matchedTank ? exactDecimalDiff(physicalVal, autoExpected) : 0
  const diffKes = exactRate > 0 ? diffLiters * exactRate : 0

  const handleStationOrFuelChange = (nextSt: number, nextFt: number) => {
    setStationId(nextSt)
    setFuelTypeId(nextFt)
    const nextTank = tanks.find((t) => t.stationId === nextSt && t.fuelTypeId === nextFt)
    if (nextTank) setDipText(String(nextTank.estimatedStockLiters))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!stationId || !fuelTypeId || physicalVal <= 0) {
      toast.error("Invalid Dip Reading", "Select tank and enter a valid positive liter reading")
      return
    }
    setSaving(true)
    try {
      const autoSummary = matchedTank
        ? `[AUDIT_DIP Auto=${autoExpected}L Phys=${physicalVal}L Diff=${diffLiters >= 0 ? "+" : ""}${diffLiters.toFixed(2)}L]`
        : ""
      await onSave({
        station_id: stationId,
        fuel_type_id: fuelTypeId,
        reading_liters: physicalVal,
        reading_type: readingType,
        notes: [autoSummary, notes.trim()].filter(Boolean).join(" ") || null,
      })
      onClose()
    } catch (err) {
      toast.error("Failed Saving Dip", err instanceof Error ? err.message : "Database write failed")
    } finally {
      setSaving(false)
    }
  }

  return (
    <UltraModalShell
      open
      onClose={onClose}
      maxWidth="max-w-lg"
      gradient="linear-gradient(135deg, #064e3b 0%, #059669 50%, #2563eb 100%)"
      icon={<Gauge className="w-5 h-5" />}
      title="Record Physical Tank Dip"
      subtitle="Compare live book stock against physical dipstick level"
      footer={
        <div className="flex gap-2.5 justify-end">
          <Button type="button" variant="outline" onClick={onClose} className="rounded-xl">
            Cancel
          </Button>
          <Button type="button" variant="aurora" loading={saving} onClick={handleSubmit} className="rounded-xl">
            <Save className="w-4 h-4" /> Save Physical Dip
          </Button>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="p-5 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Station</label>
            <select
              value={stationId}
              onChange={(e) => handleStationOrFuelChange(Number(e.target.value), fuelTypeId)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white text-xs font-semibold outline-none focus:border-blue-500"
            >
              {stations.map((st) => (
                <option key={st.station_id} value={st.station_id}>
                  {st.station_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Fuel Grade</label>
            <select
              value={fuelTypeId}
              onChange={(e) => handleStationOrFuelChange(stationId, Number(e.target.value))}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white text-xs font-semibold outline-none focus:border-blue-500"
            >
              {fuelTypes.map((ft) => (
                <option key={ft.fuel_type_id} value={ft.fuel_type_id}>
                  {ft.fuel_name} ({formatExactPrice(ft.price_per_liter)}/L)
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Auto Book Stock vs Physical Variance Box */}
        <div className="p-3.5 rounded-2xl bg-[#071b45] text-white space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-blue-200 font-semibold">Auto Book Stock</span>
            <span className="font-mono font-black text-emerald-300">
              {autoExpected.toLocaleString("en-KE", { maximumFractionDigits: 2 })} L
            </span>
          </div>
          {matchedTank && physicalVal > 0 && (
            <div className="flex items-center justify-between text-xs pt-1 border-t border-white/10">
              <span className="text-slate-300 font-semibold">Auto vs Physical Difference</span>
              <span className={`font-mono font-black ${Math.abs(diffLiters) < 5 ? "text-emerald-300" : "text-rose-300"}`}>
                {diffLiters >= 0 ? "+" : ""}{diffLiters.toFixed(2)} L ({formatExactPrice(diffKes, { signed: true })})
              </span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-emerald-700 uppercase mb-1">
              Physical Dip Reading (L) *
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={dipText}
              onChange={(e) => {
                if (e.target.value === "" || /^\d*\.?\d*$/.test(e.target.value)) setDipText(e.target.value)
              }}
              placeholder="e.g. 5420.5"
              className="w-full px-3.5 py-2 border-2 border-emerald-200 rounded-xl text-sm font-black font-mono text-slate-900 bg-white focus:border-emerald-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Check Type</label>
            <select
              value={readingType}
              onChange={(e) => setReadingType(e.target.value as "manual" | "shift_open" | "shift_close")}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white text-xs font-semibold outline-none focus:border-blue-500"
            >
              <option value="manual">Manual Audit Check</option>
              <option value="shift_open">Shift Opening Check</option>
              <option value="shift_close">Shift Closing Check</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Notes (optional)</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g., Surprise evening audit dip"
            className="w-full px-3.5 py-2 border border-slate-200 rounded-xl bg-white text-xs font-medium outline-none focus:border-blue-500"
          />
        </div>
      </form>
    </UltraModalShell>
  )
}
