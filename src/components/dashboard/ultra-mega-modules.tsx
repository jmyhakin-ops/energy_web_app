"use client"

import React from "react"
import Link from "next/link"
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  Calculator,
  CheckCircle2,
  Clock,
  CreditCard,
  Droplet,
  FileText,
  Fuel,
  Landmark,
  Layers,
  Link2Off,
  Package,
  Play,
  Printer,
  Receipt,
  ShoppingBag,
  Sun,
  Moon,
  Truck,
  Users,
  Wallet,
} from "lucide-react"
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts"
import { formatCurrency, formatDateTime } from "@/lib/utils"
import { fmtShort } from "@/components/dashboard/ultra-charts"
import { printShiftAuditFromRecord, type PrintableShiftRecordLike } from "@/components/shifts/close-shift-report-printer"
import { supabase } from "@/lib/supabase"
import { toast } from "@/components/ui/toast"

export interface MegaDashboardData {
  // Sales & Channels
  totalSales: number
  allTimeSales: number
  transactionCount: number
  totalLiters: number
  mpesaSales: number
  cashSales: number
  creditSales: number
  mpesaSharePct: number

  // Live C2B
  c2bUnlinkedCountWindow: number
  c2bUnlinkedKesWindow: number
  c2bLinkedCountWindow: number
  c2bLinkedKesWindow: number
  c2bDbTotalUnlinked: number
  c2bDbTotalLinked: number

  // Stations, Pumps & Fuels
  stationsOnline: number
  stationsTotal: number
  pumpsTotal: number
  fuelGradesCount: number

  // Shifts (Running & Closed)
  runningShifts: Array<
    PrintableShiftRecordLike & {
      station_id?: number
      pump_id?: number
      attendant_id?: number
    }
  >
  closedShifts: Array<
    PrintableShiftRecordLike & {
      station_id?: number
      pump_id?: number
      attendant_id?: number
    }
  >
  closedShiftsLiters: number
  closedShiftsCollected: number
  closedShiftsMpesa: number
  closedShiftsVariance: number

  // Refills & Dips
  refillCount: number
  refillLiters: number
  refillCost: number
  expectedRefillProfit: number
  recentRefills: Array<{
    refill_id: number
    refill_code: string
    station_id: number
    fuel_type_id: number
    supplier_name?: string | null
    quantity_liters: number
    cost_per_liter: number
    total_cost?: number | null
    delivery_date: string
  }>
  recentDips: Array<{
    dip_reading_id: number
    station_id: number
    fuel_type_id: number
    reading_liters: number
    reading_type?: string | null
    notes?: string | null
    created_at: string
  }>

  // Creditors
  creditorsCount: number
  activeCreditorsCount: number
  totalCreditOutstanding: number
  totalCreditLimit: number
  creditPaymentsTotal: number
  topCreditors: Array<{
    credit_customer_id: number
    customer_name: string
    phone?: string | null
    credit_limit: number
    outstanding_balance: number
    is_active: boolean
  }>

  // Users & Roles
  usersTotal: number
  roleCounts: { admins: number; managers: number; attendants: number; other: number }
  topAttendants: Array<{ userId: number; name: string; salesCount: number; totalKes: number; liters: number }>

  // Payroll, Kenya Statutory Taxes & Finance
  payrollRecordsCount: number
  payrollGross: number
  payrollNet: number
  taxPaye: number
  taxShif: number
  taxNssf: number
  taxHousingLevy: number
  totalStatutoryTax: number
  expensesTotal: number
  expensesCount: number
  advancesTotal: number
  pendingAdvances: number
  vouchersTotal: number
  pendingVouchers: number
  expenseByCategory: Array<{ category: string; amount: number }>

  // Lubricants
  lubricantCount: number
  lubricantStockUnits: number
  lubricantStockValue: number
  lowStockLubricants: Array<{
    lubricant_id: number
    lubricant_name: string
    stock_quantity: number
    reorder_level: number
    selling_price: number
  }>

  // Lookups
  stationNameMap: Record<number, { station_name: string; station_code?: string }>
  fuelNameMap: Record<number, { fuel_name: string; color_code?: string; price_per_liter: number }>
}

interface MiniModuleTile {
  id: string
  title: string
  category: string
  primaryValue: string
  primarySub: string
  secondaryLabel: string
  secondaryValue: string
  healthBadge: string
  healthTone: "emerald" | "blue" | "amber" | "rose" | "purple" | "cyan"
  progressPct: number
  icon: React.ComponentType<{ className?: string }>
  gradient: string
  mainHref: string
  mainLabel: string
  reportHref: string
  reportLabel: string
}

const TONE_CLASSES: Record<
  MiniModuleTile["healthTone"],
  { pill: string; bar: string; border: string; iconBg: string }
> = {
  emerald: {
    pill: "bg-emerald-100 text-emerald-800 border-emerald-200",
    bar: "from-emerald-500 to-teal-500",
    border: "border-emerald-200/75 hover:border-emerald-400",
    iconBg: "from-emerald-500 to-teal-600",
  },
  blue: {
    pill: "bg-blue-100 text-blue-800 border-blue-200",
    bar: "from-blue-500 to-indigo-500",
    border: "border-blue-200/75 hover:border-blue-400",
    iconBg: "from-blue-600 to-indigo-600",
  },
  amber: {
    pill: "bg-amber-100 text-amber-800 border-amber-200",
    bar: "from-amber-500 to-orange-500",
    border: "border-amber-200/75 hover:border-amber-400",
    iconBg: "from-amber-500 to-orange-600",
  },
  rose: {
    pill: "bg-rose-100 text-rose-800 border-rose-200",
    bar: "from-rose-500 to-pink-500",
    border: "border-rose-200/75 hover:border-rose-400",
    iconBg: "from-rose-500 to-pink-600",
  },
  purple: {
    pill: "bg-purple-100 text-purple-800 border-purple-200",
    bar: "from-purple-500 to-violet-500",
    border: "border-purple-200/75 hover:border-purple-400",
    iconBg: "from-purple-600 to-indigo-600",
  },
  cyan: {
    pill: "bg-cyan-100 text-cyan-800 border-cyan-200",
    bar: "from-cyan-500 to-sky-500",
    border: "border-cyan-200/75 hover:border-cyan-400",
    iconBg: "from-cyan-500 to-blue-600",
  },
}

/**
 * 14-Module Side-by-Side Live Mini-Analysis Grid covering EVERY application module & DB domain.
 * Clicking any card opens its primary page or detailed report directly.
 */
export function UltraMegaSideBySideMiniAnalysis({ data }: { data: MegaDashboardData }) {
  const creditUtilPct =
    data.totalCreditLimit > 0 ? Math.min(100, Math.round((data.totalCreditOutstanding / data.totalCreditLimit) * 100)) : 0
  const c2bWindowTotal = data.c2bUnlinkedCountWindow + data.c2bLinkedCountWindow
  const c2bWindowLinkedPct =
    c2bWindowTotal > 0 ? Math.round((data.c2bLinkedCountWindow / c2bWindowTotal) * 100) : 100
  const stationOnlinePct =
    data.stationsTotal > 0 ? Math.round((data.stationsOnline / data.stationsTotal) * 100) : 0
  const taxRatePct = data.payrollGross > 0 ? Math.round((data.totalStatutoryTax / data.payrollGross) * 100) : 0

  const tiles: MiniModuleTile[] = [
    {
      id: "sales",
      title: "Fuel Sales & POS Ledger",
      category: "Forecourt Revenue",
      primaryValue: formatCurrency(data.totalSales),
      primarySub: `${data.transactionCount} tx · ${data.totalLiters.toFixed(0)} L in scope`,
      secondaryLabel: "All-Time POS Volume",
      secondaryValue: fmtShort(data.allTimeSales),
      healthBadge: `${data.mpesaSharePct}% Digital`,
      healthTone: "blue",
      progressPct: Math.max(12, data.mpesaSharePct),
      icon: ShoppingBag,
      gradient: "from-white via-blue-50/50 to-indigo-50/40",
      mainHref: "/dashboard/sales",
      mainLabel: "Sales POS",
      reportHref: "/dashboard/reports",
      reportLabel: "Full Report",
    },
    {
      id: "c2b",
      title: "Safaricom C2B Live Till Feed",
      category: "Daraja Callback Host",
      primaryValue: `${data.c2bUnlinkedCountWindow} Unlinked`,
      primarySub: `${formatCurrency(data.c2bUnlinkedKesWindow)} awaiting pump link (Window)`,
      secondaryLabel: "DB Total (Unlinked / Linked)",
      secondaryValue: `${data.c2bDbTotalUnlinked.toLocaleString()} / ${data.c2bDbTotalLinked.toLocaleString()}`,
      healthBadge: `${c2bWindowLinkedPct}% Reconciled`,
      healthTone: data.c2bUnlinkedCountWindow > 0 ? "amber" : "emerald",
      progressPct: Math.max(8, c2bWindowLinkedPct),
      icon: Link2Off,
      gradient: "from-white via-emerald-50/45 to-teal-50/40",
      mainHref: "/dashboard/c2b-payments",
      mainLabel: "Link C2B Now",
      reportHref: "/dashboard/mpesa-statement",
      reportLabel: "M-Pesa Book",
    },
    {
      id: "running_shifts",
      title: "Running Pump Shifts (Live)",
      category: "Active Forecourt",
      primaryValue: `${data.runningShifts.length} Live Shifts`,
      primarySub: `Across ${new Set(data.runningShifts.map((s) => s.station_id)).size} station(s) right now`,
      secondaryLabel: "Pump Coverage",
      secondaryValue: `${data.runningShifts.length} / ${data.pumpsTotal} pumps`,
      healthBadge: data.runningShifts.length > 0 ? "LIVE ACTIVE" : "IDLE",
      healthTone: "emerald",
      progressPct: data.pumpsTotal > 0 ? Math.min(100, Math.round((data.runningShifts.length / data.pumpsTotal) * 100)) : 0,
      icon: Play,
      gradient: "from-white via-emerald-50/55 to-cyan-50/35",
      mainHref: "/dashboard/shifts",
      mainLabel: "Manage Shifts",
      reportHref: "/dashboard/shifts",
      reportLabel: "Close Shift",
    },
    {
      id: "closed_shifts",
      title: "Completed Closed Shifts",
      category: "Handover Audit",
      primaryValue: `${data.closedShifts.length} Closed`,
      primarySub: `${data.closedShiftsLiters.toLocaleString("en-KE", { maximumFractionDigits: 0 })} L dispensed`,
      secondaryLabel: "Cash + M-Pesa Collected",
      secondaryValue: `${fmtShort(data.closedShiftsCollected)} / ${fmtShort(data.closedShiftsMpesa)}`,
      healthBadge: `Var ${data.closedShiftsVariance >= 0 ? "+" : ""}${fmtShort(data.closedShiftsVariance)}`,
      healthTone: data.closedShiftsVariance < -100 ? "rose" : "cyan",
      progressPct: 100,
      icon: Clock,
      gradient: "from-white via-cyan-50/45 to-sky-50/40",
      mainHref: "/dashboard/shift-history",
      mainLabel: "Shift History",
      reportHref: "/dashboard/shifts",
      reportLabel: "Audit Slips",
    },
    {
      id: "payroll_taxes",
      title: "Payroll, PAYE & Kenya Taxes",
      category: "KRA · SHIF · NSSF · AHL",
      primaryValue: formatCurrency(data.totalStatutoryTax),
      primarySub: `PAYE ${fmtShort(data.taxPaye)} · SHIF ${fmtShort(data.taxShif)} · NSSF ${fmtShort(data.taxNssf)} · AHL ${fmtShort(data.taxHousingLevy)}`,
      secondaryLabel: "Gross / Net Payroll",
      secondaryValue: `${fmtShort(data.payrollGross)} / ${fmtShort(data.payrollNet)}`,
      healthBadge: `${taxRatePct}% Tax Burden`,
      healthTone: "purple",
      progressPct: Math.max(15, taxRatePct),
      icon: Landmark,
      gradient: "from-white via-purple-50/50 to-fuchsia-50/35",
      mainHref: "/dashboard/payroll",
      mainLabel: "Payroll & Tax",
      reportHref: "/dashboard/accounting",
      reportLabel: "Tax Ledger",
    },
    {
      id: "creditors",
      title: "Creditors & Fleet Accounts",
      category: "Receivables Control",
      primaryValue: formatCurrency(data.totalCreditOutstanding),
      primarySub: `${data.creditorsCount} debtors · Limit ${fmtShort(data.totalCreditLimit)}`,
      secondaryLabel: "Debt Recovered",
      secondaryValue: formatCurrency(data.creditPaymentsTotal),
      healthBadge: `${creditUtilPct}% Limit Used`,
      healthTone: creditUtilPct > 75 ? "rose" : "purple",
      progressPct: Math.max(8, creditUtilPct),
      icon: CreditCard,
      gradient: "from-white via-violet-50/45 to-indigo-50/40",
      mainHref: "/dashboard/credit-customers",
      mainLabel: "Creditors",
      reportHref: "/dashboard/credit-payments",
      reportLabel: "Debt Payments",
    },
    {
      id: "refills",
      title: "Tanker Refills & Supply",
      category: "Fuel Procurement",
      primaryValue: `${data.refillLiters.toLocaleString("en-KE", { maximumFractionDigits: 0 })} L`,
      primarySub: `${data.refillCount} deliveries · Cost ${fmtShort(data.refillCost)}`,
      secondaryLabel: "Expected Retail Profit",
      secondaryValue: formatCurrency(data.expectedRefillProfit),
      healthBadge: `${data.refillCount} Drops`,
      healthTone: "amber",
      progressPct: 82,
      icon: Truck,
      gradient: "from-white via-amber-50/50 to-orange-50/35",
      mainHref: "/dashboard/refills",
      mainLabel: "Refill Log",
      reportHref: "/dashboard/reports",
      reportLabel: "Supply Report",
    },
    {
      id: "tanks_dips",
      title: "Tanks, Dips & Stock Variance",
      category: "Wet Stock Telemetry",
      primaryValue: `${data.recentDips.length} Dip Audits`,
      primarySub: data.recentDips[0]
        ? `Latest: ${data.recentDips[0].reading_liters.toLocaleString()} L (${data.stationNameMap[data.recentDips[0].station_id]?.station_name || "Station"})`
        : "No dipstick readings recorded yet",
      secondaryLabel: "Underground Fuel Grades",
      secondaryValue: `${data.fuelGradesCount} Products`,
      healthBadge: "Dip Verified",
      healthTone: "cyan",
      progressPct: Math.min(100, Math.max(15, data.recentDips.length * 4)),
      icon: Droplet,
      gradient: "from-white via-sky-50/50 to-cyan-50/40",
      mainHref: "/dashboard/dip-readings",
      mainLabel: "Dip Readings",
      reportHref: "/dashboard/stock-tracking",
      reportLabel: "Stock Track",
    },
    {
      id: "pumps_stations",
      title: "Stations, Pumps & Prices",
      category: "Forecourt Infrastructure",
      primaryValue: `${data.stationsTotal} Stations · ${data.pumpsTotal} Pumps`,
      primarySub: `${data.stationsOnline} online now · ${data.fuelGradesCount} active fuel tariffs`,
      secondaryLabel: "Online Connectivity",
      secondaryValue: `${stationOnlinePct}% Ready`,
      healthBadge: `${stationOnlinePct}% Live`,
      healthTone: "blue",
      progressPct: Math.max(10, stationOnlinePct),
      icon: Fuel,
      gradient: "from-white via-blue-50/45 to-sky-50/40",
      mainHref: "/dashboard/station-pumps",
      mainLabel: "Forecourt",
      reportHref: "/dashboard/prices",
      reportLabel: "Fuel Prices",
    },
    {
      id: "users_attendants",
      title: "Users, Roles & Attendants",
      category: "Workforce Identity",
      primaryValue: `${data.usersTotal} Active Staff`,
      primarySub: `${data.roleCounts.attendants} Attendants · ${data.roleCounts.managers} Managers · ${data.roleCounts.admins} Admins`,
      secondaryLabel: "Top Earner",
      secondaryValue: data.topAttendants[0]
        ? `${data.topAttendants[0].name.split(" ")[0]} (${fmtShort(data.topAttendants[0].totalKes)})`
        : "—",
      healthBadge: `${data.usersTotal} Verified`,
      healthTone: "emerald",
      progressPct: 92,
      icon: Users,
      gradient: "from-white via-teal-50/45 to-emerald-50/35",
      mainHref: "/dashboard/users",
      mainLabel: "Staff Roster",
      reportHref: "/dashboard/attendants",
      reportLabel: "Attendants",
    },
    {
      id: "expenses_treasury",
      title: "Expenses, Advances & Vouchers",
      category: "Operating Outflows",
      primaryValue: formatCurrency(data.expensesTotal + data.vouchersTotal),
      primarySub: `Expenses ${fmtShort(data.expensesTotal)} (${data.expensesCount}) · Advances ${fmtShort(data.advancesTotal)}`,
      secondaryLabel: "Pending Approval Queue",
      secondaryValue: formatCurrency(data.pendingAdvances + data.pendingVouchers),
      healthBadge: data.pendingAdvances + data.pendingVouchers > 0 ? "Action Needed" : "Cleared",
      healthTone: data.pendingAdvances + data.pendingVouchers > 0 ? "rose" : "emerald",
      progressPct: 68,
      icon: Receipt,
      gradient: "from-white via-rose-50/45 to-pink-50/35",
      mainHref: "/dashboard/expenses",
      mainLabel: "Expenses",
      reportHref: "/dashboard/vouchers",
      reportLabel: "Vouchers",
    },
    {
      id: "lubricants",
      title: "Lubricants & Shop Inventory",
      category: "Non-Fuel Retail",
      primaryValue: formatCurrency(data.lubricantStockValue),
      primarySub: `${data.lubricantCount} SKUs · ${data.lubricantStockUnits.toLocaleString()} units in stock`,
      secondaryLabel: "Low Stock Alerts",
      secondaryValue: `${data.lowStockLubricants.length} item(s)`,
      healthBadge: data.lowStockLubricants.length > 0 ? `${data.lowStockLubricants.length} Reorder` : "Stocked",
      healthTone: data.lowStockLubricants.length > 0 ? "amber" : "cyan",
      progressPct: 78,
      icon: Package,
      gradient: "from-white via-amber-50/40 to-yellow-50/35",
      mainHref: "/dashboard/lubricants",
      mainLabel: "Lubricants",
      reportHref: "/dashboard/reports",
      reportLabel: "Inventory Report",
    },
  ]

  return (
    <div className="bg-white/95 backdrop-blur-xl rounded-[26px] border border-white shadow-[0_8px_32px_rgba(15,40,95,0.07)] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-indigo-600 to-cyan-500 text-white text-[10px] font-black shadow-sm mb-1.5">
            <Layers className="w-3.5 h-3.5" />
            SIDE-BY-SIDE ALL-PAGES LIVE MINI-ANALYSIS MATRIX (12 DB MODULES)
          </div>
          <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
            Complete Enterprise Control Grid · Click Any Card to Open Its Live Module or Report
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/dashboard/reports"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-black shadow-md hover:opacity-95 transition"
          >
            <BarChart3 className="w-3.5 h-3.5" /> Mother of All Reports →
          </Link>
          <Link
            href="/dashboard/accounting"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-black hover:bg-emerald-100 transition"
          >
            <Calculator className="w-3.5 h-3.5" /> General Ledger
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {tiles.map((t) => {
          const Icon = t.icon
          const tone = TONE_CLASSES[t.healthTone]
          return (
            <div
              key={t.id}
              className={`group rounded-2xl border bg-gradient-to-br ${t.gradient} ${tone.border} p-4 flex flex-col justify-between gap-3 shadow-sm hover:shadow-lg transition-all duration-200`}
            >
              {/* Top Clickable Area -> opens Main Page */}
              <Link href={t.mainHref} className="block space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl bg-gradient-to-br ${tone.iconBg} text-white flex items-center justify-center shrink-0 shadow-sm group-hover:scale-105 transition-transform`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                        {t.category}
                      </p>
                      <h3 className="text-xs sm:text-sm font-black text-slate-900 truncate group-hover:text-blue-700 transition-colors">
                        {t.title}
                      </h3>
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[9.5px] font-black border shrink-0 ${tone.pill}`}>
                    {t.healthBadge}
                  </span>
                </div>

                <div>
                  <p className="text-xl font-black font-mono text-slate-900 tracking-tight truncate">
                    {t.primaryValue}
                  </p>
                  <p className="text-[11px] text-slate-600 font-medium truncate mt-0.5">{t.primarySub}</p>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-slate-500 font-semibold">{t.secondaryLabel}</span>
                    <span className="font-mono font-black text-slate-800">{t.secondaryValue}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-200/70 overflow-hidden">
                    <div
                      className={`h-full rounded-full bg-gradient-to-r ${tone.bar}`}
                      style={{ width: `${Math.max(6, t.progressPct)}%` }}
                    />
                  </div>
                </div>
              </Link>

              {/* Footer Action Links: Open Module vs Open Report */}
              <div className="pt-2 border-t border-slate-200/70 flex items-center justify-between gap-2">
                <Link
                  href={t.mainHref}
                  className="inline-flex items-center gap-1 text-[11px] font-black text-blue-700 hover:text-blue-900"
                >
                  Open {t.mainLabel} <ArrowRight className="w-3 h-3" />
                </Link>
                <Link
                  href={t.reportHref}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white hover:bg-slate-900 hover:text-white border border-slate-200 text-[10.5px] font-bold text-slate-700 transition"
                >
                  <FileText className="w-3 h-3" /> {t.reportLabel}
                </Link>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/**
 * Side-by-Side Deep Domain Panels for the Main Dashboard:
 * 1) Live Running Open Shifts vs Completed Closed Shifts (with 1-click Printable Close Shift Report!)
 * 2) Kenya Employee Statutory Taxes (PAYE · SHIF · NSSF · AHL) & Payroll vs Operating Expenses
 * 3) Creditors Utilization & Recent Debt Collections
 * 4) Tanker Refills, Underground Tank Dip Logs & Lubricants Reorder Radar
 */
export function UltraMegaDeepAnalysisSuite({ data }: { data: MegaDashboardData }) {
  const taxBreakdownChart = [
    { name: "Net Pay", amount: data.payrollNet, fill: "#10B981" },
    { name: "PAYE Tax", amount: data.taxPaye, fill: "#7C3AED" },
    { name: "SHIF/NHIF", amount: data.taxShif, fill: "#0284C7" },
    { name: "NSSF", amount: data.taxNssf, fill: "#F59E0B" },
    { name: "Housing 1.5%", amount: data.taxHousingLevy, fill: "#EC4899" },
  ]

  return (
    <div className="space-y-5">
      {/* ROW 1: RUNNING OPEN SHIFTS vs COMPLETED CLOSED SHIFTS SIDE BY SIDE */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Left: Live Running Open Shifts */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-emerald-200/75 shadow-[0_6px_28px_rgba(16,185,129,0.08)] p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-sm">
                <Play className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  Running Open Pump Shifts ({data.runningShifts.length})
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                </h3>
                <p className="text-[11px] text-slate-500">Live active dispensers &amp; attendants currently selling</p>
              </div>
            </div>
            <Link
              href="/dashboard/shifts"
              className="px-3 py-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-[11px] font-black transition"
            >
              Manage Shifts →
            </Link>
          </div>

          <div className="space-y-2 max-h-[290px] overflow-y-auto pr-1">
            {data.runningShifts.length === 0 ? (
              <div className="py-10 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500">
                No pump shifts currently open
              </div>
            ) : (
              data.runningShifts.slice(0, 8).map((sh) => {
                const isNight = sh.shift?.shift_name?.toLowerCase().includes("night")
                const elapsedMs = sh.opening_time ? Math.max(0, Date.now() - new Date(sh.opening_time).getTime()) : 0
                const hrs = Math.floor(elapsedMs / 3_600_000)
                return (
                  <Link
                    key={sh.pump_shift_id}
                    href="/dashboard/shifts"
                    className="block p-3 rounded-2xl bg-gradient-to-r from-[#f7fffb] to-white border border-emerald-100 hover:border-emerald-300 transition"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                            isNight ? "bg-indigo-100 text-indigo-700" : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {isNight ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                        </span>
                        <div className="min-w-0">
                          <p className="font-black text-slate-900 truncate">
                            {sh.station?.station_name || "Station"} · {sh.pump?.pump_name || "Pump"}
                          </p>
                          <p className="text-[10.5px] text-slate-500 truncate">
                            {sh.attendant?.full_name || "Attendant"} · {sh.pump?.fuel_type?.fuel_name || "Fuel"} · Open{" "}
                            {sh.opening_reading.toLocaleString()} L
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                          {hrs}h live
                        </span>
                        <p className="text-[10px] font-mono text-slate-500 mt-0.5">
                          #{sh.pump_shift_id}
                        </p>
                      </div>
                    </div>
                  </Link>
                )
              })
            )}
          </div>
        </div>

        {/* Right: Recent Closed Shifts + 1-Click Ultra Printable Close Shift Report */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-indigo-200/75 shadow-[0_6px_28px_rgba(37,99,235,0.08)] p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white flex items-center justify-center shadow-sm">
                <CheckCircle2 className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  Recent Closed Shifts ({data.closedShifts.length})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Click Print Icon on any handover for the Ultra Intelligent Close Shift Report
                </p>
              </div>
            </div>
            <Link
              href="/dashboard/shift-history"
              className="px-3 py-1.5 rounded-full bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-[11px] font-black transition"
            >
              Shift History →
            </Link>
          </div>

          <div className="space-y-2 max-h-[290px] overflow-y-auto pr-1">
            {data.closedShifts.length === 0 ? (
              <div className="py-10 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500">
                No completed shifts recorded
              </div>
            ) : (
              data.closedShifts.slice(0, 8).map((sh) => {
                const variance = Number(sh.cash_variance ?? (sh.amount_received || 0) - (sh.cash_sales || 0))
                const liters = Number(
                  sh.total_liters ?? Math.max(0, (sh.closing_reading || sh.opening_reading) - sh.opening_reading)
                )
                return (
                  <div
                    key={sh.pump_shift_id}
                    className="p-3 rounded-2xl bg-[#f8fbff] border border-slate-200/80 flex items-center justify-between gap-2 text-xs"
                  >
                    <Link href="/dashboard/shift-history" className="min-w-0 flex-1">
                      <p className="font-black text-slate-900 truncate hover:text-indigo-700">
                        {sh.station?.station_name || "Station"} · {sh.pump?.pump_name || "Pump"} ·{" "}
                        {sh.attendant?.full_name || "Attendant"}
                      </p>
                      <p className="text-[10.5px] text-slate-500 truncate mt-0.5">
                        {liters.toFixed(1)} L · Sales {formatCurrency(sh.total_sales || 0)} · M-Pesa{" "}
                        {fmtShort(sh.mpesa_sales || 0)} ·{" "}
                        <span className={variance < -1 ? "text-rose-600 font-bold" : "text-emerald-700 font-bold"}>
                          Var {variance >= 0 ? "+" : ""}
                          {formatCurrency(variance)}
                        </span>
                      </p>
                    </Link>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await printShiftAuditFromRecord(supabase, sh)
                        if (!ok) toast.error("Popup Blocked", "Allow popups to open Printable Close Shift Report")
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-emerald-600 text-white text-[10.5px] font-black shadow-sm hover:opacity-95 shrink-0"
                      title="Print Ultra Intelligent Close Shift Report"
                    >
                      <Printer className="w-3 h-3" /> Close Report
                    </button>
                  </div>
                )
              })
            )}
          </div>
        </div>
      </div>

      {/* ROW 2: KENYA PAYROLL & EMPLOYEE TAXES (PAYE/SHIF/NSSF/AHL) vs CREDITORS PORTFOLIO */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Left: Payroll & Employee Statutory Taxes Intelligence */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-purple-200/75 shadow-[0_6px_28px_rgba(124,58,237,0.08)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white flex items-center justify-center shadow-sm">
                <Landmark className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  Payroll &amp; Kenya Employee Taxes (PAYE · SHIF · NSSF · AHL)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Live statutory deductions across {data.payrollRecordsCount} processed payslip(s)
                </p>
              </div>
            </div>
            <Link
              href="/dashboard/payroll"
              className="px-3 py-1.5 rounded-full bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-700 text-[11px] font-black transition"
            >
              Open Tax Calculator &amp; Payroll →
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {[
              { label: "Gross Pay", val: data.payrollGross, tone: "bg-slate-50 border-slate-200 text-slate-900" },
              { label: "KRA PAYE", val: data.taxPaye, tone: "bg-purple-50 border-purple-200 text-purple-800" },
              { label: "SHIF 2.75%", val: data.taxShif, tone: "bg-sky-50 border-sky-200 text-sky-800" },
              { label: "NSSF T1+T2", val: data.taxNssf, tone: "bg-amber-50 border-amber-200 text-amber-800" },
              { label: "Housing 1.5%", val: data.taxHousingLevy, tone: "bg-pink-50 border-pink-200 text-pink-800" },
            ].map((item) => (
              <Link
                key={item.label}
                href="/dashboard/payroll"
                className={`p-2.5 rounded-xl border ${item.tone} hover:shadow-sm transition text-center`}
              >
                <p className="text-[9.5px] font-extrabold uppercase opacity-75">{item.label}</p>
                <p className="text-xs font-black font-mono mt-0.5">{formatCurrency(item.val)}</p>
              </Link>
            ))}
          </div>

          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={taxBreakdownChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#475569" }} />
                <YAxis tick={{ fontSize: 11, fill: "#475569" }} tickFormatter={(v) => `${(v / 1000).toFixed(0)}K`} />
                <Tooltip formatter={(v: unknown) => formatCurrency(Number(v || 0))} />
                <Bar dataKey="amount" radius={[8, 8, 0, 0]}>
                  {taxBreakdownChart.map((entry, idx) => (
                    <Cell key={idx} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right: Creditors Portfolio & Corporate Fleet Debt Recovery */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-blue-200/75 shadow-[0_6px_28px_rgba(37,99,235,0.08)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-sm">
                <CreditCard className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  Creditors Portfolio &amp; Fleet Exposure ({data.creditorsCount} Accounts)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Outstanding: <strong>{formatCurrency(data.totalCreditOutstanding)}</strong> · Collected:{" "}
                  <strong>{formatCurrency(data.creditPaymentsTotal)}</strong>
                </p>
              </div>
            </div>
            <div className="flex gap-1.5">
              <Link
                href="/dashboard/credit-customers"
                className="px-3 py-1.5 rounded-full bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 text-[11px] font-black transition"
              >
                Creditors →
              </Link>
              <Link
                href="/dashboard/credit-payments"
                className="px-3 py-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-[11px] font-black transition"
              >
                Record Payment
              </Link>
            </div>
          </div>

          <div className="space-y-2.5 max-h-[245px] overflow-y-auto pr-1">
            {data.topCreditors.length === 0 ? (
              <div className="py-10 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500">
                No credit accounts found
              </div>
            ) : (
              data.topCreditors.slice(0, 6).map((c) => {
                const limit = Math.max(1, Number(c.credit_limit || 0))
                const bal = Number(c.outstanding_balance || 0)
                const pct = Math.min(100, Math.round((bal / limit) * 100))
                return (
                  <Link
                    key={c.credit_customer_id}
                    href="/dashboard/credit-customers"
                    className="block p-3 rounded-2xl bg-[#f8fbff] hover:bg-blue-50/70 border border-slate-200/80 transition space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-black text-slate-900 truncate">{c.customer_name}</p>
                        <p className="text-[10px] text-slate-500 font-mono">
                          {c.phone || "No phone"} · Limit {formatCurrency(c.credit_limit)}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className={`font-black font-mono ${bal > 0 ? "text-rose-600" : "text-emerald-700"}`}>
                          {formatCurrency(bal)}
                        </p>
                        <p className="text-[10px] font-bold text-slate-500">{pct}% utilized</p>
                      </div>
                    </div>
                    <div className="h-1.5 bg-slate-200/80 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          pct > 80 ? "bg-rose-500" : pct > 40 ? "bg-amber-500" : "bg-emerald-500"
                        }`}
                        style={{ width: `${Math.max(4, pct)}%` }}
                      />
                    </div>
                  </Link>
                )
              })
            )}
          </div>
        </div>
      </div>

      {/* ROW 3: REFILLS & UNDERGROUND TANKS vs STAFF ATTENDANTS & EXPENSES / LUBRICANTS */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Column 1: Tanker Refills & Latest Dip Readings */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-amber-200/75 shadow-[0_6px_28px_rgba(245,158,11,0.08)] p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <Truck className="w-4 h-4 text-amber-600" /> Refills &amp; Tank Dips
            </h3>
            <div className="flex gap-1.5">
              <Link href="/dashboard/refills" className="text-[11px] font-black text-amber-700 hover:underline">
                Refills →
              </Link>
              <Link href="/dashboard/dip-readings" className="text-[11px] font-black text-cyan-700 hover:underline">
                Dips →
              </Link>
            </div>
          </div>

          <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1">
            {data.recentRefills.slice(0, 4).map((rf) => {
              const stName = data.stationNameMap[rf.station_id]?.station_name || `Station #${rf.station_id}`
              const fuelName = data.fuelNameMap[rf.fuel_type_id]?.fuel_name || "Fuel"
              return (
                <Link
                  key={rf.refill_id}
                  href="/dashboard/refills"
                  className="block p-2.5 rounded-xl bg-amber-50/60 hover:bg-amber-100/70 border border-amber-200/70 text-xs transition"
                >
                  <div className="flex justify-between font-bold text-slate-900">
                    <span>
                      {rf.refill_code} · {stName}
                    </span>
                    <span className="font-mono text-amber-800">{rf.quantity_liters.toLocaleString()} L</span>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    {fuelName} · {rf.supplier_name || "Supplier"} · @ KES {rf.cost_per_liter}/L
                  </p>
                </Link>
              )
            })}
            {data.recentDips.slice(0, 3).map((dp) => {
              const stName = data.stationNameMap[dp.station_id]?.station_name || `Station #${dp.station_id}`
              const fuelName = data.fuelNameMap[dp.fuel_type_id]?.fuel_name || "Tank"
              return (
                <Link
                  key={dp.dip_reading_id}
                  href="/dashboard/dip-readings"
                  className="block p-2.5 rounded-xl bg-cyan-50/60 hover:bg-cyan-100/70 border border-cyan-200/70 text-xs transition"
                >
                  <div className="flex justify-between font-bold text-slate-900">
                    <span>
                      Dip · {stName} ({fuelName})
                    </span>
                    <span className="font-mono text-cyan-800">{dp.reading_liters.toLocaleString()} L</span>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    {dp.reading_type || "Reading"} · {formatDateTime(dp.created_at)}
                  </p>
                </Link>
              )
            })}
          </div>
        </div>

        {/* Column 2: Top Pump Attendants & Workforce Control */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-emerald-200/75 shadow-[0_6px_28px_rgba(16,185,129,0.08)] p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <Award className="w-4 h-4 text-emerald-600" /> Top Attendants &amp; Users
            </h3>
            <div className="flex gap-1.5">
              <Link href="/dashboard/attendants" className="text-[11px] font-black text-emerald-700 hover:underline">
                Attendants →
              </Link>
              <Link href="/dashboard/users" className="text-[11px] font-black text-blue-700 hover:underline">
                Users →
              </Link>
            </div>
          </div>

          <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1">
            {data.topAttendants.slice(0, 6).map((att, idx) => (
              <Link
                key={att.userId}
                href="/dashboard/attendants"
                className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#f8fbff] hover:bg-emerald-50/70 border border-slate-200/75 text-xs transition"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-6 h-6 rounded-full bg-gradient-to-br from-emerald-500 to-blue-600 text-white text-[10px] font-black flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="font-black text-slate-900 truncate">{att.name}</p>
                    <p className="text-[10px] text-slate-500">
                      {att.salesCount} POS tx · {att.liters.toFixed(0)} L
                    </p>
                  </div>
                </div>
                <span className="font-mono font-black text-emerald-700 shrink-0">
                  {formatCurrency(att.totalKes)}
                </span>
              </Link>
            ))}
          </div>
        </div>

        {/* Column 3: Operating Expenses Breakdown & Lubricants Stock */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-rose-200/75 shadow-[0_6px_28px_rgba(244,63,94,0.08)] p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <Wallet className="w-4 h-4 text-rose-600" /> Expenses &amp; Lubricants
            </h3>
            <div className="flex gap-1.5">
              <Link href="/dashboard/expenses" className="text-[11px] font-black text-rose-700 hover:underline">
                Expenses →
              </Link>
              <Link href="/dashboard/lubricants" className="text-[11px] font-black text-amber-700 hover:underline">
                Shop →
              </Link>
            </div>
          </div>

          <div className="space-y-2">
            {data.expenseByCategory.slice(0, 4).map((cat) => (
              <Link
                key={cat.category}
                href="/dashboard/expenses"
                className="flex items-center justify-between p-2.5 rounded-xl bg-rose-50/50 hover:bg-rose-100/60 border border-rose-100 text-xs transition"
              >
                <span className="font-bold text-slate-800 capitalize">{cat.category.replace(/_/g, " ")}</span>
                <span className="font-mono font-black text-rose-700">{formatCurrency(cat.amount)}</span>
              </Link>
            ))}
            {data.lowStockLubricants.length > 0 ? (
              data.lowStockLubricants.slice(0, 2).map((lb) => (
                <Link
                  key={lb.lubricant_id}
                  href="/dashboard/lubricants"
                  className="flex items-center justify-between p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs"
                >
                  <span className="font-bold text-amber-900 flex items-center gap-1.5 truncate">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    {lb.lubricant_name}
                  </span>
                  <span className="font-mono font-black text-amber-800 shrink-0">
                    {lb.stock_quantity} left
                  </span>
                </Link>
              ))
            ) : (
              <Link
                href="/dashboard/lubricants"
                className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs"
              >
                <span className="font-bold text-emerald-800">Lubricants Shop Inventory</span>
                <span className="font-mono font-black text-emerald-700">
                  {data.lubricantCount} SKUs · {formatCurrency(data.lubricantStockValue)}
                </span>
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
