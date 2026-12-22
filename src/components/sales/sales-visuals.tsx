"use client"

import React, { useMemo, useState, useEffect, useRef } from "react"
import {
  Activity,
  CheckCircle2,
  XCircle,
  Loader2,
  Printer,
  Save,
  Smartphone,
  Banknote,
  Building2,
  Droplets,
  Receipt,
  Fuel,
  User,
  Clock,
  CreditCard,
} from "lucide-react"
import { UltraModalShell } from "@/components/ui/ultra-modal-shell"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { formatCurrency, formatDateTime, formatExactPrice } from "@/lib/utils"
import {
  buildReceiptDataFromGeneralSale,
  printCreditThermalReceipt,
} from "@/lib/credit-receipt-print"
import { computeInclusiveVat, isVatEnabledForCategory, loadTaxConfig } from "@/lib/tax-settings"
import { formatPumpNozzleName, getNozzleLetter, getNozzlesForPump } from "@/lib/pump-nozzles"
import { isShiftHandoverLocked } from "@/lib/shift-intelligence"
import { loadUndergroundTanks, resolveTankForPump, type UndergroundTank } from "@/lib/underground-tanks"
import {
  PAYMENT_BADGE_MAP,
  type EnrichedSale,
  type DailySalesPoint,
  type LeaderboardRow,
  type PaymentClass,
  type StationOption,
  type PumpOption,
  type FuelTypeOption,
  type UserOption,
  type ShiftOption,
  type PumpShiftOption,
} from "./sales-intelligence"

export type TenderFilterKey = "all" | "mpesa_success" | "cash" | "credit" | "failed" | "mpesa_pending"

// ==================== 1. STACKED DAILY SALES TREND CHART ====================

export function SalesTrendSvgChart({ data }: { data: DailySalesPoint[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const active = hoverIdx !== null ? data[hoverIdx] : data[data.length - 1] || null

  const maxKes = useMemo(
    () => Math.max(1000, ...data.map((d) => d.totalKes)),
    [data]
  )

  return (
    <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_28px_rgba(15,40,95,0.06)] p-5 flex flex-col justify-between gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <Activity className="w-4 h-4 text-blue-600" />
            Daily Sales Revenue by Payment Channel
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Hover any day bar to inspect M-Pesa, Cash &amp; Credit breakdown plus fuel liters sold
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
          <span className="inline-flex items-center gap-1.5 text-emerald-700">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> M-Pesa
          </span>
          <span className="inline-flex items-center gap-1.5 text-amber-700">
            <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" /> Cash
          </span>
          <span className="inline-flex items-center gap-1.5 text-purple-700">
            <span className="w-2.5 h-2.5 rounded-sm bg-purple-500" /> Credit
          </span>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-400">No sales in current filter window</div>
      ) : (
        <>
          <div className="w-full overflow-x-auto">
            <svg viewBox="0 0 700 205" className="w-full min-w-[460px] h-48 select-none">
              {[0.25, 0.5, 0.75, 1].map((f) => {
                const y = 170 - f * 140
                return (
                  <g key={f}>
                    <line x1="48" y1={y} x2="686" y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
                    <text x="43" y={y + 3} textAnchor="end" className="fill-slate-400 text-[9px] font-mono">
                      {maxKes >= 10000
                        ? `${Math.round((maxKes * f) / 1000)}K`
                        : Math.round(maxKes * f).toLocaleString()}
                    </text>
                  </g>
                )
              })}

              {data.map((d, i) => {
                const slotW = 632 / data.length
                const barW = Math.min(28, Math.max(10, slotW * 0.54))
                const cx = 56 + i * slotW + slotW / 2
                const hMpesa = (d.mpesaKes / maxKes) * 140
                const hCash = (d.cashKes / maxKes) * 140
                const hCredit = (d.creditKes / maxKes) * 140
                const isHov = hoverIdx === i

                const yCredit = 170 - hCredit
                const yCash = yCredit - hCash
                const yMpesa = yCash - hMpesa

                return (
                  <g
                    key={d.dateKey}
                    onMouseEnter={() => setHoverIdx(i)}
                    onMouseLeave={() => setHoverIdx(null)}
                    className="cursor-pointer"
                  >
                    {isHov && (
                      <rect
                        x={cx - slotW / 2 + 2}
                        y="20"
                        width={slotW - 4}
                        height="156"
                        rx="6"
                        fill="#eff6ff"
                      />
                    )}
                    {hCredit > 0 && (
                      <rect x={cx - barW / 2} y={yCredit} width={barW} height={hCredit} rx="2" fill="#9333ea" />
                    )}
                    {hCash > 0 && (
                      <rect x={cx - barW / 2} y={yCash} width={barW} height={hCash} rx="2" fill="#f59e0b" />
                    )}
                    {hMpesa > 0 && (
                      <rect x={cx - barW / 2} y={yMpesa} width={barW} height={hMpesa} rx="3" fill="#10b981" />
                    )}
                    {d.failedCount > 0 && (
                      <circle cx={cx} cy="22" r={isHov ? 4.5 : 3.5} fill="#e11d48" />
                    )}
                    <text x={cx} y="189" textAnchor="middle" className="fill-slate-500 text-[9px] font-semibold">
                      {d.label}
                    </text>
                  </g>
                )
              })}
            </svg>
          </div>

          {active && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 bg-[#f6f9ff] border border-blue-100 rounded-2xl p-3 text-xs">
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase">{active.label} · {active.validCount} sales</p>
                <p className="font-black text-slate-900 font-mono">{formatCurrency(active.totalKes)}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-emerald-600 uppercase">M-Pesa</p>
                <p className="font-black font-mono text-emerald-700">{formatCurrency(active.mpesaKes)}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-amber-600 uppercase">Cash</p>
                <p className="font-black font-mono text-amber-700">{formatCurrency(active.cashKes)}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-purple-600 uppercase">Credit</p>
                <p className="font-black font-mono text-purple-700">{formatCurrency(active.creditKes)}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-cyan-600 uppercase">Volume Sold</p>
                <p className="font-black font-mono text-cyan-800">{active.liters.toFixed(1)} L</p>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

// ==================== 2. TENDER MIX DONUT & FUEL/STAFF LEADERBOARD ====================

export function TenderAndMixCard({
  rows,
  fuelLeaderboard,
  pumpLeaderboard,
  attendantLeaderboard,
  activeTender,
  onSelectTender,
}: {
  rows: EnrichedSale[]
  fuelLeaderboard: LeaderboardRow[]
  pumpLeaderboard: LeaderboardRow[]
  attendantLeaderboard: LeaderboardRow[]
  activeTender: TenderFilterKey
  onSelectTender: (k: TenderFilterKey) => void
}) {
  const [boardTab, setBoardTab] = useState<"fuel" | "pump" | "attendant">("fuel")

  const valid = rows.filter((r) => r.isValidSale)
  const mpesaTotal = valid.filter((r) => r.paymentType === "mpesa_success").reduce((s, r) => s + r.amountKes, 0)
  const cashTotal = valid.filter((r) => r.paymentType === "cash").reduce((s, r) => s + r.amountKes, 0)
  const creditTotal = valid.filter((r) => r.paymentType === "credit").reduce((s, r) => s + r.amountKes, 0)
  const validTotal = Math.max(1, mpesaTotal + cashTotal + creditTotal)

  const mpesaShare = mpesaTotal + cashTotal + creditTotal > 0 ? Math.round((mpesaTotal / validTotal) * 100) : 0
  const r = 42
  const circ = 2 * Math.PI * r
  const mLen = (mpesaTotal / validTotal) * circ
  const cLen = (cashTotal / validTotal) * circ
  const crLen = (creditTotal / validTotal) * circ

  const list =
    boardTab === "fuel" ? fuelLeaderboard : boardTab === "pump" ? pumpLeaderboard : attendantLeaderboard

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
      {/* Payment Channel Donut */}
      <div className="lg:col-span-2 bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_28px_rgba(15,40,95,0.06)] p-5 flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-black text-slate-900">Payment Channel Mix</h3>
            <p className="text-xs text-slate-500">Click any tender channel to filter rows</p>
          </div>
          {activeTender !== "all" && (
            <button
              type="button"
              onClick={() => onSelectTender("all")}
              className="text-[11px] font-bold text-blue-600 hover:underline"
            >
              Show All
            </button>
          )}
        </div>

        <div className="flex items-center gap-5">
          <div className="relative w-28 h-28 shrink-0">
            <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
              <circle cx="50" cy="50" r={r} fill="none" stroke="#f1f5f9" strokeWidth="11" />
              {mpesaTotal + cashTotal + creditTotal > 0 && (
                <>
                  <circle
                    cx="50"
                    cy="50"
                    r={r}
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="11"
                    strokeDasharray={`${mLen} ${circ}`}
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r={r}
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="11"
                    strokeDasharray={`${cLen} ${circ}`}
                    strokeDashoffset={-mLen}
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r={r}
                    fill="none"
                    stroke="#9333ea"
                    strokeWidth="11"
                    strokeDasharray={`${crLen} ${circ}`}
                    strokeDashoffset={-(mLen + cLen)}
                  />
                </>
              )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-lg font-black text-slate-900">{mpesaShare}%</span>
              <span className="text-[9px] font-bold text-slate-400 uppercase">M-Pesa</span>
            </div>
          </div>

          <div className="flex-1 space-y-2">
            {(
              [
                { key: "mpesa_success", label: "M-Pesa Verified", val: mpesaTotal, dot: "bg-emerald-500", cls: "bg-emerald-50 border-emerald-200 text-emerald-800" },
                { key: "cash", label: "Cash Sales", val: cashTotal, dot: "bg-amber-500", cls: "bg-amber-50 border-amber-200 text-amber-800" },
                { key: "credit", label: "Credit / Fleet", val: creditTotal, dot: "bg-purple-500", cls: "bg-purple-50 border-purple-200 text-purple-800" },
              ] as const
            ).map((ch) => {
              const sel = activeTender === ch.key
              return (
                <button
                  key={ch.key}
                  type="button"
                  onClick={() => onSelectTender(sel ? "all" : ch.key)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border text-xs transition ${
                    sel ? `ring-2 ring-blue-500 ${ch.cls}` : `${ch.cls} opacity-95 hover:opacity-100`
                  }`}
                >
                  <span className="inline-flex items-center gap-2 font-bold">
                    <span className={`w-2 h-2 rounded-full ${ch.dot}`} />
                    {ch.label}
                  </span>
                  <span className="font-mono font-black">{formatCurrency(ch.val)}</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Revenue Attribution Leaderboard */}
      <div className="lg:col-span-3 bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_28px_rgba(15,40,95,0.06)] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-slate-900">Forecourt Sales Performance</h3>
            <p className="text-xs text-slate-500">Top fuel grades, dispensers &amp; attendants by revenue</p>
          </div>
          <div className="inline-flex p-1 rounded-full bg-slate-100 border border-slate-200/70">
            {(
              [
                { id: "fuel", label: "By Fuel" },
                { id: "pump", label: "By Pump" },
                { id: "attendant", label: "By Staff" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setBoardTab(t.id)}
                className={`px-3 py-1 rounded-full text-[11px] font-bold transition ${
                  boardTab === t.id ? "bg-slate-900 text-white shadow-xs" : "text-slate-600"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {list.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">No valid transactions in active filter</div>
        ) : (
          <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
            {list.map((item) => (
              <div key={`${boardTab}-${item.id}`} className="space-y-1 px-3 py-2 rounded-xl bg-[#f8faff] border border-slate-100">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0 flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                    <span className="font-black text-slate-900 truncate">{item.name}</span>
                    <span className="text-[10px] text-slate-400 truncate hidden sm:inline">{item.sublabel}</span>
                  </div>
                  <div className="text-right shrink-0 font-mono">
                    <span className="font-black text-slate-900">{formatCurrency(item.revenueKes)}</span>
                    <span className="text-[10px] text-cyan-700 font-bold ml-2">
                      {item.liters.toFixed(1)} L ({item.txCount}tx)
                    </span>
                  </div>
                </div>
                <div className="w-full h-1.5 bg-slate-200/70 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${Math.max(4, item.sharePct)}%`, backgroundColor: item.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// ==================== 3. EXECUTIVE RECEIPT DETAIL MODAL ====================

export function SaleReceiptModal({
  sale,
  stations,
  onClose,
}: {
  sale: EnrichedSale
  stations?: StationOption[]
  onClose: () => void
}) {
  const badge = PAYMENT_BADGE_MAP[sale.paymentType]
  const taxCfg = useMemo(() => loadTaxConfig(), [])
  const vat = computeInclusiveVat(sale.amountKes, isVatEnabledForCategory("fuel", taxCfg), taxCfg.vatRatePct)
  return (
    <UltraModalShell
      open
      onClose={onClose}
      maxWidth="max-w-lg"
      gradient="linear-gradient(135deg, #071b45 0%, #1d4ed8 55%, #059669 100%)"
      icon={<Receipt className="w-5 h-5" />}
      title={`Transaction Receipt · ${sale.receiptNo}`}
      subtitle={`${sale.stationName} · ${sale.pumpName} · Shift: ${sale.shiftName} (#${sale.raw.pump_shift_id})`}
      badge={
        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${badge.badgeCls}`}>
          {badge.shortLabel}
        </span>
      }
      footer={
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white"
              onClick={() => {
                const ok = printCreditThermalReceipt(
                  buildReceiptDataFromGeneralSale(sale, stations),
                  { autoPrint: true, widthMm: 80 }
                )
                if (!ok) toast.error("Popup Blocked", "Allow popups to print thermal receipt")
              }}
            >
              <Printer className="w-4 h-4 text-emerald-400" /> Print Thermal (80mm)
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => window.print()} className="rounded-xl">
              Quick Print
            </Button>
          </div>
          <Button type="button" variant="aurora" onClick={onClose} className="rounded-xl">
            Done
          </Button>
        </div>
      }
    >
      <div className="p-5 sm:p-6 space-y-4">
        <div className="rounded-2xl bg-[#071b45] text-white p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase text-blue-200">Total Transaction Amount</p>
            <p className="text-2xl font-black font-mono mt-0.5">{formatCurrency(sale.amountKes)}</p>
            <p className="text-[11px] text-emerald-300 font-semibold mt-0.5">
              {sale.litersSold.toFixed(2)} L × {formatExactPrice(sale.exactRatePerLiter)}/L
            </p>
          </div>
          <div className="text-right">
            <span
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black border"
              style={{
                backgroundColor: `${sale.fuelColor}22`,
                color: "#fff",
                borderColor: `${sale.fuelColor}80`,
              }}
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: sale.fuelColor }} />
              {sale.fuelName}
            </span>
            <p className="text-[10.5px] text-slate-300 mt-1.5">{formatDateTime(sale.raw.created_at)}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <div className="p-3 rounded-xl bg-white border border-slate-200">
            <p className="text-[10px] text-slate-400 font-bold uppercase">Station &amp; Dispenser</p>
            <p className="font-bold text-slate-900 mt-0.5">{sale.stationName}</p>
            <p className="text-slate-600">{sale.pumpName}</p>
          </div>
          <div className="p-3 rounded-xl bg-white border border-slate-200">
            <p className="text-[10px] text-slate-400 font-bold uppercase">Attendant &amp; Shift</p>
            <p className="font-bold text-slate-900 mt-0.5">{sale.attendantName}</p>
            <p className="text-slate-600">{sale.shiftName} (#{sale.raw.pump_shift_id})</p>
          </div>
          <div className="p-3 rounded-xl bg-white border border-slate-200">
            <p className="text-[10px] text-slate-400 font-bold uppercase">Customer / Phone</p>
            <p className="font-mono font-bold text-slate-900 mt-0.5">{sale.phoneOrCustomer || "—"}</p>
          </div>
          <div className="p-3 rounded-xl bg-white border border-slate-200">
            <p className="text-[10px] text-slate-400 font-bold uppercase">M-Pesa Receipt / Checkout</p>
            <p className="font-mono font-bold text-emerald-700 mt-0.5 truncate">
              {sale.mpesaCode || sale.raw.checkout_request_id || "—"}
            </p>
          </div>
          {vat.isVatApplied && (
            <div className="col-span-2 p-3 rounded-xl bg-blue-50/70 border border-blue-200 flex items-center justify-between">
              <span className="font-bold text-blue-900">
                Taxable Base: <span className="font-mono">{formatCurrency(vat.netAmount)}</span>
              </span>
              <span className="font-black text-blue-800">
                VAT ({vat.vatRatePct}% Incl.): <span className="font-mono">{formatCurrency(vat.vatAmount)}</span>
              </span>
            </div>
          )}
        </div>
      </div>
    </UltraModalShell>
  )
}

// ==================== 4. ULTRA POS RECORD SALE MODAL ====================

type MpesaState = "idle" | "sending" | "waiting" | "success" | "failed"

export function UltraAddSaleModal({
  stations,
  pumps,
  fuelTypes,
  users,
  shifts,
  pumpShifts,
  nextSaleNumber,
  onSave,
  onClose,
}: {
  stations: StationOption[]
  pumps: PumpOption[]
  fuelTypes: FuelTypeOption[]
  users: UserOption[]
  shifts: ShiftOption[]
  pumpShifts: PumpShiftOption[]
  nextSaleNumber: number
  onSave: (data: Record<string, unknown>) => Promise<void>
  onClose: () => void
}) {
  const receiptNumber = `RCP-${(nextSaleNumber + 1).toString().padStart(5, "0")}`
  const defaultStationId = stations[0]?.station_id || 0
  const openPumpShifts = useMemo(
    () => pumpShifts.filter((ps) => !ps.is_closed && !isShiftHandoverLocked(ps.handover_notes)),
    [pumpShifts]
  )
  const lockedReconPumpShifts = useMemo(
    () => pumpShifts.filter((ps) => !ps.is_closed && isShiftHandoverLocked(ps.handover_notes)),
    [pumpShifts]
  )

  const [stationId, setStationId] = useState(defaultStationId)
  const [pumpId, setPumpId] = useState<number>(0)
  const [selectedNozzleNum, setSelectedNozzleNum] = useState<1 | 2>(1)
  const [undergroundTanks, setUndergroundTanks] = useState<UndergroundTank[]>([])
  const [shiftId, setShiftId] = useState<number>(shifts[0]?.shift_id || 0)
  const [fuelTypeId, setFuelTypeId] = useState<number>(fuelTypes[0]?.fuel_type_id || 0)
  const [attendantId, setAttendantId] = useState<number>(0)
  const [amountText, setAmountText] = useState("")
  const [litersText, setLitersText] = useState("")
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "mpesa" | "credit">("cash")
  const [phoneOrCustomer, setPhoneOrCustomer] = useState("")

  const [mpesaState, setMpesaState] = useState<MpesaState>("idle")
  const [mpesaReceipt, setMpesaReceipt] = useState("")
  const [pollingCount, setPollingCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    loadUndergroundTanks({ stations, pumps, fuelTypes })
      .then((res) => {
        if (mountedRef.current) setUndergroundTanks(res.tanks)
      })
      .catch(() => {})
    return () => {
      mountedRef.current = false
    }
  }, [stations, pumps, fuelTypes])

  const filteredPumps = useMemo(() => pumps.filter((p) => p.station_id === stationId), [pumps, stationId])
  const selectedPumpObj = filteredPumps.find((p) => p.pump_id === pumpId) || null
  const pumpNozzles = useMemo(
    () => (pumpId > 0 ? getNozzlesForPump(pumpId, null) : []),
    [pumpId]
  )
  const linkedTank = useMemo(
    () =>
      pumpId > 0
        ? resolveTankForPump(
            undergroundTanks,
            pumpId,
            stationId,
            selectedPumpObj?.fuel_type_id || fuelTypeId
          )
        : null,
    [undergroundTanks, pumpId, stationId, selectedPumpObj, fuelTypeId]
  )
  const selectedFuel = fuelTypes.find((f) => f.fuel_type_id === fuelTypeId)
  const exactRate = selectedFuel?.price_per_liter || 0
  const amountVal = parseFloat(amountText) || 0
  const litersVal = parseFloat(litersText) || (exactRate > 0 ? amountVal / exactRate : 0)

  const matchedOpenShift = openPumpShifts.find(
    (ps) => ps.pump_id === pumpId && ps.shift_id === shiftId
  )

  const handlePumpChange = (nextPumpId: number) => {
    setPumpId(nextPumpId)
    const pm = pumps.find((p) => p.pump_id === nextPumpId)
    if (pm?.fuel_type_id) setFuelTypeId(pm.fuel_type_id)
    const activePs = openPumpShifts.find((ps) => ps.pump_id === nextPumpId && ps.shift_id === shiftId)
      || openPumpShifts.find((ps) => ps.pump_id === nextPumpId)
    if (activePs) {
      setShiftId(activePs.shift_id)
      if (!attendantId && activePs.attendant_id) setAttendantId(activePs.attendant_id)
    }
  }

  const handleAmountChange = (txt: string) => {
    if (txt !== "" && !/^\d*\.?\d*$/.test(txt)) return
    setAmountText(txt)
    const num = parseFloat(txt) || 0
    setLitersText(num > 0 && exactRate > 0 ? (num / exactRate).toFixed(2) : "")
  }

  const handleLitersChange = (txt: string) => {
    if (txt !== "" && !/^\d*\.?\d*$/.test(txt)) return
    setLitersText(txt)
    const lit = parseFloat(txt) || 0
    setAmountText(lit > 0 && exactRate > 0 ? (lit * exactRate).toFixed(2) : "")
  }

  const startPolling = (checkoutId: string) => {
    let attempts = 0
    const poll = async () => {
      if (!mountedRef.current) return
      if (attempts >= 24) {
        setMpesaState("failed")
        toast.error("Timeout", "Payment not confirmed. Try again.")
        return
      }
      attempts++
      setPollingCount(attempts)
      try {
        const res = await fetch(`/api/mpesa?checkoutRequestId=${encodeURIComponent(checkoutId)}`)
        const data = await res.json()
        if (!mountedRef.current) return
        if (data.status === "completed" && data.mpesaReceiptNumber) {
          setMpesaReceipt(data.mpesaReceiptNumber)
          setMpesaState("success")
          toast.success("Payment Received!", `Receipt: ${data.mpesaReceiptNumber}`)
          return
        }
        if (data.status === "failed") {
          setMpesaState("failed")
          toast.error("Payment Failed", data.resultDesc || "Transaction rejected")
          return
        }
      } catch {
        // retry on next interval
      }
      setTimeout(poll, 5000)
    }
    poll()
  }

  const handleSendStkPush = async () => {
    const cleanPhone = phoneOrCustomer.replace(/\D/g, "")
    if (cleanPhone.length < 9) {
      toast.error("Invalid Phone", "Enter valid 10-digit M-Pesa phone number")
      return
    }
    if (amountVal < 1) {
      toast.error("Invalid Amount", "Amount must be at least KES 1")
      return
    }
    setMpesaState("sending")
    try {
      const response = await fetch("/api/mpesa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: cleanPhone,
          amount: Math.round(amountVal),
          account: receiptNumber,
          description: `Fuel Purchase - ${selectedFuel?.fuel_name || "Fuel"}`,
        }),
      })
      const data = await response.json()
      if (data.success && data.checkoutRequestId) {
        setMpesaState("waiting")
        toast.success("STK Sent!", "Customer should enter M-Pesa PIN")
        startPolling(data.checkoutRequestId)
      } else {
        setMpesaState("failed")
        toast.error("STK Failed", data.message || "Could not send STK Push")
      }
    } catch {
      setMpesaState("failed")
      toast.error("Network Error", "Could not reach M-Pesa gateway")
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pumpId || amountVal <= 0 || !shiftId) {
      toast.error("Required Fields", "Select pump, shift, and enter valid sale amount")
      return
    }
    if (paymentMethod === "mpesa" && mpesaState !== "success") {
      toast.error("M-Pesa Required", "Confirm M-Pesa STK payment before saving")
      return
    }
    if (paymentMethod === "credit" && !phoneOrCustomer.trim()) {
      toast.error("Credit Customer Required", "Enter customer or fleet account name")
      return
    }
    if (!matchedOpenShift) {
      toast.error("No Active Shift", "Start a pump shift for this pump before recording POS sales")
      return
    }

    setLoading(true)
    try {
      await onSave({
        sale_id_no: receiptNumber,
        pump_shift_id: matchedOpenShift.pump_shift_id,
        pump_id: pumpId,
        attendant_id: attendantId || matchedOpenShift.attendant_id || 1,
        amount: amountVal,
        customer_mobile_no: phoneOrCustomer.trim() || null,
        transaction_status:
          paymentMethod === "mpesa" ? "SUCCESS" : paymentMethod === "credit" ? "CREDIT" : "CASH",
        mpesa_receipt_number: mpesaReceipt || null,
        station_id: stationId,
        fuel_type_id: fuelTypeId || null,
        liters_sold: litersVal,
        price_per_liter: exactRate,
        total_amount: amountVal,
        payment_method: paymentMethod,
        sale_time: new Date().toISOString(),
        mpesa_transaction_id: mpesaReceipt || null,
      })
      onClose()
    } catch (err) {
      toast.error("Save Failed", err instanceof Error ? err.message : "Could not record sale")
    } finally {
      setLoading(false)
    }
  }

  return (
    <UltraModalShell
      open
      onClose={onClose}
      maxWidth="max-w-xl"
      gradient="linear-gradient(135deg, #071b45 0%, #1e40af 50%, #059669 100%)"
      icon={<Fuel className="w-5 h-5" />}
      title="Record Forecourt POS Sale"
      subtitle={`Receipt ${receiptNumber} · Strictly Unrounded Rate Pricing`}
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-[10px] font-mono font-bold">
          {formatExactPrice(exactRate)}/L
        </span>
      }
      footer={
        <div className="flex items-center justify-between gap-3">
          <Button type="button" variant="outline" onClick={onClose} className="rounded-xl">
            Cancel
          </Button>
          <Button
            type="button"
            variant="aurora"
            loading={loading}
            disabled={paymentMethod === "mpesa" && mpesaState !== "success"}
            onClick={handleSubmit}
            className="rounded-xl"
          >
            <Save className="w-4 h-4" /> Complete Sale ({formatCurrency(amountVal)})
          </Button>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[10.5px] font-bold uppercase text-slate-500 mb-1">Station *</label>
            <select
              value={stationId}
              onChange={(e) => {
                setStationId(Number(e.target.value))
                setPumpId(0)
              }}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white text-xs font-semibold outline-none focus:border-blue-500"
            >
              {stations.map((s) => (
                <option key={s.station_id} value={s.station_id}>
                  {s.station_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10.5px] font-bold uppercase text-slate-500 mb-1">Pump *</label>
            <select
              value={pumpId}
              onChange={(e) => handlePumpChange(Number(e.target.value))}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white text-xs font-semibold outline-none focus:border-blue-500"
            >
              <option value={0}>Select Pump</option>
              {filteredPumps.map((p) => (
                <option key={p.pump_id} value={p.pump_id}>
                  {p.pump_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10.5px] font-bold uppercase text-slate-500 mb-1">Shift *</label>
            <select
              value={shiftId}
              onChange={(e) => setShiftId(Number(e.target.value))}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white text-xs font-semibold outline-none focus:border-blue-500"
            >
              {shifts.map((s) => (
                <option key={s.shift_id} value={s.shift_id}>
                  {s.shift_name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {pumpId > 0 && (
          <div className="space-y-2">
            {/* Dual Nozzle & Linked Underground Tank Traceability Strip */}
            <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-slate-600">Nozzle:</span>
                {pumpNozzles.map((nz) => (
                  <button
                    key={nz.nozzleNumber}
                    type="button"
                    onClick={() => setSelectedNozzleNum(nz.nozzleNumber)}
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-black border transition ${
                      selectedNozzleNum === nz.nozzleNumber
                        ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                        : "bg-white text-slate-600 border-slate-200 hover:border-blue-300"
                    }`}
                  >
                    {formatPumpNozzleName(selectedPumpObj?.pump_name, nz.nozzleNumber, `Nozzle ${getNozzleLetter(nz.nozzleNumber)}`)}
                  </button>
                ))}
              </div>
              {linkedTank && (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10.5px] font-black">
                  Tank: {linkedTank.tankName}
                </span>
              )}
            </div>

          <div
              className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-between ${
                matchedOpenShift
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : lockedReconPumpShifts.some((ps) => ps.pump_id === pumpId && ps.shift_id === shiftId)
                ? "bg-amber-50 border-amber-300 text-amber-800"
                : "bg-rose-50 border-rose-200 text-rose-700"
            }`}
          >
            <span>
              {matchedOpenShift
                ? `Active Open Shift #${matchedOpenShift.pump_shift_id} ready for POS posting`
                : lockedReconPumpShifts.some((ps) => ps.pump_id === pumpId && ps.shift_id === shiftId)
                ? "Previous shift is Sales-Locked (open for reconciliation) — start next shift to post new sales"
                : "No active open shift on this pump & shift — open shift first"}
            </span>
          </div>
          </div>
        )}

        {/* Fuel Grade Selector */}
        <div>
          <label className="block text-[10.5px] font-bold uppercase text-slate-500 mb-1.5">Fuel Grade</label>
          <div className="grid grid-cols-3 gap-2">
            {fuelTypes.slice(0, 6).map((ft) => {
              const active = fuelTypeId === ft.fuel_type_id
              return (
                <button
                  key={ft.fuel_type_id}
                  type="button"
                  onClick={() => {
                    setFuelTypeId(ft.fuel_type_id)
                    if (amountVal > 0 && ft.price_per_liter > 0) {
                      setLitersText((amountVal / ft.price_per_liter).toFixed(2))
                    }
                  }}
                  className={`p-2.5 rounded-xl border-2 text-left transition ${
                    active ? "border-blue-600 bg-blue-50/70" : "border-slate-200 bg-white hover:border-blue-300"
                  }`}
                >
                  <p className="text-xs font-black text-slate-900 truncate">{ft.fuel_name}</p>
                  <p className="text-[10.5px] font-mono font-bold text-blue-700">{formatExactPrice(ft.price_per_liter)}/L</p>
                </button>
              )
            })}
          </div>
        </div>

        {/* Amount <-> Liters Bidirectional Sync */}
        <div className="p-4 rounded-2xl bg-gradient-to-br from-[#f4f8ff] to-[#ecfdf5] border border-blue-200/80 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10.5px] font-black uppercase text-emerald-700 mb-1">Amount (KES) *</label>
              <input
                type="text"
                inputMode="decimal"
                value={amountText}
                onChange={(e) => handleAmountChange(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2.5 border-2 border-emerald-300 rounded-xl text-lg font-black font-mono text-slate-900 bg-white text-center focus:border-emerald-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-[10.5px] font-black uppercase text-blue-700 mb-1">Volume (Liters)</label>
              <input
                type="text"
                inputMode="decimal"
                value={litersText}
                onChange={(e) => handleLitersChange(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2.5 border-2 border-blue-200 rounded-xl text-lg font-black font-mono text-blue-900 bg-white text-center focus:border-blue-500 outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {[500, 1000, 2000, 5000, 10000].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => handleAmountChange(String(preset))}
                className="px-2.5 py-1 rounded-full bg-white border border-slate-200 hover:border-blue-400 text-[10.5px] font-bold font-mono text-slate-700 transition"
              >
                KES {preset.toLocaleString()}
              </button>
            ))}
          </div>
        </div>

        {/* Attendant & Payment Tender */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[10.5px] font-bold uppercase text-slate-500 mb-1">Attendant</label>
            <select
              value={attendantId}
              onChange={(e) => setAttendantId(Number(e.target.value))}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white text-xs font-semibold outline-none focus:border-blue-500"
            >
              <option value={0}>Auto from Open Shift</option>
              {users.map((u) => (
                <option key={u.user_id} value={u.user_id}>
                  {u.full_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10.5px] font-bold uppercase text-slate-500 mb-1">Payment Method</label>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: "cash", label: "Cash" },
                  { id: "mpesa", label: "M-Pesa" },
                  { id: "credit", label: "Credit" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setPaymentMethod(m.id)
                    if (m.id !== "mpesa") setMpesaState("idle")
                  }}
                  className={`py-2 rounded-xl border text-xs font-black transition ${
                    paymentMethod === m.id
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-white text-slate-600 border-slate-200"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {paymentMethod === "credit" && (
          <div>
            <label className="block text-[10.5px] font-bold uppercase text-purple-700 mb-1">Credit Customer / Fleet Name *</label>
            <input
              type="text"
              value={phoneOrCustomer}
              onChange={(e) => setPhoneOrCustomer(e.target.value)}
              placeholder="e.g. Trans-Rift Logistics / KBZ 401X"
              className="w-full px-3.5 py-2 border-2 border-purple-200 rounded-xl bg-white text-xs font-semibold outline-none focus:border-purple-500"
            />
          </div>
        )}

        {paymentMethod === "mpesa" && (
          <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-3">
            {mpesaState === "idle" && (
              <>
                <input
                  type="tel"
                  value={phoneOrCustomer}
                  onChange={(e) => setPhoneOrCustomer(e.target.value.replace(/\D/g, ""))}
                  placeholder="Customer M-Pesa Phone (07XXXXXXXX)"
                  maxLength={12}
                  className="w-full px-3.5 py-2.5 border-2 border-emerald-300 rounded-xl bg-white text-sm font-black font-mono text-center outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={handleSendStkPush}
                  disabled={amountVal < 1}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-xs font-black transition"
                >
                  Send M-Pesa STK Push ({formatCurrency(amountVal)})
                </button>
              </>
            )}
            {mpesaState === "sending" && (
              <div className="text-center py-3 text-xs font-bold text-emerald-700 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" /> Sending STK Prompt...
              </div>
            )}
            {mpesaState === "waiting" && (
              <div className="text-center py-3 text-xs font-bold text-emerald-700 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" /> Waiting for Customer PIN ({pollingCount}/24)...
              </div>
            )}
            {mpesaState === "success" && (
              <div className="text-center py-2 text-xs font-black text-emerald-800 flex items-center justify-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" /> Verified Receipt: <span className="font-mono">{mpesaReceipt}</span>
              </div>
            )}
            {mpesaState === "failed" && (
              <div className="text-center space-y-2">
                <p className="text-xs font-bold text-rose-600 flex items-center justify-center gap-1">
                  <XCircle className="w-4 h-4" /> Payment Failed / Timed Out
                </p>
                <button
                  type="button"
                  onClick={() => setMpesaState("idle")}
                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-700"
                >
                  Retry STK Push
                </button>
              </div>
            )}
          </div>
        )}
      </form>
    </UltraModalShell>
  )
}
