"use client"

import React, { useEffect, useMemo, useState } from "react"
import {
  Activity,
  Award,
  Building2,
  Calendar,
  CheckCircle2,
  Copy,
  Fuel,
  Gauge,
  Link2,
  Link2Off,
  Loader2,
  Receipt,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Unlink,
  UserCheck,
  Users,
} from "lucide-react"
import { UltraModalShell } from "@/components/ui/ultra-modal-shell"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { formatCurrency, formatDateTime, getErrorMessage } from "@/lib/utils"
import type {
  AttendantC2BRollup,
  C2BAttendantAssignmentMeta,
  C2BFuelTypeMeta,
  C2BPumpMeta,
  C2BSaleMeta,
  C2BShiftMeta,
  C2BStationMeta,
  C2BUserMeta,
  CreateSaleLinkPayload,
  DailyC2BFlowPoint,
  EnrichedC2BTransaction,
  StationTillRollup,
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

function StationPumpShiftAttendantPicker({
  amountKes,
  defaultStationId,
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

  const stationPumps = useMemo(() => {
    const filtered = pumps.filter((p) => p.station_id === value.stationId && p.is_active !== false)
    return filtered.length > 0 ? filtered : pumps.filter((p) => p.is_active !== false)
  }, [pumps, value.stationId])

  const pumpShifts = useMemo(() => {
    const exactPumpShifts = shifts.filter((sh) => sh.pump_id === value.pumpId)
    const stationShifts = shifts.filter((sh) => sh.station_id === value.stationId)
    const combined = exactPumpShifts.length > 0 ? exactPumpShifts : stationShifts
    return [...combined].sort((a, b) => {
      if (a.is_closed !== b.is_closed) return a.is_closed ? 1 : -1
      return (b.opening_time || "").localeCompare(a.opening_time || "")
    })
  }, [shifts, value.pumpId, value.stationId])

  const sortedAttendants = useMemo(() => {
    const assignedSet = new Set(
      attendantAssignments
        .filter((a) => a.station_id === value.stationId && a.is_active !== false)
        .map((a) => a.attendant_id)
    )
    const list = users.filter((u) => u.is_active !== false)
    return [...list].sort((a, b) => {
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
    const preferredPump =
      stPumps.find((p) => openStationShifts.some((sh) => sh.pump_id === p.pump_id)) ||
      stPumps[0] ||
      pumps[0]

    const pumpId = preferredPump?.pump_id || 0
    const fuel = preferredPump?.fuel_type_id ? fuelMap.get(preferredPump.fuel_type_id) : undefined
    const candidateShifts = shifts
      .filter((sh) => sh.pump_id === pumpId || sh.station_id === newStationId)
      .sort((a, b) => (a.is_closed === b.is_closed ? 0 : a.is_closed ? 1 : -1))
    const bestShift = candidateShifts[0]
    const stationAtt = attendantAssignments.find((a) => a.station_id === newStationId && a.is_active !== false)

    onChange({
      stationId: newStationId,
      pumpId,
      shiftOption: bestShift ? bestShift.pump_shift_id : "NEW_OPEN_SHIFT",
      attendantId: bestShift?.attendant_id || stationAtt?.attendant_id || value.attendantId || users[0]?.user_id || 1,
      fuelTypeId: preferredPump?.fuel_type_id ?? null,
      pricePerLiter: Number(fuel?.price_per_liter || 0) || value.pricePerLiter || 178.7,
    })
  }

  const handlePumpChange = (newPumpId: number) => {
    const pump = pumps.find((p) => p.pump_id === newPumpId)
    const fuel = pump?.fuel_type_id ? fuelMap.get(pump.fuel_type_id) : undefined
    const candidateShifts = shifts
      .filter((sh) => sh.pump_id === newPumpId || sh.station_id === value.stationId)
      .sort((a, b) => (a.is_closed === b.is_closed ? 0 : a.is_closed ? 1 : -1))
    const bestShift = candidateShifts.find((sh) => sh.pump_id === newPumpId) || candidateShifts[0]

    onChange({
      ...value,
      pumpId: newPumpId,
      fuelTypeId: pump?.fuel_type_id ?? value.fuelTypeId,
      pricePerLiter: Number(fuel?.price_per_liter || value.pricePerLiter || 178.7),
      shiftOption: bestShift ? bestShift.pump_shift_id : "NEW_OPEN_SHIFT",
      attendantId: bestShift?.attendant_id || value.attendantId,
    })
  }

  const handleShiftChange = (rawVal: string) => {
    if (rawVal === "NEW_OPEN_SHIFT") {
      onChange({ ...value, shiftOption: "NEW_OPEN_SHIFT" })
      return
    }
    const shiftIdNum = Number(rawVal)
    const matched = shifts.find((sh) => sh.pump_shift_id === shiftIdNum)
    onChange({
      ...value,
      shiftOption: shiftIdNum,
      attendantId: matched?.attendant_id || value.attendantId,
    })
  }

  const litersPreview = value.pricePerLiter > 0 ? amountKes / value.pricePerLiter : 0
  const selectedPump = pumps.find((p) => p.pump_id === value.pumpId)
  const selectedFuel = selectedPump?.fuel_type_id ? fuelMap.get(selectedPump.fuel_type_id) : undefined
  const selectedShift =
    typeof value.shiftOption === "number" ? shifts.find((s) => s.pump_shift_id === value.shiftOption) : null
  const callbackStName = stations.find((s) => s.station_id === defaultStationId)?.station_name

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

        {/* 3. Pump Shift */}
        <div>
          <label className="block text-[11px] font-extrabold text-slate-700 mb-1 flex items-center gap-1.5">
            <Gauge className="w-3.5 h-3.5 text-amber-600" />
            3. Pump Shift
          </label>
          <select
            value={String(value.shiftOption)}
            onChange={(e) => handleShiftChange(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl border border-indigo-200 bg-[#f8fbff] text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-amber-600"
            required
          >
            {pumpShifts.map((sh) => {
              const attName = userMap.get(sh.attendant_id)?.full_name || `Staff #${sh.attendant_id}`
              const dtLabel = sh.opening_time ? new Date(sh.opening_time).toLocaleDateString("en-KE", { month: "short", day: "numeric" }) : ""
              return (
                <option key={sh.pump_shift_id} value={sh.pump_shift_id}>
                  {!sh.is_closed ? "[LIVE OPEN]" : "[CLOSED]"} Shift #{sh.pump_shift_id} · {attName} ({dtLabel})
                </option>
              )
            })}
            <option value="NEW_OPEN_SHIFT">+ Auto-Open New Shift for Attendant</option>
          </select>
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
                {assignedSet.has(u.user_id) ? " (Station Attendant)" : u.role_id === 2 ? " (Attendant)" : ""}
              </option>
            ))}
          </select>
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
            <p className="text-[9.5px] font-bold text-amber-700">+ Updates closed shift M-Pesa total</p>
          )}
        </div>
      </div>
    </div>
  )
}

// ==================== 5. C2B CALLBACK INSPECTOR & APK-EXACT LINK MODAL ====================

export function C2BInspectorModal({
  txn,
  candidateSales,
  stations,
  pumps,
  fuelTypes,
  shifts,
  users,
  attendantAssignments,
  nextReceiptPreview,
  onCreateSaleAndLink,
  onLinkToExistingSale,
  onUnlink,
  onClose,
}: {
  txn: EnrichedC2BTransaction | null
  candidateSales: C2BSaleMeta[]
  stations: C2BStationMeta[]
  pumps: C2BPumpMeta[]
  fuelTypes: C2BFuelTypeMeta[]
  shifts: C2BShiftMeta[]
  users: C2BUserMeta[]
  attendantAssignments: C2BAttendantAssignmentMeta[]
  nextReceiptPreview: string
  onCreateSaleAndLink: (txn: EnrichedC2BTransaction, payload: CreateSaleLinkPayload) => Promise<void>
  onLinkToExistingSale: (txn: EnrichedC2BTransaction, saleId: number) => Promise<void>
  onUnlink: (txn: EnrichedC2BTransaction) => Promise<void>
  onClose: () => void
}) {
  const [linkMode, setLinkMode] = useState<"create_pump_sale" | "existing_sale">("create_pump_sale")
  const [selectedSaleId, setSelectedSaleId] = useState<string>("")
  const [submitting, setSubmitting] = useState(false)

  const buildInitialPayload = useMemo(() => {
    const targetStationId =
      txn?.stationId || txn?.raw.station_id || stations[0]?.station_id || 1
    const stPumps = pumps.filter((p) => p.station_id === targetStationId && p.is_active !== false)
    const openShifts = shifts.filter((sh) => sh.station_id === targetStationId && !sh.is_closed)
    const defaultPump =
      stPumps.find((p) => openShifts.some((sh) => sh.pump_id === p.pump_id)) ||
      stPumps[0] ||
      pumps[0]
    const pumpId = defaultPump?.pump_id || 0
    const fuel = fuelTypes.find((f) => f.fuel_type_id === defaultPump?.fuel_type_id)
    const candidateShifts = shifts
      .filter((sh) => sh.pump_id === pumpId || sh.station_id === targetStationId)
      .sort((a, b) => (a.is_closed === b.is_closed ? 0 : a.is_closed ? 1 : -1))
    const bestShift = candidateShifts[0]
    const stAtt = attendantAssignments.find((a) => a.station_id === targetStationId && a.is_active !== false)

    return {
      stationId: targetStationId,
      pumpId,
      shiftOption: bestShift ? bestShift.pump_shift_id : ("NEW_OPEN_SHIFT" as const),
      attendantId:
        bestShift?.attendant_id ||
        stAtt?.attendant_id ||
        users.find((u) => u.is_active !== false && u.role_id === 2)?.user_id ||
        users[0]?.user_id ||
        1,
      fuelTypeId: defaultPump?.fuel_type_id ?? null,
      pricePerLiter: Number(fuel?.price_per_liter || 178.7),
    }
  }, [txn, stations, pumps, fuelTypes, shifts, users, attendantAssignments])

  const [formPayload, setFormPayload] = useState<CreateSaleLinkPayload>(buildInitialPayload)

  useEffect(() => {
    setFormPayload(buildInitialPayload)
    setSelectedSaleId("")
    setLinkMode("create_pump_sale")
  }, [txn?.id, buildInitialPayload])

  if (!txn) return null

  const matchingAmountSales = candidateSales.filter(
    (s) => Math.abs(Number(s.total_amount ?? s.amount) - txn.amountKes) < 1 && !s.mpesa_receipt_number
  )

  const handleSubmitCreateAndLink = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formPayload.stationId || !formPayload.pumpId || !formPayload.attendantId) {
      toast.error("Incomplete Assignment", "Select Station, Pump, Shift, and Pump Attendant.")
      return
    }
    setSubmitting(true)
    try {
      await onCreateSaleAndLink(txn, formPayload)
      onClose()
    } catch (err) {
      toast.error("Save & Link Failed", getErrorMessage(err, "Could not create POS sale & link callback"))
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

  return (
    <UltraModalShell
      open
      onClose={onClose}
      maxWidth="max-w-2xl"
      gradient={
        txn.isLinked
          ? "linear-gradient(135deg, #065f46 0%, #059669 55%, #0284c7 100%)"
          : "linear-gradient(135deg, #b45309 0%, #ea580c 50%, #2563eb 100%)"
      }
      icon={<Receipt className="w-5 h-5 text-white" />}
      title={`C2B Callback · ${txn.receipt}`}
      subtitle={`${txn.customerName} · ${txn.stationName}${txn.tillNumber ? ` (Till ${txn.tillNumber})` : ""}`}
      badge={
        <span className="px-2.5 py-0.5 rounded-full bg-white/20 border border-white/30 text-[10px] font-black text-white">
          {txn.isLinked ? "LINKED TO PUMP & SALE" : "UNLINKED FLOAT"}
        </span>
      }
      footer={
        <>
          <span className="text-[11px] text-slate-500 flex items-center gap-1.5 font-medium">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            Safaricom Daraja C2B Callback Audit (#{txn.id})
          </span>
          <div className="flex items-center gap-2">
            {txn.isLinked && (
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={async () => {
                  setSubmitting(true)
                  try {
                    await onUnlink(txn)
                    onClose()
                  } finally {
                    setSubmitting(false)
                  }
                }}
                className="rounded-xl border-rose-200 text-rose-700 hover:bg-rose-50"
              >
                <Unlink className="w-3.5 h-3.5 mr-1" /> Unlink &amp; Re-Assign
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
            txn.isLinked
              ? "bg-gradient-to-r from-emerald-50 to-teal-50 border-emerald-200"
              : "bg-gradient-to-r from-amber-50 to-orange-50 border-orange-200"
          }`}
        >
          <div>
            <p className="text-[10px] font-black uppercase text-slate-500">M-Pesa Paid Amount</p>
            <p className="text-2xl font-black font-mono text-slate-900 mt-0.5">
              {formatCurrency(txn.amountKes)}
            </p>
          </div>
          <div className="text-right">
            <span
              className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-black ${
                txn.isLinked ? "bg-emerald-600 text-white" : "bg-orange-600 text-white"
              }`}
            >
              {txn.isLinked ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Link2Off className="w-3.5 h-3.5" />}
              {txn.isLinked ? "Linked & Saved" : "Awaiting Pump Link"}
            </span>
            <p className="text-[10px] text-slate-500 mt-1">{txn.ageLabel}</p>
          </div>
        </div>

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
              {txn.callbackStationName ? ` · Callback Till: ${txn.callbackStationName}` : ""}
            </span>
          </div>
          <div className="px-4 py-2.5 flex justify-between gap-3">
            <span className="text-slate-500">Pump, Fuel &amp; Shift</span>
            <span className="font-bold text-slate-800">
              {txn.pumpName
                ? `${txn.pumpName}${txn.fuelName ? ` · ${txn.fuelName}` : ""}${
                    txn.litersSold ? ` · ${Number(txn.litersSold).toFixed(2)} L` : ""
                  }${txn.shiftId ? ` (Shift #${txn.shiftId})` : ""}`
                : "Not assigned yet"}
            </span>
          </div>
          <div className="px-4 py-2.5 flex justify-between gap-3">
            <span className="text-slate-500">Attached Pump Attendant</span>
            <span className="font-bold text-purple-700">
              {txn.attendantName || (txn.isLinked ? "APK Attendant" : "Not assigned yet")}
            </span>
          </div>
          <div className="px-4 py-2.5 flex justify-between gap-3">
            <span className="text-slate-500">Transaction Time</span>
            <span className="font-semibold text-slate-700">
              {txn.eventIso ? formatDateTime(txn.eventIso) : "—"}
            </span>
          </div>
          <div className="px-4 py-2.5 flex justify-between gap-3">
            <span className="text-slate-500">Linked POS Sale Ticket</span>
            <span className="font-mono font-bold text-emerald-700">
              {txn.isLinked ? txn.linkedSaleReceipt || "Linked" : "Not linked yet"}
            </span>
          </div>
        </div>

        {/* Manager Linking Section when Unlinked */}
        {!txn.isLinked && (
          <div className="p-4 rounded-2xl bg-gradient-to-br from-white via-indigo-50/40 to-emerald-50/40 border border-indigo-200 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-emerald-600" />
                Manager Sale Reconciliation (Saves POS Sale &amp; Links C2B)
              </p>
              <div className="flex gap-1 bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setLinkMode("create_pump_sale")}
                  className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold transition ${
                    linkMode === "create_pump_sale" ? "bg-emerald-600 text-white shadow-sm" : "text-slate-600"
                  }`}
                >
                  Pump &amp; Attendant (APK Flow)
                </button>
                <button
                  type="button"
                  onClick={() => setLinkMode("existing_sale")}
                  className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold transition ${
                    linkMode === "existing_sale" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-600"
                  }`}
                >
                  Match Existing Ticket ({matchingAmountSales.length})
                </button>
              </div>
            </div>

            {linkMode === "create_pump_sale" ? (
              <form onSubmit={handleSubmitCreateAndLink} className="space-y-3.5">
                <StationPumpShiftAttendantPicker
                  amountKes={txn.amountKes}
                  defaultStationId={txn.raw.station_id}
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

                <Button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-blue-600 hover:from-emerald-700 hover:to-blue-700 text-white font-black shadow-lg shadow-emerald-500/20"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : <Link2 className="w-4 h-4 mr-1.5" />}
                  Create POS Sale ({nextReceiptPreview}) &amp; Save Link to Database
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
  const firstStation = txns[0]?.stationId || txns[0]?.raw.station_id || stations[0]?.station_id || 1
  const openShifts = shifts.filter((s) => s.station_id === firstStation && !s.is_closed)
  const stPumps = pumps.filter((p) => p.station_id === firstStation && p.is_active !== false)
  const defaultPump =
    stPumps.find((p) => openShifts.some((sh) => sh.pump_id === p.pump_id)) || stPumps[0] || pumps[0]
  const defaultFuel = fuelTypes.find((f) => f.fuel_type_id === defaultPump?.fuel_type_id)
  const bestShift = shifts
    .filter((s) => s.pump_id === defaultPump?.pump_id || s.station_id === firstStation)
    .sort((a, b) => (a.is_closed === b.is_closed ? 0 : a.is_closed ? 1 : -1))[0]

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
  })
  const [submitting, setSubmitting] = useState(false)

  if (txns.length === 0) return null

  const totalKes = txns.reduce((s, t) => s + t.amountKes, 0)

  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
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
