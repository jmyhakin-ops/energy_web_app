"use client"

import React, { useId } from "react"

interface AlphaEnergyBrandIconProps {
  /** Pixel width & height when using fixed sizing */
  size?: number
  className?: string
  /** Optional subtle ambient emerald-gold aura behind the squircle */
  showGlow?: boolean
}

/**
 * Super-Premium Bespoke AlphaEnergy Enterprise Fuel POS Emblem
 * Multi-layered Aurora Emerald anodized glass squircle housing a sculpted
 * Obsidian-Navy "A" monogram with negative-space petroleum chamber,
 * brushed liquid-gold fuel droplet core, and tapered orbital energy blade.
 */
export function AlphaEnergyBrandIcon({
  size = 60,
  className = "",
  showGlow = true,
}: AlphaEnergyBrandIconProps) {
  const uid = useId().replace(/:/g, "")

  const bgGradId = `aeBg_${uid}`
  const spotGradId = `aeSpot_${uid}`
  const rimGradId = `aeRim_${uid}`
  const monoGradId = `aeMono_${uid}`
  const goldGradId = `aeGold_${uid}`
  const ribbonGradId = `aeRib_${uid}`
  const coreGlowId = `aeCore_${uid}`
  const clipId = `aeClip_${uid}`
  const maskId = `aeMask_${uid}`

  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
    >
      {showGlow && (
        <span
          aria-hidden="true"
          className="absolute -inset-1.5 rounded-[28%] opacity-80 blur-md pointer-events-none transition-opacity duration-300 group-hover:opacity-100"
          style={{
            background:
              "radial-gradient(circle at 30% 25%, rgba(52,211,153,0.75), rgba(16,185,129,0.35) 55%, rgba(251,191,36,0.28) 85%, transparent 100%)",
          }}
        />
      )}

      <svg
        viewBox="0 0 128 128"
        width={size}
        height={size}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="relative z-10 w-full h-full drop-shadow-[0_12px_26px_rgba(4,21,39,0.52)]"
        role="img"
        aria-label="AlphaEnergy Enterprise Fuel POS Emblem"
      >
        <defs>
          <linearGradient id={bgGradId} x1="14" y1="6" x2="114" y2="122" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#6EE7B7" />
            <stop offset="20%" stopColor="#34D399" />
            <stop offset="56%" stopColor="#10B981" />
            <stop offset="86%" stopColor="#047857" />
            <stop offset="100%" stopColor="#064E3B" />
          </linearGradient>

          <radialGradient
            id={spotGradId}
            cx="0"
            cy="0"
            r="1"
            gradientUnits="userSpaceOnUse"
            gradientTransform="translate(36 22) rotate(50) scale(96)"
          >
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.46" />
            <stop offset="38%" stopColor="#A7F3D0" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#022C22" stopOpacity="0.32" />
          </radialGradient>

          <linearGradient id={rimGradId} x1="12" y1="8" x2="116" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.88" />
            <stop offset="42%" stopColor="#A7F3D0" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#022C22" stopOpacity="0.62" />
          </linearGradient>

          <linearGradient id={monoGradId} x1="34" y1="18" x2="96" y2="108" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0F2D59" />
            <stop offset="48%" stopColor="#071936" />
            <stop offset="100%" stopColor="#020B1C" />
          </linearGradient>

          <linearGradient id={goldGradId} x1="56" y1="40" x2="74" y2="70" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF9C3" />
            <stop offset="36%" stopColor="#FDE047" />
            <stop offset="72%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>

          <linearGradient id={ribbonGradId} x1="18" y1="90" x2="110" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="32%" stopColor="#FEF08A" />
            <stop offset="70%" stopColor="#FBBF24" />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>

          <radialGradient id={coreGlowId} cx="64" cy="56" r="24" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.52" />
            <stop offset="65%" stopColor="#6EE7B7" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
          </radialGradient>

          <clipPath id={clipId}>
            <rect x="2" y="2" width="124" height="124" rx="31" />
          </clipPath>

          <mask id={maskId}>
            <rect x="0" y="0" width="128" height="128" fill="white" />
            <path
              d="M 64.0 34.0 C 64.0 34.0, 76.6 49.8, 76.6 58.8 C 76.6 66.0, 71.0 71.4, 64.0 71.4 C 57.0 71.4, 51.4 66.0, 51.4 58.8 C 51.4 49.8, 64.0 34.0, 64.0 34.0 Z"
              fill="black"
            />
            <path
              d="M 15.0 83.0 C 42.0 89.2, 82.0 79.5, 112.0 49.5 C 85.5 85.8, 44.5 99.5, 15.0 83.0 Z"
              stroke="black"
              strokeWidth="4.2"
              strokeLinejoin="round"
              fill="black"
            />
          </mask>
        </defs>

        <g clipPath={`url(#${clipId})`}>
          <rect x="2" y="2" width="124" height="124" rx="31" fill={`url(#${bgGradId})`} />
          <rect x="2" y="2" width="124" height="124" rx="31" fill={`url(#${spotGradId})`} />

          {/* Architectural Diagonal Glass Sheen */}
          <path d="M -12 82 L 90 -14 L 142 18 L 18 136 Z" fill="#FFFFFF" fillOpacity="0.065" />
          <circle cx="64" cy="56" r="24" fill={`url(#${coreGlowId})`} />

          {/* Sculpted Obsidian-Navy "A" Monogram */}
          <path
            mask={`url(#${maskId})`}
            d="
              M 54.4 23.6
              C 57.8 17.0, 70.2 17.0, 73.6 23.6
              L 101.6 92.5
              C 103.8 97.8, 100.3 103.0, 94.5 103.0
              L 81.0 103.0
              C 77.2 103.0, 74.5 100.7, 73.1 97.1
              L 68.5 84.5
              L 59.5 84.5
              L 54.9 97.1
              C 53.5 100.7, 50.8 103.0, 47.0 103.0
              L 33.5 103.0
              C 27.7 103.0, 24.2 97.8, 26.4 92.5
              Z
            "
            fill={`url(#${monoGradId})`}
          />

          {/* Liquid Gold Petroleum Drop */}
          <path
            d="
              M 64.0 39.2
              C 64.0 39.2, 72.0 50.2, 72.0 56.5
              C 72.0 61.4, 68.4 65.2, 64.0 65.2
              C 59.6 65.2, 56.0 61.4, 56.0 56.5
              C 56.0 50.2, 64.0 39.2, 64.0 39.2
              Z
            "
            fill={`url(#${goldGradId})`}
          />
          <path
            d="M 61.1 50.6 C 59.7 53.2, 59.5 56.2, 60.9 58.6"
            stroke="#FFFBEB"
            strokeOpacity="0.94"
            strokeWidth="2.0"
            strokeLinecap="round"
          />

          {/* Tapered Kinetic Orbital Energy Blade */}
          <path
            d="
              M 16.5 83.8
              C 42.5 89.6, 81.5 80.2, 110.5 51.0
              C 84.5 84.5, 44.5 97.8, 16.5 83.8
              Z
            "
            fill={`url(#${ribbonGradId})`}
          />
        </g>

        {/* Glass Squircle Outer Rim Bevel */}
        <rect
          x="3.3"
          y="3.3"
          width="121.4"
          height="121.4"
          rx="29.7"
          stroke={`url(#${rimGradId})`}
          strokeWidth="2.6"
        />
      </svg>
    </span>
  )
}

/**
 * Companion Bespoke Security Shield Crest for the Login Card Header
 */
export function AlphaEnergySecureMark({ size = 40 }: { size?: number }) {
  const uid = useId().replace(/:/g, "")
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0 drop-shadow-[0_6px_14px_rgba(7,20,38,0.24)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`secBg_${uid}`} x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#132F5B" />
          <stop offset="100%" stopColor="#071426" />
        </linearGradient>
        <linearGradient id={`secCore_${uid}`} x1="16" y1="14" x2="32" y2="35" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6EE7B7" />
          <stop offset="55%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#FBBF24" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="44" height="44" rx="13" fill={`url(#secBg_${uid})`} />
      <rect x="2.6" y="2.6" width="42.8" height="42.8" rx="12.4" stroke="#34D399" strokeOpacity="0.32" strokeWidth="1.2" />
      <path
        d="M 24 11.5 L 34 15.6 V 23.2 C 34 29.8 29.7 34.8 24 36.8 C 18.3 34.8 14 29.8 14 23.2 V 15.6 L 24 11.5 Z"
        stroke={`url(#${`secCore_${uid}`})`}
        strokeWidth="2.1"
        fill="#10B981"
        fillOpacity="0.14"
        strokeLinejoin="round"
      />
      <rect x="19.8" y="22.4" width="8.4" height="6.8" rx="1.8" fill="#6EE7B7" />
      <path d="M 21.6 22.4 V 20.4 C 21.6 19.0 22.7 18.0 24 18.0 C 25.3 18.0 26.4 19.0 26.4 20.4 V 22.4" stroke="#FDE047" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}
