"use client"

import React, { useId } from "react"
import Link from "next/link"

export type OrbVariant = "blue" | "purple" | "emerald" | "amber" | "cyan" | "rose"

const VARIANTS: Record<
  OrbVariant,
  {
    cardBg: string
    cardBorder: string
    hoverShadow: string
    orbBg: string
    orbShadow: string
    waveStart: string
    waveEnd: string
    pillCls: string
  }
> = {
  blue: {
    cardBg: "linear-gradient(180deg, #ffffff 0%, #ffffff 55%, #f0f7ff 100%)",
    cardBorder: "border-white/95",
    hoverShadow: "hover:shadow-[0_12px_36px_rgba(37,99,235,0.16)]",
    orbBg: "radial-gradient(circle at 32% 28%, #93c5fd 0%, #3b82f6 42%, #1d4ed8 82%, #1e40af 100%)",
    orbShadow:
      "0 12px 28px -4px rgba(37,99,235,0.62), inset 0 2px 4px rgba(255,255,255,0.7), inset 0 -3px 5px rgba(0,0,0,0.22)",
    waveStart: "#3b82f6",
    waveEnd: "#2563eb",
    pillCls: "bg-[#eff6ff] text-[#1d4ed8] border-[#bfdbfe]",
  },
  purple: {
    cardBg: "linear-gradient(180deg, #ffffff 0%, #ffffff 55%, #faf5ff 100%)",
    cardBorder: "border-white/95",
    hoverShadow: "hover:shadow-[0_12px_36px_rgba(124,58,237,0.16)]",
    orbBg: "radial-gradient(circle at 32% 28%, #d8b4fe 0%, #a855f7 42%, #7c3aed 82%, #581c87 100%)",
    orbShadow:
      "0 12px 28px -4px rgba(124,58,237,0.62), inset 0 2px 4px rgba(255,255,255,0.7), inset 0 -3px 5px rgba(0,0,0,0.22)",
    waveStart: "#8b5cf6",
    waveEnd: "#7c3aed",
    pillCls: "bg-[#f3e8ff] text-[#7c3aed] border-[#e9d5ff]",
  },
  emerald: {
    cardBg: "linear-gradient(180deg, #ffffff 0%, #ffffff 55%, #f0fdf4 100%)",
    cardBorder: "border-white/95",
    hoverShadow: "hover:shadow-[0_12px_36px_rgba(16,185,129,0.16)]",
    orbBg: "radial-gradient(circle at 32% 28%, #86efac 0%, #22c55e 42%, #059669 82%, #064e3b 100%)",
    orbShadow:
      "0 12px 28px -4px rgba(16,185,129,0.62), inset 0 2px 4px rgba(255,255,255,0.7), inset 0 -3px 5px rgba(0,0,0,0.22)",
    waveStart: "#10b981",
    waveEnd: "#059669",
    pillCls: "bg-[#d1fae5]/85 text-[#059669] border-[#a7f3d0]",
  },
  amber: {
    cardBg: "linear-gradient(180deg, #fffcf5 0%, #fff9ec 45%, #fef3c7 100%)",
    cardBorder: "border-amber-200/75",
    hoverShadow: "hover:shadow-[0_12px_36px_rgba(245,158,11,0.2)]",
    orbBg: "radial-gradient(circle at 32% 28%, #fde047 0%, #f59e0b 42%, #d97706 82%, #78350f 100%)",
    orbShadow:
      "0 12px 28px -4px rgba(245,158,11,0.62), inset 0 2px 4px rgba(255,255,255,0.7), inset 0 -3px 5px rgba(0,0,0,0.22)",
    waveStart: "#f59e0b",
    waveEnd: "#d97706",
    pillCls: "bg-[#fef3c7] text-[#b45309] border-[#fde68a]",
  },
  cyan: {
    cardBg: "linear-gradient(180deg, #ffffff 0%, #ffffff 55%, #ecfeff 100%)",
    cardBorder: "border-white/95",
    hoverShadow: "hover:shadow-[0_12px_36px_rgba(8,145,178,0.16)]",
    orbBg: "radial-gradient(circle at 32% 28%, #67e8f9 0%, #06b6d4 42%, #0891b2 82%, #164e63 100%)",
    orbShadow:
      "0 12px 28px -4px rgba(8,145,178,0.62), inset 0 2px 4px rgba(255,255,255,0.7), inset 0 -3px 5px rgba(0,0,0,0.22)",
    waveStart: "#06b6d4",
    waveEnd: "#0891b2",
    pillCls: "bg-[#ecfeff] text-[#0e7490] border-[#a5f3fc]",
  },
  rose: {
    cardBg: "linear-gradient(180deg, #ffffff 0%, #ffffff 55%, #fff1f2 100%)",
    cardBorder: "border-white/95",
    hoverShadow: "hover:shadow-[0_12px_36px_rgba(225,29,72,0.16)]",
    orbBg: "radial-gradient(circle at 32% 28%, #fda4af 0%, #f43f5e 42%, #e11d48 82%, #881337 100%)",
    orbShadow:
      "0 12px 28px -4px rgba(225,29,72,0.58), inset 0 2px 4px rgba(255,255,255,0.7), inset 0 -3px 5px rgba(0,0,0,0.22)",
    waveStart: "#f43f5e",
    waveEnd: "#e11d48",
    pillCls: "bg-[#ffe4e6] text-[#be123c] border-[#fecdd3]",
  },
}

export interface UltraHeroCardProps {
  variant?: OrbVariant
  icon: React.ReactNode
  value: string | number
  label: string
  sublabel?: string
  badge?: string
  href?: string
  onClick?: () => void
}

/**
 * 3D glowing spherical-orb metric card with curved sparkline backdrop.
 */
export function UltraHeroCard({
  variant = "blue",
  icon,
  value,
  label,
  sublabel,
  badge,
  href,
  onClick,
}: UltraHeroCardProps) {
  const uid = useId().replace(/:/g, "")
  const v = VARIANTS[variant]

  const content = (
    <div
      className={`group relative border ${v.cardBorder} rounded-[22px] px-5 py-4 shadow-[0_4px_24px_rgba(20,50,120,0.06),0_1px_3px_rgba(0,0,0,0.03)] ${v.hoverShadow} hover:-translate-y-0.5 transition-all duration-200 overflow-hidden flex items-center justify-between min-h-[96px]`}
      style={{ background: v.cardBg }}
    >
      <div className="flex items-center gap-3.5 relative z-10 min-w-0 pr-2">
        <div
          className="w-[50px] h-[50px] rounded-full flex items-center justify-center text-white flex-shrink-0 transition-transform duration-200 group-hover:scale-105"
          style={{ background: v.orbBg, boxShadow: v.orbShadow }}
        >
          {icon}
        </div>
        <div className="min-w-0">
          <p className="text-[19px] sm:text-[21px] font-black text-slate-800 tracking-tight leading-none truncate">
            {value}
          </p>
          <p className="text-[11px] font-bold text-slate-500 mt-1.5 truncate">{label}</p>
          {sublabel && <p className="text-[9.5px] font-medium text-slate-400 mt-0.5 truncate">{sublabel}</p>}
        </div>
      </div>

      {badge && (
        <span className={`absolute top-3 right-3.5 z-10 text-[9px] font-black px-2 py-0.5 rounded-full border ${v.pillCls}`}>
          {badge}
        </span>
      )}

      <svg
        viewBox="0 0 200 60"
        className="absolute right-0 bottom-0 w-[56%] h-12 pointer-events-none opacity-90"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id={`stroke-${uid}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={v.waveStart} stopOpacity="0" />
            <stop offset="100%" stopColor={v.waveEnd} stopOpacity="1" />
          </linearGradient>
          <linearGradient id={`area-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={v.waveStart} stopOpacity="0.22" />
            <stop offset="100%" stopColor={v.waveStart} stopOpacity="0.01" />
          </linearGradient>
        </defs>
        <path
          d="M0,52 Q25,50 48,44 T92,30 T132,42 T168,16 T200,22 L200,60 L0,60 Z"
          fill={`url(#area-${uid})`}
        />
        <path
          d="M0,52 Q25,50 48,44 T92,30 T132,42 T168,16 T200,22"
          fill="none"
          stroke={`url(#stroke-${uid})`}
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
    </div>
  )

  if (href) {
    return (
      <Link href={href} className="block">
        {content}
      </Link>
    )
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className="block w-full text-left">
        {content}
      </button>
    )
  }
  return content
}
