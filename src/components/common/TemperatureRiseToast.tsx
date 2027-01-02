import React from 'react';
import { AlertOctagon, AlertTriangle, TrendingUp, X } from 'lucide-react';
import { Language } from '../../types';
import { TemperatureRiseAlertEvent } from '../../hooks/useTemperatureRiseAlert';

interface TemperatureRiseToastProps {
  alert: TemperatureRiseAlertEvent | null;
  lang: Language;
  onDismiss: () => void;
}

export const TemperatureRiseToast: React.FC<TemperatureRiseToastProps> = ({
  alert,
  lang,
  onDismiss,
}) => {
  if (!alert) return null;

  const isDanger = alert.nextZone === 'danger' || alert.reason === 'danger_threshold';
  const isCaution = alert.nextZone === 'caution' || alert.reason === 'caution_threshold';

  const borderAccentClass = isDanger
    ? 'border-l-[#B91C1C]'
    : isCaution
      ? 'border-l-[#C2410C]'
      : 'border-l-[#D95D39]';

  const iconBgClass = isDanger
    ? 'bg-red-100 text-[#B91C1C] dark:bg-red-950/70 dark:text-red-300'
    : isCaution
      ? 'bg-orange-100 text-[#C2410C] dark:bg-orange-950/70 dark:text-orange-300'
      : 'bg-amber-100 text-[#B45309] dark:bg-amber-950/70 dark:text-amber-300';

  const title =
    lang === 'ta'
      ? isDanger
        ? 'ESP32 அபாய வெப்ப எச்சரிக்கை'
        : alert.reason === 'caution_threshold'
          ? 'ESP32 வெப்ப எச்சரிக்கை நிலை'
          : 'ESP32 வெப்பநிலை உயர்வு'
      : isDanger
        ? 'ESP32 Heat Danger Alert'
        : alert.reason === 'caution_threshold'
          ? 'ESP32 Heat Caution Reached'
          : 'ESP32 Temperature Rise';

  const tempDelta = Math.round((alert.nextTemp - alert.prevTemp) * 10) / 10;
  const hiDelta = Math.round((alert.nextHeatIndex - alert.prevHeatIndex) * 10) / 10;
  const showHeatIndexPrimary =
    alert.reason === 'heat_index_jump' ||
    ((alert.reason === 'danger_threshold' || alert.reason === 'caution_threshold') &&
      tempDelta < 0.5);

  const primaryJump = showHeatIndexPrimary
    ? `${alert.prevHeatIndex.toFixed(1)}°C → ${alert.nextHeatIndex.toFixed(1)}°C`
    : `${alert.prevTemp.toFixed(1)}°C → ${alert.nextTemp.toFixed(1)}°C`;

  const deltaBadge = showHeatIndexPrimary
    ? hiDelta > 0
      ? `+${hiDelta.toFixed(1)}°C`
      : null
    : tempDelta > 0
      ? `+${tempDelta.toFixed(1)}°C`
      : null;

  const secondaryLine =
    lang === 'ta'
      ? showHeatIndexPrimary
        ? `காற்று: ${alert.nextTemp.toFixed(1)}°C · நிழலில் ஓய்வெடுக்கவும்`
        : `உணரப்படும் வெப்பம்: ${alert.nextHeatIndex.toFixed(1)}°C · குளிர்ந்த நீர் பருகவும்`
      : showHeatIndexPrimary
        ? `Air temp ${alert.nextTemp.toFixed(1)}°C · Move to shade & hydrate`
        : `Feels like ${alert.nextHeatIndex.toFixed(1)}°C · Move to shade & hydrate`;

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="fixed top-[calc(4.75rem+env(safe-area-inset-top))] right-4 left-4 sm:left-auto sm:w-[23rem] z-50 pointer-events-none flex justify-end"
    >
      <div
        className={`hg-sheet-enter pointer-events-auto w-full rounded-[14px] bg-[var(--hg-surface)] text-[var(--hg-text)] border border-[var(--hg-border-strong)] border-l-4 ${borderAccentClass} shadow-[var(--hg-shadow-float)] p-3.5 flex items-start gap-3`}
      >
        <div
          className={`h-9 w-9 rounded-[10px] shrink-0 flex items-center justify-center ${iconBgClass}`}
          aria-hidden="true"
        >
          {isDanger ? (
            <AlertOctagon className="w-5 h-5" strokeWidth={2} />
          ) : isCaution ? (
            <AlertTriangle className="w-5 h-5" strokeWidth={2} />
          ) : (
            <TrendingUp className="w-5 h-5" strokeWidth={2} />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-extrabold leading-tight text-[var(--hg-text)] truncate">
              {title}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
            <span className="text-sm font-extrabold text-[var(--hg-text)]">{primaryJump}</span>
            {deltaBadge && (
              <span
                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-extrabold ${iconBgClass}`}
              >
                {deltaBadge}
              </span>
            )}
          </div>

          <p className="text-xs font-semibold text-[var(--hg-text-secondary)] leading-snug">
            {secondaryLine}
          </p>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label={lang === 'ta' ? 'அறிவிப்பை மூடு' : 'Dismiss temperature alert'}
          className="min-h-[36px] min-w-[36px] -mr-1 -mt-1 rounded-[8px] flex items-center justify-center text-[var(--hg-text-muted)] hover:text-[var(--hg-text)] hover:bg-[var(--hg-surface-muted)] transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" strokeWidth={2} />
        </button>
      </div>
    </div>
  );
};
