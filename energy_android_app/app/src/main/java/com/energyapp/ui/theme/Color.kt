package com.energyapp.ui.theme

import androidx.compose.ui.graphics.Color

// ========================= AURORA ULTRA 2026 DESIGN TOKENS =========================

// Aurora Canvas & Surfaces (Soft Pearl-Blue & Pure White)
val AuroraBgTop = Color(0xFFE5F0FE)
val AuroraBgMid = Color(0xFFEEF5FE)
val AuroraBgBottom = Color(0xFFF6FAFF)
val AuroraCardWhite = Color(0xFFFFFFFF)
val AuroraBorder = Color(0xFFE2E8F0)
val AuroraBorderBlue = Color(0xFFDBEAFE)

// Aurora Deep Royal Navy Canopy (Matching Web Sidebar & Header Canopy)
val AuroraNavyDark = Color(0xFF041D29)
val AuroraNavy = Color(0xFF071B45)
val AuroraNavyDeep = Color(0xFF041130)
val AuroraNavySlate = Color(0xFF0F294A)
val PosLoginNavy = Color(0xFF071426)
val PosTaskbarNavy = Color(0xFF060F1E)
val PosButtonNavy = Color(0xFF0D2240)

// Aurora Vibrant Brand Accents
val AuroraBlue = Color(0xFF2563EB)
val AuroraBlueBright = Color(0xFF3B82F6)
val AuroraIndigo = Color(0xFF4F46E5)
val AuroraCyan = Color(0xFF0891B2)
val AuroraCyanBright = Color(0xFF06B6D4)
val AuroraEmerald = Color(0xFF059669)
val AuroraMint = Color(0xFF10B981)
val AuroraAmber = Color(0xFFD97706)
val AuroraAmberBright = Color(0xFFF59E0B)
val AuroraRose = Color(0xFFE11D48)
val AuroraViolet = Color(0xFF7C3AED)

// Soft Aurora Badge & Icon Halos
val AuroraSoftBlue = Color(0xFFEFF6FF)
val AuroraSoftEmerald = Color(0xFFECFDF5)
val AuroraSoftAmber = Color(0xFFFFFBEB)
val AuroraSoftRose = Color(0xFFFFF1F2)
val AuroraSoftViolet = Color(0xFFF5F3FF)
val AuroraSoftCyan = Color(0xFFECFEFF)

// ========================= COMPATIBILITY COLOR TOKENS =========================

// Primary Brand Accents (Mapped to Aurora Palette)
val GradientPurple = Color(0xFF2563EB)        // Aurora Royal Blue
val GradientCyan = Color(0xFF0891B2)          // Aurora Cyan
val GradientPink = Color(0xFFE11D48)          // Aurora Rose
val GradientOrange = Color(0xFFD97706)        // Aurora Amber
val GradientTeal = Color(0xFF059669)          // Aurora Emerald

// Vibrant Accents
val NeonCyan = Color(0xFF06B6D4)
val NeonPurple = Color(0xFF4F46E5)
val NeonPink = Color(0xFFE11D48)
val NeonGreen = Color(0xFF10B981)
val NeonOrange = Color(0xFFF59E0B)
val NeonBlue = Color(0xFF3B82F6)
val NeonYellow = Color(0xFFFACC15)

// Header Gradient Colors (Aurora Navy Teal -> Royal Navy -> Emerald Glow)
val GradientStart = AuroraNavyDark
val GradientMiddle = AuroraNavy
val GradientEnd = AuroraEmerald

// Card Accent Colors
val AccentCyan = Color(0xFF06B6D4)
val AccentPurple = Color(0xFF4F46E5)
val AccentPink = Color(0xFFE11D48)
val AccentOrange = Color(0xFFD97706)
val AccentGreen = Color(0xFF10B981)
val AccentTeal = Color(0xFF059669)
val AccentBlue = Color(0xFF2563EB)

// Icon Gradient Colors (Squircle Icon Badges)
val IconGradientCyan1 = Color(0xFF0891B2)
val IconGradientCyan2 = Color(0xFF06B6D4)
val IconGradientPurple1 = Color(0xFF4F46E5)
val IconGradientPurple2 = Color(0xFF6366F1)
val IconGradientPink1 = Color(0xFFE11D48)
val IconGradientPink2 = Color(0xFFF43F5E)
val IconGradientOrange1 = Color(0xFFD97706)
val IconGradientOrange2 = Color(0xFFF59E0B)
val IconGradientGreen1 = Color(0xFF059669)
val IconGradientGreen2 = Color(0xFF10B981)
val IconGradientBlue1 = Color(0xFF1D4ED8)
val IconGradientBlue2 = Color(0xFF3B82F6)
val IconGradientTeal1 = Color(0xFF0F766E)
val IconGradientTeal2 = Color(0xFF14B8A6)

// Glassmorphism Colors
val GlassWhite = Color(0xFFFFFFFF)
val GlassBorder = Color(0x47FFFFFF)           // 28% white
val GlassShadow = Color(0x142563EB)           // Subtle royal-blue shadow
val GlassOverlay = Color(0x1AFFFFFF)          // Translucent white overlay

// Light Theme Surfaces (Aurora Pearl-Blue Canvas)
val LightBackground = AuroraBgMid
val LightSurface = AuroraCardWhite
val LightSurfaceVariant = Color(0xFFEFF6FF)

// Card Colors
val CardBackground = AuroraCardWhite
val CardBorder = AuroraBorder
val CardHighlight = AuroraSoftBlue
val CardShadow = Color(0x141E3A8A)

// Text Colors (Preserving High Contrast Hierarchy)
val OnSurface = Color(0xFF0F172A)
val OnBackground = Color(0xFF1E293B)
val TextSecondary = Color(0xFF64748B)
val TextTertiary = Color(0xFF94A3B8)

// Primary Brand Mapping
val Primary = AuroraBlue
val PrimaryVariant = AuroraNavy
val LightPrimary = AuroraBlue

// Secondary Mapping
val Secondary = AuroraEmerald
val SecondaryVariant = Color(0xFF047857)
val LightSecondary = AuroraMint

// Tertiary / Accent
val Accent = AuroraIndigo
val AccentLight = Color(0xFF818CF8)
val AccentDark = Color(0xFF3730A3)

// On Primary / Secondary
val OnPrimary = Color(0xFFFFFFFF)
val OnSecondary = Color(0xFFFFFFFF)

// Status Colors
val Success = Color(0xFF059669)
val SuccessLight = Color(0xFFECFDF5)
val Error = Color(0xFFDC2626)
val ErrorLight = Color(0xFFFEF2F2)
val Warning = Color(0xFFD97706)
val WarningLight = Color(0xFFFFFBEB)
val Info = Color(0xFF2563EB)
val InfoLight = Color(0xFFEFF6FF)

// Chart Colors
val ChartPrimary = Color(0xFF2563EB)
val ChartSecondary = Color(0xFF059669)
val ChartTertiary = Color(0xFF4F46E5)
val ChartQuaternary = Color(0xFF0891B2)
val ChartQuinary = Color(0xFFD97706)

// Button Gradient Colors
val ButtonGradient1Start = AuroraNavy
val ButtonGradient1End = AuroraBlue
val ButtonGradient2Start = AuroraEmerald
val ButtonGradient2End = AuroraMint
val ButtonGradient3Start = Color(0xFFD97706)
val ButtonGradient3End = Color(0xFFF59E0B)

// Dark Theme Colors
val DarkPrimary = Color(0xFF60A5FA)
val DarkSecondary = Color(0xFF34D399)
val DarkBackground = AuroraNavyDeep
val DarkSurface = AuroraNavy
val DarkSurfaceVariant = Color(0xFF0F294A)
val DarkCardBackground = AuroraNavy
val DarkTextPrimary = Color(0xFFF8FAFC)
val DarkTextSecondary = Color(0xFF94A3B8)

// Quick Action Colors
val QuickActionUsers = AuroraIndigo
val QuickActionShifts = AuroraAmber
val QuickActionReports = AuroraRose
val QuickActionSales = AuroraBlue
val QuickActionPumps = AuroraEmerald
val QuickActionSettings = AuroraCyan
val QuickActionLogin = AuroraMint
val QuickActionAdmin = AuroraViolet
val QuickActionAttendant = Color(0xFF0284C7)
