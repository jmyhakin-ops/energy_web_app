import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-KE', {
    style: 'currency',
    currency: 'KES',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount)
}

export function formatNumber(num: number): string {
  return new Intl.NumberFormat('en-KE').format(num)
}

export function formatDate(date: Date | string): string {
  return new Date(date).toLocaleDateString('en-KE', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

export function formatDateTime(date: Date | string): string {
  return new Date(date).toLocaleString('en-KE', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function getGreeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good Morning'
  if (hour < 17) return 'Good Afternoon'
  return 'Good Evening'
}

export function getErrorMessage(error: unknown, fallback = "Failed to save"): string {
  if (!error) return fallback
  if (typeof error === "string") return error || fallback
  if (error instanceof Error) return error.message || fallback
  if (typeof error === "object") {
    const err = error as { code?: string; message?: string; details?: string; hint?: string }
    const msg = err.message || err.details || err.hint
    if (err.code === "23505" && msg && msg.includes("_pkey")) {
      return `Database ID sequence is out of sync (${msg}). Run migrations/fix_all_identity_sequences.sql in Supabase SQL Editor.`
    }
    if (msg) {
      return err.details && !msg.includes(err.details) ? `${msg} (${err.details})` : msg
    }
  }
  return fallback
}
