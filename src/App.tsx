import React, { Suspense, lazy, useState, useEffect, useCallback, useRef } from 'react';
import { flushSync } from 'react-dom';
import { MotionConfig } from 'motion/react';
import { Header } from './components/Header';
import { BottomNav, WorkerTab } from './components/worker/BottomNav';
import { WorkerHome } from './components/worker/WorkerHome';

// Lazy-load non-default worker tabs, one-time onboarding, and /authority portal
const WorkerMap = lazy(() =>
  import('./components/worker/WorkerMap').then((m) => ({ default: m.WorkerMap }))
);
const WorkerCoolRoute = lazy(() =>
  import('./components/worker/WorkerCoolRoute').then((m) => ({ default: m.WorkerCoolRoute }))
);
const WorkerNearby = lazy(() =>
  import('./components/worker/WorkerNearby').then((m) => ({ default: m.WorkerNearby }))
);
const WorkerAlerts = lazy(() =>
  import('./components/worker/WorkerAlerts').then((m) => ({ default: m.WorkerAlerts }))
);
const WorkerSettings = lazy(() =>
  import('./components/worker/WorkerSettings').then((m) => ({ default: m.WorkerSettings }))
);
const SignUpScreen = lazy(() =>
  import('./components/onboarding/SignUpScreen').then((m) => ({ default: m.SignUpScreen }))
);
const AuthorityDashboard = lazy(() =>
  import('./components/authority/AuthorityDashboard').then((m) => ({
    default: m.AuthorityDashboard,
  }))
);
import {
  ensureAnonymousUser,
  getHeatNotifyPreference,
  getOwnUserProfile,
  getSavedDeviceLocation,
  isFirebaseConfigured,
  mapSignUpAreaToAppZone,
  ONBOARDING_STORAGE_KEY,
  SavedDeviceLocation,
  setHeatNotifyPreference,
  SignUpAreaId,
  UserProfileDoc,
} from './firebase';
import {
  buildEsp32TempIncreaseCopy,
  getBrowserNotificationPermission,
  requestHeatNotificationPermission,
  sendEsp32TempIncreaseNotification,
  sendHeatRiseNotification,
  shouldNotifyHeatRise,
} from './utils/heatNotifications';
import { OfflineIndicator } from './components/common/OfflineIndicator';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { RiskBadge } from './components/ui';
import { getRiskToken } from './theme/tokens';
import { getHeatAdvice } from './utils/heatIndex';
import { ZoneDetail, ReliefPoint, HeatAlert, Language, RiskLevel } from './types';
import {
  fetchAllZones,
  fetchReliefPoints,
  fetchAlerts,
  fetchBreaks,
} from './services/api';
import {
  getUserLocation,
  findNearestArea,
  fetchLocationWeather,
  PointWeatherReading,
  LocationError,
} from './services/location';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useLiveSensor } from './hooks/useLiveSensor';
import { AlertTriangle, RefreshCw, X } from 'lucide-react';

function isAuthorityPath(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.pathname.replace(/\/+$/, '') === '/authority';
}

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or private-browsing errors
  }
}

/**
 * Progressive-enhancement View Transition wrapper: uses native document.startViewTransition
 * when supported and motion is not reduced, otherwise executes synchronously.
 */
function runViewTransition(update: () => void): void {
  if (typeof document === 'undefined') {
    update();
    return;
  }
  const reduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const startVT = (document as Document & { startViewTransition?: (cb: () => void) => unknown })
    .startViewTransition;
  if (!reduced && typeof startVT === 'function') {
    startVT.call(document, () => {
      flushSync(update);
    });
  } else {
    update();
  }
}

export default function App() {
  const isOnline = useOnlineStatus();
  const liveSensor = useLiveSensor();
  const [preferEsp32, setPreferEsp32] = useState<boolean>(true);

  // App settings & accessibility (Default to English as requested)
  const [lang, setLang] = useState<Language>(() => {
    const saved = readStorage('c_heat_lang');
    return saved === 'ta' ? 'ta' : 'en';
  });
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = readStorage('c_heat_theme_v2');
    return saved === 'dark';
  });
  const [highContrast, setHighContrast] = useState<boolean>(() => {
    return readStorage('c_heat_contrast') === 'true';
  });
  const [largeText, setLargeText] = useState<boolean>(() => {
    return readStorage('c_heat_largetext') === 'true';
  });

  // Route state synced with /authority vs /
  const [isAuthority, setIsAuthority] = useState<boolean>(isAuthorityPath);
  const [activeWorkerTab, setActiveWorkerTab] = useState<WorkerTab>('home');
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [alertBannerDismissed, setAlertBannerDismissed] = useState<boolean>(false);

  // First-time Sign-Up / Anonymous Auth profile state
  const [onboardingState, setOnboardingState] = useState<'checking' | 'signup' | 'ready'>(() =>
    isAuthorityPath() ? 'ready' : 'checking'
  );
  const [userProfile, setUserProfile] = useState<UserProfileDoc | null>(null);
  const [savedLocation, setSavedLocation] = useState<SavedDeviceLocation | null>(() =>
    getSavedDeviceLocation()
  );
  const [heatNotifyEnabled, setHeatNotifyEnabled] = useState<boolean>(() =>
    getHeatNotifyPreference()
  );
  const lastObservedRiskRef = useRef<RiskLevel | null>(null);
  const lastEsp32TempRef = useRef<number | null>(null);
  const lastEsp32HeatIndexRef = useRef<number | null>(null);
  const lastEsp32RiskRef = useRef<RiskLevel | null>(null);
  const lastEsp32NotifyAtRef = useRef<number>(0);
  const [notifyPermission, setNotifyPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    getBrowserNotificationPermission()
  );
  const [esp32RiseToast, setEsp32RiseToast] = useState<{
    title: string;
    body: string;
    risk: RiskLevel;
  } | null>(null);

  // Worker Data states
  const [zones, setZones] = useState<ZoneDetail[]>([]);
  const [selectedZoneId, setSelectedZoneId] = useState<string>('koyambedu');
  const [reliefPoints, setReliefPoints] = useState<ReliefPoint[]>([]);
  const [alerts, setAlerts] = useState<HeatAlert[]>([]);
  const [todayBreakCount, setTodayBreakCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Transient session-only GPS Coordinates & Exact Location Weather (never stored)
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locationWeather, setLocationWeather] = useState<PointWeatherReading | null>(null);
  const [locationWeatherStatus, setLocationWeatherStatus] = useState<{
    isLive: boolean;
    updatedTimeStr: string;
    error: string | null;
  } | null>(null);
  const [locationMessage, setLocationMessage] = useState<{
    type: 'error' | 'info';
    text: string;
  } | null>(null);
  const [isLocating, setIsLocating] = useState<boolean>(false);

  // Sync browser back/forward buttons with /authority route
  useEffect(() => {
    const onPopState = () => {
      setIsAuthority(isAuthorityPath());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleToggleAuthority = (next: boolean) => {
    runViewTransition(() => {
      setIsAuthority(next);
    });
    const targetPath = next ? '/authority' : '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
  };

  const handleNavigateWorkerTab = (tab: WorkerTab) => {
    if (tab === activeWorkerTab && !showSettings) return;
    runViewTransition(() => {
      setShowSettings(false);
      setActiveWorkerTab(tab);
    });
  };

  // Save preferences & sync root <html> attributes/classes
  useEffect(() => {
    writeStorage('c_heat_lang', lang);
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    writeStorage('c_heat_theme_v2', darkMode ? 'dark' : 'light');
    if (darkMode) {
      document.documentElement.classList.add('dark');
      document.body.classList.add('dark');
      document.documentElement.style.colorScheme = 'dark';
    } else {
      document.documentElement.classList.remove('dark');
      document.body.classList.remove('dark');
      document.documentElement.style.colorScheme = 'light';
    }
  }, [darkMode]);

  useEffect(() => {
    writeStorage('c_heat_contrast', highContrast.toString());
    document.documentElement.classList.toggle('high-contrast-mode', highContrast);
  }, [highContrast]);

  useEffect(() => {
    writeStorage('c_heat_largetext', largeText.toString());
    document.documentElement.classList.toggle('large-text-mode', largeText);
  }, [largeText]);

  // First-time sign-up bootstrap: anonymous auth + check users/{auth.uid}
  useEffect(() => {
    if (isAuthority) {
      setOnboardingState('ready');
      return;
    }

    let cancelled = false;

    async function bootstrapUserOnboarding() {
      if (!isFirebaseConfigured) {
        if (!cancelled) {
          setUserProfile(null);
          setOnboardingState('signup');
        }
        return;
      }

      try {
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Onboarding check timed out')), 8000)
        );
        const user = await Promise.race([ensureAnonymousUser(), timeoutPromise]);
        const profile = await Promise.race([getOwnUserProfile(user.uid), timeoutPromise]);
        if (cancelled) return;

        if (profile) {
          try {
            localStorage.setItem(ONBOARDING_STORAGE_KEY, user.uid);
          } catch {
            // Ignore storage errors
          }
          setUserProfile(profile);
          setLang(profile.lang);
          setSelectedZoneId(mapSignUpAreaToAppZone(profile.zone));
          setOnboardingState('ready');
        } else {
          // Auth user exists but Firestore document is missing -> show sign-up again
          try {
            localStorage.removeItem(ONBOARDING_STORAGE_KEY);
          } catch {
            // Ignore storage errors
          }
          setUserProfile(null);
          setOnboardingState('signup');
        }
      } catch {
        if (cancelled) return;
        // Fallback if this device already completed sign-up previously
        const savedUid = localStorage.getItem(ONBOARDING_STORAGE_KEY);
        if (savedUid) {
          setOnboardingState('ready');
        } else {
          setUserProfile(null);
          setOnboardingState('signup');
        }
      }
    }

    bootstrapUserOnboarding();
    return () => {
      cancelled = true;
    };
  }, [isAuthority]);

  const lastLoadAtRef = useRef<number>(0);

  // Load worker data resiliently — always clears loading in finally
  const loadData = useCallback(async () => {
    lastLoadAtRef.current = Date.now();
    try {
      const [zonesRes, reliefRes, alertsRes, breaksRes] = await Promise.allSettled([
        fetchAllZones(),
        fetchReliefPoints(),
        fetchAlerts(),
        fetchBreaks(),
      ]);

      if (zonesRes.status === 'fulfilled' && zonesRes.value.length > 0) {
        setZones(zonesRes.value);
        setError(null);
      } else {
        const reason =
          zonesRes.status === 'rejected'
            ? zonesRes.reason instanceof Error
              ? zonesRes.reason.message
              : String(zonesRes.reason || 'Request failed')
            : 'No heat zones returned by server';
        console.warn('Unable to fetch zones:', reason);
        setError(
          `Unable to load live heat data (${reason}). Please check your connection or try again.`
        );
      }

      if (reliefRes.status === 'fulfilled') {
        setReliefPoints(reliefRes.value);
      }
      if (alertsRes.status === 'fulfilled') {
        setAlerts(alertsRes.value);
      }
      if (breaksRes.status === 'fulfilled') {
        setTodayBreakCount(breaksRes.value.total_today || 0);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unexpected network error';
      console.warn('Unexpected error loading worker data:', msg);
      setError(`Unable to load heat data (${msg}). Please try again.`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthority) return;
    loadData();
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      loadData();
    }, 60000);

    const onVisibilityChange = () => {
      if (!document.hidden && Date.now() - lastLoadAtRef.current >= 45000) {
        loadData();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [loadData, isAuthority]);

  // "Use my location": called ONLY on explicit user tap. Never persisted anywhere.
  const handleAutoDetectLocation = async () => {
    if (isLocating) return;
    setIsLocating(true);
    setLocationMessage(null);
    try {
      const coords = await getUserLocation();
      setUserCoords(coords);

      const weatherRes = await fetchLocationWeather(coords.lat, coords.lng);
      setLocationWeather(weatherRes.reading);
      setLocationWeatherStatus({
        isLive: weatherRes.isLive,
        updatedTimeStr: weatherRes.updatedTimeStr,
        error: weatherRes.error,
      });
      setAlertBannerDismissed(false);
    } catch (err: any) {
      // Clear unverified coordinates on failure
      setUserCoords(null);
      setLocationWeather(null);
      setLocationWeatherStatus(null);

      // Fall back to the nearest of the 5 areas (T. Nagar, Koyambedu, Guindy, Marina, Ennore)
      const currentZone = zones.find((z) => z.id === selectedZoneId);
      const refLat = currentZone?.lat ?? 13.06;
      const refLng = currentZone?.lng ?? 80.22;
      const nearest5 = findNearestArea(refLat, refLng);
      setSelectedZoneId(nearest5.id);

      const isDenied = err instanceof LocationError && err.code === 'DENIED';
      const fallbackMsg =
        lang === 'ta'
          ? isDenied
            ? `இருப்பிட அனுமதி மறுக்கப்பட்டது. அருகிலுள்ள பகுதி (${nearest5.name}) காட்டப்படுகிறது.`
            : `உங்கள் இருப்பிடத்தைக் கண்டறிய முடியவில்லை. அருகிலுள்ள பகுதி (${nearest5.name}) காட்டப்படுகிறது.`
          : isDenied
            ? `Location permission was denied. Showing nearest area: ${nearest5.name}.`
            : `${err?.message || 'Location is unavailable.'} Showing nearest area: ${nearest5.name}.`;

      setLocationMessage({ type: 'error', text: fallbackMsg });
    } finally {
      setIsLocating(false);
    }
  };

  const handleSelectZoneManual = (zoneId: string) => {
    setSelectedZoneId(zoneId);
    setUserCoords(null);
    setLocationWeather(null);
    setLocationWeatherStatus(null);
    setLocationMessage(null);
    setAlertBannerDismissed(false);
  };

  const handleRefreshLocationWeather = useCallback(async () => {
    if (!userCoords) return;
    try {
      const weatherRes = await fetchLocationWeather(userCoords.lat, userCoords.lng);
      setLocationWeather(weatherRes.reading);
      setLocationWeatherStatus({
        isLive: weatherRes.isLive,
        updatedTimeStr: weatherRes.updatedTimeStr,
        error: weatherRes.error,
      });
    } catch (err: any) {
      setLocationWeatherStatus((prev) => ({
        isLive: false,
        updatedTimeStr: prev?.updatedTimeStr || '',
        error: err?.message || 'Unable to refresh weather for your location.',
      }));
    }
  }, [userCoords]);

  // Refresh single-point user location weather every 15 minutes while visible and active
  useEffect(() => {
    if (!userCoords) return;
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      handleRefreshLocationWeather();
    }, 15 * 60 * 1000);
    return () => clearInterval(interval);
  }, [userCoords, handleRefreshLocationWeather]);

  // Automatically load weather for saved device GPS location once onboarded
  useEffect(() => {
    if (isAuthority || onboardingState !== 'ready' || !savedLocation) return;
    let cancelled = false;
    setUserCoords({ lat: savedLocation.lat, lng: savedLocation.lng });
    fetchLocationWeather(savedLocation.lat, savedLocation.lng)
      .then((weatherRes) => {
        if (cancelled) return;
        setLocationWeather(weatherRes.reading);
        setLocationWeatherStatus({
          isLive: weatherRes.isLive,
          updatedTimeStr: weatherRes.updatedTimeStr,
          error: weatherRes.error,
        });
      })
      .catch(() => {
        // Keep nearest area weather if GPS weather fetch fails
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthority, onboardingState, savedLocation]);

  // Active risk for pinned alert banner directly beneath the top bar
  const activeZone = zones.find((z) => z.id === selectedZoneId) || zones[0];
  const isUsingEsp32 = Boolean(
    preferEsp32 &&
      liveSensor.isLive &&
      liveSensor.heatIndex !== null &&
      liveSensor.riskLevel !== null
  );
  const activeRisk = isUsingEsp32
    ? liveSensor.riskLevel
    : userCoords && locationWeather
      ? locationWeather.risk
      : activeZone?.current_reading?.risk || null;
  const activeHI = isUsingEsp32
    ? liveSensor.heatIndex
    : userCoords && locationWeather
      ? locationWeather.heat_index
      : activeZone?.current_reading?.heat_index ?? null;

  // Notify ONLY when Open-Meteo heat risk rises into Moderate, High, or Extreme
  useEffect(() => {
    if (isAuthority || onboardingState !== 'ready' || !activeRisk || activeHI === null) {
      return;
    }

    const prevRisk = lastObservedRiskRef.current;
    lastObservedRiskRef.current = activeRisk;

    if (!heatNotifyEnabled || isUsingEsp32) return;

    if (shouldNotifyHeatRise(prevRisk, activeRisk)) {
      const locationName =
        userCoords && locationWeather
          ? lang === 'ta'
            ? 'உங்கள் இருப்பிடம்'
            : 'Your saved location'
          : activeZone
            ? lang === 'ta'
              ? activeZone.name_ta
              : activeZone.name
            : 'Chennai';

      sendHeatRiseNotification({
        risk: activeRisk,
        heatIndex: activeHI,
        locationName,
        lang,
      }).catch(() => {});
    }
  }, [
    isAuthority,
    onboardingState,
    activeRisk,
    activeHI,
    heatNotifyEnabled,
    isUsingEsp32,
    userCoords,
    locationWeather,
    activeZone,
    lang,
  ]);

  // Live ESP32 temperature-increase push notifications (triggers on +1.0°C temp rise, +1.5°C HI rise, or risk escalation)
  useEffect(() => {
    if (
      isAuthority ||
      onboardingState !== 'ready' ||
      !liveSensor.isLive ||
      liveSensor.temperature === null ||
      liveSensor.humidity === null ||
      liveSensor.heatIndex === null ||
      liveSensor.riskLevel === null
    ) {
      return;
    }

    const nextTemp = liveSensor.temperature;
    const nextHI = liveSensor.heatIndex;
    const nextHum = liveSensor.humidity;
    const nextRisk = liveSensor.riskLevel;

    // Seed baseline on first live packet without firing a false alert on initial page load
    if (lastEsp32TempRef.current === null || lastEsp32HeatIndexRef.current === null) {
      lastEsp32TempRef.current = nextTemp;
      lastEsp32HeatIndexRef.current = nextHI;
      lastEsp32RiskRef.current = nextRisk;
      return;
    }

    const prevTemp = lastEsp32TempRef.current;
    const prevHI = lastEsp32HeatIndexRef.current;
    const prevRisk = lastEsp32RiskRef.current;

    // Track downward cooling so a future rise triggers cleanly again
    if (nextTemp < prevTemp && nextHI <= prevHI) {
      lastEsp32TempRef.current = nextTemp;
      lastEsp32HeatIndexRef.current = nextHI;
      lastEsp32RiskRef.current = nextRisk;
      return;
    }

    const tempDelta = nextTemp - prevTemp;
    const hiDelta = nextHI - prevHI;
    const riskEscalated = shouldNotifyHeatRise(prevRisk, nextRisk);
    const cooldownElapsed = Date.now() - lastEsp32NotifyAtRef.current >= 60_000;
    const notableRise = (tempDelta >= 1.0 || hiDelta >= 1.5) && cooldownElapsed;

    if (!riskEscalated && !notableRise) {
      return;
    }

    lastEsp32TempRef.current = nextTemp;
    lastEsp32HeatIndexRef.current = nextHI;
    lastEsp32RiskRef.current = nextRisk;
    lastEsp32NotifyAtRef.current = Date.now();

    if (!heatNotifyEnabled) return;

    const payload = {
      prevTemp,
      nextTemp,
      heatIndex: nextHI,
      humidity: nextHum,
      risk: nextRisk,
      lang,
    };

    const copy = buildEsp32TempIncreaseCopy(payload);
    setEsp32RiseToast({ title: copy.title, body: copy.body, risk: nextRisk });
    sendEsp32TempIncreaseNotification(payload).catch(() => {});
  }, [
    isAuthority,
    onboardingState,
    liveSensor.isLive,
    liveSensor.temperature,
    liveSensor.humidity,
    liveSensor.heatIndex,
    liveSensor.riskLevel,
    heatNotifyEnabled,
    lang,
  ]);

  // Auto-dismiss in-app ESP32 temperature-rise toast after 12 seconds
  useEffect(() => {
    if (!esp32RiseToast) return;
    const timer = setTimeout(() => setEsp32RiseToast(null), 12_000);
    return () => clearTimeout(timer);
  }, [esp32RiseToast]);

  const handleEnableTempNotifications = useCallback(async () => {
    const result = await requestHeatNotificationPermission();
    setNotifyPermission(result);
    if (result === 'granted') {
      setHeatNotifyEnabled(true);
      setHeatNotifyPreference(true);
    }
  }, []);
  const showPinnedAlertBanner =
    !isAuthority &&
    !loading &&
    !alertBannerDismissed &&
    activeRisk !== null &&
    activeRisk !== 'low' &&
    activeWorkerTab !== 'map';

  const pinnedBannerToken = activeRisk ? getRiskToken(activeRisk) : null;
  const pinnedBannerAdvice =
    activeRisk && activeHI !== null ? getHeatAdvice(activeRisk, activeHI, lang) : null;

  const activeUpdatedTimeStr = activeZone?.current_reading?.time
    ? new Date(activeZone.current_reading.time).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  const isWorkerMapFullscreen =
    !isAuthority &&
    onboardingState === 'ready' &&
    !showSettings &&
    !loading &&
    activeWorkerTab === 'map';

  const handleSignUpComplete = (
    uid: string,
    profile: UserProfileDoc,
    nextSavedLocation: SavedDeviceLocation | null
  ) => {
    try {
      localStorage.setItem(ONBOARDING_STORAGE_KEY, uid);
    } catch {
      // Ignore storage errors
    }
    lastObservedRiskRef.current = null;
    setUserProfile(profile);
    setSavedLocation(nextSavedLocation);
    setHeatNotifyEnabled(true);
    setLang(profile.lang);
    setSelectedZoneId(mapSignUpAreaToAppZone(profile.zone));
    setActiveWorkerTab('home');
    setShowSettings(false);
    setOnboardingState('ready');
  };

  const handleSettingsUpdated = (
    nextZone: SignUpAreaId,
    nextLang: Language,
    nextSavedLocation: SavedDeviceLocation | null
  ) => {
    lastObservedRiskRef.current = null;
    setUserProfile((prev) => (prev ? { ...prev, zone: nextZone, lang: nextLang } : prev));
    setSavedLocation(nextSavedLocation);
    setLang(nextLang);
    if (!nextSavedLocation) {
      handleSelectZoneManual(mapSignUpAreaToAppZone(nextZone));
    } else {
      setSelectedZoneId(mapSignUpAreaToAppZone(nextZone));
    }
  };

  const handleToggleHeatNotify = (enabled: boolean) => {
    setHeatNotifyEnabled(enabled);
    setHeatNotifyPreference(enabled);
  };

  const handleAccountDeleted = () => {
    lastObservedRiskRef.current = null;
    setUserProfile(null);
    setSavedLocation(null);
    setUserCoords(null);
    setLocationWeather(null);
    setLocationWeatherStatus(null);
    setShowSettings(false);
    setActiveWorkerTab('home');
    setOnboardingState('signup');
  };

  // First-time check loading screen (Worker route only)
  if (!isAuthority && onboardingState === 'checking') {
    return (
      <ErrorBoundary>
        <div
          className={`${darkMode ? 'dark' : ''} min-h-screen flex flex-col items-center justify-center bg-[var(--hg-bg)] text-[var(--hg-text)] p-6`}
          aria-busy="true"
        >
          <div className="w-full max-w-md space-y-4">
            <div className="hg-skeleton h-14 w-14 rounded-2xl mx-auto" />
            <div className="hg-skeleton h-8 w-56 mx-auto" />
            <div className="hg-skeleton h-72 w-full rounded-[20px]" />
          </div>
        </div>
      </ErrorBoundary>
    );
  }

  const routeFallback = (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-4 pb-28" aria-busy="true">
      <div className="hg-skeleton h-12 w-56 rounded-xl" />
      <div className="hg-skeleton h-64 w-full rounded-[20px]" />
    </div>
  );

  // First-time Sign-Up Screen (shown only on first open or if users/{uid} doc is missing)
  if (!isAuthority && onboardingState === 'signup') {
    return (
      <ErrorBoundary>
        <div
          className={`${darkMode ? 'dark' : ''} min-h-screen bg-[var(--hg-bg)] text-[var(--hg-text)] transition-colors duration-200`}
        >
          <Suspense fallback={routeFallback}>
            <SignUpScreen
              initialLang={lang}
              onChangeLang={setLang}
              onComplete={handleSignUpComplete}
            />
          </Suspense>
        </div>
      </ErrorBoundary>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
    <ErrorBoundary>
      <div
        className={`${darkMode ? 'dark' : ''} ${
          isWorkerMapFullscreen ? 'h-[100dvh] overflow-hidden' : 'min-h-screen'
        } flex flex-col bg-[var(--hg-bg)] text-[var(--hg-text)] transition-colors duration-200`}
      >
        {/* Universal Top Bar */}
        <Header
          lang={lang}
          setLang={setLang}
          isAuthority={isAuthority}
          onToggleAuthority={handleToggleAuthority}
          highContrast={highContrast}
          setHighContrast={setHighContrast}
          largeText={largeText}
          setLargeText={setLargeText}
          darkMode={darkMode}
          setDarkMode={setDarkMode}
          isOnline={isOnline}
          zones={zones}
          selectedZoneId={selectedZoneId}
          onSelectZone={handleSelectZoneManual}
          onAutoDetectLocation={handleAutoDetectLocation}
          isLocating={isLocating}
          userCoords={userCoords}
          locationWeatherStatus={locationWeatherStatus}
          fallbackUpdatedTimeStr={activeUpdatedTimeStr}
          hideLocationBar={isWorkerMapFullscreen || showSettings}
          showSettings={showSettings}
          onOpenSettings={() =>
            runViewTransition(() => {
              setShowSettings((prev) => !prev);
            })
          }
          activeWorkerTab={activeWorkerTab}
          onSelectWorkerTab={handleNavigateWorkerTab}
          alertsCount={alerts.filter((a) => a.level === 'extreme').length}
        />

        {/* Pinned Dismissible Risk Alert Banner under Top Bar (Moderate / High / Extreme) */}
        {showPinnedAlertBanner && activeRisk && pinnedBannerToken && pinnedBannerAdvice && (
          <div
            role="alert"
            className={`w-full border-b ${pinnedBannerToken.bannerClass} transition-colors duration-200`}
          >
            <div className="max-w-7xl mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                <RiskBadge risk={activeRisk} lang={lang} compact />
                <p className="text-sm font-semibold leading-snug line-clamp-2 sm:line-clamp-1">
                  {pinnedBannerAdvice.advice}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {activeWorkerTab !== 'alerts' && (
                  <button
                    type="button"
                    onClick={() => setActiveWorkerTab('alerts')}
                    className="min-h-[44px] px-3 rounded-xl bg-black/10 dark:bg-white/10 hover:bg-black/15 dark:hover:bg-white/15 text-xs font-extrabold whitespace-nowrap cursor-pointer transition"
                  >
                    {lang === 'ta' ? 'விவரம்' : 'Details'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setAlertBannerDismissed(true)}
                  aria-label={lang === 'ta' ? 'எச்சரிக்கையை மூடு' : 'Dismiss alert banner'}
                  className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 transition cursor-pointer"
                >
                  <X className="w-4 h-4" strokeWidth={2} />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <main
          className={`flex-1 w-full ${
            isWorkerMapFullscreen
              ? 'min-h-0 pb-[calc(5.25rem+env(safe-area-inset-bottom))] lg:pb-0'
              : ''
          }`}
        >
          {isAuthority ? (
            /* Read-Only GCC Authority Portal (/authority) */
            <Suspense fallback={routeFallback}>
              <AuthorityDashboard lang={lang} />
            </Suspense>
          ) : loading && zones.length === 0 ? (
            /* Weather-Product Loading Skeleton */
            <div
              className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6 pb-28"
              aria-busy="true"
              aria-label={
                lang === 'ta'
                  ? 'சென்னை வானிலை தகவல்கள் பெறப்படுகின்றன'
                  : 'Loading Chennai heat conditions'
              }
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 space-y-6">
                  <div className="hg-skeleton h-64 w-full rounded-[20px]" />
                  <div className="flex gap-3 overflow-hidden">
                    {Array.from({ length: 6 }).map((_, idx) => (
                      <div key={idx} className="hg-skeleton h-32 w-[86px] shrink-0 rounded-2xl" />
                    ))}
                  </div>
                </div>
                <div className="lg:col-span-5 grid grid-cols-2 gap-4 content-start">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div key={idx} className="hg-skeleton h-28 w-full rounded-[18px]" />
                  ))}
                </div>
              </div>
              {error && (
                <div className="hg-card p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-amber-300 dark:border-amber-700/70">
                  <div className="flex items-center gap-3">
                    <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <p className="text-sm font-semibold text-[var(--hg-text)]">{error}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setLoading(true);
                      loadData();
                    }}
                    className="min-h-[48px] px-4 rounded-[10px] bg-[var(--hg-action-bg)] hover:bg-[var(--hg-action-hover)] text-[var(--hg-action-text)] text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>{lang === 'ta' ? 'மீண்டும் முயற்சி' : 'Retry'}</span>
                  </button>
                </div>
              )}
            </div>
          ) : !loading && zones.length === 0 && !showSettings ? (
            /* Visible Error State when fetch failed and no cached zones exist */
            <div className="max-w-xl mx-auto px-4 sm:px-6 py-12 pb-28">
              <div
                role="alert"
                className="hg-card p-6 sm:p-8 space-y-5 border-red-300 dark:border-red-800/70 text-center"
              >
                <div className="h-14 w-14 rounded-2xl bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
                  <AlertTriangle className="w-7 h-7" strokeWidth={1.75} />
                </div>
                <div className="space-y-2">
                  <h2 className="text-xl font-extrabold text-[var(--hg-text)]">
                    {lang === 'ta'
                      ? 'வெப்பத் தகவல்களைப் பெற முடியவில்லை'
                      : 'Unable to Load Heat Data'}
                  </h2>
                  <p className="text-sm sm:text-base text-[var(--hg-text-secondary)] leading-relaxed">
                    {error ||
                      (lang === 'ta'
                        ? 'சேவையகத்துடன் இணைக்க முடியவில்லை. இணைய இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.'
                        : 'Could not connect to the weather API. Please check your connection and try again.')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setLoading(true);
                    setError(null);
                    loadData();
                  }}
                  className="min-h-[48px] px-6 rounded-[10px] bg-[var(--hg-action-bg)] hover:bg-[var(--hg-action-hover)] text-[var(--hg-action-text)] text-sm font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" strokeWidth={2} />
                  <span>{lang === 'ta' ? 'மீண்டும் முயற்சி' : 'Retry'}</span>
                </button>
              </div>
            </div>
          ) : (
            /* Outdoor Worker View */
            <div className={isWorkerMapFullscreen ? 'h-full w-full' : ''}>
              {showSettings ? (
                <Suspense fallback={routeFallback}>
                  <WorkerSettings
                    profile={userProfile}
                    savedLocation={savedLocation}
                    heatNotifyEnabled={heatNotifyEnabled}
                    onToggleHeatNotify={handleToggleHeatNotify}
                    lang={lang}
                    onChangeLang={setLang}
                    onProfileUpdated={handleSettingsUpdated}
                    onAccountDeleted={handleAccountDeleted}
                    onClose={() => setShowSettings(false)}
                  />
                </Suspense>
              ) : (
                <>
                  {activeWorkerTab === 'home' && (
                    <WorkerHome
                      zones={zones}
                      selectedZoneId={selectedZoneId}
                      onSelectZone={handleSelectZoneManual}
                      lang={lang}
                      setLang={setLang}
                      onAutoDetectLocation={handleAutoDetectLocation}
                      isLocating={isLocating}
                      userCoords={userCoords}
                      locationWeather={locationWeather}
                      locationWeatherStatus={locationWeatherStatus}
                      locationMessage={locationMessage}
                      onRefreshLocationWeather={handleRefreshLocationWeather}
                      onNavigateTab={(tab) => handleNavigateWorkerTab(tab)}
                      reliefPoints={reliefPoints}
                      todayBreakCount={todayBreakCount}
                      liveSensor={liveSensor}
                      preferEsp32={preferEsp32}
                      onTogglePreferEsp32={() => setPreferEsp32((prev) => !prev)}
                      tempAlertsActive={notifyPermission === 'granted' && heatNotifyEnabled}
                      tempAlertsPermission={notifyPermission}
                      onEnableTempAlerts={handleEnableTempNotifications}
                      onToggleTempAlerts={() => handleToggleHeatNotify(!heatNotifyEnabled)}
                    />
                  )}

                  {activeWorkerTab === 'map' && (
                    <Suspense fallback={routeFallback}>
                      <WorkerMap
                        zones={zones}
                        reliefPoints={reliefPoints}
                        selectedZoneId={selectedZoneId}
                        onSelectZone={handleSelectZoneManual}
                        lang={lang}
                        userCoords={userCoords}
                        locationWeather={locationWeather}
                        locationWeatherStatus={locationWeatherStatus}
                        onLocateMe={handleAutoDetectLocation}
                        isLocating={isLocating}
                        locationMessage={locationMessage}
                        onNavigateTab={(tab) => handleNavigateWorkerTab(tab)}
                      />
                    </Suspense>
                  )}

                  {activeWorkerTab === 'coolroute' && (
                    <Suspense fallback={routeFallback}>
                      <WorkerCoolRoute
                        zones={zones}
                        reliefPoints={reliefPoints}
                        selectedZoneId={selectedZoneId}
                        userCoords={userCoords}
                        onLocateMe={handleAutoDetectLocation}
                        isLocating={isLocating}
                        lang={lang}
                      />
                    </Suspense>
                  )}

                  {activeWorkerTab === 'nearby' && (
                    <Suspense fallback={routeFallback}>
                      <WorkerNearby
                        reliefPoints={reliefPoints}
                        zones={zones}
                        selectedZoneId={selectedZoneId}
                        userCoords={userCoords}
                        lang={lang}
                      />
                    </Suspense>
                  )}

                  {activeWorkerTab === 'alerts' && (
                    <Suspense fallback={routeFallback}>
                      <WorkerAlerts
                        alerts={alerts}
                        zones={zones}
                        selectedZoneId={selectedZoneId}
                        lang={lang}
                        onRefreshBreaks={loadData}
                        todayBreakCount={todayBreakCount}
                      />
                    </Suspense>
                  )}
                </>
              )}

              {/* Worker Mobile-first Bottom Navigation Tabs */}
              <BottomNav
                activeTab={activeWorkerTab}
                setActiveTab={handleNavigateWorkerTab}
                lang={lang}
                alertsCount={alerts.filter((a) => a.level === 'extreme').length}
              />
            </div>
          )}
        </main>

        {/* Live ESP32 Temperature-Rise Foreground Alert Toast */}
        {esp32RiseToast && !isAuthority && (
          <div
            role="alert"
            aria-live="assertive"
            className="fixed top-20 right-4 left-4 sm:left-auto sm:w-[400px] z-50 hg-card p-4 border-l-4 border-l-[#D95D39] shadow-lg space-y-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <RiskBadge risk={esp32RiseToast.risk} lang={lang} compact />
                <p className="text-sm font-extrabold text-[var(--hg-text)] leading-snug">
                  {esp32RiseToast.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEsp32RiseToast(null)}
                aria-label={lang === 'ta' ? 'மூடு' : 'Dismiss alert'}
                className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center hover:bg-[var(--hg-surface-muted)] text-[var(--hg-text-muted)] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs sm:text-sm text-[var(--hg-text-secondary)] leading-relaxed">
              {esp32RiseToast.body}
            </p>
            {notifyPermission === 'default' && (
              <button
                type="button"
                onClick={handleEnableTempNotifications}
                className="min-h-[40px] px-3.5 rounded-[8px] bg-[var(--hg-action-bg)] hover:bg-[var(--hg-action-hover)] text-[var(--hg-action-text)] text-xs font-extrabold cursor-pointer transition"
              >
                {lang === 'ta' ? 'புஷ் அறிவிப்புகளை இயக்கு' : 'Enable Browser Push Alerts'}
              </button>
            )}
          </div>
        )}

        {/* Offline Toast Indicator */}
        <OfflineIndicator lang={lang} />
      </div>
    </ErrorBoundary>
    </MotionConfig>
  );
}
