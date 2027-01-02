import { useEffect, useState } from 'react';
import { doc, onSnapshot, Timestamp } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../firebase';
import { RiskLevel } from '../types';
import { calculateRothfuszHeatIndex } from '../utils/heatIndex';
import { useOnlineStatus } from './useOnlineStatus';

export type TelemetrySource = 'esp32' | 'open-meteo';
export type TelemetryRiskZone = 'safe' | 'caution' | 'danger';

export interface LiveSensorData {
  temperature: number | null;
  humidity: number | null;
  heatIndex: number | null;
  updatedAt: Date | null;
  updatedTimeStr: string;
  isLive: boolean;
  isStale: boolean;
  riskZone: TelemetryRiskZone | null;
  riskLevel: RiskLevel | null;
  loading: boolean;
  error: string | null;
}

const DEFAULT_STALE_AFTER_MS = 15 * 60 * 1000; // 15 minutes

const FALLBACK_SENSOR_STATE: LiveSensorData = {
  temperature: null,
  humidity: null,
  heatIndex: null,
  updatedAt: null,
  updatedTimeStr: '',
  isLive: false,
  isStale: false,
  riskZone: null,
  riskLevel: null,
  loading: false,
  error: null,
};

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function parseUpdatedAt(value: unknown): Date | null {
  if (!value) return null;

  if (value instanceof Timestamp) {
    const date = value.toDate();
    return Number.isNaN(date.getTime()) ? null : date;
  }

  if (typeof value === 'object' && value !== null) {
    const maybeTimestamp = value as { toDate?: () => Date; seconds?: unknown };
    if (typeof maybeTimestamp.toDate === 'function') {
      try {
        const date = maybeTimestamp.toDate();
        return date instanceof Date && !Number.isNaN(date.getTime()) ? date : null;
      } catch {
        return null;
      }
    }
    if (typeof maybeTimestamp.seconds === 'number' && Number.isFinite(maybeTimestamp.seconds)) {
      const date = new Date(maybeTimestamp.seconds * 1000);
      return Number.isNaN(date.getTime()) ? null : date;
    }
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    const ms = value < 1e12 ? value * 1000 : value;
    const date = new Date(ms);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  if (typeof value === 'string' && value.trim() !== '') {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  return null;
}

function formatTime(date: Date | null): string {
  if (!date || Number.isNaN(date.getTime())) return '';
  try {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

/**
 * Classifies live ESP32 + DHT22 heat index into 3 hardware safety zones:
 * - < 32°C: Safe
 * - 32°C to < 41°C: Caution
 * - >= 41°C: Danger
 */
export function getTelemetryRiskZone(heatIndexC: number): TelemetryRiskZone {
  if (heatIndexC < 32) return 'safe';
  if (heatIndexC < 41) return 'caution';
  return 'danger';
}

/**
 * Maps live ESP32 heat index onto the app's 4-tier RiskLevel while honoring
 * < 32°C Safe (low), 32–41°C Caution (moderate/high), and >= 41°C Danger (extreme).
 */
export function getTelemetryRiskLevel(heatIndexC: number): RiskLevel {
  if (heatIndexC < 32) return 'low';
  if (heatIndexC < 36) return 'moderate';
  if (heatIndexC < 41) return 'high';
  return 'extreme';
}

function isTimestampStale(updatedAt: Date | null, nowMs: number, staleAfterMs: number): boolean {
  if (!updatedAt) return false;
  return nowMs - updatedAt.getTime() > staleAfterMs;
}

/**
 * Real-time Firestore listener for ESP32 + DHT22 telemetry at `telemetry/live`.
 * Uses `db` initialized from `import.meta.env.VITE_FIREBASE_*` in `src/firebase.ts`.
 * Falls back safely (`isLive: false`, `null` readings) if Firebase is unconfigured,
 * offline, the document is missing/malformed, or `updatedAt` is stale.
 */
export function useLiveSensor(
  enabled: boolean = true,
  staleAfterMs: number = DEFAULT_STALE_AFTER_MS
): LiveSensorData {
  const isOnline = useOnlineStatus();
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [state, setState] = useState<LiveSensorData>(() => ({
    ...FALLBACK_SENSOR_STATE,
    loading: Boolean(enabled && isFirebaseConfigured && db),
  }));

  useEffect(() => {
    if (!enabled || !isFirebaseConfigured || !db) {
      setState(FALLBACK_SENSOR_STATE);
      return;
    }

    let unsubscribe: (() => void) | null = null;

    try {
      const telemetryRef = doc(db, 'telemetry', 'live');

      unsubscribe = onSnapshot(
        telemetryRef,
        (snapshot) => {
          if (!snapshot.exists()) {
            setState(FALLBACK_SENSOR_STATE);
            return;
          }

          const data = snapshot.data() as Record<string, unknown> | undefined;
          if (!data) {
            setState(FALLBACK_SENSOR_STATE);
            return;
          }

          const temperature = toFiniteNumber(data.temperature);
          const rawHumidity = toFiniteNumber(data.humidity);
          const rawHeatIndex = toFiniteNumber(data.heatIndex);

          if (temperature === null || rawHumidity === null) {
            setState(FALLBACK_SENSOR_STATE);
            return;
          }

          const humidity = Math.max(0, Math.min(100, rawHumidity));
          const computedHeatIndex =
            rawHeatIndex !== null
              ? rawHeatIndex
              : calculateRothfuszHeatIndex(temperature, humidity);

          if (!Number.isFinite(computedHeatIndex)) {
            setState(FALLBACK_SENSOR_STATE);
            return;
          }

          const updatedAt = parseUpdatedAt(data.updatedAt);
          const currentNow = Date.now();
          setNowMs(currentNow);
          const stale = isTimestampStale(updatedAt, currentNow, staleAfterMs);

          setState({
            temperature: Math.round(temperature * 10) / 10,
            humidity: Math.round(humidity * 10) / 10,
            heatIndex: Math.round(computedHeatIndex * 10) / 10,
            updatedAt,
            updatedTimeStr: formatTime(updatedAt),
            isLive: !stale,
            isStale: stale,
            riskZone: getTelemetryRiskZone(computedHeatIndex),
            riskLevel: getTelemetryRiskLevel(computedHeatIndex),
            loading: false,
            error: null,
          });
        },
        (err) => {
          console.warn('Firestore telemetry/live listener fallback:', err.message);
          setState({
            ...FALLBACK_SENSOR_STATE,
            error: err.message || 'Unable to read live ESP32 telemetry',
          });
        }
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to attach sensor listener';
      console.warn('Firestore telemetry/live setup failed:', message);
      setState({
        ...FALLBACK_SENSOR_STATE,
        error: message,
      });
    }

    return () => {
      if (unsubscribe) {
        unsubscribe();
      }
    };
  }, [enabled, staleAfterMs]);

  // Periodically re-evaluate timestamp freshness so offline hardware falls back cleanly
  useEffect(() => {
    if (!enabled || !state.updatedAt) return;
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => clearInterval(timer);
  }, [enabled, state.updatedAt]);

  if (!enabled || !isOnline) {
    return {
      ...FALLBACK_SENSOR_STATE,
      error: state.error,
    };
  }

  if (state.temperature === null || state.humidity === null || state.heatIndex === null) {
    return state;
  }

  const stale = isTimestampStale(state.updatedAt, nowMs, staleAfterMs);
  if (stale) {
    return {
      ...FALLBACK_SENSOR_STATE,
      updatedAt: state.updatedAt,
      updatedTimeStr: state.updatedTimeStr,
      isStale: true,
      error: state.error,
    };
  }

  return {
    ...state,
    isLive: true,
    isStale: false,
  };
}
