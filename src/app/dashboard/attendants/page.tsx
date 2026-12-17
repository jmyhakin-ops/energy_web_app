"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import Link from "next/link"
import {
  Users,
  Plus,
  Building2,
  CheckCircle,
  XCircle,
  Loader2,
  RefreshCw,
  Save,
  X,
  Edit,
  Trash2,
  Shield,
  Fuel,
  Link2,
  Lock,
  Unlock,
  Activity,
  Search,
  Download,
  FileSpreadsheet,
  Printer,
  BarChart3,
  TrendingUp,
  Sparkles,
  LayoutGrid,
  List,
  Smartphone,
  Star,
  UserCheck,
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
import { formatCurrency, getErrorMessage } from "@/lib/utils"
import { supabase, isSupabaseConfigured } from "@/lib/supabase"
import { printShiftAuditFromRecord } from "@/components/shifts/close-shift-report-printer"

interface StaffUser {
  user_id: number
  full_name: string
  username: string
  mobile_no: string | null
  role_id: number
  is_active: boolean
  created_at: string
  role?: {
    role_id: number
    role_name: string
  }
}

interface Station {
  station_id: number
  station_name: string
  station_code: string
  is_active: boolean
}

interface Pump {
  pump_id: number
  pump_name: string
  station_id: number
  fuel_type_id: number | null
  is_active: boolean
}

interface FuelType {
  fuel_type_id: number
  fuel_name: string
  price_per_liter: number
  color_code?: string
}

interface AttendantStation {
  id: number
  attendant_id: number
  station_id: number
  station_role: string
  can_view_own_sales: boolean
  can_process_sales: boolean
  can_manage_shift: boolean
  is_primary_station: boolean
  assigned_at: string
  is_active: boolean
  user?: StaffUser
  station?: Station
}

interface SaleRow {
  sale_id: number
  attendant_id: number | null
  station_id: number | null
  pump_id: number | null
  amount: number | null
  total_amount: number | null
  liters_sold: number | null
  payment_method: string | null
  created_at: string
}

interface ShiftRow {
  pump_shift_id: number
  attendant_id: number | null
  station_id: number | null
  pump_id: number | null
  is_closed: boolean
  total_liters: number | null
  total_sales: number | null
}

const STATION_COLORS = ["#10B981", "#2563EB", "#8B5CF6", "#F59E0B", "#06B6D4", "#EC4899"]

// ==================== 1. STATION ASSIGNMENT ULTRA MODAL ====================

function AssignmentFormModal({
  users,
  stations,
  pumps,
  fuelTypes,
  assignment,
  defaultAttendantId,
  defaultStationId,
  onSave,
  onClose,
}: {
  users: StaffUser[]
  stations: Station[]
  pumps: Pump[]
  fuelTypes: FuelType[]
  assignment: AttendantStation | null
  defaultAttendantId?: number
  defaultStationId?: number
  onSave: (data: {
    attendant_id: number
    station_id: number
    station_role: string
    can_view_own_sales: boolean
    can_process_sales: boolean
    can_manage_shift: boolean
    is_primary_station: boolean
    is_active: boolean
  }) => Promise<void>
  onClose: () => void
}) {
  const isEditing = !!assignment
  const [loading, setLoading] = useState(false)
  const [formData, setFormData] = useState({
    attendant_id: assignment?.attendant_id || defaultAttendantId || 0,
    station_id: assignment?.station_id || defaultStationId || 0,
    station_role: assignment?.station_role || "attendant",
    can_view_own_sales: assignment?.can_view_own_sales ?? true,
    can_process_sales: assignment?.can_process_sales ?? true,
    can_manage_shift: assignment?.can_manage_shift ?? false,
    is_primary_station: assignment?.is_primary_station ?? false,
    is_active: assignment?.is_active ?? true,
  })

  const stationPumps = pumps.filter((p) => p.station_id === formData.station_id && p.is_active)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.attendant_id) {
      toast.error("Error", "Please select a staff member")
      return
    }
    if (!formData.station_id) {
      toast.error("Error", "Please select a station")
      return
    }
    setLoading(true)
    try {
      await onSave(formData)
      onClose()
    } catch (error: unknown) {
      toast.error("Error", getErrorMessage(error, "Failed to save assignment"))
    } finally {
      setLoading(false)
    }
  }

  return (
    <UltraModalShell
      open
      onClose={onClose}
      maxWidth="max-w-xl"
      gradient="linear-gradient(135deg, #071426 0%, #1d4ed8 55%, #059669 100%)"
      icon={<Link2 className="w-5 h-5 text-emerald-300" />}
      title={isEditing ? "Edit Station Assignment" : "Assign Staff to Forecourt Station"}
      subtitle="Bind user credentials, station dispensers, role clearance & POS permissions"
      footer={
        <>
          <span className="text-[11px] text-slate-500 font-medium">
            Synced immediately to Android APK &amp; Web POS login
          </span>
          <div className="flex items-center gap-2 ml-auto">
            <Button type="button" variant="outline" onClick={onClose} className="rounded-xl">
              <X className="w-4 h-4 mr-1" /> Cancel
            </Button>
            <Button
              type="submit"
              form="assignment-form"
              loading={loading}
              className="rounded-xl bg-gradient-to-r from-blue-600 to-emerald-600 text-white font-bold shadow-md"
            >
              <Save className="w-4 h-4 mr-1" /> {isEditing ? "Update Assignment" : "Confirm Assignment"}
            </Button>
          </div>
        </>
      }
    >
      <form id="assignment-form" onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Staff Member *</label>
            <select
              value={formData.attendant_id}
              onChange={(e) => setFormData({ ...formData, attendant_id: parseInt(e.target.value, 10) || 0 })}
              className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl bg-white text-xs font-bold text-slate-900 focus:border-blue-500 outline-none"
              required
            >
              <option value={0}>-- Choose a staff user --</option>
              {users
                .filter((u) => u.is_active || u.user_id === formData.attendant_id)
                .map((user) => (
                  <option key={user.user_id} value={user.user_id}>
                    {user.full_name} (@{user.username}) · {user.role?.role_name || "Staff"}
                    {!user.is_active ? " [Locked]" : ""}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Forecourt Station *</label>
            <select
              value={formData.station_id}
              onChange={(e) => setFormData({ ...formData, station_id: parseInt(e.target.value, 10) || 0 })}
              className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl bg-white text-xs font-bold text-slate-900 focus:border-blue-500 outline-none"
              required
            >
              <option value={0}>-- Choose a station --</option>
              {stations
                .filter((s) => s.is_active)
                .map((station) => (
                  <option key={station.station_id} value={station.station_id}>
                    {station.station_code} · {station.station_name}
                  </option>
                ))}
            </select>
          </div>
        </div>

        {formData.station_id > 0 && (
          <div className="p-3.5 bg-blue-50/80 rounded-2xl border border-blue-200">
            <p className="text-xs font-black text-blue-800 mb-2 flex items-center gap-1.5">
              <Fuel className="w-3.5 h-3.5" /> Active Dispensers at Selected Station ({stationPumps.length})
            </p>
            {stationPumps.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {stationPumps.map((pump) => {
                  const fuel = fuelTypes.find((f) => f.fuel_type_id === pump.fuel_type_id)
                  return (
                    <span
                      key={pump.pump_id}
                      className="px-2.5 py-1 bg-white rounded-lg text-[11px] font-bold text-slate-800 border border-blue-200 shadow-2xs"
                    >
                      {pump.pump_name} {fuel ? `· ${fuel.fuel_name}` : ""}
                    </span>
                  )
                })}
              </div>
            ) : (
              <p className="text-xs text-amber-700 font-semibold">No active pumps configured at this station yet.</p>
            )}
          </div>
        )}

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-2">Station Operational Role</label>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: "attendant", label: "Pump Attendant" },
              { id: "supervisor", label: "Supervisor" },
              { id: "manager", label: "Station Manager" },
            ].map((role) => (
              <button
                key={role.id}
                type="button"
                onClick={() => setFormData({ ...formData, station_role: role.id })}
                className={`py-2.5 px-3 rounded-xl text-xs font-black border transition ${
                  formData.station_role === role.id
                    ? "bg-[#071426] text-white border-[#071426] shadow-sm"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                {role.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-bold text-slate-700">POS Capabilities &amp; Permissions</label>
          <div className="grid grid-cols-2 gap-2.5">
            {[
              { key: "can_process_sales" as const, label: "Process Forecourt Sales", desc: "Dispense & log M-Pesa/Cash" },
              { key: "can_view_own_sales" as const, label: "View Own Sales", desc: "Review shift receipts" },
              { key: "can_manage_shift" as const, label: "Open / Close Shifts", desc: "Manage meter handovers" },
              { key: "is_primary_station" as const, label: "Primary Home Branch", desc: "Default login station" },
            ].map((perm) => (
              <label
                key={perm.key}
                className={`flex items-start gap-2.5 p-3 rounded-2xl border cursor-pointer transition ${
                  formData[perm.key]
                    ? "bg-emerald-50/70 border-emerald-300"
                    : "bg-white border-slate-200 hover:border-slate-300"
                }`}
              >
                <input
                  type="checkbox"
                  checked={formData[perm.key]}
                  onChange={(e) => setFormData({ ...formData, [perm.key]: e.target.checked })}
                  className="mt-0.5 w-4 h-4 accent-emerald-600 rounded"
                />
                <div className="min-w-0">
                  <p className="text-xs font-black text-slate-900 leading-tight">{perm.label}</p>
                  <p className="text-[10.5px] text-slate-500 mt-0.5">{perm.desc}</p>
                </div>
              </label>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between p-3.5 bg-gradient-to-r from-emerald-50 to-teal-50 rounded-2xl border border-emerald-200">
          <div>
            <p className="font-bold text-xs text-slate-900">Active Station Binding</p>
            <p className="text-[11px] text-slate-600">Allow mobile APK &amp; web terminal access for this branch</p>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              checked={formData.is_active}
              onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
              className="sr-only peer"
            />
            <div className="w-12 h-6 bg-slate-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:bg-emerald-500 after:content-[''] after:absolute after:top-0.5 after:left-[3px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all" />
          </label>
        </div>
      </form>
    </UltraModalShell>
  )
}

// ==================== 2. MAIN ATTENDANTS & SECURITY COMMAND CENTER ====================

export default function AttendantStationsPage() {
  const [users, setUsers] = useState<StaffUser[]>([])
  const [stations, setStations] = useState<Station[]>([])
  const [pumps, setPumps] = useState<Pump[]>([])
  const [fuelTypes, setFuelTypes] = useState<FuelType[]>([])
  const [assignments, setAssignments] = useState<AttendantStation[]>([])
  const [sales, setSales] = useState<SaleRow[]>([])
  const [shifts, setShifts] = useState<ShiftRow[]>([])

  const [loading, setLoading] = useState(true)
  const [bulkLocking, setBulkLocking] = useState(false)

  const [searchQuery, setSearchQuery] = useState("")
  const [stationFilter, setStationFilter] = useState<number | "all">("all")
  const [accessFilter, setAccessFilter] = useState<"all" | "unlocked" | "locked" | "on_shift">("all")
  const [viewMode, setViewMode] = useState<"roster" | "assignments" | "coverage">("roster")

  const [showFormModal, setShowFormModal] = useState(false)
  const [selectedAssignment, setSelectedAssignment] = useState<AttendantStation | null>(null)
  const [modalDefaultUser, setModalDefaultUser] = useState<number | undefined>(undefined)
  const [modalDefaultStation, setModalDefaultStation] = useState<number | undefined>(undefined)

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      if (!isSupabaseConfigured() || !supabase) {
        toast.error("Database not configured", "Please configure Supabase")
        return
      }

      const [usersRes, stationsRes, pumpsRes, fuelTypesRes, assignmentsRes, shiftsRes, salesRes] =
        await Promise.all([
          supabase.from("users_new").select("*, role:user_roles(*)").order("full_name"),
          supabase.from("stations").select("*").order("station_name"),
          supabase.from("pumps").select("*").order("pump_name"),
          supabase.from("fuel_types").select("*").eq("is_active", true).order("fuel_name"),
          supabase
            .from("attendant_stations")
            .select(
              `
              *,
              user:users_new(user_id, full_name, username, role_id, is_active, mobile_no, role:user_roles(*)),
              station:stations(station_id, station_name, station_code, is_active)
            `
            )
            .order("assigned_at", { ascending: false }),
          supabase
            .from("pump_shifts")
            .select("pump_shift_id, attendant_id, station_id, pump_id, is_closed, total_liters, total_sales")
            .order("pump_shift_id", { ascending: false })
            .limit(500),
          supabase
            .from("sales")
            .select("sale_id, attendant_id, station_id, pump_id, amount, total_amount, liters_sold, payment_method, created_at")
            .order("created_at", { ascending: false })
            .limit(5000),
        ])

      setUsers(usersRes.data || [])
      setStations(stationsRes.data || [])
      setPumps(pumpsRes.data || [])
      setFuelTypes(fuelTypesRes.data || [])
      setShifts(shiftsRes.data || [])
      setSales(salesRes.data || [])

      const mappedAssignments = (assignmentsRes.data || []).map((a: Record<string, unknown>) => ({
        ...(a as unknown as AttendantStation),
        user: a.user ? ({ ...(a.user as Record<string, unknown>), created_at: "" } as StaffUser) : undefined,
      }))
      setAssignments(mappedAssignments)
    } catch (error: unknown) {
      console.error("Error fetching attendants:", error)
      toast.error("Error", getErrorMessage(error, "Failed to load workforce data"))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const openShiftAttendantIds = useMemo(() => {
    return new Set(shifts.filter((s) => !s.is_closed && s.attendant_id).map((s) => Number(s.attendant_id)))
  }, [shifts])

  const handleSaveAssignment = async (data: {
    attendant_id: number
    station_id: number
    station_role: string
    can_view_own_sales: boolean
    can_process_sales: boolean
    can_manage_shift: boolean
    is_primary_station: boolean
    is_active: boolean
  }) => {
    if (!supabase) throw new Error("Database not configured")

    if (selectedAssignment) {
      const { error } = await supabase.from("attendant_stations").update(data).eq("id", selectedAssignment.id)
      if (error) throw error
      toast.success("Assignment Updated", "Station permissions synced cleanly")
    } else {
      const { data: existing } = await supabase
        .from("attendant_stations")
        .select("id")
        .eq("attendant_id", data.attendant_id)
        .eq("station_id", data.station_id)
        .single()
      if (existing) throw new Error("This user is already assigned to this station")

      const { error } = await supabase.from("attendant_stations").insert([data])
      if (error) throw error
      toast.success("Assignment Created", "User linked to station cleanly")
    }
    fetchData()
  }

  const handleDeleteAssignment = async (assignment: AttendantStation) => {
    const userName = assignment.user?.full_name || "Unknown"
    const stationName = assignment.station?.station_name || "Unknown"
    if (!confirm(`Remove "${userName}" from "${stationName}"?`)) return

    try {
      if (!supabase) throw new Error("Database not configured")
      const { error } = await supabase.from("attendant_stations").delete().eq("id", assignment.id)
      if (error) throw error
      toast.success("Assignment Removed", `${userName} unlinked from ${stationName}`)
      fetchData()
    } catch (error: unknown) {
      toast.error("Error", getErrorMessage(error, "Failed to delete assignment"))
    }
  }

  const handleToggleActive = async (assignment: AttendantStation) => {
    try {
      if (!supabase) throw new Error("Database not configured")
      const newStatus = !assignment.is_active
      const { error } = await supabase
        .from("attendant_stations")
        .update({ is_active: newStatus })
        .eq("id", assignment.id)
      if (error) throw error
      toast.success(
        newStatus ? "Assignment Activated" : "Assignment Paused",
        `${assignment.user?.full_name || "Staff"} @ ${assignment.station?.station_name || "Station"}`
      )
      fetchData()
    } catch (error: unknown) {
      toast.error("Error", getErrorMessage(error, "Failed to update link status"))
    }
  }

  const handleTogglePermission = async (
    assignment: AttendantStation,
    field: "can_process_sales" | "can_view_own_sales" | "can_manage_shift"
  ) => {
    try {
      if (!supabase) throw new Error("Database not configured")
      const nextVal = !assignment[field]
      const { error } = await supabase.from("attendant_stations").update({ [field]: nextVal }).eq("id", assignment.id)
      if (error) throw error
      toast.success("Permission Updated", `${assignment.user?.full_name || "User"} capability updated`)
      fetchData()
    } catch (error: unknown) {
      toast.error("Update Failed", getErrorMessage(error, "Could not update permission"))
    }
  }

  const isAttendantUser = useCallback(
    (u: StaffUser) => u.role_id === 2 || (u.role?.role_name || "").toLowerCase().includes("attendant"),
    []
  )

  const handleToggleUserLock = async (targetUser: StaffUser) => {
    if (targetUser.user_id === 1 && targetUser.is_active) {
      toast.error("Protected Account", "Primary Super Admin cannot be locked")
      return
    }
    try {
      if (!supabase) throw new Error("Database not configured")
      const newStatus = !targetUser.is_active
      const { error } = await supabase.from("users_new").update({ is_active: newStatus }).eq("user_id", targetUser.user_id)
      if (error) throw error
      toast.success(
        newStatus ? "POS Access & Alerts Unlocked" : "POS Access & Alerts Locked",
        `${targetUser.full_name} login & Android pop-up notifications ${
          newStatus ? "enabled" : "blocked until next shift starts"
        }`
      )
      fetchData()
    } catch (error: unknown) {
      toast.error("Error", getErrorMessage(error, "Failed to update attendant access"))
    }
  }

  const handlePrintAttendantShiftSummary = async (att: StaffUser) => {
    if (!supabase) return
    const { data, error } = await supabase
      .from("pump_shifts")
      .select(
        "*, pump:pumps(pump_name, fuel_type:fuel_types(fuel_name, color_code, price_per_liter)), shift:shifts(*), attendant:users_new(full_name), station:stations(station_name, station_code)"
      )
      .eq("attendant_id", att.user_id)
      .order("opening_time", { ascending: false })
      .limit(1)
      .maybeSingle()

    if (error || !data) {
      toast.info("No Shift Found", `${att.full_name} has no recorded active or closed pump shifts yet`)
      return
    }
    const ok = await printShiftAuditFromRecord(supabase, data)
    if (!ok) toast.error("Popup Blocked", "Allow browser popups to print Shift Summary Report")
  }

  const handleBulkAttendantLock = async (mode: "off_shift" | "lock_all" | "unlock_all") => {
    if (!supabase) {
      toast.error("Database not configured")
      return
    }
    const targets = users.filter((u) => {
      if (!isAttendantUser(u) || u.user_id === 1) return false
      if (mode === "off_shift") return u.is_active && !openShiftAttendantIds.has(u.user_id)
      if (mode === "lock_all") return u.is_active
      return !u.is_active
    })
    if (targets.length === 0) {
      toast.success("Up to Date", mode === "unlock_all" ? "All attendants are already unlocked." : "No matching attendants.")
      return
    }
    const nextActive = mode === "unlock_all"
    const msg =
      mode === "off_shift"
        ? `Lock ${targets.length} off-shift pump attendant(s) from POS & Web login?`
        : mode === "lock_all"
        ? `Lock ALL ${targets.length} active pump attendant(s) from POS & Web login?`
        : `Unlock ${targets.length} locked pump attendant(s)?`
    if (!confirm(msg)) return

    setBulkLocking(true)
    try {
      const { error } = await supabase
        .from("users_new")
        .update({ is_active: nextActive })
        .in(
          "user_id",
          targets.map((t) => t.user_id)
        )
      if (error) throw error
      toast.success(
        nextActive ? "Bulk Unlock Complete" : "Bulk Lock Applied",
        `${targets.length} attendant(s) ${nextActive ? "unlocked" : "locked"}`
      )
      fetchData()
    } catch (error: unknown) {
      toast.error("Error", getErrorMessage(error, "Bulk security action failed"))
    } finally {
      setBulkLocking(false)
    }
  }

  // Enrich each user with sales, shifts & station assignments
  const salesByAttendant = useMemo(() => {
    const m = new Map<number, { revenue: number; liters: number; txCount: number; mpesaRev: number }>()
    sales.forEach((s) => {
      if (!s.attendant_id) return
      const cur = m.get(s.attendant_id) || { revenue: 0, liters: 0, txCount: 0, mpesaRev: 0 }
      const amt = Number(s.total_amount ?? s.amount ?? 0)
      cur.revenue += amt
      cur.liters += Number(s.liters_sold || 0)
      cur.txCount += 1
      if ((s.payment_method || "").toLowerCase().includes("mpesa")) cur.mpesaRev += amt
      m.set(s.attendant_id, cur)
    })
    return m
  }, [sales])

  const assignmentsByUser = useMemo(() => {
    const m = new Map<number, AttendantStation[]>()
    assignments.forEach((a) => {
      const list = m.get(a.attendant_id) || []
      list.push(a)
      m.set(a.attendant_id, list)
    })
    return m
  }, [assignments])

  const attendantUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return users
      .filter(isAttendantUser)
      .filter((u) => {
        if (accessFilter === "unlocked" && !u.is_active) return false
        if (accessFilter === "locked" && u.is_active) return false
        if (accessFilter === "on_shift" && !openShiftAttendantIds.has(u.user_id)) return false
        if (stationFilter !== "all") {
          const userLinks = assignmentsByUser.get(u.user_id) || []
          if (!userLinks.some((l) => l.station_id === stationFilter)) return false
        }
        if (q) {
          const hay = `${u.full_name} ${u.username} ${u.mobile_no || ""}`.toLowerCase()
          if (!hay.includes(q)) return false
        }
        return true
      })
  }, [users, isAttendantUser, accessFilter, openShiftAttendantIds, stationFilter, assignmentsByUser, searchQuery])

  const filteredAssignments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return assignments.filter((a) => {
      if (stationFilter !== "all" && a.station_id !== stationFilter) return false
      if (accessFilter === "unlocked" && !a.user?.is_active) return false
      if (accessFilter === "locked" && a.user?.is_active) return false
      if (accessFilter === "on_shift" && !openShiftAttendantIds.has(a.attendant_id)) return false
      if (q) {
        const hay = `${a.user?.full_name || ""} ${a.user?.username || ""} ${a.station?.station_name || ""} ${
          a.station?.station_code || ""
        }`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [assignments, stationFilter, accessFilter, openShiftAttendantIds, searchQuery])

  const lockStats = useMemo(() => {
    const allAtts = users.filter(isAttendantUser)
    const unlocked = allAtts.filter((u) => u.is_active).length
    const locked = allAtts.length - unlocked
    const shiftAuthorized = assignments.filter((a) => a.can_manage_shift || a.station_role !== "attendant").length
    let totalAttRevenue = 0
    let totalAttLiters = 0
    let totalAttTx = 0
    salesByAttendant.forEach((v) => {
      totalAttRevenue += v.revenue
      totalAttLiters += v.liters
      totalAttTx += v.txCount
    })
    return {
      totalAtts: allAtts.length,
      unlocked,
      locked,
      onShift: openShiftAttendantIds.size,
      totalLinks: assignments.length,
      activeLinks: assignments.filter((a) => a.is_active).length,
      stationsCovered: new Set(assignments.filter((a) => a.is_active).map((a) => a.station_id)).size,
      shiftAuthorized,
      totalAttRevenue,
      totalAttLiters,
      totalAttTx,
    }
  }, [users, isAttendantUser, assignments, openShiftAttendantIds, salesByAttendant])

  // Charts: Top Attendant Performers + Station Staffing Split
  const leaderboardChartData = useMemo(() => {
    return users
      .filter(isAttendantUser)
      .map((u) => {
        const s = salesByAttendant.get(u.user_id) || { revenue: 0, liters: 0, txCount: 0, mpesaRev: 0 }
        const onShift = openShiftAttendantIds.has(u.user_id)
        return {
          name: u.full_name.split(" ").slice(0, 2).join(" "),
          revenue: Math.round(s.revenue),
          liters: Math.round(s.liters),
          color: !u.is_active ? "#E11D48" : onShift ? "#10B981" : "#2563EB",
        }
      })
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 8)
  }, [users, isAttendantUser, salesByAttendant, openShiftAttendantIds])

  const stationStaffingData = useMemo(() => {
    return stations
      .filter((s) => s.is_active)
      .map((st, idx) => {
        const linked = assignments.filter((a) => a.station_id === st.station_id && a.is_active)
        const activePumps = pumps.filter((p) => p.station_id === st.station_id && p.is_active).length
        return {
          stationId: st.station_id,
          name: st.station_name,
          code: st.station_code,
          staffCount: linked.length,
          pumpCount: activePumps,
          color: STATION_COLORS[idx % STATION_COLORS.length],
        }
      })
  }, [stations, assignments, pumps])

  const getPumpsForStation = (stationId: number) =>
    pumps.filter((p) => p.station_id === stationId && p.is_active).length

  const exportCsv = () => {
    if (attendantUsers.length === 0) {
      toast.info("No Staff", "No matching attendants to export")
      return
    }
    const headers = ["Full_Name", "Username", "Mobile", "POS_Access", "On_Shift", "Assigned_Stations", "Sales_Tx", "Volume_L", "Revenue_KES"]
    const lines = [
      headers.join(","),
      ...attendantUsers.map((u) => {
        const links = (assignmentsByUser.get(u.user_id) || [])
          .filter((l) => l.is_active)
          .map((l) => l.station?.station_code || l.station?.station_name)
          .join(" | ")
        const perf = salesByAttendant.get(u.user_id) || { revenue: 0, liters: 0, txCount: 0 }
        return [
          `"${u.full_name}"`,
          `"${u.username}"`,
          `"${u.mobile_no || ""}"`,
          u.is_active ? "Unlocked" : "Locked",
          openShiftAttendantIds.has(u.user_id) ? "Yes" : "No",
          `"${links || "Unassigned"}"`,
          perf.txCount,
          perf.liters.toFixed(1),
          perf.revenue.toFixed(0),
        ].join(",")
      }),
    ]
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `AlphaEnergy_Attendants_Roster_${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success("CSV Exported", `${attendantUsers.length} attendant record(s) exported`)
  }

  const exportExcel = () => {
    if (attendantUsers.length === 0) {
      toast.info("No Staff", "No matching attendants to export")
      return
    }
    let html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
      body{font-family:'Segoe UI',sans-serif}
      .hdr{background:linear-gradient(135deg,#071426,#1d4ed8);color:#fff;padding:16px;text-align:center}
      table{width:100%;border-collapse:collapse;margin-top:10px}
      th{background:#0f172a;color:#fff;padding:9px;text-align:left;font-size:11px}
      td{padding:8px;border-bottom:1px solid #e2e8f0;font-size:12px}
    </style></head><body>
    <div class="hdr"><h1>ALPHA ENERGY · ATTENDANT ROSTER &amp; POS SECURITY LEDGER</h1><p>Generated ${new Date().toLocaleString()}</p></div>
    <table><thead><tr><th>Attendant</th><th>Username</th><th>POS Status</th><th>Shift State</th><th>Assigned Stations</th><th>Sales Revenue</th></tr></thead><tbody>`
    attendantUsers.forEach((u) => {
      const links = (assignmentsByUser.get(u.user_id) || [])
        .filter((l) => l.is_active)
        .map((l) => l.station?.station_name)
        .join(", ")
      const perf = salesByAttendant.get(u.user_id) || { revenue: 0 }
      html += `<tr><td><b>${u.full_name}</b></td><td>@${u.username}</td><td>${u.is_active ? "Unlocked" : "LOCKED"}</td><td>${
        openShiftAttendantIds.has(u.user_id) ? "ON SHIFT" : "Off Shift"
      }</td><td>${links || "Unassigned"}</td><td><b>${formatCurrency(perf.revenue)}</b></td></tr>`
    })
    html += `</tbody></table></body></html>`
    const blob = new Blob([html], { type: "application/vnd.ms-excel" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `AlphaEnergy_Attendants_${new Date().toISOString().slice(0, 10)}.xls`
    a.click()
    URL.revokeObjectURL(url)
    toast.success("Excel Exported", `${attendantUsers.length} attendant record(s) exported`)
  }

  return (
    <DashboardLayout>
      <div className="space-y-5">
        {/* 1. FLOATING PEARL-AURORA HEADER */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[26px] border border-white shadow-[0_10px_36px_rgba(15,40,95,0.08)] p-5 space-y-4 no-print">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className="w-12 h-12 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-lg"
                style={{ background: "linear-gradient(135deg, #071426 0%, #4f46e5 55%, #10b981 100%)" }}
              >
                <Users className="w-6 h-6 text-emerald-300" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight truncate">
                    Forecourt Attendants &amp; Access Command Center
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10.5px] font-black">
                    <Sparkles className="w-3 h-3" /> {lockStats.onShift} On Shift · {lockStats.unlocked} Unlocked · {lockStats.activeLinks} Branch Links
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Control mobile APK &amp; web Quick PIN login locks, bind staff to forecourt stations, and track real-time shift sales
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/dashboard/shifts"
                className="px-3 py-1.5 rounded-full bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border border-cyan-200 text-xs font-bold transition"
              >
                Pump Shifts
              </Link>
              <Link
                href="/dashboard/users"
                className="px-3 py-1.5 rounded-full bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold transition"
              >
                User Accounts
              </Link>
              <Link
                href="/dashboard/payroll"
                className="px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition"
              >
                Payroll
              </Link>
              <Button
                variant="outline"
                size="sm"
                onClick={exportExcel}
                className="rounded-full text-xs font-bold border-emerald-200 text-emerald-700 hover:bg-emerald-50"
              >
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
                  setSelectedAssignment(null)
                  setModalDefaultUser(undefined)
                  setModalDefaultStation(undefined)
                  setShowFormModal(true)
                }}
                className="rounded-full bg-gradient-to-r from-[#071426] via-blue-700 to-emerald-600 text-white text-xs font-black shadow-md hover:opacity-95"
              >
                <Plus className="w-4 h-4 mr-1" /> Assign Staff
              </Button>
            </div>
          </div>
        </div>

        {/* 2. 6-CARD LIVE TELEMETRY HERO STRIP */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
          <UltraHeroCard
            variant="emerald"
            icon={<Unlock className="w-4 h-4" />}
            label="POS Unlocked"
            value={lockStats.unlocked}
            badge={`${lockStats.totalAtts > 0 ? Math.round((lockStats.unlocked / lockStats.totalAtts) * 100) : 0}% Roster`}
            sublabel={`Out of ${lockStats.totalAtts} pump attendants`}
            onClick={() => setAccessFilter(accessFilter === "unlocked" ? "all" : "unlocked")}
            trendSeries={[lockStats.totalAtts, lockStats.unlocked]}
          />
          <UltraHeroCard
            variant={lockStats.locked > 0 ? "rose" : "blue"}
            icon={<Lock className="w-4 h-4" />}
            label="POS Locked"
            value={lockStats.locked}
            badge={lockStats.locked > 0 ? "Blocked" : "All Open"}
            sublabel="PIN & password disabled"
            onClick={() => setAccessFilter(accessFilter === "locked" ? "all" : "locked")}
          />
          <UltraHeroCard
            variant="cyan"
            icon={<Activity className="w-4 h-4" />}
            label="Live On Shift"
            value={lockStats.onShift}
            badge="Active Pumps"
            sublabel="Open pump_shifts right now"
            onClick={() => setAccessFilter(accessFilter === "on_shift" ? "all" : "on_shift")}
          />
          <UltraHeroCard
            variant="blue"
            icon={<Link2 className="w-4 h-4" />}
            label="Station Bindings"
            value={lockStats.activeLinks}
            badge={`${lockStats.stationsCovered} Branches`}
            sublabel={`${lockStats.totalLinks} total assignments`}
            onClick={() => setViewMode("assignments")}
            trendSeries={stationStaffingData.map((s) => s.staffCount)}
          />
          <UltraHeroCard
            variant="purple"
            icon={<TrendingUp className="w-4 h-4" />}
            label="Attendant Sales"
            value={formatCurrency(lockStats.totalAttRevenue)}
            badge={`${lockStats.totalAttTx.toLocaleString()} Tx`}
            sublabel={`${Math.round(lockStats.totalAttLiters).toLocaleString()} L dispensed`}
            trendSeries={leaderboardChartData.map((d) => d.revenue)}
          />
          <UltraHeroCard
            variant="amber"
            icon={<Shield className="w-4 h-4" />}
            label="Shift Authority"
            value={lockStats.shiftAuthorized}
            badge="Clearance"
            sublabel="Supervisors & shift leads"
          />
        </div>

        {/* 3. RECHARTS PERFORMANCE & BRANCH STAFFING ANALYTICS */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 no-print">
          <Card className="lg:col-span-7 border-blue-100/80 bg-white/95 shadow-sm rounded-[24px]">
            <CardHeader className="pb-2 flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-black text-slate-900 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-blue-600" />
                Attendant Sales Leaderboard (Live POS Attribution)
              </CardTitle>
              <div className="flex items-center gap-2 text-[10px] font-bold">
                <span className="inline-flex items-center gap-1 text-emerald-700">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" /> On Shift
                </span>
                <span className="inline-flex items-center gap-1 text-blue-700">
                  <span className="w-2 h-2 rounded-full bg-blue-600" /> Off Shift
                </span>
                <span className="inline-flex items-center gap-1 text-rose-700">
                  <span className="w-2 h-2 rounded-full bg-rose-600" /> Locked
                </span>
              </div>
            </CardHeader>
            <CardContent>
              <div className="h-56">
                {leaderboardChartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={leaderboardChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#475569", fontWeight: 600 }} />
                      <YAxis
                        tick={{ fontSize: 11, fill: "#475569" }}
                        tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}K` : String(v))}
                      />
                      <Tooltip formatter={(v: unknown) => formatCurrency(Number(v || 0))} />
                      <Bar dataKey="revenue" radius={[10, 10, 0, 0]} name="Sales Revenue">
                        {leaderboardChartData.map((entry, idx) => (
                          <Cell key={idx} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">
                    No attendant sales recorded yet
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-5 border-indigo-100/80 bg-white/95 shadow-sm rounded-[24px]">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-indigo-600" />
                Workforce Distribution Across Stations
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div className="h-44">
                  {stationStaffingData.some((d) => d.staffCount > 0) ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <RechartsPie>
                        <Pie
                          data={stationStaffingData.filter((d) => d.staffCount > 0)}
                          dataKey="staffCount"
                          cx="50%"
                          cy="50%"
                          innerRadius={40}
                          outerRadius={68}
                          paddingAngle={3}
                        >
                          {stationStaffingData
                            .filter((d) => d.staffCount > 0)
                            .map((entry, i) => (
                              <Cell key={i} fill={entry.color} />
                            ))}
                        </Pie>
                        <Tooltip formatter={(v: unknown) => `${v} assigned staff`} />
                      </RechartsPie>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-full flex items-center justify-center text-xs text-slate-400 text-center">
                      Assign staff to stations to map branch coverage
                    </div>
                  )}
                </div>
                <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                  {stationStaffingData.map((st) => (
                    <button
                      key={st.stationId}
                      type="button"
                      onClick={() => setStationFilter(stationFilter === st.stationId ? "all" : st.stationId)}
                      className={`w-full flex items-center justify-between text-xs px-2.5 py-2 rounded-xl border transition ${
                        stationFilter === st.stationId
                          ? "bg-indigo-50 border-indigo-400"
                          : "bg-[#f8fbff] border-slate-100 hover:border-indigo-200"
                      }`}
                    >
                      <span className="flex items-center gap-1.5 font-bold text-slate-800 truncate">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: st.color }} />
                        <span className="truncate">{st.name}</span>
                      </span>
                      <span className="font-mono font-black text-slate-900 shrink-0 ml-2">
                        {st.staffCount}s / {st.pumpCount}p
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 4. DEEP NAVY POS SECURITY LOCK COMMAND CONSOLE */}
        <div
          className="rounded-[24px] p-5 text-white shadow-[0_14px_40px_rgba(7,20,38,0.22)] border border-white/10 no-print"
          style={{ background: "linear-gradient(135deg, #071426 0%, #0d2240 55%, #064e3b 100%)" }}
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
                  <Shield className="w-4 h-4 text-emerald-300" />
                </div>
                <h2 className="text-base font-black tracking-tight">POS &amp; Mobile Quick-PIN Lock Console</h2>
                <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-[10.5px] font-black text-emerald-300 border border-white/15">
                  {lockStats.unlocked} Unlocked · {lockStats.locked} Locked
                </span>
              </div>
              <p className="text-xs text-slate-300">
                Instantly restrict off-shift pump attendants from logging into Android APK terminals or Web POS (Super Admin user #1 is always protected).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                loading={bulkLocking}
                onClick={() => handleBulkAttendantLock("off_shift")}
                className="rounded-full bg-white/15 hover:bg-white/25 text-white border-white/25 text-xs font-bold"
              >
                <Lock className="w-3.5 h-3.5 mr-1 text-amber-300" /> Lock Off-Shift Staff
              </Button>
              <Button
                variant="outline"
                size="sm"
                loading={bulkLocking}
                onClick={() => handleBulkAttendantLock("lock_all")}
                className="rounded-full bg-rose-500/85 hover:bg-rose-600 text-white border-rose-300/40 text-xs font-bold"
              >
                <Lock className="w-3.5 h-3.5 mr-1" /> Lock All Attendants
              </Button>
              <Button
                variant="outline"
                size="sm"
                loading={bulkLocking}
                onClick={() => handleBulkAttendantLock("unlock_all")}
                className="rounded-full bg-emerald-500/85 hover:bg-emerald-600 text-white border-emerald-300/40 text-xs font-bold"
              >
                <Unlock className="w-3.5 h-3.5 mr-1" /> Unlock All
              </Button>
            </div>
          </div>
        </div>

        {/* 5. MULTI-FACET FILTER & VIEW MODE BAR */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[22px] border border-white shadow-sm p-4 space-y-3 no-print">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "all", label: `All Staff (${lockStats.totalAtts})` },
                  { id: "unlocked", label: `Unlocked (${lockStats.unlocked})` },
                  { id: "locked", label: `Locked (${lockStats.locked})` },
                  { id: "on_shift", label: `On Shift Now (${lockStats.onShift})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setAccessFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition ${
                    accessFilter === tab.id
                      ? "bg-[#071426] text-white shadow-sm"
                      : "bg-[#f4f7fc] text-slate-600 hover:bg-blue-50 hover:text-blue-700"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 bg-[#f4f7fc] p-1 rounded-full border border-slate-200">
              {[
                { id: "roster" as const, label: `Roster & Telemetry (${attendantUsers.length})`, icon: LayoutGrid },
                { id: "assignments" as const, label: `Assignments (${filteredAssignments.length})`, icon: List },
                { id: "coverage" as const, label: "Branch Coverage", icon: Building2 },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setViewMode(m.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold transition ${
                    viewMode === m.id ? "bg-white text-[#071426] shadow-sm" : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  <m.icon className="w-3.5 h-3.5" /> {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="relative sm:col-span-2">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search full name, @username, mobile number, PIN suffix, or station..."
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold outline-none focus:bg-white focus:border-blue-500"
              />
            </div>
            <select
              value={stationFilter}
              onChange={(e) => setStationFilter(e.target.value === "all" ? "all" : Number(e.target.value))}
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-bold text-slate-700 outline-none focus:border-blue-500"
            >
              <option value="all">Filter: All Forecourt Stations</option>
              {stations.map((st) => (
                <option key={st.station_id} value={st.station_id}>
                  {st.station_code} · {st.station_name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 6. WORKSPACE BODY (3 VIEWS) */}
        {loading ? (
          <div className="bg-white/95 rounded-[24px] p-16 flex items-center justify-center shadow-sm">
            <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
          </div>
        ) : viewMode === "roster" ? (
          attendantUsers.length === 0 ? (
            <div className="bg-white/95 rounded-[24px] p-14 text-center shadow-sm">
              <Users className="w-12 h-12 mx-auto mb-3 text-slate-300" />
              <p className="text-base font-bold text-slate-800">No pump attendants match current filters</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {attendantUsers.map((att) => {
                const onShift = openShiftAttendantIds.has(att.user_id)
                const links = assignmentsByUser.get(att.user_id) || []
                const activeLinks = links.filter((l) => l.is_active)
                const perf = salesByAttendant.get(att.user_id) || { revenue: 0, liters: 0, txCount: 0, mpesaRev: 0 }
                const mpesaPct = perf.revenue > 0 ? Math.round((perf.mpesaRev / perf.revenue) * 100) : 0
                const pinDigits = (att.mobile_no || "").replace(/\D/g, "")
                const pinPreview = pinDigits.length >= 9 ? pinDigits.slice(-4) : null

                return (
                  <div
                    key={att.user_id}
                    className={`rounded-[24px] border bg-white shadow-[0_8px_28px_rgba(15,23,42,0.06)] hover:shadow-[0_14px_38px_rgba(7,20,38,0.12)] transition-all overflow-hidden flex flex-col ${
                      att.is_active ? "border-slate-200/90" : "border-rose-300 bg-rose-50/25"
                    }`}
                  >
                    <div
                      className="h-1.5 w-full"
                      style={{
                        background: !att.is_active
                          ? "linear-gradient(90deg, #e11d48, #f43f5e)"
                          : onShift
                          ? "linear-gradient(90deg, #10b981, #06b6d4)"
                          : "linear-gradient(90deg, #1d4ed8, #4f46e5)",
                      }}
                    />

                    <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                      {/* Header */}
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-12 h-12 rounded-2xl flex items-center justify-center font-black text-lg text-white shrink-0 shadow-md ${
                              !att.is_active
                                ? "bg-gradient-to-br from-rose-500 to-rose-700"
                                : onShift
                                ? "bg-gradient-to-br from-emerald-500 to-teal-700"
                                : "bg-gradient-to-br from-[#071426] to-blue-700"
                            }`}
                          >
                            {att.full_name.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h3 className="font-black text-base text-slate-900 truncate">{att.full_name}</h3>
                              {onShift && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black border border-emerald-200">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> ON SHIFT
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 truncate mt-0.5">
                              @{att.username}
                              {pinPreview ? ` · Quick PIN ${pinPreview}` : ""}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleToggleUserLock(att)}
                          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-black border transition shrink-0 ${
                            att.is_active
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200"
                              : "bg-rose-600 text-white border-rose-600 hover:bg-emerald-600 hover:border-emerald-600"
                          }`}
                          title={att.is_active ? "Click to LOCK POS access" : "Click to UNLOCK POS access"}
                        >
                          {att.is_active ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                          {att.is_active ? "Unlocked" : "Locked"}
                        </button>
                      </div>

                      {/* Performance Trio */}
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="p-2.5 rounded-xl bg-[#f8fbff] border border-slate-100">
                          <p className="text-[10px] font-bold uppercase text-slate-400">Revenue</p>
                          <p className="text-xs font-black text-slate-900 mt-0.5 truncate">{formatCurrency(perf.revenue)}</p>
                        </div>
                        <div className="p-2.5 rounded-xl bg-[#f8fbff] border border-slate-100">
                          <p className="text-[10px] font-bold uppercase text-slate-400">Volume</p>
                          <p className="text-xs font-black text-slate-900 mt-0.5">{Math.round(perf.liters).toLocaleString()} L</p>
                        </div>
                        <div className="p-2.5 rounded-xl bg-[#f8fbff] border border-slate-100">
                          <p className="text-[10px] font-bold uppercase text-slate-400">M-Pesa Mix</p>
                          <p className="text-xs font-black text-emerald-700 mt-0.5 flex items-center justify-center gap-0.5">
                            <Smartphone className="w-3 h-3" /> {mpesaPct}%
                          </p>
                        </div>
                      </div>

                      {/* Assigned Station Chips */}
                      <div className="space-y-1.5">
                        <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                          Assigned Branches ({activeLinks.length})
                        </p>
                        {activeLinks.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {activeLinks.map((lnk) => (
                              <button
                                key={lnk.id}
                                type="button"
                                onClick={() => {
                                  setSelectedAssignment(lnk)
                                  setShowFormModal(true)
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-[11px] font-bold text-blue-800 transition"
                              >
                                <Building2 className="w-3 h-3" />
                                {lnk.station?.station_name || "Branch"}
                                {lnk.is_primary_station && <Star className="w-2.5 h-2.5 text-amber-500 fill-amber-400" />}
                              </button>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-amber-700 font-semibold">Not bound to any active station yet</p>
                        )}
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedAssignment(null)
                            setModalDefaultUser(att.user_id)
                            setModalDefaultStation(undefined)
                            setShowFormModal(true)
                          }}
                          className="flex-1 py-2 px-3 rounded-xl bg-slate-900 hover:bg-blue-700 text-white text-xs font-bold transition flex items-center justify-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" /> Assign Station
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePrintAttendantShiftSummary(att)}
                          className="py-2 px-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold transition inline-flex items-center gap-1"
                          title="Auto-fill & Print Attendant Shift Summary Report from DB"
                        >
                          <Printer className="w-3.5 h-3.5" /> Summary
                        </button>
                        <Link
                          href="/dashboard/shifts"
                          className="py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition"
                        >
                          Shifts
                        </Link>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )
        ) : viewMode === "assignments" ? (
          <Card className="rounded-[24px] border-white shadow-sm overflow-hidden bg-white">
            <CardContent className="p-0">
              {filteredAssignments.length === 0 ? (
                <div className="text-center py-14 text-slate-500">
                  <Link2 className="w-12 h-12 mx-auto mb-3 text-slate-300" />
                  <p className="font-bold text-slate-800">No station assignments match current filter</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[960px]">
                    <thead>
                      <tr className="bg-[#071426] text-white text-[11px] uppercase tracking-wider">
                        <th className="py-3.5 px-4 text-left">Staff Member</th>
                        <th className="py-3.5 px-4 text-left">Forecourt Station</th>
                        <th className="py-3.5 px-4 text-left">Branch Role</th>
                        <th className="py-3.5 px-4 text-center">Inline Permissions</th>
                        <th className="py-3.5 px-4 text-center">Branch &amp; POS Lock</th>
                        <th className="py-3.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {filteredAssignments.map((assignment) => {
                        const onShift = openShiftAttendantIds.has(assignment.attendant_id)
                        return (
                          <tr key={assignment.id} className="hover:bg-slate-50/90 transition">
                            <td className="py-3.5 px-4">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#071426] to-blue-700 flex items-center justify-center font-black text-white">
                                  {assignment.user?.full_name?.charAt(0) || "?"}
                                </div>
                                <div>
                                  <div className="flex items-center gap-1.5">
                                    <p className="font-black text-slate-900 text-sm">
                                      {assignment.user?.full_name || "Unknown"}
                                    </p>
                                    {onShift && (
                                      <span className="px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[9.5px] font-black">
                                        ON SHIFT
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-slate-500">@{assignment.user?.username || "—"}</p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 px-4">
                              <p className="font-bold text-slate-900">{assignment.station?.station_name || "—"}</p>
                              <p className="text-[11px] text-slate-500">
                                {assignment.station?.station_code} · {getPumpsForStation(assignment.station_id)} active pumps
                              </p>
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={`px-2.5 py-1 rounded-full text-[11px] font-black capitalize ${
                                    assignment.station_role === "manager"
                                      ? "bg-purple-100 text-purple-800"
                                      : assignment.station_role === "supervisor"
                                      ? "bg-blue-100 text-blue-800"
                                      : "bg-slate-100 text-slate-700"
                                  }`}
                                >
                                  {assignment.station_role}
                                </span>
                                {assignment.is_primary_station && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">
                                    <Star className="w-2.5 h-2.5 fill-amber-500 text-amber-500" /> Primary
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-center">
                              <div className="flex items-center justify-center gap-1.5 flex-wrap">
                                {(
                                  [
                                    { key: "can_process_sales" as const, label: "Sales" },
                                    { key: "can_view_own_sales" as const, label: "View" },
                                    { key: "can_manage_shift" as const, label: "Shifts" },
                                  ] as const
                                ).map((perm) => (
                                  <button
                                    key={perm.key}
                                    type="button"
                                    onClick={() => handleTogglePermission(assignment, perm.key)}
                                    className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold border transition ${
                                      assignment[perm.key]
                                        ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                                        : "bg-slate-50 text-slate-400 border-slate-200 hover:text-slate-700"
                                    }`}
                                    title={`Click to toggle ${perm.label}`}
                                  >
                                    {perm.label}
                                  </button>
                                ))}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-center">
                              <div className="flex flex-col items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleToggleActive(assignment)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                    assignment.is_active
                                      ? "bg-emerald-100 text-emerald-700"
                                      : "bg-rose-100 text-rose-700"
                                  }`}
                                >
                                  {assignment.is_active ? (
                                    <>
                                      <CheckCircle className="w-3 h-3" /> Link Active
                                    </>
                                  ) : (
                                    <>
                                      <XCircle className="w-3 h-3" /> Link Disabled
                                    </>
                                  )}
                                </button>
                                {assignment.user && (
                                  <button
                                    type="button"
                                    onClick={() => handleToggleUserLock(assignment.user!)}
                                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border ${
                                      assignment.user.is_active
                                        ? "bg-blue-50 text-blue-700 border-blue-200"
                                        : "bg-rose-600 text-white border-rose-600"
                                    }`}
                                  >
                                    {assignment.user.is_active ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                                    {assignment.user.is_active ? "POS Unlocked" : "POS Locked"}
                                  </button>
                                )}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedAssignment(assignment)
                                    setShowFormModal(true)
                                  }}
                                  className="p-2 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700"
                                  title="Edit Assignment"
                                >
                                  <Edit className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteAssignment(assignment)}
                                  className="p-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700"
                                  title="Remove Assignment"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        ) : (
          /* Branch Staffing Coverage Matrix */
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {stations
              .filter((s) => s.is_active)
              .map((station) => {
                const stPumps = pumps.filter((p) => p.station_id === station.station_id && p.is_active)
                const stLinks = assignments.filter((a) => a.station_id === station.station_id && a.is_active)
                return (
                  <Card key={station.station_id} className="rounded-[24px] border-white shadow-sm bg-white overflow-hidden">
                    <CardHeader className="bg-gradient-to-r from-[#071426] to-[#0f294a] text-white py-4">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <CardTitle className="text-sm font-black flex items-center gap-2 text-white">
                            <Building2 className="w-4 h-4 text-emerald-300" />
                            {station.station_name}
                          </CardTitle>
                          <p className="text-[11px] text-slate-300 mt-0.5">
                            Code: {station.station_code} · {stPumps.length} active dispenser(s)
                          </p>
                        </div>
                        <Button
                          size="sm"
                          onClick={() => {
                            setSelectedAssignment(null)
                            setModalDefaultUser(undefined)
                            setModalDefaultStation(station.station_id)
                            setShowFormModal(true)
                          }}
                          className="rounded-full bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold"
                        >
                          <Plus className="w-3.5 h-3.5 mr-1" /> Add Staff
                        </Button>
                      </div>
                    </CardHeader>
                    <CardContent className="p-4 space-y-3">
                      <div className="flex flex-wrap gap-1.5">
                        {stPumps.length > 0 ? (
                          stPumps.map((p) => {
                            const f = fuelTypes.find((ft) => ft.fuel_type_id === p.fuel_type_id)
                            return (
                              <span
                                key={p.pump_id}
                                className="px-2.5 py-1 rounded-lg bg-[#f8fbff] border border-slate-200 text-[11px] font-bold text-slate-700"
                              >
                                {p.pump_name} {f ? `· ${f.fuel_name}` : ""}
                              </span>
                            )
                          })
                        ) : (
                          <span className="text-xs text-slate-400">No pumps registered</span>
                        )}
                      </div>

                      <div className="pt-2 border-t border-slate-100 space-y-2">
                        <p className="text-[10.5px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1">
                          <UserCheck className="w-3.5 h-3.5 text-emerald-600" /> Assigned Personnel ({stLinks.length})
                        </p>
                        {stLinks.length > 0 ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {stLinks.map((lnk) => (
                              <div
                                key={lnk.id}
                                className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <p className="text-xs font-black text-slate-900 truncate">
                                    {lnk.user?.full_name || "Unknown"}
                                  </p>
                                  <p className="text-[10px] text-slate-500 capitalize">
                                    {lnk.station_role} {lnk.is_primary_station ? "· Primary" : ""}
                                  </p>
                                </div>
                                {lnk.user && (
                                  <button
                                    type="button"
                                    onClick={() => handleToggleUserLock(lnk.user!)}
                                    className={`p-1.5 rounded-lg border text-[10px] font-bold ${
                                      lnk.user.is_active
                                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                        : "bg-rose-600 text-white border-rose-600"
                                    }`}
                                    title={lnk.user.is_active ? "POS Unlocked" : "POS Locked"}
                                  >
                                    {lnk.user.is_active ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-amber-700 font-semibold">
                            No staff bound to this branch yet — click &quot;Add Staff&quot;.
                          </p>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
          </div>
        )}
      </div>

      {showFormModal && (
        <AssignmentFormModal
          users={users}
          stations={stations}
          pumps={pumps}
          fuelTypes={fuelTypes}
          assignment={selectedAssignment}
          defaultAttendantId={modalDefaultUser}
          defaultStationId={modalDefaultStation}
          onSave={handleSaveAssignment}
          onClose={() => {
            setShowFormModal(false)
            setSelectedAssignment(null)
            setModalDefaultUser(undefined)
            setModalDefaultStation(undefined)
          }}
        />
      )}
    </DashboardLayout>
  )
}
