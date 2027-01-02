import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  CheckCircle2,
  ChevronDown,
  Clock,
  Coffee,
  Droplets,
  LocateFixed,
  MapPin,
  Navigation,
  Radio,
  RefreshCw,
  Route,
  ShieldCheck,
  Thermometer,
  TreeDeciduous,
  TrendingUp,
  WifiOff,
} from 'lucide-react';
import { HourlyForecast, Language, ReliefPoint, ZoneDetail } from '../../types';
import { TRANSLATIONS } from '../../utils/translations';
import {
  formatClockTime,
  formatHour12,
  getHeatAdvice,
  predictStreetLevelHeatIndex,
} from '../../utils/heatIndex';
import { LiveSensorData } from '../../hooks/useLiveSensor';
import { getRiskToken } from '../../theme/tokens';
import { Card, HourlyCard, RiskBadge } from '../ui';
import { RollingNumber } from '../ui/RollingNumber';
import { ForecastUncertaintyPanel } from './ForecastUncertaintyPanel';
import { SolarAlmanacArc } from './SolarAlmanacArc';
import {
  fetchLiveWeatherData,
  getChennaiCurrentHour,
  getWeatherStatus,
  subscribeWeatherStatus,
  WeatherServiceStatus,
} from '../../services/weather';
import { calculateDistanceKmExact, PointWeatherReading } from '../../services/location';

interface Props {
  zones: ZoneDetail[];
  selectedZoneId: string;
  onSelectZone: (id: string) => void;
  lang: Language;
  setLang: (l: Language) => void;
  onAutoDetectLocation: () => void;
  isLocating: boolean;
  userCoords: { lat: number; lng: number } | null;
  locationWeather: PointWeatherReading | null;
  locationWeatherStatus: {
    isLive: boolean;
    updatedTimeStr: string;
    error: string | null;
  } | null;
  locationMessage: { type: 'error' | 'info'; text: string } | null;
  onRefreshLocationWeather: () => Promise<void>;
  onNavigateTab: (tab: 'map' | 'coolroute' | 'nearby' | 'alerts') => void;
  reliefPoints?: ReliefPoint[];
  todayBreakCount?: number;
  liveSensor?: LiveSensorData;
  preferEsp32?: boolean;
  onTogglePreferEsp32?: () => void;
  tempAlertsActive?: boolean;
  tempAlertsPermission?: NotificationPermission | 'unsupported';
  onEnableTempAlerts?: () => Promise<void> | void;
  onToggleTempAlerts?: () => void;
}

function getChennaiMinutesPastHour(): number {
  try {
    const minStr = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      minute: 'numeric',
    }).format(new Date());
    const parsed = parseInt(minStr, 10);
    return Number.isNaN(parsed) ? 0 : parsed;
  } catch {
    return new Date().getMinutes();
  }
}

function buildCountdownChip(
  hourly: HourlyForecast[],
  currentHourNum: number,
  currentRisk: HourlyForecast['risk'],
  lang: Language
): { text: string; tone: 'danger' | 'warn' | 'safe' } | null {
  if (!hourly.length) return null;

  const minsNow = getChennaiMinutesPastHour();
  const futureHours = hourly.filter((h) => h.hour_num > currentHourNum);

  if (currentRisk === 'extreme' || currentRisk === 'high') {
    const safeHour = futureHours.find((h) => h.risk === 'low' || h.risk === 'moderate');
    if (safeHour) {
      const safeLabel = formatHour12(safeHour.hour_num);
      return {
        tone: currentRisk === 'extreme' ? 'danger' : 'warn',
        text:
          lang === 'ta'
            ? `${safeLabel} மணிக்கு மீண்டும் பாதுகாப்பாகும்`
            : `Safe again at ${safeLabel}`,
      };
    }
    return {
      tone: 'danger',
      text:
        lang === 'ta'
          ? 'மாலை 6 PM வரை அதிக வெப்ப எச்சரிக்கை'
          : 'Elevated heat persists until evening',
    };
  }

  const nextExtreme = futureHours.find((h) => h.risk === 'extreme');
  if (nextExtreme) {
    const totalMins = Math.max(15, (nextExtreme.hour_num - currentHourNum) * 60 - minsNow);
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    const dur = hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
    const nextLabel = formatHour12(nextExtreme.hour_num);
    return {
      tone: 'danger',
      text:
        lang === 'ta'
          ? `தீவிர வெப்பம் ${dur}-இல் தொடங்கும் (${nextLabel})`
          : `Extreme heat starts in ${dur} (${nextLabel})`,
    };
  }

  const nextHigh = futureHours.find((h) => h.risk === 'high');
  if (nextHigh) {
    const totalMins = Math.max(15, (nextHigh.hour_num - currentHourNum) * 60 - minsNow);
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    const dur = hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
    const nextLabel = formatHour12(nextHigh.hour_num);
    return {
      tone: 'warn',
      text:
        lang === 'ta'
          ? `அதிக வெப்பம் ${dur}-இல் தொடங்கும் (${nextLabel})`
          : `High heat starts in ${dur} (${nextLabel})`,
    };
  }

  return {
    tone: 'safe',
    text:
      lang === 'ta'
        ? 'இன்று தீவிர வெப்ப அலை எதிர்பார்க்கப்படவில்லை'
        : 'No extreme heat expected for the rest of today',
  };
}

function summarizeHourWindow(hours: string[], fallback: string): string {
  if (!hours.length) return fallback;
  if (hours.length === 1) return formatClockTime(hours[0]);
  return `${formatClockTime(hours[0])} – ${formatClockTime(hours[hours.length - 1])}`;
}

export const WorkerHome: React.FC<Props> = ({
  zones,
  selectedZoneId,
  lang,
  userCoords,
  locationWeather,
  locationWeatherStatus,
  locationMessage,
  onRefreshLocationWeather,
  onNavigateTab,
  reliefPoints = [],
  todayBreakCount = 0,
  liveSensor,
  preferEsp32 = true,
  onTogglePreferEsp32,
  tempAlertsActive = false,
  tempAlertsPermission = 'default',
  onEnableTempAlerts,
  onToggleTempAlerts,
}) => {
  const t = TRANSLATIONS[lang];
  const [selectedHour, setSelectedHour] = useState<number | null>(null);
  const [weatherStatus, setWeatherStatus] = useState<WeatherServiceStatus>(getWeatherStatus);
  const [isRetrying, setIsRetrying] = useState<boolean>(false);
  const [showExtendedForecast, setShowExtendedForecast] = useState<boolean>(false);
  const [showMoreGuidance, setShowMoreGuidance] = useState<boolean>(false);

  React.useEffect(() => {
    return subscribeWeatherStatus(setWeatherStatus);
  }, []);

  React.useEffect(() => {
    setSelectedHour(null);
  }, [selectedZoneId, userCoords]);

  const usingUserLocation = Boolean(userCoords && locationWeather);

  const handleRetryWeather = async () => {
    if (isRetrying) return;
    setIsRetrying(true);
    try {
      if (usingUserLocation) {
        await onRefreshLocationWeather();
      } else {
        await fetchLiveWeatherData(true);
      }
    } catch {
      // Error handled in weather/location service
    } finally {
      setIsRetrying(false);
    }
  };

  const currentZone = zones.find((z) => z.id === selectedZoneId) || zones[0];

  const baseLat = userCoords ? userCoords.lat : currentZone?.lat ?? 13.06;
  const baseLng = userCoords ? userCoords.lng : currentZone?.lng ?? 80.22;

  const nearestWaterPoint = useMemo(() => {
    const waterPoints = reliefPoints.filter((rp) => rp.type === 'water');
    if (!waterPoints.length) return null;
    let closest = waterPoints[0];
    let minDist = calculateDistanceKmExact(baseLat, baseLng, closest.lat, closest.lng);
    for (let i = 1; i < waterPoints.length; i++) {
      const d = calculateDistanceKmExact(baseLat, baseLng, waterPoints[i].lat, waterPoints[i].lng);
      if (d < minDist) {
        minDist = d;
        closest = waterPoints[i];
      }
    }
    return { point: closest, distanceKm: Math.round(minDist * 10) / 10 };
  }, [reliefPoints, baseLat, baseLng]);

  const activeHourlyReadings: HourlyForecast[] = useMemo(() => {
    if (usingUserLocation && locationWeather) {
      return locationWeather.hourly
        .filter((h) => h.hour_num >= 6 && h.hour_num <= 22)
        .map((h) => ({
          hour: h.hour,
          hour_num: h.hour_num,
          temp: h.temp,
          humidity: h.humidity,
          heat_index: h.heat_index,
          predicted_heat_index: h.heat_index,
          risk: h.risk,
          is_safer: h.risk === 'low',
          is_avoid:
            h.risk === 'extreme' || (h.risk === 'high' && h.hour_num >= 11 && h.hour_num <= 16),
        }));
    }
    return currentZone?.hourly_readings || [];
  }, [usingUserLocation, locationWeather, currentZone]);

  const activeSaferHours = useMemo(() => {
    if (usingUserLocation) {
      return activeHourlyReadings.filter((h) => h.is_safer).map((h) => h.hour);
    }
    return currentZone?.safer_hours || [];
  }, [usingUserLocation, activeHourlyReadings, currentZone]);

  const activeAvoidHours = useMemo(() => {
    if (usingUserLocation) {
      return activeHourlyReadings.filter((h) => h.is_avoid).map((h) => h.hour);
    }
    return currentZone?.avoid_hours || [];
  }, [usingUserLocation, activeHourlyReadings, currentZone]);

  const hasLiveEsp32 = Boolean(
    liveSensor?.isLive &&
      liveSensor.temperature !== null &&
      liveSensor.humidity !== null &&
      liveSensor.heatIndex !== null &&
      liveSensor.riskLevel !== null
  );
  const isUsingLiveEsp32 = Boolean(hasLiveEsp32 && preferEsp32 && selectedHour === null);

  const currentHourNum = getChennaiCurrentHour();
  const liveRisk =
    hasLiveEsp32 && preferEsp32 && liveSensor?.riskLevel
      ? liveSensor.riskLevel
      : usingUserLocation && locationWeather
        ? locationWeather.risk
        : currentZone?.current_reading?.risk || 'low';

  const countdown = useMemo(
    () => buildCountdownChip(activeHourlyReadings, currentHourNum, liveRisk, lang),
    [activeHourlyReadings, currentHourNum, liveRisk, lang]
  );

  if (!currentZone) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-10 pb-32">
        <Card className="text-center space-y-4 border-amber-300 dark:border-amber-700/70">
          <AlertTriangle className="w-8 h-8 text-amber-600 dark:text-amber-400 mx-auto" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="text-lg font-extrabold text-[var(--hg-text)]">
              {lang === 'ta' ? 'பகுதித் தகவல்கள் கிடைக்கவில்லை' : 'No Heat Readings Available'}
            </h2>
            <p className="text-sm text-[var(--hg-text-secondary)]">
              {lang === 'ta'
                ? 'நேரடி வானிலைத் தகவல்களைப் பெற மீண்டும் முயற்சிக்கவும்.'
                : 'Live heat zone readings could not be loaded right now.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleRetryWeather}
            className="min-h-[48px] px-5 rounded-[10px] bg-[var(--hg-action-bg)] hover:bg-[var(--hg-action-hover)] text-[var(--hg-action-text)] text-sm font-extrabold inline-flex items-center gap-2 transition cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isRetrying ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{lang === 'ta' ? 'மீண்டும் முயற்சி' : 'Retry'}</span>
          </button>
        </Card>
      </div>
    );
  }

  const reading =
    usingUserLocation && locationWeather
      ? {
          ...currentZone.current_reading,
          temp: locationWeather.temp,
          humidity: locationWeather.humidity,
          heat_index: locationWeather.heat_index,
          predicted_heat_index: locationWeather.heat_index,
          risk: locationWeather.risk,
          time: locationWeather.time,
          source: 'api' as const,
        }
      : currentZone.current_reading;

  const effectiveWeatherError =
    usingUserLocation && locationWeatherStatus
      ? locationWeatherStatus.error
      : weatherStatus.error;

  const activeTimelineItem =
    selectedHour !== null
      ? activeHourlyReadings.find((h) => h.hour_num === selectedHour) || null
      : null;

  const openMeteoHI = Number.isFinite(reading.heat_index) ? reading.heat_index : 0;
  const openMeteoTemp = Number.isFinite(reading.temp) ? reading.temp : 0;
  const openMeteoHum = Number.isFinite(reading.humidity) ? reading.humidity : 0;

  const displayHI = activeTimelineItem
    ? Number.isFinite(activeTimelineItem.heat_index)
      ? activeTimelineItem.heat_index
      : openMeteoHI
    : isUsingLiveEsp32
      ? liveSensor!.heatIndex!
      : openMeteoHI;
  const displayTemp = activeTimelineItem
    ? Number.isFinite(activeTimelineItem.temp)
      ? activeTimelineItem.temp
      : openMeteoTemp
    : isUsingLiveEsp32
      ? liveSensor!.temperature!
      : openMeteoTemp;
  const displayHum = activeTimelineItem
    ? Number.isFinite(activeTimelineItem.humidity)
      ? activeTimelineItem.humidity
      : openMeteoHum
    : isUsingLiveEsp32
      ? liveSensor!.humidity!
      : openMeteoHum;
  const rawPredHI = activeTimelineItem
    ? activeTimelineItem.predicted_heat_index
    : isUsingLiveEsp32
      ? predictStreetLevelHeatIndex(
          displayHI,
          currentHourNum,
          currentZone.tree_cover_pct,
          currentZone.built_up_pct
        )
      : reading.predicted_heat_index ?? activeHourlyReadings[0]?.predicted_heat_index;
  const displayPredHI =
    typeof rawPredHI === 'number' && Number.isFinite(rawPredHI) ? rawPredHI : displayHI;
  const displayRisk = activeTimelineItem
    ? activeTimelineItem.risk
    : isUsingLiveEsp32
      ? liveSensor!.riskLevel!
      : reading.risk;

  const esp32DeltaC =
    isUsingLiveEsp32 && Number.isFinite(reading.heat_index)
      ? Math.round((liveSensor!.heatIndex! - reading.heat_index) * 10) / 10
      : null;

  const esp32ComparisonNote =
    esp32DeltaC === null
      ? null
      : esp32DeltaC > 0.1
        ? lang === 'ta'
          ? `Open-Meteo விட +${esp32DeltaC.toFixed(1)}°C அதிகம்`
          : `+${esp32DeltaC.toFixed(1)}°C hotter than Open-Meteo`
        : esp32DeltaC < -0.1
          ? lang === 'ta'
            ? `Open-Meteo விட ${Math.abs(esp32DeltaC).toFixed(1)}°C குறைவு`
            : `${Math.abs(esp32DeltaC).toFixed(1)}°C cooler than Open-Meteo`
          : lang === 'ta'
            ? 'Open-Meteo அளவிற்குச் சமம்'
            : 'Matches Open-Meteo baseline';

  const liveUpdatedStr = liveSensor?.updatedAt
    ? liveSensor.updatedAt.toLocaleTimeString([], {
        hour: 'numeric',
        minute: '2-digit',
      })
    : null;

  const heroToken = getRiskToken(displayRisk);
  const advice = getHeatAdvice(displayRisk, displayHI, lang);

  const locationTitle = usingUserLocation
    ? lang === 'ta'
      ? 'உங்கள் இருப்பிடம்'
      : 'Your location'
    : lang === 'ta'
      ? currentZone.name_ta
      : currentZone.name;

  const safeWindowSummary = summarizeHourWindow(
    activeSaferHours,
    lang === 'ta' ? '6 AM – 8:30 AM' : 'Before 9 AM'
  );

  const isUrgentHeat = displayRisk === 'high' || displayRisk === 'extreme';
  const primaryAdviceActions = advice.actions.slice(0, 2);
  const extraAdviceActions = advice.actions.slice(2);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-5 sm:py-8 pb-[calc(7.5rem+env(safe-area-inset-bottom))] lg:pb-12 space-y-7 sm:space-y-9">
      {/* Location Fallback Notice (if GPS denied/unavailable) */}
      {locationMessage && (
        <div
          role="status"
          className="rounded-[12px] px-4 py-3 bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700/70 text-sm font-semibold text-amber-950 dark:text-amber-100 flex items-start gap-3"
        >
          <AlertTriangle
            className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span className="break-words min-w-0">{locationMessage.text}</span>
        </div>
      )}

      {/* 1. UNIFIED THERMAL DECISION SHEET + INTEGRATED FIELD ACTION BAR */}
      <section
        aria-label={lang === 'ta' ? 'தற்போதைய வெப்ப நிலை' : 'Current heat conditions'}
        className="hg-card overflow-hidden"
      >
        {/* Top Risk Band: Risk Verdict + Actionable Countdown + Refresh (no duplicate location/Live clutter) */}
        <div
          className={`px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2.5 transition-colors duration-200 ${heroToken.heroBandClass}`}
        >
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <RiskBadge risk={displayRisk} lang={lang} onDarkHero />

            {activeTimelineItem ? (
              <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-white/95 tabular-nums">
                <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                <span>
                  {lang === 'ta'
                    ? `${formatHour12(activeTimelineItem.hour_num)} முன்னறிவிப்பு`
                    : `Previewing ${formatHour12(activeTimelineItem.hour_num)}`}
                </span>
              </span>
            ) : countdown ? (
              <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-white/95 min-w-0">
                <Clock className="w-3.5 h-3.5 shrink-0 text-white/85" strokeWidth={2} aria-hidden="true" />
                <span className="break-words">{countdown.text}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-white/95 min-w-0">
                <MapPin className="w-3.5 h-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                <span className="truncate">{locationTitle}</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {reading.source === 'sensor' && (
              <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold text-white">
                <Radio className="w-3 h-3" strokeWidth={2} aria-hidden="true" />
                <span>{t.sourceSensor}</span>
              </span>
            )}

            {usingUserLocation && userCoords && (
              <span className="hidden lg:inline-flex items-center gap-1 rounded-full bg-black/20 px-2.5 py-1 text-[11px] font-bold text-white/90 tabular-nums">
                <LocateFixed className="w-3 h-3" strokeWidth={2} aria-hidden="true" />
                {userCoords.lat.toFixed(3)}, {userCoords.lng.toFixed(3)}
              </span>
            )}

            {activeTimelineItem && (
              <button
                type="button"
                onClick={() => setSelectedHour(null)}
                className="min-h-[40px] px-3 rounded-[8px] bg-white/20 hover:bg-white/30 text-white text-xs font-extrabold transition cursor-pointer"
              >
                {lang === 'ta' ? 'இப்போது' : 'Back to Now'}
              </button>
            )}

            <button
              type="button"
              onClick={handleRetryWeather}
              disabled={isRetrying || weatherStatus.loading}
              aria-label={t.retryWeather}
              className="min-h-[40px] px-3 rounded-[8px] bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRetrying || weatherStatus.loading ? 'animate-spin' : ''}`}
                strokeWidth={2}
                aria-hidden="true"
              />
              <span>{lang === 'ta' ? 'புதுப்பி' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {/* Hero Sheet Body on Sunlit Limestone Surface */}
        <div className="p-4 sm:p-6 space-y-4">
          {/* Weather Refreshing / Error Notices */}
          {(weatherStatus.loading || isRetrying) && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center gap-2 px-3.5 py-2.5 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-sm font-semibold text-[var(--hg-text)]"
            >
              <RefreshCw className="w-4 h-4 animate-spin shrink-0 text-[var(--hg-link)]" aria-hidden="true" />
              <span className="break-words">{t.weatherConnecting}</span>
            </div>
          )}

          {effectiveWeatherError && !weatherStatus.loading && !isRetrying && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-[10px] bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700/70 text-sm text-amber-950 dark:text-amber-100"
            >
              <span className="inline-flex items-center gap-2 min-w-0 flex-1">
                <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="break-words">{effectiveWeatherError}</span>
              </span>
              <button
                type="button"
                onClick={handleRetryWeather}
                disabled={isRetrying}
                className="min-h-[44px] px-3.5 rounded-[8px] bg-[var(--hg-action-bg)] text-[var(--hg-action-text)] text-xs font-extrabold cursor-pointer disabled:opacity-60 shrink-0"
              >
                {lang === 'ta' ? 'மீண்டும் முயற்சி' : 'Retry'}
              </button>
            </div>
          )}

          {/* Hybrid Telemetry Source Status & Priority Toggle (ESP32 Firestore <-> Open-Meteo) */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              {isUsingLiveEsp32 ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 dark:border-emerald-700/80 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1 text-xs font-extrabold text-emerald-900 dark:text-emerald-200">
                  <span
                    className="h-2 w-2 rounded-full bg-[#15803D] dark:bg-emerald-400 animate-pulse shrink-0"
                    aria-hidden="true"
                  />
                  <span>{lang === 'ta' ? 'நேரடி: ESP32 சென்சார்' : 'Live: ESP32 Sensor'}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-300 dark:border-sky-700/80 bg-sky-50 dark:bg-sky-950/60 px-2.5 py-1 text-xs font-extrabold text-sky-900 dark:text-sky-200">
                  <span
                    className="h-2 w-2 rounded-full bg-[#0369A1] dark:bg-sky-400 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{lang === 'ta' ? 'நேரடி: Open-Meteo' : 'Live: Open-Meteo'}</span>
                </span>
              )}

              {esp32ComparisonNote && (
                <span className="text-xs font-semibold text-[var(--hg-text-secondary)] tabular-nums">
                  {esp32ComparisonNote}
                </span>
              )}

              {isUsingLiveEsp32 && liveUpdatedStr && (
                <span className="text-[11px] font-semibold text-[var(--hg-text-muted)] tabular-nums">
                  · {liveUpdatedStr}
                </span>
              )}
            </div>

            {hasLiveEsp32 && onTogglePreferEsp32 && selectedHour === null && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {tempAlertsPermission !== 'unsupported' &&
                  (tempAlertsPermission === 'granted' ? (
                    <button
                      type="button"
                      onClick={onToggleTempAlerts}
                      aria-pressed={tempAlertsActive}
                      className={`min-h-[34px] px-2.5 rounded-full border text-[11px] font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
                        tempAlertsActive
                          ? 'border-emerald-300 dark:border-emerald-700/80 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200'
                          : 'border-[var(--hg-border)] bg-[var(--hg-surface-muted)] text-[var(--hg-text-secondary)]'
                      }`}
                    >
                      {tempAlertsActive ? (
                        <Bell className="w-3.5 h-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                      ) : (
                        <BellOff className="w-3.5 h-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                      )}
                      <span>
                        {tempAlertsActive
                          ? lang === 'ta'
                            ? 'அறிவிப்பு ON'
                            : 'Temp Alerts ON'
                          : lang === 'ta'
                            ? 'அறிவிப்பு OFF'
                            : 'Alerts Paused'}
                      </span>
                    </button>
                  ) : tempAlertsPermission === 'default' && onEnableTempAlerts ? (
                    <button
                      type="button"
                      onClick={onEnableTempAlerts}
                      className="min-h-[34px] px-2.5 rounded-full border border-amber-300 dark:border-amber-700/80 bg-amber-50 dark:bg-amber-950/50 text-amber-950 dark:text-amber-200 text-[11px] font-extrabold inline-flex items-center gap-1.5 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition cursor-pointer"
                    >
                      <Bell className="w-3.5 h-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                      <span>{lang === 'ta' ? 'வெப்ப அறிவிப்பை இயக்கு' : 'Enable Temp Alerts'}</span>
                    </button>
                  ) : null)}

                <div
                  role="group"
                  aria-label={lang === 'ta' ? 'தரவு மூலத்தை மாற்றுக' : 'Switch live data source'}
                  className="inline-flex items-center rounded-full border border-[var(--hg-border)] bg-[var(--hg-surface-muted)] p-0.5 shrink-0"
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (!preferEsp32) onTogglePreferEsp32();
                    }}
                    aria-pressed={preferEsp32}
                    className={`min-h-[32px] px-2.5 rounded-full text-[11px] font-extrabold transition cursor-pointer ${
                      preferEsp32
                        ? 'bg-[#15803D] text-white shadow-xs'
                        : 'text-[var(--hg-text-secondary)] hover:text-[var(--hg-text)]'
                    }`}
                  >
                    ESP32
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (preferEsp32) onTogglePreferEsp32();
                    }}
                    aria-pressed={!preferEsp32}
                    className={`min-h-[32px] px-2.5 rounded-full text-[11px] font-extrabold transition cursor-pointer ${
                      !preferEsp32
                        ? 'bg-[#0369A1] text-white shadow-xs'
                        : 'text-[var(--hg-text-secondary)] hover:text-[var(--hg-text)]'
                    }`}
                  >
                    Open-Meteo
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Asymmetric Daylight Readout (Left) + Signature Sun-Arc (Right) */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 sm:gap-6 items-stretch">
            {/* Left: Rolling Feels-Like Numeral + Inline Specs + Plain-Language Verdict */}
            <div className="md:col-span-5 flex flex-col justify-between gap-4 min-w-0">
              <div className="space-y-3">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--hg-text-muted)] block">
                      {t.feelsLike}
                    </span>
                    <div className="flex items-baseline gap-1.5 mt-0.5">
                      <RollingNumber
                        value={displayHI}
                        decimals={1}
                        className="hg-hero-numeral font-extrabold text-[var(--hg-text)]"
                      />
                      <span className={`text-3xl sm:text-4xl font-extrabold ${heroToken.heroAccentText}`}>
                        °C
                      </span>
                    </div>
                  </div>

                  {/* Compact Safe Window Readout Inline */}
                  <div className="text-left sm:text-right pb-1">
                    <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-[#15803D] dark:text-emerald-400">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                      <span>{lang === 'ta' ? 'பாதுகாப்பான நேரம்' : 'Safe window'}</span>
                    </span>
                    <p className="text-sm sm:text-base font-extrabold text-[var(--hg-text)] tabular-nums">
                      {safeWindowSummary}
                    </p>
                  </div>
                </div>

                {/* Clean Inline Atmospheric Specs (Baseline-Aligned & Tamil-Safe) */}
                <div className="grid grid-cols-3 gap-3 py-3 border-y border-[var(--hg-border)] tabular-nums">
                  <div className="min-w-0 overflow-hidden">
                    <span className="flex w-full min-w-0 min-h-[18px] items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-[var(--hg-text-muted)]">
                      <Thermometer className="w-3.5 h-3.5 text-[#D95D39] shrink-0" aria-hidden="true" />
                      <span className="truncate min-w-0">{t.actualTemp}</span>
                    </span>
                    <p className="text-base sm:text-lg font-extrabold text-[var(--hg-text)] mt-0.5 leading-snug">
                      <RollingNumber value={displayTemp} decimals={1} />°C
                    </p>
                  </div>

                  <div className="min-w-0 overflow-hidden">
                    <span className="flex w-full min-w-0 min-h-[18px] items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-[var(--hg-text-muted)]">
                      <Droplets className="w-3.5 h-3.5 text-[#0369A1] dark:text-sky-400 shrink-0" aria-hidden="true" />
                      <span className="truncate min-w-0">{t.humidity}</span>
                    </span>
                    <p className="text-base sm:text-lg font-extrabold text-[var(--hg-text)] mt-0.5 leading-snug">
                      <RollingNumber value={displayHum} decimals={0} />%
                    </p>
                  </div>

                  <div className="min-w-0 overflow-hidden">
                    <span className="flex w-full min-w-0 min-h-[18px] items-center text-[11px] font-bold uppercase tracking-wide text-[var(--hg-text-muted)]">
                      <span className="truncate min-w-0">
                        {lang === 'ta' ? 'தெருநிலை' : 'Street Est.'}
                      </span>
                    </span>
                    <p className="text-base sm:text-lg font-extrabold text-[var(--hg-text)] mt-0.5 leading-snug">
                      <RollingNumber value={displayPredHI} decimals={1} />°C
                    </p>
                  </div>
                </div>
              </div>

              {/* Plain-language Action Guidance */}
              <p className="text-base font-semibold text-[var(--hg-text)] leading-relaxed">
                {advice.advice}
              </p>
            </div>

            {/* Right: Signature Interactive 06:00–22:00 Sun-Arc & Heat Curve */}
            <div className="md:col-span-7 min-w-0 flex flex-col justify-center">
              <SolarAlmanacArc
                hourly={activeHourlyReadings}
                currentHourNum={currentHourNum}
                selectedHour={selectedHour}
                onSelectHour={setSelectedHour}
                lang={lang}
              />
            </div>
          </div>
        </div>

        {/* Attached Calm Action Footer: One Primary Next Action + Quiet Secondary Shortcuts */}
        <div
          aria-label={lang === 'ta' ? 'உடனடி கள நடவடிக்கைகள்' : 'Immediate field actions'}
          className="px-4 sm:px-6 py-4 bg-[var(--hg-surface-muted)]/75 border-t border-[var(--hg-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3.5"
        >
          {/* Single Clear Primary Next Action (adapts to heat urgency) */}
          {isUrgentHeat ? (
            <button
              type="button"
              onClick={() => onNavigateTab('alerts')}
              className="w-full sm:w-auto sm:min-w-[270px] min-h-[52px] px-5 py-2.5 rounded-[10px] bg-[#D95D39] hover:bg-[#B84726] text-white flex items-center justify-between gap-4 transition active:scale-[0.99] cursor-pointer shadow-xs"
            >
              <span className="inline-flex items-center gap-2.5 min-w-0">
                <Coffee className="w-4 h-4 shrink-0 text-white" strokeWidth={2.2} aria-hidden="true" />
                <span className="text-sm font-extrabold text-left leading-tight">
                  {lang === 'ta' ? '15 நிமிட நிழல் ஓய்வு எடுக்கவும்' : 'Take a 15-Min Shade Break'}
                </span>
              </span>
              <span className="px-2.5 py-1 rounded-full bg-black/20 text-xs font-extrabold text-white tabular-nums whitespace-nowrap shrink-0">
                {todayBreakCount} {lang === 'ta' ? 'இன்று' : 'today'}
              </span>
            </button>
          ) : nearestWaterPoint ? (
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${nearestWaterPoint.point.lat},${nearestWaterPoint.point.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto sm:max-w-[380px] min-h-[52px] px-4 py-2.5 rounded-[10px] bg-[#D95D39] hover:bg-[#B84726] text-white flex items-center justify-between gap-3 transition active:scale-[0.99] shadow-xs"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Navigation className="w-4 h-4 text-white shrink-0" strokeWidth={2.2} aria-hidden="true" />
                <div className="min-w-0">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-white/85 block leading-none">
                    {lang === 'ta' ? 'அருகிலுள்ள குடிநீர் வழி' : 'Nearest water · Directions'}
                  </span>
                  <span className="text-sm font-extrabold text-white block truncate mt-0.5">
                    {lang === 'ta' ? nearestWaterPoint.point.name_ta : nearestWaterPoint.point.name}
                  </span>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-black/20 text-xs font-extrabold text-white tabular-nums whitespace-nowrap shrink-0">
                {nearestWaterPoint.distanceKm} km →
              </span>
            </a>
          ) : (
            <button
              type="button"
              onClick={() => onNavigateTab('nearby')}
              className="w-full sm:w-auto min-h-[52px] px-5 py-2.5 rounded-[10px] bg-[#D95D39] hover:bg-[#B84726] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 transition active:scale-[0.99] cursor-pointer shadow-xs"
            >
              <MapPin className="w-4 h-4 shrink-0" strokeWidth={2.2} aria-hidden="true" />
              <span>
                {t.tabNearby} ({currentZone.relief_points_count})
              </span>
            </button>
          )}

          {/* Quiet Secondary Links (never competing with the primary CTA) */}
          <div className="flex flex-wrap items-center gap-2">
            {isUrgentHeat && nearestWaterPoint ? (
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${nearestWaterPoint.point.lat},${nearestWaterPoint.point.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-3.5 rounded-[10px] bg-[var(--hg-surface)] hover:bg-[var(--hg-border)] text-[var(--hg-text)] border border-[var(--hg-border)] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition"
              >
                <Navigation className="w-3.5 h-3.5 text-[var(--hg-link)] shrink-0" strokeWidth={2} aria-hidden="true" />
                <span className="tabular-nums">
                  {lang === 'ta' ? `குடிநீர் (${nearestWaterPoint.distanceKm} km)` : `Water (${nearestWaterPoint.distanceKm} km)`}
                </span>
              </a>
            ) : (
              <button
                type="button"
                onClick={() => onNavigateTab('alerts')}
                className="min-h-[44px] px-3.5 rounded-[10px] bg-[var(--hg-surface)] hover:bg-[var(--hg-border)] text-[var(--hg-text)] border border-[var(--hg-border)] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <Coffee className="w-3.5 h-3.5 text-[#D95D39] dark:text-[#F28F5E] shrink-0" strokeWidth={2} aria-hidden="true" />
                <span className="tabular-nums">
                  {lang === 'ta' ? `ஓய்வு (${todayBreakCount})` : `Log Break (${todayBreakCount})`}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigateTab('coolroute')}
              className="min-h-[44px] px-3.5 rounded-[10px] bg-[var(--hg-surface)] hover:bg-[var(--hg-border)] text-[var(--hg-text)] border border-[var(--hg-border)] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <Route className="w-3.5 h-3.5 text-[var(--hg-link)] shrink-0" strokeWidth={2} aria-hidden="true" />
              <span>{t.tabCoolRoute}</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('nearby')}
              className="min-h-[44px] px-3.5 rounded-[10px] bg-[var(--hg-surface)] hover:bg-[var(--hg-border)] text-[var(--hg-text)] border border-[var(--hg-border)] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <MapPin className="w-3.5 h-3.5 text-[var(--hg-link)] shrink-0" strokeWidth={2} aria-hidden="true" />
              <span className="tabular-nums">
                {lang === 'ta' ? `நிழல் (${currentZone.relief_points_count})` : `Spots (${currentZone.relief_points_count})`}
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* 2. BALANCED 2-COLUMN WORKDAY SCHEDULE & ESSENTIAL GUIDANCE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
        {/* LEFT (7 cols): Hourly Strip + Extended Forecast */}
        <div className="lg:col-span-7 space-y-5 sm:space-y-6 min-w-0">
          {/* Workday Hourly Strip (06:00 - 22:00) */}
          <Card as="section" aria-label={t.dayRiskTimeline}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-[var(--hg-text-secondary)]" strokeWidth={1.75} aria-hidden="true" />
                <h2 className="text-base font-extrabold text-[var(--hg-text)]">
                  {t.dayRiskTimeline}
                </h2>
              </div>
              <span className="text-xs font-semibold text-[var(--hg-text-muted)]">
                {lang === 'ta' ? 'விவரங்களுக்கு நேரத்தைத் தட்டவும்' : 'Tap an hour to inspect'}
              </span>
            </div>

            <div className="flex items-stretch gap-2.5 overflow-x-auto snap-x snap-mandatory overscroll-x-contain pb-2 scrollbar-thin">
              {activeHourlyReadings.length > 0 ? (
                activeHourlyReadings.map((hr) => (
                  <HourlyCard
                    key={hr.hour}
                    item={hr}
                    isCurrent={hr.hour_num === currentHourNum}
                    isSelected={selectedHour === hr.hour_num}
                    lang={lang}
                    onSelect={() => setSelectedHour(selectedHour === hr.hour_num ? null : hr.hour_num)}
                  />
                ))
              ) : (
                <div className="w-full rounded-[12px] p-4 bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-sm text-[var(--hg-text-secondary)]">
                  {lang === 'ta'
                    ? 'மணிநேர வெப்பத் தகவல்கள் தற்போது கிடைக்கவில்லை.'
                    : 'Hourly readings are currently unavailable for this area.'}
                </div>
              )}
            </div>

            {/* Safer Hours & Avoid-Work Hours Chips */}
            <div className="mt-5 pt-4 border-t border-[var(--hg-border)] grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-[12px] p-3.5 bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 space-y-2">
                <div className="flex items-center gap-2 text-sm font-extrabold text-emerald-900 dark:text-emerald-200">
                  <ShieldCheck className="w-4 h-4 text-[#15803D] dark:text-emerald-400 shrink-0" strokeWidth={2} aria-hidden="true" />
                  <span>{t.saferHours}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeSaferHours.length > 0 ? (
                    activeSaferHours.map((sh) => (
                      <span
                        key={sh}
                        className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#15803D] text-white text-xs font-bold tabular-nums"
                      >
                        {formatClockTime(sh)}
                      </span>
                    ))
                  ) : (
                    <span className="text-sm text-emerald-900/80 dark:text-emerald-200/80">
                      {lang === 'ta' ? 'அதிகாலை 6 AM – 8:30 AM மட்டுமே' : 'Early morning (before 9 AM) only'}
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-[12px] p-3.5 bg-red-50/80 dark:bg-red-950/30 border border-red-200 dark:border-red-800/60 space-y-2">
                <div className="flex items-center gap-2 text-sm font-extrabold text-red-900 dark:text-red-200">
                  <AlertTriangle className="w-4 h-4 text-[#B91C1C] dark:text-red-400 shrink-0" strokeWidth={2} aria-hidden="true" />
                  <span>{t.avoidHours}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeAvoidHours.length > 0 ? (
                    activeAvoidHours.map((ah) => (
                      <span
                        key={ah}
                        className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#B91C1C] text-white text-xs font-bold tabular-nums"
                      >
                        {formatClockTime(ah)}
                      </span>
                    ))
                  ) : (
                    <span className="text-sm font-semibold text-red-900/80 dark:text-red-200/80">
                      11:30 AM – 3:30 PM ({lang === 'ta' ? 'உச்ச வெயில்' : 'Peak sun'})
                    </span>
                  )}
                </div>
              </div>
            </div>
          </Card>

          {/* Progressive Disclosure: Extended 24h / 48h / 72h Forecast */}
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => setShowExtendedForecast((v) => !v)}
              aria-expanded={showExtendedForecast}
              className="w-full min-h-[56px] px-5 py-3.5 hg-card hover:border-[var(--hg-border-strong)] flex items-center justify-between gap-4 text-left transition cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-9 w-9 rounded-[10px] bg-[var(--hg-surface-muted)] text-[var(--hg-link)] flex items-center justify-center shrink-0">
                  <TrendingUp className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <span className="text-sm font-extrabold text-[var(--hg-text)] block">
                    {lang === 'ta' ? '24–72 மணிநேர நீட்டிக்கப்பட்ட முன்னறிவிப்பு' : 'Extended 24–72h Heat Forecast'}
                  </span>
                  <span className="text-xs text-[var(--hg-text-muted)] block truncate">
                    {lang === 'ta'
                      ? 'நாளைய உச்ச வெப்பம் & மாதிரி வரம்பைக் காண்க'
                      : 'View multi-day heat trend and forecast range'}
                  </span>
                </div>
              </div>
              <ChevronDown
                className={`w-5 h-5 text-[var(--hg-text-muted)] shrink-0 transition-transform duration-200 ${
                  showExtendedForecast ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {showExtendedForecast && (
              <ForecastUncertaintyPanel
                lat={baseLat}
                lng={baseLng}
                locationLabel={locationTitle}
                lang={lang}
              />
            )}
          </div>
        </div>

        {/* RIGHT (5 cols): Essential Protective Guidance + Expandable Area Details */}
        <div className="lg:col-span-5 min-w-0">
          <Card as="section" aria-label={t.safetyGuidance} className="space-y-4">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-[10px] bg-[var(--hg-surface-muted)] text-[var(--hg-link)] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" strokeWidth={1.85} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-extrabold text-[var(--hg-text)] leading-snug">
                  {advice.title}
                </h2>
                <p className="text-xs text-[var(--hg-text-muted)] mt-0.5">{t.recommendedActions}</p>
              </div>
            </div>

            <ul className="divide-y divide-[var(--hg-border)]">
              {primaryAdviceActions.map((act, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 py-2.5 first:pt-0 last:pb-0 text-sm text-[var(--hg-text)] leading-relaxed"
                >
                  <CheckCircle2
                    className="w-4 h-4 text-[#15803D] dark:text-emerald-400 shrink-0 mt-1"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  <span>{act}</span>
                </li>
              ))}
            </ul>

            {/* Progressive Disclosure: Extra Guidance Items & Ward Shade Context */}
            <div className="pt-2 border-t border-[var(--hg-border)] space-y-3">
              <button
                type="button"
                onClick={() => setShowMoreGuidance((v) => !v)}
                aria-expanded={showMoreGuidance}
                className="w-full min-h-[44px] px-2 -mx-2 rounded-[8px] hover:bg-[var(--hg-surface-muted)] flex items-center justify-between gap-2 text-xs font-extrabold text-[var(--hg-link)] transition cursor-pointer"
              >
                <span>
                  {showMoreGuidance
                    ? lang === 'ta'
                      ? 'விவரங்களைச் சுருக்கு'
                      : 'Hide extra checklist & area shade details'
                    : lang === 'ta'
                      ? 'மேலும் பாதுகாப்பு குறிப்புகள் & பகுதி நிழல்'
                      : 'More safety tips & area shade details'}
                </span>
                <ChevronDown
                  className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                    showMoreGuidance ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {showMoreGuidance && (
                <div className="space-y-3 pt-1">
                  {extraAdviceActions.length > 0 && (
                    <ul className="divide-y divide-[var(--hg-border)]">
                      {extraAdviceActions.map((act, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2.5 py-2 first:pt-0 last:pb-0 text-sm text-[var(--hg-text-secondary)] leading-relaxed"
                        >
                          <CheckCircle2
                            className="w-4 h-4 text-[#15803D] dark:text-emerald-400 shrink-0 mt-1"
                            strokeWidth={2}
                            aria-hidden="true"
                          />
                          <span>{act}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="p-3 rounded-[10px] bg-[var(--hg-surface-muted)] flex items-center justify-between gap-4 tabular-nums">
                    <div className="flex items-center gap-2 min-w-0">
                      <TreeDeciduous className="w-4 h-4 text-[#15803D] dark:text-emerald-400 shrink-0" strokeWidth={2} aria-hidden="true" />
                      <div className="min-w-0">
                        <span className="text-[11px] font-bold uppercase tracking-wide text-[var(--hg-text-muted)] block">
                          {t.urbanCanopy}
                        </span>
                        <span className="text-sm font-extrabold text-[var(--hg-text)]">
                          {currentZone.tree_cover_pct}% · {t.builtUpArea}: {currentZone.built_up_pct}%
                        </span>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-[var(--hg-text-muted)] shrink-0">
                      {lang === 'ta' ? `வார்டு ${currentZone.ward_no}` : `Ward ${currentZone.ward_no}`}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};
