"use client"

import { useEffect, useState } from "react"
import { Building2, Bell, Shield, Smartphone, Database, Save, CheckCircle, User, Palette, Globe, Landmark, Timer, Lock } from "lucide-react"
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

function SettingsSection({ icon, title, description, children }: { icon: React.ReactNode; title: string; description: string; children: React.ReactNode }) {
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

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (val: boolean) => void; label: string }) {
    return (
        <label className="flex items-center justify-between p-3 sm:p-4 bg-gray-50 rounded-xl cursor-pointer hover:bg-gray-100 transition-colors">
            <span className="text-sm text-gray-700 font-medium">{label}</span>
            <button
                onClick={() => onChange(!checked)}
                className={`relative w-11 h-6 rounded-full transition-colors ${checked ? 'bg-blue-600' : 'bg-gray-300'}`}
            >
                <span className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-transform ${checked ? 'left-6' : 'left-1'}`} />
            </button>
        </label>
    )
}

export default function SettingsPage() {
    const [settings, setSettings] = useState({
        companyName: "Energy Solutions Ltd",
        companyEmail: "info@energy.co.ke",
        companyPhone: "+254700000000",
        emailNotifications: true,
        smsNotifications: true,
        pushNotifications: true,
        shiftReminders: true,
        lowStockAlerts: true,
        mpesaTillNumber: "123456",
        mpesaShortCode: "174379",
        mpesaPasskey: "••••••••••••",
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

    const handleSave = async () => {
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
        toast.success("Saved!", "Changes applied & synced")
    }

    return (
        <DashboardLayout>
            <div className="space-y-4 sm:space-y-6 max-w-4xl">
                {/* Header */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h1 className="text-xl sm:text-2xl font-bold text-gray-900">⚙️ Settings</h1>
                        <p className="text-sm text-gray-500">Manage your preferences</p>
                    </div>
                    <Button onClick={handleSave}>
                        <Save className="w-4 h-4" /> Save Changes
                    </Button>
                </div>

                {/* Company Settings */}
                <SettingsSection icon={<Building2 className="w-5 h-5" />} title="Company Info" description="Your organization details">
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

                {/* Notifications */}
                <SettingsSection icon={<Bell className="w-5 h-5" />} title="Notifications" description="How you receive alerts">
                    <div className="space-y-3">
                        <Toggle label="📧 Email Notifications" checked={settings.emailNotifications} onChange={(val) => setSettings({ ...settings, emailNotifications: val })} />
                        <Toggle label="📱 SMS Notifications" checked={settings.smsNotifications} onChange={(val) => setSettings({ ...settings, smsNotifications: val })} />
                        <Toggle label="🔔 Push Notifications" checked={settings.pushNotifications} onChange={(val) => setSettings({ ...settings, pushNotifications: val })} />
                        <Toggle label="⏰ Shift Reminders" checked={settings.shiftReminders} onChange={(val) => setSettings({ ...settings, shiftReminders: val })} />
                        <Toggle label="⚠️ Low Stock Alerts" checked={settings.lowStockAlerts} onChange={(val) => setSettings({ ...settings, lowStockAlerts: val })} />
                    </div>
                </SettingsSection>

                {/* M-Pesa */}
                <SettingsSection icon={<Smartphone className="w-5 h-5" />} title="M-Pesa" description="Payment integration">
                    <div className="space-y-4">
                        <div className="p-4 bg-green-50 rounded-xl border border-green-200">
                            <div className="flex items-center gap-2 text-green-700 mb-1">
                                <CheckCircle className="w-5 h-5" />
                                <span className="font-medium text-sm">Connected</span>
                            </div>
                            <p className="text-xs text-green-600">M-Pesa integration is active</p>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Till Number</label>
                                <input type="text" value={settings.mpesaTillNumber} onChange={(e) => setSettings({ ...settings, mpesaTillNumber: e.target.value })} className="w-full px-4 py-3 rounded-xl border border-gray-200 text-sm" />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Short Code</label>
                                <input type="text" value={settings.mpesaShortCode} onChange={(e) => setSettings({ ...settings, mpesaShortCode: e.target.value })} className="w-full px-4 py-3 rounded-xl border border-gray-200 text-sm" />
                            </div>
                        </div>
                    </div>
                </SettingsSection>

                {/* Creditor M-Pesa C2B Isolation & Auto-Link */}
                <SettingsSection
                    icon={<Landmark className="w-5 h-5" />}
                    title="Creditor M-Pesa C2B Protection"
                    description="Control how payments from saved credit customers behave on Web vs Mobile POS"
                >
                    <div className="space-y-3">
                        <div className="p-3.5 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-800 font-medium">
                            When a saved credit customer pays via M-Pesa Till, they should not be shown in Pump Attendants&apos; unlinked mobile queue so attendants cannot mistakenly link creditor settlements to pump fuel sales.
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

                {/* Mobile APK C2B Visibility Timer & Shift-Close Lockout */}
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
                                        Transactions older than your configured minutes are <strong>hidden completely in the Mobile APK only</strong> (they always stay visible in Web App for managers).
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
                                    Specify Minutes (e.g. 2, 5, 10, up to {MAX_APK_C2B_VISIBILITY_MINUTES} mins):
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
                                Closing an attendant&apos;s last active shift in Web Shift Management automatically locks their POS access and suppresses all C2B &amp; FCM alerts on Android until you start their next shift.
                            </p>
                        </div>
                    </div>
                </SettingsSection>

                {/* System */}
                <SettingsSection icon={<Database className="w-5 h-5" />} title="System" description="Advanced settings">
                    <div className="space-y-3">
                        <Toggle label="☁️ Auto Backups" checked={settings.autoBackup} onChange={(val) => setSettings({ ...settings, autoBackup: val })} />
                        <Toggle label="🔧 Maintenance Mode" checked={settings.maintenanceMode} onChange={(val) => setSettings({ ...settings, maintenanceMode: val })} />
                        <Toggle label="🐛 Debug Mode" checked={settings.debugMode} onChange={(val) => setSettings({ ...settings, debugMode: val })} />
                    </div>
                </SettingsSection>

                {/* Danger Zone */}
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
                            <Button variant="destructive" size="sm" onClick={() => toast.warning("Cancelled", "Action cancelled")}>
                                Delete
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </DashboardLayout>
    )
}
