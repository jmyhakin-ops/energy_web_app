"use client"

import { Suspense, useState, useEffect, useMemo } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import {
    Wallet, HandCoins, Building2, CreditCard, Banknote, Smartphone, Landmark,
    FileCheck, CheckCircle2, Search, RefreshCw, Filter, Calendar, ArrowLeft,
    FileSpreadsheet, Printer, Download, Loader2, UserPlus, Sparkles, Receipt,
    TrendingUp, TrendingDown, Users, ShieldCheck, ArrowUpDown, ChevronLeft,
    ChevronRight, Eye, Trash2, X, Droplets, AlertTriangle, BadgeCheck, Clock
} from "lucide-react"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { formatCurrency, formatDateTime, getErrorMessage } from "@/lib/utils"
import { supabase, isSupabaseConfigured } from "@/lib/supabase"
import { exportStyledExcel, exportStyledPDF, exportStyledCSV, ExportColumn } from "@/lib/credit-export"

// ==================== INTERFACES ====================

interface CreditCustomer {
    credit_customer_id: number
    customer_name: string
    phone: string | null
    email: string | null
    address: string | null
    credit_limit: number
    outstanding_balance: number
    is_active: boolean
    created_at: string
    updated_at: string
}

interface CreditPayment {
    credit_payment_id: number
    credit_customer_id: number
    amount: number
    payment_method: string
    reference_number: string | null
    notes: string | null
    received_by: string | null
    created_at: string
}

interface CreditSale {
    sale_id: number
    sale_id_no: string
    amount: number
    total_amount: number | null
    customer_mobile_no: string | null
    transaction_status: string
    payment_method: string | null
    liters_sold: number | null
    created_at: string
    sale_time: string | null
    station_id: number
    fuel_type_id: number | null
}

interface Station {
    station_id: number
    station_name: string
}

const PAYMENT_METHODS = [
    {
        id: "cash",
        label: "Cash",
        desc: "Forecourt / Office Cash",
        icon: Banknote,
        activeCls: "border-emerald-500 bg-gradient-to-br from-emerald-50 to-green-50 text-emerald-700 shadow-md shadow-emerald-100",
        badgeCls: "bg-emerald-100 text-emerald-700 border-emerald-200",
    },
    {
        id: "mpesa",
        label: "M-Pesa",
        desc: "Till / Paybill STK",
        icon: Smartphone,
        activeCls: "border-green-500 bg-gradient-to-br from-green-50 to-teal-50 text-green-700 shadow-md shadow-green-100",
        badgeCls: "bg-green-100 text-green-700 border-green-200",
    },
    {
        id: "bank",
        label: "Bank / EFT",
        desc: "RTGS / Direct Deposit",
        icon: Landmark,
        activeCls: "border-blue-500 bg-gradient-to-br from-blue-50 to-indigo-50 text-blue-700 shadow-md shadow-blue-100",
        badgeCls: "bg-blue-100 text-blue-700 border-blue-200",
    },
    {
        id: "cheque",
        label: "Cheque",
        desc: "Cleared Company Cheque",
        icon: FileCheck,
        activeCls: "border-purple-500 bg-gradient-to-br from-purple-50 to-violet-50 text-purple-700 shadow-md shadow-purple-100",
        badgeCls: "bg-purple-100 text-purple-700 border-purple-200",
    },
]

// ==================== PRINTABLE PAYMENT RECEIPT MODAL ====================

function PaymentReceiptModal({
    payment,
    customer,
    newBalance,
    onClose,
}: {
    payment: CreditPayment
    customer: CreditCustomer | undefined
    newBalance: number
    onClose: () => void
}) {
    const receiptNo = `RCPT-PAY-${String(payment.credit_payment_id).padStart(5, "0")}`

    const handlePrint = () => {
        const win = window.open("", "_blank")
        if (!win) return
        win.document.open()
        win.document.write(`<!DOCTYPE html>
<html>
<head>
  <title>Payment Receipt ${receiptNo}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Inter', 'Segoe UI', sans-serif; }
    body { padding: 32px; background: #f8fafc; color: #0f172a; }
    .receipt { max-width: 520px; margin: 0 auto; background: #fff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 10px 30px rgba(15,23,42,0.08); }
    .banner { text-align: center; background: linear-gradient(135deg, #065f46, #059669, #0d9488); color: #fff; padding: 24px; }
    .banner h1 { font-size: 20px; font-weight: 800; letter-spacing: 0.05em; }
    .banner p { font-size: 12px; opacity: 0.9; margin-top: 4px; }
    .amount-box { text-align: center; background: #ecfdf5; border-bottom: 1px dashed #a7f3d0; padding: 20px; }
    .amount-box .lbl { font-size: 11px; text-transform: uppercase; color: #047857; font-weight: 700; letter-spacing: 0.05em; }
    .amount-box .val { font-size: 30px; font-weight: 800; color: #065f46; margin-top: 4px; }
    .body { padding: 22px 24px; }
    .row { display: flex; justify-content: space-between; padding: 9px 0; border-bottom: 1px solid #f1f5f9; font-size: 13px; }
    .row .k { color: #64748b; }
    .row .v { font-weight: 700; color: #0f172a; text-align: right; }
    .foot { text-align: center; background: #f8fafc; padding: 16px; font-size: 11px; color: #64748b; border-top: 1px solid #e2e8f0; }
    @media print { body { padding: 0; background: #fff; } .receipt { box-shadow: none; } }
  </style>
</head>
<body>
  <div class="receipt">
    <div class="banner">
      <h1>ALPHA ENERGY LIMITED</h1>
      <p>OFFICIAL CREDIT PAYMENT RECEIPT</p>
      <p>${receiptNo}</p>
    </div>
    <div class="amount-box">
      <div class="lbl">Amount Received</div>
      <div class="val">${formatCurrency(payment.amount)}</div>
    </div>
    <div class="body">
      <div class="row"><span class="k">Customer Account</span><span class="v">${customer?.customer_name || "Credit Customer"}</span></div>
      <div class="row"><span class="k">Phone</span><span class="v">${customer?.phone || "—"}</span></div>
      <div class="row"><span class="k">Payment Date</span><span class="v">${formatDateTime(payment.created_at)}</span></div>
      <div class="row"><span class="k">Payment Method</span><span class="v">${payment.payment_method.toUpperCase()}</span></div>
      <div class="row"><span class="k">Reference Number</span><span class="v">${payment.reference_number || "—"}</span></div>
      <div class="row"><span class="k">Received By</span><span class="v">${payment.received_by || "Admin"}</span></div>
      <div class="row"><span class="k">Remaining Balance</span><span class="v">${formatCurrency(newBalance)}</span></div>
      ${payment.notes ? `<div class="row"><span class="k">Notes</span><span class="v">${payment.notes}</span></div>` : ""}
    </div>
    <div class="foot">Thank you for your payment &nbsp;•&nbsp; Alpha Energy Credit Management</div>
  </div>
  <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 250); };</script>
</body>
</html>`)
        win.document.close()
    }

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200 border border-emerald-100">
                <div className="bg-gradient-to-r from-emerald-600 via-green-600 to-teal-600 p-6 text-white text-center relative">
                    <button onClick={onClose} className="absolute right-4 top-4 p-1.5 rounded-xl bg-white/15 hover:bg-white/25 transition-colors">
                        <X className="w-4 h-4 text-white" />
                    </button>
                    <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center mx-auto mb-3">
                        <BadgeCheck className="w-7 h-7 text-white" />
                    </div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-emerald-100">Alpha Energy Limited</p>
                    <h3 className="text-xl font-bold mt-0.5">Payment Receipt</h3>
                    <p className="text-xs font-mono text-emerald-100 mt-1">{receiptNo}</p>
                </div>

                <div className="p-5 bg-emerald-50/70 border-b border-emerald-100 text-center">
                    <p className="text-xs font-semibold text-emerald-700 uppercase">Amount Collected</p>
                    <p className="text-3xl font-bold text-emerald-800 mt-1">{formatCurrency(payment.amount)}</p>
                </div>

                <div className="p-5 space-y-2.5 text-sm">
                    <div className="flex justify-between py-1.5 border-b border-gray-100">
                        <span className="text-gray-500">Customer</span>
                        <span className="font-bold text-gray-900">{customer?.customer_name || `#${payment.credit_customer_id}`}</span>
                    </div>
                    <div className="flex justify-between py-1.5 border-b border-gray-100">
                        <span className="text-gray-500">Method</span>
                        <span className="font-semibold uppercase text-emerald-700">{payment.payment_method}</span>
                    </div>
                    <div className="flex justify-between py-1.5 border-b border-gray-100">
                        <span className="text-gray-500">Reference</span>
                        <span className="font-mono font-semibold text-gray-800">{payment.reference_number || "—"}</span>
                    </div>
                    <div className="flex justify-between py-1.5 border-b border-gray-100">
                        <span className="text-gray-500">Date & Time</span>
                        <span className="font-medium text-gray-700">{formatDateTime(payment.created_at)}</span>
                    </div>
                    <div className="flex justify-between py-1.5 border-b border-gray-100">
                        <span className="text-gray-500">Received By</span>
                        <span className="font-semibold text-gray-800">{payment.received_by || "Admin"}</span>
                    </div>
                    <div className="flex justify-between py-1.5">
                        <span className="text-gray-500">Current Balance</span>
                        <span className={`font-bold ${newBalance > 0 ? "text-red-600" : "text-emerald-600"}`}>
                            {formatCurrency(newBalance)}
                        </span>
                    </div>
                </div>

                <div className="p-5 pt-0 flex gap-3">
                    <Button variant="outline" onClick={onClose} className="flex-1">Close</Button>
                    <Button onClick={handlePrint} className="flex-1 !bg-gradient-to-r !from-emerald-600 !to-teal-600 hover:opacity-95">
                        <Printer className="w-4 h-4" /> Print Receipt
                    </Button>
                </div>
            </div>
        </div>
    )
}

// ==================== INNER PAGE CONTENT ====================

function ReceiveCreditPaymentContent() {
    const searchParams = useSearchParams()
    const paramCustomerId = searchParams.get("customerId")
    const paramCustomerName = searchParams.get("customerName")

    const [loading, setLoading] = useState(true)
    const [submitting, setSubmitting] = useState(false)
    const [customers, setCustomers] = useState<CreditCustomer[]>([])
    const [payments, setPayments] = useState<CreditPayment[]>([])
    const [creditSales, setCreditSales] = useState<CreditSale[]>([])
    const [stations, setStations] = useState<Station[]>([])

    // Customer selection & form state
    const [selectedCustomerId, setSelectedCustomerId] = useState<number | "">("")
    const [customerPickerSearch, setCustomerPickerSearch] = useState("")
    const [receivedByDefault, setReceivedByDefault] = useState("Admin")

    const [formData, setFormData] = useState({
        amount: "",
        payment_method: "mpesa",
        reference_number: "",
        notes: "",
        received_by: "Admin",
    })

    // Payment Receipt Preview Modal
    const [receiptModalData, setReceiptModalData] = useState<{
        payment: CreditPayment
        customer: CreditCustomer | undefined
        newBalance: number
    } | null>(null)

    // Payments DataGrid Filters & Pagination
    const [searchQuery, setSearchQuery] = useState("")
    const [filterMethod, setFilterMethod] = useState("all")
    const [filterCustomer, setFilterCustomer] = useState<number | "">("")
    const [filterDateFrom, setFilterDateFrom] = useState("")
    const [filterDateTo, setFilterDateTo] = useState("")
    const [sortField, setSortField] = useState<"created_at" | "amount">("created_at")
    const [sortAsc, setSortAsc] = useState(false)
    const [currentPage, setCurrentPage] = useState(1)
    const [pageSize, setPageSize] = useState(10)

    useEffect(() => {
        try {
            const raw = localStorage.getItem("currentUser") || localStorage.getItem("user_session")
            if (raw) {
                const parsed = JSON.parse(raw)
                const name = parsed.fullName || parsed.username || "Admin"
                setReceivedByDefault(name)
                setFormData(prev => ({ ...prev, received_by: name }))
            }
        } catch {
            // ignore
        }
        fetchData()
    }, [])

    const fetchData = async () => {
        setLoading(true)
        try {
            if (!isSupabaseConfigured() || !supabase) {
                toast.error("Database Error", "Supabase is not configured")
                setLoading(false)
                return
            }

            const [custRes, payRes, salesRes, stRes] = await Promise.all([
                supabase.from("credit_customers").select("*").order("customer_name"),
                supabase.from("credit_payments").select("*").order("created_at", { ascending: false }).limit(1000),
                supabase
                    .from("sales")
                    .select("sale_id, sale_id_no, amount, total_amount, customer_mobile_no, transaction_status, payment_method, liters_sold, created_at, sale_time, station_id, fuel_type_id")
                    .or("transaction_status.eq.CREDIT,payment_method.eq.credit")
                    .order("created_at", { ascending: false })
                    .limit(1000),
                supabase.from("stations").select("station_id, station_name"),
            ])

            const loadedCustomers = (custRes.data || []) as CreditCustomer[]
            setCustomers(loadedCustomers)
            setPayments((payRes.data || []) as CreditPayment[])
            setCreditSales((salesRes.data || []) as CreditSale[])
            setStations((stRes.data || []) as Station[])

            // Auto-select customer from URL params or highest balance debtor
            if (loadedCustomers.length > 0 && selectedCustomerId === "") {
                if (paramCustomerId) {
                    const found = loadedCustomers.find(c => c.credit_customer_id === Number(paramCustomerId))
                    if (found) setSelectedCustomerId(found.credit_customer_id)
                } else if (paramCustomerName) {
                    const norm = paramCustomerName.trim().toLowerCase()
                    const found = loadedCustomers.find(c => c.customer_name.trim().toLowerCase() === norm)
                    if (found) setSelectedCustomerId(found.credit_customer_id)
                } else {
                    const topDebtor = [...loadedCustomers].sort((a, b) => b.outstanding_balance - a.outstanding_balance)[0]
                    if (topDebtor) setSelectedCustomerId(topDebtor.credit_customer_id)
                }
            }
        } catch (error) {
            console.error(error)
            toast.error("Error", "Failed to load credit payment records")
        }
        setLoading(false)
    }

    // Per-customer sales + payments lookup
    const customerMetricsMap = useMemo(() => {
        const map = new Map<number, { salesTotal: number; salesCount: number; litersTotal: number; paidTotal: number; paidCount: number; lastPaymentDate: string | null }>()

        for (const c of customers) {
            const normName = c.customer_name.trim().toLowerCase()
            const normPhone = (c.phone || "").replace(/\D/g, "")

            const matchingSales = creditSales.filter(s => {
                const raw = (s.customer_mobile_no || "").trim()
                if (!raw) return false
                if (raw.toLowerCase() === normName) return true
                const cleaned = raw.replace(/\D/g, "")
                return Boolean(normPhone && cleaned && (cleaned === normPhone || cleaned.endsWith(normPhone) || normPhone.endsWith(cleaned)))
            })

            const matchingPayments = payments.filter(p => p.credit_customer_id === c.credit_customer_id)

            map.set(c.credit_customer_id, {
                salesTotal: matchingSales.reduce((acc, s) => acc + (s.total_amount || s.amount || 0), 0),
                salesCount: matchingSales.length,
                litersTotal: matchingSales.reduce((acc, s) => acc + (s.liters_sold || 0), 0),
                paidTotal: matchingPayments.reduce((acc, p) => acc + (p.amount || 0), 0),
                paidCount: matchingPayments.length,
                lastPaymentDate: matchingPayments[0]?.created_at || null,
            })
        }
        return map
    }, [customers, creditSales, payments])

    // Unmatched credit sales names (e.g. POS credit sale customer not yet registered in credit_customers)
    const unregisteredDebtors = useMemo(() => {
        const registeredNames = new Set(customers.map(c => c.customer_name.trim().toLowerCase()))
        const map = new Map<string, { name: string; total: number; count: number }>()
        for (const s of creditSales) {
            const name = (s.customer_mobile_no || "").trim()
            if (!name) continue
            const lower = name.toLowerCase()
            if (registeredNames.has(lower)) continue
            const existing = map.get(lower) || { name, total: 0, count: 0 }
            existing.total += s.total_amount || s.amount || 0
            existing.count += 1
            map.set(lower, existing)
        }
        return Array.from(map.values())
    }, [customers, creditSales])

    const selectedCustomer = useMemo(
        () => customers.find(c => c.credit_customer_id === Number(selectedCustomerId)) || null,
        [customers, selectedCustomerId]
    )

    const selectedCustomerMetrics = useMemo(
        () => (selectedCustomer ? customerMetricsMap.get(selectedCustomer.credit_customer_id) : null),
        [selectedCustomer, customerMetricsMap]
    )

    const selectedCustomerSales = useMemo(() => {
        if (!selectedCustomer) return []
        const normName = selectedCustomer.customer_name.trim().toLowerCase()
        const normPhone = (selectedCustomer.phone || "").replace(/\D/g, "")
        return creditSales
            .filter(s => {
                const raw = (s.customer_mobile_no || "").trim()
                if (!raw) return false
                if (raw.toLowerCase() === normName) return true
                const cleaned = raw.replace(/\D/g, "")
                return Boolean(normPhone && cleaned && (cleaned === normPhone || cleaned.endsWith(normPhone) || normPhone.endsWith(cleaned)))
            })
            .slice(0, 6)
    }, [selectedCustomer, creditSales])

    const filteredPickerCustomers = useMemo(() => {
        const q = customerPickerSearch.trim().toLowerCase()
        const list = q
            ? customers.filter(c =>
                c.customer_name.toLowerCase().includes(q) ||
                (c.phone || "").toLowerCase().includes(q)
            )
            : customers
        return [...list].sort((a, b) => b.outstanding_balance - a.outstanding_balance)
    }, [customers, customerPickerSearch])

    const parsedAmount = parseFloat(formData.amount) || 0
    const effectiveBalance = selectedCustomer ? selectedCustomer.outstanding_balance : 0
    const projectedBalance = Number((effectiveBalance - parsedAmount).toFixed(2))

    const handleQuickRegisterAndSelect = async (name: string, totalDebt: number) => {
        if (!supabase) return
        try {
            const { data, error } = await supabase
                .from("credit_customers")
                .insert([{ customer_name: name, outstanding_balance: totalDebt, credit_limit: 0, is_active: true }])
                .select()
                .single()
            if (error) throw error
            toast.success("Account Registered", `${name} added to Credit Customers`)
            await fetchData()
            if (data) setSelectedCustomerId(data.credit_customer_id)
        } catch (err: unknown) {
            toast.error("Error", getErrorMessage(err, "Failed to register account"))
        }
    }

    const handleRecordPayment = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!supabase) {
            toast.error("Database Error", "Supabase is not configured")
            return
        }
        if (!selectedCustomer) {
            toast.error("Select Customer", "Please choose a credit customer first")
            return
        }
        if (parsedAmount <= 0) {
            toast.error("Invalid Amount", "Please enter a valid payment amount greater than 0")
            return
        }
        if ((formData.payment_method === "mpesa" || formData.payment_method === "bank" || formData.payment_method === "cheque") && !formData.reference_number.trim()) {
            toast.error("Reference Required", `Please enter the ${formData.payment_method.toUpperCase()} reference or slip number`)
            return
        }

        setSubmitting(true)
        try {
            const payload = {
                credit_customer_id: selectedCustomer.credit_customer_id,
                amount: parsedAmount,
                payment_method: formData.payment_method,
                reference_number: formData.reference_number.trim() || null,
                notes: formData.notes.trim() || null,
                received_by: formData.received_by.trim() || receivedByDefault,
            }

            const { data: insertedPayment, error: payErr } = await supabase
                .from("credit_payments")
                .insert([payload])
                .select()
                .single()

            if (payErr) throw payErr

            const newBalance = Number((selectedCustomer.outstanding_balance - parsedAmount).toFixed(2))
            const { error: updateErr } = await supabase
                .from("credit_customers")
                .update({
                    outstanding_balance: newBalance,
                    updated_at: new Date().toISOString(),
                })
                .eq("credit_customer_id", selectedCustomer.credit_customer_id)

            if (updateErr) throw updateErr

            toast.success(
                "Payment Recorded Successfully",
                `${formatCurrency(parsedAmount)} received from ${selectedCustomer.customer_name}`
            )

            setFormData({
                amount: "",
                payment_method: formData.payment_method,
                reference_number: "",
                notes: "",
                received_by: receivedByDefault,
            })

            if (insertedPayment) {
                setReceiptModalData({
                    payment: insertedPayment as CreditPayment,
                    customer: selectedCustomer,
                    newBalance,
                })
            }

            await fetchData()
        } catch (err: unknown) {
            toast.error("Payment Failed", getErrorMessage(err, "Could not record credit payment"))
        }
        setSubmitting(false)
    }

    const handleDeletePayment = async (p: CreditPayment) => {
        if (!supabase) return
        const cust = customers.find(c => c.credit_customer_id === p.credit_customer_id)
        if (!confirm(`Void payment #${p.credit_payment_id} (${formatCurrency(p.amount)}) for ${cust?.customer_name || "customer"}? This will restore the amount to their outstanding balance.`)) {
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
                        outstanding_balance: cust.outstanding_balance + p.amount,
                        updated_at: new Date().toISOString(),
                    })
                    .eq("credit_customer_id", cust.credit_customer_id)
            }
            toast.success("Payment Reversed", "Payment removed and customer balance restored")
            await fetchData()
        } catch (err: unknown) {
            toast.error("Error", getErrorMessage(err, "Failed to reverse payment"))
        }
    }

    // ==================== FILTERED & SORTED PAYMENTS DATAGRID ====================

    const filteredPayments = useMemo(() => {
        let list = payments

        if (filterMethod !== "all") {
            list = list.filter(p => p.payment_method.toLowerCase() === filterMethod)
        }
        if (filterCustomer !== "") {
            list = list.filter(p => p.credit_customer_id === Number(filterCustomer))
        }
        if (filterDateFrom) {
            list = list.filter(p => p.created_at.split("T")[0] >= filterDateFrom)
        }
        if (filterDateTo) {
            list = list.filter(p => p.created_at.split("T")[0] <= filterDateTo)
        }
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase()
            list = list.filter(p => {
                const cust = customers.find(c => c.credit_customer_id === p.credit_customer_id)
                return (
                    cust?.customer_name.toLowerCase().includes(q) ||
                    (cust?.phone || "").toLowerCase().includes(q) ||
                    (p.reference_number || "").toLowerCase().includes(q) ||
                    (p.received_by || "").toLowerCase().includes(q) ||
                    (p.notes || "").toLowerCase().includes(q) ||
                    p.payment_method.toLowerCase().includes(q)
                )
            })
        }

        return [...list].sort((a, b) => {
            const diff =
                sortField === "amount"
                    ? a.amount - b.amount
                    : new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
            return sortAsc ? diff : -diff
        })
    }, [payments, customers, filterMethod, filterCustomer, filterDateFrom, filterDateTo, searchQuery, sortField, sortAsc])

    const totalPages = Math.max(1, Math.ceil(filteredPayments.length / pageSize))
    const paginatedPayments = useMemo(() => {
        const start = (currentPage - 1) * pageSize
        return filteredPayments.slice(start, start + pageSize)
    }, [filteredPayments, currentPage, pageSize])

    // Summary stats
    const totalReceivables = customers.reduce((s, c) => s + c.outstanding_balance, 0)
    const totalCollectedAll = payments.reduce((s, p) => s + p.amount, 0)
    const filteredCollected = filteredPayments.reduce((s, p) => s + p.amount, 0)
    const totalCreditFuelSales = creditSales.reduce((s, x) => s + (x.total_amount || x.amount || 0), 0)
    const activeDebtorsCount = customers.filter(c => c.outstanding_balance > 0).length
    const clearedAccountsCount = customers.filter(c => c.outstanding_balance <= 0).length
    const collectionRate = totalCollectedAll + totalReceivables > 0
        ? (totalCollectedAll / (totalCollectedAll + totalReceivables)) * 100
        : 0

    // ==================== EXPORT HANDLERS ====================

    const buildExportPayload = () => {
        const columns: ExportColumn[] = [
            { header: "#", key: "idx", width: 7, align: "center", type: "number" },
            { header: "Receipt No", key: "receipt", width: 18, align: "center", type: "text" },
            { header: "Date & Time", key: "date", width: 22, align: "left", type: "text" },
            { header: "Customer Name", key: "customer", width: 26, align: "left", type: "text" },
            { header: "Phone", key: "phone", width: 16, align: "left", type: "text" },
            { header: "Method", key: "method", width: 13, align: "center", type: "text" },
            { header: "Reference No", key: "ref", width: 20, align: "left", type: "text" },
            { header: "Received By", key: "received_by", width: 18, align: "left", type: "text" },
            { header: "Notes", key: "notes", width: 26, align: "left", type: "text" },
            { header: "Amount Paid (KES)", key: "amount", width: 20, align: "right", type: "currency" },
        ]

        const rows = filteredPayments.map((p, idx) => {
            const cust = customers.find(c => c.credit_customer_id === p.credit_customer_id)
            return {
                idx: idx + 1,
                receipt: `RCPT-PAY-${String(p.credit_payment_id).padStart(5, "0")}`,
                date: formatDateTime(p.created_at),
                customer: cust?.customer_name || `Customer #${p.credit_customer_id}`,
                phone: cust?.phone || "—",
                method: p.payment_method.toUpperCase(),
                ref: p.reference_number || "—",
                received_by: p.received_by || "Admin",
                notes: p.notes || "—",
                amount: p.amount,
            }
        })

        return {
            companyName: "ALPHA ENERGY LIMITED",
            reportTitle: "CREDIT PAYMENT COLLECTIONS REPORT",
            reportSubtitle: "Credit Account Settlements & Payment Ledger",
            dateRangeText: `${filterDateFrom || "All Start"} to ${filterDateTo || "Today"} • Generated ${new Date().toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" })}`,
            fileName: "Alpha_Energy_Credit_Payments",
            accentColorHex: "059669",
            summaryItems: [
                { label: "Total Payments", value: String(filteredPayments.length) },
                { label: "Total Collected", value: formatCurrency(filteredCollected) },
                { label: "Remaining Receivables", value: formatCurrency(totalReceivables) },
                { label: "Collection Rate", value: `${collectionRate.toFixed(1)}%` },
            ],
            columns,
            rows,
            totalsRow: {
                idx: "",
                receipt: "TOTAL",
                date: `${filteredPayments.length} Payments`,
                customer: "",
                phone: "",
                method: "",
                ref: "",
                received_by: "",
                notes: "",
                amount: filteredCollected,
            },
        }
    }

    const handleExportExcel = async () => {
        if (filteredPayments.length === 0) {
            toast.error("No Data", "No credit payment rows to export")
            return
        }
        await exportStyledExcel(buildExportPayload())
        toast.success("Excel Downloaded", "Styled .xlsx Credit Payments report saved")
    }

    const handleExportPDF = () => {
        if (filteredPayments.length === 0) {
            toast.error("No Data", "No credit payment rows to export")
            return
        }
        exportStyledPDF(buildExportPayload())
        toast.success("PDF Ready", "Print / Save as PDF window opened")
    }

    const handleExportCSV = () => {
        if (filteredPayments.length === 0) {
            toast.error("No Data", "No credit payment rows to export")
            return
        }
        exportStyledCSV(buildExportPayload())
        toast.success("CSV Downloaded", "Credit Payments CSV saved")
    }

    return (
        <DashboardLayout>
            <div className="space-y-6">
                {/* ==================== HERO HEADER ==================== */}
                <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-emerald-700 via-teal-600 to-cyan-600 p-6 sm:p-7 text-white shadow-xl shadow-emerald-600/15">
                    <div className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-white/10 blur-2xl pointer-events-none" />
                    <div className="absolute -left-10 -bottom-16 w-48 h-48 rounded-full bg-teal-300/15 blur-2xl pointer-events-none" />

                    <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                        <div className="space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                                <Link
                                    href="/dashboard/credit-sales"
                                    className="inline-flex items-center gap-1.5 text-xs font-semibold bg-white/15 hover:bg-white/25 px-3 py-1.5 rounded-xl transition-colors"
                                >
                                    <ArrowLeft className="w-3.5 h-3.5" /> Credit Sales
                                </Link>
                                <Link
                                    href="/dashboard/credit-customers"
                                    className="inline-flex items-center gap-1.5 text-xs font-semibold bg-white/15 hover:bg-white/25 px-3 py-1.5 rounded-xl transition-colors"
                                >
                                    <Building2 className="w-3.5 h-3.5" /> Credit Customers
                                </Link>
                                <Link
                                    href="/dashboard/banking"
                                    className="inline-flex items-center gap-1.5 text-xs font-semibold bg-white/15 hover:bg-white/25 px-3 py-1.5 rounded-xl transition-colors"
                                >
                                    <Landmark className="w-3.5 h-3.5" /> Banking &amp; Reconcile
                                </Link>
                                <span className="inline-flex items-center gap-1 text-xs font-semibold bg-emerald-950/30 px-3 py-1.5 rounded-xl border border-white/20">
                                    <Sparkles className="w-3.5 h-3.5 text-amber-300" /> Credit Collection Center
                                </span>
                            </div>

                            <h1 className="text-2xl sm:text-3xl font-bold flex items-center gap-3">
                                <div className="p-2.5 rounded-2xl bg-white/20 backdrop-blur-sm border border-white/25 shadow-inner">
                                    <HandCoins className="w-7 h-7 text-white" />
                                </div>
                                Receive Credit Payment
                            </h1>
                            <p className="text-emerald-50 text-sm max-w-2xl">
                                Collect M-Pesa, Cash, Bank EFT, or Cheque settlements, reconcile customer ledgers in real time, print official receipts, and export formatted Excel & PDF statements.
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                            <Button
                                variant="outline"
                                onClick={fetchData}
                                className="!bg-white/15 !text-white !border-white/30 hover:!bg-white/25 gap-2"
                            >
                                <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} /> Refresh
                            </Button>
                            <Button
                                variant="outline"
                                onClick={handleExportCSV}
                                className="!bg-white/15 !text-white !border-white/30 hover:!bg-white/25 gap-2"
                            >
                                <Download className="w-4 h-4" /> CSV
                            </Button>
                            <Button
                                variant="outline"
                                onClick={handleExportPDF}
                                className="!bg-rose-500/90 !text-white !border-rose-300/40 hover:!bg-rose-600 gap-2 shadow-lg"
                            >
                                <Printer className="w-4 h-4" /> PDF Report
                            </Button>
                            <Button
                                onClick={handleExportExcel}
                                className="!bg-white !text-emerald-800 hover:!bg-emerald-50 gap-2 shadow-lg font-bold"
                            >
                                <FileSpreadsheet className="w-4 h-4 text-emerald-700" /> Export Excel
                            </Button>
                        </div>
                    </div>
                </div>

                {/* ==================== COLORFUL KPI CARDS ==================== */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                    <div className="rounded-2xl p-5 bg-gradient-to-br from-rose-500 via-red-500 to-orange-500 text-white shadow-lg shadow-red-500/20 hover:shadow-xl transition-all">
                        <div className="flex items-center justify-between mb-3">
                            <span className="text-xs font-semibold uppercase tracking-wider text-rose-100">Total Receivables</span>
                            <div className="p-2 bg-white/20 rounded-xl"><TrendingDown className="w-5 h-5" /></div>
                        </div>
                        <p className="text-2xl font-bold truncate">{formatCurrency(totalReceivables)}</p>
                        <p className="text-xs text-rose-100 mt-1">{activeDebtorsCount} accounts owing</p>
                    </div>

                    <div className="rounded-2xl p-5 bg-gradient-to-br from-emerald-500 via-green-500 to-teal-600 text-white shadow-lg shadow-emerald-500/20 hover:shadow-xl transition-all">
                        <div className="flex items-center justify-between mb-3">
                            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-100">Total Collected</span>
                            <div className="p-2 bg-white/20 rounded-xl"><Wallet className="w-5 h-5" /></div>
                        </div>
                        <p className="text-2xl font-bold truncate">{formatCurrency(totalCollectedAll)}</p>
                        <p className="text-xs text-emerald-100 mt-1">{payments.length} recorded settlements</p>
                    </div>

                    <div className="rounded-2xl p-5 bg-gradient-to-br from-violet-600 via-purple-600 to-indigo-600 text-white shadow-lg shadow-purple-500/20 hover:shadow-xl transition-all">
                        <div className="flex items-center justify-between mb-3">
                            <span className="text-xs font-semibold uppercase tracking-wider text-purple-100">Credit Fuel Sales</span>
                            <div className="p-2 bg-white/20 rounded-xl"><CreditCard className="w-5 h-5" /></div>
                        </div>
                        <p className="text-2xl font-bold truncate">{formatCurrency(totalCreditFuelSales)}</p>
                        <p className="text-xs text-purple-100 mt-1">{creditSales.length} POS credit orders</p>
                    </div>

                    <div className="rounded-2xl p-5 bg-gradient-to-br from-blue-600 via-sky-500 to-cyan-500 text-white shadow-lg shadow-blue-500/20 hover:shadow-xl transition-all">
                        <div className="flex items-center justify-between mb-3">
                            <span className="text-xs font-semibold uppercase tracking-wider text-sky-100">Credit Accounts</span>
                            <div className="p-2 bg-white/20 rounded-xl"><Users className="w-5 h-5" /></div>
                        </div>
                        <p className="text-2xl font-bold">{customers.length}</p>
                        <p className="text-xs text-sky-100 mt-1">{clearedAccountsCount} cleared / zero bal</p>
                    </div>

                    <div className="rounded-2xl p-5 bg-gradient-to-br from-amber-500 via-orange-500 to-pink-500 text-white shadow-lg shadow-amber-500/20 hover:shadow-xl transition-all">
                        <div className="flex items-center justify-between mb-3">
                            <span className="text-xs font-semibold uppercase tracking-wider text-amber-100">Recovery Rate</span>
                            <div className="p-2 bg-white/20 rounded-xl"><TrendingUp className="w-5 h-5" /></div>
                        </div>
                        <p className="text-2xl font-bold">{collectionRate.toFixed(1)}%</p>
                        <div className="w-full h-1.5 bg-white/25 rounded-full mt-2 overflow-hidden">
                            <div className="h-full bg-white rounded-full" style={{ width: `${Math.min(100, collectionRate)}%` }} />
                        </div>
                    </div>
                </div>

                {/* ==================== UNREGISTERED POS DEBTORS BANNER ==================== */}
                {unregisteredDebtors.length > 0 && (
                    <div className="bg-gradient-to-r from-amber-50 via-orange-50 to-yellow-50 border border-amber-200 rounded-2xl p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
                        <div className="flex items-start gap-3">
                            <div className="p-2 bg-amber-100 rounded-xl text-amber-700 mt-0.5">
                                <AlertTriangle className="w-5 h-5" />
                            </div>
                            <div>
                                <p className="text-sm font-bold text-amber-900">
                                    {unregisteredDebtors.length} Credit Sale Customer{unregisteredDebtors.length > 1 ? "s" : ""} Not Yet Registered in Credit Accounts
                                </p>
                                <p className="text-xs text-amber-700 mt-0.5">
                                    Register them in 1 click to receive payments and track their running balance.
                                </p>
                            </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {unregisteredDebtors.map(u => (
                                <button
                                    key={u.name}
                                    onClick={() => handleQuickRegisterAndSelect(u.name, u.total)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-amber-300 text-xs font-bold text-amber-800 hover:bg-amber-100 transition-colors shadow-sm"
                                >
                                    <UserPlus className="w-3.5 h-3.5" />
                                    Register &quot;{u.name}&quot; ({formatCurrency(u.total)})
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {/* ==================== 2-COLUMN COLLECTION COMMAND CENTER ==================== */}
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                    {/* LEFT: CUSTOMER PICKER & LIVE ACCOUNT SNAPSHOT */}
                    <div className="xl:col-span-5 space-y-4">
                        <Card className="border border-emerald-100 shadow-lg shadow-emerald-900/[0.03] overflow-hidden">
                            <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-5 py-4 text-white flex items-center justify-between">
                                <div className="flex items-center gap-2.5">
                                    <Building2 className="w-5 h-5 text-emerald-400" />
                                    <div>
                                        <h2 className="text-base font-bold">Select Credit Account</h2>
                                        <p className="text-xs text-slate-300">Click any customer to settle balance</p>
                                    </div>
                                </div>
                                <span className="text-xs font-bold bg-white/15 px-2.5 py-1 rounded-full">
                                    {customers.length} Accounts
                                </span>
                            </div>

                            <CardContent className="p-4 space-y-3">
                                <div className="relative">
                                    <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                                    <input
                                        type="text"
                                        value={customerPickerSearch}
                                        onChange={e => setCustomerPickerSearch(e.target.value)}
                                        placeholder="Find customer by name or phone..."
                                        className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                                    />
                                </div>

                                <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
                                    {filteredPickerCustomers.map(cust => {
                                        const isSelected = Number(selectedCustomerId) === cust.credit_customer_id
                                        const m = customerMetricsMap.get(cust.credit_customer_id)
                                        return (
                                            <button
                                                key={cust.credit_customer_id}
                                                type="button"
                                                onClick={() => setSelectedCustomerId(cust.credit_customer_id)}
                                                className={`w-full text-left p-3.5 rounded-2xl border-2 transition-all flex items-center justify-between gap-3 ${
                                                    isSelected
                                                        ? "border-emerald-500 bg-gradient-to-r from-emerald-50/90 to-teal-50/80 shadow-md shadow-emerald-100"
                                                        : "border-gray-100 bg-gray-50/60 hover:bg-white hover:border-gray-200"
                                                }`}
                                            >
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-2">
                                                        <span className="font-bold text-sm text-gray-900 truncate">{cust.customer_name}</span>
                                                        {!cust.is_active && (
                                                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-200 text-gray-600 font-semibold">INACTIVE</span>
                                                        )}
                                                    </div>
                                                    <p className="text-xs text-gray-500 mt-0.5">
                                                        {cust.phone || "No phone"} • {m?.salesCount || 0} orders • {m?.paidCount || 0} payments
                                                    </p>
                                                </div>
                                                <div className="text-right flex-shrink-0">
                                                    <p className={`text-sm font-bold ${cust.outstanding_balance > 0 ? "text-red-600" : "text-emerald-600"}`}>
                                                        {formatCurrency(cust.outstanding_balance)}
                                                    </p>
                                                    <p className="text-[11px] text-gray-400">
                                                        {cust.credit_limit > 0 ? `Limit ${formatCurrency(cust.credit_limit)}` : "No limit"}
                                                    </p>
                                                </div>
                                            </button>
                                        )
                                    })}
                                    {filteredPickerCustomers.length === 0 && (
                                        <p className="text-center text-sm text-gray-400 py-6">No matching credit customers</p>
                                    )}
                                </div>
                            </CardContent>
                        </Card>

                        {/* SELECTED ACCOUNT HEALTH & RECENT INVOICES */}
                        {selectedCustomer && (
                            <Card className="border border-purple-100 shadow-lg shadow-purple-900/[0.03] overflow-hidden">
                                <div className="p-5 bg-gradient-to-r from-purple-50 via-indigo-50 to-blue-50 border-b border-purple-100 flex items-center justify-between">
                                    <div>
                                        <p className="text-xs font-semibold text-purple-600 uppercase">Selected Account Health</p>
                                        <h3 className="text-lg font-bold text-gray-900">{selectedCustomer.customer_name}</h3>
                                        <p className="text-xs text-gray-500">{selectedCustomer.phone || "No phone"} {selectedCustomer.email ? `• ${selectedCustomer.email}` : ""}</p>
                                    </div>
                                    <Link
                                        href={`/dashboard/credit-customers?customerId=${selectedCustomer.credit_customer_id}`}
                                        className="text-xs font-bold text-purple-700 bg-white px-3 py-1.5 rounded-xl border border-purple-200 hover:bg-purple-100 transition-colors"
                                    >
                                        View Ledger →
                                    </Link>
                                </div>
                                <CardContent className="p-4 space-y-4">
                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="p-3 rounded-xl bg-red-50/80 border border-red-100">
                                            <p className="text-xs text-red-600 font-medium">Outstanding Balance</p>
                                            <p className="text-lg font-bold text-red-700">{formatCurrency(selectedCustomer.outstanding_balance)}</p>
                                        </div>
                                        <div className="p-3 rounded-xl bg-emerald-50/80 border border-emerald-100">
                                            <p className="text-xs text-emerald-600 font-medium">Total Paid To Date</p>
                                            <p className="text-lg font-bold text-emerald-700">{formatCurrency(selectedCustomerMetrics?.paidTotal || 0)}</p>
                                        </div>
                                        <div className="p-3 rounded-xl bg-blue-50/80 border border-blue-100">
                                            <p className="text-xs text-blue-600 font-medium">POS Credit Taken</p>
                                            <p className="text-base font-bold text-blue-700">{formatCurrency(selectedCustomerMetrics?.salesTotal || 0)}</p>
                                        </div>
                                        <div className="p-3 rounded-xl bg-purple-50/80 border border-purple-100">
                                            <p className="text-xs text-purple-600 font-medium">Fuel Volume Taken</p>
                                            <p className="text-base font-bold text-purple-700">{(selectedCustomerMetrics?.litersTotal || 0).toFixed(1)} L</p>
                                        </div>
                                    </div>

                                    {selectedCustomer.credit_limit > 0 && (
                                        <div className="space-y-1.5">
                                            <div className="flex justify-between text-xs font-semibold">
                                                <span className="text-gray-600">Credit Limit Utilization</span>
                                                <span className="text-gray-900">
                                                    {Math.min(100, (selectedCustomer.outstanding_balance / selectedCustomer.credit_limit) * 100).toFixed(1)}% of {formatCurrency(selectedCustomer.credit_limit)}
                                                </span>
                                            </div>
                                            <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
                                                <div
                                                    className={`h-full rounded-full transition-all ${
                                                        selectedCustomer.outstanding_balance >= selectedCustomer.credit_limit
                                                            ? "bg-red-500"
                                                            : selectedCustomer.outstanding_balance >= selectedCustomer.credit_limit * 0.75
                                                            ? "bg-amber-500"
                                                            : "bg-emerald-500"
                                                    }`}
                                                    style={{ width: `${Math.min(100, (selectedCustomer.outstanding_balance / selectedCustomer.credit_limit) * 100)}%` }}
                                                />
                                            </div>
                                        </div>
                                    )}

                                    {/* Recent Credit Fuel Invoices */}
                                    <div>
                                        <p className="text-xs font-bold text-gray-600 uppercase mb-2 flex items-center gap-1.5">
                                            <Receipt className="w-3.5 h-3.5 text-purple-500" /> Recent Credit Invoices ({selectedCustomerSales.length})
                                        </p>
                                        {selectedCustomerSales.length === 0 ? (
                                            <p className="text-xs text-gray-400 py-2">No individual POS invoices linked to this name yet.</p>
                                        ) : (
                                            <div className="space-y-1.5 max-h-40 overflow-y-auto">
                                                {selectedCustomerSales.map(s => {
                                                    const st = stations.find(x => x.station_id === s.station_id)
                                                    return (
                                                        <div key={s.sale_id} className="flex items-center justify-between text-xs p-2 rounded-xl bg-gray-50 border border-gray-100">
                                                            <div>
                                                                <span className="font-mono font-bold text-purple-700">{s.sale_id_no}</span>
                                                                <span className="text-gray-400 ml-2">{formatDateTime(s.sale_time || s.created_at)}</span>
                                                                {st && <span className="text-gray-500 ml-1.5">• {st.station_name}</span>}
                                                            </div>
                                                            <div className="text-right font-bold text-gray-800">
                                                                {formatCurrency(s.total_amount || s.amount)}
                                                            </div>
                                                        </div>
                                                    )
                                                })}
                                            </div>
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                        )}
                    </div>

                    {/* RIGHT: PAYMENT TERMINAL FORM */}
                    <div className="xl:col-span-7">
                        <Card className="border border-emerald-200/80 shadow-xl shadow-emerald-900/[0.04] overflow-hidden h-full">
                            <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-blue-600 px-6 py-5 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                                <div className="flex items-center gap-3">
                                    <div className="p-2.5 bg-white/20 rounded-2xl">
                                        <ShieldCheck className="w-6 h-6 text-white" />
                                    </div>
                                    <div>
                                        <h2 className="text-lg font-bold">Payment Collection Terminal</h2>
                                        <p className="text-xs text-emerald-100">
                                            {selectedCustomer
                                                ? `Collecting from: ${selectedCustomer.customer_name}`
                                                : "Select a customer from the left panel to begin"}
                                        </p>
                                    </div>
                                </div>

                                {selectedCustomer && (
                                    <div className="bg-white/15 backdrop-blur-sm border border-white/25 rounded-2xl px-4 py-2 text-right">
                                        <p className="text-[11px] uppercase tracking-wider text-emerald-100 font-semibold">Amount Due</p>
                                        <p className="text-xl font-bold">{formatCurrency(selectedCustomer.outstanding_balance)}</p>
                                    </div>
                                )}
                            </div>

                            <CardContent className="p-6">
                                <form onSubmit={handleRecordPayment} className="space-y-6">
                                    {/* Quick Fill Presets */}
                                    <div>
                                        <div className="flex items-center justify-between mb-2">
                                            <label className="text-sm font-semibold text-gray-700">Quick Settlement Presets</label>
                                            {selectedCustomer && selectedCustomer.outstanding_balance > 0 && (
                                                <span className="text-xs text-emerald-600 font-semibold">
                                                    Outstanding: {formatCurrency(selectedCustomer.outstanding_balance)}
                                                </span>
                                            )}
                                        </div>
                                        <div className="flex flex-wrap gap-2">
                                            {[
                                                { label: "25%", val: effectiveBalance * 0.25 },
                                                { label: "50%", val: effectiveBalance * 0.5 },
                                                { label: "75%", val: effectiveBalance * 0.75 },
                                                { label: "Full Balance", val: effectiveBalance },
                                            ]
                                                .filter(p => p.val > 0)
                                                .map(preset => (
                                                    <button
                                                        key={preset.label}
                                                        type="button"
                                                        onClick={() => setFormData({ ...formData, amount: String(Math.round(preset.val * 100) / 100) })}
                                                        className="px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors"
                                                    >
                                                        {preset.label} ({formatCurrency(preset.val)})
                                                    </button>
                                                ))}
                                            {[1000, 5000, 10000, 25000].map(amt => (
                                                <button
                                                    key={amt}
                                                    type="button"
                                                    onClick={() => setFormData({ ...formData, amount: String(amt) })}
                                                    className="px-3 py-2 rounded-xl text-xs font-semibold bg-gray-50 text-gray-700 border border-gray-200 hover:bg-gray-100 transition-colors"
                                                >
                                                    +{formatCurrency(amt)}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Amount Input + Live Preview */}
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
                                        <div className="md:col-span-2">
                                            <label className="block text-sm font-semibold text-gray-700 mb-2">
                                                Payment Amount (KES) *
                                            </label>
                                            <div className="relative">
                                                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg">
                                                    KES
                                                </span>
                                                <input
                                                    type="number"
                                                    step="0.01"
                                                    min="0.01"
                                                    value={formData.amount}
                                                    onChange={e => setFormData({ ...formData, amount: e.target.value })}
                                                    placeholder="0.00"
                                                    required
                                                    className="w-full pl-20 pr-4 py-4 text-2xl font-bold border-2 border-emerald-300 rounded-2xl focus:ring-4 focus:ring-emerald-500/15 focus:border-emerald-500 outline-none bg-white text-gray-900"
                                                />
                                            </div>
                                        </div>

                                        <div className={`rounded-2xl p-4 border-2 flex flex-col justify-center ${
                                            parsedAmount > 0 && projectedBalance === 0
                                                ? "bg-emerald-50 border-emerald-300"
                                                : "bg-slate-50 border-slate-200"
                                        }`}>
                                            <span className="text-xs font-semibold text-gray-500 uppercase">New Balance After Pay</span>
                                            <span className={`text-xl font-bold mt-1 ${projectedBalance === 0 ? "text-emerald-700" : "text-red-600"}`}>
                                                {formatCurrency(projectedBalance)}
                                            </span>
                                            {parsedAmount > effectiveBalance && effectiveBalance > 0 && (
                                                <span className="text-[11px] font-semibold text-amber-700 mt-1">
                                                    Surplus: {formatCurrency(parsedAmount - effectiveBalance)}
                                                </span>
                                            )}
                                            {parsedAmount > 0 && projectedBalance === 0 && (
                                                <span className="text-[11px] font-bold text-emerald-700 mt-1 flex items-center gap-1">
                                                    <CheckCircle2 className="w-3.5 h-3.5" /> Account Settled in Full
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    {/* Payment Method Grid */}
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-2">Payment Method *</label>
                                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                            {PAYMENT_METHODS.map(m => {
                                                const Icon = m.icon
                                                const active = formData.payment_method === m.id
                                                return (
                                                    <button
                                                        key={m.id}
                                                        type="button"
                                                        onClick={() => setFormData({ ...formData, payment_method: m.id })}
                                                        className={`p-3.5 rounded-2xl border-2 text-left transition-all ${
                                                            active
                                                                ? m.activeCls
                                                                : "border-gray-200 bg-white text-gray-600 hover:border-gray-300 hover:bg-gray-50"
                                                        }`}
                                                    >
                                                        <Icon className="w-5 h-5 mb-2" />
                                                        <p className="font-bold text-sm">{m.label}</p>
                                                        <p className="text-[11px] opacity-75 leading-tight mt-0.5">{m.desc}</p>
                                                    </button>
                                                )
                                            })}
                                        </div>
                                    </div>

                                    {/* Reference + Received By */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                                                Reference / Receipt / Slip No. {formData.payment_method !== "cash" ? "*" : "(Optional)"}
                                            </label>
                                            <input
                                                type="text"
                                                value={formData.reference_number}
                                                onChange={e => setFormData({ ...formData, reference_number: e.target.value.toUpperCase() })}
                                                placeholder={formData.payment_method === "mpesa" ? "e.g. UKO9M3K1AR" : "e.g. EFT-99210 / CHQ-402"}
                                                className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm font-mono focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                                            />
                                        </div>

                                        <div>
                                            <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                                                Received By
                                            </label>
                                            <input
                                                type="text"
                                                value={formData.received_by}
                                                onChange={e => setFormData({ ...formData, received_by: e.target.value })}
                                                placeholder="Staff name"
                                                className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                                            />
                                        </div>
                                    </div>

                                    {/* Notes */}
                                    <div>
                                        <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                                            Payment Notes / Remarks
                                        </label>
                                        <textarea
                                            rows={2}
                                            value={formData.notes}
                                            onChange={e => setFormData({ ...formData, notes: e.target.value })}
                                            placeholder="e.g. Settlement for October fuel invoices, Fleet Truck KDG 451X..."
                                            className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none resize-none"
                                        />
                                    </div>

                                    {/* Submit */}
                                    <div className="flex flex-col sm:flex-row gap-3 pt-2">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            onClick={() => setFormData({ amount: "", payment_method: "mpesa", reference_number: "", notes: "", received_by: receivedByDefault })}
                                            className="sm:w-40"
                                        >
                                            Clear Form
                                        </Button>
                                        <Button
                                            type="submit"
                                            loading={submitting}
                                            disabled={!selectedCustomer || parsedAmount <= 0}
                                            className="flex-1 !h-12 !text-base !bg-gradient-to-r !from-emerald-600 !via-green-600 !to-teal-600 hover:opacity-95 shadow-lg shadow-emerald-600/20"
                                        >
                                            <CheckCircle2 className="w-5 h-5" />
                                            Confirm & Record Credit Payment {parsedAmount > 0 ? `(${formatCurrency(parsedAmount)})` : ""}
                                        </Button>
                                    </div>
                                </form>
                            </CardContent>
                        </Card>
                    </div>
                </div>

                {/* ==================== PAYMENT COLLECTIONS DATAGRID ==================== */}
                <Card className="border border-gray-100 shadow-lg shadow-gray-900/[0.03] overflow-hidden">
                    <div className="p-5 border-b border-gray-100 bg-gradient-to-r from-slate-50 via-white to-emerald-50/40 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                        <div className="flex items-center gap-3">
                            <div className="p-2.5 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-xl text-white shadow-md shadow-emerald-200">
                                <Receipt className="w-5 h-5" />
                            </div>
                            <div>
                                <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                                    Credit Payment Collections Ledger
                                    <span className="bg-emerald-100 text-emerald-700 text-xs font-bold px-2.5 py-0.5 rounded-full">
                                        {filteredPayments.length}
                                    </span>
                                </h3>
                                <p className="text-xs text-gray-500">Full searchable audit log of all received credit payments</p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <select
                                value={pageSize}
                                onChange={e => { setPageSize(Number(e.target.value)); setCurrentPage(1) }}
                                className="px-3 py-2 border border-gray-200 rounded-xl text-xs font-semibold bg-white outline-none"
                            >
                                <option value={10}>10 rows</option>
                                <option value={25}>25 rows</option>
                                <option value={50}>50 rows</option>
                                <option value={100}>100 rows</option>
                            </select>
                            <Button variant="outline" size="sm" onClick={handleExportPDF} className="gap-1.5 text-rose-700 border-rose-200 bg-rose-50 hover:bg-rose-100">
                                <Printer className="w-3.5 h-3.5" /> PDF
                            </Button>
                            <Button size="sm" onClick={handleExportExcel} className="gap-1.5 !bg-gradient-to-r !from-emerald-600 !to-teal-600">
                                <FileSpreadsheet className="w-3.5 h-3.5" /> Excel (.xlsx)
                            </Button>
                        </div>
                    </div>

                    {/* Grid Filter Strip */}
                    <div className="p-4 bg-gray-50/70 border-b border-gray-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                        <div className="relative lg:col-span-2">
                            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={e => { setSearchQuery(e.target.value); setCurrentPage(1) }}
                                placeholder="Search customer, ref #, staff, notes..."
                                className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl text-sm bg-white focus:ring-2 focus:ring-emerald-500 outline-none"
                            />
                        </div>

                        <select
                            value={filterCustomer}
                            onChange={e => { setFilterCustomer(e.target.value === "" ? "" : Number(e.target.value)); setCurrentPage(1) }}
                            className="px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white outline-none"
                        >
                            <option value="">All Customers</option>
                            {customers.map(c => (
                                <option key={c.credit_customer_id} value={c.credit_customer_id}>{c.customer_name}</option>
                            ))}
                        </select>

                        <select
                            value={filterMethod}
                            onChange={e => { setFilterMethod(e.target.value); setCurrentPage(1) }}
                            className="px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white outline-none"
                        >
                            <option value="all">All Methods</option>
                            <option value="cash">Cash</option>
                            <option value="mpesa">M-Pesa</option>
                            <option value="bank">Bank / EFT</option>
                            <option value="cheque">Cheque</option>
                        </select>

                        <input
                            type="date"
                            value={filterDateFrom}
                            onChange={e => { setFilterDateFrom(e.target.value); setCurrentPage(1) }}
                            className="px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white outline-none"
                        />

                        <div className="flex gap-2">
                            <input
                                type="date"
                                value={filterDateTo}
                                onChange={e => { setFilterDateTo(e.target.value); setCurrentPage(1) }}
                                className="flex-1 px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white outline-none"
                            />
                            {(searchQuery || filterCustomer !== "" || filterMethod !== "all" || filterDateFrom || filterDateTo) && (
                                <button
                                    onClick={() => { setSearchQuery(""); setFilterCustomer(""); setFilterMethod("all"); setFilterDateFrom(""); setFilterDateTo(""); setCurrentPage(1) }}
                                    className="px-2.5 border border-gray-200 rounded-xl bg-white text-gray-500 hover:bg-gray-100"
                                    title="Clear Filters"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            )}
                        </div>
                    </div>

                    {loading ? (
                        <div className="flex items-center justify-center py-16">
                            <Loader2 className="w-8 h-8 text-emerald-600 animate-spin" />
                        </div>
                    ) : filteredPayments.length === 0 ? (
                        <div className="text-center py-16">
                            <HandCoins className="w-12 h-12 mx-auto mb-3 text-gray-300" />
                            <p className="font-semibold text-gray-600">No credit payments recorded yet</p>
                            <p className="text-sm text-gray-400 mt-1">Record a payment above to see it appear immediately</p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[960px]">
                                <thead>
                                    <tr className="bg-slate-900 text-white">
                                        <th className="px-4 py-3.5 text-left text-xs font-semibold uppercase tracking-wider">#</th>
                                        <th className="px-4 py-3.5 text-left text-xs font-semibold uppercase tracking-wider">Receipt</th>
                                        <th
                                            onClick={() => { if (sortField === "created_at") setSortAsc(!sortAsc); else { setSortField("created_at"); setSortAsc(false) } }}
                                            className="px-4 py-3.5 text-left text-xs font-semibold uppercase tracking-wider cursor-pointer hover:text-emerald-300"
                                        >
                                            <span className="inline-flex items-center gap-1">Date & Time <ArrowUpDown className="w-3 h-3" /></span>
                                        </th>
                                        <th className="px-4 py-3.5 text-left text-xs font-semibold uppercase tracking-wider">Customer</th>
                                        <th className="px-4 py-3.5 text-center text-xs font-semibold uppercase tracking-wider">Method</th>
                                        <th className="px-4 py-3.5 text-left text-xs font-semibold uppercase tracking-wider">Reference No</th>
                                        <th className="px-4 py-3.5 text-left text-xs font-semibold uppercase tracking-wider">Received By</th>
                                        <th className="px-4 py-3.5 text-left text-xs font-semibold uppercase tracking-wider">Notes</th>
                                        <th
                                            onClick={() => { if (sortField === "amount") setSortAsc(!sortAsc); else { setSortField("amount"); setSortAsc(false) } }}
                                            className="px-4 py-3.5 text-right text-xs font-semibold uppercase tracking-wider cursor-pointer hover:text-emerald-300"
                                        >
                                            <span className="inline-flex items-center justify-end gap-1">Amount Paid <ArrowUpDown className="w-3 h-3" /></span>
                                        </th>
                                        <th className="px-4 py-3.5 text-center text-xs font-semibold uppercase tracking-wider">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {paginatedPayments.map((p, idx) => {
                                        const cust = customers.find(c => c.credit_customer_id === p.credit_customer_id)
                                        const methodMeta = PAYMENT_METHODS.find(m => m.id === p.payment_method.toLowerCase())
                                        const rowNum = (currentPage - 1) * pageSize + idx + 1
                                        return (
                                            <tr key={p.credit_payment_id} className="hover:bg-emerald-50/40 transition-colors">
                                                <td className="px-4 py-3.5 text-xs text-gray-400 font-medium">{rowNum}</td>
                                                <td className="px-4 py-3.5">
                                                    <span className="font-mono text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                                                        RCPT-PAY-{String(p.credit_payment_id).padStart(5, "0")}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3.5 text-sm text-gray-600 whitespace-nowrap">
                                                    <div className="flex items-center gap-1.5">
                                                        <Clock className="w-3.5 h-3.5 text-gray-400" />
                                                        {formatDateTime(p.created_at)}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <div>
                                                        <p className="text-sm font-bold text-gray-900">{cust?.customer_name || `Customer #${p.credit_customer_id}`}</p>
                                                        {cust?.phone && <p className="text-xs text-gray-400">{cust.phone}</p>}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3.5 text-center">
                                                    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold uppercase border ${methodMeta?.badgeCls || "bg-gray-100 text-gray-700 border-gray-200"}`}>
                                                        {p.payment_method}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3.5 text-sm font-mono text-gray-700">{p.reference_number || "—"}</td>
                                                <td className="px-4 py-3.5 text-sm text-gray-700 font-medium">{p.received_by || "Admin"}</td>
                                                <td className="px-4 py-3.5 text-xs text-gray-500 max-w-[180px] truncate">{p.notes || "—"}</td>
                                                <td className="px-4 py-3.5 text-right">
                                                    <span className="text-sm font-bold text-emerald-700">{formatCurrency(p.amount)}</span>
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <div className="flex items-center justify-center gap-1">
                                                        <button
                                                            onClick={() => setReceiptModalData({
                                                                payment: p,
                                                                customer: cust,
                                                                newBalance: cust?.outstanding_balance || 0,
                                                            })}
                                                            className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50"
                                                            title="Print / View Official Receipt"
                                                        >
                                                            <Printer className="w-4 h-4" />
                                                        </button>
                                                        <Link
                                                            href={`/dashboard/credit-customers?customerId=${p.credit_customer_id}`}
                                                            className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50"
                                                            title="View Customer Account Statement"
                                                        >
                                                            <Eye className="w-4 h-4" />
                                                        </Link>
                                                        <button
                                                            onClick={() => handleDeletePayment(p)}
                                                            className="p-1.5 rounded-lg text-red-500 hover:bg-red-50"
                                                            title="Reverse / Void Payment"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        )
                                    })}
                                </tbody>
                                <tfoot>
                                    <tr className="bg-gradient-to-r from-emerald-50 to-teal-50 border-t-2 border-emerald-300">
                                        <td colSpan={8} className="px-4 py-3.5 text-sm font-bold text-gray-800">
                                            FILTERED COLLECTION TOTALS ({filteredPayments.length} payments)
                                        </td>
                                        <td className="px-4 py-3.5 text-right text-base font-bold text-emerald-700">
                                            {formatCurrency(filteredCollected)}
                                        </td>
                                        <td />
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                    )}

                    {/* Pagination Footer */}
                    {filteredPayments.length > 0 && (
                        <div className="px-5 py-3.5 bg-gray-50 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-3">
                            <p className="text-xs text-gray-500">
                                Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filteredPayments.length)} of {filteredPayments.length} payments
                            </p>
                            <div className="flex items-center gap-2">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={currentPage <= 1}
                                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                                >
                                    <ChevronLeft className="w-4 h-4" /> Prev
                                </Button>
                                <span className="text-xs font-semibold text-gray-700 px-2">
                                    Page {currentPage} of {totalPages}
                                </span>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={currentPage >= totalPages}
                                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                                >
                                    Next <ChevronRight className="w-4 h-4" />
                                </Button>
                            </div>
                        </div>
                    )}
                </Card>
            </div>

            {receiptModalData && (
                <PaymentReceiptModal
                    payment={receiptModalData.payment}
                    customer={receiptModalData.customer}
                    newBalance={receiptModalData.newBalance}
                    onClose={() => setReceiptModalData(null)}
                />
            )}
        </DashboardLayout>
    )
}

export default function ReceiveCreditPaymentPage() {
    return (
        <Suspense
            fallback={
                <DashboardLayout>
                    <div className="flex items-center justify-center py-24">
                        <Loader2 className="w-8 h-8 text-emerald-600 animate-spin" />
                    </div>
                </DashboardLayout>
            }
        >
            <ReceiveCreditPaymentContent />
        </Suspense>
    )
}
