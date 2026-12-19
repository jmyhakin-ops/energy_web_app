import crypto from "crypto"
import { NextRequest, NextResponse } from "next/server"
import { sanitizeDbSchema } from "@/lib/supabase"
import { requireAuthenticatedApi } from "@/lib/server-auth"
import {
  getClientIp,
  getServerSupabase,
  isMissingRelationError,
  writeServerAuditLog,
} from "@/lib/server-audit"

interface IncomingStatementLine {
  value_date: string
  reference_code: string
  description: string
  credit_amount: number
  debit_amount?: number
  matched_deposit_id?: number | null
  match_status?: "matched" | "unmatched_credit" | "bank_charge" | "duplicate" | "unmatched"
  raw_payload?: Record<string, unknown> | null
}

interface DepositMatchInput {
  deposit_id: number
  bank_statement_amount: number
  expected_amount: number
  bank_slip_ref?: string | null
  notes?: string | null
}

function isAuthorizedBankWebhook(request: NextRequest): boolean {
  const configured = process.env.BANKING_API_WEBHOOK_SECRET?.trim()
  if (!configured) return false
  const provided = (
    request.headers.get("x-banking-api-secret") ||
    request.headers.get("x-webhook-secret") ||
    ""
  ).trim()
  if (provided.length !== configured.length) return false
  return crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(configured))
}

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuthenticatedApi(request, { requireAdmin: true })
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.message }, { status: auth.status })
    }

    const { searchParams } = new URL(request.url)
    const schema = sanitizeDbSchema(
      searchParams.get("schema") ||
        request.headers.get("x-db-schema") ||
        auth.session.schema
    )
    const conn = getServerSupabase(schema)
    if (!conn) {
      return NextResponse.json({ success: false, error: "Database not configured" }, { status: 500 })
    }

    const [reconRes, linesRes] = await Promise.all([
      conn.client
        .from("bank_reconciliations")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(40),
      conn.client
        .from("bank_statement_lines")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(150),
    ])

    if (reconRes.error && isMissingRelationError(reconRes.error)) {
      return NextResponse.json({
        success: true,
        tableReady: false,
        reconciliations: [],
        lines: [],
      })
    }

    return NextResponse.json({
      success: true,
      tableReady: true,
      reconciliations: reconRes.data || [],
      lines: linesRes.data || [],
    })
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Failed loading bank sync history" },
      { status: 500 }
    )
  }
}

/**
 * POST /api/banking/statement-sync
 * Persists parsed CSV statements (KCB / Equity / Co-op / NCBA / M-Pesa Portal) OR live Bank API webhook pushes,
 * auto-reconciles matching `bank_deposits` rows 1:1, and logs an audit entry.
 */
export async function POST(request: NextRequest) {
  try {
    const webhookAuthorized = isAuthorizedBankWebhook(request)
    let sessionUser: { uid: number; usr: string; rname: string; schema: string } | null = null

    if (!webhookAuthorized) {
      const auth = await requireAuthenticatedApi(request, { requireAdmin: true })
      if (!auth.ok) {
        return NextResponse.json({ success: false, error: auth.message }, { status: auth.status })
      }
      sessionUser = auth.session
    }

    const body = (await request.json()) as {
      schema?: string
      station_id?: number | null
      bank_name?: string
      account_number?: string | null
      period_from?: string | null
      period_to?: string | null
      source_channel?: "csv_upload" | "mpesa_portal_csv" | "banking_api"
      file_name?: string | null
      reconciled_by?: string | null
      notes?: string | null
      lines?: IncomingStatementLine[]
      depositMatches?: DepositMatchInput[]
    }

    const schema = sanitizeDbSchema(
      body.schema || request.headers.get("x-db-schema") || sessionUser?.schema || "public"
    )
    const conn = getServerSupabase(schema)
    if (!conn) {
      return NextResponse.json({ success: false, error: "Database not configured" }, { status: 500 })
    }
    const db = conn.client

    const lines = Array.isArray(body.lines) ? body.lines : []
    const depositMatches = Array.isArray(body.depositMatches) ? [...body.depositMatches] : []
    const actorName = body.reconciled_by || sessionUser?.usr || "Banking API Feed"
    const sourceChannel = body.source_channel || (webhookAuthorized ? "banking_api" : "csv_upload")
    const bankName = String(body.bank_name || "BANK").toUpperCase()

    // For live Banking API pushes without pre-matched deposit IDs, auto-match pending bank_deposits
    if (depositMatches.length === 0 && lines.length > 0 && sourceChannel === "banking_api") {
      const { data: pendingDeposits } = await db
        .from("bank_deposits")
        .select("*")
        .neq("reconciliation_status", "reconciled")
        .order("deposit_date", { ascending: false })
        .limit(200)

      const usedIds = new Set<number>()
      for (const line of lines) {
        if ((line.credit_amount || 0) <= 0) continue
        const cleanRef = (line.reference_code || "").trim().toUpperCase()
        const match = (pendingDeposits || []).find((dep: Record<string, unknown>) => {
          const depId = Number(dep.deposit_id)
          if (usedIds.has(depId)) return false
          const depRef = String(dep.bank_slip_ref || dep.deposit_code || "").trim().toUpperCase()
          const depAmt = Number(dep.deposited_amount || 0)
          const sameAmt = Math.abs(depAmt - line.credit_amount) <= 2
          const refHit = cleanRef.length >= 4 && depRef.length >= 4 && (depRef === cleanRef || depRef.includes(cleanRef) || cleanRef.includes(depRef))
          return refHit || sameAmt
        })
        if (match) {
          const depId = Number(match.deposit_id)
          usedIds.add(depId)
          line.matched_deposit_id = depId
          line.match_status = "matched"
          depositMatches.push({
            deposit_id: depId,
            bank_statement_amount: line.credit_amount,
            expected_amount: Number(match.expected_amount || match.deposited_amount || 0),
            bank_slip_ref: line.reference_code || (match.bank_slip_ref as string | null) || null,
            notes: `Auto-cleared via ${bankName} API (${line.reference_code || line.value_date})`,
          })
        }
      }
    }

    // 1. Reconcile matched `bank_deposits` rows
    let depositsReconciled = 0
    for (const dm of depositMatches) {
      const variance = Number(dm.bank_statement_amount || 0) - Number(dm.expected_amount || 0)
      const status = Math.abs(variance) <= 1 ? "reconciled" : "discrepancy"
      const { error: depErr } = await db
        .from("bank_deposits")
        .update({
          bank_statement_amount: dm.bank_statement_amount,
          variance_amount: variance,
          reconciliation_status: status,
          reconciled_at: new Date().toISOString(),
          reconciled_by: actorName,
          ...(dm.bank_slip_ref ? { bank_slip_ref: dm.bank_slip_ref } : {}),
          ...(dm.notes ? { notes: dm.notes } : {}),
        })
        .eq("deposit_id", dm.deposit_id)
      if (!depErr) depositsReconciled++
    }

    // 2. Persist batch summary & statement lines in `bank_reconciliations` + `bank_statement_lines`
    const matchedLines = lines.filter((l) => l.match_status === "matched" || Boolean(l.matched_deposit_id))
    const unmatchedCredits = lines.filter(
      (l) => !l.matched_deposit_id && l.match_status !== "matched" && l.credit_amount > 0
    )
    const totalClearedKes = matchedLines.reduce((s, l) => s + Number(l.credit_amount || 0), 0)
    const unmatchedCreditsKes = unmatchedCredits.reduce((s, l) => s + Number(l.credit_amount || 0), 0)

    let tableReady = true
    let reconciliationId: number | null = null

    const { data: reconRow, error: reconErr } = await db
      .from("bank_reconciliations")
      .insert([
        {
          station_id: body.station_id ?? null,
          bank_name: bankName,
          account_number: body.account_number ?? null,
          period_from: body.period_from || null,
          period_to: body.period_to || null,
          source_channel: sourceChannel,
          file_name: body.file_name ?? null,
          total_statement_lines: lines.length,
          matched_count: matchedLines.length || depositsReconciled,
          unmatched_statement_count: unmatchedCredits.length,
          total_cleared_kes: totalClearedKes,
          unmatched_credits_kes: unmatchedCreditsKes,
          reconciled_by: actorName,
          notes: body.notes ?? null,
        },
      ])
      .select("reconciliation_id")
      .single()

    if (reconErr) {
      if (isMissingRelationError(reconErr)) {
        tableReady = false
      }
    } else if (reconRow) {
      reconciliationId = Number(reconRow.reconciliation_id)
      if (lines.length > 0) {
        await db.from("bank_statement_lines").insert(
          lines.slice(0, 500).map((l) => ({
            reconciliation_id: reconciliationId,
            station_id: body.station_id ?? null,
            bank_name: bankName,
            value_date: l.value_date || null,
            reference_code: l.reference_code ? String(l.reference_code).slice(0, 120) : null,
            description: l.description ? String(l.description).slice(0, 500) : null,
            credit_amount: Number(l.credit_amount || 0),
            debit_amount: Number(l.debit_amount || 0),
            matched_deposit_id: l.matched_deposit_id ?? null,
            match_status: l.match_status || (l.matched_deposit_id ? "matched" : "unmatched"),
            raw_payload: l.raw_payload ?? null,
          }))
        )
      }
    }

    await writeServerAuditLog(schema, {
      station_id: body.station_id ?? null,
      actor_user_id: sessionUser?.uid ?? null,
      actor_username: actorName,
      actor_role: sessionUser?.rname || (webhookAuthorized ? "Banking API" : null),
      action: "BANK_STATEMENT_SYNC",
      entity_type: "bank_reconciliations",
      entity_id: reconciliationId,
      summary: `${bankName} ${sourceChannel}: reconciled ${depositsReconciled} slip(s), KES ${totalClearedKes.toLocaleString()} cleared`,
      after_data: {
        bank_name: bankName,
        source_channel: sourceChannel,
        total_lines: lines.length,
        deposits_reconciled: depositsReconciled,
        total_cleared_kes: totalClearedKes,
        unmatched_credits_kes: unmatchedCreditsKes,
      },
      ip_address: getClientIp(request),
      source: webhookAuthorized ? "api" : "web",
    })

    return NextResponse.json({
      success: true,
      tableReady,
      reconciliationId,
      depositsReconciled,
      matchedLinesCount: matchedLines.length,
      unmatchedCreditsCount: unmatchedCredits.length,
      totalClearedKes,
      unmatchedCreditsKes,
    })
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Failed statement sync" },
      { status: 500 }
    )
  }
}
