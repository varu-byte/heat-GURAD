import { Language, RiskLevel } from '../types';
import { getHeatAdvice, getRiskRank } from './heatIndex';

/**
 * Returns true ONLY when heat risk rises into Moderate, High, or Extreme.
 * Cooling down to Low (or staying at the same/lower tier) does NOT notify.
 */
export function shouldNotifyHeatRise(
  previousRisk: RiskLevel | null,
  nextRisk: RiskLevel
): boolean {
  if (nextRisk === 'low') return false;
  const prevRank = previousRisk ? getRiskRank(previousRisk) : 0;
  const nextRank = getRiskRank(nextRisk);
  return nextRank > prevRank;
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestHeatNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') {
    return 'granted';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

async function dispatchBrowserNotification(title: string, body: string, tag: string): Promise<boolean> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  const options: NotificationOptions = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag,
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return true;
      }
    }
  } catch {
    // Fall back to direct Notification constructor below
  }

  try {
    new Notification(title, options);
    return true;
  } catch {
    return false;
  }
}

export async function sendHeatRiseNotification(params: {
  risk: RiskLevel;
  heatIndex: number;
  locationName: string;
  lang: Language;
}): Promise<boolean> {
  const { risk, heatIndex, locationName, lang } = params;
  if (risk === 'low') return false;

  const advice = getHeatAdvice(risk, heatIndex, lang);
  const levelLabel =
    lang === 'ta'
      ? risk === 'extreme'
        ? 'தீவிர வெப்பம்'
        : risk === 'high'
          ? 'அதிக வெப்பம்'
          : 'மிதமான வெப்பம்'
      : risk === 'extreme'
        ? 'Extreme Heat Alert'
        : risk === 'high'
          ? 'High Heat Alert'
          : 'Moderate Heat Alert';

  const title = `${levelLabel} · ${locationName} (${heatIndex}°C)`;
  const body = advice.advice;
  return dispatchBrowserNotification(title, body, `heat-rise-${risk}`);
}

export async function sendEsp32TemperatureRiseNotification(params: {
  prevTemp: number;
  nextTemp: number;
  prevHeatIndex: number;
  nextHeatIndex: number;
  riskZone: 'safe' | 'caution' | 'danger';
  reason: 'danger_threshold' | 'caution_threshold' | 'temp_jump' | 'heat_index_jump';
  lang: Language;
}): Promise<boolean> {
  const { prevTemp, nextTemp, prevHeatIndex, nextHeatIndex, riskZone, reason, lang } = params;

  const tempJumpText = `${prevTemp.toFixed(1)}°C → ${nextTemp.toFixed(1)}°C`;
  const hiJumpText = `${prevHeatIndex.toFixed(1)}°C → ${nextHeatIndex.toFixed(1)}°C`;

  const title =
    lang === 'ta'
      ? reason === 'danger_threshold' || riskZone === 'danger'
        ? `ESP32 அபாய வெப்ப எச்சரிக்கை (${nextHeatIndex.toFixed(1)}°C)`
        : reason === 'caution_threshold'
          ? `ESP32 எச்சரிக்கை நிலை (${nextHeatIndex.toFixed(1)}°C)`
          : `ESP32 வெப்பநிலை உயர்வு (${tempJumpText})`
      : reason === 'danger_threshold' || riskZone === 'danger'
        ? `ESP32 Heat Danger (${nextHeatIndex.toFixed(1)}°C)`
        : reason === 'caution_threshold'
          ? `ESP32 Heat Caution (${nextHeatIndex.toFixed(1)}°C)`
          : `ESP32 Temperature Rise (${tempJumpText})`;

  const body =
    lang === 'ta'
      ? `காற்று வெப்பநிலை: ${tempJumpText} · உணரப்படும் வெப்பம்: ${hiJumpText}. நிழலில் ஓய்வெடுத்து குளிர்ந்த நீர் பருகவும்.`
      : `Air temp: ${tempJumpText} · Feels like: ${hiJumpText}. Move to shade and hydrate.`;

  return dispatchBrowserNotification(title, body, `esp32-temp-rise-${riskZone}`);
}

export async function sendTestHeatNotification(params: {
  locationName: string;
  lang: Language;
}): Promise<boolean> {
  const { locationName, lang } = params;
  const title =
    lang === 'ta'
      ? `சென்னை வெப்பக் காப்பகம் · சோதனை அறிவிப்பு`
      : `Chennai Heat Guard · Test Alert`;
  const body =
    lang === 'ta'
      ? `${locationName} பகுதியில் வெப்பம் மிதமான, அதிக அல்லது தீவிர நிலைக்கு உயரும் போது உடனே அறிவிப்பு வரும்.`
      : `You will be notified whenever heat in ${locationName} rises to Moderate, High, or Extreme.`;
  return dispatchBrowserNotification(title, body, 'heat-rise-test');
}
