import { RiskLevel, ReliefType } from '../types';

/**
 * Chennai Heat Guard — "Coastal Almanac" Design System Tokens
 *
 * Daylight-first civic utility for Chennai outdoor heat protection:
 * - Bay Teal (#0B3B3C) structural chrome & primary daylight actions
 * - Sea-Salt (#F4F7F6) sunlit ground & Limestone (#FFFFFF) content sheets
 * - Terracotta Sun (#D95D39) solar arc & secondary highlight accent
 * - Unmistakable 4-step meteorological thermal spectrum:
 *   Low: Safe Canopy (#15803D)
 *   Moderate: Sun Ochre (#B45309)
 *   High: Burnt Vermilion (#C2410C)
 *   Extreme: Alarm Crimson (#B91C1C)
 *
 * Every risk state pairs color with an explicit English/Tamil label and line icon.
 */

export const BRAND_COLORS = {
  bayTeal: '#0B3B3C',
  bayTealDeep: '#072728',
  bayTealElevated: '#135052',
  terracottaSun: '#D95D39',
  seaSalt: '#F4F7F6',
  limestone: '#FFFFFF',
  mistTeal: '#E6EFED',
  twilightSea: '#071819',
  twilightCard: '#0D2527',
  // Legacy aliases retained for compatibility
  navy: '#0B3B3C',
  navyDeep: '#072728',
  navyElevated: '#135052',
  navyMuted: '#425B5C',
  surfaceLight: '#F4F7F6',
  cardLight: '#FFFFFF',
  surfaceDark: '#071819',
  cardDark: '#0D2527',
} as const;

export const SPACING = {
  unit: 8,
  xs: '0.5rem', // 8px
  sm: '1rem', // 16px
  md: '1.5rem', // 24px
  lg: '2rem', // 32px
  xl: '3rem', // 48px
  cardRadius: '0.875rem', // 14px crisp editorial utility
  pillRadius: '9999px',
  touchTargetMin: '48px',
} as const;

export const TYPOGRAPHY = {
  fontFamily:
    "'Atkinson Hyperlegible Next', 'Noto Sans Tamil', 'Noto Sans', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  heroNumberSize: 'clamp(3.75rem, 11vw, 4.75rem)', // 60px - 76px
  bodyMinSize: '1rem', // 16px
} as const;

export interface RiskVisualToken {
  level: RiskLevel;
  hex: string;
  hexDark: string;
  hexSoft: string;
  labelEn: string;
  labelTa: string;
  shortEn: string;
  shortTa: string;
  heroGradient: string;
  heroBandClass: string;
  heroAccentText: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  barClass: string;
  bannerClass: string;
  cardTintClass: string;
  borderAccentClass: string;
}

export const RISK_TOKENS: Record<RiskLevel, RiskVisualToken> = {
  low: {
    level: 'low',
    hex: '#15803D',
    hexDark: '#166534',
    hexSoft: '#DCFCE7',
    labelEn: 'Low heat',
    labelTa: 'குறைந்த வெப்பம்',
    shortEn: 'Low',
    shortTa: 'குறைவு',
    heroGradient: 'bg-[#0F5132] border-[#15803D]/35',
    heroBandClass: 'bg-[#0F5132] text-white border-b border-[#15803D]/30',
    heroAccentText: 'text-[#15803D] dark:text-emerald-300',
    badgeBg: 'bg-emerald-700 dark:bg-emerald-500/20',
    badgeText: 'text-white dark:text-emerald-200',
    badgeBorder: 'border-emerald-800/30 dark:border-emerald-400/40',
    barClass: 'bg-[#15803D] dark:bg-[#22C55E]',
    bannerClass:
      'bg-emerald-50 dark:bg-emerald-950/70 border-emerald-200 dark:border-emerald-800/70 text-emerald-950 dark:text-emerald-100',
    cardTintClass:
      'bg-emerald-50/85 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60',
    borderAccentClass: 'border-l-4 border-l-[#15803D]',
  },
  moderate: {
    level: 'moderate',
    hex: '#B45309',
    hexDark: '#92400E',
    hexSoft: '#FEF3C7',
    labelEn: 'Moderate heat',
    labelTa: 'மிதமான வெப்பம்',
    shortEn: 'Moderate',
    shortTa: 'மிதமானது',
    heroGradient: 'bg-[#92400E] border-[#B45309]/40',
    heroBandClass: 'bg-[#B45309] text-white border-b border-[#92400E]/30',
    heroAccentText: 'text-[#B45309] dark:text-amber-300',
    badgeBg: 'bg-amber-500 dark:bg-amber-500/25',
    badgeText: 'text-[#0B3B3C] dark:text-amber-200',
    badgeBorder: 'border-amber-600/40 dark:border-amber-400/45',
    barClass: 'bg-[#D97706] dark:bg-[#F59E0B]',
    bannerClass:
      'bg-amber-50 dark:bg-[#2B1F09] border-amber-300 dark:border-amber-700/70 text-amber-950 dark:text-amber-100',
    cardTintClass:
      'bg-amber-50/90 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60',
    borderAccentClass: 'border-l-4 border-l-[#B45309]',
  },
  high: {
    level: 'high',
    hex: '#C2410C',
    hexDark: '#9A3412',
    hexSoft: '#FFEDD5',
    labelEn: 'High heat',
    labelTa: 'அதிக வெப்பம்',
    shortEn: 'High',
    shortTa: 'அதிகம்',
    heroGradient: 'bg-[#9A3412] border-[#C2410C]/45',
    heroBandClass: 'bg-[#C2410C] text-white border-b border-[#9A3412]/30',
    heroAccentText: 'text-[#C2410C] dark:text-orange-300',
    badgeBg: 'bg-[#C2410C] dark:bg-orange-500/25',
    badgeText: 'text-white dark:text-orange-200',
    badgeBorder: 'border-orange-800/35 dark:border-orange-400/45',
    barClass: 'bg-[#EA580C] dark:bg-[#FB923C]',
    bannerClass:
      'bg-orange-50 dark:bg-[#31160B] border-orange-300 dark:border-orange-700/70 text-orange-950 dark:text-orange-100',
    cardTintClass:
      'bg-orange-50/90 dark:bg-orange-950/40 border-orange-200 dark:border-orange-800/60',
    borderAccentClass: 'border-l-4 border-l-[#C2410C]',
  },
  extreme: {
    level: 'extreme',
    hex: '#B91C1C',
    hexDark: '#991B1B',
    hexSoft: '#FEE2E2',
    labelEn: 'Extreme heat',
    labelTa: 'தீவிர வெப்பம்',
    shortEn: 'Extreme',
    shortTa: 'தீவிரம்',
    heroGradient: 'bg-[#991B1B] border-[#B91C1C]/50',
    heroBandClass: 'bg-[#B91C1C] text-white border-b border-[#7F1D1D]/40',
    heroAccentText: 'text-[#B91C1C] dark:text-rose-300',
    badgeBg: 'bg-[#B91C1C] dark:bg-red-600',
    badgeText: 'text-white',
    badgeBorder: 'border-red-900/40 dark:border-red-400/60',
    barClass: 'bg-[#DC2626] dark:bg-[#F87171]',
    bannerClass:
      'bg-red-50 dark:bg-[#341115] border-red-300 dark:border-red-700/80 text-red-950 dark:text-red-100',
    cardTintClass:
      'bg-red-50/90 dark:bg-red-950/40 border-red-200 dark:border-red-800/60',
    borderAccentClass: 'border-l-4 border-l-[#B91C1C]',
  },
};

export const RELIEF_TOKENS: Record<
  ReliefType,
  {
    hex: string;
    labelEn: string;
    labelTa: string;
    badgeClass: string;
    iconBgClass: string;
  }
> = {
  water: {
    hex: '#0369A1',
    labelEn: 'Water',
    labelTa: 'குடிநீர்',
    badgeClass:
      'bg-sky-50 text-sky-900 border-sky-200 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-800',
    iconBgClass:
      'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-300',
  },
  shade: {
    hex: '#15803D',
    labelEn: 'Shade',
    labelTa: 'நிழல்',
    badgeClass:
      'bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800',
    iconBgClass:
      'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300',
  },
  cooling: {
    hex: '#0B3B3C',
    labelEn: 'Cooling',
    labelTa: 'குளிர் மையம்',
    badgeClass:
      'bg-teal-50 text-teal-950 border-teal-200 dark:bg-teal-950/60 dark:text-teal-200 dark:border-teal-800',
    iconBgClass:
      'bg-teal-100 text-teal-900 dark:bg-teal-900/50 dark:text-teal-200',
  },
};

export function getRiskToken(risk: RiskLevel): RiskVisualToken {
  return RISK_TOKENS[risk] || RISK_TOKENS.low;
}

export function getRiskHexFromHeatIndex(hi: number): string {
  if (hi < 32) return RISK_TOKENS.low.hex;
  if (hi < 36) return RISK_TOKENS.moderate.hex;
  if (hi <= 41) return RISK_TOKENS.high.hex;
  return RISK_TOKENS.extreme.hex;
}
