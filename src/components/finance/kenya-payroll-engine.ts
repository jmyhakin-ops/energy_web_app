"use client"

export type NssfRegimeId = "2026_phase4" | "2025_phase3"

export interface PayeBandDetail {
  label: string
  rateLabel: string
  taxableSlice: number
  taxAmount: number
}

export interface KenyaTaxCalculationResult {
  regime: NssfRegimeId
  regimeLabel: string
  grossSalary: number
  nssfTier1: number
  nssfTier2: number
  nssf: number
  shif: number
  housingLevy: number
  allowableDeductions: number
  taxableIncome: number
  grossPaye: number
  personalRelief: number
  paye: number
  totalStatutory: number
  netSalary: number
  employerNssf: number
  employerHousingLevy: number
  nitaLevy: number
  totalEmployerCost: number
  effectiveTaxRatePct: number
  payeBands: PayeBandDetail[]
}

const REGIME_CONFIG: Record<
  NssfRegimeId,
  { label: string; tier1Cap: number; tier2UpperLimit: number }
> = {
  "2026_phase4": {
    label: "Feb 2026+ NSSF Phase 4 (Tier I KES 9K · Tier II KES 108K)",
    tier1Cap: 9000,
    tier2UpperLimit: 108000,
  },
  "2025_phase3": {
    label: "2025 NSSF Phase 3 (Tier I KES 8K · Tier II KES 72K)",
    tier1Cap: 8000,
    tier2UpperLimit: 72000,
  },
}

/**
 * Current Kenya Statutory Payroll Calculator (KRA PAYE + SHIF 2.75% + NSSF Act Tier I/II + Housing Levy 1.5% + NITA).
 * Applies allowable deductions (NSSF + SHIF + Housing Levy) prior to PAYE per Tax Laws Amendment Act.
 */
export function calculateCurrentKenyaTax(
  grossSalary: number,
  regime: NssfRegimeId = "2026_phase4"
): KenyaTaxCalculationResult {
  const gross = Math.max(0, Number(grossSalary) || 0)
  const cfg = REGIME_CONFIG[regime]

  // 1. NSSF Tier I & II (6% employee + 6% employer)
  const tier1Earnings = Math.min(gross, cfg.tier1Cap)
  const tier2Earnings = Math.max(0, Math.min(gross, cfg.tier2UpperLimit) - cfg.tier1Cap)
  const nssfTier1 = Number((tier1Earnings * 0.06).toFixed(2))
  const nssfTier2 = Number((tier2Earnings * 0.06).toFixed(2))
  const nssf = Number((nssfTier1 + nssfTier2).toFixed(2))

  // 2. SHIF (Replaced NHIF — 2.75% of Gross Pay, minimum KES 300 when gross > 0)
  const shif = gross > 0 ? Number(Math.max(300, gross * 0.0275).toFixed(2)) : 0

  // 3. Affordable Housing Levy (1.5% Employee + 1.5% Employer)
  const housingLevy = Number((gross * 0.015).toFixed(2))

  // 4. Allowable Statutory Deductions before PAYE (NSSF + SHIF + AHL)
  const allowableDeductions = Number((nssf + shif + housingLevy).toFixed(2))
  const taxableIncome = Math.max(0, Number((gross - allowableDeductions).toFixed(2)))

  // 5. KRA Monthly PAYE Graduated Bands
  const bandSpecs = [
    { label: "First KES 24,000", cap: 24000, rate: 0.1, rateLabel: "10.0%" },
    { label: "Next KES 8,333", cap: 8333, rate: 0.25, rateLabel: "25.0%" },
    { label: "Next KES 467,667", cap: 467667, rate: 0.3, rateLabel: "30.0%" },
    { label: "Next KES 300,000", cap: 300000, rate: 0.325, rateLabel: "32.5%" },
    { label: "Above KES 800,000", cap: Infinity, rate: 0.35, rateLabel: "35.0%" },
  ]

  let remaining = taxableIncome
  let grossPaye = 0
  const payeBands: PayeBandDetail[] = []

  for (const b of bandSpecs) {
    if (remaining <= 0) {
      payeBands.push({ label: b.label, rateLabel: b.rateLabel, taxableSlice: 0, taxAmount: 0 })
      continue
    }
    const slice = Math.min(remaining, b.cap)
    const tax = Number((slice * b.rate).toFixed(2))
    grossPaye += tax
    remaining -= slice
    payeBands.push({
      label: b.label,
      rateLabel: b.rateLabel,
      taxableSlice: Number(slice.toFixed(2)),
      taxAmount: tax,
    })
  }

  grossPaye = Number(grossPaye.toFixed(2))
  const personalRelief = gross > 0 ? 2400 : 0
  const paye = Number(Math.max(0, grossPaye - personalRelief).toFixed(2))

  const totalStatutory = Number((paye + shif + nssf + housingLevy).toFixed(2))
  const netSalary = Number(Math.max(0, gross - totalStatutory).toFixed(2))

  // Employer Contributions
  const employerNssf = nssf
  const employerHousingLevy = housingLevy
  const nitaLevy = gross > 0 ? 50 : 0
  const totalEmployerCost = Number((gross + employerNssf + employerHousingLevy + nitaLevy).toFixed(2))
  const effectiveTaxRatePct = gross > 0 ? Number(((totalStatutory / gross) * 100).toFixed(1)) : 0

  return {
    regime,
    regimeLabel: cfg.label,
    grossSalary: gross,
    nssfTier1,
    nssfTier2,
    nssf,
    shif,
    housingLevy,
    allowableDeductions,
    taxableIncome,
    grossPaye,
    personalRelief,
    paye,
    totalStatutory,
    netSalary,
    employerNssf,
    employerHousingLevy,
    nitaLevy,
    totalEmployerCost,
    effectiveTaxRatePct,
    payeBands,
  }
}

export function formatKenyanPeriod(ym: string): string {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym
  const dt = new Date(`${ym}-01T00:00:00`)
  return dt.toLocaleDateString("en-KE", { month: "long", year: "numeric" })
}
