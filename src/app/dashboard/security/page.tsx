"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Copy,
  Database,
  FileCheck2,
  Globe,
  KeyRound,
  Lock,
  RefreshCw,
  Save,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Unlock,
  XCircle,
} from "lucide-react"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { UltraHeroCard } from "@/components/ui/ultra-hero-card"
import { toast } from "@/components/ui/toast"
import { formatDateTime, formatExactPrice, getErrorMessage } from "@/lib/utils"
import { getActiveDbSchema } from "@/lib/supabase"
import {
  DEFAULT_SECURITY_POLICY,
  type IpAllowlistMode,
  type QuarantinedC2BRecord,
  type SecurityFortressPolicy,
  type SecurityIncidentRecord,
} from "@/lib/security-fortress"
import {
  buildMultiTenantRlsJwtSql,
  buildUltraDatabaseFortressSql,
  buildZeroTrustRevokeSql,
} from "@/lib/security-fortress-sql"
import { AlphaPlusWaveSvg } from "@/components/suppliers/supplier-icons"

interface PostureCheck {
  id: string
  label: string
  passed: boolean
  points: number
  detail: string
}

export default function SecurityFortressPage() {
  const [loading, setLoading] = useState(true)
  const [savingPolicy, setSavingPolicy] = useState(false)
  const [activeSchema, setActiveSchema] = useState("public")
  const [securityScore, setSecurityScore] = useState(0)
  const [checks, setChecks] = useState<PostureCheck[]>([])
  const [policy, setPolicy] = useState<SecurityFortressPolicy>(DEFAULT_SECURITY_POLICY)
  const [quarantine, setQuarantine] = useState<QuarantinedC2BRecord[]>([])
  const [incidents, setIncidents] = useState<SecurityIncidentRecord[]>([])
  const [auditLogs, setAuditLogs] = useState<Array<Record<string, unknown>>>([])
  const [knownCidrs, setKnownCidrs] = useState<string[]>([])
  const [nativeTablesReady, setNativeTablesReady] = useState(false)
  const [envDiag, setEnvDiag] = useState<{
    usingServiceRole: boolean
    supabaseJwtConfigured?: boolean
    turnstileConfigured?: boolean
    objectLockConfigured?: boolean
    objectLockProvider?: string
    mfaEnrolledCount?: number
    authSecretStrong: boolean
    strictAuthFlag: boolean
    webhookSecretEnv: boolean
    darajaTokenSource: string
    darajaEnforceStk: boolean
    darajaEnforceC2b: boolean
  } | null>(null)

  const [mfaEnabled, setMfaEnabled] = useState(false)
  const [mfaSetupSecret, setMfaSetupSecret] = useState("")
  const [mfaSetupUri, setMfaSetupUri] = useState("")
  const [mfaVerifyCode, setMfaVerifyCode] = useState("")
  const [mfaBusy, setMfaBusy] = useState(false)

  const [activeTab, setActiveTab] = useState<"firewall" | "quarantine" | "threats" | "database" | "secrets">("firewall")
  const [customCidrText, setCustomCidrText] = useState("")
  const [ipTestInput, setIpTestInput] = useState("")
  const [ipTestResult, setIpTestResult] = useState<string | null>(null)
  const [generatedSecrets, setGeneratedSecrets] = useState<{
    AUTH_SESSION_SECRET: string
    DARAJA_WEBHOOK_SECRET: string
    BANKING_API_WEBHOOK_SECRET: string
  } | null>(null)

  const fetchPosture = useCallback(async (overrideSchema?: string) => {
    setLoading(true)
    try {
      const target = overrideSchema || getActiveDbSchema() || "public"
      setActiveSchema(target)
      const res = await fetch(`/api/security/fortress?schema=${encodeURIComponent(target)}`, {
        cache: "no-store",
        headers: { "x-db-schema": target },
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Failed loading security posture")
      }
      setActiveSchema(data.schema || target)
      setSecurityScore(Number(data.securityScore || 0))
      setChecks((data.checks || []) as PostureCheck[])
      setEnvDiag(data.envDiagnostics || null)
      setKnownCidrs(Array.isArray(data.knownSafaricomCidrs) ? data.knownSafaricomCidrs : [])
      setNativeTablesReady(Boolean(data.nativeTablesReady))
      if (data.policy) {
        setPolicy(data.policy as SecurityFortressPolicy)
        setCustomCidrText(((data.policy as SecurityFortressPolicy).customAllowedCidrs || []).join(", "))
      }
      setQuarantine((data.quarantine || []) as QuarantinedC2BRecord[])
      setIncidents((data.incidents || []) as SecurityIncidentRecord[])
      setAuditLogs((data.auditLogs || []) as Array<Record<string, unknown>>)
    } catch (err) {
      toast.error("Security Load Error", getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchPosture()
  }, [fetchPosture])

  const pendingQuarantine = useMemo(
    () => quarantine.filter((q) => q.status === "pending"),
    [quarantine]
  )

  const criticalIncidentsCount = useMemo(
    () => incidents.filter((i) => i.severity === "critical" || i.severity === "high").length,
    [incidents]
  )

  const handleSavePolicy = async () => {
    setSavingPolicy(true)
    try {
      const customCidrs = customCidrText
        .split(/[,\n]+/)
        .map((s) => s.trim())
        .filter(Boolean)

      const res = await fetch("/api/security/fortress", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-db-schema": activeSchema,
        },
        body: JSON.stringify({
          schema: activeSchema,
          policy: {
            ...policy,
            customAllowedCidrs: customCidrs,
          },
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Only Super Admin can update firewall rules")
      }
      setPolicy(data.policy)
      toast.success("Firewall Rules Saved!", "All 7 anti-fraud defense layers updated live.")
      await fetchPosture(activeSchema)
    } catch (err) {
      toast.error("Save Failed", getErrorMessage(err))
    } finally {
      setSavingPolicy(false)
    }
  }

  const handleReviewQuarantine = async (
    item: QuarantinedC2BRecord,
    decision: "approve_quarantine" | "reject_quarantine"
  ) => {
    if (
      decision === "approve_quarantine" &&
      !confirm(
        `Approve and release ${item.mpesa_receipt} (KES ${item.amount.toLocaleString()}) into the live C2B POS queue? Only approve if verified on Safaricom M-Pesa statement.`
      )
    ) {
      return
    }
    try {
      const res = await fetch("/api/security/fortress", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-db-schema": activeSchema,
        },
        body: JSON.stringify({
          action: decision,
          schema: activeSchema,
          quarantineId: item.quarantine_id,
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.success) throw new Error(data?.error || "Action failed")
      toast.success(
        decision === "approve_quarantine" ? "Released to Live C2B Queue" : "Quarantined Transaction Rejected",
        `${item.mpesa_receipt} · KES ${item.amount.toLocaleString()}`
      )
      await fetchPosture(activeSchema)
    } catch (err) {
      toast.error("Quarantine Review Failed", getErrorMessage(err))
    }
  }

  const handleTestIp = async () => {
    try {
      const res = await fetch("/api/security/fortress", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-db-schema": activeSchema },
        body: JSON.stringify({ action: "test_ip", schema: activeSchema, ip: ipTestInput }),
      })
      const data = await res.json()
      if (data?.success && data.result) {
        setIpTestResult(
          data.result.trusted
            ? `TRUSTED SAFARICOM IP (${data.result.matchedRule})`
            : data.result.isLocalOrInternal
            ? "LOCAL / INTERNAL LOOPBACK IP"
            : "UNTRUSTED EXTERNAL IP (Blocked in Strict Mode / Quarantined in Monitor)"
        )
      }
    } catch {
      // ignore
    }
  }

  const handleGenerateSecrets = async () => {
    try {
      const res = await fetch("/api/security/fortress", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-db-schema": activeSchema },
        body: JSON.stringify({ action: "generate_secrets", schema: activeSchema }),
      })
      const data = await res.json()
      if (data?.success && data.secrets) {
        setGeneratedSecrets(data.secrets)
        toast.success("Fresh Cryptographic Secrets Generated", "Copy and add them into Vercel -> Settings -> Environment Variables.")
      }
    } catch {
      toast.error("Failed generating secrets")
    }
  }

  const refreshMfaStatus = useCallback(async (targetSchema: string) => {
    try {
      const res = await fetch(`/api/mfa?schema=${encodeURIComponent(targetSchema)}`, { cache: "no-store" })
      const data = await res.json().catch(() => null)
      if (res.ok && data?.success) {
        setMfaEnabled(Boolean(data.enabledForCurrentUser))
      }
    } catch {
      // optional
    }
  }, [])

  useEffect(() => {
    if (activeSchema) refreshMfaStatus(activeSchema)
  }, [activeSchema, refreshMfaStatus])

  const handleBeginMfaSetup = async () => {
    setMfaBusy(true)
    try {
      const res = await fetch("/api/mfa", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-db-schema": activeSchema },
        body: JSON.stringify({ action: "begin_setup", schema: activeSchema }),
      })
      const data = await res.json()
      if (!res.ok || !data?.success) throw new Error(data?.error || "Failed starting MFA setup")
      setMfaSetupSecret(data.secret)
      setMfaSetupUri(data.otpAuthUri)
      toast.info("Scan or Paste Secret in Authenticator App", "Add the secret below into Google Authenticator / Authy, then verify the 6-digit code.")
    } catch (err) {
      toast.error("MFA Setup Failed", getErrorMessage(err))
    } finally {
      setMfaBusy(false)
    }
  }

  const handleVerifyEnableMfa = async () => {
    setMfaBusy(true)
    try {
      const res = await fetch("/api/mfa", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-db-schema": activeSchema },
        body: JSON.stringify({
          action: "verify_enable",
          schema: activeSchema,
          secret: mfaSetupSecret,
          code: mfaVerifyCode,
        }),
      })
      const data = await res.json()
      if (!res.ok || !data?.success) throw new Error(data?.error || "Invalid authenticator code")
      setMfaEnabled(true)
      setMfaSetupSecret("")
      setMfaSetupUri("")
      setMfaVerifyCode("")
      toast.success("Authenticator App MFA Active!", "Your next Admin/Super Admin login will require your 6-digit code.")
      await fetchPosture(activeSchema)
    } catch (err) {
      toast.error("MFA Verify Failed", getErrorMessage(err))
    } finally {
      setMfaBusy(false)
    }
  }

  const handleDisableMfa = async () => {
    if (!confirm("Disable Authenticator App MFA for your current login account?")) return
    setMfaBusy(true)
    try {
      const res = await fetch("/api/mfa", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-db-schema": activeSchema },
        body: JSON.stringify({ action: "disable", schema: activeSchema }),
      })
      const data = await res.json()
      if (!res.ok || !data?.success) throw new Error(data?.error || "Failed disabling MFA")
      setMfaEnabled(false)
      toast.success("MFA Disabled")
      await fetchPosture(activeSchema)
    } catch (err) {
      toast.error("Failed", getErrorMessage(err))
    } finally {
      setMfaBusy(false)
    }
  }

  const fortressSql = useMemo(() => buildUltraDatabaseFortressSql(activeSchema), [activeSchema])
  const zeroTrustSql = useMemo(() => buildZeroTrustRevokeSql(), [])
  const multiTenantRlsSql = useMemo(() => buildMultiTenantRlsJwtSql(), [])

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
                    alt="AlphaPlus Security Fortress"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-lg sm:text-xl font-black italic tracking-tight text-[#0A224E]">
                      Alpha<span className="text-[#2563EB]">Plus</span> Security Fortress
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[#86EFAC] bg-[#ECFDF5] text-[10.5px] font-extrabold text-[#15803D]">
                      <span className="w-2 h-2 rounded-full bg-[#22C55E] animate-pulse" />
                      DEFENSE SCORE: {securityScore}/100
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#93C5FD] bg-[#EFF6FF] text-[10.5px] font-extrabold text-[#1D4ED8]">
                      SCHEMA: {activeSchema.toUpperCase()}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 font-medium">
                    Multi-layer anti-spoof M-Pesa firewall, STK live Safaricom cross-verification, PostgreSQL anti-tamper triggers, and callback quarantine.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <Link
                  href="/dashboard/backup"
                  className="px-3.5 py-2 rounded-full bg-[#F8FBFF] hover:bg-[#EFF6FF] text-[#0A224E] border border-[#BFDBFE] text-xs font-extrabold inline-flex items-center gap-1.5 transition"
                >
                  <Database className="w-3.5 h-3.5 text-[#1D4ED8]" /> Database Backup
                </Link>
                <button
                  type="button"
                  onClick={handleSavePolicy}
                  disabled={savingPolicy}
                  className="px-4 py-2 rounded-full bg-gradient-to-r from-[#042254] via-[#0B46A2] to-[#042254] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-md hover:opacity-95 disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5 text-emerald-300" />
                  {savingPolicy ? "Saving..." : "Apply Firewall Rules"}
                </button>
                <img
                  src="/images/alphaplus-canopy.png"
                  alt="AlphaPlus Station Canopy"
                  className="hidden sm:block h-20 w-auto object-contain rounded-xl drop-shadow-sm"
                />
              </div>
            </div>

            {/* 5-Tab Fortress Deck inside Hero */}
            <div className="relative z-10 px-4 sm:px-6 pb-3">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-2">
                {[
                  {
                    id: "firewall" as const,
                    label: "Anti-Fake Firewall",
                    sub: `${checks.filter((c) => c.passed).length}/${checks.length} shields armed`,
                    icon: <ShieldCheck className="w-4 h-4" />,
                  },
                  {
                    id: "quarantine" as const,
                    label: `Quarantine (${pendingQuarantine.length})`,
                    sub: "Suspicious callbacks held here",
                    icon: <ShieldAlert className="w-4 h-4" />,
                  },
                  {
                    id: "threats" as const,
                    label: `Threat Feed (${incidents.length})`,
                    sub: `${criticalIncidentsCount} high/critical alerts`,
                    icon: <Activity className="w-4 h-4" />,
                  },
                  {
                    id: "database" as const,
                    label: "PostgreSQL Locks",
                    sub: nativeTablesReady ? "Triggers & tables ready" : "Run SQL hardening",
                    icon: <Database className="w-4 h-4" />,
                  },
                  {
                    id: "secrets" as const,
                    label: "Vercel Secrets & RLS",
                    sub: envDiag?.usingServiceRole ? "Service Role Active" : "Add Service Role Key",
                    icon: <KeyRound className="w-4 h-4" />,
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

            <div className="relative z-10 px-4 sm:px-6 pb-5 pt-2 border-t border-blue-50 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href="/dashboard/settings"
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F8FBFF] hover:bg-[#EFF6FF] text-[#0A224E] border border-[#BFDBFE] font-bold"
                >
                  <Settings className="w-3.5 h-3.5 text-[#1D4ED8]" /> Daraja Keys &amp; Webhook URLs
                </Link>
                <Link
                  href="/dashboard/c2b-payments"
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#ECFDF5] hover:bg-emerald-100 text-[#15803D] border border-[#86EFAC] font-bold"
                >
                  Live C2B Queue
                </Link>
              </div>
              <button
                type="button"
                onClick={() => fetchPosture(activeSchema)}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F8FBFF] hover:bg-[#EFF6FF] text-[#0A224E] border border-[#BFDBFE] font-bold"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Rescan Posture
              </button>
            </div>

            <div className="absolute inset-x-0 bottom-0">
              <AlphaPlusWaveSvg heightClass="h-3.5" gradId="securityHeroWave" />
            </div>
          </div>

          {/* 2. 4x ULTRA HERO METRICS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
            <UltraHeroCard
              variant={securityScore >= 80 ? "emerald" : securityScore >= 55 ? "amber" : "rose"}
              icon={<ShieldCheck className="w-4 h-4" />}
              label="Overall Fortress Defense Score"
              value={`${securityScore} / 100`}
              badge={`${checks.filter((c) => c.passed).length}/${checks.length} PASSED`}
              sublabel={securityScore >= 85 ? "Zero-Trust Ready" : "Complete highlighted SQL & Vercel steps"}
            />
            <UltraHeroCard
              variant="blue"
              icon={<Lock className="w-4 h-4" />}
              label="Anti-Fake Callback Shields"
              value={policy.stkLiveCrossVerify && policy.requireKnownShortCode ? "Armed" : "Partial"}
              badge={policy.ipAllowlistMode.toUpperCase()}
              sublabel={`ShortCode Lock + STK Live Query + Forensics`}
            />
            <UltraHeroCard
              variant={pendingQuarantine.length > 0 ? "amber" : "purple"}
              icon={<ShieldAlert className="w-4 h-4" />}
              label="Suspicious Callbacks Quarantined"
              value={`${pendingQuarantine.length} Pending`}
              badge={`${quarantine.length} TOTAL`}
              sublabel="Held before attendants can release fuel"
              onClick={() => setActiveTab("quarantine")}
            />
            <UltraHeroCard
              variant={envDiag?.usingServiceRole && nativeTablesReady ? "emerald" : "rose"}
              icon={<Database className="w-4 h-4" />}
              label="PostgreSQL Direct-Tamper Shield"
              value={nativeTablesReady && envDiag?.usingServiceRole ? "Hardened" : nativeTablesReady ? "Triggers On" : "Setup Needed"}
              badge={envDiag?.usingServiceRole ? "SERVICE ROLE" : "ANON MODE"}
              sublabel={envDiag?.usingServiceRole ? "Ready for zero-trust REVOKE anon" : "Add SUPABASE_SERVICE_ROLE_KEY in Vercel"}
              onClick={() => setActiveTab("database")}
            />
          </div>

          {/* TAB 1: ANTI-FAKE TRANSACTION FIREWALL */}
          {activeTab === "firewall" && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
              <div className="xl:col-span-7 relative rounded-[22px] bg-white border-[1.5px] border-[#93C5FD] shadow-[0_10px_28px_rgba(10,61,145,0.08)] overflow-hidden">
                <div className="p-5 pb-8 space-y-3">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-blue-50">
                    <div>
                      <h2 className="text-sm font-black text-[#0A224E]">Callback &amp; Anti-Spoof Firewall Rules</h2>
                      <p className="text-[11px] text-slate-500">
                        Protects C2B &amp; STK endpoints even BEFORE Safaricom updates your existing URLs with a token.
                      </p>
                    </div>
                  </div>

                  {[
                    {
                      key: "requireKnownShortCode" as const,
                      title: "1. Mandatory BusinessShortCode Ownership Lock",
                      desc: "Blocks callbacks missing BusinessShortCode or carrying a shortcode not registered on your active stations.",
                    },
                    {
                      key: "strictReceiptForensics" as const,
                      title: "2. Receipt Syntax & 14-Digit TransTime Anti-Replay",
                      desc: "Rejects dummy codes (TEST/FAKE/DEMO) in production, validates 14-digit Daraja timestamp & blocks stale replays.",
                    },
                    {
                      key: "stkLiveCrossVerify" as const,
                      title: "3. Zero-Trust STK Live Safaricom Verification",
                      desc: "Before marking any STK sale M-PESA, server queries Safaricom /stkpushquery/v1/query directly & checks KES amount match.",
                    },
                    {
                      key: "blockDuplicateReceiptAcrossTables" as const,
                      title: "4. Cross-Table Replay & Duplicate Receipt Blocker",
                      desc: "Blocks replay of any M-Pesa receipt code already present in c2b_transactions OR c2b_quarantine.",
                    },
                    {
                      key: "quarantineOnAnomaly" as const,
                      title: "5. Route Suspicious High-Risk Callbacks to Quarantine",
                      desc: "Instead of exposing suspicious receipts to attendants on the POS APK, hold them in Quarantine for Manager inspection.",
                    },
                  ].map((item) => (
                    <label
                      key={item.key}
                      className="flex items-start justify-between gap-3 px-4 py-3 rounded-2xl bg-[#F8FBFF] border border-[#BFDBFE] cursor-pointer hover:bg-[#EFF6FF] transition"
                    >
                      <div>
                        <div className="text-xs font-black text-[#0A224E]">{item.title}</div>
                        <p className="text-[11px] text-slate-600 mt-0.5">{item.desc}</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={Boolean(policy[item.key])}
                        onChange={(e) => setPolicy({ ...policy, [item.key]: e.target.checked })}
                        className="mt-1 w-4 h-4 accent-[#1D4ED8] shrink-0"
                      />
                    </label>
                  ))}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-xs font-bold text-[#0A224E] mb-1">
                        Safaricom IP Allowlist Mode
                      </label>
                      <select
                        value={policy.ipAllowlistMode}
                        onChange={(e) => setPolicy({ ...policy, ipAllowlistMode: e.target.value as IpAllowlistMode })}
                        className="w-full px-3 py-2 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-bold text-[#0A224E] outline-none"
                      >
                        <option value="audit_only">Audit Log Unknown IPs (Safest Default)</option>
                        <option value="quarantine_unknown">Quarantine Unknown IPs for Manager Approval</option>
                        <option value="strict_block">Strict Block Non-Safaricom IPs (HTTP 403)</option>
                        <option value="off">Off</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#0A224E] mb-1">
                        Auto-Quarantine High-Value Amount (KES, 0 = Off)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        value={policy.highValueQuarantineKes}
                        onChange={(e) => setPolicy({ ...policy, highValueQuarantineKes: Number(e.target.value || 0) })}
                        className="w-full px-3 py-2 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-bold text-[#0A224E] outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#0A224E] mb-1">
                      Custom Trusted Proxy / Safaricom IPs or CIDRs (comma separated)
                    </label>
                    <input
                      type="text"
                      value={customCidrText}
                      onChange={(e) => setCustomCidrText(e.target.value)}
                      placeholder={`Built-in: ${knownCidrs.join(", ")} · Add extra e.g. 196.201.214.200/32`}
                      className="w-full px-3 py-2 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-mono text-[#0A224E] outline-none"
                    />
                  </div>
                </div>
                <div className="absolute inset-x-0 bottom-0">
                  <AlphaPlusWaveSvg gradId="secFwWave" />
                </div>
              </div>

              {/* Right: Live Defense Posture Checklist + IP Tester */}
              <div className="xl:col-span-5 space-y-4">
                <div className="relative rounded-[22px] bg-white border-[1.5px] border-[#93C5FD] shadow-[0_10px_28px_rgba(10,61,145,0.08)] overflow-hidden">
                  <div className="p-5 pb-8 space-y-2.5">
                    <h2 className="text-sm font-black text-[#0A224E]">8-Point Defense Posture Audit</h2>
                    {checks.map((c) => (
                      <div
                        key={c.id}
                        className={`p-3 rounded-2xl border flex items-start gap-2.5 ${
                          c.passed ? "bg-[#ECFDF5]/80 border-[#86EFAC]" : "bg-amber-50/70 border-amber-200"
                        }`}
                      >
                        {c.passed ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-black text-slate-900">{c.label}</span>
                            <span className="text-[10px] font-black text-slate-500">+{c.points} pts</span>
                          </div>
                          <p className="text-[11px] text-slate-600 mt-0.5">{c.detail}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="absolute inset-x-0 bottom-0">
                    <AlphaPlusWaveSvg gradId="secChecksWave" />
                  </div>
                </div>

                <div className="relative rounded-[22px] bg-white border-[1.5px] border-[#93C5FD] shadow-[0_10px_28px_rgba(10,61,145,0.08)] overflow-hidden">
                  <div className="p-5 pb-7 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <Globe className="w-4 h-4 text-[#1D4ED8]" />
                      <h3 className="text-xs font-black text-[#0A224E]">Test IP Against Safaricom Allowlist</h3>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={ipTestInput}
                        onChange={(e) => setIpTestInput(e.target.value)}
                        placeholder="e.g. 196.201.214.200"
                        className="flex-1 px-3 py-2 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-mono outline-none"
                      />
                      <Button size="sm" variant="default" onClick={handleTestIp}>
                        Check IP
                      </Button>
                    </div>
                    {ipTestResult && (
                      <div className="px-3 py-2 rounded-xl bg-slate-900 text-emerald-300 font-mono text-[11px]">
                        {ipTestResult}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: QUARANTINED CALLBACKS */}
          {activeTab === "quarantine" && (
            <div className="rounded-[22px] bg-white border-[1.5px] border-[#93C5FD] shadow-[0_10px_28px_rgba(10,61,145,0.08)] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-blue-50 bg-[#F8FBFF] flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-black text-[#0A224E]">Quarantined C2B Callbacks ({quarantine.length})</h2>
                  <p className="text-[11px] text-slate-500">
                    Suspicious or unverified high-value M-Pesa callbacks held safely away from pump attendants until approved.
                  </p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[940px] text-xs text-left">
                  <thead>
                    <tr
                      className="text-white text-[10.5px] font-bold uppercase tracking-wider"
                      style={{ background: "linear-gradient(135deg, #071b45 0%, #0d2b6b 55%, #1d4ed8 100%)" }}
                    >
                      <th className="px-4 py-3">Time &amp; Source IP</th>
                      <th className="px-4 py-3">Receipt &amp; Customer</th>
                      <th className="px-4 py-3">ShortCode</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                      <th className="px-4 py-3">Risk &amp; Reasons</th>
                      <th className="px-4 py-3 text-center">Status</th>
                      <th className="px-4 py-3 text-right">Manager Review</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {quarantine.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                          Zero quarantined callbacks — all live M-Pesa callbacks passed forensic validation cleanly.
                        </td>
                      </tr>
                    ) : (
                      quarantine.map((q) => (
                        <tr key={q.quarantine_id} className="hover:bg-blue-50/40">
                          <td className="px-4 py-3">
                            <div className="font-bold text-slate-900">{formatDateTime(q.created_at)}</div>
                            <div className="font-mono text-[10px] text-slate-500">IP: {q.source_ip || "unknown"}</div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-black text-blue-800">{q.mpesa_receipt}</div>
                            <div className="text-[10px] text-slate-500">{q.customer_name} · {q.phone}</div>
                          </td>
                          <td className="px-4 py-3 font-mono font-bold text-slate-700">{q.business_short_code || "—"}</td>
                          <td className="px-4 py-3 text-right font-mono font-black text-slate-900">
                            {formatExactPrice(q.amount)}
                          </td>
                          <td className="px-4 py-3">
                            <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-black">
                              Risk {q.risk_score}%
                            </span>
                            <div className="text-[10px] text-slate-600 mt-1">{(q.reasons || []).join(" · ")}</div>
                          </td>
                          <td className="px-4 py-3 text-center">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                                q.status === "approved"
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : q.status === "rejected"
                                  ? "bg-rose-50 text-rose-700 border-rose-200"
                                  : "bg-amber-50 text-amber-800 border-amber-200"
                              }`}
                            >
                              {q.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            {q.status === "pending" ? (
                              <div className="inline-flex gap-1.5">
                                <Button
                                  size="sm"
                                  variant="success"
                                  onClick={() => handleReviewQuarantine(q, "approve_quarantine")}
                                >
                                  Approve &amp; Release
                                </Button>
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  onClick={() => handleReviewQuarantine(q, "reject_quarantine")}
                                >
                                  Reject Fake
                                </Button>
                              </div>
                            ) : (
                              <span className="text-[10px] text-slate-400">
                                {q.reviewed_by ? `by ${q.reviewed_by}` : "Reviewed"}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: THREAT FEED & AUDIT LOGS */}
          {activeTab === "threats" && (
            <div className="space-y-4">
              <div className="rounded-[22px] bg-white border-[1.5px] border-[#93C5FD] shadow-[0_10px_28px_rgba(10,61,145,0.08)] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-blue-50 bg-[#F8FBFF]">
                  <h2 className="text-sm font-black text-[#0A224E]">Firewall Blocked Events &amp; Threat Telemetry ({incidents.length})</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr
                        className="text-white text-[10.5px] font-bold uppercase tracking-wider"
                        style={{ background: "linear-gradient(135deg, #7f1d1d 0%, #991b1b 50%, #1d4ed8 100%)" }}
                      >
                        <th className="px-4 py-3">Timestamp</th>
                        <th className="px-4 py-3">Severity</th>
                        <th className="px-4 py-3">Event Type</th>
                        <th className="px-4 py-3">Source IP</th>
                        <th className="px-4 py-3">Receipt / Amount</th>
                        <th className="px-4 py-3">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {incidents.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                            No blocked intrusion or spoofed transaction attempts recorded yet.
                          </td>
                        </tr>
                      ) : (
                        incidents.map((inc) => (
                          <tr key={inc.id} className="hover:bg-rose-50/30">
                            <td className="px-4 py-3 font-semibold text-slate-800 whitespace-nowrap">
                              {formatDateTime(inc.created_at)}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                                  inc.severity === "critical"
                                    ? "bg-rose-100 text-rose-800 border-rose-300"
                                    : inc.severity === "high"
                                    ? "bg-amber-100 text-amber-800 border-amber-300"
                                    : "bg-slate-100 text-slate-700 border-slate-200"
                                }`}
                              >
                                {inc.severity}
                              </span>
                            </td>
                            <td className="px-4 py-3 font-mono font-bold text-slate-900">{inc.event_type}</td>
                            <td className="px-4 py-3 font-mono text-slate-600">{inc.source_ip || "—"}</td>
                            <td className="px-4 py-3 font-mono">
                              {inc.receipt_no || "—"} {inc.amount ? `(${formatExactPrice(inc.amount)})` : ""}
                            </td>
                            <td className="px-4 py-3 text-slate-700">{inc.summary}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {auditLogs.length > 0 && (
                <div className="rounded-[22px] bg-white border-[1.5px] border-[#93C5FD] shadow-[0_10px_28px_rgba(10,61,145,0.08)] overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-blue-50 bg-[#F8FBFF]">
                    <h2 className="text-sm font-black text-[#0A224E]">Immutable Database Audit Logs ({auditLogs.length})</h2>
                  </div>
                  <div className="overflow-x-auto max-h-80">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-[#071b45] text-white text-[10px] uppercase">
                        <tr>
                          <th className="px-4 py-2.5">Time</th>
                          <th className="px-4 py-2.5">Actor</th>
                          <th className="px-4 py-2.5">Action</th>
                          <th className="px-4 py-2.5">Summary</th>
                          <th className="px-4 py-2.5">IP</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {auditLogs.slice(0, 30).map((log, idx) => (
                          <tr key={String(log.audit_id || log.id || idx)}>
                            <td className="px-4 py-2 text-slate-600 whitespace-nowrap">
                              {log.created_at ? formatDateTime(String(log.created_at)) : "—"}
                            </td>
                            <td className="px-4 py-2 font-bold text-slate-900">
                              {String(log.actor_username || log.source || "system")}
                            </td>
                            <td className="px-4 py-2 font-mono font-bold text-blue-700">{String(log.action || "")}</td>
                            <td className="px-4 py-2 text-slate-700">{String(log.summary || "")}</td>
                            <td className="px-4 py-2 font-mono text-slate-500">{String(log.ip_address || "—")}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: POSTGRESQL DATABASE LOCKS & ANTI-TAMPER TRIGGERS */}
          {activeTab === "database" && (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              <div className="relative rounded-[22px] bg-white border-[1.5px] border-[#93C5FD] shadow-[0_10px_28px_rgba(10,61,145,0.08)] overflow-hidden">
                <div className="p-5 pb-8 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-black text-[#0A224E]">
                        Step 1: Database Anti-Fake &amp; Immutability Triggers (Safe Immediately)
                      </h2>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        Blocks duplicate M-Pesa receipts, negative/zero pump prices, modifying/deleting completed sales, unlinking paid M-Pesa receipts, audit deletion, and Super Admin privilege escalation inside PostgreSQL itself.
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="aurora"
                      onClick={async () => {
                        await navigator.clipboard.writeText(fortressSql)
                        toast.success("Database Fortress SQL Copied!", "Paste and Run in Supabase -> SQL Editor.")
                      }}
                    >
                      <Copy className="w-3.5 h-3.5" /> Copy Step 1 SQL
                    </Button>
                  </div>
                  <pre className="p-3 rounded-2xl bg-slate-950 text-emerald-300 font-mono text-[10.5px] max-h-[380px] overflow-auto">
                    {fortressSql}
                  </pre>
                </div>
                <div className="absolute inset-x-0 bottom-0">
                  <AlphaPlusWaveSvg gradId="dbStep1Wave" />
                </div>
              </div>

              <div className="relative rounded-[22px] bg-white border-[1.5px] border-[#93C5FD] shadow-[0_10px_28px_rgba(10,61,145,0.08)] overflow-hidden">
                <div className="p-5 pb-8 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-black text-rose-800 flex items-center gap-1.5">
                        <Lock className="w-4 h-4" /> Step 2: Zero-Trust ANON_KEY Insert Cutoff
                      </h2>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        Run this ONLY after adding <code>SUPABASE_SERVICE_ROLE_KEY</code> in Vercel! Permanently revokes <code>INSERT/DELETE</code> on <code>c2b_transactions</code> from public <code>anon</code> keys so even someone with your browser anon key can NEVER insert fake M-Pesa transactions into Supabase.
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant={envDiag?.usingServiceRole ? "success" : "outline"}
                      onClick={async () => {
                        await navigator.clipboard.writeText(zeroTrustSql)
                        toast.success("Zero-Trust REVOKE SQL Copied!", "Confirm SUPABASE_SERVICE_ROLE_KEY is saved in Vercel first!")
                      }}
                    >
                      <Copy className="w-3.5 h-3.5" /> Copy Step 2 SQL
                    </Button>
                  </div>
                  <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 font-semibold">
                    Status: {envDiag?.usingServiceRole ? "READY — SUPABASE_SERVICE_ROLE_KEY is active on server." : "WAITING — Add SUPABASE_SERVICE_ROLE_KEY in Vercel first before running Step 2."}
                  </div>
                  <pre className="p-3 rounded-2xl bg-slate-950 text-amber-300 font-mono text-[10.5px] max-h-[300px] overflow-auto">
                    {zeroTrustSql}
                  </pre>
                </div>
                <div className="absolute inset-x-0 bottom-0">
                  <AlphaPlusWaveSvg gradId="dbStep2Wave" />
                </div>
              </div>

              {/* STEP 3: MULTI-TENANT JWT + db_pre_request + RLS LOCKDOWN */}
              <div className="xl:col-span-2 relative rounded-[22px] bg-white border-[1.5px] border-[#93C5FD] shadow-[0_10px_28px_rgba(10,61,145,0.08)] overflow-hidden">
                <div className="p-5 pb-8 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-black text-[#0A224E] flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-emerald-600" /> Step 3: Multi-Tenant JWT Schema Lock (<code>db_pre_request</code> + RLS Across <code>public</code> &amp; <code>stn_*</code>)
                      </h2>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        Run ONLY after adding <code>SUPABASE_JWT_SECRET</code> in Vercel! Enforces <code>auth.jwt() -&gt;&gt; &apos;station_schema&apos;</code> inside PostgreSQL so no client can spoof <code>Accept-Profile</code> headers across branches, and revokes log tampering from both <code>anon</code> and <code>authenticated</code>.
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant={envDiag?.supabaseJwtConfigured ? "aurora" : "outline"}
                      onClick={async () => {
                        await navigator.clipboard.writeText(multiTenantRlsSql)
                        toast.success("Step 3 Multi-Tenant RLS SQL Copied!", "Confirm SUPABASE_JWT_SECRET is live in Vercel first!")
                      }}
                    >
                      <Copy className="w-3.5 h-3.5" /> Copy Step 3 SQL
                    </Button>
                  </div>
                  <div className="p-3 rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] text-[11px] text-[#0A224E] font-semibold">
                    Status:{" "}
                    {envDiag?.supabaseJwtConfigured
                      ? "READY — SUPABASE_JWT_SECRET is configured and /api/login mints signed station_schema JWTs."
                      : "PENDING — Copy JWT Secret from Supabase -> Settings -> API -> JWT Settings and save as SUPABASE_JWT_SECRET in Vercel first."}
                  </div>
                  <pre className="p-3 rounded-2xl bg-slate-950 text-sky-300 font-mono text-[10.5px] max-h-[340px] overflow-auto">
                    {multiTenantRlsSql}
                  </pre>
                </div>
                <div className="absolute inset-x-0 bottom-0">
                  <AlphaPlusWaveSvg gradId="dbStep3Wave" />
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: VERCEL SECRETS & CRYPTOGRAPHIC HARDENING */}
          {activeTab === "secrets" && (
            <div className="relative rounded-[22px] bg-white border-[1.5px] border-[#93C5FD] shadow-[0_10px_28px_rgba(10,61,145,0.08)] overflow-hidden">
              <div className="p-5 pb-8 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-blue-50">
                  <div>
                    <h2 className="text-sm font-black text-[#0A224E]">Vercel Environment Hardening &amp; Key Generator</h2>
                    <p className="text-[11px] text-slate-600">
                      Generate cryptographically random secrets for Vercel Project Settings → Environment Variables.
                    </p>
                  </div>
                  <Button size="sm" variant="aurora" onClick={handleGenerateSecrets}>
                    <KeyRound className="w-3.5 h-3.5" /> Generate Strong Secrets
                  </Button>
                </div>

                {generatedSecrets && (
                  <div className="p-4 rounded-2xl bg-slate-950 text-emerald-300 font-mono text-xs space-y-2">
                    <div>AUTH_SESSION_SECRET={generatedSecrets.AUTH_SESSION_SECRET}</div>
                    <div>DARAJA_WEBHOOK_SECRET={generatedSecrets.DARAJA_WEBHOOK_SECRET}</div>
                    <div>BANKING_API_WEBHOOK_SECRET={generatedSecrets.BANKING_API_WEBHOOK_SECRET}</div>
                    <div>REQUIRE_STRICT_AUTH_SECRET=true</div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="p-4 rounded-2xl bg-[#F8FBFF] border border-[#BFDBFE] space-y-1.5">
                    <div className="font-black text-[#0A224E]">1. SUPABASE_SERVICE_ROLE_KEY</div>
                    <p className="text-slate-600">
                      Copy your <code>service_role</code> key from Supabase Dashboard → Project Settings → API and save it in Vercel (NEVER prefix with <code>NEXT_PUBLIC_</code>). Status:{" "}
                      <strong className={envDiag?.usingServiceRole ? "text-emerald-700" : "text-rose-700"}>
                        {envDiag?.usingServiceRole ? "CONFIGURED" : "MISSING"}
                      </strong>
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#F8FBFF] border border-[#BFDBFE] space-y-1.5">
                    <div className="font-black text-[#0A224E]">2. AUTH_SESSION_SECRET + REQUIRE_STRICT_AUTH_SECRET=true</div>
                    <p className="text-slate-600">
                      Prevents session cookie signing fallback. Status:{" "}
                      <strong className={envDiag?.authSecretStrong ? "text-emerald-700" : "text-amber-700"}>
                        {envDiag?.authSecretStrong ? "STRONG" : "FALLBACK"}
                      </strong>
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#F8FBFF] border border-[#BFDBFE] space-y-1.5">
                    <div className="font-black text-[#0A224E]">3. Direct Browser DB Lockdown (/api/db/mutate)</div>
                    <p className="text-slate-600">
                      High-risk mutations (price edits, credit limit overrides, sale voids, user lockouts) run through signed server APIs logging before → after diffs to <code>audit_logs</code>.
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#F8FBFF] border border-[#BFDBFE] space-y-1.5">
                    <div className="font-black text-[#0A224E]">4. Database Backups &amp; Offline Integrity</div>
                    <p className="text-slate-600">
                      Configure Backblaze B2 / AWS S3 Object Lock (<code>BACKUP_S3_*</code> + <code>BACKUP_ENCRYPTION_KEY</code>) in{" "}
                      <Link href="/dashboard/backup" className="text-blue-700 font-bold underline">
                        Database Vault
                      </Link>{" "}
                      for 3-2-1-1-0 WORM ransomware immunity. Status:{" "}
                      <strong className={envDiag?.objectLockConfigured ? "text-emerald-700" : "text-amber-700"}>
                        {envDiag?.objectLockConfigured ? `LOCKED (${envDiag.objectLockProvider})` : "LOCAL ONLY"}
                      </strong>
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#F8FBFF] border border-[#BFDBFE] space-y-1.5">
                    <div className="font-black text-[#0A224E]">5. Multi-Tenant SUPABASE_JWT_SECRET + Cloudflare Turnstile</div>
                    <p className="text-slate-600">
                      Custom JWT Minting:{" "}
                      <strong className={envDiag?.supabaseJwtConfigured ? "text-emerald-700" : "text-amber-700"}>
                        {envDiag?.supabaseJwtConfigured ? "ACTIVE" : "SET SUPABASE_JWT_SECRET"}
                      </strong>{" "}
                      · Turnstile Bot Shield:{" "}
                      <strong className={envDiag?.turnstileConfigured ? "text-emerald-700" : "text-slate-600"}>
                        {envDiag?.turnstileConfigured ? "ACTIVE" : "OPTIONAL (NEXT_PUBLIC_TURNSTILE_SITE_KEY + TURNSTILE_SECRET_KEY)"}
                      </strong>
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#F8FBFF] border border-[#BFDBFE] space-y-1.5">
                    <div className="font-black text-[#0A224E]">6. Cloudflare DNS-Only &amp; Email Anti-Spoof (SPF/DKIM/DMARC)</div>
                    <p className="text-slate-600 font-mono text-[10.5px]">
                      • Vercel CNAME/A: Grey Cloud (DNS-Only) + Vercel WAF enabled
                      <br />• TXT SPF: <code>v=spf1 include:_spf.mx.cloudflare.net ~all</code>
                      <br />• TXT _dmarc: <code>v=DMARC1; p=quarantine; rua=mailto:security@yourdomain.com</code>
                    </p>
                  </div>
                </div>

                {/* Authenticator App (RFC 6238 TOTP) MFA Control Card */}
                <div className="p-4 rounded-2xl bg-gradient-to-r from-[#EFF6FF] via-white to-[#ECFDF5] border-[1.5px] border-[#93C5FD] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-black text-[#0A224E] uppercase">
                        Authenticator App MFA (Google Authenticator / Authy) · {envDiag?.mfaEnrolledCount || 0} Active
                      </h3>
                      <p className="text-[11px] text-slate-600">
                        Protect Super Admin, Manager &amp; Director web logins with time-based 6-digit phishing-resistant codes.
                      </p>
                    </div>
                    {mfaEnabled ? (
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10.5px] font-black">
                          MFA ENABLED
                        </span>
                        <Button size="sm" variant="outline" onClick={handleDisableMfa} disabled={mfaBusy}>
                          Disable MFA
                        </Button>
                      </div>
                    ) : (
                      <Button size="sm" variant="aurora" onClick={handleBeginMfaSetup} disabled={mfaBusy}>
                        <KeyRound className="w-3.5 h-3.5" /> Enroll Authenticator App
                      </Button>
                    )}
                  </div>

                  {mfaSetupSecret && (
                    <div className="p-3.5 rounded-xl bg-white border border-blue-200 space-y-2.5 text-xs">
                      <div className="font-bold text-[#0A224E]">
                        Step 1: Add Manual Setup Key to Google Authenticator / Authy:
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <code className="px-3 py-1.5 rounded-lg bg-slate-950 text-emerald-300 font-mono text-xs select-all">
                          {mfaSetupSecret}
                        </code>
                        <button
                          type="button"
                          onClick={async () => {
                            await navigator.clipboard.writeText(mfaSetupSecret)
                            toast.success("Secret Key Copied!")
                          }}
                          className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 font-bold text-[11px] border border-blue-200"
                        >
                          Copy Secret
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await navigator.clipboard.writeText(mfaSetupUri)
                            toast.success("otpauth:// URI Copied!")
                          }}
                          className="px-2.5 py-1 rounded-full bg-slate-50 text-slate-700 font-bold text-[11px] border border-slate-200"
                        >
                          Copy otpauth URI
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={mfaVerifyCode}
                          onChange={(e) => setMfaVerifyCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                          placeholder="Enter 6-digit code"
                          className="px-3 py-1.5 rounded-xl border border-blue-300 font-mono font-bold text-sm w-44"
                        />
                        <Button
                          size="sm"
                          variant="success"
                          disabled={mfaBusy || mfaVerifyCode.length !== 6}
                          onClick={handleVerifyEnableMfa}
                        >
                          Verify &amp; Activate MFA
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
              <div className="absolute inset-x-0 bottom-0">
                <AlphaPlusWaveSvg gradId="secSecretsWave" />
              </div>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  )
}
