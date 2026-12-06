"use client"

import { ArrowUpRight, ArrowDownRight, Sun, Moon } from "lucide-react"
import { formatCurrency } from "@/lib/utils"

// ==================== STAT CARD ====================
interface StatCardProps {
    title: string
    value: string | number
    change?: number
    icon: React.ReactNode
    iconBg?: string
}

export function StatCard({ title, value, change, icon, iconBg = "bg-blue-100 text-blue-600" }: StatCardProps) {
    return (
        <div className="bg-white/90 backdrop-blur-xl rounded-[20px] p-4 sm:p-5 shadow-[0_4px_20px_rgba(20,50,120,0.05),0_1px_3px_rgba(0,0,0,0.02)] hover:shadow-[0_10px_28px_rgba(20,50,120,0.1)] hover:-translate-y-0.5 transition-all duration-200 border border-white/95">
            <div className="flex items-center justify-between mb-2 sm:mb-3">
                <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl ${iconBg} flex items-center justify-center shadow-sm`}>
                    {icon}
                </div>
                {change !== undefined && (
                    <span className={`flex items-center gap-0.5 text-[10px] font-black px-2 py-0.5 rounded-full border ${change >= 0 ? 'bg-[#d1fae5]/85 text-[#059669] border-[#a7f3d0]' : 'bg-[#fee2e2]/85 text-[#dc2626] border-[#fecaca]'}`}>
                        {change >= 0 ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                        {Math.abs(change)}%
                    </span>
                )}
            </div>
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-0.5">{title}</p>
            <p className="text-lg sm:text-xl font-black text-slate-800 tracking-tight truncate">{value}</p>
        </div>
    )
}

// ==================== REVENUE CARD ====================
interface RevenueCardProps {
    totalSales: number
    mpesaSales: number
    cashSales: number
    transactionCount: number
}

export function RevenueCard({ totalSales, mpesaSales, cashSales, transactionCount }: RevenueCardProps) {
    return (
        <div className="rounded-[24px] p-5 sm:p-6 text-white shadow-[0_14px_36px_rgba(7,27,69,0.28)] relative overflow-hidden" style={{ background: "linear-gradient(125deg, #071b45 0%, #1d4ed8 55%, #059669 100%)" }}>
            <div className="relative z-10">
                <div className="flex items-center gap-2 text-emerald-200 text-xs sm:text-sm font-bold mb-1">
                    <span>💰</span>
                    Today&apos;s Revenue
                </div>
                <p className="text-2xl sm:text-3xl font-black mb-4 sm:mb-6 tracking-tight">{formatCurrency(totalSales)}</p>
                <div className="grid grid-cols-3 gap-2 sm:gap-4">
                    <div className="bg-white/15 backdrop-blur-md border border-white/20 rounded-xl p-2.5 sm:p-4">
                        <p className="text-[10px] sm:text-xs text-blue-100 font-semibold">M-Pesa</p>
                        <p className="text-sm sm:text-lg font-black truncate font-mono">{formatCurrency(mpesaSales)}</p>
                    </div>
                    <div className="bg-white/15 backdrop-blur-md border border-white/20 rounded-xl p-2.5 sm:p-4">
                        <p className="text-[10px] sm:text-xs text-blue-100 font-semibold">Cash</p>
                        <p className="text-sm sm:text-lg font-black truncate font-mono">{formatCurrency(cashSales)}</p>
                    </div>
                    <div className="bg-white/15 backdrop-blur-md border border-white/20 rounded-xl p-2.5 sm:p-4">
                        <p className="text-[10px] sm:text-xs text-blue-100 font-semibold">Transactions</p>
                        <p className="text-sm sm:text-lg font-black">{transactionCount}</p>
                    </div>
                </div>
            </div>
        </div>
    )
}

// ==================== LIVE STATUS ====================
interface LiveStatusProps {
    isOnline: boolean
    label?: string
}

export function LiveStatus({ isOnline, label }: LiveStatusProps) {
    return (
        <div className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full text-[11px] font-black border ${isOnline ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
            {label || (isOnline ? 'Online' : 'Offline')}
        </div>
    )
}

// ==================== SHIFT INDICATOR ====================
interface ShiftIndicatorProps {
    shiftName: string
    startTime: string
    endTime: string
    sales: number
}

export function ShiftIndicator({ shiftName, startTime, endTime, sales }: ShiftIndicatorProps) {
    const isDay = shiftName.toLowerCase().includes('day')
    return (
        <div className="flex items-center gap-3 p-3 sm:p-4 bg-[#f8faff] border border-slate-200/70 rounded-2xl">
            <div className={`w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl ${isDay ? 'bg-amber-100' : 'bg-indigo-100'} flex items-center justify-center flex-shrink-0`}>
                {isDay ? <Sun className="w-5 h-5 sm:w-6 sm:h-6 text-amber-600" /> : <Moon className="w-5 h-5 sm:w-6 sm:h-6 text-indigo-600" />}
            </div>
            <div className="flex-1 min-w-0">
                <p className="font-bold text-slate-800 text-sm sm:text-base">{shiftName}</p>
                <p className="text-xs text-slate-500 font-medium">{startTime} - {endTime}</p>
            </div>
            <div className="text-right flex-shrink-0">
                <p className="font-black text-slate-900 font-mono text-sm sm:text-base">{formatCurrency(sales)}</p>
            </div>
        </div>
    )
}

// ==================== QUICK ACTION ====================
interface QuickActionProps {
    icon: React.ReactNode
    label: string
    description: string
    iconBg?: string
    onClick?: () => void
}

export function QuickAction({ icon, label, description, iconBg = "bg-blue-100 text-blue-600", onClick }: QuickActionProps) {
    return (
        <button
            onClick={onClick}
            className="w-full bg-white/90 backdrop-blur-xl rounded-[20px] p-4 sm:p-5 shadow-[0_4px_20px_rgba(20,50,120,0.05)] border border-white/95 hover:border-blue-200 hover:-translate-y-0.5 hover:shadow-[0_10px_28px_rgba(20,50,120,0.1)] transition-all text-left"
        >
            <div className={`w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl ${iconBg} flex items-center justify-center mb-3 sm:mb-4`}>
                {icon}
            </div>
            <h3 className="font-black text-slate-800 text-sm sm:text-base mb-0.5 sm:mb-1">{label}</h3>
            <p className="text-xs text-slate-500 hidden sm:block font-medium">{description}</p>
        </button>
    )
}
