import { useCallback, useEffect, useRef, useState } from 'react';
import { Language } from '../types';
import { sendEsp32TemperatureRiseNotification } from '../utils/heatNotifications';
import { LiveSensorData, TelemetryRiskZone } from './useLiveSensor';

export type TemperatureRiseReason =
  | 'danger_threshold'
  | 'caution_threshold'
  | 'temp_jump'
  | 'heat_index_jump';

export interface TemperatureRiseAlertEvent {
  id: string;
  prevTemp: number;
  nextTemp: number;
  prevHeatIndex: number;
  nextHeatIndex: number;
  prevZone: TelemetryRiskZone;
  nextZone: TelemetryRiskZone;
  reason: TemperatureRiseReason;
  timestamp: number;
}

interface BaselineSnapshot {
  temp: number;
  heatIndex: number;
  zone: TelemetryRiskZone;
}

const TEMP_JUMP_THRESHOLD_C = 1.0;
const HEAT_INDEX_JUMP_THRESHOLD_C = 1.5;
const COOLDOWN_MS = 60_000; // 60-second anti-spam cooldown
const TOAST_AUTO_DISMISS_MS = 12_000;

function getZoneRank(zone: TelemetryRiskZone): number {
  switch (zone) {
    case 'safe':
      return 0;
    case 'caution':
      return 1;
    case 'danger':
      return 2;
  }
}

function roundTwoDecimals(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Monitors live ESP32 + DHT22 readings and triggers both a Browser/PWA notification
 * and an in-app alert toast whenever:
 * - Temperature rises by +1.0°C or more, OR
 * - Heat Index rises by +1.5°C or more, OR
 * - Heat Index crosses upward into Caution (>=32°C) or Danger (>=41°C).
 *
 * Enforces a 60-second cooldown and resets the baseline when temperature drops.
 */
export function useTemperatureRiseAlert(params: {
  liveSensor: LiveSensorData;
  enabled: boolean;
  pushEnabled: boolean;
  lang: Language;
}): {
  activeAlert: TemperatureRiseAlertEvent | null;
  dismissAlert: () => void;
} {
  const { liveSensor, enabled, pushEnabled, lang } = params;
  const baselineRef = useRef<BaselineSnapshot | null>(null);
  const lastAlertAtRef = useRef<number>(0);
  const [activeAlert, setActiveAlert] = useState<TemperatureRiseAlertEvent | null>(null);

  const dismissAlert = useCallback(() => {
    setActiveAlert(null);
  }, []);

  useEffect(() => {
    if (!enabled || !liveSensor.isLive) {
      baselineRef.current = null;
      return;
    }

    const { temperature, heatIndex, riskZone } = liveSensor;
    if (
      temperature === null ||
      heatIndex === null ||
      riskZone === null ||
      !Number.isFinite(temperature) ||
      !Number.isFinite(heatIndex)
    ) {
      return;
    }

    const base = baselineRef.current;

    // Seed baseline on the first valid live reading without firing an alert
    if (!base) {
      baselineRef.current = {
        temp: temperature,
        heatIndex,
        zone: riskZone,
      };
      return;
    }

    // Reset baseline downward whenever temperature, heat index, or risk zone drops
    if (temperature < base.temp) {
      base.temp = temperature;
    }
    if (heatIndex < base.heatIndex) {
      base.heatIndex = heatIndex;
    }
    if (getZoneRank(riskZone) < getZoneRank(base.zone)) {
      base.zone = riskZone;
    }

    const tempDelta = roundTwoDecimals(temperature - base.temp);
    const hiDelta = roundTwoDecimals(heatIndex - base.heatIndex);
    const zoneIncreased = getZoneRank(riskZone) > getZoneRank(base.zone);

    const crossedDanger = zoneIncreased && riskZone === 'danger';
    const crossedCaution = zoneIncreased && riskZone === 'caution';
    const tempJumped = tempDelta >= TEMP_JUMP_THRESHOLD_C;
    const hiJumped = hiDelta >= HEAT_INDEX_JUMP_THRESHOLD_C;

    if (!crossedDanger && !crossedCaution && !tempJumped && !hiJumped) {
      return;
    }

    const now = Date.now();
    if (now - lastAlertAtRef.current < COOLDOWN_MS) {
      return;
    }

    const reason: TemperatureRiseReason = crossedDanger
      ? 'danger_threshold'
      : crossedCaution
        ? 'caution_threshold'
        : tempJumped
          ? 'temp_jump'
          : 'heat_index_jump';

    const alertEvent: TemperatureRiseAlertEvent = {
      id: `esp32-rise-${now}`,
      prevTemp: base.temp,
      nextTemp: temperature,
      prevHeatIndex: base.heatIndex,
      nextHeatIndex: heatIndex,
      prevZone: base.zone,
      nextZone: riskZone,
      reason,
      timestamp: now,
    };

    lastAlertAtRef.current = now;
    baselineRef.current = {
      temp: temperature,
      heatIndex,
      zone: riskZone,
    };

    setActiveAlert(alertEvent);

    if (pushEnabled) {
      sendEsp32TemperatureRiseNotification({
        prevTemp: alertEvent.prevTemp,
        nextTemp: alertEvent.nextTemp,
        prevHeatIndex: alertEvent.prevHeatIndex,
        nextHeatIndex: alertEvent.nextHeatIndex,
        riskZone: alertEvent.nextZone,
        reason: alertEvent.reason,
        lang,
      }).catch(() => {});
    }
  }, [
    enabled,
    liveSensor.isLive,
    liveSensor.temperature,
    liveSensor.heatIndex,
    liveSensor.riskZone,
    pushEnabled,
    lang,
  ]);

  // Auto-dismiss in-app toast after 12 seconds so it stays unobtrusive
  useEffect(() => {
    if (!activeAlert) return;
    const timer = setTimeout(() => {
      setActiveAlert((prev) => (prev?.id === activeAlert.id ? null : prev));
    }, TOAST_AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [activeAlert]);

  return { activeAlert, dismissAlert };
}
