import React from 'react';
import { Flame, Moon, Sun, Sunrise, Sunset } from 'lucide-react';
import { HourlyForecast, Language } from '../../types';
import { getRiskToken } from '../../theme/tokens';

export interface HourlyCardProps {
  item: HourlyForecast;
  isCurrent: boolean;
  isSelected: boolean;
  lang: Language;
  onSelect: () => void;
}

function renderHourIcon(hourNum: number, risk: HourlyForecast['risk']) {
  if (risk === 'extreme') {
    return <Flame className="w-5 h-5 text-red-600 dark:text-red-400" strokeWidth={1.75} aria-hidden="true" />;
  }
  if (hourNum <= 7) {
    return <Sunrise className="w-5 h-5 text-amber-500" strokeWidth={1.75} aria-hidden="true" />;
  }
  if (hourNum >= 19) {
    return <Moon className="w-5 h-5 text-indigo-400" strokeWidth={1.75} aria-hidden="true" />;
  }
  if (hourNum >= 17) {
    return <Sunset className="w-5 h-5 text-amber-500" strokeWidth={1.75} aria-hidden="true" />;
  }
  return <Sun className="w-5 h-5 text-amber-500" strokeWidth={1.75} aria-hidden="true" />;
}

export const HourlyCard: React.FC<HourlyCardProps> = ({
  item,
  isCurrent,
  isSelected,
  lang,
  onSelect,
}) => {
  const token = getRiskToken(item.risk);
  const riskShort = lang === 'ta' ? token.shortTa : token.shortEn;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={isSelected}
      aria-label={`${item.hour}, ${Math.round(item.heat_index)}°C feels like, ${riskShort}`}
      className={`group shrink-0 w-[86px] min-h-[124px] rounded-2xl p-3 flex flex-col items-center justify-between gap-1.5 border text-center transition-all duration-200 cursor-pointer ${
        isSelected
          ? 'bg-[#1B2340] text-white border-[#1B2340] dark:bg-white dark:text-[#1B2340] dark:border-white shadow-md -translate-y-0.5'
          : isCurrent
            ? 'bg-[var(--hg-surface-muted)] border-[#1B2340]/50 dark:border-amber-400/70 text-[var(--hg-text)] ring-2 ring-[#1B2340]/15 dark:ring-amber-400/20'
            : 'bg-[var(--hg-surface)] border-[var(--hg-border)] text-[var(--hg-text)] hover:border-[var(--hg-border-strong)] hover:-translate-y-0.5'
      }`}
    >
      <div className="flex items-center gap-1">
        <span
          className={`text-sm font-bold tabular-nums ${
            isSelected
              ? 'text-white dark:text-[#1B2340]'
              : 'text-[var(--hg-text-secondary)]'
          }`}
        >
          {isCurrent ? (lang === 'ta' ? 'இப்போது' : 'Now') : item.hour}
        </span>
      </div>

      <div className="my-0.5">{renderHourIcon(item.hour_num, item.risk)}</div>

      <div className="tabular-nums">
        <span
          className={`text-lg font-extrabold block leading-none ${
            isSelected ? 'text-white dark:text-[#1B2340]' : 'text-[var(--hg-text)]'
          }`}
        >
          {Math.round(item.heat_index)}°
        </span>
        <span
          className={`text-xs block mt-0.5 ${
            isSelected
              ? 'text-slate-200 dark:text-slate-600'
              : 'text-[var(--hg-text-muted)]'
          }`}
        >
          {Math.round(item.temp)}°
        </span>
      </div>

      {/* Risk-coloured indicator bar */}
      <div className="w-full pt-1">
        <div
          className={`h-2 w-full rounded-full ${token.barClass}`}
          title={riskShort}
        />
      </div>
    </button>
  );
};
