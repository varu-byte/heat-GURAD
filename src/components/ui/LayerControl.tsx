import React, { useState } from 'react';
import {
  ChevronDown,
  Droplets,
  Flame,
  Layers,
  Map as MapIcon,
  Satellite,
  Snowflake,
  Sun,
  Umbrella,
} from 'lucide-react';
import { Language, MapBaseStyle } from '../../types';

export interface LayerState {
  heatRisk: boolean;
  shadePoints: boolean;
  waterPoints: boolean;
  coolingPoints: boolean;
  shadeEstimate: boolean;
}

export interface LayerControlProps {
  layers: LayerState;
  onToggleLayer: (key: keyof LayerState) => void;
  mapStyle: MapBaseStyle;
  onChangeMapStyle: (style: MapBaseStyle) => void;
  lang: Language;
  defaultExpanded?: boolean;
}

export const LayerControl: React.FC<LayerControlProps> = ({
  layers,
  onToggleLayer,
  mapStyle,
  onChangeMapStyle,
  lang,
  defaultExpanded = false,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);

  const items: Array<{
    key: keyof LayerState;
    label: string;
    icon: React.ReactNode;
    activeClass: string;
  }> = [
    {
      key: 'heatRisk',
      label: lang === 'ta' ? 'வெப்ப ஆபத்து' : 'Heat risk',
      icon: <Flame className="w-4 h-4" strokeWidth={1.75} />,
      activeClass: 'bg-red-600 text-white border-red-600',
    },
    {
      key: 'shadePoints',
      label: lang === 'ta' ? 'நிழல் இடங்கள்' : 'Shade points',
      icon: <Umbrella className="w-4 h-4" strokeWidth={1.75} />,
      activeClass: 'bg-emerald-600 text-white border-emerald-600',
    },
    {
      key: 'waterPoints',
      label: lang === 'ta' ? 'குடிநீர் இடங்கள்' : 'Water points',
      icon: <Droplets className="w-4 h-4" strokeWidth={1.75} />,
      activeClass: 'bg-sky-600 text-white border-sky-600',
    },
    {
      key: 'coolingPoints',
      label: lang === 'ta' ? 'குளிர் மையங்கள்' : 'Cooling points',
      icon: <Snowflake className="w-4 h-4" strokeWidth={1.75} />,
      activeClass: 'bg-indigo-600 text-white border-indigo-600',
    },
    {
      key: 'shadeEstimate',
      label: lang === 'ta' ? 'நிழல் கணிப்பு' : 'Shade estimate',
      icon: <Sun className="w-4 h-4" strokeWidth={1.75} />,
      activeClass: 'bg-[#1B2340] text-white border-[#1B2340] dark:bg-amber-400 dark:text-[#1B2340]',
    },
  ];

  const activeCount = Object.values(layers).filter(Boolean).length;

  return (
    <div className="relative flex flex-col items-end">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        aria-label={lang === 'ta' ? 'வரைபட அடுக்குகள்' : 'Map layers'}
        className="hg-glass rounded-2xl min-h-[48px] px-3.5 py-2 flex items-center justify-between gap-2 text-sm font-bold text-[var(--hg-text)] cursor-pointer hover:bg-[var(--hg-surface)] transition whitespace-nowrap"
      >
        <span className="inline-flex items-center gap-2">
          <Layers className="w-4 h-4 shrink-0" strokeWidth={1.75} />
          <span>{lang === 'ta' ? 'அடுக்குகள்' : 'Layers'}</span>
          <span className="px-2 py-0.5 rounded-full bg-[var(--hg-surface-muted)] text-xs font-bold text-[var(--hg-text-secondary)] tabular-nums">
            {activeCount}
          </span>
        </span>
        <ChevronDown
          className={`w-4 h-4 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
          strokeWidth={1.75}
        />
      </button>

      {expanded && (
        <div className="hg-popover-enter mt-2 w-[240px] hg-glass rounded-2xl p-3 space-y-2 z-30">
          {/* Base Map Style */}
          <div
            role="group"
            aria-label="Base map style"
            className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--hg-surface-muted)]"
          >
            <button
              type="button"
              onClick={() => onChangeMapStyle('street')}
              aria-pressed={mapStyle === 'street'}
              className={`min-h-[40px] rounded-lg px-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                mapStyle === 'street'
                  ? 'bg-[#1B2340] text-white dark:bg-white dark:text-[#1B2340] shadow-xs'
                  : 'text-[var(--hg-text-secondary)] hover:text-[var(--hg-text)]'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>{lang === 'ta' ? 'தெரு' : 'Street'}</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeMapStyle('satellite')}
              aria-pressed={mapStyle === 'satellite'}
              className={`min-h-[40px] rounded-lg px-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                mapStyle === 'satellite'
                  ? 'bg-[#1B2340] text-white dark:bg-white dark:text-[#1B2340] shadow-xs'
                  : 'text-[var(--hg-text-secondary)] hover:text-[var(--hg-text)]'
              }`}
            >
              <Satellite className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>{lang === 'ta' ? 'செயற்கைக்கோள்' : 'Satellite'}</span>
            </button>
          </div>

          {/* Layer Toggle Buttons */}
          <div className="space-y-1.5">
            {items.map((item) => {
              const active = layers[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onToggleLayer(item.key)}
                  aria-pressed={active}
                  className={`w-full min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 transition cursor-pointer ${
                    active
                      ? item.activeClass
                      : 'bg-[var(--hg-surface)] border-[var(--hg-border)] text-[var(--hg-text-secondary)] hover:text-[var(--hg-text)]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  <span className="text-[11px] font-extrabold uppercase opacity-90">
                    {active ? (lang === 'ta' ? 'ஆன்' : 'On') : (lang === 'ta' ? 'ஆஃப்' : 'Off')}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
