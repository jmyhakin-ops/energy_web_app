"use client"

import * as React from "react"

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: "default" | "outline" | "ghost" | "success" | "destructive" | "aurora"
    size?: "default" | "sm" | "lg" | "icon"
    loading?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
    ({ className = "", variant = "default", size = "default", loading, children, disabled, ...props }, ref) => {

        const variants = {
            default: "bg-gradient-to-r from-blue-600 to-indigo-600 text-white hover:from-blue-700 hover:to-indigo-700 shadow-[0_6px_18px_rgba(37,99,235,0.28)] hover:shadow-[0_8px_22px_rgba(37,99,235,0.38)] hover:-translate-y-0.5 active:scale-[0.98]",
            aurora: "bg-gradient-to-r from-blue-700 via-emerald-600 to-green-600 text-white border border-emerald-300/40 shadow-[0_6px_18px_rgba(5,150,105,0.3)] hover:shadow-[0_8px_24px_rgba(5,150,105,0.42)] hover:-translate-y-0.5 active:scale-[0.98]",
            outline: "border border-slate-200/90 bg-white/95 text-slate-700 hover:bg-slate-50 hover:border-blue-300 hover:text-blue-700 shadow-[0_2px_8px_rgba(15,23,42,0.05)] hover:-translate-y-0.5 active:scale-[0.98]",
            ghost: "text-slate-600 hover:bg-blue-50/70 hover:text-blue-700",
            success: "bg-gradient-to-r from-emerald-600 to-green-600 text-white hover:from-emerald-700 hover:to-green-700 shadow-[0_6px_18px_rgba(16,185,129,0.28)] hover:shadow-[0_8px_22px_rgba(16,185,129,0.38)] hover:-translate-y-0.5 active:scale-[0.98]",
            destructive: "bg-gradient-to-r from-rose-600 to-red-600 text-white hover:from-rose-700 hover:to-red-700 shadow-[0_6px_18px_rgba(225,29,72,0.28)] hover:shadow-[0_8px_22px_rgba(225,29,72,0.38)] hover:-translate-y-0.5 active:scale-[0.98]",
        }

        const sizes = {
            default: "h-10 px-5 py-2 text-xs sm:text-sm rounded-full",
            sm: "h-8 px-3.5 text-xs rounded-full",
            lg: "h-11 px-6 text-sm sm:text-base rounded-full",
            icon: "h-9 w-9 rounded-full",
        }

        return (
            <button
                ref={ref}
                disabled={loading || disabled}
                className={`
          inline-flex items-center justify-center gap-2 
          font-bold tracking-tight
          transition-all duration-200
          focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:ring-offset-2
          disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none
          ${variants[variant]}
          ${sizes[size]}
          ${className}
        `}
                {...props}
            >
                {loading ? (
                    <>
                        <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                        </svg>
                        Loading...
                    </>
                ) : (
                    children
                )}
            </button>
        )
    }
)
Button.displayName = "Button"

export { Button }
