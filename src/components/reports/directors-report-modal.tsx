"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import {
  FileText,
  Printer,
  FileSpreadsheet,
  Copy,
  Check,
  RefreshCw,
  MessageSquare,
  SlidersHorizontal,
  Share2,
  Droplet,
  Gauge,
  Flame,
  Package,
  DollarSign,
  Receipt,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Calendar,
  Clock,
  Download,
  Image as ImageIcon,
} from "lucide-react"
import { UltraModalShell } from "@/components/ui/ultra-modal-shell"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { formatCurrency, formatExactPrice, getErrorMessage } from "@/lib/utils"
import { supabase, isSupabaseConfigured, getActiveDbSchema } from "@/lib/supabase"
import {
  fetchDirectorsReportInputs,
  buildDirectorsDailyReport,
  buildDirectorsWhatsAppText,
  buildDirectorsDipsWhatsAppText,
  printDirectorsThermalReport,
  printDirectorsDipsThermalReport,
  downloadDirectorsDipsThermalPdf,
  createDirectorsDipsThermalPdfFile,
  downloadDirectorsDipsThermalPng,
  shareDirectorsDipsThermalPngWhatsApp,
  downloadDirectorsThermalPng,
  shareDirectorsThermalPngWhatsApp,
  printDirectorsBoardA4Report,
  exportDirectorsReportExcel,
  toNairobiDateKey,
  type DirectorsReportInputs,
  type DirectorsDailyReport,
} from "@/lib/directors-report"

export interface DirectorsReportModalProps {
  open: boolean
  onClose: () => void
  initialStationId?: number | null
  initialDateFrom?: string
  initialDateTo?: string
  initialShiftWindow?: "all" | "day" | "night"
  initialCostOverrides?: Record<number, number>
}

type ModalTab = "executive" | "breakdown" | "thermal" | "whatsapp"

function fmtQty(n: number, minDec = 0, maxDec = 3): string {
  const safe = Number.isFinite(n) ? Math.round((n + Number.EPSILON) * 1000) / 1000 : 0
  return safe.toLocaleString("en-KE", {
    minimumFractionDigits: minDec,
    maximumFractionDigits: maxDec,
  })
}

function getYesterdayNairobiKey(): string {
  const now = new Date()
  const yest = new Date(now.getTime() - 24 * 60 * 60 * 1000)
  return toNairobiDateKey(yest)
}

function get7DaysAgoNairobiKey(): string {
  const now = new Date()
  const d = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000)
  return toNairobiDateKey(d)
}

export function DirectorsReportModal({
  open,
  onClose,
  initialStationId = null,
  initialDateFrom,
  initialDateTo,
  initialShiftWindow = "all",
  initialCostOverrides,
}: DirectorsReportModalProps) {
  const [inputs, setInputs] = useState<DirectorsReportInputs | null>(null)
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [stationId, setStationId] = useState<number | null>(initialStationId ?? null)
  const [dateFrom, setDateFrom] = useState<string>(() => initialDateFrom || toNairobiDateKey(new Date()))
  const [dateTo, setDateTo] = useState<string>(() => initialDateTo || initialDateFrom || toNairobiDateKey(new Date()))
  const [shiftWindow, setShiftWindow] = useState<"all" | "day" | "night">(initialShiftWindow)

  const [viewMode, setViewMode] = useState<ModalTab>("executive")
  const [thermalWidthMm, setThermalWidthMm] = useState<80 | 58>(80)
  const [thermalScope, setThermalScope] = useState<"full" | "dips">("full")
  const [includeNozzleDetails, setIncludeNozzleDetails] = useState(true)
  const [includeDatewise, setIncludeDatewise] = useState(true)
  const [includeShiftwise, setIncludeShiftwise] = useState(true)
  const [whatsAppMode, setWhatsAppMode] = useState<"compact" | "dips" | "detailed">("detailed")

  const [showOverrides, setShowOverrides] = useState(false)
  const [costOverrides, setCostOverrides] = useState<Record<number, number>>(initialCostOverrides || {})
  const [manualDipOverrides, setManualDipOverrides] = useState<Record<number, number>>({})
  const [manualLpgKgStr, setManualLpgKgStr] = useState("")
  const [manualLubesLitersStr, setManualLubesLitersStr] = useState("")

  const [copied, setCopied] = useState(false)
  const [exportingExcel, setExportingExcel] = useState(false)

  const loadInputs = useCallback(async (isRefresh = false) => {
    if (!isSupabaseConfigured() || !supabase) {
      setError("Supabase connection is not configured.")
      return
    }
    try {
      if (isRefresh) setRefreshing(true)
      else setLoading(true)
      setError(null)
      const fetched = await fetchDirectorsReportInputs(supabase)
      setInputs(fetched)
    } catch (err) {
      setError(getErrorMessage(err) || "Failed to load Directors Report data")
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  // Sync incoming filter props and load stored cost overrides when modal opens
  useEffect(() => {
    if (!open) return
    const today = toNairobiDateKey(new Date())
    const fromVal = initialDateFrom || today
    const toVal = initialDateTo || fromVal
    setStationId(initialStationId ?? null)
    setDateFrom(fromVal)
    setDateTo(toVal)
    setShiftWindow(initialShiftWindow || "all")

    if (initialCostOverrides && Object.keys(initialCostOverrides).length > 0) {
      setCostOverrides(initialCostOverrides)
    } else if (typeof window !== "undefined") {
      try {
        const schema = getActiveDbSchema()
        const raw = window.localStorage.getItem(`alpha_energy_stock_cost_overrides_${schema}`)
        if (raw) {
          const parsed = JSON.parse(raw)
          if (parsed && typeof parsed === "object") {
            setCostOverrides(parsed)
          }
        }
      } catch {
        // Ignore storage read issues
      }
    }

    loadInputs(false)
  }, [open, initialStationId, initialDateFrom, initialDateTo, initialShiftWindow, initialCostOverrides, loadInputs])

  const parsedLpgOverride = useMemo(() => {
    const trimmed = manualLpgKgStr.trim()
    if (!trimmed) return null
    const val = Number(trimmed)
    return Number.isFinite(val) && val >= 0 ? val : null
  }, [manualLpgKgStr])

  const parsedLubesOverride = useMemo(() => {
    const trimmed = manualLubesLitersStr.trim()
    if (!trimmed) return null
    const val = Number(trimmed)
    return Number.isFinite(val) && val >= 0 ? val : null
  }, [manualLubesLitersStr])

  const report: DirectorsDailyReport | null = useMemo(() => {
    if (!inputs) return null
    return buildDirectorsDailyReport({
      inputs,
      stationId,
      dateFrom,
      dateTo: dateTo || dateFrom,
      shiftWindow,
      costOverrides,
      manualDipOverrides,
      manualLpgKgOverride: parsedLpgOverride,
      manualLubesLitersOverride: parsedLubesOverride,
    })
  }, [
    inputs,
    stationId,
    dateFrom,
    dateTo,
    shiftWindow,
    costOverrides,
    manualDipOverrides,
    parsedLpgOverride,
    parsedLubesOverride,
  ])

  const dipsWhatsAppText = useMemo(() => {
    if (!report) return ""
    return buildDirectorsDipsWhatsAppText(report, "detailed")
  }, [report])

  const whatsAppText = useMemo(() => {
    if (!report) return ""
    if (whatsAppMode === "dips") {
      return buildDirectorsDipsWhatsAppText(report, "detailed")
    }
    return buildDirectorsWhatsAppText(report, whatsAppMode)
  }, [report, whatsAppMode])

  const handleCostOverrideChange = (fuelTypeId: number, rawVal: string) => {
    const next = { ...costOverrides }
    const trimmed = rawVal.trim()
    if (!trimmed) {
      delete next[fuelTypeId]
    } else {
      const n = Number(trimmed)
      if (Number.isFinite(n) && n >= 0) {
        next[fuelTypeId] = n
      }
    }
    setCostOverrides(next)
    if (typeof window !== "undefined") {
      try {
        const schema = getActiveDbSchema()
        window.localStorage.setItem(`alpha_energy_stock_cost_overrides_${schema}`, JSON.stringify(next))
      } catch {
        // Ignore storage errors
      }
    }
  }

  const handleManualDipChange = (tankId: number, rawVal: string) => {
    setManualDipOverrides((prev) => {
      const next = { ...prev }
      const trimmed = rawVal.trim()
      if (!trimmed) {
        delete next[tankId]
      } else {
        const n = Number(trimmed)
        if (Number.isFinite(n) && n >= 0) {
          next[tankId] = n
        }
      }
      return next
    })
  }

  const handleResetOverrides = () => {
    setManualDipOverrides({})
    setManualLpgKgStr("")
    setManualLubesLitersStr("")
    toast.success("Manual Overrides Cleared", "Restored live database dip readings and LPG/Lubes sales.")
  }

  const handleCopyWhatsApp = async () => {
    if (!whatsAppText) return
    try {
      await navigator.clipboard.writeText(whatsAppText)
      setCopied(true)
      toast.success("Copied Directors Brief", "Ready to paste directly into the Directors WhatsApp group.")
      setTimeout(() => setCopied(false), 2500)
    } catch {
      toast.error("Copy Failed", "Select the text preview and press Ctrl+C.")
    }
  }

  const handleOpenWhatsApp = () => {
    if (!whatsAppText) return
    const url = `https://wa.me/?text=${encodeURIComponent(whatsAppText)}`
    window.open(url, "_blank", "noopener,noreferrer")
  }

  const handlePrintDipsThermal = (widthMm: 80 | 58, autoPrint = false) => {
    if (!report) return
    const ok = printDirectorsDipsThermalReport(report, { widthMm, autoPrint })
    if (!ok) {
      toast.error("Popup Blocked", "Allow popups for this site to print the Thermal Tank Dips roll.")
    }
  }

  const handleDownloadDipsPdf = (widthMm: 80 | 58) => {
    if (!report) return
    try {
      const { fileName } = downloadDirectorsDipsThermalPdf(report, widthMm)
      toast.success("Thermal Dips PDF Saved", `Downloaded ${fileName} (${widthMm}mm roll format).`)
    } catch (err) {
      toast.error("PDF Export Failed", getErrorMessage(err))
    }
  }

  const handleCopyDipsWhatsApp = async () => {
    if (!dipsWhatsAppText) return
    try {
      await navigator.clipboard.writeText(dipsWhatsAppText)
      setCopied(true)
      toast.success("Copied Tank Dips Brief", "Ready to paste directly into WhatsApp.")
      setTimeout(() => setCopied(false), 2500)
    } catch {
      toast.error("Copy Failed", "Open the WhatsApp tab to select and copy manually.")
    }
  }

  const handleShareDipsPdfNative = async (widthMm: 80 | 58) => {
    if (!report) return
    try {
      const { file, fileName } = createDirectorsDipsThermalPdfFile(report, widthMm)
      const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean }
      if (typeof nav.share === "function" && typeof nav.canShare === "function" && nav.canShare({ files: [file] })) {
        await nav.share({
          title: `Tank Dips - ${report.stationShortName} (${report.dateDisplay})`,
          text: dipsWhatsAppText,
          files: [file],
        })
        toast.success("Shared Thermal Dips PDF", `Sent ${fileName}.`)
        return
      }
      downloadDirectorsDipsThermalPdf(report, widthMm)
      toast.success("Thermal Dips PDF Downloaded", `Saved ${fileName} — attach it directly in WhatsApp!`)
    } catch (err) {
      // Ignore user cancellation on native share sheet
      if (err instanceof Error && err.name === "AbortError") return
      handleDownloadDipsPdf(widthMm)
    }
  }

  const handleDownloadDipsPng = (widthMm: 80 | 58) => {
    if (!report) return
    try {
      const { fileName } = downloadDirectorsDipsThermalPng(report, widthMm)
      toast.success("Thermal Dips PNG Saved", `Downloaded ${fileName} (${widthMm}mm crisp image).`)
    } catch (err) {
      toast.error("PNG Export Failed", getErrorMessage(err))
    }
  }

  const handleShareDipsPngWhatsApp = async (widthMm: 80 | 58) => {
    if (!report) return
    try {
      const res = await shareDirectorsDipsThermalPngWhatsApp(report, widthMm)
      if (res.status === "clipboard") {
        toast.success(
          "Thermal Dips PNG Copied!",
          "Open WhatsApp and press Ctrl+V (or Cmd+V) in any chat to send the image."
        )
      } else if (res.status === "shared") {
        toast.success("Shared Thermal Dips PNG", "Sent via share sheet.")
      } else {
        toast.success("Thermal Dips PNG Saved", `Downloaded ${res.fileName} — attach it in WhatsApp.`)
      }
    } catch (err) {
      toast.error("WhatsApp PNG Failed", getErrorMessage(err))
    }
  }

  const handleDownloadFullThermalPng = (widthMm: 80 | 58) => {
    if (!report) return
    try {
      const { fileName } = downloadDirectorsThermalPng(report, {
        widthMm,
        includeNozzleDetails,
        includeDatewise,
        includeShiftwise,
      })
      toast.success("Thermal Report PNG Saved", `Downloaded ${fileName}.`)
    } catch (err) {
      toast.error("PNG Export Failed", getErrorMessage(err))
    }
  }

  const handleShareFullThermalPngWhatsApp = async (widthMm: 80 | 58) => {
    if (!report) return
    try {
      const res = await shareDirectorsThermalPngWhatsApp(report, {
        widthMm,
        includeNozzleDetails,
        includeDatewise,
        includeShiftwise,
      })
      if (res.status === "clipboard") {
        toast.success(
          "Thermal Report PNG Copied!",
          "Open WhatsApp and press Ctrl+V (or Cmd+V) in any chat to send the crisp thermal image."
        )
      } else if (res.status === "shared") {
        toast.success("Shared Thermal PNG", "Sent via share sheet.")
      } else {
        toast.success("Thermal Report PNG Saved", `Downloaded ${res.fileName} — attach it in WhatsApp.`)
      }
    } catch (err) {
      toast.error("WhatsApp PNG Failed", getErrorMessage(err))
    }
  }

  const handlePrintThermal = (widthMm: 80 | 58, autoPrint = false) => {
    if (!report) return
    const ok = printDirectorsThermalReport(report, {
      widthMm,
      autoPrint,
      includeNozzleDetails,
      includeDatewise,
      includeShiftwise,
    })
    if (!ok) {
      toast.error("Popup Blocked", "Allow popups for this site to print the Directors Thermal Roll.")
    }
  }

  const handlePrintA4 = () => {
    if (!report) return
    const ok = printDirectorsBoardA4Report(report)
    if (!ok) {
      toast.error("Popup Blocked", "Allow popups for this site to generate the A4 Directors PDF.")
    }
  }

  const handleExportExcel = async () => {
    if (!report) return
    try {
      setExportingExcel(true)
      await exportDirectorsReportExcel(report)
      toast.success("Directors Excel Downloaded", "Generated 3-sheet executive workbook (Summary, Tanks, Meters/Products).")
    } catch (err) {
      toast.error("Excel Export Failed", getErrorMessage(err))
    } finally {
      setExportingExcel(false)
    }
  }

  const activeOverrideCount =
    Object.keys(manualDipOverrides).length + (parsedLpgOverride !== null ? 1 : 0) + (parsedLubesOverride !== null ? 1 : 0)

  return (
    <UltraModalShell
      open={open}
      onClose={onClose}
      maxWidth="max-w-6xl"
      gradient="linear-gradient(135deg, #06183a 0%, #0e3a66 55%, #065f46 100%)"
      icon={<FileText className="w-5 h-5 text-emerald-300" />}
      title="Directors Executive Daily Brief & Thermal Report"
      subtitle={
        report
          ? `${report.companyName} · ${report.stationLabel} · ${report.dateDisplay} (${report.shiftWindow.toUpperCase()} Shift)`
          : "Loading Tank Dips, Forecourt Meters, LPG/Lubes & Financial Control..."
      }
      badge={
        report && (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-400/20 text-emerald-200 border border-emerald-300/30">
            {report.stationShortName} · {report.dateDisplay}
          </span>
        )
      }
      footer={
        <>
          <div className="text-[11px] text-slate-500 font-semibold">
            {report
              ? `EAT Nairobi · ${report.tanks.length} Tanks · ${report.meters.length} Dispensers · Generated ${report.generatedAtDisplay}`
              : "Preparing report..."}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={!report}
              onClick={() => handleShareFullThermalPngWhatsApp(thermalWidthMm)}
              className="rounded-full text-xs font-bold border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
            >
              <ImageIcon className="w-3.5 h-3.5" /> WhatsApp PNG
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!report}
              onClick={handleCopyWhatsApp}
              className="rounded-full text-xs font-bold border-emerald-200 text-emerald-700 hover:bg-emerald-50"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? "Copied" : "Copy Text"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!report || exportingExcel}
              loading={exportingExcel}
              onClick={handleExportExcel}
              className="rounded-full text-xs font-bold border-teal-200 text-teal-700 hover:bg-teal-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!report}
              onClick={handlePrintA4}
              className="rounded-full text-xs font-bold"
            >
              <Printer className="w-3.5 h-3.5" /> A4 PDF
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!report}
              onClick={() => handlePrintThermal(58, true)}
              className="rounded-full text-xs font-bold border-slate-300 text-slate-800 hover:bg-slate-100"
            >
              <Receipt className="w-3.5 h-3.5" /> 58mm Roll
            </Button>
            <Button
              variant="aurora"
              size="sm"
              disabled={!report}
              onClick={() => handlePrintThermal(80, true)}
              className="rounded-full text-xs font-bold"
            >
              <Receipt className="w-3.5 h-3.5" /> Thermal 80mm
            </Button>
            <Button variant="ghost" size="sm" onClick={onClose} className="rounded-full text-xs font-bold">
              Close
            </Button>
          </div>
        </>
      }
    >
      {/* Top Filter & View Switcher Bar */}
      <div className="bg-white border-b border-slate-200/80 px-4 sm:px-6 py-3 space-y-2.5 sticky top-0 z-20">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {/* Station Select */}
            <select
              value={stationId === null ? "all" : String(stationId)}
              onChange={(e) => setStationId(e.target.value === "all" ? null : Number(e.target.value))}
              className="h-8 px-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Stations</option>
              {(inputs?.stations || []).map((st) => (
                <option key={st.station_id} value={st.station_id}>
                  {st.station_name}
                </option>
              ))}
            </select>

            {/* Date From / To */}
            <div className="inline-flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1">
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  const val = e.target.value
                  setDateFrom(val)
                  if (!dateTo || dateTo < val) setDateTo(val)
                }}
                className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none"
              />
              <span className="text-[11px] font-bold text-slate-400">to</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none"
              />
            </div>

            {/* Quick Window Pills */}
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  const today = toNairobiDateKey(new Date())
                  setDateFrom(today)
                  setDateTo(today)
                }}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                  dateFrom === toNairobiDateKey(new Date()) && dateTo === toNairobiDateKey(new Date())
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => {
                  const yest = getYesterdayNairobiKey()
                  setDateFrom(yest)
                  setDateTo(yest)
                }}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                  dateFrom === getYesterdayNairobiKey() && dateTo === getYesterdayNairobiKey()
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                }`}
              >
                Yesterday
              </button>
              <button
                type="button"
                onClick={() => {
                  setDateFrom(get7DaysAgoNairobiKey())
                  setDateTo(toNairobiDateKey(new Date()))
                }}
                className="px-2.5 py-1 rounded-full text-[11px] font-bold border bg-white text-slate-600 border-slate-200 hover:bg-slate-50 transition"
              >
                7D
              </button>
            </div>

            {/* Shift Filter (strictly anchored to shift opening date in EAT) */}
            <div
              className="inline-flex items-center rounded-full bg-slate-100 p-0.5 border border-slate-200"
              title="Shifts filter strictly by their start date (EAT): e.g. a 23rd Night Shift (5:00 PM – 7:30 AM) belongs to the 23rd and is excluded from the 24th"
            >
              {(["all", "day", "night"] as const).map((win) => (
                <button
                  key={win}
                  type="button"
                  onClick={() => setShiftWindow(win)}
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold capitalize transition ${
                    shiftWindow === win ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {win === "all" ? "All Shifts" : `${win} Shift`}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowOverrides((s) => !s)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                showOverrides || activeOverrideCount > 0
                  ? "bg-amber-50 text-amber-800 border-amber-300"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              }`}
            >
              <SlidersHorizontal className="w-3 h-3" />
              Adjust Dips / Cost/L
              {activeOverrideCount > 0 && (
                <span className="px-1.5 py-0 rounded-full bg-amber-500 text-white text-[10px]">
                  {activeOverrideCount}
                </span>
              )}
              {showOverrides ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => loadInputs(true)}
              loading={refreshing}
              className="h-7 px-2.5 rounded-full text-[11px]"
            >
              <RefreshCw className="w-3 h-3" />
            </Button>
          </div>
        </div>

        {/* View Mode Tabs + KPI Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
          <div className="inline-flex flex-wrap items-center p-1 rounded-full bg-slate-100 border border-slate-200 gap-0.5">
            <button
              type="button"
              onClick={() => setViewMode("executive")}
              className={`px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition ${
                viewMode === "executive" ? "bg-slate-900 text-white shadow-xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <FileText className="w-3.5 h-3.5" /> Executive Brief
            </button>
            <button
              type="button"
              onClick={() => setViewMode("breakdown")}
              className={`px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition ${
                viewMode === "breakdown" ? "bg-blue-700 text-white shadow-xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Calendar className="w-3.5 h-3.5" /> Datewise &amp; Shiftwise
              {report && (
                <span className="px-1.5 py-0 rounded-full bg-white/20 text-[10px] font-black">
                  {report.dateRows.length}D · {report.shiftRows.length}S
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setViewMode("thermal")}
              className={`px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition ${
                viewMode === "thermal" ? "bg-slate-900 text-white shadow-xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Receipt className="w-3.5 h-3.5" /> Thermal 80mm / 58mm
            </button>
            <button
              type="button"
              onClick={() => setViewMode("whatsapp")}
              className={`px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition ${
                viewMode === "whatsapp" ? "bg-emerald-600 text-white shadow-xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" /> WhatsApp Directors Msg
            </button>
          </div>

          {report && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
              <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-800 border border-blue-200">
                Dips: {fmtQty(report.totalDipLiters, 0, 2)} L ({formatCurrency(report.totalDipCostValueKes)} cost)
              </span>
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                Fuel Sales: {fmtQty(report.totalMeterSalesLiters, 2, 3)} L
              </span>
              <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200">
                Total Rev: {formatCurrency(report.grandTotalRevenueKes)}
              </span>
            </div>
          )}
        </div>

        {/* Collapsible Override Editor */}
        {showOverrides && report && (
          <div className="p-3 rounded-2xl bg-amber-50/70 border border-amber-200/80 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-amber-900">
                Quick Physical Dip, Landing Cost/L &amp; LPG/Lubes Manual Entry (Updates Thermal, WhatsApp, PDF &amp; Excel Instantly)
              </p>
              <button
                type="button"
                onClick={handleResetOverrides}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 hover:underline"
              >
                <RotateCcw className="w-3 h-3" /> Clear Dip/LPG/Lubes Edits
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {report.tanks.map((t) => (
                <label key={t.tankId} className="block bg-white rounded-xl p-2 border border-amber-200/70">
                  <span className="block text-[10px] font-extrabold text-slate-600 uppercase">
                    {t.shortCode} Dip (L)
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    placeholder={String(Math.round(t.bookDipLiters * 100) / 100)}
                    value={manualDipOverrides[t.tankId] !== undefined ? String(manualDipOverrides[t.tankId]) : ""}
                    onChange={(e) => handleManualDipChange(t.tankId, e.target.value)}
                    className="mt-1 w-full text-xs font-mono font-bold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </label>
              ))}

              <label className="block bg-white rounded-xl p-2 border border-amber-200/70">
                <span className="block text-[10px] font-extrabold text-slate-600 uppercase">LPG (KG) Override</span>
                <input
                  type="number"
                  step="0.1"
                  placeholder={fmtQty(report.lpgTotalKg, 0, 2)}
                  value={manualLpgKgStr}
                  onChange={(e) => setManualLpgKgStr(e.target.value)}
                  className="mt-1 w-full text-xs font-mono font-bold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </label>

              <label className="block bg-white rounded-xl p-2 border border-amber-200/70">
                <span className="block text-[10px] font-extrabold text-slate-600 uppercase">LUBES (L) Override</span>
                <input
                  type="number"
                  step="0.05"
                  placeholder={fmtQty(report.lubesTotalLiters, 0, 2)}
                  value={manualLubesLitersStr}
                  onChange={(e) => setManualLubesLitersStr(e.target.value)}
                  className="mt-1 w-full text-xs font-mono font-bold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </label>

              {(inputs?.fuelTypes || []).map((ft) => (
                <label key={ft.fuel_type_id} className="block bg-white rounded-xl p-2 border border-amber-200/70">
                  <span className="block text-[10px] font-extrabold text-slate-600 uppercase truncate">
                    {ft.fuel_name} Cost/L (KES)
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Auto"
                    value={costOverrides[ft.fuel_type_id] !== undefined ? String(costOverrides[ft.fuel_type_id]) : ""}
                    onChange={(e) => handleCostOverrideChange(ft.fuel_type_id, e.target.value)}
                    className="mt-1 w-full text-xs font-mono font-bold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </label>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Modal Main Content */}
      <div className="p-4 sm:p-6 space-y-5">
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
            <RefreshCw className="w-7 h-7 animate-spin text-blue-600" />
            <p className="text-xs font-bold">Compiling Tank Dips, Forecourt Meters &amp; Financials...</p>
          </div>
        ) : error ? (
          <div className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
            {error}
          </div>
        ) : !report ? null : viewMode === "executive" ? (
          <>
            {/* Executive Grand Final Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-2xl bg-white border border-blue-200/80 p-3.5 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold text-blue-700 uppercase tracking-wide">
                    1. Grand Tank Dips
                  </span>
                  <Droplet className="w-4 h-4 text-blue-600" />
                </div>
                <p className="text-xl font-black text-slate-900 tabular-nums mt-1">
                  {fmtQty(report.totalDipLiters, 0, 2)} L
                </p>
                <div className="mt-2 pt-2 border-t border-slate-100 text-[11px] space-y-0.5 tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Value @ Cost:</span>
                    <span className="font-extrabold text-slate-800">{formatCurrency(report.totalDipCostValueKes)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Value @ Sales:</span>
                    <span className="font-extrabold text-emerald-700">
                      {formatCurrency(report.totalDipSalesValueKes)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-white border border-emerald-200/80 p-3.5 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold text-emerald-700 uppercase tracking-wide">
                    2. Total Fuel Meters
                  </span>
                  <Gauge className="w-4 h-4 text-emerald-600" />
                </div>
                <p className="text-xl font-black text-slate-900 tabular-nums mt-1">
                  {fmtQty(report.totalMeterSalesLiters, 2, 3)} L
                </p>
                <div className="mt-2 pt-2 border-t border-slate-100 text-[11px] space-y-0.5 tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Fuel Sales:</span>
                    <span className="font-extrabold text-slate-900">{formatCurrency(report.totalFuelSalesKes)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Fuel GP:</span>
                    <span className="font-extrabold text-emerald-700">{formatCurrency(report.totalFuelProfitKes)}</span>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-white border border-indigo-200/80 p-3.5 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold text-indigo-700 uppercase tracking-wide">
                    3. Grand Total Revenue
                  </span>
                  <DollarSign className="w-4 h-4 text-indigo-600" />
                </div>
                <p className="text-xl font-black text-slate-900 tabular-nums mt-1">
                  {formatCurrency(report.grandTotalRevenueKes)}
                </p>
                <div className="mt-2 pt-2 border-t border-slate-100 text-[11px] space-y-0.5 tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-slate-500">COGS / Cost:</span>
                    <span className="font-bold text-slate-700">{formatCurrency(report.grandTotalCostKes)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Gross Profit:</span>
                    <span className="font-extrabold text-emerald-700">
                      {formatCurrency(report.grandTotalGrossProfitKes)} ({report.grossMarginPct.toFixed(1)}%)
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-white border border-amber-200/80 p-3.5 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold text-amber-700 uppercase tracking-wide">
                    4. Net Cash Control
                  </span>
                  <Receipt className="w-4 h-4 text-amber-600" />
                </div>
                <p className="text-xl font-black text-slate-900 tabular-nums mt-1">
                  {formatCurrency(report.netCashExpectedKes)}
                </p>
                <div className="mt-2 pt-2 border-t border-slate-100 text-[11px] space-y-0.5 tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-slate-500">M-Pesa Till:</span>
                    <span className="font-extrabold text-emerald-700">{formatCurrency(report.mpesaSalesKes)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Credit / OpEx:</span>
                    <span className="font-bold text-slate-700">
                      {formatCurrency(report.creditSalesKes)} / {formatCurrency(report.expensesKes)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Main 2-Column Executive Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left 5 cols: Dips + LPG & Lubes */}
              <div className="lg:col-span-5 space-y-4">
                <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-xs">
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-black text-slate-900 uppercase tracking-wide">
                          DIPS FOR {report.stationShortName} · {report.dateDisplay}
                        </h3>
                        <p className="text-[11px] text-slate-500">Physical dips, capacity fill &amp; stock valuation</p>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-100 text-blue-800">
                        {report.tanks.length} Tanks
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => handlePrintDipsThermal(thermalWidthMm, true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-900 text-white text-[10px] font-bold hover:bg-slate-800 transition"
                      >
                        <Receipt className="w-3 h-3 text-emerald-300" />
                        Print Dips ({thermalWidthMm}mm)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadDipsPng(thermalWidthMm)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-600 text-white text-[10px] font-bold hover:bg-indigo-700 transition"
                      >
                        <ImageIcon className="w-3 h-3" />
                        Dips PNG
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadDipsPdf(thermalWidthMm)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-600 text-white text-[10px] font-bold hover:bg-blue-700 transition"
                      >
                        <Download className="w-3 h-3" />
                        Dips PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => handleShareDipsPngWhatsApp(thermalWidthMm)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[10px] font-bold hover:bg-emerald-700 transition shadow-xs"
                      >
                        <Share2 className="w-3 h-3" />
                        WhatsApp PNG
                      </button>
                      <button
                        type="button"
                        onClick={handleCopyDipsWhatsApp}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-slate-300 text-slate-700 text-[10px] font-bold hover:bg-slate-100 transition"
                      >
                        <Copy className="w-3 h-3" />
                        Copy Text
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-slate-50/70 text-slate-500 border-b border-slate-200 text-[10px] uppercase">
                          <th className="py-2 px-3 text-left font-extrabold">Tank</th>
                          <th className="py-2 px-2 text-right font-extrabold">Dip (L)</th>
                          <th className="py-2 px-2 text-right font-extrabold">Fill</th>
                          <th className="py-2 px-2 text-right font-extrabold">Cost Val</th>
                          <th className="py-2 px-3 text-right font-extrabold">Sales Val</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 tabular-nums">
                        {report.tanks.map((t) => (
                          <tr key={t.tankId} className="hover:bg-slate-50/80">
                            <td className="py-2 px-3">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: t.colorCode }}
                                />
                                <span className="font-black text-slate-900">{t.shortCode}</span>
                                <span className="text-[10px] px-1.5 py-0 rounded bg-slate-100 text-slate-600 font-bold">
                                  {t.dipSource === "manual_override"
                                    ? "EDIT"
                                    : t.dipSource === "physical_dip"
                                      ? "DIP"
                                      : "BOOK"}
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-500 truncate max-w-[140px]">
                                {t.fuelName} · Buy {formatExactPrice(t.costPerLiter)}
                              </div>
                            </td>
                            <td className="py-2 px-2 text-right font-black text-slate-900">
                              {fmtQty(t.physicalDipLiters, 0, 2)}
                            </td>
                            <td className="py-2 px-2 text-right font-bold text-slate-600">{t.fillPct.toFixed(0)}%</td>
                            <td className="py-2 px-2 text-right font-bold text-slate-700">
                              {formatCurrency(t.stockValueCostKes)}
                            </td>
                            <td className="py-2 px-3 text-right font-extrabold text-emerald-700">
                              {formatCurrency(t.stockValueSalesKes)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-slate-900 text-white font-black tabular-nums">
                          <td className="py-2.5 px-3 text-[11px] uppercase">GRAND TOTAL TANKS</td>
                          <td className="py-2.5 px-2 text-right">{fmtQty(report.totalDipLiters, 0, 2)} L</td>
                          <td className="py-2.5 px-2 text-right">—</td>
                          <td className="py-2.5 px-2 text-right text-amber-300">
                            {formatCurrency(report.totalDipCostValueKes)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-emerald-300">
                            {formatCurrency(report.totalDipSalesValueKes)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>

                {/* LPG & Lubricants Executive Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-white border border-orange-200 p-3.5 shadow-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 text-[11px] font-black text-orange-700 uppercase">
                        <Flame className="w-3.5 h-3.5" /> LPG CYLINDERS
                      </span>
                      <span className="text-[10px] font-bold text-slate-500">{report.lpgTotalUnits} units</span>
                    </div>
                    <p className="text-lg font-black text-slate-900 tabular-nums">
                      LPG - {fmtQty(report.lpgTotalKg, 0, 2)} KG
                    </p>
                    <div className="text-[11px] space-y-0.5 tabular-nums pt-1 border-t border-slate-100">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Sales:</span>
                        <span className="font-extrabold text-slate-900">{formatCurrency(report.lpgSalesKes)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Cost / GP:</span>
                        <span className="font-bold text-emerald-700">
                          {formatCurrency(report.lpgCostKes)} / {formatCurrency(report.lpgProfitKes)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-white border border-purple-200 p-3.5 shadow-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 text-[11px] font-black text-purple-700 uppercase">
                        <Package className="w-3.5 h-3.5" /> LUBRICANTS
                      </span>
                      <span className="text-[10px] font-bold text-slate-500">{report.lubesTotalUnits} units</span>
                    </div>
                    <p className="text-lg font-black text-slate-900 tabular-nums">
                      LUBES - {fmtQty(report.lubesTotalLiters, 0, 2)} L
                    </p>
                    <div className="text-[11px] space-y-0.5 tabular-nums pt-1 border-t border-slate-100">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Sales:</span>
                        <span className="font-extrabold text-slate-900">{formatCurrency(report.lubesSalesKes)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Cost / GP:</span>
                        <span className="font-bold text-emerald-700">
                          {formatCurrency(report.lubesCostKes)} / {formatCurrency(report.lubesProfitKes)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Tenders & Cash Settlement Summary */}
                <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs space-y-2.5">
                  <h4 className="text-xs font-black text-slate-900 uppercase tracking-wide">
                    Payment Tenders &amp; Cash Control
                  </h4>
                  <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                    <div className="p-2 rounded-xl bg-slate-50 border border-slate-200/70">
                      <span className="text-[10px] font-bold text-slate-500 uppercase">Cash Sales</span>
                      <p className="font-black text-slate-900">{formatCurrency(report.cashSalesKes)}</p>
                    </div>
                    <div className="p-2 rounded-xl bg-emerald-50/70 border border-emerald-200/70">
                      <span className="text-[10px] font-bold text-emerald-700 uppercase">M-Pesa Till</span>
                      <p className="font-black text-emerald-800">{formatCurrency(report.mpesaSalesKes)}</p>
                    </div>
                    <div className="p-2 rounded-xl bg-amber-50/70 border border-amber-200/70">
                      <span className="text-[10px] font-bold text-amber-700 uppercase">Credit Invoices</span>
                      <p className="font-black text-amber-800">{formatCurrency(report.creditSalesKes)}</p>
                    </div>
                    <div className="p-2 rounded-xl bg-blue-50/70 border border-blue-200/70">
                      <span className="text-[10px] font-bold text-blue-700 uppercase">Visa / Card</span>
                      <p className="font-black text-blue-800">{formatCurrency(report.cardSalesKes)}</p>
                    </div>
                    <div className="p-2 rounded-xl bg-rose-50/70 border border-rose-200/70">
                      <span className="text-[10px] font-bold text-rose-700 uppercase">Shift OpEx / Drops</span>
                      <p className="font-black text-rose-800">
                        -{formatCurrency(report.expensesKes)} / -{formatCurrency(report.cashDropsKes)}
                      </p>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-900 text-white">
                      <span className="text-[10px] font-bold text-emerald-300 uppercase">Net Cash Handover</span>
                      <p className="font-black">{formatCurrency(report.netCashExpectedKes)}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right 7 cols: Meter Sales + Nozzle A/B Detail */}
              <div className="lg:col-span-7 space-y-4">
                <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-xs">
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-black text-slate-900 uppercase tracking-wide">
                          METER SALES · COMBINED BY TANK &amp; NOZZLE A/B
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          PMS: {fmtQty(report.pmsMeterLiters, 2, 3)} L ({formatCurrency(report.pmsSalesKes)}) · AGO:{" "}
                          {fmtQty(report.agoMeterLiters, 2, 3)} L ({formatCurrency(report.agoSalesKes)})
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full text-xs font-black bg-emerald-600 text-white tabular-nums">
                        TOTAL SALES: {fmtQty(report.totalMeterSalesLiters, 2, 3)} L
                      </span>
                    </div>
                    {report.tankMeters.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {report.tankMeters.map((tm) => (
                          <span
                            key={`pill_${tm.key}`}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[10px] font-bold text-slate-800 shadow-2xs tabular-nums"
                          >
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: tm.colorCode }}
                            />
                            <span className="font-black text-slate-900">{tm.tankShortCode}:</span>
                            <span>{fmtQty(tm.meterSoldLiters, 2, 3)} L</span>
                            <span className="text-emerald-700 font-extrabold">({formatCurrency(tm.salesValueKes)})</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-slate-50/70 text-slate-500 border-b border-slate-200 text-[10px] uppercase">
                          <th className="py-2 px-3 text-left font-extrabold">Underground Tank / Dispenser &amp; Nozzles</th>
                          <th className="py-2 px-2 text-right font-extrabold">Meter L</th>
                          <th className="py-2 px-2 text-right font-extrabold">POS L</th>
                          <th className="py-2 px-2 text-right font-extrabold">Sales (KES)</th>
                          <th className="py-2 px-2 text-right font-extrabold">Cost (KES)</th>
                          <th className="py-2 px-3 text-right font-extrabold">Profit</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 tabular-nums">
                        {report.tankMeters.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-10 text-center text-slate-400 font-semibold">
                              No pump shifts found for {report.dateDisplay} ({report.shiftWindow.toUpperCase()}). Try switching date window or station.
                            </td>
                          </tr>
                        ) : (
                          report.tankMeters.map((tm) => (
                            <React.Fragment key={tm.key}>
                              <tr className="bg-blue-50/75 border-t border-blue-200/80">
                                <td className="py-2.5 px-3">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span
                                      className="w-2.5 h-2.5 rounded-full shrink-0"
                                      style={{ backgroundColor: tm.colorCode }}
                                    />
                                    <span className="font-black text-slate-950">{tm.tankShortCode}</span>
                                    <span className="text-[11px] font-bold text-slate-700">{tm.tankName}</span>
                                    <span className="px-1.5 py-0 rounded-full bg-blue-100 text-blue-800 text-[9.5px] font-extrabold">
                                      {tm.pumpCount} {tm.pumpCount === 1 ? "Pump" : "Pumps"}
                                    </span>
                                    {tm.liveCount > 0 && (
                                      <span className="px-1.5 py-0 rounded-full bg-emerald-100 text-emerald-800 text-[9px] font-black">
                                        LIVE ({tm.liveCount})
                                      </span>
                                    )}
                                  </div>
                                  {tm.physicalDipLiters > 0 && (
                                    <div className="text-[10px] text-slate-500 pl-4 mt-0.5">
                                      Tank Dip: <strong className="text-slate-700">{fmtQty(tm.physicalDipLiters, 0, 2)} L</strong> ({tm.fillPct.toFixed(0)}%)
                                    </div>
                                  )}
                                </td>
                                <td className="py-2.5 px-2 text-right font-black text-slate-950">
                                  {fmtQty(tm.meterSoldLiters, 2, 3)}
                                  <div className="text-[10px] font-normal text-slate-500">
                                    @{formatExactPrice(tm.pricePerLiter)}
                                  </div>
                                </td>
                                <td className="py-2.5 px-2 text-right font-extrabold text-slate-700">
                                  {fmtQty(tm.posSoldLiters, 2, 3)}
                                  {Math.abs(tm.meterVsPosGapLiters) > 0.5 && (
                                    <div className="text-[10px] font-bold text-amber-600">
                                      Gap {fmtQty(tm.meterVsPosGapLiters, 2, 2)}L
                                    </div>
                                  )}
                                </td>
                                <td className="py-2.5 px-2 text-right font-black text-slate-950">
                                  {formatCurrency(tm.salesValueKes)}
                                </td>
                                <td className="py-2.5 px-2 text-right font-bold text-slate-700">
                                  {formatCurrency(tm.costValueKes)}
                                </td>
                                <td className="py-2.5 px-3 text-right font-black text-emerald-700">
                                  {formatCurrency(tm.profitKes)}
                                </td>
                              </tr>
                              {tm.pumps.map((m) => (
                                <tr key={m.key} className="hover:bg-slate-50/80 align-top">
                                  <td className="py-2 pl-6 pr-3">
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-slate-400 font-bold">↳</span>
                                      <span className="font-bold text-slate-800">{m.shortCode}</span>
                                      <span className="text-[11px] font-semibold text-slate-600">{m.pumpName}</span>
                                      {m.liveCount > 0 && (
                                        <span className="px-1.5 py-0 rounded-full bg-emerald-100 text-emerald-800 text-[9px] font-black">
                                          LIVE
                                        </span>
                                      )}
                                    </div>
                                    <div className="mt-1 space-y-0.5 pl-4 text-[10px] font-mono text-slate-600">
                                      {m.nozzles.map((nz) => (
                                        <div key={nz.nozzleLetter} className="flex items-center justify-between gap-2">
                                          <span>
                                            Nozzle {nz.nozzleLetter}: {fmtQty(nz.openMeter, 0, 3)} &rarr;{" "}
                                            {fmtQty(nz.closeMeter, 0, 3)}
                                          </span>
                                          <span className="font-bold text-slate-900">{fmtQty(nz.soldLiters, 2, 3)} L</span>
                                        </div>
                                      ))}
                                      {m.attendants.length > 0 && (
                                        <div className="font-sans text-[10px] text-slate-400 truncate">
                                          Attendants: {m.attendants.join(", ")}
                                        </div>
                                      )}
                                    </div>
                                  </td>
                                  <td className="py-2 px-2 text-right font-bold text-slate-800">
                                    {fmtQty(m.meterSoldLiters, 2, 3)}
                                    <div className="text-[10px] font-normal text-slate-400">
                                      @{formatExactPrice(m.pricePerLiter)}
                                    </div>
                                  </td>
                                  <td className="py-2 px-2 text-right font-semibold text-slate-600">
                                    {fmtQty(m.posSoldLiters, 2, 3)}
                                    {Math.abs(m.meterVsPosGapLiters) > 0.5 && (
                                      <div className="text-[10px] font-bold text-amber-600">
                                        Gap {fmtQty(m.meterVsPosGapLiters, 2, 2)}L
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-2 px-2 text-right font-bold text-slate-800">
                                    {formatCurrency(m.salesValueKes)}
                                  </td>
                                  <td className="py-2 px-2 text-right font-semibold text-slate-600">
                                    {formatCurrency(m.costValueKes)}
                                  </td>
                                  <td className="py-2 px-3 text-right font-bold text-emerald-700">
                                    {formatCurrency(m.profitKes)}
                                  </td>
                                </tr>
                              ))}
                            </React.Fragment>
                          ))
                        )}
                      </tbody>
                      <tfoot>
                        <tr className="bg-slate-900 text-white font-black tabular-nums">
                          <td className="py-2.5 px-3 text-[11px] uppercase">TOTAL FUEL METER SALES</td>
                          <td className="py-2.5 px-2 text-right text-emerald-300">
                            {fmtQty(report.totalMeterSalesLiters, 2, 3)} L
                          </td>
                          <td className="py-2.5 px-2 text-right">{fmtQty(report.totalPosSalesLiters, 2, 3)} L</td>
                          <td className="py-2.5 px-2 text-right">{formatCurrency(report.totalFuelSalesKes)}</td>
                          <td className="py-2.5 px-2 text-right text-amber-300">
                            {formatCurrency(report.totalFuelCostKes)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-emerald-300">
                            {formatCurrency(report.totalFuelProfitKes)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>

                {/* SKU Details for LPG & Lubes when present */}
                {(report.lpgLines.length > 0 || report.lubesLines.length > 0) && (
                  <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-xs">
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                      <h4 className="text-xs font-black text-slate-900 uppercase">LPG &amp; Lubricants SKU Breakdown</h4>
                      <span className="text-[11px] font-bold text-slate-600 tabular-nums">
                        Combined GP: {formatCurrency(report.lpgProfitKes + report.lubesProfitKes)}
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="bg-slate-50/70 text-slate-500 border-b border-slate-200 text-[10px] uppercase">
                            <th className="py-1.5 px-3 text-left font-extrabold">Item</th>
                            <th className="py-1.5 px-2 text-right font-extrabold">Units</th>
                            <th className="py-1.5 px-2 text-right font-extrabold">Vol/Wt</th>
                            <th className="py-1.5 px-2 text-right font-extrabold">Sales</th>
                            <th className="py-1.5 px-3 text-right font-extrabold">Profit</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 tabular-nums">
                          {report.lpgLines.map((item) => (
                            <tr key={`lpg-${item.id}`} className="hover:bg-slate-50">
                              <td className="py-1.5 px-3 font-bold text-slate-800">{item.name}</td>
                              <td className="py-1.5 px-2 text-right font-bold">{item.qtyUnits}</td>
                              <td className="py-1.5 px-2 text-right font-extrabold text-orange-700">
                                {fmtQty(item.volumeValue, 0, 2)} {item.volumeUnit}
                              </td>
                              <td className="py-1.5 px-2 text-right font-bold">{formatCurrency(item.totalSalesKes)}</td>
                              <td className="py-1.5 px-3 text-right font-extrabold text-emerald-700">
                                {formatCurrency(item.profitKes)}
                              </td>
                            </tr>
                          ))}
                          {report.lubesLines.map((item) => (
                            <tr key={`lube-${item.id}`} className="hover:bg-slate-50">
                              <td className="py-1.5 px-3 font-bold text-slate-800">{item.name}</td>
                              <td className="py-1.5 px-2 text-right font-bold">{item.qtyUnits}</td>
                              <td className="py-1.5 px-2 text-right font-extrabold text-purple-700">
                                {fmtQty(item.volumeValue, 0, 2)} {item.volumeUnit}
                              </td>
                              <td className="py-1.5 px-2 text-right font-bold">{formatCurrency(item.totalSalesKes)}</td>
                              <td className="py-1.5 px-3 text-right font-extrabold text-emerald-700">
                                {formatCurrency(item.profitKes)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </div>
            {/* Shiftwise Day vs Night Quick Strip inside Executive Brief */}
            {report.shiftWindowSubtotals.length > 0 && (
              <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wide">
                      Shiftwise Summary (Day vs Night) &amp; Datewise Coverage ({report.dateRows.length} Day(s))
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Split across {report.shiftRows.length} shift sessions &amp; {report.nozzleRows.length} physical nozzles
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setViewMode("breakdown")}
                    className="px-3 py-1 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-extrabold transition"
                  >
                    Open Full Datewise &amp; Shiftwise Ledger &rarr;
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 tabular-nums">
                  {report.shiftWindowSubtotals.map((w) => (
                    <div
                      key={w.shiftType}
                      className={`p-3 rounded-xl border ${
                        w.shiftType === "day"
                          ? "bg-amber-50/50 border-amber-200"
                          : "bg-indigo-50/50 border-indigo-200"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase text-slate-900">
                          {w.label} ({w.shiftCount} shifts{w.liveCount > 0 ? ` · ${w.liveCount} LIVE` : ""})
                        </span>
                        <span className="text-xs font-black text-emerald-700">
                          {formatCurrency(w.totalRevenueKes)}
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-700 font-semibold">
                        <span>Fuel: {fmtQty(w.meterLiters, 2, 3)} L</span>
                        <span>PMS: {fmtQty(w.pmsLiters, 0, 2)} L</span>
                        <span>AGO: {fmtQty(w.agoLiters, 0, 2)} L</span>
                        <span>Cash: {formatCurrency(w.cashKes)}</span>
                        <span>M-Pesa: {formatCurrency(w.mpesaKes)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : viewMode === "breakdown" ? (
          /* Dedicated Datewise + Shiftwise + Nozzlewise Audit Tab */
          <div className="space-y-5">
            {/* 1. Shiftwise Comparison Subtotals */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 tabular-nums">
              {report.shiftWindowSubtotals.map((w) => (
                <div
                  key={w.shiftType}
                  onClick={() => setShiftWindow(shiftWindow === w.shiftType ? "all" : w.shiftType)}
                  className={`cursor-pointer rounded-2xl p-4 border transition shadow-xs ${
                    w.shiftType === "day"
                      ? "bg-gradient-to-br from-amber-50 to-white border-amber-200 hover:border-amber-400"
                      : "bg-gradient-to-br from-indigo-50 to-white border-indigo-200 hover:border-indigo-400"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase text-slate-900">
                      <Clock className="w-3.5 h-3.5" /> {w.label}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-white border border-slate-200 text-slate-700">
                      {w.shiftCount} Shifts{w.liveCount > 0 ? ` · ${w.liveCount} LIVE` : ""}
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <span className="block text-[10px] font-bold text-slate-500">FUEL METER</span>
                      <span className="font-black text-slate-900">{fmtQty(w.meterLiters, 2, 3)} L</span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold text-slate-500">REVENUE</span>
                      <span className="font-black text-emerald-700">{formatCurrency(w.totalRevenueKes)}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold text-slate-500">FUEL GP</span>
                      <span className="font-black text-blue-700">{formatCurrency(w.fuelProfitKes)}</span>
                    </div>
                  </div>
                  <div className="mt-2 pt-2 border-t border-slate-200/70 flex flex-wrap gap-3 text-[11px] text-slate-600 font-semibold">
                    <span>Cash: {formatCurrency(w.cashKes)}</span>
                    <span>M-Pesa: {formatCurrency(w.mpesaKes)}</span>
                    <span>Credit: {formatCurrency(w.creditKes)}</span>
                    <span>OpEx: {formatCurrency(w.expensesKes)}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* 2. Datewise Daily Breakdown Table */}
            <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-xs">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-black text-slate-900 uppercase tracking-wide">
                    1. Datewise Daily Performance &amp; EOD Tank Dips ({report.dateRows.length} Day(s))
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Click any date row to focus the entire brief on that single calendar date
                  </p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50/70 text-slate-500 border-b border-slate-200 text-[10px] uppercase">
                      <th className="py-2 px-3 text-left font-extrabold">Date (EAT)</th>
                      <th className="py-2 px-2 text-center font-extrabold">Shifts</th>
                      <th className="py-2 px-2 text-right font-extrabold">Fuel (L)</th>
                      <th className="py-2 px-2 text-right font-extrabold">LPG / Lubes</th>
                      <th className="py-2 px-2 text-right font-extrabold">Total Rev</th>
                      <th className="py-2 px-2 text-right font-extrabold">Gross Profit</th>
                      <th className="py-2 px-2 text-right font-extrabold">Cash / M-Pesa / Cr</th>
                      <th className="py-2 px-3 text-left font-extrabold">Closing Dips Snapshot</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {report.dateRows.map((dr) => (
                      <tr
                        key={dr.dateKey}
                        onClick={() => {
                          setDateFrom(dr.dateKey)
                          setDateTo(dr.dateKey)
                        }}
                        className="hover:bg-blue-50/60 cursor-pointer transition"
                      >
                        <td className="py-2 px-3 font-black text-blue-800">{dr.dateDisplay}</td>
                        <td className="py-2 px-2 text-center font-bold text-slate-700">
                          {dr.dayShiftCount}D / {dr.nightShiftCount}N
                        </td>
                        <td className="py-2 px-2 text-right font-black text-slate-900">
                          {fmtQty(dr.meterLiters, 2, 3)} L
                          <div className="text-[10px] font-normal text-slate-500">
                            P:{fmtQty(dr.pmsLiters, 0, 1)} · D:{fmtQty(dr.agoLiters, 0, 1)}
                          </div>
                        </td>
                        <td className="py-2 px-2 text-right font-bold text-slate-700">
                          {fmtQty(dr.lpgKg, 0, 1)}KG / {fmtQty(dr.lubesLiters, 0, 2)}L
                        </td>
                        <td className="py-2 px-2 text-right font-extrabold text-slate-900">
                          {formatCurrency(dr.totalRevenueKes)}
                        </td>
                        <td className="py-2 px-2 text-right font-extrabold text-emerald-700">
                          {formatCurrency(dr.grossProfitKes)}
                        </td>
                        <td className="py-2 px-2 text-right text-[11px] font-semibold text-slate-700">
                          {fmtQty(dr.cashKes, 0, 0)} / {fmtQty(dr.mpesaKes, 0, 0)} / {fmtQty(dr.creditKes, 0, 0)}
                          {dr.expensesKes > 0 && (
                            <div className="text-[10px] text-rose-600">OpEx -{formatCurrency(dr.expensesKes)}</div>
                          )}
                        </td>
                        <td className="py-2 px-3 text-[11px] font-mono text-slate-600">
                          {dr.dipSummaryText || "—"}
                          <div className="text-[10px] text-slate-400">Total {fmtQty(dr.totalDipLitersOnDate, 0, 0)} L</div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 3. Shiftwise & Attendant Accountability Table */}
            <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-xs">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-black text-slate-900 uppercase tracking-wide">
                    2. Shiftwise &amp; Attendant Accountability Ledger ({report.shiftRows.length} Shifts)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Exact Day / Night windows, Nozzle A &amp; B opening&rarr;closing readings, POS checks &amp; tender totals
                  </p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50/70 text-slate-500 border-b border-slate-200 text-[10px] uppercase">
                      <th className="py-2 px-3 text-left font-extrabold">Date / Window</th>
                      <th className="py-2 px-2 text-left font-extrabold">Pump / Attendant</th>
                      <th className="py-2 px-2 text-left font-extrabold">Nozzle A &amp; B Meters</th>
                      <th className="py-2 px-2 text-right font-extrabold">Meter (L)</th>
                      <th className="py-2 px-2 text-right font-extrabold">Sales (KES)</th>
                      <th className="py-2 px-2 text-right font-extrabold">Profit</th>
                      <th className="py-2 px-3 text-right font-extrabold">Cash / M-Pesa / Cr</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {report.shiftRows.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-400 font-semibold">
                          No pump shifts match the selected station / date / Day-Night window.
                        </td>
                      </tr>
                    ) : (
                      report.shiftRows.map((sr) => (
                        <tr key={sr.pumpShiftId} className="hover:bg-slate-50/80 align-top">
                          <td className="py-2 px-3">
                            <div className="font-black text-slate-900">{sr.dateDisplay}</div>
                            <div className="flex items-center gap-1 mt-0.5">
                              <span
                                className={`px-1.5 py-0 rounded text-[9px] font-black uppercase ${
                                  sr.shiftType === "day"
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-indigo-100 text-indigo-800"
                                }`}
                              >
                                {sr.shiftType}
                              </span>
                              <span
                                className={`px-1.5 py-0 rounded text-[9px] font-black ${
                                  sr.isClosed ? "bg-slate-100 text-slate-600" : "bg-emerald-100 text-emerald-800"
                                }`}
                              >
                                {sr.isClosed ? "CLOSED" : "LIVE"}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              {sr.openTimeDisplay} &rarr; {sr.closeTimeDisplay}
                            </div>
                          </td>
                          <td className="py-2 px-2">
                            <div className="font-black text-slate-900">
                              {sr.pumpShortCode} · {sr.pumpName}
                            </div>
                            <div className="text-[11px] font-bold text-blue-700">{sr.attendantName}</div>
                            <div className="text-[10px] text-slate-400">{sr.fuelName}</div>
                          </td>
                          <td className="py-2 px-2 font-mono text-[10px] text-slate-700">
                            <div>
                              A: {fmtQty(sr.nozzleAOpen, 0, 2)} &rarr; {fmtQty(sr.nozzleAClose, 0, 2)} (
                              <strong>{fmtQty(sr.nozzleALiters, 2, 3)}L</strong>)
                            </div>
                            <div>
                              B: {fmtQty(sr.nozzleBOpen, 0, 2)} &rarr; {fmtQty(sr.nozzleBClose, 0, 2)} (
                              <strong>{fmtQty(sr.nozzleBLiters, 2, 3)}L</strong>)
                            </div>
                          </td>
                          <td className="py-2 px-2 text-right font-black text-slate-900">
                            {fmtQty(sr.meterLiters, 2, 3)} L
                            <div className="text-[10px] font-normal text-slate-500">
                              POS {fmtQty(sr.posLiters, 2, 2)} L
                            </div>
                          </td>
                          <td className="py-2 px-2 text-right font-extrabold text-slate-900">
                            {formatCurrency(sr.salesKes)}
                          </td>
                          <td className="py-2 px-2 text-right font-bold text-emerald-700">
                            {formatCurrency(sr.profitKes)}
                          </td>
                          <td className="py-2 px-3 text-right text-[11px] text-slate-700 font-semibold">
                            {fmtQty(sr.cashKes, 0, 0)} / {fmtQty(sr.mpesaKes, 0, 0)} / {fmtQty(sr.creditKes, 0, 0)}
                            {sr.expensesKes > 0 && (
                              <div className="text-[10px] text-rose-600">Exp {formatCurrency(sr.expensesKes)}</div>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 4. Nozzlewise Summary Ledger */}
            <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-xs">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-xs font-black text-slate-900 uppercase tracking-wide">
                  3. Nozzlewise Totals Ledger ({report.nozzleRows.length} Physical Nozzles)
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50/70 text-slate-500 border-b border-slate-200 text-[10px] uppercase">
                      <th className="py-1.5 px-3 text-left font-extrabold">Nozzle</th>
                      <th className="py-1.5 px-2 text-left font-extrabold">Grade</th>
                      <th className="py-1.5 px-2 text-right font-extrabold">Open Meter</th>
                      <th className="py-1.5 px-2 text-right font-extrabold">Close Meter</th>
                      <th className="py-1.5 px-2 text-right font-extrabold">Dispensed (L)</th>
                      <th className="py-1.5 px-2 text-right font-extrabold">Sales (KES)</th>
                      <th className="py-1.5 px-3 text-right font-extrabold">Profit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {report.nozzleRows.map((nz) => (
                      <tr key={`${nz.pumpId}-${nz.nozzleLetter}`} className="hover:bg-slate-50">
                        <td className="py-1.5 px-3 font-black text-slate-900">
                          {nz.pumpShortCode}-{nz.nozzleLetter}{" "}
                          <span className="font-normal text-[11px] text-slate-500">({nz.nozzleLabel})</span>
                        </td>
                        <td className="py-1.5 px-2 text-slate-600 font-semibold">{nz.fuelName}</td>
                        <td className="py-1.5 px-2 text-right font-mono">{fmtQty(nz.openMeter, 0, 3)}</td>
                        <td className="py-1.5 px-2 text-right font-mono">{fmtQty(nz.closeMeter, 0, 3)}</td>
                        <td className="py-1.5 px-2 text-right font-black text-blue-800">
                          {fmtQty(nz.soldLiters, 2, 3)} L
                        </td>
                        <td className="py-1.5 px-2 text-right font-extrabold text-slate-900">
                          {formatCurrency(nz.salesKes)}
                        </td>
                        <td className="py-1.5 px-3 text-right font-bold text-emerald-700">
                          {formatCurrency(nz.profitKes)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : viewMode === "thermal" ? (
          /* Thermal 80mm / 58mm Detailed Directors Roll Live Simulator */
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="inline-flex rounded-full bg-slate-100 p-0.5 border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setThermalScope("full")}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition ${
                      thermalScope === "full" ? "bg-blue-600 text-white" : "text-slate-600"
                    }`}
                  >
                    Full Brief
                  </button>
                  <button
                    type="button"
                    onClick={() => setThermalScope("dips")}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition ${
                      thermalScope === "dips" ? "bg-blue-600 text-white" : "text-slate-600"
                    }`}
                  >
                    Dips Only Roll
                  </button>
                </div>

                <div className="inline-flex rounded-full bg-slate-100 p-0.5 border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setThermalWidthMm(80)}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition ${
                      thermalWidthMm === 80 ? "bg-slate-900 text-white" : "text-slate-600"
                    }`}
                  >
                    80mm
                  </button>
                  <button
                    type="button"
                    onClick={() => setThermalWidthMm(58)}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition ${
                      thermalWidthMm === 58 ? "bg-slate-900 text-white" : "text-slate-600"
                    }`}
                  >
                    58mm
                  </button>
                </div>

                {thermalScope === "full" && (
                  <>
                    <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeDatewise}
                        onChange={(e) => setIncludeDatewise(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      Datewise
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeShiftwise}
                        onChange={(e) => setIncludeShiftwise(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      Shiftwise
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeNozzleDetails}
                        onChange={(e) => setIncludeNozzleDetails(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      Nozzle A/B
                    </label>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    thermalScope === "dips"
                      ? handleDownloadDipsPng(thermalWidthMm)
                      : handleDownloadFullThermalPng(thermalWidthMm)
                  }
                  className="rounded-full text-xs font-bold border-indigo-300 text-indigo-800 hover:bg-indigo-50"
                >
                  <ImageIcon className="w-3.5 h-3.5" /> Save PNG
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleDownloadDipsPdf(thermalWidthMm)}
                  className="rounded-full text-xs font-bold border-blue-300 text-blue-800 hover:bg-blue-50"
                >
                  <Download className="w-3.5 h-3.5" /> Save Dips PDF
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    thermalScope === "dips"
                      ? handleShareDipsPngWhatsApp(thermalWidthMm)
                      : handleShareFullThermalPngWhatsApp(thermalWidthMm)
                  }
                  className="rounded-full text-xs font-bold border-emerald-400 bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  <Share2 className="w-3.5 h-3.5" /> WhatsApp PNG
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    thermalScope === "dips"
                      ? handlePrintDipsThermal(thermalWidthMm, false)
                      : handlePrintThermal(thermalWidthMm, false)
                  }
                  className="rounded-full text-xs font-bold"
                >
                  Open Window
                </Button>
                <Button
                  variant="aurora"
                  size="sm"
                  onClick={() =>
                    thermalScope === "dips"
                      ? handlePrintDipsThermal(thermalWidthMm, true)
                      : handlePrintThermal(thermalWidthMm, true)
                  }
                  className="rounded-full text-xs font-bold"
                >
                  <Printer className="w-3.5 h-3.5" /> Print {thermalScope === "dips" ? "Dips" : ""} {thermalWidthMm}mm
                </Button>
              </div>
            </div>

            {/* Paper Simulator */}
            <div className="flex justify-center py-4 bg-slate-200/70 rounded-2xl border border-slate-300/80 overflow-x-auto">
              <div
                style={{ width: thermalWidthMm === 80 ? "380px" : "290px" }}
                className="bg-white text-slate-950 font-mono p-4 shadow-xl border border-slate-300 rounded-sm text-[11px] leading-snug"
              >
                <div className="text-center border-b-2 border-dashed border-slate-900 pb-2 mb-2">
                  <div className="text-sm font-black uppercase">{report.companyName}</div>
                  {report.kraPin && <div className="text-[10px]">KRA PIN: {report.kraPin}</div>}
                  {report.stationPhone && <div className="text-[10px]">TEL: {report.stationPhone}</div>}
                  <div className="mt-1.5 py-1 bg-slate-950 text-white font-black tracking-wide text-[10px]">
                    {thermalScope === "dips" ? "UNDERGROUND TANK DIPS ROLL" : "DIRECTORS DAILY BRIEF & AUDIT"}
                  </div>
                  <div className="mt-1 font-bold">
                    {report.stationShortName} · {report.dateDisplay} ({report.shiftWindow.toUpperCase()})
                  </div>
                  <div className="text-[9.5px] text-slate-600">
                    {thermalScope === "dips"
                      ? `${report.tanks.length} Active Underground Tanks`
                      : `${report.dateRows.length} Day(s) · ${report.shiftRows.length} Shift(s)`}
                  </div>
                </div>

                {/* Section 1: Tank Dips */}
                <div className="border-b border-dashed border-slate-800 pb-2 mb-2">
                  <div className="font-black uppercase bg-slate-100 px-1 py-0.5 mb-1">
                    1. DIPS FOR {report.stationShortName} {report.dateDisplay}
                  </div>
                  <div className="overflow-x-auto mb-1.5">
                    <table className="w-full border-collapse text-[10px]">
                      <thead>
                        <tr className="bg-slate-100 border-y border-slate-900 font-black uppercase divide-x divide-slate-400">
                          <th className="py-1 px-1 text-left">TANK</th>
                          <th className="py-1 px-1 text-right">DIP (L)</th>
                          <th className="py-1 px-1 text-right">COST</th>
                          <th className="py-1 px-1 text-right">SALES</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-dashed divide-slate-300 tabular-nums">
                        {report.tanks.map((t) => (
                          <tr key={t.tankId} className="divide-x divide-slate-400">
                            <td className="py-1 px-1 align-top">
                              <div className="font-black text-slate-950">{t.shortCode}</div>
                              <div className="text-[8.5px] text-slate-600">{t.fillPct.toFixed(0)}%</div>
                            </td>
                            <td className="py-1 px-1 text-right font-black align-top">
                              {fmtQty(t.physicalDipLiters, 0, 2)}
                            </td>
                            <td className="py-1 px-1 text-right text-slate-800 align-top">
                              {t.stockValueCostKes > 0 ? fmtQty(t.stockValueCostKes, 0, 0) : "—"}
                            </td>
                            <td className="py-1 px-1 text-right font-black text-slate-950 align-top">
                              {fmtQty(t.stockValueSalesKes, 0, 0)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="border-t border-slate-900 pt-1 mt-1 font-black">
                    <div className="flex justify-between">
                      <span>TOTAL DIPS:</span>
                      <span>{fmtQty(report.totalDipLiters, 0, 2)} L</span>
                    </div>
                    <div className="flex justify-between text-[10px]">
                      <span>STOCK @ COST:</span>
                      <span>{formatCurrency(report.totalDipCostValueKes)}</span>
                    </div>
                    <div className="flex justify-between text-[10px]">
                      <span>STOCK @ SALES:</span>
                      <span>{formatCurrency(report.totalDipSalesValueKes)}</span>
                    </div>
                  </div>
                </div>

                {thermalScope === "full" && (
                  <>
                {/* Section 2: Meter Sales (Grouped by Underground Tank) */}
                <div className="border-b border-dashed border-slate-800 pb-2 mb-2">
                  <div className="font-black uppercase bg-slate-100 px-1 py-0.5 mb-1">
                    2. METER SALES (BY TANK)
                  </div>
                  {report.tankMeters.map((tm) => (
                    <div key={tm.key} className="mb-1.5">
                      <div className="flex justify-between font-black">
                        <span>
                          {tm.tankShortCode}-{fmtQty(tm.meterSoldLiters, 2, 3)} L ({tm.pumpCount}P)
                        </span>
                        <span>{formatCurrency(tm.salesValueKes)}</span>
                      </div>
                      {tm.pumps.map((m) => (
                        <div key={m.key} className="pl-1.5 text-[10px] text-slate-700">
                          <div className="flex justify-between font-bold">
                            <span>↳ {m.pumpName}</span>
                            <span>{fmtQty(m.meterSoldLiters, 2, 3)}L</span>
                          </div>
                          {includeNozzleDetails &&
                            m.nozzles
                              .filter((nz) => nz.soldLiters > 0 || nz.openMeter > 0)
                              .map((nz) => (
                                <div key={nz.nozzleLetter} className="flex justify-between text-[9.5px] text-slate-600 pl-2">
                                  <span>
                                    Nz{nz.nozzleLetter}: {fmtQty(nz.openMeter, 0, 2)}&rarr;{fmtQty(nz.closeMeter, 0, 2)}
                                  </span>
                                  <span>{fmtQty(nz.soldLiters, 2, 3)}L</span>
                                </div>
                              ))}
                        </div>
                      ))}
                    </div>
                  ))}
                  <div className="border-t border-slate-900 pt-1 mt-1 font-black">
                    <div className="flex justify-between text-xs">
                      <span>TOTAL SALES (L):</span>
                      <span>{fmtQty(report.totalMeterSalesLiters, 2, 3)} L</span>
                    </div>
                    <div className="flex justify-between text-[10px]">
                      <span>PMS / AGO (L):</span>
                      <span>
                        {fmtQty(report.pmsMeterLiters, 2, 3)} / {fmtQty(report.agoMeterLiters, 2, 3)}
                      </span>
                    </div>
                    <div className="flex justify-between text-[10px]">
                      <span>FUEL SALES / GP:</span>
                      <span>
                        {formatCurrency(report.totalFuelSalesKes)} / {formatCurrency(report.totalFuelProfitKes)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Section 3: Datewise Summary */}
                {includeDatewise && (
                  <div className="border-b border-dashed border-slate-800 pb-2 mb-2">
                    <div className="font-black uppercase bg-slate-100 px-1 py-0.5 mb-1">
                      3. DATEWISE ({report.dateRows.length} DAY)
                    </div>
                    {report.dateRows.map((dr) => (
                      <div key={dr.dateKey} className="border border-dashed border-slate-400 p-1 mb-1">
                        <div className="flex justify-between font-black">
                          <span>
                            {dr.dateDisplay} ({dr.dayShiftCount}D/{dr.nightShiftCount}N)
                          </span>
                          <span>{fmtQty(dr.meterLiters, 0, 2)} L</span>
                        </div>
                        <div className="flex justify-between text-[10px]">
                          <span>Rev: {formatCurrency(dr.totalRevenueKes)}</span>
                          <span>Mpesa: {fmtQty(dr.mpesaKes, 0, 0)}</span>
                        </div>
                        <div className="text-[9.5px] text-slate-600 truncate">Dips: {dr.dipSummaryText || "—"}</div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Section 4: Shiftwise Summary + Shifts */}
                {includeShiftwise && (
                  <div className="border-b border-dashed border-slate-800 pb-2 mb-2">
                    <div className="font-black uppercase bg-slate-100 px-1 py-0.5 mb-1">
                      4. SHIFTWISE ({report.shiftRows.length} SHIFTS)
                    </div>
                    <div className="border border-slate-800 p-1 mb-1.5 bg-slate-50">
                      {report.shiftWindowSubtotals.map((w) => (
                        <div key={w.shiftType} className="flex justify-between text-[10px] font-black">
                          <span>
                            {w.shiftType.toUpperCase()} ({w.shiftCount}sh):
                          </span>
                          <span>
                            {fmtQty(w.meterLiters, 0, 2)}L · {formatCurrency(w.totalRevenueKes)}
                          </span>
                        </div>
                      ))}
                    </div>
                    {report.shiftRows.map((sr) => (
                      <div key={sr.pumpShiftId} className="border-b border-dashed border-slate-300 pb-1 mb-1">
                        <div className="flex justify-between font-black text-[10px]">
                          <span>
                            {sr.dateDisplay} [{sr.shiftType.toUpperCase()}] {sr.pumpShortCode}
                          </span>
                          <span>{sr.isClosed ? "CLOSED" : "LIVE"}</span>
                        </div>
                        <div className="text-[9.5px] text-slate-600">
                          {sr.attendantName} ({sr.openTimeDisplay}-{sr.closeTimeDisplay})
                        </div>
                        <div className="flex justify-between text-[10px] font-bold">
                          <span>
                            A:{fmtQty(sr.nozzleALiters, 0, 2)}L B:{fmtQty(sr.nozzleBLiters, 0, 2)}L
                          </span>
                          <span>
                            {fmtQty(sr.meterLiters, 0, 2)}L · {formatCurrency(sr.salesKes)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Section 5: LPG & Lubricants */}
                <div className="border-b border-dashed border-slate-800 pb-2 mb-2">
                  <div className="font-black uppercase bg-slate-100 px-1 py-0.5 mb-1">5. LPG &amp; LUBES</div>
                  <div className="flex justify-between font-black">
                    <span>LPG-{fmtQty(report.lpgTotalKg, 0, 2)}KG</span>
                    <span>{formatCurrency(report.lpgSalesKes)}</span>
                  </div>
                  <div className="flex justify-between font-black">
                    <span>LUBES-{fmtQty(report.lubesTotalLiters, 0, 2)}L</span>
                    <span>{formatCurrency(report.lubesSalesKes)}</span>
                  </div>
                </div>

                {/* Section 6: Grand Final Totals & Settlement */}
                <div className="border-2 border-slate-950 p-1.5 mb-2 font-black">
                  <div className="text-center border-b border-slate-900 pb-0.5 mb-1 text-[10px]">
                    6. GRAND FINAL FINANCIALS
                  </div>
                  <div className="flex justify-between">
                    <span>TOTAL REVENUE:</span>
                    <span>{formatCurrency(report.grandTotalRevenueKes)}</span>
                  </div>
                  <div className="flex justify-between text-[10px] font-bold">
                    <span>TOTAL COST:</span>
                    <span>{formatCurrency(report.grandTotalCostKes)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>GROSS PROFIT:</span>
                    <span>
                      {formatCurrency(report.grandTotalGrossProfitKes)} ({report.grossMarginPct.toFixed(1)}%)
                    </span>
                  </div>
                </div>

                <div className="text-[10px] space-y-0.5 border-b border-dashed border-slate-800 pb-2 mb-2">
                  <div className="flex justify-between">
                    <span>CASH SALES:</span>
                    <span className="font-bold">{formatCurrency(report.cashSalesKes)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>M-PESA TILL:</span>
                    <span className="font-bold">{formatCurrency(report.mpesaSalesKes)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>CREDIT SALES:</span>
                    <span className="font-bold">{formatCurrency(report.creditSalesKes)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>VISA / CARD:</span>
                    <span className="font-bold">{formatCurrency(report.cardSalesKes)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>OPEX / DROPS:</span>
                    <span className="font-bold">
                      -{formatCurrency(report.expensesKes)} / -{formatCurrency(report.cashDropsKes)}
                    </span>
                  </div>
                  <div className="flex justify-between font-black text-[11px] pt-1 border-t border-slate-300">
                    <span>NET CASH HANDOVER:</span>
                    <span>{formatCurrency(report.netCashExpectedKes)}</span>
                  </div>
                </div>
                  </>
                )}

                <div className="text-center text-[10px] text-slate-600 pt-1">
                  <div>Mgr Sign: ______________________</div>
                  <div className="mt-1">Dir Verify: ____________________</div>
                  <div className="mt-1.5 font-bold">AlphaPlus ERP · {report.generatedAtDisplay}</div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* WhatsApp Directors Format Preview */
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-3 rounded-2xl border border-slate-200">
              <div className="inline-flex flex-wrap rounded-full bg-slate-100 p-0.5 border border-slate-200">
                <button
                  type="button"
                  onClick={() => setWhatsAppMode("compact")}
                  className={`px-3 py-1 rounded-full text-xs font-bold transition ${
                    whatsAppMode === "compact" ? "bg-slate-900 text-white" : "text-slate-600"
                  }`}
                >
                  Compact Dip Sheet
                </button>
                <button
                  type="button"
                  onClick={() => setWhatsAppMode("dips")}
                  className={`px-3 py-1 rounded-full text-xs font-bold transition ${
                    whatsAppMode === "dips" ? "bg-blue-700 text-white" : "text-slate-600"
                  }`}
                >
                  Tank Dips Only
                </button>
                <button
                  type="button"
                  onClick={() => setWhatsAppMode("detailed")}
                  className={`px-3 py-1 rounded-full text-xs font-bold transition ${
                    whatsAppMode === "detailed" ? "bg-slate-900 text-white" : "text-slate-600"
                  }`}
                >
                  Detailed Directors Brief
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="aurora"
                  size="sm"
                  onClick={() =>
                    whatsAppMode === "dips"
                      ? handleShareDipsPngWhatsApp(thermalWidthMm)
                      : handleShareFullThermalPngWhatsApp(thermalWidthMm)
                  }
                  className="rounded-full text-xs font-bold"
                >
                  <ImageIcon className="w-3.5 h-3.5" /> WhatsApp Thermal PNG
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    whatsAppMode === "dips"
                      ? handleDownloadDipsPng(thermalWidthMm)
                      : handleDownloadFullThermalPng(thermalWidthMm)
                  }
                  className="rounded-full text-xs font-bold border-indigo-300 text-indigo-800 hover:bg-indigo-50"
                >
                  <ImageIcon className="w-3.5 h-3.5" /> Save PNG
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleShareDipsPdfNative(thermalWidthMm)}
                  className="rounded-full text-xs font-bold border-blue-300 text-blue-800 hover:bg-blue-50"
                >
                  <Download className="w-3.5 h-3.5" /> Dips PDF
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleCopyWhatsApp}
                  className="rounded-full text-xs font-bold border-emerald-300 text-emerald-800 hover:bg-emerald-50"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? "Copied!" : "Copy Text"}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleOpenWhatsApp}
                  className="rounded-full text-xs font-bold border-slate-300 text-slate-700 hover:bg-slate-100"
                >
                  <Share2 className="w-3.5 h-3.5" /> Text to WhatsApp
                </Button>
              </div>
            </div>

            <div className="bg-[#0b141a] rounded-2xl p-5 border border-slate-800 shadow-lg flex justify-center">
              <div className="w-full max-w-lg rounded-2xl bg-[#1f2c34] border border-emerald-900/50 p-4 text-slate-100 shadow-md">
                <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-emerald-50">
                  {whatsAppText}
                </pre>
              </div>
            </div>
          </div>
        )}
      </div>
    </UltraModalShell>
  )
}
