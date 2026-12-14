"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Globe,
  Info,
  KeyRound,
  Link2,
  Loader2,
  Plus,
  Radio,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Terminal,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { toast } from "@/components/ui/toast"
import { supabase, isSupabaseConfigured } from "@/lib/supabase"
import { getErrorMessage } from "@/lib/utils"
import {
  DEFAULT_APP_ORIGIN,
  buildDefaultConfirmationUrl,
  buildDefaultStkCallbackUrl,
  buildDefaultValidationUrl,
  detectStationC2BClashes,
  fetchAllStationC2BConfigs,
  getSecondaryC2BClient,
  saveStationC2BConfig,
  validateDarajaCallbackUrl,
  type C2BChannelType,
  type C2BResponseType,
  type DarajaEnvironment,
  type DarajaRegisterVersion,
  type StationC2BConfig,
} from "@/lib/mpesa-station-config"

const EDGE_CALLBACK_BASE = "https://pxcdaivlvltmdifxietb.supabase.co/functions/v1/c2b-callback"

export function C2BDarajaSettingsTab() {
  const [loading, setLoading] = useState(true)
  const [configs, setConfigs] = useState<StationC2BConfig[]>([])
  const [selectedStationId, setSelectedStationId] = useState<number>(0)
  const [draft, setDraft] = useState<StationC2BConfig | null>(null)

  const [showKey, setShowKey] = useState(false)
  const [showSecret, setShowSecret] = useState(false)
  const [showPasskey, setShowPasskey] = useState(false)

  const [saving, setSaving] = useState(false)
  const [registering, setRegistering] = useState(false)
  const [simulating, setSimulating] = useState(false)
  const [apiResult, setApiResult] = useState<Record<string, unknown> | null>(null)

  // New Customer / Station quick creator
  const [showNewStationForm, setShowNewStationForm] = useState(false)
  const [creatingStation, setCreatingStation] = useState(false)
  const [newCustomer, setNewCustomer] = useState({
    station_name: "",
    city: "",
    manager_name: "",
    manager_phone: "",
    c2b_channel: "buy_goods" as C2BChannelType,
    mpesa_shortcode: "",
    mpesa_till_number: "",
    mpesa_consumer_key: "",
    mpesa_consumer_secret: "",
    mpesa_passkey: "",
  })

  const appOrigin =
    typeof window !== "undefined" && window.location.origin.startsWith("https://")
      ? window.location.origin
      : DEFAULT_APP_ORIGIN

  const loadStations = useCallback(
    async (preferStationId?: number) => {
      if (!isSupabaseConfigured() || !supabase) {
        setLoading(false)
        return
      }
      setLoading(true)
      try {
        const list = await fetchAllStationC2BConfigs(supabase, appOrigin)
        setConfigs(list)
        const targetId =
          preferStationId && list.some((c) => c.station_id === preferStationId)
            ? preferStationId
            : selectedStationId && list.some((c) => c.station_id === selectedStationId)
            ? selectedStationId
            : list.find((c) => c.mpesa_till_number || c.mpesa_shortcode)?.station_id ||
              list[0]?.station_id ||
              0

        setSelectedStationId(targetId)
        const activeCfg = list.find((c) => c.station_id === targetId) || list[0] || null
        setDraft(activeCfg ? { ...activeCfg } : null)
      } catch (err) {
        toast.error("Failed to Load Stations", getErrorMessage(err, "Database connection error"))
      } finally {
        setLoading(false)
      }
    },
    [appOrigin, selectedStationId]
  )

  useEffect(() => {
    loadStations()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const clashes = useMemo(() => detectStationC2BClashes(configs), [configs])

  const selectStation = (stationId: number) => {
    setSelectedStationId(stationId)
    const found = configs.find((c) => c.station_id === stationId)
    setDraft(found ? { ...found } : null)
    setApiResult(null)
  }

  const updateDraft = (patch: Partial<StationC2BConfig>) => {
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev))
  }

  const applyWebhookPreset = (mode: "vercel" | "supabase_edge") => {
    if (!draft) return
    if (mode === "vercel") {
      updateDraft({
        confirmation_url: buildDefaultConfirmationUrl(draft.station_id, appOrigin),
        validation_url: buildDefaultValidationUrl(draft.station_id, appOrigin),
        stk_callback_url: buildDefaultStkCallbackUrl(draft.station_id, appOrigin),
      })
      toast.success("URLs Updated", "Pointing to Web App isolated endpoint (?station_id=" + draft.station_id + ")")
    } else {
      updateDraft({
        confirmation_url: `${EDGE_CALLBACK_BASE}?station_id=${draft.station_id}`,
        validation_url: `${EDGE_CALLBACK_BASE}?station_id=${draft.station_id}`,
        stk_callback_url: "https://pxcdaivlvltmdifxietb.supabase.co/functions/v1/callback",
      })
      toast.success("URLs Updated", "Pointing to Supabase Edge Function (?station_id=" + draft.station_id + ")")
    }
  }

  const handleSaveCredentials = async () => {
    if (!draft || !supabase) return
    setSaving(true)
    try {
      const { syncedSecondary, extendedTableSaved } = await saveStationC2BConfig(supabase, draft)
      setConfigs((prev) => prev.map((c) => (c.station_id === draft.station_id ? { ...draft } : c)))
      toast.success(
        "C2B Settings Saved to DB",
        `${draft.station_name} synced cleanly (${syncedSecondary ? "Primary + Live C2B DB" : "Primary DB"}${
          extendedTableSaved ? " + Profile Table" : ""
        }). Web App & Energy APK will now read these live settings.`
      )
    } catch (err) {
      toast.error("Save Failed", getErrorMessage(err, "Could not update station M-Pesa settings"))
    } finally {
      setSaving(false)
    }
  }

  const handleRegisterDarajaUrls = async () => {
    if (!draft) return
    const confCheck = validateDarajaCallbackUrl(draft.confirmation_url)
    if (!confCheck.valid) {
      toast.error("Invalid Confirmation URL", confCheck.reason || "Check URL format")
      return
    }
    const valCheck = validateDarajaCallbackUrl(draft.validation_url)
    if (!valCheck.valid) {
      toast.error("Invalid Validation URL", valCheck.reason || "Check URL format")
      return
    }
    if (!draft.mpesa_consumer_key.trim() || !draft.mpesa_consumer_secret.trim() || !draft.mpesa_shortcode.trim()) {
      toast.error(
        "Missing Daraja Credentials",
        "Consumer Key, Consumer Secret, and Store / Head Office ShortCode are required."
      )
      return
    }

    setRegistering(true)
    setApiResult(null)
    try {
      // Auto-save first so DB always stays in sync before registering
      if (supabase) {
        await saveStationC2BConfig(supabase, draft)
      }

      const res = await fetch("/api/pay/c2b-register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "register",
          stationId: draft.station_id,
          environment: draft.daraja_environment,
          version: draft.register_version,
          shortCode: draft.mpesa_shortcode.trim(),
          consumerKey: draft.mpesa_consumer_key.trim(),
          consumerSecret: draft.mpesa_consumer_secret.trim(),
          responseType: draft.response_type,
          confirmationUrl: draft.confirmation_url.trim(),
          validationUrl: draft.validation_url.trim(),
        }),
      })
      const json = (await res.json()) as Record<string, unknown>
      setApiResult(json)

      if (json.success) {
        toast.success("Daraja C2B URLs Registered", String(json.message || "Success"))
        loadStations(draft.station_id)
      } else {
        toast.error("Daraja Registration Error", String(json.message || "Check Daraja response panel below"))
      }
    } catch (err) {
      toast.error("Request Failed", getErrorMessage(err, "Network error"))
    } finally {
      setRegistering(false)
    }
  }

  const handleSimulateOrPing = async () => {
    if (!draft) return
    setSimulating(true)
    setApiResult(null)
    try {
      if (draft.daraja_environment === "sandbox") {
        const res = await fetch("/api/pay/c2b-register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "simulate",
            stationId: draft.station_id,
            environment: "sandbox",
            version: draft.register_version,
            shortCode: draft.mpesa_shortcode.trim(),
            consumerKey: draft.mpesa_consumer_key.trim(),
            consumerSecret: draft.mpesa_consumer_secret.trim(),
            simulateAmount: 100,
            simulatePhone: "254708374149",
            simulateRef: draft.station_code || `STN${draft.station_id}`,
            commandId:
              draft.c2b_channel === "paybill" ? "CustomerPayBillOnline" : "CustomerBuyGoodsOnline",
          }),
        })
        const json = (await res.json()) as Record<string, unknown>
        setApiResult(json)
        if (json.success) toast.success("Sandbox C2B Simulated", "Check C2B Payments Center in a few seconds.")
        else toast.error("Simulation Failed", String(json.message || "Check credentials"))
      } else {
        const res = await fetch(
          `/api/pay/c2b-confirm?station_id=${draft.station_id}`,
          { method: "GET" }
        )
        const json = (await res.json()) as Record<string, unknown>
        setApiResult(json)
        if (res.ok) toast.success("Webhook Reachable", `Endpoint is live and isolated for station_id=${draft.station_id}`)
        else toast.error("Webhook Check Failed", "Endpoint returned non-200 status")
      }
    } catch (err) {
      toast.error("Test Failed", getErrorMessage(err, "Error testing endpoint"))
    } finally {
      setSimulating(false)
    }
  }

  const handleCreateNewCustomerStation = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!supabase) return
    if (!newCustomer.station_name.trim()) {
      toast.error("Validation Error", "Enter Customer / Station Name")
      return
    }

    setCreatingStation(true)
    try {
      const maxNum = configs.reduce((acc, s) => {
        const m = s.station_code.match(/^TP(\d+)$/i)
        return Math.max(acc, m ? parseInt(m[1], 10) : 0, s.station_id)
      }, 11)
      const nextCode = `TP${String(maxNum + 1).padStart(2, "0")}`

      const { data: inserted, error: insErr } = await supabase
        .from("stations")
        .insert({
          station_code: nextCode,
          station_name: newCustomer.station_name.trim().toUpperCase(),
          station_type: "petrol_station",
          city: newCustomer.city.trim() || null,
          manager_name: newCustomer.manager_name.trim() || null,
          manager_phone: newCustomer.manager_phone.trim() || null,
          mpesa_shortcode: newCustomer.mpesa_shortcode.trim() || null,
          mpesa_till_number: newCustomer.mpesa_till_number.trim() || null,
          mpesa_consumer_key: newCustomer.mpesa_consumer_key.trim() || null,
          mpesa_consumer_secret: newCustomer.mpesa_consumer_secret.trim() || null,
          mpesa_passkey: newCustomer.mpesa_passkey.trim() || null,
          is_active: true,
          is_online: true,
        })
        .select()
        .single()

      if (insErr) throw insErr

      const newId = Number(inserted.station_id)
      // Mirror to secondary C2B Supabase host cleanly
      try {
        await getSecondaryC2BClient().from("stations").insert({
          station_id: newId,
          station_code: nextCode,
          station_name: newCustomer.station_name.trim().toUpperCase(),
          station_type: "petrol_station",
          mpesa_shortcode: newCustomer.mpesa_shortcode.trim() || null,
          mpesa_till_number: newCustomer.mpesa_till_number.trim() || null,
          is_active: true,
          is_online: true,
        })
      } catch {
        // non-fatal mirror
      }

      toast.success(
        "New Customer Station Created",
        `${inserted.station_name} (${nextCode}, ID #${newId}) provisioned with isolated C2B URLs.`
      )
      setShowNewStationForm(false)
      setNewCustomer({
        station_name: "",
        city: "",
        manager_name: "",
        manager_phone: "",
        c2b_channel: "buy_goods",
        mpesa_shortcode: "",
        mpesa_till_number: "",
        mpesa_consumer_key: "",
        mpesa_consumer_secret: "",
        mpesa_passkey: "",
      })
      await loadStations(newId)
    } catch (err) {
      toast.error("Creation Failed", getErrorMessage(err, "Could not create new customer station"))
    } finally {
      setCreatingStation(false)
    }
  }

  const copyText = (value: string, label: string) => {
    if (!value) return
    navigator.clipboard.writeText(value)
    toast.success("Copied", `${label} copied to clipboard`)
  }

  const urlValidationConf = draft ? validateDarajaCallbackUrl(draft.confirmation_url) : { valid: true }
  const urlValidationVal = draft ? validateDarajaCallbackUrl(draft.validation_url) : { valid: true }
  const currentClashes = draft ? clashes[draft.station_id] || [] : []

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16 gap-3 text-slate-500 text-sm font-medium">
        <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
        Loading station C2B &amp; Daraja profiles from Supabase...
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* 1. Station / Customer Selector & "+ New Customer Station" Header */}
      <Card className="border-blue-200/80 shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <CardTitle className="flex items-center gap-3 text-base sm:text-lg">
              <div className="p-2.5 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-xl text-white shadow-sm">
                <Radio className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-black text-slate-900">C2B &amp; Safaricom Daraja Credentials (Multi-Station)</h3>
                <p className="text-xs text-slate-500 font-normal">
                  Saved directly to Supabase — both Web App &amp; Energy Android APK read from these live station settings.
                </p>
              </div>
            </CardTitle>

            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => loadStations()}>
                <RefreshCw className="w-3.5 h-3.5" /> Refresh DB
              </Button>
              <Button
                type="button"
                variant="aurora"
                size="sm"
                onClick={() => setShowNewStationForm((v) => !v)}
              >
                <Plus className="w-3.5 h-3.5" /> New Customer / Station C2B
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Quick Inline Provisioner for Another Customer / Station */}
          {showNewStationForm && (
            <form
              onSubmit={handleCreateNewCustomerStation}
              className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-emerald-50 via-white to-blue-50 border border-emerald-200 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-600" />
                  <h4 className="text-sm font-black text-slate-900">
                    Add Another Customer / Separate Station (Non-Clashing C2B)
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewStationForm(false)}
                  className="p-1 rounded-lg hover:bg-slate-200/60 text-slate-500"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                This creates a separate station record with its own <code>station_id</code>, dedicated Daraja ShortCode/Till, and isolated webhook URL (<code>?station_id=NEW_ID</code>) so transactions and Android APK pop-ups never mix with existing stations.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Customer / Station Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. ELDORET HIGHWAY ENERGY"
                    value={newCustomer.station_name}
                    onChange={(e) => setNewCustomer({ ...newCustomer, station_name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">City / Location</label>
                  <input
                    type="text"
                    placeholder="e.g. Eldoret"
                    value={newCustomer.city}
                    onChange={(e) => setNewCustomer({ ...newCustomer, city: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Manager / Owner Phone</label>
                  <input
                    type="tel"
                    placeholder="+2547..."
                    value={newCustomer.manager_phone}
                    onChange={(e) => setNewCustomer({ ...newCustomer, manager_phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Store / HO ShortCode</label>
                  <input
                    type="text"
                    placeholder="e.g. 6048169 or PayBill"
                    value={newCustomer.mpesa_shortcode}
                    onChange={(e) => setNewCustomer({ ...newCustomer, mpesa_shortcode: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Display Till Number</label>
                  <input
                    type="text"
                    placeholder="e.g. 5566778"
                    value={newCustomer.mpesa_till_number}
                    onChange={(e) => setNewCustomer({ ...newCustomer, mpesa_till_number: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Daraja Consumer Key</label>
                  <input
                    type="text"
                    placeholder="From Daraja App"
                    value={newCustomer.mpesa_consumer_key}
                    onChange={(e) => setNewCustomer({ ...newCustomer, mpesa_consumer_key: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Daraja Consumer Secret</label>
                  <input
                    type="password"
                    placeholder="From Daraja App"
                    value={newCustomer.mpesa_consumer_secret}
                    onChange={(e) => setNewCustomer({ ...newCustomer, mpesa_consumer_secret: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setShowNewStationForm(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={creatingStation}>
                  {creatingStation ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  {creatingStation ? "Creating..." : "Create Isolated Customer Station"}
                </Button>
              </div>
            </form>
          )}

          {/* Station Pills Selector */}
          <div>
            <p className="text-xs font-bold text-slate-600 mb-2">Select Station / Customer Profile to Configure:</p>
            <div className="flex flex-wrap gap-2">
              {configs.map((st) => {
                const active = st.station_id === selectedStationId
                const configured = Boolean((st.mpesa_shortcode || st.mpesa_till_number) && st.mpesa_consumer_key)
                const hasClash = (clashes[st.station_id] || []).length > 0
                return (
                  <button
                    key={st.station_id}
                    type="button"
                    onClick={() => selectStation(st.station_id)}
                    className={`px-3 py-2 rounded-xl border text-left transition flex items-center gap-2 ${
                      active
                        ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                        : "bg-[#f8fbff] text-slate-800 border-slate-200 hover:border-blue-400"
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        hasClash ? "bg-rose-500" : configured ? "bg-emerald-500" : "bg-amber-400"
                      }`}
                    />
                    <div>
                      <p className="text-xs font-extrabold leading-tight">
                        {st.station_code} · {st.station_name}
                      </p>
                      <p className={`text-[10px] font-mono ${active ? "text-sky-300" : "text-slate-500"}`}>
                        {st.mpesa_till_number
                          ? `Till ${st.mpesa_till_number}${st.mpesa_shortcode ? ` • HO ${st.mpesa_shortcode}` : ""}`
                          : st.mpesa_shortcode
                          ? `ShortCode ${st.mpesa_shortcode}`
                          : `No Till Configured (ID #${st.station_id})`}
                      </p>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 2. Selected Station Credentials + Daraja v2 URL Registration Form */}
      {draft && (
        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="pb-3 border-b border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Building2 className="w-5 h-5 text-blue-600" />
                <div>
                  <h4 className="font-black text-slate-900 text-sm sm:text-base">
                    {draft.station_name} ({draft.station_code} • Station ID #{draft.station_id})
                  </h4>
                  <p className="text-xs text-slate-500">
                    Credentials below are stored in Supabase <code>stations</code> and shared live with the Android APK.
                  </p>
                </div>
              </div>

              {currentClashes.length > 0 ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                  <AlertTriangle className="w-3.5 h-3.5" /> Clash Warning
                </span>
              ) : draft.mpesa_consumer_key && (draft.mpesa_shortcode || draft.mpesa_till_number) ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Ready for Web &amp; APK
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-xs font-bold">
                  <Info className="w-3.5 h-3.5" /> Credentials Incomplete
                </span>
              )}
            </div>
          </CardHeader>

          <CardContent className="pt-5 space-y-5">
            {currentClashes.length > 0 && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-1">
                <p className="font-extrabold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" /> Multi-Station Credential Overlap Detected
                </p>
                {currentClashes.map((w, i) => (
                  <p key={i}>• {w}</p>
                ))}
              </div>
            )}

            {/* Channel + Environment + New Daraja Method Selector */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <div className="p-3 rounded-xl bg-[#f8fbff] border border-blue-100 space-y-1.5">
                <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wide">
                  1. Account Type
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: "buy_goods" as const, label: "Buy Goods Till" },
                    { id: "paybill" as const, label: "PayBill" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateDraft({ c2b_channel: opt.id })}
                      className={`py-2 px-2.5 rounded-lg text-xs font-bold border transition ${
                        draft.c2b_channel === opt.id
                          ? "bg-blue-700 text-white border-blue-700"
                          : "bg-white text-slate-700 border-slate-200"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#f8fbff] border border-blue-100 space-y-1.5">
                <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wide">
                  2. Daraja Environment
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: "production" as DarajaEnvironment, label: "Production Live" },
                    { id: "sandbox" as DarajaEnvironment, label: "Sandbox Test" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateDraft({ daraja_environment: opt.id })}
                      className={`py-2 px-2.5 rounded-lg text-xs font-bold border transition ${
                        draft.daraja_environment === opt.id
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "bg-white text-slate-700 border-slate-200"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#f8fbff] border border-blue-100 space-y-1.5">
                <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wide">
                  3. Daraja C2B Register API
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: "v2" as DarajaRegisterVersion, label: "v2 (New Method)" },
                    { id: "v1" as DarajaRegisterVersion, label: "v1 (Legacy)" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateDraft({ register_version: opt.id })}
                      className={`py-2 px-2.5 rounded-lg text-xs font-bold border transition ${
                        draft.register_version === opt.id
                          ? "bg-indigo-600 text-white border-indigo-600"
                          : "bg-white text-slate-700 border-slate-200"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* ShortCode / Till + Timeout ResponseType */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {draft.c2b_channel === "buy_goods"
                    ? "Store / Head Office ShortCode *"
                    : "PayBill ShortCode *"}
                </label>
                <input
                  type="text"
                  value={draft.mpesa_shortcode}
                  onChange={(e) => updateDraft({ mpesa_shortcode: e.target.value })}
                  placeholder={draft.c2b_channel === "buy_goods" ? "e.g. 6048169" : "e.g. 522533"}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-mono text-sm font-bold text-slate-900 focus:border-blue-500 outline-none"
                />
                <p className="text-[10.5px] text-slate-500 mt-1">
                  {draft.c2b_channel === "buy_goods"
                    ? "Used for Daraja C2B v2 registration & STK BusinessShortCode"
                    : "PayBill ShortCode registered in Safaricom G2 / Daraja"}
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {draft.c2b_channel === "buy_goods" ? "Till Number (Customer Facing) *" : "Till / Account Prefix"}
                </label>
                <input
                  type="text"
                  value={draft.mpesa_till_number}
                  onChange={(e) => updateDraft({ mpesa_till_number: e.target.value })}
                  placeholder={draft.c2b_channel === "buy_goods" ? "e.g. 9969251" : "e.g. Same as PayBill"}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-mono text-sm font-bold text-slate-900 focus:border-blue-500 outline-none"
                />
                <p className="text-[10.5px] text-slate-500 mt-1">
                  Shown live inside Energy APK &amp; Web C2B Till monitor
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Validation Timeout Response
                </label>
                <select
                  value={draft.response_type}
                  onChange={(e) => updateDraft({ response_type: e.target.value as C2BResponseType })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-800 bg-white focus:border-blue-500 outline-none"
                >
                  <option value="Completed">Completed (Accept on timeout — Recommended)</option>
                  <option value="Cancelled">Cancelled (Reject on validation timeout)</option>
                </select>
                <p className="text-[10.5px] text-slate-500 mt-1">
                  Prevents failed forecourt payments if network hiccups
                </p>
              </div>
            </div>

            {/* Daraja App Keys (Consumer Key, Consumer Secret, Passkey) */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3.5">
              <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-700">
                <KeyRound className="w-4 h-4 text-blue-600" />
                Daraja API Keys (Saved per Station in Supabase)
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Consumer Key</label>
                  <div className="relative">
                    <input
                      type={showKey ? "text" : "password"}
                      value={draft.mpesa_consumer_key}
                      onChange={(e) => updateDraft({ mpesa_consumer_key: e.target.value })}
                      placeholder="Daraja App Consumer Key"
                      className="w-full pr-9 pl-3 py-2.5 rounded-xl border border-slate-200 bg-white font-mono text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Consumer Secret</label>
                  <div className="relative">
                    <input
                      type={showSecret ? "text" : "password"}
                      value={draft.mpesa_consumer_secret}
                      onChange={(e) => updateDraft({ mpesa_consumer_secret: e.target.value })}
                      placeholder="Daraja App Consumer Secret"
                      className="w-full pr-9 pl-3 py-2.5 rounded-xl border border-slate-200 bg-white font-mono text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSecret((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Lipa na M-Pesa Passkey (STK Push)
                  </label>
                  <div className="relative">
                    <input
                      type={showPasskey ? "text" : "password"}
                      value={draft.mpesa_passkey}
                      onChange={(e) => updateDraft({ mpesa_passkey: e.target.value })}
                      placeholder="Optional for pure C2B; required for STK"
                      className="w-full pr-9 pl-3 py-2.5 rounded-xl border border-slate-200 bg-white font-mono text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasskey((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      {showPasskey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Station-Isolated Callback URLs */}
            <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                    <Link2 className="w-4 h-4 text-blue-600" />
                    Station-Isolated Callback URLs (Safaricom Safe Paths — Zero Reserved Words)
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Each station receives its own <code>?station_id={draft.station_id}</code> parameter so callbacks never clash across customers.
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyWebhookPreset("vercel")}
                    className="px-2.5 py-1 rounded-lg bg-blue-700 text-white text-[11px] font-bold hover:bg-blue-800"
                  >
                    Use Web App Webhook (Recommended)
                  </button>
                  <button
                    type="button"
                    onClick={() => applyWebhookPreset("supabase_edge")}
                    className="px-2.5 py-1 rounded-lg bg-white border border-blue-300 text-blue-800 text-[11px] font-bold hover:bg-blue-50"
                  >
                    Use Supabase Edge Host
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">ConfirmationURL</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={draft.confirmation_url}
                      onChange={(e) => updateDraft({ confirmation_url: e.target.value })}
                      className="flex-1 px-3 py-2 rounded-xl border border-blue-200 bg-white font-mono text-xs text-slate-800"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => copyText(draft.confirmation_url, "Confirmation URL")}
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                  {!urlValidationConf.valid && (
                    <p className="text-[11px] text-rose-600 font-semibold mt-1">{urlValidationConf.reason}</p>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">ValidationURL</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={draft.validation_url}
                      onChange={(e) => updateDraft({ validation_url: e.target.value })}
                      className="flex-1 px-3 py-2 rounded-xl border border-blue-200 bg-white font-mono text-xs text-slate-800"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => copyText(draft.validation_url, "Validation URL")}
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                  {!urlValidationVal.valid && (
                    <p className="text-[11px] text-rose-600 font-semibold mt-1">{urlValidationVal.reason}</p>
                  )}
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Button type="button" onClick={handleSaveCredentials} disabled={saving}>
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {saving ? "Saving..." : "Save Credentials to DB (Web + APK)"}
              </Button>

              <Button
                type="button"
                variant="aurora"
                onClick={handleRegisterDarajaUrls}
                disabled={registering}
              >
                {registering ? <Loader2 className="w-4 h-4 animate-spin" /> : <Globe className="w-4 h-4" />}
                {registering
                  ? "Registering..."
                  : `Register C2B URLs (Daraja ${draft.register_version})`}
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={handleSimulateOrPing}
                disabled={simulating}
              >
                {simulating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                {draft.daraja_environment === "sandbox" ? "Simulate Sandbox C2B" : "Ping Callback Endpoint"}
              </Button>
            </div>

            {/* Live Daraja Response Output */}
            {apiResult && (
              <div className="p-3.5 rounded-xl bg-slate-950 text-slate-100 font-mono text-xs space-y-1.5 overflow-x-auto">
                <div className="flex items-center gap-1.5 text-emerald-400 font-bold">
                  <Terminal className="w-3.5 h-3.5" />
                  Safaricom Daraja Gateway Output
                </div>
                <pre className="whitespace-pre-wrap break-all">{JSON.stringify(apiResult, null, 2)}</pre>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* 3. Clear Safaricom New Daraja C2B v2 Method + Multi-Customer Non-Clashing Architecture */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="border-indigo-200/80 bg-gradient-to-br from-white to-indigo-50/40">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-black text-slate-900">
              <ShieldCheck className="w-4 h-4 text-indigo-600" />
              Safaricom New Daraja C2B Registration Method (v2 / Daraja 3.0)
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-700 space-y-2.5 leading-relaxed">
            <p>
              <strong>1. C2B v2 Endpoint:</strong> Production now expects{" "}
              <code>https://api.safaricom.co.ke/mpesa/c2b/v2/registerurl</code> instead of legacy <code>/v1/</code>. The form above uses <strong>v2</strong> by default.
            </p>
            <p>
              <strong>2. BuyGoods Store / Head Office ShortCode:</strong> If registering a Buy Goods Till (e.g. <code>9969251</code>), enter the <strong>Store / Head Office ShortCode</strong> (e.g. <code>6048169</code>) in Daraja&apos;s <code>ShortCode</code> field, NOT just the display Till number.
            </p>
            <p>
              <strong>3. Clean URLs Required:</strong> Safaricom drops callback URLs containing <code>mpesa</code>, <code>m-pesa</code>, or <code>safaricom</code>. Our endpoints use neutral <code>/api/pay/c2b-confirm</code> &amp; <code>/api/pay/c2b-validate</code>.
            </p>
            <p>
              <strong>4. Daraja 3.0 Portal URL Management:</strong> On newer Daraja Go-Live portals, you can now manage/delete registered URLs directly under <em>URL Management</em> in the developer portal (after M-Pesa Org Admin approval) before re-registering with the button above.
            </p>
          </CardContent>
        </Card>

        <Card className="border-emerald-200/80 bg-gradient-to-br from-white to-emerald-50/40">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-black text-slate-900">
              <Smartphone className="w-4 h-4 text-emerald-600" />
              Adding Another Customer / Station Without Clashing
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-700 space-y-2.5 leading-relaxed">
            <p>
              <strong>1. Give the New Customer Their Own Station Record:</strong> Click{" "}
              <em>&ldquo;New Customer / Station C2B&rdquo;</em> above. They get a distinct <code>station_id</code> (e.g. <code>#12</code>).
            </p>
            <p>
              <strong>2. Separate Daraja App or ShortCode:</strong> Each customer&apos;s M-Pesa Till/Paybill has its own Daraja App (or distinct HO ShortCode) registered against <code>?station_id=12</code> — existing Station <code>#3 (BOMET WELL 1)</code> stays 100% untouched.
            </p>
            <p>
              <strong>3. Strict Backend + APK Isolation:</strong> Both <code>/api/pay/c2b-confirm</code> and the Energy APK filter unlinked C2B queues and Android pop-up alerts strictly by <code>station_id</code> &amp; <code>BusinessShortCode</code>.
            </p>
            <p>
              <strong>4. Assign Attendants Per Station:</strong> In <em>Users / Attendants</em>, bind the new customer&apos;s attendants to their <code>station_id</code>. Their Android APK automatically displays their Till number and blocks other stations&apos; payments.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
