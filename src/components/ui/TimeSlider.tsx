import React from 'react';
import { Clock, RotateCcw } from 'lucide-react';
import { Language } from '../../types';
import { formatHour12 } from '../../utils/heatIndex';

export interface TimeSliderProps {
  selectedHour: number;
  currentHour: number;
  minHour?: number;
  maxHour?: number;
  onChangeHour: (hour: number) => void;
  onResetNow: () => void;
  lang: Language;
  className?: string;
}

export const TimeSlider: React.FC<TimeSliderProps> = ({
  selectedHour,
  currentHour,
  minHour = 6,
  maxHour = 22,
  onChangeHour,
  onResetNow,
  lang,
  className = '',
}) => {
  const clampedCurrent = Math.max(minHour, Math.min(maxHour, currentHour));
  const isNow = selectedHour === clampedCurrent;
  const formattedHour = formatHour12(selectedHour);

  return (
    <div
      className={`hg-glass rounded-2xl px-4 py-3 space-y-2 ${className}`.trim()}
      role="region"
      aria-label={lang === 'ta' ? 'நேர மாற்றக் கருவி' : 'Map time slider'}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Clock className="w-4 h-4 text-[var(--hg-text-secondary)] shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className="text-sm font-extrabold text-[var(--hg-text)] tabular-nums">
            {formattedHour}
          </span>
          <span className="text-xs font-semibold text-[var(--hg-text-muted)] truncate">
            {isNow
              ? lang === 'ta'
                ? 'தற்போதைய நேரம்'
                : 'Live hour'
              : lang === 'ta'
                ? 'முன்னறிவிப்பு முன்னோட்டம்'
                : 'Forecast preview'}
          </span>
        </div>

        <button
          type="button"
          onClick={onResetNow}
          disabled={isNow}
          aria-label={lang === 'ta' ? 'தற்போதைய நேரத்திற்கு மீட்டமை' : 'Reset to current hour'}
          className={`min-h-[38px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer shrink-0 ${
            isNow
              ? 'bg-[var(--hg-surface-muted)] text-[var(--hg-text-muted)] cursor-default'
              : 'bg-[var(--hg-action-bg)] text-[var(--hg-action-text)] hover:bg-[var(--hg-action-hover)]'
          }`}
        >
          <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>{lang === 'ta' ? 'இப்போது' : 'Now'}</span>
        </button>
      </div>

      <div className="space-y-1">
        <input
          type="range"
          min={minHour}
          max={maxHour}
          step={1}
          value={selectedHour}
          onChange={(e) => onChangeHour(Number(e.target.value))}
          aria-label={lang === 'ta' ? 'நாளின் மணிநேரம்' : 'Hour of day'}
          aria-valuetext={formattedHour}
          className="hg-slider"
        />
        <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--hg-text-muted)] tabular-nums">
          <span>6 AM</span>
          <span>10 AM</span>
          <span>2 PM</span>
          <span>6 PM</span>
          <span>10 PM</span>
        </div>
      </div>
    </div>
  );
};
