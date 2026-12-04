import { RiskLevel, ReliefType } from '../types';

/**
 * Chennai Heat Guard — Shared Design System Tokens
 *
 * Colour language is the product:
 * - Low: Green (#16A34A / #15803D)
 * - Moderate: Amber (#D97706 / #B45309)
 * - High: Deep Amber-Orange (#EA580C / #C2410C)
 * - Extreme (Red Wave): Red (#DC2626 / #B91C1C)
 * - Deep Navy (#1B2340) for primary text, chrome, and dark surfaces
 *
 * Every risk state pairs colour with an explicit label and line icon.
 */

export const BRAND_COLORS = {
  navy: '#1B2340',
  navyDeep: '#10162B',
  navyElevated: '#232D50',
  navyMuted: '#475569',
  surfaceLight: '#F4F6FA',
  cardLight: '#FFFFFF',
  surfaceDark: '#0D1224',
  cardDark: '#161E38',
} as const;

export const SPACING = {
  unit: 8,
  xs: '0.5rem', // 8px
  sm: '1rem', // 16px
  md: '1.5rem', // 24px
  lg: '2rem', // 32px
  xl: '3rem', // 48px
  cardRadius: '1.125rem', // 18px (within 16-20px spec)
  pillRadius: '9999px',
  touchTargetMin: '48px',
} as const;

export const TYPOGRAPHY = {
  fontFamily:
    "'Noto Sans', 'Noto Sans Tamil', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  heroNumberSize: 'clamp(3.5rem, 11vw, 4.5rem)', // 56px - 72px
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
    hex: '#16A34A',
    hexDark: '#15803D',
    hexSoft: '#DCFCE7',
    labelEn: 'Low heat',
    labelTa: 'குறைந்த வெப்பம்',
    shortEn: 'Low',
    shortTa: 'குறைவு',
    heroGradient:
      'bg-gradient-to-br from-[#0F3D2E] via-[#14533C] to-[#1B2340] border-[#22C55E]/35',
    heroAccentText: 'text-emerald-200',
    badgeBg: 'bg-emerald-600 dark:bg-emerald-500/20',
    badgeText: 'text-white dark:text-emerald-200',
    badgeBorder: 'border-emerald-700/40 dark:border-emerald-400/40',
    barClass: 'bg-[#16A34A]',
    bannerClass:
      'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800/70 text-emerald-950 dark:text-emerald-100',
    cardTintClass:
      'bg-emerald-50/80 dark:bg-emerald-950/35 border-emerald-200/90 dark:border-emerald-800/50',
    borderAccentClass: 'border-l-4 border-l-emerald-600',
  },
  moderate: {
    level: 'moderate',
    hex: '#D97706',
    hexDark: '#B45309',
    hexSoft: '#FEF3C7',
    labelEn: 'Moderate heat',
    labelTa: 'மிதமான வெப்பம்',
    shortEn: 'Moderate',
    shortTa: 'மிதமானது',
    heroGradient:
      'bg-gradient-to-br from-[#6B3F06] via-[#8C5208] to-[#1B2340] border-[#F59E0B]/40',
    heroAccentText: 'text-amber-200',
    badgeBg: 'bg-amber-500 dark:bg-amber-500/25',
    badgeText: 'text-[#1B2340] dark:text-amber-200',
    badgeBorder: 'border-amber-600/40 dark:border-amber-400/45',
    barClass: 'bg-[#D97706]',
    bannerClass:
      'bg-amber-50 dark:bg-[#2E2008] border-amber-300 dark:border-amber-700/70 text-[#1B2340] dark:text-amber-100',
    cardTintClass:
      'bg-amber-50/85 dark:bg-amber-950/35 border-amber-200/90 dark:border-amber-800/50',
    borderAccentClass: 'border-l-4 border-l-amber-500',
  },
  high: {
    level: 'high',
    hex: '#EA580C',
    hexDark: '#C2410C',
    hexSoft: '#FFEDD5',
    labelEn: 'High heat',
    labelTa: 'அதிக வெப்பம்',
    shortEn: 'High',
    shortTa: 'அதிகம்',
    heroGradient:
      'bg-gradient-to-br from-[#7C2D12] via-[#9A3412] to-[#1B2340] border-[#FB923C]/45',
    heroAccentText: 'text-orange-200',
    badgeBg: 'bg-orange-600 dark:bg-orange-500/25',
    badgeText: 'text-white dark:text-orange-200',
    badgeBorder: 'border-orange-700/40 dark:border-orange-400/45',
    barClass: 'bg-[#EA580C]',
    bannerClass:
      'bg-orange-50 dark:bg-[#33160A] border-orange-300 dark:border-orange-700/70 text-[#1B2340] dark:text-orange-100',
    cardTintClass:
      'bg-orange-50/85 dark:bg-orange-950/35 border-orange-200/90 dark:border-orange-800/50',
    borderAccentClass: 'border-l-4 border-l-orange-600',
  },
  extreme: {
    level: 'extreme',
    hex: '#DC2626',
    hexDark: '#B91C1C',
    hexSoft: '#FEE2E2',
    labelEn: 'Extreme heat',
    labelTa: 'தீவிர வெப்பம்',
    shortEn: 'Extreme',
    shortTa: 'தீவிரம்',
    heroGradient:
      'bg-gradient-to-br from-[#7F1D1D] via-[#991B1B] to-[#1B2340] border-[#F87171]/50',
    heroAccentText: 'text-rose-200',
    badgeBg: 'bg-red-600 dark:bg-red-600',
    badgeText: 'text-white',
    badgeBorder: 'border-red-700/60 dark:border-red-400/60',
    barClass: 'bg-[#DC2626]',
    bannerClass:
      'bg-red-50 dark:bg-[#351015] border-red-300 dark:border-red-700/80 text-red-950 dark:text-red-100',
    cardTintClass:
      'bg-red-50/90 dark:bg-red-950/35 border-red-200/90 dark:border-red-800/60',
    borderAccentClass: 'border-l-4 border-l-red-600',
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
    hex: '#0284C7',
    labelEn: 'Water',
    labelTa: 'குடிநீர்',
    badgeClass:
      'bg-sky-50 text-sky-900 border-sky-200 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-800',
    iconBgClass:
      'bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-300',
  },
  shade: {
    hex: '#16A34A',
    labelEn: 'Shade',
    labelTa: 'நிழல்',
    badgeClass:
      'bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800',
    iconBgClass:
      'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300',
  },
  cooling: {
    hex: '#4F46E5',
    labelEn: 'Cooling',
    labelTa: 'குளிர் மையம்',
    badgeClass:
      'bg-indigo-50 text-indigo-900 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-200 dark:border-indigo-800',
    iconBgClass:
      'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300',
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
