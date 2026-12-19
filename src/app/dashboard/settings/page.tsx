"use client"

import { Suspense, useEffect, useState } from "react"
import { useSearchParams, useRouter } from "next/navigation"
import {
  Building2,
  Bell,
  Shield,
  Database,
  Save,
  Landmark,
  Timer,
  Lock,
  Radio,
  Receipt,
  Settings as SettingsIcon,
  CheckCircle2,
} from "lucide-react"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { toast } from "@/components/ui/toast"
import { supabase, isSupabaseConfigured, getActiveDbSchema } from "@/lib/supabase"
import { canAccessSettings } from "@/lib/permissions"
import {
  DEFAULT_TAX_CONFIG,
  computeInclusiveVat,
  loadTaxConfig,
  mapRemoteTaxRowToConfig,
  saveTaxConfig,
  type RemoteTaxSettingsRow,
  type StationTaxConfig,
} from "@/lib/tax-settings"
import {
  DEFAULT_CREDITOR_C2B_SETTINGS,
  MAX_APK_C2B_VISIBILITY_MINUTES,
  MIN_APK_C2B_VISIBILITY_SECONDS,
  clampApkVisibilitySeconds,
  extractApkVisibilityFromStations,
  formatApkVisibilityWindow,
  loadCreditorC2BSettings,
  saveCreditorC2BSettings,
  syncApkVisibilityToSupabase,
  type CreditorC2BSettings,
} from "@/lib/creditor-c2b-settings"
import { C2BDarajaSettingsTab } from "@/components/settings/c2b-daraja-settings-tab"
import { TenantDatabaseTab } from "@/components/settings/tenant-database-tab"

type SettingsTabId = "c2b" | "database" | "policy" | "tax" | "general"

function AlphaPlusWaveSvg({
  heightClass = "h-3",
  gradId = "settingsCardWaveGrad",
}: {
  heightClass?: string
  gradId?: string
}) {
  return (
    <svg
      viewBox="0 0 400 24"
      preserveAspectRatio="none"
      className={`w-full ${heightClass} block pointer-events-none select-none`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="35%" stopColor="#93C5FD" />
          <stop offset="70%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
      </defs>
      <path d="M 0 18 C 136 10, 268 3, 400 13 L 400 24 L 0 24 Z" fill={`url(#${gradId})`} />
    </svg>
  )
}

function ApkWaveCard({
  icon,
  title,
  description,
  gradId,
  children,
}: {
  icon: React.ReactNode
  title: string
  description: string
  gradId: string
  children: React.ReactNode
}) {
  return (
    <div className="relative rounded-[22px] bg-white border-[1.5px] border-[#93C5FD] shadow-[0_10px_28px_rgba(10,61,145,0.08)] overflow-hidden">
      <div className="p-4 sm:p-5 pb-7 space-y-3.5">
        <div className="flex items-center gap-3 pb-2 border-b border-blue-50">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#2563EB] to-[#0A224E] text-white flex items-center justify-center shadow-sm shrink-0">
            {icon}
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-black text-[#0A224E]">{title}</h3>
            <p className="text-[11px] text-slate-500">{description}</p>
          </div>
        </div>
        {children}
      </div>
      <div className="absolute inset-x-0 bottom-0">
        <AlphaPlusWaveSvg gradId={gradId} />
      </div>
    </div>
  )
}

function ApkToggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: (val: boolean) => void
  label: string
}) {
  return (
    <label className="flex items-center justify-between px-3.5 py-2.5 bg-[#F8FBFF] border border-[#BFDBFE] rounded-2xl cursor-pointer hover:bg-[#EFF6FF] transition-colors gap-3">
      <span className="text-xs sm:text-[13px] text-[#0A224E] font-bold">{label}</span>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
          checked ? "bg-[#1D4ED8]" : "bg-slate-300"
        }`}
      >
        <span
          className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-transform ${
            checked ? "left-6" : "left-1"
          }`}
        />
      </button>
    </label>
  )
}

function SettingsContent() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const tabParam = searchParams.get("tab")

  const [activeSchema, setActiveSchema] = useState("public")
  const [authStatus, setAuthStatus] = useState<"checking" | "allowed" | "denied">("checking")
  const [activeTab, setActiveTab] = useState<SettingsTabId>(() => {
    if (tabParam === "database") return "database"
    if (tabParam === "policy") return "policy"
    if (tabParam === "tax") return "tax"
    if (tabParam === "general") return "general"
    return "c2b"
  })

  useEffect(() => {
    setActiveSchema(getActiveDbSchema())
    let active = true
    fetch("/api/session", { cache: "no-store" })
      .then(async (res) => {
        if (!active) return
        if (!res.ok) {
          setAuthStatus("denied")
          router.replace("/dashboard?restricted=settings")
          return
        }
        const data = await res.json().catch(() => null)
        const u = data?.user
        const ok = Boolean(u && canAccessSettings(u.roleName, u.roleId, u.username))
        if (!ok) {
          setAuthStatus("denied")
          router.replace("/dashboard?restricted=settings")
          return
        }
        setAuthStatus("allowed")
      })
      .catch(() => {
        if (active) setAuthStatus("denied")
      })
    return () => {
      active = false
    }
  }, [router])

  useEffect(() => {
    if (
      tabParam === "c2b" ||
      tabParam === "database" ||
      tabParam === "policy" ||
      tabParam === "tax" ||
      tabParam === "general"
    ) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const switchTab = (tab: SettingsTabId) => {
    setActiveTab(tab)
    router.replace(`/dashboard/settings?tab=${tab}`, { scroll: false })
  }

  const [settings, setSettings] = useState({
    companyName: "Alpha Energy Solutions Ltd",
    companyEmail: "info@alphaenergy.co.ke",
    companyPhone: "+254720316175",
    emailNotifications: true,
    smsNotifications: true,
    pushNotifications: true,
    shiftReminders: true,
    lowStockAlerts: true,
    autoBackup: true,
    maintenanceMode: false,
    debugMode: false,
  })

  const [creditorC2B, setCreditorC2B] = useState<CreditorC2BSettings>(DEFAULT_CREDITOR_C2B_SETTINGS)
  const [taxConfig, setTaxConfig] = useState<StationTaxConfig>(DEFAULT_TAX_CONFIG)
  const [apkMinutesDraft, setApkMinutesDraft] = useState<string>("3")
  const [syncingTimeout, setSyncingTimeout] = useState(false)
  const [appPolicy, setAppPolicy] = useState({
    enableFuelPos: true,
    enableLubesPos: true,
    enableGasesPos: true,
    enableCreditSales: true,
    enableCashDrops: true,
    enableRtt: true,
    requireMpesaLinkForMobileSale: true,
    epraPmsLossThresholdPct: 0.5,
    epraAgoLossThresholdPct: 0.3,
    waterIngressAlertMm: 20,
    receiptFooter: "Thank you for fueling with Alpha Energy",
  })
  const [securityStatus, setSecurityStatus] = useState<{
    explicitAuthSecretConfigured: boolean
    usingServiceRoleKey: boolean
    webhookSecretConfigured: boolean
  } | null>(null)
  const [appSettingsTableReady, setAppSettingsTableReady] = useState<boolean | null>(null)
  const [savingAppPolicy, setSavingAppPolicy] = useState(false)
  const [auditLogs, setAuditLogs] = useState<
    Array<{
      audit_log_id: number
      action: string
      entity_type: string
      entity_id?: string | null
      actor_username?: string | null
      actor_role?: string | null
      summary?: string | null
      source?: string | null
      created_at: string
    }>
  >([])
  const [auditTableReady, setAuditTableReady] = useState<boolean | null>(null)

  const refreshAuditTrail = async (schemaOverride?: string) => {
    const schema = schemaOverride || getActiveDbSchema()
    try {
      const res = await fetch(`/api/audit-logs?schema=${encodeURIComponent(schema)}&limit=20`, {
        cache: "no-store",
      })
      const json = await res.json().catch(() => null)
      if (json?.success) {
        setAuditTableReady(Boolean(json.tableReady))
        setAuditLogs(Array.isArray(json.logs) ? json.logs : [])
      }
    } catch {
      // Ignore transient load error
    }
  }

  useEffect(() => {
    const schema = getActiveDbSchema()
    const cachedTax = loadTaxConfig(schema)
    setTaxConfig(cachedTax)
    fetch(`/api/tax-settings?schema=${encodeURIComponent(schema)}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.config) {
          const synced = mapRemoteTaxRowToConfig(data.config as RemoteTaxSettingsRow, cachedTax)
          setTaxConfig(saveTaxConfig(synced, schema))
        }
      })
      .catch(() => {})
    fetch(`/api/app-settings?schema=${encodeURIComponent(schema)}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.success) {
          setAppSettingsTableReady(Boolean(data.tableReady))
          if (data.securityStatus) setSecurityStatus(data.securityStatus)
          if (data.settings) {
            const st = data.settings
            setAppPolicy({
              enableFuelPos: st.enable_fuel_pos ?? true,
              enableLubesPos: st.enable_lubes_pos ?? true,
              enableGasesPos: st.enable_gases_pos ?? true,
              enableCreditSales: st.enable_credit_sales ?? true,
              enableCashDrops: st.enable_cash_drops ?? true,
              enableRtt: st.enable_rtt ?? true,
              requireMpesaLinkForMobileSale: st.require_mpesa_link_for_mobile_sale ?? true,
              epraPmsLossThresholdPct: Number(st.epra_pms_loss_threshold_pct ?? 0.5),
              epraAgoLossThresholdPct: Number(st.epra_ago_loss_threshold_pct ?? 0.3),
              waterIngressAlertMm: Number(st.water_ingress_alert_mm ?? 20),
              receiptFooter: st.receipt_footer || "Thank you for fueling with Alpha Energy",
            })
            if (st.company_name) {
              setSettings((prev) => ({ ...prev, companyName: String(st.company_name) }))
            }
          }
        }
      })
      .catch(() => {})
    refreshAuditTrail(schema)
    const local = loadCreditorC2BSettings()
    setCreditorC2B(local)
    setApkMinutesDraft(String(Math.round((local.apkC2bVisibilitySeconds / 60) * 100) / 100))
    if (isSupabaseConfigured() && supabase) {
      supabase
        .from("stations")
        .select("last_sync_at")
        .eq("is_active", true)
        .then(({ data }) => {
          const liveSec = data ? extractApkVisibilityFromStations(data) : null
          if (liveSec !== null) {
            const synced = { ...local, apkC2bVisibilitySeconds: liveSec }
            setCreditorC2B(synced)
            setApkMinutesDraft(String(Math.round((liveSec / 60) * 100) / 100))
            saveCreditorC2BSettings(synced)
          }
        })
    }
  }, [])

  const [syncingTax, setSyncingTax] = useState(false)

  const syncTaxConfigToServer = async (cfg: StationTaxConfig, quiet = false) => {
    setSyncingTax(true)
    try {
      const res = await fetch("/api/tax-settings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-db-schema": activeSchema,
        },
        body: JSON.stringify({
          schema: activeSchema,
          station_id: 0,
          vat_rate_pct: cfg.vatRatePct,
          fuel_vat_rate_pct: cfg.fuelVatRatePct ?? null,
          lubes_vat_rate_pct: cfg.lubesVatRatePct ?? null,
          gases_vat_rate_pct: cfg.gasesVatRatePct ?? null,
          vat_enabled_fuel: cfg.vatEnabledFuel,
          vat_enabled_lubes: cfg.vatEnabledLubes,
          vat_enabled_gases: cfg.vatEnabledGases,
          kra_pin: cfg.kraPin,
          company_display_name: cfg.companyDisplayName,
          show_vat_breakdown_on_receipts: cfg.showVatBreakdownOnReceipts,
        }),
      })
      const json = await res.json().catch(() => null)
      if (!quiet) {
        if (json?.syncedToDb) {
          toast.success(
            `VAT ${cfg.vatRatePct}% Synced to DB & Mobile APKs`,
            "Live across Web Receipts, Invoices & all P58E Mobile Printers"
          )
        } else {
          toast.info(
            "Saved Locally Only",
            json?.message || "Run migrations/add_tax_settings_and_atomic_c2b.sql to sync tax config across Mobile APKs"
          )
        }
      }
    } catch {
      if (!quiet) {
        toast.warning("Saved Locally", "Could not sync tax settings to server DB right now")
      }
    } finally {
      setSyncingTax(false)
    }
  }

  const updateTaxConfig = (patch: Partial<StationTaxConfig>, quiet = false) => {
    let savedNext = taxConfig
    setTaxConfig((prev) => {
      savedNext = saveTaxConfig({ ...prev, ...patch }, activeSchema)
      return savedNext
    })
    if (!quiet) {
      toast.success(`VAT ${savedNext.vatRatePct}% Tax Config Updated`, "Click Save & Sync to APKs when finished editing")
    }
  }

  const updateCreditorC2B = (patch: Partial<CreditorC2BSettings>) => {
    setCreditorC2B((prev) => {
      const next = { ...prev, ...patch }
      saveCreditorC2BSettings(next)
      return next
    })
    toast.success("Creditor C2B Setting Saved", "Policy updated across Web C2B Center")
  }

  const applyApkVisibilityTimeout = async (rawSeconds: number) => {
    const clamped = clampApkVisibilitySeconds(rawSeconds)
    setApkMinutesDraft(String(Math.round((clamped / 60) * 100) / 100))
    setCreditorC2B((prev) => {
      const next = { ...prev, apkC2bVisibilitySeconds: clamped }
      saveCreditorC2BSettings(next)
      return next
    })
    if (!isSupabaseConfigured() || !supabase) {
      toast.success("Saved Locally", `Mobile APK window set to ${formatApkVisibilityWindow(clamped)}`)
      return
    }
    setSyncingTimeout(true)
    try {
      await syncApkVisibilityToSupabase(supabase, clamped)
      toast.success(
        "Mobile APK Timer Synced",
        `Unlinked C2B payments now hide in Mobile APK after ${formatApkVisibilityWindow(clamped)} (Web App still shows all)`
      )
    } catch {
      toast.error("Sync Failed", "Saved locally but could not push APK timer to Supabase stations")
    } finally {
      setSyncingTimeout(false)
    }
  }

  const handleSaveGeneral = async () => {
    saveCreditorC2BSettings(creditorC2B)
    toast.loading("Saving...")
    if (isSupabaseConfigured() && supabase) {
      try {
        await syncApkVisibilityToSupabase(supabase, creditorC2B.apkC2bVisibilitySeconds)
      } catch {
        // non-fatal
      }
    }
    toast.dismiss()
    toast.success("Saved!", "Preferences applied & synced")
  }

  const tabs: Array<{ id: SettingsTabId; label: string; sub: string; icon: React.ReactNode }> = [
    {
      id: "c2b",
      label: "M-Pesa C2B & STK",
      sub: "Separated C2B + STK keys & v2 URLs",
      icon: <Radio className="w-4 h-4" />,
    },
    {
      id: "database",
      label: "New Customer DB",
      sub: "Independent tables in same Supabase",
      icon: <Database className="w-4 h-4" />,
    },
    {
      id: "policy",
      label: "Creditor & APK Rules",
      sub: "APK hide timer & shift lockout",
      icon: <Timer className="w-4 h-4" />,
    },
    {
      id: "tax",
      label: `VAT & Tax (${taxConfig.vatRatePct}%)`,
      sub: "Fuel, Lubes & Gases VAT Incl.",
      icon: <Receipt className="w-4 h-4" />,
    },
    {
      id: "general",
      label: "Company & System",
      sub: "Organization & notifications",
      icon: <SettingsIcon className="w-4 h-4" />,
    },
  ]

  if (authStatus === "checking") {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="px-6 py-4 rounded-2xl bg-white border border-blue-200 shadow-sm text-xs font-bold text-[#0A224E]">
          Verifying Super Admin / Developer privileges...
        </div>
      </div>
    )
  }

  if (authStatus !== "allowed") {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-[24px] bg-white border-[1.5px] border-rose-200 shadow-lg p-6 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-black text-slate-900">Restricted Access · Super Admin Only</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            System Settings (Daraja API keys, Tenant Database isolation, VAT &amp; Policy controls) are strictly reserved for the{" "}
            <strong>Super Admin / Developer</strong> account only.
          </p>
          <button
            type="button"
            onClick={() => router.replace("/dashboard")}
            className="px-5 py-2.5 rounded-full bg-slate-900 text-white text-xs font-extrabold hover:bg-slate-800"
          >
            Return to Dashboard
          </button>
        </div>
      </div>
    )
  }

  return (
    <div
      className="min-h-screen -m-4 sm:-m-6 p-4 sm:p-6"
      style={{
        background: "linear-gradient(180deg, #FFFFFF 0%, #F3F8FF 52%, #EAF3FE 100%)",
      }}
    >
      <div className="space-y-4 max-w-6xl mx-auto">
        {/* 1. EXACT ALPHAPULS CANOPY HERO CARD MATCHING ENERGY APK */}
        <div className="relative rounded-[24px] bg-white border-[1.5px] border-[#93C5FD] shadow-[0_14px_36px_rgba(10,61,145,0.10)] overflow-hidden">
          <div className="relative z-10 px-4 sm:px-6 pt-4 pb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              {/* Circular Nozzle Crest matching APK */}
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
                    Alpha<span className="text-[#2563EB]">Plus</span> Settings
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[#86EFAC] bg-[#ECFDF5] text-[10.5px] font-extrabold text-[#15803D]">
                    <span className="w-2 h-2 rounded-full bg-[#22C55E] animate-pulse" />
                    ONLINE • SCHEMA: {activeSchema.toUpperCase()}
                  </span>
                </div>
                <p className="text-xs text-slate-600 font-medium">
                  Separated M-Pesa C2B &amp; STK Push credentials, independent customer schemas inside the same Supabase, and APK POS controls.
                </p>
              </div>
            </div>

            {/* Right Daytime Station Canopy Artwork matching APK top right */}
            <div className="flex items-center gap-3 shrink-0">
              {activeTab !== "c2b" && activeTab !== "database" && (
                <button
                  type="button"
                  onClick={handleSaveGeneral}
                  className="px-4 py-2 rounded-full bg-gradient-to-r from-[#042254] via-[#0B46A2] to-[#042254] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-md hover:opacity-95"
                >
                  <Save className="w-3.5 h-3.5" /> Sync Preferences
                </button>
              )}
              <img
                src="/images/alphaplus-canopy.png"
                alt="AlphaPlus Station Canopy"
                className="hidden sm:block h-20 w-auto object-contain rounded-xl drop-shadow-sm"
              />
            </div>
          </div>

          <div className="px-4 sm:px-6 pb-5">
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-2">
              {tabs.map((tab) => {
                const active = activeTab === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => switchTab(tab.id)}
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
                      {tab.icon}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-black truncate">{tab.label}</p>
                      <p className={`text-[10px] truncate ${active ? "text-sky-200" : "text-slate-500"}`}>
                        {tab.sub}
                      </p>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="absolute inset-x-0 bottom-0">
            <AlphaPlusWaveSvg heightClass="h-3.5" gradId="settingsHeroBottomWave" />
          </div>
        </div>

        {/* TAB 1: Separated M-Pesa C2B & STK Push Credentials */}
        {activeTab === "c2b" && <C2BDarajaSettingsTab />}

        {/* TAB 2: Independent New Customer Schema Provisioner (Same Supabase) */}
        {activeTab === "database" && <TenantDatabaseTab />}

        {/* TAB 3: Creditor Protection, Mobile APK Visibility Timer & Shift Close Lockout */}
        {activeTab === "policy" && (
          <div className="space-y-4">
            <ApkWaveCard
              icon={<Landmark className="w-4 h-4" />}
              title="Creditor M-Pesa C2B Protection"
              description="Control how payments from saved credit customers behave on Web vs Mobile POS"
              gradId="policyCreditorWave"
            >
              <div className="space-y-2.5">
                <div className="p-3 bg-amber-50 rounded-2xl border border-amber-200 text-xs text-amber-900 font-semibold">
                  When a saved credit customer pays via M-Pesa Till, they are hidden from Pump Attendants&apos; unlinked mobile queue so attendants cannot mistakenly link creditor settlements to pump fuel sales.
                </div>
                <ApkToggle
                  label="Hide Saved Creditor C2B Payments from Mobile Attendants (Web Queue Only)"
                  checked={creditorC2B.hideCreditorC2bFromAttendants}
                  onChange={(val) => updateCreditorC2B({ hideCreditorC2bFromAttendants: val })}
                />
                <ApkToggle
                  label="Auto-Link & Settle Matched Creditor C2B Payments in Web App"
                  checked={creditorC2B.autoLinkCreditorC2b}
                  onChange={(val) => updateCreditorC2B({ autoLinkCreditorC2b: val })}
                />
              </div>
            </ApkWaveCard>

            <ApkWaveCard
              icon={<Timer className="w-4 h-4" />}
              title="Mobile APK Queue Timer & Shift Lockout"
              description="Specify minutes unlinked M-Pesa C2B payments stay in Mobile APK before hiding, and block off-shift Android alerts"
              gradId="policyTimerWave"
            >
              <div className="space-y-3">
                <div className="p-3.5 bg-[#F8FBFF] rounded-2xl border border-[#BFDBFE] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs sm:text-sm font-black text-[#0A224E]">
                        Mobile APK Unlinked Transaction Display Time
                      </p>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        Transactions older than your configured minutes are{" "}
                        <strong>hidden completely in the Mobile APK only</strong> (Web App always shows all).
                      </p>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-[#0A224E] text-white text-xs font-extrabold">
                      Active: {formatApkVisibilityWindow(creditorC2B.apkC2bVisibilitySeconds)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { sec: 60, label: "1 min" },
                      { sec: 120, label: "2 mins" },
                      { sec: 180, label: "3 mins" },
                      { sec: 300, label: "5 mins" },
                      { sec: 600, label: "10 mins" },
                      { sec: 900, label: "15 mins" },
                      { sec: 1800, label: "30 mins" },
                      { sec: 3600, label: "60 mins" },
                    ].map((preset) => (
                      <button
                        key={preset.sec}
                        type="button"
                        disabled={syncingTimeout}
                        onClick={() => applyApkVisibilityTimeout(preset.sec)}
                        className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
                          creditorC2B.apkC2bVisibilitySeconds === preset.sec
                            ? "bg-[#1D4ED8] text-white border-[#1D4ED8] shadow-sm"
                            : "bg-white text-[#0A224E] border-[#BFDBFE] hover:border-[#2563EB]"
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <label className="text-xs font-bold text-[#0A224E]">
                      Specify Minutes (max {MAX_APK_C2B_VISIBILITY_MINUTES} mins):
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min={Math.round((MIN_APK_C2B_VISIBILITY_SECONDS / 60) * 100) / 100}
                      max={MAX_APK_C2B_VISIBILITY_MINUTES}
                      value={apkMinutesDraft}
                      onChange={(e) => setApkMinutesDraft(e.target.value)}
                      className="w-20 px-2.5 py-1.5 rounded-xl border border-[#BFDBFE] bg-white text-xs font-mono font-bold text-[#0A224E]"
                    />
                    <span className="text-xs font-semibold text-slate-500">mins</span>
                    <button
                      type="button"
                      disabled={syncingTimeout}
                      onClick={() => {
                        const mins = parseFloat(apkMinutesDraft)
                        if (!Number.isFinite(mins) || mins <= 0) {
                          toast.error("Invalid Minutes", "Enter a positive number of minutes")
                          return
                        }
                        applyApkVisibilityTimeout(Math.round(mins * 60))
                      }}
                      className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#042254] to-[#0F56C2] text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                    >
                      <Save className="w-3.5 h-3.5" /> {syncingTimeout ? "Syncing..." : "Sync to APKs"}
                    </button>
                  </div>
                </div>

                <ApkToggle
                  label="Lock Pump Attendant & Block Android Pop-Up Notifications When Shift Closes"
                  checked={creditorC2B.autoLockAttendantOnShiftClose}
                  onChange={(val) => updateCreditorC2B({ autoLockAttendantOnShiftClose: val })}
                />
                <p className="text-[11px] text-slate-500 px-1 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                  Closing an attendant&apos;s active shift automatically locks POS access until their next shift is started from the office.
                </p>
              </div>
            </ApkWaveCard>
          </div>
        )}

        {/* TAB 4: VAT Inclusive Tax Configuration */}
        {activeTab === "tax" && (
          <div className="space-y-4">
            <ApkWaveCard
              icon={<Receipt className="w-4 h-4" />}
              title={`Station VAT (${taxConfig.vatRatePct}% Inclusive) Configuration`}
              description={`Check categories subject to VAT ${taxConfig.vatRatePct}% inclusive — reflected live across Thermal Receipts, A5 Invoices, Fuel Sales, Lubes & Gases`}
              gradId="taxVatConfigWave"
            >
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-[#F8FBFF] border border-[#BFDBFE]">
                  <div>
                    <p className="text-xs font-black text-[#0A224E]">
                      Tax Formula: <span className="font-mono text-[#1D4ED8]">Net Base = Gross ÷ (1 + {taxConfig.vatRatePct}/100)</span>
                    </p>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Example KES 1,080.00 sale → Excl. Base{" "}
                      <strong>KES {computeInclusiveVat(1080, true, taxConfig.vatRatePct).netAmount.toFixed(2)}</strong> +{" "}
                      VAT ({taxConfig.vatRatePct}%){" "}
                      <strong>KES {computeInclusiveVat(1080, true, taxConfig.vatRatePct).vatAmount.toFixed(2)}</strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateTaxConfig({
                          vatEnabledFuel: true,
                          vatEnabledLubes: true,
                          vatEnabledGases: true,
                        })
                      }
                      className="px-3 py-1.5 rounded-full bg-[#1D4ED8] text-white text-[11px] font-bold hover:opacity-95"
                    >
                      Check All (100% Taxable)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateTaxConfig({
                          vatEnabledFuel: false,
                          vatEnabledLubes: false,
                          vatEnabledGases: false,
                        })
                      }
                      className="px-3 py-1.5 rounded-full bg-white border border-slate-200 text-slate-600 text-[11px] font-bold hover:bg-slate-50"
                    >
                      Uncheck All
                    </button>
                  </div>
                </div>

                {/* Category Checkboxes: Fuel, Lubes, Gases */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {[
                    {
                      key: "vatEnabledFuel" as const,
                      checked: taxConfig.vatEnabledFuel,
                      title: "Fuel (PMS, AGO, DPK)",
                      desc: `Applies ${taxConfig.vatRatePct}% VAT inclusive on all Pump Forecourt sales, C2B links, Credit dispatches & Fuel receipts.`,
                    },
                    {
                      key: "vatEnabledLubes" as const,
                      checked: taxConfig.vatEnabledLubes,
                      title: "Lubricants (Engine Oil, Coolant)",
                      desc: `Applies ${taxConfig.vatRatePct}% VAT inclusive on all Lubricant counter sales & printed lubricant receipts.`,
                    },
                    {
                      key: "vatEnabledGases" as const,
                      checked: taxConfig.vatEnabledGases,
                      title: "LPG Gases (Cylinders & Refills)",
                      desc: `Applies ${taxConfig.vatRatePct}% VAT inclusive on 6kg / 13kg / 50kg LPG gas sales & printed gas receipts.`,
                    },
                  ].map((item) => (
                    <label
                      key={item.key}
                      className={`p-3.5 rounded-2xl border-[1.5px] cursor-pointer transition flex items-start gap-3 ${
                        item.checked
                          ? "bg-[#EFF6FF] border-[#2563EB] shadow-sm"
                          : "bg-white border-slate-200 hover:border-[#93C5FD]"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={item.checked}
                        onChange={(e) => updateTaxConfig({ [item.key]: e.target.checked })}
                        className="mt-0.5 w-4 h-4 accent-[#1D4ED8] rounded cursor-pointer shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs sm:text-[13px] font-black text-[#0A224E]">{item.title}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[9.5px] font-extrabold ${
                              item.checked
                                ? "bg-[#15803D] text-white"
                                : "bg-slate-200 text-slate-600"
                            }`}
                          >
                            {item.checked ? `${taxConfig.vatRatePct}% INCL ON` : "EXEMPT"}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">{item.desc}</p>
                      </div>
                    </label>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-bold text-[#0A224E]">
                        Standard VAT Rate (%)
                      </label>
                      <div className="flex items-center gap-1">
                        {[8, 16].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => updateTaxConfig({ vatRatePct: preset })}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black transition ${
                              taxConfig.vatRatePct === preset
                                ? "bg-[#1D4ED8] text-white"
                                : "bg-slate-100 text-slate-600 hover:bg-blue-100"
                            }`}
                          >
                            {preset}%
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="50"
                      value={taxConfig.vatRatePct}
                      onChange={(e) =>
                        updateTaxConfig({ vatRatePct: parseFloat(e.target.value) || 0 }, true)
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] font-mono text-xs font-black text-[#0A224E]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#0A224E] mb-1">
                      Company KRA VAT PIN (Printed on Receipts)
                    </label>
                    <input
                      type="text"
                      value={taxConfig.kraPin}
                      onChange={(e) =>
                        updateTaxConfig({ kraPin: e.target.value.toUpperCase() }, true)
                      }
                      placeholder="e.g. P051234567X"
                      className="w-full px-3 py-2 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] font-mono text-xs font-bold uppercase text-[#0A224E]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#0A224E] mb-1">
                      Receipt Company Header Name
                    </label>
                    <input
                      type="text"
                      value={taxConfig.companyDisplayName}
                      onChange={(e) =>
                        updateTaxConfig({ companyDisplayName: e.target.value }, true)
                      }
                      placeholder="ALPHA ENERGY PETROLEUM GROUP"
                      className="w-full px-3 py-2 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-bold text-[#0A224E]"
                    />
                  </div>
                </div>

                {/* Optional Per-Category VAT Rate Overrides (for Combined Sales e.g. 8% Fuel + 16% Lubes/LPG) */}
                <div className="p-3 rounded-2xl bg-[#F8FBFF] border border-[#BFDBFE]/80 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-black text-[#0A224E]">
                      Per-Category VAT Rates (Optional — blank uses Standard {taxConfig.vatRatePct}%)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateTaxConfig({
                          fuelVatRatePct: null,
                          lubesVatRatePct: null,
                          gasesVatRatePct: null,
                        })
                      }
                      className="text-[10.5px] font-bold text-[#1D4ED8] hover:underline"
                    >
                      Reset to {taxConfig.vatRatePct}% Uniform
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {[
                      { key: "fuelVatRatePct" as const, label: "Fuel Rate (%)" },
                      { key: "lubesVatRatePct" as const, label: "Lubricants Rate (%)" },
                      { key: "gasesVatRatePct" as const, label: "LPG Gases Rate (%)" },
                    ].map((cat) => (
                      <div key={cat.key}>
                        <label className="block text-[10px] font-bold text-slate-600 mb-1">
                          {cat.label}
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max="50"
                          value={taxConfig[cat.key] ?? ""}
                          placeholder={`Default (${taxConfig.vatRatePct}%)`}
                          onChange={(e) => {
                            const raw = e.target.value.trim()
                            updateTaxConfig(
                              {
                                [cat.key]:
                                  raw === "" ? null : Math.max(0, Math.min(50, parseFloat(raw) || 0)),
                              },
                              true
                            )
                          }}
                          className="w-full px-3 py-1.5 rounded-xl border border-[#BFDBFE] bg-white font-mono text-xs font-bold text-[#0A224E]"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <ApkToggle
                  label={`Display Taxable Amount + ${taxConfig.vatRatePct}% VAT Breakdown Lines on All Thermal Receipts & A5 Invoices`}
                  checked={taxConfig.showVatBreakdownOnReceipts}
                  onChange={(val) => updateTaxConfig({ showVatBreakdownOnReceipts: val })}
                />

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={syncingTax}
                    onClick={() => {
                      const saved = saveTaxConfig(taxConfig, activeSchema)
                      setTaxConfig(saved)
                      syncTaxConfigToServer(saved, false)
                    }}
                    className="px-4 py-2 rounded-full bg-gradient-to-r from-[#042254] via-[#0B46A2] to-[#042254] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm hover:opacity-95 disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5" />{" "}
                    {syncingTax ? "Syncing to APKs..." : `Save & Sync Tax Settings (${taxConfig.vatRatePct}% VAT)`}
                  </button>
                </div>
              </div>
            </ApkWaveCard>
          </div>
        )}

        {/* TAB 5: Company & System */}
        {activeTab === "general" && (
          <div className="space-y-4">
            <ApkWaveCard
              icon={<Building2 className="w-4 h-4" />}
              title="Organization Profile"
              description="Company header & support contact"
              gradId="generalCompanyWave"
            >
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-bold text-[#0A224E] mb-1">Company Name</label>
                  <input
                    type="text"
                    value={settings.companyName}
                    onChange={(e) => setSettings({ ...settings, companyName: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-bold text-[#0A224E]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#0A224E] mb-1">Email</label>
                  <input
                    type="email"
                    value={settings.companyEmail}
                    onChange={(e) => setSettings({ ...settings, companyEmail: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-semibold text-[#0A224E]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#0A224E] mb-1">Support Phone</label>
                  <input
                    type="tel"
                    value={settings.companyPhone}
                    onChange={(e) => setSettings({ ...settings, companyPhone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-mono font-bold text-[#0A224E]"
                  />
                </div>
              </div>
            </ApkWaveCard>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <ApkWaveCard
                icon={<Bell className="w-4 h-4" />}
                title="Alerts & Notifications"
                description="Live operations notifications"
                gradId="generalAlertsWave"
              >
                <div className="space-y-2">
                  <ApkToggle
                    label="Email Notifications"
                    checked={settings.emailNotifications}
                    onChange={(val) => setSettings({ ...settings, emailNotifications: val })}
                  />
                  <ApkToggle
                    label="SMS Notifications"
                    checked={settings.smsNotifications}
                    onChange={(val) => setSettings({ ...settings, smsNotifications: val })}
                  />
                  <ApkToggle
                    label="Push Notifications"
                    checked={settings.pushNotifications}
                    onChange={(val) => setSettings({ ...settings, pushNotifications: val })}
                  />
                  <ApkToggle
                    label="Shift Reminders & Low Stock Alerts"
                    checked={settings.lowStockAlerts}
                    onChange={(val) => setSettings({ ...settings, lowStockAlerts: val })}
                  />
                </div>
              </ApkWaveCard>

              <ApkWaveCard
                icon={<Shield className="w-4 h-4" />}
                title="System & Data Safety"
                description="Backups and system diagnostics"
                gradId="generalSysWave"
              >
                <div className="space-y-2">
                  <ApkToggle
                    label="Automatic Cloud Backups"
                    checked={settings.autoBackup}
                    onChange={(val) => setSettings({ ...settings, autoBackup: val })}
                  />
                  <ApkToggle
                    label="Maintenance Mode"
                    checked={settings.maintenanceMode}
                    onChange={(val) => setSettings({ ...settings, maintenanceMode: val })}
                  />
                  <ApkToggle
                    label="Verbose Debug Logging"
                    checked={settings.debugMode}
                    onChange={(val) => setSettings({ ...settings, debugMode: val })}
                  />
                  <div className="p-2.5 rounded-2xl bg-[#ECFDF5] border border-[#86EFAC] text-[11px] font-bold text-[#15803D] flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    Active Schema Isolation: {activeSchema} (Modpj Supabase Ready)
                  </div>
                </div>
              </ApkWaveCard>
            </div>

            {/* Centralized DB App Settings + EPRA Wet-Stock Thresholds */}
            <ApkWaveCard
              icon={<Database className="w-4 h-4" />}
              title="Centralized POS Modules & EPRA Thresholds (Synced Web + Android APK)"
              description="Persists feature toggles, PMS 0.5% / AGO 0.3% EPRA dip loss tolerances, and water-ingress alerts to Supabase"
              gradId="generalAppSyncWave"
            >
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  <ApkToggle
                    label="Enable Fuel Forecourt POS"
                    checked={appPolicy.enableFuelPos}
                    onChange={(val) => setAppPolicy((p) => ({ ...p, enableFuelPos: val }))}
                  />
                  <ApkToggle
                    label="Enable Lubricants Catalog POS"
                    checked={appPolicy.enableLubesPos}
                    onChange={(val) => setAppPolicy((p) => ({ ...p, enableLubesPos: val }))}
                  />
                  <ApkToggle
                    label="Enable LPG Gases POS"
                    checked={appPolicy.enableGasesPos}
                    onChange={(val) => setAppPolicy((p) => ({ ...p, enableGasesPos: val }))}
                  />
                  <ApkToggle
                    label="Allow Corporate Credit Sales"
                    checked={appPolicy.enableCreditSales}
                    onChange={(val) => setAppPolicy((p) => ({ ...p, enableCreditSales: val }))}
                  />
                  <ApkToggle
                    label="Allow Attendant Office Cash Drops"
                    checked={appPolicy.enableCashDrops}
                    onChange={(val) => setAppPolicy((p) => ({ ...p, enableCashDrops: val }))}
                  />
                  <ApkToggle
                    label="Allow Return Fuel (RTT) Logs"
                    checked={appPolicy.enableRtt}
                    onChange={(val) => setAppPolicy((p) => ({ ...p, enableRtt: val }))}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-1">
                  <div>
                    <label className="block text-[11px] font-bold text-[#0A224E] mb-1">
                      EPRA PMS (Petrol) Loss Limit %
                    </label>
                    <input
                      type="number"
                      step="0.05"
                      min="0.05"
                      max="5"
                      value={appPolicy.epraPmsLossThresholdPct}
                      onChange={(e) =>
                        setAppPolicy((p) => ({
                          ...p,
                          epraPmsLossThresholdPct: Math.max(0.05, Number(e.target.value) || 0.5),
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-mono font-bold text-[#0A224E]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#0A224E] mb-1">
                      EPRA AGO (Diesel) Loss Limit %
                    </label>
                    <input
                      type="number"
                      step="0.05"
                      min="0.05"
                      max="5"
                      value={appPolicy.epraAgoLossThresholdPct}
                      onChange={(e) =>
                        setAppPolicy((p) => ({
                          ...p,
                          epraAgoLossThresholdPct: Math.max(0.05, Number(e.target.value) || 0.3),
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-mono font-bold text-[#0A224E]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#0A224E] mb-1">
                      Water Cut Alert Threshold (mm)
                    </label>
                    <input
                      type="number"
                      step="1"
                      min="1"
                      max="200"
                      value={appPolicy.waterIngressAlertMm}
                      onChange={(e) =>
                        setAppPolicy((p) => ({
                          ...p,
                          waterIngressAlertMm: Math.max(1, Number(e.target.value) || 20),
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-mono font-bold text-[#0A224E]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#0A224E] mb-1">
                      Receipt Footer Note
                    </label>
                    <input
                      type="text"
                      value={appPolicy.receiptFooter}
                      onChange={(e) => setAppPolicy((p) => ({ ...p, receiptFooter: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-semibold text-[#0A224E]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-bold">
                    <span
                      className={`px-2.5 py-1 rounded-full border ${
                        securityStatus?.explicitAuthSecretConfigured
                          ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                          : "bg-amber-50 border-amber-200 text-amber-800"
                      }`}
                    >
                      {securityStatus?.explicitAuthSecretConfigured
                        ? "HMAC AUTH_SESSION_SECRET Active"
                        : "Set AUTH_SESSION_SECRET in Vercel Env"}
                    </span>
                    <span
                      className={`px-2.5 py-1 rounded-full border ${
                        securityStatus?.usingServiceRoleKey
                          ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                          : "bg-amber-50 border-amber-200 text-amber-800"
                      }`}
                    >
                      {securityStatus?.usingServiceRoleKey
                        ? "SUPABASE_SERVICE_ROLE_KEY Active"
                        : "Set SUPABASE_SERVICE_ROLE_KEY for Server Writes"}
                    </span>
                    <span
                      className={`px-2.5 py-1 rounded-full border ${
                        appSettingsTableReady
                          ? "bg-blue-50 border-blue-200 text-blue-700"
                          : "bg-slate-100 border-slate-200 text-slate-600"
                      }`}
                    >
                      {appSettingsTableReady ? "app_settings Table Ready" : "Pending SQL Migration"}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={savingAppPolicy}
                    onClick={async () => {
                      setSavingAppPolicy(true)
                      try {
                        const res = await fetch("/api/app-settings", {
                          method: "POST",
                          headers: {
                            "Content-Type": "application/json",
                            "x-db-schema": activeSchema,
                          },
                          body: JSON.stringify({
                            schema: activeSchema,
                            station_id: 0,
                            company_name: settings.companyName,
                            enable_fuel_pos: appPolicy.enableFuelPos,
                            enable_lubes_pos: appPolicy.enableLubesPos,
                            enable_gases_pos: appPolicy.enableGasesPos,
                            enable_credit_sales: appPolicy.enableCreditSales,
                            enable_cash_drops: appPolicy.enableCashDrops,
                            enable_rtt: appPolicy.enableRtt,
                            require_mpesa_link_for_mobile_sale:
                              appPolicy.requireMpesaLinkForMobileSale,
                            epra_pms_loss_threshold_pct: appPolicy.epraPmsLossThresholdPct,
                            epra_ago_loss_threshold_pct: appPolicy.epraAgoLossThresholdPct,
                            water_ingress_alert_mm: appPolicy.waterIngressAlertMm,
                            receipt_footer: appPolicy.receiptFooter,
                          }),
                        })
                        const json = await res.json().catch(() => null)
                        if (!res.ok || !json?.success) {
                          toast.error("Save Failed", json?.error || "Could not save app settings")
                        } else if (json.syncedToDb) {
                          toast.success(
                            "App & EPRA Settings Synced",
                            "Stored in Supabase & logged to Audit Trail"
                          )
                          refreshAuditTrail(activeSchema)
                        } else {
                          toast.info("Migration Required", json.message || "Run enterprise SQL first")
                        }
                      } finally {
                        setSavingAppPolicy(false)
                      }
                    }}
                    className="px-4 py-2 rounded-full bg-gradient-to-r from-[#042254] via-[#0B46A2] to-[#042254] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm hover:opacity-95 disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5" />{" "}
                    {savingAppPolicy ? "Syncing..." : "Save & Sync App Settings"}
                  </button>
                </div>
              </div>
            </ApkWaveCard>

            {/* Immutable Audit Trail (`audit_logs`) */}
            <ApkWaveCard
              icon={<Shield className="w-4 h-4" />}
              title="Immutable Security & Operations Audit Trail (`audit_logs`)"
              description="Tracks every price change, tax update, tank dip, bank statement match, and lock toggle"
              gradId="generalAuditTrailWave"
            >
              {auditTableReady === false ? (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
                  Run <code>migrations/enterprise_ultra_sync_and_security.sql</code> in Supabase SQL Editor to activate immutable <code>audit_logs</code>.
                </div>
              ) : auditLogs.length === 0 ? (
                <div className="text-xs text-slate-500 py-3">
                  No audit events recorded yet for schema <b>{activeSchema}</b>.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 text-[10.5px] uppercase tracking-wider">
                        <th className="px-3 py-2 text-left">Time</th>
                        <th className="px-3 py-2 text-left">Action</th>
                        <th className="px-3 py-2 text-left">Entity</th>
                        <th className="px-3 py-2 text-left">Actor</th>
                        <th className="px-3 py-2 text-left">Summary</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {auditLogs.map((log) => (
                        <tr key={log.audit_log_id} className="hover:bg-blue-50/40">
                          <td className="px-3 py-2 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                            {new Date(log.created_at).toLocaleString()}
                          </td>
                          <td className="px-3 py-2 font-extrabold text-blue-700 whitespace-nowrap">
                            {log.action}
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                            {log.entity_type}
                            {log.entity_id ? ` #${log.entity_id}` : ""}
                          </td>
                          <td className="px-3 py-2 font-semibold text-slate-800 whitespace-nowrap">
                            {log.actor_username || "system"}
                            {log.actor_role ? (
                              <span className="ml-1 text-[10px] text-slate-400">({log.actor_role})</span>
                            ) : null}
                          </td>
                          <td className="px-3 py-2 text-slate-700">{log.summary || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </ApkWaveCard>
          </div>
        )}
      </div>
    </div>
  )
}

export default function SettingsPage() {
  return (
    <DashboardLayout>
      <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading AlphaPlus Settings...</div>}>
        <SettingsContent />
      </Suspense>
    </DashboardLayout>
  )
}
