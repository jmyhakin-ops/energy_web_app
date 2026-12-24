"use client"

import React, { useEffect, useMemo, useState } from "react"
import {
  Activity,
  AlertTriangle,
  Award,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Droplets,
  Flame,
  Fuel,
  Gauge,
  GitBranch,
  Link2,
  Link2Off,
  Loader2,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Unlink,
  UserCheck,
  Users,
} from "lucide-react"
import { UltraModalShell } from "@/components/ui/ultra-modal-shell"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { formatCurrency, formatDateTime, getErrorMessage } from "@/lib/utils"
import {
  buildReceiptDataFromC2B,
  printCreditThermalReceipt,
} from "@/lib/credit-receipt-print"
import {
  clampSaleTimeStrictlyToShift,
  computeSaleTimeInsideShift,
  doesTimeOverlapShift,
  findBestShiftForC2BTime,
  formatC2BShiftOptionLabel,
  fromNairobiDateTimeLocalValue,
  isC2BShiftHandoverLocked,
  isC2BShiftTempClosed,
  isTimeStrictlyInsideShift,
  isTxnMatchingShiftDateOrWindow,
  toNairobiDateKey,
  toNairobiDateTimeLocalValue,
  type AttendantC2BRollup,
  type C2BAttendantAssignmentMeta,
  type C2BCategory,
  type C2BCreditCustomerMeta,
  type C2BFuelTypeMeta,
  type C2BGasMeta,
  type C2BLubricantMeta,
  type C2BPumpMeta,
  type C2BSaleMeta,
  type C2BShiftMeta,
  type C2BStationMeta,
  type C2BUserMeta,
  type CreateSaleLinkPayload,
  type DailyC2BFlowPoint,
  type EnrichedC2BTransaction,
  type SplitAllocationInput,
  type StationTillRollup,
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
            Click any station card to filter Linked + Unlinked callbacks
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
                      <p className="text-[10px] text-slate-500 font-mono">
                        {st.linkedCount} linked · {st.unlinkedCount} unlinked
                        {st.tillNumber ? ` · Till ${st.tillNumber}` : ""}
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

// ==================== 3. ATTENDANT SETTLEMENT LEADERBOARD CARD ====================

export function AttendantC2BLeaderboardCard({
  rollups,
  activeAttendantId,
  onSelectAttendant,
}: {
  rollups: AttendantC2BRollup[]
  activeAttendantId: number | ""
  onSelectAttendant: (attendantId: number | "") => void
}) {
  return (
    <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_28px_rgba(15,40,95,0.06)] p-5 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <Award className="w-4 h-4 text-purple-600" />
            Pump Attendant C2B Collection Leaderboard
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Live attribution from reconciled POS sales &amp; pump shifts · Click an attendant to filter
          </p>
        </div>
        {activeAttendantId !== "" && (
          <button
            type="button"
            onClick={() => onSelectAttendant("")}
            className="px-3 py-1 rounded-full bg-purple-100 text-purple-700 text-[11px] font-bold hover:bg-purple-200 transition"
          >
            Clear Attendant Filter
          </button>
        )}
      </div>

      {rollups.length === 0 ? (
        <div className="py-6 text-center rounded-2xl bg-slate-50/70 border border-dashed border-slate-200 text-xs text-slate-500">
          No linked attendant sales matched in this date window yet — link an unlinked callback to assign a station, pump &amp; attendant.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {rollups.slice(0, 8).map((att) => {
            const selected = activeAttendantId === att.attendantId
            return (
              <button
                key={att.attendantId}
                type="button"
                onClick={() => onSelectAttendant(selected ? "" : att.attendantId)}
                className={`text-left p-3.5 rounded-2xl border transition ${
                  selected
                    ? "bg-gradient-to-br from-purple-600 to-indigo-600 text-white border-purple-600 shadow-md"
                    : "bg-[#f8fbff] hover:bg-purple-50/70 border-slate-200/80 hover:border-purple-300"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-black truncate ${
                      selected ? "text-white" : "text-slate-900"
                    }`}
                  >
                    <UserCheck className={`w-3.5 h-3.5 ${selected ? "text-purple-200" : "text-purple-600"}`} />
                    {att.attendantName}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      selected ? "bg-white/20 text-white" : "bg-purple-100 text-purple-700"
                    }`}
                  >
                    {att.txCount} tx
                  </span>
                </div>
                <p className={`text-[10.5px] mt-1 truncate ${selected ? "text-purple-100" : "text-slate-500"}`}>
                  {att.stationName} · {att.totalLiters.toFixed(1)} L dispensed
                </p>
                <p className={`text-sm font-black font-mono mt-1.5 ${selected ? "text-white" : "text-emerald-700"}`}>
                  {formatCurrency(att.totalKes)}
                </p>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ==================== 4. SHARED STATION -> PUMP -> SHIFT -> ATTENDANT FORM PICKER ====================

function validateStrictShiftLinkTarget(
  params: {
    category?: C2BCategory
    stationId: number
    pumpId: number
    shiftOption: number | "NEW_OPEN_SHIFT"
    saleTimeIso?: string
  },
  shifts: C2BShiftMeta[],
  fallbackTxnIso?: string | null
): string | null {
  if (params.category && params.category !== "fuel") return null
  if (typeof params.shiftOption !== "number") return null
  const sh = shifts.find((s) => s.pump_shift_id === params.shiftOption)
  if (!sh) return `Shift #${params.shiftOption} was not found.`
  if (sh.station_id && sh.station_id !== params.stationId) {
    return `Shift #${sh.pump_shift_id} belongs to Station #${sh.station_id}, not Station #${params.stationId}.`
  }
  if (sh.pump_id !== params.pumpId) {
    return `Shift #${sh.pump_shift_id} belongs to Pump #${sh.pump_id}. Pick the matching pump for this shift.`
  }
  const effectiveIso = params.saleTimeIso || fallbackTxnIso
  if (!isTimeStrictlyInsideShift(effectiveIso, sh, 1)) {
    const openLbl = toNairobiDateTimeLocalValue(sh.opening_time).replace("T", " ")
    const closeLbl = sh.closing_time ? toNairobiDateTimeLocalValue(sh.closing_time).replace("T", " ") : "LIVE"
    return `Sale Date & Time must sit strictly inside Shift #${sh.pump_shift_id} (${openLbl} → ${closeLbl} EAT). Click "= Shift Window" or choose the exact matching shift.`
  }
  return null
}

function autoAlignSaleTimeForShiftPick(sh: C2BShiftMeta | undefined, preferredIso?: string | null): string | undefined {
  if (!sh) return preferredIso || undefined
  const openMs = new Date(sh.opening_time).getTime()
  const prefMs = preferredIso ? new Date(preferredIso).getTime() : NaN
  // If payment occurred strictly BEFORE the selected shift even started, keep original timestamp so strict blocker alerts Admin instead of hiding a wrong-date pick
  if (Number.isFinite(openMs) && Number.isFinite(prefMs) && prefMs < openMs - 2 * 60_000) {
    return new Date(prefMs).toISOString()
  }
  // If inside [open .. close] keeps exact time; if post-close late payment on a closed shift, pins strictly inside shift
  return clampSaleTimeStrictlyToShift(sh, preferredIso)
}

function StationPumpShiftAttendantPicker({
  amountKes,
  defaultStationId,
  txnTimeIso,
  stations,
  pumps,
  fuelTypes,
  shifts,
  users,
  attendantAssignments,
  nextReceiptPreview,
  value,
  onChange,
}: {
  amountKes: number
  defaultStationId: number | null
  txnTimeIso?: string | null
  stations: C2BStationMeta[]
  pumps: C2BPumpMeta[]
  fuelTypes: C2BFuelTypeMeta[]
  shifts: C2BShiftMeta[]
  users: C2BUserMeta[]
  attendantAssignments: C2BAttendantAssignmentMeta[]
  nextReceiptPreview: string
  value: CreateSaleLinkPayload
  onChange: (next: CreateSaleLinkPayload) => void
}) {
  const [shiftScope, setShiftScope] = useState<"strict_time" | "same_date" | "closed" | "open" | "all">(
    txnTimeIso ? "strict_time" : "all"
  )
  const [showAllStationPumpsShifts, setShowAllStationPumpsShifts] = useState(false)

  const fuelMap = useMemo(() => {
    const m = new Map<number, C2BFuelTypeMeta>()
    fuelTypes.forEach((f) => m.set(f.fuel_type_id, f))
    return m
  }, [fuelTypes])

  const userMap = useMemo(() => {
    const m = new Map<number, C2BUserMeta>()
    users.forEach((u) => m.set(u.user_id, u))
    return m
  }, [users])

  const pumpMap = useMemo(() => {
    const m = new Map<number, C2BPumpMeta>()
    pumps.forEach((p) => m.set(p.pump_id, p))
    return m
  }, [pumps])

  const stationPumps = useMemo(() => {
    const filtered = pumps.filter((p) => p.station_id === value.stationId && p.is_active !== false)
    return filtered.length > 0 ? filtered : pumps.filter((p) => p.is_active !== false)
  }, [pumps, value.stationId])

  const baseStationShifts = useMemo(() => {
    const exactPumpShifts = shifts.filter((sh) => sh.pump_id === value.pumpId)
    const stationShifts = shifts.filter((sh) => sh.station_id === value.stationId)
    const pool = showAllStationPumpsShifts || exactPumpShifts.length === 0 ? stationShifts : exactPumpShifts
    return [...pool].sort((a, b) => {
      const aStrict = isTimeStrictlyInsideShift(txnTimeIso, a, 1) ? 0 : isTxnMatchingShiftDateOrWindow(txnTimeIso, a) ? 1 : 2
      const bStrict = isTimeStrictlyInsideShift(txnTimeIso, b, 1) ? 0 : isTxnMatchingShiftDateOrWindow(txnTimeIso, b) ? 1 : 2
      if (aStrict !== bStrict) return aStrict - bStrict
      return (b.opening_time || "").localeCompare(a.opening_time || "")
    })
  }, [shifts, value.pumpId, value.stationId, showAllStationPumpsShifts, txnTimeIso])

  const strictTimeShifts = useMemo(
    () => (txnTimeIso ? baseStationShifts.filter((s) => isTimeStrictlyInsideShift(txnTimeIso, s, 2)) : baseStationShifts),
    [baseStationShifts, txnTimeIso]
  )
  const sameDateShifts = useMemo(
    () => (txnTimeIso ? baseStationShifts.filter((s) => isTxnMatchingShiftDateOrWindow(txnTimeIso, s)) : baseStationShifts),
    [baseStationShifts, txnTimeIso]
  )
  const closedShiftCount = useMemo(
    () => baseStationShifts.filter((s) => s.is_closed || isC2BShiftHandoverLocked(s.handover_notes)).length,
    [baseStationShifts]
  )
  const openShiftCount = useMemo(
    () => baseStationShifts.filter((s) => !s.is_closed && !isC2BShiftHandoverLocked(s.handover_notes)).length,
    [baseStationShifts]
  )

  useEffect(() => {
    if (!txnTimeIso) {
      setShiftScope("all")
      return
    }
    if (strictTimeShifts.length > 0) setShiftScope("strict_time")
    else if (sameDateShifts.length > 0) setShiftScope("same_date")
    else setShiftScope("all")
  }, [txnTimeIso, value.pumpId, strictTimeShifts.length, sameDateShifts.length])

  const pumpShifts = useMemo(() => {
    let list = baseStationShifts
    if (shiftScope === "strict_time") list = strictTimeShifts
    else if (shiftScope === "same_date") list = sameDateShifts
    else if (shiftScope === "closed") list = baseStationShifts.filter((s) => s.is_closed || isC2BShiftHandoverLocked(s.handover_notes))
    else if (shiftScope === "open") list = baseStationShifts.filter((s) => !s.is_closed && !isC2BShiftHandoverLocked(s.handover_notes))
    // Keep currently selected shift visible even if user switches scope tab
    if (typeof value.shiftOption === "number" && !list.some((s) => s.pump_shift_id === value.shiftOption)) {
      const current = shifts.find((s) => s.pump_shift_id === value.shiftOption)
      if (current) return [current, ...list]
    }
    return list
  }, [baseStationShifts, shiftScope, strictTimeShifts, sameDateShifts, value.shiftOption, shifts])

  const timeMatchedShift = useMemo(
    () => findBestShiftForC2BTime(shifts, { stationId: value.stationId, pumpId: value.pumpId, txnTimeIso }),
    [shifts, value.stationId, value.pumpId, txnTimeIso]
  )

  const sortedAttendants = useMemo(() => {
    const assignedSet = new Set(
      attendantAssignments
        .filter((a) => a.station_id === value.stationId && a.is_active !== false)
        .map((a) => a.attendant_id)
    )
    return [...users].sort((a, b) => {
      const aActive = a.is_active !== false ? 0 : 1
      const bActive = b.is_active !== false ? 0 : 1
      if (aActive !== bActive) return aActive - bActive
      const aAssigned = assignedSet.has(a.user_id) ? 0 : 1
      const bAssigned = assignedSet.has(b.user_id) ? 0 : 1
      if (aAssigned !== bAssigned) return aAssigned - bAssigned
      const aRole = a.role_id === 2 ? 0 : 1
      const bRole = b.role_id === 2 ? 0 : 1
      if (aRole !== bRole) return aRole - bRole
      return a.full_name.localeCompare(b.full_name)
    })
  }, [users, attendantAssignments, value.stationId])

  const assignedSet = useMemo(
    () =>
      new Set(
        attendantAssignments
          .filter((a) => a.station_id === value.stationId && a.is_active !== false)
          .map((a) => a.attendant_id)
      ),
    [attendantAssignments, value.stationId]
  )

  const handleStationChange = (newStationId: number) => {
    const stPumps = pumps.filter((p) => p.station_id === newStationId && p.is_active !== false)
    const openStationShifts = shifts.filter((sh) => sh.station_id === newStationId && !sh.is_closed)
    const bestMatched = findBestShiftForC2BTime(shifts, { stationId: newStationId, txnTimeIso })
    const preferredPump =
      (bestMatched ? stPumps.find((p) => p.pump_id === bestMatched.pump_id) : undefined) ||
      stPumps.find((p) => openStationShifts.some((sh) => sh.pump_id === p.pump_id)) ||
      stPumps[0] ||
      pumps[0]

    const pumpId = preferredPump?.pump_id || 0
    const fuel = preferredPump?.fuel_type_id ? fuelMap.get(preferredPump.fuel_type_id) : undefined
    const bestShift = findBestShiftForC2BTime(shifts, { stationId: newStationId, pumpId, txnTimeIso })
    const stationAtt = attendantAssignments.find((a) => a.station_id === newStationId && a.is_active !== false)

    onChange({
      ...value,
      stationId: newStationId,
      pumpId,
      shiftOption: bestShift ? bestShift.pump_shift_id : "NEW_OPEN_SHIFT",
      attendantId: bestShift?.attendant_id || stationAtt?.attendant_id || value.attendantId || users[0]?.user_id || 1,
      fuelTypeId: preferredPump?.fuel_type_id ?? null,
      pricePerLiter: Number(fuel?.price_per_liter || 0) || value.pricePerLiter || 178.7,
      saleTimeIso: bestShift
        ? autoAlignSaleTimeForShiftPick(bestShift, txnTimeIso || value.saleTimeIso)
        : value.saleTimeIso || txnTimeIso || undefined,
    })
  }

  const handlePumpChange = (newPumpId: number) => {
    const pump = pumps.find((p) => p.pump_id === newPumpId)
    const fuel = pump?.fuel_type_id ? fuelMap.get(pump.fuel_type_id) : undefined
    const bestShift = findBestShiftForC2BTime(shifts, { stationId: value.stationId, pumpId: newPumpId, txnTimeIso })

    onChange({
      ...value,
      pumpId: newPumpId,
      fuelTypeId: pump?.fuel_type_id ?? value.fuelTypeId,
      pricePerLiter: Number(fuel?.price_per_liter || value.pricePerLiter || 178.7),
      shiftOption: bestShift ? bestShift.pump_shift_id : "NEW_OPEN_SHIFT",
      attendantId: bestShift?.attendant_id || value.attendantId,
      saleTimeIso: bestShift
        ? autoAlignSaleTimeForShiftPick(bestShift, txnTimeIso || value.saleTimeIso)
        : value.saleTimeIso || txnTimeIso || undefined,
    })
  }

  const handleShiftChange = (rawVal: string) => {
    if (rawVal === "NEW_OPEN_SHIFT") {
      onChange({ ...value, shiftOption: "NEW_OPEN_SHIFT" })
      return
    }
    const shiftIdNum = Number(rawVal)
    const matched = shifts.find((sh) => sh.pump_shift_id === shiftIdNum)
    const matchedPump = matched ? pumpMap.get(matched.pump_id) : undefined
    const matchedFuel = matchedPump?.fuel_type_id ? fuelMap.get(matchedPump.fuel_type_id) : undefined
    onChange({
      ...value,
      stationId: matched?.station_id || value.stationId,
      pumpId: matched?.pump_id || value.pumpId,
      fuelTypeId: matchedPump?.fuel_type_id ?? value.fuelTypeId,
      pricePerLiter: Number(matchedFuel?.price_per_liter || value.pricePerLiter || 178.7),
      shiftOption: shiftIdNum,
      attendantId: matched?.attendant_id || value.attendantId,
      saleTimeIso: matched
        ? autoAlignSaleTimeForShiftPick(matched, txnTimeIso || value.saleTimeIso)
        : value.saleTimeIso || txnTimeIso || undefined,
    })
  }

  const litersPreview = value.pricePerLiter > 0 ? amountKes / value.pricePerLiter : 0
  const selectedPump = pumps.find((p) => p.pump_id === value.pumpId)
  const selectedFuel = selectedPump?.fuel_type_id ? fuelMap.get(selectedPump.fuel_type_id) : undefined
  const selectedShift =
    typeof value.shiftOption === "number" ? shifts.find((s) => s.pump_shift_id === value.shiftOption) : null
  const isSelectedTempClosed = Boolean(selectedShift?.is_closed && isC2BShiftTempClosed(selectedShift.handover_notes))
  const isStrictInsideSelected = !selectedShift || isTimeStrictlyInsideShift(value.saleTimeIso || txnTimeIso, selectedShift, 1)
  const isPostCloseLatePayment = Boolean(
    selectedShift?.is_closed &&
      selectedShift.closing_time &&
      txnTimeIso &&
      new Date(txnTimeIso).getTime() > new Date(selectedShift.closing_time).getTime() + 60_000
  )
  const minLocalBound = selectedShift ? toNairobiDateTimeLocalValue(selectedShift.opening_time) : undefined
  const maxLocalBound = selectedShift?.closing_time ? toNairobiDateTimeLocalValue(selectedShift.closing_time) : undefined
  const callbackStName = stations.find((s) => s.station_id === defaultStationId)?.station_name
  const currentSaleTimeLocal = toNairobiDateTimeLocalValue(value.saleTimeIso || txnTimeIso)

  return (
    <div className="space-y-3.5">
      {defaultStationId && defaultStationId !== value.stationId && (
        <div className="px-3 py-2 rounded-xl bg-blue-50 border border-blue-200 text-[11px] font-semibold text-blue-800">
          Safaricom Till tagged callback as <strong>{callbackStName || `Station #${defaultStationId}`}</strong> — overriding sale station to{" "}
          <strong>{stations.find((s) => s.station_id === value.stationId)?.station_name}</strong> cleanly.
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* 1. Station */}
        <div>
          <label className="block text-[11px] font-extrabold text-slate-700 mb-1 flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5 text-blue-600" />
            1. Fuel Station
          </label>
          <select
            value={value.stationId}
            onChange={(e) => handleStationChange(Number(e.target.value))}
            className="w-full px-3 py-2.5 rounded-xl border border-indigo-200 bg-[#f8fbff] text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-blue-600"
            required
          >
            {stations.map((s) => (
              <option key={s.station_id} value={s.station_id}>
                {s.station_name}
                {s.mpesa_till_number ? ` (Till ${s.mpesa_till_number})` : ""}
              </option>
            ))}
          </select>
        </div>

        {/* 2. Pump & Fuel */}
        <div>
          <label className="block text-[11px] font-extrabold text-slate-700 mb-1 flex items-center gap-1.5">
            <Fuel className="w-3.5 h-3.5 text-emerald-600" />
            2. Pump &amp; Nozzle
          </label>
          <select
            value={value.pumpId}
            onChange={(e) => handlePumpChange(Number(e.target.value))}
            className="w-full px-3 py-2.5 rounded-xl border border-indigo-200 bg-[#f8fbff] text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-emerald-600"
            required
          >
            {stationPumps.map((p) => {
              const f = p.fuel_type_id ? fuelMap.get(p.fuel_type_id) : undefined
              const hasOpen = shifts.some((sh) => sh.pump_id === p.pump_id && !sh.is_closed)
              return (
                <option key={p.pump_id} value={p.pump_id}>
                  {p.pump_name} · {f?.fuel_name || "Fuel"} (KES {f?.price_per_liter || 0}/L){hasOpen ? " · LIVE SHIFT" : ""}
                </option>
              )
            })}
          </select>
        </div>

        {/* 3. Pump Shift (Open, Temp Closed & Closed History) */}
        <div className="sm:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
            <label className="text-[11px] font-extrabold text-slate-700 flex items-center gap-1.5">
              <Gauge className="w-3.5 h-3.5 text-amber-600" />
              3. Pump Shift (Live, Temp Reconcile &amp; Closed History)
            </label>
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: "strict_time", label: `Exact Time (${strictTimeShifts.length})` },
                  { id: "same_date", label: `Date Match (${sameDateShifts.length})` },
                  { id: "closed", label: `Closed / Recon (${closedShiftCount})` },
                  { id: "open", label: `Live (${openShiftCount})` },
                  { id: "all", label: `All (${baseStationShifts.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setShiftScope(tab.id)}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border transition ${
                    shiftScope === tab.id
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowAllStationPumpsShifts((v) => !v)}
                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border transition ${
                  showAllStationPumpsShifts
                    ? "bg-blue-600 text-white border-blue-600"
                    : "bg-white text-blue-700 border-blue-200 hover:bg-blue-50"
                }`}
              >
                {showAllStationPumpsShifts ? "All Station Pumps ✓" : "Include All Pumps"}
              </button>
            </div>
          </div>

          <select
            value={String(value.shiftOption)}
            onChange={(e) => handleShiftChange(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl border border-indigo-200 bg-[#f8fbff] text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-amber-600"
            required
          >
            {pumpShifts.map((sh) => {
              const attName = userMap.get(sh.attendant_id)?.full_name || `Staff #${sh.attendant_id}`
              const pName = showAllStationPumpsShifts ? pumpMap.get(sh.pump_id)?.pump_name : undefined
              const isMatch = isTimeStrictlyInsideShift(txnTimeIso, sh, 2)
              const lbl = formatC2BShiftOptionLabel(sh, attName, pName)
              return (
                <option key={sh.pump_shift_id} value={sh.pump_shift_id}>
                  {isMatch ? `★ STRICT TIME · ${lbl}` : lbl}
                </option>
              )
            })}
            <option value="NEW_OPEN_SHIFT">+ Auto-Open New Shift for Attendant</option>
          </select>

          {selectedShift && !isStrictInsideSelected && (
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-300 text-[10.5px]">
              <span className="font-bold text-rose-900">
                Sale timestamp is outside Shift #{selectedShift.pump_shift_id} bounds ({minLocalBound?.replace("T", " ")} →{" "}
                {maxLocalBound ? maxLocalBound.replace("T", " ") : "LIVE"} EAT). Saving is blocked until aligned.
              </span>
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...value,
                    saleTimeIso: clampSaleTimeStrictlyToShift(selectedShift, txnTimeIso || value.saleTimeIso),
                  })
                }
                className="px-2 py-0.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-[10px]"
              >
                Snap Strictly Inside Shift #{selectedShift.pump_shift_id}
              </button>
            </div>
          )}

          {selectedShift && isStrictInsideSelected && isPostCloseLatePayment && (
            <div className="mt-1.5 px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-300 text-[10.5px] font-bold text-amber-900">
              Post-Close Customer Payment: M-Pesa arrived after Shift #{selectedShift.pump_shift_id} closed. Timestamp pinned inside
              Shift #{selectedShift.pump_shift_id} — increments <strong>M-Pesa Total ONLY</strong> (meter readings &amp; total liters stay locked).
            </div>
          )}

          {selectedShift && isStrictInsideSelected && !isPostCloseLatePayment && (
            <div className="mt-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-800">
              Strict Date &amp; Time Verified inside Shift #{selectedShift.pump_shift_id} ({minLocalBound?.replace("T", " ")} →{" "}
              {maxLocalBound ? maxLocalBound.replace("T", " ") : "LIVE"} EAT)
              {selectedShift.is_closed ? " · Closed Shift: M-Pesa Total ONLY (Meters Locked)" : ""}
            </div>
          )}

          {timeMatchedShift && value.shiftOption !== timeMatchedShift.pump_shift_id && (
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-[10.5px]">
              <span className="font-bold text-amber-900">
                Matched by M-Pesa Timestamp:{" "}
                <strong>
                  Shift #{timeMatchedShift.pump_shift_id} (
                  {userMap.get(timeMatchedShift.attendant_id)?.full_name || "Attendant"} ·{" "}
                  {timeMatchedShift.is_closed
                    ? isC2BShiftTempClosed(timeMatchedShift.handover_notes)
                      ? "TEMP RECON"
                      : "CLOSED"
                    : isC2BShiftHandoverLocked(timeMatchedShift.handover_notes)
                      ? "SALES LOCKED"
                      : "LIVE"})
                </strong>
              </span>
              <button
                type="button"
                onClick={() => handleShiftChange(String(timeMatchedShift.pump_shift_id))}
                className="px-2 py-0.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-[10px]"
              >
                Use Shift #{timeMatchedShift.pump_shift_id}
              </button>
            </div>
          )}
        </div>

        {/* 4. Pump Attendant */}
        <div>
          <label className="block text-[11px] font-extrabold text-slate-700 mb-1 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-purple-600" />
            4. Attached Pump Attendant
          </label>
          <select
            value={value.attendantId}
            onChange={(e) => onChange({ ...value, attendantId: Number(e.target.value) })}
            className="w-full px-3 py-2.5 rounded-xl border border-indigo-200 bg-[#f8fbff] text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-purple-600"
            required
          >
            {sortedAttendants.map((u) => (
              <option key={u.user_id} value={u.user_id}>
                {u.full_name}
                {u.is_active === false ? " (Closed/Locked)" : assignedSet.has(u.user_id) ? " (Station Attendant)" : u.role_id === 2 ? " (Attendant)" : ""}
              </option>
            ))}
          </select>
        </div>

        {/* 5. Recorded Sale Date & Time (EAT) */}
        <div>
          <div className="flex items-center justify-between gap-1 mb-1">
            <label className="text-[11px] font-extrabold text-slate-700 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-sky-600" />
              5. Sale Date &amp; Time (EAT)
            </label>
            <div className="flex items-center gap-1">
              {txnTimeIso && (
                <button
                  type="button"
                  onClick={() => onChange({ ...value, saleTimeIso: new Date(txnTimeIso).toISOString() })}
                  className="px-1.5 py-0.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[9.5px] font-extrabold"
                  title="Stamp exact M-Pesa transaction timestamp"
                >
                  = M-Pesa Time
                </button>
              )}
              {selectedShift && (
                <button
                  type="button"
                  onClick={() =>
                    onChange({ ...value, saleTimeIso: computeSaleTimeInsideShift(selectedShift, txnTimeIso) })
                  }
                  className="px-1.5 py-0.5 rounded bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[9.5px] font-extrabold"
                  title="Place sale timestamp cleanly inside selected shift window"
                >
                  = Shift Window
                </button>
              )}
            </div>
          </div>
          <input
            type="datetime-local"
            min={minLocalBound}
            max={maxLocalBound}
            value={currentSaleTimeLocal}
            onChange={(e) => onChange({ ...value, saleTimeIso: fromNairobiDateTimeLocalValue(e.target.value) })}
            className="w-full px-3 py-2 rounded-xl border border-indigo-200 bg-[#f8fbff] text-xs font-bold font-mono text-slate-900 outline-none focus:bg-white focus:border-sky-600"
          />
        </div>
      </div>

      {/* Live Fuel & Receipt Calculation Card */}
      <div className="p-3.5 rounded-2xl bg-gradient-to-br from-emerald-50 via-white to-sky-50 border border-emerald-200/80 grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
        <div>
          <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">
            Price / Liter ({selectedFuel?.fuel_name || "Fuel"})
          </label>
          <input
            type="number"
            step="0.01"
            min="1"
            value={value.pricePerLiter || ""}
            onChange={(e) => onChange({ ...value, pricePerLiter: Math.max(0, parseFloat(e.target.value) || 0) })}
            className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-white text-xs font-black font-mono text-slate-900 outline-none focus:border-emerald-600"
          />
        </div>
        <div>
          <p className="text-[10px] font-black uppercase text-slate-500">Calculated Volume</p>
          <p className="text-base font-black font-mono text-emerald-700 mt-0.5">
            {litersPreview.toFixed(2)} Liters
          </p>
        </div>
        <div>
          <p className="text-[10px] font-black uppercase text-slate-500">DB Sale Receipt</p>
          <p className="text-sm font-black font-mono text-indigo-700 mt-0.5">
            {nextReceiptPreview} · M-PESA
          </p>
          {selectedShift?.is_closed && (
            <p className="text-[9.5px] font-bold text-amber-700">
              {isSelectedTempClosed
                ? "+ Temp-Closed Recon: M-Pesa Total ONLY (Meters Locked)"
                : "+ Closed Shift: Increments M-Pesa Total ONLY (Meters Locked)"}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

// ==================== 5. C2B CALLBACK INSPECTOR, SPLIT ALLOCATOR, CREDITOR SETTLE & SAME-SHIFT UNDO MODAL ====================

export interface RelinkShiftHint {
  shiftId: number
  stationId: number | null
  pumpId: number | null
  previousAttendantName: string | null
}

export function C2BInspectorModal({
  txn,
  candidateSales,
  stations,
  pumps,
  fuelTypes,
  lubricants = [],
  gases = [],
  shifts,
  users,
  attendantAssignments,
  creditors = [],
  nextReceiptPreview,
  relinkHint,
  onCreateSaleAndLink,
  onSplitCreateAndLink,
  onLinkToExistingSale,
  onSettleCreditor,
  onReassignSameShift,
  onUnlink,
  onClose,
}: {
  txn: EnrichedC2BTransaction | null
  candidateSales: C2BSaleMeta[]
  stations: C2BStationMeta[]
  pumps: C2BPumpMeta[]
  fuelTypes: C2BFuelTypeMeta[]
  lubricants?: C2BLubricantMeta[]
  gases?: C2BGasMeta[]
  shifts: C2BShiftMeta[]
  users: C2BUserMeta[]
  attendantAssignments: C2BAttendantAssignmentMeta[]
  creditors?: C2BCreditCustomerMeta[]
  nextReceiptPreview: string
  relinkHint?: RelinkShiftHint | null
  onCreateSaleAndLink: (txn: EnrichedC2BTransaction, payload: CreateSaleLinkPayload) => Promise<void>
  onSplitCreateAndLink: (txn: EnrichedC2BTransaction, splits: SplitAllocationInput[]) => Promise<void>
  onLinkToExistingSale: (txn: EnrichedC2BTransaction, saleId: number) => Promise<void>
  onSettleCreditor: (txn: EnrichedC2BTransaction, creditor: C2BCreditCustomerMeta) => Promise<void>
  onReassignSameShift: (
    txn: EnrichedC2BTransaction,
    updates: {
      saleId: number
      sourceTable: "sales" | "lubricant_sales" | "gas_sales"
      newAttendantId: number
      shiftId: number | null
    }[]
  ) => Promise<void>
  onUnlink: (txn: EnrichedC2BTransaction) => Promise<void>
  onClose: () => void
}) {
  const [linkMode, setLinkMode] = useState<"create_pump_sale" | "split_pumps" | "existing_sale" | "creditor_settle">(
    "create_pump_sale"
  )
  const [selectedSaleId, setSelectedSaleId] = useState<string>("")
  const [selectedCreditorId, setSelectedCreditorId] = useState<number>(0)
  const [splitRows, setSplitRows] = useState<SplitAllocationInput[]>([])
  const [reassignDraft, setReassignDraft] = useState<Record<string, number>>({})
  const [submitting, setSubmitting] = useState(false)

  const fuelMap = useMemo(() => {
    const m = new Map<number, C2BFuelTypeMeta>()
    fuelTypes.forEach((f) => m.set(f.fuel_type_id, f))
    return m
  }, [fuelTypes])

  const lubMap = useMemo(() => {
    const m = new Map<number, C2BLubricantMeta>()
    lubricants.forEach((l) => m.set(l.lubricant_id, l))
    return m
  }, [lubricants])

  const gasMap = useMemo(() => {
    const m = new Map<number, C2BGasMeta>()
    gases.forEach((g) => m.set(g.gas_id, g))
    return m
  }, [gases])

  const userMap = useMemo(() => {
    const m = new Map<number, C2BUserMeta>()
    users.forEach((u) => m.set(u.user_id, u))
    return m
  }, [users])

  const txnTimeIso = txn?.raw.transaction_time || txn?.eventIso || null

  const buildInitialPayload = useMemo((): CreateSaleLinkPayload => {
    const targetStationId =
      relinkHint?.stationId || txn?.stationId || txn?.raw.station_id || stations[0]?.station_id || 1
    const stPumps = pumps.filter((p) => p.station_id === targetStationId && p.is_active !== false)
    const timeMatched = findBestShiftForC2BTime(shifts, {
      stationId: targetStationId,
      pumpId: relinkHint?.pumpId || undefined,
      txnTimeIso,
    })
    const openShifts = shifts.filter((sh) => sh.station_id === targetStationId && !sh.is_closed)
    const defaultPump =
      (relinkHint?.pumpId ? pumps.find((p) => p.pump_id === relinkHint.pumpId) : undefined) ||
      (timeMatched ? stPumps.find((p) => p.pump_id === timeMatched.pump_id) : undefined) ||
      stPumps.find((p) => openShifts.some((sh) => sh.pump_id === p.pump_id)) ||
      stPumps[0] ||
      pumps[0]
    const pumpId = defaultPump?.pump_id || 0
    const fuel = fuelTypes.find((f) => f.fuel_type_id === defaultPump?.fuel_type_id)
    const bestShift =
      (relinkHint?.shiftId ? shifts.find((sh) => sh.pump_shift_id === relinkHint.shiftId) : undefined) ||
      findBestShiftForC2BTime(shifts, { stationId: targetStationId, pumpId, txnTimeIso })
    const stAtt = attendantAssignments.find((a) => a.station_id === targetStationId && a.is_active !== false)
    const firstLub = lubricants.find((l) => l.is_active !== false) || lubricants[0]
    const firstGas = gases.find((g) => g.is_active !== false) || gases[0]
    const defaultSaleTimeIso = bestShift
      ? clampSaleTimeStrictlyToShift(bestShift, txnTimeIso)
      : txnTimeIso || new Date().toISOString()

    return {
      category: "fuel",
      stationId: targetStationId,
      pumpId,
      shiftOption: relinkHint?.shiftId || (bestShift ? bestShift.pump_shift_id : ("NEW_OPEN_SHIFT" as const)),
      attendantId:
        bestShift?.attendant_id ||
        stAtt?.attendant_id ||
        users.find((u) => u.is_active !== false && u.role_id === 2)?.user_id ||
        users[0]?.user_id ||
        1,
      fuelTypeId: defaultPump?.fuel_type_id ?? null,
      pricePerLiter: Number(fuel?.price_per_liter || 178.7),
      lubricantId: firstLub?.lubricant_id ?? null,
      gasId: firstGas?.gas_id ?? null,
      quantity: 1,
      unitPrice: Number(firstLub?.selling_price || firstGas?.selling_price || 0),
      saleTimeIso: defaultSaleTimeIso,
    }
  }, [txn, txnTimeIso, relinkHint, stations, pumps, fuelTypes, lubricants, gases, shifts, users, attendantAssignments])

  const targetToAllocateKes = txn
    ? txn.isPartialSplit && txn.remainingKes > 0.05
      ? txn.remainingKes
      : txn.amountKes
    : 0

  const makeSplitRow = (category: C2BCategory, amtKes: number, seqIdx = 1): SplitAllocationInput => {
    const stId = buildInitialPayload.stationId
    const stPumps = pumps.filter((p) => p.station_id === stId && p.is_active !== false)
    const pool = stPumps.length > 0 ? stPumps : pumps.filter((p) => p.is_active !== false)
    const chosenPump = pool[(seqIdx - 1) % Math.max(1, pool.length)]
    const fuel = chosenPump?.fuel_type_id ? fuelMap.get(chosenPump.fuel_type_id) : undefined
    const sh = findBestShiftForC2BTime(shifts, {
      stationId: stId,
      pumpId: chosenPump?.pump_id,
      txnTimeIso,
    })
    const firstLub = lubricants.find((l) => l.is_active !== false && l.stock_quantity > 0) || lubricants[0]
    const firstGas = gases.find((g) => g.is_active !== false && g.stock_quantity > 0) || gases[0]
    const retailUnitPrice =
      category === "lubes"
        ? Number(firstLub?.selling_price || 0)
        : category === "gases"
        ? Number(firstGas?.selling_price || 0)
        : 0

    return {
      id: `split-${Date.now()}-${seqIdx}-${Math.random().toString(36).slice(2, 6)}`,
      category,
      stationId: chosenPump?.station_id || stId,
      pumpId: chosenPump?.pump_id || 0,
      shiftOption: sh ? sh.pump_shift_id : "NEW_OPEN_SHIFT",
      attendantId:
        category === "fuel"
          ? sh?.attendant_id || buildInitialPayload.attendantId
          : attendantAssignments.find((a) => a.station_id === stId && a.is_active !== false)?.attendant_id ||
            buildInitialPayload.attendantId,
      fuelTypeId: chosenPump?.fuel_type_id ?? null,
      pricePerLiter: Number(fuel?.price_per_liter || 178.7),
      lubricantId: firstLub?.lubricant_id ?? null,
      gasId: firstGas?.gas_id ?? null,
      quantity: 1,
      unitPrice: retailUnitPrice,
      amountKes: amtKes > 0 ? amtKes : retailUnitPrice,
      saleTimeIso: sh
        ? clampSaleTimeStrictlyToShift(sh, txnTimeIso)
        : txnTimeIso || buildInitialPayload.saleTimeIso,
    }
  }

  const buildDefaultSplits = useMemo((): SplitAllocationInput[] => {
    if (!txn) return []
    if (txn.isPartialSplit && txn.remainingKes > 0.05) {
      return [makeSplitRow("fuel", txn.remainingKes, 1)]
    }
    const half = Math.round((txn.amountKes / 2) * 100) / 100
    const rem = Math.round((txn.amountKes - half) * 100) / 100
    return [makeSplitRow("fuel", half, 1), makeSplitRow("fuel", rem, 2)]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [txn?.id, txn?.isPartialSplit, txn?.remainingKes, buildInitialPayload, pumps, fuelMap, lubricants, gases, shifts, attendantAssignments])

  const [formPayload, setFormPayload] = useState<CreateSaleLinkPayload>(buildInitialPayload)

  useEffect(() => {
    setFormPayload(buildInitialPayload)
    setSplitRows(buildDefaultSplits)
    setSelectedSaleId("")
    setSelectedCreditorId(
      txn?.matchedCreditor?.credit_customer_id || creditors.find((c) => c.is_active !== false)?.credit_customer_id || 0
    )
    setLinkMode(
      txn?.isPartialSplit
        ? "split_pumps"
        : txn?.matchedCreditor && !txn.isLinked
        ? "creditor_settle"
        : "create_pump_sale"
    )
    const draft: Record<string, number> = {}
    txn?.splitAllocations.forEach((sp) => {
      if (sp.attendantId) draft[`${sp.sourceTable}-${sp.saleId}`] = sp.attendantId
    })
    setReassignDraft(draft)
  }, [txn?.id, buildInitialPayload, buildDefaultSplits, creditors, txn?.matchedCreditor, txn?.isLinked, txn?.isPartialSplit, txn?.splitAllocations])

  if (!txn) return null

  const activeUsers = users
  const matchingAmountSales = candidateSales.filter(
    (s) => Math.abs(Number(s.total_amount ?? s.amount) - targetToAllocateKes) < 1 && !s.mpesa_receipt_number
  )
  const splitAllocatedSum = splitRows.reduce((sum, r) => sum + Number(r.amountKes || 0), 0)
  const splitRemaining = Math.round((targetToAllocateKes - splitAllocatedSum) * 100) / 100
  const isSplitRowValid = (r: SplitAllocationInput) => {
    if (r.amountKes <= 0 || r.attendantId <= 0 || r.stationId <= 0) return false
    if (r.category === "fuel") return r.pumpId > 0
    if (r.category === "lubes") return Boolean(r.lubricantId && r.lubricantId > 0 && (r.quantity || 1) >= 1)
    if (r.category === "gases") return Boolean(r.gasId && r.gasId > 0 && (r.quantity || 1) >= 1)
    return false
  }
  const minSplitRowsRequired = txn.isPartialSplit ? 1 : 2
  const isSplitValid =
    splitRows.length >= minSplitRowsRequired &&
    Math.abs(splitRemaining) < 0.05 &&
    splitRows.every(isSplitRowValid)

  const addSplitRow = (category: C2BCategory = "fuel") => {
    const newRow = makeSplitRow(category, Math.max(0, splitRemaining), splitRows.length + 1)
    if (category === "lubes" && newRow.unitPrice && newRow.unitPrice > 0 && splitRemaining > 0) {
      newRow.amountKes = Math.min(splitRemaining, newRow.unitPrice)
    }
    if (category === "gases" && newRow.unitPrice && newRow.unitPrice > 0 && splitRemaining > 0) {
      newRow.amountKes = Math.min(splitRemaining, newRow.unitPrice)
    }
    setSplitRows((prev) => [...prev, newRow])
  }

  const updateSplitRow = (idx: number, patch: Partial<SplitAllocationInput>) => {
    setSplitRows((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row
        const merged: SplitAllocationInput = { ...row, ...patch }

        if (patch.category !== undefined && patch.category !== row.category) {
          if (patch.category === "lubes") {
            const firstLub = lubricants.find((l) => l.is_active !== false && l.stock_quantity > 0) || lubricants[0]
            merged.lubricantId = firstLub?.lubricant_id ?? null
            merged.quantity = 1
            merged.unitPrice = Number(firstLub?.selling_price || 0)
            if (merged.unitPrice > 0) merged.amountKes = merged.unitPrice
          } else if (patch.category === "gases") {
            const firstGas = gases.find((g) => g.is_active !== false && g.stock_quantity > 0) || gases[0]
            merged.gasId = firstGas?.gas_id ?? null
            merged.quantity = 1
            merged.unitPrice = Number(firstGas?.selling_price || 0)
            if (merged.unitPrice > 0) merged.amountKes = merged.unitPrice
          } else {
            const stPumps = pumps.filter((p) => p.station_id === merged.stationId && p.is_active !== false)
            const firstPump = stPumps[0] || pumps[0]
            const f = firstPump?.fuel_type_id ? fuelMap.get(firstPump.fuel_type_id) : undefined
            merged.pumpId = firstPump?.pump_id || 0
            merged.fuelTypeId = firstPump?.fuel_type_id ?? null
            merged.pricePerLiter = Number(f?.price_per_liter || 178.7)
          }
        }

        if (merged.category === "fuel" && patch.pumpId !== undefined) {
          const pump = pumps.find((p) => p.pump_id === patch.pumpId)
          const f = pump?.fuel_type_id ? fuelMap.get(pump.fuel_type_id) : undefined
          const bestSh = findBestShiftForC2BTime(shifts, {
            stationId: merged.stationId,
            pumpId: patch.pumpId,
            txnTimeIso,
          })
          merged.fuelTypeId = pump?.fuel_type_id ?? merged.fuelTypeId
          merged.pricePerLiter = Number(f?.price_per_liter || merged.pricePerLiter || 178.7)
          merged.shiftOption = bestSh ? bestSh.pump_shift_id : "NEW_OPEN_SHIFT"
          merged.attendantId = bestSh?.attendant_id || merged.attendantId
          merged.saleTimeIso = bestSh ? clampSaleTimeStrictlyToShift(bestSh, txnTimeIso || merged.saleTimeIso) : merged.saleTimeIso
        }
        if (merged.category === "fuel" && patch.shiftOption !== undefined && typeof patch.shiftOption === "number") {
          const sh = shifts.find((s) => s.pump_shift_id === patch.shiftOption)
          if (sh) {
            merged.stationId = sh.station_id || merged.stationId
            merged.pumpId = sh.pump_id
            const shPump = pumps.find((p) => p.pump_id === sh.pump_id)
            const shFuel = shPump?.fuel_type_id ? fuelMap.get(shPump.fuel_type_id) : undefined
            merged.fuelTypeId = shPump?.fuel_type_id ?? merged.fuelTypeId
            if (shFuel?.price_per_liter) merged.pricePerLiter = Number(shFuel.price_per_liter)
            if (sh.attendant_id) merged.attendantId = sh.attendant_id
            merged.saleTimeIso = clampSaleTimeStrictlyToShift(sh, txnTimeIso || merged.saleTimeIso)
          }
        }
        if (merged.category === "lubes" && (patch.lubricantId !== undefined || patch.quantity !== undefined)) {
          const lub = merged.lubricantId ? lubMap.get(merged.lubricantId) : undefined
          const qty = Math.max(1, Number(merged.quantity || 1))
          const unitP = Number(lub?.selling_price || merged.unitPrice || 0)
          merged.unitPrice = unitP
          if (patch.amountKes === undefined && unitP > 0) {
            merged.amountKes = Number((unitP * qty).toFixed(2))
          }
        }
        if (merged.category === "gases" && (patch.gasId !== undefined || patch.quantity !== undefined)) {
          const gas = merged.gasId ? gasMap.get(merged.gasId) : undefined
          const qty = Math.max(1, Number(merged.quantity || 1))
          const unitP = Number(gas?.selling_price || merged.unitPrice || 0)
          merged.unitPrice = unitP
          if (patch.amountKes === undefined && unitP > 0) {
            merged.amountKes = Number((unitP * qty).toFixed(2))
          }
        }
        return merged
      })
    )
  }

  const handleSubmitCreateAndLink = async (e: React.FormEvent) => {
    e.preventDefault()
    const cat = formPayload.category || "fuel"
    if (!formPayload.stationId || !formPayload.attendantId) {
      toast.error("Incomplete Assignment", "Select Station and Attendant.")
      return
    }
    if (cat === "fuel" && !formPayload.pumpId) {
      toast.error("Incomplete Assignment", "Select Fuel Pump & Shift.")
      return
    }
    if (cat === "fuel") {
      const strictErr = validateStrictShiftLinkTarget(formPayload, shifts, txnTimeIso)
      if (strictErr) {
        toast.error("Strict Date/Time Shift Check", strictErr)
        return
      }
    }
    if (cat === "lubes" && !formPayload.lubricantId) {
      toast.error("Incomplete Assignment", "Select a Lubricant SKU.")
      return
    }
    if (cat === "gases" && !formPayload.gasId) {
      toast.error("Incomplete Assignment", "Select an LPG Gas product.")
      return
    }
    setSubmitting(true)
    try {
      await onCreateSaleAndLink(txn, formPayload)
      onClose()
    } catch (err) {
      toast.error("Save & Link Failed", getErrorMessage(err, "Could not create sale & link callback"))
    } finally {
      setSubmitting(false)
    }
  }

  const handleSubmitSplit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isSplitValid) {
      toast.error(
        "Check Split Allocations",
        `Fill every Fuel/Lube/Gas line cleanly so total equals ${formatCurrency(targetToAllocateKes)}.`
      )
      return
    }
    for (const row of splitRows) {
      const strictErr = validateStrictShiftLinkTarget(row, shifts, txnTimeIso)
      if (strictErr) {
        toast.error("Strict Date/Time Shift Check", strictErr)
        return
      }
    }
    setSubmitting(true)
    try {
      await onSplitCreateAndLink(txn, splitRows)
      onClose()
    } catch (err) {
      toast.error("Split Link Failed", getErrorMessage(err, "Could not create split sales"))
    } finally {
      setSubmitting(false)
    }
  }

  const handleSubmitExisting = async (e: React.FormEvent) => {
    e.preventDefault()
    const saleIdNum = Number(selectedSaleId)
    if (!saleIdNum) {
      toast.error("Select a Sale", "Choose a POS sale ticket to attach this M-Pesa callback.")
      return
    }
    setSubmitting(true)
    try {
      await onLinkToExistingSale(txn, saleIdNum)
      onClose()
    } catch (err) {
      toast.error("Link Failed", getErrorMessage(err, "Could not match callback to POS sale"))
    } finally {
      setSubmitting(false)
    }
  }

  const handleSubmitCreditorSettle = async (e: React.FormEvent) => {
    e.preventDefault()
    const targetCreditor = creditors.find((c) => c.credit_customer_id === selectedCreditorId) || txn.matchedCreditor
    if (!targetCreditor) {
      toast.error("Select Creditor", "Choose a registered credit customer account.")
      return
    }
    setSubmitting(true)
    try {
      await onSettleCreditor(txn, targetCreditor)
      onClose()
    } catch (err) {
      toast.error("Creditor Settlement Failed", getErrorMessage(err, "Could not apply M-Pesa receipt to creditor"))
    } finally {
      setSubmitting(false)
    }
  }

  const handleSubmitReassignSameShift = async () => {
    if (txn.splitAllocations.length === 0) return
    const updates = txn.splitAllocations
      .map((sp) => ({
        saleId: sp.saleId,
        sourceTable: sp.sourceTable,
        newAttendantId: reassignDraft[`${sp.sourceTable}-${sp.saleId}`] || sp.attendantId || 0,
        shiftId: sp.shiftId,
      }))
      .filter((u) => u.newAttendantId > 0)
    if (updates.length === 0) {
      toast.error("Select Attendant", "Choose a valid attendant on the record.")
      return
    }
    setSubmitting(true)
    try {
      await onReassignSameShift(txn, updates)
      onClose()
    } catch (err) {
      toast.error("Reassign Failed", getErrorMessage(err, "Could not update attendant"))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <UltraModalShell
      open
      onClose={onClose}
      maxWidth="max-w-3xl"
      gradient={
        txn.matchedCreditor && !txn.isLinked
          ? "linear-gradient(135deg, #4c1d95 0%, #6d28d9 52%, #059669 100%)"
          : txn.isLinked
          ? "linear-gradient(135deg, #065f46 0%, #059669 55%, #0284c7 100%)"
          : txn.isPartialSplit
          ? "linear-gradient(135deg, #1d4ed8 0%, #0284c7 52%, #059669 100%)"
          : "linear-gradient(135deg, #b45309 0%, #ea580c 50%, #2563eb 100%)"
      }
      icon={<Receipt className="w-5 h-5 text-white" />}
      title={`C2B Callback · ${txn.receipt}`}
      subtitle={`${txn.customerName} · ${txn.stationName}${txn.tillNumber ? ` (Till ${txn.tillNumber})` : ""}`}
      badge={
        <div className="flex flex-wrap gap-1.5">
          <span className="px-2.5 py-0.5 rounded-full bg-white/20 border border-white/30 text-[10px] font-black text-white">
            {txn.isSplitLink
              ? `SPLIT (${txn.splitAllocations.length} LINES · SHARED CODE)`
              : txn.isPartialSplit
              ? `PARTIAL SPLIT · ${formatCurrency(txn.remainingKes)} LEFT`
              : txn.creditorSettledPayment
              ? "CREDITOR SETTLED"
              : txn.isLinked
              ? "LINKED TO SALE"
              : "UNLINKED FLOAT"}
          </span>
          {txn.matchedCreditor && !txn.isLinked && (
            <span className="px-2.5 py-0.5 rounded-full bg-purple-950/60 border border-purple-200/40 text-[10px] font-black text-purple-100">
              CREDITOR ACCOUNT · WEB PENDING ONLY
            </span>
          )}
        </div>
      }
      footer={
        <>
          <span className="text-[11px] text-slate-500 flex items-center gap-1.5 font-medium">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            Web Manager C2B Console · Audit ID #{txn.id}
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                const ok = printCreditThermalReceipt(
                  buildReceiptDataFromC2B(txn, stations),
                  { autoPrint: true, widthMm: 80 }
                )
                if (!ok) toast.error("Popup Blocked", "Allow popups to print thermal receipt")
              }}
              className="rounded-xl border-emerald-300 text-emerald-800 hover:bg-emerald-50 font-bold"
            >
              <Printer className="w-3.5 h-3.5 mr-1" /> Thermal Receipt
            </Button>
            {(txn.isLinked || txn.splitAllocations.length > 0) && (
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={async () => {
                  if (!confirm(`Undo link for ${txn.receipt}? Linked Fuel, Lubes, Gas & shift records will be reversed cleanly.`)) {
                    return
                  }
                  setSubmitting(true)
                  try {
                    await onUnlink(txn)
                    onClose()
                  } finally {
                    setSubmitting(false)
                  }
                }}
                className="rounded-xl border-rose-200 text-rose-700 hover:bg-rose-50 font-bold"
              >
                <Unlink className="w-3.5 h-3.5 mr-1" /> Undo Link (Restore Stock/Shift)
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
            txn.matchedCreditor && !txn.isLinked
              ? "bg-gradient-to-r from-purple-50 to-indigo-50 border-purple-200"
              : txn.isLinked
              ? "bg-gradient-to-r from-emerald-50 to-teal-50 border-emerald-200"
              : txn.isPartialSplit
              ? "bg-gradient-to-r from-blue-50 to-cyan-50 border-blue-200"
              : "bg-gradient-to-r from-amber-50 to-orange-50 border-orange-200"
          }`}
        >
          <div>
            <p className="text-[10px] font-black uppercase text-slate-500">M-Pesa Paid Amount</p>
            <p className="text-2xl font-black font-mono text-slate-900 mt-0.5">{formatCurrency(txn.amountKes)}</p>
            {txn.isPartialSplit && (
              <p className="text-[11px] font-bold text-blue-700 mt-0.5">
                Already linked: {formatCurrency(txn.allocatedKes)} · Remaining to split:{" "}
                <strong className="font-mono">{formatCurrency(txn.remainingKes)}</strong>
              </p>
            )}
          </div>
          <div className="text-right">
            <span
              className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-black ${
                txn.isLinked
                  ? "bg-emerald-600 text-white"
                  : txn.isPartialSplit
                  ? "bg-blue-600 text-white"
                  : txn.matchedCreditor
                  ? "bg-purple-700 text-white"
                  : "bg-orange-600 text-white"
              }`}
            >
              {txn.isLinked ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Link2Off className="w-3.5 h-3.5" />}
              {txn.isLinked
                ? txn.isSplitLink
                  ? `Split (${txn.splitAllocations.length} Sales)`
                  : "Linked & Saved"
                : txn.isPartialSplit
                ? `Partial (${formatCurrency(txn.remainingKes)} Left)`
                : txn.matchedCreditor
                ? "Creditor Pending (Web)"
                : "Awaiting Link / Split"}
            </span>
            <p className="text-[10px] text-slate-500 mt-1">{txn.ageLabel}</p>
          </div>
        </div>

        {/* Matched Creditor Alert Banner */}
        {txn.matchedCreditor && !txn.isLinked && (
          <div className="p-3.5 rounded-2xl bg-purple-50 border border-purple-200 flex items-start gap-3 text-xs">
            <CreditCard className="w-5 h-5 text-purple-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-black text-purple-900">
                Matched Saved Creditor: {txn.matchedCreditor.customer_name} (Balance:{" "}
                {formatCurrency(Number(txn.matchedCreditor.outstanding_balance || 0))})
              </p>
              <p className="text-purple-700 mt-0.5">
                Hidden from mobile pump attendants — remains unlinked &amp; pending exclusively on Web App until settled to this creditor account.
              </p>
            </div>
          </div>
        )}

        {/* Conflict Undo Same-Shift Hint */}
        {!txn.isLinked && relinkHint && (
          <div className="p-3.5 rounded-2xl bg-blue-50 border border-blue-200 flex items-start gap-2.5 text-xs">
            <RefreshCw className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-black text-blue-900">
                Same-Shift Reassignment Provision Active · Shift #{relinkHint.shiftId}
              </p>
              <p className="text-blue-700 mt-0.5">
                Previously unlinked from <strong>{relinkHint.previousAttendantName || "previous attendant"}</strong>. Select the rightful Pump Attendant below — Shift #{relinkHint.shiftId} is pre-locked cleanly.
              </p>
            </div>
          </div>
        )}

        {/* Complete Traceability Table */}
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
                toast.success("Copied", "Phone / MSISDN copied to clipboard")
              }}
              className="inline-flex items-center gap-1.5 font-mono font-bold text-blue-700 hover:underline"
              title={txn.rawPhone}
            >
              {txn.phoneDisplay} <Copy className="w-3 h-3" />
            </button>
          </div>
          <div className="px-4 py-2.5 flex justify-between gap-3">
            <span className="text-slate-500">Station &amp; Till</span>
            <span className="font-bold text-slate-900">
              {txn.stationName}
              {txn.tillNumber ? ` (${txn.tillNumber})` : ""}
            </span>
          </div>
          <div className="px-4 py-2.5 flex justify-between gap-3">
            <span className="text-slate-500">Transaction Time</span>
            <span className="font-semibold text-slate-700">{txn.eventIso ? formatDateTime(txn.eventIso) : "—"}</span>
          </div>
          <div className="px-4 py-2.5 flex justify-between gap-3">
            <span className="text-slate-500">Linked Record / Receipt(s)</span>
            <span className="font-mono font-bold text-emerald-700">
              {txn.isLinked || txn.splitAllocations.length > 0
                ? txn.linkedSaleReceipt || "Linked"
                : "Not linked yet"}
            </span>
          </div>
        </div>

        {/* LINKED / PARTIAL SPLIT CONFLICT RESOLUTION PANEL (FUEL + LUBES + GASES) */}
        {txn.splitAllocations.length > 0 && (
          <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-900 to-[#0d2240] text-white space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-black flex items-center gap-1.5 text-emerald-300">
                  <AlertTriangle className="w-4 h-4 text-amber-300" />
                  Linked Allocations Sharing {txn.receipt} (Reassign Attendants Cleanly)
                </p>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  Reassign any Fuel, Lubes, or LPG Gas line to the rightful Attendant, or click &quot;Undo Link&quot; below.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              {txn.splitAllocations.map((sp) => {
                const draftKey = `${sp.sourceTable}-${sp.saleId}`
                const catLabel =
                  sp.category === "lubes" ? "LUBES" : sp.category === "gases" ? "LPG GAS" : "FUEL"
                const catCls =
                  sp.category === "lubes"
                    ? "bg-amber-500/25 text-amber-200 border-amber-400/40"
                    : sp.category === "gases"
                    ? "bg-sky-500/25 text-sky-200 border-sky-400/40"
                    : "bg-emerald-500/25 text-emerald-200 border-emerald-400/40"

                return (
                  <div
                    key={draftKey}
                    className="p-3 rounded-xl bg-white/10 border border-white/15 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`px-1.5 py-0.5 rounded border text-[9.5px] font-black ${catCls}`}>
                          {catLabel}
                        </span>
                        <span className="font-mono font-black text-emerald-300">{sp.saleIdNo}</span>
                        <span className="font-bold text-white">{sp.pumpName} · {sp.fuelName}</span>
                        <span className="text-amber-300 font-mono font-bold">{formatCurrency(sp.amountKes)}</span>
                      </div>
                      <p className="text-[10.5px] text-slate-300 mt-0.5">
                        {sp.category === "fuel"
                          ? `Locked Shift #${sp.shiftId || "—"} (${sp.isShiftClosed ? "Closed Shift" : "Live Shift"}) · ${sp.litersSold.toFixed(2)} L`
                          : `${sp.stationName} · Qty: ${sp.quantityUnits ?? 1} · Unit: ${formatCurrency(sp.pricePerLiter)}`}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={reassignDraft[draftKey] || sp.attendantId || ""}
                        onChange={(e) =>
                          setReassignDraft((prev) => ({ ...prev, [draftKey]: Number(e.target.value) }))
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-white text-slate-900 text-xs font-bold outline-none"
                      >
                        {activeUsers.map((u) => (
                          <option key={u.user_id} value={u.user_id}>
                            {u.full_name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )
              })}
            </div>

            <Button
              type="button"
              disabled={submitting}
              onClick={handleSubmitReassignSameShift}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-black text-xs shadow-md"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : <UserCheck className="w-4 h-4 mr-1.5" />}
              Save Attendant Reassignment
            </Button>
          </div>
        )}

        {/* UNLINKED / PARTIAL SPLIT MANAGER LINKING WORKSPACE */}
        {!txn.isLinked && (
          <div className="p-4 rounded-2xl bg-gradient-to-br from-white via-indigo-50/40 to-emerald-50/40 border border-indigo-200 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-emerald-600" />
                Manager Reconciliation Mode
              </p>
              <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setLinkMode("create_pump_sale")}
                  className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold transition ${
                    linkMode === "create_pump_sale" ? "bg-emerald-600 text-white shadow-sm" : "text-slate-600"
                  }`}
                >
                  Single Link
                </button>
                <button
                  type="button"
                  onClick={() => setLinkMode("split_pumps")}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-bold transition ${
                    linkMode === "split_pumps" ? "bg-blue-600 text-white shadow-sm" : "text-slate-600"
                  }`}
                >
                  <GitBranch className="w-3 h-3" /> Split Fuel / Lubes / Gas &amp; Staff
                </button>
                <button
                  type="button"
                  onClick={() => setLinkMode("existing_sale")}
                  className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold transition ${
                    linkMode === "existing_sale" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-600"
                  }`}
                >
                  Existing Ticket ({matchingAmountSales.length})
                </button>
                <button
                  type="button"
                  onClick={() => setLinkMode("creditor_settle")}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-bold transition ${
                    linkMode === "creditor_settle" ? "bg-purple-700 text-white shadow-sm" : "text-slate-600"
                  }`}
                >
                  <CreditCard className="w-3 h-3" /> Creditor Debt
                </button>
              </div>
            </div>

            {linkMode === "create_pump_sale" ? (
              <form onSubmit={handleSubmitCreateAndLink} className="space-y-3.5">
                {/* Category Switcher for Single Full Payment */}
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: "fuel", label: "Fuel Pump", icon: Fuel, cls: "bg-emerald-600" },
                      { id: "lubes", label: `Lubricant (${lubricants.length})`, icon: Droplets, cls: "bg-amber-600" },
                      { id: "gases", label: `LPG Gas (${gases.length})`, icon: Flame, cls: "bg-sky-600" },
                    ] as const
                  ).map((cat) => {
                    const CIcon = cat.icon
                    const active = (formPayload.category || "fuel") === cat.id
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setFormPayload((p) => ({ ...p, category: cat.id }))}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                          active
                            ? `${cat.cls} text-white border-transparent shadow-xs`
                            : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
                        }`}
                      >
                        <CIcon className="w-3.5 h-3.5" /> {cat.label}
                      </button>
                    )
                  })}
                </div>

                {(formPayload.category || "fuel") === "fuel" ? (
                  <StationPumpShiftAttendantPicker
                    amountKes={targetToAllocateKes}
                    defaultStationId={txn.raw.station_id}
                    txnTimeIso={txnTimeIso}
                    stations={stations}
                    pumps={pumps}
                    fuelTypes={fuelTypes}
                    shifts={shifts}
                    users={users}
                    attendantAssignments={attendantAssignments}
                    nextReceiptPreview={nextReceiptPreview}
                    value={formPayload}
                    onChange={setFormPayload}
                  />
                ) : (formPayload.category || "fuel") === "lubes" ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200">
                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-700 mb-1">Station Branch</label>
                      <select
                        value={formPayload.stationId}
                        onChange={(e) => setFormPayload({ ...formPayload, stationId: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-xl border border-amber-200 bg-white text-xs font-bold"
                      >
                        {stations.map((s) => (
                          <option key={s.station_id} value={s.station_id}>
                            {s.station_name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-700 mb-1">Lubricant Product *</label>
                      <select
                        value={formPayload.lubricantId || ""}
                        onChange={(e) => {
                          const lid = Number(e.target.value)
                          const lub = lubMap.get(lid)
                          setFormPayload({
                            ...formPayload,
                            lubricantId: lid,
                            unitPrice: Number(lub?.selling_price || 0),
                          })
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-amber-200 bg-white text-xs font-bold"
                        required
                      >
                        {lubricants.map((l) => (
                          <option key={l.lubricant_id} value={l.lubricant_id}>
                            {l.lubricant_name} · KES {l.selling_price} (Stock: {l.stock_quantity})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-700 mb-1">Quantity Sold</label>
                      <input
                        type="number"
                        min={1}
                        value={formPayload.quantity || 1}
                        onChange={(e) =>
                          setFormPayload({ ...formPayload, quantity: Math.max(1, parseInt(e.target.value, 10) || 1) })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-amber-200 bg-white text-xs font-bold font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-700 mb-1">Sold By (Attendant) *</label>
                      <select
                        value={formPayload.attendantId}
                        onChange={(e) => setFormPayload({ ...formPayload, attendantId: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-xl border border-amber-200 bg-white text-xs font-bold"
                        required
                      >
                        {activeUsers.map((u) => (
                          <option key={u.user_id} value={u.user_id}>
                            {u.full_name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-extrabold text-slate-700 mb-1">
                        Sale Date &amp; Time (EAT)
                      </label>
                      <input
                        type="datetime-local"
                        value={toNairobiDateTimeLocalValue(formPayload.saleTimeIso || txnTimeIso)}
                        onChange={(e) =>
                          setFormPayload({ ...formPayload, saleTimeIso: fromNairobiDateTimeLocalValue(e.target.value) })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-amber-200 bg-white text-xs font-bold font-mono"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-sky-50/70 border border-sky-200">
                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-700 mb-1">Station Branch</label>
                      <select
                        value={formPayload.stationId}
                        onChange={(e) => setFormPayload({ ...formPayload, stationId: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-xl border border-sky-200 bg-white text-xs font-bold"
                      >
                        {stations.map((s) => (
                          <option key={s.station_id} value={s.station_id}>
                            {s.station_name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-700 mb-1">LPG Gas Cylinder / Refill *</label>
                      <select
                        value={formPayload.gasId || ""}
                        onChange={(e) => {
                          const gid = Number(e.target.value)
                          const g = gasMap.get(gid)
                          setFormPayload({
                            ...formPayload,
                            gasId: gid,
                            unitPrice: Number(g?.selling_price || 0),
                          })
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-sky-200 bg-white text-xs font-bold"
                        required
                      >
                        {gases.map((g) => (
                          <option key={g.gas_id} value={g.gas_id}>
                            {g.gas_name} · KES {g.selling_price} (Full: {g.stock_quantity})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-700 mb-1">Quantity Sold</label>
                      <input
                        type="number"
                        min={1}
                        value={formPayload.quantity || 1}
                        onChange={(e) =>
                          setFormPayload({ ...formPayload, quantity: Math.max(1, parseInt(e.target.value, 10) || 1) })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-sky-200 bg-white text-xs font-bold font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-700 mb-1">Sold By (Attendant) *</label>
                      <select
                        value={formPayload.attendantId}
                        onChange={(e) => setFormPayload({ ...formPayload, attendantId: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-xl border border-sky-200 bg-white text-xs font-bold"
                        required
                      >
                        {activeUsers.map((u) => (
                          <option key={u.user_id} value={u.user_id}>
                            {u.full_name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-extrabold text-slate-700 mb-1">
                        Sale Date &amp; Time (EAT)
                      </label>
                      <input
                        type="datetime-local"
                        value={toNairobiDateTimeLocalValue(formPayload.saleTimeIso || txnTimeIso)}
                        onChange={(e) =>
                          setFormPayload({ ...formPayload, saleTimeIso: fromNairobiDateTimeLocalValue(e.target.value) })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-sky-200 bg-white text-xs font-bold font-mono"
                      />
                    </div>
                  </div>
                )}

                <Button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-blue-600 hover:from-emerald-700 hover:to-blue-700 text-white font-black shadow-lg"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : <Link2 className="w-4 h-4 mr-1.5" />}
                  {(formPayload.category || "fuel") === "fuel"
                    ? `Create POS Sale (${nextReceiptPreview}) & Link ${txn.receipt}`
                    : (formPayload.category || "fuel") === "lubes"
                    ? `Record Lubricant Sale (${formatCurrency(targetToAllocateKes)}) & Link ${txn.receipt}`
                    : `Record LPG Gas Sale (${formatCurrency(targetToAllocateKes)}) & Link ${txn.receipt}`}
                </Button>
              </form>
            ) : linkMode === "split_pumps" ? (
              <form onSubmit={handleSubmitSplit} className="space-y-3">
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-blue-900">
                    All split sales share M-Pesa Code <strong className="font-mono">{txn.receipt}</strong> across Fuel, Lubes, LPG Gases &amp; Attendants
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center gap-1.5 bg-white border border-blue-200 rounded-lg px-2 py-1">
                      <Clock className="w-3 h-3 text-blue-600" />
                      <input
                        type="datetime-local"
                        value={toNairobiDateTimeLocalValue(splitRows[0]?.saleTimeIso || txnTimeIso)}
                        onChange={(e) => {
                          const iso = fromNairobiDateTimeLocalValue(e.target.value)
                          setSplitRows((prev) => prev.map((r) => ({ ...r, saleTimeIso: iso })))
                        }}
                        className="text-[11px] font-mono font-bold text-slate-800 outline-none bg-transparent"
                        title="Apply recorded date & time (EAT) across all split lines"
                      />
                    </div>
                    <span
                      className={`font-mono font-black px-2.5 py-0.5 rounded-full ${
                        Math.abs(splitRemaining) < 0.05
                          ? "bg-emerald-600 text-white"
                          : "bg-amber-100 text-amber-800 border border-amber-300"
                      }`}
                    >
                      {Math.abs(splitRemaining) < 0.05
                        ? `✓ Balanced ${formatCurrency(targetToAllocateKes)}`
                        : `Remaining: ${formatCurrency(splitRemaining)}`}
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                  {splitRows.map((row, idx) => {
                    const stPumps = pumps.filter((p) => p.station_id === row.stationId && p.is_active !== false)
                    const rowPumps = stPumps.length > 0 ? stPumps : pumps.filter((p) => p.is_active !== false)
                    const pumpShifts = shifts.filter((sh) => sh.pump_id === row.pumpId || sh.station_id === row.stationId)
                    const liters = row.pricePerLiter > 0 ? row.amountKes / row.pricePerLiter : 0
                    const selectedLub = row.lubricantId ? lubMap.get(row.lubricantId) : undefined
                    const selectedGas = row.gasId ? gasMap.get(row.gasId) : undefined

                    return (
                      <div
                        key={row.id}
                        className={`p-3 rounded-2xl bg-white border space-y-2.5 shadow-2xs ${
                          row.category === "lubes"
                            ? "border-amber-200"
                            : row.category === "gases"
                            ? "border-sky-200"
                            : "border-slate-200"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-black text-slate-800 uppercase">
                              Split #{idx + 1}
                            </span>
                            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                              {(
                                [
                                  { id: "fuel", label: "Fuel", icon: Fuel, activeCls: "bg-emerald-600 text-white" },
                                  { id: "lubes", label: "Lubes", icon: Droplets, activeCls: "bg-amber-600 text-white" },
                                  { id: "gases", label: "Gas", icon: Flame, activeCls: "bg-sky-600 text-white" },
                                ] as const
                              ).map((cat) => {
                                const CIcon = cat.icon
                                const active = row.category === cat.id
                                return (
                                  <button
                                    key={cat.id}
                                    type="button"
                                    onClick={() => updateSplitRow(idx, { category: cat.id })}
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold transition ${
                                      active ? `${cat.activeCls} shadow-2xs` : "text-slate-600 hover:text-slate-900"
                                    }`}
                                  >
                                    <CIcon className="w-3 h-3" /> {cat.label}
                                  </button>
                                )
                              })}
                            </div>
                            <span className="text-[10.5px] font-mono font-bold text-blue-700">
                              {row.category === "fuel"
                                ? `${liters.toFixed(2)} L`
                                : row.category === "lubes"
                                ? `${row.quantity || 1}× ${selectedLub?.lubricant_name || "Lubricant"}`
                                : `${row.quantity || 1}× ${selectedGas?.gas_name || "LPG Gas"}`}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5">
                            {Math.abs(splitRemaining) >= 0.05 && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateSplitRow(idx, {
                                    amountKes: Math.max(0, Math.round((row.amountKes + splitRemaining) * 100) / 100),
                                  })
                                }
                                className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-200"
                              >
                                Fill Remainder
                              </button>
                            )}
                            {splitRows.length > minSplitRowsRequired && (
                              <button
                                type="button"
                                onClick={() => setSplitRows((prev) => prev.filter((_, i) => i !== idx))}
                                className="p-1 rounded-lg text-rose-600 hover:bg-rose-50"
                                title="Remove Split"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {row.category === "fuel" ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Pump &amp; Fuel</label>
                              <select
                                value={row.pumpId}
                                onChange={(e) => updateSplitRow(idx, { pumpId: Number(e.target.value) })}
                                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-[#f8fbff] text-xs font-bold outline-none"
                              >
                                {rowPumps.map((p) => {
                                  const f = p.fuel_type_id ? fuelMap.get(p.fuel_type_id) : undefined
                                  return (
                                    <option key={p.pump_id} value={p.pump_id}>
                                      {p.pump_name} · {f?.fuel_name || "Fuel"}
                                    </option>
                                  )
                                })}
                              </select>
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Shift</label>
                              <select
                                value={String(row.shiftOption)}
                                onChange={(e) =>
                                  updateSplitRow(idx, {
                                    shiftOption: e.target.value === "NEW_OPEN_SHIFT" ? "NEW_OPEN_SHIFT" : Number(e.target.value),
                                  })
                                }
                                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-[#f8fbff] text-xs font-bold outline-none"
                              >
                                {pumpShifts.slice(0, 40).map((sh) => {
                                  const attN = userMap.get(sh.attendant_id)?.full_name || `#${sh.attendant_id}`
                                  return (
                                    <option key={sh.pump_shift_id} value={sh.pump_shift_id}>
                                      {formatC2BShiftOptionLabel(sh, attN)}
                                    </option>
                                  )
                                })}
                                <option value="NEW_OPEN_SHIFT">+ Auto-Open Shift</option>
                              </select>
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Pump Attendant</label>
                              <select
                                value={row.attendantId}
                                onChange={(e) => updateSplitRow(idx, { attendantId: Number(e.target.value) })}
                                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-[#f8fbff] text-xs font-bold outline-none"
                              >
                                {activeUsers.map((u) => (
                                  <option key={u.user_id} value={u.user_id}>
                                    {u.full_name}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Split Amount (KES)</label>
                              <input
                                type="number"
                                min="1"
                                step="0.01"
                                value={row.amountKes || ""}
                                onChange={(e) => updateSplitRow(idx, { amountKes: Math.max(0, parseFloat(e.target.value) || 0) })}
                                onWheel={(e) => e.currentTarget.blur()}
                                className="w-full px-2.5 py-2 rounded-lg border border-blue-300 bg-white font-mono text-xs font-black text-slate-900 outline-none"
                                required
                              />
                            </div>
                          </div>
                        ) : row.category === "lubes" ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                            <div>
                              <label className="block text-[10px] font-bold text-amber-700 mb-0.5">Lubricant Item</label>
                              <select
                                value={row.lubricantId || ""}
                                onChange={(e) => updateSplitRow(idx, { lubricantId: Number(e.target.value) })}
                                className="w-full px-2.5 py-2 rounded-lg border border-amber-200 bg-amber-50/40 text-xs font-bold outline-none"
                              >
                                {lubricants.map((l) => (
                                  <option key={l.lubricant_id} value={l.lubricant_id}>
                                    {l.lubricant_name} · KES {l.selling_price} ({l.stock_quantity} left)
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-amber-700 mb-0.5">Qty &amp; Station</label>
                              <div className="flex gap-1.5">
                                <input
                                  type="number"
                                  min={1}
                                  value={row.quantity || 1}
                                  onChange={(e) =>
                                    updateSplitRow(idx, { quantity: Math.max(1, parseInt(e.target.value, 10) || 1) })
                                  }
                                  className="w-16 px-2 py-2 rounded-lg border border-amber-200 bg-white font-mono text-xs font-bold outline-none"
                                />
                                <select
                                  value={row.stationId}
                                  onChange={(e) => updateSplitRow(idx, { stationId: Number(e.target.value) })}
                                  className="flex-1 min-w-0 px-2 py-2 rounded-lg border border-amber-200 bg-white text-xs font-bold outline-none"
                                >
                                  {stations.map((s) => (
                                    <option key={s.station_id} value={s.station_id}>
                                      {s.station_name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-amber-700 mb-0.5">Attendant</label>
                              <select
                                value={row.attendantId}
                                onChange={(e) => updateSplitRow(idx, { attendantId: Number(e.target.value) })}
                                className="w-full px-2.5 py-2 rounded-lg border border-amber-200 bg-white text-xs font-bold outline-none"
                              >
                                {activeUsers.map((u) => (
                                  <option key={u.user_id} value={u.user_id}>
                                    {u.full_name}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-amber-700 mb-0.5">Lubes Amount (KES)</label>
                              <input
                                type="number"
                                min="1"
                                step="0.01"
                                value={row.amountKes || ""}
                                onChange={(e) => updateSplitRow(idx, { amountKes: Math.max(0, parseFloat(e.target.value) || 0) })}
                                onWheel={(e) => e.currentTarget.blur()}
                                className="w-full px-2.5 py-2 rounded-lg border border-amber-300 bg-white font-mono text-xs font-black text-slate-900 outline-none"
                                required
                              />
                            </div>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                            <div>
                              <label className="block text-[10px] font-bold text-sky-700 mb-0.5">LPG Gas Cylinder / Refill</label>
                              <select
                                value={row.gasId || ""}
                                onChange={(e) => updateSplitRow(idx, { gasId: Number(e.target.value) })}
                                className="w-full px-2.5 py-2 rounded-lg border border-sky-200 bg-sky-50/40 text-xs font-bold outline-none"
                              >
                                {gases.map((g) => (
                                  <option key={g.gas_id} value={g.gas_id}>
                                    {g.gas_name} · KES {g.selling_price} ({g.stock_quantity} left)
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-sky-700 mb-0.5">Qty &amp; Station</label>
                              <div className="flex gap-1.5">
                                <input
                                  type="number"
                                  min={1}
                                  value={row.quantity || 1}
                                  onChange={(e) =>
                                    updateSplitRow(idx, { quantity: Math.max(1, parseInt(e.target.value, 10) || 1) })
                                  }
                                  className="w-16 px-2 py-2 rounded-lg border border-sky-200 bg-white font-mono text-xs font-bold outline-none"
                                />
                                <select
                                  value={row.stationId}
                                  onChange={(e) => updateSplitRow(idx, { stationId: Number(e.target.value) })}
                                  className="flex-1 min-w-0 px-2 py-2 rounded-lg border border-sky-200 bg-white text-xs font-bold outline-none"
                                >
                                  {stations.map((s) => (
                                    <option key={s.station_id} value={s.station_id}>
                                      {s.station_name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-sky-700 mb-0.5">Attendant</label>
                              <select
                                value={row.attendantId}
                                onChange={(e) => updateSplitRow(idx, { attendantId: Number(e.target.value) })}
                                className="w-full px-2.5 py-2 rounded-lg border border-sky-200 bg-white text-xs font-bold outline-none"
                              >
                                {activeUsers.map((u) => (
                                  <option key={u.user_id} value={u.user_id}>
                                    {u.full_name}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-sky-700 mb-0.5">LPG Gas Amount (KES)</label>
                              <input
                                type="number"
                                min="1"
                                step="0.01"
                                value={row.amountKes || ""}
                                onChange={(e) => updateSplitRow(idx, { amountKes: Math.max(0, parseFloat(e.target.value) || 0) })}
                                onWheel={(e) => e.currentTarget.blur()}
                                className="w-full px-2.5 py-2 rounded-lg border border-sky-300 bg-white font-mono text-xs font-black text-slate-900 outline-none"
                                required
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => addSplitRow("fuel")}
                    className="rounded-xl text-xs font-bold border-emerald-200 text-emerald-700"
                  >
                    <Plus className="w-3.5 h-3.5 mr-1" /> Fuel
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => addSplitRow("lubes")}
                    className="rounded-xl text-xs font-bold border-amber-200 text-amber-700"
                  >
                    <Plus className="w-3.5 h-3.5 mr-1" /> Lubes
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => addSplitRow("gases")}
                    className="rounded-xl text-xs font-bold border-sky-200 text-sky-700"
                  >
                    <Plus className="w-3.5 h-3.5 mr-1" /> Gas
                  </Button>
                  <Button
                    type="submit"
                    disabled={submitting || !isSplitValid}
                    className="flex-1 min-w-[210px] py-2.5 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-emerald-600 text-white font-black text-xs shadow-lg disabled:opacity-50"
                  >
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : <GitBranch className="w-4 h-4 mr-1.5" />}
                    Save {splitRows.length} Split Line{splitRows.length > 1 ? "s" : ""} Sharing {txn.receipt} (
                    {formatCurrency(targetToAllocateKes)})
                  </Button>
                </div>
              </form>
            ) : linkMode === "creditor_settle" ? (
              <form onSubmit={handleSubmitCreditorSettle} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Select Registered Creditor Account to Apply {formatCurrency(txn.amountKes)}
                  </label>
                  <select
                    value={selectedCreditorId}
                    onChange={(e) => setSelectedCreditorId(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-purple-200 bg-white text-xs font-bold outline-none focus:border-purple-600"
                    required
                  >
                    <option value={0}>-- Choose Creditor Account --</option>
                    {creditors
                      .filter((c) => c.is_active !== false)
                      .map((c) => (
                        <option key={c.credit_customer_id} value={c.credit_customer_id}>
                          {c.customer_name} {c.phone ? `(${c.phone})` : ""} · Balance:{" "}
                          {formatCurrency(Number(c.outstanding_balance || 0))}
                        </option>
                      ))}
                  </select>
                </div>
                <Button
                  type="submit"
                  disabled={submitting || !selectedCreditorId}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-purple-700 to-indigo-700 text-white font-black text-xs shadow-lg"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : <CreditCard className="w-4 h-4 mr-1.5" />}
                  Settle Creditor Balance ({formatCurrency(txn.amountKes)}) &amp; Link {txn.receipt}
                </Button>
              </form>
            ) : (
              <form onSubmit={handleSubmitExisting} className="space-y-3">
                <select
                  value={selectedSaleId}
                  onChange={(e) => setSelectedSaleId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold outline-none focus:border-indigo-500"
                  required
                >
                  <option value="">Select existing POS sale receipt to attach...</option>
                  {candidateSales.slice(0, 80).map((s) => (
                    <option key={s.sale_id} value={s.sale_id}>
                      {s.sale_id_no} · {formatCurrency(Number(s.total_amount ?? s.amount))} ·{" "}
                      {Number(s.liters_sold || 0).toFixed(1)}L ({formatDateTime(s.created_at)})
                    </option>
                  ))}
                </select>
                <Button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : <Link2 className="w-4 h-4 mr-1.5" />}
                  Attach Callback to Existing Ticket
                </Button>
              </form>
            )}
          </div>
        )}
      </div>
    </UltraModalShell>
  )
}

// ==================== 6. MANAGER BULK LINK MODAL (STATION · PUMP · ATTENDANT) ====================

export function C2BBulkLinkModal({
  txns,
  stations,
  pumps,
  fuelTypes,
  shifts,
  users,
  attendantAssignments,
  nextReceiptPreview,
  onBulkCreateAndLink,
  onClose,
}: {
  txns: EnrichedC2BTransaction[]
  stations: C2BStationMeta[]
  pumps: C2BPumpMeta[]
  fuelTypes: C2BFuelTypeMeta[]
  shifts: C2BShiftMeta[]
  users: C2BUserMeta[]
  attendantAssignments: C2BAttendantAssignmentMeta[]
  nextReceiptPreview: string
  onBulkCreateAndLink: (txns: EnrichedC2BTransaction[], payload: CreateSaleLinkPayload) => Promise<void>
  onClose: () => void
}) {
  const bulkTxnTimeIso = txns[0]?.raw.transaction_time || txns[0]?.eventIso || null
  const firstStation = txns[0]?.stationId || txns[0]?.raw.station_id || stations[0]?.station_id || 1
  const openShifts = shifts.filter((s) => s.station_id === firstStation && !s.is_closed)
  const stPumps = pumps.filter((p) => p.station_id === firstStation && p.is_active !== false)
  const bestBulkShift = findBestShiftForC2BTime(shifts, {
    stationId: firstStation,
    txnTimeIso: bulkTxnTimeIso,
  })
  const defaultPump =
    (bestBulkShift ? stPumps.find((p) => p.pump_id === bestBulkShift.pump_id) : undefined) ||
    stPumps.find((p) => openShifts.some((sh) => sh.pump_id === p.pump_id)) ||
    stPumps[0] ||
    pumps[0]
  const defaultFuel = fuelTypes.find((f) => f.fuel_type_id === defaultPump?.fuel_type_id)
  const bestShift =
    findBestShiftForC2BTime(shifts, {
      stationId: firstStation,
      pumpId: defaultPump?.pump_id,
      txnTimeIso: bulkTxnTimeIso,
    }) || bestBulkShift

  const [payload, setPayload] = useState<CreateSaleLinkPayload>({
    stationId: firstStation,
    pumpId: defaultPump?.pump_id || 0,
    shiftOption: bestShift ? bestShift.pump_shift_id : "NEW_OPEN_SHIFT",
    attendantId:
      bestShift?.attendant_id ||
      attendantAssignments.find((a) => a.station_id === firstStation)?.attendant_id ||
      users[0]?.user_id ||
      1,
    fuelTypeId: defaultPump?.fuel_type_id ?? null,
    pricePerLiter: Number(defaultFuel?.price_per_liter || 178.7),
    saleTimeIso: bestShift
      ? clampSaleTimeStrictlyToShift(bestShift, bulkTxnTimeIso)
      : bulkTxnTimeIso || new Date().toISOString(),
  })
  const [submitting, setSubmitting] = useState(false)

  if (txns.length === 0) return null

  const totalKes = txns.reduce((s, t) => s + t.amountKes, 0)

  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const strictErr = validateStrictShiftLinkTarget(payload, shifts, bulkTxnTimeIso)
    if (strictErr) {
      toast.error("Strict Date/Time Shift Check", strictErr)
      return
    }
    setSubmitting(true)
    try {
      await onBulkCreateAndLink(txns, payload)
      onClose()
    } catch (err) {
      toast.error("Bulk Link Error", getErrorMessage(err, "Failed to batch-link callbacks"))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <UltraModalShell
      open
      onClose={onClose}
      maxWidth="max-w-2xl"
      gradient="linear-gradient(135deg, #059669 0%, #2563eb 55%, #7c3aed 100%)"
      icon={<Link2 className="w-5 h-5 text-white" />}
      title={`Bulk Reconcile & Save ${txns.length} C2B Callbacks`}
      subtitle={`Total Batch Value: ${formatCurrency(totalKes)} · Creates individual POS sale rows linked to Pump & Attendant`}
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/20 border border-white/30 text-[10px] font-black text-white">
          APK BATCH FLOW
        </span>
      }
      footer={
        <>
          <span className="text-[11px] text-slate-500 font-medium">
            {txns.length} callbacks will get sequential POS receipts starting {nextReceiptPreview}
          </span>
          <Button type="button" variant="outline" onClick={onClose} className="rounded-xl">
            Cancel
          </Button>
        </>
      }
    >
      <form onSubmit={handleBulkSubmit} className="p-5 sm:p-6 space-y-4">
        <div className="p-3.5 rounded-2xl bg-gradient-to-r from-indigo-50 to-emerald-50 border border-indigo-200 flex items-center justify-between text-xs">
          <span className="font-bold text-slate-700">Selected Unlinked Callbacks ({txns.length})</span>
          <span className="text-base font-black font-mono text-emerald-700">{formatCurrency(totalKes)}</span>
        </div>

        <StationPumpShiftAttendantPicker
          amountKes={totalKes}
          defaultStationId={txns[0]?.raw.station_id || null}
          txnTimeIso={bulkTxnTimeIso}
          stations={stations}
          pumps={pumps}
          fuelTypes={fuelTypes}
          shifts={shifts}
          users={users}
          attendantAssignments={attendantAssignments}
          nextReceiptPreview={nextReceiptPreview}
          value={payload}
          onChange={setPayload}
        />

        <Button
          type="submit"
          disabled={submitting}
          className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-600 text-white font-black shadow-lg"
        >
          {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : <CheckCircle2 className="w-4 h-4 mr-1.5" />}
          Save {txns.length} POS Sales &amp; Mark All Linked ({formatCurrency(totalKes)})
        </Button>
      </form>
    </UltraModalShell>
  )
}
