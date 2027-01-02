import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { ReliefPoint, Language, MapBaseStyle } from '../../types';
import { WeatherServiceStatus } from '../../../services/weather';
import { attachBaseLayer } from '../../utils/mapTiles';
import { getRiskLevel } from '../../utils/heatIndex';
import { getRiskHexFromHeatIndex } from '../../theme/tokens';
import { Card, RiskBadge } from '../ui';
import {
  Droplets,
  Flame,
  Layers,
  Map as MapIcon,
  Satellite,
  Snowflake,
  Umbrella,
  Wifi,
  WifiOff,
} from 'lucide-react';

export interface AuthorityHotspotArea {
  id: string;
  name: string;
  name_ta: string;
  ward_no: number;
  lat: number;
  lng: number;
  temp: number;
  humidity: number;
  heatIndex: number;
  extremeHoursToday: number;
}

interface Props {
  areas: AuthorityHotspotArea[];
  reliefPoints: ReliefPoint[];
  weatherStatus: WeatherServiceStatus;
  lang: Language;
}

export const HotspotMap: React.FC<Props> = ({
  areas,
  reliefPoints,
  weatherStatus,
  lang,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const baseTileLayerRef = useRef<L.Layer | null>(null);
  const layersGroupRef = useRef<L.LayerGroup | null>(null);

  const [mapStyle, setMapStyle] = useState<MapBaseStyle>('street');
  const [showShade, setShowShade] = useState(true);
  const [showWater, setShowWater] = useState(true);
  const [showCooling, setShowCooling] = useState(true);

  const shadeCount = reliefPoints.filter((r) => r.type === 'shade').length;
  const waterCount = reliefPoints.filter((r) => r.type === 'water').length;
  const coolingCount = reliefPoints.filter((r) => r.type === 'cooling').length;

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [13.05, 80.22],
      zoom: 11,
      minZoom: 10,
      maxZoom: 18,
    });

    baseTileLayerRef.current = attachBaseLayer(map, null, 'street');

    const layerGroup = L.layerGroup().addTo(map);
    layersGroupRef.current = layerGroup;
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      baseTileLayerRef.current = null;
      layersGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    baseTileLayerRef.current = attachBaseLayer(map, baseTileLayerRef.current, mapStyle);
  }, [mapStyle]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const layerGroup = layersGroupRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();

    // 1. Area circles colored with Coastal Almanac risk tokens
    areas.forEach((a) => {
      const color = getRiskHexFromHeatIndex(a.heatIndex);
      const areaName = lang === 'ta' ? a.name_ta : a.name;

      const circle = L.circle([a.lat, a.lng], {
        color,
        fillColor: color,
        fillOpacity: 0.28,
        weight: 2.5,
        radius: 1700,
      });

      circle.bindPopup(`
        <div style="font-family: sans-serif; min-width: 185px;">
          <h4 style="margin: 0; font-size: 13px; font-weight: 800; color: #0B2627;">${areaName} (Ward ${a.ward_no})</h4>
          <div style="margin-top: 6px; font-size: 12px; color: #2F4F50;">
            <div>Heat Index: <b style="color: ${color};">${a.heatIndex.toFixed(1)}°C</b></div>
            <div>Air Temp: <b>${a.temp.toFixed(1)}°C</b> &middot; Humidity: <b>${a.humidity}%</b></div>
            <div>Extreme Hours Today (&gt;41°C): <b>${a.extremeHoursToday}h</b></div>
          </div>
        </div>
      `);
      layerGroup.addLayer(circle);

      const labelIcon = L.divIcon({
        className: 'hotspot-area-label',
        html: `
          <div style="
            background: #0B3B3C;
            color: #ffffff;
            font-size: 11px;
            font-weight: 800;
            padding: 3px 8px;
            border-radius: 9999px;
            border: 2px solid ${color};
            white-space: nowrap;
            box-shadow: 0 3px 10px rgba(11,59,60,0.35);
          ">
            ${a.name} · ${a.heatIndex.toFixed(1)}°
          </div>
        `,
        iconSize: [110, 24],
        iconAnchor: [55, 12],
      });
      layerGroup.addLayer(L.marker([a.lat, a.lng], { icon: labelIcon }));
    });

    // 2. Crisp SVG relief pins matching WorkerMap
    reliefPoints.forEach((rp) => {
      if (rp.type === 'shade' && !showShade) return;
      if (rp.type === 'water' && !showWater) return;
      if (rp.type === 'cooling' && !showCooling) return;

      const bg =
        rp.type === 'shade' ? '#15803D' : rp.type === 'cooling' ? '#4F46E5' : '#0369A1';
      const typeLabel =
        rp.type === 'shade'
          ? 'Shade Shelter'
          : rp.type === 'cooling'
            ? 'Cooling Center'
            : 'Water Point';
      const svgIcon =
        rp.type === 'shade'
          ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12a10.06 10.06 1 0 0-20 0Z"/><path d="M12 12v8a2 2 0 0 0 4 0"/></svg>'
          : rp.type === 'cooling'
            ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="2" x2="22" y1="12" y2="12"/><line x1="12" x2="12" y1="2" y2="22"/><path d="m20 16-4-4 4-4"/><path d="m4 8 4 4-4 4"/></svg>'
            : '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>';

      const icon = L.divIcon({
        className: 'static-relief-pin',
        html: `<div style="background:${bg};color:white;width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;border:2px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.32);">${svgIcon}</div>`,
        iconSize: [26, 26],
        iconAnchor: [13, 13],
      });

      const title = lang === 'ta' ? rp.name_ta : rp.name;
      const addr = lang === 'ta' ? rp.address_ta : rp.address;
      const marker = L.marker([rp.lat, rp.lng], { icon });
      marker.bindPopup(
        `<div style="font-family:sans-serif;min-width:175px;">
          <div style="font-size:10px;font-weight:800;text-transform:uppercase;color:${bg};">${typeLabel}</div>
          <div style="font-size:13px;font-weight:800;color:#0B2627;margin-top:2px;">${title}</div>
          <div style="font-size:11px;color:#4D6A6B;margin-top:2px;">${addr}</div>
        </div>`
      );
      layerGroup.addLayer(marker);
    });
  }, [areas, reliefPoints, showShade, showWater, showCooling, lang]);

  const top5Hottest = [...areas]
    .sort((a, b) => b.heatIndex - a.heatIndex || b.extremeHoursToday - a.extremeHoursToday)
    .slice(0, 5);

  const focusAreaOnMap = (area: AuthorityHotspotArea) => {
    mapInstanceRef.current?.flyTo([area.lat, area.lng], 13, { duration: 0.45 });
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base sm:text-lg font-extrabold text-[var(--hg-text)]">
            {lang === 'ta'
              ? 'சென்னை நேரடி வெப்ப அழுத்த வரைபடம்'
              : 'Live Area Heat Index Map & Top 5 Hotspots'}
          </h3>
          <p className="text-xs text-[var(--hg-text-muted)] mt-0.5">
            {lang === 'ta'
              ? 'Open-Meteo நேரடி தரவு மற்றும் நிவாரண மைய அடுக்குகள்'
              : 'Live area heat index overlaid with Chennai relief shelters and water stations'}
          </p>
        </div>

        {/* Layer toggles */}
        <div className="flex flex-wrap items-center gap-2 hg-card px-3 py-2">
          <div className="inline-flex items-center rounded-[10px] bg-[var(--hg-surface-muted)] p-0.5 border border-[var(--hg-border)]">
            <button
              type="button"
              onClick={() => setMapStyle('street')}
              className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-[8px] text-xs font-extrabold transition cursor-pointer whitespace-nowrap ${
                mapStyle === 'street'
                  ? 'bg-[var(--hg-action-bg)] text-[var(--hg-action-text)]'
                  : 'text-[var(--hg-text-secondary)] hover:text-[var(--hg-text)]'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lang === 'ta' ? 'தெரு' : 'Street'}</span>
            </button>
            <button
              type="button"
              onClick={() => setMapStyle('satellite')}
              className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-[8px] text-xs font-extrabold transition cursor-pointer whitespace-nowrap ${
                mapStyle === 'satellite'
                  ? 'bg-[var(--hg-action-bg)] text-[var(--hg-action-text)]'
                  : 'text-[var(--hg-text-secondary)] hover:text-[var(--hg-text)]'
              }`}
            >
              <Satellite className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lang === 'ta' ? 'செயற்கைக்கோள்' : 'Satellite'}</span>
            </button>
          </div>

          <span className="hidden sm:inline-flex items-center gap-1 text-xs font-bold text-[var(--hg-text-muted)] px-1">
            <Layers className="w-3.5 h-3.5 text-[var(--hg-link)]" aria-hidden="true" />
          </span>

          <button
            type="button"
            onClick={() => setShowShade((v) => !v)}
            className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-[10px] text-xs font-bold border transition cursor-pointer ${
              showShade
                ? 'bg-[#15803D] text-white border-[#15803D]'
                : 'bg-[var(--hg-surface-muted)] text-[var(--hg-text-secondary)] border-[var(--hg-border)]'
            }`}
          >
            <Umbrella className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{lang === 'ta' ? `நிழல் (${shadeCount})` : `Shade (${shadeCount})`}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowWater((v) => !v)}
            className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-[10px] text-xs font-bold border transition cursor-pointer ${
              showWater
                ? 'bg-[#0369A1] text-white border-[#0369A1]'
                : 'bg-[var(--hg-surface-muted)] text-[var(--hg-text-secondary)] border-[var(--hg-border)]'
            }`}
          >
            <Droplets className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{lang === 'ta' ? `தண்ணீர் (${waterCount})` : `Water (${waterCount})`}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCooling((v) => !v)}
            className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-[10px] text-xs font-bold border transition cursor-pointer ${
              showCooling
                ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                : 'bg-[var(--hg-surface-muted)] text-[var(--hg-text-secondary)] border-[var(--hg-border)]'
            }`}
          >
            <Snowflake className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{lang === 'ta' ? `குளிர் (${coolingCount})` : `Cooling (${coolingCount})`}</span>
          </button>
        </div>
      </div>

      {/* Main Map + Right Panel Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Leaflet Map */}
        <div className="lg:col-span-8 flex flex-col gap-3">
          <div className="relative w-full h-[420px] sm:h-[460px] rounded-[14px] overflow-hidden shadow-xs border border-[var(--hg-border)]">
            <div ref={mapContainerRef} className="w-full h-full" />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-[12px] bg-[var(--hg-surface)] border border-[var(--hg-border)] text-xs font-bold">
            <div className="flex flex-wrap items-center gap-4 text-[var(--hg-text-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#15803D] inline-block" />
                {lang === 'ta' ? '< 32°C குறைவு' : '< 32°C Low'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#B45309] inline-block" />
                {lang === 'ta' ? '32–36°C மிதம்' : '32–36°C Mod'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#C2410C] inline-block" />
                {lang === 'ta' ? '36–41°C அதிகம்' : '36–41°C High'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#B91C1C] inline-block" />
                {lang === 'ta' ? '> 41°C தீவிரம்' : '> 41°C Extreme'}
              </span>
            </div>
            <span className="text-[11px] text-[var(--hg-text-muted)]">
              {lang === 'ta' ? 'தரவு: Open-Meteo' : 'Live Open-Meteo + Rothfusz HI'}
            </span>
          </div>
        </div>

        {/* Right Panel: Top 5 Hottest Areas Now */}
        <Card className="lg:col-span-4 flex flex-col justify-between gap-4">
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--hg-border)] pb-3">
              <div className="flex items-center gap-2">
                <Flame className="w-4 h-4 text-[#D95D39]" aria-hidden="true" />
                <h4 className="text-sm font-extrabold text-[var(--hg-text)]">
                  {lang === 'ta' ? 'அதிக வெப்பமான 5 பகுதிகள்' : 'Top 5 Hottest Areas'}
                </h4>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                  weatherStatus.isLive
                    ? 'bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800'
                    : 'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800'
                }`}
              >
                {weatherStatus.isLive ? (
                  <Wifi className="w-3 h-3" aria-hidden="true" />
                ) : (
                  <WifiOff className="w-3 h-3" aria-hidden="true" />
                )}
                <span>{weatherStatus.isLive ? 'Live' : 'Offline'}</span>
              </span>
            </div>

            <div className="space-y-2">
              {top5Hottest.map((area, idx) => {
                const risk = getRiskLevel(area.heatIndex);
                const barColor = getRiskHexFromHeatIndex(area.heatIndex);

                return (
                  <button
                    key={area.id}
                    type="button"
                    onClick={() => focusAreaOnMap(area)}
                    className="w-full p-3 rounded-[12px] bg-[var(--hg-surface-muted)] hover:bg-[var(--hg-border)] border border-[var(--hg-border)] flex items-center justify-between gap-3 text-left transition cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-7 h-7 rounded-[8px] flex items-center justify-center text-xs font-extrabold text-white shrink-0 tabular-nums"
                        style={{ backgroundColor: barColor }}
                      >
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-[var(--hg-text)] truncate">
                          {lang === 'ta' ? area.name_ta : area.name}
                        </div>
                        <div className="text-xs text-[var(--hg-text-muted)] tabular-nums">
                          {lang === 'ta'
                            ? `>41°C: ${area.extremeHoursToday} மணி`
                            : `Extreme today: ${area.extremeHoursToday}h`}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0 space-y-1">
                      <div className="text-base font-extrabold text-[var(--hg-text)] tabular-nums leading-none">
                        {area.heatIndex.toFixed(1)}°C
                      </div>
                      <RiskBadge risk={risk} lang={lang} compact />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <p className="text-[11px] text-[var(--hg-text-muted)] pt-2 border-t border-[var(--hg-border)]">
            {lang === 'ta'
              ? 'நிவாரண இடங்கள்: data/relief-points.json (படிக்க மட்டும்)'
              : 'Tap any hotspot to center map · Static relief inventory (read-only).'}
          </p>
        </Card>
      </div>
    </section>
  );
};
