/*
 * HeatGuard ESP32 + DHT22 Live Firebase Firestore Telemetry Firmware
 * ------------------------------------------------------------------
 * Writes live temperature, humidity, Rothfusz heatIndex, and a Firestore
 * server timestamp (`updatedAt`) directly to Firestore document:
 *
 *   telemetry/live
 *
 * Hardware Wiring (5V Solar Panel + 3.3V Regulator + DHT22):
 *   - Board:        ESP32 DevKit V1 (2.4 GHz Wi-Fi)
 *   - Power:        5V Solar Panel -> 3.3V Voltage Regulator -> ESP32 3V3 & GND
 *                   (Add a 470uF-1000uF capacitor across 3V3 & GND for Wi-Fi TX spikes.
 *                    IMPORTANT: Disconnect the 3.3V solar regulator before plugging in USB!)
 *   - Sensor:       DHT22 (AM2302) VCC -> 3V3, GND -> GND, DATA -> GPIO 4
 *                   (Add a 10k ohm pull-up resistor from DATA to 3V3 if using a bare 4-pin DHT22;
 *                    3-pin breakout modules already include the pull-up.)
 *   - Optional LEDs (safe to leave disconnected):
 *                   Green Safe LED -> GPIO 26 (via 220 ohm resistor to GND)
 *                   Red Alert LED  -> GPIO 25 (via 220 ohm resistor to GND)
 *
 * Required Arduino Libraries:
 *   1. "DHT sensor library" by Adafruit
 *   2. "Adafruit Unified Sensor" by Adafruit
 *   (WiFi.h, WiFiClientSecure.h, HTTPClient.h, esp_sleep.h are built into the ESP32 Arduino core)
 */

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <DHT.h>
#include <esp_sleep.h>

// ===================== USER CONFIGURATION =====================
const char* WIFI_SSID = "YOUR_WIFI_SSID";
const char* WIFI_PASS = "YOUR_WIFI_PASSWORD";

// Copy these from your Firebase Console -> Project Settings -> General (same as VITE_FIREBASE_*)
const char* FIREBASE_PROJECT_ID  = "YOUR_FIREBASE_PROJECT_ID";
const char* FIREBASE_WEB_API_KEY = "YOUR_FIREBASE_WEB_API_KEY";

// Set to true if your Firestore rules require `request.auth != null` on `telemetry/live`
// (requires Anonymous Sign-In to be enabled in Firebase Auth).
// Set to false if your prototype Firestore rules allow direct writes to `telemetry/live`.
#define USE_FIREBASE_ANON_AUTH false

// Optional metadata stored alongside readings in `telemetry/live`
const char* SENSOR_ID = "ESP32-KOY-01";
const char* ZONE_ID   = "koyambedu";

// Solar Power Saving:
//   false = Continuous mode (best for USB/bench testing; updates Firestore every 10s)
//   true  = Deep-sleep mode (best for solar; wakes, reads, updates Firestore once, sleeps SLEEP_SECONDS)
#define ENABLE_SOLAR_DEEP_SLEEP false
const uint32_t SLEEP_SECONDS = 300; // 5 minutes between uploads in deep-sleep mode
// ==============================================================

#define DHTPIN        4
#define DHTTYPE       DHT22
#define LED_SAFE_PIN  26   // Optional Green LED: Safe (< 32.0 C)
#define LED_ALERT_PIN 25   // Optional Red LED:   Solid Caution (32.0-40.9 C), Blink Danger (>= 41.0 C)

// Timing intervals (non-blocking so LEDs remain responsive offline)
const unsigned long SAMPLE_INTERVAL_MS      = 2000;  // Read DHT22 every 2 seconds
const unsigned long POST_INTERVAL_MS        = 10000; // Push to Firestore telemetry/live every 10 seconds
const unsigned long BLINK_INTERVAL_MS       = 250;   // Rapid danger blink at >= 41.0 C
const unsigned long WIFI_RETRY_INTERVAL_MS  = 15000; // Reconnect attempt if Wi-Fi drops
const unsigned long WIFI_CONNECT_TIMEOUT_MS = 15000; // Max wait during deep-sleep wake cycle
const unsigned long TOKEN_REFRESH_MS        = 45UL * 60UL * 1000UL; // Refresh Firebase ID token every 45 min

DHT dht(DHTPIN, DHTTYPE);

float latestTempC      = NAN;
float latestHumidity   = NAN;
float latestHeatIndexC = NAN;

unsigned long lastSampleMs     = 0;
unsigned long lastPostMs       = 0;
unsigned long lastBlinkMs      = 0;
unsigned long lastWifiRetryMs  = 0;
unsigned long lastTokenFetchMs = 0;
bool alertBlinkState           = false;
String cachedIdToken           = "";

// Standard NOAA Rothfusz Heat Index (matches src/utils/heatIndex.ts)
float computeRothfuszHeatIndexC(float tempC, float rh) {
  float tF = (tempC * 9.0f / 5.0f) + 32.0f;
  float h  = constrain(rh, 0.0f, 100.0f);

  if (tF < 80.0f) {
    float simpleHiF = 0.5f * (tF + 61.0f + ((tF - 68.0f) * 1.2f) + (h * 0.094f));
    return (simpleHiF - 32.0f) * 5.0f / 9.0f;
  }

  float hiF = -42.379f
              + 2.04901523f * tF
              + 10.14333127f * h
              - 0.22475541f * tF * h
              - 0.00683783f * tF * tF
              - 0.05481717f * h * h
              + 0.00122874f * tF * tF * h
              + 0.00085282f * tF * h * h
              - 0.00000199f * tF * tF * h * h;

  if (h < 13.0f && tF >= 80.0f && tF <= 112.0f) {
    hiF -= ((13.0f - h) / 4.0f) * sqrtf(max(0.0f, (17.0f - fabsf(tF - 95.0f)) / 17.0f));
  } else if (h > 85.0f && tF >= 80.0f && tF <= 87.0f) {
    hiF += ((h - 85.0f) / 10.0f) * ((87.0f - tF) / 5.0f);
  }

  return (hiF - 32.0f) * 5.0f / 9.0f;
}

void updateStatusLeds(unsigned long nowMs) {
  if (isnan(latestHeatIndexC)) return;

  if (latestHeatIndexC < 32.0f) {
    // Safe (< 32 C): Green ON, Red OFF
    digitalWrite(LED_SAFE_PIN, HIGH);
    digitalWrite(LED_ALERT_PIN, LOW);
  } else if (latestHeatIndexC < 41.0f) {
    // Caution (32.0 - 40.9 C): Green OFF, Red SOLID
    digitalWrite(LED_SAFE_PIN, LOW);
    digitalWrite(LED_ALERT_PIN, HIGH);
  } else {
    // Danger (>= 41.0 C): Green OFF, Red RAPID BLINK (250ms)
    digitalWrite(LED_SAFE_PIN, LOW);
    if (nowMs - lastBlinkMs >= BLINK_INTERVAL_MS) {
      lastBlinkMs = nowMs;
      alertBlinkState = !alertBlinkState;
      digitalWrite(LED_ALERT_PIN, alertBlinkState ? HIGH : LOW);
    }
  }
}

void startWifiConnection() {
  WiFi.mode(WIFI_STA);
  // Lower TX power slightly to reduce peak current spikes on 5V solar + 3.3V regulator
  WiFi.setTxPower(WIFI_POWER_15dBm);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
}

void ensureWifiConnected(unsigned long nowMs) {
  if (WiFi.status() == WL_CONNECTED) return;
  if (nowMs - lastWifiRetryMs < WIFI_RETRY_INTERVAL_MS) return;

  lastWifiRetryMs = nowMs;
  Serial.printf("[WiFi] Connecting to %s...\n", WIFI_SSID);
  startWifiConnection();
}

// Extracts a string field value from a flat JSON response without external JSON libraries
String extractJsonStringField(const String& json, const char* key) {
  String pattern = "\"" + String(key) + "\"";
  int keyIdx = json.indexOf(pattern);
  if (keyIdx < 0) return "";
  int colonIdx = json.indexOf(':', keyIdx + pattern.length());
  if (colonIdx < 0) return "";
  int firstQuote = json.indexOf('"', colonIdx + 1);
  if (firstQuote < 0) return "";
  int secondQuote = json.indexOf('"', firstQuote + 1);
  if (secondQuote < 0) return "";
  return json.substring(firstQuote + 1, secondQuote);
}

bool ensureFirebaseAnonToken() {
#if !USE_FIREBASE_ANON_AUTH
  return true;
#else
  unsigned long nowMs = millis();
  if (cachedIdToken.length() > 20 && (nowMs - lastTokenFetchMs < TOKEN_REFRESH_MS)) {
    return true;
  }

  WiFiClientSecure client;
  client.setInsecure();
  HTTPClient http;
  http.setTimeout(10000);

  String authUrl = "https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=" +
                   String(FIREBASE_WEB_API_KEY);

  if (!http.begin(client, authUrl)) {
    Serial.println("[Auth] Failed to initialize anonymous sign-in.");
    return false;
  }

  http.addHeader("Content-Type", "application/json");
  int code = http.POST("{\"returnSecureToken\":true}");
  if (code >= 200 && code < 300) {
    String resp = http.getString();
    String token = extractJsonStringField(resp, "idToken");
    if (token.length() > 20) {
      cachedIdToken = token;
      lastTokenFetchMs = nowMs;
      Serial.println("[Auth] Acquired Firebase Anonymous ID token.");
      http.end();
      return true;
    }
  } else {
    Serial.printf("[Auth] Anonymous sign-in failed (%d): %s\n", code, http.getString().c_str());
  }

  http.end();
  return false;
#endif
}

/**
 * Atomically updates Firestore document `telemetry/live` with:
 *   - temperature (doubleValue)
 *   - humidity    (doubleValue)
 *   - heatIndex   (doubleValue)
 *   - sensorId    (stringValue)
 *   - zoneId      (stringValue)
 *   - updatedAt   (Firestore server REQUEST_TIME timestamp)
 */
bool pushTelemetryToFirestore(float tempC, float humPct, float hiC) {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("[Firestore] Skipping upload (Wi-Fi offline).");
    return false;
  }

  if (!ensureFirebaseAnonToken()) {
    return false;
  }

  WiFiClientSecure client;
  // Prototype convenience: skips root CA pinning so Firestore HTTPS works out of the box.
  client.setInsecure();

  HTTPClient http;
  http.setTimeout(10000);

  String commitUrl = "https://firestore.googleapis.com/v1/projects/" +
                     String(FIREBASE_PROJECT_ID) +
                     "/databases/(default)/documents:commit";

  if (String(FIREBASE_WEB_API_KEY).length() > 0 &&
      String(FIREBASE_WEB_API_KEY) != "YOUR_FIREBASE_WEB_API_KEY") {
    commitUrl += "?key=" + String(FIREBASE_WEB_API_KEY);
  }

  if (!http.begin(client, commitUrl)) {
    Serial.println("[Firestore] Failed to initialize HTTPS client.");
    return false;
  }

  http.addHeader("Content-Type", "application/json");
  http.addHeader("Accept", "application/json");
  if (cachedIdToken.length() > 20) {
    http.addHeader("Authorization", "Bearer " + cachedIdToken);
  }

  String docPath = "projects/" + String(FIREBASE_PROJECT_ID) +
                   "/databases/(default)/documents/telemetry/live";

  String payload = "{";
  payload += "\"writes\":[{";
  payload += "\"update\":{";
  payload += "\"name\":\"" + docPath + "\",";
  payload += "\"fields\":{";
  payload += "\"temperature\":{\"doubleValue\":" + String(tempC, 1) + "},";
  payload += "\"humidity\":{\"doubleValue\":" + String(humPct, 1) + "},";
  payload += "\"heatIndex\":{\"doubleValue\":" + String(hiC, 1) + "},";
  payload += "\"sensorId\":{\"stringValue\":\"" + String(SENSOR_ID) + "\"},";
  payload += "\"zoneId\":{\"stringValue\":\"" + String(ZONE_ID) + "\"}";
  payload += "}},";
  payload += "\"updateMask\":{\"fieldPaths\":[\"temperature\",\"humidity\",\"heatIndex\",\"sensorId\",\"zoneId\"]},";
  payload += "\"updateTransforms\":[{\"fieldPath\":\"updatedAt\",\"setToServerValue\":\"REQUEST_TIME\"}]";
  payload += "}]}";

  int httpCode = http.POST(payload);
  bool ok = (httpCode >= 200 && httpCode < 300);

  if (ok) {
    Serial.printf("[Firestore] telemetry/live updated -> HTTP %d | T=%.1f C, H=%.1f %%, HI=%.1f C\n",
                  httpCode, tempC, humPct, hiC);
  } else if (httpCode > 0) {
    Serial.printf("[Firestore] Update failed -> HTTP %d | Resp: %s\n",
                  httpCode, http.getString().c_str());
    if (httpCode == 401 || httpCode == 403) {
      cachedIdToken = ""; // Force token refresh on next attempt
    }
  } else {
    Serial.printf("[Firestore] HTTPS request failed: %s\n", http.errorToString(httpCode).c_str());
  }

  http.end();
  return ok;
}

bool readDhtWithRetries(int attempts, float& outTempC, float& outHum) {
  for (int i = 0; i < attempts; i++) {
    float h = dht.readHumidity();
    float t = dht.readTemperature();
    if (!isnan(h) && !isnan(t)) {
      outTempC = t;
      outHum = h;
      return true;
    }
    delay(2000);
  }
  return false;
}

void enterSolarDeepSleep() {
  Serial.printf("[SOLAR] Entering deep sleep for %lu seconds...\n", (unsigned long)SLEEP_SECONDS);
  Serial.flush();
  WiFi.disconnect(true);
  WiFi.mode(WIFI_OFF);
  esp_sleep_enable_timer_wakeup((uint64_t)SLEEP_SECONDS * 1000000ULL);
  esp_deep_sleep_start();
}

void setup() {
  Serial.begin(115200);
  delay(200);

  pinMode(LED_SAFE_PIN, OUTPUT);
  pinMode(LED_ALERT_PIN, OUTPUT);
  digitalWrite(LED_SAFE_PIN, LOW);
  digitalWrite(LED_ALERT_PIN, LOW);

  dht.begin();

  Serial.println("\n=== HeatGuard ESP32 + DHT22 Firestore Telemetry Node ===");
  Serial.printf("Project: %s | Doc: telemetry/live | Sensor: %s (%s)\n",
                FIREBASE_PROJECT_ID, SENSOR_ID, ZONE_ID);

  startWifiConnection();
  lastWifiRetryMs = millis();

#if ENABLE_SOLAR_DEEP_SLEEP
  // Allow DHT22 to stabilize after wake
  delay(2000);

  if (readDhtWithRetries(3, latestTempC, latestHumidity)) {
    latestHeatIndexC = computeRothfuszHeatIndexC(latestTempC, latestHumidity);
    Serial.printf("[DHT22] Temp: %.1f C | Humidity: %.1f %% | Heat Index: %.1f C\n",
                  latestTempC, latestHumidity, latestHeatIndexC);
    updateStatusLeds(millis());

    unsigned long wifiStart = millis();
    while (WiFi.status() != WL_CONNECTED && millis() - wifiStart < WIFI_CONNECT_TIMEOUT_MS) {
      delay(250);
    }

    if (WiFi.status() == WL_CONNECTED) {
      pushTelemetryToFirestore(latestTempC, latestHumidity, latestHeatIndexC);
    } else {
      Serial.println("[WiFi] Timed out connecting during solar wake cycle.");
    }
  } else {
    Serial.println("[DHT22] Sensor read error — check GPIO 4 wiring & 3.3V power.");
  }

  enterSolarDeepSleep();
#endif
}

void loop() {
  unsigned long nowMs = millis();

  // 1. Sample DHT22 every 2 seconds
  if (nowMs - lastSampleMs >= SAMPLE_INTERVAL_MS) {
    lastSampleMs = nowMs;

    float h = dht.readHumidity();
    float t = dht.readTemperature();

    if (isnan(h) || isnan(t)) {
      Serial.println("[DHT22] Sensor read error — check GPIO 4 wiring & 3.3V power.");
    } else {
      latestTempC = t;
      latestHumidity = h;
      latestHeatIndexC = computeRothfuszHeatIndexC(t, h);

      Serial.printf("[DHT22] Temp: %.1f C | Humidity: %.1f %% | Heat Index: %.1f C\n",
                    latestTempC, latestHumidity, latestHeatIndexC);
    }
  }

  // 2. Drive Safe / Alert LEDs continuously (harmless if LEDs are not connected)
  updateStatusLeds(nowMs);

  // 3. Maintain Wi-Fi & push live telemetry to Firestore `telemetry/live`
  ensureWifiConnected(nowMs);
  if (!isnan(latestTempC) && !isnan(latestHumidity) &&
      (lastPostMs == 0 || nowMs - lastPostMs >= POST_INTERVAL_MS)) {
    lastPostMs = nowMs;
    pushTelemetryToFirestore(latestTempC, latestHumidity, latestHeatIndexC);
  }
}
