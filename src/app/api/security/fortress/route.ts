import crypto from "node:crypto"
import { NextRequest, NextResponse } from "next/server"
import { sanitizeDbSchema } from "@/lib/supabase"
import {
  isSupabaseJwtSecretConfigured,
  isTurnstileConfigured,
  isUsingExplicitAuthSecret,
  requireAuthenticatedApi,
} from "@/lib/server-auth"
import { getServerSupabase } from "@/lib/server-audit"
import { getObjectLockConfig } from "@/lib/object-lock-backup"
import { resolveDarajaWebhookSecurity } from "@/lib/daraja-webhook-security"
import {
  DEFAULT_SECURITY_POLICY,
  SAFARICOM_KNOWN_CIDRS,
  type SecurityFortressPolicy,
  isTrustedDarajaIp,
  loadSecurityFortressState,
  reviewQuarantinedC2B,
  saveSecurityFortressPolicy,
} from "@/lib/security-fortress"

export const dynamic = "force-dynamic"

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

    const [fortressState, darajaSecurity] = await Promise.all([
      loadSecurityFortressState(schema),
      resolveDarajaWebhookSecurity(schema, 1),
    ])

    const conn = getServerSupabase(schema)
    const auditLogs: Record<string, unknown>[] = []
    let auditTableReady = false
    let usingServiceRole = false

    if (conn) {
      usingServiceRole = conn.usingServiceRole
      const { data: logs, error } = await conn.client
        .from("audit_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(80)
      if (!error && Array.isArray(logs)) {
        auditTableReady = true
        auditLogs.push(...logs)
      }
    }

    const authSecretStrong = isUsingExplicitAuthSecret()
    const strictAuthFlag = process.env.REQUIRE_STRICT_AUTH_SECRET === "true"
    const webhookSecretEnv = Boolean(process.env.DARAJA_WEBHOOK_SECRET?.trim())
    const supabaseJwtConfigured = isSupabaseJwtSecretConfigured()
    const turnstileConfigured = isTurnstileConfigured()
    const objectLockCfg = getObjectLockConfig()

    // Check TOTP MFA enrollments count in app_settings
    let mfaEnrolledCount = 0
    if (conn) {
      try {
        const { data: mfaApp } = await conn.client
          .from("app_settings")
          .select("settings_json")
          .eq("station_id", 0)
          .maybeSingle()
        const sj = (mfaApp?.settings_json || {}) as Record<string, unknown>
        const mfaMap = (sj.mfa_enrollments_v1 || {}) as Record<string, { enabled?: boolean }>
        mfaEnrolledCount = Object.values(mfaMap).filter((v) => v?.enabled).length
      } catch {
        // optional
      }
    }

    // Compute 0-100 Security Posture Score across all defense dimensions
    const checks = [
      {
        id: "shortcode_lock",
        label: "Mandatory BusinessShortCode & Station Match",
        passed: fortressState.policy.requireKnownShortCode,
        points: 10,
        detail: fortressState.policy.requireKnownShortCode
          ? "Rejects callbacks missing BusinessShortCode or targeting unregistered Tills"
          : "Disabled — enable immediately to stop empty-shortcode injection",
      },
      {
        id: "stk_live_verify",
        label: "STK Push CheckoutID + Live Safaricom Cross-Verification",
        passed: fortressState.policy.stkLiveCrossVerify,
        points: 10,
        detail: fortressState.policy.stkLiveCrossVerify
          ? "Validates CheckoutRequestID pre-existence + queries Safaricom /stkpushquery directly"
          : "Disabled — enable to prevent forged STK completion callbacks",
      },
      {
        id: "receipt_forensics",
        label: "Receipt Syntax, Unique Index & Replay Forensics",
        passed: fortressState.policy.strictReceiptForensics && fortressState.policy.blockDuplicateReceiptAcrossTables,
        points: 10,
        detail: "Enforces UNIQUE receipt indexes, 14-digit TransTime window & cross-table replay block",
      },
      {
        id: "service_role_key",
        label: "Server SUPABASE_SERVICE_ROLE_KEY Configured",
        passed: usingServiceRole,
        points: 10,
        detail: usingServiceRole
          ? "Server routes run with isolated service_role privileges (safe to revoke anon inserts)"
          : "Set SUPABASE_SERVICE_ROLE_KEY in Vercel so DB direct-insert firewall can lock out ANON_KEY",
      },
      {
        id: "supabase_jwt_rls",
        label: "Multi-Tenant Custom Supabase JWT (SUPABASE_JWT_SECRET + RLS)",
        passed: supabaseJwtConfigured,
        points: 10,
        detail: supabaseJwtConfigured
          ? "Server /api/login mints HS256 station_schema JWT for PostgreSQL RLS & db_pre_request"
          : "Add SUPABASE_JWT_SECRET in Vercel + run Step 3 SQL to lock tenant schemas inside Postgres",
      },
      {
        id: "auth_secret",
        label: "Explicit AUTH_SESSION_SECRET / Strict HMAC Signing",
        passed: authSecretStrong,
        points: 10,
        detail: authSecretStrong
          ? "Signed HttpOnly session cookies protected with dedicated secret"
          : "Add AUTH_SESSION_SECRET in Vercel Environment Variables",
      },
      {
        id: "native_fortress_tables",
        label: "Append-Only Audit Logs, Quarantine & DB Triggers",
        passed: fortressState.nativeTablesReady && auditTableReady,
        points: 10,
        detail: fortressState.nativeTablesReady
          ? "Native c2b_quarantine, immutable audit_logs & security_incidents triggers active"
          : "Run Step 1 SQL inside Database Locks tab in Supabase SQL Editor",
      },
      {
        id: "daraja_webhook_token",
        label: "Daraja Callback Webhook Secret (STK + C2B + Edge)",
        passed: Boolean(darajaSecurity.token) && (darajaSecurity.enforceStk || webhookSecretEnv),
        points: 10,
        detail: darajaSecurity.token
          ? `Active token (${darajaSecurity.source.toUpperCase()}) · STK=${darajaSecurity.enforceStk ? "ON" : "OFF"} · C2B=${darajaSecurity.enforceC2b ? "ON" : "OFF"}`
          : "Apply webhook key in Settings -> Daraja or add DARAJA_WEBHOOK_SECRET",
      },
      {
        id: "object_lock_backup",
        label: "Immutable Off-Site 3-2-1-1-0 Backup (Backblaze B2 / S3 Object Lock)",
        passed: objectLockCfg.configured,
        points: 10,
        detail: objectLockCfg.configured
          ? `${objectLockCfg.provider.toUpperCase()} (${objectLockCfg.lockMode} · ${objectLockCfg.retentionDays}d WORM${objectLockCfg.encryptionConfigured ? " + AES-256-GCM" : ""})`
          : "Configure BACKUP_S3_* in Vercel for automated WORM Object-Lock backups",
      },
      {
        id: "ip_allowlist_mfa",
        label: "Safaricom IP Allowlist & Authenticator App MFA",
        passed:
          fortressState.policy.ipAllowlistMode === "quarantine_unknown" ||
          fortressState.policy.ipAllowlistMode === "strict_block" ||
          mfaEnrolledCount > 0,
        points: 10,
        detail: `IP mode: ${fortressState.policy.ipAllowlistMode} · TOTP MFA users: ${mfaEnrolledCount} · Turnstile: ${turnstileConfigured ? "ON" : "OPTIONAL"}`,
      },
    ]

    const securityScore = checks.reduce((s, c) => s + (c.passed ? c.points : 0), 0)

    return NextResponse.json({
      success: true,
      schema,
      securityScore,
      checks,
      envDiagnostics: {
        usingServiceRole,
        supabaseJwtConfigured,
        turnstileConfigured,
        objectLockConfigured: objectLockCfg.configured,
        objectLockProvider: objectLockCfg.provider,
        mfaEnrolledCount,
        authSecretStrong,
        strictAuthFlag,
        webhookSecretEnv,
        darajaTokenSource: darajaSecurity.source,
        darajaEnforceStk: darajaSecurity.enforceStk,
        darajaEnforceC2b: darajaSecurity.enforceC2b,
      },
      knownSafaricomCidrs: SAFARICOM_KNOWN_CIDRS,
      policy: fortressState.policy,
      quarantine: fortressState.quarantine,
      incidents: fortressState.incidents,
      auditLogs,
      nativeTablesReady: fortressState.nativeTablesReady,
    })
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Failed inspecting security posture" },
      { status: 500 }
    )
  }
}

export async function PUT(request: NextRequest) {
  try {
    const auth = await requireAuthenticatedApi(request, { requireSuperAdmin: true })
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.message }, { status: auth.status })
    }

    const body = (await request.json().catch(() => ({}))) as {
      schema?: string
      policy?: Partial<SecurityFortressPolicy>
    }
    const schema = sanitizeDbSchema(
      body.schema || request.headers.get("x-db-schema") || auth.session.schema
    )

    const current = await loadSecurityFortressState(schema)
    const p = body.policy || {}
    const nextPolicy: SecurityFortressPolicy = {
      ...DEFAULT_SECURITY_POLICY,
      ...current.policy,
      ...p,
      maxCallbackAgeMinutes: Math.max(15, Number(p.maxCallbackAgeMinutes ?? current.policy.maxCallbackAgeMinutes) || 2880),
      maxFutureDriftMinutes: Math.max(5, Number(p.maxFutureDriftMinutes ?? current.policy.maxFutureDriftMinutes) || 20),
      highValueQuarantineKes: Math.max(0, Number(p.highValueQuarantineKes ?? current.policy.highValueQuarantineKes) || 0),
      customAllowedCidrs: Array.isArray(p.customAllowedCidrs)
        ? p.customAllowedCidrs.map((s) => String(s).trim()).filter(Boolean)
        : current.policy.customAllowedCidrs,
      updatedBy: auth.session.usr,
    }

    await saveSecurityFortressPolicy(schema, nextPolicy)
    return NextResponse.json({ success: true, policy: nextPolicy })
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Failed saving security policy" },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuthenticatedApi(request, { requireAdmin: true })
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.message }, { status: auth.status })
    }

    const body = (await request.json().catch(() => ({}))) as {
      action?: "approve_quarantine" | "reject_quarantine" | "test_ip" | "generate_secrets"
      schema?: string
      quarantineId?: string
      ip?: string
    }
    const schema = sanitizeDbSchema(
      body.schema || request.headers.get("x-db-schema") || auth.session.schema
    )

    if (body.action === "approve_quarantine" || body.action === "reject_quarantine") {
      if (!body.quarantineId) {
        return NextResponse.json({ success: false, error: "quarantineId is required" }, { status: 400 })
      }
      const res = await reviewQuarantinedC2B({
        schema,
        quarantineId: body.quarantineId,
        decision: body.action === "approve_quarantine" ? "approved" : "rejected",
        reviewer: auth.session.usr,
      })
      if (!res.ok) {
        return NextResponse.json({ success: false, error: res.error }, { status: 400 })
      }
      return NextResponse.json({ success: true, item: res.item })
    }

    if (body.action === "test_ip") {
      const state = await loadSecurityFortressState(schema)
      const evalRes = isTrustedDarajaIp(body.ip || "", state.policy.customAllowedCidrs)
      return NextResponse.json({ success: true, result: evalRes })
    }

    if (body.action === "generate_secrets") {
      const randHex = (bytes: number) => crypto.randomBytes(bytes).toString("hex")
      return NextResponse.json({
        success: true,
        secrets: {
          AUTH_SESSION_SECRET: randHex(32),
          DARAJA_WEBHOOK_SECRET: randHex(20),
          BANKING_API_WEBHOOK_SECRET: randHex(24),
        },
      })
    }

    return NextResponse.json({ success: false, error: "Unsupported action" }, { status: 400 })
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Security action failed" },
      { status: 500 }
    )
  }
}
