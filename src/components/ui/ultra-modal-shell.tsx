"use client"

import React, { useEffect } from "react"
import { X } from "lucide-react"

export interface UltraModalShellProps {
  open: boolean
  onClose: () => void
  maxWidth?: string
  gradient?: string
  icon: React.ReactNode
  title: string
  subtitle?: string
  badge?: React.ReactNode
  footer?: React.ReactNode
  children: React.ReactNode
}

/**
 * Aurora-header frosted modal shell with non-scrolling header/footer and Escape dismissal.
 */
export function UltraModalShell({
  open,
  onClose,
  maxWidth = "max-w-4xl",
  gradient = "linear-gradient(135deg, #071b45 0%, #1d4ed8 55%, #059669 100%)",
  icon,
  title,
  subtitle,
  badge,
  footer,
  children,
}: UltraModalShellProps) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      className="fixed inset-0 z-[120] bg-slate-950/65 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-5 transition-opacity duration-150"
    >
      <div
        className={`bg-[#f8faff] rounded-t-[24px] sm:rounded-[28px] border border-white/85 shadow-[0_30px_90px_rgba(4,17,48,0.42)] w-full ${maxWidth} overflow-hidden h-[96dvh] sm:h-auto max-h-[96dvh] sm:max-h-[93vh] flex flex-col`}
      >
        {/* Fixed Non-Scrolling Aurora Header */}
        <div
          className="px-4 sm:px-7 py-3 sm:py-5 text-white flex items-center justify-between gap-3 sm:gap-4 relative overflow-hidden shrink-0 no-print"
          style={{ background: gradient }}
        >
          <div className="absolute -right-12 -top-12 w-44 h-44 rounded-full bg-white/10 blur-2xl pointer-events-none" />
          <div className="absolute left-1/3 -bottom-16 w-52 h-32 rounded-full bg-emerald-300/15 blur-2xl pointer-events-none" />
          <div className="flex items-center gap-2.5 sm:gap-3.5 relative z-10 min-w-0">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-white/15 border border-white/25 backdrop-blur-sm flex items-center justify-center shadow-lg shrink-0">
              {icon}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <h2 className="text-sm sm:text-lg font-black tracking-tight truncate">{title}</h2>
                {badge}
              </div>
              {subtitle && <p className="text-[10.5px] sm:text-[11px] text-blue-100/90 font-medium truncate mt-0.5">{subtitle}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="relative z-10 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 flex items-center justify-center transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>

        {/* Fixed Sticky Action Footer */}
        {footer && (
          <div className="px-3.5 sm:px-7 py-2.5 sm:py-3.5 bg-white border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 shrink-0 no-print">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}
