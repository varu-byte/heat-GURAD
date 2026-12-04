import React from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { Language, RiskLevel } from '../../types';
import { getRiskToken } from '../../theme/tokens';

export interface RiskBadgeProps {
  risk: RiskLevel;
  lang?: Language;
  compact?: boolean;
  onDarkHero?: boolean;
  className?: string;
}

export const RiskIcon: React.FC<{ risk: RiskLevel; className?: string }> = ({
  risk,
  className = 'w-4 h-4 shrink-0',
}) => {
  switch (risk) {
    case 'low':
      return <ShieldCheck className={className} strokeWidth={2} aria-hidden="true" />;
    case 'moderate':
      return <AlertTriangle className={className} strokeWidth={2} aria-hidden="true" />;
    case 'high':
      return <ShieldAlert className={className} strokeWidth={2} aria-hidden="true" />;
    case 'extreme':
      return <AlertOctagon className={className} strokeWidth={2} aria-hidden="true" />;
  }
};

/**
 * Always communicates heat risk with colour + text label + consistent line icon.
 */
export const RiskBadge: React.FC<RiskBadgeProps> = ({
  risk,
  lang = 'en',
  compact = false,
  onDarkHero = false,
  className = '',
}) => {
  const token = getRiskToken(risk);
  const label = compact
    ? lang === 'ta'
      ? token.shortTa
      : token.shortEn
    : lang === 'ta'
      ? token.labelTa
      : token.labelEn;

  const surfaceClass = onDarkHero
    ? risk === 'low'
      ? 'bg-emerald-500/25 text-emerald-100 border-emerald-300/45'
      : risk === 'moderate'
        ? 'bg-amber-400 text-[#1B2340] border-amber-300'
        : risk === 'high'
          ? 'bg-orange-500 text-white border-orange-300/60'
          : 'bg-red-600 text-white border-red-300/60'
    : `${token.badgeBg} ${token.badgeText} ${token.badgeBorder}`;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-bold leading-snug tracking-tight whitespace-nowrap ${surfaceClass} ${className}`.trim()}
    >
      <RiskIcon risk={risk} className="w-4 h-4 shrink-0" />
      <span>{label}</span>
    </span>
  );
};
