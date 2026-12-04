import React, { useEffect, useMemo, useState } from 'react';
import {
  ExtendedForecastHour,
  ExtendedForecastResponse,
  ForecastHorizon,
  Language,
} from '../../types';
import { fetchExtendedForecast } from '../../services/intelligenceApi';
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
        setError(err?.message || 'Unable to load extended forecast.');
      })
      .finally(() => {
        setLoading(false);
      });

    return () => controller.abort();
  }, [lat, lng, locationLabel, horizon, reloadNonce]);

  const hours = data?.hours || [];
  const activeHour: ExtendedForecastHour | null = useMemo(() => {
    if (hours.length === 0) return null;
    if (hoveredIdx !== null && hours[hoveredIdx]) return hours[hoveredIdx];
    return hours.reduce((best, cur) => (cur.heatIndex > best.heatIndex ? cur : best), hours[0]);
  }, [hours, hoveredIdx]);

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
        label: lang === 'ta' ? 'பல்-மாதிரி வரம்பு' : 'Ensemble Spread Range',
        cls: 'bg-indigo-500/12 text-indigo-800 dark:text-indigo-200 border-indigo-500/30',
      };
    }
    if (data.uncertaintySource === 'empirical-calibration') {
      return {
        label:
          lang === 'ta'
            ? `வரலாற்று அளவுத்திருத்தம் (±${data.calibration.maeHeatIndexC}°C MAE)`
            : `Calibrated MAE (±${data.calibration.maeHeatIndexC}°C)`,
        cls: 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-200 border-emerald-500/30',
      };
    }
    return {
      label: lang === 'ta' ? 'அளவுத்திருத்தம் இல்லாத மதிப்பீடு' : 'Uncalibrated Estimate',
      cls: 'bg-amber-500/15 text-amber-900 dark:text-amber-200 border-amber-500/35',
    };
  }, [data, lang]);

  return (
    <Card as="section" className="space-y-4">
      {/* Header & Horizon Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-[var(--hg-text-secondary)] shrink-0" strokeWidth={1.75} />
            <h2 className="text-base font-extrabold text-[var(--hg-text)]">
              {lang === 'ta'
                ? '24h / 48h / 72h வெப்ப முன்னறிவிப்பு'
                : '24h / 48h / 72h Forecast Outlook'}
            </h2>
          </div>
          <p className="text-xs text-[var(--hg-text-muted)] mt-0.5">
            {locationLabel} ·{' '}
            {lang === 'ta'
              ? 'நீண்ட நேர முன்னறிவிப்புகளில் நிச்சயமற்ற தன்மை அதிகரிக்கும்'
              : 'Uncertainty range widens over longer horizons'}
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
                className={`min-h-[40px] px-3 rounded-lg text-xs font-extrabold transition cursor-pointer tabular-nums ${
                  horizon === h
                    ? 'bg-[#1B2340] text-white dark:bg-amber-400 dark:text-[#1B2340] shadow-xs'
                    : 'text-[var(--hg-text-secondary)] hover:text-[var(--hg-text)]'
                }`}
              >
                {h}h
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            disabled={loading}
            aria-label="Refresh extended forecast"
            className="min-h-[48px] min-w-[48px] rounded-xl border border-[var(--hg-border)] bg-[var(--hg-surface-muted)] text-[var(--hg-text-secondary)] hover:text-[var(--hg-text)] flex items-center justify-center cursor-pointer disabled:opacity-50 transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} strokeWidth={1.75} />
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

      {/* Error State */}
      {error && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 text-sm text-amber-950 dark:text-amber-100 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="min-h-[44px] px-4 rounded-xl bg-[#1B2340] text-white dark:bg-amber-400 dark:text-[#1B2340] text-xs font-bold cursor-pointer shrink-0"
          >
            Retry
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
                  <Info className="w-3.5 h-3.5" strokeWidth={1.75} />
                  {uncertaintyBadge.label}
                </span>
              )}
              <span className="text-[var(--hg-text-muted)] tabular-nums">
                {data.calibration.pairedSamplesCount} paired obs
              </span>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-bold text-[var(--hg-text-secondary)] cursor-pointer min-h-[36px]">
              <input
                type="checkbox"
                checked={showAirTempSeries}
                onChange={(e) => setShowAirTempSeries(e.target.checked)}
                className="h-4 w-4 accent-[#1B2340] dark:accent-amber-400 rounded"
              />
              <span>{lang === 'ta' ? 'காற்று வெப்பநிலை கோடு' : 'Show Air Temp'}</span>
            </label>
          </div>

          {/* Active Hour Inspection Bar */}
          {activeHour && (
            <div className="p-3.5 rounded-2xl bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] grid grid-cols-2 sm:grid-cols-5 gap-3 items-center tabular-nums">
              <div>
                <span className="text-[11px] font-bold uppercase text-[var(--hg-text-muted)] block">
                  {hoveredIdx !== null ? 'Selected' : 'Forecast Peak'}
                </span>
                <span className="text-sm font-extrabold text-[var(--hg-text)]">
                  {activeHour.dayLabel} · {activeHour.hourLabel}
                </span>
              </div>

              <div>
                <span className="text-[11px] font-bold uppercase text-[var(--hg-text-muted)] block">
                  Feels Like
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

              <div className="flex items-center gap-2">
                <Thermometer className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" strokeWidth={1.75} />
                <div>
                  <span className="text-[11px] text-[var(--hg-text-muted)] block">Air Temp</span>
                  <span className="text-sm font-extrabold text-[var(--hg-text)]">
                    {activeHour.temp}°C
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Droplets className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" strokeWidth={1.75} />
                <div>
                  <span className="text-[11px] text-[var(--hg-text-muted)] block">RH · Cloud</span>
                  <span className="text-sm font-extrabold text-[var(--hg-text)]">
                    {activeHour.humidity}% ·{' '}
                    <Cloud className="w-3.5 h-3.5 inline text-[var(--hg-text-muted)]" />{' '}
                    {activeHour.cloudCoverPct !== null ? `${activeHour.cloudCoverPct}%` : 'N/A'}
                  </span>
                </div>
              </div>

              <div className="text-left sm:text-right">
                <RiskBadge risk={activeHour.risk} lang={lang} compact />
              </div>
            </div>
          )}

          {/* Interactive SVG Forecast Chart */}
          {chart && (
            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${chart.width} ${chart.height}`}
                className="w-full min-w-[480px] h-auto select-none"
                role="img"
                aria-label={`${horizon}-hour Heat Index forecast with uncertainty band`}
              >
                {[
                  { val: 32, label: '32°', color: '#D97706' },
                  { val: 36, label: '36°', color: '#EA580C' },
                  { val: 41, label: '41°', color: '#DC2626' },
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
                        strokeOpacity={0.35}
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
                        stroke="#64748B"
                        strokeOpacity={0.25}
                      />
                      <text
                        x={x + 4}
                        y={chart.height - 6}
                        fontSize="10"
                        fill="#64748B"
                        fontWeight="700"
                      >
                        {h.dayLabel}
                      </text>
                    </g>
                  );
                })}

                {chart.hasRange && chart.bandPath && (
                  <path d={chart.bandPath} fill="#D97706" fillOpacity={0.18} />
                )}

                {showAirTempSeries && (
                  <path
                    d={chart.tempLine}
                    fill="none"
                    stroke="#0284C7"
                    strokeWidth="2"
                    strokeDasharray="4 3"
                  />
                )}

                <path
                  d={chart.hiLine}
                  fill="none"
                  stroke="#DC2626"
                  strokeWidth="2.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {activeHour &&
                  (() => {
                    const idx = hours.indexOf(activeHour);
                    if (idx < 0) return null;
                    const cx = chart.xAt(idx);
                    const cy = chart.yAt(activeHour.heatIndex);
                    return (
                      <g>
                        <line
                          x1={cx}
                          x2={cx}
                          y1={chart.padT}
                          y2={chart.height - chart.padB}
                          stroke="#DC2626"
                          strokeOpacity={0.45}
                          strokeDasharray="2 2"
                        />
                        <circle
                          cx={cx}
                          cy={cy}
                          r={5}
                          fill="#DC2626"
                          stroke="#ffffff"
                          strokeWidth={2}
                        />
                      </g>
                    );
                  })()}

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
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onClick={() => setHoveredIdx(idx)}
                    />
                  );
                })}
              </svg>
            </div>
          )}

          {/* Daily Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {data.dailySummaries.map((day) => (
              <div
                key={day.dayIndex}
                className="p-3.5 rounded-2xl bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] space-y-2 tabular-nums"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--hg-text)]">
                    <Calendar className="w-3.5 h-3.5 text-[var(--hg-text-muted)]" strokeWidth={1.75} />
                    {day.dateLabel}
                  </span>
                  <RiskBadge risk={day.peakRisk} lang={lang} compact />
                </div>

                <div className="flex items-baseline justify-between">
                  <div>
                    <span className="text-[11px] text-[var(--hg-text-muted)] block">Peak Feels Like</span>
                    <span className="text-xl font-extrabold text-[var(--hg-text)]">
                      {day.peakHeatIndex}°C
                    </span>
                  </div>
                  <div className="text-right text-xs text-[var(--hg-text-secondary)]">
                    <div>
                      Air {day.minTemp}–{day.peakTemp}°C
                    </div>
                    <div>RH ~{day.avgHumidity}%</div>
                  </div>
                </div>

                <div className="pt-2 border-t border-[var(--hg-border)] text-xs space-y-0.5 text-[var(--hg-text-secondary)]">
                  <div>
                    <span className="font-bold text-emerald-700 dark:text-emerald-400">Safer:</span>{' '}
                    {day.saferWindow}
                  </div>
                  <div>
                    <span className="font-bold text-red-700 dark:text-red-400">Risky:</span>{' '}
                    {day.riskyWindow}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="p-3.5 rounded-2xl bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] flex items-start gap-2.5 text-xs text-[var(--hg-text-secondary)]">
            {data.uncertaintySource === 'uncalibrated' ? (
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            ) : (
              <Info className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1">
              <p className="font-bold text-[var(--hg-text)]">{data.uncertaintyMethodNote}</p>
              <p className="text-[var(--hg-text-muted)]">{data.calibration.note}</p>
            </div>
          </div>
        </>
      )}
    </Card>
  );
};
