"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  Archive,
  CalendarClock,
  CheckCircle2,
  Clock,
  Copy,
  Database,
  Download,
  FileArchive,
  FileCheck2,
  FileCode2,
  FileSpreadsheet,
  HardDrive,
  History,
  Lock,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Upload,
  X,
} from "lucide-react"
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { UltraHeroCard } from "@/components/ui/ultra-hero-card"
import { toast } from "@/components/ui/toast"
import { formatDateTime, getErrorMessage } from "@/lib/utils"
import { getActiveDbSchema } from "@/lib/supabase"
import {
  BACKUP_CATEGORIES,
  type BackupCategory,
  type BackupFormat,
  type BackupFrequency,
  type BackupHistoryEntry,
  type BackupScheduleConfig,
  type InspectedArchiveEntry,
  type TableInspectInfo,
  computeNextBackupDue,
  formatBytes,
  inspectCompressedBackupFile,
} from "@/lib/backup-catalog"
import { AlphaPlusWaveSvg } from "@/components/suppliers/supplier-icons"

function DatabaseVault3DIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="bkpCylGrad" x1="4" y1="3" x2="24" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="55%" stopColor="#bae6fd" />
          <stop offset="100%" stopColor="#34d399" />
        </linearGradient>
      </defs>
      <ellipse cx="14" cy="7" rx="8.5" ry="3.2" fill="url(#bkpCylGrad)" />
      <path d="M5.5 7V13.5C5.5 15.3 9.3 16.7 14 16.7C18.7 16.7 22.5 15.3 22.5 13.5V7" fill="url(#bkpCylGrad)" opacity="0.88" />
      <path d="M5.5 13.5V20.5C5.5 22.3 9.3 23.7 14 23.7C18.7 23.7 22.5 22.3 22.5 20.5V13.5" fill="url(#bkpCylGrad)" opacity="0.72" />
      <ellipse cx="14" cy="7" rx="5.5" ry="1.6" fill="#1d4ed8" opacity="0.3" />
    </svg>
  )
}

function ZipCompress3DIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <rect x="4" y="4" width="20" height="20" rx="4" fill="#fef3c7" stroke="#f59e0b" strokeWidth="1.4" />
      <rect x="11.5" y="4" width="5" height="20" fill="#fde68a" />
      <path d="M12.5 7.5H15.5M12.5 10.5H15.5M12.5 13.5H15.5" stroke="#b45309" strokeWidth="1.6" strokeLinecap="round" />
      <rect x="11" y="16.5" width="6" height="4.5" rx="1.2" fill="#d97706" />
    </svg>
  )
}

export default function DatabaseBackupPage() {
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [savingSchedule, setSavingSchedule] = useState(false)
  const [activeSchema, setActiveSchema] = useState("public")
  const [canCrossSchema, setCanCrossSchema] = useState(false)
  const [canExportCredentials, setCanExportCredentials] = useState(false)

  const [tables, setTables] = useState<TableInspectInfo[]>([])
  const [history, setHistory] = useState<BackupHistoryEntry[]>([])
  const [schedule, setSchedule] = useState<BackupScheduleConfig>({
    frequency: "daily",
    preferredFormat: "zip",
    includeCsv: true,
    includeSql: true,
    remindOnDue: true,
  })

  // Tabs & filters
  const [activeTab, setActiveTab] = useState<"backup" | "tables" | "verify" | "schedule">("backup")
  const [searchQuery, setSearchQuery] = useState("")
  const [categoryFilter, setCategoryFilter] = useState<"all" | BackupCategory>("all")

  // Export configuration
  const [format, setFormat] = useState<BackupFormat>("zip")
  const [includeCsv, setIncludeCsv] = useState(true)
  const [includeSql, setIncludeSql] = useState(true)
  const [includeCredentials, setIncludeCredentials] = useState(false)
  const [selectedCategories, setSelectedCategories] = useState<BackupCategory[]>([...BACKUP_CATEGORIES])
  const [lastDownloadReceipt, setLastDownloadReceipt] = useState<{
    filename: string
    rawBytes: number
    compressedBytes: number
    ratioPct: number
    sha256: string
    totalRows: number
    tableCount: number
  } | null>(null)

  // Archive Verifier state
  const [inspectingFile, setInspectingFile] = useState(false)
  const [inspectedFileName, setInspectedFileName] = useState("")
  const [inspectedResult, setInspectedResult] = useState<{
    kind: "zip" | "gzip"
    sha256: string
    rawSizeBytes: number
    manifest: Record<string, unknown> | null
    entries: InspectedArchiveEntry[]
  } | null>(null)
  const [previewEntryName, setPreviewEntryName] = useState<string | null>(null)

  const [objectLockConfig, setObjectLockConfig] = useState<{
    configured: boolean
    provider: string
    bucket: string
    retentionDays: number
    lockMode: string
    encryptionConfigured: boolean
  } | null>(null)
  const [pushingWorm, setPushingWorm] = useState(false)
  const [testingRestore, setTestingRestore] = useState(false)
  const [restoreTestReport, setRestoreTestReport] = useState<{
    ok: boolean
    verifiedTables: number
    verifiedRows: number
    durationMs: number
    sha256: string
    errors: string[]
  } | null>(null)

  const fetchInventory = useCallback(async (overrideSchema?: string) => {
    setLoading(true)
    try {
      const targetSchema = overrideSchema || getActiveDbSchema() || "public"
      setActiveSchema(targetSchema)
      const res = await fetch(`/api/backup?mode=inspect&schema=${encodeURIComponent(targetSchema)}`, {
        cache: "no-store",
        headers: { "x-db-schema": targetSchema },
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Failed inspecting backup inventory")
      }
      setActiveSchema(data.schema || targetSchema)
      setCanCrossSchema(Boolean(data.canCrossSchema))
      setCanExportCredentials(Boolean(data.canExportCredentials))
      setTables((data.tables || []) as TableInspectInfo[])
      setHistory((data.history || []) as BackupHistoryEntry[])
      if (data.objectLockConfig) {
        setObjectLockConfig(data.objectLockConfig)
      }
      if (data.schedule) {
        setSchedule(data.schedule as BackupScheduleConfig)
        setFormat((data.schedule.preferredFormat as BackupFormat) || "zip")
        setIncludeCsv(data.schedule.includeCsv !== false)
        setIncludeSql(data.schedule.includeSql !== false)
      }
    } catch (err) {
      toast.error("Backup Inventory Error", getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchInventory()
  }, [fetchInventory])

  const stats = useMemo(() => {
    const activeTables = tables.filter((t) => t.exists)
    const totalRows = activeTables.reduce((s, t) => s + t.rowCount, 0)
    const rawBytes = activeTables.reduce((s, t) => s + t.estRawBytes, 0)
    const compressedBytes = activeTables.reduce((s, t) => s + t.estCompressedBytes, 0)
    const selectedTables = activeTables.filter((t) => selectedCategories.includes(t.category))
    const selectedRows = selectedTables.reduce((s, t) => s + t.rowCount, 0)
    const selectedRawBytes = selectedTables.reduce((s, t) => s + t.estRawBytes, 0)
    const selectedCompBytes = selectedTables.reduce((s, t) => s + t.estCompressedBytes, 0)
    const latestHistory = history[0] || null
    const health = computeNextBackupDue(latestHistory?.createdAt, schedule.frequency)

    return {
      activeTablesCount: activeTables.length,
      catalogCount: tables.length,
      totalRows,
      rawBytes,
      compressedBytes,
      selectedTablesCount: selectedTables.length,
      selectedRows,
      selectedRawBytes,
      selectedCompBytes,
      latestHistory,
      health,
    }
  }, [tables, selectedCategories, history, schedule.frequency])

  const categoryChartData = useMemo(() => {
    return BACKUP_CATEGORIES.map((cat) => {
      const catTables = tables.filter((t) => t.category === cat)
      return {
        name: cat.split(" ")[0],
        fullName: cat,
        Rows: catTables.reduce((s, t) => s + t.rowCount, 0),
        RawKB: Math.round(catTables.reduce((s, t) => s + t.estRawBytes, 0) / 1024),
        ZipKB: Math.round(catTables.reduce((s, t) => s + t.estCompressedBytes, 0) / 1024),
      }
    })
  }, [tables])

  const filteredTables = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return tables.filter((t) => {
      if (categoryFilter !== "all" && t.category !== categoryFilter) return false
      if (!q) return true
      return (
        t.name.toLowerCase().includes(q) ||
        t.label.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
      )
    })
  }, [tables, categoryFilter, searchQuery])

  const toggleCategory = (cat: BackupCategory) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    )
  }

  const runCompressedBackup = async (opts?: {
    overrideFormat?: BackupFormat
    singleTableName?: string
  }) => {
    const targetFormat = opts?.overrideFormat || format
    if (!opts?.singleTableName && selectedCategories.length === 0) {
      toast.error("Select Modules", "Pick at least one database module category to back up.")
      return
    }

    setExporting(true)
    try {
      const res = await fetch("/api/backup", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-db-schema": activeSchema,
        },
        body: JSON.stringify({
          schema: activeSchema,
          format: targetFormat,
          categories: opts?.singleTableName ? undefined : selectedCategories,
          tables: opts?.singleTableName ? [opts.singleTableName] : undefined,
          includeCsv,
          includeSql,
          includeCredentials: includeCredentials && canExportCredentials,
        }),
      })

      if (!res.ok) {
        const errJson = await res.json().catch(() => null)
        throw new Error(errJson?.error || `Backup failed with status ${res.status}`)
      }

      const blob = await res.blob()
      const filename =
        res.headers.get("X-Backup-Filename") ||
        `alphaplus_${activeSchema}_backup.${targetFormat === "zip" ? "zip" : targetFormat === "gzip" ? "json.gz" : "sql.gz"}`
      const rawBytes = Number(res.headers.get("X-Backup-Raw-Bytes") || blob.size)
      const compressedBytes = Number(res.headers.get("X-Backup-Compressed-Bytes") || blob.size)
      const ratioPct = Number(res.headers.get("X-Backup-Ratio") || 0)
      const sha256 = res.headers.get("X-Backup-Sha256") || ""
      const totalRows = Number(res.headers.get("X-Backup-Total-Rows") || 0)
      const tableCount = Number(res.headers.get("X-Backup-Table-Count") || 0)

      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)

      setLastDownloadReceipt({
        filename,
        rawBytes,
        compressedBytes,
        ratioPct,
        sha256,
        totalRows,
        tableCount,
      })

      toast.success(
        "Compressed Backup Downloaded!",
        `${filename} (${formatBytes(rawBytes)} -> ${formatBytes(compressedBytes)}, ${ratioPct}% smaller)`
      )

      await fetchInventory(activeSchema)
    } catch (err) {
      toast.error("Backup Failed", getErrorMessage(err))
    } finally {
      setExporting(false)
    }
  }

  const pushOffsiteWormBackup = async () => {
    setPushingWorm(true)
    try {
      const res = await fetch("/api/backup", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-db-schema": activeSchema,
        },
        body: JSON.stringify({
          schema: activeSchema,
          format,
          categories: selectedCategories,
          includeCsv,
          includeSql,
          includeCredentials: includeCredentials && canExportCredentials,
          pushToObjectLock: true,
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Object-Lock upload failed")
      }
      const up = data.upload
      toast.success(
        "Immutable WORM Off-Site Backup Stored!",
        `Locked in ${up.bucket} (${up.lockMode}) until ${up.retainUntilIso.slice(0, 10)}`
      )
      await fetchInventory(activeSchema)
    } catch (err) {
      toast.error("WORM Off-Site Backup", getErrorMessage(err))
    } finally {
      setPushingWorm(false)
    }
  }

  const runRestoreDryRunTest = async () => {
    setTestingRestore(true)
    try {
      const res = await fetch("/api/backup", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-db-schema": activeSchema,
        },
        body: JSON.stringify({
          schema: activeSchema,
          action: "test_restore",
          categories: selectedCategories,
          includeCsv,
          includeSql: true,
        }),
      })
      const data = await res.json().catch(() => null)
      if (!data) throw new Error("Empty restore test response")
      setRestoreTestReport({
        ok: Boolean(data.success),
        verifiedTables: Number(data.verifiedTables || 0),
        verifiedRows: Number(data.verifiedRows || 0),
        durationMs: Number(data.durationMs || 0),
        sha256: String(data.sha256 || ""),
        errors: Array.isArray(data.errors) ? data.errors : [],
      })
      if (data.success) {
        toast.success(
          "Restore Integrity Test Passed (0 Errors!)",
          `Verified ${data.verifiedTables} tables & ${Number(data.verifiedRows || 0).toLocaleString()} rows in ${data.durationMs}ms.`
        )
      } else {
        toast.error("Restore Verification Warnings", (data.errors || []).join("; "))
      }
    } catch (err) {
      toast.error("Restore Test Failed", getErrorMessage(err))
    } finally {
      setTestingRestore(false)
    }
  }

  const handleSaveSchedule = async () => {
    setSavingSchedule(true)
    try {
      const res = await fetch("/api/backup", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-db-schema": activeSchema,
        },
        body: JSON.stringify({
          schema: activeSchema,
          schedule: {
            ...schedule,
            preferredFormat: format,
            includeCsv,
            includeSql,
          },
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Failed saving schedule")
      }
      setSchedule(data.schedule)
      toast.success("Backup Schedule Saved", `Reminder cadence set to ${schedule.frequency.toUpperCase()}.`)
    } catch (err) {
      toast.error("Save Failed", getErrorMessage(err))
    } finally {
      setSavingSchedule(false)
    }
  }

  const handleInspectFile = async (file: File | undefined | null) => {
    if (!file) return
    setInspectingFile(true)
    setInspectedFileName(file.name)
    setPreviewEntryName(null)
    try {
      const res = await inspectCompressedBackupFile(file)
      setInspectedResult(res)
      toast.success(
        "Archive Verified Cleanly",
        `${res.kind.toUpperCase()} · ${res.entries.length} archived file(s) · SHA-256 computed.`
      )
    } catch (err) {
      setInspectedResult(null)
      toast.error("Archive Verification Failed", getErrorMessage(err))
    } finally {
      setInspectingFile(false)
    }
  }

  const pgDumpCliSnippet = `pg_dump --dbname="postgresql://postgres:<DB_PASSWORD>@db.<PROJECT_REF>.supabase.co:5432/postgres" --schema=${activeSchema} --format=custom --compress=9 --file="alphaplus_${activeSchema}_$(Get-Date -Format 'yyyyMMdd_HHmmss').dump"`

  return (
    <DashboardLayout>
      <div
        className="min-h-screen -m-4 sm:-m-6 p-4 sm:p-6 pb-12"
        style={{
          background: "linear-gradient(180deg, #FFFFFF 0%, #F3F8FF 52%, #EAF3FE 100%)",
        }}
      >
        <div className="space-y-4 sm:space-y-5">
          {/* 1. EXACT ALPHAPLUS CANOPY HERO CARD MATCHING SETTINGS PAGE */}
          <div className="relative rounded-[24px] bg-white border-[1.5px] border-[#93C5FD] shadow-[0_14px_36px_rgba(10,61,145,0.10)] overflow-hidden no-print">
            <div className="relative z-10 px-4 sm:px-6 pt-4 pb-3 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="relative w-14 h-14 shrink-0 rounded-full border-[3px] border-[#2563EB] bg-white shadow-md flex items-center justify-center p-1.5">
                  <img
                    src="/images/ic-nozzle-gold.png"
                    alt="AlphaPlus Fuel Nozzle"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-lg sm:text-xl font-black italic tracking-tight text-[#0A224E]">
                      Alpha<span className="text-[#2563EB]">Plus</span> Database Vault
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[#86EFAC] bg-[#ECFDF5] text-[10.5px] font-extrabold text-[#15803D]">
                      <span className="w-2 h-2 rounded-full bg-[#22C55E] animate-pulse" />
                      ONLINE • SCHEMA: {activeSchema.toUpperCase()}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10.5px] font-extrabold ${
                        stats.health.isDue
                          ? "border-amber-300 bg-amber-50 text-amber-800"
                          : "border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8]"
                      }`}
                    >
                      <Clock className="w-3 h-3" />
                      {stats.health.isDue ? "BACKUP RECOMMENDED" : "BACKUP HEALTHY"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 font-medium">
                    One-click Level-9 compressed ZIP &amp; GZIP database snapshots, PostgreSQL SQL restore scripts, SHA-256 verification &amp; backup schedule.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={exporting || loading}
                  onClick={() => runCompressedBackup({ overrideFormat: "gzip" })}
                  className="px-3.5 py-2 rounded-full bg-[#F8FBFF] hover:bg-[#EFF6FF] text-[#0A224E] border border-[#BFDBFE] text-xs font-extrabold inline-flex items-center gap-1.5 transition disabled:opacity-60"
                >
                  <FileArchive className="w-3.5 h-3.5 text-[#1D4ED8]" /> Quick .JSON.GZ
                </button>
                <button
                  type="button"
                  disabled={exporting || loading}
                  onClick={() => runCompressedBackup({ overrideFormat: "zip" })}
                  className="px-4 py-2 rounded-full bg-gradient-to-r from-[#042254] via-[#0B46A2] to-[#042254] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-md hover:opacity-95 disabled:opacity-60"
                >
                  <Archive className="w-3.5 h-3.5 text-emerald-300" />
                  {exporting ? "Compressing..." : "Compress & Backup (.ZIP)"}
                </button>
                <img
                  src="/images/alphaplus-canopy.png"
                  alt="AlphaPlus Station Canopy"
                  className="hidden sm:block h-20 w-auto object-contain rounded-xl drop-shadow-sm"
                />
              </div>
            </div>

            {/* AlphaPlus Executive Tab Deck inside Hero */}
            <div className="relative z-10 px-4 sm:px-6 pb-3">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                {[
                  {
                    id: "backup" as const,
                    label: "Compress & Download",
                    sub: `${stats.selectedTablesCount} tables · ${stats.selectedRows.toLocaleString()} rows`,
                    icon: <Archive className="w-4 h-4" />,
                  },
                  {
                    id: "tables" as const,
                    label: `Table Inventory (${stats.activeTablesCount}/${stats.catalogCount})`,
                    sub: `Live size ${formatBytes(stats.rawBytes)} -> ${formatBytes(stats.compressedBytes)}`,
                    icon: <Database className="w-4 h-4" />,
                  },
                  {
                    id: "verify" as const,
                    label: "Verify & Inspect Archive",
                    sub: "Decompress & inspect .ZIP / .GZ offline",
                    icon: <FileCheck2 className="w-4 h-4" />,
                  },
                  {
                    id: "schedule" as const,
                    label: `Schedule & History (${history.length})`,
                    sub: `${schedule.frequency.toUpperCase()} cadence & SHA-256 logs`,
                    icon: <CalendarClock className="w-4 h-4" />,
                  },
                ].map((t) => {
                  const active = activeTab === t.id
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveTab(t.id)}
                      className={`relative px-3 py-2.5 rounded-2xl border text-left transition flex items-center gap-2.5 overflow-hidden ${
                        active
                          ? "bg-gradient-to-r from-[#042254] via-[#0B46A2] to-[#1D4ED8] text-white border-[#1D4ED8] shadow-md"
                          : "bg-[#F8FBFF] text-[#0A224E] border-[#BFDBFE] hover:border-[#2563EB]"
                      }`}
                    >
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                          active ? "bg-white/15 text-emerald-300" : "bg-[#DBEAFE] text-[#1D4ED8]"
                        }`}
                      >
                        {t.icon}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-black truncate">{t.label}</p>
                        <p className={`text-[10px] truncate ${active ? "text-sky-200" : "text-slate-500"}`}>{t.sub}</p>
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Bottom Strip inside Hero */}
            <div className="relative z-10 px-4 sm:px-6 pb-5 pt-2.5 border-t border-blue-50 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {canCrossSchema && (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-xs font-bold text-[#0A224E]">
                    <span>Schema:</span>
                    <input
                      type="text"
                      value={activeSchema}
                      onChange={(e) => setActiveSchema(e.target.value)}
                      onBlur={() => fetchInventory(activeSchema)}
                      className="w-24 bg-transparent font-black text-[#1D4ED8] outline-none"
                    />
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => runCompressedBackup({ overrideFormat: "sql_gz" })}
                  disabled={exporting || loading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#ECFDF5] hover:bg-emerald-100 text-[#15803D] border border-[#86EFAC] text-xs font-extrabold transition"
                >
                  <FileCode2 className="w-3.5 h-3.5" /> Export PostgreSQL (.SQL.GZ)
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(pgDumpCliSnippet)
                      toast.success("pg_dump CLI Copied!", "Run in PowerShell / Terminal with your DB password.")
                    } catch {
                      toast.info("Clipboard blocked", "Copy command inside Schedule & History tab.")
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F8FBFF] hover:bg-[#EFF6FF] text-[#0A224E] border border-[#BFDBFE] text-xs font-extrabold transition"
                >
                  <Terminal className="w-3.5 h-3.5 text-[#1D4ED8]" /> Copy pg_dump CLI
                </button>
                <Link
                  href="/dashboard/settings"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F8FBFF] hover:bg-[#EFF6FF] text-[#0A224E] border border-[#BFDBFE] text-xs font-extrabold transition"
                >
                  <Settings className="w-3.5 h-3.5 text-[#1D4ED8]" /> Settings
                </Link>
              </div>

              <div className="flex items-center gap-2 ml-auto">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#2563EB] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter tables (sales, c2b, suppliers)..."
                    className="pl-8 pr-3 py-1.5 rounded-full border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-semibold text-[#0A224E] placeholder-slate-400 focus:bg-white focus:border-[#2563EB] outline-none w-52 sm:w-60"
                  />
                </div>
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="p-1.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => fetchInventory(activeSchema)}
                  disabled={loading}
                  className="p-2 rounded-full bg-[#F8FBFF] hover:bg-[#EFF6FF] text-[#0A224E] border border-[#BFDBFE] transition"
                  title="Rescan Database"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                </button>
              </div>
            </div>

            <div className="absolute inset-x-0 bottom-0">
              <AlphaPlusWaveSvg heightClass="h-3.5" gradId="backupHeroWave" />
            </div>
          </div>

          {/* 2. 4x ULTRA HERO METRICS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
            <UltraHeroCard
              variant="blue"
              icon={<DatabaseVault3DIcon className="w-5 h-5" />}
              label="Total Protected Records"
              value={stats.totalRows.toLocaleString()}
              badge={`${stats.activeTablesCount} TABLES LIVE`}
              sublabel={`Across schema "${activeSchema}" (${stats.catalogCount} cataloged)`}
              trendSeries={categoryChartData.map((d) => d.Rows || 10)}
            />
            <UltraHeroCard
              variant="emerald"
              icon={<ZipCompress3DIcon className="w-5 h-5" />}
              label="Compressed Archive Footprint"
              value={formatBytes(stats.compressedBytes)}
              badge="~86% SMALLER"
              sublabel={`Raw JSON/SQL size: ~${formatBytes(stats.rawBytes)}`}
              trendSeries={categoryChartData.map((d) => d.ZipKB || 5)}
            />
            <UltraHeroCard
              variant="purple"
              icon={<History className="w-5 h-5" />}
              label="Last Verified Backup"
              value={stats.latestHistory ? `${stats.latestHistory.ratioPct}% Saved` : "Not Run"}
              badge={`${history.length} SAVED LOGS`}
              sublabel={
                stats.latestHistory
                  ? `${formatBytes(stats.latestHistory.compressedBytes)} · ${formatDateTime(stats.latestHistory.createdAt)}`
                  : "Create your first backup below"
              }
              onClick={() => setActiveTab("schedule")}
            />
            <UltraHeroCard
              variant={stats.health.isDue ? "amber" : "cyan"}
              icon={<ShieldCheck className="w-5 h-5" />}
              label="Backup Schedule Health"
              value={stats.health.isDue ? "Backup Due" : "Protected"}
              badge={schedule.frequency.toUpperCase()}
              sublabel={stats.health.dueLabel}
              onClick={() => setActiveTab("schedule")}
            />
          </div>

          {/* Last Download Verification Banner */}
          {lastDownloadReceipt && (
            <div className="rounded-[20px] bg-gradient-to-r from-[#ECFDF5] via-white to-[#EFF6FF] border-[1.5px] border-[#86EFAC] p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-black text-emerald-900">
                    Compressed Archive Ready: {lastDownloadReceipt.filename}
                  </div>
                  <div className="text-[11px] text-slate-600 font-medium">
                    {lastDownloadReceipt.tableCount} tables · {lastDownloadReceipt.totalRows.toLocaleString()} rows ·{" "}
                    {formatBytes(lastDownloadReceipt.rawBytes)} compressed down to{" "}
                    <strong className="text-emerald-700">{formatBytes(lastDownloadReceipt.compressedBytes)}</strong> (
                    <strong>{lastDownloadReceipt.ratioPct}% savings</strong>) · SHA-256:{" "}
                    <code className="font-mono text-[10px] bg-white px-1.5 py-0.5 rounded border border-emerald-200">
                      {lastDownloadReceipt.sha256.slice(0, 16)}...
                    </code>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLastDownloadReceipt(null)}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 px-2.5 py-1 rounded-full bg-white border border-slate-200"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* TAB 1: COMPRESS & DOWNLOAD WORKSPACE */}
          {activeTab === "backup" && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
              {/* Left: Format & Options */}
              <div className="xl:col-span-5 relative rounded-[22px] bg-white border-[1.5px] border-[#93C5FD] shadow-[0_10px_28px_rgba(10,61,145,0.08)] overflow-hidden">
                <div className="p-5 pb-8 space-y-4">
                  <div className="flex items-center gap-3 pb-2.5 border-b border-blue-50">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#2563EB] to-[#0A224E] text-white flex items-center justify-center shrink-0">
                      <Archive className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-black text-[#0A224E]">1. Choose Compression &amp; Format</h2>
                      <p className="text-[11px] text-slate-500">Level-9 DEFLATE compression (typical 82–92% space reduction)</p>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {[
                      {
                        id: "zip" as BackupFormat,
                        title: "Full Compressed Archive (.ZIP)",
                        desc: "Best overall: opens in Windows Explorer with JSON tables + Excel CSVs + PostgreSQL Restore SQL + SHA-256 manifest.",
                        badge: "RECOMMENDED",
                      },
                      {
                        id: "gzip" as BackupFormat,
                        title: "Ultra-Compact GZIP Snapshot (.JSON.GZ)",
                        desc: "Smallest single file for WhatsApp/Email/Google Drive storage. Can be verified offline in Tab 3.",
                        badge: "SMALLEST",
                      },
                      {
                        id: "sql_gz" as BackupFormat,
                        title: "PostgreSQL Restore Archive (.SQL.GZ)",
                        desc: "Compressed idempotent SQL INSERT script ready to restore straight into Supabase SQL Editor or psql.",
                        badge: "DB RESTORE",
                      },
                    ].map((opt) => {
                      const active = format === opt.id
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setFormat(opt.id)}
                          className={`w-full text-left p-3.5 rounded-2xl border transition flex items-start justify-between gap-2.5 ${
                            active
                              ? "bg-gradient-to-r from-[#EFF6FF] to-[#F0FDF4] border-[#2563EB] shadow-sm"
                              : "bg-[#F8FBFF] border-[#BFDBFE] hover:border-[#2563EB]"
                          }`}
                        >
                          <div className="space-y-0.5">
                            <div className="text-xs font-black text-[#0A224E]">{opt.title}</div>
                            <p className="text-[11px] text-slate-600 leading-snug">{opt.desc}</p>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[9.5px] font-black shrink-0 ${
                              active ? "bg-[#0B46A2] text-white" : "bg-white text-[#1D4ED8] border border-[#BFDBFE]"
                            }`}
                          >
                            {opt.badge}
                          </span>
                        </button>
                      )
                    })}
                  </div>

                  {format === "zip" && (
                    <div className="space-y-2 pt-1">
                      <label className="flex items-center justify-between px-3.5 py-2.5 rounded-2xl bg-[#F8FBFF] border border-[#BFDBFE] cursor-pointer">
                        <span className="text-xs font-bold text-[#0A224E]">Include Excel-Ready CSVs per table (/csv/*.csv)</span>
                        <input
                          type="checkbox"
                          checked={includeCsv}
                          onChange={(e) => setIncludeCsv(e.target.checked)}
                          className="w-4 h-4 accent-[#1D4ED8]"
                        />
                      </label>
                      <label className="flex items-center justify-between px-3.5 py-2.5 rounded-2xl bg-[#F8FBFF] border border-[#BFDBFE] cursor-pointer">
                        <span className="text-xs font-bold text-[#0A224E]">Include PostgreSQL Restore Script (.sql)</span>
                        <input
                          type="checkbox"
                          checked={includeSql}
                          onChange={(e) => setIncludeSql(e.target.checked)}
                          className="w-4 h-4 accent-[#1D4ED8]"
                        />
                      </label>
                    </div>
                  )}

                  {canExportCredentials && (
                    <label className="flex items-center justify-between px-3.5 py-2.5 rounded-2xl bg-amber-50 border border-amber-200 cursor-pointer">
                      <div>
                        <span className="text-xs font-black text-amber-900 flex items-center gap-1">
                          <Lock className="w-3.5 h-3.5" /> Include Password Hashes &amp; Daraja Secrets
                        </span>
                        <span className="text-[10px] text-amber-700">
                          Super Admin Disaster Recovery only. Leave unchecked for normal sharing.
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={includeCredentials}
                        onChange={(e) => setIncludeCredentials(e.target.checked)}
                        className="w-4 h-4 accent-amber-700"
                      />
                    </label>
                  )}

                  <div className="pt-2 space-y-2">
                    <Button
                      variant="aurora"
                      size="lg"
                      onClick={() => runCompressedBackup()}
                      disabled={exporting || loading || stats.selectedTablesCount === 0}
                      className="w-full"
                    >
                      <Download className="w-4 h-4" />
                      {exporting
                        ? "Compressing Selected Database Modules..."
                        : `Compress & Download ${format.toUpperCase()} (${stats.selectedRows.toLocaleString()} Rows · ~${formatBytes(stats.selectedCompBytes)})`}
                    </Button>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <Button
                        variant="success"
                        size="sm"
                        onClick={pushOffsiteWormBackup}
                        disabled={pushingWorm || loading || stats.selectedTablesCount === 0}
                        className="w-full"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        {pushingWorm
                          ? "Locking Off-Site..."
                          : objectLockConfig?.configured
                          ? `Push WORM (${objectLockConfig.provider.toUpperCase()})`
                          : "Push to B2 / S3 Lock"}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={runRestoreDryRunTest}
                        disabled={testingRestore || loading || stats.selectedTablesCount === 0}
                        className="w-full"
                      >
                        <FileCheck2 className="w-3.5 h-3.5" />
                        {testingRestore ? "Testing Restore..." : "Test Restore (0 Errors)"}
                      </Button>
                    </div>
                  </div>

                  {/* 3-2-1-1-0 Object Lock Status & Restore Verification Result */}
                  <div className="rounded-2xl bg-[#F8FBFF] border border-[#BFDBFE] p-3 text-[11px] space-y-1.5">
                    <div className="flex items-center justify-between font-black text-[#0A224E]">
                      <span>3-2-1-1-0 Immutable Off-Site Vault</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9.5px] font-black ${
                          objectLockConfig?.configured
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {objectLockConfig?.configured
                          ? `${objectLockConfig.lockMode} · ${objectLockConfig.retentionDays}d WORM`
                          : "ENV SETUP NEEDED"}
                      </span>
                    </div>
                    {objectLockConfig?.configured ? (
                      <p className="text-slate-600">
                        Target: <strong>{objectLockConfig.bucket}</strong> ({objectLockConfig.provider}) · AES-256-GCM:{" "}
                        <strong>{objectLockConfig.encryptionConfigured ? "ACTIVE" : "OPTIONAL"}</strong>
                      </p>
                    ) : (
                      <p className="text-slate-600 leading-snug">
                        For ransomware-proof off-site backups (Backblaze B2 10 GB Free or AWS S3), add{" "}
                        <code>BACKUP_S3_ENDPOINT</code>, <code>BACKUP_S3_BUCKET</code>, <code>BACKUP_S3_ACCESS_KEY</code>,{" "}
                        <code>BACKUP_S3_SECRET_KEY</code> &amp; <code>BACKUP_ENCRYPTION_KEY</code> in Vercel.
                      </p>
                    )}
                    {restoreTestReport && (
                      <div
                        className={`mt-1.5 p-2 rounded-xl border text-[10.5px] font-bold ${
                          restoreTestReport.ok
                            ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                            : "bg-rose-50 border-rose-200 text-rose-800"
                        }`}
                      >
                        Dry-Run Restore: {restoreTestReport.ok ? "PASSED (0 Errors)" : "FAILED"} ·{" "}
                        {restoreTestReport.verifiedTables} tables · {restoreTestReport.verifiedRows.toLocaleString()} rows ·{" "}
                        {restoreTestReport.durationMs}ms · SHA-256: {restoreTestReport.sha256.slice(0, 12)}…
                      </div>
                    )}
                  </div>
                </div>
                <div className="absolute inset-x-0 bottom-0">
                  <AlphaPlusWaveSvg gradId="backupFormatWave" />
                </div>
              </div>

              {/* Right: Module Picker + Compression Chart */}
              <div className="xl:col-span-7 space-y-4">
                <div className="relative rounded-[22px] bg-white border-[1.5px] border-[#93C5FD] shadow-[0_10px_28px_rgba(10,61,145,0.08)] overflow-hidden">
                  <div className="p-5 pb-8 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-blue-50">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#2563EB] to-[#0A224E] text-white flex items-center justify-center shrink-0">
                          <HardDrive className="w-4 h-4" />
                        </div>
                        <div>
                          <h2 className="text-sm font-black text-[#0A224E]">2. Select Database Modules ({selectedCategories.length}/7)</h2>
                          <p className="text-[11px] text-slate-500">Pick all modules or specific financial/forecourt domains</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedCategories([...BACKUP_CATEGORIES])}
                          className="px-3 py-1 rounded-full bg-[#EFF6FF] hover:bg-blue-100 text-[#1D4ED8] border border-[#BFDBFE] text-[11px] font-bold"
                        >
                          Select All
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedCategories(["Sales & Shifts", "M-Pesa, Cash & Banking", "Suppliers & Cheques"])}
                          className="px-3 py-1 rounded-full bg-[#ECFDF5] hover:bg-emerald-100 text-[#15803D] border border-[#86EFAC] text-[11px] font-bold"
                        >
                          Finance Core
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {BACKUP_CATEGORIES.map((cat) => {
                        const catTables = tables.filter((t) => t.category === cat && t.exists)
                        const catRows = catTables.reduce((s, t) => s + t.rowCount, 0)
                        const catComp = catTables.reduce((s, t) => s + t.estCompressedBytes, 0)
                        const checked = selectedCategories.includes(cat)
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => toggleCategory(cat)}
                            className={`p-3 rounded-2xl border text-left transition flex items-center justify-between gap-2 ${
                              checked
                                ? "bg-[#EFF6FF] border-[#2563EB] shadow-xs"
                                : "bg-[#F8FBFF] border-[#BFDBFE] opacity-70 hover:opacity-100"
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-black text-[#0A224E] truncate">{cat}</div>
                              <div className="text-[10.5px] text-slate-600">
                                {catTables.length} live tables · {catRows.toLocaleString()} rows · ~{formatBytes(catComp)}
                              </div>
                            </div>
                            <span
                              className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 text-[10px] font-black ${
                                checked ? "bg-[#1D4ED8] text-white" : "bg-white border border-slate-300 text-transparent"
                              }`}
                            >
                              ✓
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                  <div className="absolute inset-x-0 bottom-0">
                    <AlphaPlusWaveSvg gradId="backupModulesWave" />
                  </div>
                </div>

                <div className="relative rounded-[22px] bg-white border-[1.5px] border-[#93C5FD] shadow-[0_10px_28px_rgba(10,61,145,0.08)] overflow-hidden">
                  <div className="p-5 pb-7">
                    <div className="flex items-center justify-between mb-2">
                      <div>
                        <h3 className="text-sm font-black text-[#0A224E]">Raw vs Compressed Footprint by Module (KB)</h3>
                        <p className="text-[11px] text-slate-500">Visual comparison of uncompressed size vs compressed ZIP storage</p>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black">
                        DEFLATE LEVEL 9
                      </span>
                    </div>
                    <div className="h-[190px] w-full">
                      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                        <BarChart data={categoryChartData} margin={{ top: 6, right: 12, left: 0, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                          <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#475569" }} />
                          <YAxis tick={{ fontSize: 10, fill: "#475569" }} />
                          <Tooltip contentStyle={{ borderRadius: 12, fontSize: 12 }} />
                          <Legend wrapperStyle={{ fontSize: 11 }} />
                          <Bar dataKey="RawKB" name="Uncompressed (KB)" fill="#93c5fd" radius={[6, 6, 0, 0]} />
                          <Bar dataKey="ZipKB" name="Compressed ZIP (KB)" fill="#059669" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                  <div className="absolute inset-x-0 bottom-0">
                    <AlphaPlusWaveSvg gradId="backupChartWave" />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: 42-TABLE LIVE INVENTORY */}
          {activeTab === "tables" && (
            <div className="rounded-[22px] bg-white border-[1.5px] border-[#93C5FD] shadow-[0_10px_28px_rgba(10,61,145,0.08)] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-blue-50 flex flex-wrap items-center justify-between gap-2 bg-[#F8FBFF]">
                <div className="text-xs font-black text-[#0A224E]">
                  Live Schema Tables ({filteredTables.length})
                </div>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as "all" | BackupCategory)}
                  className="px-3 py-1.5 rounded-full border border-[#BFDBFE] bg-white text-xs font-bold text-[#0A224E] outline-none"
                >
                  <option value="all">All Categories</option>
                  {BACKUP_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[920px] text-xs text-left">
                  <thead>
                    <tr
                      className="text-white text-[11px] font-bold uppercase tracking-wider"
                      style={{ background: "linear-gradient(135deg, #071b45 0%, #0d2b6b 55%, #1d4ed8 100%)" }}
                    >
                      <th className="px-4 py-3.5">Table Name</th>
                      <th className="px-4 py-3.5">Domain Module</th>
                      <th className="px-4 py-3.5">Description</th>
                      <th className="px-4 py-3.5 text-right">Rows</th>
                      <th className="px-4 py-3.5 text-right">Est. Raw</th>
                      <th className="px-4 py-3.5 text-right">Est. Compressed</th>
                      <th className="px-4 py-3.5 text-center">Status</th>
                      <th className="px-4 py-3.5 text-right">Quick Backup</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {filteredTables.map((t) => (
                      <tr key={t.name} className="hover:bg-blue-50/40 transition">
                        <td className="px-4 py-3">
                          <div className="font-black text-slate-900">{t.label}</div>
                          <div className="font-mono text-[10px] text-blue-700">
                            {activeSchema}.{t.name}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="px-2.5 py-0.5 rounded-full bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] text-[10px] font-bold">
                            {t.category}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{t.description}</td>
                        <td className="px-4 py-3 text-right font-mono font-black text-slate-900 tabular-nums">
                          {t.rowCount.toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-slate-600 tabular-nums">
                          {formatBytes(t.estRawBytes)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700 tabular-nums">
                          {formatBytes(t.estCompressedBytes)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${
                              t.exists
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-slate-100 text-slate-500 border-slate-200"
                            }`}
                          >
                            {t.exists ? "Active" : "Optional"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {t.exists && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={exporting}
                              onClick={() => runCompressedBackup({ overrideFormat: "zip", singleTableName: t.name })}
                            >
                              <Download className="w-3 h-3" /> .ZIP
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: OFFLINE ARCHIVE VERIFIER & INSPECTOR */}
          {activeTab === "verify" && (
            <div className="relative rounded-[22px] bg-white border-[1.5px] border-[#93C5FD] shadow-[0_10px_28px_rgba(10,61,145,0.08)] overflow-hidden">
              <div className="p-5 pb-8 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-blue-50">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#2563EB] to-[#0A224E] text-white flex items-center justify-center shrink-0">
                      <FileCheck2 className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-black text-[#0A224E]">Verify &amp; Inspect Compressed Backup Archive Offline</h2>
                      <p className="text-[11px] text-slate-500">
                        Select any <code>.zip</code> or <code>.json.gz</code> backup file to verify its SHA-256 hash and preview tables in your browser.
                      </p>
                    </div>
                  </div>
                  <label className="px-4 py-2 rounded-full bg-gradient-to-r from-[#042254] to-[#1D4ED8] text-white text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5 shadow-sm hover:opacity-95">
                    <Upload className="w-3.5 h-3.5 text-emerald-300" />
                    {inspectingFile ? "Decompressing..." : "Choose Backup (.ZIP / .GZ)"}
                    <input
                      type="file"
                      accept=".zip,.gz"
                      className="hidden"
                      onChange={(e) => handleInspectFile(e.target.files?.[0])}
                    />
                  </label>
                </div>

                {!inspectedResult ? (
                  <label className="block border-2 border-dashed border-[#93C5FD] rounded-2xl bg-[#F8FBFF] hover:bg-[#EFF6FF] transition p-10 text-center cursor-pointer space-y-2">
                    <FileArchive className="w-10 h-10 text-[#2563EB] mx-auto" />
                    <div className="text-sm font-black text-[#0A224E]">
                      Click to choose a compressed AlphaPlus backup file (.zip / .json.gz)
                    </div>
                    <p className="text-xs text-slate-500">
                      100% browser-side decompression — verifies integrity checksum and displays every table &amp; row count cleanly.
                    </p>
                    <input
                      type="file"
                      accept=".zip,.gz"
                      className="hidden"
                      onChange={(e) => handleInspectFile(e.target.files?.[0])}
                    />
                  </label>
                ) : (
                  <div className="space-y-3">
                    <div className="p-3.5 rounded-2xl bg-[#ECFDF5] border border-[#86EFAC] flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-black text-emerald-900">
                          Verified Cleanly: {inspectedFileName} ({inspectedResult.kind.toUpperCase()})
                        </span>
                        <div className="text-[11px] text-slate-700 font-mono mt-0.5">
                          SHA-256: {inspectedResult.sha256}
                        </div>
                      </div>
                      <span className="px-3 py-1 rounded-full bg-white border border-emerald-200 font-black text-emerald-800">
                        {inspectedResult.entries.length} archived files · Uncompressed {formatBytes(inspectedResult.rawSizeBytes)}
                      </span>
                    </div>

                    <div className="overflow-x-auto rounded-2xl border border-slate-200">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-[#071b45] text-white text-[10px] uppercase">
                          <tr>
                            <th className="px-3.5 py-2.5">Archive Entry Path</th>
                            <th className="px-3.5 py-2.5 text-right">Rows</th>
                            <th className="px-3.5 py-2.5 text-right">Raw Size</th>
                            <th className="px-3.5 py-2.5 text-right">Compressed</th>
                            <th className="px-3.5 py-2.5 text-right">Preview</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                          {inspectedResult.entries.map((entry) => (
                            <React.Fragment key={entry.name}>
                              <tr className="hover:bg-blue-50/40">
                                <td className="px-3.5 py-2.5 font-mono font-bold text-slate-900">{entry.name}</td>
                                <td className="px-3.5 py-2.5 text-right font-mono font-bold">
                                  {entry.rowCount !== undefined ? entry.rowCount.toLocaleString() : "—"}
                                </td>
                                <td className="px-3.5 py-2.5 text-right font-mono">{formatBytes(entry.uncompressedSize)}</td>
                                <td className="px-3.5 py-2.5 text-right font-mono text-emerald-700">
                                  {entry.compressedSize > 0 ? formatBytes(entry.compressedSize) : "Stream"}
                                </td>
                                <td className="px-3.5 py-2.5 text-right">
                                  {entry.previewText && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPreviewEntryName(previewEntryName === entry.name ? null : entry.name)
                                      }
                                      className="px-2.5 py-1 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 text-[10px] font-bold"
                                    >
                                      {previewEntryName === entry.name ? "Hide Sample" : "Inspect Sample"}
                                    </button>
                                  )}
                                </td>
                              </tr>
                              {previewEntryName === entry.name && entry.previewText && (
                                <tr>
                                  <td colSpan={5} className="bg-slate-950 text-emerald-300 p-3 font-mono text-[11px] overflow-x-auto">
                                    <pre>{entry.previewText}</pre>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
              <div className="absolute inset-x-0 bottom-0">
                <AlphaPlusWaveSvg gradId="backupVerifyWave" />
              </div>
            </div>
          )}

          {/* TAB 4: REGULAR SCHEDULE, AUTOMATION & BACKUP HISTORY */}
          {activeTab === "schedule" && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
              <div className="xl:col-span-5 relative rounded-[22px] bg-white border-[1.5px] border-[#93C5FD] shadow-[0_10px_28px_rgba(10,61,145,0.08)] overflow-hidden">
                <div className="p-5 pb-8 space-y-3.5">
                  <div className="flex items-center gap-3 pb-2.5 border-b border-blue-50">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#2563EB] to-[#0A224E] text-white flex items-center justify-center shrink-0">
                      <CalendarClock className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-black text-[#0A224E]">Regular Backup Policy &amp; CLI</h2>
                      <p className="text-[11px] text-slate-500">Set compliance cadence so backup reminders never slip</p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Recommended Backup Cadence</label>
                    <select
                      value={schedule.frequency}
                      onChange={(e) => setSchedule({ ...schedule, frequency: e.target.value as BackupFrequency })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-bold text-[#0A224E] outline-none"
                    >
                      <option value="12h">Every 12 Hours (Day &amp; Night Shift)</option>
                      <option value="shift_close">Every Shift Handover Close</option>
                      <option value="daily">Daily End-of-Day Backup</option>
                      <option value="weekly">Weekly Full Archive</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Offsite Storage Note (Google Drive / NAS)</label>
                    <input
                      type="text"
                      value={schedule.note || ""}
                      onChange={(e) => setSchedule({ ...schedule, note: e.target.value })}
                      placeholder="e.g. Save .ZIP daily to Director Google Drive & external SSD"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-medium text-[#0A224E] outline-none"
                    />
                  </div>

                  <label className="flex items-center justify-between px-3.5 py-2.5 rounded-2xl bg-[#F8FBFF] border border-[#BFDBFE] cursor-pointer">
                    <span className="text-xs font-bold text-[#0A224E]">Flag Hero Health Badge When Backup Overdue</span>
                    <input
                      type="checkbox"
                      checked={schedule.remindOnDue}
                      onChange={(e) => setSchedule({ ...schedule, remindOnDue: e.target.checked })}
                      className="w-4 h-4 accent-[#1D4ED8]"
                    />
                  </label>

                  <Button
                    variant="aurora"
                    size="sm"
                    onClick={handleSaveSchedule}
                    disabled={savingSchedule}
                    className="w-full"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    {savingSchedule ? "Saving Policy..." : "Save Regular Backup Policy"}
                  </Button>

                  <div className="pt-2 border-t border-blue-50 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black text-[#0A224E] flex items-center gap-1">
                        <Terminal className="w-3.5 h-3.5 text-[#1D4ED8]" /> Automated Server / Task Scheduler pg_dump
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(pgDumpCliSnippet)
                          toast.success("CLI Copied")
                        }}
                        className="text-[10px] font-bold text-[#1D4ED8] hover:underline flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" /> Copy
                      </button>
                    </div>
                    <pre className="p-2.5 rounded-xl bg-slate-950 text-emerald-300 font-mono text-[10px] overflow-x-auto">
                      {pgDumpCliSnippet}
                    </pre>
                  </div>
                </div>
                <div className="absolute inset-x-0 bottom-0">
                  <AlphaPlusWaveSvg gradId="backupPolicyWave" />
                </div>
              </div>

              <div className="xl:col-span-7 rounded-[22px] bg-white border-[1.5px] border-[#93C5FD] shadow-[0_10px_28px_rgba(10,61,145,0.08)] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-blue-50 flex items-center justify-between bg-[#F8FBFF]">
                  <div>
                    <h2 className="text-sm font-black text-[#0A224E]">Verified Backup Archive History ({history.length})</h2>
                    <p className="text-[11px] text-slate-500">Every compressed snapshot records SHA-256 fingerprint &amp; space savings</p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr
                        className="text-white text-[10.5px] font-bold uppercase tracking-wider"
                        style={{ background: "linear-gradient(135deg, #071b45 0%, #0d2b6b 55%, #1d4ed8 100%)" }}
                      >
                        <th className="px-4 py-3">Date &amp; Operator</th>
                        <th className="px-4 py-3">Archive File</th>
                        <th className="px-4 py-3 text-right">Rows</th>
                        <th className="px-4 py-3 text-right">Compressed</th>
                        <th className="px-4 py-3 text-right">Saved</th>
                        <th className="px-4 py-3">SHA-256</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {history.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-12 text-center text-slate-400">
                            No backup history yet. Click &quot;Compress &amp; Backup (.ZIP)&quot; above to run your first backup.
                          </td>
                        </tr>
                      ) : (
                        history.map((h) => (
                          <tr key={h.id} className="hover:bg-blue-50/40">
                            <td className="px-4 py-3">
                              <div className="font-bold text-slate-900">{formatDateTime(h.createdAt)}</div>
                              <div className="text-[10px] text-slate-500">by {h.createdBy}</div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="font-bold text-blue-800">{h.filename}</div>
                              <div className="text-[10px] text-slate-500">
                                {h.format.toUpperCase()} · {h.tablesCount} tables
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-bold tabular-nums">
                              {h.totalRows.toLocaleString()}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700 tabular-nums">
                              {formatBytes(h.compressedBytes)}
                              <div className="text-[9.5px] text-slate-400 font-normal">
                                from {formatBytes(h.rawBytes)}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black">
                                -{h.ratioPct}%
                              </span>
                            </td>
                            <td className="px-4 py-3 font-mono text-[10px] text-slate-600">
                              {h.sha256.slice(0, 14)}…
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  )
}
