import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  CoolRouteOption,
  CoolRouteProfileId,
  CoolRouteResponse,
  Language,
  MapBaseStyle,
  MonitoredLocation,
  ReliefPoint,
  ShadePredictionResponse,
  ZoneDetail,
} from '../../types';
import { fetchEnabledMonitoredLocationsFromFirestore } from '../../services/firebase';
import { fetchCoolRoutes, fetchShadePrediction } from '../../services/intelligenceApi';
import { attachBaseLayer } from '../../utils/mapTiles';
import {
  formatChennaiTimeLabel,
  getInitialSunDepartureState,
  getNextChennaiMiddaySunDate,
  toLocalDateTimeInputValue,
} from '../../utils/sunPreview';
import { Card, RiskBadge } from '../ui';
import { PlaceOption, PlaceSearchInput } from './PlaceSearchInput';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  ChevronDown,
  Clock,
  Droplets,
  ExternalLink,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Moon,
  Navigation,
  RefreshCw,
  Route,
  Satellite,
  ShieldAlert,
  Sun,
  Umbrella,
} from 'lucide-react';

interface Props {
  zones: ZoneDetail[];
  reliefPoints: ReliefPoint[];
  selectedZoneId: string;
  userCoords: { lat: number; lng: number } | null;
  onLocateMe: () => void;
  isLocating: boolean;
  lang: Language;
}

function formatDistance(meters: number): string {
  if (meters >= 1000) return `${(meters / 1000).toFixed(2)} km`;
  return `${Math.round(meters)} m`;
}

const ROUTE_COLORS: Record<CoolRouteProfileId, string> = {
  fastest: '#D97706',
  'most-shaded': '#16A34A',
  balanced: '#0284C7',
};

function getEstimationModeMeta(mode: CoolRouteOption['estimationMode'] | undefined) {
  if (mode === 'measured-osm') {
    return {
      label: 'Estimated (OSM Heights + Canopy)',
      shortLabel: 'OSM Measured',
      badgeClass:
        'bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800',
    };
  }
  if (mode === 'inferred-footprint-and-canopy') {
    return {
      label: 'Estimated (Inferred 8–12m Buildings + Canopy)',
      shortLabel: 'Inferred + Relief',
      badgeClass:
        'bg-indigo-50 text-indigo-900 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-200 dark:border-indigo-800',
    };
  }
  return {
    label: 'Fallback Estimate (Sun Angle + Verified Relief)',
    shortLabel: 'Fallback Estimate',
    badgeClass:
      'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800',
  };
}

export const WorkerCoolRoute: React.FC<Props> = ({
  zones,
  reliefPoints,
  selectedZoneId,
  userCoords,
  onLocateMe,
  isLocating,
  lang,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const baseTileLayerRef = useRef<L.Layer | null>(null);
  const shadeGroupRef = useRef<L.LayerGroup | null>(null);
  const routeGroupRef = useRef<L.LayerGroup | null>(null);
  const reliefGroupRef = useRef<L.LayerGroup | null>(null);
  const pendingGpsOriginRef = useRef<boolean>(false);

  const [firestoreLocations, setFirestoreLocations] = useState<MonitoredLocation[]>([]);

  useEffect(() => {
    fetchEnabledMonitoredLocationsFromFirestore().then(setFirestoreLocations);
  }, []);

  const placeOptions = useMemo<PlaceOption[]>(() => {
    const list: PlaceOption[] = [];
    if (userCoords) {
      list.push({
        id: 'gps:current',
        label: lang === 'ta' ? 'என் இருப்பிடம் (GPS)' : 'Your current GPS location',
        group: 'GPS',
        lat: userCoords.lat,
        lng: userCoords.lng,
      });
    }
    zones.forEach((z) => {
      list.push({
        id: `zone:${z.id}`,
        label: `${lang === 'ta' ? z.name_ta : z.name} (Ward ${z.ward_no})`,
        group: 'Chennai Zones',
        lat: z.lat,
        lng: z.lng,
      });
    });
    firestoreLocations.forEach((ml) => {
      if (!zones.some((z) => z.id === ml.locationId)) {
        list.push({
          id: `fs:${ml.locationId}`,
          label: `${lang === 'ta' ? ml.name_ta || ml.name : ml.name} (${ml.region || 'TN'})`,
          group: 'Monitored Locations',
          lat: ml.lat,
          lng: ml.lng,
        });
      }
    });
    reliefPoints.forEach((rp) => {
      list.push({
        id: `rp:${rp.id}`,
        label: `${lang === 'ta' ? rp.name_ta : rp.name} (${rp.type.toUpperCase()})`,
        group: 'Relief Spots',
        lat: rp.lat,
        lng: rp.lng,
      });
    });
    return list;
  }, [userCoords, zones, firestoreLocations, reliefPoints, lang]);

  const defaultOrigin = useMemo(() => {
    if (userCoords) {
      return {
        id: 'gps:current',
        lat: userCoords.lat,
        lng: userCoords.lng,
        label: 'Your location',
      };
    }
    const z = zones.find((item) => item.id === selectedZoneId) || zones[0];
    return z
      ? { id: `zone:${z.id}`, lat: z.lat, lng: z.lng, label: z.name }
      : { id: 'zone:t-nagar', lat: 13.0418, lng: 80.2341, label: 'T. Nagar' };
  }, [userCoords, zones, selectedZoneId]);

  const defaultDest = useMemo(() => {
    const candidates = reliefPoints
      .filter((rp) => rp.type === 'shade' || rp.type === 'water' || rp.type === 'cooling')
      .map((rp) => {
        const dLat = (rp.lat - defaultOrigin.lat) * 111320;
        const dLng =
          (rp.lng - defaultOrigin.lng) *
          111320 *
          Math.cos((defaultOrigin.lat * Math.PI) / 180);
        return { rp, dist: Math.hypot(dLat, dLng) };
      })
      .sort((a, b) => Math.abs(a.dist - 1200) - Math.abs(b.dist - 1200));

    if (candidates[0]) {
      return {
        id: `rp:${candidates[0].rp.id}`,
        lat: candidates[0].rp.lat,
        lng: candidates[0].rp.lng,
        label: candidates[0].rp.name,
      };
    }
    return {
      id: 'zone:guindy',
      lat: 13.0067,
      lng: 80.2206,
      label: 'Guindy Industrial',
    };
  }, [reliefPoints, defaultOrigin.lat, defaultOrigin.lng]);

  const [originPoint, setOriginPoint] = useState(defaultOrigin);
  const [destPoint, setDestPoint] = useState(defaultDest);
  const [pickMode, setPickMode] = useState<'none' | 'origin' | 'destination'>('none');

  const initialSun = useMemo(() => getInitialSunDepartureState(), []);
  const [departureInput, setDepartureInput] = useState<string>(initialSun.departureInput);
  const [isAutoDaytimePreview, setIsAutoDaytimePreview] = useState<boolean>(
    initialSun.isAutoDaytimePreview
  );
  const [mapStyle, setMapStyle] = useState<MapBaseStyle>('street');
  const [showShadeOverlay, setShowShadeOverlay] = useState<boolean>(true);
  const [showReliefMarkers, setShowReliefMarkers] = useState<boolean>(true);

  const [routeResult, setRouteResult] = useState<CoolRouteResponse | null>(null);
  const [shadeOverlay, setShadeOverlay] = useState<ShadePredictionResponse | null>(null);
  const [selectedProfile, setSelectedProfile] = useState<CoolRouteProfileId>('most-shaded');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedStopList, setExpandedStopList] = useState<CoolRouteProfileId | null>(null);
  const [showDepartureOptions, setShowDepartureOptions] = useState<boolean>(false);
  const [showReliabilityDetails, setShowReliabilityDetails] = useState<boolean>(false);

  useEffect(() => {
    if (userCoords && (originPoint.id === 'gps:current' || pendingGpsOriginRef.current)) {
      pendingGpsOriginRef.current = false;
      setOriginPoint({
        id: 'gps:current',
        lat: userCoords.lat,
        lng: userCoords.lng,
        label: lang === 'ta' ? 'என் இருப்பிடம் (GPS)' : 'Your location (GPS)',
      });
    }
  }, [userCoords, originPoint.id, lang]);

  const runCoolRouteCalculation = async (
    o = originPoint,
    d = destPoint,
    depStr = departureInput,
    signal?: AbortSignal
  ) => {
    setLoading(true);
    setError(null);
    const parsed = new Date(depStr);
    const iso = Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
    const midLat = (o.lat + d.lat) / 2;
    const midLng = (o.lng + d.lng) / 2;

    try {
      const [routesRes, shadeRes] = await Promise.all([
        fetchCoolRoutes({
          origin: { lat: o.lat, lng: o.lng, label: o.label },
          destination: { lat: d.lat, lng: d.lng, label: d.label },
          departureTimeIso: iso,
          signal,
        }),
        fetchShadePrediction({
          lat: midLat,
          lng: midLng,
          radiusMeters: 520,
          departureTimeIso: iso,
          signal,
        }),
      ]);
      setRouteResult(routesRes);
      setShadeOverlay(shadeRes);
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      setError(err?.message || 'Unable to compute CoolRoutes right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    runCoolRouteCalculation(originPoint, destPoint, departureInput, controller.signal);
    return () => controller.abort();
  }, [originPoint.lat, originPoint.lng, destPoint.lat, destPoint.lng, departureInput]);

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [originPoint.lat, originPoint.lng],
      zoom: 15,
      minZoom: 11,
      maxZoom: 19,
    });

    baseTileLayerRef.current = attachBaseLayer(map, null, 'street');
    shadeGroupRef.current = L.layerGroup().addTo(map);
    routeGroupRef.current = L.layerGroup().addTo(map);
    reliefGroupRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      baseTileLayerRef.current = null;
      shadeGroupRef.current = null;
      routeGroupRef.current = null;
      reliefGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const onClick = (e: L.LeafletMouseEvent) => {
      if (pickMode === 'none') return;
      const lat = Number(e.latlng.lat.toFixed(5));
      const lng = Number(e.latlng.lng.toFixed(5));
      if (pickMode === 'origin') {
        setOriginPoint({
          id: 'custom:origin',
          lat,
          lng,
          label: `Pinned Start (${lat.toFixed(3)}, ${lng.toFixed(3)})`,
        });
      } else {
        setDestPoint({
          id: 'custom:dest',
          lat,
          lng,
          label: `Pinned Destination (${lat.toFixed(3)}, ${lng.toFixed(3)})`,
        });
      }
      setPickMode('none');
    };

    map.on('click', onClick);
    return () => {
      map.off('click', onClick);
    };
  }, [pickMode]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    baseTileLayerRef.current = attachBaseLayer(map, baseTileLayerRef.current, mapStyle);
  }, [mapStyle]);

  useEffect(() => {
    const group = shadeGroupRef.current;
    if (!group) return;
    group.clearLayers();
    if (!showShadeOverlay || !shadeOverlay) return;

    shadeOverlay.buildingShadows.forEach((poly) => {
      const polygon = L.polygon(poly.coordinates, {
        color: '#312e81',
        fillColor: '#1e1b4b',
        fillOpacity: poly.source === 'footprint-inferred' ? 0.3 : 0.38,
        weight: 1,
        dashArray: '3 3',
      });
      group.addLayer(polygon);
    });

    shadeOverlay.treeCanopies.forEach((tree) => {
      const isRelief = tree.source === 'relief-shade';
      const stroke = isRelief ? '#0f766e' : '#15803d';
      const fill = isRelief ? '#14b8a6' : '#16a34a';
      const circle = L.circle([tree.lat, tree.lng], {
        radius: tree.radiusMeters,
        color: stroke,
        fillColor: fill,
        fillOpacity: 0.24,
        weight: 1,
      });
      group.addLayer(circle);
    });
  }, [showShadeOverlay, shadeOverlay]);

  useEffect(() => {
    const group = reliefGroupRef.current;
    if (!group) return;
    group.clearLayers();
    if (!showReliefMarkers) return;

    reliefPoints.forEach((rp) => {
      const bg = rp.type === 'shade' ? '#16A34A' : rp.type === 'cooling' ? '#4F46E5' : '#0284C7';
      const icon = L.divIcon({
        className: 'coolroute-relief-pin',
        html: `<div style="background:${bg};color:white;width:22px;height:22px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:800;border:2px solid white;box-shadow:0 2px 5px rgba(0,0,0,0.35);">${rp.type[0].toUpperCase()}</div>`,
        iconSize: [22, 22],
        iconAnchor: [11, 11],
      });
      const marker = L.marker([rp.lat, rp.lng], { icon });
      marker.bindPopup(
        `<div style="min-width:165px;">
          <div style="font-size:10px;font-weight:800;color:${bg};text-transform:uppercase;">Verified ${rp.type}</div>
          <div style="font-size:13px;font-weight:800;margin-top:2px;">${lang === 'ta' ? rp.name_ta : rp.name}</div>
          <div style="font-size:11px;color:#475569;margin-top:2px;">${lang === 'ta' ? rp.address_ta : rp.address}</div>
        </div>`
      );
      group.addLayer(marker);
    });
  }, [showReliefMarkers, reliefPoints, lang]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = routeGroupRef.current;
    if (!map || !group) return;
    group.clearLayers();

    if (routeResult && routeResult.routes.length > 0) {
      const ordered = [...routeResult.routes].sort((a, b) =>
        a.profile === selectedProfile ? 1 : b.profile === selectedProfile ? -1 : 0
      );

      ordered.forEach((route) => {
        const isActive = route.profile === selectedProfile;
        const color = ROUTE_COLORS[route.profile];
        const poly = L.polyline(route.coordinates, {
          color,
          weight: isActive ? 6.5 : 3.5,
          opacity: isActive ? 0.95 : 0.55,
          dashArray: isActive ? undefined : '6 6',
        });
        poly.on('click', () => setSelectedProfile(route.profile));
        group.addLayer(poly);
      });
    }

    const startIcon = L.divIcon({
      className: 'coolroute-start-pin',
      html: `<div style="background:#0B3B3C;color:#fff;font-size:11px;font-weight:800;padding:3px 8px;border-radius:9999px;border:2px solid #15803D;white-space:nowrap;box-shadow:0 3px 8px rgba(7,39,40,0.35);">START</div>`,
      iconSize: [52, 24],
      iconAnchor: [26, 12],
    });
    const endIcon = L.divIcon({
      className: 'coolroute-end-pin',
      html: `<div style="background:#0B3B3C;color:#fff;font-size:11px;font-weight:800;padding:3px 8px;border-radius:9999px;border:2px solid #B91C1C;white-space:nowrap;box-shadow:0 3px 8px rgba(7,39,40,0.35);">GOAL</div>`,
      iconSize: [48, 24],
      iconAnchor: [24, 12],
    });

    group.addLayer(
      L.marker([originPoint.lat, originPoint.lng], { icon: startIcon, zIndexOffset: 900 })
    );
    group.addLayer(
      L.marker([destPoint.lat, destPoint.lng], { icon: endIcon, zIndexOffset: 900 })
    );

    const bounds = L.latLngBounds(
      [originPoint.lat, originPoint.lng],
      [destPoint.lat, destPoint.lng]
    );
    if (routeResult) {
      routeResult.routes.forEach((r) => r.coordinates.forEach((c) => bounds.extend(c)));
    }
    map.fitBounds(bounds.pad(0.22), { maxZoom: 16 });
  }, [routeResult, selectedProfile, originPoint, destPoint]);

  const activeRoute: CoolRouteOption | null = useMemo(() => {
    if (!routeResult) return null;
    return (
      routeResult.routes.find((r) => r.profile === selectedProfile) ||
      routeResult.routes[0] ||
      null
    );
  }, [routeResult, selectedProfile]);

  const setPresetDeparture = (offsetMins: number | 'noon') => {
    setIsAutoDaytimePreview(false);
    if (offsetMins === 'noon') {
      setDepartureInput(toLocalDateTimeInputValue(getNextChennaiMiddaySunDate(new Date())));
      return;
    }
    const base = new Date();
    base.setMinutes(base.getMinutes() + offsetMins);
    setDepartureInput(toLocalDateTimeInputValue(base));
  };

  const handleSwapEndpoints = () => {
    setOriginPoint(destPoint);
    setDestPoint(originPoint);
  };

  return (
    <div
      className="max-w-6xl mx-auto px-4 sm:px-8 py-5 sm:py-8 space-y-7 sm:space-y-8"
      style={{ paddingBottom: 'calc(7.5rem + env(safe-area-inset-bottom))' }}
    >
      {/* Calm Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--hg-text)] flex items-center gap-2.5">
            <Route className="w-6 h-6 text-[#15803D] dark:text-emerald-400 shrink-0" strokeWidth={1.85} aria-hidden="true" />
            <span>
              {lang === 'ta'
                ? 'CoolRoute — நிழல் & குளிர் வழி'
                : 'CoolRoute — Shaded Walking Paths'}
            </span>
          </h1>
          <p className="text-sm text-[var(--hg-text-muted)] mt-1">
            {lang === 'ta'
              ? 'வேகமான, அதிக நிழல் & சமநிலையான நடைப்பாதைகளை ஒப்பிடுங்கள்'
              : 'Compare shaded walking routes and water stops across Chennai'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            pendingGpsOriginRef.current = true;
            onLocateMe();
            if (userCoords) {
              pendingGpsOriginRef.current = false;
              setOriginPoint({
                id: 'gps:current',
                lat: userCoords.lat,
                lng: userCoords.lng,
                label: lang === 'ta' ? 'என் இருப்பிடம் (GPS)' : 'Your location (GPS)',
              });
            }
          }}
          disabled={isLocating}
          className="min-h-[46px] px-4 rounded-[10px] bg-[var(--hg-surface)] hover:bg-[var(--hg-surface-muted)] text-[var(--hg-text)] border border-[var(--hg-border-strong)] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 transition"
        >
          <LocateFixed className={`w-4 h-4 text-[#D95D39] ${isLocating ? 'animate-spin' : ''}`} strokeWidth={2} />
          <span>{isLocating ? 'Locating...' : 'Use GPS Origin'}</span>
        </button>
      </div>

      {/* Balanced Two-column Desktop Layout: Controls + Map */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
        <Card className="lg:col-span-5 space-y-4">
          <PlaceSearchInput
            id="coolroute-origin"
            label="Start Point"
            placeholder="Search street, station, or area..."
            value={originPoint}
            localOptions={placeOptions}
            onSelect={setOriginPoint}
            isPickingOnMap={pickMode === 'origin'}
            onTogglePickOnMap={() => setPickMode((m) => (m === 'origin' ? 'none' : 'origin'))}
          />

          <div className="flex justify-center">
            <button
              type="button"
              onClick={handleSwapEndpoints}
              aria-label="Swap start and destination"
              className="min-h-[44px] px-3.5 rounded-[10px] border border-[var(--hg-border)] bg-[var(--hg-surface-muted)] hover:bg-[var(--hg-border)] text-[var(--hg-text)] inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-bold cursor-pointer transition"
            >
              <ArrowLeftRight className="w-4 h-4" strokeWidth={1.75} />
              <span>Swap Start &amp; Destination</span>
            </button>
          </div>

          <PlaceSearchInput
            id="coolroute-dest"
            label="Destination"
            placeholder="Search destination (e.g. Guindy, Anna Salai)..."
            value={destPoint}
            localOptions={placeOptions}
            onSelect={setDestPoint}
            isPickingOnMap={pickMode === 'destination'}
            onTogglePickOnMap={() =>
              setPickMode((m) => (m === 'destination' ? 'none' : 'destination'))
            }
          />

          {/* Single Primary CTA */}
          <button
            type="button"
            onClick={() => runCoolRouteCalculation()}
            disabled={loading}
            className="w-full min-h-[50px] px-5 rounded-[10px] bg-[#D95D39] hover:bg-[#B84726] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition shadow-xs"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} strokeWidth={2} />
            <span>{loading ? 'Comparing routes...' : 'Find Shaded Route'}</span>
          </button>

          {/* Progressive Disclosure: Departure Time & Sun Angle */}
          <div className="pt-2 border-t border-[var(--hg-border)] space-y-3">
            <button
              type="button"
              onClick={() => setShowDepartureOptions((v) => !v)}
              aria-expanded={showDepartureOptions}
              className="w-full min-h-[44px] px-2 -mx-2 rounded-[8px] hover:bg-[var(--hg-surface-muted)] flex items-center justify-between gap-2 text-xs font-bold text-[var(--hg-text-secondary)] cursor-pointer transition"
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <Clock className="w-4 h-4 text-[var(--hg-link)] shrink-0" strokeWidth={1.85} />
                <span className="truncate">
                  {isAutoDaytimePreview
                    ? `Sun angle: ${formatChennaiTimeLabel(initialSun.previewDate)} IST preview`
                    : `Departure: ${departureInput.replace('T', ' ')}`}
                </span>
              </span>
              <ChevronDown
                className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                  showDepartureOptions ? 'rotate-180' : ''
                }`}
              />
            </button>

            {showDepartureOptions && (
              <div className="space-y-3 pt-1">
                <input
                  id="coolroute-departure"
                  type="datetime-local"
                  value={departureInput}
                  onChange={(e) => {
                    setIsAutoDaytimePreview(false);
                    setDepartureInput(e.target.value);
                  }}
                  aria-label="Departure time for sun angle"
                  className="w-full min-h-[46px] rounded-[10px] border border-[var(--hg-border)] bg-[var(--hg-surface-muted)] px-3.5 text-sm font-mono font-bold text-[var(--hg-text)]"
                />
                <div className="flex flex-wrap items-center gap-2">
                  {([0, 60, 180, 'noon'] as const).map((preset) => (
                    <button
                      key={String(preset)}
                      type="button"
                      onClick={() => setPresetDeparture(preset)}
                      className="min-h-[44px] px-3 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-xs font-bold text-[var(--hg-text)] cursor-pointer hover:bg-[var(--hg-border)] transition"
                    >
                      {preset === 0 ? 'Now' : preset === 'noon' ? '12:30 Sun' : `+${preset / 60}h`}
                    </button>
                  ))}
                </div>

                {isAutoDaytimePreview && (
                  <div className="p-3 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-xs text-[var(--hg-text-secondary)] flex items-start gap-2">
                    <Moon className="w-4 h-4 text-[var(--hg-link)] shrink-0 mt-0.5" />
                    <span>
                      Nighttime detected — previewing next midday sun ({formatChennaiTimeLabel(initialSun.previewDate)} IST) for shade comparison.
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {error && (
            <div className="p-3.5 rounded-[12px] bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-sm text-red-900 dark:text-red-200 flex items-center justify-between gap-2">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => runCoolRouteCalculation()}
                className="min-h-[44px] px-3 rounded-[8px] bg-[#B91C1C] text-white text-xs font-bold cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}
        </Card>

        {/* Map Stage */}
        <Card padding="sm" className="lg:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-[10px] bg-[var(--hg-surface-muted)] p-1 border border-[var(--hg-border)]">
                <button
                  type="button"
                  onClick={() => setMapStyle('street')}
                  className={`min-h-[40px] px-3 rounded-[8px] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    mapStyle === 'street'
                      ? 'bg-[var(--hg-action-bg)] text-[var(--hg-action-text)]'
                      : 'text-[var(--hg-text-secondary)]'
                  }`}
                >
                  <MapIcon className="w-3.5 h-3.5" />
                  <span>Street</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMapStyle('satellite')}
                  className={`min-h-[40px] px-3 rounded-[8px] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    mapStyle === 'satellite'
                      ? 'bg-[var(--hg-action-bg)] text-[var(--hg-action-text)]'
                      : 'text-[var(--hg-text-secondary)]'
                  }`}
                >
                  <Satellite className="w-3.5 h-3.5" />
                  <span>Satellite</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowShadeOverlay((v) => !v)}
                className={`min-h-[44px] px-3 rounded-[10px] text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer ${
                  showShadeOverlay
                    ? 'bg-[var(--hg-action-bg)] text-[var(--hg-action-text)] border-transparent'
                    : 'bg-[var(--hg-surface-muted)] text-[var(--hg-text)] border-[var(--hg-border)]'
                }`}
              >
                <Sun className="w-4 h-4" strokeWidth={1.75} />
                <span>Shade</span>
              </button>

              <button
                type="button"
                onClick={() => setShowReliefMarkers((v) => !v)}
                className={`min-h-[44px] px-3 rounded-[10px] text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer ${
                  showReliefMarkers
                    ? 'bg-[#15803D] text-white border-[#15803D]'
                    : 'bg-[var(--hg-surface-muted)] text-[var(--hg-text)] border-[var(--hg-border)]'
                }`}
              >
                <Droplets className="w-4 h-4" strokeWidth={1.75} />
                <span>Relief Spots</span>
              </button>
            </div>

            {routeResult && (
              <span className="text-xs font-bold text-[var(--hg-text-secondary)] tabular-nums">
                {routeResult.sunPosition.solarLabel} · HI {routeResult.weatherSummary.heatIndex}°C
              </span>
            )}
          </div>

          <div className="relative w-full h-[360px] sm:h-[440px] rounded-[12px] overflow-hidden border border-[var(--hg-border)]">
            <div ref={mapContainerRef} className="w-full h-full z-0" />
            {pickMode !== 'none' && (
              <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-full bg-[#0B3B3C] text-white text-xs font-bold shadow-lg border border-[#F28F5E]">
                Tap map to set {pickMode === 'origin' ? 'Start Point' : 'Destination'}
              </div>
            )}
            {loading && (
              <div className="absolute bottom-3 left-3 z-20 inline-flex items-center gap-2 px-3.5 py-2 rounded-[10px] bg-[#0B3B3C] text-white text-xs font-bold shadow-lg">
                <RefreshCw className="w-4 h-4 animate-spin text-[#F28F5E]" />
                <span>Comparing walking routes...</span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--hg-text-muted)] px-1">
            <div className="flex flex-wrap items-center gap-4 font-bold">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 h-1 bg-[#D97706] rounded-full inline-block" /> Fastest
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 h-1 bg-[#16A34A] rounded-full inline-block" /> Most Shaded
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 h-1 bg-[#0284C7] rounded-full inline-block" /> Balanced
              </span>
            </div>
            <span>Select a route line or card below</span>
          </div>
        </Card>
      </div>

      {/* Decluttered 3-Profile Route Comparison Cards */}
      {routeResult && (() => {
        const fastestRoute =
          routeResult.routes.find((r) => r.profile === 'fastest') || routeResult.routes[0];
        return (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {routeResult.routes.map((route) => {
              const isSelected = route.profile === selectedProfile;
              const accentColor = ROUTE_COLORS[route.profile];
              const extraMins = fastestRoute
                ? route.walkingMinutes - fastestRoute.walkingMinutes
                : 0;
              const shadeDelta = fastestRoute
                ? route.estimatedShadePct - fastestRoute.estimatedShadePct
                : 0;

              return (
                <Card
                  key={route.profile}
                  className={`flex flex-col justify-between gap-4 ${
                    isSelected
                      ? 'ring-2 ring-[var(--hg-action-bg)] border-[var(--hg-action-bg)]'
                      : ''
                  }`}
                >
                  <div className="space-y-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: accentColor }}
                          />
                          <h3 className="text-base font-extrabold text-[var(--hg-text)]">
                            {lang === 'ta' ? route.titleTa : route.title}
                          </h3>
                        </div>
                        {route.profile !== 'fastest' && (extraMins > 0 || shadeDelta > 0) ? (
                          <p className="text-xs font-semibold text-[var(--hg-text-muted)] mt-0.5 tabular-nums">
                            {extraMins > 0 ? `+${extraMins}m` : ''}
                            {extraMins > 0 && shadeDelta > 0 ? ' · ' : ''}
                            {shadeDelta > 0 ? `+${shadeDelta}% est. shade` : ''}
                          </p>
                        ) : (
                          <p className="text-xs text-[var(--hg-text-muted)] mt-0.5">
                            {route.subtitle}
                          </p>
                        )}
                      </div>
                      <RiskBadge risk={route.exposureRisk} lang={lang} compact />
                    </div>

                    {/* Clean Border-Divided Route Metrics (No Nested Boxes) */}
                    <div className="grid grid-cols-2 gap-4 py-3 border-y border-[var(--hg-border)] tabular-nums">
                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-wide text-[var(--hg-text-muted)] block">
                          Walk Time
                        </span>
                        <span className="text-xl font-extrabold text-[var(--hg-text)]">
                          {route.walkingMinutes} min
                        </span>
                        <span className="text-xs text-[var(--hg-text-muted)] block">
                          {formatDistance(route.distanceMeters)}
                        </span>
                      </div>

                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-wide text-[var(--hg-text-muted)] block">
                          Est. Shade
                        </span>
                        <span className="text-xl font-extrabold text-[#15803D] dark:text-emerald-400">
                          ~{route.estimatedShadePct}%
                        </span>
                        <span className="text-xs text-[var(--hg-text-muted)] block">
                          HI {route.exposureHeatIndex}°C
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <div className="flex items-center gap-3 text-[var(--hg-text-secondary)] font-semibold">
                        <span className="inline-flex items-center gap-1 text-[#0369A1] dark:text-sky-300">
                          <Droplets className="w-3.5 h-3.5" strokeWidth={2} />
                          {route.nearbyWaterCount} Water
                        </span>
                        <span className="inline-flex items-center gap-1 text-[#15803D] dark:text-emerald-300">
                          <Umbrella className="w-3.5 h-3.5" strokeWidth={2} />
                          {route.nearbyShadeCount} Shade
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedStopList((prev) =>
                            prev === route.profile ? null : route.profile
                          )
                        }
                        className="min-h-[40px] px-2 -mr-2 font-extrabold text-[var(--hg-link)] cursor-pointer hover:underline"
                      >
                        {expandedStopList === route.profile ? 'Hide stops' : 'View stops'}
                      </button>
                    </div>

                    {expandedStopList === route.profile && (
                      <div className="space-y-1.5 text-xs max-h-32 overflow-y-auto pr-1 pt-2 border-t border-[var(--hg-border)]">
                        {route.nearbyReliefPoints.length > 0 ? (
                          route.nearbyReliefPoints.map((rp) => (
                            <div
                              key={`${route.profile}-${rp.id}`}
                              className="flex items-center justify-between gap-2 py-1 border-b border-[var(--hg-border)] last:border-0"
                            >
                              <span className="truncate font-semibold text-[var(--hg-text)]">
                                <MapPin className="w-3.5 h-3.5 inline mr-1 text-[#15803D]" />
                                {lang === 'ta' && rp.name_ta ? rp.name_ta : rp.name}
                              </span>
                              <span className="text-[var(--hg-text-muted)] font-mono shrink-0">
                                {rp.distanceFromRouteMeters}m
                              </span>
                            </div>
                          ))
                        ) : (
                          <p className="text-[var(--hg-text-muted)]">No verified stops within 280m.</p>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-3 border-t border-[var(--hg-border)]">
                    <button
                      type="button"
                      onClick={() => setSelectedProfile(route.profile)}
                      className={`flex-1 min-h-[48px] px-3 rounded-[10px] text-sm font-extrabold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                        isSelected
                          ? 'bg-[#15803D] text-white'
                          : 'bg-[var(--hg-action-bg)] text-[var(--hg-action-text)] hover:bg-[var(--hg-action-hover)]'
                      }`}
                    >
                      {isSelected ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        <Navigation className="w-4 h-4" />
                      )}
                      <span>{isSelected ? 'Selected' : 'Select'}</span>
                    </button>

                    <a
                      href={`https://www.google.com/maps/dir/?api=1&origin=${originPoint.lat},${originPoint.lng}&destination=${destPoint.lat},${destPoint.lng}&travelmode=walking`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[48px] px-3.5 rounded-[10px] border border-[var(--hg-border)] bg-[var(--hg-surface-muted)] text-[var(--hg-text)] hover:bg-[var(--hg-border)] text-sm font-bold inline-flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>Maps</span>
                    </a>
                  </div>
                </Card>
              );
            })}
          </div>
        );
      })()}

      {/* Progressive Disclosure: Reliability & Shade Estimation Notes */}
      {routeResult && activeRoute && (() => {
        const modeMeta = getEstimationModeMeta(routeResult.reliability.estimationMode);
        return (
          <div className="hg-card overflow-hidden">
            <button
              type="button"
              onClick={() => setShowReliabilityDetails((v) => !v)}
              aria-expanded={showReliabilityDetails}
              className="w-full min-h-[52px] px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-[var(--hg-surface-muted)]/60 transition cursor-pointer"
            >
              <span className="inline-flex items-center gap-2.5 text-xs sm:text-sm font-bold text-[var(--hg-text-secondary)] min-w-0">
                <ShieldAlert className="w-4 h-4 text-[#B45309] dark:text-amber-400 shrink-0" />
                <span className="truncate">
                  How shade is estimated · {modeMeta.shortLabel}
                </span>
              </span>
              <ChevronDown
                className={`w-4 h-4 text-[var(--hg-text-muted)] shrink-0 transition-transform duration-200 ${
                  showReliabilityDetails ? 'rotate-180' : ''
                }`}
              />
            </button>

            {showReliabilityDetails && (
              <div className="px-5 pb-4 pt-2 border-t border-[var(--hg-border)] space-y-2 text-xs sm:text-sm text-[var(--hg-text-secondary)]">
                <p className="font-bold text-[var(--hg-text)]">
                  Active Route: {activeRoute.title} ({activeRoute.walkingMinutes} min ·{' '}
                  {formatDistance(activeRoute.distanceMeters)} · ~{activeRoute.estimatedShadePct}% est.
                  shade)
                </p>
                <p>{routeResult.reliabilityWarning || routeResult.reliability.reason}</p>
                <p className="text-xs text-[var(--hg-text-muted)]">{routeResult.shadeDisclaimer}</p>
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
};
