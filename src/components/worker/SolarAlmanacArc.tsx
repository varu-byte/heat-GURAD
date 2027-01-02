import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Sun } from 'lucide-react';
import { HourlyForecast, Language } from '../../types';
import { formatHour12 } from '../../utils/heatIndex';
import { getRiskHexFromHeatIndex } from '../../theme/tokens';

interface SolarAlmanacArcProps {
  hourly: HourlyForecast[];
  currentHourNum: number;
  selectedHour: number | null;
  onSelectHour: (hourNum: number | null) => void;
  lang: Language;
}

type SkyPhase = 'dawn' | 'morning' | 'midday' | 'afternoon' | 'evening';

function getSkyPhase(hourNum: number): SkyPhase {
  if (hourNum <= 8) return 'dawn';
  if (hourNum <= 11) return 'morning';
  if (hourNum <= 15) return 'midday';
  if (hourNum <= 18) return 'afternoon';
  return 'evening';
}

const SUN_SPRING = { type: 'spring' as const, stiffness: 320, damping: 28, mass: 0.65 };

/**
 * Interactive Coastal Almanac Sun-Arc & Heat Curve:
 * Supports direct pointer dragging across the SVG solar arc, clicking any hour,
 * or keyboard/touch scrubbing via the range input, with spring-animated sun disc
 * and CSS @property sky-phase transitions.
 */
export const SolarAlmanacArc: React.FC<SolarAlmanacArcProps> = ({
  hourly,
  currentHourNum,
  selectedHour,
  onSelectHour,
  lang,
}) => {
  const activePointerIdRef = useRef<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    const clearDrag = () => {
      activePointerIdRef.current = null;
      setIsDragging(false);
    };
    window.addEventListener('blur', clearDrag);
    return () => window.removeEventListener('blur', clearDrag);
  }, []);

  const activeHourNum = useMemo(() => {
    if (selectedHour !== null) return selectedHour;
    if (!hourly.length) return Math.max(6, Math.min(22, currentHourNum));
    const exact = hourly.find((h) => h.hour_num === currentHourNum);
    if (exact) return exact.hour_num;
    return hourly[0].hour_num;
  }, [selectedHour, hourly, currentHourNum]);

  const activeIdx = useMemo(() => {
    if (!hourly.length) return 0;
    const found = hourly.findIndex((h) => h.hour_num === activeHourNum);
    return found >= 0 ? found : 0;
  }, [hourly, activeHourNum]);

  const geometry = useMemo(() => {
    if (hourly.length < 2) return null;

    const width = 540;
    const height = 168;
    const padL = 28;
    const padR = 18;
    const padT = 22;
    const padB = 26;
    const innerW = width - padL - padR;
    const innerH = height - padT - padB;

    const vals = hourly.map((h) => h.heat_index);
    const minVal = Math.floor(Math.min(...vals, 24) - 2);
    const maxVal = Math.ceil(Math.max(...vals, 42) + 2);
    const span = Math.max(8, maxVal - minVal);

    const firstHour = hourly[0].hour_num;
    const lastHour = hourly[hourly.length - 1].hour_num;
    const hourRange = Math.max(1, lastHour - firstHour);

    const xForHour = (hourNum: number) => padL + ((hourNum - firstHour) / hourRange) * innerW;

    const yForHeat = (hi: number) => padT + innerH - ((hi - minVal) / span) * (innerH * 0.72);

    const yForSun = (hourNum: number) => {
      const normalized = (hourNum - 6) / 12.5;
      const baseLine = padT + innerH - 4;
      if (normalized <= 0 || normalized >= 1) return baseLine;
      const elevation = Math.sin(normalized * Math.PI);
      return baseLine - elevation * (innerH * 0.86);
    };

    const sunArcSamples: string[] = [];
    for (let h = 6; h <= 18.5; h += 0.5) {
      const x = xForHour(h);
      const y = yForSun(h);
      sunArcSamples.push(`${h === 6 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
    }

    const heatCurve = hourly
      .map(
        (item, i) =>
          `${i === 0 ? 'M' : 'L'} ${xForHour(item.hour_num).toFixed(1)} ${yForHeat(item.heat_index).toFixed(1)}`
      )
      .join(' ');

    const baselineY = padT + innerH;
    const heatArea = `${heatCurve} L ${xForHour(lastHour).toFixed(1)} ${baselineY.toFixed(1)} L ${xForHour(firstHour).toFixed(1)} ${baselineY.toFixed(1)} Z`;

    return {
      width,
      height,
      padL,
      padR,
      padT,
      padB,
      innerW,
      baselineY,
      xForHour,
      yForHeat,
      yForSun,
      sunArcPath: sunArcSamples.join(' '),
      heatCurve,
      heatArea,
      peakStartX: xForHour(12),
      peakEndX: xForHour(16),
    };
  }, [hourly]);

  if (!geometry || hourly.length === 0) {
    return null;
  }

  const selectHourFromClientX = (clientX: number, svgEl: SVGSVGElement) => {
    const rect = svgEl.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((clientX - rect.left) / rect.width) * geometry.width;
    const norm = Math.max(0, Math.min(1, (svgX - geometry.padL) / geometry.innerW));
    const idx = Math.round(norm * (hourly.length - 1));
    const target = hourly[idx];
    if (target) {
      onSelectHour(target.hour_num === currentHourNum ? null : target.hour_num);
    }
  };

  const activeItem = hourly[activeIdx];
  const sunX = geometry.xForHour(activeItem.hour_num);
  const sunY = geometry.yForSun(activeItem.hour_num);
  const heatY = geometry.yForHeat(activeItem.heat_index);
  const activeColor = getRiskHexFromHeatIndex(activeItem.heat_index);
  const isDaylight = activeItem.hour_num >= 6 && activeItem.hour_num <= 18;
  const skyPhase = getSkyPhase(activeItem.hour_num);

  return (
    <div
      data-sky={skyPhase}
      className="hg-almanac-sky rounded-[12px] border border-[var(--hg-border)] p-3.5 sm:p-4 space-y-2.5"
    >
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--hg-text-secondary)]">
          <Sun className="w-4 h-4 text-[var(--hg-arc-sun)] shrink-0" strokeWidth={2} aria-hidden="true" />
          <span>
            {lang === 'ta' ? 'சூரியப் பாதை & வெப்ப வளைவு' : 'Sun Arc & Heat Curve'}
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs font-bold tabular-nums">
          <span className="text-[var(--hg-text)]">
            {formatHour12(activeItem.hour_num)} · {Math.round(activeItem.heat_index)}°C
          </span>
          {selectedHour !== null && (
            <button
              type="button"
              onClick={() => onSelectHour(null)}
              className="px-2 py-0.5 rounded-md bg-[var(--hg-surface)] border border-[var(--hg-border)] text-[11px] font-extrabold text-[var(--hg-link)] hover:bg-[var(--hg-border)] cursor-pointer transition"
            >
              {lang === 'ta' ? 'இப்போது' : 'Live'}
            </button>
          )}
        </div>
      </div>

      {/* Direct-Drag Interactive SVG Sun-Arc & Thermal Curve */}
      <svg
        viewBox={`0 0 ${geometry.width} ${geometry.height}`}
        className={`w-full h-auto select-none block touch-pan-y ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        role="img"
        aria-label={
          lang === 'ta'
            ? '6 AM முதல் 10 PM வரை சூரியப் பாதை மற்றும் வெப்பக் குறியீடு வளைவு. நேரத்தை மாற்ற இழுக்கவும்.'
            : '6 AM to 10 PM interactive sun arc and hourly feels-like temperature curve. Drag to scrub.'
        }
        onPointerDown={(e) => {
          if (activePointerIdRef.current !== null) return;
          activePointerIdRef.current = e.pointerId;
          setIsDragging(true);
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Ignore unsupported capture
          }
          selectHourFromClientX(e.clientX, e.currentTarget);
        }}
        onPointerMove={(e) => {
          if (activePointerIdRef.current !== e.pointerId) return;
          selectHourFromClientX(e.clientX, e.currentTarget);
        }}
        onPointerUp={(e) => {
          if (activePointerIdRef.current === e.pointerId) {
            activePointerIdRef.current = null;
            setIsDragging(false);
            try {
              e.currentTarget.releasePointerCapture(e.pointerId);
            } catch {
              // Ignore release errors
            }
          }
        }}
        onPointerCancel={() => {
          activePointerIdRef.current = null;
          setIsDragging(false);
        }}
        onLostPointerCapture={() => {
          activePointerIdRef.current = null;
          setIsDragging(false);
        }}
      >
        <defs>
          <linearGradient id="hg-almanac-heat-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--hg-arc-sun)" stopOpacity="0.24" />
            <stop offset="100%" stopColor="var(--hg-arc-sun)" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Midday Peak Sun Band (12:00–16:00) */}
        <rect
          x={geometry.peakStartX}
          y={geometry.padT - 6}
          width={Math.max(0, geometry.peakEndX - geometry.peakStartX)}
          height={geometry.baselineY - geometry.padT + 6}
          rx={6}
          fill="var(--hg-arc-sun)"
          fillOpacity={0.11}
        />
        <text
          x={(geometry.peakStartX + geometry.peakEndX) / 2}
          y={geometry.padT + 6}
          textAnchor="middle"
          fontSize="10"
          fontWeight="700"
          fill="var(--hg-text-muted)"
        >
          {lang === 'ta' ? 'உச்ச வெயில் 12–4 PM' : 'Peak Sun 12–4 PM'}
        </text>

        {/* Horizon baseline */}
        <line
          x1={geometry.padL}
          x2={geometry.width - geometry.padR}
          y1={geometry.baselineY}
          y2={geometry.baselineY}
          stroke="var(--hg-border-strong)"
          strokeWidth={1}
        />

        {/* Solar Elevation Arc (06:00–18:30) */}
        <path
          d={geometry.sunArcPath}
          fill="none"
          stroke="var(--hg-arc-sun)"
          strokeOpacity={0.55}
          strokeWidth={1.75}
          strokeDasharray="4 4"
        />

        {/* Hourly Heat Index Area + Curve */}
        <path d={geometry.heatArea} fill="url(#hg-almanac-heat-fill)" />
        <path
          d={geometry.heatCurve}
          fill="none"
          stroke="var(--hg-teal)"
          className="dark:stroke-[#5EEAD4]"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Spring-Animated Active Vertical Guide Line (GPU translateX avoids undefined SVG x1/x2 warnings) */}
        <motion.g initial={false} animate={{ x: sunX }} transition={SUN_SPRING}>
          <line
            x1={0}
            x2={0}
            y1={isDaylight ? sunY : heatY}
            y2={geometry.baselineY}
            stroke={activeColor}
            strokeOpacity={0.55}
            strokeWidth={1.5}
            strokeDasharray="3 3"
          />
        </motion.g>

        {/* Spring-Animated Sun Disc & Solar Corona Rays */}
        <motion.g
          initial={false}
          animate={{
            x: sunX,
            y: sunY,
            opacity: isDaylight ? 1 : 0,
            scale: isDragging ? 1.18 : 1,
          }}
          transition={SUN_SPRING}
        >
          <circle cx={0} cy={0} r={14} fill="var(--hg-arc-sun)" fillOpacity={0.16} />
          <g className="hg-sun-rays" stroke="var(--hg-arc-sun)" strokeWidth={1.4} strokeLinecap="round" opacity={0.75}>
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
              <line
                key={deg}
                x1={0}
                y1={-9.5}
                x2={0}
                y2={-12.5}
                transform={`rotate(${deg})`}
              />
            ))}
          </g>
          <circle
            cx={0}
            cy={0}
            r={6}
            fill="var(--hg-arc-sun)"
            stroke="var(--hg-surface)"
            strokeWidth={2}
          />
        </motion.g>

        {/* Spring-Animated Active Heat Index Dot */}
        <motion.circle
          initial={false}
          animate={{ cx: sunX, cy: heatY, scale: isDragging ? 1.2 : 1 }}
          transition={SUN_SPRING}
          r={5.5}
          fill={activeColor}
          stroke="var(--hg-surface)"
          strokeWidth={2}
        />

        {/* Key Time Labels */}
        {[6, 10, 14, 18, 22].map((hr) => {
          const x = geometry.xForHour(hr);
          return (
            <text
              key={hr}
              x={x}
              y={geometry.height - 6}
              textAnchor="middle"
              fontSize="10.5"
              fontWeight="700"
              fill="var(--hg-text-muted)"
            >
              {formatHour12(hr)}
            </text>
          );
        })}
      </svg>

      {/* Accessible Keyboard & Touch Sun-Scrubber */}
      <div className="flex items-center gap-3">
        <label htmlFor="almanac-sun-scrubber" className="sr-only">
          {lang === 'ta' ? 'நாளின் நேரத்தை நகர்த்தவும்' : 'Scrub time of day'}
        </label>
        <input
          id="almanac-sun-scrubber"
          type="range"
          min={0}
          max={Math.max(0, hourly.length - 1)}
          step={1}
          value={activeIdx}
          onChange={(e) => {
            const idx = Number(e.target.value);
            const target = hourly[idx];
            if (target) {
              onSelectHour(target.hour_num === currentHourNum ? null : target.hour_num);
            }
          }}
          aria-valuetext={`${formatHour12(activeItem.hour_num)}, ${Math.round(activeItem.heat_index)}°C`}
          className="hg-slider flex-1"
        />
      </div>
    </div>
  );
};
