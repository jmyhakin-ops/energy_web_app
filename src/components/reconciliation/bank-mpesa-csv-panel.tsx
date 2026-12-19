"use client"

import React, { useEffect, useMemo, useState } from "react"
import {
  Upload,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  RefreshCw,
  Landmark,
  Smartphone,
  ShieldCheck,
  Sparkles,
  Download,
} from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { UltraPagination } from "@/components/ui/ultra-pagination"
import { toast } from "@/components/ui/toast"
import { supabase, getActiveDbSchema } from "@/lib/supabase"
import type { BankDepositRecord } from "@/lib/cash-drops-banking"
import {
  matchBankStatementToDeposits,
  matchMpesaPortalToC2B,
  parseKenyaBankOrMpesaCsv,
  type MinimalC2bCompareRow,
  type ParsedStatementLine,
  type StatementPreset,
} from "@/lib/bank-statement-parser"
import { formatCurrency } from "@/lib/utils"

interface SavedReconciliationBatch {
  reconciliation_id: number
  bank_name: string
  source_channel: string
  file_name?: string | null
  total_statement_lines: number
  matched_count: number
  unmatched_statement_count: number
  total_cleared_kes: number
  unmatched_credits_kes: number
  reconciled_by?: string | null
  created_at: string
}

interface BankMpesaCsvPanelProps {
  stationId: number | null
  bankDeposits: BankDepositRecord[]
  c2bRows: MinimalC2bCompareRow[]
  reconciledBy: string
  onSynced: () => Promise<void> | void
}

export function BankMpesaCsvPanel({
  stationId,
  bankDeposits,
  c2bRows,
  reconciledBy,
  onSynced,
}: BankMpesaCsvPanelProps) {
  const [mode, setMode] = useState<"bank" | "mpesa">("bank")
  const [preset, setPreset] = useState<StatementPreset>("AUTO")
  const [fileName, setFileName] = useState<string>("")
  const [parsedLines, setParsedLines] = useState<ParsedStatementLine[]>([])
  const [detectedPreset, setDetectedPreset] = useState<StatementPreset>("AUTO")
  const [accountNumber, setAccountNumber] = useState("")
  const [syncing, setSyncing] = useState(false)
  const [importingC2b, setImportingC2b] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [historyBatches, setHistoryBatches] = useState<SavedReconciliationBatch[]>([])
  const [historyReady, setHistoryReady] = useState<boolean | null>(null)

  const loadSyncHistory = async () => {
    try {
      const schema = getActiveDbSchema()
      const res = await fetch(`/api/banking/statement-sync?schema=${encodeURIComponent(schema)}`, {
        cache: "no-store",
      })
      const json = await res.json().catch(() => null)
      if (json?.success) {
        setHistoryReady(Boolean(json.tableReady))
        setHistoryBatches(Array.isArray(json.reconciliations) ? json.reconciliations : [])
      }
    } catch {
      // Non-blocking history load
    }
  }

  useEffect(() => {
    loadSyncHistory()
  }, [])

  const scopedDeposits = useMemo(
    () =>
      bankDeposits.filter(
        (d) => !stationId || !d.station_id || d.station_id === stationId
      ),
    [bankDeposits, stationId]
  )

  const bankMatchSummary = useMemo(
    () => matchBankStatementToDeposits(parsedLines, scopedDeposits),
    [parsedLines, scopedDeposits]
  )

  const mpesaMatchSummary = useMemo(
    () => matchMpesaPortalToC2B(parsedLines, c2bRows),
    [parsedLines, c2bRows]
  )

  const activeRowsCount =
    mode === "bank" ? bankMatchSummary.matches.length : mpesaMatchSummary.rows.length

  const pagedBankMatches = useMemo(
    () => bankMatchSummary.matches.slice((page - 1) * pageSize, page * pageSize),
    [bankMatchSummary.matches, page, pageSize]
  )
  const pagedMpesaRows = useMemo(
    () => mpesaMatchSummary.rows.slice((page - 1) * pageSize, page * pageSize),
    [mpesaMatchSummary.rows, page, pageSize]
  )

  const handleFileSelected = async (file: File | null) => {
    if (!file) return
    const text = await file.text()
    const effectivePreset: StatementPreset =
      mode === "mpesa" ? "MPESA_PORTAL" : preset
    const result = parseKenyaBankOrMpesaCsv(text, effectivePreset)
    setFileName(file.name)
    setParsedLines(result.lines)
    setDetectedPreset(result.presetDetected)
    setPage(1)

    if (result.lines.length === 0) {
      toast.warning(
        "No Statement Rows Detected",
        "Check that CSV includes Date, Reference/Receipt, and Credit/Paid-In columns."
      )
      return
    }

    toast.success(
      `${result.lines.length} Lines Parsed (${result.presetDetected})`,
      mode === "bank"
        ? "Review matched bank slips below and click Approve & Reconcile"
        : "Compare Safaricom Portal receipts against live Supabase C2B queue"
    )
  }

  const handleDownloadSampleCsv = () => {
    const today = new Date().toISOString().slice(0, 10)
    const sample =
      mode === "bank"
        ? [
            "Value Date,Ref No,Narration,Debit,Credit",
            `${today},SLIP-001,CASH DEPOSIT FORECOURT,,45000.00`,
            `${today},EFT-9921,CORPORATE FLEET SETTLEMENT,,18500.00`,
            `${today},CHG-001,MONTHLY ACCOUNT LEDGER FEE,350.00,`,
          ].join("\n")
        : [
            "Receipt No.,Completion Time,Details,Transaction Status,Paid In,Withdrawn,Other Party Info",
            `UB12XY9012,${today} 08:30:00,Pay Bill / Buy Goods Till,Completed,1500.00,0.00,254712345678 - JOHN KAMAU`,
            `UB12XY9013,${today} 09:15:00,Pay Bill / Buy Goods Till,Completed,3200.00,0.00,254722112233 - MARY WANJIKU`,
          ].join("\n")

    const blob = new Blob([sample], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download =
      mode === "bank"
        ? `sample_kenya_bank_statement_${today}.csv`
        : `sample_safaricom_mpesa_portal_${today}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleApproveBankReconciliation = async () => {
    if (parsedLines.length === 0) return
    setSyncing(true)
    try {
      const schema = getActiveDbSchema()
      const depositMatches = bankMatchSummary.matches
        .filter((m) => m.deposit !== null && m.deposit.reconciliation_status !== "reconciled")
        .map((m) => ({
          deposit_id: m.deposit!.deposit_id,
          bank_statement_amount: m.line.creditAmount,
          expected_amount: Number(
            m.deposit!.expected_amount || m.deposit!.deposited_amount || 0
          ),
          bank_slip_ref: m.line.referenceCode || m.deposit!.bank_slip_ref || null,
          notes: `Auto-cleared from ${detectedPreset} CSV (${fileName || "statement"})`,
        }))

      const res = await fetch("/api/banking/statement-sync", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-db-schema": schema,
        },
        body: JSON.stringify({
          schema,
          station_id: stationId,
          bank_name: detectedPreset === "AUTO" ? "BANK" : detectedPreset,
          account_number: accountNumber.trim() || null,
          period_from:
            parsedLines
              .map((l) => l.valueDate)
              .filter(Boolean)
              .sort()[0] || null,
          period_to:
            parsedLines
              .map((l) => l.valueDate)
              .filter(Boolean)
              .sort()
              .slice(-1)[0] || null,
          source_channel: "csv_upload",
          file_name: fileName || null,
          reconciled_by: reconciledBy,
          lines: bankMatchSummary.matches.map((m) => ({
            value_date: m.line.valueDate,
            reference_code: m.line.referenceCode,
            description: m.line.description,
            credit_amount: m.line.creditAmount,
            debit_amount: m.line.debitAmount,
            matched_deposit_id: m.deposit?.deposit_id ?? null,
            match_status: m.deposit
              ? "matched"
              : m.line.debitAmount > 0
              ? "bank_charge"
              : "unmatched_credit",
            raw_payload: m.line.rawRow,
          })),
          depositMatches,
        }),
      })

      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || "Failed reconciling bank statement")
      }

      toast.success(
        "Bank Statement Reconciled 1:1",
        `${json.depositsReconciled} bank slip(s) cleared (${formatCurrency(
          json.totalClearedKes || bankMatchSummary.matchedKes
        )})`
      )
      await loadSyncHistory()
      await onSynced()
    } catch (err) {
      toast.error(
        "Reconciliation Error",
        err instanceof Error ? err.message : "Could not reconcile statement"
      )
    } finally {
      setSyncing(false)
    }
  }

  const handleImportMissingMpesa = async () => {
    const missing = mpesaMatchSummary.rows.filter((r) => r.status === "missing_in_db")
    if (missing.length === 0) {
      toast.info("All Receipts Already Synced", "No missing Safaricom callbacks found in this CSV.")
      return
    }
    if (!supabase) {
      toast.error("Database Not Configured", "Supabase client unavailable")
      return
    }

    setImportingC2b(true)
    try {
      const schema = getActiveDbSchema()
      let importedCount = 0

      for (const item of missing) {
        const l = item.line
        const phoneMatch = (l.otherParty || l.description || "").match(/\b(254\d{9}|07\d{8}|01\d{8})\b/)
        const customerName = (l.otherParty || "").replace(/^\d+\s*-\s*/, "").trim() || "M-Pesa Customer"
        const { error } = await supabase.from("c2b_transactions").insert([
          {
            mpesa_receipt: l.referenceCode.slice(0, 30),
            amount: l.creditAmount,
            phone: phoneMatch ? phoneMatch[1] : null,
            customer_name: customerName.slice(0, 100),
            transaction_time: l.valueDate ? `${l.valueDate}T12:00:00Z` : new Date().toISOString(),
            is_linked: false,
            station_id: stationId ?? undefined,
          },
        ])
        if (!error) importedCount++
      }

      await fetch("/api/banking/statement-sync", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-db-schema": schema,
        },
        body: JSON.stringify({
          schema,
          station_id: stationId,
          bank_name: "MPESA_PORTAL",
          source_channel: "mpesa_portal_csv",
          file_name: fileName || null,
          reconciled_by: reconciledBy,
          notes: `Imported ${importedCount} missing Safaricom receipts from Portal CSV`,
          lines: mpesaMatchSummary.rows.map((r) => ({
            value_date: r.line.valueDate,
            reference_code: r.line.referenceCode,
            description: r.line.description,
            credit_amount: r.line.creditAmount,
            debit_amount: r.line.debitAmount,
            match_status: r.status === "missing_in_db" ? "unmatched_credit" : "matched",
            raw_payload: r.line.rawRow,
          })),
        }),
      }).catch(() => null)

      toast.success(
        "Safaricom Portal Sync Complete",
        `Imported ${importedCount} missing M-Pesa receipt(s) into live C2B queue for attendant linking`
      )
      await loadSyncHistory()
      await onSynced()
    } catch (err) {
      toast.error(
        "Import Error",
        err instanceof Error ? err.message : "Failed importing M-Pesa Portal receipts"
      )
    } finally {
      setImportingC2b(false)
    }
  }

  return (
    <div className="space-y-4">
      <Card className="bg-white/95 rounded-[24px] border border-white shadow-sm">
        <CardContent className="p-5 space-y-4">
          {/* Header + Mode Switch */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-blue-600" />
                Automated Bank Statement &amp; Safaricom M-Pesa CSV Reconciliation
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Upload KCB, Equity, Co-op, NCBA bank CSV statements to auto-tick 1:1 deposit slips, or upload Safaricom Portal CSVs to recover missed C2B callbacks.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setMode("bank")
                  setPage(1)
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 border ${
                  mode === "bank"
                    ? "bg-[#071b45] text-white border-[#071b45]"
                    : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                }`}
              >
                <Landmark className="w-3.5 h-3.5" />
                Kenya Bank CSV (1:1 Match)
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("mpesa")
                  setPage(1)
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 border ${
                  mode === "mpesa"
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                Safaricom M-Pesa Portal CSV
              </button>
            </div>
          </div>

          {/* Upload Controls */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end bg-slate-50/80 border border-slate-200/70 rounded-2xl p-3.5">
            {mode === "bank" && (
              <div className="md:col-span-3">
                <label className="block text-[10.5px] font-extrabold text-slate-600 uppercase mb-1">
                  Bank Format Preset
                </label>
                <select
                  value={preset}
                  onChange={(e) => setPreset(e.target.value as StatementPreset)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800"
                >
                  <option value="AUTO">Auto-Detect (KCB/Equity/Co-op/NCBA)</option>
                  <option value="KCB">KCB Bank / Buni CSV</option>
                  <option value="EQUITY">Equity Bank / EazzyBiz CSV</option>
                  <option value="COOP">Co-operative Bank CSV</option>
                  <option value="NCBA">NCBA Bank CSV</option>
                </select>
              </div>
            )}
            <div className={mode === "bank" ? "md:col-span-3" : "md:col-span-4"}>
              <label className="block text-[10.5px] font-extrabold text-slate-600 uppercase mb-1">
                Account / Till Reference (Optional)
              </label>
              <input
                type="text"
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder={mode === "bank" ? "e.g. KCB 12904..." : "e.g. Till 161668"}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800"
              />
            </div>
            <div className={mode === "bank" ? "md:col-span-4" : "md:col-span-5"}>
              <label className="block text-[10.5px] font-extrabold text-slate-600 uppercase mb-1">
                Select Statement CSV File
              </label>
              <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-dashed border-blue-400 bg-white hover:bg-blue-50/40 cursor-pointer text-xs font-bold text-blue-700">
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Upload className="w-3.5 h-3.5 shrink-0" />
                  {fileName || "Choose .CSV statement file..."}
                </span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(e) => handleFileSelected(e.target.files?.[0] || null)}
                />
              </label>
            </div>
            <div className={mode === "bank" ? "md:col-span-2" : "md:col-span-3"}>
              <Button
                type="button"
                variant="outline"
                onClick={handleDownloadSampleCsv}
                className="w-full text-xs font-bold border-slate-200"
              >
                <Download className="w-3.5 h-3.5 mr-1" />
                Sample CSV
              </Button>
            </div>
          </div>

          {/* Parsed Summary Bar */}
          {parsedLines.length > 0 && mode === "bank" && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <p className="text-[10.5px] font-bold text-slate-500 uppercase">Statement Lines</p>
                  <p className="text-lg font-black text-slate-900">{parsedLines.length}</p>
                  <p className="text-[10.5px] text-slate-500">Preset: {detectedPreset}</p>
                </div>
                <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200">
                  <p className="text-[10.5px] font-bold text-emerald-700 uppercase">1:1 Auto-Matched</p>
                  <p className="text-lg font-black text-emerald-700">
                    {bankMatchSummary.matchedDepositCount} slips
                  </p>
                  <p className="text-[10.5px] font-mono text-emerald-700">
                    {formatCurrency(bankMatchSummary.matchedKes)}
                  </p>
                </div>
                <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200">
                  <p className="text-[10.5px] font-bold text-amber-700 uppercase">Unrecorded Bank Credits</p>
                  <p className="text-lg font-black text-amber-800">
                    {bankMatchSummary.matches.filter((m) => m.matchType === "unmatched_credit").length} lines
                  </p>
                  <p className="text-[10.5px] font-mono text-amber-700">
                    {formatCurrency(bankMatchSummary.unmatchedCreditKes)}
                  </p>
                </div>
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200">
                  <p className="text-[10.5px] font-bold text-rose-700 uppercase">Pending Slips Missing</p>
                  <p className="text-lg font-black text-rose-700">
                    {bankMatchSummary.unbankedSlipsMissingFromStatement.length} slips
                  </p>
                  <p className="text-[10.5px] text-rose-600">Uncredited float gap</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-600">
                  Matched slips compare reference code &amp; exact KES amount within ±3 days.
                </p>
                <Button
                  type="button"
                  disabled={syncing}
                  onClick={handleApproveBankReconciliation}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold rounded-xl"
                >
                  {syncing ? (
                    <RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5 mr-1.5" />
                  )}
                  Approve &amp; Auto-Reconcile ({bankMatchSummary.matchedDepositCount} Slips)
                </Button>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-[#071b45] text-white text-[10.5px] uppercase tracking-wider">
                      <th className="px-3 py-2.5 text-left">Value Date</th>
                      <th className="px-3 py-2.5 text-left">Bank Ref</th>
                      <th className="px-3 py-2.5 text-left">Narration</th>
                      <th className="px-3 py-2.5 text-right">Credit</th>
                      <th className="px-3 py-2.5 text-left">Matched Deposit Slip</th>
                      <th className="px-3 py-2.5 text-right">Variance</th>
                      <th className="px-3 py-2.5 text-center">Match Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pagedBankMatches.map((m, idx) => (
                      <tr key={`${m.line.rowIndex}-${idx}`} className="hover:bg-blue-50/40">
                        <td className="px-3 py-2 font-mono whitespace-nowrap">
                          {m.line.valueDate || m.line.rawDate || "—"}
                        </td>
                        <td className="px-3 py-2 font-mono font-bold text-slate-800 whitespace-nowrap">
                          {m.line.referenceCode || "—"}
                        </td>
                        <td className="px-3 py-2 text-slate-700 max-w-xs truncate">
                          {m.line.description}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-bold text-slate-900">
                          {m.line.creditAmount > 0 ? formatCurrency(m.line.creditAmount) : `-${formatCurrency(m.line.debitAmount)}`}
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px]">
                          {m.deposit
                            ? `${m.deposit.deposit_code || `#${m.deposit.deposit_id}`} (${m.deposit.bank_name})`
                            : "—"}
                        </td>
                        <td className="px-3 py-2 text-right font-mono">
                          {m.deposit ? formatCurrency(m.varianceKes) : "—"}
                        </td>
                        <td className="px-3 py-2 text-center">
                          {m.deposit ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-[10.5px]">
                              <CheckCircle2 className="w-3 h-3" />
                              {m.matchType === "ref_and_amount" ? "Ref + Amt 1:1" : "Amt + Date 1:1"}
                            </span>
                          ) : m.matchType === "debit_or_charge" ? (
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-bold text-[10.5px]">
                              Bank Charge / Debit
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-bold text-[10.5px]">
                              <AlertTriangle className="w-3 h-3" />
                              Unrecorded Credit
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {parsedLines.length > 0 && mode === "mpesa" && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <p className="text-[10.5px] font-bold text-slate-500 uppercase">Portal Receipts</p>
                  <p className="text-lg font-black text-slate-900">{mpesaMatchSummary.rows.length}</p>
                </div>
                <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200">
                  <p className="text-[10.5px] font-bold text-emerald-700 uppercase">Synced in Supabase</p>
                  <p className="text-lg font-black text-emerald-700">{mpesaMatchSummary.alreadySyncedCount}</p>
                </div>
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200">
                  <p className="text-[10.5px] font-bold text-rose-700 uppercase">Missing Callback Rows</p>
                  <p className="text-lg font-black text-rose-700">{mpesaMatchSummary.missingInDbCount}</p>
                  <p className="text-[10.5px] font-mono text-rose-700">
                    {formatCurrency(mpesaMatchSummary.missingInDbKes)}
                  </p>
                </div>
                <div className="p-3 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center">
                  <Button
                    type="button"
                    disabled={importingC2b || mpesaMatchSummary.missingInDbCount === 0}
                    onClick={handleImportMissingMpesa}
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold rounded-xl"
                  >
                    {importingC2b ? (
                      <RefreshCw className="w-3.5 h-3.5 mr-1 animate-spin" />
                    ) : (
                      <FileSpreadsheet className="w-3.5 h-3.5 mr-1" />
                    )}
                    Import {mpesaMatchSummary.missingInDbCount} Missing
                  </Button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-emerald-900 text-white text-[10.5px] uppercase tracking-wider">
                      <th className="px-3 py-2.5 text-left">Receipt Code</th>
                      <th className="px-3 py-2.5 text-left">Date</th>
                      <th className="px-3 py-2.5 text-left">Customer / Other Party</th>
                      <th className="px-3 py-2.5 text-right">Portal Paid In</th>
                      <th className="px-3 py-2.5 text-right">DB C2B Amount</th>
                      <th className="px-3 py-2.5 text-center">Audit Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pagedMpesaRows.map((row, idx) => (
                      <tr key={`${row.line.referenceCode}-${idx}`} className="hover:bg-emerald-50/30">
                        <td className="px-3 py-2 font-mono font-bold text-slate-900">
                          {row.line.referenceCode || "—"}
                        </td>
                        <td className="px-3 py-2 font-mono text-slate-600">
                          {row.line.valueDate || row.line.rawDate || "—"}
                        </td>
                        <td className="px-3 py-2 text-slate-700 max-w-xs truncate">
                          {row.line.otherParty || row.line.description}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-bold">
                          {formatCurrency(row.line.creditAmount)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono">
                          {row.existingAmount !== null ? formatCurrency(row.existingAmount) : "—"}
                        </td>
                        <td className="px-3 py-2 text-center">
                          {row.status === "missing_in_db" ? (
                            <span className="px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 font-bold text-[10.5px]">
                              Missing Callback — Import
                            </span>
                          ) : row.status === "matched_linked" ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-[10.5px]">
                              Synced &amp; Linked
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 font-bold text-[10.5px]">
                              In DB (Unlinked)
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeRowsCount > 0 && (
            <UltraPagination
              currentPage={page}
              totalItems={activeRowsCount}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={(n) => {
                setPageSize(n)
                setPage(1)
              }}
              itemLabel="statement lines"
            />
          )}

          {/* Banking API Integration & Saved Batch History */}
          <div className="pt-2 border-t border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-2 text-[11px] text-slate-600">
            <div>
              <span className="font-bold text-slate-800">Kenya Bank API Webhook:</span>{" "}
              <code className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-[10.5px]">
                POST /api/banking/statement-sync
              </code>{" "}
              (Header: <code>x-banking-api-secret</code>) — compatible with KCB Buni, Equity Jenga, Co-op &amp; NCBA feeds.
            </div>
            <div>
              {historyReady === false
                ? "Run enterprise SQL migration to save batch audit history"
                : `${historyBatches.length} saved reconciliation batch(es)`}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
