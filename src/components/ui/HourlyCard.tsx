import React from 'react';
import { motion } from 'motion/react';
import { Flame, Moon, Sun, Sunrise, Sunset } from 'lucide-react';
import { HourlyForecast, Language } from '../../types';
import { formatHour12 } from '../../utils/heatIndex';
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

export const HourlyCard: React.FC<HourlyCardProps> = React.memo(({
  item,
  isCurrent,
  isSelected,
  lang,
  onSelect,
}) => {
  const token = getRiskToken(item.risk);
  const riskShort = lang === 'ta' ? token.shortTa : token.shortEn;
  const clockLabel = formatHour12(item.hour_num);

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={isSelected}
      aria-label={`${clockLabel}, ${Math.round(item.heat_index)}°C feels like, ${riskShort}`}
      className="group shrink-0 snap-start w-[86px] min-h-[124px] p-0 bg-transparent border-0 rounded-2xl text-center cursor-pointer"
    >
      <span
        className={`hg-hourly-surface relative w-full h-full min-h-[118px] rounded-[12px] p-2.5 flex flex-col items-center justify-between gap-1.5 border transition-[transform,background-color,border-color,color,box-shadow] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-active:scale-[0.98] ${
          isSelected
            ? 'text-[var(--hg-action-text)] border-[var(--hg-action-bg)] shadow-sm -translate-y-0.5'
            : isCurrent
              ? 'bg-[var(--hg-surface-muted)] border-[var(--hg-action-bg)]/60 text-[var(--hg-text)] ring-2 ring-[var(--hg-action-bg)]/20'
              : 'bg-[var(--hg-surface)] border-[var(--hg-border)] text-[var(--hg-text)] group-hover:border-[var(--hg-border-strong)] [@media(hover:hover)]:group-hover:-translate-y-0.5'
        }`}
      >
        {isSelected && (
          <motion.span
            layoutId="hg-hourly-selected-pill"
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            className="absolute inset-0 rounded-[11px] bg-[var(--hg-action-bg)]"
            aria-hidden="true"
          />
        )}
        <div className="relative z-10 flex items-center gap-1">
          <span
            className={`text-sm font-bold tabular-nums ${
              isSelected
                ? 'text-[var(--hg-action-text)]'
                : 'text-[var(--hg-text-secondary)]'
            }`}
          >
            {isCurrent ? (lang === 'ta' ? 'இப்போது' : 'Now') : clockLabel}
          </span>
        </div>

        <div className="relative z-10 my-0.5">{renderHourIcon(item.hour_num, item.risk)}</div>

        <div className="relative z-10 tabular-nums">
          <span
            className={`text-lg font-extrabold block leading-none ${
              isSelected ? 'text-[var(--hg-action-text)]' : 'text-[var(--hg-text)]'
            }`}
          >
            {Math.round(item.heat_index)}°
          </span>
          <span
            className={`text-xs block mt-0.5 ${
              isSelected
                ? 'text-[var(--hg-action-text)]/80'
                : 'text-[var(--hg-text-muted)]'
            }`}
          >
            {Math.round(item.temp)}°
          </span>
        </div>

        {/* Risk-coloured indicator bar */}
        <div className="relative z-10 w-full pt-1">
          <div
            className={`h-2 w-full rounded-full ${token.barClass}`}
            title={riskShort}
          />
        </div>
      </span>
    </button>
  );
});
