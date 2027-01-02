import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BatteryCharging,
  Check,
  ChevronDown,
  Copy,
  Cpu,
  Droplets,
  Radio,
  RefreshCw,
  Send,
  Thermometer,
  Wifi,
  WifiOff,
  Wrench,
} from 'lucide-react';
import { Language, SensorDevice } from '../../types';
import { fetchSensors, postSensorReading } from '../../services/api';
import { calculateRothfuszHeatIndex, getRiskLevel } from '../../utils/heatIndex';
import { Card, RiskBadge } from '../ui';

interface Props {
  lang: Language;
  onSensorUpdated?: () => void;
}

const ZONE_OPTIONS = [
  { id: 'koyambedu', name: 'Koyambedu' },
  { id: 't-nagar', name: 'T. Nagar' },
  { id: 'ennore', name: 'Ennore' },
  { id: 'marina', name: 'Marina Beach' },
  { id: 'guindy', name: 'Guindy' },
  { id: 'velachery', name: 'Velachery' },
  { id: 'tambaram', name: 'Tambaram' },
  { id: 'anna-nagar', name: 'Anna Nagar' },
  { id: 'adyar', name: 'Adyar' },
  { id: 'perambur', name: 'Perambur' },
];

function formatClock12(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return iso;
  }
}

function getLedStateMeta(heatIndexC: number) {
  if (heatIndexC < 32) {
    return {
      pin: 'GPIO 26',
      label: 'Green LED ON (Safe)',
      dotClass: 'bg-[#15803D]',
      badgeClass:
        'bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800',
    };
  }
  if (heatIndexC < 41) {
    return {
      pin: 'GPIO 25',
      label: 'Red LED SOLID (Caution)',
      dotClass: 'bg-[#C2410C]',
      badgeClass:
        'bg-orange-50 text-orange-900 border-orange-200 dark:bg-orange-950/50 dark:text-orange-200 dark:border-orange-800',
    };
  }
  return {
    pin: 'GPIO 25',
    label: 'Red LED BLINK 250ms (Danger)',
    dotClass: 'bg-[#B91C1C] animate-pulse',
    badgeClass:
      'bg-red-50 text-red-900 border-red-200 dark:bg-red-950/50 dark:text-red-200 dark:border-red-800',
  };
}

export const SensorFleetPanel: React.FC<Props> = ({ lang, onSensorUpdated }) => {
  const [sensors, setSensors] = useState<SensorDevice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Test ingestion form state
  const [selectedSensorId, setSelectedSensorId] = useState('ESP32-KOY-01');
  const [selectedZoneId, setSelectedZoneId] = useState('koyambedu');
  const [testTemp, setTestTemp] = useState('35.4');
  const [testHum, setTestHum] = useState('68');
  const [sending, setSending] = useState(false);
  const [sendFeedback, setSendFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Progressive disclosure for wiring & curl reference
  const [showWiringGuide, setShowWiringGuide] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);

  const loadSensors = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchSensors();
      setSensors(list);
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Unable to load ESP32 sensor stations.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSensors();
    const id = setInterval(loadSensors, 30000);
    return () => clearInterval(id);
  }, [loadSensors]);

  const parsedTemp = Number.parseFloat(testTemp);
  const parsedHum = Number.parseFloat(testHum);
  const previewHi = useMemo(() => {
    if (!Number.isFinite(parsedTemp) || !Number.isFinite(parsedHum)) return null;
    return calculateRothfuszHeatIndex(parsedTemp, parsedHum);
  }, [parsedTemp, parsedHum]);
  const previewLed = previewHi !== null ? getLedStateMeta(previewHi) : null;

  const onlineCount = sensors.filter((s) => s.status === 'online').length;
  const hottestSensor = useMemo(() => {
    if (!sensors.length) return null;
    return [...sensors].sort((a, b) => b.last_heat_index - a.last_heat_index)[0];
  }, [sensors]);

  const handleSelectSensorPreset = (sensorId: string) => {
    setSelectedSensorId(sensorId);
    const match = sensors.find((s) => s.id === sensorId);
    if (match) {
      setSelectedZoneId(match.zone_id);
      setTestTemp(String(match.last_temp));
      setTestHum(String(match.last_humidity));
    }
  };

  const handleSendTestPacket = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendFeedback(null);
    if (!Number.isFinite(parsedTemp) || !Number.isFinite(parsedHum)) {
      setSendFeedback({
        type: 'error',
        text: 'Enter valid numeric temperature (°C) and humidity (%) values.',
      });
      return;
    }

    setSending(true);
    try {
      const res = await postSensorReading({
        sensor_id: selectedSensorId.trim() || 'ESP32-KOY-01',
        zone_id: selectedZoneId,
        temp: parsedTemp,
        humidity: parsedHum,
      });
      await loadSensors();
      onSensorUpdated?.();
      const hiVal =
        typeof res.heat_index === 'number'
          ? res.heat_index
          : typeof res.reading?.heat_index === 'number'
            ? res.reading.heat_index
            : previewHi ?? parsedTemp;
      const ingestedSensorId = res.reading?.sensor_id || selectedSensorId;
      const ingestedZoneId = res.reading?.zone_id || selectedZoneId;
      const riskLabel = (res.risk || getRiskLevel(hiVal)).toUpperCase();
      setSendFeedback({
        type: 'success',
        text: `Ingested ${ingestedSensorId} (${ingestedZoneId}) -> Heat Index ${hiVal.toFixed(1)}°C (${riskLabel}). Live override active for 30 min.`,
      });
    } catch (err: any) {
      setSendFeedback({
        type: 'error',
        text: err?.message || 'Failed to ingest ESP32 sensor packet.',
      });
    } finally {
      setSending(false);
    }
  };

  const originUrl =
    typeof window !== 'undefined' ? window.location.origin : 'http://192.168.1.100:3000';
  const curlCommand = `curl -X POST ${originUrl}/api/sensor -H "Content-Type: application/json" -d '{"sensor_id":"${selectedSensorId}","zone_id":"${selectedZoneId}","temp":${Number.isFinite(parsedTemp) ? parsedTemp : 35.4},"humidity":${Number.isFinite(parsedHum) ? parsedHum : 68}}'`;

  const handleCopyCurl = async () => {
    try {
      await navigator.clipboard.writeText(curlCommand);
      setCopiedCurl(true);
      setTimeout(() => setCopiedCurl(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="space-y-6">
      {/* Fleet Summary Header */}
      <Card className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--hg-link)]">
              <Radio className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {lang === 'ta'
                  ? 'கள ESP32 + DHT22 நுண் வானிலை நிலையங்கள்'
                  : 'Ground ESP32 + DHT22 Microclimate Stations'}
              </span>
            </div>
            <h3 className="text-base sm:text-lg font-extrabold text-[var(--hg-text)]">
              {lang === 'ta'
                ? 'நேரடி ஹார்டுவேர் சென்சார் கண்காணிப்பு'
                : 'Live Hardware Sensor Fleet & Telemetry Ingestion'}
            </h3>
            <p className="text-xs sm:text-sm text-[var(--hg-text-muted)]">
              {lang === 'ta'
                ? 'ESP32 சாதனம் அனுப்பும் தரவு 30 நிமிடங்களுக்கு அந்தப் பகுதியின் நேரடி வெப்பநிலையாகக் காட்டப்படும்.'
                : 'Packets sent to POST /api/sensor override Open-Meteo for that zone for 30 minutes and mirror GPIO 26/25 LED alert states.'}
            </p>
          </div>

          <button
            type="button"
            onClick={loadSensors}
            disabled={loading}
            className="min-h-[46px] px-4 rounded-[10px] bg-[var(--hg-surface-muted)] hover:bg-[var(--hg-border)] border border-[var(--hg-border-strong)] text-xs sm:text-sm font-extrabold text-[var(--hg-text)] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shrink-0 transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{lang === 'ta' ? 'புதுப்பி' : 'Refresh Fleet'}</span>
          </button>
        </div>

        {/* 3 Calm Summary Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[var(--hg-border)] tabular-nums">
          <div className="rounded-[12px] p-3.5 bg-[var(--hg-surface-muted)] border border-[var(--hg-border)]">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--hg-text-muted)] block">
              {lang === 'ta' ? 'இணைப்பில் உள்ளவை' : 'Stations Online'}
            </span>
            <p className="text-2xl font-extrabold text-[var(--hg-text)] mt-1">
              {onlineCount}{' '}
              <span className="text-sm font-semibold text-[var(--hg-text-muted)]">
                / {sensors.length}
              </span>
            </p>
          </div>

          <div className="rounded-[12px] p-3.5 bg-[var(--hg-surface-muted)] border border-[var(--hg-border)]">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--hg-text-muted)] block">
              {lang === 'ta' ? 'அதிகபட்ச சென்சார் HI' : 'Peak Sensor Heat Index'}
            </span>
            <p className="text-2xl font-extrabold text-[var(--hg-text)] mt-1">
              {hottestSensor ? `${hottestSensor.last_heat_index.toFixed(1)}°C` : '—'}
              {hottestSensor && (
                <span className="text-xs font-semibold text-[var(--hg-text-muted)] ml-2">
                  {hottestSensor.zone_name}
                </span>
              )}
            </p>
          </div>

          <div className="rounded-[12px] p-3.5 bg-[var(--hg-surface-muted)] border border-[var(--hg-border)]">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--hg-text-muted)] block">
              {lang === 'ta' ? 'இணைப்பு முகவரி' : 'Ingestion Endpoint'}
            </span>
            <p className="text-sm font-mono font-extrabold text-[var(--hg-link)] mt-2 truncate">
              POST /api/sensor
            </p>
          </div>
        </div>
      </Card>

      {error && (
        <div
          role="alert"
          className="rounded-[12px] p-4 bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-sm font-semibold text-red-900 dark:text-red-200"
        >
          {error}
        </div>
      )}

      {/* Station Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {sensors.map((sensor) => {
          const risk = getRiskLevel(sensor.last_heat_index);
          const led = getLedStateMeta(sensor.last_heat_index);
          const isOnline = sensor.status === 'online';

          return (
            <Card key={sensor.id} className="flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-extrabold text-[var(--hg-link)]">
                        {sensor.id}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                          isOnline
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                            : 'bg-[var(--hg-surface-muted)] text-[var(--hg-text-muted)] border-[var(--hg-border)]'
                        }`}
                      >
                        {isOnline ? (
                          <Wifi className="w-3 h-3" aria-hidden="true" />
                        ) : (
                          <WifiOff className="w-3 h-3" aria-hidden="true" />
                        )}
                        {isOnline ? 'Online' : 'Offline'}
                      </span>
                    </div>
                    <h4 className="text-base font-extrabold text-[var(--hg-text)] mt-1 truncate">
                      {sensor.zone_name}
                    </h4>
                    <p className="text-xs text-[var(--hg-text-muted)] truncate">
                      {lang === 'ta' ? sensor.location_desc_ta : sensor.location_desc}
                    </p>
                  </div>

                  <RiskBadge risk={risk} lang={lang} compact />
                </div>

                {/* Telemetry Row */}
                <div className="grid grid-cols-3 gap-2 py-3 border-y border-[var(--hg-border)] tabular-nums">
                  <div>
                    <span className="text-[11px] font-bold text-[var(--hg-text-muted)] block">
                      {lang === 'ta' ? 'உணரப்படும்' : 'Feels Like'}
                    </span>
                    <span className="text-lg font-extrabold text-[var(--hg-text)]">
                      {sensor.last_heat_index.toFixed(1)}°C
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] font-bold text-[var(--hg-text-muted)] flex items-center gap-1">
                      <Thermometer className="w-3 h-3 text-[#D95D39]" aria-hidden="true" />
                      {lang === 'ta' ? 'காற்று' : 'Air'}
                    </span>
                    <span className="text-base font-extrabold text-[var(--hg-text)]">
                      {sensor.last_temp.toFixed(1)}°C
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] font-bold text-[var(--hg-text-muted)] flex items-center gap-1">
                      <Droplets className="w-3 h-3 text-[#0369A1] dark:text-sky-400" aria-hidden="true" />
                      {lang === 'ta' ? 'ஈரப்பதம்' : 'RH'}
                    </span>
                    <span className="text-base font-extrabold text-[var(--hg-text)]">
                      {Math.round(sensor.last_humidity)}%
                    </span>
                  </div>
                </div>

                {/* Hardware LED Mirror Pill */}
                <div
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-[10px] border text-xs font-bold ${led.badgeClass}`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${led.dotClass}`} />
                  <span>
                    {led.pin}: {led.label}
                  </span>
                </div>
              </div>

              {/* Footer meta */}
              <div className="flex items-center justify-between gap-2 text-xs text-[var(--hg-text-muted)] pt-2 border-t border-[var(--hg-border)] tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <BatteryCharging className="w-3.5 h-3.5 text-[#15803D] dark:text-emerald-400" aria-hidden="true" />
                  {sensor.battery_pct}%
                </span>
                <span>{formatClock12(sensor.last_reading_time)}</span>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Live Test Packet Sender */}
      <Card as="section" className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h4 className="text-base font-extrabold text-[var(--hg-text)] flex items-center gap-2">
              <Activity className="w-5 h-5 text-[#D95D39]" aria-hidden="true" />
              <span>
                {lang === 'ta'
                  ? 'ESP32 சோதனைத் தரவு அனுப்புக (POST /api/sensor)'
                  : 'Test ESP32 Telemetry Ingestion (POST /api/sensor)'}
              </span>
            </h4>
            <p className="text-xs sm:text-sm text-[var(--hg-text-muted)] mt-0.5">
              Verify your backend endpoint right now with the exact JSON payload sent by{' '}
              <code>esp32-firmware/heatguard_esp32.ino</code>.
            </p>
          </div>

          {previewHi !== null && previewLed && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-xs font-extrabold text-[var(--hg-text)] tabular-nums">
              <span>Preview HI: {previewHi.toFixed(1)}°C</span>
              <span className="text-[var(--hg-border-strong)]">|</span>
              <span className={`w-2.5 h-2.5 rounded-full ${previewLed.dotClass}`} />
              <span>{previewLed.pin}</span>
            </div>
          )}
        </div>

        <form onSubmit={handleSendTestPacket} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-3 space-y-1.5">
            <label htmlFor="esp-sensor-id" className="text-xs font-bold text-[var(--hg-text-secondary)] block">
              Sensor ID
            </label>
            <select
              id="esp-sensor-id"
              value={selectedSensorId}
              onChange={(e) => handleSelectSensorPreset(e.target.value)}
              className="w-full min-h-[46px] px-3 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-sm font-mono font-bold text-[var(--hg-text)]"
            >
              {sensors.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id} ({s.zone_name})
                </option>
              ))}
              {!sensors.some((s) => s.id === 'ESP32-CUSTOM-01') && (
                <option value="ESP32-CUSTOM-01">ESP32-CUSTOM-01 (Custom)</option>
              )}
            </select>
          </div>

          <div className="lg:col-span-3 space-y-1.5">
            <label htmlFor="esp-zone-id" className="text-xs font-bold text-[var(--hg-text-secondary)] block">
              Target Chennai Zone
            </label>
            <select
              id="esp-zone-id"
              value={selectedZoneId}
              onChange={(e) => setSelectedZoneId(e.target.value)}
              className="w-full min-h-[46px] px-3 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-sm font-bold text-[var(--hg-text)]"
            >
              {ZONE_OPTIONS.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.name}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2 space-y-1.5">
            <label htmlFor="esp-temp" className="text-xs font-bold text-[var(--hg-text-secondary)] block">
              DHT22 Temp (°C)
            </label>
            <input
              id="esp-temp"
              type="number"
              step="0.1"
              value={testTemp}
              onChange={(e) => setTestTemp(e.target.value)}
              className="w-full min-h-[46px] px-3 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-sm font-bold tabular-nums text-[var(--hg-text)]"
            />
          </div>

          <div className="lg:col-span-2 space-y-1.5">
            <label htmlFor="esp-hum" className="text-xs font-bold text-[var(--hg-text-secondary)] block">
              Humidity (%)
            </label>
            <input
              id="esp-hum"
              type="number"
              step="1"
              min={0}
              max={100}
              value={testHum}
              onChange={(e) => setTestHum(e.target.value)}
              className="w-full min-h-[46px] px-3 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-sm font-bold tabular-nums text-[var(--hg-text)]"
            />
          </div>

          <div className="lg:col-span-2">
            <button
              type="submit"
              disabled={sending}
              className="w-full min-h-[46px] px-4 rounded-[10px] bg-[#D95D39] hover:bg-[#B84726] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition shadow-xs"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>{sending ? 'Sending...' : 'Send Packet'}</span>
            </button>
          </div>
        </form>

        {sendFeedback && (
          <div
            role="status"
            className={`rounded-[10px] px-4 py-3 text-xs sm:text-sm font-semibold border ${
              sendFeedback.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                : 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-800 text-red-900 dark:text-red-200'
            }`}
          >
            {sendFeedback.text}
          </div>
        )}
      </Card>

      {/* Progressive Disclosure: Hardware Wiring & cURL Verification */}
      <Card as="section" className="space-y-3">
        <button
          type="button"
          onClick={() => setShowWiringGuide((v) => !v)}
          aria-expanded={showWiringGuide}
          className="w-full min-h-[44px] flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-[10px] bg-[var(--hg-surface-muted)] text-[var(--hg-link)] flex items-center justify-center shrink-0">
              <Wrench className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <span className="text-sm font-extrabold text-[var(--hg-text)] block">
                Hardware Pinout &amp; Firmware Connection Guide (ESP32 + DHT22)
              </span>
              <span className="text-xs text-[var(--hg-text-muted)] block">
                GPIO 4 (DHT22) · GPIO 26 (Green Safe LED) · GPIO 25 (Red Alert LED) · 5V Solar Panel
              </span>
            </div>
          </div>
          <ChevronDown
            className={`w-5 h-5 text-[var(--hg-text-muted)] shrink-0 transition-transform duration-200 ${
              showWiringGuide ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {showWiringGuide && (
          <div className="pt-3 border-t border-[var(--hg-border)] space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {[
                { pin: 'GPIO 4', part: 'DHT22 Data', detail: '3.3V, GND (+10kΩ pull-up on bare sensor)' },
                { pin: 'GPIO 26', part: 'Green Safe LED', detail: 'Via 220Ω resistor · ON when HI < 32°C' },
                { pin: 'GPIO 25', part: 'Red Alert LED', detail: 'Via 220Ω · Solid 32–41°C · Blink >= 41°C' },
                { pin: 'VIN / GND', part: '5V Solar Power', detail: 'Regulated 5V supply / USB-C for field power' },
              ].map((item) => (
                <div
                  key={item.pin}
                  className="p-3 rounded-[10px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] space-y-1"
                >
                  <span className="inline-flex items-center gap-1 font-mono font-extrabold text-[var(--hg-link)]">
                    <Cpu className="w-3.5 h-3.5" aria-hidden="true" />
                    {item.pin}
                  </span>
                  <div className="font-extrabold text-[var(--hg-text)]">{item.part}</div>
                  <p className="text-[var(--hg-text-muted)]">{item.detail}</p>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[var(--hg-text-secondary)]">
                  Firmware sketch: <code>esp32-firmware/heatguard_esp32.ino</code> — Quick HTTP test:
                </span>
                <button
                  type="button"
                  onClick={handleCopyCurl}
                  className="min-h-[40px] px-3 rounded-[8px] bg-[var(--hg-surface-muted)] hover:bg-[var(--hg-border)] border border-[var(--hg-border)] text-xs font-bold text-[var(--hg-text)] inline-flex items-center gap-1.5 cursor-pointer transition"
                >
                  {copiedCurl ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedCurl ? 'Copied' : 'Copy cURL'}</span>
                </button>
              </div>
              <pre className="p-3.5 rounded-[10px] bg-[#071819] text-[#EFF6F5] text-xs font-mono overflow-x-auto">
                {curlCommand}
              </pre>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
};
