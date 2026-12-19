"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Copy,
  Database,
  Eye,
  EyeOff,
  Globe,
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
  Zap,
} from "lucide-react"
import { toast } from "@/components/ui/toast"
import { supabase, isSupabaseConfigured, getActiveDbSchema } from "@/lib/supabase"
import { getErrorMessage } from "@/lib/utils"
import {
  DEFAULT_APP_ORIGIN,
  buildDefaultConfirmationUrl,
  buildDefaultStkCallbackUrl,
  buildDefaultValidationUrl,
  detectStationC2BClashes,
  fetchAllStationC2BConfigs,
  getSecondaryC2BClient,
  saveLocalExtendedMeta,
  saveStationC2BConfig,
  validateDarajaCallbackUrl,
  type C2BChannelType,
  type C2BResponseType,
  type DarajaEnvironment,
  type DarajaRegisterVersion,
  type SaveStationConfigResult,
  type StationC2BConfig,
} from "@/lib/mpesa-station-config"

const EDGE_CALLBACK_BASE = "https://pxcdaivlvltmdifxietb.supabase.co/functions/v1/c2b-callback"

const SEPARATION_UPGRADE_SQL = `-- Run ONCE in Supabase SQL Editor if separated STK/C2B profile table isn't added yet
ALTER TABLE stations
  ADD COLUMN IF NOT EXISTS stk_environment VARCHAR(20) DEFAULT 'production',
  ADD COLUMN IF NOT EXISTS stk_transaction_type VARCHAR(40) DEFAULT 'CustomerBuyGoodsOnline',
  ADD COLUMN IF NOT EXISTS stk_shortcode VARCHAR(30),
  ADD COLUMN IF NOT EXISTS stk_party_b VARCHAR(30),
  ADD COLUMN IF NOT EXISTS stk_consumer_key VARCHAR(255),
  ADD COLUMN IF NOT EXISTS stk_consumer_secret VARCHAR(255),
  ADD COLUMN IF NOT EXISTS stk_passkey VARCHAR(255);

CREATE TABLE IF NOT EXISTS c2b_station_settings (
  id SERIAL PRIMARY KEY,
  station_id INTEGER NOT NULL UNIQUE REFERENCES stations(station_id) ON DELETE CASCADE,
  daraja_environment VARCHAR(20) NOT NULL DEFAULT 'production',
  register_version VARCHAR(10) NOT NULL DEFAULT 'v2',
  c2b_channel VARCHAR(30) NOT NULL DEFAULT 'buy_goods',
  c2b_environment VARCHAR(20) NOT NULL DEFAULT 'production',
  c2b_shortcode VARCHAR(30),
  c2b_till_number VARCHAR(30),
  c2b_consumer_key VARCHAR(255),
  c2b_consumer_secret VARCHAR(255),
  transaction_type VARCHAR(40) NOT NULL DEFAULT 'CustomerBuyGoodsOnline',
  response_type VARCHAR(20) NOT NULL DEFAULT 'Completed',
  confirmation_url TEXT,
  validation_url TEXT,
  stk_environment VARCHAR(20) NOT NULL DEFAULT 'production',
  stk_transaction_type VARCHAR(40) NOT NULL DEFAULT 'CustomerBuyGoodsOnline',
  stk_shortcode VARCHAR(30),
  stk_party_b VARCHAR(30),
  stk_consumer_key VARCHAR(255),
  stk_consumer_secret VARCHAR(255),
  stk_passkey VARCHAR(255),
  stk_callback_url TEXT,
  hide_creditor_c2b BOOLEAN NOT NULL DEFAULT true,
  auto_link_creditor_c2b BOOLEAN NOT NULL DEFAULT false,
  auto_lock_on_shift_close BOOLEAN NOT NULL DEFAULT true,
  apk_visibility_seconds INTEGER NOT NULL DEFAULT 180,
  last_registered_at TIMESTAMPTZ,
  last_register_status TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE c2b_station_settings
  ADD COLUMN IF NOT EXISTS c2b_environment VARCHAR(20) NOT NULL DEFAULT 'production',
  ADD COLUMN IF NOT EXISTS c2b_shortcode VARCHAR(30),
  ADD COLUMN IF NOT EXISTS c2b_till_number VARCHAR(30),
  ADD COLUMN IF NOT EXISTS c2b_consumer_key VARCHAR(255),
  ADD COLUMN IF NOT EXISTS c2b_consumer_secret VARCHAR(255),
  ADD COLUMN IF NOT EXISTS stk_environment VARCHAR(20) NOT NULL DEFAULT 'production',
  ADD COLUMN IF NOT EXISTS stk_transaction_type VARCHAR(40) NOT NULL DEFAULT 'CustomerBuyGoodsOnline',
  ADD COLUMN IF NOT EXISTS stk_shortcode VARCHAR(30),
  ADD COLUMN IF NOT EXISTS stk_party_b VARCHAR(30),
  ADD COLUMN IF NOT EXISTS stk_consumer_key VARCHAR(255),
  ADD COLUMN IF NOT EXISTS stk_consumer_secret VARCHAR(255),
  ADD COLUMN IF NOT EXISTS stk_passkey VARCHAR(255);

ALTER TABLE c2b_station_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public read/write c2b_station_settings" ON c2b_station_settings;
CREATE POLICY "Allow public read/write c2b_station_settings" ON c2b_station_settings FOR ALL USING (true) WITH CHECK (true);
GRANT ALL ON c2b_station_settings TO anon, authenticated, service_role;`

function ApkCardWave({ gradId }: { gradId: string }) {
  return (
    <svg
      viewBox="0 0 400 24"
      preserveAspectRatio="none"
      className="w-full h-3 block pointer-events-none select-none"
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

export function C2BDarajaSettingsTab() {
  const [loading, setLoading] = useState(true)
  const [configs, setConfigs] = useState<StationC2BConfig[]>([])
  const [selectedStationId, setSelectedStationId] = useState<number>(0)
  const [draft, setDraft] = useState<StationC2BConfig | null>(null)
  const [activeSchema, setActiveSchema] = useState("public")

  // Separate reveal states for C2B vs STK secrets
  const [showC2BKey, setShowC2BKey] = useState(false)
  const [showC2BSecret, setShowC2BSecret] = useState(false)
  const [showStkKey, setShowStkKey] = useState(false)
  const [showStkSecret, setShowStkSecret] = useState(false)
  const [showStkPasskey, setShowStkPasskey] = useState(false)

  const [saving, setSaving] = useState(false)
  const [lastDbSaveResult, setLastDbSaveResult] = useState<SaveStationConfigResult | null>(null)
  const [registering, setRegistering] = useState(false)
  const [testingStkOauth, setTestingStkOauth] = useState(false)
  const [simulating, setSimulating] = useState(false)
  const [protectingWebhooks, setProtectingWebhooks] = useState(false)
  const [manualWebhookKey, setManualWebhookKey] = useState("")
  const [showWebhookKey, setShowWebhookKey] = useState(false)
  const [webhookSecStatus, setWebhookSecStatus] = useState<{
    configured: boolean
    source: string
    enforceStk: boolean
    enforceC2b: boolean
    tokenPreview?: string | null
  } | null>(null)
  const [apiResult, setApiResult] = useState<Record<string, unknown> | null>(null)

  // Quick Add Branch Station inside active schema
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
    stk_shortcode: "",
    stk_passkey: "",
  })

  const appOrigin =
    typeof window !== "undefined" && window.location.origin.startsWith("https://")
      ? window.location.origin
      : DEFAULT_APP_ORIGIN

  useEffect(() => {
    setActiveSchema(getActiveDbSchema())
  }, [])

  const loadStations = useCallback(
    async (preferStationId?: number) => {
      if (!isSupabaseConfigured() || !supabase) {
        setLoading(false)
        return
      }
      setLoading(true)
      const schemaNow = getActiveDbSchema()
      setActiveSchema(schemaNow)
      try {
        const list = await fetchAllStationC2BConfigs(supabase, appOrigin, schemaNow)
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

        fetch(`/api/pay/station-config?schema=${encodeURIComponent(schemaNow)}&station_id=${targetId}`, {
          cache: "no-store",
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((wJson) => {
            if (wJson?.success) setWebhookSecStatus(wJson)
          })
          .catch(() => {})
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
    setLastDbSaveResult(null)
  }

  const updateDraft = (patch: Partial<StationC2BConfig>) => {
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev))
  }

  const applyWebhookPreset = (mode: "clean" | "vercel" | "supabase_edge") => {
    if (!draft) return
    if (mode === "clean") {
      const schemaSeg = encodeURIComponent(activeSchema || "public")
      updateDraft({
        confirmation_url: `${appOrigin.replace(/\/$/, "")}/api/pay/confirm/${schemaSeg}/${draft.station_id}`,
        validation_url: `${appOrigin.replace(/\/$/, "")}/api/pay/validate/${schemaSeg}/${draft.station_id}`,
        stk_callback_url: buildDefaultStkCallbackUrl(draft.station_id, appOrigin, activeSchema),
      })
      toast.success(
        "Clean Zero-Query URLs Applied",
        `/api/pay/confirm/${schemaSeg}/${draft.station_id}`
      )
    } else if (mode === "vercel") {
      const schemaSuffix =
        activeSchema && activeSchema !== "public" ? `&schema=${encodeURIComponent(activeSchema)}` : ""
      updateDraft({
        confirmation_url: `${appOrigin.replace(/\/$/, "")}/api/pay/c2b-confirm?station_id=${draft.station_id}${schemaSuffix}`,
        validation_url: `${appOrigin.replace(/\/$/, "")}/api/pay/c2b-validate?station_id=${draft.station_id}${schemaSuffix}`,
        stk_callback_url: buildDefaultStkCallbackUrl(draft.station_id, appOrigin, activeSchema),
      })
      toast.success(
        "Query URLs Applied",
        `?station_id=${draft.station_id}${activeSchema !== "public" ? `&schema=${activeSchema}` : ""}`
      )
    } else {
      updateDraft({
        confirmation_url: `${EDGE_CALLBACK_BASE}?station_id=${draft.station_id}`,
        validation_url: `${EDGE_CALLBACK_BASE}?station_id=${draft.station_id}`,
        stk_callback_url: "https://pxcdaivlvltmdifxietb.supabase.co/functions/v1/callback",
      })
      toast.success("Edge Function URLs Applied", `station_id=${draft.station_id}`)
    }
  }

  const handleCopyC2BToStk = () => {
    if (!draft) return
    updateDraft({
      stk_environment: draft.daraja_environment,
      stk_transaction_type:
        draft.c2b_channel === "paybill" ? "CustomerPayBillOnline" : "CustomerBuyGoodsOnline",
      stk_shortcode: draft.mpesa_shortcode || draft.stk_shortcode,
      stk_party_b: draft.mpesa_till_number || draft.mpesa_shortcode || draft.stk_party_b,
      stk_consumer_key: draft.mpesa_consumer_key || draft.stk_consumer_key,
      stk_consumer_secret: draft.mpesa_consumer_secret || draft.stk_consumer_secret,
    })
    toast.success("Copied C2B App to STK", "Now enter or verify your Lipa Na M-Pesa Passkey below, then Save.")
  }

  const handleProtectWebhookUrls = async (rotate = false) => {
    if (!draft) return
    const typedKey = manualWebhookKey.trim()
    if (!rotate && typedKey && typedKey.length < 8) {
      toast.error("Key Too Short", "Paste at least 8 characters from PowerShell or leave empty to auto-generate.")
      return
    }
    setProtectingWebhooks(true)
    try {
      const res = await fetch("/api/pay/station-config", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-db-schema": activeSchema,
        },
        body: JSON.stringify({
          action: "protect_webhooks",
          schema: activeSchema,
          stationId: draft.station_id,
          origin: appOrigin,
          customToken: !rotate && typedKey ? typedKey : undefined,
          rotate,
          confirmationUrl: draft.confirmation_url.trim(),
          validationUrl: draft.validation_url.trim(),
          stkCallbackUrl: draft.stk_callback_url.trim(),
        }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.success) {
        toast.error(
          "Protection Failed",
          json?.message || json?.error || `Server returned HTTP ${res.status}`
        )
        return
      }

      const updates = (json.stationUpdates || []) as Array<{
        station_id: number
        confirmation_url: string
        validation_url: string
        stk_callback_url: string
      }>

      for (const u of updates) {
        saveLocalExtendedMeta(u.station_id, {
          confirmation_url: u.confirmation_url,
          validation_url: u.validation_url,
          stk_callback_url: u.stk_callback_url,
        })
      }

      if (updates.length > 0) {
        setConfigs((prev) =>
          prev.map((c) => {
            const u = updates.find((item) => item.station_id === c.station_id)
            return u
              ? {
                  ...c,
                  confirmation_url: u.confirmation_url,
                  validation_url: u.validation_url,
                  stk_callback_url: u.stk_callback_url,
                }
              : c
          })
        )
      }

      const match = updates.find((u) => u.station_id === draft.station_id)
      if (match) {
        updateDraft({
          confirmation_url: match.confirmation_url,
          validation_url: match.validation_url,
          stk_callback_url: match.stk_callback_url,
        })
      }
      if (json.token) {
        setManualWebhookKey(String(json.token))
      }
      setWebhookSecStatus({
        configured: true,
        source: String(json.source || "db"),
        enforceStk: Boolean(json.enforceStk),
        enforceC2b: Boolean(json.enforceC2b),
        tokenPreview: json.token ? `${String(json.token).slice(0, 6)}...${String(json.token).slice(-4)}` : null,
      })

      if (json.envMismatchWarning) {
        toast.warning(
          "URLs Updated — Check Vercel Env Key",
          "Your Vercel DARAJA_WEBHOOK_SECRET differs from the key entered here. Either update Vercel or leave DARAJA_WEBHOOK_SECRET unset."
        )
      } else {
        toast.success(
          "Existing URLs Updated & Protected!",
          `Updated ${updates.length || 1} station(s) with ?token=. Click 'Register C2B URLs (v2)' below to sync the protected URLs with Safaricom.`
        )
      }
    } catch (err) {
      toast.error("Error", getErrorMessage(err, "Failed updating webhook URLs"))
    } finally {
      setProtectingWebhooks(false)
    }
  }

  const handleSaveCredentials = async () => {
    if (!draft || !supabase) return
    setSaving(true)
    try {
      const result = await saveStationC2BConfig(supabase, draft, activeSchema)
      setLastDbSaveResult(result)
      setConfigs((prev) => prev.map((c) => (c.station_id === draft.station_id ? { ...draft } : c)))
      toast.success(
        "C2B & STK Credentials Saved",
        result.separatedColumnsSaved
          ? `${draft.station_name} persisted to DB (stations + separated c2b_station_settings).`
          : `${draft.station_name} saved to stations table DB${result.profileTableSaved ? " + base profile" : ""}.`
      )
    } catch (err) {
      toast.error("Database Save Failed", getErrorMessage(err, "Could not update station M-Pesa settings"))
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
        "Missing C2B Credentials",
        "C2B Consumer Key, C2B Consumer Secret, and C2B Store/HO ShortCode are required."
      )
      return
    }

    setRegistering(true)
    setApiResult(null)
    try {
      if (supabase) {
        const resSave = await saveStationC2BConfig(supabase, draft, activeSchema)
        setLastDbSaveResult(resSave)
      }

      const res = await fetch("/api/pay/c2b-register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-db-schema": activeSchema,
        },
        body: JSON.stringify({
          action: "register",
          stationId: draft.station_id,
          schema: activeSchema,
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
      } else if (json.alreadyRegistered) {
        toast.info(
          "C2B Already Registered on Safaricom",
          "Safaricom Production locks C2B URLs after first registration. Your live Till callbacks remain active cleanly & STK Push stays protected by your Webhook Key."
        )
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

  const handleTestStkOAuth = async () => {
    if (!draft) return
    const key = (draft.stk_consumer_key || "").trim()
    const secret = (draft.stk_consumer_secret || "").trim()
    if (!key || !secret) {
      toast.error("Missing STK App Keys", "Enter STK Consumer Key and STK Consumer Secret first.")
      return
    }
    setTestingStkOauth(true)
    setApiResult(null)
    try {
      const res = await fetch("/api/pay/c2b-register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-db-schema": activeSchema,
        },
        body: JSON.stringify({
          action: "test_oauth",
          stationId: draft.station_id,
          schema: activeSchema,
          environment: draft.stk_environment,
          shortCode: draft.stk_shortcode.trim() || draft.mpesa_shortcode.trim(),
          consumerKey: key,
          consumerSecret: secret,
        }),
      })
      const json = (await res.json()) as Record<string, unknown>
      setApiResult(json)
      if (json.success) {
        toast.success("STK Push OAuth Verified", String(json.message || "Token issued"))
      } else {
        toast.error("STK OAuth Rejected", String(json.message || "Check STK Consumer Key & Secret"))
      }
    } catch (err) {
      toast.error("Test Failed", getErrorMessage(err, "Network error"))
    } finally {
      setTestingStkOauth(false)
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
          headers: {
            "Content-Type": "application/json",
            "x-db-schema": activeSchema,
          },
          body: JSON.stringify({
            action: "simulate",
            stationId: draft.station_id,
            schema: activeSchema,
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
        const schemaQuery = activeSchema !== "public" ? `&schema=${encodeURIComponent(activeSchema)}` : ""
        let pingTarget = `/api/pay/c2b-confirm?station_id=${draft.station_id}${schemaQuery}`
        try {
          const parsedUrl = new URL(draft.confirmation_url)
          if (parsedUrl.pathname.startsWith("/api/pay/")) {
            pingTarget = `${parsedUrl.pathname}${parsedUrl.search}`
          }
        } catch {
          // fallback to default query endpoint
        }
        const res = await fetch(pingTarget, { method: "GET" })
        const json = (await res.json()) as Record<string, unknown>
        setApiResult(json)
        if (res.ok) toast.success("Webhook Live", `Isolated endpoint active for station_id=${draft.station_id} (${activeSchema})`)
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
      toast.error("Validation Error", "Enter Station Name")
      return
    }

    setCreatingStation(true)
    try {
      const maxNum = configs.reduce((acc, s) => {
        const idx = s.station_code.toUpperCase().startsWith("TP")
          ? parseInt(s.station_code.slice(2), 10)
          : 0
        return Math.max(acc, Number.isFinite(idx) ? idx : 0, s.station_id)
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
          mpesa_passkey: newCustomer.stk_passkey.trim() || null,
          is_active: true,
          is_online: true,
        })
        .select()
        .single()

      if (insErr) throw insErr

      const newId = Number(inserted.station_id)
      if (activeSchema === "public") {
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
      }

      toast.success(
        "Branch Station Added",
        `${inserted.station_name} (${nextCode}, ID #${newId}) created inside schema "${activeSchema}".`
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
        stk_shortcode: "",
        stk_passkey: "",
      })
      await loadStations(newId)
    } catch (err) {
      toast.error("Creation Failed", getErrorMessage(err, "Could not create branch station"))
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
      <div className="flex items-center justify-center py-14 gap-2.5 text-[#0A224E] text-xs font-bold">
        <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
        Loading station C2B &amp; STK credentials from Supabase ({activeSchema})...
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* 1. Station Selector & Quick Add Branch Card (AlphaPlus Wave Style) */}
      <div className="relative rounded-[22px] bg-white border-[1.5px] border-[#93C5FD] shadow-[0_10px_28px_rgba(10,61,145,0.08)] overflow-hidden">
        <div className="p-4 sm:p-5 pb-6 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#22C55E] to-[#15803D] text-white flex items-center justify-center shadow-sm shrink-0">
                <Radio className="w-5 h-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm sm:text-base font-black text-[#0A224E]">
                    Select Station Profile
                  </h3>
                  <span className="px-2 py-0.5 rounded-full bg-[#EFF6FF] border border-[#93C5FD] text-[10px] font-extrabold text-[#1D4ED8]">
                    Schema: {activeSchema}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  M-Pesa C2B auto-receive and STK Push prompt credentials are separated below and saved cleanly to DB.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => loadStations()}
                className="px-3 py-1.5 rounded-full border border-[#BFDBFE] bg-[#F8FBFF] hover:bg-[#EFF6FF] text-[#0A224E] text-xs font-bold inline-flex items-center gap-1.5 transition"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#2563EB]" /> Refresh
              </button>
              <button
                type="button"
                onClick={() => setShowNewStationForm((v) => !v)}
                className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#042254] to-[#0F56C2] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition hover:opacity-95"
              >
                <Plus className="w-3.5 h-3.5" /> Add Branch Station
              </button>
            </div>
          </div>

          {showNewStationForm && (
            <form
              onSubmit={handleCreateNewCustomerStation}
              className="p-4 rounded-2xl bg-[#F8FBFF] border border-[#93C5FD] space-y-3"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-black text-[#0A224E] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#2563EB]" />
                  Add Branch Station inside Schema &quot;{activeSchema}&quot;
                </p>
                <button
                  type="button"
                  onClick={() => setShowNewStationForm(false)}
                  className="p-1 rounded-lg hover:bg-slate-200/70 text-slate-500"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  required
                  placeholder="Station Name * (e.g. KERICHO WELL 2)"
                  value={newCustomer.station_name}
                  onChange={(e) => setNewCustomer({ ...newCustomer, station_name: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-[#BFDBFE] bg-white text-xs font-bold text-[#0A224E]"
                />
                <input
                  type="text"
                  placeholder="City / Town"
                  value={newCustomer.city}
                  onChange={(e) => setNewCustomer({ ...newCustomer, city: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-[#BFDBFE] bg-white text-xs font-semibold"
                />
                <input
                  type="text"
                  placeholder="C2B Customer Till (e.g. 9969251)"
                  value={newCustomer.mpesa_till_number}
                  onChange={(e) => setNewCustomer({ ...newCustomer, mpesa_till_number: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-[#BFDBFE] bg-white text-xs font-mono font-bold"
                />
                <input
                  type="text"
                  placeholder="C2B HO / Store ShortCode"
                  value={newCustomer.mpesa_shortcode}
                  onChange={(e) => setNewCustomer({ ...newCustomer, mpesa_shortcode: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-[#BFDBFE] bg-white text-xs font-mono font-bold"
                />
                <input
                  type="text"
                  placeholder="C2B Consumer Key"
                  value={newCustomer.mpesa_consumer_key}
                  onChange={(e) => setNewCustomer({ ...newCustomer, mpesa_consumer_key: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-[#BFDBFE] bg-white text-xs font-mono"
                />
                <input
                  type="password"
                  placeholder="C2B Consumer Secret"
                  value={newCustomer.mpesa_consumer_secret}
                  onChange={(e) => setNewCustomer({ ...newCustomer, mpesa_consumer_secret: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-[#BFDBFE] bg-white text-xs font-mono"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewStationForm(false)}
                  className="px-3 py-1.5 rounded-full text-xs font-bold text-slate-600 hover:bg-slate-200/70"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingStation}
                  className="px-4 py-1.5 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  {creatingStation ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  Create Branch Station
                </button>
              </div>
            </form>
          )}

          {/* Compact Station Pills */}
          <div className="flex flex-wrap gap-2">
            {configs.map((st) => {
              const active = st.station_id === selectedStationId
              const hasClash = Boolean(clashes[st.station_id]?.length)
              return (
                <button
                  key={st.station_id}
                  type="button"
                  onClick={() => selectStation(st.station_id)}
                  className={`px-3 py-2 rounded-2xl border text-left transition flex items-center gap-2 ${
                    active
                      ? "bg-[#0A224E] text-white border-[#0A224E] shadow-md"
                      : "bg-[#F8FBFF] text-[#0A224E] border-[#BFDBFE] hover:border-[#2563EB]"
                  }`}
                >
                  <Building2 className={`w-3.5 h-3.5 ${active ? "text-emerald-400" : "text-[#2563EB]"}`} />
                  <div>
                    <p className="text-xs font-black leading-tight">{st.station_name}</p>
                    <p className={`text-[10px] font-mono ${active ? "text-sky-200" : "text-slate-500"}`}>
                      {st.station_code} • C2B Till: {st.mpesa_till_number || "—"} • STK SC: {st.stk_shortcode || "—"}
                    </p>
                  </div>
                  {hasClash && <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />}
                </button>
              )
            })}
          </div>

          {currentClashes.length > 0 && (
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                {currentClashes.map((w, i) => (
                  <p key={i} className="text-[11px] font-semibold">
                    {w}
                  </p>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="absolute inset-x-0 bottom-0">
          <ApkCardWave gradId="c2bStationPickerWave" />
        </div>
      </div>

      {draft && (
        <>
          {/* Exact APK M-Pesa Live Summary Strip */}
          <div className="rounded-[18px] bg-white border-[1.5px] border-[#BBF7D0] shadow-[0_6px_18px_rgba(22,163,74,0.08)] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#22C55E] to-[#15803D] text-white flex items-center justify-center shrink-0 shadow-sm">
                <Smartphone className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black text-[#0A224E]">M-Pesa Till</span>
                  <span className="w-2.5 h-2.5 rounded-full bg-[#22C55E] animate-pulse" />
                  <span className="text-xs font-black text-[#15803D]">
                    {draft.mpesa_till_number || "Not Set"}
                  </span>
                </div>
                <p className="text-[11px] font-semibold text-[#15803D]">
                  {draft.station_name} • C2B SC: {draft.mpesa_shortcode || "—"} | STK SC: {draft.stk_shortcode || "—"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {lastDbSaveResult && (
                <span
                  className={`px-2.5 py-1 rounded-full text-[10.5px] font-extrabold border inline-flex items-center gap-1 ${
                    lastDbSaveResult.separatedColumnsSaved
                      ? "bg-[#DCFCE7] border-[#86EFAC] text-[#15803D]"
                      : "bg-amber-50 border-amber-300 text-amber-800"
                  }`}
                >
                  <Database className="w-3 h-3" />
                  {lastDbSaveResult.separatedColumnsSaved
                    ? "DB Synced: Stations + Separated STK/C2B"
                    : "DB Saved to Stations (Run SQL below for full separation)"}
                </span>
              )}
              <button
                type="button"
                onClick={handleSaveCredentials}
                disabled={saving}
                className="px-4 py-2 rounded-full bg-gradient-to-r from-[#042254] via-[#0B46A2] to-[#042254] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-md hover:opacity-95 disabled:opacity-60"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                Save Both C2B &amp; STK to DB
              </button>
            </div>
          </div>

          {/* Upgrade SQL notice ONLY if c2b_station_settings or separated stk_* columns aren't in DB yet */}
          {lastDbSaveResult?.needsMigrationSql && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
              <div className="text-amber-950 space-y-0.5">
                <p className="font-black">
                  Stations row saved! One-time SQL needed for dedicated separated STK vs C2B profile table:
                </p>
                <p className="text-[11px] text-amber-800">
                  Run the SQL upgrade once in Supabase SQL Editor so separate STK Consumer Key/Secret &amp; ShortCode never overwrite C2B keys across browsers.
                </p>
              </div>
              <button
                type="button"
                onClick={() => copyText(SEPARATION_UPGRADE_SQL, "Separated STK+C2B SQL")}
                className="px-3.5 py-1.5 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0"
              >
                <Copy className="w-3.5 h-3.5" /> Copy Upgrade SQL
              </button>
            </div>
          )}

          {/* TWO CLEARLY SEPARATED CREDENTIAL CARDS SIDE BY SIDE / STACKED */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {/* ================================================================= */}
            {/* SECTION 1: M-PESA C2B CREDENTIALS (Auto-Receive & v2 Registration) */}
            {/* ================================================================= */}
            <div className="relative rounded-[22px] bg-white border-[1.5px] border-[#34D399] shadow-[0_12px_32px_rgba(22,163,74,0.08)] overflow-hidden">
              <div className="p-4 sm:p-5 pb-7 space-y-3.5">
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-emerald-100">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#22C55E] to-[#15803D] text-white flex items-center justify-center shadow-sm">
                      <Radio className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider text-[#15803D]">
                        Section 1 • C2B Credentials
                      </span>
                      <h3 className="text-sm font-black text-[#0A224E]">
                        M-Pesa C2B (Till / Paybill Receiver &amp; v2 URLs)
                      </h3>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-[#ECFDF5] border border-[#86EFAC] text-[10px] font-extrabold text-[#15803D]">
                    {draft.register_version.toUpperCase()} API
                  </span>
                </div>

                {/* C2B Environment, Register API, Channel */}
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10.5px] font-bold text-[#0A224E] mb-1">C2B Env</label>
                    <select
                      value={draft.daraja_environment}
                      onChange={(e) =>
                        updateDraft({ daraja_environment: e.target.value as DarajaEnvironment })
                      }
                      className="w-full px-2.5 py-1.5 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-bold text-[#0A224E]"
                    >
                      <option value="production">Production</option>
                      <option value="sandbox">Sandbox</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-bold text-[#0A224E] mb-1">Daraja Reg</label>
                    <select
                      value={draft.register_version}
                      onChange={(e) =>
                        updateDraft({ register_version: e.target.value as DarajaRegisterVersion })
                      }
                      className="w-full px-2.5 py-1.5 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-bold text-[#0A224E]"
                    >
                      <option value="v2">v2 (Latest)</option>
                      <option value="v1">v1 (Legacy)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-bold text-[#0A224E] mb-1">Channel</label>
                    <select
                      value={draft.c2b_channel}
                      onChange={(e) =>
                        updateDraft({ c2b_channel: e.target.value as C2BChannelType })
                      }
                      className="w-full px-2.5 py-1.5 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-bold text-[#0A224E]"
                    >
                      <option value="buy_goods">Buy Goods Till</option>
                      <option value="paybill">Paybill</option>
                    </select>
                  </div>
                </div>

                {/* C2B ShortCode & Display Till */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10.5px] font-bold text-[#0A224E] mb-1">
                      C2B Store / HO ShortCode *
                    </label>
                    <input
                      type="text"
                      value={draft.mpesa_shortcode}
                      onChange={(e) => updateDraft({ mpesa_shortcode: e.target.value })}
                      placeholder="e.g. 9969251 or HO No."
                      className="w-full px-3 py-2 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-mono font-bold text-[#0A224E] focus:bg-white focus:outline-none focus:border-[#16A34A]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-bold text-[#0A224E] mb-1">
                      Customer Display Till (APK)
                    </label>
                    <input
                      type="text"
                      value={draft.mpesa_till_number}
                      onChange={(e) => updateDraft({ mpesa_till_number: e.target.value })}
                      placeholder="Shown on APK Till strip"
                      className="w-full px-3 py-2 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-mono font-bold text-[#0A224E] focus:bg-white focus:outline-none focus:border-[#16A34A]"
                    />
                  </div>
                </div>

                {/* C2B Consumer Key & Secret */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10.5px] font-bold text-[#0A224E] mb-1">
                      C2B Consumer Key *
                    </label>
                    <div className="relative">
                      <input
                        type={showC2BKey ? "text" : "password"}
                        value={draft.mpesa_consumer_key}
                        onChange={(e) => updateDraft({ mpesa_consumer_key: e.target.value })}
                        placeholder="Daraja C2B Consumer Key"
                        className="w-full pl-3 pr-8 py-2 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-mono text-[#0A224E]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowC2BKey((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0A224E]"
                      >
                        {showC2BKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-bold text-[#0A224E] mb-1">
                      C2B Consumer Secret *
                    </label>
                    <div className="relative">
                      <input
                        type={showC2BSecret ? "text" : "password"}
                        value={draft.mpesa_consumer_secret}
                        onChange={(e) => updateDraft({ mpesa_consumer_secret: e.target.value })}
                        placeholder="Daraja C2B Consumer Secret"
                        className="w-full pl-3 pr-8 py-2 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-mono text-[#0A224E]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowC2BSecret((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0A224E]"
                      >
                        {showC2BSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>

                {/* C2B Confirmation & Validation URLs */}
                <div className="p-3 rounded-2xl bg-[#F8FBFF] border border-[#BFDBFE] space-y-2">
                  {/* Auto / Custom Webhook Key Security Shield */}
                  <div className="p-2.5 rounded-xl bg-white border border-emerald-200 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-black text-slate-900 flex items-center gap-1.5">
                          <ShieldCheck className={`w-3.5 h-3.5 ${webhookSecStatus?.configured ? "text-emerald-600" : "text-amber-500"}`} />
                          Callback Webhook Security:{" "}
                          <span className={webhookSecStatus?.configured ? "text-emerald-700" : "text-amber-700"}>
                            {webhookSecStatus?.configured
                              ? `Key Active (${webhookSecStatus.tokenPreview || "Protected"})`
                              : "Unprotected (Open URL)"}
                          </span>
                        </p>
                        <p className="text-[10px] text-slate-500 mt-0.5">
                          {webhookSecStatus?.configured
                            ? webhookSecStatus.enforceC2b
                              ? "STK & C2B callbacks verify ?token= before saving to DB."
                              : "STK protected now. Click 'Register C2B URLs (v2)' below to push the ?token= URLs to Safaricom."
                            : "Paste your PowerShell webhook key below (or leave blank to auto-generate), then click to append ?token= onto your existing URLs."}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <div className="relative flex-1 min-w-[200px]">
                        <input
                          type={showWebhookKey ? "text" : "password"}
                          value={manualWebhookKey}
                          onChange={(e) => setManualWebhookKey(e.target.value)}
                          placeholder="Paste PowerShell key (optional) or leave empty to auto-generate..."
                          className="w-full pl-2.5 pr-14 py-1.5 rounded-lg border border-[#BFDBFE] bg-[#F8FBFF] text-[11px] font-mono text-[#0A224E]"
                        />
                        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                          {manualWebhookKey && (
                            <button
                              type="button"
                              onClick={() => copyText(manualWebhookKey, "Webhook Key")}
                              className="text-[10px] font-bold text-blue-600 hover:underline"
                            >
                              Copy
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setShowWebhookKey((v) => !v)}
                            className="text-slate-400 hover:text-[#0A224E]"
                          >
                            {showWebhookKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={protectingWebhooks}
                        onClick={() => handleProtectWebhookUrls(false)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-extrabold inline-flex items-center gap-1 disabled:opacity-60"
                      >
                        {protectingWebhooks ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <KeyRound className="w-3 h-3" />
                        )}
                        {manualWebhookKey.trim()
                          ? "Apply Key & Update URLs"
                          : "Auto-Generate & Update URLs"}
                      </button>
                      {webhookSecStatus?.configured && (
                        <button
                          type="button"
                          disabled={protectingWebhooks}
                          onClick={() => handleProtectWebhookUrls(true)}
                          className="px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold"
                        >
                          Rotate Key
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-black text-[#0A224E] flex items-center gap-1">
                      <Link2 className="w-3.5 h-3.5 text-[#15803D]" /> C2B Callback URLs (No Reserved Words)
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => applyWebhookPreset("clean")}
                        className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold hover:bg-emerald-200"
                      >
                        Clean Path (No ?/&amp;)
                      </button>
                      <button
                        type="button"
                        onClick={() => applyWebhookPreset("vercel")}
                        className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[10px] font-bold hover:bg-sky-200"
                      >
                        Query URLs
                      </button>
                      <button
                        type="button"
                        onClick={() => applyWebhookPreset("supabase_edge")}
                        className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-bold hover:bg-slate-300"
                      >
                        Edge Legacy
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-[10px] font-bold text-slate-500 mb-0.5">
                      <span>Confirmation URL</span>
                      <button
                        type="button"
                        onClick={() => copyText(draft.confirmation_url, "Confirmation URL")}
                        className="text-[#1D4ED8] hover:underline"
                      >
                        Copy
                      </button>
                    </div>
                    <input
                      type="url"
                      value={draft.confirmation_url}
                      onChange={(e) => updateDraft({ confirmation_url: e.target.value })}
                      className={`w-full px-2.5 py-1.5 rounded-lg border text-[11px] font-mono bg-white ${
                        urlValidationConf.valid ? "border-[#BFDBFE]" : "border-rose-400"
                      }`}
                    />
                    {!urlValidationConf.valid && (
                      <p className="text-[10px] text-rose-600 font-bold mt-0.5">{urlValidationConf.reason}</p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="sm:col-span-2">
                      <span className="block text-[10px] font-bold text-slate-500 mb-0.5">
                        Validation URL
                      </span>
                      <input
                        type="url"
                        value={draft.validation_url}
                        onChange={(e) => updateDraft({ validation_url: e.target.value })}
                        className={`w-full px-2.5 py-1.5 rounded-lg border text-[11px] font-mono bg-white ${
                          urlValidationVal.valid ? "border-[#BFDBFE]" : "border-rose-400"
                        }`}
                      />
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold text-slate-500 mb-0.5">
                        Response Type
                      </span>
                      <select
                        value={draft.response_type}
                        onChange={(e) =>
                          updateDraft({ response_type: e.target.value as C2BResponseType })
                        }
                        className="w-full px-2 py-1.5 rounded-lg border border-[#BFDBFE] bg-white text-[11px] font-bold"
                      >
                        <option value="Completed">Completed</option>
                        <option value="Cancelled">Cancelled</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* C2B Action Buttons */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSaveCredentials}
                    className="px-3.5 py-2 rounded-full bg-[#0A224E] hover:bg-[#0D3270] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-60"
                  >
                    {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    Save C2B
                  </button>
                  <button
                    type="button"
                    disabled={registering}
                    onClick={handleRegisterDarajaUrls}
                    className="flex-1 min-w-[165px] px-4 py-2 rounded-full bg-gradient-to-r from-[#16A34A] to-[#059669] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm hover:opacity-95 disabled:opacity-60"
                  >
                    {registering ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    Register C2B URLs ({draft.register_version})
                  </button>
                  <button
                    type="button"
                    disabled={simulating}
                    onClick={handleSimulateOrPing}
                    className="px-3.5 py-2 rounded-full border border-[#BFDBFE] bg-[#F8FBFF] hover:bg-[#EFF6FF] text-[#0A224E] text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    {simulating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5 text-[#2563EB]" />}
                    {draft.daraja_environment === "sandbox" ? "Simulate" : "Ping C2B"}
                  </button>
                </div>

                <p className="text-[10.5px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-1.5">
                  <strong>C2B Only (No STK Needed):</strong> Mobile APK &amp; Web C2B read Section 1 + your station DB directly — Section 2 STK is optional.
                </p>

                {draft.last_register_status && (
                  <p className="text-[10.5px] font-semibold text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5">
                    Last C2B Registration: <strong>{draft.last_register_status}</strong>
                  </p>
                )}
              </div>
              <div className="absolute inset-x-0 bottom-0">
                <ApkCardWave gradId="c2bCardWave" />
              </div>
            </div>

            {/* ================================================================= */}
            {/* SECTION 2: M-PESA STK PUSH CREDENTIALS (Lipa Na M-Pesa Express)   */}
            {/* ================================================================= */}
            <div className="relative rounded-[22px] bg-white border-[1.5px] border-[#93C5FD] shadow-[0_12px_32px_rgba(10,61,145,0.09)] overflow-hidden">
              <div className="p-4 sm:p-5 pb-7 space-y-3.5">
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-blue-100">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#2563EB] to-[#0A224E] text-white flex items-center justify-center shadow-sm">
                      <Zap className="w-4 h-4 text-sky-300" />
                    </div>
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider text-[#1D4ED8]">
                        Section 2 • STK Push Credentials
                      </span>
                      <h3 className="text-sm font-black text-[#0A224E]">
                        M-Pesa STK Push (Lipa Na M-Pesa Express Prompt)
                      </h3>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyC2BToStk}
                    className="px-2.5 py-1 rounded-full bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#93C5FD] text-[10px] font-extrabold text-[#1D4ED8]"
                    title="Copy C2B Key/Secret/ShortCode into STK fields"
                  >
                    Copy from C2B
                  </button>
                </div>

                {/* STK Environment & TransactionType */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10.5px] font-bold text-[#0A224E] mb-1">
                      STK Environment
                    </label>
                    <select
                      value={draft.stk_environment}
                      onChange={(e) =>
                        updateDraft({ stk_environment: e.target.value as DarajaEnvironment })
                      }
                      className="w-full px-2.5 py-1.5 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-bold text-[#0A224E]"
                    >
                      <option value="production">Production (Live)</option>
                      <option value="sandbox">Sandbox</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-bold text-[#0A224E] mb-1">
                      STK TransactionType
                    </label>
                    <select
                      value={draft.stk_transaction_type}
                      onChange={(e) =>
                        updateDraft({
                          stk_transaction_type: e.target.value as
                            | "CustomerBuyGoodsOnline"
                            | "CustomerPayBillOnline",
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-bold text-[#0A224E]"
                    >
                      <option value="CustomerBuyGoodsOnline">CustomerBuyGoodsOnline (Till)</option>
                      <option value="CustomerPayBillOnline">CustomerPayBillOnline (Paybill)</option>
                    </select>
                  </div>
                </div>

                {/* STK BusinessShortCode & PartyB */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10.5px] font-bold text-[#0A224E] mb-1">
                      STK BusinessShortCode (HO / Store) *
                    </label>
                    <input
                      type="text"
                      value={draft.stk_shortcode}
                      onChange={(e) => updateDraft({ stk_shortcode: e.target.value })}
                      placeholder="e.g. HO ShortCode"
                      className="w-full px-3 py-2 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-mono font-bold text-[#0A224E] focus:bg-white focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-bold text-[#0A224E] mb-1">
                      STK PartyB / Till Receiver *
                    </label>
                    <input
                      type="text"
                      value={draft.stk_party_b}
                      onChange={(e) => updateDraft({ stk_party_b: e.target.value })}
                      placeholder="Till No. (or same as SC)"
                      className="w-full px-3 py-2 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-mono font-bold text-[#0A224E] focus:bg-white focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                </div>

                {/* STK Consumer Key & Secret */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10.5px] font-bold text-[#0A224E] mb-1">
                      STK Consumer Key *
                    </label>
                    <div className="relative">
                      <input
                        type={showStkKey ? "text" : "password"}
                        value={draft.stk_consumer_key}
                        onChange={(e) => updateDraft({ stk_consumer_key: e.target.value })}
                        placeholder="Daraja STK Consumer Key"
                        className="w-full pl-3 pr-8 py-2 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-mono text-[#0A224E]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowStkKey((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0A224E]"
                      >
                        {showStkKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-bold text-[#0A224E] mb-1">
                      STK Consumer Secret *
                    </label>
                    <div className="relative">
                      <input
                        type={showStkSecret ? "text" : "password"}
                        value={draft.stk_consumer_secret}
                        onChange={(e) => updateDraft({ stk_consumer_secret: e.target.value })}
                        placeholder="Daraja STK Consumer Secret"
                        className="w-full pl-3 pr-8 py-2 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-mono text-[#0A224E]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowStkSecret((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0A224E]"
                      >
                        {showStkSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>

                {/* STK Online Passkey */}
                <div>
                  <label className="block text-[10.5px] font-bold text-[#0A224E] mb-1 flex items-center gap-1">
                    <KeyRound className="w-3 h-3 text-[#2563EB]" /> Lipa Na M-Pesa Online Passkey (STK Only) *
                  </label>
                  <div className="relative">
                    <input
                      type={showStkPasskey ? "text" : "password"}
                      value={draft.stk_passkey}
                      onChange={(e) =>
                        updateDraft({ stk_passkey: e.target.value, mpesa_passkey: e.target.value })
                      }
                      placeholder="Safaricom Daraja STK Passkey"
                      className="w-full pl-3 pr-8 py-2 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-mono text-[#0A224E]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowStkPasskey((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0A224E]"
                    >
                      {showStkPasskey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                {/* STK Callback URL */}
                <div className="p-3 rounded-2xl bg-[#F8FBFF] border border-[#BFDBFE] space-y-1.5">
                  <div className="flex justify-between items-center">
                    <span className="text-[10.5px] font-black text-[#0A224E]">
                      STK Push Callback URL
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText(draft.stk_callback_url, "STK Callback URL")}
                      className="text-[10px] font-bold text-[#1D4ED8] hover:underline"
                    >
                      Copy URL
                    </button>
                  </div>
                  <input
                    type="url"
                    value={draft.stk_callback_url}
                    onChange={(e) => updateDraft({ stk_callback_url: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#BFDBFE] bg-white text-[11px] font-mono"
                  />
                </div>

                {/* STK Action Buttons */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSaveCredentials}
                    className="flex-1 min-w-[165px] px-4 py-2 rounded-full bg-gradient-to-r from-[#042254] via-[#0B46A2] to-[#042254] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm hover:opacity-95 disabled:opacity-60"
                  >
                    {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    Save STK &amp; C2B to DB
                  </button>
                  <button
                    type="button"
                    disabled={testingStkOauth}
                    onClick={handleTestStkOAuth}
                    className="px-3.5 py-2 rounded-full border border-[#93C5FD] bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#0A224E] text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    {testingStkOauth ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5 text-[#16A34A]" />}
                    Verify STK OAuth
                  </button>
                </div>

                <p className="text-[10.5px] text-slate-500 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                  Keeping STK keys separate lets you run STK Express &amp; C2B Till on different Safaricom Daraja apps or ShortCodes cleanly.
                </p>
              </div>
              <div className="absolute inset-x-0 bottom-0">
                <ApkCardWave gradId="stkCardWave" />
              </div>
            </div>
          </div>

          {/* Live Daraja Response Terminal */}
          {apiResult && (
            <div className="rounded-2xl bg-[#071836] text-slate-100 p-4 border border-[#1E3A8A] space-y-2 shadow-md">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold flex items-center gap-1.5 text-sky-300">
                  <Terminal className="w-4 h-4" /> Safaricom Daraja Gateway Response
                </span>
                <button
                  type="button"
                  onClick={() => setApiResult(null)}
                  className="text-slate-400 hover:text-white"
                >
                  Dismiss
                </button>
              </div>
              <pre className="text-[11px] font-mono whitespace-pre-wrap text-emerald-200 max-h-56 overflow-auto">
                {JSON.stringify(apiResult, null, 2)}
              </pre>
            </div>
          )}
        </>
      )}
    </div>
  )
}
