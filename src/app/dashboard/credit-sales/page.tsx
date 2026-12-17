"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import Link from "next/link"
import {
  HandCoins,
  Search,
  RefreshCw,
  Filter,
  Droplets,
  Building2,
  CreditCard,
  Download,
  FileSpreadsheet,
  Printer,
  FileText,
  ReceiptText,
  Wallet,
  AlertTriangle,
  Users,
  TrendingDown,
  RotateCcw,
  Layers,
  BarChart3,
  Plus,
  Table2,
  UserPlus,
} from "lucide-react"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Button } from "@/components/ui/button"
import { UltraHeroCard } from "@/components/ui/ultra-hero-card"
import { toast } from "@/components/ui/toast"
import { formatCurrency, formatDateTime, getErrorMessage } from "@/lib/utils"
import { exportStyledExcel, exportStyledPDF, exportStyledCSV, type ExportColumn } from "@/lib/credit-export"
import { supabase, isSupabaseConfigured } from "@/lib/supabase"
import {
  enrichCreditSales,
  buildEnrichedCreditAccounts,
  buildDailyCreditFlow,
  type CreditSaleRaw,
  type CreditCustomerRow,
  type CreditPaymentRow,
  type EnrichedCreditAccount,
  type EnrichedCreditSale,
  type StationMeta,
  type PumpMeta,
  type FuelTypeMeta,
  type UserMeta,
  type AccountHealthTier,
  type UnregisteredDebtorSummary,
} from "@/components/credit-sales/credit-intelligence"
import {
  CreditFlowTrendChart,
  ReceivablesHealthAndDebtorsCard,
  ReceiveCreditPaymentModal,
  PaymentReceiptViewModal,
  CustomerStatementModal,
  CreditSaleInvoiceModal,
  printDetailedCreditInvoice,
  printThermalCreditReceipt,
} from "@/components/credit-sales/credit-visuals"
import { type CreditReceiptDocumentData } from "@/lib/credit-receipt-print"
import {
  CreditMassiveDataGrid,
  type CreditLedgerTab,
} from "@/components/credit-sales/credit-datagrid"
import {
  RecordCreditSaleModal,
  type CreateOfficeCreditSalePayload,
} from "@/components/credit-sales/record-credit-sale-modal"

type ViewSection = "all" | "analytics" | "grid"
type DatePreset = "today" | "7d" | "30d" | "90d" | "all"

function isoDateDaysAgo(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return d.toISOString().slice(0, 10)
}

export default function CreditSalesPage() {
  const [creditSales, setCreditSales] = useState<CreditSaleRaw[]>([])
  const [customers, setCustomers] = useState<CreditCustomerRow[]>([])
  const [payments, setPayments] = useState<CreditPaymentRow[]>([])
  const [stations, setStations] = useState<StationMeta[]>([])
  const [pumps, setPumps] = useState<PumpMeta[]>([])
  const [fuelTypes, setFuelTypes] = useState<FuelTypeMeta[]>([])
  const [users, setUsers] = useState<UserMeta[]>([])

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [receivedByDefault, setReceivedByDefault] = useState("Admin")

  // Filters & Layout State
  const [datePreset, setDatePreset] = useState<DatePreset>("all")
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")
  const [filterStation, setFilterStation] = useState<number | null>(null)
  const [filterFuel, setFilterFuel] = useState<number | null>(null)
  const [filterCustomerId, setFilterCustomerId] = useState<number | null>(null)
  const [filterHealth, setFilterHealth] = useState<AccountHealthTier | "all">("all")
  const [searchQuery, setSearchQuery] = useState("")
  const [viewSection, setViewSection] = useState<ViewSection>("all")
  const [activeTab, setActiveTab] = useState<CreditLedgerTab>("sales")

  // Modals State
  const [showNewCreditSaleModal, setShowNewCreditSaleModal] = useState(false)
  const [saleModalCustomerId, setSaleModalCustomerId] = useState<number | null>(null)
  const [paymentModalCustomerId, setPaymentModalCustomerId] = useState<number | null>(null)
  const [showPaymentModal, setShowPaymentModal] = useState(false)
  const [statementCustomer, setStatementCustomer] = useState<CreditCustomerRow | null>(null)
  const [invoiceSale, setInvoiceSale] = useState<EnrichedCreditSale | null>(null)
  const [receiptData, setReceiptData] = useState<{
    payment: CreditPaymentRow
    customer: CreditCustomerRow | undefined
    newBalance: number
  } | null>(null)

  const applyPreset = (preset: DatePreset) => {
    setDatePreset(preset)
    if (preset === "all") {
      setFromDate("")
      setToDate("")
    } else if (preset === "today") {
      const t = isoDateDaysAgo(0)
      setFromDate(t)
      setToDate(t)
    } else if (preset === "7d") {
      setFromDate(isoDateDaysAgo(7))
      setToDate(isoDateDaysAgo(0))
    } else if (preset === "30d") {
      setFromDate(isoDateDaysAgo(30))
      setToDate(isoDateDaysAgo(0))
    } else {
      setFromDate(isoDateDaysAgo(90))
      setToDate(isoDateDaysAgo(0))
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
      const [salesRes, custRes, payRes, stRes, pmpRes, ftRes, usrRes] = await Promise.all([
        supabase
          .from("sales")
          .select("*")
          .or("transaction_status.eq.CREDIT,payment_method.eq.credit,checkout_request_id.eq.OFFICE_CUSTOMER_SALE")
          .order("created_at", { ascending: false })
          .limit(2000),
        supabase.from("credit_customers").select("*").order("customer_name"),
        supabase.from("credit_payments").select("*").order("created_at", { ascending: false }).limit(1500),
        supabase.from("stations").select("*").eq("is_active", true).order("station_name"),
        supabase.from("pumps").select("pump_id, pump_name, station_id, fuel_type_id").eq("is_active", true),
        supabase.from("fuel_types").select("fuel_type_id, fuel_name, color_code, price_per_liter").eq("is_active", true),
        supabase.from("users_new").select("user_id, full_name").eq("is_active", true),
      ])

      if (salesRes.error) throw salesRes.error
      if (custRes.error) throw custRes.error
      if (payRes.error) throw payRes.error

      setCreditSales((salesRes.data || []) as CreditSaleRaw[])
      setCustomers((custRes.data || []) as CreditCustomerRow[])
      setPayments((payRes.data || []) as CreditPaymentRow[])
      setStations((stRes.data || []) as StationMeta[])
      setPumps((pmpRes.data || []) as PumpMeta[])
      setFuelTypes((ftRes.data || []) as FuelTypeMeta[])
      setUsers((usrRes.data || []) as UserMeta[])
    } catch (error: unknown) {
      console.error("Failed loading credit workspace:", error)
      toast.error("Failed Loading Credit Center", getErrorMessage(error, "Database read failed"))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    try {
      const raw = localStorage.getItem("currentUser") || localStorage.getItem("user_session")
      if (raw) {
        const parsed = JSON.parse(raw)
        const name = parsed.fullName || parsed.username || "Admin"
        setReceivedByDefault(name)
      }
    } catch {
      // ignore session read errors
    }
    fetchData(false)
  }, [fetchData])

  const handleQuickAddCustomer = async (input: {
    customerName: string
    phone: string
    creditLimit: number
    openingBalance?: number
  }): Promise<CreditCustomerRow | null> => {
    if (!supabase) return null
    try {
      const { data: created, error } = await supabase
        .from("credit_customers")
        .insert([
          {
            customer_name: input.customerName.trim(),
            phone: input.phone.trim() || null,
            credit_limit: input.creditLimit || 0,
            outstanding_balance: Number(input.openingBalance || 0),
            is_active: true,
          },
        ])
        .select()
        .single()
      if (error) throw error
      const row = created as CreditCustomerRow
      setCustomers((prev) => [...prev, row].sort((a, b) => a.customer_name.localeCompare(b.customer_name)))
      toast.success("Customer Account Created", `${row.customer_name} added & selected`)
      return row
    } catch (err) {
      toast.error("Failed Adding Customer", getErrorMessage(err, "Database insert failed"))
      return null
    }
  }

  const handleCreateCreditSale = async (
    payload: CreateOfficeCreditSalePayload
  ): Promise<CreditReceiptDocumentData | null> => {
    if (!supabase) throw new Error("Database not configured")

    // 1. Resolve open shift on pump or auto-open a shift
    const { data: openShifts } = await supabase
      .from("pump_shifts")
      .select("pump_shift_id")
      .eq("pump_id", payload.pumpId)
      .eq("is_closed", false)
      .order("opening_time", { ascending: false })
      .limit(1)

    let resolvedShiftId = openShifts?.[0]?.pump_shift_id || 0
    if (!resolvedShiftId) {
      const nairobiHour = Number(
        new Intl.DateTimeFormat("en-GB", {
          timeZone: "Africa/Nairobi",
          hour: "2-digit",
          hour12: false,
        }).format(new Date())
      )
      const preferredShiftDef = nairobiHour >= 6 && nairobiHour < 18 ? 4 : 5
      const { data: shiftDefs } = await supabase.from("shifts").select("shift_id").limit(10)
      const shiftDefId =
        shiftDefs?.find((s) => s.shift_id === preferredShiftDef)?.shift_id ||
        shiftDefs?.[0]?.shift_id ||
        preferredShiftDef

      const { data: openedShift, error: shiftErr } = await supabase
        .from("pump_shifts")
        .insert({
          pump_id: payload.pumpId,
          shift_id: shiftDefId,
          attendant_id: payload.attendantId,
          station_id: payload.stationId,
          opening_reading: 0,
          opening_time: new Date().toISOString(),
          is_closed: false,
          fuel_price_per_liter: payload.pricePerLiter,
        })
        .select("pump_shift_id")
        .single()

      if (shiftErr || !openedShift) {
        throw shiftErr || new Error("Could not open active pump shift for sale dispatch")
      }
      resolvedShiftId = openedShift.pump_shift_id
    }

    // 2. Generate next sequential RCP-XXXXX sale number safely
    const { data: latestSaleRows } = await supabase
      .from("sales")
      .select("sale_id_no")
      .order("sale_id", { ascending: false })
      .limit(1)

    const baseNum = parseInt((latestSaleRows?.[0]?.sale_id_no || "").replace(/\D/g, ""), 10) || 0
    const nowIso = new Date().toISOString()
    const customerRef = (payload.customer.phone?.trim() || payload.customer.customer_name.trim()).slice(0, 20)
    const isCredit = payload.paymentMethod === "credit"
    const paidNowKes = isCredit
      ? Math.max(0, Math.min(payload.amountKes, payload.paidAmountKes))
      : payload.amountKes
    const todayDebt = isCredit ? Math.max(0, payload.amountKes - paidNowKes) : 0

    let insertedSale: { sale_id: number; sale_id_no: string } | null = null
    let lastError: unknown = null
    for (let attempt = 0; attempt < 6; attempt++) {
      const candidateReceipt = `RCP-${String(baseNum + 1 + attempt).padStart(5, "0")}`
      const { data: ins, error: insErr } = await supabase
        .from("sales")
        .insert({
          sale_id_no: candidateReceipt,
          pump_shift_id: resolvedShiftId,
          pump_id: payload.pumpId,
          attendant_id: payload.attendantId,
          amount: payload.amountKes,
          total_amount: payload.amountKes,
          customer_mobile_no: customerRef,
          transaction_status: isCredit ? "CREDIT" : "COMPLETED",
          payment_method: isCredit ? "credit" : payload.paymentMethod,
          mpesa_receipt_number: payload.mpesaCode || null,
          checkout_request_id: isCredit ? null : "OFFICE_CUSTOMER_SALE",
          station_id: payload.stationId,
          fuel_type_id: payload.fuelTypeId,
          liters_sold: payload.litersSold,
          price_per_liter: payload.pricePerLiter,
          sale_time: nowIso,
        })
        .select("sale_id, sale_id_no")
        .single()

      if (!insErr && ins) {
        insertedSale = ins as { sale_id: number; sale_id_no: string }
        break
      }
      lastError = insErr
      const msg = (insErr?.message || "").toLowerCase()
      if (msg.includes("duplicate") || msg.includes("23505") || insErr?.code === "23505") {
        continue
      }
      throw insErr
    }

    if (!insertedSale) {
      throw lastError || new Error("Failed to save office sale")
    }

    // 3. Read customer balance before update so previousDebt -> totalOutstandingDebt stays exact
    const { data: custNow } = await supabase
      .from("credit_customers")
      .select("outstanding_balance")
      .eq("credit_customer_id", payload.customer.credit_customer_id)
      .single()

    const matchingAccount = allAccounts.find(
      (a) => a.customer.credit_customer_id === payload.customer.credit_customer_id
    )
    const previousDebt = matchingAccount
      ? matchingAccount.effectiveBalance
      : Number(custNow?.outstanding_balance ?? payload.customer.outstanding_balance ?? 0)

    // 4. If partial/upfront deposit paid on a Credit Sale, record linked payment + adjust balance by net debt only
    if (isCredit && paidNowKes > 0) {
      await supabase.from("credit_payments").insert([
        {
          credit_customer_id: payload.customer.credit_customer_id,
          amount: paidNowKes,
          payment_method: payload.upfrontMethod,
          reference_number: payload.mpesaCode || insertedSale.sale_id_no,
          notes: `UPFRONT|${insertedSale.sale_id_no}|${payload.vehicleReg ? `REG:${payload.vehicleReg}` : "Counter Deposit"}`,
          received_by: receivedByDefault,
        },
      ])
    }

    const totalOutstandingDebt = isCredit
      ? Number((previousDebt + todayDebt).toFixed(2))
      : previousDebt

    if (isCredit && custNow && todayDebt > 0) {
      await supabase
        .from("credit_customers")
        .update({
          outstanding_balance: Number(custNow.outstanding_balance || 0) + todayDebt,
          updated_at: nowIso,
        })
        .eq("credit_customer_id", payload.customer.credit_customer_id)
    }

    const stationObj = stations.find((s) => s.station_id === payload.stationId) || stations[0]
    const pumpObj = pumps.find((p) => p.pump_id === payload.pumpId)
    const ftId = payload.fuelTypeId ?? pumpObj?.fuel_type_id ?? null
    const fuelObj = ftId ? fuelTypes.find((f) => f.fuel_type_id === ftId) : null
    const attendantObj = users.find((u) => u.user_id === payload.attendantId)
    const addrParts = [stationObj?.physical_address, stationObj?.city, stationObj?.county].filter(Boolean)

    const receiptDoc: CreditReceiptDocumentData = {
      receiptNo: insertedSale.sale_id_no,
      invoiceNo: `INV-${insertedSale.sale_id_no}`,
      saleDateIso: nowIso,
      companyName: "ALPHA ENERGY PETROLEUM GROUP",
      stationName: stationObj?.station_name || "Main Service Station",
      stationCode: stationObj?.station_code || null,
      stationAddress: addrParts.length > 0 ? addrParts.join(" · ") : "Kenya Forecourt Operations",
      stationPhone: stationObj?.station_phone || null,
      stationTill: stationObj?.mpesa_till_number || null,
      stationShortcode: stationObj?.mpesa_shortcode || null,
      customerName: payload.customer.customer_name,
      customerPhone: payload.customer.phone || "—",
      customerEmail: payload.customer.email || null,
      customerAddress: payload.customer.address || null,
      isRegisteredAccount: true,
      vehicleReg: payload.vehicleReg || null,
      pumpName: pumpObj?.pump_name || `Pump #${payload.pumpId}`,
      fuelName: fuelObj?.fuel_name || "Fuel",
      litersSold: payload.litersSold,
      pricePerLiter: payload.pricePerLiter,
      totalAmount: payload.amountKes,
      paymentMethod: payload.paymentMethod,
      mpesaCode: payload.mpesaCode || null,
      upfrontPaymentMethod: isCredit && paidNowKes > 0 ? payload.upfrontMethod : null,
      paidAmount: paidNowKes,
      todayDebt,
      previousDebt,
      totalOutstandingDebt,
      creditLimit: Number(payload.customer.credit_limit || 0),
      attendantName: attendantObj?.full_name || receivedByDefault || "Office",
      shiftId: resolvedShiftId,
    }

    toast.success(
      isCredit ? "Credit Sale Recorded" : "Customer Sales Receipt Recorded",
      `${insertedSale.sale_id_no} · ${payload.customer.customer_name} (${formatCurrency(payload.amountKes)})`
    )
    await fetchData(true)
    return receiptDoc
  }

  // Enrich all credit & counter sales across lifetime (for accurate account statement & unregistered detection)
  const enrichedAllSales = useMemo(
    () =>
      enrichCreditSales({
        sales: creditSales,
        customers,
        stations,
        pumps,
        fuelTypes,
        users,
        payments,
      }),
    [creditSales, customers, stations, pumps, fuelTypes, users, payments]
  )

  const { accounts: allAccounts, unregisteredDebtors } = useMemo(
    () => buildEnrichedCreditAccounts(customers, enrichedAllSales, payments),
    [customers, enrichedAllSales, payments]
  )

  // Filtered Credit Sales in active UI window
  const filteredSales = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return enrichedAllSales.filter((s) => {
      const d = s.saleDateIso?.split("T")[0]
      if (fromDate && (!d || d < fromDate)) return false
      if (toDate && (!d || d > toDate)) return false
      if (filterStation && s.raw.station_id !== filterStation) return false
      if (filterFuel && s.raw.fuel_type_id !== filterFuel) return false
      if (filterCustomerId && s.matchedCustomer?.credit_customer_id !== filterCustomerId) return false
      if (!q) return true
      return (
        s.receiptNo.toLowerCase().includes(q) ||
        s.displayCustomerName.toLowerCase().includes(q) ||
        s.displayPhone.toLowerCase().includes(q) ||
        s.stationName.toLowerCase().includes(q) ||
        s.pumpName.toLowerCase().includes(q) ||
        s.fuelName.toLowerCase().includes(q)
      )
    })
  }, [enrichedAllSales, fromDate, toDate, filterStation, filterFuel, filterCustomerId, searchQuery])

  // Filtered Accounts by health tier + search + customer filter
  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return allAccounts.filter((a) => {
      if (filterHealth !== "all" && a.healthTier !== filterHealth) return false
      if (filterCustomerId && a.customer.credit_customer_id !== filterCustomerId) return false
      if (!q) return true
      return (
        a.customer.customer_name.toLowerCase().includes(q) ||
        (a.customer.phone || "").toLowerCase().includes(q)
      )
    })
  }, [allAccounts, filterHealth, filterCustomerId, searchQuery])

  // Filtered Payments in active UI window
  const filteredPayments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return payments.filter((p) => {
      const d = p.created_at?.split("T")[0]
      if (fromDate && (!d || d < fromDate)) return false
      if (toDate && (!d || d > toDate)) return false
      if (filterCustomerId && p.credit_customer_id !== filterCustomerId) return false
      if (!q) return true
      const cust = customers.find((c) => c.credit_customer_id === p.credit_customer_id)
      return (
        (cust?.customer_name || "").toLowerCase().includes(q) ||
        (p.reference_number || "").toLowerCase().includes(q) ||
        p.payment_method.toLowerCase().includes(q)
      )
    })
  }, [payments, fromDate, toDate, filterCustomerId, searchQuery, customers])

  const dailyFlow = useMemo(
    () => buildDailyCreditFlow(filteredSales, filteredPayments),
    [filteredSales, filteredPayments]
  )

  const heroStats = useMemo(() => {
    const totalReceivables = allAccounts.reduce((s, a) => s + Math.max(0, a.effectiveBalance), 0)
    const owingAccounts = allAccounts.filter((a) => a.effectiveBalance > 0.01).length
    const periodSalesKes = filteredSales.reduce((s, x) => s + x.amountKes, 0)
    const periodSalesLiters = filteredSales.reduce((s, x) => s + x.litersSold, 0)
    const periodCollected = filteredPayments.reduce((s, p) => s + Number(p.amount || 0), 0)
    const totalCollectedAll = payments.reduce((s, p) => s + Number(p.amount || 0), 0)
    const totalIssuedAll = enrichedAllSales.reduce((s, x) => s + x.amountKes, 0)
    const recoveryPct =
      totalCollectedAll + totalReceivables > 0
        ? Math.round((totalCollectedAll / (totalCollectedAll + totalReceivables)) * 100)
        : 0
    const riskAccounts = allAccounts.filter(
      (a) => a.healthTier === "over_limit" || a.healthTier === "near_limit"
    ).length

    return {
      totalReceivables,
      owingAccounts,
      periodSalesKes,
      periodSalesCount: filteredSales.length,
      avgCreditTicket: filteredSales.length > 0 ? periodSalesKes / filteredSales.length : 0,
      periodSalesLiters,
      periodCollected,
      periodPaymentsCount: filteredPayments.length,
      totalCollectedAll,
      totalIssuedAll,
      recoveryPct,
      riskAccounts,
    }
  }, [allAccounts, filteredSales, filteredPayments, payments, enrichedAllSales])

  // Record credit payment directly to Supabase (credit_payments + reconciled credit_customers.outstanding_balance)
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
      "Credit Payment Saved",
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

  // Reconcile stale DB outstanding_balance directly with live POS sales - payments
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
    } catch (err) {
      toast.error("Sync Failed", getErrorMessage(err, "Could not sync balance"))
    }
  }

  // Register POS debtor directly into credit_customers and launch payment dialog
  const handleRegisterDebtor = async (d: UnregisteredDebtorSummary) => {
    if (!supabase) return
    try {
      const cleanPhone = /^\+?\d{7,15}$/.test(d.name.replace(/\s+/g, "")) ? d.name.trim() : null
      const { data: created, error } = await supabase
        .from("credit_customers")
        .insert([
          {
            customer_name: d.name,
            phone: cleanPhone,
            outstanding_balance: d.totalAmountKes,
            credit_limit: 0,
            is_active: true,
          },
        ])
        .select()
        .single()
      if (error) throw error
      toast.success("Debtor Registered", `${d.name} registered with balance ${formatCurrency(d.totalAmountKes)}`)
      await fetchData(true)
      if (created) {
        setPaymentModalCustomerId((created as CreditCustomerRow).credit_customer_id)
        setShowPaymentModal(true)
      }
    } catch (err) {
      toast.error("Registration Failed", getErrorMessage(err, "Could not register account"))
    }
  }

  const handleVoidPayment = async (p: CreditPaymentRow) => {
    if (!supabase) return
    const cust = customers.find((c) => c.credit_customer_id === p.credit_customer_id)
    if (
      !confirm(
        `Void payment #${p.credit_payment_id} (${formatCurrency(p.amount)}) for ${
          cust?.customer_name || "customer"
        }? Outstanding balance will be restored.`
      )
    ) {
      return
    }
    try {
      const { error: delErr } = await supabase
        .from("credit_payments")
        .delete()
        .eq("credit_payment_id", p.credit_payment_id)
      if (delErr) throw delErr

      if (cust) {
        await supabase
          .from("credit_customers")
          .update({
            outstanding_balance: Number(cust.outstanding_balance || 0) + Number(p.amount || 0),
            updated_at: new Date().toISOString(),
          })
          .eq("credit_customer_id", cust.credit_customer_id)
      }
      toast.success("Payment Reversed", "Payment voided & balance restored")
      await fetchData(true)
    } catch (err) {
      toast.error("Void Failed", getErrorMessage(err, "Could not void payment"))
    }
  }

  const openReceivePayment = (customer?: CreditCustomerRow | null) => {
    if (customers.length === 0) {
      toast.error("No Registered Accounts", "Register an account from Credit Customers or Unregistered Debtors first")
      return
    }
    setPaymentModalCustomerId(customer?.credit_customer_id || null)
    setShowPaymentModal(true)
  }

  const openStatementForDefault = () => {
    const first =
      (filterCustomerId ? customers.find((c) => c.credit_customer_id === filterCustomerId) : null) ||
      allAccounts[0]?.customer ||
      customers[0] ||
      null
    if (!first) {
      toast.error("No Accounts Found", "No registered credit customers exist yet")
      return
    }
    setStatementCustomer(first)
  }

  // Export Credit Sales Report
  const buildCreditReportPayload = () => {
    const columns: ExportColumn[] = [
      { header: "Receipt No", key: "receipt", width: 16, align: "left", type: "text" },
      { header: "Date & Time", key: "date", width: 22, align: "left", type: "text" },
      { header: "Customer", key: "customer", width: 26, align: "left", type: "text" },
      { header: "Phone", key: "phone", width: 16, align: "left", type: "text" },
      { header: "Station", key: "station", width: 18, align: "left", type: "text" },
      { header: "Fuel Grade", key: "fuel", width: 16, align: "left", type: "text" },
      { header: "Liters", key: "liters", width: 14, align: "right", type: "liters" },
      { header: "Credit Amount", key: "amount", width: 18, align: "right", type: "currency" },
    ]
    const rows = filteredSales.map((s) => ({
      receipt: s.receiptNo,
      date: formatDateTime(s.saleDateIso),
      customer: s.displayCustomerName,
      phone: s.displayPhone,
      station: s.stationName,
      fuel: s.fuelName,
      liters: Number(s.litersSold.toFixed(2)),
      amount: s.amountKes,
    }))
    return {
      companyName: "ALPHA ENERGY LIMITED",
      reportTitle: "CREDIT FUEL SALES & RECEIVABLES REPORT",
      reportSubtitle: "Forecourt Credit Dispatches & Debt Portfolio",
      dateRangeText: `${fromDate || "All Start"} to ${toDate || "Today"}`,
      fileName: "Alpha_Energy_Credit_Sales",
      accentColorHex: "6D28D9",
      summaryItems: [
        { label: "Credit Sales", value: formatCurrency(heroStats.periodSalesKes) },
        { label: "Total Liters", value: `${heroStats.periodSalesLiters.toFixed(1)} L` },
        { label: "Payments Collected", value: formatCurrency(heroStats.periodCollected) },
        { label: "Outstanding Receivables", value: formatCurrency(heroStats.totalReceivables) },
      ],
      columns,
      rows,
      totalsRow: {
        receipt: "TOTALS",
        date: `${filteredSales.length} dispatches`,
        customer: "",
        phone: "",
        station: "",
        fuel: "",
        liters: Number(heroStats.periodSalesLiters.toFixed(2)),
        amount: heroStats.periodSalesKes,
      },
    }
  }

  const clearFilters = () => {
    applyPreset("all")
    setFilterStation(null)
    setFilterFuel(null)
    setFilterCustomerId(null)
    setFilterHealth("all")
    setSearchQuery("")
  }

  const hasFilters =
    datePreset !== "all" ||
    fromDate !== "" ||
    toDate !== "" ||
    filterStation !== null ||
    filterFuel !== null ||
    filterCustomerId !== null ||
    filterHealth !== "all" ||
    searchQuery.trim() !== ""

  return (
    <DashboardLayout>
      <div className="space-y-5">
        {/* 1. EXECUTIVE PEARL COMMAND HEADER */}
        <div className="bg-white/95 backdrop-blur-xl rounded-[24px] border border-white shadow-[0_6px_30px_rgba(15,40,95,0.07)] p-4 sm:p-5 space-y-3.5 no-print">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className="w-12 h-12 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-[0_8px_22px_rgba(124,58,237,0.3)] ring-1 ring-white/40"
                style={{ background: "linear-gradient(135deg, #071b45 0%, #6d28d9 52%, #059669 100%)" }}
              >
                <HandCoins className="w-6 h-6 text-emerald-300" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight truncate">
                    Credit Sales, Collections &amp; Statements Hub
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 text-[10.5px] font-extrabold">
                    <CreditCard className="w-3 h-3" />
                    {customers.length} Accounts · {heroStats.recoveryPct}% Recovery
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  Dispatch credit fuel, collect M-Pesa/Cash/EFT payments into Supabase &amp; inspect live running statements
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="hidden 2xl:flex items-center gap-1.5 mr-1">
                <Link
                  href="/dashboard/credit-customers"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#f5f3ff] hover:bg-purple-100 text-purple-700 border border-purple-200 text-xs font-bold transition"
                >
                  <Building2 className="w-3.5 h-3.5" /> Accounts
                </Link>
                <Link
                  href="/dashboard/credit-payments"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#ecfdf5] hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold transition"
                >
                  <Wallet className="w-3.5 h-3.5" /> Payments
                </Link>
              </div>

              <div className="inline-flex items-center p-1 rounded-full bg-slate-100 border border-slate-200/80">
                {(
                  [
                    { id: "all", label: "Full Command", icon: Layers },
                    { id: "analytics", label: "Analytics", icon: BarChart3 },
                    { id: "grid", label: "DataGrid", icon: Table2 },
                  ] as const
                ).map((mode) => {
                  const Icon = mode.icon
                  const act = viewSection === mode.id
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setViewSection(mode.id)}
                      className={`px-2.5 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1 transition ${
                        act ? "bg-slate-900 text-white shadow-xs" : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{mode.label}</span>
                    </button>
                  )
                })}
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const target = filteredSales[0] || enrichedAllSales[0]
                  if (!target) {
                    toast.error("No Invoices", "No credit sales match current filters")
                    return
                  }
                  setInvoiceSale(target)
                }}
              >
                <ReceiptText className="w-3.5 h-3.5 text-purple-700" /> Print Invoice
              </Button>
              <Button variant="outline" size="sm" onClick={openStatementForDefault}>
                <FileText className="w-3.5 h-3.5" /> Statements
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  if (filteredSales.length === 0) return toast.error("No Data", "Nothing to export")
                  await exportStyledExcel(buildCreditReportPayload())
                  toast.success("Excel Saved", "Credit report downloaded")
                }}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (filteredSales.length === 0) return toast.error("No Data", "Nothing to export")
                  exportStyledPDF(buildCreditReportPayload())
                }}
              >
                <Printer className="w-3.5 h-3.5" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (filteredSales.length === 0) return toast.error("No Data", "Nothing to export")
                  exportStyledCSV(buildCreditReportPayload())
                }}
              >
                <Download className="w-3.5 h-3.5" />
              </Button>
              <Button variant="outline" size="sm" onClick={() => fetchData(true)} loading={refreshing}>
                <RefreshCw className="w-3.5 h-3.5" />
              </Button>
              <Button
                size="sm"
                onClick={() => setShowNewCreditSaleModal(true)}
                className="bg-gradient-to-r from-indigo-600 to-purple-700 text-white hover:opacity-95 shadow-sm"
              >
                <Plus className="w-4 h-4" /> Record Credit Sale
              </Button>
              <Button variant="aurora" size="sm" onClick={() => openReceivePayment(null)}>
                <HandCoins className="w-4 h-4" /> Receive Payment
              </Button>
            </div>
          </div>

          {/* Multi-Dimension Filter Dock */}
          <div className="pt-3 border-t border-slate-100 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 mr-1">
                  <Filter className="w-3.5 h-3.5" /> Window:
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
                    className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
                      datePreset === p.id
                        ? "bg-purple-700 text-white border-purple-700 shadow-xs"
                        : "bg-[#f8fbff] text-slate-600 border-slate-200 hover:border-purple-300"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-64">
                  <Search className="w-3.5 h-3.5 text-purple-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search customer, phone, receipt, ref..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-full border border-slate-200 bg-[#f5f8fd] text-xs font-semibold text-slate-800 placeholder-slate-400 focus:bg-white focus:border-purple-400 outline-none"
                  />
                </div>
                {hasFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold hover:bg-rose-100 transition shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              <div>
                <label className="block text-[9.5px] font-bold uppercase text-slate-400 mb-1">From</label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => {
                    setFromDate(e.target.value)
                    setDatePreset("all")
                  }}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold outline-none"
                />
              </div>
              <div>
                <label className="block text-[9.5px] font-bold uppercase text-slate-400 mb-1">To</label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => {
                    setToDate(e.target.value)
                    setDatePreset("all")
                  }}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold outline-none"
                />
              </div>
              <div>
                <label className="block text-[9.5px] font-bold uppercase text-slate-400 mb-1">Credit Customer</label>
                <select
                  value={filterCustomerId || ""}
                  onChange={(e) => setFilterCustomerId(e.target.value ? Number(e.target.value) : null)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold outline-none"
                >
                  <option value="">All Accounts</option>
                  {allAccounts.map((acc) => (
                    <option key={acc.customer.credit_customer_id} value={acc.customer.credit_customer_id}>
                      {acc.customer.customer_name.trim()} ({formatCurrency(acc.effectiveBalance)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[9.5px] font-bold uppercase text-slate-400 mb-1">Station</label>
                <select
                  value={filterStation || ""}
                  onChange={(e) => setFilterStation(e.target.value ? Number(e.target.value) : null)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold outline-none"
                >
                  <option value="">All Stations</option>
                  {stations.map((s) => (
                    <option key={s.station_id} value={s.station_id}>
                      {s.station_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[9.5px] font-bold uppercase text-slate-400 mb-1">Fuel Grade</label>
                <select
                  value={filterFuel || ""}
                  onChange={(e) => setFilterFuel(e.target.value ? Number(e.target.value) : null)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-[#f8fbff] text-xs font-semibold outline-none"
                >
                  <option value="">All Fuels</option>
                  {fuelTypes.map((f) => (
                    <option key={f.fuel_type_id} value={f.fuel_type_id}>
                      {f.fuel_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* 2. 6-CARD 3D GLOWING ORB KPI HERO STRIP */}
        <div className="grid grid-cols-2 sm:grid-cols-3 2xl:grid-cols-6 gap-3">
          <UltraHeroCard
            variant="rose"
            icon={<TrendingDown className="w-4 h-4" />}
            value={formatCurrency(heroStats.totalReceivables)}
            label="Receivables"
            badge={`${heroStats.owingAccounts} Owing`}
            sublabel="Tap to collect"
            trendSeries={dailyFlow.map((d) => Math.max(0, d.creditIssuedKes - d.paymentsCollectedKes))}
            onClick={() => openReceivePayment(null)}
          />
          <UltraHeroCard
            variant="purple"
            icon={<CreditCard className="w-4 h-4" />}
            value={formatCurrency(heroStats.periodSalesKes)}
            label="Credit Sold"
            badge={`${heroStats.periodSalesCount} Orders`}
            sublabel={`Avg ${formatCurrency(heroStats.avgCreditTicket)}`}
            trendSeries={dailyFlow.map((d) => d.creditIssuedKes)}
            onClick={() => setActiveTab("sales")}
          />
          <UltraHeroCard
            variant="emerald"
            icon={<Wallet className="w-4 h-4" />}
            value={formatCurrency(heroStats.periodCollected)}
            label="Collected"
            badge={`${heroStats.recoveryPct}%`}
            sublabel={`${heroStats.periodPaymentsCount} receipts`}
            trendSeries={dailyFlow.map((d) => d.paymentsCollectedKes)}
            onClick={() => setActiveTab("payments")}
          />
          <UltraHeroCard
            variant="cyan"
            icon={<Droplets className="w-4 h-4" />}
            value={`${heroStats.periodSalesLiters.toLocaleString("en-KE", { maximumFractionDigits: 1 })} L`}
            label="Credit Fuel"
            badge="Liters"
            sublabel="Dispensed"
            trendSeries={dailyFlow.map((d) => d.litersOnCredit)}
          />
          <UltraHeroCard
            variant="amber"
            icon={<AlertTriangle className="w-4 h-4" />}
            value={String(heroStats.riskAccounts)}
            label="Risk Limit"
            badge={heroStats.riskAccounts > 0 ? "Review" : "Clear"}
            sublabel="Near / over cap"
            trendSeries={allAccounts.map((a) => Math.round(a.utilizationPct))}
            onClick={() => setActiveTab("accounts")}
          />
          <UltraHeroCard
            variant="blue"
            icon={<UserPlus className="w-4 h-4" />}
            value={String(unregisteredDebtors.length)}
            label="Unreg Debt"
            badge={unregisteredDebtors.length > 0 ? "Register" : "Synced"}
            sublabel="POS unmatched"
            trendSeries={unregisteredDebtors.map((d) => d.totalAmountKes)}
            onClick={() => setActiveTab("unregistered")}
          />
        </div>

        {/* 3. VISUAL ANALYTICS & PRIORITY COLLECTIONS SUITE */}
        {(viewSection === "all" || viewSection === "analytics") && (
          <div className="space-y-4">
            <CreditFlowTrendChart data={dailyFlow} />
            <ReceivablesHealthAndDebtorsCard
              accounts={allAccounts}
              totalIssuedAll={heroStats.totalIssuedAll}
              totalCollectedAll={heroStats.totalCollectedAll}
              activeHealth={filterHealth}
              onSelectHealth={(h) => {
                setFilterHealth(h)
                setActiveTab("accounts")
              }}
              onReceivePayment={(c) => openReceivePayment(c)}
              onOpenStatement={(c) => setStatementCustomer(c)}
            />
          </div>
        )}

        {/* 4. SUPER MASSIVE COLORFUL 4-TAB CREDIT DATAGRID */}
        {(viewSection === "all" || viewSection === "grid") && (
          <CreditMassiveDataGrid
            loading={loading}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            enrichedSales={filteredSales}
            accounts={filteredAccounts}
            payments={filteredPayments}
            customers={customers}
            unregisteredDebtors={unregisteredDebtors}
            onReceivePayment={(c) => openReceivePayment(c)}
            onOpenStatement={(c) => setStatementCustomer(c)}
            onViewSaleInvoice={(sale) => setInvoiceSale(sale)}
            onPrintSaleThermalDirect={(sale) => {
              const acc = sale.matchedCustomer
                ? allAccounts.find((a) => a.customer.credit_customer_id === sale.matchedCustomer?.credit_customer_id)
                : null
              printThermalCreditReceipt(sale, acc, stations)
            }}
            onPrintSaleInvoiceDirect={(sale) => {
              const acc = sale.matchedCustomer
                ? allAccounts.find((a) => a.customer.credit_customer_id === sale.matchedCustomer?.credit_customer_id)
                : null
              printDetailedCreditInvoice(sale, acc, stations)
            }}
            onRegisterDebtor={handleRegisterDebtor}
            onViewPaymentReceipt={(p) => {
              const cust = customers.find((c) => c.credit_customer_id === p.credit_customer_id)
              setReceiptData({
                payment: p,
                customer: cust,
                newBalance: Number(cust?.outstanding_balance || 0),
              })
            }}
            onVoidPayment={handleVoidPayment}
          />
        )}
      </div>

      {/* Office Credit Sale Creation Modal */}
      {showNewCreditSaleModal && (
        <RecordCreditSaleModal
          customers={customers}
          stations={stations}
          pumps={pumps}
          fuelTypes={fuelTypes}
          users={users}
          initialCustomerId={saleModalCustomerId}
          onQuickAddCustomer={handleQuickAddCustomer}
          onSubmit={handleCreateCreditSale}
          onClose={() => {
            setShowNewCreditSaleModal(false)
            setSaleModalCustomerId(null)
          }}
        />
      )}

      {/* Receive Credit Payment Modal */}
      {showPaymentModal && (
        <ReceiveCreditPaymentModal
          customers={customers}
          accounts={allAccounts}
          enrichedSales={enrichedAllSales}
          initialCustomerId={paymentModalCustomerId}
          defaultReceivedBy={receivedByDefault}
          onSavePayment={handleSavePayment}
          onSyncCustomerBalance={handleSyncCustomerBalance}
          onClose={() => setShowPaymentModal(false)}
        />
      )}

      {/* Official Payment Receipt Modal */}
      {receiptData && (
        <PaymentReceiptViewModal
          payment={receiptData.payment}
          customer={receiptData.customer}
          newBalance={receiptData.newBalance}
          onClose={() => setReceiptData(null)}
        />
      )}

      {/* Super Intelligent Customer Statement Modal */}
      {statementCustomer && (
        <CustomerStatementModal
          customers={customers}
          initialCustomer={statementCustomer}
          enrichedSales={enrichedAllSales}
          payments={payments}
          onReceivePayment={(c) => openReceivePayment(c)}
          onClose={() => setStatementCustomer(null)}
        />
      )}

      {/* Detailed Credit Sale Thermal Receipt & A5 Invoice Modal */}
      {invoiceSale && (
        <CreditSaleInvoiceModal
          sale={invoiceSale}
          stations={stations}
          account={
            invoiceSale.matchedCustomer
              ? allAccounts.find((a) => a.customer.credit_customer_id === invoiceSale.matchedCustomer?.credit_customer_id)
              : null
          }
          onReceivePayment={(c) => openReceivePayment(c)}
          onOpenStatement={(c) => setStatementCustomer(c)}
          onClose={() => setInvoiceSale(null)}
        />
      )}
    </DashboardLayout>
  )
}
