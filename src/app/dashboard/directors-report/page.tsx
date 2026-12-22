"use client"

import React, { useState } from "react"
import Link from "next/link"
import { FileText, Printer, BarChart3, ShieldAlert, ArrowRight, Sparkles } from "lucide-react"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { DirectorsReportModal } from "@/components/reports/directors-report-modal"

export default function DirectorsReportPage() {
  const [modalOpen, setModalOpen] = useState(true)

  return (
    <DashboardLayout>
      <div className="space-y-5 pb-10">
        <div
          className="rounded-2xl border border-blue-200/80 bg-white/95 shadow-sm p-5 md:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
        >
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#0A224E] to-[#1D4ED8] text-white flex items-center justify-center shadow-md shrink-0">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[#0A224E] text-[10px] font-extrabold uppercase tracking-wider mb-1">
                <Sparkles className="w-3 h-3 text-blue-600" />
                Boardroom &amp; Forecourt Audit
              </div>
              <h1 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight">
                Directors Executive, Datewise, Shiftwise &amp; Thermal Brief
              </h1>
              <p className="text-xs md:text-sm text-slate-600 mt-0.5">
                Consolidated station dips valuation, manual pump meters, nozzle A/B dispatches, LPG &amp; lubricants,
                gross margin, M-Pesa/cash variance, 80mm/58mm thermal slip, A4 PDF, 6-sheet Excel &amp; WhatsApp brief.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              type="button"
              onClick={() => setModalOpen(true)}
              className="bg-gradient-to-r from-[#0A224E] to-[#1D4ED8] hover:from-[#081A3D] hover:to-[#1E40AF] text-white font-bold shadow-sm"
            >
              <Printer className="w-4 h-4 mr-2" />
              Open Directors Brief &amp; Thermal
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="text-left rounded-2xl border border-slate-200 bg-white p-4 hover:border-blue-400 hover:shadow-md transition"
          >
            <p className="text-[11px] font-extrabold uppercase text-blue-700">1. Launch Report Workspace</p>
            <h2 className="text-sm font-black text-slate-900 mt-1">Executive Brief, Datewise &amp; 80mm Thermal</h2>
            <p className="text-xs text-slate-600 mt-1">
              Click to open the full Directors Brief with Datewise, Shiftwise, Nozzle A/B &amp; WhatsApp tabs.
            </p>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 mt-3">
              Open Modal <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </button>

          <Link
            href="/dashboard/reports"
            className="rounded-2xl border border-slate-200 bg-white p-4 hover:border-emerald-400 hover:shadow-md transition"
          >
            <p className="text-[11px] font-extrabold uppercase text-emerald-700">2. Also Available In</p>
            <h2 className="text-sm font-black text-slate-900 mt-1 flex items-center gap-1.5">
              <BarChart3 className="w-4 h-4 text-emerald-600" />
              Reports Center
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              Look for the <strong>Directors Brief / Thermal</strong> button in the header of Reports.
            </p>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 mt-3">
              Go to Reports <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </Link>

          <Link
            href="/dashboard/stock-tracking"
            className="rounded-2xl border border-slate-200 bg-white p-4 hover:border-indigo-400 hover:shadow-md transition"
          >
            <p className="text-[11px] font-extrabold uppercase text-indigo-700">3. Also Available In</p>
            <h2 className="text-sm font-black text-slate-900 mt-1 flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-indigo-600" />
              Stock Tracking
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              Look for the <strong>Directors Brief</strong> button beside Tank Dips &amp; Nozzle balances.
            </p>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-indigo-700 mt-3">
              Go to Stock Tracking <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </Link>
        </div>
      </div>

      <DirectorsReportModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
      />
    </DashboardLayout>
  )
}
