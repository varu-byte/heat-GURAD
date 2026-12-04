import React, { useEffect, useRef, useState } from 'react';
import {
  Eye,
  HardHat,
  LocateFixed,
  MapPin,
  Moon,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Sun,
  Thermometer,
  Type,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { Language, ZoneDetail } from '../types';
import { TRANSLATIONS } from '../utils/translations';
import { PWAInstallButton } from './common/PWAInstallButton';
import {
  getWeatherStatus,
  subscribeWeatherStatus,
  WeatherServiceStatus,
} from '../services/weather';

interface HeaderProps {
  lang: Language;
  setLang: (l: Language) => void;
  isAuthority: boolean;
  onToggleAuthority: (next: boolean) => void;
  highContrast: boolean;
  setHighContrast: (v: boolean | ((prev: boolean) => boolean)) => void;
  largeText: boolean;
  setLargeText: (v: boolean | ((prev: boolean) => boolean)) => void;
  darkMode: boolean;
  setDarkMode: (v: boolean | ((prev: boolean) => boolean)) => void;
  isOnline: boolean;
  zones?: ZoneDetail[];
  selectedZoneId?: string;
  onSelectZone?: (id: string) => void;
  onAutoDetectLocation?: () => void;
  isLocating?: boolean;
  userCoords?: { lat: number; lng: number } | null;
  locationWeatherStatus?: {
    isLive: boolean;
    updatedTimeStr: string;
    error: string | null;
  } | null;
  fallbackUpdatedTimeStr?: string;
  hideLocationBar?: boolean;
  showSettings?: boolean;
  onOpenSettings?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  lang,
  setLang,
  isAuthority,
  onToggleAuthority,
  highContrast,
  setHighContrast,
  largeText,
  setLargeText,
  darkMode,
  setDarkMode,
  isOnline,
  zones = [],
  selectedZoneId = '',
  onSelectZone,
  onAutoDetectLocation,
  isLocating = false,
  userCoords = null,
  locationWeatherStatus = null,
  fallbackUpdatedTimeStr = '',
  hideLocationBar = false,
  showSettings = false,
  onOpenSettings,
}) => {
  const t = TRANSLATIONS[lang];
  const [weatherStatus, setWeatherStatus] = useState<WeatherServiceStatus>(getWeatherStatus);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const prefsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return subscribeWeatherStatus(setWeatherStatus);
  }, []);

  useEffect(() => {
    if (!prefsOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (prefsRef.current && !prefsRef.current.contains(e.target as Node)) {
        setPrefsOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [prefsOpen]);

  const effectiveIsLive = isOnline && (userCoords && locationWeatherStatus
    ? locationWeatherStatus.isLive
    : weatherStatus.isLive);

  const effectiveUpdatedStr =
    userCoords && locationWeatherStatus?.updatedTimeStr
      ? locationWeatherStatus.updatedTimeStr
      : weatherStatus.lastUpdatedTimeStr || fallbackUpdatedTimeStr;

  const usingUserLocation = Boolean(userCoords);

  return (
    <header className="sticky top-0 z-40 w-full bg-[#1B2340] text-white border-b border-white/10 shadow-sm">
      <div className="max-w-7xl mx-auto px-3 sm:px-4 py-2.5 space-y-2.5">
        {/* Primary Row: Brand + Controls (wraps gracefully on narrow 360px screens) */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Brand Identity */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 border border-white/15"
              aria-hidden="true"
            >
              <Thermometer className="h-5 w-5 text-amber-300" strokeWidth={1.75} />
            </div>

            <div className="min-w-0">
              <h1 className="font-extrabold text-sm sm:text-lg tracking-tight text-white leading-tight">
                {t.appTitle}
              </h1>
              <div className="flex items-center gap-2 mt-0.5">
                <span
                  role="status"
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold border whitespace-nowrap ${
                    effectiveIsLive
                      ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
                      : 'bg-amber-500/20 text-amber-200 border-amber-400/45'
                  }`}
                >
                  {effectiveIsLive ? (
                    <Wifi className="w-3 h-3 shrink-0" strokeWidth={2} aria-hidden="true" />
                  ) : (
                    <WifiOff className="w-3 h-3 shrink-0" strokeWidth={2} aria-hidden="true" />
                  )}
                  <span className="tabular-nums">
                    {effectiveIsLive
                      ? `${lang === 'ta' ? 'நேரலை' : 'Live'}${effectiveUpdatedStr ? ` · ${effectiveUpdatedStr}` : ''}`
                      : lang === 'ta'
                        ? 'ஆஃப்லைன்'
                        : 'Offline'}
                  </span>
                </span>
                <p className="text-xs text-slate-300 hidden md:block truncate">
                  {t.appSubtitle}
                </p>
              </div>
            </div>
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
            <div className="hidden sm:block">
              <PWAInstallButton lang={lang} />
            </div>

            {/* English / Tamil Toggle (48px touch height) */}
            <div
              role="group"
              aria-label="Language selection"
              className="inline-flex items-center rounded-xl bg-white/10 p-0.5 border border-white/15"
            >
              <button
                type="button"
                onClick={() => setLang('en')}
                aria-pressed={lang === 'en'}
                className={`min-h-[42px] px-2.5 sm:px-3 rounded-lg text-xs sm:text-sm font-bold transition cursor-pointer ${
                  lang === 'en'
                    ? 'bg-white text-[#1B2340] shadow-xs'
                    : 'text-slate-200 hover:text-white'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLang('ta')}
                aria-pressed={lang === 'ta'}
                className={`min-h-[42px] px-2.5 sm:px-3 rounded-lg text-xs sm:text-sm font-bold transition cursor-pointer ${
                  lang === 'ta'
                    ? 'bg-white text-[#1B2340] shadow-xs'
                    : 'text-slate-200 hover:text-white'
                }`}
              >
                தமிழ்
              </button>
            </div>

            {/* Settings shortcut (Worker view) */}
            {!isAuthority && onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                aria-pressed={showSettings}
                aria-label={lang === 'ta' ? 'அமைப்புகள்' : 'Settings'}
                title={lang === 'ta' ? 'அமைப்புகள்' : 'Settings'}
                className={`min-h-[48px] min-w-[48px] rounded-xl border flex items-center justify-center transition cursor-pointer ${
                  showSettings
                    ? 'bg-amber-400 text-[#1B2340] border-amber-300'
                    : 'bg-white/10 hover:bg-white/15 border-white/15 text-slate-100'
                }`}
              >
                <Settings className="w-5 h-5" strokeWidth={1.75} />
              </button>
            )}

            {/* Theme Toggle (48px target) */}
            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
              title={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
              className="min-h-[48px] min-w-[48px] rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 flex items-center justify-center text-slate-100 transition cursor-pointer"
            >
              {darkMode ? (
                <Sun className="w-5 h-5 text-amber-300" strokeWidth={1.75} />
              ) : (
                <Moon className="w-5 h-5 text-slate-200" strokeWidth={1.75} />
              )}
            </button>

            {/* Accessibility & Portal Popover Button (keeps top bar clean on 360px+) */}
            <div ref={prefsRef} className="relative">
              <button
                type="button"
                onClick={() => setPrefsOpen((v) => !v)}
                aria-expanded={prefsOpen}
                aria-label={lang === 'ta' ? 'காட்சி விருப்பங்கள்' : 'Display preferences & portal'}
                className="min-h-[48px] min-w-[48px] rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 flex items-center justify-center text-slate-100 transition cursor-pointer"
              >
                <SlidersHorizontal className="w-5 h-5" strokeWidth={1.75} />
              </button>

              {prefsOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-[var(--hg-surface)] text-[var(--hg-text)] border border-[var(--hg-border-strong)] shadow-2xl p-4 space-y-3 z-50">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--hg-text-muted)]">
                    {lang === 'ta' ? 'காட்சி & அணுகல் அமைப்புகள்' : 'Display & Accessibility'}
                  </p>

                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => setHighContrast((prev) => !prev)}
                      aria-pressed={highContrast}
                      className={`w-full min-h-[48px] px-3.5 rounded-xl border text-sm font-bold flex items-center justify-between transition cursor-pointer ${
                        highContrast
                          ? 'bg-[#1B2340] text-white border-[#1B2340] dark:bg-amber-400 dark:text-[#1B2340]'
                          : 'bg-[var(--hg-surface-muted)] text-[var(--hg-text)] border-[var(--hg-border)]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Eye className="w-4 h-4" strokeWidth={1.75} />
                        <span>{lang === 'ta' ? 'அதிக மாறுபாடு' : 'Sunlight contrast'}</span>
                      </span>
                      <span className="text-xs uppercase">{highContrast ? 'On' : 'Off'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setLargeText((prev) => !prev)}
                      aria-pressed={largeText}
                      className={`w-full min-h-[48px] px-3.5 rounded-xl border text-sm font-bold flex items-center justify-between transition cursor-pointer ${
                        largeText
                          ? 'bg-[#1B2340] text-white border-[#1B2340] dark:bg-amber-400 dark:text-[#1B2340]'
                          : 'bg-[var(--hg-surface-muted)] text-[var(--hg-text)] border-[var(--hg-border)]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Type className="w-4 h-4" strokeWidth={1.75} />
                        <span>{lang === 'ta' ? 'பெரிய எழுத்து' : 'Large text'}</span>
                      </span>
                      <span className="text-xs uppercase">{largeText ? 'On' : 'Off'}</span>
                    </button>
                  </div>

                  <div className="pt-2 border-t border-[var(--hg-border)] space-y-2">
                    <div className="sm:hidden">
                      <PWAInstallButton lang={lang} />
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setPrefsOpen(false);
                        onToggleAuthority(!isAuthority);
                      }}
                      className={`w-full min-h-[48px] px-3.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
                        isAuthority
                          ? 'bg-red-600 text-white hover:bg-red-700'
                          : 'bg-[#1B2340] text-white hover:bg-[#263159] dark:bg-white/10 dark:hover:bg-white/15'
                      }`}
                    >
                      {isAuthority ? (
                        <>
                          <HardHat className="w-4 h-4 text-amber-300" strokeWidth={1.75} />
                          <span>{t.switchWorker}</span>
                        </>
                      ) : (
                        <>
                          <ShieldAlert className="w-4 h-4 text-amber-300" strokeWidth={1.75} />
                          <span>{t.switchAuthority}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Worker Context Bar: Area Selector + Use My Location directly in Top Bar */}
        {!isAuthority && !hideLocationBar && zones.length > 0 && onSelectZone && onAutoDetectLocation && (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1 border-t border-white/10">
            <div className="flex-1 flex items-center gap-2 min-h-[48px] px-3 rounded-xl bg-white/10 border border-white/15">
              <MapPin
                className={`w-4 h-4 shrink-0 ${usingUserLocation ? 'text-sky-300' : 'text-amber-300'}`}
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <label htmlFor="header-zone-select" className="sr-only">
                {t.selectZone}
              </label>
              <select
                id="header-zone-select"
                value={usingUserLocation ? '__gps__' : selectedZoneId}
                onChange={(e) => {
                  if (e.target.value === '__gps__') return;
                  onSelectZone(e.target.value);
                }}
                className="w-full min-h-[44px] bg-transparent text-sm sm:text-base font-bold text-white focus:outline-none cursor-pointer"
              >
                {usingUserLocation && (
                  <option value="__gps__" className="bg-[#1B2340] text-white">
                    {lang === 'ta' ? 'உங்கள் இருப்பிடம் (GPS)' : 'Your location (GPS)'}
                  </option>
                )}
                {zones.map((z) => (
                  <option key={z.id} value={z.id} className="bg-[#1B2340] text-white">
                    {lang === 'ta' ? z.name_ta : z.name} · Ward {z.ward_no}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={onAutoDetectLocation}
              disabled={isLocating}
              aria-label={lang === 'ta' ? 'என் இருப்பிடத்தைப் பயன்படுத்து' : 'Use my location'}
              className="min-h-[48px] px-4 rounded-xl bg-white text-[#1B2340] hover:bg-slate-100 text-sm font-extrabold inline-flex items-center justify-center gap-2 transition active:scale-[0.99] cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <LocateFixed
                className={`w-4 h-4 shrink-0 ${isLocating ? 'animate-spin' : ''}`}
                strokeWidth={2}
                aria-hidden="true"
              />
              <span>
                {isLocating
                  ? t.detectingLocation
                  : lang === 'ta'
                    ? 'என் இருப்பிடம்'
                    : 'Use my location'}
              </span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
