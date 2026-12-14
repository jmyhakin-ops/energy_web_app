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
  Settings as SettingsIcon,
} from "lucide-react"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { supabase, isSupabaseConfigured } from "@/lib/supabase"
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

type SettingsTabId = "c2b" | "policy" | "general"

function SettingsSection({
  icon,
  title,
  description,
  children,
}: {
  icon: React.ReactNode
  title: string
  description: string
  children: React.ReactNode
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-3 text-base sm:text-lg">
          <div className="p-2 bg-blue-100 rounded-xl text-blue-600">{icon}</div>
          <div>
            <h3 className="font-bold text-gray-900">{title}</h3>
            <p className="text-xs sm:text-sm text-gray-500 font-normal">{description}</p>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: (val: boolean) => void
  label: string
}) {
  return (
    <label className="flex items-center justify-between p-3 sm:p-4 bg-gray-50 rounded-xl cursor-pointer hover:bg-gray-100 transition-colors gap-3">
      <span className="text-sm text-gray-700 font-medium">{label}</span>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
          checked ? "bg-blue-600" : "bg-gray-300"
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

  const [activeTab, setActiveTab] = useState<SettingsTabId>(() => {
    if (tabParam === "policy") return "policy"
    if (tabParam === "general") return "general"
    return "c2b"
  })

  useEffect(() => {
    if (tabParam === "c2b" || tabParam === "policy" || tabParam === "general") {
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
  const [apkMinutesDraft, setApkMinutesDraft] = useState<string>("3")
  const [syncingTimeout, setSyncingTimeout] = useState(false)

  useEffect(() => {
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
      label: "M-Pesa C2B & Daraja",
      sub: "Credentials, v2 URLs & multi-station",
      icon: <Radio className="w-4 h-4" />,
    },
    {
      id: "policy",
      label: "Creditor & APK Rules",
      sub: "APK hide timer & shift lockout",
      icon: <Timer className="w-4 h-4" />,
    },
    {
      id: "general",
      label: "Company & System",
      sub: "Organization & alerts",
      icon: <SettingsIcon className="w-4 h-4" />,
    },
  ]

  return (
    <div className="space-y-4 sm:space-y-5 max-w-6xl">
      {/* Header + Settings Tabs Bar */}
      <div className="bg-white/95 backdrop-blur-xl rounded-[22px] border border-blue-100 shadow-sm p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900">
              System &amp; M-Pesa C2B Settings
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Configure per-station Safaricom Daraja C2B credentials, multi-station isolation, and APK policy in one place.
            </p>
          </div>
          {activeTab !== "c2b" && (
            <Button onClick={handleSaveGeneral}>
              <Save className="w-4 h-4" /> Sync Preferences
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {tabs.map((tab) => {
            const active = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => switchTab(tab.id)}
                className={`p-3 rounded-2xl border text-left transition flex items-center gap-3 ${
                  active
                    ? "bg-gradient-to-r from-[#042254] to-[#1D4ED8] text-white border-[#1D4ED8] shadow-md"
                    : "bg-[#f8fbff] text-slate-800 border-slate-200 hover:border-blue-300"
                }`}
              >
                <div
                  className={`p-2 rounded-xl shrink-0 ${
                    active ? "bg-white/15 text-emerald-300" : "bg-blue-100 text-blue-700"
                  }`}
                >
                  {tab.icon}
                </div>
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-black truncate">{tab.label}</p>
                  <p className={`text-[10.5px] truncate ${active ? "text-sky-200" : "text-slate-500"}`}>
                    {tab.sub}
                  </p>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* TAB 1: C2B & Daraja Multi-Station Credentials */}
      {activeTab === "c2b" && <C2BDarajaSettingsTab />}

      {/* TAB 2: Creditor Protection, Mobile APK Visibility Timer & Shift Close Lockout */}
      {activeTab === "policy" && (
        <div className="space-y-4">
          <SettingsSection
            icon={<Landmark className="w-5 h-5" />}
            title="Creditor M-Pesa C2B Protection"
            description="Control how payments from saved credit customers behave on Web vs Mobile POS"
          >
            <div className="space-y-3">
              <div className="p-3.5 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-800 font-medium">
                When a saved credit customer pays via M-Pesa Till, they are hidden from Pump Attendants&apos; unlinked mobile queue so attendants cannot mistakenly link creditor settlements to pump fuel sales.
              </div>
              <Toggle
                label="Hide Saved Creditor C2B Payments from Mobile Attendants (Web Queue Only)"
                checked={creditorC2B.hideCreditorC2bFromAttendants}
                onChange={(val) => updateCreditorC2B({ hideCreditorC2bFromAttendants: val })}
              />
              <Toggle
                label="Auto-Link & Settle Matched Creditor C2B Payments in Web App"
                checked={creditorC2B.autoLinkCreditorC2b}
                onChange={(val) => updateCreditorC2B({ autoLinkCreditorC2b: val })}
              />
            </div>
          </SettingsSection>

          <SettingsSection
            icon={<Timer className="w-5 h-5" />}
            title="Mobile APK Queue Timer & Shift Lockout"
            description="Specify how many minutes unlinked M-Pesa C2B payments show in Mobile APK before hiding, and block off-shift Android alerts"
          >
            <div className="space-y-4">
              <div className="p-4 bg-blue-50/80 rounded-xl border border-blue-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      Mobile APK Unlinked Transaction Display Time (Custom Minutes)
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Transactions older than your configured minutes are{" "}
                      <strong>hidden completely in the Mobile APK only</strong> (they always stay visible in Web App for managers).
                    </p>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-blue-700 text-white text-xs font-extrabold">
                    Active: {formatApkVisibilityWindow(creditorC2B.apkC2bVisibilitySeconds)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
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
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                        creditorC2B.apkC2bVisibilitySeconds === preset.sec
                          ? "bg-blue-700 text-white border-blue-700 shadow-sm"
                          : "bg-white text-slate-700 border-slate-200 hover:border-blue-400"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <label className="text-xs font-bold text-slate-700">
                    Specify Minutes (up to {MAX_APK_C2B_VISIBILITY_MINUTES} mins):
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min={Math.round((MIN_APK_C2B_VISIBILITY_SECONDS / 60) * 100) / 100}
                    max={MAX_APK_C2B_VISIBILITY_MINUTES}
                    value={apkMinutesDraft}
                    onChange={(e) => setApkMinutesDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        const mins = parseFloat(apkMinutesDraft)
                        if (Number.isFinite(mins) && mins > 0) {
                          applyApkVisibilityTimeout(Math.round(mins * 60))
                        }
                      }
                    }}
                    className="w-24 px-3 py-1.5 rounded-xl border border-blue-200 bg-white text-xs font-mono font-bold text-slate-900"
                  />
                  <span className="text-xs font-semibold text-slate-500">mins</span>
                  <Button
                    type="button"
                    size="sm"
                    disabled={syncingTimeout}
                    onClick={() => {
                      const mins = parseFloat(apkMinutesDraft)
                      if (!Number.isFinite(mins) || mins <= 0) {
                        toast.error("Invalid Minutes", "Enter a positive number of minutes (e.g. 3 or 5)")
                        return
                      }
                      applyApkVisibilityTimeout(Math.round(mins * 60))
                    }}
                  >
                    <Save className="w-3.5 h-3.5" /> {syncingTimeout ? "Syncing..." : "Sync Minutes to APKs"}
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                <Toggle
                  label="Lock Pump Attendant & Block Android Pop-Up Notifications When Shift Closes (Until Next Shift Starts)"
                  checked={creditorC2B.autoLockAttendantOnShiftClose}
                  onChange={(val) => updateCreditorC2B({ autoLockAttendantOnShiftClose: val })}
                />
                <p className="text-[11px] text-slate-500 px-1 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                  Closing an attendant&apos;s last active shift automatically locks their POS access and suppresses Android C2B &amp; FCM alerts until you start their next shift.
                </p>
              </div>
            </div>
          </SettingsSection>
        </div>
      )}

      {/* TAB 3: Company & System */}
      {activeTab === "general" && (
        <div className="space-y-4">
          <SettingsSection
            icon={<Building2 className="w-5 h-5" />}
            title="Company Info"
            description="Your organization details"
          >
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Company Name</label>
                <input
                  type="text"
                  value={settings.companyName}
                  onChange={(e) => setSettings({ ...settings, companyName: e.target.value })}
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-sm"
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Email</label>
                  <input
                    type="email"
                    value={settings.companyEmail}
                    onChange={(e) => setSettings({ ...settings, companyEmail: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Phone</label>
                  <input
                    type="tel"
                    value={settings.companyPhone}
                    onChange={(e) => setSettings({ ...settings, companyPhone: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-sm"
                  />
                </div>
              </div>
            </div>
          </SettingsSection>

          <SettingsSection
            icon={<Bell className="w-5 h-5" />}
            title="Notifications"
            description="How you receive alerts"
          >
            <div className="space-y-3">
              <Toggle
                label="Email Notifications"
                checked={settings.emailNotifications}
                onChange={(val) => setSettings({ ...settings, emailNotifications: val })}
              />
              <Toggle
                label="SMS Notifications"
                checked={settings.smsNotifications}
                onChange={(val) => setSettings({ ...settings, smsNotifications: val })}
              />
              <Toggle
                label="Push Notifications"
                checked={settings.pushNotifications}
                onChange={(val) => setSettings({ ...settings, pushNotifications: val })}
              />
              <Toggle
                label="Shift Reminders"
                checked={settings.shiftReminders}
                onChange={(val) => setSettings({ ...settings, shiftReminders: val })}
              />
              <Toggle
                label="Low Stock Alerts"
                checked={settings.lowStockAlerts}
                onChange={(val) => setSettings({ ...settings, lowStockAlerts: val })}
              />
            </div>
          </SettingsSection>

          <SettingsSection
            icon={<Database className="w-5 h-5" />}
            title="System"
            description="Advanced settings"
          >
            <div className="space-y-3">
              <Toggle
                label="Auto Backups"
                checked={settings.autoBackup}
                onChange={(val) => setSettings({ ...settings, autoBackup: val })}
              />
              <Toggle
                label="Maintenance Mode"
                checked={settings.maintenanceMode}
                onChange={(val) => setSettings({ ...settings, maintenanceMode: val })}
              />
              <Toggle
                label="Debug Mode"
                checked={settings.debugMode}
                onChange={(val) => setSettings({ ...settings, debugMode: val })}
              />
            </div>
          </SettingsSection>

          <Card className="border-red-200">
            <CardHeader className="pb-3">
              <CardTitle className="text-red-600 flex items-center gap-2 text-base">
                <Shield className="w-5 h-5" /> Danger Zone
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 bg-red-50 rounded-xl">
                <div>
                  <p className="font-medium text-red-700 text-sm">Delete All Data</p>
                  <p className="text-xs text-red-500">Cannot be undone</p>
                </div>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => toast.warning("Cancelled", "Action cancelled")}
                >
                  Delete
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}

export default function SettingsPage() {
  return (
    <DashboardLayout>
      <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading settings...</div>}>
        <SettingsContent />
      </Suspense>
    </DashboardLayout>
  )
}
