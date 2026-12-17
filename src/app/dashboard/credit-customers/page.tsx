"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import Link from "next/link"
import {
  AlertTriangle,
  BarChart3,
  Building2,
  CreditCard,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Fuel,
  HandCoins,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { UltraHeroCard } from "@/components/ui/ultra-hero-card"
import { toast } from "@/components/ui/toast"
import { formatCurrency, getErrorMessage } from "@/lib/utils"
import {
  exportCreditCustomersPremiumExcel,
  exportCreditCustomersPortfolioA4PDF,
  printCustomerStatementA4,
  printBatchCustomerStatementsA4,
} from "@/lib/credit-customers-export"
import { supabase, isSupabaseConfigured } from "@/lib/supabase"
import {
  buildDailyCreditFlow,
  buildEnrichedCreditAccounts,
  enrichCreditSales,
  type AccountHealthTier,
  type CreditCustomerRow,
  type CreditPaymentRow,
  type CreditSaleRaw,
  type EnrichedCreditAccount,
  type EnrichedCreditSale,
  type FuelTypeMeta,
  type PumpMeta,
  type StationMeta,
  type UnregisteredDebtorSummary,
  type UserMeta,
} from "@/components/credit-sales/credit-intelligence"
import {
  CreditFlowTrendChart,
  CreditSaleInvoiceModal,
  CustomerStatementModal,
  PaymentReceiptViewModal,
  printDetailedCreditInvoice,
  printThermalCreditReceipt,
  ReceivablesHealthAndDebtorsCard,
  ReceiveCreditPaymentModal,
} from "@/components/credit-sales/credit-visuals"
import {
  CreditMassiveDataGrid,
  type CreditLedgerTab,
} from "@/components/credit-sales/credit-datagrid"
import {
  CustomerDirectoryGrid,
  UltraCustomerFormModal,
} from "@/components/credit-customers/customer-directory-grid"

type HubTab = "directory" | "sales" | "payments" | "unregistered"
type ViewSection = "all" | "analytics" | "grid"
type DatePreset = "today" | "7d" | "30d" | "90d" | "all"

function isoDateDaysAgo(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return d.toISOString().slice(0, 10)
}

export default function CreditCustomersPage() {
  const [customers, setCustomers] = useState<CreditCustomerRow[]>([])
  const [creditSales, setCreditSales] = useState<CreditSaleRaw[]>([])
  const [creditPayments, setCreditPayments] = useState<CreditPaymentRow[]>([])
  const [stations, setStations] = useState<StationMeta[]>([])
  const [pumps, setPumps] = useState<PumpMeta[]>([])
  const [fuelTypes, setFuelTypes] = useState<FuelTypeMeta[]>([])
  const [users, setUsers] = useState<UserMeta[]>([])

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [syncingAll, setSyncingAll] = useState(false)
  const [currentUserName, setCurrentUserName] = useState("Admin")

  // Filters
  const [datePreset, setDatePreset] = useState<DatePreset>("all")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [selectedStationId, setSelectedStationId] = useState<number | null>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [viewSection, setViewSection] = useState<ViewSection>("all")
  const [hubTab, setHubTab] = useState<HubTab>("directory")
  const [activeHealth, setActiveHealth] = useState<AccountHealthTier | "all">("all")

  // Interactive Modals
  const [showCustomerModal, setShowCustomerModal] = useState(false)
  const [editingCustomer, setEditingCustomer] = useState<CreditCustomerRow | null>(null)
  const [paymentModalCustomer, setPaymentModalCustomer] = useState<CreditCustomerRow | null>(null)
  const [showReceivePaymentModal, setShowReceivePaymentModal] = useState(false)
  const [statementCustomer, setStatementCustomer] = useState<CreditCustomerRow | null>(null)
  const [invoiceSale, setInvoiceSale] = useState<EnrichedCreditSale | null>(null)
  const [receiptData, setReceiptData] = useState<{
    payment: CreditPaymentRow
    customer: CreditCustomerRow | undefined
    newBalance: number
  } | null>(null)

  useEffect(() => {
    try {
      const raw = localStorage.getItem("currentUser") || localStorage.getItem("user_session")
      if (raw) {
        const u = JSON.parse(raw)
        if (u?.fullName || u?.username) setCurrentUserName(u.fullName || u.username)
      }
    } catch {
      // ignore storage access issues
    }
  }, [])

  const applyPreset = (preset: DatePreset) => {
    setDatePreset(preset)
    if (preset === "all") {
      setDateFrom("")
      setDateTo("")
    } else if (preset === "today") {
      const t = isoDateDaysAgo(0)
      setDateFrom(t)
      setDateTo(t)
    } else if (preset === "7d") {
      setDateFrom(isoDateDaysAgo(7))
      setDateTo(isoDateDaysAgo(0))
    } else if (preset === "30d") {
      setDateFrom(isoDateDaysAgo(30))
      setDateTo(isoDateDaysAgo(0))
    } else {
      setDateFrom(isoDateDaysAgo(90))
      setDateTo(isoDateDaysAgo(0))
    }
  }

  const fetchData = useCallback(async (isManual = false) => {
    if (!isSupabaseConfigured() || !supabase) {
      toast.error("Database Error", "Supabase is not configured")
      setLoading(false)
      return
    }
    if (isManual) setRefreshing(true)
    else setLoading(true)

    try {
      const [custRes, salesRes, payRes, stRes, pmpRes, ftRes, usrRes] = await Promise.all([
        supabase.from("credit_customers").select("*").order("customer_name"),
        supabase
          .from("sales")
          .select("*")
          .or("transaction_status.eq.CREDIT,payment_method.eq.credit")
          .order("created_at", { ascending: false })
          .limit(2000),
        supabase
          .from("credit_payments")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(1000),
        supabase.from("stations").select("station_id, station_name, station_code").eq("is_active", true).order("station_name"),
        supabase.from("pumps").select("pump_id, pump_name, station_id, fuel_type_id").eq("is_active", true),
        supabase.from("fuel_types").select("fuel_type_id, fuel_name, color_code, price_per_liter").eq("is_active", true),
        supabase.from("users_new").select("user_id, full_name").eq("is_active", true),
      ])

      if (custRes.error) {
        toast.error("Setup Required", custRes.error.message)
        setLoading(false)
        setRefreshing(false)
        return
      }

      setCustomers((custRes.data as CreditCustomerRow[]) || [])
      setCreditSales((salesRes.data as CreditSaleRaw[]) || [])
      setCreditPayments((payRes.data as CreditPaymentRow[]) || [])
      setStations((stRes.data as StationMeta[]) || [])
      setPumps((pmpRes.data as PumpMeta[]) || [])
      setFuelTypes((ftRes.data as FuelTypeMeta[]) || [])
      setUsers((usrRes.data as UserMeta[]) || [])
    } catch (error) {
      toast.error("Load Failed", getErrorMessage(error, "Could not load credit accounts"))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    fetchData(false)
  }, [fetchData])

  // ==================== ENRICHED INTELLIGENCE ====================

  const enrichedAllSales = useMemo(
    () =>
      enrichCreditSales({
        sales: creditSales,
        customers,
        stations,
        pumps,
        fuelTypes,
        users,
      }),
    [creditSales, customers, stations, pumps, fuelTypes, users]
  )

  const filteredSales = useMemo(() => {
    return enrichedAllSales.filter((s) => {
      const dk = s.saleDateIso.slice(0, 10)
      if (dateFrom && dk && dk < dateFrom) return false
      if (dateTo && dk && dk > dateTo) return false
      if (selectedStationId && s.raw.station_id !== selectedStationId) return false
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase()
        const hay = `${s.receiptNo} ${s.displayCustomerName} ${s.displayPhone} ${s.stationName} ${s.pumpName} ${s.fuelName} ${s.attendantName}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [enrichedAllSales, dateFrom, dateTo, selectedStationId, searchQuery])

  const filteredPayments = useMemo(() => {
    return creditPayments.filter((p) => {
      const dk = (p.created_at || "").slice(0, 10)
      if (dateFrom && dk && dk < dateFrom) return false
      if (dateTo && dk && dk > dateTo) return false
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase()
        const cust = customers.find((c) => c.credit_customer_id === p.credit_customer_id)
        const hay = `${cust?.customer_name || ""} ${p.payment_method} ${p.reference_number || ""} ${p.received_by || ""}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [creditPayments, customers, dateFrom, dateTo, searchQuery])

  const ledgerSummary = useMemo(
    () => buildEnrichedCreditAccounts(customers, enrichedAllSales, creditPayments),
    [customers, enrichedAllSales, creditPayments]
  )

  const dailyFlow = useMemo(
    () => buildDailyCreditFlow(filteredSales, filteredPayments),
    [filteredSales, filteredPayments]
  )

  const kpis = useMemo(() => {
    const accounts = ledgerSummary.accounts
    const activeAccounts = customers.filter((c) => c.is_active).length
    const owingAccounts = accounts.filter((a) => a.effectiveBalance > 0.01).length
    const overpaidAccounts = accounts.filter((a) => a.effectiveBalance < -0.01).length
    const totalReceivables = accounts.reduce((s, a) => s + Math.max(0, a.effectiveBalance), 0)
    const totalPrepayments = accounts.reduce((s, a) => s + Math.max(0, -a.effectiveBalance), 0)
    const totalSalesKes = filteredSales.reduce((s, r) => s + r.amountKes, 0)
    const totalLiters = filteredSales.reduce((s, r) => s + r.litersSold, 0)
    const totalPaidKes = filteredPayments.reduce((s, p) => s + Number(p.amount || 0), 0)
    const totalLimit = customers.reduce((s, c) => s + Number(c.credit_limit || 0), 0)
    const avgLimitUtil = totalLimit > 0 ? Math.min(100, Math.round((totalReceivables / totalLimit) * 100)) : 0
    const riskCount = accounts.filter((a) => a.healthTier === "near_limit" || a.healthTier === "over_limit").length
    const outOfSyncCount = accounts.filter((a) => a.isOutOfSync).length
    const collectionRate = totalSalesKes > 0 ? Math.min(100, Math.round((totalPaidKes / totalSalesKes) * 100)) : 0

    return {
      totalAccounts: customers.length,
      activeAccounts,
      owingAccounts,
      overpaidAccounts,
      totalReceivables,
      totalPrepayments,
      totalSalesKes,
      totalLiters,
      totalPaidKes,
      avgLimitUtil,
      riskCount,
      outOfSyncCount,
      collectionRate,
    }
  }, [customers, ledgerSummary.accounts, filteredSales, filteredPayments])

  const kpiSeries = useMemo(() => {
    return {
      accounts: ledgerSummary.accounts.map((a) => a.salesCount),
      receivables: ledgerSummary.accounts.map((a) => a.effectiveBalance),
      sales: dailyFlow.map((d) => d.creditIssuedKes),
      collections: dailyFlow.map((d) => d.paymentsCollectedKes),
      utilization: ledgerSummary.accounts.map((a) => a.utilizationPct),
      outOfSync: ledgerSummary.accounts.map((a) => Math.abs(a.effectiveBalance - a.dbStoredBalance)),
    }
  }, [ledgerSummary.accounts, dailyFlow])

  // ==================== MUTATION HANDLERS ====================

  const handleSaveCustomer = async (data: {
    customer_name: string
    phone: string | null
    email: string | null
    address: string | null
    credit_limit: number
    opening_balance: number
    is_active: boolean
  }) => {
    if (!supabase) throw new Error("Database not configured")
    const { opening_balance, ...rest } = data

    if (editingCustomer) {
      const { error } = await supabase
        .from("credit_customers")
        .update({
          ...rest,
          outstanding_balance: opening_balance,
          updated_at: new Date().toISOString(),
        })
        .eq("credit_customer_id", editingCustomer.credit_customer_id)
      if (error) throw error
      toast.success("Account Updated", `${data.customer_name} saved cleanly`)
    } else {
      const { error } = await supabase.from("credit_customers").insert([
        {
          ...rest,
          outstanding_balance: opening_balance,
        },
      ])
      if (error) throw error
      toast.success("Customer Registered", `${data.customer_name} added & synced to POS`)
    }

    setEditingCustomer(null)
    await fetchData(true)
  }

  const handleDeleteCustomer = async (customer: CreditCustomerRow) => {
    if (!supabase) return
    if (!confirm(`Delete ${customer.customer_name}? Existing POS receipts stay preserved, but the account will be removed.`)) {
      return
    }
    const { error } = await supabase
      .from("credit_customers")
      .delete()
      .eq("credit_customer_id", customer.credit_customer_id)

    if (error) {
      toast.error("Delete Failed", error.message)
    } else {
      toast.success("Account Deleted", `${customer.customer_name} removed`)
      await fetchData(true)
    }
  }

  const handleToggleActive = async (customer: CreditCustomerRow) => {
    if (!supabase) return
    const next = !customer.is_active
    const { error } = await supabase
      .from("credit_customers")
      .update({ is_active: next, updated_at: new Date().toISOString() })
      .eq("credit_customer_id", customer.credit_customer_id)

    if (error) {
      toast.error("Status Update Failed", error.message)
    } else {
      toast.success(next ? "Account Activated" : "Account Suspended", customer.customer_name)
      await fetchData(true)
    }
  }

  const handleSavePayment = async (payload: {
    customer: CreditCustomerRow
    effectiveCurrentBalance: number
    amount: number
    payment_method: string
    reference_number: string | null
    notes: string | null
    received_by: string
  }) => {
    if (!supabase) throw new Error("Database not configured")

    const { data: insertedPayment, error: payErr } = await supabase
      .from("credit_payments")
      .insert([
        {
          credit_customer_id: payload.customer.credit_customer_id,
          amount: payload.amount,
          payment_method: payload.payment_method,
          reference_number: payload.reference_number,
          notes: payload.notes,
          received_by: payload.received_by,
        },
      ])
      .select()
      .single()

    if (payErr) throw payErr

    const newBalance = Number((payload.effectiveCurrentBalance - payload.amount).toFixed(2))
    const { error: custErr } = await supabase
      .from("credit_customers")
      .update({
        outstanding_balance: newBalance,
        updated_at: new Date().toISOString(),
      })
      .eq("credit_customer_id", payload.customer.credit_customer_id)

    if (custErr) throw custErr

    toast.success(
      "Credit Payment Recorded",
      `${formatCurrency(payload.amount)} collected from ${payload.customer.customer_name}`
    )

    if (insertedPayment) {
      setReceiptData({
        payment: insertedPayment as CreditPaymentRow,
        customer: payload.customer,
        newBalance,
      })
    }

    await fetchData(true)
  }

  const handleSyncCustomerBalance = async (acc: EnrichedCreditAccount) => {
    if (!supabase) return
    try {
      const { error } = await supabase
        .from("credit_customers")
        .update({
          outstanding_balance: acc.effectiveBalance,
          updated_at: new Date().toISOString(),
        })
        .eq("credit_customer_id", acc.customer.credit_customer_id)
      if (error) throw error
      toast.success(
        "Ledger Synced",
        `${acc.customer.customer_name.trim()} updated to ${formatCurrency(acc.effectiveBalance)}`
      )
      await fetchData(true)
    } catch (error) {
      toast.error("Sync Failed", getErrorMessage(error, "Could not sync balance"))
    }
  }

  const handleSyncAllStale = async () => {
    if (!supabase) return
    const stale = ledgerSummary.accounts.filter((a) => a.isOutOfSync)
    if (stale.length === 0) return
    setSyncingAll(true)
    try {
      for (const acc of stale) {
        const { error } = await supabase
          .from("credit_customers")
          .update({
            outstanding_balance: acc.effectiveBalance,
            updated_at: new Date().toISOString(),
          })
          .eq("credit_customer_id", acc.customer.credit_customer_id)
        if (error) throw error
      }
      toast.success("All Ledgers Reconciled", `${stale.length} account(s) synced to live POS + payment balances`)
      await fetchData(true)
    } catch (error) {
      toast.error("Batch Sync Failed", getErrorMessage(error, "Could not reconcile all accounts"))
    } finally {
      setSyncingAll(false)
    }
  }

  const handleRegisterDebtor = async (d: UnregisteredDebtorSummary) => {
    if (!supabase) return
    try {
      const { data: created, error } = await supabase
        .from("credit_customers")
        .insert([
          {
            customer_name: d.name,
            phone: null,
            credit_limit: 0,
            outstanding_balance: d.totalAmountKes,
            is_active: true,
          },
        ])
        .select()
        .single()
      if (error) throw error
      toast.success("Debtor Registered", `${d.name} added (${formatCurrency(d.totalAmountKes)} balance)`)
      await fetchData(true)
      if (created) {
        setPaymentModalCustomer(created as CreditCustomerRow)
        setShowReceivePaymentModal(true)
      }
    } catch (error) {
      toast.error("Registration Failed", getErrorMessage(error, "Could not register debtor"))
    }
  }

  const handleVoidPayment = async (p: CreditPaymentRow) => {
    if (!supabase) return
    if (!confirm(`Delete payment #${p.credit_payment_id} of ${formatCurrency(p.amount)}?`)) return
    try {
      const { error } = await supabase
        .from("credit_payments")
        .delete()
        .eq("credit_payment_id", p.credit_payment_id)
      if (error) throw error

      const cust = customers.find((c) => c.credit_customer_id === p.credit_customer_id)
      if (cust) {
        await supabase
          .from("credit_customers")
          .update({
            outstanding_balance: Number(cust.outstanding_balance || 0) + Number(p.amount || 0),
            updated_at: new Date().toISOString(),
          })
          .eq("credit_customer_id", p.credit_customer_id)
      }
      toast.success("Payment Voided", `Restored ${formatCurrency(p.amount)} back to account balance`)
      await fetchData(true)
    } catch (error) {
      toast.error("Void Failed", getErrorMessage(error, "Could not remove payment"))
    }
  }

  // ==================== EXPORTS ====================

  const getScopedAccounts = () =>
    activeHealth === "all"
      ? ledgerSummary.accounts
      : ledgerSummary.accounts.filter((a) => a.healthTier === activeHealth)

  const exportToExcel = async () => {
    const scopedAccounts = getScopedAccounts()
    if (scopedAccounts.length === 0 && filteredSales.length === 0 && filteredPayments.length === 0) {
      toast.error("Nothing to Export", "No credit customer records match active filters")
      return
    }
    try {
      toast.loading("Building Ultra Premium Excel Workbook...")
      await exportCreditCustomersPremiumExcel({
        accounts: scopedAccounts,
        sales: filteredSales,
        payments: filteredPayments,
        customers,
        unregisteredDebtors: ledgerSummary.unregisteredDebtors,
        filterMeta: {
          searchQuery,
          healthFilter: activeHealth,
          dateFrom,
          dateTo,
        },
      })
      toast.dismiss()
      toast.success(
        "Premium Excel Downloaded",
        `${scopedAccounts.length} accounts, ${filteredSales.length} tickets & ${filteredPayments.length} receipts exported`
      )
    } catch (err) {
      toast.dismiss()
      toast.error("Excel Export Failed", getErrorMessage(err, "Could not build .xlsx workbook"))
    }
  }

  const exportToPdfOrPrint = (autoTriggerPrint = true) => {
    const scopedAccounts = getScopedAccounts()
    if (scopedAccounts.length === 0) {
      toast.error("Nothing to Export", "No credit customer accounts match active filters")
      return
    }
    const opened = exportCreditCustomersPortfolioA4PDF(
      {
        accounts: scopedAccounts,
        filterMeta: {
          searchQuery,
          healthFilter: activeHealth,
          dateFrom,
          dateTo,
        },
      },
      autoTriggerPrint
    )
    if (!opened) {
      toast.error("Popup Blocked", "Allow popups in your browser to view the A4 PDF / Print report")
    }
  }

  const handlePrintSingleStatementA4 = (cust: CreditCustomerRow) => {
    const opened = printCustomerStatementA4(
      {
        customer: cust,
        enrichedSales: filteredSales,
        payments: filteredPayments,
        fromDate: dateFrom || undefined,
        toDate: dateTo || undefined,
      },
      true
    )
    if (!opened) {
      toast.error("Popup Blocked", "Allow popups in your browser to print the A4 customer statement")
    }
  }

  const handleBatchPrintOwingStatements = () => {
    const owingAccounts = getScopedAccounts().filter((a) => a.effectiveBalance > 0)
    if (owingAccounts.length === 0) {
      toast.error("No Owing Accounts", "There are no accounts with outstanding balances in the current view")
      return
    }
    const opened = printBatchCustomerStatementsA4(
      {
        accounts: owingAccounts,
        enrichedSales: filteredSales,
        payments: filteredPayments,
        fromDate: dateFrom || undefined,
        toDate: dateTo || undefined,
      },
      true
    )
    if (!opened) {
      toast.error("Popup Blocked", "Allow popups in your browser to print batch A4 statements")
    }
  }

  const exportToCsv = () => {
    const headers = [
      "Account_ID",
      "Customer_Name",
      "Phone",
      "Email",
      "Credit_Limit_KES",
      "POS_Sales_KES",
      "Total_Paid_KES",
      "True_Balance_Due_KES",
      "DB_Stored_Balance_KES",
      "Out_Of_Sync",
      "Active",
      "Health",
    ]
    const csvRows = [
      headers.join(","),
      ...ledgerSummary.accounts.map((a) =>
        [
          `"ACCT-${String(a.customer.credit_customer_id).padStart(3, "0")}"`,
          `"${a.customer.customer_name.trim()}"`,
          `"${a.customer.phone || ""}"`,
          `"${a.customer.email || ""}"`,
          a.customer.credit_limit || 0,
          a.totalCreditSalesKes,
          a.totalPaidKes,
          a.effectiveBalance,
          a.dbStoredBalance,
          a.isOutOfSync ? "YES" : "NO",
          a.customer.is_active ? "ACTIVE" : "SUSPENDED",
          `"${a.healthTier}"`,
        ].join(",")
      ),
    ]
    const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `alpha-credit-customers-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success("CSV Exported", `${ledgerSummary.accounts.length} accounts exported`)
  }

  const hasFilters =
    datePreset !== "all" || dateFrom !== "" || dateTo !== "" || selectedStationId !== null || searchQuery.trim() !== ""

  return (
    <DashboardLayout>
      <div className="space-y-5">
        {/* 1. EXECUTIVE PEARL HEADER */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_30px_rgba(15,40,95,0.07)] p-4 sm:p-5 space-y-3.5 no-print">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className="w-12 h-12 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-[0_8px_22px_rgba(91,33,182,0.28)] ring-1 ring-white/40"
                style={{ background: "linear-gradient(135deg, #071b45 0%, #6d28d9 52%, #059669 100%)" }}
              >
                <Building2 className="w-6 h-6 text-emerald-300" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight truncate">
                    Credit Customers &amp; Fleet Accounts Hub
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 text-[10.5px] font-extrabold">
                    <ShieldCheck className="w-3 h-3" />
                    {kpis.totalAccounts} Accounts · {kpis.owingAccounts} Owing
                  </span>
                  {kpis.outOfSyncCount > 0 && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[10.5px] font-extrabold">
                      <AlertTriangle className="w-3 h-3" />
                      {kpis.outOfSyncCount} Balance Out of Sync
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  Manage corporate fleet profiles, receive settlements, reconcile DB debt balances &amp; print customer statements
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="hidden 2xl:flex items-center gap-1.5 mr-1">
                <Link
                  href="/dashboard/credit-sales"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 text-xs font-bold transition"
                >
                  <CreditCard className="w-3.5 h-3.5" /> Credit Sales
                </Link>
                <Link
                  href="/dashboard/credit-payments"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold transition"
                >
                  <Wallet className="w-3.5 h-3.5" /> Collections
                </Link>
                <Link
                  href="/dashboard/sales"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#f4f8ff] hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold transition"
                >
                  <Fuel className="w-3.5 h-3.5" /> Sales POS
                </Link>
              </div>

              {kpis.outOfSyncCount > 0 && (
                <Button
                  type="button"
                  onClick={handleSyncAllStale}
                  disabled={syncingAll}
                  className="rounded-full gap-1.5 text-xs font-bold !bg-amber-500 hover:!bg-amber-600 text-white shadow-sm"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingAll ? "animate-spin" : ""}`} />
                  Sync Stale ({kpis.outOfSyncCount})
                </Button>
              )}

              <Button
                type="button"
                onClick={() => {
                  setPaymentModalCustomer(null)
                  setShowReceivePaymentModal(true)
                }}
                className="rounded-full gap-1.5 text-xs font-bold !bg-emerald-600 hover:!bg-emerald-700 text-white shadow-sm"
              >
                <HandCoins className="w-3.5 h-3.5" /> Receive Payment
              </Button>

              <Button
                type="button"
                onClick={() => {
                  setEditingCustomer(null)
                  setShowCustomerModal(true)
                }}
                className="rounded-full gap-1.5 text-xs font-bold !bg-purple-600 hover:!bg-purple-700 text-white shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" /> Add Customer
              </Button>

              <Button
                variant="outline"
                onClick={exportToExcel}
                className="rounded-full gap-1.5 text-xs font-bold border-emerald-200 text-emerald-700 hover:bg-emerald-50"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> Excel (.xlsx)
              </Button>
              <Button
                variant="outline"
                onClick={() => exportToPdfOrPrint(true)}
                className="rounded-full gap-1.5 text-xs font-bold border-rose-200 text-rose-700 hover:bg-rose-50"
              >
                <FileText className="w-3.5 h-3.5" /> PDF
              </Button>
              <Button
                variant="outline"
                onClick={() => exportToPdfOrPrint(false)}
                className="rounded-full gap-1.5 text-xs font-bold border-slate-300 text-slate-800 hover:bg-slate-100"
              >
                <Printer className="w-3.5 h-3.5" /> Print A4
              </Button>
              <Button
                variant="outline"
                onClick={exportToCsv}
                className="rounded-full gap-1.5 text-xs font-bold border-blue-200 text-blue-700 hover:bg-blue-50"
              >
                <Download className="w-3.5 h-3.5" /> CSV
              </Button>
              <Button
                variant="outline"
                onClick={() => fetchData(true)}
                disabled={refreshing}
                className="rounded-full gap-1.5 text-xs font-bold"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
              </Button>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 mr-1">
                <Filter className="w-3.5 h-3.5 text-purple-600" /> Window:
              </span>
              {(
                [
                  { id: "today", label: "Today" },
                  { id: "7d", label: "7 Days" },
                  { id: "30d", label: "30 Days" },
                  { id: "90d", label: "90 Days" },
                  { id: "all", label: "All Time" },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className={`px-3 py-1 rounded-full text-xs font-bold transition ${
                    datePreset === p.id
                      ? "bg-slate-900 text-white shadow-sm"
                      : "bg-[#f4f7fc] text-slate-600 hover:bg-purple-50 hover:text-purple-700"
                  }`}
                >
                  {p.label}
                </button>
              ))}

              <select
                value={selectedStationId ?? ""}
                onChange={(e) => setSelectedStationId(e.target.value ? Number(e.target.value) : null)}
                className="ml-1 px-3 py-1 rounded-full border border-slate-200 bg-[#f8fbff] text-xs font-semibold text-slate-700 outline-none"
              >
                <option value="">All Stations</option>
                {stations.map((s) => (
                  <option key={s.station_id} value={s.station_id}>
                    {s.station_name}
                  </option>
                ))}
              </select>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Global search customer, receipt, phone..."
                  className="pl-8 pr-3 py-1 rounded-full border border-slate-200 bg-[#f8fbff] text-xs font-medium outline-none focus:border-purple-500 w-56"
                />
              </div>

              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    applyPreset("all")
                    setSelectedStationId(null)
                    setSearchQuery("")
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold"
                >
                  <RotateCcw className="w-3 h-3" /> Reset
                </button>
              )}
            </div>

            <div className="flex items-center gap-1 bg-[#f4f7fc] p-1 rounded-full border border-slate-200/80">
              {[
                { id: "all" as const, label: "All Views" },
                { id: "grid" as const, label: "Ledgers Only" },
                { id: "analytics" as const, label: "Charts Only" },
              ].map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setViewSection(v.id)}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold transition ${
                    viewSection === v.id
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 2. 6-CARD DATA-DRIVEN ULTRA HERO KPI STRIP */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-3.5">
          <UltraHeroCard
            variant="purple"
            icon={<Users className="w-4 h-4" />}
            label="Fleet Accounts"
            value={kpis.totalAccounts}
            badge={`${kpis.activeAccounts} Active`}
            sublabel="Registered corporate profiles"
            trendSeries={kpiSeries.accounts}
          />
          <UltraHeroCard
            variant="rose"
            icon={<Wallet className="w-4 h-4" />}
            label="True Receivables"
            value={formatCurrency(kpis.totalReceivables)}
            badge={kpis.overpaidAccounts > 0 ? `${kpis.owingAccounts} Owing · ${kpis.overpaidAccounts} Cr` : `${kpis.owingAccounts} Owing`}
            sublabel={
              kpis.totalPrepayments > 0
                ? `Customer Overpayments: Cr ${formatCurrency(kpis.totalPrepayments)}`
                : "Live POS sales - payments"
            }
            trendSeries={kpiSeries.receivables}
            onClick={() => {
              const firstOwing = ledgerSummary.accounts.find((a) => a.effectiveBalance > 0)?.customer || null
              setPaymentModalCustomer(firstOwing)
              setShowReceivePaymentModal(true)
            }}
          />
          <UltraHeroCard
            variant="blue"
            icon={<CreditCard className="w-4 h-4" />}
            label="Credit Dispatched"
            value={formatCurrency(kpis.totalSalesKes)}
            badge={`${filteredSales.length} Orders`}
            sublabel={`${kpis.totalLiters.toFixed(0)} L fueled on credit`}
            trendSeries={kpiSeries.sales}
          />
          <UltraHeroCard
            variant="emerald"
            icon={<HandCoins className="w-4 h-4" />}
            label="Total Settled"
            value={formatCurrency(kpis.totalPaidKes)}
            badge={`${kpis.collectionRate}% Rate`}
            sublabel={`${filteredPayments.length} receipts posted`}
            trendSeries={kpiSeries.collections}
          />
          <UltraHeroCard
            variant="amber"
            icon={<BarChart3 className="w-4 h-4" />}
            label="Limit Risk"
            value={kpis.riskCount}
            badge={`${kpis.avgLimitUtil}% Cap Used`}
            sublabel="Near or over credit ceiling"
            trendSeries={kpiSeries.utilization}
          />
          <UltraHeroCard
            variant="cyan"
            icon={<RefreshCw className="w-4 h-4" />}
            label="DB Sync Queue"
            value={kpis.outOfSyncCount}
            badge={kpis.outOfSyncCount > 0 ? "Needs Sync" : "100% Synced"}
            sublabel="Accounts needing ledger update"
            trendSeries={kpiSeries.outOfSync}
            onClick={handleSyncAllStale}
          />
        </div>

        {/* 3. ANALYTICS & TOP DEBTORS ROW */}
        {(viewSection === "all" || viewSection === "analytics") && (
          <div className="space-y-5">
            <CreditFlowTrendChart data={dailyFlow} />
            <ReceivablesHealthAndDebtorsCard
              accounts={ledgerSummary.accounts}
              totalIssuedAll={kpis.totalSalesKes}
              totalCollectedAll={kpis.totalPaidKes}
              activeHealth={activeHealth}
              onSelectHealth={(t) => setActiveHealth(t)}
              onReceivePayment={(cust) => {
                setPaymentModalCustomer(cust)
                setShowReceivePaymentModal(true)
              }}
              onOpenStatement={(cust) => setStatementCustomer(cust)}
            />
          </div>
        )}

        {/* 4. HUB MODULE NAVIGATION + MASSIVE GRIDS */}
        {(viewSection === "all" || viewSection === "grid") && (
          <div className="space-y-4">
            {/* Master Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-white/95 backdrop-blur-xl rounded-[20px] border border-white shadow-sm p-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: "directory" as const, label: "Customer Directory & Actions", count: ledgerSummary.accounts.length, icon: Users },
                  { id: "sales" as const, label: "Credit Sales Tickets", count: filteredSales.length, icon: CreditCard },
                  { id: "payments" as const, label: "Payments Received", count: filteredPayments.length, icon: HandCoins },
                  { id: "unregistered" as const, label: "Unregistered Debtors", count: ledgerSummary.unregisteredDebtors.length, icon: UserPlus },
                ].map((t) => {
                  const Icon = t.icon
                  const active = hubTab === t.id
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setHubTab(t.id)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                        active
                          ? "bg-slate-900 text-white shadow-sm"
                          : "text-slate-600 hover:bg-[#f4f7fc] hover:text-slate-900"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {t.label}
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                          active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {t.count}
                      </span>
                    </button>
                  )
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2 pr-2 text-xs">
                {customers[0] && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const topDebtor =
                          ledgerSummary.accounts.find((a) => a.effectiveBalance > 0)?.customer || customers[0]
                        setStatementCustomer(topDebtor)
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold transition"
                    >
                      <FileText className="w-3.5 h-3.5" /> Quick Statement Viewer
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const topDebtor =
                          ledgerSummary.accounts.find((a) => a.effectiveBalance > 0)?.customer || customers[0]
                        handlePrintSingleStatementA4(topDebtor)
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition"
                    >
                      <Printer className="w-3.5 h-3.5" /> Top Statement (A4)
                    </button>
                    <button
                      type="button"
                      onClick={handleBatchPrintOwingStatements}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold transition"
                    >
                      <Printer className="w-3.5 h-3.5" /> Batch Print Owing (A4)
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Directory Tab vs Credit Ledger Tabs */}
            {hubTab === "directory" ? (
              <CustomerDirectoryGrid
                loading={loading}
                accounts={getScopedAccounts()}
                onReceivePayment={(cust) => {
                  setPaymentModalCustomer(cust)
                  setShowReceivePaymentModal(true)
                }}
                onOpenStatement={(cust) => setStatementCustomer(cust)}
                onPrintStatementA4={handlePrintSingleStatementA4}
                onExportExcel={exportToExcel}
                onExportPdf={() => exportToPdfOrPrint(true)}
                onExportCsv={exportToCsv}
                onBatchPrintStatements={handleBatchPrintOwingStatements}
                onSyncAccount={handleSyncCustomerBalance}
                onEditCustomer={(cust) => {
                  setEditingCustomer(cust)
                  setShowCustomerModal(true)
                }}
                onToggleActive={handleToggleActive}
                onDeleteCustomer={handleDeleteCustomer}
                onAddCustomer={() => {
                  setEditingCustomer(null)
                  setShowCustomerModal(true)
                }}
              />
            ) : (
              <CreditMassiveDataGrid
                loading={loading}
                activeTab={hubTab as CreditLedgerTab}
                onTabChange={(t) => setHubTab(t as HubTab)}
                enrichedSales={filteredSales}
                accounts={ledgerSummary.accounts}
                payments={filteredPayments}
                customers={customers}
                unregisteredDebtors={ledgerSummary.unregisteredDebtors}
                onReceivePayment={(cust) => {
                  setPaymentModalCustomer(cust)
                  setShowReceivePaymentModal(true)
                }}
                onOpenStatement={(cust) => setStatementCustomer(cust)}
                onViewSaleInvoice={(sale) => setInvoiceSale(sale)}
                onPrintSaleThermalDirect={(sale) => {
                  const cust = sale.matchedCustomer || null
                  const acc = cust
                    ? ledgerSummary.accounts.find((a) => a.customer.credit_customer_id === cust.credit_customer_id)
                    : null
                  printThermalCreditReceipt(sale, acc, stations)
                }}
                onPrintSaleInvoiceDirect={(sale) => {
                  const cust = sale.matchedCustomer || null
                  const acc = cust
                    ? ledgerSummary.accounts.find((a) => a.customer.credit_customer_id === cust.credit_customer_id)
                    : null
                  printDetailedCreditInvoice(sale, acc, stations)
                }}
                onRegisterDebtor={handleRegisterDebtor}
                onViewPaymentReceipt={(p) => {
                  const cust = customers.find((c) => c.credit_customer_id === p.credit_customer_id)
                  const acc = cust
                    ? ledgerSummary.accounts.find((a) => a.customer.credit_customer_id === cust.credit_customer_id)
                    : undefined
                  setReceiptData({
                    payment: p,
                    customer: cust,
                    newBalance: acc ? acc.effectiveBalance : Number(cust?.outstanding_balance || 0),
                  })
                }}
                onVoidPayment={handleVoidPayment}
              />
            )}
          </div>
        )}
      </div>

      {/* 5. MODALS */}
      {showCustomerModal && (
        <UltraCustomerFormModal
          customer={editingCustomer}
          onSave={handleSaveCustomer}
          onClose={() => {
            setShowCustomerModal(false)
            setEditingCustomer(null)
          }}
        />
      )}

      {showReceivePaymentModal && (
        <ReceiveCreditPaymentModal
          customers={customers}
          accounts={ledgerSummary.accounts}
          enrichedSales={enrichedAllSales}
          initialCustomerId={paymentModalCustomer?.credit_customer_id ?? null}
          defaultReceivedBy={currentUserName}
          onSavePayment={handleSavePayment}
          onSyncCustomerBalance={handleSyncCustomerBalance}
          onClose={() => {
            setShowReceivePaymentModal(false)
            setPaymentModalCustomer(null)
          }}
        />
      )}

      {statementCustomer && (
        <CustomerStatementModal
          customers={customers}
          initialCustomer={statementCustomer}
          enrichedSales={enrichedAllSales}
          payments={creditPayments}
          onReceivePayment={(c) => {
            setStatementCustomer(null)
            setPaymentModalCustomer(c)
            setShowReceivePaymentModal(true)
          }}
          onClose={() => setStatementCustomer(null)}
        />
      )}

      {invoiceSale && (
        <CreditSaleInvoiceModal
          sale={invoiceSale}
          stations={stations}
          account={
            invoiceSale.matchedCustomer
              ? ledgerSummary.accounts.find(
                  (a) => a.customer.credit_customer_id === invoiceSale.matchedCustomer!.credit_customer_id
                ) || null
              : null
          }
          onReceivePayment={(c) => {
            setInvoiceSale(null)
            setPaymentModalCustomer(c)
            setShowReceivePaymentModal(true)
          }}
          onOpenStatement={(c) => {
            setInvoiceSale(null)
            setStatementCustomer(c)
          }}
          onClose={() => setInvoiceSale(null)}
        />
      )}

      {receiptData && (
        <PaymentReceiptViewModal
          payment={receiptData.payment}
          customer={receiptData.customer}
          newBalance={receiptData.newBalance}
          onClose={() => setReceiptData(null)}
        />
      )}
    </DashboardLayout>
  )
}
