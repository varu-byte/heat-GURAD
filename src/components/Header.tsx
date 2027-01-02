import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Bell,
  BellRing,
  Compass,
  Eye,
  HardHat,
  Home,
  LocateFixed,
  Map,
  MapPin,
  Moon,
  Route,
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
import { TelemetrySource } from '../hooks/useLiveSensor';
import { WorkerTab } from './worker/BottomNav';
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
  activeWorkerTab?: WorkerTab;
  onSelectWorkerTab?: (tab: WorkerTab) => void;
  alertsCount?: number;
  telemetrySource?: TelemetrySource;
  onSelectTelemetrySource?: (source: TelemetrySource) => void;
  esp32IsLive?: boolean;
  esp32UpdatedTimeStr?: string;
  notificationPermission?: NotificationPermission | 'unsupported';
  onEnableAlerts?: () => void;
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
  activeWorkerTab = 'home',
  onSelectWorkerTab,
  alertsCount = 0,
  telemetrySource = 'open-meteo',
  onSelectTelemetrySource,
  esp32IsLive = false,
  esp32UpdatedTimeStr = '',
  notificationPermission = 'unsupported',
  onEnableAlerts,
}) => {
  const t = TRANSLATIONS[lang];
  const desktopTabs: Array<{
    id: WorkerTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    { id: 'home', label: t.tabHome, icon: <Home className="w-4 h-4" strokeWidth={2} /> },
    { id: 'map', label: t.tabMap, icon: <Map className="w-4 h-4" strokeWidth={2} /> },
    { id: 'coolroute', label: t.tabCoolRoute, icon: <Route className="w-4 h-4" strokeWidth={2} /> },
    { id: 'nearby', label: t.tabNearby, icon: <Compass className="w-4 h-4" strokeWidth={2} /> },
    {
      id: 'alerts',
      label: t.tabAlerts,
      icon: <Bell className="w-4 h-4" strokeWidth={2} />,
      badge: alertsCount,
    },
  ];
  const [weatherStatus, setWeatherStatus] = useState<WeatherServiceStatus>(getWeatherStatus);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const prefsRef = useRef<HTMLDivElement>(null);
  const prefsTriggerRef = useRef<HTMLButtonElement>(null);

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
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPrefsOpen(false);
        prefsTriggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [prefsOpen]);

  const usingEsp32Live = telemetrySource === 'esp32' && esp32IsLive;

  const effectiveIsLive =
    isOnline &&
    (usingEsp32Live ||
      (userCoords && locationWeatherStatus
        ? locationWeatherStatus.isLive
        : weatherStatus.isLive));

  const effectiveUpdatedStr = usingEsp32Live
    ? esp32UpdatedTimeStr
    : userCoords && locationWeatherStatus?.updatedTimeStr
      ? locationWeatherStatus.updatedTimeStr
      : weatherStatus.lastUpdatedTimeStr || fallbackUpdatedTimeStr;

  const usingUserLocation = Boolean(userCoords);
  const showEnableAlertsBtn = Boolean(
    onEnableAlerts &&
      notificationPermission !== 'granted' &&
      notificationPermission !== 'unsupported'
  );

  return (
    <header className="sticky top-0 z-40 w-full bg-[#0B3B3C] text-white border-b border-white/10 shadow-xs pt-[env(safe-area-inset-top)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
      <div
        className={`${isAuthority ? 'max-w-6xl' : 'max-w-5xl'} mx-auto px-4 sm:px-8 py-2.5 space-y-2.5`}
      >
        {/* Primary Row: Brand + Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Brand Identity */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#D95D39] text-white shadow-xs"
              aria-hidden="true"
            >
              <Thermometer className="h-5 w-5" strokeWidth={2} />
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
                      ? 'bg-emerald-400/20 text-emerald-100 border-emerald-300/35'
                      : 'bg-amber-400/20 text-amber-100 border-amber-300/45'
                  }`}
                >
                  {effectiveIsLive ? (
                    <Wifi className="w-3 h-3 shrink-0" strokeWidth={2} aria-hidden="true" />
                  ) : (
                    <WifiOff className="w-3 h-3 shrink-0" strokeWidth={2} aria-hidden="true" />
                  )}
                  <span className="tabular-nums">
                    {effectiveIsLive
                      ? `${
                          usingEsp32Live
                            ? lang === 'ta'
                              ? 'ESP32 நேரலை'
                              : 'ESP32 Live'
                            : lang === 'ta'
                              ? 'நேரலை'
                              : 'Live'
                        }${effectiveUpdatedStr ? ` · ${effectiveUpdatedStr}` : ''}`
                      : lang === 'ta'
                        ? 'ஆஃப்லைன்'
                        : 'Offline'}
                  </span>
                </span>
                <p className="text-xs text-teal-100/80 hidden md:block truncate">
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

            {/* English / Tamil Toggle */}
            <div
              role="group"
              aria-label="Language selection"
              className="inline-flex items-center rounded-[10px] bg-white/10 p-0.5 border border-white/15"
            >
              <button
                type="button"
                onClick={() => setLang('en')}
                aria-pressed={lang === 'en'}
                className={`relative min-h-[44px] px-2.5 sm:px-3 rounded-[8px] text-xs sm:text-sm font-bold cursor-pointer ${
                  lang === 'en' ? 'text-[#0B3B3C]' : 'text-teal-100 hover:text-white'
                }`}
              >
                {lang === 'en' && (
                  <motion.span
                    layoutId="hg-lang-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 rounded-[8px] bg-white shadow-xs"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">EN</span>
              </button>
              <button
                type="button"
                onClick={() => setLang('ta')}
                aria-pressed={lang === 'ta'}
                className={`relative min-h-[44px] px-2.5 sm:px-3 rounded-[8px] text-xs sm:text-sm font-bold cursor-pointer ${
                  lang === 'ta' ? 'text-[#0B3B3C]' : 'text-teal-100 hover:text-white'
                }`}
              >
                {lang === 'ta' && (
                  <motion.span
                    layoutId="hg-lang-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 rounded-[8px] bg-white shadow-xs"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">தமிழ்</span>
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
                className={`min-h-[48px] min-w-[48px] rounded-[10px] border flex items-center justify-center transition cursor-pointer ${
                  showSettings
                    ? 'bg-[#D95D39] text-white border-[#F28F5E]'
                    : 'bg-white/10 hover:bg-white/15 border-white/15 text-teal-50'
                }`}
              >
                <Settings className="w-5 h-5" strokeWidth={1.75} />
              </button>
            )}

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
              title={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
              className="min-h-[48px] min-w-[48px] rounded-[10px] bg-white/10 hover:bg-white/15 border border-white/15 flex items-center justify-center text-teal-50 transition cursor-pointer"
            >
              {darkMode ? (
                <Sun className="w-5 h-5 text-amber-200" strokeWidth={1.75} />
              ) : (
                <Moon className="w-5 h-5 text-teal-100" strokeWidth={1.75} />
              )}
            </button>

            {/* Accessibility & Portal Popover Button */}
            <div ref={prefsRef} className="relative">
              <button
                ref={prefsTriggerRef}
                type="button"
                onClick={() => setPrefsOpen((v) => !v)}
                aria-expanded={prefsOpen}
                aria-haspopup="dialog"
                aria-label={lang === 'ta' ? 'காட்சி விருப்பங்கள்' : 'Display preferences & portal'}
                className="min-h-[48px] min-w-[48px] rounded-[10px] bg-white/10 hover:bg-white/15 border border-white/15 flex items-center justify-center text-teal-50 transition cursor-pointer"
              >
                <SlidersHorizontal className="w-5 h-5" strokeWidth={1.75} />
              </button>

              {prefsOpen && (
                <div className="hg-popover-enter absolute right-0 mt-2 w-[min(18rem,calc(100vw-1.5rem))] rounded-[14px] bg-[var(--hg-surface)] text-[var(--hg-text)] border border-[var(--hg-border-strong)] shadow-2xl p-4 space-y-3 z-50">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--hg-text-muted)]">
                    {lang === 'ta' ? 'காட்சி & அணுகல் அமைப்புகள்' : 'Display & Accessibility'}
                  </p>

                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => setHighContrast((prev) => !prev)}
                      aria-pressed={highContrast}
                      className={`w-full min-h-[48px] px-3.5 rounded-[10px] border text-sm font-bold flex items-center justify-between transition cursor-pointer ${
                        highContrast
                          ? 'bg-[var(--hg-action-bg)] text-[var(--hg-action-text)] border-[var(--hg-action-bg)]'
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
                      className={`w-full min-h-[48px] px-3.5 rounded-[10px] border text-sm font-bold flex items-center justify-between transition cursor-pointer ${
                        largeText
                          ? 'bg-[var(--hg-action-bg)] text-[var(--hg-action-text)] border-[var(--hg-action-bg)]'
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
                      className={`w-full min-h-[48px] px-3.5 rounded-[10px] text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
                        isAuthority
                          ? 'bg-[#B91C1C] text-white hover:bg-[#991B1B]'
                          : 'bg-[var(--hg-action-bg)] text-[var(--hg-action-text)] hover:bg-[var(--hg-action-hover)]'
                      }`}
                    >
                      {isAuthority ? (
                        <>
                          <HardHat className="w-4 h-4 text-amber-200" strokeWidth={1.75} />
                          <span>{t.switchWorker}</span>
                        </>
                      ) : (
                        <>
                          <ShieldAlert className="w-4 h-4" strokeWidth={1.75} />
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

        {/* Worker Context Bar: Single-Row Area Selector + Use My Location (+ Desktop Nav Tabs on lg+) */}
        {!isAuthority && (
          <div className="space-y-2">
            {(onSelectWorkerTab || onSelectTelemetrySource) && (
              <div
                className={`${
                  hideLocationBar ? 'hidden lg:flex' : 'flex'
                } flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10`}
              >
                {onSelectWorkerTab && (
                  <nav
                    aria-label={lang === 'ta' ? 'முதன்மை வழிசெலுத்தல்' : 'Primary navigation'}
                    className="hidden lg:flex items-center gap-1.5"
                  >
                    {desktopTabs.map((tab) => {
                      const isActive = !showSettings && activeWorkerTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => onSelectWorkerTab(tab.id)}
                          aria-current={isActive ? 'page' : undefined}
                          className={`relative min-h-[44px] px-4 rounded-[10px] text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                            isActive
                              ? 'text-[#0B3B3C]'
                              : 'text-teal-100/90 hover:text-white hover:bg-white/10'
                          }`}
                        >
                          {isActive && (
                            <motion.span
                              layoutId="hg-desktop-nav-pill"
                              transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                              className="absolute inset-0 rounded-[10px] bg-white shadow-xs"
                              aria-hidden="true"
                            />
                          )}
                          <span className="relative z-10 inline-flex items-center gap-2">
                            {tab.icon}
                            <span>{tab.label}</span>
                            {tab.badge && tab.badge > 0 ? (
                              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#B91C1C] px-1.5 text-[11px] font-extrabold text-white">
                                {tab.badge}
                              </span>
                            ) : null}
                          </span>
                        </button>
                      );
                    })}
                  </nav>
                )}

                {/* Compact ESP32 | Open-Meteo Telemetry Toggle + 1-tap Enable Alerts */}
                {!showSettings && onSelectTelemetrySource && (
                  <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2 w-full lg:w-auto ml-auto">
                    <div className="inline-flex items-center gap-2">
                      <div
                        role="group"
                        aria-label={lang === 'ta' ? 'தரவு மூலம்' : 'Telemetry source'}
                        className="inline-flex items-center rounded-[10px] bg-white/10 p-0.5 border border-white/15"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectTelemetrySource('esp32')}
                          aria-pressed={telemetrySource === 'esp32'}
                          className={`min-h-[34px] px-2.5 rounded-[8px] text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                            telemetrySource === 'esp32'
                              ? 'bg-white text-[#0B3B3C] shadow-xs'
                              : 'text-teal-100 hover:text-white'
                          }`}
                        >
                          <span
                            className={`h-2 w-2 rounded-full shrink-0 ${
                              esp32IsLive
                                ? telemetrySource === 'esp32'
                                  ? 'bg-[#15803D]'
                                  : 'bg-emerald-400'
                                : telemetrySource === 'esp32'
                                  ? 'bg-amber-600'
                                  : 'bg-amber-300/80'
                            }`}
                            aria-hidden="true"
                          />
                          <span>ESP32</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectTelemetrySource('open-meteo')}
                          aria-pressed={telemetrySource === 'open-meteo'}
                          className={`min-h-[34px] px-2.5 rounded-[8px] text-xs font-bold inline-flex items-center transition cursor-pointer whitespace-nowrap ${
                            telemetrySource === 'open-meteo'
                              ? 'bg-white text-[#0B3B3C] shadow-xs'
                              : 'text-teal-100 hover:text-white'
                          }`}
                        >
                          <span>Open-Meteo</span>
                        </button>
                      </div>

                      {telemetrySource === 'esp32' && !esp32IsLive && (
                        <span className="text-[11px] font-semibold text-amber-200/95 whitespace-nowrap">
                          {lang === 'ta' ? 'ஆஃப்லைன் · Open-Meteo' : 'Offline · Open-Meteo'}
                        </span>
                      )}
                    </div>

                    {showEnableAlertsBtn && (
                      <button
                        type="button"
                        onClick={onEnableAlerts}
                        title={
                          notificationPermission === 'denied'
                            ? lang === 'ta'
                              ? 'உலாவி அமைப்புகளில் அறிவிப்புகளை அனுமதிக்கவும்'
                              : 'Enable notifications in browser settings'
                            : lang === 'ta'
                              ? 'வெப்ப உயர்வு அறிவிப்புகளை இயக்கு'
                              : 'Enable heat-rise push notifications'
                        }
                        className={`min-h-[36px] px-2.5 rounded-[9px] text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                          notificationPermission === 'denied'
                            ? 'bg-white/10 text-amber-200 border border-amber-300/35 hover:bg-white/15'
                            : 'bg-[#D95D39] hover:bg-[#B84726] text-white shadow-xs'
                        }`}
                      >
                        <BellRing className="w-3.5 h-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                        <span>
                          {notificationPermission === 'denied'
                            ? lang === 'ta'
                              ? 'அறிவிப்பு முடக்கம்'
                              : 'Alerts Blocked'
                            : lang === 'ta'
                              ? 'அறிவிப்பு இயக்கு'
                              : 'Enable Alerts'}
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {!hideLocationBar && zones.length > 0 && onSelectZone && onAutoDetectLocation && (
              <div className="flex flex-row items-center gap-2.5 pt-2 border-t border-white/10">
                <div className="flex-1 min-w-0 flex items-center gap-2 min-h-[46px] px-3 rounded-[10px] bg-white/10 border border-white/15">
                  <MapPin
                    className={`w-4 h-4 shrink-0 ${usingUserLocation ? 'text-sky-200' : 'text-[#F7A57B]'}`}
                    strokeWidth={1.85}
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
                    className="w-full min-h-[44px] bg-transparent text-sm sm:text-base font-bold text-white focus:outline-none cursor-pointer truncate"
                  >
                    {usingUserLocation && (
                      <option value="__gps__" className="bg-[#0B3B3C] text-white">
                        {lang === 'ta' ? 'உங்கள் இருப்பிடம் (GPS)' : 'Your location (GPS)'}
                      </option>
                    )}
                    {zones.map((z) => (
                      <option key={z.id} value={z.id} className="bg-[#0B3B3C] text-white">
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
                  title={lang === 'ta' ? 'என் இருப்பிடத்தைப் பயன்படுத்து' : 'Use my location'}
                  className="min-h-[46px] min-w-[48px] px-3 sm:px-4 rounded-[10px] bg-[#F4F7F6] text-[#0B3B3C] hover:bg-white text-sm font-extrabold inline-flex items-center justify-center gap-2 transition active:scale-[0.99] cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <LocateFixed
                    className={`w-4 h-4 shrink-0 text-[#D95D39] ${isLocating ? 'animate-spin' : ''}`}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  <span className="hidden min-[420px]:inline">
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
        )}
      </div>
    </header>
  );
};
