import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Coffee,
  Droplets,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Navigation,
  Radio,
  RefreshCw,
  Route,
  ShieldCheck,
  Thermometer,
  TreeDeciduous,
  WifiOff,
} from 'lucide-react';
import { HourlyForecast, Language, ReliefPoint, ZoneDetail } from '../../types';
import { TRANSLATIONS } from '../../utils/translations';
import { getHeatAdvice } from '../../utils/heatIndex';
import { getRiskToken } from '../../theme/tokens';
import { Card, HourlyCard, RiskBadge } from '../ui';
import { ForecastUncertaintyPanel } from './ForecastUncertaintyPanel';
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
      return {
        tone: currentRisk === 'extreme' ? 'danger' : 'warn',
        text:
          lang === 'ta'
            ? `${safeHour.hour} மணிக்கு மீண்டும் பாதுகாப்பாகும்`
            : `Safe again at ${safeHour.hour}`,
      };
    }
    return {
      tone: 'danger',
      text:
        lang === 'ta'
          ? 'மாலை 18:00 வரை அதிக வெப்ப எச்சரிக்கை'
          : 'Elevated heat persists until evening',
    };
  }

  const nextExtreme = futureHours.find((h) => h.risk === 'extreme');
  if (nextExtreme) {
    const totalMins = Math.max(15, (nextExtreme.hour_num - currentHourNum) * 60 - minsNow);
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    const dur = hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
    return {
      tone: 'danger',
      text:
        lang === 'ta'
          ? `தீவிர வெப்பம் ${dur}-இல் தொடங்கும் (${nextExtreme.hour})`
          : `Extreme heat starts in ${dur}`,
    };
  }

  const nextHigh = futureHours.find((h) => h.risk === 'high');
  if (nextHigh) {
    const totalMins = Math.max(15, (nextHigh.hour_num - currentHourNum) * 60 - minsNow);
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    const dur = hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
    return {
      tone: 'warn',
      text:
        lang === 'ta'
          ? `அதிக வெப்பம் ${dur}-இல் தொடங்கும் (${nextHigh.hour})`
          : `High heat starts in ${dur}`,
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
  if (hours.length === 1) return hours[0];
  return `${hours[0]} – ${hours[hours.length - 1]}`;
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
}) => {
  const t = TRANSLATIONS[lang];
  const [selectedHour, setSelectedHour] = useState<number | null>(null);
  const [weatherStatus, setWeatherStatus] = useState<WeatherServiceStatus>(getWeatherStatus);
  const [isRetrying, setIsRetrying] = useState<boolean>(false);

  React.useEffect(() => {
    return subscribeWeatherStatus(setWeatherStatus);
  }, []);

  // Reset selected hour when switching area or GPS
  React.useEffect(() => {
    setSelectedHour(null);
  }, [selectedZoneId, userCoords]);

  const usingUserLocation = Boolean(userCoords && locationWeather);

  const handleRetryWeather = async () => {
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

  if (!currentZone) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-10 pb-28">
        <Card className="text-center space-y-4 border-amber-300 dark:border-amber-700/70">
          <AlertTriangle className="w-8 h-8 text-amber-600 dark:text-amber-400 mx-auto" />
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
            className="min-h-[48px] px-5 rounded-xl bg-[#1B2340] dark:bg-amber-400 dark:text-[#1B2340] text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isRetrying ? 'animate-spin' : ''}`} />
            <span>{lang === 'ta' ? 'மீண்டும் முயற்சி' : 'Retry'}</span>
          </button>
        </Card>
      </div>
    );
  }

  // Exact same data derivation as before (no logic/threshold change)
  const activeHourlyReadings: HourlyForecast[] =
    usingUserLocation && locationWeather
      ? locationWeather.hourly
          .filter((h) => h.hour_num >= 6 && h.hour_num <= 22)
          .map((h) => ({
            hour: h.hour,
            hour_num: h.hour_num,
            temp: h.temp,
            humidity: h.humidity,
            heat_index: h.heat_index,
            predicted_heat_index: h.heat_index,
            risk: h.risk,
            is_safer: h.heat_index < 33,
            is_avoid: h.heat_index > 41,
          }))
      : currentZone.hourly_readings;

  const activeSaferHours = usingUserLocation
    ? activeHourlyReadings.filter((h) => h.is_safer).map((h) => h.hour)
    : currentZone.safer_hours;

  const activeAvoidHours = usingUserLocation
    ? activeHourlyReadings.filter((h) => h.is_avoid).map((h) => h.hour)
    : currentZone.avoid_hours;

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

  const effectiveUpdatedTimeStr =
    usingUserLocation && locationWeatherStatus
      ? locationWeatherStatus.updatedTimeStr
      : weatherStatus.lastUpdatedTimeStr;
  const effectiveWeatherError =
    usingUserLocation && locationWeatherStatus
      ? locationWeatherStatus.error
      : weatherStatus.error;

  const currentHourNum = getChennaiCurrentHour();

  const activeTimelineItem =
    selectedHour !== null
      ? activeHourlyReadings.find((h) => h.hour_num === selectedHour) || null
      : null;

  const displayHI = activeTimelineItem ? activeTimelineItem.heat_index : reading.heat_index;
  const displayTemp = activeTimelineItem ? activeTimelineItem.temp : reading.temp;
  const displayHum = activeTimelineItem ? activeTimelineItem.humidity : reading.humidity;
  const displayPredHI = activeTimelineItem
    ? activeTimelineItem.predicted_heat_index
    : reading.predicted_heat_index || activeHourlyReadings[0]?.predicted_heat_index;
  const displayRisk = activeTimelineItem ? activeTimelineItem.risk : reading.risk;

  const heroToken = getRiskToken(displayRisk);
  const advice = getHeatAdvice(displayRisk, displayHI, lang);
  const countdown = buildCountdownChip(activeHourlyReadings, currentHourNum, reading.risk, lang);

  const locationTitle = usingUserLocation
    ? lang === 'ta'
      ? 'உங்கள் இருப்பிடம்'
      : 'Your location'
    : lang === 'ta'
      ? currentZone.name_ta
      : currentZone.name;

  const safeWindowSummary = summarizeHourWindow(
    activeSaferHours,
    lang === 'ta' ? '06:00 – 08:30' : 'Before 09:00'
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 pb-28 space-y-6">
      {/* Location Fallback Notice (if GPS denied/unavailable) */}
      {locationMessage && (
        <div
          role="status"
          className="rounded-2xl px-4 py-3 bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700/70 text-sm font-semibold text-[#1B2340] dark:text-amber-100 flex items-start gap-3"
        >
          <AlertTriangle
            className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
            strokeWidth={1.75}
          />
          <span>{locationMessage.text}</span>
        </div>
      )}

      {/* Responsive Two-Column Desktop Layout (1-column on mobile 360px+) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (7 cols on desktop): Hero + Countdown + Hourly Strip + Day Timeline + Extended Forecast */}
        <div className="lg:col-span-7 space-y-6 min-w-0">
          {/* 1. Weather-Product Hero Card */}
          <section
            aria-label={lang === 'ta' ? 'தற்போதைய வெப்ப நிலை' : 'Current heat conditions'}
            className={`relative overflow-hidden rounded-[20px] p-6 sm:p-8 border text-white shadow-lg transition-all duration-300 ${heroToken.heroGradient}`}
          >
            {/* Subtle atmospheric highlight */}
            <div
              className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-white/10 blur-3xl"
              aria-hidden="true"
            />

            {/* Top Row: Area Title, Risk Badge, Source, Refresh */}
            <div className="relative flex flex-wrap items-center justify-between gap-3 mb-5">
              <div className="flex flex-wrap items-center gap-2">
                <RiskBadge risk={displayRisk} lang={lang} onDarkHero />

                {usingUserLocation && userCoords && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/25 px-3 py-1 text-xs font-bold text-white">
                    <LocateFixed className="w-3.5 h-3.5" strokeWidth={2} />
                    <span className="tabular-nums">
                      {userCoords.lat.toFixed(3)}, {userCoords.lng.toFixed(3)}
                    </span>
                  </span>
                )}

                {reading.source === 'sensor' ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/20 text-emerald-100 border border-emerald-300/40 px-3 py-1 text-xs font-bold">
                    <Radio className="w-3.5 h-3.5" strokeWidth={2} />
                    <span>{t.sourceSensor}</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center rounded-full bg-white/10 text-slate-200 border border-white/15 px-3 py-1 text-xs font-semibold">
                    Open-Meteo · Rothfusz
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {activeTimelineItem && (
                  <button
                    type="button"
                    onClick={() => setSelectedHour(null)}
                    className="min-h-[40px] px-3 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition cursor-pointer"
                  >
                    {lang === 'ta' ? 'இப்போது' : 'Back to Now'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleRetryWeather}
                  disabled={isRetrying || weatherStatus.loading}
                  aria-label={t.retryWeather}
                  className="min-h-[44px] px-3.5 rounded-xl bg-white/12 hover:bg-white/20 border border-white/15 text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${isRetrying || weatherStatus.loading ? 'animate-spin' : ''}`}
                    strokeWidth={1.75}
                  />
                  <span>{lang === 'ta' ? 'புதுப்பி' : 'Refresh'}</span>
                </button>
              </div>
            </div>

            {/* Weather Refreshing / Error Banners */}
            {(weatherStatus.loading || isRetrying) && (
              <div className="mb-4 flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-white/12 border border-white/20 text-sm text-white">
                <span className="inline-flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                  <span>{t.weatherConnecting}</span>
                </span>
              </div>
            )}

            {effectiveWeatherError && !weatherStatus.loading && !isRetrying && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-amber-500/20 border border-amber-300/40 text-sm text-amber-100">
                <span className="inline-flex items-center gap-2 min-w-0">
                  <WifiOff className="w-4 h-4 shrink-0" />
                  <span className="truncate">{effectiveWeatherError}</span>
                </span>
                <button
                  type="button"
                  onClick={handleRetryWeather}
                  className="min-h-[38px] px-3 rounded-lg bg-amber-400 text-[#1B2340] text-xs font-extrabold cursor-pointer"
                >
                  {lang === 'ta' ? 'மீண்டும் முயற்சி' : 'Retry'}
                </button>
              </div>
            )}

            {/* Main Weather Hero Grid: Huge Feels-Like on left, Air Temp & Humidity beside it */}
            <div className="relative grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
              <div className="sm:col-span-7 space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-white/85">
                  <MapPin className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>{locationTitle}</span>
                  <span className="text-white/50">·</span>
                  <span className="tabular-nums">
                    {activeTimelineItem
                      ? `${activeTimelineItem.hour}`
                      : effectiveUpdatedTimeStr || (lang === 'ta' ? 'இப்போது' : 'Now')}
                  </span>
                </div>

                <div>
                  <span className={`text-sm font-bold uppercase tracking-wider block ${heroToken.heroAccentText}`}>
                    {t.feelsLike}
                  </span>
                  <div className="flex items-baseline gap-1.5 mt-1">
                    <span className="hg-hero-numeral font-extrabold text-white">
                      {displayHI}
                    </span>
                    <span className={`text-3xl sm:text-4xl font-bold ${heroToken.heroAccentText}`}>
                      °C
                    </span>
                  </div>
                </div>
              </div>

              {/* Air Temp & Humidity Directly Beside It */}
              <div className="sm:col-span-5 grid grid-cols-2 sm:grid-cols-1 gap-2.5 sm:gap-3">
                <div className="rounded-2xl bg-black/25 border border-white/15 backdrop-blur-xs p-3 sm:p-3.5 flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <div className="h-9 w-9 sm:h-11 sm:w-11 rounded-xl bg-white/12 flex items-center justify-center shrink-0">
                    <Thermometer className="w-4 h-4 sm:w-5 sm:h-5 text-amber-200" strokeWidth={1.75} aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-[11px] sm:text-xs font-semibold text-white/80 block leading-tight break-words">
                      {t.actualTemp}
                    </span>
                    <span className="text-lg sm:text-xl font-extrabold text-white tabular-nums block mt-0.5">
                      {displayTemp}°C
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl bg-black/25 border border-white/15 backdrop-blur-xs p-3 sm:p-3.5 flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <div className="h-9 w-9 sm:h-11 sm:w-11 rounded-xl bg-white/12 flex items-center justify-center shrink-0">
                    <Droplets className="w-4 h-4 sm:w-5 sm:h-5 text-sky-200" strokeWidth={1.75} aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-[11px] sm:text-xs font-semibold text-white/80 block leading-tight break-words">
                      {t.humidity}
                    </span>
                    <span className="text-lg sm:text-xl font-extrabold text-white tabular-nums block mt-0.5">
                      {displayHum}%
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Plain One-Line Advice */}
            <p className="relative mt-5 pt-4 border-t border-white/15 text-base font-medium text-white/95 leading-relaxed">
              {advice.advice}
            </p>

            {/* Countdown Chip + Street-level Microclimate Readout */}
            <div className="relative mt-4 flex flex-wrap items-center justify-between gap-3">
              {countdown && (
                <div
                  className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold border ${
                    countdown.tone === 'danger'
                      ? 'bg-red-500/25 border-red-300/50 text-white'
                      : countdown.tone === 'warn'
                        ? 'bg-amber-400/25 border-amber-300/50 text-amber-50'
                        : 'bg-emerald-500/25 border-emerald-300/50 text-emerald-50'
                  }`}
                >
                  <Clock className="w-4 h-4 shrink-0" strokeWidth={2} aria-hidden="true" />
                  <span>{countdown.text}</span>
                </div>
              )}

              <div className="text-xs font-semibold text-white/80 tabular-nums">
                {t.predictedVsMeasured}:{' '}
                <strong className="text-white">{displayPredHI}°C</strong> vs{' '}
                <strong className="text-white">{displayHI}°C</strong>
              </div>
            </div>
          </section>

          {/* 2. Hourly Strip (06:00 - 22:00) */}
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

            <div className="flex items-stretch gap-2.5 overflow-x-auto pb-2 scrollbar-thin">
              {activeHourlyReadings.map((hr) => (
                <HourlyCard
                  key={hr.hour}
                  item={hr}
                  isCurrent={hr.hour_num === currentHourNum}
                  isSelected={selectedHour === hr.hour_num}
                  lang={lang}
                  onSelect={() => setSelectedHour(selectedHour === hr.hour_num ? null : hr.hour_num)}
                />
              ))}
            </div>

            {/* Safer Hours & Avoid-Work Hours Chips on Day Timeline */}
            <div className="mt-5 pt-4 border-t border-[var(--hg-border)] grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-2xl p-4 bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 space-y-2.5">
                <div className="flex items-center gap-2 text-sm font-extrabold text-emerald-900 dark:text-emerald-200">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" strokeWidth={2} />
                  <span>{t.saferHours}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeSaferHours.length > 0 ? (
                    activeSaferHours.map((sh) => (
                      <span
                        key={sh}
                        className="inline-flex items-center px-2.5 py-1 rounded-full bg-emerald-600 text-white text-xs font-bold tabular-nums"
                      >
                        {sh}
                      </span>
                    ))
                  ) : (
                    <span className="text-sm text-emerald-900/80 dark:text-emerald-200/80">
                      {lang === 'ta' ? 'அதிகாலை 06:00 – 08:30 மட்டுமே' : 'Early morning (before 09:00) only'}
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-2xl p-4 bg-red-50/80 dark:bg-red-950/30 border border-red-200 dark:border-red-800/60 space-y-2.5">
                <div className="flex items-center gap-2 text-sm font-extrabold text-red-900 dark:text-red-200">
                  <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" strokeWidth={2} />
                  <span>{t.avoidHours}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeAvoidHours.length > 0 ? (
                    activeAvoidHours.map((ah) => (
                      <span
                        key={ah}
                        className="inline-flex items-center px-2.5 py-1 rounded-full bg-red-600 text-white text-xs font-bold tabular-nums"
                      >
                        {ah}
                      </span>
                    ))
                  ) : (
                    <span className="text-sm font-semibold text-red-900/80 dark:text-red-200/80">
                      11:30 – 15:30 ({lang === 'ta' ? 'உச்ச வெயில்' : 'Peak sun'})
                    </span>
                  )}
                </div>
              </div>
            </div>
          </Card>

          {/* 3. Extended 24h / 48h / 72h Forecast Panel */}
          <ForecastUncertaintyPanel
            lat={baseLat}
            lng={baseLng}
            locationLabel={locationTitle}
            lang={lang}
          />
        </div>

        {/* RIGHT COLUMN (5 cols on desktop): 2-Column Detail Tiles + Live Map Shortcut + Protective Advice */}
        <div className="lg:col-span-5 space-y-6 min-w-0">
          {/* 4. Detail Tiles in a 2-Column Grid */}
          <section aria-label={lang === 'ta' ? 'விவர அட்டைகள்' : 'Weather details'}>
            <div className="grid grid-cols-2 gap-4">
              {/* Tile 1: Humidity */}
              <Card padding="sm" className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--hg-text-muted)]">
                  <Droplets className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" strokeWidth={1.75} />
                  <span>{t.humidity}</span>
                </div>
                <p className="text-2xl font-extrabold text-[var(--hg-text)] tabular-nums">
                  {displayHum}%
                </p>
                <p className="text-xs text-[var(--hg-text-muted)]">
                  {displayHum >= 70
                    ? lang === 'ta'
                      ? 'அதிக ஈரப்பதம் — வியர்வை ஆவியாகாது'
                      : 'High moisture slows cooling'
                    : lang === 'ta'
                      ? 'சாதாரண கடலோர ஈரப்பதம்'
                      : 'Coastal humidity level'}
                </p>
              </Card>

              {/* Tile 2: Air Temperature */}
              <Card padding="sm" className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--hg-text-muted)]">
                  <Thermometer className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" strokeWidth={1.75} />
                  <span>{t.actualTemp}</span>
                </div>
                <p className="text-2xl font-extrabold text-[var(--hg-text)] tabular-nums">
                  {displayTemp}°C
                </p>
                <p className="text-xs text-[var(--hg-text-muted)] tabular-nums">
                  {lang === 'ta'
                    ? `உணரப்படும் வெப்பம் +${Math.max(0, displayHI - displayTemp).toFixed(1)}°C`
                    : `Feels +${Math.max(0, displayHI - displayTemp).toFixed(1)}°C warmer`}
                </p>
              </Card>

              {/* Tile 3: Safe Work Window */}
              <Card padding="sm" className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--hg-text-muted)]">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" strokeWidth={1.75} />
                  <span>{lang === 'ta' ? 'பாதுகாப்பான நேரம்' : 'Safe window'}</span>
                </div>
                <p className="text-lg font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums leading-snug">
                  {safeWindowSummary}
                </p>
                <p className="text-xs text-[var(--hg-text-muted)]">
                  {activeSaferHours.length > 0
                    ? lang === 'ta'
                      ? `${activeSaferHours.length} மணிநேரம் பாதுகாப்பானது`
                      : `${activeSaferHours.length} safer hours today`
                    : lang === 'ta'
                      ? 'வெயில் நேரத்தைத் தவிர்க்கவும்'
                      : 'Plan heavy work early'}
                </p>
              </Card>

              {/* Tile 4: Nearest Water Point */}
              <Card padding="sm" className="space-y-2 flex flex-col justify-between">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--hg-text-muted)]">
                    <MapPin className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" strokeWidth={1.75} />
                    <span>{lang === 'ta' ? 'அருகிலுள்ள நீர்' : 'Nearest water'}</span>
                  </div>
                  {nearestWaterPoint ? (
                    <>
                      <p className="text-sm font-extrabold text-[var(--hg-text)] leading-snug line-clamp-2">
                        {lang === 'ta'
                          ? nearestWaterPoint.point.name_ta
                          : nearestWaterPoint.point.name}
                      </p>
                      <p className="text-xs font-bold text-sky-700 dark:text-sky-300 tabular-nums">
                        {nearestWaterPoint.distanceKm} km {t.distanceAway}
                      </p>
                    </>
                  ) : (
                    <p className="text-sm font-semibold text-[var(--hg-text-muted)]">
                      {lang === 'ta' ? 'தகவல் இல்லை' : 'See Nearby tab'}
                    </p>
                  )}
                </div>
                {nearestWaterPoint && (
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${nearestWaterPoint.point.lat},${nearestWaterPoint.point.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-extrabold text-[#1B2340] dark:text-amber-300 hover:underline pt-1"
                  >
                    <Navigation className="w-3.5 h-3.5" strokeWidth={2} />
                    <span>{lang === 'ta' ? 'வழி காட்டுக' : 'Directions'}</span>
                  </a>
                )}
              </Card>

              {/* Tile 5: Breaks Taken Today */}
              <Card padding="sm" className="space-y-2 flex flex-col justify-between">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--hg-text-muted)]">
                    <Coffee className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" strokeWidth={1.75} />
                    <span>{lang === 'ta' ? 'இன்றைய ஓய்வுகள்' : 'Breaks today'}</span>
                  </div>
                  <p className="text-2xl font-extrabold text-[var(--hg-text)] tabular-nums">
                    {todayBreakCount}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('alerts')}
                  className="text-left text-xs font-extrabold text-[#1B2340] dark:text-amber-300 hover:underline cursor-pointer"
                >
                  {lang === 'ta' ? '15 நிமிட ஓய்வு பதிவு செய் →' : 'Log a 15m break →'}
                </button>
              </Card>

              {/* Tile 6: Tree Cover & Urban Heat */}
              <Card padding="sm" className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--hg-text-muted)]">
                  <TreeDeciduous className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" strokeWidth={1.75} />
                  <span>{t.urbanCanopy}</span>
                </div>
                <p className="text-2xl font-extrabold text-[var(--hg-text)] tabular-nums">
                  {currentZone.tree_cover_pct}%
                </p>
                <p className="text-xs text-[var(--hg-text-muted)] tabular-nums">
                  {t.builtUpArea}: {currentZone.built_up_pct}%
                </p>
              </Card>
            </div>
          </section>

          {/* 5. Protective Guidance & Quick Navigation Actions */}
          <Card as="section" aria-label={t.safetyGuidance} className="space-y-4">
            <div className="flex items-start gap-3">
              <div className="h-11 w-11 rounded-2xl bg-[var(--hg-surface-muted)] text-[#1B2340] dark:text-amber-300 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" strokeWidth={1.75} />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-[var(--hg-text)] leading-snug">
                  {advice.title}
                </h2>
                <p className="text-xs text-[var(--hg-text-muted)] mt-0.5">{t.safetyGuidance}</p>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--hg-text-muted)]">
                {t.recommendedActions}
              </h3>
              <ul className="space-y-2">
                {advice.actions.map((act, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 p-3 rounded-xl bg-[var(--hg-surface-muted)] text-sm text-[var(--hg-text)] leading-relaxed"
                  >
                    <CheckCircle2
                      className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-1"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                    <span>{act}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-[var(--hg-border)]">
              <button
                type="button"
                onClick={() => onNavigateTab('map')}
                className="min-h-[48px] px-4 rounded-xl bg-[#1B2340] hover:bg-[#263159] dark:bg-amber-400 dark:text-[#1B2340] dark:hover:bg-amber-300 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <MapIcon className="w-4 h-4 shrink-0" strokeWidth={2} />
                <span>{t.tabMap}</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab('coolroute')}
                className="min-h-[48px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Route className="w-4 h-4 shrink-0" strokeWidth={2} />
                <span>{t.tabCoolRoute}</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab('nearby')}
                className="min-h-[48px] px-4 rounded-xl bg-[var(--hg-surface-muted)] hover:bg-[var(--hg-border)] text-[var(--hg-text)] border border-[var(--hg-border)] text-sm font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer sm:col-span-2"
              >
                <MapPin className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span>
                  {t.tabNearby} ({currentZone.relief_points_count})
                </span>
              </button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};
