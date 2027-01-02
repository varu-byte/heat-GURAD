import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  ZoneDetail,
  ReliefPoint,
  Language,
  MapBaseStyle,
  ShadePredictionResponse,
  RiskLevel,
} from '../../types';
import {
  subscribeWeatherStatus,
  getWeatherStatus,
  getChennaiCurrentHour,
  WeatherServiceStatus,
} from '../../services/weather';
import { calculateDistanceKmExact, PointWeatherReading } from '../../services/location';
import { fetchShadePrediction } from '../../services/intelligenceApi';
import { attachBaseLayer } from '../../utils/mapTiles';
import {
  getInitialSunDepartureState,
  getNextChennaiMiddaySunDate,
  toLocalDateTimeInputValue,
} from '../../utils/sunPreview';
import { formatClockTime, formatHour12, getRiskRank } from '../../utils/heatIndex';
import { getRiskHexFromHeatIndex, getRiskToken } from '../../theme/tokens';
import {
  BottomSheet,
  LayerControl,
  LayerState,
  RiskBadge,
  TimeSlider,
} from '../ui';
import {
  AlertTriangle,
  ChevronRight,
  Clock,
  Droplets,
  LocateFixed,
  Navigation,
  RefreshCw,
  Route,
  Search,
  Thermometer,
  Wifi,
  WifiOff,
} from 'lucide-react';

interface Props {
  zones: ZoneDetail[];
  reliefPoints: ReliefPoint[];
  selectedZoneId: string;
  onSelectZone: (id: string) => void;
  lang: Language;
  userCoords: { lat: number; lng: number } | null;
  locationWeather: PointWeatherReading | null;
  locationWeatherStatus: {
    isLive: boolean;
    updatedTimeStr: string;
    error: string | null;
  } | null;
  onLocateMe: () => void;
  isLocating: boolean;
  locationMessage: { type: 'error' | 'info'; text: string } | null;
  onNavigateTab: (tab: 'nearby' | 'coolroute') => void;
}

function getZoneSnapshotAtHour(
  zone: ZoneDetail,
  sliderHour: number,
  currentHour: number
): { heatIndex: number; temp: number; humidity: number; risk: RiskLevel } {
  const clampedNow = Math.max(6, Math.min(22, currentHour));
  if (sliderHour !== clampedNow) {
    const match = zone.hourly_readings.find((h) => h.hour_num === sliderHour);
    if (match) {
      return {
        heatIndex: match.heat_index,
        temp: match.temp,
        humidity: match.humidity,
        risk: match.risk,
      };
    }
  }
  return {
    heatIndex: zone.current_reading.heat_index,
    temp: zone.current_reading.temp,
    humidity: zone.current_reading.humidity,
    risk: zone.current_reading.risk,
  };
}

function getUserSnapshotAtHour(
  locationWeather: PointWeatherReading,
  sliderHour: number,
  currentHour: number
): { heatIndex: number; temp: number; humidity: number; risk: RiskLevel } {
  const clampedNow = Math.max(6, Math.min(22, currentHour));
  if (sliderHour !== clampedNow) {
    const match = locationWeather.hourly.find((h) => h.hour_num === sliderHour);
    if (match) {
      return {
        heatIndex: match.heat_index,
        temp: match.temp,
        humidity: match.humidity,
        risk: match.risk,
      };
    }
  }
  return {
    heatIndex: locationWeather.heat_index,
    temp: locationWeather.temp,
    humidity: locationWeather.humidity,
    risk: locationWeather.risk,
  };
}

function findNearestShadeOrWater(
  lat: number,
  lng: number,
  reliefPoints: ReliefPoint[]
): { point: ReliefPoint; distanceKm: number } | null {
  const candidates = reliefPoints.filter((rp) => rp.type === 'shade' || rp.type === 'water');
  if (!candidates.length) return null;
  let best = candidates[0];
  let bestDist = calculateDistanceKmExact(lat, lng, best.lat, best.lng);
  for (let i = 1; i < candidates.length; i++) {
    const d = calculateDistanceKmExact(lat, lng, candidates[i].lat, candidates[i].lng);
    if (d < bestDist) {
      bestDist = d;
      best = candidates[i];
    }
  }
  return { point: best, distanceKm: Math.round(bestDist * 10) / 10 };
}

/**
 * Lightweight visual grid clustering for relief markers when zoomed out (zoom <= 12).
 */
function clusterReliefPoints(
  points: ReliefPoint[],
  zoom: number
): Array<
  | { kind: 'single'; point: ReliefPoint }
  | { kind: 'cluster'; lat: number; lng: number; points: ReliefPoint[] }
> {
  if (zoom >= 13 || points.length <= 6) {
    return points.map((point) => ({ kind: 'single', point }));
  }

  const cellSize = zoom <= 11 ? 0.032 : 0.02;
  const buckets = new Map<string, ReliefPoint[]>();

  points.forEach((p) => {
    const key = `${Math.floor(p.lat / cellSize)}:${Math.floor(p.lng / cellSize)}`;
    const existing = buckets.get(key);
    if (existing) {
      existing.push(p);
    } else {
      buckets.set(key, [p]);
    }
  });

  const out: Array<
    | { kind: 'single'; point: ReliefPoint }
    | { kind: 'cluster'; lat: number; lng: number; points: ReliefPoint[] }
  > = [];

  buckets.forEach((group) => {
    if (group.length === 1) {
      out.push({ kind: 'single', point: group[0] });
    } else {
      const avgLat = group.reduce((s, p) => s + p.lat, 0) / group.length;
      const avgLng = group.reduce((s, p) => s + p.lng, 0) / group.length;
      out.push({ kind: 'cluster', lat: avgLat, lng: avgLng, points: group });
    }
  });

  return out;
}

export const WorkerMap: React.FC<Props> = ({
  zones,
  reliefPoints,
  selectedZoneId,
  onSelectZone,
  lang,
  userCoords,
  locationWeather,
  locationWeatherStatus,
  onLocateMe,
  isLocating,
  locationMessage,
  onNavigateTab,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const baseTileLayerRef = useRef<L.Layer | null>(null);
  const shadeGroupRef = useRef<L.LayerGroup | null>(null);
  const layersGroupRef = useRef<L.LayerGroup | null>(null);

  const currentChennaiHour = useMemo(
    () => Math.max(6, Math.min(22, getChennaiCurrentHour())),
    []
  );

  const [mapStyle, setMapStyle] = useState<MapBaseStyle>('street');
  const [layers, setLayers] = useState<LayerState>({
    heatRisk: true,
    shadePoints: true,
    waterPoints: true,
    coolingPoints: true,
    shadeEstimate: false,
  });
  const [sliderHour, setSliderHour] = useState<number>(currentChennaiHour);
  const [mapZoom, setMapZoom] = useState<number>(userCoords ? 15 : 12);
  const [areaSearch, setAreaSearch] = useState<string>('');

  const initialSun = useMemo(() => getInitialSunDepartureState(), []);
  const [departureInput, setDepartureInput] = useState<string>(initialSun.departureInput);
  const [isAutoDaytimePreview, setIsAutoDaytimePreview] = useState<boolean>(
    initialSun.isAutoDaytimePreview
  );

  const [shadeData, setShadeData] = useState<ShadePredictionResponse | null>(null);
  const [shadeLoading, setShadeLoading] = useState(false);
  const [shadeError, setShadeError] = useState<string | null>(null);

  const [selectedZoneInfo, setSelectedZoneInfo] = useState<ZoneDetail | null>(null);
  const [showUserLocationCard, setShowUserLocationCard] = useState(false);
  const [showMobileLegend, setShowMobileLegend] = useState(false);
  const [weatherStatus, setWeatherStatus] = useState<WeatherServiceStatus>(getWeatherStatus);

  useEffect(() => {
    return subscribeWeatherStatus(setWeatherStatus);
  }, []);

  const toggleLayer = (key: keyof LayerState) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const activeFocusCoords = useMemo(() => {
    if (userCoords) return userCoords;
    const z = zones.find((item) => item.id === selectedZoneId) || zones[0];
    return z ? { lat: z.lat, lng: z.lng } : { lat: 13.06, lng: 80.22 };
  }, [userCoords, zones, selectedZoneId]);

  // Areas ranked by risk (then heat index) for desktop left side panel & search pill
  const rankedZones = useMemo(() => {
    const q = areaSearch.trim().toLowerCase();
    return zones
      .map((zone) => ({
        zone,
        snap: getZoneSnapshotAtHour(zone, sliderHour, currentChennaiHour),
      }))
      .filter(({ zone }) => {
        if (!q) return true;
        return (
          zone.name.toLowerCase().includes(q) ||
          zone.name_ta.toLowerCase().includes(q) ||
          String(zone.ward_no).includes(q)
        );
      })
      .sort((a, b) => {
        const rankDiff = getRiskRank(b.snap.risk) - getRiskRank(a.snap.risk);
        if (rankDiff !== 0) return rankDiff;
        return b.snap.heatIndex - a.snap.heatIndex;
      });
  }, [zones, sliderHour, currentChennaiHour, areaSearch]);

  // Initialize Leaflet map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: userCoords ? [userCoords.lat, userCoords.lng] : [13.06, 80.22],
      zoom: userCoords ? 15 : 12,
      minZoom: 10,
      maxZoom: 19,
      zoomControl: false,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    baseTileLayerRef.current = attachBaseLayer(map, null, 'street');
    shadeGroupRef.current = L.layerGroup().addTo(map);
    layersGroupRef.current = L.layerGroup().addTo(map);

    map.on('zoomend', () => {
      setMapZoom(map.getZoom());
    });

    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      baseTileLayerRef.current = null;
      shadeGroupRef.current = null;
      layersGroupRef.current = null;
    };
  }, []);

  // Switch Street <-> Satellite tile layer
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    baseTileLayerRef.current = attachBaseLayer(map, baseTileLayerRef.current, mapStyle);
  }, [mapStyle]);

  // Fetch Shade Prediction overlay when enabled
  useEffect(() => {
    if (!layers.shadeEstimate) {
      setShadeError(null);
      return;
    }

    const controller = new AbortController();
    setShadeLoading(true);
    setShadeError(null);

    const parsedDate = new Date(departureInput);
    const iso = Number.isNaN(parsedDate.getTime())
      ? new Date().toISOString()
      : parsedDate.toISOString();

    fetchShadePrediction({
      lat: activeFocusCoords.lat,
      lng: activeFocusCoords.lng,
      radiusMeters: 420,
      departureTimeIso: iso,
      signal: controller.signal,
    })
      .then((res) => setShadeData(res))
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setShadeError(err?.message || 'Unable to compute shade overlay.');
      })
      .finally(() => setShadeLoading(false));

    return () => controller.abort();
  }, [layers.shadeEstimate, departureInput, activeFocusCoords.lat, activeFocusCoords.lng]);

  // Render Shade Estimate polygons, canopies & road segments
  useEffect(() => {
    const map = mapInstanceRef.current;
    const shadeGroup = shadeGroupRef.current;
    if (!map || !shadeGroup) return;

    shadeGroup.clearLayers();
    if (!layers.shadeEstimate || !shadeData) return;

    shadeData.buildingShadows.forEach((poly) => {
      const polygon = L.polygon(poly.coordinates, {
        color: '#312e81',
        fillColor: '#1e1b4b',
        fillOpacity: poly.source === 'footprint-inferred' ? 0.34 : 0.42,
        weight: 1,
        dashArray: '3 3',
      });
      polygon.bindPopup(
        `<div style="min-width:170px;">
          <div style="font-size:11px;font-weight:800;color:#4338ca;text-transform:uppercase;">Estimated Building Shadow</div>
          <div style="font-size:12px;margin-top:4px;">~${poly.heightMeters}m height · SunCalc estimate</div>
        </div>`
      );
      shadeGroup.addLayer(polygon);
    });

    shadeData.treeCanopies.forEach((tree) => {
      const isRelief = tree.source === 'relief-shade';
      const stroke = isRelief ? '#0f766e' : '#15803d';
      const fill = isRelief ? '#14b8a6' : '#16a34a';
      const canopy = L.circle([tree.lat, tree.lng], {
        radius: tree.radiusMeters,
        color: stroke,
        fillColor: fill,
        fillOpacity: 0.25,
        weight: 1,
        dashArray: '2 4',
      });
      shadeGroup.addLayer(canopy);
    });

    shadeData.roadSegments.forEach((seg) => {
      const segColor =
        seg.classification === 'shaded'
          ? '#0f766e'
          : seg.classification === 'partial'
            ? '#d97706'
            : '#dc2626';
      const polyline = L.polyline(seg.coordinates, {
        color: segColor,
        weight: seg.classification === 'shaded' ? 5 : 3.5,
        opacity: 0.85,
      });
      shadeGroup.addLayer(polyline);
    });
  }, [layers.shadeEstimate, shadeData]);

  // Render Heat Risk Area Circles, User Position Circle, and Clustered Relief Points
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layerGroup = layersGroupRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();

    // 1. Heat Risk Area Circles (live-updated by TimeSlider)
    if (layers.heatRisk) {
      zones.forEach((zone) => {
        const snap = getZoneSnapshotAtHour(zone, sliderHour, currentChennaiHour);
        const circleColor = getRiskHexFromHeatIndex(snap.heatIndex);
        const isSelected = zone.id === selectedZoneId && !userCoords;

        const circle = L.circle([zone.lat, zone.lng], {
          color: circleColor,
          fillColor: circleColor,
          fillOpacity: isSelected ? 0.34 : 0.22,
          weight: isSelected ? 3 : 2,
          radius: 1350,
        });

        const labelText = lang === 'ta' ? zone.name_ta : zone.name;
        const markerHtml = `
          <div style="
            background-color: #0B3B3C;
            color: #ffffff;
            font-weight: 800;
            font-size: 12px;
            border-radius: 9999px;
            padding: 4px 10px 4px 6px;
            box-shadow: 0 4px 12px rgba(11,59,60,0.38);
            border: 2px solid ${circleColor};
            display: inline-flex;
            align-items: center;
            gap: 6px;
            white-space: nowrap;
            cursor: pointer;
          ">
            <span style="
              background:${circleColor};
              color:#ffffff;
              font-weight:900;
              border-radius:9999px;
              padding: 1px 6px;
              font-size: 11px;
            ">${Math.round(snap.heatIndex)}°</span>
            <span>${labelText}</span>
          </div>
        `;

        const zoneIcon = L.divIcon({
          className: 'custom-heat-pin',
          html: markerHtml,
          iconSize: [120, 28],
          iconAnchor: [60, 14],
        });

        const marker = L.marker([zone.lat, zone.lng], { icon: zoneIcon });

        const handleSelect = () => {
          onSelectZone(zone.id);
          setShowUserLocationCard(false);
          setSelectedZoneInfo(zone);
          map.flyTo([zone.lat, zone.lng], Math.max(map.getZoom(), 13), { duration: 0.45 });
        };

        circle.on('click', handleSelect);
        marker.on('click', handleSelect);

        layerGroup.addLayer(circle);
        layerGroup.addLayer(marker);
      });
    }

    // 2. User Position — Single clear 500m circle with Heat Index label
    if (userCoords && locationWeather) {
      const userSnap = getUserSnapshotAtHour(locationWeather, sliderHour, currentChennaiHour);
      const circleColor = getRiskHexFromHeatIndex(userSnap.heatIndex);
      const roundedHI = Math.round(userSnap.heatIndex);

      const userCircle = L.circle([userCoords.lat, userCoords.lng], {
        color: circleColor,
        fillColor: circleColor,
        fillOpacity: 0.3,
        weight: 3,
        radius: 500,
      });

      const handleTapCircle = () => {
        setSelectedZoneInfo(null);
        setShowUserLocationCard(true);
      };

      userCircle.on('click', handleTapCircle);
      layerGroup.addLayer(userCircle);

      const centerOverlayHtml = `
        <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-50%);cursor:pointer;">
          <div style="
            background:#0B3B3C;
            color:#ffffff;
            font-size:11px;
            font-weight:800;
            padding:3px 9px;
            border-radius:9999px;
            border:2px solid #ffffff;
            box-shadow:0 3px 10px rgba(0,0,0,0.35);
            white-space:nowrap;
            margin-bottom:4px;
          ">
            ${lang === 'ta' ? 'நீங்கள் இங்கே' : 'You'} · ${roundedHI}°C
          </div>
          <div style="
            width:14px;
            height:14px;
            border-radius:50%;
            background:${circleColor};
            border:3px solid #ffffff;
            box-shadow:0 0 0 4px rgba(11,59,60,0.28);
          "></div>
        </div>
      `;

      const centerIcon = L.divIcon({
        className: 'user-center-heat-marker',
        html: centerOverlayHtml,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });

      const centerMarker = L.marker([userCoords.lat, userCoords.lng], {
        icon: centerIcon,
        zIndexOffset: 1000,
      });
      centerMarker.on('click', handleTapCircle);
      layerGroup.addLayer(centerMarker);
    }

    // 3. Relief Points filtered by independent layer toggles + zoom clustering
    const visibleRelief = reliefPoints.filter((rp) => {
      if (rp.type === 'shade') return layers.shadePoints;
      if (rp.type === 'water') return layers.waterPoints;
      if (rp.type === 'cooling') return layers.coolingPoints;
      return false;
    });

    const clustered = clusterReliefPoints(visibleRelief, mapZoom);

    clustered.forEach((item) => {
      if (item.kind === 'cluster') {
        const clusterIcon = L.divIcon({
          className: 'relief-cluster-pin',
          html: `
            <div style="
              background:#0B3B3C;
              color:#ffffff;
              width:34px;
              height:34px;
              border-radius:9999px;
              display:flex;
              align-items:center;
              justify-content:center;
              font-size:12px;
              font-weight:800;
              border:2.5px solid #ffffff;
              box-shadow:0 4px 12px rgba(11,59,60,0.4);
              cursor:pointer;
            ">
              +${item.points.length}
            </div>
          `,
          iconSize: [34, 34],
          iconAnchor: [17, 17],
        });
        const marker = L.marker([item.lat, item.lng], { icon: clusterIcon });
        marker.on('click', () => {
          map.flyTo([item.lat, item.lng], Math.min(16, map.getZoom() + 2), { duration: 0.4 });
        });
        layerGroup.addLayer(marker);
        return;
      }

      const rp = item.point;
      const bgColor =
        rp.type === 'shade' ? '#16A34A' : rp.type === 'cooling' ? '#4F46E5' : '#0284C7';
      const svgIcon =
        rp.type === 'shade'
          ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12a10.06 10.06 1 0 0-20 0Z"/><path d="M12 12v8a2 2 0 0 0 4 0"/></svg>'
          : rp.type === 'cooling'
            ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="2" x2="22" y1="12" y2="12"/><line x1="12" x2="12" y1="2" y2="22"/><path d="m20 16-4-4 4-4"/><path d="m4 8 4 4-4 4"/></svg>'
            : '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>';

      const pointIcon = L.divIcon({
        className: 'relief-pin',
        html: `
          <div style="
            background:${bgColor};
            width:28px;
            height:28px;
            border-radius:9999px;
            display:flex;
            align-items:center;
            justify-content:center;
            box-shadow:0 3px 8px rgba(0,0,0,0.35);
            border:2px solid #ffffff;
            cursor:pointer;
          ">${svgIcon}</div>
        `,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

      const pointMarker = L.marker([rp.lat, rp.lng], { icon: pointIcon });
      pointMarker.bindPopup(`
        <div style="min-width:200px;">
          <div style="font-size:11px;font-weight:800;color:${bgColor};text-transform:uppercase;">
            ${rp.type} · ${rp.verified ? (lang === 'ta' ? 'பட்டியலிடப்பட்ட இடம்' : 'Listed Relief Point') : (lang === 'ta' ? 'சமூக இடம்' : 'Community Spot')}
          </div>
          <div style="font-size:14px;font-weight:800;color:#0B2627;margin-top:3px;">
            ${lang === 'ta' ? rp.name_ta : rp.name}
          </div>
          <p style="font-size:12px;color:#475569;margin:4px 0 8px 0;">
            ${lang === 'ta' ? rp.address_ta : rp.address}
          </p>
          <a
            href="https://www.google.com/maps/dir/?api=1&destination=${rp.lat},${rp.lng}"
            target="_blank"
            rel="noopener noreferrer"
            style="display:block;text-align:center;background:#0B3B3C;color:#ffffff;padding:8px 10px;border-radius:10px;font-size:12px;font-weight:800;text-decoration:none;"
          >
            ${lang === 'ta' ? 'வழி காட்டுக' : 'Get Directions'} →
          </a>
        </div>
      `);
      layerGroup.addLayer(pointMarker);
    });
  }, [
    zones,
    reliefPoints,
    selectedZoneId,
    layers,
    sliderHour,
    currentChennaiHour,
    mapZoom,
    userCoords,
    locationWeather,
    lang,
    onSelectZone,
  ]);

  // Center map on GPS or selected zone changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (userCoords) {
      map.setView([userCoords.lat, userCoords.lng], layers.shadeEstimate ? 16 : 15, {
        animate: true,
      });
      setSelectedZoneInfo(null);
      return;
    }

    setShowUserLocationCard(false);
    if (layers.shadeEstimate) {
      const zone = zones.find((z) => z.id === selectedZoneId);
      if (zone) {
        map.setView([zone.lat, zone.lng], 16, { animate: true });
      }
    }
  }, [userCoords, selectedZoneId, zones, layers.shadeEstimate]);

  const effectiveIsLive =
    userCoords && locationWeatherStatus ? locationWeatherStatus.isLive : weatherStatus.isLive;
  const effectiveBadgeText =
    userCoords && locationWeatherStatus
      ? locationWeatherStatus.isLive
        ? `Live · ${locationWeatherStatus.updatedTimeStr}`
        : 'Offline'
      : weatherStatus.isLive
        ? `Live${weatherStatus.lastUpdatedTimeStr ? ` · ${weatherStatus.lastUpdatedTimeStr}` : ''}`
        : 'Offline';

  const userSnapshot = locationWeather
    ? getUserSnapshotAtHour(locationWeather, sliderHour, currentChennaiHour)
    : null;
  const userSaferHours = locationWeather
    ? locationWeather.hourly
        .filter((h) => h.hour_num >= 6 && h.hour_num <= 22 && h.heat_index < 33)
        .map((h) => h.hour)
    : [];

  const activeZoneSheetSnap = selectedZoneInfo
    ? getZoneSnapshotAtHour(selectedZoneInfo, sliderHour, currentChennaiHour)
    : null;

  const nearestForSheet = useMemo(() => {
    if (showUserLocationCard && userCoords) {
      return findNearestShadeOrWater(userCoords.lat, userCoords.lng, reliefPoints);
    }
    if (selectedZoneInfo) {
      return findNearestShadeOrWater(selectedZoneInfo.lat, selectedZoneInfo.lng, reliefPoints);
    }
    return null;
  }, [showUserLocationCard, userCoords, selectedZoneInfo, reliefPoints]);

  const setPresetTime = (offsetMinutes: number | 'noon') => {
    setIsAutoDaytimePreview(false);
    if (offsetMinutes === 'noon') {
      setDepartureInput(toLocalDateTimeInputValue(getNextChennaiMiddaySunDate(new Date())));
      return;
    }
    const base = new Date();
    base.setMinutes(base.getMinutes() + offsetMinutes);
    setDepartureInput(toLocalDateTimeInputValue(base));
  };

  const focusZoneFromPanel = (zone: ZoneDetail) => {
    onSelectZone(zone.id);
    setShowUserLocationCard(false);
    setSelectedZoneInfo(zone);
    mapInstanceRef.current?.flyTo([zone.lat, zone.lng], 13, { duration: 0.45 });
  };

  const sheetOpen = Boolean(
    (showUserLocationCard && userCoords && locationWeather && userSnapshot) ||
      (selectedZoneInfo && activeZoneSheetSnap)
  );

  return (
    <div className="relative w-full h-full flex overflow-hidden bg-[var(--hg-bg)]">
      {/* Desktop Left Side Panel: Risk-Ranked Chennai Areas */}
      <aside
        aria-label={lang === 'ta' ? 'ஆபத்து வாரியாக பகுதிகள்' : 'Areas ranked by heat risk'}
        className="hidden lg:flex flex-col w-80 xl:w-96 shrink-0 border-r border-[var(--hg-border)] bg-[var(--hg-surface)] z-20"
      >
        <div className="p-4 border-b border-[var(--hg-border)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[var(--hg-text)]">
                {lang === 'ta' ? 'சென்னை வெப்பப் பகுதிகள்' : 'Chennai Heat Areas'}
              </h2>
              <p className="text-xs text-[var(--hg-text-muted)]">
                {lang === 'ta'
                  ? `ஆபத்து வாரியாக · ${formatHour12(sliderHour)}`
                  : `Ranked by risk · ${formatHour12(sliderHour)}`}
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border ${
                effectiveIsLive
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                  : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
              }`}
            >
              {effectiveIsLive ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              <span>{effectiveIsLive ? 'Live' : 'Offline'}</span>
            </span>
          </div>

          <div className="relative">
            <Search
              className="w-4 h-4 text-[var(--hg-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              strokeWidth={1.75}
            />
            <input
              type="text"
              value={areaSearch}
              onChange={(e) => setAreaSearch(e.target.value)}
              placeholder={lang === 'ta' ? 'பகுதி அல்லது வார்டு தேடு...' : 'Filter area or ward...'}
              aria-label={lang === 'ta' ? 'பகுதி தேடு' : 'Filter Chennai area'}
              className="w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-sm text-[var(--hg-text)] placeholder:text-[var(--hg-text-muted)]"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2 pb-24 scrollbar-thin">
          {rankedZones.map(({ zone, snap }) => {
            const isSelected = selectedZoneId === zone.id && !userCoords;
            const token = getRiskToken(snap.risk);
            return (
              <button
                key={zone.id}
                type="button"
                onClick={() => focusZoneFromPanel(zone)}
                className={`w-full min-h-[72px] p-3.5 rounded-2xl border text-left transition cursor-pointer flex items-center justify-between gap-3 ${token.borderAccentClass} ${
                  isSelected
                    ? 'bg-[var(--hg-action-bg)] text-[var(--hg-action-text)] border-[var(--hg-action-bg)] shadow-sm'
                    : 'bg-[var(--hg-surface)] border-[var(--hg-border)] hover:bg-[var(--hg-surface-muted)] text-[var(--hg-text)]'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-extrabold truncate">
                    {lang === 'ta' ? zone.name_ta : zone.name}
                  </p>
                  <div className="flex items-center gap-2">
                    <RiskBadge risk={snap.risk} lang={lang} compact onDarkHero={isSelected} />
                    <span
                      className={`text-xs tabular-nums ${
                        isSelected ? 'text-slate-200' : 'text-[var(--hg-text-muted)]'
                      }`}
                    >
                      Ward {zone.ward_no}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                  <div className="text-right">
                    <span className="text-xl font-extrabold block leading-none">
                      {Math.round(snap.heatIndex)}°
                    </span>
                    <span
                      className={`text-[11px] ${
                        isSelected ? 'text-slate-300' : 'text-[var(--hg-text-muted)]'
                      }`}
                    >
                      {snap.temp}° · {snap.humidity}%
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 opacity-60" strokeWidth={1.75} />
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* FULL-SCREEN LIVE MAP STAGE */}
      <div className="relative flex-1 h-full">
        <div ref={mapContainerRef} className="w-full h-full z-0" />

        {/* Floating Top Search / Area Pill + GPS Button (Mobile & Tablet; quick jump on Desktop) */}
        <div className="absolute top-3 left-3 right-3 lg:left-4 lg:right-auto lg:w-[420px] z-10 flex items-center gap-2">
          <div className="hg-glass rounded-full px-3.5 py-1 flex items-center gap-2 flex-1 min-w-0">
            <Search className="w-4 h-4 text-[var(--hg-text-muted)] shrink-0" strokeWidth={1.75} />
            <label htmlFor="map-area-pill-select" className="sr-only">
              {lang === 'ta' ? 'பகுதியைத் தேர்ந்தெடு' : 'Jump to Chennai area'}
            </label>
            <select
              id="map-area-pill-select"
              value={userCoords ? '__gps__' : selectedZoneId}
              onChange={(e) => {
                if (e.target.value === '__gps__') return;
                const found = zones.find((z) => z.id === e.target.value);
                if (found) focusZoneFromPanel(found);
              }}
              className="w-full min-h-[44px] bg-transparent text-sm font-bold text-[var(--hg-text)] focus:outline-none cursor-pointer truncate"
            >
              {userCoords && (
                <option value="__gps__" className="bg-[var(--hg-surface)] text-[var(--hg-text)]">
                  {lang === 'ta' ? 'உங்கள் இருப்பிடம் (GPS)' : 'Your location (GPS)'}
                </option>
              )}
              {zones.map((z) => (
                <option
                  key={z.id}
                  value={z.id}
                  className="bg-[var(--hg-surface)] text-[var(--hg-text)]"
                >
                  {lang === 'ta' ? z.name_ta : z.name} (Ward {z.ward_no})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={onLocateMe}
            disabled={isLocating}
            aria-label={lang === 'ta' ? 'என் இருப்பிடம்' : 'Use my location'}
            title={lang === 'ta' ? 'என் இருப்பிடம்' : 'Use my location'}
            className="hg-glass min-h-[48px] min-w-[48px] px-3.5 rounded-full inline-flex items-center justify-center gap-1.5 text-sm font-extrabold text-[var(--hg-text)] hover:bg-[var(--hg-surface)] transition cursor-pointer disabled:opacity-50 shrink-0"
          >
            <LocateFixed
              className={`w-5 h-5 text-sky-600 dark:text-sky-400 ${isLocating ? 'animate-spin' : ''}`}
              strokeWidth={2}
            />
            <span className="hidden sm:inline">
              {isLocating
                ? lang === 'ta'
                  ? 'தேடுகிறது...'
                  : 'Locating...'
                : lang === 'ta'
                  ? 'என் இடம்'
                  : 'Locate'}
            </span>
          </button>
        </div>

        {/* Top-Right Floating LayerControl + CoolRoute Shortcut */}
        <div className="absolute top-[68px] lg:top-3 right-3 z-20 flex flex-col items-end gap-2">
          <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full hg-glass text-xs font-bold text-[var(--hg-text)]">
            {effectiveIsLive ? (
              <Wifi className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            )}
            <span>{effectiveBadgeText}</span>
          </div>

          <LayerControl
            layers={layers}
            onToggleLayer={toggleLayer}
            mapStyle={mapStyle}
            onChangeMapStyle={setMapStyle}
            lang={lang}
          />

          <button
            type="button"
            onClick={() => onNavigateTab('coolroute')}
            className="min-h-[44px] sm:min-h-[48px] px-3.5 sm:px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold shadow-lg inline-flex items-center gap-2 transition cursor-pointer"
          >
            <Route className="w-4 h-4" strokeWidth={2} />
            <span>{lang === 'ta' ? 'குளிர் வழி' : 'CoolRoute'}</span>
          </button>
        </div>

        {/* Floating Risk Legend (collapsible pill on mobile so 360px map canvas stays open) */}
        <div className="absolute top-[68px] left-3 z-10 space-y-2 max-w-[205px] sm:max-w-[235px]">
          <button
            type="button"
            onClick={() => setShowMobileLegend((v) => !v)}
            aria-expanded={showMobileLegend}
            className="sm:hidden hg-glass min-h-[44px] px-3.5 rounded-full text-xs font-extrabold text-[var(--hg-text)] inline-flex items-center gap-2 shadow-sm cursor-pointer"
          >
            <span className="inline-flex items-center gap-0.5" aria-hidden="true">
              <span className="w-2 h-2 rounded-full bg-[#15803D]" />
              <span className="w-2 h-2 rounded-full bg-[#D97706]" />
              <span className="w-2 h-2 rounded-full bg-[#DC2626]" />
            </span>
            <span>{lang === 'ta' ? 'வழிகாட்டி' : 'Legend'}</span>
          </button>

          <div
            aria-label={lang === 'ta' ? 'வெப்ப ஆபத்து வழிகாட்டி' : 'Heat risk legend'}
            className={`${showMobileLegend ? 'block' : 'hidden sm:block'} hg-glass rounded-[12px] px-3 py-2.5 text-xs space-y-1.5`}
          >
            <p className="font-extrabold text-xs text-[var(--hg-text)]">
              {lang === 'ta' ? 'வெப்ப ஆபத்து' : 'Heat Risk'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1 text-[11px] font-semibold text-[var(--hg-text-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#15803D] shrink-0" />
                {lang === 'ta' ? 'குறைவு <32°' : 'Low <32°'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#D97706] shrink-0" />
                {lang === 'ta' ? 'மிதம் 32–36°' : 'Mod 32–36°'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#EA580C] shrink-0" />
                {lang === 'ta' ? 'அதிகம் 36–41°' : 'High 36–41°'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626] shrink-0" />
                {lang === 'ta' ? 'தீவிரம் >41°' : 'Extreme >41°'}
              </span>
            </div>
          </div>

          {/* Shade Estimate Sub-Controls (only when Shade Estimate layer is toggled ON) */}
          {layers.shadeEstimate && (
            <div className="hg-glass rounded-2xl p-3 text-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-[var(--hg-text)]">Shade Estimate (SunCalc)</span>
                {shadeLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-500" />}
              </div>
              <input
                type="datetime-local"
                value={departureInput}
                onChange={(e) => {
                  setIsAutoDaytimePreview(false);
                  setDepartureInput(e.target.value);
                }}
                aria-label="Shade estimate departure time"
                className="w-full min-h-[38px] rounded-lg border border-[var(--hg-border)] bg-[var(--hg-surface)] px-2 text-xs font-mono text-[var(--hg-text)]"
              />
              {isAutoDaytimePreview && (
                <p className="text-[11px] text-indigo-700 dark:text-indigo-300 font-semibold">
                  Previewing 12:30 PM IST sun angle.
                </p>
              )}
              <div className="flex flex-wrap gap-1">
                {([0, 60, 180, 'noon'] as const).map((preset) => (
                  <button
                    key={String(preset)}
                    type="button"
                    onClick={() => setPresetTime(preset)}
                    className="min-h-[32px] px-2 rounded-lg bg-[var(--hg-surface-muted)] text-[11px] font-bold text-[var(--hg-text)] cursor-pointer"
                  >
                    {preset === 0 ? 'Now' : preset === 'noon' ? '12:30 PM' : `+${preset / 60}h`}
                  </button>
                ))}
              </div>
              {shadeData && (
                <p className="text-[11px] text-[var(--hg-text-muted)] leading-snug">
                  {shadeData.sunPosition.solarLabel} · {shadeData.reliability.reason}
                </p>
              )}
              {shadeError && (
                <p className="text-[11px] text-red-600 dark:text-red-400 font-semibold">
                  {shadeError}
                </p>
              )}
            </div>
          )}

          {locationMessage && (
            <div className="hg-glass rounded-2xl p-3 text-xs font-semibold text-amber-900 dark:text-amber-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>{locationMessage.text}</span>
            </div>
          )}
        </div>

        {/* Bottom Floating TimeSlider (sits cleanly above BottomNav; shrinks left when desktop BottomSheet is open) */}
        <div
          className={`absolute bottom-3 left-3 right-14 sm:left-4 sm:right-auto z-10 transition-all duration-200 ${
            sheetOpen
              ? 'opacity-0 pointer-events-none xl:opacity-100 xl:pointer-events-auto xl:w-[340px]'
              : 'sm:w-[380px] md:w-[440px]'
          }`}
        >
          <TimeSlider
            selectedHour={sliderHour}
            currentHour={currentChennaiHour}
            onChangeHour={setSliderHour}
            onResetNow={() => setSliderHour(currentChennaiHour)}
            lang={lang}
          />
        </div>

        {/* BottomSheet for Tapped Area OR User Position */}
        <div className="absolute bottom-0 sm:bottom-3 left-0 right-0 sm:left-auto sm:right-14 sm:w-[380px] z-20">
          {showUserLocationCard && userCoords && locationWeather && userSnapshot && (
            <BottomSheet
              open
              onClose={() => setShowUserLocationCard(false)}
              subtitle={`${lang === 'ta' ? 'உங்கள் இருப்பிடம்' : 'Your location'} · 500 m · ${formatHour12(sliderHour)}`}
              title={`${userSnapshot.heatIndex}°C ${lang === 'ta' ? 'உணரப்படும் வெப்பம்' : 'Feels like'}`}
              headerBadge={<RiskBadge risk={userSnapshot.risk} lang={lang} compact />}
            >
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 tabular-nums">
                  <div className="p-3 rounded-xl bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] flex items-center gap-2.5">
                    <Thermometer className="w-5 h-5 text-amber-600 shrink-0" strokeWidth={1.75} />
                    <div>
                      <span className="text-xs text-[var(--hg-text-muted)] block">
                        {lang === 'ta' ? 'காற்று வெப்பம்' : 'Air temp'}
                      </span>
                      <span className="text-base font-extrabold text-[var(--hg-text)]">
                        {userSnapshot.temp}°C
                      </span>
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] flex items-center gap-2.5">
                    <Droplets className="w-5 h-5 text-sky-600 shrink-0" strokeWidth={1.75} />
                    <div>
                      <span className="text-xs text-[var(--hg-text-muted)] block">
                        {lang === 'ta' ? 'ஈரப்பதம்' : 'Humidity'}
                      </span>
                      <span className="text-base font-extrabold text-[var(--hg-text)]">
                        {userSnapshot.humidity}%
                      </span>
                    </div>
                  </div>
                </div>

                <div>
                  <p className="text-xs font-extrabold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5 mb-2">
                    <Clock className="w-4 h-4" strokeWidth={1.75} />
                    <span>{lang === 'ta' ? 'பாதுகாப்பான வேலை நேரம்' : 'Safer hours (6 AM – 10 PM)'}</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5 tabular-nums">
                    {userSaferHours.length > 0 ? (
                      userSaferHours.slice(0, 8).map((sh) => (
                        <span
                          key={sh}
                          className="px-2.5 py-1 rounded-full bg-emerald-600 text-white text-xs font-bold"
                        >
                          {formatClockTime(sh)}
                        </span>
                      ))
                    ) : (
                      <span className="text-sm text-[var(--hg-text-muted)]">
                        {lang === 'ta' ? 'அதிகாலை 6 AM – 8 AM மட்டும்' : 'Early morning only'}
                      </span>
                    )}
                  </div>
                </div>

                {nearestForSheet && (
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${nearestForSheet.point.lat},${nearestForSheet.point.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full min-h-[48px] px-4 rounded-[10px] bg-[var(--hg-action-bg)] hover:bg-[var(--hg-action-hover)] text-[var(--hg-action-text)] text-sm font-extrabold flex items-center justify-center gap-2 transition"
                  >
                    <Navigation className="w-4 h-4 shrink-0" strokeWidth={2} />
                    <span>
                      {lang === 'ta'
                        ? `அருகிலுள்ள நிழல்/நீர் வழி (${nearestForSheet.distanceKm} km)`
                        : `Directions to nearest ${nearestForSheet.point.type} (${nearestForSheet.distanceKm} km)`}
                    </span>
                  </a>
                )}
              </div>
            </BottomSheet>
          )}

          {selectedZoneInfo && activeZoneSheetSnap && !showUserLocationCard && (
            <BottomSheet
              open
              onClose={() => setSelectedZoneInfo(null)}
              subtitle={`Ward ${selectedZoneInfo.ward_no} · ${formatHour12(sliderHour)}`}
              title={lang === 'ta' ? selectedZoneInfo.name_ta : selectedZoneInfo.name}
              headerBadge={<RiskBadge risk={activeZoneSheetSnap.risk} lang={lang} compact />}
            >
              <div className="space-y-4">
                <div className="flex items-baseline justify-between gap-3 tabular-nums">
                  <div>
                    <span className="text-xs font-bold uppercase text-[var(--hg-text-muted)] block">
                      {lang === 'ta' ? 'உணரப்படும் வெப்பம்' : 'Feels like'}
                    </span>
                    <span className="text-4xl font-extrabold text-[var(--hg-text)]">
                      {activeZoneSheetSnap.heatIndex}°C
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-sm font-bold text-[var(--hg-text)]">
                    <span className="inline-flex items-center gap-1">
                      <Thermometer className="w-4 h-4 text-amber-600" strokeWidth={1.75} />
                      {activeZoneSheetSnap.temp}°C
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Droplets className="w-4 h-4 text-sky-600" strokeWidth={1.75} />
                      {activeZoneSheetSnap.humidity}%
                    </span>
                  </div>
                </div>

                {/* Safer Hours */}
                <div>
                  <p className="text-xs font-extrabold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5 mb-2">
                    <Clock className="w-4 h-4" strokeWidth={1.75} />
                    <span>{lang === 'ta' ? 'பாதுகாப்பான வேலை நேரம்' : 'Safer hours'}</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5 tabular-nums">
                    {selectedZoneInfo.safer_hours.length > 0 ? (
                      selectedZoneInfo.safer_hours.slice(0, 8).map((sh) => (
                        <span
                          key={sh}
                          className="px-2.5 py-1 rounded-full bg-emerald-600 text-white text-xs font-bold"
                        >
                          {formatClockTime(sh)}
                        </span>
                      ))
                    ) : (
                      <span className="text-sm text-[var(--hg-text-muted)]">
                        {lang === 'ta' ? 'அதிகாலை 6 AM – 8:30 AM மட்டும்' : 'Early morning only'}
                      </span>
                    )}
                  </div>
                </div>

                {/* Primary CTA: Directions to nearest shade or water */}
                <div className="space-y-2 pt-2 border-t border-[var(--hg-border)]">
                  {nearestForSheet && (
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${nearestForSheet.point.lat},${nearestForSheet.point.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[48px] px-4 rounded-[10px] bg-[var(--hg-action-bg)] hover:bg-[var(--hg-action-hover)] text-[var(--hg-action-text)] text-sm font-extrabold flex items-center justify-center gap-2 transition"
                    >
                      <Navigation className="w-4 h-4 shrink-0" strokeWidth={2} />
                      <span>
                        {lang === 'ta'
                          ? `அருகிலுள்ள நிழல்/நீர் வழி (${nearestForSheet.distanceKm} km)`
                          : `Directions to nearest shade or water (${nearestForSheet.distanceKm} km)`}
                      </span>
                    </a>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onNavigateTab('coolroute')}
                      className="min-h-[48px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer transition"
                    >
                      CoolRoute
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigateTab('nearby')}
                      className="min-h-[48px] px-3 rounded-xl bg-[var(--hg-surface-muted)] hover:bg-[var(--hg-border)] text-[var(--hg-text)] border border-[var(--hg-border)] text-sm font-bold cursor-pointer transition"
                    >
                      {lang === 'ta' ? 'இடங்கள்' : 'Nearby Spots'}
                    </button>
                  </div>
                </div>
              </div>
            </BottomSheet>
          )}
        </div>
      </div>
    </div>
  );
};
