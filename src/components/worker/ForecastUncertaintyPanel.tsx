import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ExtendedForecastHour,
  ExtendedForecastResponse,
  ForecastHorizon,
  Language,
} from '../../types';
import { fetchExtendedForecast } from '../../services/intelligenceApi';
import { formatClockText, formatClockTime } from '../../utils/heatIndex';
import { Card, RiskBadge } from '../ui';
import {
  AlertTriangle,
  Calendar,
  Cloud,
  Droplets,
  Info,
  RefreshCw,
  Thermometer,
  TrendingUp,
} from 'lucide-react';

interface Props {
  lat: number;
  lng: number;
  locationLabel: string;
  lang: Language;
}

export const ForecastUncertaintyPanel: React.FC<Props> = ({
  lat,
  lng,
  locationLabel,
  lang,
}) => {
  const [horizon, setHorizon] = useState<ForecastHorizon>(48);
  const [data, setData] = useState<ExtendedForecastResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [showAirTempSeries, setShowAirTempSeries] = useState<boolean>(true);
  const [reloadNonce, setReloadNonce] = useState<number>(0);
  const activePointerIdRef = useRef<number | null>(null);

  // Clear active drag pointer on window blur so interrupted gestures never stick
  useEffect(() => {
    const clearPointer = () => {
      activePointerIdRef.current = null;
    };
    window.addEventListener('blur', clearPointer);
    return () => window.removeEventListener('blur', clearPointer);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchExtendedForecast({
      lat,
      lng,
      label: locationLabel,
      horizonHours: horizon,
      signal: controller.signal,
    })
      .then((res) => {
        setData(res);
        setHoveredIdx(null);
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setError(
          err?.message ||
            (lang === 'ta'
              ? 'நீட்டிக்கப்பட்ட முன்னறிவிப்பைப் பெற முடியவில்லை.'
              : 'Unable to load extended forecast.')
        );
      })
      .finally(() => {
        setLoading(false);
      });

    return () => controller.abort();
  }, [lat, lng, locationLabel, horizon, reloadNonce, lang]);

  const hours = data?.hours || [];
  const peakIdx = useMemo(() => {
    if (hours.length === 0) return 0;
    let bestIdx = 0;
    for (let i = 1; i < hours.length; i++) {
      if (hours[i].heatIndex > hours[bestIdx].heatIndex) bestIdx = i;
    }
    return bestIdx;
  }, [hours]);

  const activeIdx =
    hoveredIdx !== null && hoveredIdx >= 0 && hoveredIdx < hours.length ? hoveredIdx : peakIdx;
  const activeHour: ExtendedForecastHour | null = hours.length > 0 ? hours[activeIdx] : null;

  const chart = useMemo(() => {
    if (hours.length < 2) return null;
    const width = 680;
    const height = 190;
    const padL = 36;
    const padR = 14;
    const padT = 16;
    const padB = 26;
    const innerW = width - padL - padR;
    const innerH = height - padT - padB;

    const allVals: number[] = [];
    hours.forEach((h) => {
      allVals.push(h.heatIndex, h.temp);
      if (h.heatIndexMin !== null) allVals.push(h.heatIndexMin);
      if (h.heatIndexMax !== null) allVals.push(h.heatIndexMax);
    });

    const minY = Math.floor(Math.min(...allVals, 24) - 1);
    const maxY = Math.ceil(Math.max(...allVals, 44) + 1);
    const spanY = Math.max(8, maxY - minY);

    const xAt = (i: number) => padL + (i / (hours.length - 1)) * innerW;
    const yAt = (val: number) => padT + innerH - ((val - minY) / spanY) * innerH;

    const hiLine = hours
      .map((h, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(h.heatIndex).toFixed(1)}`)
      .join(' ');

    const tempLine = hours
      .map((h, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(h.temp).toFixed(1)}`)
      .join(' ');

    const hasRange = hours.some((h) => h.heatIndexMin !== null && h.heatIndexMax !== null);
    let bandPath = '';
    if (hasRange) {
      const upper = hours
        .map((h, i) => {
          const val = h.heatIndexMax ?? h.heatIndex;
          return `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(val).toFixed(1)}`;
        })
        .join(' ');
      const lower = [...hours]
        .reverse()
        .map((h, revIdx) => {
          const origIdx = hours.length - 1 - revIdx;
          const val = h.heatIndexMin ?? h.heatIndex;
          return `L ${xAt(origIdx).toFixed(1)} ${yAt(val).toFixed(1)}`;
        })
        .join(' ');
      bandPath = `${upper} ${lower} Z`;
    }

    const dayMarkers = hours
      .map((h, idx) => ({ h, idx }))
      .filter(({ h, idx }) => idx === 0 || h.hourLabel === '00:00');

    return {
      width,
      height,
      padL,
      padR,
      padT,
      padB,
      minY,
      maxY,
      xAt,
      yAt,
      hiLine,
      tempLine,
      bandPath,
      hasRange,
      dayMarkers,
    };
  }, [hours]);

  const uncertaintyBadge = useMemo(() => {
    if (!data) return null;
    if (data.uncertaintySource === 'open-meteo-ensemble') {
      return {
        label:
          lang === 'ta' ? 'முன்னறிவிப்பு வரம்பு (பல்-மாதிரி)' : 'Forecast range (multi-model)',
        cls: 'bg-indigo-500/12 text-indigo-800 dark:text-indigo-200 border-indigo-500/30',
      };
    }
    if (data.uncertaintySource === 'empirical-calibration') {
      return {
        label:
          lang === 'ta'
            ? `சராசரி வேறுபாடு (±${data.calibration.maeHeatIndexC}°C)`
            : `Typical variance (±${data.calibration.maeHeatIndexC}°C)`,
        cls: 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-200 border-emerald-500/30',
      };
    }
    return {
      label:
        lang === 'ta'
          ? 'மாதிரி மதிப்பீடு (அளவுத்திருத்தம் இல்லை)'
          : 'Model estimate (uncalibrated)',
      cls: 'bg-amber-500/15 text-amber-900 dark:text-amber-200 border-amber-500/35',
    };
  }, [data, lang]);

  return (
    <Card as="section" className="space-y-4">
      {/* Header & Horizon Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-[var(--hg-text-secondary)] shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <h2 className="text-base font-extrabold text-[var(--hg-text)]">
              {lang === 'ta'
                ? 'அடுத்த 24 / 48 / 72 மணிநேர வெப்ப முன்னறிவிப்பு'
                : '24h / 48h / 72h Heat Forecast'}
            </h2>
          </div>
          <p className="text-xs text-[var(--hg-text-muted)] mt-0.5">
            {locationLabel} ·{' '}
            {lang === 'ta'
              ? 'நீண்ட நேர முன்னறிவிப்புகளில் வெப்ப வரம்பு மாறுபடலாம்'
              : 'Forecast ranges widen further ahead'}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <div
            role="group"
            aria-label="Forecast horizon"
            className="inline-flex items-center rounded-xl bg-[var(--hg-surface-muted)] p-1 border border-[var(--hg-border)]"
          >
            {([24, 48, 72] as ForecastHorizon[]).map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => setHorizon(h)}
                aria-pressed={horizon === h}
                className={`min-h-[44px] px-3 rounded-lg text-xs font-extrabold transition cursor-pointer tabular-nums ${
                  horizon === h
                    ? 'bg-[var(--hg-action-bg)] text-[var(--hg-action-text)] shadow-xs'
                    : 'text-[var(--hg-text-secondary)] hover:text-[var(--hg-text)]'
                }`}
              >
                {h}h
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              if (!loading) setReloadNonce((n) => n + 1);
            }}
            disabled={loading}
            aria-label={lang === 'ta' ? 'முன்னறிவிப்பைப் புதுப்பி' : 'Refresh extended forecast'}
            className="min-h-[48px] min-w-[48px] rounded-xl border border-[var(--hg-border)] bg-[var(--hg-surface-muted)] text-[var(--hg-text-secondary)] hover:text-[var(--hg-text)] flex items-center justify-center cursor-pointer disabled:opacity-50 transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Loading Skeleton */}
      {loading && !data && (
        <div className="space-y-3" aria-busy="true">
          <div className="hg-skeleton h-16 w-full" />
          <div className="hg-skeleton h-44 w-full" />
        </div>
      )}

      {/* Error State (preserves previously loaded forecast if available) */}
      {error && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 text-sm text-amber-950 dark:text-amber-100 flex flex-wrap items-center justify-between gap-3"
        >
          <span className="break-words min-w-0 flex-1">{error}</span>
          <button
            type="button"
            onClick={() => {
              if (!loading) setReloadNonce((n) => n + 1);
            }}
            disabled={loading}
            className="min-h-[44px] px-4 rounded-xl bg-[var(--hg-action-bg)] hover:bg-[var(--hg-action-hover)] text-[var(--hg-action-text)] text-xs font-bold cursor-pointer disabled:opacity-60 shrink-0 transition"
          >
            {lang === 'ta' ? 'மீண்டும் முயற்சி' : 'Retry'}
          </button>
        </div>
      )}

      {/* Explicit Empty State */}
      {!loading && !error && hours.length === 0 && (
        <div className="p-4 rounded-2xl bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] flex flex-wrap items-center justify-between gap-3 text-sm text-[var(--hg-text-secondary)]">
          <span>
            {lang === 'ta'
              ? 'இந்தப் பகுதிக்கு நீட்டிக்கப்பட்ட முன்னறிவிப்புத் தகவல் இல்லை.'
              : 'No extended forecast points are available for this area right now.'}
          </span>
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="min-h-[44px] px-4 rounded-xl bg-[var(--hg-action-bg)] hover:bg-[var(--hg-action-hover)] text-[var(--hg-action-text)] text-xs font-bold cursor-pointer shrink-0 transition"
          >
            {lang === 'ta' ? 'மீண்டும் முயற்சி' : 'Retry'}
          </button>
        </div>
      )}

      {data && hours.length > 0 && (
        <>
          {/* Source & Series Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              {uncertaintyBadge && (
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-bold border ${uncertaintyBadge.cls}`}
                >
                  <Info className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  {uncertaintyBadge.label}
                </span>
              )}
              <span className="text-[var(--hg-text-muted)] tabular-nums">
                {data.calibration.pairedSamplesCount}{' '}
                {lang === 'ta' ? 'இணைக்கப்பட்ட அளவீடுகள்' : 'paired obs'}
              </span>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-bold text-[var(--hg-text-secondary)] cursor-pointer min-h-[44px] px-1">
              <input
                type="checkbox"
                checked={showAirTempSeries}
                onChange={(e) => setShowAirTempSeries(e.target.checked)}
                className="h-4 w-4 accent-[var(--hg-action-bg)] rounded"
              />
              <span>{lang === 'ta' ? 'காற்று வெப்பநிலை கோடு' : 'Show Air Temp'}</span>
            </label>
          </div>

          {/* Active Hour Inspection Bar */}
          {activeHour && (
            <div
              aria-live="polite"
              className="p-3.5 rounded-2xl bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] grid grid-cols-2 sm:grid-cols-5 gap-3 items-center tabular-nums"
            >
              <div className="min-w-0">
                <span className="text-[11px] font-bold uppercase text-[var(--hg-text-muted)] block">
                  {hoveredIdx !== null
                    ? lang === 'ta'
                      ? 'தேர்ந்தெடுத்த நேரம்'
                      : 'Selected'
                    : lang === 'ta'
                      ? 'முன்னறிவிப்பு உச்சம்'
                      : 'Forecast Peak'}
                </span>
                <span className="text-sm font-extrabold text-[var(--hg-text)] break-words">
                  {activeHour.dayLabel} · {formatClockTime(activeHour.hourLabel)}
                </span>
              </div>

              <div className="min-w-0">
                <span className="text-[11px] font-bold uppercase text-[var(--hg-text-muted)] block">
                  {lang === 'ta' ? 'உணரப்படும் வெப்பம்' : 'Feels Like'}
                </span>
                <span className="text-base font-extrabold text-[var(--hg-text)]">
                  {activeHour.heatIndex}°C
                </span>
                {activeHour.heatIndexMin !== null && activeHour.heatIndexMax !== null && (
                  <span className="block text-[11px] text-[var(--hg-text-muted)]">
                    {activeHour.heatIndexMin}–{activeHour.heatIndexMax}°C
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 min-w-0">
                <Thermometer className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <div className="min-w-0">
                  <span className="text-[11px] text-[var(--hg-text-muted)] block">
                    {lang === 'ta' ? 'காற்று வெப்பம்' : 'Air Temp'}
                  </span>
                  <span className="text-sm font-extrabold text-[var(--hg-text)]">
                    {activeHour.temp}°C
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 min-w-0">
                <Droplets className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <div className="min-w-0">
                  <span className="text-[11px] text-[var(--hg-text-muted)] block">
                    {lang === 'ta' ? 'ஈரப்பதம் · மேகம்' : 'RH · Cloud'}
                  </span>
                  <span className="text-sm font-extrabold text-[var(--hg-text)]">
                    {activeHour.humidity}% ·{' '}
                    <Cloud className="w-3.5 h-3.5 inline text-[var(--hg-text-muted)]" aria-hidden="true" />{' '}
                    {activeHour.cloudCoverPct !== null ? `${activeHour.cloudCoverPct}%` : 'N/A'}
                  </span>
                </div>
              </div>

              <div className="text-left sm:text-right col-span-2 sm:col-span-1">
                <RiskBadge risk={activeHour.risk} lang={lang} compact />
              </div>
            </div>
          )}

          {/* Interactive SVG Forecast Chart + Keyboard/Touch Hour Scrubber */}
          {chart && (
            <div className="space-y-3">
              <div className="w-full overflow-x-auto">
                <svg
                  viewBox={`0 0 ${chart.width} ${chart.height}`}
                  className="w-full h-auto select-none touch-pan-y"
                  role="img"
                  aria-label={
                    lang === 'ta'
                      ? `${horizon} மணிநேர வெப்பக் குறியீடு முன்னறிவிப்பு வரைபடம்`
                      : `${horizon}-hour Heat Index forecast with uncertainty band`
                  }
                  onPointerDown={(e) => {
                    if (activePointerIdRef.current !== null) return;
                    activePointerIdRef.current = e.pointerId;
                    try {
                      e.currentTarget.setPointerCapture(e.pointerId);
                    } catch {
                      // Ignore unsupported pointer capture
                    }
                    const rect = e.currentTarget.getBoundingClientRect();
                    if (rect.width <= 0) return;
                    const ratioX = (e.clientX - rect.left) / rect.width;
                    const svgX = ratioX * chart.width;
                    const innerW = chart.width - chart.padL - chart.padR;
                    const norm = Math.max(0, Math.min(1, (svgX - chart.padL) / innerW));
                    setHoveredIdx(Math.round(norm * (hours.length - 1)));
                  }}
                  onPointerMove={(e) => {
                    if (activePointerIdRef.current !== e.pointerId) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    if (rect.width <= 0) return;
                    const ratioX = (e.clientX - rect.left) / rect.width;
                    const svgX = ratioX * chart.width;
                    const innerW = chart.width - chart.padL - chart.padR;
                    const norm = Math.max(0, Math.min(1, (svgX - chart.padL) / innerW));
                    setHoveredIdx(Math.round(norm * (hours.length - 1)));
                  }}
                  onPointerUp={(e) => {
                    if (activePointerIdRef.current === e.pointerId) {
                      activePointerIdRef.current = null;
                      try {
                        e.currentTarget.releasePointerCapture(e.pointerId);
                      } catch {
                        // Ignore release errors
                      }
                    }
                  }}
                  onPointerCancel={() => {
                    activePointerIdRef.current = null;
                  }}
                  onLostPointerCapture={() => {
                    activePointerIdRef.current = null;
                  }}
                >
                  {[
                    { val: 32, label: '32°', color: 'var(--hg-chart-moderate)' },
                    { val: 36, label: '36°', color: 'var(--hg-chart-high)' },
                    { val: 41, label: '41°', color: 'var(--hg-chart-extreme)' },
                  ].map((tLine) => {
                    if (tLine.val < chart.minY || tLine.val > chart.maxY) return null;
                    const y = chart.yAt(tLine.val);
                    return (
                      <g key={tLine.val}>
                        <line
                          x1={chart.padL}
                          x2={chart.width - chart.padR}
                          y1={y}
                          y2={y}
                          stroke={tLine.color}
                          strokeOpacity={0.4}
                          strokeDasharray="4 4"
                        />
                        <text
                          x={chart.padL - 5}
                          y={y + 3}
                          textAnchor="end"
                          fontSize="10"
                          fill={tLine.color}
                          fontWeight="700"
                        >
                          {tLine.label}
                        </text>
                      </g>
                    );
                  })}

                  {chart.dayMarkers.map(({ h, idx }) => {
                    const x = chart.xAt(idx);
                    return (
                      <g key={`${h.dayLabel}-${idx}`}>
                        <line
                          x1={x}
                          x2={x}
                          y1={chart.padT}
                          y2={chart.height - chart.padB}
                          stroke="var(--hg-border-strong)"
                          strokeOpacity={0.65}
                        />
                        <text
                          x={x + 4}
                          y={chart.height - 6}
                          fontSize="10"
                          fill="var(--hg-text-muted)"
                          fontWeight="700"
                        >
                          {h.dayLabel}
                        </text>
                      </g>
                    );
                  })}

                  {chart.hasRange && chart.bandPath && (
                    <path d={chart.bandPath} fill="var(--hg-chart-band)" fillOpacity={0.2} />
                  )}

                  {showAirTempSeries && (
                    <path
                      d={chart.tempLine}
                      fill="none"
                      stroke="var(--hg-chart-air)"
                      strokeWidth="2"
                      strokeDasharray="4 3"
                    />
                  )}

                  <path
                    d={chart.hiLine}
                    fill="none"
                    stroke="var(--hg-chart-extreme)"
                    strokeWidth="2.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {activeHour && (
                    <g>
                      <line
                        x1={chart.xAt(activeIdx)}
                        x2={chart.xAt(activeIdx)}
                        y1={chart.padT}
                        y2={chart.height - chart.padB}
                        stroke="var(--hg-chart-extreme)"
                        strokeOpacity={0.5}
                        strokeDasharray="2 2"
                      />
                      <circle
                        cx={chart.xAt(activeIdx)}
                        cy={chart.yAt(activeHour.heatIndex)}
                        r={5}
                        fill="var(--hg-chart-extreme)"
                        stroke="var(--hg-surface)"
                        strokeWidth={2}
                      />
                    </g>
                  )}

                  {hours.map((h, idx) => {
                    const colW = (chart.width - chart.padL - chart.padR) / hours.length;
                    return (
                      <rect
                        key={h.timeIso}
                        x={chart.xAt(idx) - colW / 2}
                        y={chart.padT}
                        width={Math.max(colW, 6)}
                        height={chart.height - chart.padT - chart.padB}
                        fill="transparent"
                        className="cursor-crosshair"
                        onMouseEnter={() => {
                          if (activePointerIdRef.current === null) setHoveredIdx(idx);
                        }}
                      />
                    );
                  })}
                </svg>
              </div>

              {/* Non-color-only Series Legend (color + line pattern + label) */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-semibold text-[var(--hg-text-secondary)]">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="inline-block w-4 h-0.5 rounded-full"
                    style={{ backgroundColor: 'var(--hg-chart-extreme)' }}
                    aria-hidden="true"
                  />
                  <span>{lang === 'ta' ? 'உணரப்படும் வெப்பம்' : 'Feels Like'}</span>
                </span>
                {showAirTempSeries && (
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="inline-block w-4 border-t-2 border-dashed"
                      style={{ borderColor: 'var(--hg-chart-air)' }}
                      aria-hidden="true"
                    />
                    <span>{lang === 'ta' ? 'காற்று வெப்பம்' : 'Air Temp'}</span>
                  </span>
                )}
                {chart.hasRange && (
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="inline-block w-4 h-2.5 rounded-xs"
                      style={{ backgroundColor: 'var(--hg-chart-band)', opacity: 0.35 }}
                      aria-hidden="true"
                    />
                    <span>{lang === 'ta' ? 'முன்னறிவிப்பு வரம்பு' : 'Forecast Range'}</span>
                  </span>
                )}
              </div>

              {/* Accessible Keyboard & Touch Hour Scrubber */}
              <div className="flex items-center gap-3 pt-1">
                <label htmlFor="forecast-hour-scrubber" className="sr-only">
                  {lang === 'ta'
                    ? 'முன்னறிவிப்பு மணிநேரத்தைத் தேர்ந்தெடுக்கவும்'
                    : 'Inspect forecast hour'}
                </label>
                <input
                  id="forecast-hour-scrubber"
                  type="range"
                  min={0}
                  max={Math.max(0, hours.length - 1)}
                  step={1}
                  value={activeIdx}
                  onChange={(e) => setHoveredIdx(Number(e.target.value))}
                  aria-valuetext={
                    activeHour
                      ? `${activeHour.dayLabel} ${formatClockTime(activeHour.hourLabel)}, ${activeHour.heatIndex}°C`
                      : undefined
                  }
                  className="hg-slider flex-1"
                />
                {hoveredIdx !== null && hoveredIdx !== peakIdx && (
                  <button
                    type="button"
                    onClick={() => setHoveredIdx(null)}
                    className="min-h-[44px] px-3 rounded-xl bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-xs font-bold text-[var(--hg-text)] hover:bg-[var(--hg-border)] cursor-pointer transition shrink-0"
                  >
                    {lang === 'ta' ? 'உச்சம்' : 'Peak'}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Daily Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {data.dailySummaries.map((day) => (
              <div
                key={day.dayIndex}
                className="p-3.5 rounded-2xl bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] space-y-2 tabular-nums min-w-0"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--hg-text)] min-w-0 truncate">
                    <Calendar className="w-3.5 h-3.5 text-[var(--hg-text-muted)] shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span className="truncate">{day.dateLabel}</span>
                  </span>
                  <RiskBadge risk={day.peakRisk} lang={lang} compact />
                </div>

                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <span className="text-[11px] text-[var(--hg-text-muted)] block">
                      {lang === 'ta' ? 'உச்ச வெப்பம்' : 'Peak Feels Like'}
                    </span>
                    <span className="text-xl font-extrabold text-[var(--hg-text)]">
                      {day.peakHeatIndex}°C
                    </span>
                  </div>
                  <div className="text-right text-xs text-[var(--hg-text-secondary)]">
                    <div>
                      {lang === 'ta' ? 'காற்று' : 'Air'} {day.minTemp}–{day.peakTemp}°C
                    </div>
                    <div>
                      {lang === 'ta' ? 'ஈரப்பதம்' : 'RH'} ~{day.avgHumidity}%
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-[var(--hg-border)] text-xs space-y-0.5 text-[var(--hg-text-secondary)]">
                  <div className="break-words">
                    <span className="font-bold text-emerald-700 dark:text-emerald-400">
                      {lang === 'ta' ? 'பாதுகாப்பு:' : 'Safer:'}
                    </span>{' '}
                    {formatClockText(day.saferWindow)}
                  </div>
                  <div className="break-words">
                    <span className="font-bold text-red-700 dark:text-red-400">
                      {lang === 'ta' ? 'அபாயம்:' : 'Risky:'}
                    </span>{' '}
                    {formatClockText(day.riskyWindow)}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="p-3.5 rounded-2xl bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] flex items-start gap-2.5 text-xs text-[var(--hg-text-secondary)]">
            {data.uncertaintySource === 'uncalibrated' ? (
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <Info className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <div className="space-y-1 min-w-0">
              <p className="font-bold text-[var(--hg-text)]">
                {lang === 'ta'
                  ? data.uncertaintySource === 'open-meteo-ensemble'
                    ? 'பல வானிலை மாதிரிகளின் அடிப்படையில் கணிக்கப்பட்ட வெப்ப வரம்பு.'
                    : data.uncertaintySource === 'empirical-calibration'
                      ? `முந்தைய அளவீடுகளின் அடிப்படையில் சராசரி வேறுபாடு ±${data.calibration.maeHeatIndexC}°C.`
                      : 'இது Open-Meteo வானிலை மாதிரியின் நேரடி மதிப்பீடு; உள்ளூர் சென்சார் அளவுத்திருத்தம் இல்லை.'
                  : data.uncertaintyMethodNote}
              </p>
              <p className="text-[var(--hg-text-muted)]">
                {lang === 'ta'
                  ? 'தெருநிலை வெப்பம் நிழல், போக்குவரத்து மற்றும் ஈரப்பதத்தைப் பொறுத்து மாறுபடலாம்.'
                  : data.calibration.note}
              </p>
            </div>
          </div>
        </>
      )}
    </Card>
  );
};
