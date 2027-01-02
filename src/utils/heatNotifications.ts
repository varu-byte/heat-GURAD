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

export function buildEsp32TempIncreaseCopy(params: {
  prevTemp: number;
  nextTemp: number;
  heatIndex: number;
  humidity: number;
  risk: RiskLevel;
  lang: Language;
}): { title: string; body: string } {
  const { prevTemp, nextTemp, heatIndex, humidity, risk, lang } = params;
  const delta = Math.max(0, Math.round((nextTemp - prevTemp) * 10) / 10);
  const deltaStr = delta > 0 ? `+${delta.toFixed(1)}°C` : `${nextTemp.toFixed(1)}°C`;
  const advice = getHeatAdvice(risk, heatIndex, lang);

  if (lang === 'ta') {
    const prefix =
      risk === 'extreme'
        ? 'ESP32 தீவிர வெப்ப அபாயம்'
        : risk === 'high' || risk === 'moderate'
          ? 'ESP32 வெப்பம் உயர்கிறது'
          : 'ESP32 வெப்பநிலை அதிகரிப்பு';
    const title = `${prefix} · ${deltaStr} (உணரப்படுவது ${heatIndex.toFixed(1)}°C)`;
    const body = `வெப்பநிலை ${prevTemp.toFixed(1)}°C → ${nextTemp.toFixed(1)}°C (ஈரப்பதம் ${Math.round(humidity)}%). ${advice.advice}`;
    return { title, body };
  }

  const prefix =
    risk === 'extreme'
      ? 'ESP32 Heat Danger'
      : risk === 'high' || risk === 'moderate'
        ? 'ESP32 Heat Caution'
        : 'ESP32 Temp Rising';

  const title = `${prefix} · ${deltaStr} (Feels like ${heatIndex.toFixed(1)}°C)`;
  const body = `Sensor rose from ${prevTemp.toFixed(1)}°C to ${nextTemp.toFixed(1)}°C (Humidity ${Math.round(humidity)}%). ${advice.advice}`;
  return { title, body };
}

export async function sendEsp32TempIncreaseNotification(params: {
  prevTemp: number;
  nextTemp: number;
  heatIndex: number;
  humidity: number;
  risk: RiskLevel;
  lang: Language;
}): Promise<boolean> {
  const { title, body } = buildEsp32TempIncreaseCopy(params);
  return dispatchBrowserNotification(title, body, `esp32-temp-rise-${params.risk}`);
}
