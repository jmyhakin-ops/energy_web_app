"use client"

import React, { useEffect, useMemo, useState } from "react"
import {
  CheckCircle2,
  Copy,
  Database,
  Download,
  ExternalLink,
  Layers,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react"
import { toast } from "@/components/ui/toast"
import {
  getActiveDbSchema,
  setActiveDbSchema,
  sanitizeDbSchema,
} from "@/lib/supabase"
import {
  generateIsolatedTenantSchemaSQL,
  normalizeSchemaSlug,
} from "@/lib/tenant-schema-sql"

function CardBottomWave({ gradId }: { gradId: string }) {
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

export function TenantDatabaseTab() {
  const [activeSchema, setActiveSchema] = useState("public")
  const [switchInput, setSwitchInput] = useState("public")

  const [form, setForm] = useState({
    schemaName: "stn_eldoret",
    stationName: "ELDORET HIGHWAY STATION",
    stationCode: "ELD01",
    city: "Eldoret",
    mpesaShortcode: "",
    mpesaTillNumber: "",
    adminFullName: "Eldoret Station Admin",
    adminUsername: "eldoret_admin",
    adminPassword: "ChangeMe@2026",
  })

  useEffect(() => {
    const cur = getActiveDbSchema()
    setActiveSchema(cur)
    setSwitchInput(cur)
  }, [])

  const cleanSlug = useMemo(() => normalizeSchemaSlug(form.schemaName), [form.schemaName])

  const generatedSql = useMemo(
    () =>
      generateIsolatedTenantSchemaSQL({
        ...form,
        schemaName: cleanSlug,
      }),
    [form, cleanSlug]
  )

  const handleCopySql = () => {
    navigator.clipboard.writeText(generatedSql)
    toast.success(
      "SQL Script Copied",
      `Run in Supabase SQL Editor, then add "${cleanSlug}" under Project Settings -> Data API -> Exposed schemas.`
    )
  }

  const handleDownloadSql = () => {
    const blob = new Blob([generatedSql], { type: "text/sql;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `alpha_energy_schema_${cleanSlug}.sql`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    toast.success("SQL Downloaded", `alpha_energy_schema_${cleanSlug}.sql`)
  }

  const handleSwitchWorkspace = (target: string) => {
    const clean = sanitizeDbSchema(target)
    setActiveDbSchema(clean)
    setActiveSchema(clean)
    setSwitchInput(clean)
    toast.success("Workspace Switched", `Reloading portal on schema "${clean}"...`)
    window.setTimeout(() => window.location.reload(), 350)
  }

  return (
    <div className="space-y-4">
      {/* Architecture Clarity Banner: Same Supabase, Zero Clashes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        <div className="relative rounded-[20px] bg-white border-[1.5px] border-[#93C5FD] shadow-[0_8px_24px_rgba(10,61,145,0.08)] overflow-hidden">
          <div className="p-4 pb-6 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#3B82F6] to-[#1D4ED8] text-white flex items-center justify-center shadow-sm">
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#1D4ED8]">
                    Option A • Same Tables
                  </span>
                  <h3 className="text-sm font-black text-[#0A224E]">
                    Multi-Branch (Shared Company)
                  </h3>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-blue-50 border border-[#BFDBFE] text-[10px] font-bold text-[#1D4ED8]">
                station_id
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Adding stations under <strong>public</strong> separates pumps, shifts, sales &amp; C2B receipts by <code>station_id</code>, while <strong>sharing</strong> the same fuel prices, lubricants catalog, staff list, and credit customers.
            </p>
          </div>
          <div className="absolute inset-x-0 bottom-0">
            <CardBottomWave gradId="tenantOptAWave" />
          </div>
        </div>

        <div className="relative rounded-[20px] bg-white border-[1.5px] border-[#34D399] shadow-[0_8px_24px_rgba(22,163,74,0.09)] overflow-hidden">
          <div className="p-4 pb-6 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#16A34A] to-[#059669] text-white flex items-center justify-center shadow-sm">
                  <Database className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#15803D]">
                    Option B • Independent Tables (Recommended for New Customer)
                  </span>
                  <h3 className="text-sm font-black text-[#0A224E]">
                    Dedicated PostgreSQL Schema (Same Supabase)
                  </h3>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-[#86EFAC] text-[10px] font-bold text-[#15803D]">
                100% Isolated
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Creates a brand-new set of 20 independent tables inside its own PostgreSQL schema (e.g. <code>stn_eldoret.sales</code>, <code>stn_eldoret.users_new</code>, <code>stn_eldoret.fuel_types</code>) on your existing Supabase billing plan — <strong>zero table clashes</strong> with <code>public</code>!
            </p>
          </div>
          <div className="absolute inset-x-0 bottom-0">
            <CardBottomWave gradId="tenantOptBWave" />
          </div>
        </div>
      </div>

      {/* Live Workspace Schema Switcher Bar (matching APK M-Pesa Till Strip) */}
      <div className="rounded-[18px] bg-white border-[1.5px] border-[#BBF7D0] shadow-[0_6px_18px_rgba(22,163,74,0.07)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#22C55E] to-[#15803D] text-white flex items-center justify-center shrink-0 shadow-sm">
            <Database className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-black text-[#0A224E]">Active Database Schema</span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#DCFCE7] border border-[#86EFAC] text-[10.5px] font-extrabold text-[#15803D]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse" />
                {activeSchema}
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              Web App &amp; API routes isolate all queries to this schema via Supabase Data API profiles.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={switchInput}
            onChange={(e) => setSwitchInput(e.target.value)}
            placeholder="public or stn_eldoret"
            className="w-44 px-3 py-1.5 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-bold text-[#0A224E] focus:outline-none focus:border-[#2563EB]"
          />
          <button
            type="button"
            onClick={() => handleSwitchWorkspace(switchInput)}
            className="px-3.5 py-1.5 rounded-full bg-[#0A224E] hover:bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center gap-1.5 transition shadow-sm"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Switch Workspace
          </button>
          {activeSchema !== "public" && (
            <button
              type="button"
              onClick={() => handleSwitchWorkspace("public")}
              className="px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
            >
              Back to public
            </button>
          )}
        </div>
      </div>

      {/* Interactive 1-Click Schema Generator Card */}
      <div className="relative rounded-[22px] bg-white border-[1.5px] border-[#93C5FD] shadow-[0_12px_32px_rgba(10,61,145,0.10)] overflow-hidden">
        <div className="p-4 sm:p-5 pb-7 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0A224E] to-[#1D4ED8] text-white flex items-center justify-center shadow-sm">
                <Sparkles className="w-4 h-4 text-sky-300" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-black text-[#0A224E]">
                  Provision Brand-New Customer Schema in Same Supabase
                </h3>
                <p className="text-[11px] text-slate-500">
                  Fill customer details below — generates clean SQL with independent tables, fuel catalog, initial admin &amp; C2B/STK config.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopySql}
                className="px-3.5 py-1.5 rounded-full bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#93C5FD] text-[#0A224E] text-xs font-extrabold inline-flex items-center gap-1.5 transition"
              >
                <Copy className="w-3.5 h-3.5 text-[#1D4ED8]" /> Copy SQL
              </button>
              <button
                type="button"
                onClick={handleDownloadSql}
                className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#042254] to-[#0F56C2] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition hover:opacity-95"
              >
                <Download className="w-3.5 h-3.5" /> Download .sql
              </button>
            </div>
          </div>

          {/* Compact Parameter Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-[#0A224E] mb-1">
                PostgreSQL Schema Slug *
              </label>
              <input
                type="text"
                value={form.schemaName}
                onChange={(e) => setForm({ ...form, schemaName: e.target.value })}
                placeholder="e.g. stn_eldoret"
                className="w-full px-3 py-2 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-mono font-bold text-[#0A224E] focus:bg-white focus:outline-none focus:border-[#2563EB]"
              />
              <span className="text-[10px] text-slate-400">Normalized: {cleanSlug}</span>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#0A224E] mb-1">
                Customer Station Name *
              </label>
              <input
                type="text"
                value={form.stationName}
                onChange={(e) => setForm({ ...form, stationName: e.target.value })}
                placeholder="ELDORET HIGHWAY STATION"
                className="w-full px-3 py-2 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-bold text-[#0A224E] focus:bg-white focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#0A224E] mb-1">
                Station Code &amp; City
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={form.stationCode}
                  onChange={(e) => setForm({ ...form, stationCode: e.target.value })}
                  placeholder="ELD01"
                  className="w-full px-2.5 py-2 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-mono font-bold text-[#0A224E]"
                />
                <input
                  type="text"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  placeholder="Eldoret"
                  className="w-full px-2.5 py-2 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-semibold text-[#0A224E]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#0A224E] mb-1">
                M-Pesa Store ShortCode (Optional)
              </label>
              <input
                type="text"
                value={form.mpesaShortcode}
                onChange={(e) => setForm({ ...form, mpesaShortcode: e.target.value })}
                placeholder="e.g. 522533"
                className="w-full px-3 py-2 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-mono font-bold text-[#0A224E]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#0A224E] mb-1">
                M-Pesa Customer Till (Optional)
              </label>
              <input
                type="text"
                value={form.mpesaTillNumber}
                onChange={(e) => setForm({ ...form, mpesaTillNumber: e.target.value })}
                placeholder="e.g. 4099881"
                className="w-full px-3 py-2 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-mono font-bold text-[#0A224E]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#0A224E] mb-1">
                Initial Admin Login (User / Pass)
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={form.adminUsername}
                  onChange={(e) => setForm({ ...form, adminUsername: e.target.value })}
                  placeholder="eldoret_admin"
                  className="w-full px-2.5 py-2 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-semibold text-[#0A224E]"
                />
                <input
                  type="text"
                  value={form.adminPassword}
                  onChange={(e) => setForm({ ...form, adminPassword: e.target.value })}
                  placeholder="Password"
                  className="w-full px-2.5 py-2 rounded-xl border border-[#BFDBFE] bg-[#F8FBFF] text-xs font-mono text-[#0A224E]"
                />
              </div>
            </div>
          </div>

          {/* 3-Step Isolation Guide */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            <div className="p-3 rounded-2xl bg-[#F8FBFF] border border-[#BFDBFE] space-y-1">
              <p className="text-[11px] font-black text-[#0A224E] flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" /> 1. Execute SQL in Supabase
              </p>
              <p className="text-[10.5px] text-slate-600">
                Paste copied SQL into Supabase Dashboard → <strong>SQL Editor</strong> and click Run. Creates all 20 independent tables under <code>{cleanSlug}</code>.
              </p>
            </div>
            <div className="p-3 rounded-2xl bg-[#F8FBFF] border border-[#BFDBFE] space-y-1">
              <p className="text-[11px] font-black text-[#0A224E] flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#2563EB]" /> 2. Expose Schema in Data API
              </p>
              <p className="text-[10.5px] text-slate-600">
                Open Supabase → <strong>Project Settings → Data API → Exposed schemas</strong> and add <code>{cleanSlug}</code>, then Save.
              </p>
            </div>
            <div className="p-3 rounded-2xl bg-[#F8FBFF] border border-[#BFDBFE] space-y-1">
              <p className="text-[11px] font-black text-[#0A224E] flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[#0A224E]" /> 3. Login &amp; Register C2B
              </p>
              <p className="text-[10.5px] text-slate-600">
                On Web Login (footer <code>DB:</code> pill) or Android APK Login, enter <code>{cleanSlug}</code>. Its C2B URL automatically appends <code>&amp;schema={cleanSlug}</code>!
              </p>
            </div>
          </div>

          {/* Isolated Webhook & Direct Customer Login URL Preview for This Tenant */}
          <div className="p-3 rounded-2xl bg-[#ECFDF5] border border-[#86EFAC] space-y-2 text-[11px]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="text-[#14532D] font-semibold">
                Direct Customer Login Link: <code className="font-mono font-bold">https://energy-web-app-sage.vercel.app/login?db={cleanSlug}</code>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(
                    `https://energy-web-app-sage.vercel.app/login?db=${cleanSlug}`
                  )
                  toast.success("Login Link Copied", `Opens Login straight on schema "${cleanSlug}"`)
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[#86EFAC] font-extrabold text-[#15803D] hover:bg-emerald-50 shrink-0"
              >
                <Copy className="w-3 h-3" /> Copy Login Link
              </button>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1.5 border-t border-[#BBF7D0]">
              <div className="text-[#14532D] font-semibold">
                Isolated C2B Webhook URL: <code className="font-mono font-bold">https://energy-web-app-sage.vercel.app/api/pay/c2b-confirm?station_id=1&amp;schema={cleanSlug}</code>
              </div>
              <a
                href="https://supabase.com/dashboard"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-extrabold text-[#15803D] hover:underline shrink-0"
              >
                Open Supabase <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          {/* Compact Scrollable SQL Output */}
          <pre className="max-h-56 overflow-auto rounded-2xl bg-[#071836] text-sky-100 p-3.5 text-[10.5px] leading-relaxed font-mono border border-[#1E3A8A]">
            {generatedSql}
          </pre>
        </div>

        <div className="absolute inset-x-0 bottom-0">
          <CardBottomWave gradId="tenantGenCardWave" />
        </div>
      </div>
    </div>
  )
}
