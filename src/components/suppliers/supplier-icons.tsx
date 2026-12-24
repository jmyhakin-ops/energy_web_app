import React from "react"

export function SupplierTower3DIcon({ className = "w-6 h-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="supTowerGrad" x1="4" y1="3" x2="28" y2="29" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#93c5fd" />
          <stop offset="50%" stopColor="#e0f2fe" />
          <stop offset="100%" stopColor="#34d399" />
        </linearGradient>
        <linearGradient id="supGoldGrad" x1="18" y1="12" x2="29" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fde047" />
          <stop offset="100%" stopColor="#f59e0b" />
        </linearGradient>
      </defs>
      <rect x="4" y="6" width="14" height="22" rx="3" fill="url(#supTowerGrad)" opacity="0.95" />
      <rect x="7" y="10" width="3" height="3" rx="0.8" fill="#0f285a" opacity="0.7" />
      <rect x="12" y="10" width="3" height="3" rx="0.8" fill="#0f285a" opacity="0.7" />
      <rect x="7" y="15" width="3" height="3" rx="0.8" fill="#0f285a" opacity="0.7" />
      <rect x="12" y="15" width="3" height="3" rx="0.8" fill="#0f285a" opacity="0.7" />
      <rect x="9.5" y="21" width="3.5" height="7" rx="1" fill="#047857" />
      <path d="M18 13C18 11.8954 18.8954 11 20 11H26C27.1046 11 28 11.8954 28 13V26C28 27.1046 27.1046 28 26 28H18V13Z" fill="url(#supGoldGrad)" />
      <circle cx="23" cy="18" r="2.6" fill="#fffbeb" opacity="0.9" />
      <path d="M23 16.7V19.3M21.8 18H24.2" stroke="#b45309" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  )
}

export function ChequeVault3DIcon({ className = "w-6 h-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="chqCardGrad" x1="3" y1="7" x2="29" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#bae6fd" />
        </linearGradient>
        <linearGradient id="chqSealGrad" x1="18" y1="14" x2="28" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34d399" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
      </defs>
      <rect x="3" y="7" width="24" height="17" rx="3.5" fill="url(#chqCardGrad)" />
      <rect x="3" y="10.5" width="24" height="3.2" fill="#1d4ed8" opacity="0.85" />
      <rect x="6" y="16.5" width="9" height="2" rx="1" fill="#0f285a" opacity="0.45" />
      <rect x="6" y="20" width="6" height="1.8" rx="0.9" fill="#0f285a" opacity="0.35" />
      <circle cx="23" cy="21" r="6" fill="url(#chqSealGrad)" stroke="#ffffff" strokeWidth="1.6" />
      <path d="M20.6 21L22.3 22.7L25.6 19.3" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function KraTaxShield3DIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="kraShieldGrad" x1="4" y1="2" x2="24" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f3e8ff" />
          <stop offset="100%" stopColor="#c084fc" />
        </linearGradient>
      </defs>
      <path
        d="M14 2.5L23.5 6.3V13.8C23.5 19.4 19.5 24.1 14 25.7C8.5 24.1 4.5 19.4 4.5 13.8V6.3L14 2.5Z"
        fill="url(#kraShieldGrad)"
      />
      <path d="M10.2 14.2L12.9 16.9L18.2 11.4" stroke="#581c87" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function SplitInvoice3DIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <rect x="3" y="4" width="12" height="15" rx="2.5" fill="#e0f2fe" />
      <rect x="13" y="9" width="12" height="15" rx="2.5" fill="#a7f3d0" stroke="#047857" strokeWidth="1.2" />
      <path d="M16 14H22M16 17.5H20" stroke="#065f46" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M6 9H11M6 12.5H9.5" stroke="#1d4ed8" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

export function TankerFuel3DIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <path
        d="M14 3.5C14 3.5 7 11.6 7 16.6C7 20.466 10.134 23.6 14 23.6C17.866 23.6 21 20.466 21 16.6C21 11.6 14 3.5 14 3.5Z"
        fill="#ffffff"
        opacity="0.95"
      />
      <path d="M11.2 17.2C11.2 18.8 12.4 20 14 20" stroke="#2563eb" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

export function AlphaPlusWaveSvg({
  heightClass = "h-3.5",
  gradId = "supplierWaveGrad",
}: {
  heightClass?: string
  gradId?: string
}) {
  return (
    <svg
      viewBox="0 0 400 24"
      preserveAspectRatio="none"
      className={`w-full ${heightClass} block pointer-events-none select-none`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="35%" stopColor="#93C5FD" />
          <stop offset="70%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
      </defs>
      <path d="M 0 18 C 136 10, 268 3, 400 13 L 400 24 L 0 24 Z" fill={`url(#${gradId})`} />
    </svg>
  )
}

