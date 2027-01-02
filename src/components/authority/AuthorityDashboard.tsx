import React, { useCallback, useEffect, useState } from 'react';
import {
  BellRing,
  Building,
  ChevronDown,
  Clock,
  Download,
  Info,
  LogOut,
  Map as MapIcon,
  Radio,
  ShieldCheck,
  Sliders,
  Users,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { Language, ReliefPoint } from '../../types';
import {
  getReadings,
  getCurrentReading,
  subscribeWeatherStatus,
  getWeatherStatus,
  WeatherServiceStatus,
} from '../../../services/weather';
import { heatIndex } from '../../utils/heatIndex';
import staticReliefPoints from '../../../data/relief-points.json';
import { HotspotMap, AuthorityHotspotArea } from './HotspotMap';
import { AlertEscalationCenter } from './AlertEscalationCenter';
import { LocationsAndRecipientsManager } from './LocationsAndRecipientsManager';
import { EscalationSettingsPanel } from './EscalationSettingsPanel';
import { SensorFleetPanel } from './SensorFleetPanel';
import { fetchSensors } from '../../services/api';
import {
  EscalationOverviewResponse,
  fetchEscalationOverview,
} from '../../services/escalationApi';
import {
  checkIsAdmin,
  signInWithGoogle,
  signOutFirebase,
  subscribeAuth,
} from '../../services/firebase';

type AuthorityTab = 'escalation' | 'sensors' | 'hotspots' | 'locations' | 'settings';

interface AreaMetadata {
  id: string;
  name: string;
  name_ta: string;
  ward_no: number;
  lat: number;
  lng: number;
}

const CHENNAI_AREAS: AreaMetadata[] = [
  { id: 't-nagar', name: 'T. Nagar', name_ta: 'தி. நகர்', ward_no: 141, lat: 13.0418, lng: 80.2341 },
  { id: 'koyambedu', name: 'Koyambedu', name_ta: 'கோயம்பேடு', ward_no: 127, lat: 13.0694, lng: 80.1948 },
  { id: 'guindy', name: 'Guindy', name_ta: 'கிண்டி', ward_no: 168, lat: 13.0067, lng: 80.2025 },
  { id: 'marina', name: 'Marina Beach', name_ta: 'மெரினா கடற்கரை', ward_no: 111, lat: 13.0500, lng: 80.2824 },
  { id: 'ennore', name: 'Ennore', name_ta: 'எண்ணூர்', ward_no: 1, lat: 13.2030, lng: 80.3230 },
  { id: 'velachery', name: 'Velachery', name_ta: 'வேளச்சேரி', ward_no: 178, lat: 12.9815, lng: 80.2180 },
  { id: 'tambaram', name: 'Tambaram', name_ta: 'தாம்பரம்', ward_no: 200, lat: 12.9249, lng: 80.1000 },
  { id: 'anna-nagar', name: 'Anna Nagar', name_ta: 'அண்ணா நகர்', ward_no: 100, lat: 13.0850, lng: 80.2101 },
  { id: 'adyar', name: 'Adyar', name_ta: 'அடையாறு', ward_no: 173, lat: 13.0012, lng: 80.2565 },
  { id: 'perambur', name: 'Perambur', name_ta: 'பெரம்பூர்', ward_no: 70, lat: 13.1075, lng: 80.2334 },
];

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

interface PriorityRow extends AuthorityHotspotArea {
  shadeWithin500m: number;
  waterWithin500m: number;
  reliefPointsWithin500m: number;
  reliefGap: number;
  priorityScore: number;
  suggestedActionEn: string;
  suggestedActionTa: string;
}

interface Props {
  lang: Language;
}

export const AuthorityDashboard: React.FC<Props> = ({ lang }) => {
  const reliefPoints = staticReliefPoints as ReliefPoint[];
  const [activeTab, setActiveTab] = useState<AuthorityTab>('escalation');
  const [showAllWardsTable, setShowAllWardsTable] = useState<boolean>(false);
  const [onlineSensorsCount, setOnlineSensorsCount] = useState<number>(0);

  // Hotspots & Priority Table states (Read-Only Open-Meteo + static relief points)
  const [areas, setAreas] = useState<AuthorityHotspotArea[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [weatherStatus, setWeatherStatus] = useState<WeatherServiceStatus>(getWeatherStatus);

  // Escalation System Overview & Firebase Auth state
  const [overview, setOverview] = useState<EscalationOverviewResponse | null>(null);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);

  const loadEscalationData = useCallback(async () => {
    try {
      const [data, sensorList] = await Promise.all([
        fetchEscalationOverview(),
        fetchSensors().catch(() => []),
      ]);
      setOverview(data);
      setOnlineSensorsCount(sensorList.filter((s) => s.status === 'online').length);
      setOverviewError(null);
    } catch (err: any) {
      setOverviewError(err?.message || 'Unable to connect to escalation engine.');
    }
  }, []);

  useEffect(() => {
    const unsub = subscribeAuth(async (user) => {
      setFirebaseUser(user);
      const adminOk = await checkIsAdmin(user);
      setIsAdmin(adminOk);
    });
    return () => unsub();
  }, []);

  const handleSignInAdmin = async () => {
    try {
      const user = await signInWithGoogle();
      setFirebaseUser(user);
      const adminOk = await checkIsAdmin(user);
      setIsAdmin(adminOk);
    } catch (err: any) {
      console.warn('Admin sign-in cancelled or failed:', err?.message);
    }
  };

  useEffect(() => {
    const unsubscribe = subscribeWeatherStatus(setWeatherStatus);
    let cancelled = false;

    async function loadReadOnlyData() {
      try {
        const computed = await Promise.all(
          CHENNAI_AREAS.map(async (area) => {
            const [hourly, current] = await Promise.all([
              getReadings(area.id),
              getCurrentReading(area.id),
            ]);

            const currentHi = heatIndex(current.temp, current.humidity);
            const extremeHoursToday = hourly.reduce((count, h) => {
              const hourHi = heatIndex(h.temp, h.humidity);
              return hourHi > 41 ? count + 1 : count;
            }, 0);

            return {
              ...area,
              temp: current.temp,
              humidity: current.humidity,
              heatIndex: currentHi,
              extremeHoursToday,
            };
          })
        );

        if (!cancelled) {
          setAreas(computed);
          setError(null);
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.message || 'Unable to load weather readings.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadReadOnlyData();
    loadEscalationData();

    const interval = setInterval(() => {
      loadReadOnlyData();
      loadEscalationData();
    }, 60000);

    return () => {
      cancelled = true;
      unsubscribe();
      clearInterval(interval);
    };
  }, [loadEscalationData]);

  const priorityRows: PriorityRow[] = areas
    .map((area) => {
      let shadeWithin500m = 0;
      let waterWithin500m = 0;

      reliefPoints.forEach((rp) => {
        const dist = haversineMeters(area.lat, area.lng, rp.lat, rp.lng);
        if (dist <= 500) {
          if (rp.type === 'shade') shadeWithin500m += 1;
          if (rp.type === 'water') waterWithin500m += 1;
        }
      });

      const reliefPointsWithin500m = shadeWithin500m + waterWithin500m;
      const reliefGap = Math.max(0, 3 - reliefPointsWithin500m);
      const priorityScore = area.extremeHoursToday * reliefGap;

      let suggestedActionEn = 'Maintain existing points';
      let suggestedActionTa = 'தற்போதைய மையங்களை பராமரிக்கவும்';
      if (shadeWithin500m === 0 && waterWithin500m === 0) {
        suggestedActionEn = 'Add shade, add water point';
        suggestedActionTa = 'நிழல் மற்றும் குடிநீர் மையம் அமைக்கவும்';
      } else if (shadeWithin500m === 0) {
        suggestedActionEn = 'Add shade';
        suggestedActionTa = 'நிழல் மையம் அமைக்கவும்';
      } else if (waterWithin500m === 0) {
        suggestedActionEn = 'Add water point';
        suggestedActionTa = 'குடிநீர் மையம் அமைக்கவும்';
      }

      return {
        ...area,
        shadeWithin500m,
        waterWithin500m,
        reliefPointsWithin500m,
        reliefGap,
        priorityScore,
        suggestedActionEn,
        suggestedActionTa,
      };
    })
    .sort(
      (a, b) =>
        b.priorityScore - a.priorityScore ||
        b.reliefGap - a.reliefGap ||
        b.heatIndex - a.heatIndex
    );

  const activeAlertsCount = overview?.stats.totalActiveAlerts ?? 0;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-7 sm:space-y-8 pb-16">
      {/* Authority Header Banner (Coastal Almanac Bay Teal) */}
      <div className="bg-[#0B3B3C] text-white rounded-[14px] p-5 sm:p-6 shadow-sm border border-white/12 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-[12px] bg-[#D95D39] text-white shadow-xs shrink-0">
            <Building className="h-6 w-6" strokeWidth={1.85} />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
              {lang === 'ta'
                ? 'தானியங்கி வெப்ப எச்சரிக்கை & ஹாட்ஸ்பாட் மேலாண்மை'
                : 'Authority Console · Heat Escalation & Hotspots'}
            </h2>
            <p className="text-xs sm:text-sm text-teal-100/85 mt-0.5">
              {lang === 'ta'
                ? 'Open-Meteo நேரடி தரவு • FCM & SMS எச்சரிக்கை அமைப்பு • நிலையான நிவாரண மைய வரைபடம்'
                : 'Live Open-Meteo detection • Prototype FCM/SMS escalation • Ward relief-gap analytics'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          {firebaseUser ? (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-[10px] bg-white/10 border border-white/15 text-xs font-bold text-teal-50">
                <ShieldCheck
                  className={`w-4 h-4 ${isAdmin ? 'text-emerald-300' : 'text-[#F7A57B]'}`}
                />
                <span>
                  {isAdmin ? 'Admin:' : 'Signed in:'} {firebaseUser.email}
                </span>
              </span>
              <button
                type="button"
                onClick={() => signOutFirebase()}
                className="min-h-[48px] min-w-[48px] rounded-[10px] bg-white/10 hover:bg-white/15 border border-white/15 text-teal-50 flex items-center justify-center transition cursor-pointer"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleSignInAdmin}
              className="inline-flex items-center gap-2 min-h-[48px] px-4 rounded-[10px] bg-[#D95D39] hover:bg-[#B84726] text-white text-sm font-extrabold transition cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Admin Google Sign-In</span>
            </button>
          )}
        </div>
      </div>

      {/* Authority Section Navigation Tabs */}
      <nav
        aria-label="Authority Console Sections"
        className="flex flex-wrap items-center gap-2 hg-card p-2"
      >
        <button
          type="button"
          onClick={() => setActiveTab('escalation')}
          className={`inline-flex items-center gap-2 min-h-[48px] px-4 rounded-[10px] text-sm font-bold transition cursor-pointer ${
            activeTab === 'escalation'
              ? 'bg-[var(--hg-action-bg)] text-[var(--hg-action-text)]'
              : 'text-[var(--hg-text-secondary)] hover:bg-[var(--hg-surface-muted)]'
          }`}
        >
          <BellRing className="w-4 h-4" />
          <span>{lang === 'ta' ? 'எச்சரிக்கை மையம்' : 'Alert Escalation'}</span>
          {activeAlertsCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-[#B91C1C] text-white text-xs font-extrabold tabular-nums">
              {activeAlertsCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('sensors')}
          className={`inline-flex items-center gap-2 min-h-[48px] px-4 rounded-[10px] text-sm font-bold transition cursor-pointer ${
            activeTab === 'sensors'
              ? 'bg-[var(--hg-action-bg)] text-[var(--hg-action-text)]'
              : 'text-[var(--hg-text-secondary)] hover:bg-[var(--hg-surface-muted)]'
          }`}
        >
          <Radio className="w-4 h-4" />
          <span>{lang === 'ta' ? 'ESP32 சென்சார்கள்' : 'ESP32 Sensors'}</span>
          {onlineSensorsCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-[#15803D] text-white text-xs font-extrabold tabular-nums">
              {onlineSensorsCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('hotspots')}
          className={`inline-flex items-center gap-2 min-h-[48px] px-4 rounded-[10px] text-sm font-bold transition cursor-pointer ${
            activeTab === 'hotspots'
              ? 'bg-[var(--hg-action-bg)] text-[var(--hg-action-text)]'
              : 'text-[var(--hg-text-secondary)] hover:bg-[var(--hg-surface-muted)]'
          }`}
        >
          <MapIcon className="w-4 h-4" />
          <span>{lang === 'ta' ? 'வெப்ப மையங்கள்' : 'Hotspots & Priority'}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('locations')}
          className={`inline-flex items-center gap-2 min-h-[48px] px-4 rounded-[10px] text-sm font-bold transition cursor-pointer ${
            activeTab === 'locations'
              ? 'bg-[var(--hg-action-bg)] text-[var(--hg-action-text)]'
              : 'text-[var(--hg-text-secondary)] hover:bg-[var(--hg-surface-muted)]'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>{lang === 'ta' ? 'பகுதிகள் & பெறுநர்கள்' : 'Locations & Recipients'}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className={`inline-flex items-center gap-2 min-h-[48px] px-4 rounded-[10px] text-sm font-bold transition cursor-pointer ${
            activeTab === 'settings'
              ? 'bg-[var(--hg-action-bg)] text-[var(--hg-action-text)]'
              : 'text-[var(--hg-text-secondary)] hover:bg-[var(--hg-surface-muted)]'
          }`}
        >
          <Sliders className="w-4 h-4" />
          <span>{lang === 'ta' ? 'அமைப்புகள்' : 'Admin Controls'}</span>
        </button>
      </nav>

      {/* TAB 1: ALERT ESCALATION CENTER */}
      {activeTab === 'escalation' && (
        overview ? (
          <AlertEscalationCenter
            lang={lang}
            overview={overview}
            onRefresh={loadEscalationData}
            firebaseUser={firebaseUser}
            isAdmin={isAdmin}
            onSignInAdmin={handleSignInAdmin}
          />
        ) : overviewError ? (
          <div className="rounded-[14px] bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 p-4 text-xs sm:text-sm font-semibold text-red-900 dark:text-red-200">
            {overviewError}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <div className="h-9 w-9 animate-spin rounded-full border-4 border-[#D95D39] border-t-transparent" />
            <p className="text-xs font-bold text-[var(--hg-text-muted)]">
              Loading Alert Escalation Center...
            </p>
          </div>
        )
      )}

      {/* TAB 2: LIVE ESP32 HARDWARE SENSORS */}
      {activeTab === 'sensors' && (
        <SensorFleetPanel lang={lang} onSensorUpdated={loadEscalationData} />
      )}

      {/* TAB 2: LOCATIONS & RECIPIENTS */}
      {activeTab === 'locations' && overview && (
        <LocationsAndRecipientsManager
          overview={overview}
          isAdmin={isAdmin}
          onSignInAdmin={handleSignInAdmin}
          onRefresh={loadEscalationData}
        />
      )}

      {/* TAB 3: ADMIN CONTROLS */}
      {activeTab === 'settings' && overview && (
        <EscalationSettingsPanel
          settings={overview.settings}
          isAdmin={isAdmin}
          adminEmail={firebaseUser?.email || null}
          onSignInAdmin={handleSignInAdmin}
          onRefresh={loadEscalationData}
        />
      )}

      {/* TAB 4: PRESERVED READ-ONLY HOTSPOTS, PRIORITY TABLE & SUMMARY */}
      {activeTab === 'hotspots' && (
        loading && areas.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <div className="h-9 w-9 animate-spin rounded-full border-4 border-orange-500 border-t-transparent" />
            <p className="text-xs sm:text-sm font-bold text-stone-600 dark:text-stone-400">
              {lang === 'ta'
                ? 'Open-Meteo நேரடி வெப்பநிலை பெறப்படுகிறது...'
                : 'Loading live heat readings via getReadings()...'}
            </p>
          </div>
        ) : error && areas.length === 0 ? (
          <div className="rounded-2xl bg-rose-500/10 border border-rose-500/30 p-4 text-xs sm:text-sm font-semibold text-rose-700 dark:text-rose-300">
            {error}
          </div>
        ) : (
          <div className="space-y-8">
            {/* SECTION 1: HOTSPOTS */}
            <HotspotMap
              areas={areas}
              reliefPoints={reliefPoints}
              weatherStatus={weatherStatus}
              lang={lang}
            />

            {/* PRIORITY WARDS SUMMARY + EXPANDABLE FULL 10-WARD BREAKDOWN */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h3 className="text-base sm:text-lg font-extrabold text-[var(--hg-text)]">
                    {lang === 'ta'
                      ? 'முன்னுரிமை வார்டுகள் (தீவிர வெப்பம் × நிவாரண இடைவெளி)'
                      : 'Top Priority Wards (Extreme Hours × Relief Gap)'}
                  </h3>
                  <p className="text-xs sm:text-sm text-[var(--hg-text-muted)] mt-0.5">
                    {lang === 'ta'
                      ? 'நிவாரண இடைவெளி = max(0, 3 − 500 மீட்டருக்குள் உள்ள மையங்கள்).'
                      : 'Relief Gap = max(0, 3 − shade/water points within 500 m).'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowAllWardsTable((v) => !v)}
                  aria-expanded={showAllWardsTable}
                  className="min-h-[44px] px-4 rounded-[10px] bg-[var(--hg-surface)] hover:bg-[var(--hg-surface-muted)] border border-[var(--hg-border-strong)] text-xs sm:text-sm font-bold text-[var(--hg-text)] inline-flex items-center gap-2 cursor-pointer transition"
                >
                  <span>
                    {showAllWardsTable
                      ? lang === 'ta'
                        ? 'முழு அட்டவணையை மறை'
                        : 'Hide full 10-ward table'
                      : lang === 'ta'
                        ? `அனைத்து ${priorityRows.length} வார்டுகளையும் காண்க`
                        : `View all ${priorityRows.length} wards breakdown`}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform duration-200 ${
                      showAllWardsTable ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>

              {/* Top 3 Priority Wards Quick Glance */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {priorityRows.slice(0, 3).map((row, idx) => (
                  <div key={row.id} className="hg-card p-5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-xs font-extrabold text-[var(--hg-text-muted)] tabular-nums">
                          #{idx + 1} · Ward {row.ward_no}
                        </span>
                        <h4 className="text-base font-extrabold text-[var(--hg-text)] mt-0.5">
                          {lang === 'ta' ? row.name_ta : row.name}
                        </h4>
                      </div>
                      <span
                        className={`text-lg font-extrabold tabular-nums ${
                          row.heatIndex > 41
                            ? 'text-[#B91C1C] dark:text-rose-400'
                            : row.heatIndex >= 36
                              ? 'text-[#C2410C] dark:text-orange-400'
                              : row.heatIndex >= 32
                                ? 'text-[#B45309] dark:text-amber-300'
                                : 'text-[#15803D] dark:text-emerald-400'
                        }`}
                      >
                        {row.heatIndex.toFixed(1)}°C
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-[var(--hg-text-secondary)] pt-2 border-t border-[var(--hg-border)] tabular-nums">
                      <span>
                        {lang === 'ta' ? 'இடைவெளி' : 'Gap'}: <strong>{row.reliefGap}</strong>
                      </span>
                      <span>
                        {lang === 'ta' ? 'மதிப்பெண்' : 'Score'}: <strong>{row.priorityScore}</strong>
                      </span>
                    </div>
                    <p className="text-xs font-bold text-[var(--hg-link)]">
                      {lang === 'ta' ? row.suggestedActionTa : row.suggestedActionEn}
                    </p>
                  </div>
                ))}
              </div>

              {showAllWardsTable && (
                <div className="hg-card overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-[var(--hg-surface-muted)] border-b border-[var(--hg-border)] text-[11px] font-extrabold uppercase tracking-wider text-[var(--hg-text-muted)]">
                          <th className="py-3 px-4">{lang === 'ta' ? 'தரம்' : 'Rank'}</th>
                          <th className="py-3 px-4">{lang === 'ta' ? 'பகுதி' : 'Area'}</th>
                          <th className="py-3 px-4 text-right">{lang === 'ta' ? 'தற்போதைய HI' : 'Heat Index'}</th>
                          <th className="py-3 px-4 text-right">{lang === 'ta' ? 'தீவிர மணி (>41°C)' : 'Extreme Hrs'}</th>
                          <th className="py-3 px-4 text-right">{lang === 'ta' ? 'நிழல் (≤500m)' : 'Shade ≤500m'}</th>
                          <th className="py-3 px-4 text-right">{lang === 'ta' ? 'தண்ணீர் (≤500m)' : 'Water ≤500m'}</th>
                          <th className="py-3 px-4 text-right">{lang === 'ta' ? 'இடைவெளி' : 'Relief Gap'}</th>
                          <th className="py-3 px-4 text-right">{lang === 'ta' ? 'மதிப்பெண்' : 'Score'}</th>
                          <th className="py-3 px-4">{lang === 'ta' ? 'பரிந்துரை' : 'Suggested Action'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--hg-border)] text-xs sm:text-sm">
                        {priorityRows.map((row, idx) => (
                          <tr
                            key={row.id}
                            className="hover:bg-[var(--hg-surface-muted)]/60 transition-colors"
                          >
                            <td className="py-3 px-4 font-extrabold text-[var(--hg-text)] tabular-nums">
                              #{idx + 1}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-bold text-[var(--hg-text)]">
                                {lang === 'ta' ? row.name_ta : row.name}
                              </div>
                              <div className="text-[11px] text-[var(--hg-text-muted)]">Ward {row.ward_no}</div>
                            </td>
                            <td className="py-3 px-4 text-right font-bold tabular-nums">
                              <span
                                className={
                                  row.heatIndex > 41
                                    ? 'text-[#B91C1C] dark:text-rose-400'
                                    : row.heatIndex >= 36
                                      ? 'text-[#C2410C] dark:text-orange-400'
                                      : row.heatIndex >= 32
                                        ? 'text-[#B45309] dark:text-amber-300'
                                        : 'text-[#15803D] dark:text-emerald-400'
                                }
                              >
                                {row.heatIndex.toFixed(1)}°C
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right font-bold tabular-nums text-[var(--hg-text)]">
                              {row.extremeHoursToday}h
                            </td>
                            <td className="py-3 px-4 text-right tabular-nums text-[var(--hg-text-secondary)]">
                              {row.shadeWithin500m}
                            </td>
                            <td className="py-3 px-4 text-right tabular-nums text-[var(--hg-text-secondary)]">
                              {row.waterWithin500m}
                            </td>
                            <td className="py-3 px-4 text-right font-extrabold tabular-nums text-[#C2410C] dark:text-orange-400">
                              {row.reliefGap}
                            </td>
                            <td className="py-3 px-4 text-right font-extrabold tabular-nums text-[var(--hg-text)]">
                              <span>{row.priorityScore}</span>
                              <span className="block text-[10px] font-normal text-[var(--hg-text-muted)]">
                                ({row.extremeHoursToday} × {row.reliefGap})
                              </span>
                            </td>
                            <td className="py-3 px-4">
                              <span className="inline-block px-2.5 py-1 rounded-[8px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-xs font-bold text-[var(--hg-text)]">
                                {lang === 'ta' ? row.suggestedActionTa : row.suggestedActionEn}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </section>

            {/* RECOMMENDED MIDDAY-REST WINDOW (Explicitly Recommendation & Not Enforced) */}
            <section className="space-y-3">
              <h3 className="text-base sm:text-lg font-extrabold text-[var(--hg-text)]">
                {lang === 'ta'
                  ? 'மதிய ஓய்வு நேர வழிகாட்டுதல்'
                  : 'Recommended Midday-Rest Window'}
              </h3>

              <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800/70 rounded-[14px] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="h-11 w-11 rounded-[10px] bg-amber-500/20 text-[#B45309] dark:text-amber-300 flex items-center justify-center shrink-0">
                    <Clock className="w-6 h-6" />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-[6px] bg-[#B45309] text-white text-[11px] font-extrabold uppercase tracking-wide">
                        {lang === 'ta' ? 'பரிந்துரை (Recommendation)' : 'Recommendation'}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-[6px] bg-[var(--hg-surface)] border border-[var(--hg-border-strong)] text-[var(--hg-text-secondary)] text-[11px] font-bold uppercase tracking-wide">
                        {lang === 'ta' ? 'கட்டாயப்படுத்தப்படவில்லை (Not Enforced)' : 'Not Enforced'}
                      </span>
                    </div>
                    <p className="text-sm sm:text-base font-extrabold text-[var(--hg-text)]">
                      {lang === 'ta'
                        ? 'வெப்ப அபாயம் தீவிரமாக (> 41°C) இருக்கும்போது, மதியம் 12 மணி – மாலை 4 மணி (12 PM – 4 PM) வரை கடினமான வெளிப்புற வேலைகளுக்கு ஓய்வு அளிக்கப் பரிந்துரைக்கப்படுகிறது.'
                        : 'Recommended midday-rest window: 12 PM – 4 PM when heat index risk is extreme (> 41°C).'}
                    </p>
                    <p className="text-xs text-[var(--hg-text-secondary)] flex items-center gap-1.5">
                      <Info className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {lang === 'ta'
                          ? 'இது பொது சுகாதார ஆலோசனை மட்டுமே; இந்தத் தளத்தில் சட்டப்படி கட்டாய அமலாக்கம் செய்யப்படவில்லை.'
                          : 'Advisory guidance only — labeled as a recommendation and not enforced through this portal.'}
                      </span>
                    </p>
                  </div>
                </div>

                <a
                  href="/api/export/compliance.csv"
                  download="chennai_heat_compliance_log.csv"
                  className="inline-flex items-center justify-center gap-2 min-h-[46px] px-4 rounded-[10px] bg-[var(--hg-action-bg)] hover:bg-[var(--hg-action-hover)] text-[var(--hg-action-text)] text-xs font-extrabold shrink-0 transition"
                >
                  <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{lang === 'ta' ? 'ஓய்வுப் பதிவேடு (CSV)' : 'Export Break Log CSV'}</span>
                </a>
              </div>
            </section>
          </div>
        )
      )}
    </div>
  );
};
