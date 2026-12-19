"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import Link from "next/link"
import {
  Database,
  Fuel,
  Plus,
  Edit,
  Trash2,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Building2,
  Droplet,
  Truck,
  Gauge,
  Sparkles,
  Link2,
  GitBranch,
  Layers,
  Save,
} from "lucide-react"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { UltraHeroCard } from "@/components/ui/ultra-hero-card"
import { UltraModalShell } from "@/components/ui/ultra-modal-shell"
import { toast } from "@/components/ui/toast"
import { formatDateTime, getErrorMessage } from "@/lib/utils"
import { supabase, isSupabaseConfigured, getActiveDbSchema } from "@/lib/supabase"
import { getNozzleLetter, getNozzlesForPump } from "@/lib/pump-nozzles"
import {
  UndergroundTank,
  TankCalibrationPoint,
  TankStockSnapshot,
  MinimalStationRef,
  MinimalPumpRef,
  MinimalFuelRef,
  TankDipLike,
  TankRefillLike,
  TankSaleLike,
  buildFourTankPresetForStation,
  generateCylinderCalibrationChart,
  parseCalibrationChartCsv,
  loadUndergroundTanks,
  upsertUndergroundTank,
  removeUndergroundTank,
  writeLocalTanks,
  computeTankStockSnapshot,
} from "@/lib/underground-tanks"
import { logAuditEvent } from "@/lib/audit-log"

interface TankFormModalProps {
  open: boolean
  onClose: () => void
  tank: UndergroundTank | null
  stations: MinimalStationRef[]
  pumps: MinimalPumpRef[]
  fuelTypes: MinimalFuelRef[]
  allTanks: UndergroundTank[]
  defaultStationId: number
  onSave: (
    draft: Omit<UndergroundTank, "tankId" | "source"> & { tankId?: number }
  ) => Promise<void>
}

function TankFormModal({
  open,
  onClose,
  tank,
  stations,
  pumps,
  fuelTypes,
  allTanks,
  defaultStationId,
  onSave,
}: TankFormModalProps) {
  const [stationId, setStationId] = useState<number>(defaultStationId || stations[0]?.station_id || 1)
  const [tankCode, setTankCode] = useState("TANK-1")
  const [tankName, setTankName] = useState("")
  const [fuelTypeId, setFuelTypeId] = useState<number | null>(fuelTypes[0]?.fuel_type_id ?? null)
  const [capacityLiters, setCapacityLiters] = useState("20000")
  const [diameterMm, setDiameterMm] = useState("2200")
  const [lengthMm, setLengthMm] = useState("5300")
  const [deadStockLiters, setDeadStockLiters] = useState("400")
  const [calibrationText, setCalibrationText] = useState("")
  const [calibrationChart, setCalibrationChart] = useState<TankCalibrationPoint[]>([])
  const [linkedPumpIds, setLinkedPumpIds] = useState<number[]>([])
  const [notes, setNotes] = useState("")
  const [isActive, setIsActive] = useState(true)
  const [showAllFuelPumps, setShowAllFuelPumps] = useState(false)
  const [saving, setSaving] = useState(false)

  const formatChartLines = (pts: TankCalibrationPoint[]) =>
    pts.map((p) => `${p.dip_mm},${p.liters}`).join("\n")

  useEffect(() => {
    if (!open) return
    if (tank) {
      setStationId(tank.stationId)
      setTankCode(tank.tankCode)
      setTankName(tank.tankName)
      setFuelTypeId(tank.fuelTypeId)
      const cap = tank.capacityLiters || 20000
      const diam = tank.diameterMm || 2200
      const len = tank.lengthMm || 5300
      const pts =
        Array.isArray(tank.calibrationChart) && tank.calibrationChart.length >= 2
          ? tank.calibrationChart
          : generateCylinderCalibrationChart(cap, diam)
      setCapacityLiters(String(cap))
      setDiameterMm(String(diam))
      setLengthMm(String(len))
      setDeadStockLiters(String(tank.deadStockLiters ?? 400))
      setCalibrationChart(pts)
      setCalibrationText(formatChartLines(pts))
      setLinkedPumpIds(tank.linkedPumpIds)
      setNotes(tank.notes || "")
      setIsActive(tank.isActive)
    } else {
      const targetSt = defaultStationId || stations[0]?.station_id || 1
      const stationCount = allTanks.filter((t) => t.stationId === targetSt).length
      const nextNum = stationCount + 1
      const pts = generateCylinderCalibrationChart(20000, 2200)
      setStationId(targetSt)
      setTankCode(`TANK-${nextNum}`)
      setTankName(`Tank ${nextNum}`)
      setFuelTypeId(fuelTypes[0]?.fuel_type_id ?? null)
      setCapacityLiters("20000")
      setDiameterMm("2200")
      setLengthMm("5300")
      setDeadStockLiters("400")
      setCalibrationChart(pts)
      setCalibrationText(formatChartLines(pts))
      setLinkedPumpIds([])
      setNotes("")
      setIsActive(true)
    }
    setShowAllFuelPumps(false)
  }, [open, tank, defaultStationId, stations, fuelTypes, allTanks])

  const stationPumps = useMemo(() => {
    return pumps
      .filter((p) => (p.station_id == null || p.station_id === stationId) && p.is_active !== false)
      .filter((p) => {
        if (showAllFuelPumps || !fuelTypeId || !p.fuel_type_id) return true
        return p.fuel_type_id === fuelTypeId || linkedPumpIds.includes(p.pump_id)
      })
  }, [pumps, stationId, fuelTypeId, showAllFuelPumps, linkedPumpIds])

  const togglePump = (pumpId: number) => {
    setLinkedPumpIds((prev) =>
      prev.includes(pumpId) ? prev.filter((id) => id !== pumpId) : [...prev, pumpId]
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!tankName.trim()) {
      toast.error("Required", "Enter an underground tank name (e.g. Tank 1 PMS 1)")
      return
    }
    const cap = Number(capacityLiters)
    if (!Number.isFinite(cap) || cap <= 0) {
      toast.error("Invalid capacity", "Tank capacity must be greater than 0 liters")
      return
    }
    setSaving(true)
    try {
      const selectedFuel = fuelTypes.find((f) => f.fuel_type_id === fuelTypeId)
      const parsedChart = calibrationText.trim()
        ? parseCalibrationChartCsv(calibrationText)
        : calibrationChart
      const finalDiam = Math.max(400, Number(diameterMm) || 2200)
      const finalLen = Math.max(500, Number(lengthMm) || 5300)
      const finalDead = Math.max(0, Number(deadStockLiters) || 0)
      const finalChart =
        parsedChart.length >= 2
          ? parsedChart
          : generateCylinderCalibrationChart(cap, finalDiam)
      await onSave({
        tankId: tank?.tankId,
        stationId,
        tankCode: tankCode.trim() || "TANK-1",
        tankName: tankName.trim(),
        fuelTypeId,
        fuelName: selectedFuel?.fuel_name || null,
        capacityLiters: cap,
        deadStockLiters: finalDead,
        diameterMm: finalDiam,
        lengthMm: finalLen,
        calibrationChart: finalChart,
        linkedPumpIds,
        isActive,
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
      maxWidth="max-w-2xl"
      gradient="linear-gradient(135deg, #071b45 0%, #0369a1 55%, #059669 100%)"
      icon={<Database className="w-5 h-5" />}
      title={tank ? `Configure ${tank.tankName}` : "Add Underground Fuel Tank"}
      subtitle="Map tank capacity, fuel grade, and which forecourt pumps + dual nozzles draw from it"
    >
      <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-600 mb-1.5">
              Station *
            </label>
            <select
              value={stationId}
              onChange={(e) => {
                setStationId(Number(e.target.value))
                setLinkedPumpIds([])
              }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-800 focus:border-blue-500 outline-none"
            >
              {stations.map((st) => (
                <option key={st.station_id} value={st.station_id}>
                  {st.station_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-600 mb-1.5">
              Fuel Grade Stored *
            </label>
            <select
              value={fuelTypeId ?? ""}
              onChange={(e) => setFuelTypeId(e.target.value ? Number(e.target.value) : null)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-800 focus:border-blue-500 outline-none"
            >
              <option value="">Select Fuel Grade...</option>
              {fuelTypes.map((f) => (
                <option key={f.fuel_type_id} value={f.fuel_type_id}>
                  {f.fuel_name} {f.fuel_code ? `(${f.fuel_code})` : ""}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-600 mb-1.5">
              Tank Code *
            </label>
            <input
              type="text"
              value={tankCode}
              onChange={(e) => setTankCode(e.target.value)}
              placeholder="TANK-1"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-mono font-bold text-slate-900 focus:border-blue-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-600 mb-1.5">
              Tank Display Name *
            </label>
            <input
              type="text"
              value={tankName}
              onChange={(e) => setTankName(e.target.value)}
              placeholder="Tank 1 PMS 1"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-900 focus:border-blue-500 outline-none"
              required
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-600 mb-1.5">
              Tank Capacity (L) *
            </label>
            <input
              type="number"
              step="1"
              min="100"
              value={capacityLiters}
              onChange={(e) => setCapacityLiters(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-mono font-bold text-slate-900 focus:border-blue-500 outline-none"
              required
            />
          </div>
        </div>

        {/* Linked Pumps + Dual Nozzle Visual Picker */}
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                <Link2 className="w-4 h-4 text-blue-600" /> Linked Forecourt Pumps &amp; Nozzles
              </p>
              <p className="text-[11px] text-slate-500">
                Sales recorded on checked pumps automatically deduct from this underground tank.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAllFuelPumps((prev) => !prev)}
              className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-600 hover:bg-blue-50 hover:text-blue-700"
            >
              {showAllFuelPumps ? "Matching Grade Only" : "Show All Station Pumps"}
            </button>
          </div>

          {stationPumps.length === 0 ? (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
              No active pumps match this station/grade filter yet.{" "}
              <Link href="/dashboard/pumps" className="underline font-bold">
                Create pumps in Pumps page
              </Link>{" "}
              or click &ldquo;Show All Station Pumps&rdquo;.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {stationPumps.map((pump) => {
                const checked = linkedPumpIds.includes(pump.pump_id)
                const otherTank = allTanks.find(
                  (t) =>
                    t.tankId !== tank?.tankId &&
                    t.stationId === stationId &&
                    t.linkedPumpIds.includes(pump.pump_id)
                )
                const pumpFuel = fuelTypes.find((f) => f.fuel_type_id === pump.fuel_type_id)
                const nozzles = getNozzlesForPump(pump.pump_id, pumpFuel || null)
                return (
                  <button
                    key={pump.pump_id}
                    type="button"
                    onClick={() => togglePump(pump.pump_id)}
                    className={`text-left p-3 rounded-xl border transition-all ${
                      checked
                        ? "bg-blue-50/90 border-blue-500 ring-2 ring-blue-500/20"
                        : "bg-white border-slate-200 hover:border-blue-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                        <Fuel className={`w-3.5 h-3.5 ${checked ? "text-blue-600" : "text-slate-400"}`} />
                        {pump.pump_name}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                          checked ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {checked ? "LINKED" : "SELECT"}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {nozzles.map((nz) => (
                        <span
                          key={nz.nozzleNumber}
                          className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-600"
                        >
                          Nozzle {getNozzleLetter(nz.nozzleNumber)}: {nz.nozzleLabel}
                        </span>
                      ))}
                    </div>
                    {otherTank && !checked && (
                      <p className="mt-1 text-[10px] font-semibold text-amber-700">
                        Currently on {otherTank.tankName} (will move here if checked)
                      </p>
                    )}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Engineering Dimensions & Millimeter Calibration Chart */}
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                <Gauge className="w-4 h-4 text-emerald-600" /> Engineering Strapping &amp; mm Calibration Table
              </p>
              <p className="text-[11px] text-slate-500">
                Powers instant millimeter dipstick &rarr; Liters interpolation &amp; water-paste cut on Dip Readings.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const cap = Math.max(100, Number(capacityLiters) || 20000)
                const diam = Math.max(400, Number(diameterMm) || 2200)
                const generated = generateCylinderCalibrationChart(cap, diam)
                setCalibrationChart(generated)
                setCalibrationText(formatChartLines(generated))
                toast.success("Strapping Chart Generated", `${generated.length} mm -> Liters points computed`)
              }}
              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold"
            >
              Generate Cylinder Chart ({calibrationChart.length} pts)
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[10.5px] font-bold text-slate-600 uppercase mb-1">Diameter (mm)</label>
              <input
                type="number"
                value={diameterMm}
                onChange={(e) => setDiameterMm(e.target.value)}
                className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-mono font-bold text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[10.5px] font-bold text-slate-600 uppercase mb-1">Length (mm)</label>
              <input
                type="number"
                value={lengthMm}
                onChange={(e) => setLengthMm(e.target.value)}
                className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-mono font-bold text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[10.5px] font-bold text-slate-600 uppercase mb-1">Dead Stock (L)</label>
              <input
                type="number"
                value={deadStockLiters}
                onChange={(e) => setDeadStockLiters(e.target.value)}
                className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-mono font-bold text-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10.5px] font-bold text-slate-600 uppercase mb-1">
              Calibration Chart Points (dip_mm,liters per line)
            </label>
            <textarea
              rows={3}
              value={calibrationText}
              onChange={(e) => {
                setCalibrationText(e.target.value)
                const parsed = parseCalibrationChartCsv(e.target.value)
                if (parsed.length > 0) setCalibrationChart(parsed)
              }}
              placeholder={"0,0\n500,3200\n1100,10000\n2200,20000"}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-[11px] font-mono text-slate-800 focus:border-blue-500 outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-600 mb-1.5">
              Engineering / Compartment Notes
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Left Bay PMS Pit — feeds Pump 1 & Pump 2"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 focus:border-blue-500 outline-none"
            />
          </div>
          <label className="flex items-center gap-2 pt-5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="w-4 h-4 rounded accent-blue-600"
            />
            <span className="text-xs font-bold text-slate-700">Tank Active</span>
          </label>
        </div>

        <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="aurora" loading={saving}>
            <Save className="w-4 h-4" /> {tank ? "Save Tank Links" : "Create Underground Tank"}
          </Button>
        </div>
      </form>
    </UltraModalShell>
  )
}

export default function UndergroundTanksPage() {
  const [stations, setStations] = useState<MinimalStationRef[]>([])
  const [pumps, setPumps] = useState<MinimalPumpRef[]>([])
  const [fuelTypes, setFuelTypes] = useState<MinimalFuelRef[]>([])
  const [dips, setDips] = useState<TankDipLike[]>([])
  const [refills, setRefills] = useState<TankRefillLike[]>([])
  const [sales, setSales] = useState<TankSaleLike[]>([])
  const [tanks, setTanks] = useState<UndergroundTank[]>([])
  const [dbTableReady, setDbTableReady] = useState(false)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [selectedStationFilter, setSelectedStationFilter] = useState<number>(0)
  const [showFormModal, setShowFormModal] = useState(false)
  const [editingTank, setEditingTank] = useState<UndergroundTank | null>(null)

  const activeSchema = useMemo(() => getActiveDbSchema(), [])

  const fetchAllData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    else setLoading(true)

    try {
      if (!isSupabaseConfigured() || !supabase) {
        setLoading(false)
        setRefreshing(false)
        return
      }

      const [stRes, pumpRes, fuelRes, dipRes, refRes, saleRes] = await Promise.all([
        supabase.from("stations").select("station_id, station_name").order("station_id"),
        supabase.from("pumps").select("pump_id, pump_name, station_id, fuel_type_id, is_active").order("pump_id"),
        supabase.from("fuel_types").select("fuel_type_id, fuel_name, fuel_code, price_per_liter, color_code").order("fuel_type_id"),
        supabase.from("dip_readings").select("*").order("created_at", { ascending: false }).limit(500),
        supabase.from("fuel_refills").select("*").order("created_at", { ascending: false }).limit(500),
        supabase.from("sales").select("sale_id, station_id, fuel_type_id, pump_id, liters_sold, sale_time, created_at, transaction_status").order("created_at", { ascending: false }).limit(2500),
      ])

      const stList = (stRes.data || []) as MinimalStationRef[]
      const pumpList = (pumpRes.data || []) as MinimalPumpRef[]
      const fuelList = (fuelRes.data || []) as MinimalFuelRef[]

      setStations(stList)
      setPumps(pumpList)
      setFuelTypes(fuelList)
      setDips((dipRes.data || []) as TankDipLike[])
      setRefills((refRes.data || []) as TankRefillLike[])
      setSales((saleRes.data || []) as TankSaleLike[])

      const loaded = await loadUndergroundTanks({
        stations: stList,
        pumps: pumpList,
        fuelTypes: fuelList,
      })
      setTanks(loaded.tanks)
      setDbTableReady(loaded.dbTableReady)
    } catch (err) {
      toast.error("Load Failed", getErrorMessage(err))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    fetchAllData()
  }, [fetchAllData])

  const filteredTanks = useMemo(() => {
    return tanks.filter((t) => selectedStationFilter === 0 || t.stationId === selectedStationFilter)
  }, [tanks, selectedStationFilter])

  const snapshots: TankStockSnapshot[] = useMemo(() => {
    return filteredTanks.map((tank) =>
      computeTankStockSnapshot({
        tank,
        pumps,
        allTanks: tanks,
        dips,
        refills,
        sales,
      })
    )
  }, [filteredTanks, pumps, tanks, dips, refills, sales])

  const unlinkedPumps = useMemo(() => {
    return pumps.filter((p) => {
      if (p.is_active === false) return false
      if (selectedStationFilter !== 0 && p.station_id !== selectedStationFilter) return false
      return !tanks.some((t) => t.stationId === (p.station_id || 1) && t.linkedPumpIds.includes(p.pump_id))
    })
  }, [pumps, tanks, selectedStationFilter])

  const stats = useMemo(() => {
    const totalCapacity = snapshots.reduce((s, x) => s + x.tank.capacityLiters, 0)
    const totalBook = snapshots.reduce((s, x) => s + x.currentBookLiters, 0)
    const linkedPumpCount = new Set(snapshots.flatMap((x) => x.tank.linkedPumpIds)).size
    const avgFill = totalCapacity > 0 ? Math.round((totalBook / totalCapacity) * 100) : 0
    return {
      tankCount: snapshots.length,
      totalCapacity,
      totalBook,
      linkedPumpCount,
      nozzleCount: linkedPumpCount * 2,
      avgFill,
    }
  }, [snapshots])

  const handleSaveTank = async (
    draft: Omit<UndergroundTank, "tankId" | "source"> & { tankId?: number }
  ) => {
    const res = await upsertUndergroundTank(draft, tanks, fuelTypes, dbTableReady)
    setTanks(res.tanks)
    logAuditEvent({
      station_id: draft.stationId,
      action: draft.tankId ? "TANK_UPDATED" : "TANK_CREATED",
      entity_type: "underground_tanks",
      entity_id: res.saved.tankId,
      summary: `${res.saved.tankName} (${res.saved.capacityLiters} L, ${res.saved.calibrationChart?.length || 0} calibration pts)`,
      after_data: {
        tank_name: res.saved.tankName,
        capacity_liters: res.saved.capacityLiters,
        diameter_mm: res.saved.diameterMm,
        linked_pump_ids: res.saved.linkedPumpIds,
      },
    })
    toast.success(
      "Tank Configuration Saved",
      `${res.saved.tankName} linked to ${res.saved.linkedPumpIds.length} pump(s) (${res.saved.linkedPumpIds.length * 2} nozzles)${
        res.syncedToDb ? " · Synced to PostgreSQL" : " · Active across Refs, Dips & Shifts"
      }`
    )
  }

  const handleDeleteTank = async (tank: UndergroundTank) => {
    if (!confirm(`Delete ${tank.tankName} (${tank.tankCode})? Linked pumps will become unlinked.`)) return
    const next = await removeUndergroundTank(tank.tankId, tanks, dbTableReady)
    setTanks(next)
    toast.success("Tank Removed", `${tank.tankName} has been removed`)
  }

  const handleApplyFourTankPreset = async () => {
    const targetStationId = selectedStationFilter || stations[0]?.station_id || 1
    const presetTanks = buildFourTankPresetForStation(targetStationId, pumps, fuelTypes, tanks)
    const targetStationOnly = presetTanks.filter((t) => t.stationId === targetStationId)
    let working = tanks
    if (dbTableReady) {
      for (const item of targetStationOnly) {
        const res = await upsertUndergroundTank(item, working, fuelTypes, true)
        working = res.tanks
      }
      setTanks(working)
    } else {
      writeLocalTanks(presetTanks)
      setTanks(presetTanks)
    }
    const stName = stations.find((s) => s.station_id === targetStationId)?.station_name || "Station"
    toast.success(
      "4-Tank Diagram Applied",
      `${stName}: Tank 1 PMS 1, Tank 2 PMS 2, Tank 3 AGO 1 & Tank 4 AGO 2 auto-linked to pumps!`
    )
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Top Banner + Quick Actions */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white/85 backdrop-blur-md rounded-[24px] p-5 border border-white shadow-[0_6px_24px_rgba(15,23,42,0.06)]">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-black uppercase tracking-wider">
                Forecourt Tank Engineering
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 border ${
                  dbTableReady
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-blue-50 text-blue-700 border-blue-200"
                }`}
              >
                <CheckCircle2 className="w-3 h-3" />
                {dbTableReady ? `Live Sync Active (${activeSchema})` : "Tank Matrix Active"}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2.5">
              <Layers className="w-6 h-6 text-blue-600 shrink-0" />
              Underground Tanks &amp; Pump / Nozzle Linking
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Map Tank 1 PMS 1, Tank 2 PMS 2, Tank 3 AGO 1 &amp; Tank 4 AGO 2 to forecourt pumps so refills, dips &amp; sales deduct from the exact tank.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => fetchAllData(true)} loading={refreshing}>
              <RefreshCw className="w-3.5 h-3.5" /> Sync
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 font-bold"
              onClick={handleApplyFourTankPreset}
            >
              <Sparkles className="w-3.5 h-3.5" /> Apply 4-Tank Setup
            </Button>
            <Button
              variant="aurora"
              size="sm"
              onClick={() => {
                setEditingTank(null)
                setShowFormModal(true)
              }}
            >
              <Plus className="w-4 h-4" /> Add Tank
            </Button>
          </div>
        </div>

        {/* Ultra Hero KPI Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <UltraHeroCard
            variant="blue"
            icon={<Database className="w-4 h-4" />}
            value={stats.tankCount}
            label="Underground Tanks"
            sublabel="Isolated pit compartments"
            badge="Active"
          />
          <UltraHeroCard
            variant="emerald"
            icon={<Droplet className="w-4 h-4" />}
            value={`${stats.totalBook.toLocaleString()} L`}
            label="Live Tank Book Stock"
            sublabel={`${stats.avgFill}% of ${stats.totalCapacity.toLocaleString()} L cap`}
            badge={`${stats.avgFill}%`}
          />
          <UltraHeroCard
            variant="purple"
            icon={<GitBranch className="w-4 h-4" />}
            value={`${stats.linkedPumpCount} Pumps`}
            label="Linked Dispensers"
            sublabel={`${stats.nozzleCount} active nozzles drawing`}
            badge="2 Nozzles/Pump"
          />
          <UltraHeroCard
            variant={unlinkedPumps.length > 0 ? "amber" : "cyan"}
            icon={<Link2 className="w-4 h-4" />}
            value={unlinkedPumps.length}
            label="Unlinked Pumps"
            sublabel={unlinkedPumps.length > 0 ? "Assign to an underground tank" : "100% forecourt mapped"}
            badge={unlinkedPumps.length > 0 ? "Check" : "Complete"}
          />
        </div>

        {/* Station Filter + Cross-Module Shortcut Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-sm">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedStationFilter(0)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                selectedStationFilter === 0
                  ? "bg-slate-900 text-white shadow"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              All Stations ({tanks.length})
            </button>
            {stations.map((st) => {
              const cnt = tanks.filter((t) => t.stationId === st.station_id).length
              return (
                <button
                  key={st.station_id}
                  type="button"
                  onClick={() => setSelectedStationFilter(st.station_id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                    selectedStationFilter === st.station_id
                      ? "bg-blue-600 text-white shadow"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5" />
                  {st.station_name} ({cnt})
                </button>
              )
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Link
              href="/dashboard/refills"
              className="px-3 py-1.5 rounded-xl bg-sky-50 text-sky-800 border border-sky-200 font-bold hover:bg-sky-100 flex items-center gap-1.5"
            >
              <Truck className="w-3.5 h-3.5" /> Refill by Tank
            </Link>
            <Link
              href="/dashboard/dip-readings"
              className="px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-800 border border-indigo-200 font-bold hover:bg-indigo-100 flex items-center gap-1.5"
            >
              <Gauge className="w-3.5 h-3.5" /> Dip by Tank
            </Link>
            <Link
              href="/dashboard/pumps"
              className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold hover:bg-emerald-100 flex items-center gap-1.5"
            >
              <Fuel className="w-3.5 h-3.5" /> Pumps &amp; Nozzles
            </Link>
          </div>
        </div>

        {/* Unlinked Warning Banner if any active pumps aren't mapped */}
        {unlinkedPumps.length > 0 && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-900">
                <p className="font-black">Unlinked Pumps Detected: {unlinkedPumps.map((p) => p.pump_name).join(", ")}</p>
                <p className="text-amber-700 mt-0.5">
                  Edit any Underground Tank below to attach these pumps (or click &ldquo;Apply 4-Tank Setup&rdquo; above).
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Tank Cards Grid */}
        {loading ? (
          <div className="p-12 text-center text-slate-500 text-sm font-medium bg-white rounded-2xl border border-slate-200">
            Loading underground tank telemetry &amp; pump links...
          </div>
        ) : snapshots.length === 0 ? (
          <Card className="rounded-3xl border-dashed border-2 border-slate-200">
            <CardContent className="p-10 text-center space-y-3">
              <Database className="w-10 h-10 text-blue-400 mx-auto" />
              <h3 className="text-base font-black text-slate-800">No Underground Tanks Configured Yet</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Click &ldquo;Apply 4-Tank Setup&rdquo; to auto-generate Tank 1 PMS 1, Tank 2 PMS 2, Tank 3 AGO 1 &amp; Tank 4 AGO 2 and link your pumps immediately.
              </p>
              <div className="flex justify-center gap-2 pt-2">
                <Button variant="aurora" onClick={handleApplyFourTankPreset}>
                  <Sparkles className="w-4 h-4" /> Apply 4-Tank Setup Now
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {snapshots.map((snap) => {
              const { tank, linkedPumps } = snap
              const fuel = fuelTypes.find((f) => f.fuel_type_id === tank.fuelTypeId)
              const st = stations.find((s) => s.station_id === tank.stationId)
              const accentColor = fuel?.color_code || "#0284c7"
              const isLow = snap.fillPercentage < 20
              return (
                <div
                  key={tank.tankId}
                  className="bg-white rounded-[26px] border border-slate-200/90 shadow-[0_8px_28px_rgba(15,23,42,0.06)] overflow-hidden flex flex-col"
                >
                  {/* Card Header */}
                  <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3 bg-gradient-to-r from-slate-50/90 to-white">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className="w-11 h-11 rounded-2xl flex items-center justify-center text-white font-black text-xs shadow-md shrink-0"
                        style={{ backgroundColor: accentColor }}
                      >
                        {tank.tankCode}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-black text-base text-slate-900 truncate">{tank.tankName}</h3>
                          <span
                            className="px-2 py-0.5 rounded-full text-[10px] font-black text-white"
                            style={{ backgroundColor: accentColor }}
                          >
                            {fuel?.fuel_name || tank.fuelName || "Fuel"}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                          {st?.station_name || `Station #${tank.stationId}`} • Capacity:{" "}
                          <strong className="text-slate-700">{tank.capacityLiters.toLocaleString()} L</strong>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTank(tank)
                          setShowFormModal(true)
                        }}
                        className="p-2 rounded-xl bg-blue-50 text-blue-700 hover:bg-blue-100 transition"
                        title="Edit Tank & Pump Links"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTank(tank)}
                        className="p-2 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 transition"
                        title="Delete Tank"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Body: Tank Gauge & Flow Telemetry */}
                  <div className="p-5 space-y-4 flex-1">
                    {/* Level Bar */}
                    <div>
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-bold text-slate-600">
                          Current Tank Book Balance:{" "}
                          <strong className="text-slate-900 font-mono text-sm">
                            {snap.currentBookLiters.toLocaleString()} L
                          </strong>
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                            isLow ? "bg-rose-100 text-rose-700" : "bg-emerald-100 text-emerald-700"
                          }`}
                        >
                          {snap.fillPercentage.toFixed(1)}% Full
                        </span>
                      </div>
                      <div className="w-full h-3.5 rounded-full bg-slate-100 overflow-hidden border border-slate-200">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${Math.max(4, Math.min(100, snap.fillPercentage))}%`,
                            background: isLow
                              ? "linear-gradient(90deg, #ef4444, #f97316)"
                              : `linear-gradient(90deg, ${accentColor}, #10b981)`,
                          }}
                        />
                      </div>
                    </div>

                    {/* 3 Stock Metrics */}
                    <div className="grid grid-cols-3 gap-2.5 text-center">
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                        <p className="text-[10px] font-bold text-slate-400 uppercase">Last Dip</p>
                        <p className="text-xs font-black font-mono text-slate-800 mt-0.5">
                          {snap.anchorDip ? `${snap.anchorLiters.toLocaleString()} L` : "No Dip"}
                        </p>
                        {snap.anchorDip?.created_at && (
                          <p className="text-[9px] text-slate-400 truncate mt-0.5">
                            {formatDateTime(snap.anchorDip.created_at)}
                          </p>
                        )}
                      </div>
                      <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/80">
                        <p className="text-[10px] font-bold text-emerald-700 uppercase">Refills Since Dip</p>
                        <p className="text-xs font-black font-mono text-emerald-800 mt-0.5">
                          +{snap.refillsSinceAnchor.toLocaleString()} L
                        </p>
                        <p className="text-[9px] text-emerald-600 mt-0.5">
                          Total: {snap.totalRefillsAllTime.toLocaleString()} L
                        </p>
                      </div>
                      <div className="p-2.5 rounded-xl bg-blue-50/70 border border-blue-200/80">
                        <p className="text-[10px] font-bold text-blue-700 uppercase">Pump Drawdown</p>
                        <p className="text-xs font-black font-mono text-blue-800 mt-0.5">
                          -{snap.salesSinceAnchor.toLocaleString()} L
                        </p>
                        <p className="text-[9px] text-blue-600 mt-0.5">
                          Total: {snap.totalSalesAllTime.toLocaleString()} L
                        </p>
                      </div>
                    </div>

                    {/* Linked Pumps & 2 Nozzles Per Pump Schematic */}
                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-black uppercase tracking-wide text-slate-600 flex items-center gap-1.5">
                          <GitBranch className="w-3.5 h-3.5 text-blue-600" />
                          Connected Pumps ({linkedPumps.length}) &amp; Nozzles ({linkedPumps.length * 2})
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTank(tank)
                            setShowFormModal(true)
                          }}
                          className="text-[11px] font-bold text-blue-600 hover:underline"
                        >
                          + Link Pumps
                        </button>
                      </div>

                      {linkedPumps.length === 0 ? (
                        <p className="text-xs text-amber-700 font-semibold py-1">
                          No pumps linked yet — click &ldquo;+ Link Pumps&rdquo; to attach dispensers.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {linkedPumps.map((pump) => {
                            const nozzles = getNozzlesForPump(pump.pump_id, fuel || null)
                            return (
                              <div
                                key={pump.pump_id}
                                className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 shadow-xs"
                              >
                                <p className="text-xs font-black text-slate-900 flex items-center gap-1">
                                  <Fuel className="w-3.5 h-3.5 text-blue-600" /> {pump.pump_name}
                                </p>
                                <p className="text-[10px] text-slate-500 font-semibold mt-0.5">
                                  {nozzles.map((n) => `Nozzle ${getNozzleLetter(n.nozzleNumber)}: ${n.nozzleLabel}`).join(" • ")}
                                </p>
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>

                    {tank.notes && (
                      <p className="text-[11px] text-slate-500 italic">{tank.notes}</p>
                    )}
                  </div>

                  {/* Quick Links Footer */}
                  <div className="px-5 py-3 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-2">
                    <Link
                      href="/dashboard/refills"
                      className="text-xs font-bold text-emerald-700 hover:text-emerald-800 flex items-center gap-1"
                    >
                      <Truck className="w-3.5 h-3.5" /> Record Refill
                    </Link>
                    <Link
                      href="/dashboard/dip-readings"
                      className="text-xs font-bold text-blue-700 hover:text-blue-800 flex items-center gap-1"
                    >
                      <Gauge className="w-3.5 h-3.5" /> Record Tank Dip
                    </Link>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Tank Modal */}
      <TankFormModal
        open={showFormModal}
        onClose={() => {
          setShowFormModal(false)
          setEditingTank(null)
        }}
        tank={editingTank}
        stations={stations}
        pumps={pumps}
        fuelTypes={fuelTypes}
        allTanks={tanks}
        defaultStationId={selectedStationFilter || stations[0]?.station_id || 1}
        onSave={handleSaveTank}
      />
    </DashboardLayout>
  )
}
