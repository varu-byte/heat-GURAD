import { RiskLevel, RiskThresholds } from '../types';
import { RISK_TOKENS } from '../theme/tokens';

export const DEFAULT_RISK_THRESHOLDS: RiskThresholds = {
  moderate: 32,
  high: 36,
  extreme: 41,
};

/**
 * Calculates Heat Index in Celsius using the standard NOAA Rothfusz regression equation.
 * @param tempC Temperature in Celsius
 * @param humidity Relative Humidity in % (0 - 100)
 * @returns Heat Index in Celsius rounded to 1 decimal place
 */
export function calculateRothfuszHeatIndex(tempC: number, humidity: number): number {
  const T = (tempC * 9) / 5 + 32;
  const RH = Math.max(0, Math.min(100, humidity));

  if (T < 80) {
    const simpleHI = 0.5 * (T + 61.0 + (T - 68.0) * 1.2 + RH * 0.094);
    const hiC = ((simpleHI - 32) * 5) / 9;
    return Math.round(hiC * 10) / 10;
  }

  let HI =
    -42.379 +
    2.04901523 * T +
    10.14333127 * RH -
    0.22475541 * T * RH -
    0.00683783 * T * T -
    0.05481717 * RH * RH +
    0.00122874 * T * T * RH +
    0.00085282 * T * RH * RH -
    0.00000199 * T * T * RH * RH;

  if (RH < 13 && T >= 80 && T <= 112) {
    const adj = ((13 - RH) / 4) * Math.sqrt(Math.max(0, (17 - Math.abs(T - 95)) / 17));
    HI -= adj;
  } else if (RH > 85 && T >= 80 && T <= 87) {
    const adj = ((RH - 85) / 10) * ((87 - T) / 5);
    HI += adj;
  }

  const hiC = ((HI - 32) * 5) / 9;
  return Math.round(hiC * 10) / 10;
}

export const heatIndex = calculateRothfuszHeatIndex;

/**
 * Formats an integer 24-hour clock value (0-23) into normal 12-hour AM/PM clock time
 * (e.g. 6 -> "6 AM", 12 -> "12 PM", 14 -> "2 PM", 22 -> "10 PM").
 */
export function formatHour12(hour24: number): string {
  const h = ((Math.trunc(hour24) % 24) + 24) % 24;
  if (h === 0) return '12 AM';
  if (h < 12) return `${h} AM`;
  if (h === 12) return '12 PM';
  return `${h - 12} PM`;
}

/**
 * Converts a 24-hour "HH:MM" string (e.g. "14:00", "13:30") to 12-hour clock time ("2 PM", "1:30 PM").
 */
export function formatClockTime(timeStr: string): string {
  const trimmed = timeStr.trim();
  const match = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (!match) return trimmed;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (Number.isNaN(hour) || Number.isNaN(minute)) return trimmed;
  const h = ((hour % 24) + 24) % 24;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return minute === 0 ? `${h12} ${suffix}` : `${h12}:${String(minute).padStart(2, '0')} ${suffix}`;
}

/**
 * Replaces any 24-hour HH:MM timestamps inside a text range (e.g. "06:00–10:00") with 12-hour AM/PM time.
 */
export function formatClockText(text: string): string {
  return text.replace(/\b(\d{1,2}):(\d{2})\b/g, (full) => formatClockTime(full));
}

/**
 * Categorize risk across 4 levels:
 * - low (Green): < 32°C
 * - moderate (Yellow): 32°C to < 36°C
 * - high (Orange): 36°C to <= 41°C
 * - extreme (Red): > 41°C
 */
export function getRiskLevel(
  heatIndexValue: number,
  thresholds: RiskThresholds = DEFAULT_RISK_THRESHOLDS
): RiskLevel {
  if (heatIndexValue < thresholds.moderate) {
    return 'low';
  } else if (heatIndexValue < thresholds.high) {
    return 'moderate';
  } else if (heatIndexValue <= thresholds.extreme) {
    return 'high';
  } else {
    return 'extreme';
  }
}

export function getRiskRank(risk: RiskLevel): number {
  switch (risk) {
    case 'low':
      return 0;
    case 'moderate':
      return 1;
    case 'high':
      return 2;
    case 'extreme':
      return 3;
  }
}

/**
 * Predict street-level heat index using zone urban morphology.
 */
export function predictStreetLevelHeatIndex(
  baseHeatIndex: number,
  hourNum: number,
  treeCoverPct: number,
  builtUpPct: number
): number {
  let solarFactor = 0;
  if (hourNum >= 6 && hourNum <= 8) {
    solarFactor = 0.2;
  } else if (hourNum >= 9 && hourNum <= 10) {
    solarFactor = 0.6;
  } else if (hourNum >= 11 && hourNum <= 15) {
    solarFactor = 1.0;
  } else if (hourNum >= 16 && hourNum <= 17) {
    solarFactor = 0.5;
  } else if (hourNum >= 18 && hourNum <= 19) {
    solarFactor = 0.15;
  } else {
    solarFactor = 0.05;
  }

  const builtUpThermalDelta = (builtUpPct / 100) * 3.8 * solarFactor;
  const treeCanopyCoolingDelta = (treeCoverPct / 100) * 3.2 * solarFactor;

  const predicted = baseHeatIndex + builtUpThermalDelta - treeCanopyCoolingDelta;
  return Math.round(predicted * 10) / 10;
}

/**
 * Returns advice based on 4-tier risk level and language
 */
export function getHeatAdvice(
  risk: RiskLevel,
  heatIndexValue: number,
  lang: 'en' | 'ta' = 'en'
): { title: string; advice: string; actions: string[] } {
  if (lang === 'ta') {
    if (risk === 'low') {
      return {
        title: 'குறைந்த வெப்ப ஆபத்து',
        advice: 'வழக்கமான வெளிப்புறப் பணிக்கு பாதுகாப்பானது. தொடர்ந்து தண்ணீர் குடித்து தலையை வெயிலிலிருந்து பாதுகாக்கவும்.',
        actions: [
          'ஒவ்வொரு 45 நிமிடத்திற்கும் 1 டம்ளர் தண்ணீர் குடிக்கவும்',
          'தலையில் துணி அல்லது தொப்பி அணியவும்',
          'நேரடி வெயிலில் தொடர்ச்சியாக நிற்பதைத் தவிர்க்கவும்',
        ],
      };
    } else if (risk === 'moderate') {
      return {
        title: 'மிதமான வெப்ப எச்சரிக்கை',
        advice: `உணரப்படும் வெப்பம் ${heatIndexValue.toFixed(1)}°C. அடிக்கடி குளிர்ந்த நீர் குடித்து நிழலில் சிறு ஓய்வு எடுக்கவும்.`,
        actions: [
          'ஒவ்வொரு 30 நிமிடத்திற்கும் குளிர்ந்த நீர் பருகவும்',
          'வெயில் நேரத்தில் லேசான பருத்தி ஆடை மற்றும் தொப்பி அணியவும்',
          'ஒவ்வொரு மணி நேரமும் 10 நிமிடம் நிழலில் ஓய்வு எடுக்கவும்',
        ],
      };
    } else if (risk === 'high') {
      return {
        title: 'அதிக வெப்ப எச்சரிக்கை',
        advice: 'வெப்ப அழுத்தம் அதிகம். ஒவ்வொரு மணி நேரமும் நிழலில் 15 நிமிடம் ஓய்வு எடுத்து, தண்ணீர் அல்லது ORS குடிக்கவும்.',
        actions: [
          'ஒவ்வொரு 20 நிமிடங்களுக்கும் நீர் அல்லது ORS குடிக்கவும்',
          'ஒவ்வொரு மணி நேரமும் 15 நிமிடம் நிழல் மற்றும் காற்றோட்டமான இடத்தில் ஓய்வெடுக்கவும்',
          'அதிக எடையைத் தூக்கும் கடின வேலைகளைக் குறைக்கவும்',
          'மயக்கம், குமட்டல் அல்லது தலைசுற்றல் ஏற்பட்டால் உடனடியாக வேலையை நிறுத்தி நிழலில் அமரவும்',
        ],
      };
    } else {
      return {
        title: 'தீவிர வெப்ப அபாயம் — கடுமையான வேலையை நிறுத்துக',
        advice: 'வெப்பப் பக்கவாத அபாயம்! மதியம் 12 முதல் மாலை 4 மணி வரை கடுமையான வெளிப்புறப் பணிகளை நிறுத்தி நிழல் அல்லது குளிர் மையத்தில் ஓய்வெடுக்கவும்.',
        actions: [
          'பரிந்துரை: உச்ச வெயில் நேரத்தில் (12 PM – 4 PM) கடுமையான வெளிப்புற வேலையை நிறுத்தவும்',
          'உடனடியாக அருகிலுள்ள குளிர் மையம் அல்லது அம்மா குடிநீர் நிலையத்தை அடையவும்',
          'கழுத்து, முகம், மணிக்கட்டில் குளிர்ந்த நீர் தடவி, தண்ணீர், மோர் அல்லது ORS பருகவும்',
          'குழப்பம், வியர்வை நிற்றல் அல்லது மயக்கம் ஏற்பட்டால் உடனடியாக 108 அவசர சேவையை அழைக்கவும்',
        ],
      };
    }
  }

  if (risk === 'low') {
    return {
      title: 'Low Heat Risk',
      advice: 'Safe for regular outdoor work. Keep drinking water steadily and cover your head in direct sun.',
      actions: [
        'Drink 1 cup of water every 45 minutes',
        'Wear light cotton clothing and a hat or head cloth',
        'Avoid standing in direct sun for long stretches',
      ],
    };
  } else if (risk === 'moderate') {
    return {
      title: 'Moderate Heat Caution',
      advice: `Feels like ${heatIndexValue.toFixed(1)}°C. Drink cool water often and take short shade breaks.`,
      actions: [
        'Drink cool water every 30 minutes',
        'Take a 10-minute shade break every hour',
        'Use a wet neck cloth or head covering under direct sun',
      ],
    };
  } else if (risk === 'high') {
    return {
      title: 'High Heat Risk — Take Regular Shade Breaks',
      advice: 'High heat strain. Rest in the shade for 15 minutes every hour and drink water or ORS.',
      actions: [
        'Drink water or ORS every 20 minutes',
        'Take a 15-minute rest in deep shade every hour',
        'Pace heavy physical work and limit time in direct sun',
        'Stop and rest in shade immediately if you feel dizzy, nauseous, or cramped',
      ],
    };
  } else {
    return {
      title: 'Extreme Heat Danger — Pause Heavy Outdoor Work',
      advice: 'Heat stroke danger. Pause heavy outdoor work between 12 PM and 4 PM and move to shade or a cooling shelter.',
      actions: [
        'Recommended: Pause heavy outdoor work during peak midday hours (12 PM – 4 PM)',
        'Move to the nearest cooling shelter or Amma Kudineer water point',
        'Cool your neck, face, and wrists with water and drink cool water or ORS',
        'Call 108 immediately if someone feels confused, stops sweating, or faints',
      ],
    };
  }
}

/**
 * Color and styling classes for the 4 Rothfusz risk levels:
 * Green for LOW, Yellow for MODERATE, Orange for HIGH, Red for EXTREME.
 */
export const RISK_CONFIG: Record<
  RiskLevel,
  {
    color: string;
    labelEn: string;
    labelTa: string;
    bgClass: string;
    badgeClass: string;
    ringClass: string;
    barColor: string;
    description: string;
  }
> = {
  low: {
    color: RISK_TOKENS.low.hex,
    labelEn: 'LOW',
    labelTa: 'குறைவு',
    bgClass: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-800 dark:text-emerald-300',
    badgeClass: 'bg-emerald-600 text-white',
    ringClass: 'ring-emerald-600',
    barColor: RISK_TOKENS.low.hex,
    description: 'Below 32°C — Routine outdoor work with regular hydration',
  },
  moderate: {
    color: RISK_TOKENS.moderate.hex,
    labelEn: 'MODERATE',
    labelTa: 'மிதமானது',
    bgClass: 'bg-amber-500/15 border-amber-500/40 text-amber-900 dark:text-amber-300',
    badgeClass: 'bg-amber-500 text-[#1B2340] font-bold',
    ringClass: 'ring-amber-500',
    barColor: RISK_TOKENS.moderate.hex,
    description: '32°C to 36°C — Caution advised; drink water often and take short shade breaks',
  },
  high: {
    color: RISK_TOKENS.high.hex,
    labelEn: 'HIGH',
    labelTa: 'அதிகம்',
    bgClass: 'bg-orange-500/15 border-orange-500/40 text-orange-900 dark:text-orange-300',
    badgeClass: 'bg-orange-600 text-white font-bold',
    ringClass: 'ring-orange-600',
    barColor: RISK_TOKENS.high.hex,
    description: '36°C to 41°C — Recommended 15-minute shade rest every hour and ORS hydration',
  },
  extreme: {
    color: RISK_TOKENS.extreme.hex,
    labelEn: 'EXTREME',
    labelTa: 'தீவிரம்',
    bgClass: 'bg-red-500/15 border-red-500/40 text-red-900 dark:text-red-200',
    badgeClass: 'bg-red-600 text-white font-bold',
    ringClass: 'ring-red-600',
    barColor: RISK_TOKENS.extreme.hex,
    description: 'Above 41°C — Extreme heat danger; pause heavy outdoor labor and seek cooling shelter',
  },
};
